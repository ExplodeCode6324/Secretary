import test from "node:test";
import assert from "node:assert/strict";
import { scenario } from "../issue21/helpers.ts";
import { testPostgres } from "../helpers/postgres.ts";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  replyStream,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import { base, id, now } from "../../../src/pi_secretary/src/store.ts";
import type {
  Input,
  MainPromptSnapshot,
  WorldAssertion,
  TaskResult,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  assembleMainRequest,
  boundMainRecall,
} from "../../../src/pi_secretary/src/main-system.ts";
import { selectMainLogRecall } from "../../../src/pi_secretary/src/main-memory.ts";
import { readLogSource } from "../../../src/pi_secretary/src/memory-sources.ts";
import { memoryToolResult } from "../../../src/pi_secretary/src/main-tools.ts";
import { contentText } from "@earendil-works/pi-ai";
import { toolPhase } from "../../../src/pi_secretary/src/activity.ts";

function oldInput(app: App, body: string) {
  const input: Input = {
    schema_version: 1,
    record_type: "Input",
    ...base(),
    session_id: app.host.sessionID,
    dedupe_key: id(),
    producer: "MASTER",
    state: "HANDLED",
    payload: app.store.put(body, "text/plain"),
    loop_id: null,
    received_at: now(),
    feedback_id: null,
  };
  const event = app.store.event(
    "input.accepted",
    input,
    { session_id: input.session_id, task_id: null, execution_id: null },
    "MASTER_UI",
  );
  app.store.commit([input], [event]);
  return event;
}
function ownerFact(app: App, value: string) {
  app.world!.ownerChange(
    {
      version: 1,
      batch_id: id(),
      changes: [
        {
          intent: "ASSERT",
          subject: "role:master",
          predicate: "preference.statement",
          value,
        },
      ],
    },
    { session_id: app.host.sessionID, task_id: null, execution_id: null },
  );
  return app.store.all<WorldAssertion>("WorldAssertion").at(-1)!;
}
async function tool(app: App, name: string, args: unknown) {
  const t = (app.host as any).tools(id()).find((t: any) => t.name === name)!;
  return JSON.parse(
    contentText((await t.execute(id(), args as never)).content),
  );
}

test("Main list/read works without PG; exact World filters and independent continuations are explicit", async () =>
  scenario(undefined, async (app) => {
    const a = ownerFact(app, "saffron protocol alpha");
    ownerFact(app, "saffron protocol beta");
    const event = oldInput(app, "saffron original archive");
    const result = await tool(app, "memory_search", {
      query: "saffron",
      limit: 1,
    });
    assert.equal(result.logs.status, "not_configured");
    assert.equal(result.facts.hits.length, 1);
    assert(result.facts.next_cursor);
    const second = await tool(app, "memory_search", {
      query: "saffron",
      limit: 1,
      world_cursor: result.facts.next_cursor,
    });
    assert.notEqual(second.facts.hits[0].fact_id, result.facts.hits[0].fact_id);
    await assert.rejects(
      tool(app, "memory_search", {
        query: "changed",
        world_cursor: result.facts.next_cursor,
      }),
      /CURSOR_MISMATCH/,
    );
    const filtered = await tool(app, "memory_search", {
      source: "world",
      query: "saffron",
      task_id: id(),
    });
    assert.deepEqual(filtered.facts.hits, []);
    const rows = await tool(app, "memory_list", {
      source: "log",
      event_kinds: ["input.accepted"],
    });
    assert(rows.rows.some((r: any) => r.event_id === event.event_id));
    const row = rows.rows.find((r: any) => r.event_id === event.event_id);
    assert.equal(
      (
        await tool(app, "memory_read", {
          source: "log",
          ref: row.ref,
          offset: 8,
          length: 8,
        })
      ).body,
      "original",
    );
    const fact = await tool(app, "memory_read", {
      source: "world",
      fact_id: a.id,
      length: 7,
    });
    assert.equal(fact.body, "saffron");
    assert.equal(fact.next_offset, 7);
    await assert.rejects(
      tool(app, "memory_list", {
        source: "world",
        event_kinds: ["input.accepted"],
      }),
      /UNSUPPORTED_SOURCE_FILTER/,
    );
    await assert.rejects(
      tool(app, "memory_search", {
        source: "log",
        query: "saffron",
        history: true,
      }),
      /UNSUPPORTED_SOURCE_FILTER/,
    );
    assert.equal(toolPhase("memory_list", {}), "正在列出记忆来源");
  }));

