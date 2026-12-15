import { applyRfc, isRfcAction } from "./rfc-execution.ts";
import { TaskEvidence } from "./task-evidence.ts";
import { criterionResults } from "./task-verification.ts";
import { taskFeedback } from "./task-feedback.ts";
import { isDeepStrictEqual } from "node:util";
import { previewsFor } from "./preview.ts";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import { guidanceFor } from "./guidance.ts";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { checkpoint, saveContext } from "./context.ts";
import type {
  AuthorizationRequest,
  Checkpoint,
  Context,
  DecisionRequest,
  Dispatch,
  Execution,
  Feedback,
  ModelCall,
  Operation,
  ProgramRegistration,
  TaskPlan,
  TaskProposal,
  TaskResult,
} from "./contracts.ts";
import { scopeOf, stableID, terminal } from "./execution-utils.ts";
import { Agent, type AgentMessage, type StreamFn } from "./model.ts";
import type { SchedulerContext } from "./scheduler-context.ts";
import { base, hash, id, now, revise, type Stored } from "./store.ts";
import { sameConditions, scopeConditionID } from "./task-conditions.ts";
import {
  assertProgramAdapterCapabilities,
  effectiveTaskMode,
} from "./task-mode.ts";
import {
  EXECUTOR_SYSTEM,
  executionPrompt,
  taskOperation,
} from "./task-prompt.ts";
import { durableStream } from "./transport.ts";
import { executionEffects } from "./scopes.ts";

type ExecutionRunnerContext = Pick<
  SchedulerContext,
  | "applyShell"
  | "applyWrite"
  | "auth"
  | "closed"
  | "conditions"
  | "execute"
  | "feedback"
  | "finish"
  | "model"
  | "processNotice"
  | "program"
  | "promptMaterials"
  | "proposalFor"
  | "rootFor"
  | "running"
  | "rfcTransport"
  | "scopes"
  | "setState"
  | "settleUnknownExecution"
  | "store"
  | "stream"
  | "tools"
>;

export function setState(
  this: ExecutionRunnerContext,
  eid: string,
  state: Execution["state"],
  patch: Partial<Execution> = {},
  unknown?: { summary: string; detail: Feedback["detail_ref"] },
) {
  const e = this.store.get<Execution>("Execution", eid);
  const effects =
    state === "RESULT_UNKNOWN" ? executionEffects(this.store, eid) : undefined;
  const unknownIDs = effects?.pending.map((op) => op.id);
  // A legacy waiting record may have no transition to RESULT_UNKNOWN.
  // Hold it in place until ordinary readiness/resumption acquires the worker.
  if (
    effects &&
    ![
      "RUNNING",
      "DISPATCHING",
      "WAIT_AUTH",
      "CANCEL_REQUESTED",
      "RESULT_UNKNOWN",
    ].includes(e.state)
  ) {
    if (terminal(e)) return;
    state = e.state;
  }
  const changes = {
    ...patch,
    ...(unknownIDs ? { unknown_operation_ids: unknownIDs } : {}),
    state,
    owner_epoch: this.store.epoch,
  };
  const updated =
    effects && isDeepStrictEqual(e, { ...e, ...changes })
      ? e
      : revise(e, changes);
  const notification = effects?.blocked
    ? taskFeedback(
        this.store,
        updated,
        "UNKNOWN",
        unknown?.summary ??
          (effects.pending.length
            ? "Execution effects are unknown; verify before continuing, never replay automatically"
            : "Process stop unconfirmed; inspect the process group before continuing"),
        unknown?.detail ??
          this.store.put({
            execution_id: eid,
            operation_ids: updated.unknown_operation_ids,
          }),
      )
    : undefined;
  if (updated !== e || notification?.fresh)
    this.store.commit([
      ...(updated === e ? [] : [updated]),
      ...(notification?.fresh ? [notification.record] : []),
    ]);
  for (const op of effects?.processes ?? [])
    if (!op.process || op.process.state === "UNCONFIRMED")
      this.processNotice(op);
}

