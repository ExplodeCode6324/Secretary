import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { App } from "../../../../src/pi_secretary/src/app.ts";
import { streamBudgets } from "../../../../src/pi_secretary/src/budget.ts";
import type {
  CompactionJob,
  Context,
  Execution,
  MaintenanceCycle,
  MemoryExtractionJob,
  ModelCall,
} from "../../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
} from "../../../../src/pi_secretary/src/model.ts";
import {
  hash,
  id,
  revise,
  Store,
} from "../../../../src/pi_secretary/src/store.ts";
import { testPostgres } from "../../helpers/postgres.ts";
import { reviews, tick } from "../../issue145/helpers/wp4.ts";
import { context, setEnv } from "../a/helpers.ts";
import { durableStream } from "../../../../src/pi_secretary/src/transport.ts";

// Model the previous record shapes at first publication. Never edit journal or CAS.
function legacyWriter(store: Store) {
  const commit = store.commit.bind(store);
  store.commit = ((records, ...args) => {
    commit(
      records.map((row) => {
        if (row.record_type === "Context" && row.request_budget) {
          const { generation_policy, ...budget } = row.request_budget;
          return { ...row, request_budget: budget };
        }
        if (row.record_type === "ModelCall") {
          const { request_slot_id, ...call } = row;
          return call;
        }
        return row;
      }),
      ...args,
    );
  }) as Store["commit"];
}

for (const role of [
  "task",
  "summary",
  "extraction",
  "alignment",
  "settled",
] as const)
  testPostgres(
    "runtime change with legacy model requests: " + role,
    async (dsn, t) => {
      setEnv(t, { SECRETARY_ALIGNMENT_PERIOD_SECONDS: "120" });
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "i189-upgrade-"));
      let sends = 0;
      let app: App | undefined;
      t.after(async () => {
        await app?.close();
        fs.rmSync(dir, { recursive: true, force: true });
      });
      const open = () =>
        App.open(
          dir,
          {
            model: fixtureModel,
            stream(m, c, o) {
              sends++;
              const current = streamBudgets.get(c)!.role;
              if (current === role) {
                if (role === "task")
                  return replyStream(
                    [
                      {
                        type: "toolCall",
                        id: id(),
                        name: "request_decision",
                        arguments: { question: "Choose one" },
                      },
                    ],
                    m,
                  );
                if (role === "summary" || role === "extraction")
                  return replyStream([{ type: "text", text: "invalid" }], m);
              }
              return fixtureStream(m, c, o);
            },
          },
          dsn,
        );
      app = await open();
      const { store, host, scheduler } = app;
      legacyWriter(store);
      if (role === "summary" || role === "extraction" || role === "settled") {
        host.accept("Keep one observation.");
        await host.drain();
        await host.compact();
        const [cycle] = store.all<MaintenanceCycle>("MaintenanceCycle");
        assert.equal(
          cycle.state,
          role === "settled" ? "COMPLETE" : "PENDING",
          cycle.reason ?? "",
        );
        if (role === "summary")
          assert(
            store
              .all<CompactionJob>("CompactionJob")
              .some((j) => j.state === "FAILED" && j.next_attempt_at),
          );
        if (role === "extraction")
          assert(
            store
              .all<MemoryExtractionJob>("MemoryExtractionJob")
              .some((j) => j.state === "FAILED" && j.next_attempt_at),
          );
      }
      if (role === "alignment" || role === "settled") {
        host.alignmentRunner = async (ctx) => {
          await ctx.judge([
            { role: "user", timestamp: 1, content: "Check the observation." },
          ]);
          return role === "alignment"
            ? { yield: true }
            : { publish: () => ({ state: "NO_CHANGE" }) };
        };
        await tick(app);
        assert.equal(
          reviews(app).at(-1)?.state,
          role === "settled" ? "NO_CHANGE" : "VALIDATING",
        );
      }
      if (role === "task" || role === "settled") {
        scheduler.propose("Record the observation", id(), host.sessionID, {
          acceptance: ["acknowledge"],
        });
        scheduler.tick();
        await scheduler.idle();
        assert.equal(
          store.all<Execution>("Execution")[0].state,
          role === "settled" ? "SUCCEEDED" : "WAIT_DECISION",
        );
      }
      const calls = store.all<ModelCall>("ModelCall");
      assert(calls.length && calls.every((c) => c.state === "RESPONSE_SAVED"));
      const contexts = calls.map((c) =>
        store.get<Context>("Context", c.context_id),
      );
      assert(contexts.every((c) => !c.request_budget?.generation_policy));
      const before = sends;
      const previous = hash("legacy-runtime");
      store.commit([revise(host.session, { runtime_settings_hash: previous })]);
      await app.close();
      app = undefined;
      if (role === "settled") {
        assert.equal(
          new Set(contexts.map((c) => c.request_budget!.role)).size,
          5,
        );
        app = await open();
        assert.equal(
          app.store.events("settings.runtime_change_queued").length,
          1,
        );
        await app.settings.tick();
        assert.equal(app.settings.blocked, false);
        await app.close();
        app = await open();
        assert.equal(
          app.store.events("settings.runtime_change_queued").length,
          1,
        );
        for (const c of [...contexts, ...calls])
          assert.deepEqual(app.store.get(c.record_type, c.id), c);
        await app.close();
        app = undefined;
        return;
      }
      await assert.rejects(async () => {
        app = await open();
      }, /SETTINGS_RECOVERY_REQUIRES_ORIGINAL_RUNTIME/);
      assert.equal(sends, before);
      const checked = await Store.open(dir);
      try {
        assert.equal(
          checked.events("settings.runtime_change_queued").length,
          0,
        );
        assert.equal(checked.all("SettingsApplication").length, 0);
        assert.equal(
          checked.get<typeof host.session>("Session", host.sessionID)
            .runtime_settings_hash,
          previous,
        );
        assert.deepEqual(checked.all("ModelCall"), calls);
        for (const c of contexts)
          assert.deepEqual(checked.get("Context", c.id), c);
      } finally {
        await checked.close();
      }
    },
  );

