import assert from "node:assert/strict";
import fs from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import type {
  Receipt,
  RequestStatus,
} from "../../../src/pi_secretary/src/api/contracts.ts";
import { fingerprint } from "../../../src/pi_secretary/src/api/protocol.ts";
import { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import { sourceIdentity } from "../../../src/pi_secretary/src/memory-sources.ts";
import { proofSources } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { getInstructions } from "../../../src/pi_secretary/src/instructions.ts";
import { emptySettings } from "../../../src/pi_secretary/src/settings-payload.ts";
import { memoryItems } from "../../../src/pi_secretary/src/memory-state.ts";
import { workingMemoryMessage } from "../../../src/pi_secretary/src/context-projection.ts";
import { ietfTransport } from "../../../src/pi_secretary/src/rfc-transport.ts";
import { scenario as research } from "../issue127/scenario.ts";
import { limited, failOnce } from "../issue127/control.ts";
import {
  read,
  seal,
  stamp,
  digest,
  hash,
  run,
  Guard,
  manifest,
} from "../issue145/common.ts";
import { capacityOpportunity, dispositionGap } from "./opportunity.ts";
import { resumable } from "./recovery.ts";
import { inspect } from "../issue145/pg.ts";
import { beforeSend, credential, location, verify } from "./control.ts";
import { audit, capture } from "./wire.ts";
import { diagnostics, watermark } from "./diagnostics.ts";
import {
  busyText,
  taskGoal,
  strictGoal,
  type Step,
  type Scenario,
} from "./plan.ts";

const [label, token, n] = process.argv.slice(2),
  phase = Number(n);
assert(
  process.argv.length === 5 && Number.isSafeInteger(phase) && phase >= 0,
  "CONTROLLER_REQUIRED",
);
assert(!process.stdin.isTTY, "CONTROLLER_REQUIRED");
const admission = { controller: process.ppid, label, token, phase };
const dir = location(label);
assert.deepEqual(
  read(dir + "/controller-" + phase + ".json"),
  admission,
  "CONTROLLER_REQUIRED",
);
assert.deepEqual(
  JSON.parse(fs.readFileSync(0, "utf8")),
  admission,
  "CONTROLLER_REQUIRED",
);
const { snapshot, requests, approval } = verify(dir, token);
const {
  scenario,
  script,
  live,
}: { scenario: Scenario; script: Step[]; live: boolean } = snapshot;
assert.notEqual(scenario, "probe");
assert.equal(read(dir + "/reserved.json").token, token);
const started = performance.now();
const resumeFile = dir + "/continuation-" + phase + ".json";
const continuation = fs.existsSync(resumeFile) ? read(resumeFile) : null;
const prev =
  continuation?.checkpoint ??
  (phase ? read(dir + "/cut-" + (phase - 1) + ".json") : null);
if (prev) {
  assert.equal(
    prev.objects,
    digest(manifest(dir + "/core/objects")),
    "CAS_DRIFT",
  );
  assert.equal(
    prev.journal,
    hash(fs.readFileSync(dir + "/core/journal.jsonl")),
  );
  assert.deepEqual(prev.calls, manifest(dir + "/calls"));
}
if (continuation) {
  assert.equal(continuation.token, token);
  assert.deepEqual(
    continuation.sourceExit,
    read(dir + "/exit-" + (phase - 1) + ".json"),
  );
  assert.equal(continuation.sourceExit.pid, prev.pid);
  assert.equal(
    read(dir + "/import-" + phase + ".json").closedHash,
    continuation.closedHash,
  );
} else if (prev) {
  const exit = read(dir + "/exit-" + (phase - 1) + ".json");
  assert(
    exit.pid === prev.pid &&
      ((exit.code === 10 && !exit.signal) ||
        (!live && scenario === "cut" && exit.signal === "SIGKILL")) &&
      exit.cut === digest(prev),
  );
}
seal(dir + "/entry-" + phase + ".json", {
  at: stamp(),
  pid: process.pid,
  token,
});
let step = prev?.next ?? 0;
const pg = read(dir + "/pg.json"),
  identity = await inspect(pg),
  expected = read(dir + "/pg-verified.json");
assert.equal(pg.runID, label);
assert.deepEqual({ ...identity, backend: expected.backend }, expected);
process.env.HOME = dir;
Object.assign(process.env, snapshot.env);
const fixture = !live ? await import("./fixture.ts") : null;
let app: App, hook: ((role: string) => Promise<void>) | undefined;
const driver = capture({
  dir,
  scenario,
  freeze: token,
  app: () => app,
  step: () => step,
  during: async (role) => hook?.(role),
  key: live ? credential() : undefined,
  window: snapshot.window,
  expectedVersion: approval?.probe?.returnedVersion,
  beforeSend: () => beforeSend(dir, token, snapshot),
  simulate: fixture?.fixture,
});
app = await App.open(
  dir + "/core",
  { main: driver.main, task: driver.task },
  pg.dsn,
  {
    pushDelivery: async () => {
      throw Error("EXTERNAL_PUSH_FORBIDDEN");
    },
  },
);
const { store, host } = app,
  session = host.sessionID;
const rows = (type: string) => store.all<any>(type);
const schedule = () => rows("AlignmentSchedule")[0];
const jobs = () => rows("AlignmentJob");
const cycles = () =>
  rows("MaintenanceCycle").filter(
    (c) => c.owner_type === "CompactionJob" && c.state === "COMPLETE",
  );
const serial = () => ({
  at: stamp(),
  mono: performance.now(),
  phase,
  step,
  pid: process.pid,
  epoch: store.epoch,
  session,
  ...sourceIdentity(store),
  sequence: store.sequence,
  event: store.eventSequence,
  digest: store.digest,
  rss: process.memoryUsage().rss,
});
const mark = (name: string, data: object = {}) =>
  seal(dir + "/" + name + ".json", { ...serial(), ...data });
const snap = (name: string, data: object = {}) => {
  assert.equal(rows("PushTarget").length, 0, "EXTERNAL_PUSH_TARGET");
  assert.equal(rows("PushDispatch").length, 0, "EXTERNAL_PUSH_DISPATCH");
  assert(
    rows("Notification").every((n) => n.channel === "local-ui"),
    "NONLOCAL_NOTIFICATION",
  );
  const cs = store.get<any>("Consciousness", host.session.consciousness_id);
  const header = workingMemoryMessage(cs, store);
  mark(name, {
    ...data,
    cs,
    header,
    items: memoryItems(store, cs),
    sessionState: host.session,
    schedule: schedule(),
    index: app.world!.memorySearch.status(),
    watermark: watermark(app),
    cycles: cycles().map((c) => ({
      id: c.id,
      proof: c.proof_ref,
      sources: proofSources(store, c.proof_ref, session, store.sequence),
    })),
    ...Object.fromEntries(
      [
        "Notification",
        "TaskPlan",
        "Execution",
        "TaskResult",
        "Feedback",
        "Input",
        "WorldAssertion",
        "WorldProposal",
        "AuthorizationRequest",
        "WakeTimer",
        "AlignmentSweep",
        "AlignmentJob",
        "AlignmentFinding",
        "MemoryExtractionJob",
        "MaintenanceCycle",
        "CompactionJob",
        "SettingsApplication",
      ].map((t) => [t, rows(t)]),
    ),
  });
};
const server = await serveCore(app, 0, undefined, { pump: false });
// The local API may lose a response at an idle socket boundary. Never POST
// twice to recover from that. A GET can prove admission, even after restart.
class OwnerClient extends CoreClient {
  override async command(
    route: string,
    body: Parameters<CoreClient["command"]>[1],
  ): Promise<Receipt> {
    const id = body.request_id;
    let receipt: Receipt;
    try {
      receipt = await super.command(route, body);
      if (!live && scenario === "cut" && phase === 0 && id === requests[0])
        throw Error("SIMULATED_LOST_ACK");
    } catch (e) {
      mark("missing-ack-" + id, { route, body, error: String(e) });
      receipt = (await this.query<RequestStatus>("requests/" + id)).receipt;
      mark("reconciled-" + id, { route, receipt });
    }
    const record = store.get<any>("ApiCommand", id);
    assert.equal(
      record.request_hash,
      fingerprint({ owner: api.owner_id, path: route, body }),
    );
    assert.equal(record.owner_id, api.owner_id);
    assert.equal(record.command, route);
    assert.deepEqual(store.read(record.arguments_ref), body);
    assert.equal(receipt.command, route);
    assert.equal(receipt.request_id, id);
    assert(
      !["UNKNOWN", "FAILED"].includes(receipt.state) && !receipt.error_code,
      "API_OUTCOME_UNRESOLVED",
    );
    return receipt;
  }
}
const client = new OwnerClient(server.endpoint);
const api = await client.core();
assert.equal(api.mode, live ? "live" : "fixture");
let error: unknown,
  pumping = false,
  paused = true;
const healthy = () => {
  driver.healthy();
  if (error) throw error;
};
const tick = async () => {
  if (!pumping && !error) {
    pumping = true;
    try {
      driver.healthy();
      await app.pump();
    } catch (e) {
      error = e;
    } finally {
      pumping = false;
    }
  }
  healthy();
};
const pulse = setInterval(() => {
  if (!paused) void tick().catch((e) => (error = e));
}, 300);
const pause = async () => {
  paused = true;
  while (pumping) await sleep(5);
};
app.scheduler.rfcTransport = limited(
  dir,
  fixture?.transport ??
    ((request, signal) => {
      beforeSend(dir, token, snapshot);
      return ietfTransport(request, signal);
    }),
  new AbortController().signal,
  (stage, e) => {
    error = e;
    failOnce(dir, stage, e);
  },
);
async function stable(name: string) {
  await pause();
  try {
    for (let i = 0; i < 4; i++) {
      const seq = store.sequence;
      try {
        const a = await diagnostics(app, client),
          b = await diagnostics(app, client);
        assert.deepEqual(a.before, b.before, "SNAPSHOT_MOVED");
        assert.equal(a.sha, b.sha, "READ_CHANGED");
        assert.deepEqual(a.index, b.index, "READ_CHANGED");
        mark("diagnostics-" + name, { a, b });
        return;
      } catch (e) {
        if (
          seq === store.sequence &&
          !/CURSOR|SNAPSHOT_MOVED|fetch failed|ECONNRESET/.test(String(e))
        )
          throw e;
        mark("stale-" + name + "-" + i, { seq, message: String(e) });
      }
    }
    throw Error("DIAGNOSTICS_MOVING");
  } finally {
    paused = scenario === "task";
  }
}
const apiCommand = async (
  name: string,
  route: string,
  request_id: string,
  fields: object,
) => {
  const body = { ...fields, request_id };
  mark(name + "-request", { body, route, testIdentity: "ISOLATED_MASTER_UI" });
  const receipt = await client.command(route, body);
  mark(name + "-receipt", { receipt });
  assert.equal(receipt.request_id, request_id);
  return receipt;
};
async function settle() {
  await tick();
  await host.drain();
  await app.scheduler.idle();
  await host.settingsIdle();
  healthy();
}
async function opportunity(name: string) {
  if (host.session.state !== "CAPACITY_BLOCKED") return;
  // Settle joins active work. Freeze periodic pumping for the observed
  // backoff so no unrelated tick can claim or extend the single opportunity.
  await pause();
  try {
    healthy();
    audit(dir + "/calls", token);
    await capacityOpportunity(app, name, settle, snap);
    audit(dir + "/calls", token);
  } finally {
    paused = scenario === "task";
  }
}
class Paused extends Error {}
let lastCheckpoint = -1,
  lastNext = -1;
function checkpoint(next: number) {
  if (
    !resumable(scenario) ||
    next >= script.length ||
    (store.sequence === lastCheckpoint && next === lastNext) ||
    !host.withdrawalIdle ||
    host.session.state !== "IDLE" ||
    rows("Input").some((i) => ["ACCEPTED", "CLAIMED"].includes(i.state)) ||
    rows("ModelCall").some((c) => c.state !== "RESPONSE_SAVED") ||
    rows("Execution").length ||
    rows("Operation").length ||
    rows("SettingsApplication").some((r) => r.state !== "APPLIED")
  )
    return;
  const calls = manifest(dir + "/calls");
  if (Object.keys(calls).length !== 2 * rows("ModelCall").length) return;
  healthy();
  lastCheckpoint = store.sequence;
  lastNext = next;
  // Consecutive read-only steps can share the same journal sequence.
  const name = `save-${phase}-${store.sequence}-${next}`;
  if (!fs.existsSync(dir + "/" + name + ".json"))
    mark(name, {
      next,
      calls,
      data_domain_id: api.data_domain_id,
      schedule: schedule(),
      objects: digest(manifest(dir + "/core/objects")),
      journal: hash(fs.readFileSync(dir + "/core/journal.jsonl")),
    });
  if (!live && scenario === "checkpoint" && !phase)
    process.kill(process.pid, "SIGKILL");
  if (fs.existsSync(dir + "/pause-request.json")) throw new Paused();
}
async function until(
  predicate: () => boolean,
  why: string,
  waiting: () => boolean = () => false,
) {
  let last = store.sequence,
    at = Date.now();
  do {
    await settle();
    await opportunity(String(step));
    if (predicate()) return;
    if (["ORDINARY", "REVIEW"].includes(why)) {
      if (fs.existsSync(dir + "/pause-request.json")) lastCheckpoint = -1;
      // The wait has no outstanding input. Keep its original goal on resume.
      if (store.sequence !== lastCheckpoint) checkpoint(step);
    }
    if (
      host.session.state !== "IDLE" &&
      host.session.state !== "CAPACITY_BLOCKED" &&
      host.withdrawalIdle
    )
      throw Error("SESSION_" + host.session.state);
    if (last !== store.sequence || waiting()) {
      last = store.sequence;
      at = Date.now();
    }
    if (Date.now() - at > 5000 && host.withdrawalIdle)
      throw Error("NO_PROGRESS_" + why);
    await sleep(300);
  } while (true);
}
const retryDue = () =>
  [
    ...rows("CompactionJob"),
    ...rows("MemoryExtractionJob"),
    ...rows("MaintenanceCycle"),
    ...jobs(),
  ].some((r) =>
    [r.next_attempt_at, r.merge_next_attempt_at].some(
      (t) => Date.parse(t) > Date.now(),
    ),
  );
async function turn(text: string, interrupt = false) {
  let input: any;
  const send = async () => {
    const receipt = await apiCommand(
      "input-" + step,
      "messages",
      requests[step],
      { text },
    );
    input =
      receipt.resource_ids.find((r) => r.type === "Input")?.id ??
      rows("Input").find(
        (i) =>
          i.dedupe_key === requests[step] && i.payload.sha256 === hash(text),
      )?.id;
    assert(input, "MISSING_INPUT_ID");
    const current = store.get<any>("Input", input);
    assert.equal(current.dedupe_key, requests[step]);
    assert.equal(current.payload.sha256, hash(text));
    mark("input-" + step, {
      input,
      ids: [...store.inputAcceptedEventIDs(input)],
      sha: hash(text),
    });
  };
  if (interrupt) await during("alignment", send);
  if (!input) {
    assert(
      !fs.existsSync(dir + "/input-" + step + "-request.json"),
      "UNRESOLVED_INPUT",
    );
    await send();
  }
  await until(
    () =>
      store.get<any>("Input", input).state === "HANDLED" && host.withdrawalIdle,
    "MAIN",
    retryDue,
  );
  const calls = audit(dir + "/calls", token).filter(
    ({ q }) => q.role === "main" && q.step === step,
  );
  assert(calls.length);
  mark("reply-" + step, {
    input,
    ids: calls.map((c) => c.q.call.id),
    answer: calls.at(-1)!.r.parsed.text,
  });
}
function owner(value: string, correct = false) {
  const existing = rows("WorldAssertion").find(
    (a) => a.status === "LIVE" && a.value === value,
  );
  if (existing && !correct) {
    mark("owner-" + step, { alreadyRecorded: existing.id });
    return;
  }
  const original = script.find(([op]) => op === "world")?.[1];
  const prior = correct
    ? rows("WorldAssertion").findLast(
        (a) =>
          a.predicate_key === "entity.note" &&
          a.status === "LIVE" &&
          a.value === original,
      )
    : undefined;
  if (correct) assert(prior, "NO_ASSERTION_TO_CORRECT");
  const request = {
    version: 1 as const,
    batch_id: requests[step],
    changes: [
      {
        intent: prior ? ("CORRECT" as const) : ("ASSERT" as const),
        subject: "role:master",
        predicate: "entity.note",
        value,
        ...(prior
          ? {
              target_fact_id: prior.id,
              expected_target_revision: prior.revision,
            }
          : {}),
      },
    ],
  };
  const receipt = app.world!.ownerChange(request, {
    session_id: session,
    task_id: null,
    execution_id: null,
  });
  mark("owner-" + step, { request, receipt });
  assert.equal(receipt.status, "COMMITTED");
}
const blocked = () =>
  jobs().find(
    (j) => j.state === "FAILED" && !j.replaced_by && !j.next_attempt_at,
  );
const gap = (reason: string) => mark("gap-" + step, { reason });
async function during(role: string, action: () => Promise<void>) {
  let fired = false;
  const before = rows("AlignmentSweep").at(-1)?.generation ?? 0;
  hook = async (which) => {
    if (!fired && role === which) {
      fired = true;
      snap("in-flight-" + step);
      await action();
    }
  };
  try {
    await until(
      () =>
        fired ||
        !!blocked() ||
        (rows("AlignmentSweep").at(-1)?.generation ?? 0) > before + 1,
      "SEGMENT",
      () => retryDue() || Number(schedule().next_due_ms) > Date.now(),
    );
    if (!fired) gap("NO_IN_FLIGHT_" + role);
  } finally {
    hook = undefined;
  }
}
async function review(rewind: boolean) {
  const priorGoal =
    continuation &&
    prev.next === step &&
    fs.existsSync(dir + "/goal-" + step + ".json")
      ? read(dir + "/goal-" + step + ".json")
      : null;
  const through =
    priorGoal?.through ??
    store.logs.findLast((e) =>
      [
        "input.accepted",
        "main.message",
        "execution.finished",
        "feedback.delivered",
        "notification.queued",
        "world.owner_requested",
      ].includes(e.event_type),
    )?.sequence ??
    0;
  const generation =
    priorGoal?.generation ??
    Math.max(
      0,
      ...rows("AlignmentSweep")
        .filter((s) => s.state === "COMPLETE")
        .map((s) => s.generation),
    ) + (rewind ? 1 : 0);
  const due = Number(schedule().next_due_ms);
  if (!priorGoal) mark("goal-" + step, { through, generation, due });
  const guard = new Guard();
  let last = "";
  await until(
    () => {
      if (blocked()) {
        gap(blocked().last_error);
        return true;
      }
      const sweeps = rows("AlignmentSweep");
      const done = sweeps.some(
        (s) =>
          s.state === "COMPLETE" &&
          s.upper_event_sequence >= through &&
          s.generation >= generation,
      );
      const pending = rows("AlignmentFinding").filter(
        (f) =>
          f.state === "PENDING_FORWARD_CHECK" && f.source_sequence <= through,
      );
      if (done && !pending.length && host.withdrawalIdle) return true;
      const job = jobs().at(-1);
      if (job && job.id !== last) {
        last = job.id;
        guard.check(
          digest([
            job.stage,
            job.last_error,
            sweeps.at(-1)?.reviewed_count,
            pending.map((p) => p.forward_ref),
          ]),
        );
      }
      return false;
    },
    "REVIEW",
    () => retryDue() || Number(schedule().next_due_ms) > Date.now(),
  );
}
async function ordinary(count: number) {
  const target = store.events("input.handled").at(-1)?.sequence ?? 0;
  const enough = () =>
    new Set(cycles().map((c) => c.source_end_sequence)).size >= count &&
    cycles().some((c) => c.source_end_sequence >= target);
  const due = Math.max(
    Date.now() + 60000,
    ...rows("CompactionJob")
      .filter((j) => j.mode !== "CONTEXT_COMPACTION")
      .map((j) => Date.parse(j.updated_at) + 120000),
  );
  if (!fs.existsSync(dir + "/goal-" + step + ".json"))
    mark("goal-" + step, { target, count, due });
  await until(
    () => {
      if (enough() && host.withdrawalIdle) return true;
      const unresolved = dispositionGap(app, scenario, target, count);
      if (unresolved) {
        mark("gap-" + step, unresolved);
        return true;
      }
      if (
        host.withdrawalIdle &&
        (rows("MaintenanceCycle").some((c) => c.state === "TERMINAL_FAILED") ||
          rows("CompactionJob").some(
            (j) => j.state === "FAILED" && !j.next_attempt_at,
          ))
      ) {
        gap("ORDINARY_TERMINAL");
        return true;
      }
      return false;
    },
    "ORDINARY",
    () => Date.now() <= due || retryDue(),
  );
}
async function taskCheck() {
  const [e] = rows("Execution");
  assert.equal(rows("Execution").length, 1);
  const root = app.scheduler.rootFor(e);
  const files = fs.readdirSync(root);
  mark("task-check-" + step, {
    files,
    execution: await client.query("executions/" + e.id),
    task: await client.query("tasks/" + e.task_id),
    api: await client.query("diagnostics/tasks/" + e.task_id),
  });
  assert.equal(e.state, "SUCCEEDED");
  assert.equal(e.task_mode, scenario === "strict" ? "strict" : "default");
  if (scenario === "strict") {
    assert.deepEqual(files, ["strict.txt"]);
    assert.equal(
      fs.readFileSync(root + "/strict.txt", "utf8"),
      "STRICT_APPROVED_OK",
    );
  } else assert.deepEqual(files, []);
}
async function perform(op: string, arg: Step[1]) {
  switch (op) {
    case "ordinary":
      return ordinary(Number(arg));
    case "world":
    case "correct":
      return owner(String(arg), op === "correct");
    case "quiet": {
      assert.equal(arg, 2);
      // Two separate, real scheduled opportunities without a new input.
      // A coalesced or delayed check is evidence, never a second success.
      for (let n = 1; n <= 2; n++) {
        const due = Number(schedule().next_due_ms);
        assert(Number.isSafeInteger(due));
        await until(
          () => Number(schedule().next_due_ms) > due,
          "QUIET",
          () => Date.now() <= due || retryDue(),
        );
        snap("quiet-" + step + "-" + n, { due });
      }
      return;
    }
    case "review":
    case "rewind":
      return review(op === "rewind");
    case "during":
      await during("alignment", async () => {
        if (arg === "unrelated") owner("The garden is open.");
        if (arg === "settings") {
          await apiCommand("draft", "settings/draft", requests[step], {
            expected_revision: String(app.settings.draft().revision),
            payload: {
              ...emptySettings(),
              instructions: {
                content: "Use metric units in reports.",
                expected_revision: String(getInstructions(store).revision),
              },
            },
          });
          await apiCommand("apply", "settings/apply", requests.at(-1), {
            expected_revision: String(app.settings.draft().revision),
          });
        }
      });
      return;
    case "timer": {
      const at = new Date(Date.now() + 15000).toISOString();
      mark("timer", {
        timer: host.wakeups.schedule(
          requests[step],
          { at, note: String(arg) },
          [store.events("input.accepted")[0].event_id],
        ),
      });
      return;
    }
    case "overdue":
      await until(
        () =>
          rows("WakeTimer")[0].state === "FIRED" &&
          rows("Input").every((i) => i.state === "HANDLED"),
        "TIMER",
        () => Date.parse(rows("WakeTimer")[0].at) > Date.now(),
      );
      assert.equal(
        rows("Input").filter((i) => i.producer === "TIMER").length,
        1,
      );
      return;
    case "recover": {
      assert(!live && scenario === "cut");
      const id = rows("Input").find((i) => i.dedupe_key === requests[step])!.id;
      const receipt = await apiCommand(
        "recovered",
        "messages",
        requests[step],
        { text: String(arg) },
      );
      assert.equal(receipt.request_id, requests[step]);
      await until(
        () => store.get<any>("Input", id).state === "HANDLED",
        "RECOVERY",
      );
      assert.equal(
        rows("Input").filter((i) => i.dedupe_key === requests[step]).length,
        1,
      );
      assert.equal([...store.inputAcceptedEventIDs(id)].length, 1);
      return;
    }
    case "task":
      assert.equal(scenario, "task");
      assert.equal(arg, JSON.stringify(taskGoal));
      await apiCommand("task", "task-requests", requests[step], taskGoal);
      // Use the normal Scheduler for one independent Task only. Do not pump
      // feedback into Main or start a second maintenance workload.
      app.scheduler.tick();
      await app.scheduler.idle();
      healthy();
      assert.equal(rows("Execution")[0]?.state, "SUCCEEDED");
      assert.equal(rows("Operation").length, 0);
      assert.equal(rows("AuthorizationRequest").length, 0);
      assert.equal(rows("TaskResult").length, 1);
      mark("task-result", { summary: rows("TaskResult")[0].summary });
      return;
    case "strict":
      await apiCommand("strict", "task-requests", requests[step], strictGoal);
      await until(
        () => rows("Execution")[0]?.state === "WAIT_AUTH",
        "AUTHORIZATION",
      );
      assert.equal(rows("AuthorizationRequest").length, 1);
      assert.deepEqual(
        fs.readdirSync(app.scheduler.rootFor(rows("Execution")[0])),
        [],
      );
      return;
    case "approve": {
      const [a] = rows("AuthorizationRequest");
      const [e] = rows("Execution");
      assert(
        a.state === "PENDING" &&
          a.scope.execution_id === e.id &&
          e.task_mode === "strict" &&
          e.state === "WAIT_AUTH",
      );
      assert.deepEqual(fs.readdirSync(app.scheduler.rootFor(e)), []);
      await apiCommand(
        "approve",
        "authorizations/" + a.id + "/decision",
        requests[step],
        {
          expected_revision: String(a.revision),
          display_hash: a.display_hash,
          decision: "APPROVE",
        },
      );
      await until(
        () =>
          rows("Execution")[0].state === "SUCCEEDED" &&
          rows("Feedback").some((f) => f.state === "HANDLED"),
        "STRICT",
      );
      return;
    }
    case "check-task":
      return taskCheck();
    case "research": {
      let busy = false;
      hook = async (role) => {
        if (role === "task" && !busy) {
          busy = true;
          snap("busy");
          await apiCommand("busy", "messages", requests[1], { text: busyText });
        }
      };
      try {
        const result = await research(
          app,
          client,
          [requests[0], requests[2]],
          healthy,
          [String(arg), String(script[2][1])],
          (index) => opportunity("research-" + index),
        );
        assert(busy);
        mark("research", { result });
      } finally {
        hook = undefined;
      }
      step += 2;
      return;
    }
    case "main":
    case "ask":
    case "inventory":
    case "pressure":
    case "interrupt":
    case "tail":
    case "pre":
    case "post":
      return turn(String(arg), op === "interrupt" || op === "tail");
    default:
      throw Error("UNPLANNED_" + op);
  }
}
try {
  assert.equal(schedule().period_seconds, 120);
  if (prev) {
    assert(
      prev.pid !== process.pid &&
        prev.epoch < store.epoch &&
        prev.session === session &&
        prev.domain === serial().domain &&
        api.data_domain_id === prev.data_domain_id &&
        prev.digest === store.journalDigestAt(prev.sequence),
    );
    assert.deepEqual(schedule(), prev.schedule);
  }
  snap("ready-" + phase, {
    api,
    readyMs: performance.now() - started,
    pg: identity,
    settings: app.settings.runtimeHash,
    cas: run("du", ["-sk", dir + "/core/objects"]),
    database: run("du", ["-sk", pg.root + "/data"]),
  });
  await stable("ready-" + phase);
  for (; step < script.length; step++) {
    const [op, arg] = script[step];
    console.log(stamp(), scenario, step, op, store.sequence);
    if (
      !continuation ||
      prev.next !== step ||
      !fs.existsSync(dir + "/before-" + step + ".json")
    )
      snap("before-" + step, { op });
    else
      assert(["review", "rewind", "ordinary"].includes(op), "UNSAFE_REENTRY");
    if (op === "restart") {
      await pause();
      await app.scheduler.idle();
      await host.drain();
      await host.settingsIdle();
      healthy();
      await stable("cut-" + phase);
      await pause();
      if (!live && scenario === "cut") {
        await apiCommand("pre-cut", "messages", requests[step + 1], {
          text: script[step + 1][1],
        });
        assert.equal(rows("Input").at(-1).state, "ACCEPTED");
      }
      snap("cut-" + phase, {
        next: step + 1,
        journal: hash(fs.readFileSync(dir + "/core/journal.jsonl")),
        objects: digest(manifest(dir + "/core/objects")),
        calls: manifest(dir + "/calls"),
        data_domain_id: api.data_domain_id,
      });
      if (!live && scenario === "cut") process.kill(process.pid, "SIGKILL");
      process.exitCode = 10;
      break;
    }
    await perform(op, arg);
    healthy();
    snap("after-" + step, { op });
    checkpoint(step + 1);
  }
  if (!process.exitCode) {
    if (scenario !== "task") await settle();
    await stable("end");
    await pause();
    snap("end", {
      cas: run("du", ["-sk", dir + "/core/objects"]),
      database: run("du", ["-sk", pg.root + "/data"]),
    });
  }
} catch (e) {
  if (e instanceof Paused) {
    await pause();
    process.exitCode = 20;
  } else {
    failOnce(dir, "step-" + step, e);
    try {
      snap("interrupted", { message: String(e) });
    } catch {}
    throw e;
  }
} finally {
  clearInterval(pulse);
  await driver.close();
  await server.close();
}
