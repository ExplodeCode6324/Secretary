/** Observe only committed witnesses. Never rerun selection, source access,
 * judgment or admission. Private CAS envelopes are projected by allowlist. */
import type { App } from "./app.ts";
import { ApiError } from "./api/protocol.ts";
import type {
  AlignmentFinding,
  AlignmentJob,
  AlignmentSweep,
  Consciousness,
  ObjectRef,
} from "./contracts.ts";
import type {
  AlignmentSelection,
  AlignmentReads,
  AlignmentJudgment,
  AlignmentForwardProof,
  AlignmentFindingDetails,
} from "./memory-alignment-contract.ts";
import type { SourceRead, SourceRef } from "./memory-sources.ts";
import { alignmentSchedule } from "./memory-alignment-schedule.ts";
import { alignmentPublication } from "./memory-alignment-frame.ts";
import {
  maintenanceBoundaries,
  maintenanceErrorCode,
} from "./maintenance-diagnostics.ts";
import { hash, shapeDefinition, type Store } from "./store.ts";
import type { DiagnosticsAlignmentMain } from "./api/contracts.ts";

const PAGE = 20;
const MAX_BYTES = 16 * 1024 * 1024;
const count = (v: unknown): v is number =>
  Number.isSafeInteger(v) && Number(v) >= 0;
const sample = <T>(items: T[]) => ({
  total: items.length,
  items: items.slice(0, PAGE),
  truncated: items.length > PAGE,
});
export const evidenceRef = (ref?: ObjectRef | null) =>
  ref
    ? {
        content_version: ref.sha256,
        bytes: String(ref.bytes),
        media_type: ref.media_type,
      }
    : null;

function observe<T, R>(
  store: Store,
  ref: ObjectRef | null,
  view: (value: T) => R,
) {
  if (!ref || ref.bytes > MAX_BYTES || ref.media_type !== "application/json")
    return null;
  try {
    return view(store.read<T>(ref));
  } catch {
    return null;
  }
}

function source(ref: SourceRef) {
  shapeDefinition("AlignmentSourceRef", ref);

  return {
    source: ref.source,
    id: publicID(ref.id),
    revision: ref.revision,
    journal_sequence: String(ref.journal_sequence),
    payload_hash: ref.payload_hash,
  };
}
function publicID(value: unknown) {
  try {
    shapeDefinition("ID", value);
    return value as string;
  } catch {
    return null;
  }
}
const statuses = [
  "ready",
  "sliced",
  "withdrawn",
  "retired",
  "missing_event",
  "missing_fact",
  "missing_cas",
  "corrupt_cas",
  "unavailable",
  "unsupported_format",
  "unsupported_source",
  "derived",
];
function readSlice(r: SourceRead) {
  if (
    !statuses.includes(r.status) ||
    !["world", "log"].includes(r.source) ||
    typeof r.truncated !== "boolean" ||
    [r.offset, r.next_offset, r.total_length].some(
      (v) => v != null && !count(v),
    ) ||
    (["ready", "sliced"].includes(r.status) &&
      (typeof r.body_hash !== "string" || typeof r.body !== "string")) ||
    (r.body_hash != null && !/^[a-f0-9]{64}$/.test(r.body_hash))
  )
    throw Error();
  return {
    source: r.source,
    ref: r.ref ? source(r.ref) : null,
    status: r.status,
    body_hash: r.body_hash ?? null,
    offset: r.offset ?? null,
    next_offset: r.next_offset ?? null,
    total_length: r.total_length ?? null,
    truncated: r.truncated,
  };
}

// A new sweep may be frozen in the selection while its first segment
// is pending. Never fold this candidate basis into published coverage.
function frozenBasis(store: Store, job: AlignmentJob, sweep?: AlignmentSweep) {
  if (!sweep) return null;
  try {
    shapeDefinition("AlignmentSweep", sweep);
    if (
      sweep.id !== job.sweep_id ||
      sweep.session_id !== job.session_id ||
      sweep.domain !== job.domain ||
      sweep.genesis !== job.genesis ||
      store.journalDigestAt(sweep.journal_sequence) !== sweep.journal_digest
    )
      return null;
    return {
      generation: sweep.generation,
      journal_sequence: String(sweep.journal_sequence),
      journal_digest: sweep.journal_digest,
      upper_event_sequence: String(sweep.upper_event_sequence),
      cursor_ref: evidenceRef(sweep.cursor_ref),
      active_scope_ids: sample(sweep.active_scope_ids),
      active_task_ids: sample(sweep.active_task_ids),
    };
  } catch {
    return null;
  }
}

