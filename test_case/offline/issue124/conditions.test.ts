import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import type {
  ConditionResult,
  Execution,
  Precondition,
  TaskPlan,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  classifyInspection,
  scopeConditionID,
} from "../../../src/pi_secretary/src/task-conditions.ts";

async function fixture(
  body: (f: { app: App; root: string }) => Promise<void>,
  stream: StreamFn = fixtureStream,
) {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "issue124-conditions-")),
  );
  const app = await App.open(path.join(root, "data"), {
    model: fixtureModel,
    stream,
  });
  try {
    await body({ app, root });
  } finally {
    await app.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const precondition = (
  kind: Precondition["kind"],
  target: string,
): Precondition => ({
  condition_id: id(),
  kind,
  target,
  required_revision: null,
});

const executions = (app: App) => app.store.all<Execution>("Execution");
const workDir = (app: App, planID: string) =>
  path.join(app.scheduler.workspace, planID, "work");
const checked = (app: App, eid: string) =>
  app.store.get<Execution>("Execution", eid).condition_results;

function one(e: Execution, conditionID: string): ConditionResult {
  const found = e.condition_results.find((c) => c.condition_id === conditionID);
  assert.ok(found, "condition " + conditionID + " was not recorded");
  return found;
}

function gate(e: Execution): ConditionResult {
  const found = e.condition_results.at(-1);
  assert.ok(found);
  assert.equal(found.condition_id, scopeConditionID(e.id));
  return found;
}

type Snapshot = {
  sequence: number;
  eventSequence: number;
  records: number;
  logs: number;
  revisions: Record<string, number>;
  checked: string;
};

function snapshot(app: App, eid: string): Snapshot {
  const e = app.store.get<Execution>("Execution", eid);
  return {
    sequence: app.store.sequence,
    eventSequence: app.store.eventSequence,
    records: app.store.all().length,
    logs: app.store.logs.length,
    revisions: Object.fromEntries(
      executions(app).map((x) => [x.id, x.revision]),
    ),
    checked: JSON.stringify(e.condition_results),
  };
}

async function until(predicate: () => boolean, label: string) {
  for (let attempt = 0; attempt < 500; attempt++) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw Error("TIMEOUT: " + label);
}

const errno = (code: string) =>
  Object.assign(new Error(code + ": synthetic failure"), { code });

test("RESOURCE_PRESENT observes presence, absence and unverifiable paths", () =>
  fixture(async ({ app }) => {
    const plan = app.scheduler.propose(
      "resource presence",
      id(),
      app.host.sessionID,
      {
        preconditions: [precondition("RESOURCE_PRESENT", "input/ready.txt")],
      },
    );
    app.scheduler.tick();
    const created = executions(app)[0];
    assert.equal(created.state, "WAIT_PRECONDITION");
    assert.equal(created.plan_revision, plan.revision);
    const absent = one(created, plan.preconditions[0].condition_id);
    assert.equal(absent.status, "NOT_MET");
    assert.equal(absent.reason_code, "PREDICATE_FALSE");
    assert.equal(gate(created).status, "MET");
    assert.match(gate(created).error_fingerprint!, /^[a-f0-9]{64}$/);
    // Nothing was dispatched while the predicate was false.
    assert.equal(app.store.all("Dispatch").length, 0);
    assert.equal(app.store.all("ModelCall").length, 0);

    const work = workDir(app, plan.id);
    fs.mkdirSync(path.join(work, "input"), { recursive: true });
    app.scheduler.ready(created.id);
    const stillAbsent = one(
      app.store.get("Execution", created.id),
      plan.preconditions[0].condition_id,
    );
    assert.equal(stillAbsent.status, "NOT_MET");
    assert.equal(stillAbsent.reason_code, "PREDICATE_FALSE");

    fs.writeFileSync(path.join(work, "input", "ready.txt"), "ready");
    app.scheduler.ready(created.id);
    const ready = app.store.get<Execution>("Execution", created.id);
    assert.equal(ready.state, "READY");
    const present = one(ready, plan.preconditions[0].condition_id);
    assert.equal(present.status, "MET");
    assert.equal(present.reason_code, "MET");
    assert.equal(present.reason, null);
    assert.equal(app.store.all("Dispatch").length, 0);
  }));

test("path escape, symlink policy and permission failures are UNKNOWN, never a false predicate", () =>
  fixture(async ({ app, root }) => {
    const escape = precondition("RESOURCE_PRESENT", "../outside.txt");
    const link = precondition("RESOURCE_PRESENT", "link/inside.txt");
    const quoted = precondition("RESOURCE_PRESENT", "/etc/passwd");
    const plan = app.scheduler.propose(
      "unsafe references",
      id(),
      app.host.sessionID,
      {
        preconditions: [escape, link, quoted],
      },
    );
    app.scheduler.tick();
    const work = workDir(app, plan.id);
    const outside = path.join(root, "outside");
    fs.mkdirSync(outside, { recursive: true });
    fs.writeFileSync(path.join(outside, "inside.txt"), "target");
    fs.symlinkSync(outside, path.join(work, "link"));

    app.scheduler.ready(executions(app)[0].id);
    const blocked = app.store.get<Execution>(
      "Execution",
      executions(app)[0].id,
    );
    assert.equal(blocked.state, "WAIT_PRECONDITION");
    for (const [condition, reason] of [
      [escape, "INVALID_PATH"],
      [link, "INVALID_PATH"],
      [quoted, "INVALID_PATH"],
    ] as const) {
      const result = one(blocked, condition.condition_id);
      assert.equal(result.status, "UNKNOWN");
      assert.equal(result.reason_code, reason);
      assert.match(
        result.reason!,
        /^(INVALID_PATH: )?(INVALID_PATH|SYMLINK_REJECTED)/,
      );
    }
    // An unverifiable reference is a condition UNKNOWN, not an unknown effect.
    assert.notEqual(blocked.state as string, "RESULT_UNKNOWN");
    assert.deepEqual(blocked.unknown_operation_ids, []);
    assert.equal(app.store.all("Operation").length, 0);
    assert.equal(app.store.all("Dispatch").length, 0);
    assert.equal(app.store.all("ModelCall").length, 0);
  }));

test("permission denial is UNKNOWN and repairs to READY through verified absence", () =>
  fixture(async ({ app }) => {
    const locked = precondition("RESOURCE_PRESENT", "locked/secret.txt");
    const plan = app.scheduler.propose(
      "permission repair",
      id(),
      app.host.sessionID,
      {
        preconditions: [locked],
      },
    );
    app.scheduler.tick();
    const work = workDir(app, plan.id);
    const dir = path.join(work, "locked");
    fs.mkdirSync(dir, { recursive: true });
    const eid = executions(app)[0].id;
    try {
      fs.chmodSync(dir, 0o000);
      app.scheduler.ready(eid);
      const denied = app.store.get<Execution>("Execution", eid);
      assert.equal(denied.state, "WAIT_PRECONDITION");
      const permission = one(denied, locked.condition_id);
      assert.equal(permission.status, "UNKNOWN");
      assert.equal(permission.reason_code, "PERMISSION_DENIED");
      // A stable denial does not accumulate execution revisions.
      const fixed = denied.revision;
      for (let n = 0; n < 50; n++) app.scheduler.ready(eid);
      assert.equal(app.store.get<Execution>("Execution", eid).revision, fixed);

      fs.chmodSync(dir, 0o755);
      app.scheduler.ready(eid);
      const repaired = app.store.get<Execution>("Execution", eid);
      assert.equal(repaired.state, "WAIT_PRECONDITION");
      const absent = one(repaired, locked.condition_id);
      assert.equal(absent.status, "NOT_MET");
      assert.equal(absent.reason_code, "PREDICATE_FALSE");
      assert.notEqual(absent.error_fingerprint, permission.error_fingerprint);

      fs.writeFileSync(path.join(dir, "secret.txt"), "ready");
      app.scheduler.ready(eid);
      const ready = app.store.get<Execution>("Execution", eid);
      assert.equal(ready.state, "READY");
      assert.equal(one(ready, locked.condition_id).status, "MET");
      assert.equal(app.store.all("Dispatch").length, 0);
    } finally {
      fs.chmodSync(dir, 0o755);
    }
  }));

test("I/O and errno classes map to the frozen taxonomy without volatile basis", () => {
  const basis = ["RESOURCE_PRESENT", "subject"];
  for (const [error, stage, status, code] of [
    [errno("EIO"), "target", "UNKNOWN", "IO_ERROR"],
    [errno("ELOOP"), "path", "UNKNOWN", "IO_ERROR"],
    [errno("EPERM"), "target", "UNKNOWN", "PERMISSION_DENIED"],
    [errno("EACCES"), "path", "UNKNOWN", "PERMISSION_DENIED"],
    [errno("ENOENT"), "root", "UNKNOWN", "RESOURCE_NOT_READY"],
    [errno("ENOTDIR"), "root", "UNKNOWN", "RESOURCE_NOT_READY"],
    [errno("ENOENT"), "target", "NOT_MET", "PREDICATE_FALSE"],
    [new Error("INVALID_PATH"), "path", "UNKNOWN", "INVALID_PATH"],
    [new Error("SYMLINK_REJECTED"), "target", "UNKNOWN", "INVALID_PATH"],
    [
      new Error("WORKSPACE_MISSING_OR_UNSAFE"),
      "path",
      "UNKNOWN",
      "RESOURCE_NOT_READY",
    ],
  ] as const) {
    const classified = classifyInspection(error, stage, basis);
    assert.equal(classified.status, status, String(error));
    assert.equal(classified.code, code, String(error));
    // Stable basis: no timestamps, sizes or messages.
    assert.ok(
      classified.basis.every((part) => !/\d{4}-\d{2}-\d{2}T/.test(part)),
    );
  }
  // Two failures of the same class share the basis; a different class does not.
  assert.deepEqual(
    classifyInspection(errno("EIO"), "target", basis).basis,
    classifyInspection(errno("EIO"), "target", basis).basis,
  );
  assert.notDeepEqual(
    classifyInspection(errno("EIO"), "target", basis).basis,
    classifyInspection(errno("EPERM"), "target", basis).basis,
  );
});

test("EXECUTION_SUCCEEDED separates succeeded, waiting, terminal and missing references", () =>
  fixture(async ({ app }) => {
    // A real succeeded upstream execution.
    const upstream = app.scheduler.propose(
      "upstream",
      id(),
      app.host.sessionID,
    );
    app.scheduler.tick();
    await app.scheduler.idle();
    const done = executions(app)[0];
    assert.equal(done.state, "SUCCEEDED");

    // A blocked, still non-terminal upstream execution.
    const pendingPlan = app.scheduler.propose(
      "pending",
      id(),
      app.host.sessionID,
      {
        preconditions: [precondition("RESOURCE_PRESENT", "never.txt")],
      },
    );
    app.scheduler.tick();
    const pending = executions(app).find((e) => e.task_id === pendingPlan.id)!;
    assert.equal(pending.state, "WAIT_PRECONDITION");

    const succeeded = precondition("EXECUTION_SUCCEEDED", done.id);
    const waiting = precondition("EXECUTION_SUCCEEDED", pending.id);
    const unknownID = precondition("EXECUTION_SUCCEEDED", id());
    const reservedID = precondition("EXECUTION_SUCCEEDED", id());
    const device = precondition("DEVICE_AVAILABLE", "local");
    const absentDevice = precondition("DEVICE_AVAILABLE", "gpu0");
    const blocker = precondition("RESOURCE_PRESENT", "never.txt");
    const observerPlan = app.scheduler.propose(
      "observe upstream",
      id(),
      app.host.sessionID,
      {
        preconditions: [
          succeeded,
          waiting,
          unknownID,
          reservedID,
          device,
          absentDevice,
          blocker,
        ],
      },
    );
    // A durable host reference naming an expected-but-uncreated execution.
    app.store.commit([
      revise(app.store.get<Execution>("Execution", pending.id), {
        pending_followup_ids: [reservedID.target],
      }),
    ]);
    app.scheduler.tick();
    const observer = executions(app).find(
      (e) => e.task_id === observerPlan.id,
    )!;
    assert.equal(observer.state, "WAIT_PRECONDITION");
    assert.equal(one(observer, succeeded.condition_id).status, "MET");
    const waitingResult = one(observer, waiting.condition_id);
    assert.equal(waitingResult.status, "NOT_MET");
    assert.equal(waitingResult.reason_code, "PREDICATE_FALSE");
    const unknownResult = one(observer, unknownID.condition_id);
    assert.equal(unknownResult.status, "UNKNOWN");
    assert.equal(unknownResult.reason_code, "INVALID_REFERENCE");
    const reservedResult = one(observer, reservedID.condition_id);
    assert.equal(reservedResult.status, "UNKNOWN");
    assert.equal(reservedResult.reason_code, "RESOURCE_NOT_READY");
    assert.equal(app.store.find("Execution", reservedID.target), undefined);
    assert.equal(one(observer, device.condition_id).status, "MET");
    const unavailable = one(observer, absentDevice.condition_id);
    assert.equal(unavailable.status, "NOT_MET");
    assert.equal(unavailable.reason_code, "DEVICE_UNAVAILABLE");

    // The known upstream becomes terminal without success.
    await app.scheduler.cancel(pending.id);
    assert.equal(
      app.store.get<Execution>("Execution", pending.id).state,
      "CANCELLED",
    );
    app.scheduler.ready(observer.id);
    const updated = one(
      app.store.get<Execution>("Execution", observer.id),
      waiting.condition_id,
    );
    assert.equal(updated.status, "NOT_MET");
    assert.equal(updated.reason_code, "UPSTREAM_TERMINAL_NOT_SUCCEEDED");
    assert.equal(app.store.all("ModelCall").length, 1);
  }));

test("stable false predicates are rechecked thousands of times without writes, then advance to READY", () =>
  fixture(async ({ app }) => {
    const plan = app.scheduler.propose(
      "stable wait",
      id(),
      app.host.sessionID,
      {
        preconditions: [precondition("RESOURCE_PRESENT", "later.txt")],
      },
    );
    app.scheduler.tick();
    const e = executions(app)[0];
    assert.equal(e.state, "WAIT_PRECONDITION");
    const at = Date.now();
    const before = snapshot(app, e.id);
    for (let n = 0; n < 3000; n++) app.scheduler.tick(at);
    assert.deepEqual(snapshot(app, e.id), before);
    assert.equal(
      app.store.get<Execution>("Execution", e.id).condition_results[0]
        .checked_at,
      JSON.parse(before.checked)[0].checked_at,
    );

    fs.writeFileSync(path.join(workDir(app, plan.id), "later.txt"), "ready");
    app.scheduler.ready(e.id);
    const repaired = app.store.get<Execution>("Execution", e.id);
    assert.equal(repaired.state, "READY");
    assert.equal(repaired.condition_results[0].status, "MET");
    assert.equal(repaired.revision, before.revisions[e.id] + 1);
    const advanced = snapshot(app, e.id);
    for (let n = 0; n < 50; n++) app.scheduler.ready(e.id);
    assert.deepEqual(snapshot(app, e.id), advanced);
  }));

test("a busy DIRECTORY Scope denies stably, then releases to dispatch", async () => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => (release = resolve));
  let held = false;
  const stream: StreamFn = async (model, context, options) => {
    if (JSON.stringify(context.messages).includes("TASK_EXECUTOR") && !held) {
      held = true;
      await hold;
    }
    return fixtureStream(model, context, options);
  };
  await fixture(async ({ app, root }) => {
    const scope = app.scheduler.scopes.save({
      name: "Serialized",
      kind: "DIRECTORY",
      root_path: fs.mkdtempSync(path.join(root, "project-")),
    });
    const occupier = app.scheduler.propose(
      "occupier",
      id(),
      app.host.sessionID,
      {
        scopeID: scope.id,
      },
    );
    app.scheduler.tick();
    await until(
      () =>
        executions(app).some(
          (e) => e.task_id === occupier.id && e.state === "RUNNING",
        ),
      "occupier RUNNING",
    );
    const running = executions(app).find((e) => e.task_id === occupier.id)!;
    assert.equal(gate(running).status, "MET");

    const waiting = app.scheduler.propose("waiting", id(), app.host.sessionID, {
      scopeID: scope.id,
    });
    app.scheduler.tick();
    const blocked = executions(app).find((e) => e.task_id === waiting.id)!;
    assert.equal(blocked.state, "WAIT_PRECONDITION");
    const busy = gate(blocked);
    assert.equal(busy.status, "NOT_MET");
    assert.equal(busy.reason_code, "SCOPE_BUSY");
    assert.equal(busy.reason, "SCOPE_BUSY");
    // The stable basis names the occupying execution deterministically.
    const baseline = snapshot(app, blocked.id);
    const at = Date.now();
    for (let n = 0; n < 800; n++) app.scheduler.tick(at);
    assert.deepEqual(snapshot(app, blocked.id), baseline);
    assert.equal(
      JSON.stringify(
        app.store.get<Execution>("Execution", blocked.id).condition_results,
      ),
      baseline.checked,
    );

    release();
    await app.scheduler.idle();
    assert.equal(
      app.store.get<Execution>("Execution", running.id).state,
      "SUCCEEDED",
    );
    app.scheduler.tick(at + 1);
    await app.scheduler.idle();
    const released = executions(app).find((e) => e.task_id === waiting.id)!;
    assert.equal(released.state, "SUCCEEDED");
    assert.equal(one(released, scopeConditionID(released.id)).status, "MET");
    assert.equal(app.store.all("Dispatch").length, 2);
  }, stream);
});