for (const state of ["PREPARED", "IN_FLIGHT"] as const)
  test(
    "upgrade cannot skip an unlinked legacy " + state + " call",
    async (t) => {
      setEnv(t, {});
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "i189-unlinked-"));
      let app: App | undefined = await App.open(dir);
      t.after(async () => {
        await app?.close();
        fs.rmSync(dir, { recursive: true, force: true });
      });
      const { store, host } = app;
      legacyWriter(store);
      const stream = durableStream(
        store,
        () => assert.fail("unexpected send"),
        {
          session_id: host.sessionID,
          task_id: null,
          execution_id: null,
        },
        id(),
        "COMPACTION",
        {
          role: "extraction",
          onPrepared() {
            throw Error("INTERRUPT");
          },
        },
      );
      await assert.rejects(
        Promise.resolve(stream(host.model, context)),
        /INTERRUPT/,
      );
      const [call] = store.all<ModelCall>("ModelCall");
      assert.equal(call.state, "PREPARED");
      if (state === "IN_FLIGHT")
        store.commit([
          revise(call, { state, started_at: new Date().toISOString() }),
        ]);
      store.commit([
        revise(host.session, { runtime_settings_hash: hash("legacy-runtime") }),
      ]);
      const before = store.all("ModelCall");
      await app.close();
      app = undefined;
      await assert.rejects(
        async () => {
          app = await App.open(dir);
        },
        new RegExp("SETTINGS_RECOVERY_REQUIRES_ORIGINAL_RUNTIME.*" + call.id),
      );
      const checked = await Store.open(dir);
      try {
        assert.equal(
          checked.events("settings.runtime_change_queued").length,
          0,
        );
        assert.deepEqual(checked.all("ModelCall"), before);
      } finally {
        await checked.close();
      }
    },
  );