function review(store: Store, job: AlignmentJob) {
  const selected = observe(
    store,
    job.selection_ref,
    (s: AlignmentSelection & { sweep?: AlignmentSweep }) => {
      if (
        s.version !== 1 ||
        s.lane !== job.lane ||
        !Array.isArray(s.refs) ||
        s.refs.some((r) => r.domain !== job.domain || r.genesis !== job.genesis)
      )
        return null;
      return {
        ...sample(s.refs.map(source)),
        finding_id: publicID(s.finding_id),
        frozen: frozenBasis(store, job, s.sweep),
      };
    },
  );
  const reads = observe(store, job.read_ref, (s: AlignmentReads) => {
    if (s.version !== 1 || !Array.isArray(s.reads)) return null;
    const slices = s.reads.map(readSlice);
    return {
      ...sample(slices),
      body_count: slices.filter(
        (r) => r.body_hash !== null && ["ready", "sliced"].includes(r.status),
      ).length,
    };
  });
  const judgment = observe(store, job.candidate_ref, (s: AlignmentJudgment) => {
    if (
      s.version !== 1 ||
      !Array.isArray(s.judged_ids) ||
      !s.judged_ids.every((id) => publicID(id) !== null) ||
      !Array.isArray(s.proposals)
    )
      return null;
    return {
      judged_ids: sample(s.judged_ids),
      proposal_count: s.proposals.length,
      requested_count: Array.isArray(s.requested_ids)
        ? s.requested_ids.length
        : null,
    };
  });
  return { selected, reads, judgment };
}

// Untrusted exception text may itself look like a code. Do not forward it.
const failureCodes = new Set([
  "MODEL_TRANSPORT_LOCAL",
  "MODEL_TRANSPORT_CANCELLED",
  "MODEL_TRANSPORT_TRANSIENT",
  "MODEL_TRANSPORT_PERMANENT",
  "CAPACITY_BLOCKED",
  "BUDGET_CONFIG_INVALID",
  "BUDGET_CONFIG_RETIRED",
  "BUDGET_REASONING_TOKEN_LIMIT_UNSUPPORTED",
  "BUDGET_REASONING_UNSUPPORTED",
  "BUDGET_REASONING_MAPPING_UNSUPPORTED",
  "BUDGET_MODEL_RECOVERY_IDENTITY_MISMATCH",
  "BUDGET_MODEL_RECOVERY_OUTCOME_UNKNOWN",
  "BUDGET_MODEL_RECOVERY_POLICY_REQUIRED",
  "BUDGET_GENERATION_POLICY_REQUIRED",
  "CAPACITY_OUTPUT_LIMIT",
  "CAPACITY_REASONING_CHANGED_BY_ADAPTER",
  "CORRUPT_OBJECT",
  ...(
    "BOUNDARY_CHANGED DEPENDENCY_STALE FINDING_CHANGED FINDING_STALE FORWARD_BOUNDARY " +
    "FORWARD_FOREIGN FORWARD_GAP FORWARD_INCOMPLETE FORWARD_PROOF_STALE FORWARD_REQUIRED " +
    "JUDGMENT_INVALID MALFORMED_PROPOSAL NO_PROGRESS OWNER_CHANGED OWNER_STALE POLICY_STALE " +
    "REQUEST_CONTRACT RESPONSE_INCOMPLETE SEGMENT_MISMATCH SELECTION_STALE SINGLE_REQUEST " +
    "SLICE_CHANGED SOURCE_CHANGED SOURCE_STALE TARGET_CHANGED TRANSPORT_UNKNOWN"
  )
    .split(" ")
    .map((name) => "ALIGNMENT_" + name),
]);

