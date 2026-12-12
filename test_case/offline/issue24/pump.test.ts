import test from "node:test";
import assert from "node:assert/strict";
import { World } from "../../../src/pi_secretary/src/world.ts";
import { fixture } from "../issue23/helpers.ts";
import { countStream } from "../issue147/helpers/regression-harness.ts";
import { cycleManifest } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { base, hash, id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  extractionSourceKey,
  legacySettingsAliases,
} from "../../../src/pi_secretary/src/extraction-identity.ts";
import { authenticatedIdentityHash } from "../../../src/pi_secretary/src/attachment-form.ts";
import { emptySettings } from "../../../src/pi_secretary/src/settings-payload.ts";
import type {
  Input,
  TaskPlan,
  Execution,
  MaintenanceCycle,
  MemoryExtractionJob,
  SettingsApplication,
} from "../../../src/pi_secretary/src/contracts.ts";
function guardIdleHistory(
  store: import("../../../src/pi_secretary/src/store.ts").Store,
) {
  const scans: string[] = [];
  const all = store.all.bind(store);
  store.all = ((type: any) => {
    if (!["PushTarget", "Session"].includes(type)) {
      scans.push(type);
      throw Error("historical scan " + type);
    }
    return all(type);
  }) as typeof all;
  // Any iteration over the complete log array is forbidden in a warmed idle pump.
  const banned = new Set<PropertyKey>([
    "filter",
    "find",
    "findLast",
    "findIndex",
    "findLastIndex",
    "some",
    "every",
    "forEach",
    "reduce",
    "reduceRight",
    "map",
    "slice",
    "values",
    "entries",
    "keys",
    Symbol.iterator,
  ]);
  const guard = <T>(array: T[]) =>
    new Proxy(array, {
      get(target, key, receiver) {
        if (banned.has(key)) throw Error("historical traversal " + String(key));
        return Reflect.get(target, key, receiver);
      },
    });
  const logs = store.logs;
  Object.defineProperty(store, "logs", { value: guard(logs) });
  Object.defineProperty(store, "projectionFrames", {
    value: guard(store.projectionFrames),
  });
  assert.throws(() => store.logs.findLast(() => true), /historical traversal/);
  assert.throws(() => store.projectionFrames.slice(), /historical traversal/);
  const indexed = store.indexed.bind(store);
  store.indexed = ((type, field, values, exclude) => {
    if (type === "MaintenanceCycle" && field !== "open_session")
      throw Error("unscoped maintenance cycle lookup " + field);
    if (
      type === "MemoryExtractionJob" &&
      !["pending_extraction", "source_keys", "owner_id"].includes(field)
    )
      throw Error("unscoped extraction lookup " + field);
    return indexed(type, field, values, exclude);
  }) as typeof store.indexed;
  return scans;
}
test("idle pump avoids historical record and log scans; state indexes survive revisions and reopen", () =>
  fixture(async (f) => {
    const { app } = f;
    await app.settings.tick();
    const i = app.host.accept("synthetic index transition");
    assert.equal(
      app.store.indexed<Input>("Input", "state", ["ACCEPTED"]).length,
      1,
    );
    const claimed = revise(i, { state: "CLAIMED" as const });
    app.store.commit([claimed]);
    assert.equal(
      app.store.indexed<Input>("Input", "state", ["ACCEPTED"]).length,
      0,
    );
    app.store.commit([revise(claimed, { state: "HANDLED" })]);
    assert.throws(
      () => app.store.commit([revise(claimed, { state: "HANDLED" })]),
      /REVISION_CONFLICT/,
    );
    const p = app.scheduler.propose(
      "Synthetic completed report",
      id(),
      app.host.sessionID,
    );
    app.scheduler.tick();
    await app.scheduler.idle();
    for (const feedback of app.store.all<any>("Feedback"))
      app.store.commit([revise(feedback, { state: "HANDLED" })]);
    const plan = app.store.get<TaskPlan>("TaskPlan", p.id);
    app.store.commit([revise(plan, { state: "CLOSED" })]);
    for (const e of app.store.all<Execution>("Execution"))
      app.store.commit([revise(e, { retention_state: "RETIRED" })]);
    const execution = app.store.all<Execution>("Execution")[0];
    assert.equal(
      app.store.indexed<Execution>("Execution", "task_occurrence", [
        JSON.stringify([p.id, execution.occurrence_key]),
      ])[0].id,
      execution.id,
    );
    await f.restart();
    assert.equal(
      f.app.store.indexed<Input>("Input", "state", ["ACCEPTED", "CLAIMED"])
        .length,
      0,
    );
    const scans = guardIdleHistory(f.app.store);
    await World.prototype.drain.call({
      store: f.app.store,
      export: async () => {},
    } as unknown as World);
    for (let n = 0; n < 5; n++) {
      await f.app.pump();
      await f.app.host.drain();
      f.app.host.maintainIfNeeded();
    }
    assert.deepEqual(
      scans,
      [],
      "idle pump must not swallow historical scan failures",
    );
  }));

