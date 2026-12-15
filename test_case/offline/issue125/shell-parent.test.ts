import assert from "node:assert/strict";
import cp, { type SpawnOptions } from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import type {
  AuthorizationRequest,
  Execution,
  Feedback,
  ModelCall,
  Notification,
  Operation,
  TaskResult,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  scopeOf,
  stableID,
} from "../../../src/pi_secretary/src/execution-utils.ts";
import { guidanceFor } from "../../../src/pi_secretary/src/guidance.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { base, hash, id, revise } from "../../../src/pi_secretary/src/store.ts";
import { TaskEvidence } from "../../../src/pi_secretary/src/task-evidence.ts";
import { testPostgres } from "../helpers/postgres.ts";
import { approvedShell } from "./shell-approval.ts";

const bash = (call: string, command = "printf x >> marker", timeout = 5) => ({
  type: "toolCall" as const,
  id: call,
  name: "bash",
  arguments: { command, timeout },
});
const write = {
  type: "toolCall" as const,
  id: "write",
  name: "write",
  arguments: { path: "file", content: "durable" },
};
const first = (app: App) => app.store.all<Execution>("Execution")[0];
const ops = (app: App) => app.store.all<Operation>("Operation");
const notifications = (app: App) => app.store.all<Notification>("Notification");
const feedback = (app: App, kind: Feedback["kind"]) =>
  app.store.all<Feedback>("Feedback").filter((f) => f.kind === kind);
async function tick(app: App, at?: number) {
  app.scheduler.tick(at);
  await app.scheduler.idle();
}

