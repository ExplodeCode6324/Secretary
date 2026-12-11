/**
 * Issue #147 work package A — offline classifier for archived maintenance traces.
 *
 * The 2026-12 Stage E archive keeps one `secretary-target/core/journal.jsonl` per
 * run plus the CAS snapshots each journal frame references. WP A reduced those
 * members to structural facts (state, sequence boundaries, attempt counters,
 * retry scheduling, merge flag, normalised error class) — never message,
 * summary, quote or prompt text. This module classifies such a reduced trace.
 *
 * Rules encoded here (archive arithmetic and per-record evidence behind each one
 * is recorded in docs/fix/evidence/issue147-maintenance-cycle/history-analysis.md):
 *
 *  - a committed summary is stage evidence only; it never proves a cycle finished;
 *  - a CONTEXT_COMPACTION job is never an ordinary maintenance cycle;
 *  - `FAILED` alone is not terminal: only a null `next_attempt_at` is;
 *  - `SUCCEEDED` extraction without `merged` is unfinished, not merged;
 *  - `merged` with an unresolved lineage proposal is still pending work;
 *  - `STALE` has no successor unless an explicit replacement link is recorded;
 *  - an unrecognised shape is INDETERMINATE, never a guess;
 *  - a mixed job-record count is neither a cycle count nor a success rate.
 */

export type JobRecordType = "CompactionJob" | "MemoryExtractionJob";

export type StageKind =
  | "ordinary_summary"
  | "context_crop"
  | "extraction"
  | "unclassified";

export type ObservationClass =
  | "SUMMARY_COMMITTED_STAGE_ONLY"
  | "SUMMARY_RETRY_PENDING"
  | "SUMMARY_TERMINAL_FAILED"
  | "SUMMARY_STALE"
  | "SUMMARY_UNFINISHED"
  | "CROP_TARGET_REACHED"
  | "CROP_RETRY_PENDING"
  | "CROP_TERMINAL_FAILED"
  | "CROP_UNFINISHED"
  | "EXTRACTION_MERGED"
  | "EXTRACTION_MERGE_PENDING"
  | "EXTRACTION_RETRY_PENDING"
  | "EXTRACTION_TERMINAL_FAILED"
  | "EXTRACTION_UNFINISHED"
  | "INDETERMINATE";

export type SuccessorLink = "LINKED" | "UNLINKED" | "NOT_APPLICABLE";

export type PrerequisiteState = "VERIFIED" | "UNVERIFIED" | "MISSING";

/**
 * One required source key of a cycle, as written by the product's own
 * required-key/job manifest. `not_required` is the explicit verified
 * empty-source disposition; it is never inferred from a zero job count.
 */
export interface RequiredSourceKey {
  /** Opaque source key (hashed event/source identity). */
  source_key: string;
  /** Existing durable extraction job that owns this key, possibly shared. */
  job_ref?: string | null;
  not_required?: boolean;
  /** The product verified this association; absent means unproven. */
  verified?: boolean;
}

/** Durable required-stage proof for one cycle owner. */
export interface RequiredStageProof {
  /** True only when the product validated the manifest, not when it is inferred. */
  verified: boolean;
  provenance?: string;
  keys: RequiredSourceKey[];
  /** Explicitly verified empty-source stage: zero keys by construction. */
  empty_source_verified?: boolean;
  /** Durable state of unresolved candidate/proposal disposition. */
  unresolved_disposition?: "NONE" | "PENDING" | "UNKNOWN";
}

export interface RequiredKeyView {
  source_key: string;
  job_ref: string | null;
  satisfied: boolean;
  not_required: boolean;
  /** True when the associated job was enqueued by a different cycle owner. */
  shared: boolean;
  availability: "OBSERVED" | "UNKNOWN" | "NOT_REQUIRED";
}

export type ErrorClass =
  | "none"
  | "model_or_transport"
  | "candidate_byte_limit"
  | "source_capacity"
  | "segment_limit"
  | "source_missing"
  | "identity_ambiguous"
  | "schema_rejection"
  | "interrupted"
  | "unclassified";

/** One observed revision of a job record, in journal mutation order. */
export interface JobRevisionFact {
  revision: number;
  state: string | null;
  /** Present on FAILED revisions the product scheduled for another attempt. */
  next_attempt_at?: string | null;
}