export async function run(this: ExecutionRunnerContext, eid: string) {
  if (
    this.running.has(eid) ||
    this.closed ||
    this.running.size >= Number(process.env.SECRETARY_MAX_WORKERS ?? 2)
  )
    return;
  const current = this.store.get<Execution>("Execution", eid);
  if (
    !["READY", "WAIT_AUTH"].includes(current.state) ||
    this.store.get<TaskPlan>("TaskPlan", current.task_id).state !== "ACTIVE"
  )
    return;
  const effects = executionEffects(this.store, eid);
  if (effects.blocked) {
    // READY has no direct transition to RESULT_UNKNOWN. Acquire only the
    // scheduler slot. No Dispatch, attempt, model request or effect is issued.
    if (current.state === "READY") this.setState(eid, "DISPATCHING");
    this.setState(eid, "RESULT_UNKNOWN");
    return;
  }
  if (
    current.state === "WAIT_AUTH" &&
    effects.operations.some((o) => o.state === "WAIT_AUTH")
  )
    return;
  // Final Scope recheck before dispatch. The decision and its recorded basis
  // come from the same prerequisite gate ready() uses, so a denial between
  // readiness and dispatch still prevents effects and a stable denial does not
  // flip state on every scheduler pass.
  const conditions = this.conditions(current);
  const gate = conditions.find((c) => c.condition_id === scopeConditionID(eid));
  if (gate && gate.status !== "MET") {
    if (
      current.state !== "WAIT_PRECONDITION" ||
      !sameConditions(current.condition_results, conditions)
    )
      this.setState(eid, "WAIT_PRECONDITION", {
        condition_results: conditions,
      });
    return;
  }
  this.setState(eid, "DISPATCHING", {
    started_at: current.started_at ?? now(),
  });
  const entry: {
    agent?: Agent;
    child?: ChildProcess;
    promise: Promise<void>;
  } = { promise: Promise.resolve() };
  this.running.set(eid, entry);
  entry.promise = this.execute(
    eid,
    entry,
    current.state === "WAIT_AUTH" || current.waiting_request_ids.length > 0,
  )
    .catch((error) => {
      const e = this.store.get<Execution>("Execution", eid);
      if (!this.store.writable) throw error;
      if (terminal(e)) return;
      const effects = executionEffects(this.store, eid);
      if (effects.blocked) {
        // A shell's live writer alone can settle it. A failed checkpoint
        // stays DISPATCHED until the existing startup recovery takes over.
        for (const op of effects.pending)
          if (op.state === "DISPATCHED" && op.action.action !== "shell.run")
            this.auth.finish(op.id, { error: String(error) }, "UNKNOWN");
        this.setState(
          eid,
          "RESULT_UNKNOWN",
          {},
          {
            summary: "Effect could not be confirmed",
            detail: this.store.put({
              operation_ids: effects.pending.map((o) => o.id),
              error: effects.pending.some(
                (o) => o.action.action === "shell.run",
              )
                ? "SHELL_RESULT_UNCONFIRMED"
                : String(error),
            }),
          },
        );
      } else if (!["WAIT_DECISION", "RESULT_UNKNOWN"].includes(e.state))
        this.finish(eid, "FAILED", { error: String(error) });
    })
    .finally(() => {
      guidanceFor(this.store).unregister(eid);
      this.running.delete(eid);
      if (this.store.writable) this.settleUnknownExecution(eid);
    });
  await entry.promise;
}