test("revocation between readiness and dispatch prevents effects and keeps one stable denial", () =>
  fixture(async ({ app, root }) => {
    const scopeRoot = fs.mkdtempSync(path.join(root, "project-"));
    const scope = app.scheduler.scopes.save({
      name: "Revoked",
      kind: "DIRECTORY",
      root_path: scopeRoot,
    });
    const ready = precondition("RESOURCE_PRESENT", "go.txt");
    const plan = app.scheduler.propose("revoke", id(), app.host.sessionID, {
      scopeID: scope.id,
      preconditions: [ready],
    });
    app.scheduler.tick();
    const e = executions(app)[0];
    assert.equal(e.state, "WAIT_PRECONDITION");
    fs.writeFileSync(path.join(scopeRoot, "go.txt"), "go");
    app.scheduler.ready(e.id);
    assert.equal(app.store.get<Execution>("Execution", e.id).state, "READY");

    const current = app.scheduler.scopes.get(scope.id);
    app.scheduler.scopes.archive(scope.id, current.revision);
    const before = snapshot(app, e.id);
    await app.scheduler.run(e.id);
    const denied = app.store.get<Execution>("Execution", e.id);
    assert.equal(denied.state, "WAIT_PRECONDITION");
    const revoked = gate(denied);
    assert.equal(revoked.status, "NOT_MET");
    assert.equal(revoked.reason_code, "OUT_OF_SCOPE");
    assert.equal(revoked.reason, "SCOPE_ARCHIVED");
    // The final recheck records the same canonical set, including the
    // satisfied predicate it observed.
    assert.equal(one(denied, ready.condition_id).status, "MET");
    assert.equal(app.store.all("Dispatch").length, 0);
    assert.equal(app.store.all("Operation").length, 0);
    assert.equal(app.store.all("ModelCall").length, 0);

    const settled = snapshot(app, e.id);
    assert.equal(settled.sequence, before.sequence + 1);
    for (let n = 0; n < 25; n++) {
      await app.scheduler.run(e.id);
      app.scheduler.ready(e.id);
    }
    assert.deepEqual(snapshot(app, e.id), settled);
  }));

