import { normalizeContext } from "@earendil-works/pi-ai/utils/transcript";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import type {
  AlignmentJob,
  AlignmentSchedule,
  AlignmentPublication,
  AlignmentSweep,
  Consciousness,
  ModelCall,
  Session,
} from "./contracts.ts";
import type { HostContext } from "./host-context.ts";
import {
  ALIGNMENT_POLICY,
  AlignmentStale,
  invalidAlignmentResponse,
  type AlignmentContext,
  type AlignmentChanges,
  type AlignmentPatch,
  type AlignmentRunner,
} from "./memory-alignment-contract.ts";
import { alignmentCall } from "./memory-alignment-frame.ts";
import { alignmentSchedule } from "./memory-alignment-schedule.ts";
import { maintenanceRetryAt, retryNow } from "./model-retry.ts";
import { durableStream } from "./transport.ts";
import { summaryOutputBudget } from "./budget.ts";
import { base, hash, revise, type Store } from "./store.ts";
import { stableID } from "./execution-utils.ts";

type Host = Pick<
  HostContext,
  "store" | "sessionID" | "session" | "model" | "stream" | "world"
>;

function fresh(
  store: Store,
  schedule: AlignmentSchedule,
  previous?: AlignmentJob,
): AlignmentJob {
  const due = previous?.due ?? schedule.pending!;
  const session = store.get<Session>("Session", schedule.session_id);
  return {
    ...base(stableID("alignment-job:" + due.id + ":" + (previous?.id ?? ""))),
    schema_version: 1,
    record_type: "AlignmentJob",
    policy_id: ALIGNMENT_POLICY,
    session_id: schedule.session_id,
    domain: schedule.domain,
    genesis: schedule.genesis,
    config_version: schedule.config_version,
    owner_epoch: store.epoch,
    state: "PENDING",
    stage: "FREEZE",
    due,
    base_revision: store.get<Consciousness>(
      "Consciousness",
      session.consciousness_id,
    ).revision,
    sweep_id: null,
    lane: null,
    selection_ref: null,
    read_ref: null,
    dependencies_ref: null,
    call_id: null,
    request_ref: null,
    result_ref: null,
    candidate_ref: null,
    publication_ref: null,
    first_error: null,
    last_error: null,
    failure_fingerprint: null,
    no_progress_count: 0,
    next_attempt_at: null,
    resumes: 0,
    yields: 0,
    replaces_id: previous?.id ?? null,
    replaced_by: null,
  };
}

export function alignmentReady(store: Store, sessionID: string) {
  const schedule = alignmentSchedule(store, sessionID);
  if (schedule.state !== "active") return false;
  if (!schedule.owner_job_id) return !!schedule.pending;
  const job = store.get<AlignmentJob>("AlignmentJob", schedule.owner_job_id);
  return (
    job.state !== "FAILED" ||
    (!!job.next_attempt_at &&
      Date.parse(job.next_attempt_at) <= retryNow(store))
  );
}

function progress(job: AlignmentJob) {
  return [
    job.lane,
    job.stage,
    job.selection_ref?.sha256,
    job.read_ref?.sha256,
    job.dependencies_ref?.sha256,
    job.result_ref?.sha256,
    job.candidate_ref?.sha256,
  ];
}

function claim(host: Host) {
  const { store, sessionID } = host;
  const schedule = alignmentSchedule(store, sessionID);
  if (!schedule.owner_job_id) {
    const job = fresh(store, schedule);
    store.commit([
      job,
      revise(schedule, { owner_job_id: job.id, pending: null }),
    ]);
    return job;
  }
  const old = store.get<AlignmentJob>("AlignmentJob", schedule.owner_job_id);
  const call = alignmentCall(store, old);
  // A crash after transport save but before onSaved has exactly this shape.
  const result =
    call?.state === "RESPONSE_SAVED" ? call.response : old.result_ref;
  const job = revise(old, {
    owner_epoch: store.epoch,
    resumes: old.resumes + 1,
    next_attempt_at: null,
    state: result ? "VALIDATING" : old.call_id ? "JUDGING" : "PENDING",
    result_ref: result,
  });
  store.commit([job]);
  return job;
}

