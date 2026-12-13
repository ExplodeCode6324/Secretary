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
  httpFailure,
  emptyRefusal,
  alignmentTransportBlocked,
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

function assertNoPayload(store: Store, call: ModelCall) {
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
}

// A crash between context creation, PREPARED, and the job link may leave
// an unstarted slot. It cannot authorize discarding any actual attempt.
function unsent(store: Store, call: ModelCall) {
  if (call.state !== "PREPARED") return false;
  if (
    call.started_at ||
    call.completed_at ||
    call.response ||
    call.error ||
    call.failure_kind ||
    call.retry_at ||
    call.alignment_http_402_ref ||
    call.alignment_rejection_status ||
    call.alignment_rejection_source
  )
    throw Error("ALIGNMENT_CALL_CONFLICT");
  assertNoPayload(store, call);
  return true;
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
    assertNoPayload(store, call);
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

// Match the transport's terminal record and any SDK error envelope. A
// partial generation is evidence of an unknown outcome, never a saved success
// or a verified balance refusal.
function failureEvidence(store: Store, call: ModelCall) {
  const status = call.alignment_rejection_status,
    source = call.alignment_rejection_source;
  if (
    (call.state !== "INTERRUPTED" && call.state !== "FAILED") ||
    !call.started_at ||
    !call.completed_at ||
    !call.error ||
    !call.failure_kind ||
    (source !== undefined &&
      (!!source !== !!status || call.alignment_http_402_ref === undefined)) ||
    (source === "fetch" &&
      status &&
      (call.failure_kind === "TRANSIENT" ||
        call.failure_kind === "PERMANENT") &&
      httpFailure(status) !== call.failure_kind) ||
    (call.alignment_http_402_ref &&
      ((status !== undefined && status !== 402) ||
        (source !== undefined && source !== "fetch") ||
        call.failure_kind !== "PERMANENT"))
  )
    throw Error("ALIGNMENT_CALL_CONFLICT");
  if (!call.response) {
    if (call.state !== "INTERRUPTED") throw Error("ALIGNMENT_CALL_CONFLICT");
    return true;
  }
  const m = store.read<AssistantMessage>(call.response);
  if (
    m.stopReason !== (call.state === "FAILED" ? "error" : "aborted") ||
    !Array.isArray(m.content)
  )
    throw Error("ALIGNMENT_CALL_CONFLICT");
  return emptyRefusal(m);
}

function verifyPayment(
  store: Store,
  call: ModelCall,
  command: Extract<AlignmentRetry, { http_status: 402 }>,
) {
  if (
    call.failure_kind !== "PERMANENT" ||
    call.retry_at !== null ||
    call.transport_attempt !== 1 ||
    !failureEvidence(store, call)
  )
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
        call.alignment_rejection_source !== undefined ||
        call.state !== "INTERRUPTED" ||
        call.error !== "Error: DEBIT_REQUIRES_RECONCILIATION"
      : !ref ||
        ref.sha256 !== command.rejection_sha256 ||
        !store.bytes(ref).equals(Buffer.from(command.rejection_body)))
  )
    throw Error("ALIGNMENT_REJECTION_CONFLICT");
  return ref ? "transport" : "owner";
}

