/** Owner-only maintenance observation.
 *
 * Read-only by construction: this module never calls store.commit/put/event,
 * never drains, retries, compacts or catches up, and never calls a provider.
 * Cycles, owners, jobs and request evidence come from one incremental
 * projection bounded by a single captured journal watermark, so every join in
 * one response is consistent. Source text, quotes, candidate bodies, prompts
 * and error message bodies are never exposed: only identifiers, digests,
 * immutable references, counts and normalised error codes leave this module.
 */
import type { App } from "./app.ts";
import type {
  CompactionJob,
  ModelCall,
  Context,
  Consciousness,
  MaintenanceCycle,
  MemoryExtractionJob,
  ObjectRef,
  SettingsApplication,
} from "./contracts.ts";
import type { AgentMessage } from "./model.ts";
import { ApiError } from "./api/protocol.ts";
import {
  proofSources,
  proposalsForCycle,
  verifyCycleSources,
  withdrawnCycleSources,
  type CycleManifest,
  type Disposition,
} from "./maintenance-cycle.ts";
import { MEMORY_LIMITS, memoryItems } from "./memory-state.ts";
import { migrateCommitments } from "./memory.ts";
import {
  legacySettingsAliases,
  extractionSourceKey,
} from "./extraction-identity.ts";
import { residentInputIDs } from "./input-projection.ts";

const PAGE_MAX = 20;
const SAMPLE_MAX = 20;
const CYCLE_STATES = ["PENDING", "COMPLETE", "SUPERSEDED", "TERMINAL_FAILED"];

type Owner = CompactionJob | SettingsApplication;
type PayloadEvidence = {
  sequence: number;
  session_id: string | null;
  call_id: string;
  main: boolean;
  resident_input_ids: string[] | null;
  previous_call_id: string | null;
};
type Notice = {
  sequence: number;
  session_id: string | null;
  event_id: string;
  value: Record<string, unknown>;
};
type Projection = {
  frame: number;
  order: string[];
  cycles: Map<string, MaintenanceCycle>;
  owners: Map<string, Owner>;
  jobs: Map<string, MemoryExtractionJob>;
  payloads: PayloadEvidence[];
  notices: Notice[];
};

const projections = new WeakMap<App["store"], Projection>();

/** Consume only frames at or below the captured watermark; new frames are read
 * once and reused. Proof/source integrity checks still read historical CAS bodies
 * for completed cycles on each diagnostics query. */
function advance(store: App["store"], boundary: number): Projection {
  let p = projections.get(store);
  if (!p)
    projections.set(
      store,
      (p = {
        frame: 0,
        order: [],
        cycles: new Map(),
        owners: new Map(),
        jobs: new Map(),
        payloads: [],
        notices: [],
      }),
    );
  const frames = store.projectionFrames;
  while (p.frame < frames.length && frames[p.frame].sequence <= boundary) {
    const frame = frames[p.frame];
    for (const mutation of frame.mutations) {
      if (mutation.object_type === "MaintenanceCycle") {
        const record = store.read<MaintenanceCycle>(mutation.snapshot);
        if (!p.cycles.has(record.id)) p.order.push(record.id);
        p.cycles.set(record.id, record);
      } else if (
        mutation.object_type === "CompactionJob" ||
        mutation.object_type === "SettingsApplication"
      ) {
        p.owners.set(mutation.object_id, store.read<Owner>(mutation.snapshot));
      } else if (mutation.object_type === "MemoryExtractionJob") {
        p.jobs.set(
          mutation.object_id,
          store.read<MemoryExtractionJob>(mutation.snapshot),
        );
      }
    }
    for (const event of frame.log_records) {
      if (event.event_type === "model.payload") {
        const payload = store.read<{
          call_id: string;
          resident_input_ids?: string[];
          evidence?: { previous_call_id?: string | null };
        }>(event.payload);
        const call = store.find<ModelCall>("ModelCall", payload.call_id);
        const context = call
          ? store.find<Context>("Context", call.context_id)
          : undefined;
        p.payloads.push({
          main:
            context?.purpose === "MAIN" &&
            context.request_budget?.role === "main",
          sequence: event.sequence,
          session_id: event.scope.session_id,
          call_id: payload.call_id,
          resident_input_ids: Array.isArray(payload.resident_input_ids)
            ? payload.resident_input_ids
            : null,
          previous_call_id: payload.evidence?.previous_call_id ?? null,
        });
      } else if (event.event_type === "memory.maintenance.integrity_blocked") {
        p.notices.push({
          sequence: event.sequence,
          session_id: event.scope.session_id,
          event_id: event.event_id,
          value: store.read<Record<string, unknown>>(event.payload),
        });
      }
    }
    p.frame++;
  }
  return p;
}

