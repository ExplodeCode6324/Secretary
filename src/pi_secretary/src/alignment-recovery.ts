import type { AssistantMessage } from "@earendil-works/pi-ai";
import type { AlignmentRetryCommand } from "./api/contracts.ts";
import type {
  AlignmentJob,
  Context,
  ModelCall,
  ObjectRef,
} from "./contracts.ts";
import { alignmentCall } from "./memory-alignment-frame.ts";
import { alignmentSchedule } from "./memory-alignment-schedule.ts";
import { replacementFrame } from "./memory-alignment.ts";
import {
  PROCESS_INTERRUPTED,
  retryNow,
  transportStatus,
} from "./model-retry.ts";
import { hash, now, revise, type Store } from "./store.ts";

type WithoutRequest<T> = T extends unknown ? Omit<T, "request_id"> : never;
export type AlignmentRetry = WithoutRequest<AlignmentRetryCommand>;

// This is an owner-supplied reconciliation artifact, never a message or an
// authorization from a model. Accept only the audited refusal format.
function paymentRefused(body: string) {
  try {
    const data = JSON.parse(body);
    const e = data.error;
    return (
      Object.keys(data).length === 1 &&
      e.code === "insufficient_balance_error" &&
      e.type === e.code &&
      Object.keys(e).every((k) =>
        ["code", "type", "message", "param"].includes(k),
      ) &&
      e.param == null &&
      typeof e.message === "string" &&
      /\brequest_id: [0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/i.test(
        e.message,
      )
    );
  } catch {
    return false;
  }
}

function verifyPayload(
  store: Store,
  sessionID: string,
  call: ModelCall,
  command: Extract<AlignmentRetry, { payload_event_id: string | null }>,
) {
  if (command.payload_event_id === null) {
    // A process may die after IN_FLIGHT but before the SDK onPayload hook.
    // Null is an assertion of absence, never a way to skip a saved witness.
    if (command.payload_sha256 !== null)
      throw Error("ALIGNMENT_PAYLOAD_CONFLICT");
    const start = store.firstSequence("ModelCall", call.id);
    if (!start) throw Error("ALIGNMENT_CALL_CONFLICT");
    for (let i = start - 1; i < store.sequence; i++) {
      for (const event of store.projectionFrames[i].log_records)
        if (
          event.event_type === "model.payload" &&
          store.read<{ call_id: string }>(event.payload).call_id === call.id
        )
          throw Error("ALIGNMENT_PAYLOAD_CONFLICT");
    }
    return;
  }
  const event = store.eventById(command.payload_event_id);
  if (
    !event ||
    event.event_type !== "model.payload" ||
    event.actor !== "HOST" ||
    event.scope.session_id !== sessionID ||
    event.scope.task_id ||
    event.scope.execution_id
  )
    throw Error("ALIGNMENT_PAYLOAD_CONFLICT");
  const payload = store.read<{
    call_id: string;
    context_id: string;
    role: string;
    payload_ref: ObjectRef;
  }>(event.payload);
  if (
    payload.call_id !== call.id ||
    payload.context_id !== call.context_id ||
    payload.role !== "alignment" ||
    payload.payload_ref?.sha256 !== command.payload_sha256
  )
    throw Error("ALIGNMENT_PAYLOAD_CONFLICT");
  store.read(payload.payload_ref);
}

function verifyPayment(
  store: Store,
  call: ModelCall,
  command: Extract<AlignmentRetry, { http_status: 402 }>,
) {
  if (
    call.failure_kind !== "PERMANENT" ||
    !call.completed_at ||
    call.retry_at !== null ||
    !call.error ||
    call.transport_attempt !== 1 ||
    (call.alignment_rejection_status !== undefined &&
      call.alignment_rejection_status !== 402)
  )
    throw Error("ALIGNMENT_CALL_CONFLICT");
  // A provider SDK may wrap a refused HTTP request in an empty error
  // message. Never replace a saved answer or even a partial generation.
  if (call.state === "FAILED" && call.response) {
    const m = store.read<AssistantMessage>(call.response);
    if (
      m.stopReason !== "error" ||
      !m.errorMessage ||
      !Array.isArray(m.content) ||
      m.content.length ||
      m.usage?.input !== 0 ||
      m.usage.output !== 0 ||
      m.usage.totalTokens !== 0
    )
      throw Error("ALIGNMENT_CALL_CONFLICT");
  } else if (call.state !== "INTERRUPTED" || call.response !== null)
    throw Error("ALIGNMENT_CALL_CONFLICT");

  // Older transports had no HTTP evidence field. Only the explicit external
  // reconciliation marker plus PERMANENT is eligible for owner attestation.
  // A present null means a current transport did NOT capture a refusal.
  const ref = call.alignment_http_402_ref;
  if (
    !paymentRefused(command.rejection_body) ||
    Buffer.byteLength(command.rejection_body) > 4096 ||
    hash(command.rejection_body) !== command.rejection_sha256 ||
    (ref === undefined
      ? call.alignment_rejection_status !== undefined ||
        call.state !== "INTERRUPTED" ||
        call.error !== "Error: DEBIT_REQUIRES_RECONCILIATION"
      : !ref ||
        ref.sha256 !== command.rejection_sha256 ||
        !store.bytes(ref).equals(Buffer.from(command.rejection_body)))
  )
    throw Error("ALIGNMENT_REJECTION_CONFLICT");
  return ref ? "transport" : "owner";
}

function reconcileInterruption(store: Store, call: ModelCall) {
  if (
    call.alignment_http_402_ref ||
    call.alignment_rejection_status != null ||
    call.retry_at
  )
    throw Error("ALIGNMENT_CALL_CONFLICT");
  if (call.state === "IN_FLIGHT") {
    const epoch = store.inFlightEpoch(call.id);
    if (
      !epoch ||
      epoch >= store.epoch ||
      call.completed_at ||
      call.response ||
      call.error ||
      call.failure_kind
    )
      throw Error("ALIGNMENT_CALL_CONFLICT");
    return revise(call, {
      state: "INTERRUPTED",
      completed_at: now(),
      failure_kind: "TRANSIENT",
      error: PROCESS_INTERRUPTED,
      retry_at: null,
    });
  }
  // Never interpret a provider refusal, saved success or scheduled retry
  // as a lost request. An interrupted stream may retain partial evidence.
  if (
    (call.state !== "INTERRUPTED" && call.state !== "FAILED") ||
    !call.completed_at ||
    !call.error ||
    call.retry_at !== null ||
    !call.failure_kind ||
    call.failure_kind === "PERMANENT" ||
    transportStatus(call.error) >= 400 ||
    call.error.includes("DEBIT_REQUIRES_RECONCILIATION")
  )
    throw Error("ALIGNMENT_CALL_CONFLICT");
  if (call.response) {
    const message = store.read<AssistantMessage>(call.response);
    if (
      message.stopReason !== (call.state === "FAILED" ? "error" : "aborted") ||
      transportStatus(message.errorMessage) >= 400
    )
      throw Error("ALIGNMENT_CALL_CONFLICT");
  } else if (call.state === "FAILED") throw Error("ALIGNMENT_CALL_CONFLICT");
}

export function prepareAlignmentRetry(
  store: Store,
  sessionID: string,
  command: AlignmentRetry,
) {
  const schedule = alignmentSchedule(store, sessionID);
  if (
    schedule.state !== "active" ||
    schedule.owner_job_id !== command.alignment_job_id
  )
    throw Error("ALIGNMENT_OWNER_CONFLICT");
  const job = store.get<AlignmentJob>("AlignmentJob", schedule.owner_job_id);
  if (
    job.session_id !== sessionID ||
    job.revision !== command.expected_job_revision ||
    job.state !== "FAILED" ||
    job.next_attempt_at !== null ||
    job.replaced_by ||
    job.publication_ref
  )
    throw Error("ALIGNMENT_JOB_CONFLICT");
  const call = alignmentCall(store, job);
  const contexts = store.indexed<Context>("Context", "loop_id", [job.id]);
  if (!("call_id" in command)) {
    if (
      command.mode !== "retry_local" ||
      call ||
      contexts.length ||
      !job.first_error
    )
      throw Error("ALIGNMENT_CALL_CONFLICT");
    return { frame: replacementFrame(store, schedule, job), evidence: "local" };
  }
  if (
    !call ||
    call.id !== command.call_id ||
    call.revision !== command.expected_call_revision ||
    call.request.sha256 !== command.request_sha256 ||
    !call.started_at ||
    !call.logical_key
  )
    throw Error("ALIGNMENT_CALL_CONFLICT");
  // A cancellation may follow one or two confirmed transient rejections.
  // The linked attempt must be the last one, with no other live slot.
  const attempts = store.modelCallsFor(call.logical_key);
  if (
    attempts.length !== call.transport_attempt ||
    attempts.at(-1)?.id !== call.id ||
    contexts.length !== attempts.length ||
    attempts.some(
      (a, i) =>
        a.transport_attempt !== i + 1 ||
        a.context_id !== contexts[i].id ||
        contexts[i].call_id !== a.id ||
        a.request.sha256 !== call.request.sha256 ||
        (a.id !== call.id &&
          (!a.retry_at ||
            a.failure_kind !== "TRANSIENT" ||
            (a.state !== "INTERRUPTED" && a.state !== "FAILED"))),
    )
  )
    throw Error("ALIGNMENT_CALL_CONFLICT");
  store.read(call.request);
  if ("mode" in command && command.mode === "resume_saved") {
    if (
      call.state !== "RESPONSE_SAVED" ||
      !call.response ||
      call.response.sha256 !== command.response_sha256 ||
      !job.result_ref
    )
      throw Error("ALIGNMENT_CALL_CONFLICT");
    store.read(call.response);
    // Revalidate the saved answer in place. Never allocate a replacement.
    return {
      frame: [
        revise(job, {
          next_attempt_at: new Date(retryNow(store)).toISOString(),
          owner_epoch: store.epoch,
          no_progress_count: 0,
          failure_fingerprint: null,
        }),
      ] as const,
      evidence: "saved",
    };
  }
  if (job.stage !== "JUDGE" || job.result_ref || job.candidate_ref)
    throw Error("ALIGNMENT_JOB_CONFLICT");
  verifyPayload(store, sessionID, call, command);
  const frame = replacementFrame(store, schedule, job);
  if ("mode" in command) {
    if (
      command.mode !== "reconcile_interruption" ||
      command.acknowledge_unresolved_debit !== true
    )
      throw Error("ALIGNMENT_CALL_CONFLICT");
    const interrupted = reconcileInterruption(store, call);
    return {
      frame: interrupted ? ([...frame, interrupted] as const) : frame,
      evidence: interrupted ? "process_interrupted" : "transport_interrupted",
    };
  }
  return { frame, evidence: verifyPayment(store, call, command) };
}
