import test from "node:test";
import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import type { WorldAssertion } from "../../../src/pi_secretary/src/contracts.ts";
import {
  canonicalHeader,
  WORKING_MEMORY_PREFIX,
} from "../../../src/pi_secretary/src/context-projection.ts";
import { MEMORY_LIMITS } from "../../../src/pi_secretary/src/memory-state.ts";
import {
  countStream,
  itemCandidate,
  memory,
  textReply,
} from "../issue147/helpers/regression-harness.ts";
import { fixture, input, until, deltas, findings } from "./helpers/wp4.ts";

process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "10";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";

test("Main distinguishes a corrected summary from historical evidence through a World read and a rejected stale update", () =>
  fixture(async (app, script) => {
    const { store, host } = app;
    const from = "每平方米 240 克",
      to = "每平方米 190 克";
    const original = "封纸采用" + from + "，保留两套带签样。";
    const corrected = original.replace(from, to);
    const event = await input(app, original);
    await host.compact();
    const item = itemCandidate({
      item_id: id(),
      summary: original,
      obligation_scope: "准备封纸",
      revision: 1,
      state: "OPEN",
      progress: "NONE",
      source_event_ids: [event],
      source_refs: [store.eventById(event)!.payload],
      last_activity_at: store.eventById(event)!.occurred_at,
      last_source_sequence: store.eventById(event)!.sequence,
    });
    store.commit([revise(memory(app), { items: [item] })]);
    assert.equal(
      canonicalHeader(memory(app), store),
      canonicalHeader(memory(app)),
    );
    const scope = {
      session_id: host.sessionID,
      task_id: null,
      execution_id: null,
    };
    const common = { subject: "role:master", predicate: "entity.note" };
    app.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [{ ...common, intent: "ASSERT", value: from }],
      },
      scope,
    );
    const prior = store.all<WorldAssertion>("WorldAssertion")[0];
    app.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [
          { ...common, intent: "CORRECT", value: to, target_fact_id: prior.id },
        ],
      },
      scope,
    );
    const live = store
      .all<WorldAssertion>("WorldAssertion")
      .find((v) => v.status === "LIVE")!;
    script.propose = (p) =>
      p.sources
        .filter((a) => a.ref.id === live.id)
        .map((a) => ({
          source_id: a.key,
          quote: to,
          reason: "change only the weight",
          change: "field_patch",
          target_kind: "item",
          target_id: item.item_id,
          target_revision: 1,
          scope: item.obligation_scope!,
          patch: {
            field: "summary",
            preimage: original,
            value: corrected,
            replace: { from, to },
          },
        }));
    await until(app, () => findings(app)[0]?.state === "ADOPTED");
    const cs = memory(app);
    const header = canonicalHeader(cs, store);
    const main = countStream({
      main: (_, n) =>
        n === 1
          ? [
              {
                type: "toolCall",
                id: id(),
                name: "memory_read",
                arguments: { source: "world", fact_id: live.id },
              },
            ]
          : n === 2
            ? [
                {
                  type: "toolCall",
                  id: id(),
                  name: "memory_update",
                  arguments: {
                    target_kind: "item",
                    target_id: item.item_id,
                    target_revision: 1,
                    change: "progress",
                    source_event_ids: [event],
                    source_quote: original,
                    interpretation: "stale copy",
                    obligation_scope: item.obligation_scope!,
                    text: original,
                  },
                },
              ]
            : textReply("Fixture ends."),
    });
    script.ordinary = main.stream;
    await input(app, "现在的封纸要求是什么？");
    const calls = main.calls
      .filter((c) => c.role === "main")
      .map((c) =>
        c.messages.map((m) =>
          contentText(
            (m as { content: Parameters<typeof contentText>[0] }).content,
          ),
        ),
      );
    assert.equal(calls.length, 3);
    assert(calls[0].includes(original));
    assert.equal(JSON.parse(calls[1].at(-1)!).fact_id, live.id);
    assert.match(calls[2].at(-1)!, /MEMORY_SOURCE_OUTSIDE_ACTIVE_BATCH/);
    assert.equal(deltas(app).length, 1);
    const target = (row: { item_id: string }) => row.item_id === item.item_id;
    for (const call of calls) {
      assert.equal(call.filter((text) => text === header).length, 1);
      const view = JSON.parse(
        call
          .find((text) => text === header)!
          .slice(WORKING_MEMORY_PREFIX.length),
      );
      assert.equal(view.items.find(target).summary, corrected);
      assert.equal(view.items.find(target).revision, 2);
      assert.equal(view.field_corrections.rows[0].field, "summary");
      assert.match(view.field_corrections.rows[0].superseded, /240/);
      assert.match(view.field_corrections.rows[0].replacement, /190/);
      assert.match(view.item_readback, /superseded/);
      assert.match(view.item_readback, /memory_state/);
    }
    // At the header ceiling the optional advice cannot displace a receipt.
    const filler = "x".repeat(
      MEMORY_LIMITS.headerBytes - Buffer.byteLength(header) + 1,
    );
    const full = canonicalHeader(
      {
        ...cs,
        items: cs.items.map((row) =>
          target(row) ? { ...row, goals: [...row.goals, filler] } : row,
        ),
      },
      store,
    );
    assert(Buffer.byteLength(full) <= MEMORY_LIMITS.headerBytes);
    const view = JSON.parse(full.slice(WORKING_MEMORY_PREFIX.length));
    assert.equal(view.item_readback, undefined);
    assert.equal(view.items.find(target).summary, corrected);
    assert.match(view.field_corrections.rows[0].replacement, /190/);
  }));