const refView = (ref: ObjectRef) => ({
  content_version: ref.sha256,
  bytes: String(ref.bytes),
  media_type: ref.media_type,
});

/** Only the stable uppercase code of a recorded error ever leaves this module. */
export function maintenanceErrorCode(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const match = /^([A-Z][A-Z0-9_]+)/.exec(
    String(value).replace(/^Error:\s*/, ""),
  );
  return match ? match[1] : null;
}

export function maintenanceCauseCode(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const parts = String(value)
    .split(":")
    .map((part) => part.trim().replace(/^Error:\s*/, ""));
  for (const part of parts.slice(1)) {
    const match = /^([A-Z][A-Z0-9_]+)/.exec(part);
    if (match) return match[1];
  }
  return null;
}

const NEXT_STEPS: Record<string, string> = {
  SUMMARY_PENDING: "AWAIT_SUMMARY",
  SUMMARY_STALE_REPLACEMENT_REQUIRED: "OWNER_SUMMARY_REPLACEMENT",
  SUMMARY_REPAIR_REQUIRED: "OWNER_SUMMARY_REPAIR",
  EXTRACTION_ASSOCIATION_PENDING: "AWAIT_EXTRACTION_ASSOCIATION",
  EXTRACTION_PENDING: "AWAIT_EXTRACTION",
  MERGE_PENDING: "AWAIT_MERGE",
  PROPOSAL_DISPOSITION_REQUIRED: "OWNER_PROPOSAL_DISPOSITION",
  EXTRACTION_REPAIR_REQUIRED: "OWNER_EXTRACTION_REPAIR",
  SOURCE_WITHDRAWN_REPAIR_REQUIRED: "OWNER_SOURCE_REPAIR",
  SOURCE_INTEGRITY_BLOCKED: "OWNER_SOURCE_REPAIR",
};

/** Derived, read-only next action. An unrecognised reason stays unknown; this
 * module never invents an action and never reports completion. */
export function maintenanceNextStep(
  state: MaintenanceCycle["state"],
  reasonCode: string | null,
): { status: "available" | "unknown"; action: string | null } {
  if (state === "COMPLETE" || state === "SUPERSEDED")
    return { status: "available", action: "NONE" };
  if (!reasonCode)
    return state === "TERMINAL_FAILED"
      ? { status: "available", action: "OWNER_TERMINAL_REVIEW" }
      : { status: "unknown", action: null };
  const known = NEXT_STEPS[reasonCode];
  if (known) return { status: "available", action: known };
  if (
    /COMPLETE_SOURCE_CAPACITY_BLOCKED|EXTRACTION_SEGMENT_LIMIT/.test(reasonCode)
  )
    return { status: "available", action: "OWNER_REPLAN" };
  if (
    /SOURCE_INTEGRITY|SOURCE_MISSING|IDENTITY|REQUIREMENTS_CHANGED|EXTRACTION_SOURCE_MISMATCH/.test(
      reasonCode,
    )
  )
    return { status: "available", action: "OWNER_SOURCE_REPAIR" };
  if (/MERGE|MEMORY_/.test(reasonCode))
    return { status: "available", action: "OWNER_RETRY_MERGE" };
  if (state === "TERMINAL_FAILED")
    return { status: "available", action: "OWNER_TERMINAL_REVIEW" };
  return { status: "unknown", action: null };
}

const sampled = <T>(values: T[]) => ({
  total: values.length,
  items: values.slice(0, SAMPLE_MAX),
  truncated: values.length > SAMPLE_MAX,
});

type ResolvedSources = {
  status: "available" | "blocked";
  reason_code: string | null;
  manifest: CycleManifest | null;
  withdrawn: string[];
};