/** One job record reduced to structural facts. */
export interface JobFact {
  /** Opaque, sanitised reference; the archive row id is never carried here. */
  job_ref: string;
  object_type: JobRecordType;
  /** `WORKING_MEMORY` | `CONTEXT_COMPACTION`; null when the shape is older. */
  mode?: string | null;
  /** Extraction records: reference of the summary/settings owner that enqueued them. */
  owner_ref?: string | null;
  /** Replacement link written by the product; absence must never be inferred. */
  replaced_job_ref?: string | null;
  source_start_sequence?: number | null;
  source_end_sequence?: number | null;
  /** Extraction only: merge recorded as authoritative. */
  merged?: boolean | null;
  /** Crop only: compaction target actually reached. */
  target_reached?: boolean | null;
  /** `true` when a merged extraction still holds an undecided lineage proposal. */
  lineage_review_required?: boolean | null;
  /** Product `attempt` counter on summary records. */
  attempt?: number | null;
  /** Product retry counter on summary records. */
  retry_round?: number | null;
  /** Product generation counter on extraction records. */
  generation?: number | null;
  /** Summary owners: durable required-stage manifest/proof of the cycle. */
  required_stages?: RequiredStageProof | null;
  /** Normalised error class derived offline from the archived message. */
  error_class?: ErrorClass | null;
  /** Raw error code, retained only after sanitisation. */
  error_code?: string | null;
  revisions: JobRevisionFact[];
}

export interface TraceEvent {
  event_type: string;
  sequence?: number | null;
  /** Owning job; an event without a matching job_ref never closes a record. */
  job_ref?: string | null;
}

export interface ObservationTrace {
  artifact: {
    archive_id: string;
    export_id: string;
    run: number;
    member: string;
    sha256: string;
  };
  /**
   * `window_complete` is true only when the journal covers the run's whole
   * maintenance window (process end or observation end lies inside the journal).
   */
  observation: {
    window_complete: boolean;
    window_end_sequence?: number | null;
  };
  events?: TraceEvent[];
  jobs: JobFact[];
}

export interface JobClassification {
  job_ref: string;
  object_type: JobRecordType;
  stage: StageKind;
  observation: ObservationClass;
  latest_state: string | null;
  /** Highest observed revision of the record, from journal mutations. */
  latest_revision: number | null;
  source_start_sequence: number | null;
  source_end_sequence: number | null;
  attempt: number | null;
  retry_round: number | null;
  generation: number | null;
  next_attempt_at: string | null;
  /** `UNKNOWN` when the reduced shape had no next_attempt_at field at all. */
  next_attempt_availability: "OBSERVED" | "UNKNOWN";
  error_class: ErrorClass;
  merged: boolean | null;
  successor: SuccessorLink;
  /** True only for a WORKING_MEMORY CompactionJob. */
  counts_as_ordinary_cycle: boolean;
  /** Stage-level evidence only: summary committed, extraction merged, crop reached. */
  grants_stage_completion: boolean;
  /** One job can never certify a whole cycle. */
  grants_cycle_completion: false;
  blockers: string[];
  evidence_limits: string[];
}

export interface CycleView {
  owner_ref: string;
  source_start_sequence: number | null;
  source_end_sequence: number | null;
  summary: JobClassification;
  required_extraction_refs: string[];
  merged_extraction_refs: string[];
  pending_extraction_refs: string[];
  failed_extraction_refs: string[];
  /** Verdict of the durable required-stage manifest, not of observed jobs. */
  prerequisites: PrerequisiteState;
  required_keys: RequiredKeyView[];
  unresolved_disposition: "NONE" | "PENDING" | "UNKNOWN";
  complete: boolean;
  blockers: string[];
}

export interface TraceAnalysis {
  artifact: ObservationTrace["artifact"];
  jobs: JobClassification[];
  cycles: CycleView[];
  counts: Record<ObservationClass, number>;
  unclassified_jobs: number;
  notes: string[];
}

const NON_RETRYABLE_HINTS = [
  "CAPACITY_",
  "BUDGET_",
  "INVALID_SETTINGS_EXTRACTION_EVIDENCE",
  "IDENTITY_AMBIGUOUS",
  "SOURCE_MISSING",
  "MODEL_TRANSPORT_PERMANENT",
];

