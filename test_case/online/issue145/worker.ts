import assert from "node:assert/strict";
import fs from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { base, id, now } from "../../../src/pi_secretary/src/store.ts";
import { workingMemoryMessage } from "../../../src/pi_secretary/src/context-projection.ts";
import { memoryItems } from "../../../src/pi_secretary/src/memory-state.ts";
import { sourceIdentity } from "../../../src/pi_secretary/src/memory-sources.ts";
import { proofSources } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import type {
  Consciousness,
  TaskResult,
} from "../../../src/pi_secretary/src/contracts.ts";
import { capture, auditLedger } from "./wire.ts";
import {
  corpus,
  steps,
  owned,
  read,
  seal,
  digest,
  hash,
  stamp,
  inputs,
  Guard,
} from "./common.ts";
import { inspect } from "./pg.ts";
import { writePrivateJSON } from "../issue144/facility.ts";

process.umask(0o077);
const dir = owned(process.argv[2]);
const freeze = read(dir + "/freeze.json");
const { live, arm, scenario, runID } = freeze;
assert.deepEqual(inputs(), freeze.inputs);
const planned = steps(scenario);
const progress = dir + "/progress.json";
const state = fs.existsSync(progress)
  ? read(progress)
  : { next: 0, armed: false };
let step: number = state.next;
const pg = read(dir + "/pg.json");
const db = await inspect(pg);
const restored = fs.existsSync(dir + "/restoration.json")
  ? read(dir + "/restoration.json")
  : undefined;
if (restored) {
  assert(!restored.offline && restored.original === digest(freeze));
  assert.deepEqual(
    restored.denied,
    auditLedger(dir + "/calls", "archive")
      .filter(({ r }) => r.rejected)
      .map(({ q }) => q.call.logical_key),
  );
}
const expected = restored?.pg ?? freeze.pg;
assert.deepEqual({ ...db, backend: expected.backend }, expected);
assert.equal(pg.runID, runID);
assert(
  !Object.keys(process.env).some(
    (k) => k.startsWith("SECRETARY_") || k.startsWith("PG"),
  ),
);
Object.assign(process.env, corpus.env, state.armed ? corpus.armEnv : {});
const recovery = fs.existsSync(dir + "/recovery-binding.json")
  ? read(dir + "/recovery-binding.json")
  : undefined;
if (recovery) assert.equal(recovery.original, digest(freeze));
const binding = {
  restoreHash: restored && digest(restored),
  recoveryHash: recovery && digest(recovery),
  runID,
  scenario,
  arm,
  live,
  freezeHash: digest(freeze),
};
let app: App,
  accepted: string | undefined,
  hook: ((job: any) => void) | undefined;
const driver = capture({
  dir,
  live,
  binding,
  afterRejectedStep: restored?.denied.length ? restored.step : undefined,
  app: () => app,
  step: () => step,
  during: (j) => hook?.(j),
});
app = await App.open(dir + "/core", { main: driver, task: driver }, pg.dsn);
const { store, host } = app;
const session = host.sessionID;
const rows = (name: string): any[] => store.all<any>(name);
const schedule = () => rows("AlignmentSchedule")[0];
const sweeps = () => rows("AlignmentSweep");
const jobs = () => rows("AlignmentJob");
const ordinary = () =>
  rows("MaintenanceCycle").filter(
    (c) => c.owner_type === "CompactionJob" && c.state === "COMPLETE",
  );
const proof = () =>
  ordinary().map((c) => ({
    id: c.id,
    bound: c.source_end_sequence,
    ref: c.proof_ref,
    keys: c.required_source_keys,
    jobs: c.extraction_job_ids,
    sources: proofSources(store, c.proof_ref, session, store.sequence),
  }));
