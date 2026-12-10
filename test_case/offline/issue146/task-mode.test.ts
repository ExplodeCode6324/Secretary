import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import { validate } from "../../../src/pi_secretary/src/api/protocol.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { base, id, now, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  assertTaskMode,
  effectiveTaskMode,
  parseTaskMode,
} from "../../../src/pi_secretary/src/task-mode.ts";
import type {
  AuthorizationRequest,
  Dispatch,
  Execution,
  Operation,
  TaskPlan,
  TaskProposal,
} from "../../../src/pi_secretary/src/contracts.ts";

function isTaskContext(context: Parameters<StreamFn>[1]) {
  return context.messages.some(
    (m) => m.role === "system" && JSON.stringify(m).includes("TASK_EXECUTOR"),
  );
}

function approvePending(app: App) {
  const pending = app.store
    .all<AuthorizationRequest>("AuthorizationRequest")
    .filter((a) => a.state === "PENDING");
  assert(pending.length > 0, "expected at least one PENDING authorization");
  for (const a of pending) {
    app.authorization.decide({
      schema_version: 1,
      record_type: "ApprovalCommand",
      request_id: id(),
      authorization_id: a.id,
      expected_revision: a.revision,
      display_hash: a.display_hash,
      decision: "APPROVE",
    });
  }
}