/**
 * Mirrors the product's retry vocabulary offline. `SUMMARY_AGGREGATE_LIMIT` is a
 * deterministic candidate-byte overflow, but the product's non-retryable regex in
 * model-retry.ts does not match it — which is why archived failures of that class
 * still carry a scheduled `next_attempt_at`.
 */
export function classifyErrorCode(code: string | null | undefined): ErrorClass {
  if (!code) return "none";
  if (/SUMMARY_AGGREGATE_LIMIT|MEMORY_FIELD_LIMIT/.test(code)) return "candidate_byte_limit";
  if (/SEGMENT_LIMIT/.test(code)) return "segment_limit";
  if (NON_RETRYABLE_HINTS.some((hint) => code.includes(hint))) {
    if (code.includes("SOURCE_MISSING")) return "source_missing";
    if (code.includes("IDENTITY_AMBIGUOUS")) return "identity_ambiguous";
    return "source_capacity";
  }
  if (/PROCESS_INTERRUPTED/.test(code)) return "interrupted";
  if (/INVALID_WorkItem|INVALID_QUOTES|SyntaxError|Unexpected token/.test(code))
    return "schema_rejection";
  if (/INCOMPLETE|MISSING_COMPLETE_RESPONSE|TOOL_CALL_FORBIDDEN|RETRY_FORBIDDEN/.test(code))
    return "model_or_transport";
  if (/TRANSIENT|PERMANENT|429|timeout|timed out|ECONNRESET|overloaded|fetch failed/i.test(code))
    return "model_or_transport";
  if (/FAILED/.test(code)) return "model_or_transport";
  return "unclassified";
}

export function opaqueRef(value: string): string {
  let hash = 0;
  for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) % 0xffffffff;
  return `ref_${hash.toString(16).padStart(8, "0")}`;
}

const emptyCounts = (): Record<ObservationClass, number> => ({
  SUMMARY_COMMITTED_STAGE_ONLY: 0,
  SUMMARY_RETRY_PENDING: 0,
  SUMMARY_TERMINAL_FAILED: 0,
  SUMMARY_STALE: 0,
  SUMMARY_UNFINISHED: 0,
  CROP_TARGET_REACHED: 0,
  CROP_RETRY_PENDING: 0,
  CROP_TERMINAL_FAILED: 0,
  CROP_UNFINISHED: 0,
  EXTRACTION_MERGED: 0,
  EXTRACTION_MERGE_PENDING: 0,
  EXTRACTION_RETRY_PENDING: 0,
  EXTRACTION_TERMINAL_FAILED: 0,
  EXTRACTION_UNFINISHED: 0,
  INDETERMINATE: 0,
});

function classifyStage(job: JobFact, notes: string[]): StageKind {
  if (job.object_type === "MemoryExtractionJob") return "extraction";
  const mode = job.mode ?? null;
  if (mode === "WORKING_MEMORY") return "ordinary_summary";
  if (mode === "CONTEXT_COMPACTION") return "context_crop";
  // No mode recorded: an older compiled shape. Never assume "ordinary".
  notes.push(`unclassified_mode:${job.job_ref}`);
  return "unclassified";
}

function latestRevision(job: JobFact): JobRevisionFact | null {
  if (!job.revisions.length) return null;
  return [...job.revisions].sort((a, b) => a.revision - b.revision).at(-1) ?? null;
}

/**
 * A closing event only applies to the record it names. Events without a
 * matching `job_ref` (older shapes) never close another owner's observation.
 */
function closedSummaryEvents(trace: ObservationTrace, jobRef: string): boolean {
  const closing = new Set([
    "consciousness.committed",
    "consciousness.failed",
    "consciousness.stale",
  ]);
  return (trace.events ?? []).some(
    (event) => event.job_ref === jobRef && closing.has(event.event_type),
  );
}

