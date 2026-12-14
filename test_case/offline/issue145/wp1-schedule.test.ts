import test from "node:test";
import { assertDue, stagedApp, waitForStage } from "./helpers/stages.ts";
import { refused } from "./helpers/http-refusal.ts";
import { assertBelowMaintenance, maintenanceModel } from "./helpers/wp4.ts";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { App } from "../../../src/pi_secretary/src/app.ts";
import type {
  AlignmentJob,
  CompactionJob,
  ModelCall,
  AlignmentSweep,
  AlignmentFinding,
  Context,
  Input,
  SettingsApplication,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import {
  alignmentPeriod,
  alignmentSchedule,
} from "../../../src/pi_secretary/src/memory-alignment-schedule.ts";
import { alignmentPublication } from "../../../src/pi_secretary/src/memory-alignment-frame.ts";
import {
  AlignmentStale,
  type AlignmentRunner,
} from "../../../src/pi_secretary/src/memory-alignment-contract.ts";
import { maintenanceControl } from "../../../src/pi_secretary/src/maintenance-control.ts";
import { coreIdentity } from "../../../src/pi_secretary/src/core-identity.ts";
import {
  budgetConfig,
  requestBudget,
} from "../../../src/pi_secretary/src/budget.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import { base, id, revise, hash } from "../../../src/pi_secretary/src/store.ts";
import { emptySettings } from "../../../src/pi_secretary/src/settings-payload.ts";
import { getInstructions } from "../../../src/pi_secretary/src/instructions.ts";

const period = "SECRETARY_ALIGNMENT_PERIOD_SECONDS";
const schedule = (app: App) => alignmentSchedule(app.store, app.host.sessionID);
const job = (app: App) =>
  app.store.get<AlignmentJob>(
    "AlignmentJob",
    schedule(app).owner_job_id ?? schedule(app).last_job_id!,
  );
function unblock(app: App) {
  const { store, host } = app,
    failed = job(app);
  const call = failed.call_id
    ? store.get<ModelCall>("ModelCall", failed.call_id)
    : null;
  return maintenanceControl(
    store,
    fixtureModel,
    host.sessionID,
    { kind: "local-owner", owner_id: coreIdentity(store).owner_id },
    id(),
    {
      action: "retry_alignment",
      alignment_job_id: failed.id,
      expected_job_revision: failed.revision,
      note: "Checked the isolated journal",
      ...(call
        ? {
            mode: "reconcile_interruption",
            call_id: call.id,
            expected_call_revision: call.revision,
            request_sha256: call.request.sha256,
            payload_event_id: null,
            payload_sha256: null,
            acknowledge_unresolved_debit: true,
          }
        : { mode: "retry_local" }),
    },
  );
}
const memory = (app: App) =>
  app.store.get("Consciousness", app.host.session.consciousness_id);
const tick = async (app: App) => {
  await app.pump();
  await app.host.settingsIdle();
};
const unchanged = { publish: () => ({ state: "NO_CHANGE" as const }) };
const messages = [
  { role: "user" as const, content: "deterministic fixture", timestamp: 0 },
];
const signal = () => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => (release = resolve));
  return { wait, release };
};