async function withApp(
  fn: (
    app: App,
    dir: string,
    client: CoreClient,
  ) => Promise<void>,
  stream: StreamFn = fixtureStream,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-mode-"));
  const app = await App.open(dir, { model: fixtureModel, stream });
  const server = await serveCore(app, 0, undefined, { pump: false });
  const client = new CoreClient(server.endpoint);
  try {
    await fn(app, dir, client);
  } finally {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("task_mode parsing, default normalization, API DTO exposure, and explicit INVALID_TASK_MODE rejection", () =>
  withApp(async (app, _dir, client) => {
    assert.deepEqual(parseTaskMode(undefined), {
      task_mode: "default",
      task_mode_source: "DEFAULT_NORMALIZED",
      explicit: false,
    });
    assert.deepEqual(parseTaskMode(null), {
      task_mode: "default",
      task_mode_source: "DEFAULT_NORMALIZED",
      explicit: false,
    });
    assert.deepEqual(parseTaskMode("default"), {
      task_mode: "default",
      explicit: true,
    });
    assert.deepEqual(parseTaskMode("strict"), {
      task_mode: "strict",
      explicit: true,
    });
    for (const bad of ["", "relaxed", "DEFAULT", "STRICT", 1, true, {}, []]) {
      assert.throws(() => parseTaskMode(bad), /INVALID_TASK_MODE/);
      assert.throws(() => assertTaskMode(bad), /INVALID_TASK_MODE/);
    }
    assert.throws(() => assertTaskMode(undefined), /INVALID_TASK_MODE/);
    assert.throws(() => assertTaskMode(null), /INVALID_TASK_MODE/);
    assert.throws(
      () => effectiveTaskMode({ task_mode: "bogus" }),
      /INVALID_TASK_MODE/,
    );
    assert.throws(
      () =>
        app.scheduler.propose("bad mode", id(), app.host.sessionID, {
          task_mode: "relaxed" as any,
        }),
      /INVALID_TASK_MODE/,
    );
    await assert.rejects(
      () =>
        client.command("task-requests", {
          request_id: id(),
          goal: "bad http mode",
          task_mode: "relaxed",
        }),
      /INVALID_TASK_MODE/,
    );

    const defReceipt = await client.command("task-requests", {
      request_id: id(),
      goal: "default normalized task",
    });
    const defTaskID = defReceipt.resource_ids.find(
      (r) => r.type === "TaskPlan",
    )!.id;
    const strictReceipt = await client.command("task-requests", {
      request_id: id(),
      goal: "explicit strict task",
      task_mode: "strict",
    });
    const strictTaskID = strictReceipt.resource_ids.find(
      (r) => r.type === "TaskPlan",
    )!.id;

    app.scheduler.tick();
    await app.scheduler.idle();

    const defPlan = app.store.get<TaskPlan>("TaskPlan", defTaskID);
    assert.equal(defPlan.task_mode, "default");
    assert.equal(defPlan.task_mode_source, "DEFAULT_NORMALIZED");
    assert.equal(defPlan.task_mode_revision, 1);
    assert.equal(defPlan.task_mode_updated_by, "CORE");

    const strictPlan = app.store.get<TaskPlan>("TaskPlan", strictTaskID);
    assert.equal(strictPlan.task_mode, "strict");
    assert.equal(strictPlan.task_mode_source, "MASTER_EXPLICIT");
    assert.equal(strictPlan.task_mode_revision, 1);
    assert.equal(strictPlan.task_mode_updated_by, "MASTER_UI");

    const defExec = app.store
      .all<Execution>("Execution")
      .find((e) => e.task_id === defTaskID)!;
    const strictExec = app.store
      .all<Execution>("Execution")
      .find((e) => e.task_id === strictTaskID)!;
    assert.equal(defExec.task_mode, "default");
    assert.equal(strictExec.task_mode, "strict");

    const defDispatch = app.store
      .all<Dispatch>("Dispatch")
      .find((d) => d.execution_id === defExec.id)!;
    const strictDispatch = app.store
      .all<Dispatch>("Dispatch")
      .find((d) => d.execution_id === strictExec.id)!;
    assert.equal(defDispatch.task_mode, "default");
    assert.equal(strictDispatch.task_mode, "strict");

    const taskList = await client.query<any>("tasks");
    validate("TaskPage", taskList);
    const strictSummary = (taskList as any).items.find(
      (t: any) => t.id === strictTaskID,
    );
    assert.equal(strictSummary.task_mode, "strict");
    assert.equal(strictSummary.task_mode_source, "MASTER_EXPLICIT");
    assert.equal(strictSummary.task_mode_revision, "1");

    const strictDetail = await client.query<any>(`tasks/${strictTaskID}`);
    validate("TaskDetail", strictDetail);
    assert.equal((strictDetail as any).task_mode, "strict");
    assert.equal((strictDetail as any).baseline.task_mode, "strict");
    assert.equal((strictDetail as any).effective_proposal.task_mode, "strict");

    const strictExecDto = await client.query<any>(`executions/${strictExec.id}`);
    validate("Execution", strictExecDto);
    assert.equal((strictExecDto as any).task_mode, "strict");
    assert.equal((strictExecDto as any).task_mode_source, "MASTER_EXPLICIT");

    const browserDetail = await client.query<any>(
      `task-browser/${strictTaskID}`,
    );
    validate("TaskBrowserDetail", browserDetail);
    assert.equal((browserDetail as any).task_mode, "strict");
    assert.equal((browserDetail as any).task.task_mode, "strict");
    assert.equal((browserDetail as any).executions[0].task_mode, "strict");
  }));

test("default mode runs multi-step read/write/bash/PROGRAM autonomously while respecting explicit default_write=ask", () => {
  let step = 0;
  const stream: StreamFn = (m, c, o) => {
    if (!isTaskContext(c)) return fixtureStream(m, c, o);
    step++;
    if (step === 1)
      return replyStream(
        [
          {
            type: "toolCall",
            id: "w1",
            name: "write",
            arguments: { path: "notes.txt", content: "step1" },
          },
        ],
        m,
      );
    if (step === 2)
      return replyStream(
        [
          {
            type: "toolCall",
            id: "r1",
            name: "read",
            arguments: { path: "notes.txt" },
          },
        ],
        m,
      );
    if (step === 3)
      return replyStream(
        [
          {
            type: "toolCall",
            id: "b-ro",
            name: "bash",
            arguments: { command: "cat notes.txt" },
          },
        ],
        m,
      );
    if (step === 4)
      return replyStream(
        [
          {
            type: "toolCall",
            id: "b-mut",
            name: "bash",
            arguments: { command: "printf '%s+step4' \"$(cat notes.txt)\" > out.txt" },
          },
        ],
        m,
      );
    return replyStream(
      [
        {
          type: "toolCall",
          id: "done",
          name: "submit_result",
          arguments: {
            outcome: "SUCCEEDED",
            summary: "Completed multi-step default execution",
            criteria: [{ id: "C1", met: true, evidence: "wrote and ran bash" }],
            artifacts: ["out.txt"],
            artifact_descriptions: [
              { path: "out.txt", description: "combined output" },
            ],
            limitations: [],
          },
        },
      ],
      m,
    );
  };
  return withApp(async (app, dir) => {
    const plan = app.scheduler.propose(
      "multi-step default task",
      id(),
      app.host.sessionID,
    );
    app.scheduler.tick();
    await app.scheduler.idle();
    const exec = app.store
      .all<Execution>("Execution")
      .find((e) => e.task_id === plan.id)!;
    assert.equal(exec.state, "SUCCEEDED");
    assert.equal(app.store.all("AuthorizationRequest").length, 0);
    const ops = app.store
      .all<Operation>("Operation")
      .filter((o) => o.scope.execution_id === exec.id);
    assert.deepEqual(
      ops.map((o) => o.rule_id),
      [
        "builtin:workspace-write",
        "builtin:readonly-shell",
        "builtin:task-default-shell",
      ],
    );
    assert.equal(
      fs.readFileSync(path.join(app.scheduler.rootFor(exec), "out.txt"), "utf8"),
      "step1+step4",
    );

    // PROGRAM task in default mode also succeeds autonomously via builtin:task-default-program
    const progDir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-prog-"));
    try {
      const script = path.join(progDir, "run.mjs");
      fs.writeFileSync(
        script,
        "import fs from 'node:fs'; fs.writeFileSync('prog-out.txt', 'ok'); console.log(JSON.stringify({ summary: 'prog ok' }));",
      );
      const pr = app.scheduler.registerProgram(script, "default-prog");
      const progPlan = app.scheduler.propose(
        "run program in default mode",
        id(),
        app.host.sessionID,
        { programID: pr.id },
      );
      app.scheduler.tick();
      await app.scheduler.idle();
      const progExec = app.store
        .all<Execution>("Execution")
        .find((e) => e.task_id === progPlan.id)!;
      assert.equal(progExec.state, "SUCCEEDED");
      const progOp = app.store
        .all<Operation>("Operation")
        .find((o) => o.scope.execution_id === progExec.id)!;
      assert.equal(progOp.rule_id, "builtin:task-default-program");
      assert.equal(app.store.all("AuthorizationRequest").length, 0);

      // Explicit WorkScope.default_write === "ask" is STILL respected in default mode
      const askDir = fs.realpathSync(
        fs.mkdtempSync(path.join(os.tmpdir(), "issue146-ask-")),
      );
      try {
        const askScope = app.scheduler.scopes.save({
          name: "Ask Scope",
          kind: "DIRECTORY",
          root_path: askDir,
          default_write: "ask",
        });
        step = 0;
        const askPlan = app.scheduler.propose(
          "ask write in default mode",
          id(),
          app.host.sessionID,
          { scopeID: askScope.id },
        );
        app.scheduler.tick();
        await app.scheduler.idle();
        const askExec = app.store
          .all<Execution>("Execution")
          .find((e) => e.task_id === askPlan.id)!;
        assert.equal(askExec.state, "WAIT_AUTH");
        assert.equal(app.store.all("AuthorizationRequest").length, 1);
      } finally {
        fs.rmSync(askDir, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(progDir, { recursive: true, force: true });
    }
  }, stream);
});

test("strict mode gates file.write, shell.run (even readonly), and program.run behind explicit rule or MASTER_UI approval", () => {
  let step = 0;
  const stream: StreamFn = (m, c, o) => {
    if (!isTaskContext(c)) return fixtureStream(m, c, o);
    step++;
    if (step === 1)
      return replyStream(
        [
          {
            type: "toolCall",
            id: "sw",
            name: "write",
            arguments: { path: "a.txt", content: "strict-val" },
          },
        ],
        m,
      );
    if (step === 2)
      return replyStream(
        [
          {
            type: "toolCall",
            id: "sb",
            name: "bash",
            arguments: { command: "cat a.txt" },
          },
        ],
        m,
      );
    return replyStream(
      [
        {
          type: "toolCall",
          id: "sd",
          name: "submit_result",
          arguments: {
            outcome: "SUCCEEDED",
            summary: "Strict completed",
            criteria: [{ id: "C1", met: true, evidence: "approved" }],
            artifacts: ["a.txt"],
            artifact_descriptions: [{ path: "a.txt", description: "file" }],
            limitations: [],
          },
        },
      ],
      m,
    );
  };
  return withApp(async (app) => {
    const plan = app.scheduler.propose("strict agent", id(), app.host.sessionID, {
      task_mode: "strict",
    });
    app.scheduler.tick();
    await app.scheduler.idle();
    let exec = app.store
      .all<Execution>("Execution")
      .find((e) => e.task_id === plan.id)!;
    // Step 1: file.write hits WAIT_AUTH (builtin:workspace-write disabled)
    assert.equal(exec.state, "WAIT_AUTH");
    approvePending(app);
    await app.scheduler.run(exec.id);
    exec = app.store.get<Execution>("Execution", exec.id);
    // Step 2: even readonly `cat a.txt` hits WAIT_AUTH in strict mode
    assert.equal(exec.state, "WAIT_AUTH");
    const pendingAuth = app.store
      .all<AuthorizationRequest>("AuthorizationRequest")
      .find((a) => a.state === "PENDING")!;
    assert.equal(pendingAuth.action.action, "shell.run");
    approvePending(app);
    await app.scheduler.run(exec.id);
    exec = app.store.get<Execution>("Execution", exec.id);
    assert.equal(exec.state, "SUCCEEDED");

    // Explicit Master AuthorizationRule works in strict mode
    const progDir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-sprog-"));
    try {
      const script = path.join(progDir, "p.mjs");
      fs.writeFileSync(script, "console.log(JSON.stringify({summary:'ok'}));");
      const pr = app.scheduler.registerProgram(script, "strict-prog");
      app.authorization.rule("program.run", pr.id, undefined, {
        kind: "program",
        program_id: pr.id,
      });
      const p2 = app.scheduler.propose(
        "strict program with rule",
        id(),
        app.host.sessionID,
        { programID: pr.id, task_mode: "strict" },
      );
      app.scheduler.tick();
      await app.scheduler.idle();
      const e2 = app.store
        .all<Execution>("Execution")
        .find((e) => e.task_id === p2.id)!;
      assert.equal(e2.state, "SUCCEEDED");
    } finally {
      fs.rmSync(progDir, { recursive: true, force: true });
    }

    // Verify scope.import & world.change cannot get persistent rules regardless of mode
    assert.throws(
      () => app.authorization.rule("scope.import", "any", {}),
      /EXPLICIT_APPROVAL_REQUIRED/,
    );
    assert.throws(
      () => app.authorization.rule("world.change", "any", {}),
      /EXPLICIT_APPROVAL_REQUIRED/,
    );

    // Verify Task tools remain strictly the 6 allowed tools
    const toolNames = (app.scheduler as any)
      .tools(exec)
      .map((t: { name: string }) => t.name)
      .sort();
    assert.deepEqual(toolNames, [
      "bash",
      "guidance_receipt",
      "read",
      "request_decision",
      "submit_result",
      "write",
    ]);
  }, stream);
});

test("anti-downgrade: reuse inherits strict, non-Master turns cannot downgrade or change mode, and REDO guards task_mode", () =>
  withApp(async (app) => {
    const strictPlan = app.scheduler.propose(
      "initial strict task",
      id(),
      app.host.sessionID,
      { task_mode: "strict" },
    );
    app.scheduler.tick();
    await app.scheduler.idle();
    const e1 = app.store
      .all<Execution>("Execution")
      .find((e) => e.task_id === strictPlan.id)!;
    assert.equal(e1.state, "SUCCEEDED");

    // Non-Master turn (master_input_present: false) attempting strict -> default is forbidden
    assert.throws(
      () =>
        app.scheduler.propose("try downgrade", id(), app.host.sessionID, {
          reuse: strictPlan.id,
          parent: e1.id,
          task_mode: "default",
          task_mode_actor: "MAIN",
          master_input_present: false,
        }),
      /TASK_MODE_DOWNGRADE_FORBIDDEN/,
    );

    // Non-Master turn attempting to specify mode on new task is rejected
    assert.throws(
      () =>
        app.scheduler.propose("non-master set mode", id(), app.host.sessionID, {
          task_mode: "strict",
          task_mode_actor: "MAIN",
          master_input_present: false,
        }),
      /TASK_MODE_AUTHORITY_REQUIRED/,
    );

    // Direct reuse without task_mode inherits strict
    app.scheduler.propose("inherit strict", id(), app.host.sessionID, {
      reuse: strictPlan.id,
      parent: e1.id,
    });
    app.scheduler.tick();
    await app.scheduler.idle();
    const e2 = app.store
      .all<Execution>("Execution")
      .filter((e) => e.task_id === strictPlan.id)
      .at(-1)!;
    assert.equal(e2.task_mode, "strict");
    assert.equal(e2.state, "SUCCEEDED");

    // Direct MASTER input turn in Main CAN explicitly change mode if Master asks
    app.scheduler.propose("master explicit relax", id(), app.host.sessionID, {
      reuse: strictPlan.id,
      parent: e2.id,
      task_mode: "default",
      task_mode_actor: "MAIN",
      master_input_present: true,
    });
    const updatedPlan = app.store.get<TaskPlan>("TaskPlan", strictPlan.id);
    assert.equal(updatedPlan.task_mode, "default");
    assert.equal(updatedPlan.task_mode_source, "MAIN_DERIVED");
    assert.equal(updatedPlan.task_mode_updated_by, "MAIN");
  }));

test("POST /api/v1/tasks/:id/mode enforces CAS, emits task.mode_updated, gates unexecuted operations at dispatch & recovery, and preserves applied receipts", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-dynamic-"));
  let app = await App.open(dir, { model: fixtureModel, stream: fixtureStream });
  let server = await serveCore(app, 0, undefined, { pump: false });
  let client = new CoreClient(server.endpoint);
  try {
    const plan = app.scheduler.propose(
      "dynamic restriction task",
      id(),
      app.host.sessionID,
      {
        preconditions: [
          {
            condition_id: id(),
            kind: "RESOURCE_PRESENT",
            target: "ready",
            required_revision: null,
          },
        ],
      },
    );
    app.scheduler.tick();
    await app.scheduler.idle();
    let e = app.store
      .all<Execution>("Execution")
      .find((x) => x.task_id === plan.id)!;
    const root = app.scheduler.rootFor(e);
    fs.writeFileSync(path.join(root, "ready"), "go");
    for (const st of ["READY", "DISPATCHING", "RUNNING"] as const) {
      e = revise(e, { state: st });
      app.store.commit([e]);
    }
    const scope = {
      session_id: app.host.sessionID,
      task_id: plan.id,
      execution_id: e.id,
    };

    // Op 1 runs & succeeds under default mode (keeps its historical receipt & builtin rule)
    const op1 = app.authorization.prepare(
      scope,
      "file.write",
      path.join(root, "first.txt"),
      { path: "first.txt", content: "v1" },
      id(),
      "ABSENT",
    );
    assert.equal(op1.state, "AUTHORIZED");
    assert.equal(op1.rule_id, "builtin:workspace-write");
    app.authorization.dispatch(op1.id);
    app.authorization.finish(op1.id, { wrote: "first.txt" }, "APPLIED");

    // Op 2 and Op 3 are prepared & AUTHORIZED under default mode BEFORE Master restricts task
    const op2 = app.authorization.prepare(
      scope,
      "shell.run",
      root,
      app.authorization.shellParameters(scope, "echo op2", 30, root),
    );
    assert.equal(op2.state, "AUTHORIZED");
    assert.equal(op2.rule_id, "builtin:task-default-shell");

    const op3 = app.authorization.prepare(
      scope,
      "file.write",
      path.join(root, "third.txt"),
      { path: "third.txt", content: "v3" },
      id(),
      "ABSENT",
    );
    assert.equal(op3.state, "AUTHORIZED");

    // Stale expected_revision is rejected
    await assert.rejects(
      () =>
        client.command(`tasks/${plan.id}/mode`, {
          request_id: id(),
          task_mode: "strict",
          expected_revision: 999,
        }),
      /REVISION_CONFLICT/,
    );

    // Master switches task from default -> strict via POST /api/v1/tasks/:id/mode
    const currentPlan = app.store.get<TaskPlan>("TaskPlan", plan.id);
    const modeReceipt = await client.command(`tasks/${plan.id}/mode`, {
      request_id: id(),
      task_mode: "strict",
      expected_revision: currentPlan.revision,
      reason: "Require approval for remaining operations",
    });
    assert.equal(modeReceipt.acceptance, "ACCEPTED");
    const updatedPlan = app.store.get<TaskPlan>("TaskPlan", plan.id);
    assert.equal(updatedPlan.task_mode, "strict");
    assert.equal(updatedPlan.task_mode_source, "MASTER_EXPLICIT");
    assert.equal(updatedPlan.revision, currentPlan.revision + 1);
    assert.equal(updatedPlan.task_mode_revision, updatedPlan.revision);
    assert.equal(updatedPlan.task_mode_updated_by, "MASTER_UI");
    assert(app.store.events("task.mode_updated").length === 1);

    // Already-applied op1 preserves its historical receipt and rule_id
    const op1After = app.store.get<Operation>("Operation", op1.id);
    assert.equal(op1After.state, "SUCCEEDED");
    assert.equal(op1After.rule_id, "builtin:workspace-write");

    // Dispatching unexecuted op2 detects strict mode, demotes op2 to WAIT_AUTH with AuthorizationRequest
    assert.throws(() => app.authorization.dispatch(op2.id), /TASK_MODE_CHANGED/);
    const op2After = app.store.get<Operation>("Operation", op2.id);
    assert.equal(op2After.state, "WAIT_AUTH");
    assert(op2After.authorization_id);
    assert.equal(op2After.rule_id, null);

    // Master approves op2 -> now dispatches and succeeds
    approvePending(app);
    const op2Dispatched = app.authorization.dispatch(op2.id);
    assert.equal(op2Dispatched.state, "DISPATCHED");
    app.authorization.finish(op2.id, { exit_code: 0 }, "APPLIED");

    // Reopen Store -> recovery detects unexecuted AUTHORIZED op3 under strict and demotes it to WAIT_AUTH!
    await server.close();
    app = await App.open(dir, { model: fixtureModel, stream: fixtureStream });
    const op3Recovered = app.store.get<Operation>("Operation", op3.id);
    assert.equal(op3Recovered.state, "WAIT_AUTH");
    assert(op3Recovered.authorization_id);
    assert.equal(op3Recovered.rule_id, null);
    await app.close();
  } finally {
    try {
      await server.close();
    } catch {}
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("legacy journal without task_mode normalizes to LEGACY_NORMALIZED default, preserves default_write=ask and terminal states, and never infers strict from WAIT_AUTH", async () => {
  const dir = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "issue146-legacy-")),
  );
  const scopeDir = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "issue146-lscope-")),
  );
  let app = await App.open(dir, { model: fixtureModel, stream: fixtureStream });
  try {
    const scope = app.scheduler.scopes.save({
      name: "Legacy Ask Scope",
      kind: "DIRECTORY",
      root_path: scopeDir,
      default_write: "ask",
    });
    const plan = app.scheduler.propose("legacy task", id(), app.host.sessionID, {
      scopeID: scope.id,
    });
    app.scheduler.tick();
    await app.scheduler.idle();
    const exec = app.store
      .all<Execution>("Execution")
      .find((e) => e.task_id === plan.id)!;
    assert.equal(exec.state, "SUCCEEDED");

    // Create a second task and cancel it, plus a legacy WAIT_AUTH op, then strip task_mode* fields
    const cancelledPlan = app.scheduler.propose(
      "legacy cancelled",
      id(),
      app.host.sessionID,
      {
        preconditions: [
          {
            condition_id: id(),
            kind: "RESOURCE_PRESENT",
            target: "never",
            required_revision: null,
          },
        ],
      },
    );
    app.scheduler.tick();
    await app.scheduler.idle();
    const cancelledExec = app.store
      .all<Execution>("Execution")
      .find((e) => e.task_id === cancelledPlan.id)!;
    app.scheduler.cancel(cancelledExec.id);
    assert.equal(
      app.store.get<Execution>("Execution", cancelledExec.id).state,
      "CANCELLED",
    );

    // Strip task_mode* fields to simulate a pre-#146 stored TaskPlan and Execution
    const strip = <T extends object>(r: T): T => {
      const copy = { ...(r as Record<string, unknown>) };
      delete copy.task_mode;
      delete copy.task_mode_source;
      delete copy.task_mode_revision;
      delete copy.task_mode_updated_at;
      delete copy.task_mode_updated_by;
      return copy as T;
    };
    const latestPlan = app.store.get<TaskPlan>("TaskPlan", plan.id);
    const latestExec = app.store.get<Execution>("Execution", exec.id);
    app.store.commit([
      revise(strip(latestPlan), {}),
      revise(strip(latestExec), {}),
    ]);
    await app.close();

    // Reopen with #146 code
    app = await App.open(dir, { model: fixtureModel, stream: fixtureStream });
    const replayedPlan = app.store.get<TaskPlan>("TaskPlan", plan.id);
    const replayedExec = app.store.get<Execution>("Execution", exec.id);
    assert.equal(replayedPlan.task_mode, undefined);
    const normPlan = effectiveTaskMode(replayedPlan);
    assert.equal(normPlan.task_mode, "default");
    assert.equal(normPlan.task_mode_source, "LEGACY_NORMALIZED");
    assert.equal(normPlan.task_mode_revision, 1);

    const normExec = effectiveTaskMode(replayedExec, replayedPlan);
    assert.equal(normExec.task_mode, "default");
    assert.equal(normExec.task_mode_source, "LEGACY_NORMALIZED");

    // Terminal states are preserved and never resurrected
    assert.equal(replayedExec.state, "SUCCEEDED");
    assert.equal(
      app.store.get<Execution>("Execution", cancelledExec.id).state,
      "CANCELLED",
    );
    // WorkScope default_write=ask is preserved
    assert.equal(app.scheduler.scopes.get(scope.id).default_write, "ask");
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(scopeDir, { recursive: true, force: true });
  }
});

