import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { base, id, now, revise } from "../../../src/pi_secretary/src/store.ts";
import { nextExecutionRound } from "../../../src/pi_secretary/src/task-identity.ts";
import { guidanceFor } from "../../../src/pi_secretary/src/guidance.ts";
import { BASE_SYSTEM } from "../../../src/pi_secretary/src/instructions.ts";
import {
  EXECUTOR_SYSTEM,
  executionPrompt,
} from "../../../src/pi_secretary/src/task-prompt.ts";
import { parseInput } from "../../../src/pi_secretary/src/tui/input.ts";
import {
  formatWorldOverview,
  formatWorldUndoOutcome,
} from "../../../src/pi_secretary/src/tui/app.ts";
import {
  taskCardText,
  taskExecutionText,
} from "../../../src/pi_secretary/src/tui/task-presentation.ts";
import { safeText } from "../../../src/pi_secretary/src/tui/view.ts";
import type {
  AuthorizationRequest,
  DecisionRequest,
  Execution,
  Operation,
  TaskPlan,
  TaskProposal,
} from "../../../src/pi_secretary/src/contracts.ts";
import type {
  TaskBrowserExecution,
  TaskBrowserTask,
} from "../../../src/pi_secretary/src/api/contracts.ts";
import { interrupted } from "../issue18/helpers.ts";
import { approve as approvePendingAuth } from "../issue16/helpers.ts";