function classifyJob(
  job: JobFact,
  trace: ObservationTrace,
  notes: string[],
): JobClassification {
  const latest = latestRevision(job);
  const stage = classifyStage(job, notes);
  const state = latest?.state ?? null;
  const hasNextAttemptField = latest
    ? Object.prototype.hasOwnProperty.call(latest, "next_attempt_at")
    : false;
  const nextAttempt = latest?.next_attempt_at ?? null;
  const errorClass = job.error_class ?? classifyErrorCode(job.error_code ?? null);
  const blockers: string[] = [];
  const evidenceLimits: string[] = [];
  if (!trace.observation.window_complete) evidenceLimits.push("WINDOW_INCOMPLETE");

  let observation: ObservationClass;
  let successor: SuccessorLink = "NOT_APPLICABLE";

  if (job.object_type === "MemoryExtractionJob") {
    if (state === "SUCCEEDED" && job.merged === true) {
      observation = "EXTRACTION_MERGED";
      if (job.lineage_review_required) blockers.push("UNRESOLVED_LINEAGE_PENDING");
    } else if (state === "SUCCEEDED" && job.merged === false) {
      // Successful model work that never became authoritative: unfinished, and
      // distinct from both `merged` and `terminal`.
      observation = "EXTRACTION_MERGE_PENDING";
      blockers.push("MERGE_NOT_RECORDED");
      evidenceLimits.push("UNFINISHED_AT_OBSERVATION");
    } else if (state === "FAILED" && hasNextAttemptField && nextAttempt) {
      observation = "EXTRACTION_RETRY_PENDING";
      blockers.push("EXTRACTION_RETRY_SCHEDULED");
      evidenceLimits.push("UNFINISHED_AT_OBSERVATION");
    } else if (state === "FAILED" && hasNextAttemptField && nextAttempt === null) {
      observation = "EXTRACTION_TERMINAL_FAILED";
      blockers.push("EXTRACTION_TERMINAL");
    } else if (state === "FAILED") {
      // Older shape without the field: terminal is unproven, not assumed.
      observation = "INDETERMINATE";
      blockers.push("NEXT_ATTEMPT_AVAILABILITY_UNKNOWN");
      evidenceLimits.push("NEXT_ATTEMPT_UNKNOWN");
    } else if (state === "QUEUED" || state === "RUNNING") {
      observation = "EXTRACTION_UNFINISHED";
      blockers.push("EXTRACTION_IN_FLIGHT");
      evidenceLimits.push("UNFINISHED_AT_OBSERVATION");
    } else {
      observation = "INDETERMINATE";
      blockers.push("UNRECOGNISED_EXTRACTION_STATE");
    }
  } else if (stage === "context_crop") {
    if (state === "COMMITTED" && job.target_reached) {
      observation = "CROP_TARGET_REACHED";
    } else if (state === "COMMITTED") {
      observation = "CROP_UNFINISHED";
      blockers.push("CROP_TARGET_NOT_REACHED");
    } else if (state === "FAILED" && hasNextAttemptField && nextAttempt) {
      observation = "CROP_RETRY_PENDING";
      blockers.push("CROP_RETRY_SCHEDULED");
      evidenceLimits.push("UNFINISHED_AT_OBSERVATION");
    } else if (state === "FAILED" && hasNextAttemptField && nextAttempt === null) {
      observation = "CROP_TERMINAL_FAILED";
      blockers.push("CROP_TERMINAL");
    } else if (state === "FAILED") {
      observation = "INDETERMINATE";
      blockers.push("NEXT_ATTEMPT_AVAILABILITY_UNKNOWN");
      evidenceLimits.push("NEXT_ATTEMPT_UNKNOWN");
    } else {
      observation = "CROP_UNFINISHED";
      blockers.push("CROP_IN_FLIGHT");
    }
  } else if (stage === "unclassified") {
    observation = "INDETERMINATE";
    blockers.push("UNCLASSIFIED_MODE");
    evidenceLimits.push("LEGACY_SHAPE");
  } else if (state === "COMMITTED") {
    observation = "SUMMARY_COMMITTED_STAGE_ONLY";
    blockers.push("EXTRACTION_MERGE_NOT_PROVEN");
  } else if (state === "FAILED" && hasNextAttemptField && nextAttempt) {
    observation = "SUMMARY_RETRY_PENDING";
    blockers.push("SUMMARY_RETRY_SCHEDULED");
    evidenceLimits.push("UNFINISHED_AT_OBSERVATION");
  } else if (state === "FAILED" && hasNextAttemptField && nextAttempt === null) {
    observation = "SUMMARY_TERMINAL_FAILED";
    blockers.push("SUMMARY_TERMINAL");
  } else if (state === "FAILED") {
    // A missing field cannot prove terminal: keep the record indeterminate.
    observation = "INDETERMINATE";
    blockers.push("NEXT_ATTEMPT_AVAILABILITY_UNKNOWN");
    evidenceLimits.push("NEXT_ATTEMPT_UNKNOWN");
  } else if (state === "STALE") {
    observation = "SUMMARY_STALE";
    successor = job.replaced_job_ref ? "LINKED" : "UNLINKED";
    blockers.push(
      job.replaced_job_ref ? "STALE_LINKED_REPLACEMENT" : "STALE_WITHOUT_RECORDED_SUCCESSOR",
    );
  } else if (state === "SUMMARIZING") {
    if (closedSummaryEvents(trace, job.job_ref) || trace.observation.window_complete) {
      observation = "SUMMARY_UNFINISHED";
      blockers.push("SUMMARY_NOT_CLOSED");
      evidenceLimits.push("UNFINISHED_AT_OBSERVATION");
    } else {
      observation = "INDETERMINATE";
      blockers.push("SUMMARY_STATE_UNCLOSED_WINDOW_OPEN");
      evidenceLimits.push("WINDOW_INCOMPLETE");
    }
  } else {
    observation = "INDETERMINATE";
    blockers.push("UNRECOGNISED_SUMMARY_STATE");
  }

  return {
    job_ref: job.job_ref,
    object_type: job.object_type,
    stage,
    observation,
    latest_state: state,
    latest_revision: latest?.revision ?? null,
    source_start_sequence: job.source_start_sequence ?? null,
    source_end_sequence: job.source_end_sequence ?? null,
    attempt: job.attempt ?? null,
    retry_round: job.retry_round ?? null,
    generation: job.generation ?? null,
    next_attempt_at: nextAttempt,
    next_attempt_availability: hasNextAttemptField ? "OBSERVED" : "UNKNOWN",
    error_class: errorClass,
    merged: job.merged ?? null,
    successor,
    counts_as_ordinary_cycle: stage === "ordinary_summary",
    grants_stage_completion:
      observation === "SUMMARY_COMMITTED_STAGE_ONLY" ||
      observation === "EXTRACTION_MERGED" ||
      observation === "CROP_TARGET_REACHED",
    grants_cycle_completion: false,
    blockers,
    evidence_limits: [...new Set(evidenceLimits)],
  };
}