function publish(ctx: AlignmentContext, changes: AlignmentChanges) {
  const { store, job, sessionID } = ctx;
  const schedule = alignmentSchedule(store, sessionID);
  const records = changes.records ?? [];
  const sweep = records.find(
    (r): r is AlignmentSweep => r.record_type === "AlignmentSweep",
  );
  const sweepID = sweep?.id ?? job.sweep_id ?? schedule.sweep_id;
  const proof: AlignmentPublication = {
    record_type: "AlignmentPublication",
    schema_version: 1,
    policy_id: job.policy_id,
    session_id: sessionID,
    domain: job.domain,
    genesis: job.genesis,
    job_id: job.id,
    journal_sequence: store.sequence + 1,
    state: changes.state,
    sweep_id: sweepID,
    finding_ids: records
      .filter((r) => r.record_type === "AlignmentFinding")
      .map((r) => r.id),
    receipts: records
      .filter((r) => r.record_type === "MemoryDeltaReceipt")
      .map((r) => r.id),
    selection_ref: job.selection_ref,
    read_ref: job.read_ref,
    result_ref: job.result_ref,
    candidate_ref: job.candidate_ref,
    dependencies_ref: job.dependencies_ref,
  };
  store.commit(
    [
      ...records,
      revise(job, {
        state: changes.state,
        stage: "PUBLISH",
        publication_ref: store.put(proof),
        sweep_id: sweepID,
        yields: job.yields + 1,
        no_progress_count: 0,
        failure_fingerprint: null,
      }),
      revise(schedule, {
        owner_job_id: null,
        last_job_id: job.id,
        sweep_id: sweepID,
      }),
    ],
    changes.events,
  );
}

function fail(host: Host, job: AlignmentJob, error: unknown) {
  const { store, sessionID } = host;
  const call = alignmentCall(store, job);
  const message = String(error);
  // Transport IDs and retry dates are not progress.
  const code =
    message.match(/(?:Error: )?([A-Z][A-Z_0-9]{2,})/)?.[1] ?? message;
  const fingerprint = hash(
    JSON.stringify([
      job.lane,
      job.stage,
      job.selection_ref?.sha256,
      job.read_ref?.sha256,
      job.dependencies_ref?.sha256,
      invalidAlignmentResponse(message) ? "ALIGNMENT_JUDGMENT_INVALID" : code,
    ]),
  );
  const count =
    job.failure_fingerprint === fingerprint ? job.no_progress_count + 1 : 1;
  const failure = {
    first_error: job.first_error ?? message,
    last_error: message,
    failure_fingerprint: fingerprint,
    no_progress_count: count,
    yields: job.yields + 1,
  };
  if (error instanceof AlignmentStale && call?.state !== "IN_FLIGHT") {
    const schedule = alignmentSchedule(store, sessionID);
    const replacement = fresh(store, schedule, job);
    // Repeated invalidation with identical evidence must not spin forever.
    replacement.failure_fingerprint = fingerprint;
    replacement.no_progress_count = count;
    if (count >= 4)
      Object.assign(replacement, {
        state: "FAILED",
        first_error: message,
        last_error: message,
      });
    store.commit([
      revise(job, { ...failure, state: "STALE", replaced_by: replacement.id }),
      replacement,
      revise(schedule, { owner_job_id: replacement.id }),
    ]);
    return;
  }
  const next =
    call?.state === "IN_FLIGHT" ||
    count >= 4 ||
    ((call?.state === "INTERRUPTED" || call?.state === "FAILED") &&
      !call.retry_at)
      ? null
      : (call?.retry_at ?? maintenanceRetryAt(store, count - 1, error));
  store.commit([
    revise(job, { ...failure, state: "FAILED", next_attempt_at: next }),
  ]);
}

/** Explicit host recovery after a repaired deterministic failure. A transport
 * whose outcome is unknown requires reconciliation and cannot be reset here. */
export function retryAlignment(
  store: Store,
  sessionID: string,
  reconciledCallID?: string,
) {
  const schedule = alignmentSchedule(store, sessionID);
  if (!schedule.owner_job_id) return false;
  const job = store.get<AlignmentJob>("AlignmentJob", schedule.owner_job_id);
  const call = alignmentCall(store, job);
  if (job.state !== "FAILED" || call?.state === "IN_FLIGHT") return false;
  if (
    call &&
    !call.retry_at &&
    (call.state === "FAILED" || call.state === "INTERRUPTED")
  ) {
    if (call.failure_kind !== "PERMANENT" && reconciledCallID !== call.id)
      return false;
    // A terminal attempt cannot resume the transport key. Keep the failed
    // request and allocate a new key only on explicit, reconciled retry.
    const replacement = fresh(store, schedule, job);
    store.commit([
      revise(job, {
        owner_epoch: store.epoch,
        replaced_by: replacement.id,
        next_attempt_at: null,
      }),
      replacement,
      revise(schedule, { owner_job_id: replacement.id }),
    ]);
    return true;
  }
  store.commit([
    revise(job, {
      next_attempt_at: new Date(retryNow(store)).toISOString(),
      owner_epoch: store.epoch,
      no_progress_count: 0,
      failure_fingerprint: null,
    }),
  ]);
  return true;
}