export async function execute(
  this: ExecutionRunnerContext,
  eid: string,
  entry: { agent?: Agent; child?: ChildProcess },
  resumeAuth = false,
) {
  let e = this.store.get<Execution>("Execution", eid);
  const baseline = this.store.get<TaskPlan>("TaskPlan", e.task_id);
  const effective = this.proposalFor(e);
  const p = {
    ...baseline,
    executor: effective.executor,
    safety_rule_id: effective.safety_rule_id,
  };
  if (e.state !== "DISPATCHING" || p.state !== "ACTIVE") return;
  const { operations: ops, blocked } = executionEffects(this.store, eid);
  if (blocked) {
    this.setState(eid, "RESULT_UNKNOWN");
    return;
  }
  if (resumeAuth) {
    if (ops.some((o) => o.state === "WAIT_AUTH")) return;
    if (
      ops.some(
        (o) => o.state === "CANCELLED" && !guidanceFor(this.store).isRetired(o),
      )
    ) {
      this.finish(eid, "FAILED", {
        reason: "Authorization rejected/revoked",
        failure_code: "CANCELLED_OPERATION_ON_RESUME",
        cancelled_operation_ids: ops
          .filter(
            (o) =>
              o.state === "CANCELLED" && !guidanceFor(this.store).isRetired(o),
          )
          .map((o) => o.id),
      });
      return;
    }
    // Recheck after each asynchronous approval application, before even a
    // guidance-deferred result can let the next grant proceed.
    const pauseResume = () => {
      const updated = this.store.get<Execution>("Execution", eid);
      if (["RESULT_UNKNOWN", "WAIT_AUTH"].includes(updated.state)) return true;
      if (executionEffects(this.store, eid).blocked) {
        this.setState(eid, "RESULT_UNKNOWN");
        return true;
      }
      if (updated.cancel_requested) {
        this.finish(eid, "CANCELLED", {
          reason: "Cancelled during approval resume",
        });
        return true;
      }
      return false;
    };
    for (const o of ops.filter(
      (o) => o.state === "AUTHORIZED" && o.action.action === "file.write",
    )) {
      guidanceFor(this.store).retire(eid);
      if (this.store.get<Operation>("Operation", o.id).state !== "AUTHORIZED")
        continue;
      await this.applyWrite(o);
      if (pauseResume()) return;
    }
    for (const o of ops.filter(
      (o) => o.state === "AUTHORIZED" && o.action.action === "shell.run",
    )) {
      guidanceFor(this.store).retire(eid);
      if (this.store.get<Operation>("Operation", o.id).state !== "AUTHORIZED")
        continue;
      await this.applyShell(o, entry);
      if (pauseResume()) return;
    }
    for (const op of ops.filter(
      (o) => o.state === "AUTHORIZED" && isRfcAction(o.action.action),
    )) {
      await applyRfc(this, op);
      const updated = this.store.get<Execution>("Execution", eid);
      if (updated.state === "RESULT_UNKNOWN" || updated.state === "WAIT_AUTH")
        return;
      if (updated.cancel_requested) {
        this.finish(eid, "CANCELLED", {
          reason: "Cancelled during RFC request",
        });
        return;
      }
    }
    this.setState(eid, "READY", { waiting_request_ids: [] });
    e = this.store.get<Execution>("Execution", eid);
  }
  if (e.cancel_requested) {
    this.finish(eid, "CANCELLED", { reason: "Cancelled before dispatch" });
    return;
  }
  const attempt = id();
  const mode = effectiveTaskMode(
    this.store.get<TaskPlan>("TaskPlan", e.task_id),
    e,
  );
  const dispatch: Dispatch = {
    schema_version: 1,
    record_type: "Dispatch",
    ...base(),
    task_id: p.id,
    execution_id: e.id,
    attempt_id: attempt,
    owner_epoch: this.store.epoch,
    plan_revision: p.revision,
    executor: p.executor,
    workspace: this.rootFor(e),
    resume_checkpoint_id: e.checkpoint_id,
    operation_ids: [],
    issued_at: now(),
    task_mode: mode.task_mode,
    task_mode_source: mode.task_mode_source,
    task_mode_revision: mode.task_mode_revision,
    task_mode_updated_at: mode.task_mode_updated_at,
    task_mode_updated_by: mode.task_mode_updated_by,
  };
  if (p.executor.kind === "PROGRAM") {
    const pr = this.store.get<ProgramRegistration>(
      "ProgramRegistration",
      p.executor.program_id!,
    );
    assertProgramAdapterCapabilities(pr, mode.task_mode);
    if (
      pr.state !== "ENABLED" ||
      pr.revision !== p.executor.program_revision ||
      hash(fs.readFileSync(pr.entrypoint)) !== pr.code_digest
    )
      throw Error("PROGRAM_CHANGED");
    if (
      !new Ajv2020().validate(
        this.store.read<object>(pr.parameters_schema),
        p.executor.parameters,
      )
    )
      throw Error("INVALID_PROGRAM_PARAMETERS");
    const op = this.auth.prepare(
      scopeOf(e),
      "program.run",
      pr.id,
      {
        program_id: pr.id,
        revision: pr.revision,
        code_digest: pr.code_digest,
        entrypoint: pr.entrypoint,
        capability: pr.description,
        parameters: p.executor.parameters,
        workspace: dispatch.workspace,
      },
      stableID(eid + ":program"),
    );
    if (op.state === "WAIT_AUTH") {
      this.setState(eid, "WAIT_AUTH", {
        waiting_request_ids: [op.authorization_id!],
      });
      return;
    }
    if (op.state !== "AUTHORIZED") throw Error("PROGRAM_NOT_DISPATCHABLE");
    try {
      this.auth.dispatch(op.id, [
        dispatch,
        revise(e, {
          state: "DISPATCHING",
          attempt_id: attempt,
          started_at: e.started_at ?? now(),
        }),
      ]);
    } catch (error) {
      if (error instanceof Error && error.message === "TASK_MODE_CHANGED") {
        const updated = this.store.get<Operation>("Operation", op.id);
        this.setState(eid, "WAIT_AUTH", {
          waiting_request_ids: updated.authorization_id
            ? [updated.authorization_id]
            : [],
        });
        return;
      }
      throw error;
    }
    this.setState(eid, "RUNNING");
    await this.program(eid, pr, p.executor.parameters, op.id, entry);
    return;
  }
  this.store.commit([
    dispatch,
    revise(e, {
      state: "DISPATCHING",
      attempt_id: attempt,
      started_at: e.started_at ?? now(),
    }),
  ]);
  this.setState(eid, "RUNNING");
  const saved = e.checkpoint_id
    ? this.store.get<Checkpoint>("Checkpoint", e.checkpoint_id)
    : null;
  if (
    saved &&
    (saved.adapter_version !== "pi-0.87.0" ||
      saved.provider_profile !== this.model.id)
  )
    throw Error("INCOMPATIBLE_CONTEXT");
  const recoveryCall = e.recovery_call_id
    ? this.store.get<ModelCall>("ModelCall", e.recovery_call_id)
    : null;
  const recoveryRequest = recoveryCall
    ? this.store.read<Parameters<StreamFn>[1]>(recoveryCall.request)
    : null;
  const messages = recoveryRequest
    ? (recoveryRequest.messages as AgentMessage[])
    : saved?.raw_context
      ? this.store.read<AgentMessage[]>(saved.raw_context)
      : [];
  let display: { call: ModelCall; response: AssistantMessage } | undefined;
  // Pi may rebuild the initial tool declaration. Resume the exact saved
  // request once, then let ordinary continuations use the current transcript.
  let frozen = recoveryRequest;
  const taskStream = durableStream(
    this.store,
    this.stream,
    scopeOf(e),
    eid,
    "TASK",
    {
      attemptID: attempt,
      observe: (update) =>
        previewsFor(this.store).update(
          update.type === "start"
            ? {
                ...update,
                session: this.store.read<TaskProposal>(p.proposal_ref)
                  .session_id,
              }
            : update,
        ),
      onSaved: (call, response) => {
        display = { call, response };
      },
      resumeCallID: recoveryCall?.id,
      guidanceCutoff: () => guidanceFor(this.store).requestCutoff(eid),
      checkGuidance: (context, cutoff) =>
        guidanceFor(this.store).checkRequest(eid, context, cutoff),
      onPrepared: (call) => {
        guidanceFor(this.store).prepared(eid, call);
        const current = this.store.get<Execution>("Execution", eid);
        if (current.recovery_call_id) {
          const { recovery_call_id: _, ...cleared } = current;
          this.store.commit([revise(cleared, {})]);
        }
      },
    },
  );
  const agent = new Agent({
    initialState: {
      model: this.model,
      systemPrompt: EXECUTOR_SYSTEM,
      messages,
      tools: this.tools(this.store.get<Execution>("Execution", eid)),
    },
    streamFn: async (...args) => {
      display = undefined;
      try {
        if (frozen) {
          args[1] = frozen;
          frozen = null;
        }
        return await taskStream(...args);
      } catch (error) {
        display = undefined;
        throw error;
      }
    },
    steeringMode: "all",
    toolExecution: "sequential",
  });
  agent.finishTurn = () => {
    const current = this.store.get<Execution>("Execution", eid);
    if (current.state !== "RUNNING") return { action: "end" };
    if (executionEffects(this.store, eid).blocked) {
      this.setState(eid, "RESULT_UNKNOWN");
      return { action: "end" };
    }
    guidanceFor(this.store).nextTurn(eid);
  };
  guidanceFor(this.store).register(eid, agent, attempt, !!recoveryRequest);
  entry.agent = agent;
  agent.subscribe((event) => {
    if (event.type === "message_end") {
      const cp = checkpoint(this.store, agent, e.task_id, eid);
      guidanceFor(this.store).checkpoint(eid, cp, agent.state.messages);
      const current = this.store.get<Execution>("Execution", eid);
      const log = this.store.event(
        "agent.message",
        event.message,
        scopeOf(e),
        "EXECUTOR",
      );
      if (event.message.role === "assistant") {
        if (
          display &&
          this.store.get<Context>("Context", display.call.context_id)
            .purpose === "TASK" &&
          display.call.scope.execution_id === eid &&
          display.call.scope.task_id === e.task_id &&
          isDeepStrictEqual(event.message, display.response)
        ) {
          log.causation_id = display.call.id;
          log.related_object_ids = [display.call.id];
        }
        display = undefined;
      }
      this.store.commit([revise(current, { checkpoint_id: cp.id })], [log]);
    }
  });
  agent.prepareRequest = () => {
    saveContext(
      this.store,
      agent.state.messages,
      scopeOf(e),
      "TASK",
      this.model.id,
      eid,
      this.model.contextWindow,
    );
  };
  const proposal = this.proposalFor(e);
  let packet = executionPrompt(
    proposal,
    { ...e, ...mode },
    this.promptMaterials(proposal),
    {
      resumed: !!saved,
      operations: this.store
        .indexed<Operation>("Operation", "scope.execution_id", [eid])
        .filter((o) => o.scope.execution_id === eid)
        .map((o) => taskOperation(this.store, o)),
      decisions: this.store
        .indexed<DecisionRequest>("DecisionRequest", "execution_id", [eid])
        .filter((d) => d.execution_id === eid && d.state === "ANSWERED"),
    },
    this.scopes.packet(e, this.rootFor(e)),
  );
  if (!recoveryRequest)
    packet = guidanceFor(this.store).initialPacket(eid, packet);
  this.store.commit(
    [],
    [
      this.store.event(
        "agent.dispatch_prompt",
        { protocol: "secretary.agent-task.v1", prompt: packet },
        scopeOf(e),
      ),
    ],
  );
  try {
    if (recoveryRequest) await agent.continue();
    else await agent.prompt(packet);
  } finally {
    display = undefined;
  }
  e = this.store.get<Execution>("Execution", eid);
  if (["WAIT_AUTH", "WAIT_DECISION", "RESULT_UNKNOWN"].includes(e.state))
    return;
  if (e.cancel_requested) {
    this.finish(eid, "CANCELLED", { messages: agent.state.messages });
    return;
  }
  if (!terminal(e))
    this.finish(eid, "FAILED", {
      messages: agent.state.messages,
      error: agent.state.errorMessage ?? "MISSING_STRUCTURED_RESULT",
    });
}