// Preserve the recorded error identity even when there is no publishable code.
function failure(value: string | null) {
  if (value === null) return null;
  const code = maintenanceErrorCode(value);
  return {
    code: code && failureCodes.has(code) ? code : null,
    digest: hash(value),
  };
}
type LaterMain = (sequence: number) => DiagnosticsAlignmentMain | null;
function jobView(store: Store, j: AlignmentJob, laterMain: LaterMain) {
  const publication = (() => {
    if (!j.publication_ref || j.publication_ref.bytes > MAX_BYTES) return null;
    try {
      const proof = alignmentPublication(store, j);
      return {
        journal_sequence: String(proof.journal_sequence),
        finding_ids: sample(proof.finding_ids),
        receipt_ids: sample(proof.receipts),
        first_later_main: laterMain(proof.journal_sequence),
      };
    } catch {
      return null;
    }
  })();
  return {
    id: j.id,
    revision: j.revision,
    updated_at: j.updated_at,
    policy_id: j.policy_id,
    state: j.state,
    stage: j.stage,
    owner_epoch: String(j.owner_epoch),
    due: j.due,
    config_version: j.config_version,
    base_revision: j.base_revision,
    sweep_id: j.sweep_id,
    lane: j.lane,
    call_id: j.call_id,
    selection_ref: evidenceRef(j.selection_ref),
    read_ref: evidenceRef(j.read_ref),
    dependencies_ref: evidenceRef(j.dependencies_ref),
    request_ref: evidenceRef(j.request_ref),
    result_ref: evidenceRef(j.result_ref),
    candidate_ref: evidenceRef(j.candidate_ref),
    publication_ref: evidenceRef(j.publication_ref),
    publication,
    ...review(store, j),
    first_error: failure(j.first_error),
    last_error: failure(j.last_error),
    failure_fingerprint: j.failure_fingerprint,
    no_progress_count: j.no_progress_count,
    next_attempt_at: j.next_attempt_at,
    resumes: j.resumes,
    yields: j.yields,
    replaces_id: j.replaces_id,
    replaced_by: j.replaced_by,
  };
}
type CursorWitness = {
  version: number;
  remaining: Record<"claim" | "current-work" | "history", number>;
};
function sweepView(store: Store, s: AlignmentSweep) {
  const remaining = observe(store, s.cursor_ref, (v: CursorWitness) => {
    const r = v.remaining;
    if (
      v.version !== 1 ||
      !count(r.claim) ||
      !count(r["current-work"]) ||
      !count(r.history)
    )
      return null;
    return {
      claim: r.claim,
      "current-work": r["current-work"],
      history: r.history,
    };
  });
  const holes = observe(
    store,
    s.holes_ref,
    (rows: { lane: string; id: string; status: string; offset: number }[]) => {
      if (!Array.isArray(rows) || rows.length !== s.hole_count) return null;
      return sample(
        rows.map(({ lane, id, status, offset }) => {
          shapeDefinition("AlignmentLane", lane);
          if ((id !== "world" && !publicID(id)) || !count(offset))
            throw Error();
          return {
            lane,
            id,
            offset,
            status: [
              ...statuses,
              "world_not_ready",
              "foreign_evidence",
              "world_snapshot_unavailable",
            ].includes(status)
              ? status
              : null,
          };
        }),
      );
    },
  );
  return {
    id: s.id,
    revision: s.revision,
    updated_at: s.updated_at,
    policy_id: s.policy_id,
    state: s.state,
    generation: s.generation,
    config_version: s.config_version,
    journal_sequence: String(s.journal_sequence),
    journal_digest: s.journal_digest,
    upper_event_sequence: String(s.upper_event_sequence),
    active_scope_ids: sample(s.active_scope_ids),
    active_task_ids: sample(s.active_task_ids),
    next_lane: s.next_lane,
    cursor_ref: evidenceRef(s.cursor_ref),
    remaining,
    holes_ref: evidenceRef(s.holes_ref),
    hole_count: s.hole_count,
    holes,
    reviewed_count: s.reviewed_count,
    last_job_id: s.last_job_id,
  };
}