/** Exactly one segment per acquisition. A runner may checkpoint and yield
 * earlier. No retry, polling or draining loop owns the maintenance promise. */
export async function runAlignment(host: Host, runner: AlignmentRunner) {
  const { store, sessionID, model, world } = host;
  if (!alignmentReady(store, sessionID)) return;
  const start = claim(host);
  let requested = false;
  function current() {
    const job = store.get<AlignmentJob>("AlignmentJob", start.id);
    if (
      job.owner_epoch !== store.epoch ||
      alignmentSchedule(store, sessionID).owner_job_id !== job.id
    )
      throw Error("ALIGNMENT_OWNER_CHANGED");
    return job;
  }
  function save(patch: Partial<AlignmentJob>) {
    const job = revise(current(), patch);
    store.commit([job]);
    return job;
  }
  const ctx: AlignmentContext = {
    store,
    model,
    world,
    sessionID,
    get job() {
      return current();
    },
    get sweep() {
      const key = alignmentSchedule(store, sessionID).sweep_id;
      return key ? store.get<AlignmentSweep>("AlignmentSweep", key) : undefined;
    },
    checkpoint(patch: AlignmentPatch) {
      return save({
        ...patch,
        state:
          patch.stage === "JUDGE"
            ? "JUDGING"
            : patch.stage === "VALIDATE" || patch.stage === "PUBLISH"
              ? "VALIDATING"
              : "READING",
      });
    },
    async judge(
      messages,
      maxTokens = summaryOutputBudget(model, 1, "alignment"),
    ) {
      if (requested) throw Error("ALIGNMENT_SINGLE_REQUEST");
      requested = true;
      const job = current();
      function checked(message: AssistantMessage) {
        if (
          message.stopReason !== "stop" ||
          message.errorMessage ||
          message.content.some((part) => part.type === "toolCall")
        )
          throw new AlignmentStale("ALIGNMENT_RESPONSE_INCOMPLETE");
        return message;
      }
      if (job.result_ref)
        return checked(store.read<AssistantMessage>(job.result_ref));
      const prepared = (call: ModelCall) =>
        save({
          state: "JUDGING",
          stage: "JUDGE",
          call_id: call.id,
          request_ref: call.request,
        });
      const stream = durableStream(
        store,
        host.stream,
        { session_id: sessionID, task_id: null, execution_id: null },
        job.id,
        "ALIGNMENT",
        {
          role: "alignment",
          maxTokens,
          requestKey: job.id,
          resumeCallID: job.call_id ?? undefined,
          consciousnessRevision: job.base_revision,
          onPrepared: prepared,
          onSaved(call) {
            save({
              state: "VALIDATING",
              stage: "VALIDATE",
              result_ref: call.response,
            });
          },
        },
      );
      const response = await stream(model, normalizeContext({ messages }), {
        maxTokens,
      });
      return checked(await response.result());
    },
  };
  try {
    const call = alignmentCall(store, start);
    // A process may have died after the terminal transport record, before
    // fail() could block its job. Never infer a retry from TRANSIENT alone.
    if (
      call?.state === "IN_FLIGHT" ||
      ((call?.state === "INTERRUPTED" || call?.state === "FAILED") &&
        !call.retry_at)
    )
      throw Error("ALIGNMENT_TRANSPORT_UNKNOWN");
    if (
      start.policy_id !== ALIGNMENT_POLICY ||
      start.genesis !== alignmentSchedule(store, sessionID).genesis
    )
      throw new AlignmentStale("ALIGNMENT_POLICY_STALE");
    const outcome = await runner(ctx);
    if ("yield" in outcome) {
      const job = current();
      if (JSON.stringify(progress(job)) === JSON.stringify(progress(start)))
        throw Error("ALIGNMENT_NO_PROGRESS");
      save({
        yields: job.yields + 1,
        no_progress_count: 0,
        failure_fingerprint: null,
      });
    } else {
      // No await between the authority check and the publication frame.
      publish(ctx, outcome.publish());
    }
  } catch (error) {
    if (!store.writable) throw error;
    fail(host, current(), error);
  }
}