function resolveSources(
  store: App["store"],
  cycle: MaintenanceCycle,
): ResolvedSources {
  try {
    const manifest = verifyCycleSources(store, cycle, false);
    return {
      status: "available",
      reason_code: null,
      manifest,
      withdrawn: withdrawnCycleSources(store, cycle),
    };
  } catch (error) {
    return {
      status: "blocked",
      reason_code: maintenanceErrorCode(String(error)),
      manifest: null,
      withdrawn: [],
    };
  }
}

function jobView(p: Projection, id: string) {
  const job = p.jobs.get(id);
  if (!job)
    return {
      id,
      status: "unavailable" as const,
      state: null,
      merged: null,
      policy_id: null,
      next_attempt_at: null,
      merge_next_attempt_at: null,
      merge_attempts: null,
      error_code: null,
      merge_error_code: null,
      repaired_from: null,
      repaired_by: null,
    };
  return {
    id: job.id,
    status: "available" as const,
    state: job.state,
    merged: job.merged,
    policy_id: job.policy_id ?? null,
    next_attempt_at: job.next_attempt_at ?? null,
    merge_next_attempt_at: job.merge_next_attempt_at ?? null,
    merge_attempts: job.merge_attempts ?? null,
    error_code: maintenanceErrorCode(job.error),
    merge_error_code: maintenanceErrorCode(job.merge_error),
    repaired_from: job.repaired_from ?? null,
    repaired_by: job.repaired_by ?? null,
  };
}

function actualExit(
  store: App["store"],
  cycle: MaintenanceCycle,
  resolved: ResolvedSources,
  p: Projection,
) {
  const unavailable = {
    status: "unavailable" as const,
    observation: "unknown" as const,
    latest_call_id: null,
    resident_input_ids: null,
    exited_input_ids: null,
    truncated: false,
  };
  if (!resolved.manifest) return unavailable;
  const latest = p.payloads
    .filter((entry) => entry.session_id === cycle.session_id && entry.main)
    .at(-1);
  if (!latest || latest.resident_input_ids === null) return unavailable;
  const messages = resolved.manifest.sources.map((source) =>
    store.read<AgentMessage>(source.message_ref),
  );
  const inputIDs = residentInputIDs(store, cycle.session_id, messages);
  const resident = inputIDs.filter((id) =>
    latest.resident_input_ids!.includes(id),
  );
  const previous = latest.previous_call_id
    ? p.payloads.find(
        (entry) =>
          entry.call_id === latest.previous_call_id &&
          entry.main &&
          entry.session_id === cycle.session_id &&
          entry.sequence < latest.sequence,
      )
    : undefined;
  const exited =
    previous?.resident_input_ids && previous.resident_input_ids !== null
      ? inputIDs.filter(
          (id) =>
            previous.resident_input_ids!.includes(id) &&
            !latest.resident_input_ids!.includes(id),
        )
      : null;
  return {
    status: "available" as const,
    observation: "request_difference_only" as const,
    latest_call_id: latest.call_id,
    resident_input_ids: resident.slice(0, SAMPLE_MAX),
    exited_input_ids: exited ? exited.slice(0, SAMPLE_MAX) : null,
    truncated:
      resident.length > SAMPLE_MAX || (exited?.length ?? 0) > SAMPLE_MAX,
  };
}