const info = () => ({
  at: stamp(),
  pid: process.pid,
  epoch: store.epoch,
  session,
  ...sourceIdentity(store),
  sequence: store.sequence,
  event: store.eventSequence,
  digest: store.digest,
});
const mark = (file: string, data: object = {}) =>
  seal(dir + "/" + file + ".json", { ...info(), ...data });
const snapshot = (file: string, extra: object = {}) => {
  const memory = store.get<Consciousness>(
    "Consciousness",
    host.session.consciousness_id,
  );
  const context = host.previewContext();
  const header = workingMemoryMessage(memory, store) as { content: string };
  mark(file, {
    step,
    op: planned[step]?.[0],
    memory,
    items: memoryItems(store, memory),
    header: header.content,
    headerHash: hash(header.content),
    context,
    proof: proof(),
    index: app.world!.memorySearch.status(),
    ...Object.fromEntries(
      [
        "MaintenanceCycle",
        "CompactionJob",
        "Input",
        "TaskPlan",
        "TaskResult",
        "WorldAssertion",
        "WorldProposal",
        "Authorization",
        "MemoryDeltaReceipt",
        "MemoryExtractionJob",
        "AlignmentSweep",
        "AlignmentSchedule",
        "AlignmentFinding",
        "AlignmentJob",
      ].map((name) => [name, rows(name)]),
    ),
    ...extra,
  });
};
let clock = Date.now();
const tick = async () => {
  if (!live && state.armed) {
    clock = Math.max(clock + 5000, Number(schedule()?.next_due_ms ?? 0));
    retryRuntime.set(store, { now: () => clock });
  }
  // The regular pulse remains active while the real request is in flight.
  const pulse = live
    ? setInterval(() => {
        if (!host.withdrawalIdle) void app.pump();
      }, 300)
    : undefined;
  try {
    await app.pump();
    await host.drain();
    await host.settingsIdle();
    driver.healthy();
  } finally {
    if (pulse) clearInterval(pulse);
  }
};
const idle = async (ms: number) => {
  const until = Date.now() + (live ? ms : 0);
  do {
    await tick();
    if (Date.now() < until) await sleep(Math.min(300, until - Date.now()));
  } while (Date.now() < until);
};
const lastOriginal = () =>
  store.logs.findLast((e) =>
    [
      "input.accepted",
      "main.message",
      "execution.finished",
      "feedback.delivered",
      "notification.queued",
      "world.owner_requested",
    ].includes(e.event_type),
  )?.sequence ?? 0;
const gap = (why: string) => mark("gap-" + step, { why, step });
const blocked = () =>
  jobs().find(
    (j) => j.state === "FAILED" && !j.next_attempt_at && !j.replaced_by,
  );