/**
 * Two entries for one source key may not disagree about its association. A
 * conflicting duplicate is never silently collapsed into "verified".
 */
function conflictingSourceKeys(keys: RequiredSourceKey[]): Set<string> {
  const seen = new Map<string, string>();
  const conflicts = new Set<string>();
  for (const key of keys) {
    const signature = `${key.job_ref ?? ""}|${key.not_required === true}|${key.verified === true}|${key.verified === false}`;
    const previous = seen.get(key.source_key);
    if (previous === undefined) seen.set(key.source_key, signature);
    else if (previous !== signature) conflicts.add(key.source_key);
  }
  return conflicts;
}

/**
 * Groups extraction records under the summary owner that enqueued them and
 * decides whether that owner's cycle finished. A cycle needs the committed
 * summary, every required extraction merged, and every lineage proposal disposed.
 */
export function analyzeTrace(trace: ObservationTrace): TraceAnalysis {
  const notes: string[] = [];
  const classifications = trace.jobs.map((job) => classifyJob(job, trace, notes));
  const counts = emptyCounts();
  for (const classification of classifications) counts[classification.observation] += 1;

  const cycles: CycleView[] = [];
  for (const [index, job] of trace.jobs.entries()) {
    const summary = classifications[index];
    if (!summary.counts_as_ordinary_cycle) continue;
    const ownerViews = trace.jobs
      .map((candidate, position) =>
        candidate.object_type === "MemoryExtractionJob" &&
        candidate.owner_ref === job.job_ref
          ? classifications[position]
          : null,
      )
      .filter((value): value is JobClassification => value !== null);

    const blockers: string[] = [];
    if (summary.observation !== "SUMMARY_COMMITTED_STAGE_ONLY") {
      blockers.push(`SUMMARY_${summary.observation}`);
    }

    // Completion requires the product's own required-key proof. Owner matching
    // and observed job counts are not proof of an exhaustive requirement set: a
    // key can be shared with another owner's job, or not observed at all.
    const requirements = job.required_stages ?? null;
    let prerequisites: PrerequisiteState = "MISSING";
    const requiredKeys: RequiredKeyView[] = [];
    const requiredViews: JobClassification[] = [];
    if (!requirements) {
      blockers.push("REQUIRED_STAGE_PROOF_MISSING");
    } else if (requirements.verified !== true) {
      prerequisites = "UNVERIFIED";
      blockers.push("REQUIRED_STAGE_PROOF_UNVERIFIED");
    } else if (requirements.keys.length === 0) {
      if (requirements.empty_source_verified === true) {
        prerequisites = "VERIFIED";
      } else {
        prerequisites = "UNVERIFIED";
        blockers.push("REQUIRED_KEYS_UNVERIFIED_EMPTY");
      }
    } else {
      prerequisites = "VERIFIED";
      const conflicting = conflictingSourceKeys(requirements.keys);
      for (const key of requirements.keys) {
        const associated =
          key.job_ref == null
            ? undefined
            : trace.jobs.find((candidate) => candidate.job_ref === key.job_ref);
        const view = associated ? classifications[trace.jobs.indexOf(associated)] : null;
        const shared =
          associated?.owner_ref != null && associated.owner_ref !== job.job_ref;
        const notRequired = key.not_required === true;
        const conflict = conflicting.has(key.source_key);
        // An explicit `verified: false` is final and cannot default to verified
        // because the owner happens to match. A NOT_REQUIRED disposition and a
        // cross-owner association each need their own positive verification.
        const associationVerified =
          key.verified !== false &&
          !conflict &&
          (key.verified === true || (!shared && !notRequired));
        // A required job must independently be clean: unresolved lineage (or any
        // other open blocker) on a referenced job blocks this cycle too, even
        // when that job was enqueued by another owner.
        const unresolved = view ? view.blockers : [];
        const satisfied =
          !conflict &&
          associationVerified &&
          (notRequired
            ? true
            : !!view &&
              view.observation === "EXTRACTION_MERGED" &&
              unresolved.length === 0);
        if (view && !requiredViews.includes(view)) requiredViews.push(view);
        requiredKeys.push({
          source_key: key.source_key,
          job_ref: key.job_ref ?? null,
          satisfied,
          not_required: notRequired,
          shared,
          availability: notRequired ? "NOT_REQUIRED" : view ? "OBSERVED" : "UNKNOWN",
        });
        if (conflict) {
          blockers.push("REQUIRED_KEY_CONFLICT");
          continue;
        }
        if (notRequired) {
          if (!associationVerified) blockers.push("REQUIRED_KEY_UNVERIFIED");
          continue;
        }
        if (key.job_ref == null) blockers.push("REQUIRED_KEY_UNASSOCIATED");
        else if (!view) blockers.push("REQUIRED_JOB_UNSTATEABLE");
        else if (key.verified === false) blockers.push("REQUIRED_KEY_UNVERIFIED");
        else if (!associationVerified) blockers.push("SHARED_JOB_UNVERIFIED");
        else if (view.observation === "INDETERMINATE") {
          blockers.push("REQUIRED_JOB_STATE_UNKNOWN");
          blockers.push(...unresolved);
        } else if (unresolved.length) blockers.push(...unresolved);
        else if (
          view.observation === "EXTRACTION_MERGE_PENDING" ||
          view.observation === "EXTRACTION_UNFINISHED"
        ) {
          blockers.push("REQUIRED_EXTRACTION_PENDING");
        } else if (
          view.observation === "EXTRACTION_RETRY_PENDING" ||
          view.observation === "EXTRACTION_TERMINAL_FAILED"
        ) {
          blockers.push("REQUIRED_EXTRACTION_FAILED");
        } else if (view.observation !== "EXTRACTION_MERGED") {
          blockers.push("REQUIRED_JOB_STATE_UNKNOWN");
        }
      }
    }

    const unresolvedDisposition = requirements?.unresolved_disposition ?? "UNKNOWN";
    if (unresolvedDisposition === "PENDING") blockers.push("UNRESOLVED_DISPOSITION_PENDING");
    else if (unresolvedDisposition !== "NONE") blockers.push("UNRESOLVED_DISPOSITION_UNKNOWN");

    // Owner-matched jobs plus required-key jobs shared from other owners: the
    // reported stage lists and the unresolved check must cover both.
    const involvedViews = [...ownerViews];
    for (const view of requiredViews) {
      if (!involvedViews.includes(view)) involvedViews.push(view);
    }
    const merged = involvedViews.filter((v) => v.observation === "EXTRACTION_MERGED");
    const pending = involvedViews.filter(
      (v) =>
        v.observation === "EXTRACTION_MERGE_PENDING" ||
        v.observation === "EXTRACTION_UNFINISHED",
    );
    const failed = involvedViews.filter(
      (v) =>
        v.observation === "EXTRACTION_RETRY_PENDING" ||
        v.observation === "EXTRACTION_TERMINAL_FAILED",
    );
    if (pending.length) blockers.push("EXTRACTION_PENDING");
    if (failed.length) blockers.push("EXTRACTION_FAILED");
    if (merged.some((v) => v.blockers.includes("UNRESOLVED_LINEAGE_PENDING"))) {
      blockers.push("UNRESOLVED_LINEAGE_PENDING");
    }
    const requiredRefs = [...new Set([...ownerViews.map((v) => v.job_ref), ...merged.map((v) => v.job_ref), ...pending.map((v) => v.job_ref), ...failed.map((v) => v.job_ref)])];

    const uniqueBlockers = [...new Set(blockers)];
    cycles.push({
      owner_ref: job.job_ref,
      source_start_sequence: job.source_start_sequence ?? null,
      source_end_sequence: job.source_end_sequence ?? null,
      summary,
      required_extraction_refs: requiredRefs,
      merged_extraction_refs: merged.map((v) => v.job_ref),
      pending_extraction_refs: pending.map((v) => v.job_ref),
      failed_extraction_refs: failed.map((v) => v.job_ref),
      prerequisites,
      required_keys: requiredKeys,
      unresolved_disposition: unresolvedDisposition,
      complete:
        summary.observation === "SUMMARY_COMMITTED_STAGE_ONLY" &&
        prerequisites === "VERIFIED" &&
        uniqueBlockers.length === 0,
      blockers: uniqueBlockers,
    });
  }

  const unclassified = classifications.filter((c) => c.stage === "unclassified").length;
  if (unclassified) notes.push(`unclassified_jobs:${unclassified}`);
  const refs = new Set(trace.jobs.map((job) => job.job_ref));
  if (refs.size !== trace.jobs.length) notes.push("duplicate_job_refs");

  return {
    artifact: trace.artifact,
    jobs: classifications,
    cycles,
    counts,
    unclassified_jobs: unclassified,
    notes,
  };
}