export function finish(
  this: ExecutionRunnerContext,
  eid: string,
  state: "SUCCEEDED" | "FAILED" | "CANCELLED" | "EXPIRED",
  detail: unknown,
  cancelRequested = false,
) {
  const e = this.store.get<Execution>("Execution", eid);
  if (terminal(e)) return;
  const cancellation = cancelRequested ? { cancel_requested: true } : {};
  if (executionEffects(this.store, eid).blocked) {
    this.setState(eid, "RESULT_UNKNOWN", cancellation);
    return;
  }
  const guidance = guidanceFor(this.store);
  let receiptChanges: Stored[] = [];
  if (state === "SUCCEEDED" && guidance.list(eid).length) {
    receiptChanges = guidance.receipts(eid);
    const gate = guidance.gate(eid, "success", receiptChanges);
    if (gate === "PENDING") throw Error("GUIDANCE_PENDING");
    if (gate === "CONFLICT") {
      guidance.commitReceipts(eid, receiptChanges);
      return;
    }
    if (gate === "FAIL") {
      state = "FAILED";
      detail = {
        failure_code: "GUIDANCE_NOT_PROCESSED",
        attempted_result: detail,
      };
    }
  }
  const settlement = guidance.settlement(eid, state, receiptChanges);
  // A receipt's Guidance update is folded into the same revision as settlement.
  receiptChanges = receiptChanges.filter((r) => r.record_type !== "Guidance");
  // Preserve existing result-detail identities used by failure classification.
  // Guidance is additional evidence, not a rewrite of the primary failure cause.
  const guidanceEvidence = settlement.length
    ? this.store.put({ guidance: guidance.summary(eid, settlement) })
    : null;
  const ref = this.store.put(detail);
  const proposal = this.proposalFor(e);
  const agentDetail = proposal.executor.kind === "AGENT" ? detail : undefined;
  const writes = new TaskEvidence(this.store, e);
  const structured = (
    agentDetail as {
      structured_result?: { summary: string; limitations: string[] };
    }
  )?.structured_result;
  const r: TaskResult = {
    schema_version: 1,
    record_type: "TaskResult",
    scope_id: e.scope_id ?? null,
    ...base(),
    task_id: e.task_id,
    execution_id: eid,
    outcome: state,
    summary: structured?.summary ?? `${state}: task ${e.task_id}`,
    limitations: [
      ...(structured?.limitations ?? []),
      "Model output is not independent verification",
    ],
    evidence: [ref, ...(guidanceEvidence ? [guidanceEvidence] : [])],
    artifacts: (
      (
        agentDetail as {
          artifacts?: {
            path: string;
            description?: string;
            content: TaskResult["evidence"][number];
          }[];
        }
      )?.artifacts ?? []
    ).map((a) => ({
      artifact_id: id(),
      name: path.basename(a.path),
      content: a.content,
      workspace_path: a.path,
      ...(a.description !== undefined ? { description: a.description } : {}),
      producing_operation_id: writes.producer(a.path, a.content),
    })),
    detail_ref: ref,
    needs_action: state !== "SUCCEEDED",
    verified_by: "NOT_VERIFIED",
    observed_at: now(),
  };
  const proposalRef =
    e.proposal_ref ??
    this.store.taskPlanAt(e.task_id, e.plan_revision).proposal_ref;
  r.criterion_results = criterionResults(
    new TaskEvidence(this.store, e),
    proposal,
    proposalRef.sha256,
    r,
  );
  const changes: Stored[] = [
    ...receiptChanges,
    ...settlement,
    ...this.store
      .indexed<DecisionRequest>("DecisionRequest", "execution_id", [eid])
      .filter((d) => d.execution_id === eid && d.state === "OPEN")
      .map((d) => revise(d, { state: "OBSOLETE" })),
    r,
    revise(e, {
      ...cancellation,
      state,
      result_id: r.id,
      ended_at: now(),
      last_activity_at: now(),
      waiting_request_ids: [],
    }),
  ];
  // Close unused Task approvals in the same transaction as cancellation.
  // Keep the original RFC cleanup on other terminal outcomes as well.
  for (const op of this.store.indexed<Operation>(
    "Operation",
    "scope.execution_id",
    [eid],
  )) {
    const cancelledTaskEffect =
      state === "CANCELLED" &&
      ["file.write", "shell.run", "program.run"].includes(op.action.action);
    if (
      (!isRfcAction(op.action.action) && !cancelledTaskEffect) ||
      op.scope.task_id !== e.task_id ||
      op.effect !== "NOT_STARTED" ||
      op.process ||
      !(
        ["WAIT_AUTH", "AUTHORIZED"].includes(op.state) ||
        (state === "CANCELLED" && op.state === "CANCELLED")
      )
    )
      continue;
    // Superseded guidance can leave an approved, never-used grant behind.
    // Preserve the supersession proof and close only its grant.
    if (op.state !== "CANCELLED")
      changes.push(
        revise(op, { state: "CANCELLED", error: "EXECUTION_ENDED" }),
      );
    if (!op.authorization_id) continue;
    const grant = this.store.get<AuthorizationRequest>(
      "AuthorizationRequest",
      op.authorization_id,
    );
    if (
      grant.operation_id === op.id &&
      isDeepStrictEqual(grant.scope, op.scope) &&
      (grant.state === "APPROVED" || grant.state === "PENDING")
    )
      changes.push(
        revise(grant, {
          state:
            grant.expires_at && grant.expires_at <= now()
              ? "EXPIRED"
              : "REVOKED",
        }),
      );
  }
  if (e.continuation_of) {
    const parent = this.store.get<Execution>("Execution", e.continuation_of);
    changes.push(
      revise(parent, {
        pending_followup_ids: parent.pending_followup_ids.filter(
          (v) => v !== eid,
        ),
        last_activity_at: now(),
      }),
    );
  }
  const notification = taskFeedback(
    this.store,
    e,
    "RESULT",
    r.summary,
    ref,
    r.id,
  );
  if (notification.fresh) changes.push(notification.record);
  this.store.commit(changes, [
    this.store.event("execution.finished", r, scopeOf(e)),
  ]);
  this.feedback(eid, "RESULT", r.summary, ref, r.id);
}

export function feedback(
  this: ExecutionRunnerContext,
  eid: string,
  kind: Feedback["kind"],
  summary: string,
  ref: Feedback["detail_ref"],
  resultID: string | null = null,
  decisionID: string | null = null,
) {
  const e = this.store.get<Execution>("Execution", eid);
  const f = taskFeedback(
    this.store,
    e,
    kind,
    summary,
    ref,
    resultID,
    decisionID,
  );
  if (f.fresh) this.store.commit([f.record]);
  return f.record;
}