async function review(rewind: boolean) {
  if (arm === "baseline") return idle(10000);
  const through = lastOriginal();
  const generation =
    Math.max(
      0,
      ...sweeps()
        .filter((s) => s.state === "COMPLETE")
        .map((s) => s.generation),
    ) + (rewind ? 1 : 0);
  if (restored?.denied.length && restored.step === step) {
    assert(blocked(), "REJECTED_JOB_NOT_BLOCKED");
    gap("PROVIDER_REJECTED_NO_REDISPATCH");
    return;
  }
  mark("goal-" + step, { through, generation });
  const guard = new Guard();
  let last = "";
  for (;;) {
    const done = sweeps().find(
      (s) =>
        s.generation >= generation &&
        s.upper_event_sequence >= through &&
        s.state === "COMPLETE",
    );
    const pending = rows("AlignmentFinding").filter(
      (f) =>
        f.state === "PENDING_FORWARD_CHECK" && f.source_sequence <= through,
    );
    if (done && !pending.length) return;
    if (blocked() || host.session.state !== "IDLE") {
      gap(blocked()?.last_error ?? host.session.state);
      return;
    }
    const job = jobs().at(-1);
    if (job && last !== job.id) {
      last = job.id;
      guard.check(
        digest([
          job.selection_ref,
          job.last_error,
          job.stage,
          sweeps().at(-1)?.reviewed_count,
          pending.map((p) => p.forward_ref),
        ]),
      );
    }
    await tick();
    if (live) await sleep(300);
  }
}
function accept(text: string, job?: any) {
  accepted = host.accept(text).id;
  mark("input-" + step, {
    accepted,
    raw: hash(text),
    eventIDs: [...store.inputAcceptedEventIDs(accepted!)],
    job,
    selection: job && store.read(job.selection_ref),
  });
}
async function turn(text: string, interrupt: boolean) {
  accepted = undefined;
  const prior = dir + "/input-" + step + ".json";
  if (fs.existsSync(prior)) {
    const input = read(prior);
    assert(!interrupt && !fs.existsSync(dir + "/answer-" + step + ".json"));
    assert.equal(input.raw, hash(text));
    assert.equal(input.session, session);
    assert.equal(input.domain, info().domain);
    assert.equal(store.journalDigestAt(input.sequence), input.digest);
    assert.deepEqual(input.eventIDs, [
      ...store.inputAcceptedEventIDs(input.accepted),
    ]);
    assert(
      !auditLedger(
        dir + "/calls",
        restored?.denied.length ? "archive" : "strict",
      ).some(({ q }) => q.step === step && q.role === "main"),
    );
    const current = store.get<any>("Input", input.accepted);
    assert(["ACCEPTED", "CLAIMED"].includes(current.state));
    accepted = input.accepted;
    mark("claimed-recovery", {
      step,
      accepted,
      current,
      sessionState: host.session.state,
      recovery,
    });
  } else if (interrupt && arm === "candidate") {
    const before = sweeps().at(-1)?.generation ?? 0;
    hook = (j) => {
      if (!accepted) accept(text, j);
    };
    while (
      !accepted &&
      !blocked() &&
      host.session.state === "IDLE" &&
      (sweeps().at(-1)?.generation ?? 0) <= before + 1
    ) {
      await tick();
      if (live && !accepted) await sleep(300);
    }
    hook = undefined;
    if (!accepted) gap("NO_IN_FLIGHT_SEGMENT");
  } else if (interrupt) await idle(5000);
  if (!accepted) accept(text);
  if (
    !live &&
    scenario === "T3" &&
    step === 4 &&
    !fs.existsSync(dir + "/claimed-recovery.json")
  ) {
    mark("accepted-cut", { step, accepted });
    await app.close();
    process.exit(10);
  }
  await tick();
  if (live) {
    const guard = new Guard();
    while (host.session.state === "CAPACITY_BLOCKED") {
      const pending = rows("CompactionJob").some(
        (j) =>
          j.state === "FAILED" &&
          j.next_attempt_at &&
          Date.parse(j.next_attempt_at) > Date.now(),
      );
      if (!pending)
        guard.check(
          digest([rows("CompactionJob"), host.session.recovery_error]),
        );
      await idle(500);
    }
    if (
      host.session.state === "IDLE" &&
      store.get<any>("Input", accepted!).state !== "HANDLED"
    )
      await tick();
  }
  await host.drain();
  await host.settingsIdle();
  driver.healthy();
  const status = store.get<any>("Input", accepted!);
  assert.equal(
    status.state,
    "HANDLED",
    host.session.recovery_error ?? "INPUT_NOT_HANDLED",
  );
  const calls = auditLedger(
    dir + "/calls",
    restored?.denied.length ? "archive" : "strict",
  ).filter(({ q }) => q.step === step && q.role === "main");
  assert(calls.length, "MISSING_MAIN");
  mark("answer-" + step, {
    accepted,
    status,
    first: calls[0].q.call.id,
    answer: calls.at(-1)!.r.parsed,
    calls: calls.map(({ q }) => q.call.id),
  });
}
function owner(value: string, correction: boolean) {
  const old = correction
    ? store.get<any>("WorldAssertion", state.fact)
    : undefined;
  const change = {
    intent: old ? ("CORRECT" as const) : ("ASSERT" as const),
    subject: "role:master",
    predicate: "entity.note",
    value,
    ...(old
      ? { target_fact_id: old.id, expected_target_revision: old.revision }
      : {}),
  };
  const request = { version: 1 as const, batch_id: id(), changes: [change] };
  const receipt = app.world!.ownerChange(request, {
    session_id: session,
    task_id: null,
    execution_id: null,
  });
  mark("owner-" + step, { request, receipt });
  assert.equal(receipt.status, "COMMITTED");
  state.fact = rows("WorldAssertion").findLast((w) => w.value === value).id;
}
function taskFixture(body: string, summary: string) {
  const scope = app.scheduler.scopes.save({
    name: "雾桥纸样测色",
    kind: "NONE",
  });
  const plan = app.scheduler.propose("雾桥纸样测色", id(), session, {
    scopeID: scope.id,
    at: new Date(Date.now() + 86400000).toISOString(),
  });
  const result: TaskResult = {
    ...base(),
    schema_version: 1,
    record_type: "TaskResult",
    task_id: plan.id,
    scope_id: scope.id,
    execution_id: id(),
    outcome: "SUCCEEDED",
    summary,
    detail_ref: store.put(body, "text/plain"),
    limitations: ["Synthetic Task result fixture. No execution."],
    evidence: [store.put(body, "text/plain")],
    artifacts: [],
    needs_action: false,
    verified_by: "NOT_VERIFIED",
    observed_at: now(),
  };
  const event = store.event(
    "execution.finished",
    result,
    { session_id: null, task_id: plan.id, execution_id: result.execution_id },
    "EXECUTOR",
  );
  store.commit([result], [event]);
  mark("task-fixture", { scope, plan, result, event });
}
let replace = false;
try {
  await app.world!.migrate();
  assert.equal(app.world!.memorySearch.state, "ready");
  if (state.session) assert.equal(session, state.session);
  state.session = session;
  const stampID = store.epoch + "-" + process.pid;
  snapshot("open-" + stampID, {
    db,
    model: driver.model,
    config: { ...corpus.env, ...(state.armed ? corpus.armEnv : {}) },
    binding,
  });
  if (arm === "candidate")
    assert.equal(schedule().period_seconds, state.armed ? 5 : null);
  else assert(!schedule());
  if (state.armed && !fs.existsSync(dir + "/arm.json"))
    mark("arm", { schedule: schedule() });
  if (
    fs.existsSync(dir + "/cut.json") &&
    !fs.existsSync(dir + "/recovered.json")
  ) {
    const cut = read(dir + "/cut.json");
    assert(
      cut.pid !== process.pid &&
        cut.epoch < store.epoch &&
        cut.domain === info().domain &&
        cut.session === session,
    );
    const old = jobs().find((j) => j.id === cut.job?.id);
    if (cut.job) assert.deepEqual(old, cut.job);
    mark("recovered", { cut, old, schedule: schedule() });
  }
  if (fs.existsSync(dir + "/post-cut.json")) {
    const post = read(dir + "/post-cut.json");
    assert(
      post.pid !== process.pid &&
        post.epoch < store.epoch &&
        post.domain === info().domain &&
        post.session === session,
    );
    assert.deepEqual(
      jobs().find((j) => j.id === post.job.id),
      post.job,
    );
    mark("post-recovered", { post, schedule: schedule() });
  }
  for (; step < planned.length; step++) {
    const [op, arg, other] = planned[step];
    const name = "step-" + String(step).padStart(2, "0") + "-" + op;
    const resumedCut = op === "restart" && fs.existsSync(dir + "/cut.json");
    const existing = fs.existsSync(dir + "/input-" + step + ".json");
    if (existing || restored?.step === step)
      assert(fs.existsSync(dir + "/" + name + "-before.json"));
    else if (!resumedCut) snapshot(name + "-before");
    console.log(stamp(), arm, scenario, step, op, "before", store.sequence);
    if (["main", "ask", "pressure", "interrupt", "tail"].includes(op))
      await turn(String(arg), op === "interrupt" || op === "tail");
    else if (op === "world" || op === "correct")
      owner(String(arg), op === "correct");
    else if (op === "task-original") taskFixture(String(arg), other);
    else if (op === "ordinary") {
      await idle(1250);
      const count = () =>
        new Set(ordinary().map((c) => c.source_end_sequence)).size;
      const pending = () =>
        rows("MaintenanceCycle").some(
          (c) => c.state === "PENDING" && c.next_attempt_at,
        ) ||
        rows("CompactionJob").some(
          (j) => j.state === "FAILED" && j.next_attempt_at,
        ) ||
        rows("MemoryExtractionJob").some(
          (j) => !j.merged && (j.next_attempt_at || j.merge_next_attempt_at),
        );
      while (live && count() < Number(arg) && pending()) {
        const last = store.sequence;
        await idle(1000);
        if (
          last === store.sequence &&
          rows("CompactionJob").some(
            (j) => j.state === "FAILED" && !j.next_attempt_at,
          )
        )
          break;
      }
      if (count() < Number(arg)) gap("ORDINARY_PREREQUISITE_NOT_MET");
    } else if (op === "arm") {
      state.armed = true;
      replace = true;
    } else if (op === "restart") {
      if (!resumedCut) {
        if (arm === "candidate") {
          const commit = store.commit.bind(store);
          store.commit = (...args) => {
            commit(...args);
            const row = args[0].find(
              (r: any) =>
                r.record_type === "AlignmentJob" &&
                r.candidate_ref &&
                r.call_id &&
                !r.publication_ref,
            );
            if (row) {
              mark("cut", {
                job: row,
                schedule: schedule(),
                kind: "SAVED_CANDIDATE_BEFORE_PUBLICATION",
              });
              process.kill(process.pid, "SIGKILL");
            }
          };
          while (!blocked() && !sweeps().some((s) => s.state === "COMPLETE")) {
            await tick();
            if (live) await sleep(300);
          }
          gap("NO_CANDIDATE_FOR_CUT");
        } else await idle(5000);
        mark("cut", { kind: "IDLE_RESTART" });
        replace = true;
      } else if (
        arm === "candidate" &&
        !fs.existsSync(dir + "/post-cut.json")
      ) {
        // Separate, labeled cuts in one real lineage. The original candidate
        // is recovered first, then its publication must survive a lost ACK.
        const prior = read(dir + "/cut.json");
        const commit = store.commit.bind(store);
        store.commit = (...args) => {
          commit(...args);
          const job = args[0].find(
            (r: any) =>
              r.record_type === "AlignmentJob" &&
              r.publication_ref &&
              r.id === prior.job?.id,
          );
          if (job) {
            mark("post-cut", {
              job,
              schedule: schedule(),
              kind: "AFTER_PUBLICATION_BEFORE_ACK",
            });
            process.kill(process.pid, "SIGKILL");
          }
        };
        await tick();
      }
    } else if (op === "review" || op === "rewind")
      await review(op === "rewind");
    else throw Error("UNKNOWN_STEP");
    await app.world!.memorySearch.catchUp();
    snapshot(name + "-after");
    state.next = step + 1;
    writePrivateJSON(progress, state);
    console.log(stamp(), arm, scenario, step, op, "after", store.sequence);
    if (replace) break;
  }
  if (!replace) {
    driver.healthy();
    snapshot("end", {
      calls: auditLedger(
        dir + "/calls",
        restored?.denied.length ? "archive" : "strict",
      ).length,
    });
  }
} finally {
  await app.close();
}
if (replace) process.exitCode = 10;