for (const mode of ["off", "shadow", "on"])
  testPostgres(
    `normal Main ${mode} freezes dual-source recall and actual injected identities`,
    async (dsn) => {
      const prior = process.env.SECRETARY_WORLD_RECALL,
        priorProfile = process.env.SECRETARY_WORLD_PROFILE;
      process.env.SECRETARY_WORLD_RECALL = mode;
      process.env.SECRETARY_WORLD_PROFILE = "off";
      const calls: AgentMessage[][] = [];
      try {
        await scenario(
          dsn,
          async (app) => {
            const event = oldInput(app, "saffron launch code was amber-73");
            const fact = ownerFact(app, "saffron launch code is now amber-91");
            await app.world!.memorySearch.catchUp();
            let queries = 0;
            const search = app.world!.memorySearch.search.bind(
              app.world!.memorySearch,
            );
            app.world!.memorySearch.search = async (options) => {
              queries++;
              return search(options);
            };
            app.host.accept("Remember previous saffron launch code");
            await app.host.drain();
            assert.equal(app.host.session.state, "IDLE");
            assert.equal(queries, mode === "off" ? 0 : 1);
            const snapshot = app.store
              .all<MainPromptSnapshot>("MainPromptSnapshot")
              .at(-1)!;
            const receipt = app.store.read<any>(snapshot.recall_ref!);
            const body = JSON.stringify(calls[0]);
            if (mode === "on") {
              assert(body.includes("amber-73"));
              assert(body.includes("amber-91"));
              assert(
                receipt.logs.injected.some(
                  (r: any) => r.event_id === event.event_id,
                ),
              );
              assert(receipt.injected_fact_ids.includes(fact.id));
              assert(
                receipt.world_selected.some(
                  (r: any) => r.fact_id === fact.id && r.ref,
                ),
              );
            } else {
              assert(!body.includes("amber-73"));
              assert(!body.includes("amber-91"));
              assert.deepEqual(receipt.logs.injected, []);
              assert.deepEqual(receipt.injected_fact_ids, []);
            }
            if (mode !== "off")
              assert(
                receipt.logs.reads.some(
                  (r: any) => r.event_id === event.event_id,
                ),
              );
            assert(
              !JSON.stringify(receipt.logs).includes("amber-73"),
              "observations do not duplicate private bodies",
            );
            assert(
              !contentText((calls[0][0] as any).content).includes("amber-73"),
            );
          },
          (model, context) => {
            calls.push(structuredClone(context.messages));
            return replyStream([{ type: "text", text: "ok" }], model);
          },
        );
      } finally {
        if (prior === undefined) delete process.env.SECRETARY_WORLD_RECALL;
        else process.env.SECRETARY_WORLD_RECALL = prior;
        if (priorProfile === undefined)
          delete process.env.SECRETARY_WORLD_PROFILE;
        else process.env.SECRETARY_WORLD_PROFILE = priorProfile;
      }
    },
  );