function reconcileInterruption(
  store: Store,
  job: AlignmentJob,
  call: ModelCall,
  hasPayload: boolean,
) {
  if (unsent(store, call)) {
    return {
      evidence: "not_sent",
      interrupted: revise(call, {
        state: "INTERRUPTED",
        completed_at: now(),
        failure_kind: "LOCAL",
        error: "ALIGNMENT_REPLACED_BEFORE_DISPATCH",
        retry_at: null,
      }),
    };
  }
  if (call.state === "IN_FLIGHT") {
    const epoch = store.inFlightEpoch(call.id);
    if (
      !epoch ||
      epoch >= store.epoch ||
      call.completed_at ||
      call.response ||
      call.error ||
      call.failure_kind ||
      call.retry_at ||
      call.alignment_http_402_ref ||
      call.alignment_rejection_status ||
      call.alignment_rejection_source
    )
      throw Error("ALIGNMENT_CALL_CONFLICT");
    return {
      evidence: "process_interrupted",
      interrupted: revise(call, {
        state: "INTERRUPTED",
        completed_at: now(),
        failure_kind: "TRANSIENT",
        error: PROCESS_INTERRUPTED,
        retry_at: null,
      }),
    };
  }

  const empty = failureEvidence(store, call);
  // A blocked job may still point to an expired retry: older versions
  // scheduled even inferred statuses, or the next attempt failed locally.
  if (
    call.retry_at !== null &&
    (!call.retry_at ||
      Date.parse(call.retry_at) > retryNow(store) ||
      call.failure_kind !== "TRANSIENT" ||
      call.transport_attempt >= 3 ||
      (call.alignment_rejection_source !== undefined &&
        (alignmentTransportBlocked(call) || job.no_progress_count < 4)))
  )
    throw Error("ALIGNMENT_CALL_CONFLICT");

  const ref = call.alignment_http_402_ref;
  if (ref) {
    const body = store.bytes(ref);
    // Preserve the strict path whenever it is usable. An oversized,
    // unreadable or differently shaped 402 is still a terminal refusal.
    if (
      call.transport_attempt === 1 &&
      empty &&
      hasPayload &&
      body.length <= 4096 &&
      body.equals(Buffer.from(body.toString())) &&
      paymentRefused(body.toString())
    )
      throw Error("ALIGNMENT_CALL_CONFLICT");
  }
  // R1 also recorded statuses parsed from exception text. Without a fetch
  // witness these, and pre-R1 opaque terminal errors, remain unknown.
  const confirmed =
    empty && (ref || call.alignment_rejection_source === "fetch");
  return {
    evidence: confirmed ? "transport_refused" : "transport_interrupted",
  };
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
  // Context and PREPARED are separate commits. A context with no call
  // after a process exit cannot be an active attempt.
  const contexts = store
    .indexed<Context>("Context", "loop_id", [job.id])
    .filter((c) => {
      const slot = store.find<ModelCall>("ModelCall", c.call_id);
      return slot && (slot.id === job.call_id || !unsent(store, slot));
    });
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
    (!call.started_at && call.state !== "PREPARED") ||
    !call.logical_key
  )
    throw Error("ALIGNMENT_CALL_CONFLICT");
  // A cancellation may follow one or two confirmed transient rejections.
  // The linked attempt must be the last one, with no other live slot.
  const attempts = store
    .modelCallsFor(call.logical_key)
    .filter((a) => a.id === job.call_id || !unsent(store, a));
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
        contexts[i].purpose !== "ALIGNMENT" ||
        contexts[i].session_id !== sessionID ||
        contexts[i].request_budget?.role !== "alignment" ||
        a.scope.session_id !== sessionID ||
        !!a.scope.task_id ||
        !!a.scope.execution_id ||
        (a.id !== call.id && (!a.retry_at || a.failure_kind !== "TRANSIENT")),
    )
  )
    throw Error("ALIGNMENT_CALL_CONFLICT");
  for (const previous of attempts.slice(0, -1))
    failureEvidence(store, previous);
  store.read(call.request);
  if ("mode" in command && command.mode === "resume_saved") {
    if (
      call.state !== "RESPONSE_SAVED" ||
      !call.response ||
      call.response.sha256 !== command.response_sha256 ||
      !call.completed_at ||
      call.failure_kind ||
      call.error ||
      call.retry_at ||
      call.alignment_http_402_ref ||
      call.alignment_rejection_status ||
      call.alignment_rejection_source
    )
      throw Error("ALIGNMENT_CALL_CONFLICT");
    const saved = store.read<AssistantMessage>(call.response);
    if (!["stop", "length", "toolUse"].includes(saved.stopReason))
      throw Error("ALIGNMENT_CALL_CONFLICT");
    // Revalidate the saved answer in place. Never allocate a replacement.
    return {
      frame: [
        revise(job, {
          result_ref: call.response,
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
    const { interrupted, evidence } = reconcileInterruption(
      store,
      job,
      call,
      command.payload_event_id !== null,
    );
    return {
      frame: interrupted ? ([...frame, interrupted] as const) : frame,
      evidence,
    };
  }
  return { frame, evidence: verifyPayment(store, call, command) };
}