test("idle pump rechecks only open maintenance sources after replay", async () => {
  const script = countStream();
  await fixture(async (f) => {
    const turn = async (text: string) => {
      f.app.host.accept(text);
      await f.app.host.drain();
      await f.app.host.compact();
      return f.app.store.all<MaintenanceCycle>("MaintenanceCycle").at(-1)!;
    };
    const complete = await turn("A completed source behind the idle pump.");
    assert.equal(complete.state, "COMPLETE", complete.reason ?? "");
    script.script.extraction = () => {
      throw Error("CAPACITY_FIXTURE_EXTRACTION_BLOCKED");
    };
    const extractionHole = await turn(
      "A terminal extraction hole remains open.",
    );
    assert.equal(
      extractionHole.state,
      "TERMINAL_FAILED",
      extractionHole.reason ?? "",
    );
    script.script.extraction = undefined;
    script.script.summary = () => {
      throw Error("CAPACITY_FIXTURE_SUMMARY_BLOCKED");
    };
    const summaryHole = await turn(
      "An independent failed summary remains open.",
    );
    assert.equal(
      summaryHole.state,
      "TERMINAL_FAILED",
      summaryHole.reason ?? "",
    );

    await f.restart();
    const { store, host } = f.app;
    assert.deepEqual(
      store
        .indexed<MaintenanceCycle>("MaintenanceCycle", "open_session", [
          host.sessionID,
        ])
        .map((c) => c.id),
      [extractionHole.id, summaryHole.id],
    );
    const original = cycleManifest(store, complete).sources[0];
    assert.deepEqual(
      store
        .completedMaintenanceForSource(host.sessionID, original.id)
        .map((c) => c.id),
      [complete.id],
    );
    assert.deepEqual(
      store.completedMaintenanceForSource(
        host.sessionID,
        cycleManifest(store, summaryHole).sources[0].id,
      ),
      [],
    );
    assert.deepEqual(
      store
        .indexed<MemoryExtractionJob>(
          "MemoryExtractionJob",
          "source_keys",
          extractionHole.required_source_keys,
        )
        .map((j) => j.id),
      extractionHole.extraction_job_ids,
    );
    assert(extractionHole.required_source_keys.length > 1);
    assert(
      !store
        .indexed<MemoryExtractionJob>(
          "MemoryExtractionJob",
          "source_keys",
          [extractionHole.required_source_keys[0]],
          true,
        )
        .some((job) => extractionHole.extraction_job_ids.includes(job.id)),
      "excluding a matching key also excludes a job indexed under another key",
    );

    const counts = { ...script.counts };
    const before = [complete, extractionHole, summaryHole].map(
      (c) => store.get<MaintenanceCycle>("MaintenanceCycle", c.id).revision,
    );
    const scans = guardIdleHistory(store);
    for (let step = 0; step < 3; step++) {
      await f.app.pump();
      await host.drain();
      host.maintainIfNeeded();
    }
    assert.deepEqual(
      scans,
      [],
      "idle pump must not swallow historical scan failures",
    );
    assert.deepEqual(
      script.counts,
      counts,
      "idle rechecks made no model calls",
    );
    assert.deepEqual(
      [complete, extractionHole, summaryHole].map(
        (c) => store.get<MaintenanceCycle>("MaintenanceCycle", c.id).revision,
      ),
      before,
    );
  }, script.stream);
});

test("legacy Settings aliases retain their historical boundary and ambiguity on replay", () =>
  fixture(async (f) => {
    const { store, host } = f.app;
    const scope = {
      session_id: host.sessionID,
      task_id: null,
      execution_id: null,
    };
    const message = {
      role: "user" as const,
      timestamp: 0,
      content: "Identical historical Settings occurrence.",
    };
    const first = store.event("main.message", message, scope, "MAIN");
    const second = store.event("main.message", message, scope, "MAIN");
    store.commit([], [first, second]);
    const historical = {
      id: authenticatedIdentityHash(store, message) + ":1",
      text: message.content,
      role: message.role,
    };
    const events = [first, second].map((event) => ({
      ...historical,
      id: event.event_id,
    }));
    const payload = emptySettings();
    const application: SettingsApplication = {
      schema_version: 1,
      record_type: "SettingsApplication",
      ...base(),
      session_id: host.sessionID,
      state: "FAILED",
      payload_ref: store.put(payload),
      source_ref: store.put({
        end_sequence: store.eventSequence,
        extraction_messages: [historical, ...events],
      }),
      candidate_ref: null,
      error: "Synthetic retained failed Settings snapshot",
      request_id: id(),
      request_hash: hash(JSON.stringify(payload)),
      context_id: null,
      runtime_settings_hash: hash("legacy settings fixture"),
    };
    const before = store.sequence;
    store.commit([application]);
    const boundary = store.sequence;
    store.commit([revise(application, { source_ref: null })]);
    await f.restart();

    const reopened = f.app.store;
    assert.equal(
      reopened.get<SettingsApplication>("SettingsApplication", application.id)
        .source_ref,
      null,
    );
    guardIdleHistory(reopened);
    const loops = new Set([application.id]);
    assert.equal(
      legacySettingsAliases(reopened, host.sessionID, loops, undefined, before)
        .size,
      0,
    );
    const aliases = legacySettingsAliases(
      reopened,
      host.sessionID,
      loops,
      undefined,
      boundary,
    );
    assert.deepEqual(
      [...aliases],
      events.map((message) => [
        extractionSourceKey(message),
        { keys: [extractionSourceKey(historical)], ambiguous: true },
      ]),
    );
  }));