async function withApp(
  run: (app: App, api: ApplicationService, dir: string) => Promise<void>,
  stream: StreamFn = fixtureStream,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-wp-c-"));
  const app = await App.open(dir, {
    model: fixtureModel,
    stream,
  });
  try {
    await run(app, new ApplicationService(app), dir);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function masterTextEvent(app: App, text: string) {
  const input = {
    schema_version: 1 as const,
    record_type: "Input" as const,
    ...base(),
    session_id: app.host.sessionID,
    dedupe_key: id(),
    producer: "MASTER" as const,
    state: "ACCEPTED" as const,
    payload: app.store.put(text, "text/plain"),
    loop_id: null,
    received_at: now(),
    feedback_id: null,
  };
  const ev = app.store.event(
    "input.accepted",
    input,
    { session_id: app.host.sessionID, task_id: null, execution_id: null },
    "MASTER_UI",
  );
  app.store.commit([input], [ev]);
  return ev;
}

test("CANCEL_REQUESTED with zero unknown operations and stopped processes settles as CANCELLED on restart", async () => {
  await withApp(async (app) => {
    const task = app.scheduler.propose(
      "Cancel before restart",
      id(),
      app.host.sessionID,
    );
    const execution: Execution = {
      schema_version: 1,
      record_type: "Execution",
      ...base(),
      task_id: task.id,
      execution_round: nextExecutionRound(task),
      state: "CANCEL_REQUESTED",
      retention_state: "HOT",
      occurrence_key: id(),
      plan_revision: task.revision,
      proposal_ref: task.proposal_ref,
      attempt_id: null,
      owner_epoch: app.store.epoch,
      waiting_request_ids: [],
      condition_results: [],
      continuation_of: null,
      pending_followup_ids: [],
      cancel_requested: true,
      started_at: now(),
      ended_at: null,
      last_activity_at: now(),
      retire_after_seconds: 172800,
      result_id: null,
      checkpoint_id: null,
      unknown_operation_ids: [],
    };
    app.store.commit([
      execution,
      revise(task, { execution_round_high_water: execution.execution_round! }),
    ]);

    await app.scheduler.recover();

    const settled = app.store.get<Execution>("Execution", execution.id);
    assert.equal(settled.state, "CANCELLED");
    assert.equal(settled.cancel_requested, true);
  });
});

test("CANCEL_REQUESTED with unknown op or unconfirmed process stays RESULT_UNKNOWN until resolved, then settles as CANCELLED", async () => {
  await withApp(async (app, api) => {
    const task = app.scheduler.propose(
      "Cancel with unknown process",
      id(),
      app.host.sessionID,
    );
    const e: Execution = {
      schema_version: 1,
      record_type: "Execution",
      ...base(),
      task_id: task.id,
      execution_round: nextExecutionRound(task),
      state: "CANCEL_REQUESTED",
      retention_state: "HOT",
      occurrence_key: id(),
      plan_revision: task.revision,
      proposal_ref: task.proposal_ref,
      attempt_id: null,
      owner_epoch: app.store.epoch,
      waiting_request_ids: [],
      condition_results: [],
      continuation_of: null,
      pending_followup_ids: [],
      cancel_requested: true,
      started_at: now(),
      ended_at: null,
      last_activity_at: now(),
      retire_after_seconds: 172800,
      result_id: null,
      checkpoint_id: null,
      unknown_operation_ids: [],
    };
    const op: Operation = {
      schema_version: 1,
      record_type: "Operation",
      ...base(),
      scope: { session_id: null, task_id: task.id, execution_id: e.id },
      state: "RESULT_UNKNOWN",
      action: {
        action: "shell.run",
        resource: "/synthetic/project",
        parameters_ref: app.store.put({}),
        parameters_hash: app.store.put({}).sha256,
        expected_resource_revision: null,
        intent_id: id(),
      },
      authorization_id: null,
      rule_id: null,
      rule_revision: null,
      owner_epoch: app.store.epoch,
      attempt_id: null,
      retry_of: null,
      receipt: app.store.put({ initial: "interrupted" }),
      effect: "UNKNOWN",
      error: null,
      process: { token: id(), state: "UNCONFIRMED" },
    };
    e.unknown_operation_ids = [op.id];
    app.store.commit([
      e,
      op,
      revise(task, { execution_round_high_water: e.execution_round! }),
    ]);

    await app.scheduler.recover();
    assert.equal(
      app.store.get<Execution>("Execution", e.id).state,
      "RESULT_UNKNOWN",
    );

    // Resolving the operation while process is still UNCONFIRMED keeps RESULT_UNKNOWN
    const latestOp = app.store.get<Operation>("Operation", op.id);
    api.command(api.principal, `operations/${op.id}/resolve`, {
      request_id: id(),
      expected_revision: String(latestOp.revision),
      outcome: "NOT_APPLIED",
      note: "Operator verified no side effect",
    });
    assert.equal(
      app.store.get<Execution>("Execution", e.id).state,
      "RESULT_UNKNOWN",
    );

    // Once the process is confirmed STOPPED, settlement finishes as CANCELLED (not FAILED)
    const curOp = app.store.get<Operation>("Operation", op.id);
    app.store.commit([
      revise(curOp, { process: { ...curOp.process!, state: "STOPPED" } }),
    ]);
    app.scheduler.settleUnknownExecution(e.id);
    const finalExec = app.store.get<Execution>("Execution", e.id);
    assert.equal(finalExec.state, "CANCELLED");
    assert.equal(finalExec.cancel_requested, true);
  });
});

test("waiting_kind and DecisionKind classify DECISION (INFO_REQUIRED/EXTERNAL_CONDITION/GUIDANCE_CONFLICT/MASTER_DECISION) vs AUTHORIZATION vs UNKNOWN_EFFECT", async () => {
  let decisionKindToAsk: "INFO_REQUIRED" | "EXTERNAL_CONDITION" | "MASTER_DECISION" =
    "EXTERNAL_CONDITION";
  let askDecision = true;
  const stream: StreamFn = (model, context, options) => {
    const isTask = JSON.stringify(
      context.messages.filter((m) => m.role === "system"),
    ).includes("TASK_EXECUTOR");
    if (!isTask) return fixtureStream(model, context, options);
    if (askDecision) {
      askDecision = false;
      return replyStream(
        [
          {
            type: "toolCall",
            id: "dec-" + decisionKindToAsk,
            name: "request_decision",
            arguments: {
              question: "Need external confirmation: " + decisionKindToAsk,
              kind: decisionKindToAsk,
              options: ["proceed", "wait"],
              impact: "Blocks execution step",
            },
          },
        ],
        model,
      );
    }
    return replyStream(
      [
        {
          type: "toolCall",
          id: "write-strict",
          name: "write",
          arguments: { path: "note.txt", content: "strict-check" },
        },
      ],
      model,
    );
  };

  await withApp(async (app, api) => {
    // 1. EXTERNAL_CONDITION decision -> waiting_kind = DECISION
    const plan1 = app.scheduler.propose(
      "Check external condition",
      id(),
      app.host.sessionID,
      { task_mode: "strict" },
    );
    app.scheduler.tick();
    await app.scheduler.idle();

    const e1 = app.store
      .all<Execution>("Execution")
      .find((x) => x.task_id === plan1.id)!;
    assert.equal(e1.state, "WAIT_DECISION");

    const d1 = app.store
      .all<DecisionRequest>("DecisionRequest")
      .find((d) => d.execution_id === e1.id)!;
    assert.equal(d1.kind, "EXTERNAL_CONDITION");
    assert.equal(d1.required_answerer, undefined);

    const execView1: any = await api.query(api.principal, `executions/${e1.id}`);
    assert.equal(execView1.waiting_kind, "DECISION");
    const taskView1: any = await api.query(api.principal, `tasks/${plan1.id}`);
    assert.equal(taskView1.waiting_kind, "DECISION");
    const browserDetail1: any = await api.query(
      api.principal,
      `task-browser/${plan1.id}`,
    );
    assert.equal(browserDetail1.waiting_kind, "DECISION");
    assert.equal(browserDetail1.executions[0].waiting_kind, "DECISION");
    const decView1: any = await api.query(api.principal, `decisions/${d1.id}`);
    assert.equal(decView1.kind, "EXTERNAL_CONDITION");
    const queryView1: any = app.scheduler.query(app.host.sessionID, plan1.id);
    assert.equal(queryView1.waiting_kind, "DECISION");
    assert.equal(queryView1.decisions[0].kind, "EXTERNAL_CONDITION");

    // Answer EXTERNAL_CONDITION -> next tool call hits write in strict mode -> WAIT_AUTH -> waiting_kind = AUTHORIZATION
    app.scheduler.answer(d1.id, "proceed", id(), "MAIN");
    app.scheduler.tick();
    await app.scheduler.idle();

    const e1Auth = app.store.get<Execution>("Execution", e1.id);
    assert.equal(e1Auth.state, "WAIT_AUTH");
    const execViewAuth: any = await api.query(
      api.principal,
      `executions/${e1.id}`,
    );
    assert.equal(execViewAuth.waiting_kind, "AUTHORIZATION");
    const taskViewAuth: any = await api.query(
      api.principal,
      `tasks/${plan1.id}`,
    );
    assert.equal(taskViewAuth.waiting_kind, "AUTHORIZATION");

    // 2. MASTER_DECISION enforces required_answerer === "MASTER"
    decisionKindToAsk = "MASTER_DECISION";
    askDecision = true;
    const plan2 = app.scheduler.propose(
      "Ask master decision",
      id(),
      app.host.sessionID,
    );
    app.scheduler.tick();
    await app.scheduler.idle();
    const e2 = app.store
      .all<Execution>("Execution")
      .find((x) => x.task_id === plan2.id)!;
    const d2 = app.store
      .all<DecisionRequest>("DecisionRequest")
      .find((d) => d.execution_id === e2.id)!;
    assert.equal(d2.kind, "MASTER_DECISION");
    assert.equal(d2.required_answerer, "MASTER");
    assert.throws(
      () => app.scheduler.answer(d2.id, "nope", id(), "MAIN"),
      /DECISION_MASTER_REQUIRED/,
    );

    // 3. GUIDANCE_CONFLICT decision kind
    const plan3 = app.scheduler.propose(
      "Guidance conflict task",
      id(),
      app.host.sessionID,
    );
    const e3: Execution = {
      schema_version: 1,
      record_type: "Execution",
      ...base(),
      task_id: plan3.id,
      execution_round: nextExecutionRound(plan3),
      state: "RUNNING",
      retention_state: "HOT",
      occurrence_key: id(),
      plan_revision: plan3.revision,
      proposal_ref: plan3.proposal_ref,
      attempt_id: null,
      owner_epoch: app.store.epoch,
      waiting_request_ids: [],
      condition_results: [],
      continuation_of: null,
      pending_followup_ids: [],
      cancel_requested: false,
      started_at: now(),
      ended_at: null,
      last_activity_at: now(),
      retire_after_seconds: 172800,
      result_id: null,
      checkpoint_id: null,
      unknown_operation_ids: [],
    };
    app.store.commit([
      e3,
      revise(plan3, { execution_round_high_water: e3.execution_round! }),
    ]);
    const g = guidanceFor(app.store).master(
      app.host.sessionID,
      "owner-1",
      id(),
      plan3.id,
      e3.id,
      "Do not modify config",
    );
    const receiptID = id();
    app.store.commit([
      {
        schema_version: 1,
        record_type: "GuidanceReceipt",
        ...base(receiptID),
        execution_id: e3.id,
        guidance_id: g.id,
        call_id: id(),
        tool_call_id: "tool-call-1",
        outcome: "CONFLICT",
        explanation: "Conflicts with assignment",
        effective_requirements: "Keep config unchanged",
        conflicts_with: [],
        resolution_refs: [],
        observed_at: now(),
      },
      revise(g, { disposition: "CONFLICT", receipt_id: receiptID }),
    ]);
    guidanceFor(app.store).waitForConflict(e3.id);
    const conflictDecision = app.store
      .all<DecisionRequest>("DecisionRequest")
      .find((d) => d.execution_id === e3.id)!;
    assert.equal(conflictDecision.kind, "GUIDANCE_CONFLICT");

    // 4. UNKNOWN_EFFECT classification
    const { e: unknownExec } = interrupted(app, "file.write", "/synthetic/u1");
    const unknownView: any = await api.query(
      api.principal,
      `executions/${unknownExec.id}`,
    );
    assert.equal(unknownView.waiting_kind, "UNKNOWN_EFFECT");
  }, stream);
});

test("terminal states never resurrect, FAILED lineage is preserved, and RESULT_UNKNOWN blocks continuation until verified", async () => {
  await withApp(async (app, api, dir) => {
    // 1. Terminal states stay terminal after recover + tick
    for (const terminalState of [
      "SUCCEEDED",
      "FAILED",
      "CANCELLED",
      "EXPIRED",
    ] as const) {
      const p = app.scheduler.propose(
        `Terminal ${terminalState}`,
        id(),
        app.host.sessionID,
      );
      const e: Execution = {
        schema_version: 1,
        record_type: "Execution",
        ...base(),
        task_id: p.id,
        execution_round: nextExecutionRound(p),
        state: terminalState === "EXPIRED" ? "READY" : "RUNNING",
        retention_state: "HOT",
        occurrence_key: id(),
        plan_revision: p.revision,
        proposal_ref: p.proposal_ref,
        attempt_id: null,
        owner_epoch: app.store.epoch,
        waiting_request_ids: [],
        condition_results: [],
        continuation_of: null,
        pending_followup_ids: [],
        cancel_requested: terminalState === "CANCELLED",
        started_at: now(),
        ended_at: null,
        last_activity_at: now(),
        retire_after_seconds: 172800,
        result_id: null,
        checkpoint_id: null,
        unknown_operation_ids: [],
      };
      app.store.commit([
        e,
        revise(p, {
          execution_round_high_water: e.execution_round!,
          pending_requests: [],
        }),
      ]);
      app.scheduler.finish(e.id, terminalState, { reason: terminalState });
    }
    await app.scheduler.recover();
    app.scheduler.tick();
    await app.scheduler.idle();

    const byGoal = new Map<string, Execution>();
    for (const e of app.store.all<Execution>("Execution")) {
      const prop = app.store.read<TaskProposal>(e.proposal_ref!);
      byGoal.set(prop.goal, e);
    }
    assert.equal(byGoal.get("Terminal SUCCEEDED")!.state, "SUCCEEDED");
    assert.equal(byGoal.get("Terminal FAILED")!.state, "FAILED");
    assert.equal(byGoal.get("Terminal CANCELLED")!.state, "CANCELLED");
    assert.equal(byGoal.get("Terminal EXPIRED")!.state, "EXPIRED");

    // 2. FAILED lineage preserved on continuation
    const failedExec = byGoal.get("Terminal FAILED")!;
    app.scheduler.propose(
      "Followup after FAILED",
      id(),
      app.host.sessionID,
      { reuse: failedExec.task_id, parent: failedExec.id },
    );
    app.scheduler.tick();
    await app.scheduler.idle();
    const chain = app.store
      .all<Execution>("Execution")
      .filter((e) => e.task_id === failedExec.task_id);
    assert.equal(chain.length, 2);
    assert.equal(chain[0].state, "FAILED");
    assert.equal(chain[1].continuation_of, failedExec.id);
    const childProposal = app.store.read<TaskProposal>(chain[1].proposal_ref!);
    assert.equal(childProposal.parent_execution_id, failedExec.id);

    // 3. RESULT_UNKNOWN blocks continuation until verifyWrite settles it
    const unknownPlan = app.scheduler.propose(
      "Verify write gate",
      id(),
      app.host.sessionID,
    );
    const content = "exact-bytes";

    const unknownExec: Execution = {
      schema_version: 1,
      record_type: "Execution",
      ...base(),
      task_id: unknownPlan.id,
      execution_round: nextExecutionRound(unknownPlan),
      state: "RESULT_UNKNOWN",
      retention_state: "HOT",
      occurrence_key: id(),
      plan_revision: unknownPlan.revision,
      proposal_ref: unknownPlan.proposal_ref,
      attempt_id: null,
      owner_epoch: app.store.epoch,
      waiting_request_ids: [],
      condition_results: [],
      continuation_of: null,
      pending_followup_ids: [],
      cancel_requested: false,
      started_at: now(),
      ended_at: null,
      last_activity_at: now(),
      retire_after_seconds: 172800,
      result_id: null,
      checkpoint_id: null,
      unknown_operation_ids: [],
    };
    const targetFile = path.join(
      app.scheduler.rootFor(unknownExec),
      "verified.txt",
    );
    fs.mkdirSync(path.dirname(targetFile), { recursive: true });
    fs.writeFileSync(targetFile, content);
    const params = { path: "verified.txt", content };
    const paramsRef = app.store.put(params);
    const unknownOp: Operation = {
      schema_version: 1,
      record_type: "Operation",
      ...base(),
      scope: {
        session_id: null,
        task_id: unknownPlan.id,
        execution_id: unknownExec.id,
      },
      state: "RESULT_UNKNOWN",
      action: {
        action: "file.write",
        resource: targetFile,
        parameters_ref: paramsRef,
        parameters_hash: paramsRef.sha256,
        expected_resource_revision: null,
        intent_id: id(),
      },
      authorization_id: null,
      rule_id: null,
      rule_revision: null,
      owner_epoch: app.store.epoch,
      attempt_id: null,
      retry_of: null,
      receipt: app.store.put({ interrupted: true }),
      effect: "UNKNOWN",
      error: null,
    };
    unknownExec.unknown_operation_ids = [unknownOp.id];
    app.store.commit([
      unknownExec,
      unknownOp,
      revise(unknownPlan, {
        execution_round_high_water: unknownExec.execution_round!,
        pending_requests: [],
      }),
    ]);

    // Blocked before verifyWrite
    assert.throws(
      () =>
        app.scheduler.propose("Cannot continue yet", id(), app.host.sessionID, {
          reuse: unknownPlan.id,
          parent: unknownExec.id,
        }),
      /TASK_BUSY|UNRESOLVED_OPERATION|PARENT_NOT_RESUMABLE/,
    );
    assert.throws(
      () =>
        app.authorization.prepare(
          unknownOp.scope,
          "file.write",
          targetFile,
          params,
        ),
      /RELATED_EFFECT_UNKNOWN/,
    );

    // Verify write settles op -> APPLIED and execution -> FAILED, unblocking continuation
    const verified = app.scheduler.verifyWrite(unknownOp.id);
    assert.equal(verified.verified, true);
    assert.equal(
      app.store.get<Execution>("Execution", unknownExec.id).state,
      "FAILED",
    );
    const status = app.scheduler.continuationStatus(
      unknownPlan.id,
      unknownExec.id,
      app.host.sessionID,
    );
    assert.equal(status.allowed, true);
    assert.equal(
      ((await api.query(api.principal, `executions/${unknownExec.id}`)) as any)
        .waiting_kind,
      "NONE",
    );
  });
});

test("Execution.external_session persists, auto-passes resume_session_id on continuation, surfaces native resume handle, and keeps task_mode + World isolation", async () => {
  await withApp(async (app, api, dir) => {
    const programFile = path.join(dir, "resumable-adapter.mjs");
    const storeJournal = path.join(dir, "journal.jsonl");
    fs.writeFileSync(
      programFile,
      `
import fs from "node:fs";
const input = JSON.parse(fs.readFileSync(0, "utf8"));
let journalBlocked = false;
try {
  fs.readFileSync(${JSON.stringify(storeJournal)}, "utf8");
} catch {
  journalBlocked = true;
}
const sessionID = input.resume_session_id ? input.resume_session_id : "ext-sess-001";
const resumed = Boolean(input.resume_session_id);
process.stdout.write(JSON.stringify({
  summary: resumed ? "resumed:" + sessionID : "started:" + sessionID,
  resumed_from: input.resume_session_id ?? null,
  journal_blocked: journalBlocked,
  external_session: {
    adapter: "codex-cli",
    session_id: sessionID,
    resume_command: "codex resume " + sessionID,
    resumable: true
  }
}));
`,
    );

    const pr = app.scheduler.registerProgram(programFile, "codex-cli", {
      supports_resume: true,
      supports_task_mode_strict: true,
      supports_world_isolation: true,
    });

    // Run 1 in strict mode -> WAIT_AUTH -> approve -> SUCCEEDED with external_session
    const plan = app.scheduler.propose(
      "Initial adapter run",
      id(),
      app.host.sessionID,
      { programID: pr.id, task_mode: "strict" },
    );
    app.scheduler.tick();
    await app.scheduler.idle();

    const exec1 = app.store
      .all<Execution>("Execution")
      .find((e) => e.task_id === plan.id)!;
    assert.equal(exec1.state, "WAIT_AUTH");
    assert.equal(exec1.task_mode, "strict");

    approvePendingAuth(app);
    await app.scheduler.run(exec1.id);

    const done1 = app.store.get<Execution>("Execution", exec1.id);
    assert.equal(done1.state, "SUCCEEDED");
    assert.equal(done1.task_mode, "strict");
    assert.equal(done1.external_session?.adapter, "codex-cli");
    assert.equal(done1.external_session?.session_id, "ext-sess-001");
    assert.equal(
      done1.external_session?.resume_command,
      "codex resume ext-sess-001",
    );
    assert.equal(done1.external_session?.resumable, true);

    const detail1: any = app.scheduler.detail(done1.id);
    assert.equal(detail1.detail.journal_blocked, true);
    assert.equal(detail1.detail.resumed_from, null);
    assert.equal(detail1.external_session.session_id, "ext-sess-001");

    // Verify API DTOs surface external_session
    const apiExec1: any = await api.query(api.principal, `executions/${done1.id}`);
    assert.equal(apiExec1.external_session.resume_command, "codex resume ext-sess-001");
    const apiTask1: any = await api.query(api.principal, `tasks/${plan.id}`);
    assert.equal(apiTask1.external_session.session_id, "ext-sess-001");
    const apiBrowser1: any = await api.query(api.principal, `task-browser/${plan.id}`);
    assert.equal(apiBrowser1.external_session.session_id, "ext-sess-001");
    assert.equal(
      apiBrowser1.executions[0].external_session.resume_command,
      "codex resume ext-sess-001",
    );
    const query1: any = app.scheduler.query(app.host.sessionID, plan.id);
    assert.equal(query1.external_session.session_id, "ext-sess-001");

    // Restart Core and verify external_session & task_mode survive replay
    await app.close();
    const reopened = await App.open(dir, {
      model: fixtureModel,
      stream: fixtureStream,
    });
    try {
      const replayed1 = reopened.store.get<Execution>("Execution", done1.id);
      assert.equal(replayed1.task_mode, "strict");
      assert.equal(replayed1.external_session?.session_id, "ext-sess-001");

      // Continuation on the same task inherits strict mode AND passes resume_session_id!
      reopened.scheduler.propose(
        "Continue adapter run",
        id(),
        reopened.host.sessionID,
        { reuse: plan.id, parent: done1.id },
      );
      reopened.scheduler.tick();
      await reopened.scheduler.idle();

      const exec2 = reopened.store
        .all<Execution>("Execution")
        .filter((e) => e.task_id === plan.id)
        .at(-1)!;
      assert.notEqual(exec2.id, done1.id);
      assert.equal(exec2.continuation_of, done1.id);
      assert.equal(exec2.task_mode, "strict");
      assert.equal(exec2.state, "WAIT_AUTH"); // strict preserved across continuation!

      approvePendingAuth(reopened);
      await reopened.scheduler.run(exec2.id);

      const done2 = reopened.store.get<Execution>("Execution", exec2.id);
      assert.equal(done2.state, "SUCCEEDED");
      assert.equal(done2.task_mode, "strict");
      assert.equal(done2.external_session?.session_id, "ext-sess-001");

      const detail2: any = reopened.scheduler.detail(done2.id);
      assert.equal(detail2.detail.resumed_from, "ext-sess-001");
      assert.equal(detail2.detail.journal_blocked, true);
      assert.equal(detail2.detail.summary, "resumed:ext-sess-001");
    } finally {
      await reopened.close();
    }
  });
});

test("prompts reflect task_mode, OS World isolation, layered World admission, and waiting classification", async () => {
  assert.match(BASE_SYSTEM, /task_mode/);
  assert.match(BASE_SYSTEM, /claim_kind/);
  assert.match(BASE_SYSTEM, /world_pending/);
  assert.match(BASE_SYSTEM, /memory_undo_change/);
  assert.match(BASE_SYSTEM, /CONFLICT/);
  assert.match(BASE_SYSTEM, /waiting_kind/);
  assert.match(BASE_SYSTEM, /external_session/);

  assert.match(EXECUTOR_SYSTEM, /OS sandbox/);
  assert.match(EXECUTOR_SYSTEM, /World\/Store/);
  assert.match(EXECUTOR_SYSTEM, /INFO_REQUIRED/);
  assert.match(EXECUTOR_SYSTEM, /MASTER_DECISION/);

  await withApp(async (app) => {
    const plan = app.scheduler.propose("Prompt packet check", id(), app.host.sessionID, {
      task_mode: "strict",
    });
    const proposal = app.store.read<TaskProposal>(plan.proposal_ref);
    const e: Execution = {
      schema_version: 1,
      record_type: "Execution",
      ...base(),
      task_id: plan.id,
      execution_round: 1,
      task_mode: "strict",
      state: "RUNNING",
      retention_state: "HOT",
      occurrence_key: id(),
      plan_revision: plan.revision,
      proposal_ref: plan.proposal_ref,
      attempt_id: null,
      owner_epoch: app.store.epoch,
      waiting_request_ids: [],
      condition_results: [],
      continuation_of: null,
      pending_followup_ids: [],
      cancel_requested: false,
      started_at: now(),
      ended_at: null,
      last_activity_at: now(),
      retire_after_seconds: 172800,
      result_id: null,
      checkpoint_id: null,
      unknown_operation_ids: [],
    };
    const packet = JSON.parse(
      executionPrompt(proposal, e, [], {
        resumed: false,
        operations: [],
        decisions: [],
      }),
    );
    assert.equal(packet.task_mode, "strict");
    assert.equal(packet.isolation.world_access, false);
    assert.equal(packet.isolation.os_sandbox, true);
  });
});

test("TUI commands (/world, /undo-world UNDONE & CONFLICT) and task_mode / waiting_kind / external_session presentation", async () => {
  const sampleBatch = id();
  assert.deepEqual(parseInput("/world", "Main"), { kind: "world" });
  assert.equal(parseInput("/world", "Task").kind, "error");
  assert.equal(parseInput("/world extra", "Main").kind, "error");

  assert.deepEqual(parseInput(`/undo-world ${sampleBatch}`, "Main"), {
    kind: "undo_world",
    batchId: sampleBatch,
  });
  assert.deepEqual(
    parseInput(`/undo-world ${sampleBatch} Master retracted`, "Main"),
    {
      kind: "undo_world",
      batchId: sampleBatch,
      reason: "Master retracted",
    },
  );
  assert.equal(parseInput(`/undo-world ${sampleBatch}`, "Task").kind, "error");
  assert.equal(parseInput("/undo-world not-a-uuid", "Main").kind, "error");

  // Task presentation badges: task_mode, waiting_kind, external_session
  const exec: TaskBrowserExecution = {
    id: id(),
    execution_round: 2,
    state: "WAIT_DECISION",
    waiting_kind: "DECISION",
    task_mode: "strict",
    kind: "PROGRAM",
    retention_state: "HOT",
    created_at: "2026-12-10T00:00:00.000Z",
    created_sequence: "1",
    started_at: "2026-12-10T00:00:01.000Z",
    ended_at: null,
    invoked_at: "2026-12-10T00:00:01.000Z",
    ordering_source: "started_at",
    history_availability: "not_agent",
    external_session: {
      adapter: "codex-cli",
      session_id: "sess-42",
      resume_command: "codex resume sess-42",
      cwd: "/work",
      resumable: true,
    },
  };
  const task: TaskBrowserTask = {
    id: id(),
    title: "Strict handoff task",
    scope_id: null,
    scope_name: "默认",
    revision: "1",
    goal: "Run adapter with handoff",
    goal_truncated: false,
    state: "ACTIVE",
    executor: "PROGRAM",
    trigger: "IMMEDIATE",
    next_due_at: null,
    deadline: null,
    schedule_status: "not_scheduled",
    current_reasons: ["nonterminal_execution"],
    active_executions: [exec],
    latest_execution: exec,
    pending_request_count: 0,
    pending_occurrence_count: 0,
    pending_due_at: null,
    attention_ids: [],
    unknown_operation_ids: [],
    latest_result: null,
    initialization_error: null,
    current: true,
    latest_result_observed_at: null,
    task_mode: "strict",
  };
  const cardPlain = safeText(taskCardText(task, false, true));
  assert(cardPlain.includes("mode: strict"));
  assert(cardPlain.includes("等待决策"));
  assert(cardPlain.includes("codex-cli:sess-42"));
  assert(cardPlain.includes("codex resume sess-42"));

  const execPlain = safeText(taskExecutionText(exec, 0, 1));
  assert(execPlain.includes("mode: strict"));
  assert(execPlain.includes("等待决策"));
  assert(execPlain.includes("原生恢复"));
  assert(execPlain.includes("codex resume sess-42"));

  // Live HTTP round-trip for /world overview + /undo-world (UNDONE & CONFLICT)
  await withApp(async (app) => {
    const server = await serveCore(app, 0, undefined, { pump: false });
    const client = new CoreClient(server.endpoint);
    try {
      const scope = {
        session_id: app.host.sessionID,
        task_id: null,
        execution_id: null,
      };
      const ev1 = masterTextEvent(app, "我不喝咖啡");
      const batch1 = id();
      const autoRes = app.world!.propose(
        {
          version: 1,
          batch_id: batch1,
          changes: [
            {
              intent: "ASSERT",
              subject: "role:master",
              predicate: "entity.note",
              topic: "other",
              value: "不喝咖啡",
              claim_kind: "DIRECT_STATEMENT",
              source_event_ids: [ev1.event_id],
            },
          ],
        },
        scope,
      );
      assert.equal(autoRes.status, "COMMITTED");

      const ev2 = masterTextEvent(app, "张三说合同已经签完了");
      const batchPending = id();
      const pendRes = app.world!.propose(
        {
          version: 1,
          batch_id: batchPending,
          changes: [
            {
              intent: "ASSERT",
              subject: "role:master",
              predicate: "entity.note",
              topic: "working_notes",
              value: "张三说合同已签署",
              claim_kind: "THIRD_PARTY_REPORT",
              source_event_ids: [ev2.event_id],
            },
          ],
        },
        scope,
      );
      assert.equal(pendRes.status, "PENDING");

      const batchesPage = await client.query<{ items: any[] }>(
        "world/batches?limit=10",
      );
      const pendingPage = await client.query<{ items: any[] }>(
        "world/pending?limit=10",
      );
      const overview = formatWorldOverview(batchesPage.items, pendingPage.items);
      assert(overview.includes(batch1));
      assert(overview.includes(batchPending));
      assert(overview.includes("/undo-world"));

      // Undo batch1 -> UNDONE
      const undoReq1 = id();
      await client.command(`world/batches/${batch1}/undo`, {
        request_id: undoReq1,
        reason: "Master undo via TUI",
      });
      const status1 = await client.query<{ result?: any }>(
        `requests/${undoReq1}`,
      );
      const undoneText = formatWorldUndoOutcome(batch1, status1.result);
      assert(undoneText.includes("World 批次已撤销"));
      assert(undoneText.includes(batch1));

      // Create A -> B -> C and attempt stale undo of A -> B -> CONFLICT
      const evA = masterTextEvent(app, "我现在住在北京");
      const batchA = id();
      const resA = app.world!.propose(
        {
          version: 1,
          batch_id: batchA,
          changes: [
            {
              intent: "ASSERT",
              subject: "role:master",
              predicate: "entity.note",
              topic: "identity",
              value: "北京",
              claim_kind: "DIRECT_STATEMENT",
              source_event_ids: [evA.event_id],
            },
          ],
        },
        scope,
      );
      assert.equal(resA.status, "COMMITTED");
      const factA = (resA.result as { result_ids: string[] }).result_ids[0];

      const evB = masterTextEvent(app, "改一下，我搬到上海了");
      const batchAB = id();
      const resAB = app.world!.propose(
        {
          version: 1,
          batch_id: batchAB,
          changes: [
            {
              intent: "CORRECT",
              subject: "role:master",
              predicate: "entity.note",
              topic: "identity",
              target_fact_id: factA,
              value: "上海",
              claim_kind: "EXPLICIT_CORRECTION",
              source_event_ids: [evB.event_id],
            },
          ],
        },
        scope,
      );
      assert.equal(resAB.status, "COMMITTED");
      const factB = (resAB.result as { result_ids: string[] }).result_ids.find(
        (x: string) => x !== factA,
      )!;

      const evC = masterTextEvent(app, "又搬到深圳了");
      const batchBC = id();
      const resBC = app.world!.propose(
        {
          version: 1,
          batch_id: batchBC,
          changes: [
            {
              intent: "CORRECT",
              subject: "role:master",
              predicate: "entity.note",
              topic: "identity",
              target_fact_id: factB,
              value: "深圳",
              claim_kind: "EXPLICIT_CORRECTION",
              source_event_ids: [evC.event_id],
            },
          ],
        },
        scope,
      );
      assert.equal(resBC.status, "COMMITTED");

      const undoReqConflict = id();
      await client.command(`world/batches/${batchAB}/undo`, {
        request_id: undoReqConflict,
        reason: "Stale undo",
      });
      const statusConflict = await client.query<{ result?: any }>(
        `requests/${undoReqConflict}`,
      );
      const conflictText = formatWorldUndoOutcome(
        batchAB,
        statusConflict.result,
      );
      assert(conflictText.includes("World 撤销冲突"));
      assert(conflictText.includes("深圳"));
    } finally {
      await server.close();
    }
  });
});