type WorldWitness = {
  batch_id: string;
  operation_id: string;
  authorization_id: string | null;
  status: string;
};
function findingView(store: Store, f: AlignmentFinding) {
  const details = observe(
    store,
    f.details_ref,
    (d: AlignmentFindingDetails & { discovery_job_id?: string }) => {
      const change = d.proposal?.change;
      if (
        d.version !== 1 ||
        typeof d.reason !== "string" ||
        ![
          "create",
          "field_patch",
          "progress",
          "waiting",
          "partial",
          "complete",
          "cancel",
          "world",
          "pointer",
          "conflict",
          "keep",
        ].includes(change)
      )
        return null;
      const field = d.proposal.patch?.field;
      return {
        discovery_job_id: publicID(d.discovery_job_id),
        change,
        field:
          field &&
          ["summary", "decisions", "constraints", "source_refs"].includes(field)
            ? field
            : null,
        reason_hash: hash(d.reason),
      };
    },
  );
  const forward = observe(
    store,
    f.forward_ref,
    (proof: AlignmentForwardProof) => {
      if (
        proof.version !== 1 ||
        proof.finding_key !== f.finding_key ||
        proof.dependencies_hash !== f.dependencies_ref.sha256 ||
        proof.from_sequence !== f.source_sequence ||
        !count(proof.upper_event_sequence) ||
        !count(proof.journal_sequence) ||
        store.journalDigestAt(proof.journal_sequence) !==
          proof.journal_digest ||
        !["PENDING", "UNRESOLVED", "SUPERSEDED", "CONFIRMED"].includes(
          proof.disposition,
        )
      )
        return null;
      shapeDefinition("ObjectRef", proof.coverage_ref);
      const coverage = observe(
        store,
        proof.coverage_ref,
        (v: { version: number; remaining: number; hole_count: number }) =>
          v.version === 1 && count(v.remaining) && count(v.hole_count)
            ? { remaining: v.remaining, hole_count: v.hole_count }
            : null,
      );
      return {
        from_sequence: String(proof.from_sequence),
        upper_event_sequence: String(proof.upper_event_sequence),
        journal_sequence: String(proof.journal_sequence),
        journal_digest: proof.journal_digest,
        disposition: proof.disposition,
        coverage_ref: evidenceRef(proof.coverage_ref),
        coverage,
      };
    },
  );
  const world = observe(
    store,
    f.world_receipt_ref,
    ({ batch_id, operation_id, authorization_id, status }: WorldWitness) => {
      shapeDefinition("ID", batch_id);
      shapeDefinition("ID", operation_id);
      if (authorization_id !== null) shapeDefinition("ID", authorization_id);
      return [
        "COMMITTED",
        "PENDING",
        "APPROVED",
        "EXPIRED",
        "FAILED",
        "REJECTED",
      ].includes(status)
        ? { batch_id, operation_id, authorization_id, status }
        : null;
    },
  );
  return {
    id: f.id,
    revision: f.revision,
    updated_at: f.updated_at,
    policy_id: f.policy_id,
    state: f.state,
    job_id: f.job_id,
    sweep_id: f.sweep_id,
    finding_key: f.finding_key,
    source_refs: sample(f.source_refs.map(source)),
    source_sequence: String(f.source_sequence),
    quote_hash: f.quote_hash,
    scope_hash: hash(f.scope),
    provenance: [
      "MASTER",
      "MODEL",
      "TASK_REPORT",
      "HOST",
      "OBSERVATION",
      "MODEL_INFERENCE",
      "UNRESOLVED",
    ].includes(f.provenance)
      ? f.provenance
      : null,
    target_kind: f.target_kind,
    target_id: publicID(f.target_id),
    target_revision: f.target_revision,
    details_ref: evidenceRef(f.details_ref),
    details,
    dependencies_ref: evidenceRef(f.dependencies_ref),
    forward_ref: evidenceRef(f.forward_ref),
    forward_upper_sequence:
      f.forward_upper_sequence === null
        ? null
        : String(f.forward_upper_sequence),
    forward,
    next_attempt_at: f.next_attempt_at,
    mutation_receipt_id: f.mutation_receipt_id,
    world_receipt_ref: evidenceRef(f.world_receipt_ref),
    world,
  };
}