function cycleView(
  store: App["store"],
  cycle: MaintenanceCycle,
  p: Projection,
  boundary: number,
) {
  const resolved = resolveSources(store, cycle);
  const owner = p.owners.get(cycle.owner_id);
  const jobs = cycle.extraction_job_ids.map((id) => jobView(p, id));
  const known = cycle.extraction_job_ids
    .map((id) => p.jobs.get(id))
    .filter((job): job is MemoryExtractionJob => !!job);

  const waived = new Set(
    (resolved.manifest?.sources ?? [])
      .filter(
        (source) =>
          source.extraction_key && resolved.withdrawn.includes(source.id),
      )
      .map((source) => source.extraction_key!),
  );
  const effective = cycle.required_source_keys.filter(
    (key) => !waived.has(key),
  );
  let associationKnown = resolved.status === "available";
  const matches = new Map<string, MemoryExtractionJob[]>();
  try {
    const aliases = legacySettingsAliases(
      store,
      cycle.session_id,
      new Set(known.flatMap((j) => (j.owner_id ? [j.owner_id] : []))),
      [...p.owners.values()].filter(
        (o): o is SettingsApplication =>
          o.record_type === "SettingsApplication",
      ),
      boundary,
    );
    for (const key of effective) {
      const alias = aliases.get(key);
      if (alias?.ambiguous) {
        associationKnown = false;
        continue;
      }
      const accepted = new Set([key, ...(alias?.keys ?? [])]);
      const required = resolved.manifest?.extraction_messages.find(
        (m) => extractionSourceKey(m) === key,
      );
      const found = known.filter(
        (j) => !j.repaired_by && j.source_keys.some((k) => accepted.has(k)),
      );
      for (const job of found) {
        const source = store.read<unknown>(job.source_ref);
        if (
          !Array.isArray(source) ||
          !source.some(
            (m) =>
              m &&
              required &&
              m.role === required.role &&
              m.text === required.text &&
              accepted.has(extractionSourceKey(m)),
          )
        )
          throw Error("MAINTENANCE_EXTRACTION_SOURCE_MISMATCH");
      }
      matches.set(key, found);
    }
  } catch {
    associationKnown = false;
  }
  const associated =
    associationKnown &&
    effective.every((key) => matches.get(key)?.length === 1);
  const completed = effective.filter((key) => {
    const jobs = matches.get(key);
    return (
      jobs?.length === 1 && jobs[0].state === "SUCCEEDED" && jobs[0].merged
    );
  });
  const pendingKeys = effective.filter((key) => !completed.includes(key));
  const requiredEmpty =
    resolved.status === "available" &&
    effective.length === 0 &&
    (cycle.required_source_keys.length > 0 ||
      resolved.manifest?.extraction_messages.length === 0);
  const extractionState =
    !associationKnown ||
    !associated ||
    known.length !== cycle.extraction_job_ids.length
      ? "UNKNOWN"
      : requiredEmpty
        ? "NOT_REQUIRED"
        : known.some((job) => job.state === "RUNNING")
          ? "RUNNING"
          : known.some((job) => job.state === "FAILED" && job.next_attempt_at)
            ? "RETRY"
            : known.some((job) => job.state === "FAILED")
              ? "FAILED"
              : known.every((job) => job.state === "SUCCEEDED")
                ? "SUCCEEDED"
                : "PENDING";
  const mergeState =
    extractionState === "NOT_REQUIRED"
      ? "NOT_REQUIRED"
      : extractionState === "UNKNOWN"
        ? "UNKNOWN"
        : known.every((job) => job.merged)
          ? "MERGED"
          : "PENDING";

  let proof: {
    status: "available" | "unavailable" | "blocked";
    reason_code: string | null;
    reference: ReturnType<typeof refView> | null;
    completion_journal_sequence: number | null;
    processed_source_count: number | null;
  };
  if (!cycle.proof_ref)
    proof = {
      status: "unavailable",
      reason_code: null,
      reference: null,
      completion_journal_sequence: cycle.completion_journal_sequence,
      processed_source_count: null,
    };
  else
    try {
      proof = {
        status: "available",
        reason_code: null,
        reference: refView(cycle.proof_ref),
        completion_journal_sequence: cycle.completion_journal_sequence,
        processed_source_count: proofSources(
          store,
          cycle.proof_ref,
          cycle.session_id,
          boundary,
        ).length,
      };
    } catch (error) {
      proof = {
        status: "blocked",
        reason_code: maintenanceErrorCode(String(error)),
        reference: refView(cycle.proof_ref),
        completion_journal_sequence: cycle.completion_journal_sequence,
        processed_source_count: null,
      };
    }

  let dispositions: {
    status: "available" | "unavailable";
    reason_code: string | null;
    total: number | null;
    items: {
      proposal_id: string;
      action: string;
      resolved: boolean | null;
      operation_id: string;
      target_id: string | null;
      target_revision: number | null;
    }[];
    truncated: boolean;
  };
  let dispositionRecord: Record<string, Disposition> = {};
  try {
    dispositionRecord = store.read<Record<string, Disposition>>(
      cycle.dispositions_ref,
    );
    const items = Object.entries(dispositionRecord).map(([proposal_id, d]) => ({
      proposal_id,
      action: d.action,
      resolved: d.resolved ?? null,
      operation_id: d.operation_id,
      target_id: d.target_id ?? null,
      target_revision: d.target_revision ?? null,
    }));
    dispositions = {
      status: "available",
      reason_code: null,
      ...sampled(items),
    };
  } catch (error) {
    dispositions = {
      status: "unavailable",
      reason_code: maintenanceErrorCode(String(error)),
      total: null,
      items: [],
      truncated: false,
    };
  }

  let proposals: {
    status: "available" | "unavailable";
    reason_code: string | null;
    total: number | null;
    pending: number | null;
    items: {
      proposal_id: string;
      kind: string;
      owner_id: string;
      pending: boolean;
    }[];
    truncated: boolean;
  };
  try {
    if (
      !owner ||
      known.length !== cycle.extraction_job_ids.length ||
      dispositions.status !== "available"
    )
      throw Error("MAINTENANCE_OBSERVATION_INCOMPLETE");
    const list = proposalsForCycle(store, cycle, [
      ...(owner ? [owner] : []),
      ...known,
    ]);
    const isPending = (id: string) =>
      !dispositionRecord[id] ||
      dispositionRecord[id].action === "defer" ||
      dispositionRecord[id].resolved === false;
    const items = list.map((proposal) => ({
      proposal_id: proposal.id,
      kind: proposal.kind,
      owner_id: proposal.owner_id,
      pending: isPending(proposal.id),
    }));
    proposals = {
      status: "available",
      reason_code: null,
      total: items.length,
      pending: items.filter((item) => item.pending).length,
      items: items.slice(0, SAMPLE_MAX),
      truncated: items.length > SAMPLE_MAX,
    };
  } catch (error) {
    proposals = {
      status: "unavailable",
      reason_code: maintenanceErrorCode(String(error)),
      total: null,
      pending: null,
      items: [],
      truncated: false,
    };
  }

  const reasonCode = maintenanceErrorCode(cycle.reason);
  const sourceItems = (resolved.manifest?.sources ?? []).map((source) => ({
    id: source.id,
    identity_hash: source.identity_hash,
    extraction_key: source.extraction_key,
    withdrawn: resolved.withdrawn.includes(source.id),
    message: refView(source.message_ref),
  }));

  return {
    id: cycle.id,
    revision: cycle.revision,
    state: cycle.state,
    policy_id: cycle.policy_id,
    owner: {
      type: cycle.owner_type,
      id: cycle.owner_id,
      status: owner ? ("available" as const) : ("unavailable" as const),
      state: owner?.state ?? null,
      revision: owner?.revision ?? null,
      mode: owner && "mode" in owner ? (owner.mode ?? null) : null,
    },
    source_boundary: {
      start_sequence: cycle.source_start_sequence,
      end_sequence: cycle.source_end_sequence,
    },
    stages: {
      summary: { state: cycle.summary_state },
      extraction: { state: extractionState },
      merge: { state: mergeState },
    },
    keys: {
      status: resolved.status === "available" ? "available" : "unavailable",
      required_total: cycle.required_source_keys.length,
      required: cycle.required_source_keys.slice(0, SAMPLE_MAX),
      completed_total: associationKnown ? completed.length : null,
      completed: completed.slice(0, SAMPLE_MAX),
      pending_total: associationKnown ? pendingKeys.length : null,
      pending: pendingKeys.slice(0, SAMPLE_MAX),
      waived_total: resolved.status === "available" ? waived.size : null,
      truncated:
        cycle.required_source_keys.length > SAMPLE_MAX ||
        completed.length > SAMPLE_MAX ||
        pendingKeys.length > SAMPLE_MAX,
    },
    association: {
      status: associationKnown ? "available" : "unknown",
      complete: associationKnown ? associated : null,
    },
    extraction_jobs: jobs,
    sources: {
      status: resolved.status,
      reason_code: resolved.reason_code,
      ...sampled(sourceItems),
      total: resolved.status === "available" ? sourceItems.length : null,
      manifest: refView(cycle.source_manifest_ref),
    },
    withdrawn_source_ids: {
      ...sampled(resolved.withdrawn),
      total: resolved.status === "available" ? resolved.withdrawn.length : null,
    },
    proof,
    dispositions,
    proposals,
    reason: {
      status: cycle.reason === null ? "unavailable" : "available",
      code: reasonCode,
      cause_code: maintenanceCauseCode(cycle.reason),
    },
    first_error: {
      status: cycle.first_error === null ? "unavailable" : "available",
      code: maintenanceErrorCode(cycle.first_error),
      cause_code: maintenanceCauseCode(cycle.first_error),
    },
    retry: {
      next_attempt_at: cycle.next_attempt_at,
      finalize_attempts: cycle.finalize_attempts,
    },
    superseded_by: cycle.superseded_by,
    next_step:
      resolved.status === "blocked" || proof.status === "blocked"
        ? { status: "available", action: "OWNER_SOURCE_REPAIR" }
        : maintenanceNextStep(cycle.state, reasonCode),
    summary_coverage: {
      status: owner ? ("available" as const) : ("unavailable" as const),
      owner_state: owner?.state ?? null,
      covered_event_count:
        owner && "covered_event_ids" in owner
          ? owner.covered_event_ids.length
          : null,
      source_end_sequence:
        owner && "source_end_sequence" in owner
          ? (owner.source_end_sequence ?? null)
          : null,
    },
    processing_completion: {
      state: cycle.state,
      verified:
        cycle.state === "COMPLETE" &&
        proof.status === "available" &&
        resolved.status === "available",
    },
    actual_exit: actualExit(store, cycle, resolved, p),
  };
}