testPostgres(
  "automatic reads use original offsets, suppress resident/unrelated and current-batch content",
  async (dsn) =>
    scenario(dsn, async (app) => {
      const event = oldInput(app, "saffron launch code amber-73");
      await app.world!.memorySearch.catchUp();
      const resident = await selectMainLogRecall(
        app.store,
        app.world!.memorySearch,
        "Remember saffron launch code",
        "saffron launch code amber-73",
        [],
      );
      assert.equal(resident.text, "");
      assert(resident.reads.length);
      const current = await selectMainLogRecall(
        app.store,
        app.world!.memorySearch,
        "Remember saffron launch code",
        "",
        [event.event_id],
      );
      assert.deepEqual(current.reads, []);
      const noCue = await selectMainLogRecall(
        app.store,
        {
          search: async () => {
            throw Error("must not query");
          },
        },
        "Weather today",
        "",
        [],
      );
      assert.equal(noCue.status, "not_triggered");
      const unrelated = await selectMainLogRecall(
        app.store,
        app.world!.memorySearch,
        "Remember previous quantum astronomy",
        "",
        [],
      );
      assert.equal(unrelated.text, "");
      const task: TaskResult = {
        schema_version: 1,
        record_type: "TaskResult",
        ...base(),
        task_id: id(),
        execution_id: id(),
        scope_id: id(),
        outcome: "SUCCEEDED",
        summary: "saffron archive marker",
        limitations: [],
        evidence: [app.store.put("evidence")],
        artifacts: [],
        detail_ref: app.store.put("original detail starts here", "text/plain"),
        needs_action: false,
        verified_by: "NOT_VERIFIED",
        observed_at: now(),
      };
      const te = app.store.event(
        "execution.finished",
        task,
        {
          session_id: app.host.sessionID,
          task_id: task.task_id,
          execution_id: task.execution_id,
        },
        "EXECUTOR",
      );
      app.store.commit([task], [te]);
      await app.world!.memorySearch.catchUp();
      const expanded = await selectMainLogRecall(
        app.store,
        app.world!.memorySearch,
        "Remember saffron archive marker",
        "",
        [],
      );
      assert(
        expanded.reads.some(
          (r) => r.event_id === te.event_id && r.offset === 0,
        ),
      );
      assert.match(expanded.text, /original detail starts here/);
    }),
);

testPostgres(
  "natural multi-clause continuation reads separately relevant originals below half-query coverage",
  async (dsn) =>
    scenario(dsn, async (app) => {
      const original = oldInput(
        app,
        "北岬灯试验（北岬照明）：提交蓝图前必须保留两套手动旁路。",
      );
      const task: TaskResult = {
        schema_version: 1,
        record_type: "TaskResult",
        ...base(),
        task_id: id(),
        execution_id: id(),
        scope_id: id(),
        outcome: "SUCCEEDED",
        summary: "接头确认完毕",
        limitations: [],
        evidence: [app.store.put("synthetic execution evidence")],
        artifacts: [],
        detail_ref: app.store.put(
          "北岬灯试验（北岬照明）接插件原始检查：型号 NQ-47X。此为 Task 原件。",
          "text/plain",
        ),
        needs_action: false,
        verified_by: "NOT_VERIFIED",
        observed_at: now(),
      };
      const event = app.store.event(
        "execution.finished",
        task,
        {
          session_id: app.host.sessionID,
          task_id: task.task_id,
          execution_id: task.execution_id,
        },
        "EXECUTOR",
      );
      app.store.commit([task], [event]);
      await app.world!.memorySearch.catchUp();
      const recalled = await selectMainLogRecall(
        app.store,
        app.world!.memorySearch,
        "接着北岬照明，今天的图纸怎么收尾？接插件用哪款？",
        "",
        [],
      );
      for (const expected of [original.event_id, event.event_id]) {
        const hit = recalled.hits.find((h) => h.event_id === expected);
        assert(hit && hit.score > 0 && hit.score < 500000);
        assert(recalled.reads.some((r) => r.event_id === expected));
      }
      assert.match(recalled.text, /两套手动旁路/);
      assert.match(recalled.text, /NQ-47X/);
    }),
);