function directory(t?: TestContext) {
  const dir = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "parent-")),
  );
  t?.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function scenario(t: TestContext, stream: StreamFn, dsn?: string) {
  const dir = directory();
  const config = { model: fixtureModel, stream };
  let app = await App.open(dir, config, dsn);
  t.after(async () => {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return {
    app,
    reopen: async (beforeOpen?: (dir: string) => void) => {
      await app.close();
      beforeOpen?.(dir);
      app = await App.open(dir, config, dsn);
      return app;
    },
  };
}

// Inject only at the wrapper spawn in this test process. No fake effect,
// scheduler, grant or tool. A single failed cleanup preserves the first error.
function earlyExit(t: TestContext, unconfirmed = false) {
  const spawn = cp.spawn;
  const kill = process.kill.bind(process);
  const children = new Set<number>();
  t.mock.method(
    cp,
    "spawn",
    (file: string, args: string[], options: SpawnOptions) => {
      if (args[1] !== "--run") return spawn(file, args, options);
      const child = spawn(file, ["-c", "raise SystemExit(7)"], options);
      children.add(child.pid!);
      if (children.size === 1)
        child.once("exit", () =>
          t.mock.method(
            child.stdio[3]!,
            "destroy",
            () => {
              throw Error("synthetic cleanup failure");
            },
            { times: 1 },
          ),
        );
      return child;
    },
  );
  if (unconfirmed)
    t.mock.method(
      process,
      "kill",
      (pid: number, signal: NodeJS.Signals | number) => {
        if (!children.has(-pid)) return kill(pid, signal);
        assert.equal(signal, 0);
        throw Object.assign(Error("probe denied"), { code: "EPERM" });
      },
    );
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  return children;
}

function toolMessages(app: App) {
  return app.store
    .events("agent.message")
    .map((e) => app.store.read<any>(e.payload))
    .filter((m) => m.role === "toolResult");
}

function noPrivateEvidence(app: App, injected?: string) {
  const { store } = app;
  const modelInputs = [
    ...store.events("agent.dispatch_prompt").map((e) => store.read(e.payload)),
    ...store.all<ModelCall>("ModelCall").map((c) => store.read(c.request)),
    ...store.all<Feedback>("Feedback").map((f) => store.read(f.detail_ref)),
    ...store.all<TaskResult>("TaskResult").map((r) => store.read(r.detail_ref)),
    ...toolMessages(app),
  ];
  const text = JSON.stringify(modelInputs);
  if (injected) assert(!text.includes(injected));
  assert.doesNotMatch(
    text,
    /launch_ref|cleanup_errors|child_pid|wrapper_exit_code|process_revision/,
  );
  for (const op of ops(app).filter((o) => o.process)) {
    assert(!text.includes(op.process!.token));
    if (op.receipt) {
      const receipt = store.read<any>(op.receipt);
      if (receipt.launch_ref) assert(!text.includes(receipt.launch_ref.sha256));
    }
  }
}

testPostgres(
  "Task call 20 succeeds and 21 is refused locally after four launch failures, replay and a write",
  async (dsn, t) => {
    let calls = 0;
    const f = await scenario(
      t,
      (model) => {
        const n = ++calls;
        return replyStream(
          [
            n <= 4
              ? bash("shell-" + n, "printf " + n + " >> marker")
              : n === 5
                ? bash("shell-1", "printf 1 >> marker")
                : n === 6
                  ? write
                  : {
                      type: "toolCall",
                      id: "read-" + n,
                      name: "read",
                      arguments: { path: "file" },
                    },
          ],
          model,
        );
      },
      dsn,
    );
    const { app } = f;
    const children = earlyExit(t);
    assert.equal(app.world?.configured, true);
    app.scheduler.propose(
      "Four commands and one independent write",
      id(),
      app.host.sessionID,
    );
    await tick(app);
    const e = first(app);
    assert.equal(calls, 20);
    assert.equal(app.store.all<ModelCall>("ModelCall").length, 20);
    assert.equal(e.state, "FAILED");
    assert.deepEqual(e.unknown_operation_ids, []);
    const detail = app.store.read<any>(
      app.store.get<TaskResult>("TaskResult", e.result_id!).detail_ref,
    );
    assert.match(JSON.stringify(detail), /MODEL_CALL_LIMIT/);
    const messages = toolMessages(app);
    assert.equal(messages.length, 20);
    assert.equal(messages.at(-1).toolCallId, "read-20");
    assert.equal(messages.at(-1).isError, false);
    const failed = ops(app).filter((o) => o.action.action === "shell.run");
    assert.equal(children.size, 4);
    assert.equal(failed.length, 4);
    assert.equal(new Set(failed.map((o) => o.action.intent_id)).size, 4);
    assert.equal(app.store.events("operation.dispatched").length, 5);
    assert.equal(app.store.events("operation.result").length, 5);
    assert.equal(app.store.events("executor.tool.result").length, 15);
    for (const [i, op] of failed.entries()) {
      assert.deepEqual(
        [op.state, op.effect, op.process?.state],
        ["FAILED", "NOT_APPLIED", "STOPPED"],
      );
      assert.equal(
        op.action.intent_id,
        stableID(e.id + ":bash:shell-" + (i + 1)),
      );
      const receipt = app.store.read<any>(op.receipt!);
      const launch = app.store.read<any>(receipt.launch_ref);
      assert.equal(launch.operation_id, op.id);
      assert.equal(launch.start_attempted, false);
      assert.equal(launch.proof, "PRE_READY_EXIT");
      assert.equal(receipt.error, "PROCESS_NOT_READY");
      assert.deepEqual(
        receipt.cleanup_errors,
        i === 0 ? ["PIPE_CLEANUP_FAILED"] : [],
      );
      const m = messages[i];
      assert.equal(m.isError, true);
      assert.deepEqual(m.details, {});
      assert.deepEqual(JSON.parse(m.content[0].text), {
        operation_id: op.id,
        state: "FAILED",
        error: receipt.error,
      });
      const probe = new TaskEvidence(app.store, e).check(
        {
          kind: "operation_stdout",
          command: receipt.command,
          timeout: 5,
          stdout: "",
        },
        app.scheduler.proposalFor(e),
        { artifacts: [] },
        null,
      );
      assert.equal(probe.reason, "OPERATION_NOT_APPLIED");
      for (const name of ["operation.dispatched", "operation.result"])
        assert.equal(
          app.store
            .events(name)
            .filter(
              (event) => app.store.read<Operation>(event.payload).id === op.id,
            ).length,
          1,
        );
    }
    assert.equal(messages[4].isError, true);
    assert.deepEqual(messages[4].content, messages[0].content);
    const root = app.scheduler.rootFor(e);
    assert(!fs.existsSync(path.join(root, "marker")));
    assert.equal(fs.readFileSync(path.join(root, "file"), "utf8"), "durable");
    assert.equal(ops(app).at(-1)?.effect, "APPLIED");
    assert.equal(feedback(app, "RESULT").length, 1);
    const before = ops(app);
    noPrivateEvidence(app);
    const again = await f.reopen();
    await tick(again);
    assert.deepEqual(ops(again), before);
    assert.equal(first(again).result_id, e.result_id);
    assert.equal(calls, 20);
    assert.equal(feedback(again, "UNKNOWN").length, 0);
    await again.close();
  },
);

test("A failed launch with unconfirmed group blocks the rest of the Pi batch, holds the directory, and survives cancellation and restart", async (t) => {
  let calls = 0;
  const f = await scenario(t, (model) => {
    calls++;
    return replyStream(
      [bash("unconfirmed"), write, bash("not-dispatched")],
      model,
    );
  });
  const { app } = f;
  const children = earlyExit(t, true);
  const scope = app.scheduler.scopes.save({
    name: "Occupied",
    kind: "DIRECTORY",
    root_path: directory(t),
  });
  app.scheduler.propose("Unconfirmed process", id(), app.host.sessionID, {
    scopeID: scope.id,
  });
  await tick(app);
  const e = first(app);
  const [op] = ops(app);
  assert.deepEqual(
    [op.state, op.effect, op.process?.state],
    ["FAILED", "NOT_APPLIED", "UNCONFIRMED"],
  );
  assert.equal(e.state, "RESULT_UNKNOWN");
  assert.deepEqual(e.unknown_operation_ids, []);
  assert.equal(ops(app).length, 1);
  assert.equal(notifications(app).length, 1);
  assert.equal(
    app.store.read<any>(notifications(app)[0].message).operation_id,
    op.id,
  );
  assert.equal(app.scheduler.processStopped(e.id), false);
  app.scheduler.propose("Blocked competitor", id(), app.host.sessionID, {
    scopeID: scope.id,
  });
  app.scheduler.cancel(e.id);
  await tick(app, Date.now() + 10000);
  assert.equal(
    app.store.all<Execution>("Execution")[1].condition_results.at(-1)?.reason,
    "SCOPE_BUSY",
  );
  const again = await f.reopen();
  await tick(again);
  assert.equal(first(again).cancel_requested, true);
  assert.equal(first(again).state, "RESULT_UNKNOWN");
  assert.deepEqual(first(again).unknown_operation_ids, []);
  assert.equal(ops(again)[0].receipt?.sha256, op.receipt!.sha256);
  assert.equal(ops(again)[0].process?.state, "UNCONFIRMED");
  assert.equal(feedback(again, "UNKNOWN").length, 1);
  assert.equal(feedback(again, "RESULT").length, 0);
  assert.equal(notifications(again).length, 1);
  assert.equal(calls, 1);
  assert.equal(children.size, 1);
  noPrivateEvidence(again);
});

test("Dispatch prompts, decision resume, stale tool cache and follow-up materials exclude private launch data", async (t) => {
  let calls = 0;
  const { app } = await scenario(t, (model, ctx, options) => {
    calls++;
    if (calls === 1 || calls === 3)
      return replyStream([bash("read-again")], model);
    if (calls === 2)
      return replyStream(
        [
          {
            type: "toolCall",
            id: "ask",
            name: "request_decision",
            arguments: { question: "Continue?", kind: "INFO_REQUIRED" },
          },
        ],
        model,
      );
    if (calls === 4)
      return replyStream([{ type: "text", text: "Unable to complete" }], model);
    return fixtureStream(model, ctx, options);
  });
  const children = earlyExit(t);
  app.scheduler.propose("Task receipt", id(), app.host.sessionID);
  await tick(app);
  const e = first(app);
  assert.equal(e.state, "WAIT_DECISION");
  const [op] = ops(app);
  const key =
    e.id +
    ":read-again:bash:" +
    hash(JSON.stringify(bash("read-again").arguments));
  // A previous tool-result projection must never outrank the operation.
  app.store.commit(
    [],
    [
      app.store.event(
        "executor.tool.result",
        {
          key,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(app.store.read(op.receipt!)),
              },
            ],
          },
        },
        scopeOf(e),
        "EXECUTOR",
      ),
    ],
  );
  app.scheduler.answer(e.waiting_request_ids[0], "Continue");
  await tick(app);
  assert.equal(first(app).state, "FAILED");
  const results = toolMessages(app).filter((m) => m.toolName === "bash");
  assert.equal(results.length, 2);
  assert(results.every((m) => m.isError));
  assert.deepEqual(results[0].content, results[1].content);
  app.scheduler.propose(
    "Review the recorded failure",
    id(),
    app.host.sessionID,
    { reuse: e.task_id, parent: e.id },
  );
  await tick(app);
  assert.equal(app.store.all<Execution>("Execution")[1].state, "SUCCEEDED");
  assert.equal(children.size, 1);
  assert.deepEqual(ops(app), [op]);
  const prompts = app.store
    .events("agent.dispatch_prompt")
    .map((event) => app.store.read<any>(event.payload).prompt);
  assert.equal(prompts.length, 3);
  for (const prompt of prompts.slice(1)) {
    assert(prompt.includes(op.id));
    assert(prompt.includes("PROCESS_NOT_READY"));
    assert(!prompt.includes(op.action.intent_id));
  }
  noPrivateEvidence(app);
});

