import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { scenario as baseScenario } from "../issue21/helpers.ts";
import { testPostgres } from "../helpers/postgres.ts";
import { diagnosticsQuery } from "../../../src/pi_secretary/src/diagnostics.ts";
import { validate } from "../../../src/pi_secretary/src/api/protocol.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import {
  base,
  hash,
  id,
  now,
  revise,
} from "../../../src/pi_secretary/src/store.ts";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type {
  MainPromptSnapshot,
  Input,
  CompactionJob,
  TaskResult,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { DiagnosticsRecall } from "../../../src/pi_secretary/src/api/contracts.ts";
import { contentText } from "@earendil-works/pi-ai";
import {
  fixtureStream,
  type StreamFn,
  replyStream,
} from "../../../src/pi_secretary/src/model.ts";
// Deterministic provider fixture invokes the actual durable onPayload hook.
// This records a fixture wire body; no real provider/network semantics claimed.
const scenario = (
  dsn: string | undefined,
  run: Parameters<typeof baseScenario>[1],
  stream: StreamFn = fixtureStream,
) =>
  baseScenario(dsn, run, async (model, context, options) => {
    await options?.onPayload?.(
      {
        model: model.id,
        max_tokens: options.maxTokens,
        messages: context.messages.map((m) => ({
          role: m.role === "toolResult" ? "tool" : m.role,
          ...(m.role === "toolResult" ? { tool_call_id: m.toolCallId } : {}),
          content: "content" in m ? contentText(m.content) : "",
        })),
      },
      model,
    );
    return stream(model, context, options);
  });
const query = (app: App, params: Record<string, string> = {}) => {
  const v = diagnosticsQuery(
    app,
    "diagnostics/recall",
    new URLSearchParams(params),
  );
  validate("DiagnosticsRecall", v);
  return v as DiagnosticsRecall;
};
const all = (app: App, params: Record<string, string>) => {
  const items: DiagnosticsRecall["items"] = [];
  let cursor: string | null = null;
  do {
    const p = query(app, {
      ...params,
      limit: "3",
      ...(cursor ? { cursor } : {}),
    });
    items.push(...p.items);
    cursor = p.next_cursor;
  } while (cursor);
  return items;
};
const stamp = (app: App) => [
  app.store.sequence,
  app.store.eventSequence,
  app.store.digest,
];
const SECRET = "PRIVATE_BODY_QUERY_SECRET";
function original(app: App) {
  const input: Input = {
    schema_version: 1,
    record_type: "Input",
    ...base(),
    session_id: app.host.sessionID,
    dedupe_key: id(),
    producer: "MASTER",
    state: "HANDLED",
    payload: app.store.put("saffron launch code " + SECRET, "text/plain"),
    loop_id: null,
    received_at: now(),
    feedback_id: null,
  };
  const e = app.store.event(
    "input.accepted",
    input,
    { session_id: input.session_id, task_id: null, execution_id: null },
    "MASTER_UI",
  );
  app.store.commit([input], [e]);
  return e;
}
for (const mode of ["off", "shadow", "on"])
  testPostgres(
    `recall diagnostics: normal Main ${mode} preserves source evidence and final request linkage`,
    async (dsn) => {
      const old = [
        process.env.SECRETARY_WORLD_RECALL,
        process.env.SECRETARY_WORLD_PROFILE,
      ];
      process.env.SECRETARY_WORLD_RECALL = mode;
      process.env.SECRETARY_WORLD_PROFILE = "off";
      try {
        await scenario(dsn, async (app) => {
          const event = original(app);
          await app.world!.memorySearch.catchUp();
          app.host.accept("Remember saffron launch code");
          await app.host.drain();
          const owner = query(app, { kind: "main" }).items.at(-1)!;
          assert.equal(owner.metadata.recall_mode, mode);
          const before = stamp(app);
          const search = app.world!.memorySearch.search,
            catchUp = app.world!.memorySearch.catchUp;
          app.world!.memorySearch.search = async () => {
            throw Error("DIAGNOSTICS_SEARCH_FORBIDDEN");
          };
          app.world!.memorySearch.catchUp = async () => {
            throw Error("DIAGNOSTICS_REFRESH_FORBIDDEN");
          };
          try {
            const rows = all(app, {
              id: owner.metadata.id!,
              view: "observations",
            });
            const reads = rows.filter((r) => r.category === "log.read");
            assert.equal(
              reads.some((r) => r.metadata.event_id === event.event_id),
              mode !== "off",
            );
            assert.equal(
              rows.some((r) => r.category === "log.injected"),
              mode === "on",
            );
            if (mode !== "off") {
              assert.equal(reads[0].metadata.offset, 0);
              assert(reads[0].metadata.ref);
            }
            const requests = all(app, {
              id: owner.metadata.id!,
              view: "requests",
            });
            assert(requests.length);
            assert(
              requests.every(
                (r) => r.reference && r.metadata.request_status === "available",
              ),
            );
            if (mode === "on")
              assert(
                requests.some(
                  (r) =>
                    r.metadata.carrier_status === "verified_in_final_payload",
                ),
              );
            assert(!JSON.stringify([owner, rows, requests]).includes(SECRET));
            assert.deepEqual(stamp(app), before);
          } finally {
            app.world!.memorySearch.search = search;
            app.world!.memorySearch.catchUp = catchUp;
          }
        });
      } finally {
        for (const [i, key] of [
          "SECRETARY_WORLD_RECALL",
          "SECRETARY_WORLD_PROFILE",
        ].entries())
          if (old[i] === undefined) delete process.env[key];
          else process.env[key] = old[i];
      }
    },
  );

test("recall diagnostics bound pages, preserve partial/unavailable distinctions, reject stale/cross-filter cursors and missing CAS", async () =>
  scenario(undefined, async (app, reopen) => {
    app.host.accept("base");
    await app.host.drain();
    const snapshot = app.store
      .all<MainPromptSnapshot>("MainPromptSnapshot")
      .at(-1)!;
    const statuses = [
      "off",
      "not_triggered",
      "not_configured",
      "index_lag",
      "partial",
      "no_hit",
      "ready",
    ];
    for (const status of statuses) {
      const ref = app.store.put({
        status,
        profile_mode: "off",
        recall_mode: "shadow",
        text: SECRET,
        query: SECRET,
        logs: {
          status,
          trigger: "historical_dependency",
          query_hash: hash(SECRET),
          indexed_journal_sequence: 0,
          complete: status === "no_hit",
          next_cursor: "PRIVATE_CURSOR",
          range: {
            journal_sequence: 1,
            filter_digest: hash(SECRET),
            filters: { query: SECRET },
          },
          hits: Array.from({ length: 25 }, (_, n) => ({
            event_id: `event-${n}`,
            snippet: SECRET,
            body: SECRET,
            offset: n,
            ref: { version: 1, source: "log", id: `event-${n}`, revision: 1 },
          })),
          reads: [
            {
              event_id: "read",
              status: "sliced",
              offset: 4,
              next_offset: 9,
              total_length: 50,
              original_event_ids: ["original"],
              current: { status: "SUPERSEDED", revision: 2, effective: false },
            },
          ],
          injected: [],
        },
      });
      app.store.commit([{ ...snapshot, ...base(), recall_ref: ref }]);
    }
    const owners = all(app, { kind: "main" });
    for (const status of statuses)
      assert(owners.some((o) => o.metadata.status === status));
    const owner = owners.at(-1)!.metadata.id!;
    const p = query(app, { id: owner, view: "observations", limit: "1" });
    assert(p.next_cursor);
    assert.throws(
      () => query(app, { id: owner, view: "requests", cursor: p.next_cursor! }),
      /STALE_OR_INVALID_CURSOR/,
    );
    const rows = all(app, { id: owner, view: "observations" });
    assert.equal(rows.filter((r) => r.category === "log.query.hit").length, 25);
    assert.equal(
      rows.find((r) => r.category === "log.read")!.metadata.next_offset,
      9,
    );
    assert(!JSON.stringify(rows).includes(SECRET));
    assert(!JSON.stringify(rows).includes("PRIVATE_CURSOR"));
    assert.equal(
      rows.find((r) => r.category === "log.query")!.metadata.has_more,
      true,
    );
    app.host.accept("advance watermark");
    assert.throws(
      () =>
        query(app, { id: owner, view: "observations", cursor: p.next_cursor! }),
      /STALE_OR_INVALID_CURSOR/,
    );
    const record = app.store.get<MainPromptSnapshot>(
        "MainPromptSnapshot",
        owner,
      ),
      ref = record.recall_ref!;
    const file = path.join(app.store.dir, ref.path),
      bytes = fs.readFileSync(file);
    fs.unlinkSync(file);
    try {
      assert.equal(
        query(app, { id: owner }).items[0].metadata.reference_status,
        "unavailable",
      );
      assert.equal(
        query(app, { id: owner, view: "observations" }).status,
        "unavailable",
      );
    } finally {
      fs.writeFileSync(file, bytes);
    }
    const restarted = await reopen();
    assert.deepEqual(all(restarted, { id: owner, view: "observations" }), rows);
  }));

test("recall route is owner-only, read-only and validates query contract", async () =>
  scenario(undefined, async (app) => {
    app.host.accept(SECRET);
    await app.host.drain();
    const server = await serveCore(app, 0, undefined, { pump: false });
    try {
      const url = server.endpoint.url + "/api/v1/diagnostics/recall";
      assert.equal((await fetch(url)).status, 401);
      const before = stamp(app);
      const response = await fetch(url, {
        headers: { Authorization: "Bearer " + server.endpoint.token },
      });
      assert.equal(response.status, 200);
      const body = ((await response.json()) as any).data;
      validate("DiagnosticsRecall", body);
      assert(!JSON.stringify(body).includes(SECRET));
      assert.deepEqual(stamp(app), before);
      for (const params of [
        { view: "requests" },
        { kind: "invalid" },
        { limit: "21" },
        { query: SECRET },
      ] as Record<string, string>[])
        assert.throws(() => query(app, params), /INVALID_/);
      assert.throws(
        () =>
          diagnosticsQuery(
            app,
            "diagnostics/recall",
            new URLSearchParams("limit=1&limit=2"),
          ),
        /INVALID_QUERY/,
      );
    } finally {
      await server.close();
    }
  }));

test("maintenance supplement selection, slices, progress and summary calls remain independently observable", async () =>
  scenario(undefined, async (app) => {
    app.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            value: "Master background " + SECRET,
          },
        ],
      },
      { session_id: app.host.sessionID, task_id: null, execution_id: null },
    );
    app.host.accept("Master " + SECRET);
    await app.host.drain();
    await app.host.compact();
    const job = app.store
      .all<CompactionJob>("CompactionJob")
      .findLast((j) => j.mode === "WORKING_MEMORY")!;
    assert.equal(job.state, "COMMITTED");
    assert(job.supplement_ref);
    const owner = query(app, { id: job.id }).items[0];
    assert.equal(owner.metadata.kind, "maintenance");
    const before = stamp(app);
    const originals = {
      put: app.store.put,
      commit: app.store.commit,
      all: app.store.all,
    };
    app.store.put = (() => {
      throw Error("DIAGNOSTICS_WRITE_FORBIDDEN");
    }) as typeof app.store.put;
    app.store.commit = (() => {
      throw Error("DIAGNOSTICS_WRITE_FORBIDDEN");
    }) as typeof app.store.commit;
    app.store.all = (() => {
      throw Error("DIAGNOSTICS_SCAN_FORBIDDEN");
    }) as typeof app.store.all;
    try {
      const observations = all(app, { id: job.id, view: "observations" });
      assert(observations.some((r) => r.category === "supplement.entry"));
      assert(
        observations.some(
          (r) =>
            r.category === "supplement.slice" &&
            r.reference &&
            r.metadata.ref?.source === "log",
        ),
      );
      assert(
        observations.some(
          (r) => r.category === "summary.progress" && r.reference,
        ),
      );
      const requests = all(app, { id: job.id, view: "requests" });
      assert(requests.length);
      assert(requests.every((r) => r.metadata.kind === "summary"));
      assert(
        requests.some(
          (r) =>
            r.metadata.carrier_status ===
            "verified_supplement_in_final_payload",
        ),
        JSON.stringify({
          requests,
          progress: observations.find((r) => r.category === "summary.progress"),
        }),
      );
      assert(!JSON.stringify([owner, observations, requests]).includes(SECRET));
      assert.deepEqual(stamp(app), before);
    } finally {
      Object.assign(app.store, originals);
    }
  }));