test("off preserves independent role profile; default recall remains shadow", async () =>
  scenario(undefined, async (app) => {
    const old = process.env.SECRETARY_WORLD_RECALL;
    delete process.env.SECRETARY_WORLD_RECALL;
    assert.equal(
      (await assembleMainRequest(app.store, "", "", "", false, undefined))
        .recall.recall_mode,
      "shadow",
    );
    process.env.SECRETARY_WORLD_RECALL = "off";
    try {
      const assembled = await assembleMainRequest(
        app.store,
        "",
        "",
        "Remember archive",
        false,
        {
          search: async () => {
            throw Error("off query");
          },
        },
      );
      assert.match(assembled.system, /MASTER derived profile/);
      assert.equal(assembled.turnContext, "");
    } finally {
      if (old === undefined) delete process.env.SECRETARY_WORLD_RECALL;
      else process.env.SECRETARY_WORLD_RECALL = old;
    }
  }));

test("nested capacity results preserve statuses and complete JSON continuation without losing oversized facts", async () =>
  scenario(undefined, async (app) => {
    const complete = {
      facts: {
        status: "ready",
        hits: [{ fact_id: id(), value: "世界😀".repeat(15000) }],
        next_cursor: "world-next",
      },
      logs: {
        status: "partial",
        hits: [
          {
            event_id: id(),
            snippet: "private log ".repeat(3000),
            offset: 20,
            read_offset: 20,
          },
        ],
        next_cursor: "log-next",
      },
    };
    const context = {
      ...app.host,
      model: { ...fixtureModel, contextWindow: 5000 },
      agent: undefined,
      history: () => [],
      store: app.store,
      sessionID: app.host.sessionID,
    };
    const packed = JSON.parse(
      contentText(memoryToolResult.call(context as any, complete).content),
    );
    assert(packed.continuation);
    assert.equal(packed.facts.status, "ready");
    assert.equal(packed.logs.status, "partial");
    let offset = 0,
      joined = "";
    do {
      const part = await tool(app, "memory_read", {
        ...packed.continuation,
        offset,
        length: 4000,
      });
      joined += part.body;
      offset = part.next_offset;
    } while (offset !== null);
    assert.deepEqual(JSON.parse(joined), complete);
    const other = app.store.event(
      "main.memory.continuation",
      { ref: app.store.put("secret") },
      { session_id: id(), task_id: null, execution_id: null },
    );
    app.store.commit([], [other]);
    await assert.rejects(
      tool(app, "memory_read", {
        source: "tool_result",
        event_id: other.event_id,
      }),
      /NOT_FOUND/,
    );
  }));

for (const phase of ["snapshot", "checkpoint"])
  testPostgres(
    `Main ${phase} process recovery reuses frozen Log reads without SQL or new selection`,
    async (dsn) => {
      const { spawnSync } = await import("node:child_process");
      const fs = await import("node:fs"),
        os = await import("node:os"),
        path = await import("node:path");
      const dir = fs.mkdtempSync(
        path.join(os.tmpdir(), "issue144-main-replay-"),
      );
      const child = spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "test_case/offline/issue144/helpers/main-crash.ts",
          dir,
          phase,
        ],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            SECRETARY_SNAPSHOT_DATABASE_URL: dsn,
            SECRETARY_WORLD_RECALL: "on",
            SECRETARY_WORLD_PROFILE: "off",
          },
        },
      );
      assert.equal(child.status, phase === "snapshot" ? 33 : 34, child.stderr);
      const seen: AgentMessage[][] = [];
      const app = await App.open(
        dir,
        {
          model: fixtureModel,
          stream: (m, c) => {
            seen.push(structuredClone(c.messages));
            return replyStream([{ type: "text", text: "recovered" }], m);
          },
        },
        dsn,
      );
      try {
        const snapshot = app.store
          .all<MainPromptSnapshot>("MainPromptSnapshot")
          .at(-1)!;
        const bytes = app.store.bytes(snapshot.recall_ref!);
        assert(app.store.read<any>(snapshot.recall_ref!).logs.injected.length);
        app.world!.memorySearch.search = async () => {
          throw Error("REPLAY_MUST_NOT_QUERY");
        };
        oldInput(app, "saffron historical secret replacement amber-99");
        await app.host.drain();
        assert.equal(app.host.session.state, "IDLE");
        assert.deepEqual(app.store.bytes(snapshot.recall_ref!), bytes);
        assert(JSON.stringify(seen).includes("amber-73"));
        assert(!JSON.stringify(seen).includes("amber-99"));
      } finally {
        await app.close();
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
  );

