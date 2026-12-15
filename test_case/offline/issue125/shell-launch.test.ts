import assert from "node:assert/strict";
import cp, { type ChildProcess, type SpawnOptions } from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import os from "node:os";
import path from "node:path";
import { PassThrough, type Writable } from "node:stream";
import test, { type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { App } from "../../../src/pi_secretary/src/app.ts";
import type {
  AuthorizationRequest,
  Execution,
  JournalTransaction,
  Operation,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  fixtureStream,
} from "../../../src/pi_secretary/src/model.ts";
import {
  hash,
  id,
  revise,
  type Store,
} from "../../../src/pi_secretary/src/store.ts";
import {
  LaunchAttempt,
  launchProcess,
  requestStop,
} from "../../../src/pi_secretary/src/process-control.ts";
import { prepareTaskSandbox } from "../../../src/pi_secretary/src/task-sandbox.ts";
import { testPostgres } from "../helpers/postgres.ts";
import { approvedShell } from "./shell-approval.ts";

function folder(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shell-launch-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function fixture(t: TestContext, dsn?: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shell-launch-"));
  const f = await approvedShell(dir, dsn);
  t.after(async () => {
    await f.app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  f.app.scheduler["setState"](f.e.id, "DISPATCHING");
  const store = f.app.store;
  const current = () => store.get<Operation>("Operation", f.op.id);
  const apply = () => f.app.scheduler["applyShell"](f.op, {});
  return { ...f, store, current, apply };
}

// Reconcile the raw journal, CAS and public process states, including the atomic
// result mutation. Looking only at the latest snapshot misses extra callbacks.
function history(store: Store, op: Operation) {
  const frames = fs
    .readFileSync(path.join(store.dir, "journal.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const { payload_b64, sha256 } = JSON.parse(line);
      const bytes = Buffer.from(payload_b64, "base64");
      assert.equal(hash(bytes), sha256);
      return JSON.parse(bytes.toString()) as JournalTransaction;
    });
  const chain = frames.flatMap((tx) =>
    tx.mutations
      .filter((m) => m.object_type === "Operation" && m.object_id === op.id)
      .map((m) => {
        const record = store.read<Operation>(m.snapshot);
        assert.equal(record.revision, m.expected_revision + 1);
        assert.equal(record.revision, m.new_revision);
        return { tx, record };
      }),
  );
  const dispatch = store.events("operation.dispatched");
  const result = store.events("operation.result");
  assert.equal(dispatch.length, 1);
  assert.equal(result.length, 1);
  assert(dispatch[0].sequence < result[0].sequence);
  assert.deepEqual(store.read(result[0].payload), op);
  const dispatched = store.read<Operation>(dispatch[0].payload);
  assert.equal(dispatched.id, op.id);
  assert.equal(dispatched.state, "DISPATCHED");
  const launched = chain.filter((r) => r.record.revision > dispatched.revision);
  const finished = launched.pop()!;
  assert.equal(finished.tx.log_records[0].event_id, result[0].event_id);
  assert.deepEqual(finished.record, op);
  assert.equal(finished.tx.owner_epoch, op.owner_epoch);
  assert.equal(finished.record.revision, launched.at(-1)!.record.revision + 1);
  assert.deepEqual(
    launched.map(({ record }) => record.process?.state),
    op.process?.pid ? ["STARTING", "RUNNING"] : ["STARTING"],
  );
  for (const { record } of launched) {
    assert.equal(record.state, "DISPATCHED");
    assert.equal(record.process!.token, op.process!.token);
  }
  const receipt = store.read<any>(op.receipt!);
  assert.equal(hash(store.bytes(op.receipt!)), op.receipt!.sha256);
  if (op.effect === "APPLIED") {
    assert.equal(receipt.launch_ref, undefined);
    return { receipt, launch: null };
  }
  const launch = store.read<any>(receipt.launch_ref);
  assert.equal(
    hash(store.bytes(receipt.launch_ref)),
    receipt.launch_ref.sha256,
  );
  assert.equal(JSON.stringify(receipt).includes(launch.token), false);
  const identities = {
    version: 1,
    operation_id: op.id,
    owner_epoch: op.owner_epoch,
    task_id: op.scope.task_id,
    execution_id: op.scope.execution_id,
    attempt_id: op.attempt_id,
    intent_id: op.action.intent_id,
    action: "shell.run",
    parameters_hash: op.action.parameters_hash,
    dispatch_revision: dispatched.revision,
    process_revision: op.revision - 1,
    token: op.process!.token,
    gate: "CLOSED",
    writer: "CORE_FD3",
    platform: process.platform,
    detached: true,
  };
  for (const [key, value] of Object.entries(identities))
    assert.equal(launch[key], value, key);
  assert.equal(launch.ready, !!op.process!.pid);
  if (!launch.ready)
    assert.deepEqual(Object.keys(op.process!).sort(), ["state", "token"]);
  return { receipt, launch };
}

type Fault =
  | "normal"
  | "sync"
  | "enoent"
  | "async-error"
  | "exit"
  | "signal"
  | "survivor"
  | "missing-pid"
  | "eperm"
  | "probe-error"
  | "timeout"
  | "close"
  | "token"
  | "host"
  | "wrong-pid"
  | "duplicate-ready"
  | "duplicate-result"
  | "malformed"
  | "conflict"
  | "refusal"
  | "partial"
  | "partial-native"
  | "backpressure"
  | "write-error"
  | "lost"
  | "double-failure"
  | "cancel";

// Patch only this test process. Forward the native wrapper and sandbox unless
// simulating a pre-ready death. No product flags or persistent changes.
function inject(t: TestContext, fault: Fault) {
  const spawn = cp.spawn;
  const kill = process.kill.bind(process);
  const releases = {
    spawns: 0,
    starts: 0,
    stops: 0,
    probes: 0,
    late: () => {},
    group: 0,
    kill,
  };
  const hook = (
    file: string,
    args: string[],
    options: SpawnOptions,
  ): ChildProcess => {
    if (args[1] !== "--run") return spawn(file, args, options);
    releases.spawns++;
    assert.equal(options.detached, true);
    if (fault === "sync") return spawn(file, args, { ...options, cwd: "\0" });
    if (fault === "enoent")
      return spawn(file, args, { ...options, env: { PATH: "" } });
    const early = [
      "exit",
      "signal",
      "survivor",
      "missing-pid",
      "eperm",
      "probe-error",
      "double-failure",
    ].includes(fault);
    const command =
      fault === "survivor"
        ? "import os, time; time.sleep(0.8) if os.fork()==0 else os._exit(7)"
        : fault === "signal"
          ? "import os,signal; os.kill(os.getpid(),signal.SIGTERM)"
          : early
            ? "raise SystemExit(7)"
            : "import time; time.sleep(0.2)";
    const child = spawn(
      file,
      early || ["timeout", "close", "async-error"].includes(fault)
        ? ["-c", command]
        : args,
      options,
    );
    releases.group = child.pid!;
    if (fault === "missing-pid")
      child.once("spawn", () => {
        Object.defineProperty(child, "pid", {
          value: undefined,
          configurable: true,
        });
      });
    if (fault === "async-error")
      child.once("spawn", () =>
        child.emit(
          "error",
          Object.assign(Error("fixture"), {
            code: "ENOENT",
            syscall: "spawn python3",
          }),
        ),
      );
    if (fault === "close")
      child.once("spawn", () => child.emit("close", 7, null));
    if (fault === "double-failure")
      child.once("exit", () =>
        t.mock.method(
          child.stdio[3]!,
          "destroy",
          () => {
            throw Error("secondary raw detail");
          },
          { times: 1 },
        ),
      );
    const control = child.stdio[3] as Writable;
    const write = control.write.bind(control);
    control.write = ((frame: string, ...rest: unknown[]) => {
      if (frame === "STOP\n") releases.stops++;
      else {
        releases.starts++;
        if (fault === "backpressure") {
          Reflect.apply(write, control, [frame, ...rest]);
          return false;
        }
        if (fault === "partial" || fault === "partial-native") {
          write(frame.slice(0, 4));
          throw Error("partial");
        }
        if (fault === "refusal") return write('{"argv":[]}\n');
        if (fault === "write-error") {
          write(frame);
          // Hold this callback until the independently scheduled payload ran.
          const marker = path.join(String(options.cwd), "marker");
          const signal = new Int32Array(new SharedArrayBuffer(4));
          for (let i = 0; i < 400 && !fs.existsSync(marker); i++)
            Atomics.wait(signal, 0, 0, 5);
          throw Error("after delivery");
        }
      }
      return Reflect.apply(write, control, [frame, ...rest]);
    }) as typeof control.write;
    const report = child.stdio[4]!;
    const late = () => {
      const ready = {
        ready: {
          token: args[2],
          pid: releases.group,
          pgid: releases.group,
          machine: "late",
          boot: "late",
          start: "late",
        },
      };
      for (const message of [ready, ready, { result: { not_started: true } }])
        report.emit("data", JSON.stringify(message) + "\n");
    };
    releases.late = late;
    if (
      [
        "token",
        "host",
        "wrong-pid",
        "duplicate-ready",
        "duplicate-result",
        "malformed",
        "conflict",
        "lost",
        "partial",
      ].includes(fault)
    ) {
      const channel = new PassThrough();
      child.stdio[4] = channel;
      report.on("data", (data: Buffer) => {
        const message = JSON.parse(String(data));
        if (message.ready) {
          if (fault === "token") message.ready.token = id();
          if (fault === "host") message.ready.machine = id();
          if (fault === "wrong-pid") message.ready.pid++;
        } else {
          if (fault === "lost" || fault === "partial") return;
          if (fault === "malformed")
            message.result = { not_started: true, exit_code: 0 };
          if (fault === "conflict")
            channel.write('{"result":{"not_started":true}}\n');
        }
        const line = JSON.stringify(message) + "\n";
        channel.write(
          (
            message.ready
              ? fault === "duplicate-ready"
              : fault === "duplicate-result"
          )
            ? line + line
            : line,
        );
      });
      report.on("end", () => channel.end());
    }
    return child;
  };
  t.mock.method(cp, "spawn", hook);
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  if (fault === "timeout") {
    const schedule = setTimeout;
    t.mock.method(globalThis, "setTimeout", (fn: () => void, ms: number) =>
      schedule(fn, ms === 10000 ? 20 : ms),
    );
  }
  t.mock.method(
    process,
    "kill",
    (pid: number, signal: NodeJS.Signals | number) => {
      if (pid === -releases.group) {
        releases.probes++;
        assert.equal(signal, 0);
        if (fault === "eperm" || fault === "probe-error")
          throw Object.assign(Error("probe"), {
            code: fault === "eperm" ? "EPERM" : "EIO",
          });
      }
      return kill(pid, signal);
    },
  );
  return releases;
}

const cases: [Fault, string, string | null, string | null, number, number][] = [
  ["sync", "PROCESS_SPAWN_FAILED", "NO_CHILD", "NO_GROUP", 0, 0],
  ["enoent", "PROCESS_SPAWN_FAILED", "NO_CHILD", "NO_GROUP", 0, 0],
  ["async-error", "PROCESS_ERROR", null, "UNCONFIRMED", 0, 0],
  ["exit", "PROCESS_NOT_READY", "PRE_READY_EXIT", "DETACHED_ESRCH", 0, 0],
  ["signal", "PROCESS_NOT_READY", "PRE_READY_EXIT", "DETACHED_ESRCH", 0, 0],
  ["survivor", "PROCESS_NOT_READY", "PRE_READY_EXIT", "DETACHED_PRESENT", 0, 0],
  ["missing-pid", "PROCESS_NOT_READY", "PRE_READY_EXIT", "UNCONFIRMED", 0, 0],
  ["eperm", "PROCESS_NOT_READY", "PRE_READY_EXIT", "DETACHED_EPERM", 0, 0],
  [
    "probe-error",
    "PROCESS_NOT_READY",
    "PRE_READY_EXIT",
    "DETACHED_ERROR",
    0,
    0,
  ],
  [
    "double-failure",
    "PROCESS_NOT_READY",
    "PRE_READY_EXIT",
    "DETACHED_ESRCH",
    0,
    0,
  ],
  ["timeout", "PROCESS_START_TIMEOUT", null, "UNCONFIRMED", 0, 0],
  ["close", "PROCESS_NOT_READY", null, "UNCONFIRMED", 0, 0],
  ["token", "PROCESS_IDENTITY_MISMATCH", null, "UNCONFIRMED", 0, 0],
  ["host", "PROCESS_IDENTITY_MISMATCH", null, "UNCONFIRMED", 0, 0],
  ["wrong-pid", "PROCESS_IDENTITY_MISMATCH", null, "UNCONFIRMED", 0, 0],
  ["duplicate-ready", "INVALID_PROCESS_RESULT", null, null, 0, 0],
  ["duplicate-result", "INVALID_PROCESS_RESULT", null, null, 1, 1],
  ["malformed", "INVALID_PROCESS_RESULT", null, null, 1, 1],
  ["conflict", "INVALID_PROCESS_RESULT", null, null, 1, 1],
  ["lost", "PROCESS_RESULT_MISSING", null, "IDENTITY_STOPPED", 1, 1],
  ["partial", "PROCESS_WRITE_FAILED", null, "IDENTITY_STOPPED", 1, 0],
  [
    "partial-native",
    "PROCESS_WRITE_FAILED",
    "WRAPPER_NOT_STARTED",
    "IDENTITY_STOPPED",
    1,
    0,
  ],
  ["write-error", "PROCESS_WRITE_FAILED", null, "IDENTITY_STOPPED", 1, 1],
  [
    "refusal",
    "TASK_SANDBOX_UNAVAILABLE",
    "WRAPPER_NOT_STARTED",
    "IDENTITY_STOPPED",
    1,
    0,
  ],
  [
    "cancel",
    "PROCESS_CANCELLED",
    "WRAPPER_NOT_STARTED",
    "IDENTITY_STOPPED",
    0,
    0,
  ],
];
for (const [fault, error, proof, stop, starts, markers] of cases) {
  test("live shell dispatch: " + fault, async (t) => {
    const { app, store, op, e, apply, root, current } = await fixture(t);
    const observed = inject(t, fault);
    if (fault === "cancel") {
      const commit = store.commit.bind(store);
      store.commit = (records, ...rest) => {
        commit(records, ...rest);
        if (
          records.some(
            (r) =>
              r.record_type === "Operation" &&
              r.state === "DISPATCHED" &&
              r.process?.state === "RUNNING",
          )
        ) {
          const execution = store.get<Execution>("Execution", e.id);
          commit([revise(execution, { cancel_requested: true })]);
        }
      };
    }
    if (fault === "cancel") await apply();
    else await assert.rejects(apply(), { message: error });
    const settled = current();
    const { receipt, launch } = history(store, settled);
    assert.equal(settled.id, op.id);
    assert.equal(settled.state, proof ? "FAILED" : "RESULT_UNKNOWN");
    assert.equal(settled.effect, proof ? "NOT_APPLIED" : "UNKNOWN");
    assert.equal(launch.proof, proof);
    if (fault === "partial-native") {
      assert.equal(launch.wrapper_exit_code, 0);
      assert.equal(launch.wrapper_signal, null);
      assert.equal(receipt.exit_code, null);
    }
    assert.equal(
      launch.native_not_started,
      proof === "WRAPPER_NOT_STARTED" ? true : null,
    );
    assert.equal(
      launch.native_error,
      fault === "refusal" ? "TASK_SANDBOX_UNAVAILABLE" : null,
    );
    assert.equal(receipt.error, error);
    assert.equal(receipt.not_started, proof ? true : null);
    assert.deepEqual(
      receipt.cleanup_errors,
      fault === "double-failure" ? ["PIPE_CLEANUP_FAILED"] : [],
    );
    assert.equal(launch.start_attempted, starts > 0);
    assert.equal(observed.starts, starts);
    assert.equal(observed.spawns, 1);
    if (stop) assert.equal(launch.stop, stop);
    assert.equal(
      settled.process!.state,
      ["NO_GROUP", "DETACHED_ESRCH", "IDENTITY_STOPPED"].includes(launch.stop)
        ? "STOPPED"
        : "UNCONFIRMED",
    );
    if (proof === "PRE_READY_EXIT") {
      assert.equal(launch.wrapper_exit_code, fault === "signal" ? null : 7);
      assert.equal(
        launch.wrapper_signal,
        fault === "signal" ? "SIGTERM" : null,
      );
      assert.equal(receipt.exit_code, null);
      assert.equal(receipt.signal, null);
    }
    assert.equal(observed.probes, stop?.startsWith("DETACHED_") ? 1 : 0);
    const sequence = store.sequence;
    observed.late();
    await assert.rejects(apply(), /STALE_SHELL_OPERATION/);
    assert.equal(store.sequence, sequence);
    assert.deepEqual(current(), settled);
    assert.equal(observed.spawns, 1);
    assert.equal(observed.starts, starts);
    assert.equal(
      store.get<AuthorizationRequest>(
        "AuthorizationRequest",
        op.authorization_id!,
      ).state,
      "CONSUMED",
    );
    assert.equal(
      app.authorization.prepare(
        op.scope,
        op.action.action,
        op.action.resource,
        store.read(op.action.parameters_ref),
        op.action.intent_id,
      ).id,
      op.id,
    );
    const file = path.join(root, "marker");
    assert.equal(
      fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "",
      "x".repeat(markers),
    );
    if (observed.group) {
      for (let i = 0; i < 120; i++) {
        try {
          observed.kill(-observed.group, 0);
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code;
          if (code === "ESRCH") break;
          // An unreaped child can transiently return EPERM on macOS. Only test
          // teardown waits for absence, never upgrade the committed stop proof.
          if (code !== "EPERM") throw error;
        }
        assert(i < 119, "fixture group must disappear");
        await delay(25);
      }
    }
  });
}

testPostgres(
  "one native command, one result transaction, no redispatch",
  async (dsn, t) => {
    const { store, app, root, apply, current } = await fixture(t, dsn);
    assert.equal(app.world?.configured, true);
    await app.world!.initializeMemorySearchSchema();
    const observed = inject(t, "normal");
    await apply();
    const settled = current();
    assert.equal(settled.state, "SUCCEEDED");
    assert.equal(settled.effect, "APPLIED");
    assert.equal(settled.process?.state, "STOPPED");
    assert.equal(history(store, settled).receipt.exit_code, 0);
    await assert.rejects(apply(), /STALE_SHELL_OPERATION/);
    assert.equal(observed.spawns, 1);
    assert.equal(observed.starts, 1);
    assert.equal(fs.readFileSync(path.join(root, "marker"), "utf8"), "x");
  },
);

for (const winner of [
  "unknown",
  "manual",
  "revision",
  "owner",
  "attempt",
] as const)
  test("pre-start race preserves " + winner, async (t) => {
    const { app, op, store, apply, current, e, root } = await fixture(t);
    const observed = inject(t, "normal");
    let won: Operation | undefined;
    const commit = store.commit.bind(store);
    store.commit = (records, ...rest) => {
      commit(records, ...rest);
      if (
        !records.some(
          (r) =>
            r.record_type === "Operation" &&
            r.state === "DISPATCHED" &&
            r.process?.state === "RUNNING",
        )
      )
        return;
      if (winner === "owner") store.epoch++;
      else if (winner === "attempt")
        commit([
          revise(store.get<Execution>("Execution", e.id), { attempt_id: id() }),
        ]);
      else if (winner === "revision")
        commit([revise(current(), { error: "OTHER_WRITER" })]);
      else {
        // Simulate an independent result already committed before start.
        const first = revise(current(), {
          state: "RESULT_UNKNOWN",
          effect: "UNKNOWN",
          receipt: store.put({ winner }),
        });
        commit([first], [store.event("operation.result", first, first.scope)]);
        if (winner === "manual")
          app.authorization.resolve(
            op.id,
            first.revision,
            "NOT_APPLIED",
            "fixture verification",
          );
      }
      won = current();
    };
    await assert.rejects(apply(), /STALE_SHELL_DISPATCH/);
    assert(won);
    const bytes = JSON.stringify(won);
    observed.late();
    assert.equal(JSON.stringify(current()), bytes);
    assert.equal(
      store.events("operation.result").length,
      ["unknown", "manual"].includes(winner) ? 1 : 0,
    );
    assert.equal(observed.starts, 0);
    assert(!fs.existsSync(path.join(root, "marker")));
  });

test("simultaneous callbacks compete once at the original revision; no later override", async (t) => {
  const { app, op, current, store } = await fixture(t);
  const guard = app.authorization.dispatchShell(op);
  guard.record({ state: "STARTING", token: guard.token });
  const contenders = await Promise.allSettled(
    ["UNKNOWN", "NOT_APPLIED"].map((effect) =>
      Promise.resolve().then(() =>
        guard.finish(
          "UNCONFIRMED",
          { effect },
          effect as "UNKNOWN" | "NOT_APPLIED",
        ),
      ),
    ),
  );
  assert.deepEqual(
    contenders.map((r) => r.status),
    ["fulfilled", "rejected"],
  );
  const unknown = current();
  assert.equal(unknown.state, "RESULT_UNKNOWN");
  assert.equal(store.events("operation.result").length, 1);
  const manual = app.authorization.resolve(
    op.id,
    unknown.revision,
    "NOT_APPLIED",
    "fixture",
  );
  assert.throws(
    () => guard.finish("STOPPED", {}, "APPLIED"),
    /STALE_SHELL_DISPATCH/,
  );
  assert.deepEqual(current(), manual);
  assert.equal(store.events("operation.result").length, 1);
});

test("Store rejects same-revision contention after the last dispatcher check", async (t) => {
  const { app, op, current, store } = await fixture(t);
  const guard = app.authorization.dispatchShell(op);
  guard.record({ state: "STARTING", token: guard.token });
  const commit = store.commit.bind(store);
  store.commit = (records, events, ...rest) => {
    if (events?.some((e) => e.event_type === "operation.result"))
      commit([revise(current(), { error: "OTHER_WRITER" })]);
    commit(records, events, ...rest);
  };
  assert.throws(
    () => guard.finish("STOPPED", {}, "UNKNOWN"),
    /REVISION_CONFLICT/,
  );
  assert.throws(
    () => guard.finish("STOPPED", {}, "NOT_APPLIED"),
    /STALE_SHELL_DISPATCH/,
  );
  assert.equal(current().error, "OTHER_WRITER");
  assert.equal(current().state, "DISPATCHED");
  assert.equal(store.events("operation.result").length, 0);
});

for (const phase of ["before", "after"]) {
  test(
    "SIGKILL " + phase + " shell result commit and two reopens",
    async (t) => {
      const dir = folder(t);
      const child = cp.spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          new URL("./shell-crash.ts", import.meta.url).pathname,
          dir,
          phase,
        ],
        { encoding: "utf8", timeout: 30000 },
      );
      assert.equal(child.signal, "SIGKILL", child.stderr);
      let first: Operation | undefined;
      for (let i = 0; i < 2; i++) {
        const app = await App.open(dir, {
          model: fixtureModel,
          stream: fixtureStream,
        });
        try {
          const [op] = app.store.all<Operation>("Operation");
          assert.equal(app.store.events("operation.dispatched").length, 1);
          assert.equal(
            app.store.events("operation.result").length,
            phase === "before" ? 0 : 1,
          );
          assert.equal(
            op.state,
            phase === "before" ? "RESULT_UNKNOWN" : "SUCCEEDED",
          );
          assert.equal(op.effect, phase === "before" ? "UNKNOWN" : "APPLIED");
          assert.equal(op.process?.state, "STOPPED");
          if (phase === "before") assert.equal(op.receipt, null);
          else assert.equal(history(app.store, op).receipt.exit_code, 0);
          if (first) assert.deepEqual(op, first);
          first = op;
          assert.throws(
            () => app.authorization.dispatch(op.id),
            /NOT_AUTHORIZED/,
          );
          assert.equal(
            fs.readFileSync(path.join(op.action.resource, "marker"), "utf8"),
            "x",
          );
        } finally {
          await app.close();
        }
      }
    },
  );
}

for (const stage of ["STARTING", "RUNNING", "result"]) {
  test(
    "checkpoint failure preserves first error without a second commit: " +
      stage,
    async (t) => {
      const { store, apply, current, root } = await fixture(t);
      const commit = store.commit.bind(store);
      let rejected = 0;
      store.commit = (records, events, ...rest) => {
        if (
          (stage === "result" &&
            events?.some((e) => e.event_type === "operation.result")) ||
          records.some(
            (r) => r.record_type === "Operation" && r.process?.state === stage,
          )
        ) {
          rejected++;
          throw Error("CHECKPOINT_UNAVAILABLE");
        }
        commit(records, events, ...rest);
      };
      await assert.rejects(apply(), /CHECKPOINT_UNAVAILABLE/);
      assert.equal(rejected, 1);
      assert.equal(store.events("operation.result").length, 0);
      assert.equal(current().state, "DISPATCHED");
      assert.equal(current().receipt, null);
      assert.equal(
        current().process?.state,
        stage === "STARTING"
          ? undefined
          : stage === "RUNNING"
            ? "STARTING"
            : "RUNNING",
      );
      assert.equal(
        fs.existsSync(path.join(root, "marker")),
        stage === "result",
      );
    },
  );
}

test("the dispatcher rejects every changed binding before result construction", async (t) => {
  const { app, store, op, current } = await fixture(t);
  const guard = app.authorization.dispatchShell(op);
  guard.record({ state: "STARTING", token: guard.token });
  const get = store.get.bind(store);
  const original = current();
  for (const patch of [
    { scope: { ...op.scope, execution_id: id() } },
    { scope: { ...op.scope, task_id: id() } },
    { attempt_id: id() },
    { action: { ...op.action, intent_id: id() } },
    { action: { ...op.action, action: "file.write" } },
    { action: { ...op.action, parameters_hash: hash("other") } },
    { process: { ...original.process, token: id() } },
    { owner_epoch: original.owner_epoch + 1 },
    { revision: original.revision + 1 },
    { state: "RESULT_UNKNOWN" },
  ]) {
    store.get = ((type: string, key: string) =>
      type === "Operation"
        ? { ...original, ...patch }
        : get(type as "Execution", key)) as typeof store.get;
    try {
      assert.throws(
        () => guard.finish("STOPPED", {}, "NOT_APPLIED"),
        /STALE_SHELL_DISPATCH/,
      );
    } finally {
      store.get = get;
    }
  }
  assert.deepEqual(current(), original);
  assert.equal(store.events("operation.result").length, 0);
});

for (const cancel of [false, true]) {
  test(
    "one-shot gate rejects duplicate starts, including after STOP: " + cancel,
    async (t) => {
      const { app, store, op, root, e } = await fixture(t);
      const observed = inject(t, "normal");
      const sandbox = prepareTaskSandbox(store, e, {
        operationID: op.id,
        taskRoot: root,
      });
      try {
        const guard = app.authorization.dispatchShell(op);
        const attempt = new LaunchAttempt(guard);
        const launched = await launchProcess(
          store,
          op.id,
          [
            "/bin/bash",
            "--noprofile",
            "--norc",
            "-c",
            store.read<{ command: string }>(op.action.parameters_ref).command,
          ],
          root,
          { PATH: process.env.PATH, HOME: sandbox.home, TMPDIR: sandbox.tmp },
          sandbox.sandbox,
          attempt,
        );
        launched.child.stdin!.end();
        launched.child.stdout!.resume();
        launched.child.stderr!.resume();
        if (cancel) requestStop(launched.child);
        else launched.start();
        assert.equal(launched.start(), false);
        const result = await launched.closed;
        assert.equal(launched.start(), false);
        const { stopped, launch } = attempt.evidence(result);
        assert(stopped);
        assert.equal(launch.start_attempted, !cancel);
        assert.equal(result.not_started, cancel ? true : undefined);
        assert.equal(result.exit_code, cancel ? null : 0);
        assert.equal(observed.starts, cancel ? 0 : 1);
        const marker = path.join(root, "marker");
        assert.equal(
          fs.existsSync(marker) ? fs.readFileSync(marker, "utf8") : "",
          cancel ? "" : "x",
        );
      } finally {
        sandbox.cleanup();
      }
    },
  );
}

for (const fault of [
  "backpressure",
  "partial-native",
  "lost",
  "cancel",
] as const) {
  test("program.run through shared launcher: " + fault, async (t) => {
    const dir = folder(t);
    const app = await App.open(dir, {
      model: fixtureModel,
      stream: fixtureStream,
    });
    const { scheduler, store } = app;
    try {
      const script = path.join(dir, "program.cjs");
      fs.writeFileSync(
        script,
        "require('fs').appendFileSync('marker','x');" +
          (fault === "cancel" ? "setTimeout(() => {}, 10000);" : "") +
          "console.log(JSON.stringify({ summary: 'done' }));",
      );
      const program = scheduler.registerProgram(script, "Launcher protocol");
      scheduler.propose(
        "Run the registered fixture",
        id(),
        app.host.sessionID,
        {
          task_mode: "strict",
          programID: program.id,
        },
      );
      scheduler.tick();
      await scheduler.idle();
      const e = store.all<Execution>("Execution")[0];
      assert.equal(e.state, "WAIT_AUTH");
      const request = store.all<AuthorizationRequest>(
        "AuthorizationRequest",
      )[0];
      app.authorization.decide({
        schema_version: 1,
        record_type: "ApprovalCommand",
        request_id: id(),
        authorization_id: request.id,
        expected_revision: request.revision,
        display_hash: request.display_hash,
        decision: "APPROVE",
      });
      const marker = path.join(scheduler.rootFor(e), "marker");
      const observed = inject(t, fault);
      const active = scheduler.run(e.id);
      if (fault === "cancel") {
        for (let i = 0; i < 500 && !fs.existsSync(marker); i++) await delay(10);
        scheduler.cancel(e.id);
      }
      await active;
      const op = store.get<Operation>("Operation", request.operation_id);
      const parent = store.get<Execution>("Execution", e.id);
      const receipt = store.read<any>(op.receipt!);
      assert.equal(op.action.action, "program.run");
      assert.equal(op.process?.state, "STOPPED");
      assert.equal(receipt.launch_ref, undefined);
      assert.equal(observed.stops, fault === "cancel" ? 1 : 0);
      if (fault === "partial-native") {
        assert.deepEqual(
          [parent.state, op.state, op.effect],
          ["CANCELLED", "FAILED", "NOT_APPLIED"],
        );
        assert.equal(receipt.not_started, true);
        assert(!fs.existsSync(marker));
      } else {
        assert.equal(fs.readFileSync(marker, "utf8"), "x");
        if (fault === "backpressure") {
          // A false write return does not preclude an independently proven result.
          assert.deepEqual(
            [parent.state, op.state, op.effect],
            ["SUCCEEDED", "SUCCEEDED", "APPLIED"],
          );
          assert.equal(receipt.result.summary, "done");
        } else {
          assert.deepEqual(
            [parent.state, op.state, op.effect],
            ["RESULT_UNKNOWN", "RESULT_UNKNOWN", "UNKNOWN"],
          );
          assert.equal(parent.cancel_requested, fault === "cancel");
          assert.deepEqual(parent.unknown_operation_ids, [op.id]);
          assert.equal(receipt.code, null);
        }
      }
      await scheduler.run(e.id);
      assert.equal(observed.spawns, 1);
      assert.equal(observed.starts, 1);
      assert.equal(store.events("operation.dispatched").length, 1);
      assert.equal(store.events("operation.result").length, 1);
      assert.deepEqual(store.get<Operation>("Operation", op.id), op);
    } finally {
      await app.close();
    }
  });
}