test("persisted condition results survive restart without a rewrite", async () => {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "issue124-conditions-")),
  );
  const dir = path.join(root, "data");
  let app = await App.open(dir, { model: fixtureModel, stream: fixtureStream });
  try {
    const plan = app.scheduler.propose(
      "restart stability",
      id(),
      app.host.sessionID,
      { preconditions: [precondition("RESOURCE_PRESENT", "never.txt")] },
    );
    app.scheduler.tick();
    const e = executions(app)[0];
    assert.equal(e.state, "WAIT_PRECONDITION");
    const at = Date.now();
    const before = snapshot(app, e.id);
    await app.close();
    app = await App.open(dir, { model: fixtureModel, stream: fixtureStream });
    // Startup bookkeeping may commit its own owner epoch; the scheduler pass it
    // follows must not rewrite a stable condition result.
    const reopened = snapshot(app, e.id);
    app.scheduler.tick(at);
    assert.deepEqual(snapshot(app, e.id), reopened);
    assert.equal(reopened.checked, before.checked);
    assert.equal(executions(app)[0].plan_revision > 0, true);
    assert.equal(app.store.get<TaskPlan>("TaskPlan", plan.id).state, "ACTIVE");
  } finally {
    await app.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("cancellation and deadlines still end blocked executions", () =>
  fixture(async ({ app }) => {
    const expired = app.scheduler.propose("expire", id(), app.host.sessionID, {
      preconditions: [precondition("RESOURCE_PRESENT", "never.txt")],
      deadline: new Date(Date.now() - 60_000).toISOString(),
    });
    const cancelled = app.scheduler.propose(
      "cancel",
      id(),
      app.host.sessionID,
      {
        preconditions: [precondition("RESOURCE_PRESENT", "never.txt")],
      },
    );
    app.scheduler.tick();
    const expiredExecution = executions(app).find(
      (e) => e.task_id === expired.id,
    )!;
    assert.equal(expiredExecution.state, "EXPIRED");
    assert.equal(
      expiredExecution.condition_results[0].reason_code,
      "PREDICATE_FALSE",
    );
    const cancelTarget = executions(app).find(
      (e) => e.task_id === cancelled.id,
    )!;
    assert.equal(cancelTarget.state, "WAIT_PRECONDITION");
    await app.scheduler.cancel(cancelTarget.id);
    assert.equal(
      app.store.get<Execution>("Execution", cancelTarget.id).state,
      "CANCELLED",
    );
    assert.equal(
      app.store.get<TaskPlan>("TaskPlan", cancelled.id).active_execution_ids
        .length,
      1,
    );
    assert.equal(app.store.all("Dispatch").length, 0);
  }));