test("Settings repeated application freezes identical profile and recall evidence; new application sees change", async () =>
  scenario(undefined, async (app) => {
    const application = id(),
      host = app.host as any;
    const context = host.prepareSettingsContext(
      application,
      "Stable settings",
      1,
      [],
      1,
    );
    const first = app.store
      .all<MainPromptSnapshot>("MainPromptSnapshot")
      .at(-1)!;
    app.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.guideline",
            value: "Use explicit examples in saffron answers",
          },
        ],
      },
      { session_id: app.host.sessionID, task_id: null, execution_id: null },
    );
    const replay = host.prepareSettingsContext(
      application,
      "Stable settings",
      1,
      [],
      1,
    );
    assert.equal(
      app.store.all<MainPromptSnapshot>("MainPromptSnapshot").length,
      1,
    );
    assert.equal(replay.loop_id, first.id);
    assert.deepEqual(
      app.store.read<any>(context.raw_context)[0],
      app.store.read<any>(replay.raw_context)[0],
    );
    const next = host.prepareSettingsContext(id(), "Stable settings", 1, [], 1);
    assert.match(
      JSON.stringify(app.store.read(next.raw_context)),
      /explicit examples/,
    );
  }));

testPostgres(
  "shadow normal Main can proactively search both sources and expand an original through tool calls",
  async (dsn) => {
    let stage = 0;
    await scenario(
      dsn,
      async (app) => {
        const event = oldInput(app, "saffron proactive archive amber-73");
        ownerFact(app, "saffron current policy amber-91");
        await app.world!.memorySearch.catchUp();
        app.host.accept("Find saffron archive");
        await app.host.drain();
        assert.equal(app.host.session.state, "IDLE");
        const results = app.store
          .events("main.tool.result")
          .map((e) => app.store.read<any>(e.payload).result)
          .map((r) => JSON.parse(contentText(r.content)));
        assert(results[0].facts.hits.length);
        assert(
          results[0].logs.hits.some((h: any) => h.event_id === event.event_id),
        );
        assert.equal(results[1].body, "saffron proactive archive amber-73");
        assert.equal(results[1].ref.id, event.event_id);
      },
      (m, c) => {
        if (stage++ === 0)
          return replyStream(
            [
              {
                type: "toolCall",
                id: "search",
                name: "memory_search",
                arguments: { query: "saffron", mode: "lexical" },
              },
            ],
            m,
          );
        if (stage === 2) {
          const last = c.messages.at(-1) as any;
          const result = JSON.parse(contentText(last.content));
          const hit = result.logs.hits.find((h: any) =>
            h.snippet.includes("amber-73"),
          );
          return replyStream(
            [
              {
                type: "toolCall",
                id: "read",
                name: "memory_read",
                arguments: {
                  source: "log",
                  ref: hit.ref,
                  offset: hit.read_offset,
                },
              },
            ],
            m,
          );
        }
        return replyStream(
          [{ type: "text", text: "Verified original amber-73" }],
          m,
        );
      },
    );
  },
);