test("proactive tool read receipt joins its actual downstream final payload", async () => {
  let step = 0;
  await scenario(
    undefined,
    async (app) => {
      original(app);
      app.host.accept("inspect history");
      await app.host.drain();
      const owner = query(app, { kind: "tool" }).items[0];
      assert(owner);
      assert.equal(owner.metadata.tool_name, "memory_list");
      const rows = all(app, { id: owner.metadata.id!, view: "observations" });
      assert(
        rows.some((r) => r.category === "tool.result.hit"),
        JSON.stringify(rows),
      );
      const requests = all(app, { id: owner.metadata.id!, view: "requests" });
      assert(
        requests.some(
          (r) =>
            r.metadata.carrier_status ===
            "verified_tool_result_in_final_payload",
        ),
      );
      assert(!JSON.stringify([owner, rows, requests]).includes(SECRET));
    },
    (model) =>
      replyStream(
        step++ === 0
          ? [
              {
                type: "toolCall",
                id: "read-test",
                name: "memory_list",
                arguments: { source: "log", event_kinds: ["input.accepted"] },
              },
            ]
          : [{ type: "text", text: "done" }],
        model,
      ),
  );
});

test("typed Task original read keeps diagnostic owner classification separate from source kind", async () => {
  let step = 0,
    eventID = "";
  await scenario(
    undefined,
    async (app) => {
      const result: TaskResult = {
        schema_version: 1,
        record_type: "TaskResult",
        ...base(),
        task_id: id(),
        execution_id: id(),
        scope_id: id(),
        outcome: "SUCCEEDED",
        summary: "detail omitted",
        limitations: [],
        evidence: [app.store.put("fixture")],
        artifacts: [],
        detail_ref: app.store.put(SECRET, "text/plain"),
        needs_action: false,
        verified_by: "NOT_VERIFIED",
        observed_at: now(),
      };
      const event = app.store.event(
        "execution.finished",
        result,
        {
          session_id: app.host.sessionID,
          task_id: result.task_id,
          execution_id: result.execution_id,
        },
        "EXECUTOR",
      );
      app.store.commit([result], [event]);
      eventID = event.event_id;
      app.host.accept("inspect the Task original");
      await app.host.drain();
      const owner = query(app, { kind: "tool" }).items.find(
        (r) => r.metadata.tool_name === "memory_read",
      )!;
      assert(owner);
      assert.equal(owner.metadata.kind, "tool");
      assert(
        app.store.eventById(owner.metadata.id!),
        "owner ID remains the receipt event ID",
      );
      const before = stamp(app);
      const rows = all(app, {
        kind: owner.metadata.kind!,
        id: owner.metadata.id!,
        view: "observations",
      });
      const source = rows.find((r) => r.category === "tool.result")!;
      assert.equal(source.metadata.kind, "task");
      assert.equal(source.metadata.event_id, eventID);
      assert.equal(source.metadata.status, "ready");
      const requests = all(app, {
        kind: owner.metadata.kind!,
        id: owner.metadata.id!,
        view: "requests",
      });
      assert(
        requests.some(
          (r) =>
            r.metadata.carrier_status ===
            "verified_tool_result_in_final_payload",
        ),
      );
      assert(!JSON.stringify([owner, rows, requests]).includes(SECRET));
      assert.deepEqual(stamp(app), before);
    },
    (model) =>
      replyStream(
        step++ === 0
          ? [
              {
                type: "toolCall",
                id: "typed-task-read",
                name: "memory_read",
                arguments: { source: "log", event_id: eventID },
              },
            ]
          : [{ type: "text", text: "done" }],
        model,
      ),
  );
});