test("missed trigger and input share a transaction; old events recover once by receipt", () =>
  fixture(async (f) => {
    await f.app.settings.tick();
    const p = f.app.scheduler.propose(
      "Synthetic missed timer",
      id(),
      f.app.host.sessionID,
    );
    const due = new Date(Date.now() - 60000).toISOString();
    f.app.store.commit([
      revise(p, {
        trigger: { ...p.trigger, kind: "AT", at: due },
        next_due_at: due,
      }),
    ]);
    await f.app.scheduler.recover();
    const event = f.app.store.events("trigger.missed").at(-1)!;
    const frame = f.app.store.projectionFrames.find((frame) =>
      frame.log_records.some((log) => log.event_id === event.event_id),
    )!;
    assert(frame.mutations.some((m) => m.object_type === "Input"));
    assert(
      frame.log_records.some((log) => log.event_type === "input.accepted"),
    );
    const before = f.app.store.all<Input>("Input").length;
    f.app.host.deliverFeedback();
    f.app.host.deliverFeedback();
    assert.equal(f.app.store.all<Input>("Input").length, before);
    const legacy = f.app.store.event("trigger.missed", {
      task_id: p.id,
      due,
      policy: "REPORT_ONLY",
    });
    f.app.store.commit([], [legacy]);
    f.app.host.deliverFeedback();
    assert.equal(f.app.store.all<Input>("Input").length, before + 1);
    await f.restart();
    f.app.host.deliverFeedback();
    assert.equal(f.app.store.all<Input>("Input").length, before + 1);
  }));

test("latest working-memory owner index ignores historical jobs and survives older revisions and replay", async () => {
  await fixture(async (f) => {
    f.app.host.accept("Build one genuine working-memory owner.");
    await f.app.host.drain();
    await f.app.host.compact();
    const { store, host } = f.app;
    const original = store.latestWorkingMemoryJob(host.sessionID)!;
    assert.equal(original.state, "COMMITTED");
    // A large closed history must not be visited on each cooldown check.
    const history = Array.from({ length: 256 }, () => ({
      ...original,
      ...base(),
    }));
    store.commit(history);
    const latest = history.at(-1)!;
    const crop = { ...latest, ...base(), mode: "CONTEXT_COMPACTION" as const };
    store.commit([
      crop,
      revise(original, { validation_errors: ["old revision"] }),
    ]);
    assert.equal(store.latestWorkingMemoryJob(host.sessionID)!.id, latest.id);
    await fixture(async (other) => {
      assert.equal(
        other.app.store.latestWorkingMemoryJob(host.sessionID),
        undefined,
      );
      other.app.host.accept("An independent Store owns its own job.");
      await other.app.host.drain();
      await other.app.host.compact();
      const otherJob = other.app.store.latestWorkingMemoryJob(
        other.app.host.sessionID,
      )!;
      assert.equal(
        other.app.store.latestWorkingMemoryJob(other.app.host.sessionID)!.id,
        otherJob.id,
      );
      assert.equal(
        store.latestWorkingMemoryJob(other.app.host.sessionID),
        undefined,
      );
    });
    assert.equal(store.latestWorkingMemoryJob(id()), undefined);
    await f.restart();
    // Let one-time attachment-import recovery finish before guarding warmed idle reads.
    await f.server.service.attachmentImports.settle();
    const reopened = f.app.store;
    guardIdleHistory(reopened);
    const indexed = reopened.indexed.bind(reopened);
    reopened.indexed = ((type: any, ...args: any[]) => {
      if (type === "CompactionJob") throw Error("historical job index scan");
      return indexed(type, ...(args as [string, unknown[], boolean?]));
    }) as typeof indexed;
    const restored = reopened.latestWorkingMemoryJob(host.sessionID)!;
    assert.equal(restored.id, latest.id);
    restored.validation_errors.push("caller mutation");
    assert.deepEqual(
      reopened.latestWorkingMemoryJob(host.sessionID)!.validation_errors,
      [],
    );
    const { summaryCoolingDown } =
      await import("../../../src/pi_secretary/src/memory-summary.ts");
    for (let n = 0; n < 3; n++)
      assert.equal(
        summaryCoolingDown({ store: reopened, sessionID: host.sessionID }),
        false,
      );
  });
});