async function fixture(
  run: (
    open: (
      seconds?: string,
      stream?: StreamFn,
      model?: typeof fixtureModel,
    ) => Promise<App>,
    dir: string,
  ) => Promise<void>,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue145-wp1-"));
  const previous = process.env[period];
  let app: App | undefined;
  const set = (value?: string) => {
    if (value === undefined) delete process.env[period];
    else process.env[period] = value;
  };
  try {
    set("10");
    await run(async (seconds, stream = fixtureStream, model = fixtureModel) => {
      await app?.close();
      app = undefined;
      set(seconds);
      app = await App.open(dir, { model, stream });
      return app;
    }, dir);
  } finally {
    await app?.close();
    set(previous);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("period validation precedes Store creation; absence never schedules, extreme legal seconds retain exact boundary", () =>
  fixture(async (open, dir) => {
    for (const value of [
      "",
      "0",
      "-1",
      "1.5",
      "Infinity",
      "NaN",
      "9007199254740992",
    ]) {
      await assert.rejects(
        open(value),
        /BUDGET_CONFIG_INVALID: SECRETARY_ALIGNMENT_PERIOD_SECONDS/,
      );
      assert.deepEqual(fs.readdirSync(dir), []);
    }
    const app = await open();
    assert.equal(schedule(app).state, "not_configured");
    retryRuntime.set(app.store, { now: () => Date.now() + 86400000 });
    app.host.alignmentRunner = async () => assert.fail("disabled");
    await tick(app);
    assert.equal(schedule(app).pending, null);
    assert.equal(app.store.all("AlignmentJob").length, 0);
    const long = await open(String(Number.MAX_SAFE_INTEGER));
    assert.equal(alignmentPeriod(), Number.MAX_SAFE_INTEGER);
    assert.equal(
      BigInt(schedule(long).next_due_ms!),
      BigInt(Date.parse(schedule(long).anchor_at!)) +
        BigInt(Number.MAX_SAFE_INTEGER) * 1000n,
    );
  }));

test("busy Main, jump forward/backward, disabled restart and reconfiguration preserve first due and stable memory", () =>
  fixture(async (open) => {
    const entered = signal(),
      barrier = signal();
    const app = await open("10", async (...args) => {
      entered.release();
      await barrier.wait;
      return fixtureStream(...args);
    });
    const at = Date.parse(schedule(app).next_due_at!);
    let ms = at - 1;
    retryRuntime.set(app.store, { now: () => ms });
    app.host.accept("fixture input");
    const draining = app.host.drain();
    await entered.wait;
    try {
      await app.pump();
      assert.equal(schedule(app).pending, null);
      ms = at;
      await app.pump();
      const first = schedule(app).pending!;
      ms += 50005;
      await app.pump();
      const merged = schedule(app);
      assert.equal(merged.pending?.id, first.id);
      assert.equal(merged.pending?.first_due_at, new Date(at).toISOString());
      assert.equal(
        merged.pending?.last_due_at,
        new Date(at + 50000).toISOString(),
      );
      assert.equal(merged.pending?.coalesced, 5);
      assert.equal(Date.parse(merged.next_due_at!), at + 60000);
      ms = at - 100000;
      await app.pump();
      assert.deepEqual(schedule(app), merged);
      assert.equal(app.store.all("AlignmentJob").length, 0);
      // Start the shutdown while Main still owns the boundary. With the
      // default product runner, releasing Main first would consume this due.
      app.host.beginClose();
    } finally {
      barrier.release();
    }
    await draining;
    const pending = schedule(app).pending;
    assert(pending);
    const disabled = await open();
    assert.equal(schedule(disabled).config_version, 2);
    await tick(disabled);
    assert.deepEqual(schedule(disabled).pending, pending);
    const resumed = await open("25");
    assert.equal(schedule(resumed).config_version, 3);
    const before = memory(resumed),
      rendered = JSON.stringify(resumed.host.previewContext());
    resumed.host.alignmentRunner = async () => unchanged;
    await tick(resumed);
    assert.deepEqual(job(resumed).due, pending);
    assert.equal(job(resumed).state, "NO_CHANGE");
    assert.deepEqual(memory(resumed), before);
    assert.equal(JSON.stringify(resumed.host.previewContext()), rendered);
    assert.equal(
      resumed.store.all<Input>("Input").some((r) => r.producer === "TIMER"),
      false,
    );
    assert.equal(resumed.store.all("WakeTimer").length, 0);
    assert.equal(resumed.settings.applications().length, 0);
  }));

test("one logical request per segment, distinct wire role, no tools, summary limits and persistent proof", () =>
  fixture(async (open) => {
    const before = process.env.SECRETARY_SUMMARY_INPUT_TOKENS;
    let sends = 0;
    const stream: StreamFn = async (model, context, options) => {
      sends++;
      await options?.onPayload?.(
        {
          model: model.id,
          max_tokens: options.maxTokens,
          messages: context.messages,
        },
        model,
      );
      return replyStream([{ type: "text", text: "ok" }]);
    };
    try {
      process.env.SECRETARY_SUMMARY_INPUT_TOKENS = "23500";
      assert.equal(budgetConfig("alignment").inputLimit, 23500);
      const app = await open("10", stream);
      const { store, host } = app;
      const at = Date.parse(schedule(app).next_due_at!);
      retryRuntime.set(store, { now: () => at });
      const before = memory(app);
      host.alignmentRunner = async (ctx) => {
        const identity = {
          schema_version: 1 as const,
          session_id: ctx.sessionID,
          domain: ctx.job.domain,
          genesis: ctx.job.genesis,
          policy_id: ctx.job.policy_id,
        };
        const sweep: AlignmentSweep = {
          ...base(),
          ...identity,
          record_type: "AlignmentSweep",
          state: "IN_PROGRESS",
          generation: 1,
          config_version: 1,
          journal_sequence: store.sequence,
          journal_digest: store.digest,
          upper_event_sequence: store.eventSequence,
          active_scope_ids: [],
          active_task_ids: [],
          next_lane: "forward-check",
          cursor_ref: store.put({ offset: 1 }),
          holes_ref: null,
          hole_count: 0,
          reviewed_count: 1,
          last_job_id: ctx.job.id,
        };
        const finding: AlignmentFinding = {
          ...base(),
          ...identity,
          record_type: "AlignmentFinding",
          job_id: ctx.job.id,
          sweep_id: sweep.id,
          finding_key: hash("fixture"),
          source_refs: [],
          source_sequence: 0,
          quote_hash: hash(""),
          provenance: "fixture",
          target_kind: "pointer",
          target_id: null,
          target_revision: null,
          scope: "synthetic",
          details_ref: store.put({}),
          dependencies_ref: store.put({}),
          forward_ref: null,
          forward_upper_sequence: null,
          mutation_receipt_id: null,
          world_receipt_ref: null,
          state: "UNRESOLVED",
          next_attempt_at: null,
        };
        ctx.checkpoint({
          stage: "READ",
          lane: "history",
          sweep_id: sweep.id,
          read_ref: store.put({ offset: 0 }),
        });
        await ctx.judge(messages);
        await assert.rejects(ctx.judge(messages), /ALIGNMENT_SINGLE_REQUEST/);
        return {
          publish: () => ({ state: "NO_CHANGE", records: [sweep, finding] }),
        };
      };
      await tick(app);
      const completed = job(app);
      assert.equal(completed.state, "NO_CHANGE", completed.first_error ?? "");
      assert.equal(sends, 1);
      const ctx = store.all<Context>("Context")[0];
      assert.equal(ctx.purpose, "ALIGNMENT");
      assert.equal(ctx.request_budget?.role, "alignment");
      assert.equal(ctx.request_budget?.tool_reserve_tokens, 0);
      assert.deepEqual(store.read(ctx.tools_schema), []);
      assert.equal(ctx.loop_id, completed.id);
      assert.equal(
        store.read<{ role: string }>(store.events("model.payload")[0].payload)
          .role,
        "alignment",
      );
      assert.deepEqual(memory(app), before);
      const proof = alignmentPublication(store, completed);
      assert.throws(
        () =>
          alignmentPublication(store, {
            ...completed,
            publication_ref: store.put({ version: 1, cycle_id: id() }),
          }),
        /INVALID_AlignmentPublication/,
      );
      assert.throws(
        () => store.commit([revise(completed, { state: "PENDING" })]),
        /ALIGNMENT_JOB_IMMUTABLE/,
      );
      const re = await open("10", stream);
      assert.deepEqual(alignmentPublication(re.store, job(re)), proof);
      assert.equal(
        re.store.indexed("AlignmentFinding", "job_id", [completed.id]).length,
        1,
      );
      assert.equal(
        re.store.indexed("AlignmentSweep", "session_id", [host.sessionID])
          .length,
        1,
      );
      assert.equal(re.store.all("MaintenanceCycle").length, 0);
    } finally {
      if (before === undefined)
        delete process.env.SECRETARY_SUMMARY_INPUT_TOKENS;
      else process.env.SECRETARY_SUMMARY_INPUT_TOKENS = before;
    }
  }));

for (const mode of [
  "before",
  "due",
  "IN_FLIGHT",
  "INTERRUPTED",
  "RESPONSE_SAVED",
  "NO_CHANGE",
])
  test(
    "process replacement at " +
      mode +
      " preserves identity and dispatch boundaries",
    () =>
      fixture(async (open, dir) => {
        const worker = spawnSync(
          process.execPath,
          [
            "--import",
            "tsx",
            fileURLToPath(new URL("./helpers/wp1-worker.ts", import.meta.url)),
            dir,
            mode,
          ],
          { timeout: 30000, encoding: "utf8" },
        );
        assert.equal(worker.status, 71, worker.stderr);
        let sends = 0;
        const app = await open("10", (...args) => {
          sends++;
          return fixtureStream(...args);
        });
        const { store, host } = app;
        const old = store.all<AlignmentJob>("AlignmentJob")[0];
        if (mode === "before") assert.equal(schedule(app).pending, null);
        if (mode === "due") assert(schedule(app).pending);
        if (mode === "RESPONSE_SAVED") assert.equal(old.result_ref, null);
        const at = Date.parse(schedule(app).anchor_at!) + 10000;
        retryRuntime.set(store, { now: () => at });
        host.alignmentRunner = async (ctx) => {
          await ctx.judge(messages);
          return unchanged;
        };
        await tick(app);
        await tick(app);
        assert.equal(store.all("AlignmentJob").length, 1);
        assert.equal(sends, ["before", "due"].includes(mode) ? 1 : 0);
        assert.equal(store.all("ModelCall").length, 1);
        const current = job(app);
        if (old) assert.equal(current.id, old.id);
        if (mode === "NO_CHANGE") assert.deepEqual(current, old);
        if (mode === "IN_FLIGHT" || mode === "INTERRUPTED") {
          assert.equal(current.state, "FAILED");
          assert.match(current.first_error!, /ALIGNMENT_TRANSPORT_UNKNOWN/);
          assert.equal(current.next_attempt_at, null);
          const prior = store.get<ModelCall>("ModelCall", current.call_id!);
          if (mode === "IN_FLIGHT") {
            assert.equal(store.inFlightEpoch(prior.id), old.owner_epoch);
            assert(current.owner_epoch > old.owner_epoch);
          }
          const sequence = store.sequence;
          unblock(app);
          assert.equal(store.sequence, sequence + 1);
          assert.equal(sends, 0);
          const sealed = store.get<ModelCall>("ModelCall", prior.id);
          assert.equal(sealed.state, "INTERRUPTED");
          assert.equal(sealed.retry_at, null);
          assert.deepEqual(sealed.request, prior.request);
          if (mode === "IN_FLIGHT") {
            assert.equal(sealed.error, "PROCESS_INTERRUPTED");
            assert.equal(store.inFlightEpoch(prior.id), undefined);
          } else assert.deepEqual(sealed, prior);
          const replacement = job(app);
          assert.equal(replacement.replaces_id, current.id);
          const resumed = await open("10", (...args) => {
            sends++;
            return fixtureStream(...args);
          });
          retryRuntime.set(resumed.store, { now: () => at });
          resumed.host.alignmentRunner = host.alignmentRunner;
          await tick(resumed);
          assert.equal(job(resumed).id, replacement.id);
          assert.equal(job(resumed).state, "NO_CHANGE");
          assert.equal(sends, 1);
          assert.deepEqual(resumed.store.get("ModelCall", prior.id), sealed);
        } else {
          assert.equal(current.state, "NO_CHANGE", current.first_error ?? "");
          assert(current.result_ref);
          if (mode === "RESPONSE_SAVED") {
            assert(current.owner_epoch > old.owner_epoch);
            assert.equal(current.resumes, 1);
          }
          assert.equal(alignmentPublication(store, current).state, "NO_CHANGE");
        }
      }),
  );

for (const mode of ["PREPARED", "JUDGING"])
  test(
    "prior process stopped at " +
      mode +
      " and next validation blocked before dispatch",
    () =>
      fixture(async (open, dir) => {
        const worker = spawnSync(
          process.execPath,
          [
            "--import",
            "tsx",
            fileURLToPath(new URL("./helpers/wp1-worker.ts", import.meta.url)),
            dir,
            mode,
          ],
          { timeout: 30000, encoding: "utf8" },
        );
        assert.equal(worker.status, 71, worker.stderr);
        let sends = 0;
        const app = await open("10", (...args) => {
          sends++;
          return fixtureStream(...args);
        });
        const { host, store } = app;
        const prior = store.all<ModelCall>("ModelCall")[0];
        assert.equal(prior.state, "PREPARED");
        assert.equal(job(app).call_id, mode === "JUDGING" ? prior.id : null);
        host.alignmentRunner = async () => {
          throw Error("CAPACITY_FIXTURE");
        };
        await tick(app);
        const failed = job(app);
        assert.equal(failed.state, "FAILED");
        assert.equal(failed.next_attempt_at, null);
        unblock(app);
        assert.equal(sends, 0);
        assert.equal(job(app).replaces_id, failed.id);
        if (mode === "JUDGING")
          assert.equal(
            store.get<ModelCall>("ModelCall", prior.id).state,
            "INTERRUPTED",
          );
        host.alignmentRunner = async (ctx) => {
          await ctx.judge(messages);
          return unchanged;
        };
        await tick(app);
        assert.equal(sends, 1);
        assert.equal(job(app).state, "NO_CHANGE");
        assert.notEqual(job(app).call_id, prior.id);
      }),
  );

test("queued manual requests overlap a single alignment segment then run a real compaction before resumption", async (t) => {
  let summaries = 0;
  const entered = signal(),
    release = signal(),
    summaryEntered = signal(),
    summaryRelease = signal();
  const app = await stagedApp(t, "5", async (...args) => {
    if (JSON.stringify(args[1]).includes("CONSCIOUSNESS:")) {
      summaries++;
      summaryEntered.release();
      await summaryRelease.wait;
    }
    return fixtureStream(...args);
  });
  const { host, store } = app;
  let compact: Promise<void> | undefined;
  try {
    host.accept("prior completed input");
    await host.drain();
    let ms = Date.parse(schedule(app).next_due_at!);
    retryRuntime.set(store, { now: () => ms });
    let segments = 0;
    host.alignmentRunner = async (ctx) => {
      segments++;
      if (segments === 1) {
        ctx.checkpoint({
          stage: "READ",
          lane: "claim",
          read_ref: store.put({ offset: 5 }),
        });
        entered.release();
        await release.wait;
        return { yield: true };
      }
      return unchanged;
    };
    assertDue(app);
    const status = host.memoryStatus();
    assert.equal(status.state, "NOT_NEEDED");
    assert.equal(status.extraction_pending_count, 0);
    const budget = requestBudget(host.model, host.previewContext());
    assert.equal(budget.effective_context_window, 73_728);
    assert(budget.occupancy < budgetConfig().normal, JSON.stringify(budget));
    await app.pump();
    await waitForStage(app, "WP1 alignment", entered.wait);
    const owner = job(app).id;
    let done = false;
    compact = host.compact();
    // Observe rejection immediately, retaining the original promise for await.
    void compact.then(
      () => {
        done = true;
      },
      () => {},
    );
    assert.equal(host.compact(), compact);
    ms += 15000;
    await app.pump();
    assert.equal(schedule(app).pending?.coalesced, 2);
    assert.equal(schedule(app).owner_job_id, owner);
    release.release();
    await waitForStage(app, "WP1 summary", summaryEntered.wait, compact);
    assert.equal(segments, 1);
    assert.equal(done, false);
    ms += 5000;
    await app.pump();
    assert.equal(schedule(app).pending?.coalesced, 3);
    assert.equal(summaries, 1);
    summaryRelease.release();
    await compact;
    await host.settingsIdle();
    assert.equal(done, true);
    // The first memory header pushes this 73,728-token fixture across
    // normal pressure. One manual summary and one crop share that turn.
    assert.deepEqual(
      store
        .all<CompactionJob>("CompactionJob")
        .map((job) => [job.mode, job.state]),
      [
        ["WORKING_MEMORY", "COMMITTED"],
        ["CONTEXT_COMPACTION", "COMMITTED"],
      ],
    );
    assert.equal(summaries, 1);
    assert.equal(store.events("context.compacted").length, 1);
    await tick(app);
    assert.equal(
      store.get<AlignmentJob>("AlignmentJob", owner).state,
      "NO_CHANGE",
    );
    assert.equal(store.get<AlignmentJob>("AlignmentJob", owner).resumes, 1);
    await tick(app);
    assert.equal(store.all("AlignmentJob").length, 2);
    assert.equal(schedule(app).owner_job_id, null);
  } finally {
    release.release();
    summaryRelease.release();
    await compact?.catch((error) =>
      console.error("WP1 compact at teardown", error),
    );
  }
});

test("Main and Settings preempt resumed work; a stopped schedule retains the owner and independent pending due", () =>
  fixture(async (open) => {
    const entered = signal(),
      release = signal();
    const app = await open("10");
    const { host, store } = app;
    let ms = Date.parse(schedule(app).next_due_at!);
    retryRuntime.set(store, { now: () => ms });
    const order: string[] = [];
    host.alignmentRunner = async (ctx) => {
      order.push("review");
      ctx.checkpoint({
        stage: "READ",
        lane: "history",
        read_ref: store.put({ offset: 7 }),
      });
      entered.release();
      await release.wait;
      return { yield: true };
    };
    await app.pump();
    await entered.wait;
    const accepted = host.accept("queued behind one segment");
    const draining = host.drain();
    release.release();
    await draining;
    assert.equal(store.get<Input>("Input", accepted.id).state, "HANDLED");
    assert.deepEqual(order, ["review"]);
    const first = job(app);
    assert.equal(first.yields, 1);
    const draft = app.settings.draft();
    app.settings.save(
      {
        ...emptySettings(),
        instructions: {
          content: "fixture setting",
          expected_revision: getInstructions(store).revision,
        },
      },
      draft.revision,
    );
    app.settings.request(app.settings.draft().revision, id());
    ms += 30000;
    await app.pump();
    assert.equal(schedule(app).pending?.coalesced, 2);
    await app.settings.tick();
    assert.deepEqual(order, ["review"]);
    assert.equal(app.settings.applications().at(-1)?.state, "APPLIED");
    const paused = await open();
    paused.host.alignmentRunner = async () => assert.fail();
    await tick(paused);
    assert.deepEqual(job(paused), first);
    const resumed = await open("15");
    resumed.host.alignmentRunner = async (ctx) => {
      assert.equal(ctx.job.id, first.id);
      assert.deepEqual(ctx.store.read(ctx.job.read_ref!), { offset: 7 });
      order.push("resume");
      return unchanged;
    };
    await tick(resumed);
    assert.deepEqual(order, ["review", "resume"]);
    assert.equal(schedule(resumed).pending?.coalesced, 2);
    assert.equal(job(resumed).resumes, 1);
  }));

test("full refresh delegates its own Settings transaction without waiting for itself or admitting alignment", () =>
  fixture(async (open) => {
    const app = await open("5", fixtureStream, maintenanceModel);
    const { host, store } = app;
    host.accept("fixture refresh");
    await host.drain();
    const cs = store.get<
      import("../../../src/pi_secretary/src/contracts.ts").Consciousness
    >("Consciousness", host.session.consciousness_id);
    store.commit([
      revise(cs, {
        pending_raw_refs: ["one", "two"].map((content) =>
          store.put([{ role: "user", content, timestamp: 1 }]),
        ),
      }),
    ]);
    const entered = signal(),
      release = signal();
    const refresh = host.fullMemoryRefresh!;
    host.fullMemoryRefresh = async () => {
      entered.release();
      await release.wait;
      await refresh();
    };
    let aligned = 0;
    host.alignmentRunner = async () => {
      aligned++;
      return unchanged;
    };
    retryRuntime.set(store, {
      now: () => Date.parse(schedule(app).anchor_at!) + 5000,
    });
    const compact = host.compact();
    await entered.wait;
    await app.pump();
    assert(schedule(app).pending);
    assert.equal(aligned, 0);
    assert.equal(host.compact(), compact);
    release.release();
    await compact;
    assert.equal(
      store.all<SettingsApplication>("SettingsApplication").at(-1)?.state,
      "APPLIED",
    );
    assertBelowMaintenance(app);
    await tick(app);
    assert.equal(aligned, 1);
  }));

test("transient transport releases ownership between attempts; failed, then stale jobs preserve first error and replacement", () =>
  fixture(async (open) => {
    let sends = 0;
    const app = await open("10", (...args) => {
      if (++sends === 1) return refused(503)(...args);
      return fixtureStream(...args);
    });
    const { store, host } = app;
    let ms = Date.parse(schedule(app).next_due_at!);
    retryRuntime.set(store, {
      now: () => ms,
      wait: async () => assert.fail("retry waited inside owner"),
    });
    host.alignmentRunner = async (ctx) => {
      await ctx.judge(messages);
      if (!ctx.job.replaces_id) throw new AlignmentStale("TARGET_CHANGED");
      return unchanged;
    };
    await tick(app);
    const failed = job(app);
    assert.equal(failed.state, "FAILED");
    assert.match(failed.first_error!, /MODEL_TRANSPORT_TRANSIENT/);
    assert.equal(sends, 1);
    await tick(app);
    assert.equal(sends, 1);
    ms = Date.parse(failed.next_attempt_at!);
    await tick(app);
    const stale = store.get<AlignmentJob>("AlignmentJob", failed.id);
    assert.equal(stale.state, "STALE", stale.last_error ?? "");
    assert.equal(stale.first_error, failed.first_error);
    assert.equal(stale.replaced_by, job(app).id);
    assert.equal(job(app).replaces_id, stale.id);
    assert.equal(sends, 2);
    await tick(app);
    assert.equal(job(app).state, "NO_CHANGE");
    assert.equal(sends, 3);
  }));

test("unchanged errors block across due triggers and restarts, explicit recovery resets progress guard", () =>
  fixture(async (open) => {
    const app = await open("10");
    let ms = Date.parse(schedule(app).next_due_at!);
    retryRuntime.set(app.store, { now: () => ms });
    const stalled: AlignmentRunner = async () => ({ yield: true });
    app.host.alignmentRunner = stalled;
    for (let count = 1; count <= 4; count++) {
      await tick(app);
      const current = job(app);
      assert.equal(current.no_progress_count, count);
      assert.match(current.first_error!, /ALIGNMENT_NO_PROGRESS/);
      ms = count === 4 ? ms + 86400000 : Date.parse(current.next_attempt_at!);
    }
    assert.equal(job(app).next_attempt_at, null);
    const blocked = job(app);
    const re = await open("10");
    retryRuntime.set(re.store, { now: () => ms });
    re.host.alignmentRunner = async () => unchanged;
    await tick(re);
    assert.deepEqual(job(re), blocked);
    assert(schedule(re).pending);
    unblock(re);
    assert.equal(job(re).replaces_id, blocked.id);
    assert.deepEqual(job(re).due, blocked.due);
    await tick(re);
    assert.equal(job(re).state, "NO_CHANGE");
    assert.equal(job(re).no_progress_count, 0);
    assert.equal(
      re.store.get<AlignmentJob>("AlignmentJob", blocked.id).first_error,
      blocked.first_error,
    );
  }));

test("terminal reported refusal releases ordinary work and needs an explicit debit decision", () =>
  fixture(async (open) => {
    let sends = 0;
    const app = await open("5", (...args) => {
      if (++sends === 1) throw Error("HTTP 403");
      return fixtureStream(...args);
    });
    const { host, store } = app;
    let ms = Date.parse(schedule(app).next_due_at!);
    retryRuntime.set(store, { now: () => ms });
    host.alignmentRunner = async (ctx) => {
      await ctx.judge(messages);
      return unchanged;
    };
    await tick(app);
    const failed = job(app);
    assert.equal(failed.state, "FAILED");
    assert.equal(failed.next_attempt_at, null);
    await host.compact();
    ms += 10000;
    await tick(app);
    assert.equal(sends, 1);
    assert.deepEqual(job(app), failed);
    assert.equal(schedule(app).pending?.coalesced, 1);
    unblock(app);
    assert.equal(sends, 1);
    assert.equal(job(app).replaces_id, failed.id);
    await tick(app);
    assert.equal(sends, 2);
    assert.equal(job(app).state, "NO_CHANGE");
  }));

test("automatic summary wins a ready boundary and a future failed retry does not starve review", () =>
  fixture(async (open) => {
    let summaries = 0;
    const app = await open("10", (...args) => {
      if (JSON.stringify(args[1]).includes("CONSCIOUSNESS:")) {
        summaries++;
        throw Error("fixture summary failure");
      }
      return fixtureStream(...args);
    });
    const { host, store } = app;
    host.accept("fixture for automatic summary");
    await host.drain();
    const original = process.env.SECRETARY_MEMORY_UPDATE_TURNS;
    try {
      process.env.SECRETARY_MEMORY_UPDATE_TURNS = "1";
      const at = Date.parse(schedule(app).next_due_at!);
      retryRuntime.set(store, { now: () => at });
      let reviews = 0;
      host.alignmentRunner = async () => {
        reviews++;
        return unchanged;
      };
      // Direct wake before Host.drain can advance ordinary work itself.
      const { registerAlignmentDue } =
        await import("../../../src/pi_secretary/src/memory-alignment-schedule.ts");
      registerAlignmentDue(store, host.sessionID);
      host.maintainIfNeeded();
      await host.settingsIdle();
      assert(summaries > 0);
      assert.equal(reviews, 0);
      host.maintainIfNeeded();
      await host.settingsIdle();
      assert.equal(reviews, 1);
    } finally {
      if (original === undefined)
        delete process.env.SECRETARY_MEMORY_UPDATE_TURNS;
      else process.env.SECRETARY_MEMORY_UPDATE_TURNS = original;
    }
  }));

test("incomplete assistant tool response cannot invoke a tool or publish", () =>
  fixture(async (open) => {
    const app = await open("10", () =>
      replyStream([
        {
          type: "toolCall",
          name: "memory_state",
          id: "synthetic",
          arguments: {},
        },
      ]),
    );
    const at = Date.parse(schedule(app).next_due_at!);
    retryRuntime.set(app.store, { now: () => at });
    app.host.alignmentRunner = async (ctx) => {
      await ctx.judge(messages);
      return unchanged;
    };
    await tick(app);
    const replacement = job(app);
    assert.equal(replacement.state, "PENDING");
    const rejected = app.store.get<AlignmentJob>(
      "AlignmentJob",
      replacement.replaces_id!,
    );
    assert.equal(rejected.state, "STALE");
    assert.equal(rejected.replaced_by, replacement.id);
    assert.match(rejected.first_error!, /ALIGNMENT_RESPONSE_INCOMPLETE/);
    assert(rejected.result_ref && !replacement.result_ref);
    assert.equal(rejected.publication_ref, null);
    assert.equal(replacement.publication_ref, null);
    assert.equal(app.store.all("ModelCall").length, 1);
    assert.equal(app.store.all("Operation").length, 0);
  }));

test("timeout blocks uncertain transport and rejects invalid schedule mutations", () =>
  fixture(async (open) => {
    let sends = 0;
    const app = await open("10", async () => {
      sends++;
      return new Promise(() => {});
    });
    const { store, host } = app;
    let ms = Date.parse(schedule(app).next_due_at!);
    retryRuntime.set(store, { now: () => ms, timeoutMs: 50 });
    host.alignmentRunner = async (ctx) => {
      await ctx.judge(messages);
      return unchanged;
    };
    await tick(app);
    assert.equal(job(app).state, "FAILED");
    assert.equal(job(app).next_attempt_at, null);
    ms += 86400000;
    await tick(app);
    assert.equal(sends, 1);
    const due = schedule(app);
    assert(due.pending);
    assert.throws(
      () => store.commit([revise(due, { pending: null })]),
      /ALIGNMENT_DUE_ABANDONED/,
    );
    assert.throws(
      () =>
        store.commit([
          revise(due, { anchor_at: new Date(ms + 1).toISOString() }),
        ]),
      /ALIGNMENT_SCHEDULE/,
    );
    const blocked = job(app);
    unblock(app);
    assert.equal(sends, 1);
    assert.equal(job(app).replaces_id, blocked.id);
  }));

test("alignment publication cannot change memory under NO_CHANGE", () =>
  fixture(async (open) => {
    const app = await open("10");
    const { store, host } = app;
    retryRuntime.set(store, {
      now: () => Date.parse(schedule(app).anchor_at!) + 10000,
    });
    const before = memory(app);
    host.alignmentRunner = async () => ({
      publish: () => ({ state: "NO_CHANGE", records: [revise(before, {})] }),
    });
    await tick(app);
    assert.match(job(app).first_error!, /ALIGNMENT_PUBLICATION_NOT_ATOMIC/);
    assert.deepEqual(memory(app), before);
  }));

test("close waits for the acquired segment and will not acquire its continuation", () =>
  fixture(async (open) => {
    const app = await open("10");
    const { store, host } = app;
    const at = Date.parse(schedule(app).next_due_at!);
    retryRuntime.set(store, { now: () => at });
    const entered = signal(),
      release = signal();
    let count = 0;
    host.alignmentRunner = async (ctx) => {
      count++;
      entered.release();
      await release.wait;
      ctx.checkpoint({ stage: "READ", read_ref: store.put({ fixture: true }) });
      return { yield: true };
    };
    await app.pump();
    await entered.wait;
    let closed = false;
    const closing = app.close().then(() => {
      closed = true;
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(closed, false);
    release.release();
    await closing;
    assert.equal(count, 1);
    const reopened = await open("10");
    assert.equal(job(reopened).yields, 1);
    reopened.host.alignmentRunner = async () => unchanged;
    await tick(reopened);
    assert.equal(job(reopened).state, "NO_CHANGE");
  }));
