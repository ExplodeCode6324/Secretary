import type { ModelCallAbandonCommand } from "./api/contracts.ts";
import type {
  CompactionJob,
  Context,
  Execution,
  MainPromptSnapshot,
  MemoryExtractionJob,
  ModelCall,
  Operation,
  Session,
  SettingsApplication,
  TaskPlan,
  TaskProposal,
} from "./contracts.ts";
import { stableID } from "./execution-utils.ts";
import { PROCESS_INTERRUPTED } from "./model-retry.ts";
import type { StreamFn } from "./model.ts";
import { hash, now, revise, type Store } from "./store.ts";

export type ModelCallAbandon = Omit<ModelCallAbandonCommand, "request_id">;
export const unknownOutcome = (callID: string) =>
  "BUDGET_MODEL_RECOVERY_OUTCOME_UNKNOWN:" + callID;

export function unknownCall(store: Store, call: ModelCall) {
  if (call.state === "IN_FLIGHT") {
    const epoch = store.inFlightEpoch(call.id);
    return !!epoch && epoch < store.epoch;
  }
  return (
    (call.state === "INTERRUPTED" || call.state === "FAILED") &&
    (call.error?.startsWith(unknownOutcome(call.id)) ||
      (call.failure_kind === "TRANSIENT" &&
        !call.retry_at &&
        call.transport_attempt < 3))
  );
}

// The operation is indexed by the call, not the client request. A fresh
// request ID cannot abandon it twice. Never clear or rewrite the failure.
export const abandonmentID = (callID: string) =>
  stableID("abandon-model-call:" + callID);

export function abandonment(store: Store, call: ModelCall) {
  const op = store.find<Operation>("Operation", abandonmentID(call.id));
  if (!op) return null;
  const receipt =
    op.receipt &&
    store.read<
      Pick<
        ModelCallAbandonCommand,
        "action" | "call_id" | "acknowledge_unresolved_debit" | "request_sha256"
      > & {
        operation_id: string;
        call_revision: number;
      }
    >(op.receipt);
  if (
    op.state !== "SUCCEEDED" ||
    op.action.action !== "memory.maintenance.control" ||
    op.action.resource !== call.id ||
    receipt?.operation_id !== op.id ||
    receipt.action !== "abandon_model_call" ||
    receipt.acknowledge_unresolved_debit !== true ||
    receipt.call_id !== call.id ||
    receipt.call_revision !== call.revision ||
    receipt.request_sha256 !== call.request.sha256
  )
    throw Error("MODEL_ABANDONMENT_CONFLICT");
  return op.id;
}

export function unresolvedCall(store: Store, call: ModelCall) {
  return unknownCall(store, call) && !abandonment(store, call);
}

export function transcript(context: Parameters<StreamFn>[1]) {
  return {
    ...context,
    messages: context.messages.map(({ timestamp, ...message }) => message),
  };
}

export function requestLogicalKey(
  slot: string,
  body: string,
  budget: NonNullable<Context["request_budget"]>,
) {
  return hash(
    JSON.stringify({
      slot,
      body,
      policy: budget.policy_id,
      maxTokens: budget.effective_output_tokens,
    }),
  );
}