function sessionCycles(p: Projection, sessionID: string) {
  return p.order
    .map((id) => p.cycles.get(id)!)
    .filter((cycle) => cycle.session_id === sessionID);
}

function authorityView(app: App) {
  try {
    const cs = app.store.get<Consciousness>(
      "Consciousness",
      app.host.session.consciousness_id,
    );
    const items = memoryItems(app.store, cs);
    const commitments = migrateCommitments(cs);
    return {
      status: "available" as const,
      reason_code: null,
      consciousness_revision: cs.revision,
      targets: {
        used: items.length + commitments.length,
        limit: MEMORY_LIMITS.targets,
      },
      authority_bytes: {
        used: Buffer.byteLength(JSON.stringify({ items, commitments })),
        limit: MEMORY_LIMITS.authorityBytes,
      },
      commitment_bytes: {
        used: Buffer.byteLength(JSON.stringify(commitments)),
        limit: MEMORY_LIMITS.commitmentBytes,
      },
    };
  } catch (error) {
    return {
      status: "unavailable" as const,
      reason_code: maintenanceErrorCode(String(error)),
      consciousness_revision: null,
      targets: { used: null, limit: MEMORY_LIMITS.targets },
      authority_bytes: { used: null, limit: MEMORY_LIMITS.authorityBytes },
      commitment_bytes: { used: null, limit: MEMORY_LIMITS.commitmentBytes },
    };
  }
}