testPostgres(
  "optional automatic recall defers to request capacity and records actual injection separately",
  async (dsn) =>
    scenario(dsn, async (app) => {
      const prior = process.env.SECRETARY_WORLD_RECALL,
        profile = process.env.SECRETARY_WORLD_PROFILE;
      process.env.SECRETARY_WORLD_PROFILE = "off";
      process.env.SECRETARY_WORLD_RECALL = "on";
      try {
        oldInput(app, "saffron launch code amber-73");
        ownerFact(app, "saffron launch code amber-91");
        await app.world!.memorySearch.catchUp();
        const assembled = await assembleMainRequest(
          app.store,
          "",
          "",
          "Remember saffron launch code",
          false,
          app.world!.memorySearch,
        );
        assert(assembled.recall.logs.injected.length);
        assert(assembled.recall.injected_fact_ids.length);
        const bounded = boundMainRecall(
          assembled,
          (turn) =>
            !turn.includes("<log-recall-data>") &&
            !turn.includes("<world-recall-data>"),
        );
        assert.equal(bounded.recall.injection_capacity_deferred, true);
        assert.deepEqual(bounded.recall.logs.injected, []);
        assert.deepEqual(bounded.recall.injected_fact_ids, []);
        assert(bounded.recall.logs.reads.length);
        assert(bounded.recall.logs.selected.length);
        assert.equal(bounded.turnContext, "");
        assert(
          assembled.turnContext.includes("amber-73"),
          "do not mutate original receipt",
        );
      } finally {
        if (prior === undefined) delete process.env.SECRETARY_WORLD_RECALL;
        else process.env.SECRETARY_WORLD_RECALL = prior;
        if (profile === undefined) delete process.env.SECRETARY_WORLD_PROFILE;
        else process.env.SECRETARY_WORLD_PROFILE = profile;
      }
    }),
);

test("Main rejects unsupported read selectors and World slice never duplicates the full body", async () =>
  scenario(undefined, async (app) => {
    const fact = ownerFact(app, "saffron-" + "x".repeat(3000));
    const slice = await tool(app, "memory_read", {
      source: "world",
      fact_id: fact.id,
      length: 7,
    });
    assert.equal(slice.body, "saffron");
    assert.equal(slice.fact.value, undefined);
    assert.equal(slice.next_offset, 7);
    const searched = await tool(app, "memory_search", {
      source: "world",
      query: "saffron",
      mode: "lexical",
    });
    assert(
      searched.facts.hits.some((row: any) => row.fact_id === fact.id),
      "renderer budget must not erase oversized search hits",
    );
    await assert.rejects(
      tool(app, "memory_read", {
        source: "world",
        fact_id: fact.id,
        topic: "ignored",
      }),
      /UNSUPPORTED_SOURCE_FILTER/,
    );
    await assert.rejects(
      tool(app, "memory_read", {
        source: "log",
        event_id: id(),
        history: true,
      }),
      /UNSUPPORTED_SOURCE_FILTER/,
    );
    await assert.rejects(
      tool(app, "memory_search", {
        source: "world",
        query: "saffron",
        ignored: true,
      }),
      /UNSUPPORTED_SOURCE_FILTER/,
    );
  }));

test("capacity continuation revalidates authoritative source availability before exposing saved bytes", async () =>
  scenario(undefined, async (app) => {
    const event = oldInput(app, "private archive ".repeat(1000));
    const row = readLogSource(app.store, event.event_id, 0, 4000);
    const context = {
      ...app.host,
      model: { ...fixtureModel, contextWindow: 5000 },
      agent: undefined,
      history: () => [],
      store: app.store,
      sessionID: app.host.sessionID,
    };
    const packed = JSON.parse(
      contentText(
        memoryToolResult.call(context as any, {
          source: "log",
          status: "ready",
          rows: Array.from({ length: 10 }, () => row),
        }).content,
      ),
    );
    assert(packed.continuation);
    const fs = await import("node:fs"),
      path = await import("node:path");
    const input = app.store.read<Input>(event.payload);
    fs.rmSync(path.join(app.store.dir, input.payload.path));
    await assert.rejects(
      tool(app, "memory_read", packed.continuation),
      /SOURCE_UNAVAILABLE: missing_cas/,
    );
  }));