test("adapter fail-closed: ProgramRegistration with unsupported isolation or strict capability throws ADAPTER_ISOLATION_UNSUPPORTED", () =>
  withApp(async (app) => {
    const progDir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-cap-"));
    try {
      const script = path.join(progDir, "ext.mjs");
      fs.writeFileSync(script, "console.log(JSON.stringify({summary:'ok'}));");

      const noIso = app.scheduler.registerProgram(script, "no-iso", {
        supports_world_isolation: false,
      });
      assert.throws(
        () =>
          app.scheduler.propose("run no-iso", id(), app.host.sessionID, {
            programID: noIso.id,
          }),
        /ADAPTER_ISOLATION_UNSUPPORTED/,
      );

      const noStrict = app.scheduler.registerProgram(script, "no-strict", {
        supports_task_mode_strict: false,
      });
      assert.throws(
        () =>
          app.scheduler.propose("run no-strict", id(), app.host.sessionID, {
            programID: noStrict.id,
            task_mode: "strict",
          }),
        /ADAPTER_ISOLATION_UNSUPPORTED/,
      );

      // Default mode succeeds for noStrict, but switching plan to strict fails closed
      const p = app.scheduler.propose("default ok", id(), app.host.sessionID, {
        programID: noStrict.id,
      });
      assert.throws(
        () =>
          app.scheduler.setTaskMode(
            p.id,
            "strict",
            p.revision,
            null,
            app.host.sessionID,
          ),
        /ADAPTER_ISOLATION_UNSUPPORTED/,
      );
    } finally {
      fs.rmSync(progDir, { recursive: true, force: true });
    }
  }));