const states = {
  jobs: [
    "PENDING",
    "READING",
    "JUDGING",
    "VALIDATING",
    "COMMITTED",
    "NO_CHANGE",
    "STALE",
    "FAILED",
  ],
  sweeps: ["IN_PROGRESS", "COMPLETE", "BLOCKED"],
  findings: [
    "PENDING_FORWARD_CHECK",
    "UNRESOLVED",
    "ADOPTED",
    "REJECTED",
    "SUPERSEDED",
    "POINTER_ONLY",
    "NO_CHANGE",
  ],
};
export function alignmentDiagnostics(
  app: App,
  q: URLSearchParams,
  laterMain: LaterMain,
) {
  const { store, host } = app,
    session = host.sessionID;
  const view = q.get("view") ?? "jobs",
    id = q.get("id"),
    state = q.get("state"),
    limit = q.get("limit") ?? "20";
  if (
    (view !== "jobs" && view !== "sweeps" && view !== "findings") ||
    (state !== null && !states[view].includes(state)) ||
    id === ""
  )
    throw new ApiError("INVALID_QUERY");
  if (!/^(?:[1-9]|1[0-9]|20)$/.test(limit)) throw new ApiError("INVALID_LIMIT");
  const filter = [view, id, state];
  const basis = hash(
    JSON.stringify([
      "alignment-v1",
      session,
      store.epoch,
      store.sequence,
      store.digest,
      filter,
    ]),
  );
  const cursor = (offset: number) =>
    Buffer.from(
      JSON.stringify({ boundary: hash(basis + ":" + offset), offset }),
    ).toString("base64url");
  let offset = 0;
  if (q.has("cursor"))
    try {
      const raw = q.get("cursor")!;
      if (raw.length > 512) throw Error();
      offset = JSON.parse(Buffer.from(raw, "base64url").toString()).offset;
      if (!count(offset) || !offset || raw !== cursor(offset)) throw Error();
    } catch {
      throw new ApiError("STALE_OR_INVALID_CURSOR", 409);
    }
  const type =
    view === "jobs"
      ? "AlignmentJob"
      : view === "sweeps"
        ? "AlignmentSweep"
        : "AlignmentFinding";
  const matches = store
    .indexed<AlignmentJob | AlignmentSweep | AlignmentFinding>(
      type,
      "session_id",
      [session],
    )
    .filter((r) => !id || r.id === id);
  if (id && !matches.length) throw new ApiError("NOT_FOUND", 404);
  const rows = matches.filter((r) => !state || r.state === state);
  if (offset && offset >= rows.length)
    throw new ApiError("STALE_OR_INVALID_CURSOR", 409);
  const end = Math.min(rows.length, offset + Number(limit));
  const page = rows.slice(offset, end);
  const schedule = alignmentSchedule(store, session);
  const cs = store.get<Consciousness>(
    "Consciousness",
    host.session.consciousness_id,
  );
  const { processed, index } = maintenanceBoundaries(app);
  const sweep = schedule.sweep_id
    ? store.find<AlignmentSweep>("AlignmentSweep", schedule.sweep_id)
    : undefined;
  return {
    alignment_capability_version: 1,
    session_id: session,
    view,
    total: rows.length,
    next_cursor: end < rows.length ? cursor(end) : null,
    schedule: {
      id: schedule.id,
      revision: schedule.revision,
      updated_at: schedule.updated_at,
      policy_id: schedule.policy_id,
      domain: schedule.domain,
      genesis: schedule.genesis,
      state: schedule.state,
      period_seconds: schedule.period_seconds,
      config_version: schedule.config_version,
      config_hash: schedule.config_hash,
      effective_at: schedule.effective_at,
      anchor_at: schedule.anchor_at,
      next_due_at: schedule.next_due_at,
      next_due_ms: schedule.next_due_ms,
      pending: schedule.pending,
      owner_job_id: schedule.owner_job_id,
      last_job_id: schedule.last_job_id,
      sweep_id: schedule.sweep_id,
    },
    coverage: {
      summary_covered_event_sequence:
        cs.covered_event_sequence == null
          ? null
          : String(cs.covered_event_sequence),
      processing: {
        sequence:
          processed.sequence === null ? null : String(processed.sequence),
        contiguous: processed.contiguous,
      },
      index,
      alignment: sweep ? sweepView(store, sweep) : null,
    },
    jobs: page.flatMap((r) =>
      r.record_type === "AlignmentJob" ? [jobView(store, r, laterMain)] : [],
    ),
    sweeps: page.flatMap((r) =>
      r.record_type === "AlignmentSweep" ? [sweepView(store, r)] : [],
    ),
    findings: page.flatMap((r) =>
      r.record_type === "AlignmentFinding" ? [findingView(store, r)] : [],
    ),
  };
}