/** Diagnostic-only contiguous processed boundary from cycle records. It is not
 * a crop gate and never claims coverage that the records do not carry. */
function boundariesView(app: App, cycles: MaintenanceCycle[]) {
  const ordered = [...cycles].sort(
    (a, b) => a.source_start_sequence - b.source_start_sequence,
  );
  let sequence: number | null = null;
  let contiguous = true;
  const holes: {
    cycle_id: string;
    start_sequence: number;
    end_sequence: number;
    state: string;
  }[] = [];
  const verified = new Set<string>();
  for (const cycle of ordered)
    if (cycle.state === "COMPLETE" && cycle.proof_ref) {
      try {
        proofSources(
          app.store,
          cycle.proof_ref,
          cycle.session_id,
          app.store.sequence,
        );
        verified.add(cycle.id);
      } catch {
        /* Missing/corrupt proof does not support a processed boundary. */
      }
    }
  for (const cycle of ordered) {
    if (
      cycle.state === "SUPERSEDED" &&
      cycle.superseded_by &&
      verified.has(cycle.superseded_by)
    )
      continue;
    if (!verified.has(cycle.id)) {
      holes.push({
        cycle_id: cycle.id,
        start_sequence: cycle.source_start_sequence,
        end_sequence: cycle.source_end_sequence,
        state: cycle.state,
      });
      contiguous = false;
      continue;
    }
    if (!contiguous) continue;
    if (sequence === null) sequence = cycle.source_start_sequence;
    if (cycle.source_start_sequence <= sequence)
      sequence = Math.max(sequence, cycle.source_end_sequence);
    else contiguous = false;
  }
  const search = app.world?.memorySearch;
  const indexed = search && ["ready", "rebuilding"].includes(search.state);
  return {
    processed: {
      status: "available" as const,
      basis: "cycle_records" as const,
      sequence,
      contiguous,
      ...sampled(holes),
    },
    index: {
      status: indexed ? ("available" as const) : ("unavailable" as const),
      search_status: search?.state ?? null,
      indexed_journal_sequence: indexed ? String(search.indexedSequence) : null,
    },
  };
}

