import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import { testPostgres } from "../helpers/postgres.ts";
import { scenario } from "./helpers.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import {
  type listSources,
  readSource,
} from "../../../src/pi_secretary/src/memory-sources.ts";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import {
  type AgentMessage,
  fixtureStream,
  replyStream,
} from "../../../src/pi_secretary/src/model.ts";

function entity(app: App, name: string, aliases: string[] = []) {
  const world = app.world!;
  world.ownerChange(
    {
      version: 1,
      batch_id: id(),
      changes: [
        {
          intent: "CREATE_ENTITY",
          entity_kind: "PERSON",
          display_name: name,
          aliases: { add: aliases },
        },
      ],
    },
    { session_id: app.host.sessionID, task_id: null, execution_id: null },
  );
  const resolved = world.resolve(name);
  assert(resolved.status === "resolved");
  return resolved.entity.id;
}
testPostgres(
  "W1/B2: World read rejects conflicting selectors and reports typed hits or complete misses",
  async (dsn) => {
    let subject = "",
      other = "",
      callTools = false;
    const value = "Synthetic selector boundary preference";
    const results = new Map<
      string,
      Extract<AgentMessage, { role: "toolResult" }>
    >();
    await scenario(
      dsn,
      async (app) => {
        await app.world!.migrate();
        subject = entity(app, "Selector boundary subject", ["Boundary alias"]);
        other = entity(app, "Other selector subject");
        const batch = app.world!.ownerChange(
          {
            version: 1,
            batch_id: id(),
            changes: [
              {
                intent: "ASSERT",
                subject,
                predicate: "preference.statement",
                value,
              },
            ],
          },
          { session_id: app.host.sessionID, task_id: null, execution_id: null },
        );
        assert.equal(batch.status, "COMMITTED");
        callTools = true;
        app.host.accept("Exercise synthetic World read selectors.");
        await app.host.drain();
        assert.equal(app.host.session.state, "IDLE");
        assert.equal(results.size, 6);
        for (const call of ["conflict", "same-entity"]) {
          assert.equal(results.get(call)!.isError, true);
          assert.match(
            JSON.stringify(results.get(call)),
            /SELECTOR_CONFLICT/,
            "both non-null selectors must be rejected, including equivalent selectors",
          );
        }
        for (const call of ["legacy", "subject", "null-legacy"]) {
          const result = results.get(call)!;
          assert.equal(result.isError, false, call);
          const page: ReturnType<typeof listSources> = JSON.parse(
            contentText(result.content),
          );
          assert.equal(page.status, "ready", call);
          assert.equal(page.complete, true, call);
          assert.equal(page.rows.length, 1, call);
          const [row] = page.rows;
          assert.equal(row.fact?.subject_id, subject, call);
          assert.equal(row.provenance, "MASTER", call);
          assert(row.ref, call);
          const original = readSource(app.store, row.ref);
          assert.equal(original.status, "ready", call);
          assert.equal(original.body, value, call);
        }
        const empty = results.get("empty-null-legacy")!;
        assert.equal(empty.isError, false);
        const page: ReturnType<typeof listSources> = JSON.parse(
          contentText(empty.content),
        );
        assert.equal(page.status, "no_hit");
        assert.equal(page.complete, true);
        assert.equal(page.next_cursor, null);
        assert.deepEqual(page.rows, []);
      },
      (model, context, options) => {
        if (!callTools) return fixtureStream(model, context, options);
        if (context.messages.at(-1)?.role === "user")
          return replyStream(
            [
              ["conflict", { subject: "Boundary alias", subject_id: other }],
              [
                "same-entity",
                { subject: "Boundary alias", subject_id: subject },
              ],
              ["legacy", { subject_id: subject }],
              ["subject", { subject: "Boundary alias" }],
              ["null-legacy", { subject: "Boundary alias", subject_id: null }],
              [
                "empty-null-legacy",
                { subject: "Other selector subject", subject_id: null },
              ],
            ].map(([call, selectors]) => ({
              type: "toolCall" as const,
              id: call as string,
              name: "memory_read",
              arguments: { source: "world", ...(selectors as object) },
            })),
            model,
          );
        for (const message of context.messages)
          if (
            message.role === "toolResult" &&
            message.toolName === "memory_read"
          )
            results.set(message.toolCallId, message);
        return replyStream([{ type: "text", text: "done" }], model);
      },
    );
  },
);