// Require a stopped business owner. The decision never schedules work,
// changes a generation, closes a Task effect or authorizes replay of a slot.
function stopped(
  store: Store,
  sessionID: string,
  ctx: Context,
  call: ModelCall,
) {
  const role = ctx.request_budget?.role;
  if (ctx.purpose === "TASK" && role === "task") {
    const execution = store.get<Execution>("Execution", ctx.loop_id);
    const plan = store.get<TaskPlan>("TaskPlan", execution.task_id);
    return (
      call.scope.session_id === null &&
      call.scope.execution_id === execution.id &&
      call.scope.task_id === execution.task_id &&
      store.read<TaskProposal>(plan.proposal_ref).session_id === sessionID &&
      ["FAILED", "CANCELLED", "EXPIRED"].includes(execution.state)
    );
  }
  if (
    call.scope.session_id !== sessionID ||
    call.scope.execution_id ||
    call.scope.task_id
  )
    return false;
  if (ctx.purpose === "MAIN" && role === "main") {
    const session = store.get<Session>("Session", sessionID);
    const snapshot = store.get<MainPromptSnapshot>(
      "MainPromptSnapshot",
      ctx.loop_id,
    );
    return (
      session.state === "RECOVERY_BLOCKED" &&
      session.active_loop_id === ctx.loop_id &&
      snapshot.session_id === sessionID &&
      snapshot.memory_layout_version === 2
    );
  }
  if (ctx.purpose !== "COMPACTION") return false;
  if (role === "summary") {
    const job = store.find<CompactionJob>("CompactionJob", ctx.loop_id);
    if (job)
      return (
        job.session_id === sessionID &&
        job.state === "FAILED" &&
        !job.next_attempt_at
      );
    const application = store.find<SettingsApplication>(
      "SettingsApplication",
      ctx.loop_id,
    );
    return (
      application?.session_id === sessionID && application.state === "FAILED"
    );
  }
  return (
    role === "extraction" &&
    store.select<MemoryExtractionJob>(
      "MemoryExtractionJob",
      (job) =>
        job.call_id === call.id &&
        job.session_id === sessionID &&
        job.state === "FAILED" &&
        !job.next_attempt_at,
      1,
    ).length > 0
  );
}

export function prepareAbandonment(
  store: Store,
  sessionID: string,
  command: ModelCallAbandon,
) {
  const call = store.get<ModelCall>("ModelCall", command.call_id);
  const ctx = store.get<Context>("Context", call.context_id);
  const budget = ctx.request_budget;
  if (
    command.session_id !== sessionID ||
    ctx.loop_id !== command.loop_id ||
    ctx.call_id !== call.id ||
    ctx.session_id !== call.scope.session_id ||
    ctx.execution_id !== call.scope.execution_id ||
    ctx.purpose === "ALIGNMENT" ||
    ctx.capture_kind !== "MODEL_REQUEST" ||
    !budget?.generation_policy ||
    !call.logical_key ||
    !call.request_slot_id ||
    !call.started_at ||
    call.retry_at ||
    call.revision !== command.expected_call_revision ||
    call.request.sha256 !== command.request_sha256 ||
    !unresolvedCall(store, call) ||
    !stopped(store, sessionID, ctx, call)
  )
    throw Error("MODEL_CALL_CONFLICT");
  const request = store.read<Parameters<StreamFn>[1]>(call.request);
  const attempts = store.modelCallsFor(call.logical_key);
  if (
    requestLogicalKey(
      call.request_slot_id,
      hash(JSON.stringify(transcript(request))),
      budget,
    ) !== call.logical_key ||
    JSON.stringify(request.messages) !==
      JSON.stringify(store.read(ctx.raw_context)) ||
    attempts.length !== call.transport_attempt ||
    attempts.at(-1)?.id !== call.id ||
    attempts.some(
      (a, i) =>
        a.transport_attempt !== i + 1 ||
        a.request_slot_id !== call.request_slot_id ||
        a.request.sha256 !== command.request_sha256 ||
        (a.id !== call.id && (a.failure_kind !== "TRANSIENT" || !a.retry_at)),
    )
  )
    throw Error("MODEL_CALL_CONFLICT");
  if (call.state !== "IN_FLIGHT") return { call, frame: [] };
  if (call.response || call.error || call.completed_at || call.failure_kind)
    throw Error("MODEL_CALL_CONFLICT");
  const interrupted = revise(call, {
    state: "INTERRUPTED",
    completed_at: now(),
    failure_kind: "TRANSIENT",
    error: unknownOutcome(call.id) + ": " + PROCESS_INTERRUPTED,
    retry_at: null,
  });
  return { call: interrupted, frame: [interrupted] };
}