/**
 * Population arithmetic of the Stage E archive. The collector's 368 observations
 * are job records of two different types, so the ratio must never be reported as
 * a cycle success rate or an arm count.
 */
export interface MixedJobObservationCount {
  compaction_jobs: number;
  extraction_jobs: number;
  mixed_total: number;
  compaction_completed: number;
  extraction_completed: number;
  mixed_completed: number;
  /** Explicit: the ratio covers job records, not cycles and not arms. */
  interpreted_as: "mixed_job_records";
}

export function mixedJobObservationCount(
  traces: ObservationTrace[],
): MixedJobObservationCount {
  let compaction = 0;
  let extraction = 0;
  let compactionDone = 0;
  let extractionDone = 0;
  for (const trace of traces) {
    for (const classification of analyzeTrace(trace).jobs) {
      if (classification.object_type === "CompactionJob") {
        compaction += 1;
        if (classification.observation === "SUMMARY_COMMITTED_STAGE_ONLY") compactionDone += 1;
      } else {
        extraction += 1;
        if (classification.observation === "EXTRACTION_MERGED") extractionDone += 1;
      }
    }
  }
  return {
    compaction_jobs: compaction,
    extraction_jobs: extraction,
    mixed_total: compaction + extraction,
    compaction_completed: compactionDone,
    extraction_completed: extractionDone,
    mixed_completed: compactionDone + extractionDone,
    interpreted_as: "mixed_job_records",
  };
}
