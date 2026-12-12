import type { AssistantMessage } from "@earendil-works/pi-ai";
import type { AlignmentRetryCommand } from "./api/contracts.ts";
import type { AlignmentJob, Context, ObjectRef } from "./contracts.ts";
import { alignmentCall } from "./memory-alignment-frame.ts";
import { alignmentSchedule } from "./memory-alignment-schedule.ts";
import { replacementFrame } from "./memory-alignment.ts";
import { hash, type Store } from "./store.ts";

export type AlignmentRetry = Omit<AlignmentRetryCommand, "request_id">;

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
    job.call_id !== command.call_id ||
    job.stage !== "JUDGE" ||
    job.state !== "FAILED" ||
    job.next_attempt_at !== null ||
    job.replaced_by ||
    job.result_ref ||
    job.publication_ref ||
    job.candidate_ref
  )
    throw Error("ALIGNMENT_JOB_CONFLICT");
  const call = alignmentCall(store, job);
  if (
    !call ||
    call.revision !== command.expected_call_revision ||
    call.request.sha256 !== command.request_sha256 ||
    call.failure_kind !== "PERMANENT" ||
    !call.completed_at ||
    !call.started_at ||
    call.retry_at !== null ||
    !call.error ||
    !call.logical_key ||
    call.transport_attempt !== 1 ||
    store.modelCallsFor(call.logical_key).length !== 1 ||
    store.indexed<Context>("Context", "loop_id", [job.id]).length !== 1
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
  store.read(call.request);
  store.read(payload.payload_ref);

  // Older transports had no HTTP evidence field. Only the explicit external
  // reconciliation marker plus PERMANENT is eligible for owner attestation.
  // A present null means a current transport did NOT capture a refusal.
  const ref = call.alignment_http_402_ref;
  if (
    !paymentRefused(command.rejection_body) ||
    Buffer.byteLength(command.rejection_body) > 4096 ||
    hash(command.rejection_body) !== command.rejection_sha256 ||
    (ref === undefined
      ? call.state !== "INTERRUPTED" ||
        call.error !== "Error: DEBIT_REQUIRES_RECONCILIATION"
      : !ref ||
        ref.sha256 !== command.rejection_sha256 ||
        !store.bytes(ref).equals(Buffer.from(command.rejection_body)))
  )
    throw Error("ALIGNMENT_REJECTION_CONFLICT");
  return {
    frame: replacementFrame(store, schedule, job),
    evidence: ref ? "transport" : "owner",
  };
}