export function maintenanceBoundaries(app: App) {
  // Alignment only needs the cycle boundaries, never ordinary response bodies.
  return boundariesView(
    app,
    app.store.indexed<MaintenanceCycle>("MaintenanceCycle", "session_id", [
      app.host.sessionID,
    ]),
  );
}

export function maintenanceOverview(app: App) {
  const p = advance(app.store, app.store.sequence);
  const cycles = sessionCycles(p, app.host.sessionID);
  return {
    complete_cycle_status: "supported" as const,
    cycle_count: cycles.length,
  };
}

export function maintenanceDiagnostics(app: App, q: URLSearchParams) {
  const store = app.store,
    sessionID = app.host.sessionID;
  const stateFilter = q.get("state"),
    idFilter = q.get("id"),
    rawLimit = q.get("limit");
  if (stateFilter && !CYCLE_STATES.includes(stateFilter))
    throw new ApiError("INVALID_QUERY");
  if (rawLimit && !/^(?:[1-9]|1[0-9]|20)$/.test(rawLimit))
    throw new ApiError("INVALID_LIMIT");
  const boundary = store.sequence;
  const p = advance(store, boundary);
  const filter = [stateFilter, idFilter];
  const all = sessionCycles(p, sessionID);
  const matched = all.filter(
    (cycle) =>
      (!stateFilter || cycle.state === stateFilter) &&
      (!idFilter || cycle.id === idFilter),
  );
  const limit = rawLimit ? Number(rawLimit) : PAGE_MAX;
  let offset = 0,
    upper = matched.length;
  const cursor = q.get("cursor");
  if (cursor)
    try {
      const decoded = JSON.parse(Buffer.from(cursor, "base64url").toString());
      if (
        decoded.session !== sessionID ||
        JSON.stringify(decoded.filter) !== JSON.stringify(filter) ||
        !Number.isSafeInteger(decoded.offset) ||
        decoded.offset < 0 ||
        !Number.isSafeInteger(decoded.upper) ||
        decoded.upper < 1 ||
        decoded.upper > matched.length ||
        matched[decoded.upper - 1]?.id !== decoded.boundary ||
        decoded.epoch !== String(store.epoch) ||
        !Number.isSafeInteger(decoded.sequence) ||
        decoded.sequence !== boundary
      )
        throw Error();
      offset = decoded.offset;
      upper = decoded.upper;
    } catch {
      throw new ApiError("STALE_OR_INVALID_CURSOR", 409);
    }
  const end = Math.min(upper, offset + limit);
  const notices = p.notices
    .filter((notice) => notice.session_id === sessionID)
    .map((notice) => ({
      event_id: notice.event_id,
      owner_id:
        typeof notice.value.owner_id === "string"
          ? notice.value.owner_id
          : null,
      owner_type:
        typeof notice.value.owner_type === "string"
          ? notice.value.owner_type
          : null,
      reason_code: maintenanceErrorCode(notice.value.reason),
      next_action:
        typeof notice.value.next_action === "string" &&
        /^[A-Z][A-Z0-9_]+$/.test(notice.value.next_action)
          ? notice.value.next_action
          : null,
    }));
  return {
    maintenance_capability_version: 1,
    session_id: sessionID,
    total: matched.length,
    next_cursor:
      end < upper
        ? Buffer.from(
            JSON.stringify({
              session: sessionID,
              filter,
              upper,
              boundary: matched[upper - 1].id,
              offset: end,
              epoch: String(store.epoch),
              sequence: store.sequence,
            }),
          ).toString("base64url")
        : null,
    cycles: matched
      .slice(offset, end)
      .map((cycle) => cycleView(store, cycle, p, boundary)),
    authority: authorityView(app),
    boundaries: boundariesView(app, all),
    integrity_notices: sampled(notices),
  };
}