async function approved(t: TestContext) {
  const dir = directory();
  const f = await approvedShell(dir);
  t.after(async () => {
    await f.app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return f;
}

test("Strict approval resume settles a known launch failure once, without restarting the model", async (t) => {
  const { app, e, op, root } = await approved(t);
  const children = earlyExit(t);
  await app.scheduler.run(e.id);
  await tick(app);
  const [end] = ops(app);
  assert.equal(children.size, 1);
  assert.equal(end.id, op.id);
  assert.deepEqual(
    [end.state, end.effect, end.process?.state],
    ["FAILED", "NOT_APPLIED", "STOPPED"],
  );
  assert.equal(app.store.read<any>(end.receipt!).error, "PROCESS_NOT_READY");
  assert.equal(first(app).state, "FAILED");
  assert.equal(app.store.all<ModelCall>("ModelCall").length, 1);
  assert.equal(
    app.store.all<AuthorizationRequest>("AuthorizationRequest")[0].state,
    "CONSUMED",
  );
  assert.equal(app.store.events("operation.result").length, 1);
  assert(!fs.existsSync(path.join(root, "marker")));
  noPrivateEvidence(app);
});

for (const mismatch of ["parent-owner", "parent-task"]) {
  test(
    "Guard checks " + mismatch + " before consuming a shell grant",
    async (t) => {
      const { app, e, op } = await approved(t);
      const { store } = app;
      if (mismatch === "parent-owner")
        store.commit([revise(e, { owner_epoch: e.owner_epoch + 1 })]);
      else
        store.commit([revise(op, { scope: { ...op.scope, task_id: id() } })]);
      const current = ops(app)[0];
      const before = store.sequence;
      assert.throws(
        () => app.authorization.dispatchShell(current),
        /STALE_SHELL_OPERATION/,
      );
      assert.equal(store.sequence, before);
      assert.equal(
        store.all<AuthorizationRequest>("AuthorizationRequest")[0].state,
        "APPROVED",
      );
      assert.equal(ops(app)[0].state, "AUTHORIZED");
      assert.equal(store.events("operation.dispatched").length, 0);
    },
  );
}

function resolve(app: App, op: Operation) {
  const api = new ApplicationService(app);
  api.command(api.principal, "operations/" + op.id + "/resolve", {
    request_id: id(),
    expected_revision: String(op.revision),
    outcome: "NOT_APPLIED",
    note: "Fixture reconciliation",
  });
}

test("Stopped DISPATCHED and RESULT_UNKNOWN block approval, completion, cancellation and partial settlement across reopen", async (t) => {
  const { app, e, op, root } = await approved(t);
  const extra = () => ({
    ...op,
    ...base(),
    authorization_id: null,
    action: { ...op.action, intent_id: id() },
    process: { token: id(), state: "STOPPED" as const },
  });
  const lost: Operation = { ...extra(), state: "DISPATCHED" };
  const unknown: Operation = {
    ...extra(),
    state: "RESULT_UNKNOWN",
    effect: "UNKNOWN",
  };
  app.store.commit([lost, unknown]);
  await app.scheduler.run(e.id);
  assert.equal(first(app).state, "RESULT_UNKNOWN");
  assert.deepEqual(first(app).unknown_operation_ids, [lost.id, unknown.id]);
  for (const state of ["FAILED", "SUCCEEDED", "EXPIRED"] as const)
    app.scheduler.finish(e.id, state, {});
  app.scheduler.cancel(e.id);
  resolve(app, unknown);
  await tick(app, Date.now() + 10000);
  await app.scheduler.recover();
  assert.deepEqual(first(app).unknown_operation_ids, [lost.id]);
  assert.equal(app.scheduler.processStopped(e.id), true);
  assert.equal(first(app).state, "RESULT_UNKNOWN");
  assert.equal(first(app).result_id, null);
  assert.equal(notifications(app).length, 0);
  assert.equal(feedback(app, "UNKNOWN").length, 1);
  assert.equal(
    app.store.all<AuthorizationRequest>("AuthorizationRequest")[0].state,
    "APPROVED",
  );
  assert.deepEqual(ops(app)[1], lost);
  const dir = app.store.dir;
  await app.close();
  const again = await App.open(dir, {
    model: fixtureModel,
    stream: fixtureStream,
  });
  try {
    await tick(again);
    assert.equal(ops(again)[1].state, "RESULT_UNKNOWN");
    assert.equal(again.store.events("operation.unknown").length, 1);
    assert.equal(first(again).state, "RESULT_UNKNOWN");
    assert.deepEqual(first(again).unknown_operation_ids, [lost.id]);
    resolve(again, ops(again)[1]);
    assert.equal(first(again).state, "CANCELLED");
    assert.deepEqual(first(again).unknown_operation_ids, []);
    assert.equal(feedback(again, "RESULT").length, 1);
    assert.equal(feedback(again, "UNKNOWN").length, 1);
    assert.equal(
      again.store.all<AuthorizationRequest>("AuthorizationRequest")[0].state,
      "REVOKED",
    );
    assert(!fs.existsSync(path.join(root, "marker")));
    assert.equal(again.store.events("operation.dispatched").length, 0);
    assert.equal(again.store.events("operation.result").length, 0);
    assert.equal(again.store.events("operation.resolved").length, 2);
    noPrivateEvidence(again);
  } finally {
    await again.close();
  }
});

for (const route of ["Task", "approval"]) {
  test(
    route +
      " result commit failure preserves original dispatch, blocks later tools and never signs a replacement",
    async (t) => {
      let calls = 0;
      const { app } =
        route === "Task"
          ? await scenario(t, (model) => {
              calls++;
              return replyStream(
                [bash("shell"), write, bash("forbidden")],
                model,
              );
            })
          : await approved(t);
      const { store } = app;
      const commit = store.commit.bind(store);
      let attempts = 0;
      store.commit = (records, events, ...rest) => {
        if (events?.some((event) => event.event_type === "operation.result")) {
          attempts++;
          if (route === "Task")
            commit([revise(ops(app)[0], { error: "COMPETING_REVISION" })]);
          else throw Error("FIXTURE_WRITE_FAILED");
        }
        return commit(records, events, ...rest);
      };
      if (route === "Task")
        app.scheduler.propose("Conflict", id(), app.host.sessionID);
      await tick(app);
      const e = first(app),
        [lost] = ops(app);
      assert.equal(ops(app).length, 1);
      assert.equal(lost.state, "DISPATCHED");
      assert.equal(lost.receipt, null);
      assert.equal(e.state, "RESULT_UNKNOWN");
      assert.deepEqual(e.unknown_operation_ids, [lost.id]);
      assert.equal(calls, route === "Task" ? 1 : 0);
      await tick(app, Date.now() + 10000);
      app.scheduler.settleUnknownExecution(e.id);
      assert.deepEqual(ops(app), [lost]);
      assert.equal(attempts, 1);
      assert.equal(store.events("operation.result").length, 0);
      assert.equal(store.events("operation.dispatched").length, 1);
      assert.equal(feedback(app, "UNKNOWN").length, 1);
      assert.equal(feedback(app, "RESULT").length, 0);
      const file = path.join(app.scheduler.rootFor(e), "marker");
      assert.equal(fs.readFileSync(file, "utf8"), "x");
      const dir = store.dir;
      await app.close();
      const again = await App.open(dir, {
        model: fixtureModel,
        stream: fixtureStream,
      });
      try {
        await tick(again);
        assert.equal(ops(again)[0].state, "RESULT_UNKNOWN");
        assert.equal(ops(again)[0].process?.state, "STOPPED");
        assert.equal(first(again).state, "RESULT_UNKNOWN");
        assert.equal(again.store.events("operation.result").length, 0);
        assert.equal(again.store.events("operation.unknown").length, 1);
        assert.equal(fs.readFileSync(file, "utf8"), "x");
      } finally {
        await again.close();
      }
    },
  );
}

test("Reentering run leaves a RUNNING Task with a DISPATCHED shell untouched", async (t) => {
  const { app } = await scenario(t, (model) =>
    replyStream([bash("active", "printf x >> marker; sleep 10", 15)], model),
  );
  app.scheduler.propose("Reenter the active Task", id(), app.host.sessionID);
  app.scheduler.tick();
  const e = first(app);
  const file = path.join(app.scheduler.rootFor(e), "marker");
  try {
    for (let i = 0; i < 500 && !fs.existsSync(file); i++) await delay(10);
    assert.equal(fs.readFileSync(file, "utf8"), "x");
    const live = first(app);
    const [operation] = ops(app);
    assert.equal(live.state, "RUNNING");
    assert.equal(operation.state, "DISPATCHED");
    assert.equal(operation.process?.state, "RUNNING");
    const sequence = app.store.sequence;
    await app.scheduler.run(e.id);
    assert.equal(app.store.sequence, sequence);
    assert.deepEqual(first(app), live);
    assert.deepEqual(ops(app), [operation]);
    assert.equal(feedback(app, "UNKNOWN").length, 0);
  } finally {
    app.scheduler.cancel(e.id);
    await app.scheduler.idle();
  }
  assert.equal(app.store.events("operation.dispatched").length, 1);
  assert.equal(app.store.events("operation.result").length, 1);
  assert.equal(ops(app)[0].process?.state, "STOPPED");
  assert.equal(fs.readFileSync(file, "utf8"), "x");
  const [op] = ops(app);
  assert.equal(op.state, "RESULT_UNKNOWN");
  assert.equal(first(app).cancel_requested, true);
  assert.equal(first(app).state, "RESULT_UNKNOWN");
  assert.deepEqual(first(app).unknown_operation_ids, [op.id]);
  // The marker exists before cancellation. Only an explicit resolution
  // of this stopped fixture can settle the interrupted command.
  const api = new ApplicationService(app);
  api.command(api.principal, "operations/" + op.id + "/resolve", {
    request_id: id(),
    expected_revision: String(op.revision),
    outcome: "PARTIAL",
    note: "Fixture marker written once before interruption",
  });
  assert.equal(first(app).state, "CANCELLED");
  assert.deepEqual(first(app).unknown_operation_ids, []);
  assert.equal(ops(app)[0].effect, "PARTIAL");
  assert.equal(app.store.events("operation.dispatched").length, 1);
  assert.equal(app.store.events("operation.result").length, 1);
});

for (const cause of ["timeout", "truncated", "cancel"]) {
  test(
    "Scheduler leaves live shell alone through " +
      cause +
      " and reconciles the matching result once",
    async (t) => {
      const command =
        "printf x >> marker; " +
        (cause === "truncated"
          ? "sleep 0.2; /usr/bin/yes x | /usr/bin/head -c 4500000; "
          : "") +
        "sleep 10";
      const { app, reopen } = await scenario(t, (model) =>
        replyStream(
          [bash("active", command, cause === "timeout" ? 0.5 : 8)],
          model,
        ),
      );
      app.scheduler.propose("Stop a live command", id(), app.host.sessionID, {
        task_mode: "strict",
      });
      await tick(app);
      const e = first(app);
      assert.equal(e.state, "WAIT_AUTH");
      const grant = app.store.all<AuthorizationRequest>(
        "AuthorizationRequest",
      )[0];
      app.authorization.decide({
        schema_version: 1,
        record_type: "ApprovalCommand",
        request_id: id(),
        authorization_id: grant.id,
        expected_revision: grant.revision,
        display_hash: grant.display_hash,
        decision: "APPROVE",
      });
      const marker = path.join(app.scheduler.rootFor(e), "marker");
      const active = app.scheduler.run(e.id);
      for (let i = 0; i < 300 && !fs.existsSync(marker); i++) await delay(10);
      assert.equal(fs.readFileSync(marker, "utf8"), "x");
      const live = ops(app)[0];
      assert.equal(live.process?.state, "RUNNING");
      const parent = first(app);
      assert.equal(parent.state, "DISPATCHING");
      await app.scheduler.run(e.id);
      assert.deepEqual(first(app), parent);
      await app.scheduler["recoverProcesses"]();
      await app.scheduler.recover();
      app.scheduler.tick(Date.now() + 10000);
      assert.deepEqual(ops(app)[0], live);
      assert.equal(feedback(app, "UNKNOWN").length, 0);
      if (cause === "cancel") app.scheduler.cancel(e.id);
      await active;
      const [op] = ops(app);
      assert.deepEqual(
        [op.state, op.effect, op.process?.state],
        ["RESULT_UNKNOWN", "UNKNOWN", "STOPPED"],
      );
      assert.equal(op.revision, live.revision + 1);
      const receipt = app.store.read<any>(op.receipt!);
      assert.equal(receipt.timed_out, cause === "timeout");
      assert.equal(receipt.truncated, cause === "truncated");
      assert.equal(
        app.store.read<any>(receipt.launch_ref).process_revision,
        live.revision,
      );
      assert.equal(first(app).state, "RESULT_UNKNOWN");
      assert.deepEqual(first(app).unknown_operation_ids, [op.id]);
      assert.equal(first(app).cancel_requested, cause === "cancel");
      assert.equal(app.store.events("operation.result").length, 1);
      assert.equal(app.store.events("operation.dispatched").length, 1);
      assert.equal(feedback(app, "UNKNOWN").length, 1);
      assert.equal(notifications(app).length, 0);
      noPrivateEvidence(app);
      const again = await reopen();
      await tick(again);
      assert.deepEqual(ops(again), [op]);
      assert.equal(first(again).state, "RESULT_UNKNOWN");
      assert.equal(feedback(again, "UNKNOWN").length, 1);
      resolve(again, op);
      assert.equal(
        first(again).state,
        cause === "cancel" ? "CANCELLED" : "FAILED",
      );
      assert.equal(feedback(again, "RESULT").length, 1);
      assert.equal(fs.readFileSync(marker, "utf8"), "x");
      noPrivateEvidence(again);
    },
  );
}

for (const cause of ["guidance", "execution-read"]) {
  test(
    "An exception after ready retains the failing step: " + cause,
    async (t) => {
      const { app, e, root } = await approved(t);
      const injected = "private-" + id();
      const g = guidanceFor(app.store);
      const obsolete = g.obsolete.bind(g);
      t.mock.method(g, "obsolete", (op: Operation) => {
        const notices = obsolete(op);
        if (ops(app)[0].process?.state === "RUNNING") {
          if (cause === "guidance") throw Error(injected + " guidance error");
          t.mock.method(
            app.store,
            "get",
            () => {
              throw Error(injected + " store error");
            },
            { times: 1 },
          );
        }
        return notices;
      });
      await app.scheduler.run(e.id);
      const [op] = ops(app);
      const receipt = app.store.read<any>(op.receipt!);
      assert.equal(
        receipt.error,
        cause === "guidance"
          ? "SHELL_GUIDANCE_ERROR"
          : "SHELL_EXECUTION_READ_ERROR",
      );
      assert.equal(
        app.store.read<any>(receipt.launch_ref).start_attempted,
        false,
      );
      assert.equal(op.state, "RESULT_UNKNOWN");
      assert.equal(first(app).state, "RESULT_UNKNOWN");
      assert(!fs.existsSync(path.join(root, "marker")));
      assert.equal(app.store.events("operation.result").length, 1);
      // A legitimate cwd can contain 'private' on macOS. Bind the path
      // exactly and check the injected marker across the whole receipt.
      const { cwd, ...details } = receipt;
      assert.equal(cwd, root);
      const launch = app.store.read(receipt.launch_ref);
      assert(!JSON.stringify([receipt, launch]).includes(injected));
      assert(!JSON.stringify([details, launch]).includes("private"));
      await tick(app, Date.now() + 10000);
      noPrivateEvidence(app, injected);
    },
  );
}

test("Review: deferred shell replay after reopening preserves the original guidance result", async (t) => {
  let calls = 0;
  let guidanceID = "";
  const { app, reopen } = await scenario(t, (model) => {
    calls++;
    if (calls === 1 || calls === 3)
      return replyStream([bash("deferred")], model);
    if (calls === 2)
      return replyStream(
        [
          {
            type: "toolCall",
            id: "adopt",
            name: "guidance_receipt",
            arguments: {
              items: [
                {
                  guidance_id: guidanceID,
                  outcome: "ADOPTED",
                  explanation: "Do not launch",
                  effective_requirements: "Read receipts only",
                  conflicts_with: [],
                  resolution_refs: [],
                },
              ],
            },
          },
          {
            type: "toolCall",
            id: "ask",
            name: "request_decision",
            arguments: { question: "Read receipt?", kind: "INFO_REQUIRED" },
          },
        ],
        model,
      );
    return replyStream([{ type: "text", text: "Read complete" }], model);
  });
  const { store } = app;
  const commit = store.commit.bind(store);
  store.commit = (records, ...rest) => {
    commit(records, ...rest);
    if (
      !guidanceID &&
      records.some(
        (r) => r.record_type === "Operation" && r.process?.state === "STARTING",
      )
    ) {
      queueMicrotask(() => {
        const e = first(app);
        const api = new ApplicationService(app);
        api.command(api.principal, "executions/" + e.id + "/guidance", {
          request_id: id(),
          task_id: e.task_id,
          text: "Read receipts only. Do not launch the command.",
        });
        guidanceID = guidanceFor(store).list(e.id)[0].id;
      });
    }
  };
  app.scheduler.propose(
    "Inspect an interrupted command",
    id(),
    app.host.sessionID,
  );
  await tick(app);
  const e = first(app);
  assert.equal(e.state, "WAIT_DECISION");
  const [op] = ops(app);
  assert.equal(op.effect, "NOT_APPLIED");
  assert(guidanceFor(store).isRetired(op));
  const again = await reopen();
  again.scheduler.answer(e.waiting_request_ids[0], "Read receipt only");
  await tick(again);
  const replies = toolMessages(again).filter((m) => m.toolName === "bash");
  assert.equal(replies.length, 2);
  assert.equal(JSON.parse(replies[0].content[0].text).guidance_deferred, true);
  assert(replies.every((m) => m.isError === false));
  assert.deepEqual(replies[1].content, replies[0].content);
  assert.deepEqual(ops(again), [op]);
  assert.equal(again.store.events("operation.dispatched").length, 1);
  assert(!fs.existsSync(path.join(again.scheduler.rootFor(e), "marker")));
  noPrivateEvidence(again);
});

async function blockedReady(t: TestContext) {
  let calls = 0;
  const { app, reopen } = await scenario(t, (model) =>
    replyStream(
      [
        ++calls === 1
          ? bash("early")
          : {
              type: "toolCall",
              id: "ask",
              name: "request_decision",
              arguments: { question: "Proceed?", kind: "INFO_REQUIRED" },
            },
      ],
      model,
    ),
  );
  earlyExit(t);
  const root = directory(t);
  const scope = app.scheduler.scopes.save({
    name: "Legacy",
    kind: "DIRECTORY",
    root_path: root,
  });
  app.scheduler.propose("Legacy hold", id(), app.host.sessionID, {
    scopeID: scope.id,
  });
  await tick(app);
  const e = first(app);
  assert.equal(e.state, "WAIT_DECISION");
  const [op] = ops(app);
  app.store.commit([
    revise(op, { process: { ...op.process!, state: "UNCONFIRMED" } }),
  ]);
  await app.scheduler["recoverProcesses"]();
  const hold = first(app);
  await app.scheduler["recoverProcesses"]();
  assert.equal(first(app).revision, hold.revision);
  assert.equal(feedback(app, "UNKNOWN").length, 1);
  assert.equal(notifications(app).length, 1);
  fs.rmdirSync(root);
  app.scheduler.answer(e.waiting_request_ids[0], "Proceed");
  assert.equal(first(app).state, "READY");
  return { app, e, reopen, calls: () => calls };
}

test("Review: repeated checks preserve legacy wait revision, answered READY blocks before a missing directory check", async (t) => {
  const { app, e, calls } = await blockedReady(t);
  const dispatchCount = app.store.all("Dispatch").length;
  await app.scheduler.run(e.id);
  assert.equal(app.store.all("Dispatch").length, dispatchCount);
  assert.equal(first(app).state, "RESULT_UNKNOWN");
  assert.deepEqual(first(app).unknown_operation_ids, []);
  assert.equal(app.store.events("operation.dispatched").length, 1);
  assert.equal(calls(), 2);
});

test("SIGKILL after blocked READY enters DISPATCHING never reissues an attempt on restart", async (t) => {
  const { app, e, reopen, calls } = await blockedReady(t);
  const dispatches = app.store.all("Dispatch");
  const [op] = ops(app);
  const crash = (dir: string) => {
    const child = cp.spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        new URL("./shell-parent-crash.ts", import.meta.url).pathname,
        dir,
        e.id,
      ],
      { encoding: "utf8", timeout: 30000 },
    );
    assert.ifError(child.error);
    assert.equal(child.signal, "SIGKILL", child.stderr);
  };
  for (const hook of [crash, undefined]) {
    const again = await reopen(hook);
    assert.equal(first(again).state, "RESULT_UNKNOWN");
    await again.scheduler.run(e.id);
    await tick(again);
    const held = first(again);
    assert.equal(held.state, "RESULT_UNKNOWN");
    assert.equal(held.attempt_id, e.attempt_id);
    assert.deepEqual(held.unknown_operation_ids, []);
    assert.deepEqual(again.store.all("Dispatch"), dispatches);
    assert.equal(again.store.events("operation.dispatched").length, 1);
    assert.equal(again.store.events("operation.result").length, 1);
    assert.equal(again.store.all("ModelCall").length, 2);
    const [current] = ops(again);
    assert.equal(current.id, op.id);
    assert.deepEqual(current.receipt, op.receipt);
    assert.deepEqual(
      [current.state, current.effect, current.process?.state],
      ["FAILED", "NOT_APPLIED", "UNCONFIRMED"],
    );
    assert.equal(feedback(again, "UNKNOWN").length, 1);
    assert.equal(notifications(again).length, 1);
    assert.equal(calls(), 2);
  }
});

test("Review: detached scheduler reports journal loss safely while idle retains the failure", async (t) => {
  const { app } = await approved(t);
  const { store } = app;
  const log = t.mock.method(console, "error", () => {});
  const commit = store.commit.bind(store);
  const failure = "private journal failure";
  store.commit = (records, events, ...rest) => {
    if (events?.some((event) => event.event_type === "operation.result"))
      t.mock.method(
        store["owner"],
        "append",
        () => {
          throw Error(failure);
        },
        { times: 1 },
      );
    return commit(records, events, ...rest);
  };
  app.scheduler.tick();
  await assert.rejects(app.scheduler.idle(), { message: failure });
  await delay(20);
  assert.equal(store.writable, false);
  assert.equal(ops(app)[0].state, "DISPATCHED");
  assert.equal(store.events("operation.result").length, 0);
  assert.equal(first(app).result_id, null);
  assert.equal(log.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments, [
    "scheduler.worker_failed",
    { error_digest: hash(failure) },
  ]);
});
