import { withdrawnCycleSources } from "./maintenance-cycle.ts";
import { stableID } from "./execution-utils.ts";
import type { Api, Model } from "@earendil-works/pi-ai";
import type { MemoryExtractionJob, MemoryCommitment } from "./contracts.ts";
import { hash, revise, type Store } from "./store.ts";
import { requestBudget } from "./budget.ts";
import {
  extractionSourceKey,
  type ExtractionMessage,
} from "./extraction-identity.ts";
import {
  authenticatedIdentityHash,
  typedMessageText,
  assertActiveSourceEvents,
} from "./attachment-form.ts";
import type { AgentMessage } from "./model.ts";

export type ExtractionPacking = {
  version: 1;
  source_sha256: string;
  dependency_sha256: string;
  groups: ExtractionMessage[][];
  ranges: { key: string; start: number; end: number; length: number }[];
  overlap: number;
};
export function extractionFits(
  model: Model<Api>,
  system: string,
  source: unknown,
  existing: MemoryCommitment[],
) {
  // Match Agent initial system and string-prompt normalization exactly; the
  // old string-user/parts-system estimate could overpack a boundary segment.
  const b = requestBudget(
    model,
    [
      {
        role: "system",
        content: system,
        timestamp: 0,
      },
      {
        role: "user",
        content: [{ type: "text", text: JSON.stringify({ source, existing }) }],
        timestamp: Date.now(),
      },
    ],
    {
      role: "extraction",
      maxTokens: Math.min(model.maxTokens, 4096),
      tools: [],
    },
  );
  return b.estimated_tokens <= b.usable_input_tokens;
}
export function verifyExtractionSource(
  store: Store,
  job: MemoryExtractionJob,
): ExtractionMessage[] {
  const source = store.read<unknown>(job.source_ref);
  if (
    !Array.isArray(source) ||
    source.some(
      (m) =>
        !m ||
        typeof m.id !== "string" ||
        typeof m.text !== "string" ||
        !["user", "assistant"].includes(m.role),
    )
  )
    throw Error("EXTRACTION_SOURCE_INTEGRITY_BLOCKED");
  const messages = source as ExtractionMessage[];
  if (
    JSON.stringify(messages.map(extractionSourceKey)) !==
    JSON.stringify(job.source_keys)
  )
    throw Error("EXTRACTION_SOURCE_INTEGRITY_BLOCKED");
  const evidence = store.read<AgentMessage[]>(job.evidence_ref);
  const snapshots = new Map<string, number>();
  for (const message of evidence) {
    const key = authenticatedIdentityHash(store, message);
    snapshots.set(key, (snapshots.get(key) ?? 0) + 1);
  }
  for (const entry of messages) {
    const event = store.eventById(entry.id);
    const raw = event
      ? store.read<AgentMessage>(event.payload)
      : evidence.find(
          (m) => authenticatedIdentityHash(store, m) === entry.id.slice(0, 64),
        );
    if (
      !raw ||
      raw.role !== entry.role ||
      typedMessageText(store, raw) !== entry.text ||
      (event
        ? event.event_type !== "main.message" ||
          event.scope.session_id !== job.session_id ||
          !job.source_event_ids.includes(event.event_id) ||
          event.sequence > job.source_end_sequence
        : !/^[a-f0-9]{64}:[1-9][0-9]*$/.test(entry.id) ||
          Number(entry.id.slice(65)) >
            (snapshots.get(entry.id.slice(0, 64)) ?? 0))
    )
      throw Error("EXTRACTION_SOURCE_INTEGRITY_BLOCKED");
  }
  assertActiveSourceEvents(store, job.source_event_ids);
  return messages;
}
/** Explicit owner repair only. No retries, dispatches or authority changes here. */
export function replanExtraction(
  store: Store,
  job: MemoryExtractionJob,
  model: Model<Api>,
  system: string,
  existing: MemoryCommitment[],
): MemoryExtractionJob {
  if (
    !/COMPLETE_SOURCE_CAPACITY_BLOCKED|EXTRACTION_SEGMENT_LIMIT/.test(
      job.error ?? "",
    )
  )
    throw Error("EXTRACTION_REPLAN_NOT_APPLICABLE");
  const messages = verifyExtractionSource(store, job);
  const frozen = job.existing_ref
    ? store.read<MemoryCommitment[]>(job.existing_ref)
    : existing;
  const dependency = job.existing_ref ?? store.put(frozen);
  const groups: ExtractionMessage[][] = [],
    ranges: ExtractionPacking["ranges"] = [];
  const overlap = 1200;
  for (const message of messages) {
    let start = 0;
    do {
      let lo = start + 1,
        hi = message.text.length,
        end = start;
      if (
        !message.text.length &&
        extractionFits(model, system, [message], frozen)
      )
        end = 0;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (
          extractionFits(
            model,
            system,
            [{ ...message, text: message.text.slice(start, mid) }],
            frozen,
          )
        ) {
          end = mid;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      if (
        end < message.text.length &&
        /[\uD800-\uDBFF]/.test(message.text[end - 1] ?? "")
      )
        end--;
      if (end < message.text.length && end - start <= overlap)
        throw Error(
          "EXTRACTION_REPLAN_CAPACITY_BLOCKED: complete overlapping quote window cannot fit",
        );
      if (end <= start && message.text.length)
        throw Error("EXTRACTION_REPLAN_CAPACITY_BLOCKED");
      groups.push([{ ...message, text: message.text.slice(start, end) }]);
      ranges.push({
        key: extractionSourceKey(message),
        start,
        end,
        length: message.text.length,
      });
      if (groups.length > 4096) throw Error("EXTRACTION_REPLAN_MANIFEST_LIMIT");
      if (end === message.text.length) break;
      start = end - overlap;
      if (/[\uDC00-\uDFFF]/.test(message.text[start] ?? "")) start--;
    } while (start < message.text.length);
  }
  const packing: ExtractionPacking = {
    version: 1,
    source_sha256: job.source_ref.sha256,
    dependency_sha256: dependency.sha256,
    groups,
    ranges,
    overlap,
  };
  const old = job.progress_ref
    ? store.read<{ groups: unknown[]; completed: number; quotes: string[] }>(
        job.progress_ref,
      )
    : null;
  // Only an identical completed prefix with the same frozen dependencies is reusable.
  const reusable =
    old &&
    job.existing_ref?.sha256 === dependency.sha256 &&
    JSON.stringify(old.groups.slice(0, old.completed)) ===
      JSON.stringify(groups.slice(0, old.completed));
  return revise(job, {
    state: "QUEUED",
    error: null,
    next_attempt_at: null,
    generation: job.generation + 1,
    round: 0,
    existing_ref: dependency,
    packing_ref: store.put(packing),
    progress_ref: store.put({
      groups,
      completed: reusable ? old.completed : 0,
      quotes: reusable ? old.quotes : [],
    }),
  });
}
export function verifyPacking(
  store: Store,
  job: MemoryExtractionJob,
  packing: ExtractionPacking,
) {
  const source = verifyExtractionSource(store, job);
  if (
    packing.version !== 1 ||
    packing.source_sha256 !== job.source_ref.sha256 ||
    packing.dependency_sha256 !== job.existing_ref?.sha256 ||
    packing.groups.length !== packing.ranges.length ||
    packing.groups.length > 4096 ||
    packing.overlap !== 1200
  )
    throw Error("EXTRACTION_PACKING_INTEGRITY");
  const ends = new Map<string, number>();
  packing.ranges.forEach((range, i) => {
    const original = source.find((m) => extractionSourceKey(m) === range.key);
    const previous = ends.get(range.key) ?? 0;
    const group = packing.groups[i];
    if (
      !original ||
      range.length !== original.text.length ||
      range.start < 0 ||
      range.end > range.length ||
      range.end < range.start ||
      (previous === 0
        ? range.start !== 0
        : range.start > previous || range.end <= previous) ||
      JSON.stringify(group) !==
        JSON.stringify([
          { ...original, text: original.text.slice(range.start, range.end) },
        ])
    )
      throw Error("EXTRACTION_PACKING_INTEGRITY");
    ends.set(range.key, range.end);
  });
  if (source.some((m) => ends.get(extractionSourceKey(m)) !== m.text.length))
    throw Error("EXTRACTION_PACKING_INCOMPLETE");
}

/** Reattach only the original retained historical source. Restored CAS bytes must
 * match the original event's content address; the owner cannot substitute text. */
export function repairHistoricalExtraction(
  store: Store,
  job: MemoryExtractionJob,
  cycle: import("./contracts.ts").MaintenanceCycle,
): MemoryExtractionJob[] {
  if (job.policy_id !== "historical-unresolved") {
    const withdrawn = new Set(withdrawnCycleSources(store, cycle));
    const source = store.read<ExtractionMessage[]>(job.source_ref);
    const manifest = store.read<import("./maintenance-cycle.ts").CycleManifest>(
      cycle.source_manifest_ref,
    );
    if (
      !Array.isArray(source) ||
      !source.some((m) => withdrawn.has(m.id)) ||
      job.repaired_by ||
      job.merged
    )
      throw Error("EXTRACTION_SOURCE_REPAIR_NOT_APPLICABLE");
    const remaining = source.filter((m) => !withdrawn.has(m.id));
    if (!remaining.length) throw Error("EXTRACTION_SOURCE_NOT_REQUIRED");
    const raw = remaining.map((m) => {
      const entry = manifest.sources.find(
        (s) => s.id === m.id && s.extraction_key === extractionSourceKey(m),
      );
      if (!entry) throw Error("EXTRACTION_SOURCE_INTEGRITY_BLOCKED");
      return store.read<AgentMessage>(entry.message_ref);
    });
    const ref = store.put(remaining);
    const replacement: MemoryExtractionJob = {
      ...job,
      id: stableID("withdrawn-source-repair:" + job.id + ":" + ref.sha256),
      revision: 1,
      updated_at: new Date().toISOString(),
      owner_id: cycle.owner_id,
      source_ref: ref,
      evidence_ref: store.put(raw),
      source_keys: remaining.map(extractionSourceKey),
      source_event_ids: remaining
        .map((m) => m.id)
        .filter((id) => !!store.eventById(id)),
      state: "QUEUED",
      merged: false,
      round: 0,
      generation: 0,
      next_attempt_at: null,
      error: null,
      quotes: [],
      call_id: null,
      candidate_ref: null,
      existing_ref: null,
      progress_ref: undefined,
      packing_ref: undefined,
      repaired_from: job.id,
      merge_error: null,
      merge_next_attempt_at: null,
      merge_attempts: 0,
      ambiguous_quotes: [],
    };
    verifyExtractionSource(store, replacement);
    return [
      replacement,
      revise(job, { repaired_by: replacement.id, next_attempt_at: null }),
    ];
  }
  if (job.state !== "FAILED")
    throw Error("EXTRACTION_SOURCE_REPAIR_NOT_APPLICABLE");
  if (job.repaired_by) return [];
  const legacy = store.read<{ legacy_key?: string }>(job.source_ref);
  if (!legacy.legacy_key) throw Error("EXTRACTION_SOURCE_INTEGRITY_BLOCKED");
  const refs = new Map<string, import("./contracts.ts").ObjectRef>();
  for (const event of store.logs) {
    if (
      event.scope.session_id !== job.session_id ||
      !event.event_type.startsWith("memory.extraction.")
    )
      continue;
    const value = store.read<{
      key?: string;
      loop_id?: string;
      source_ref?: import("./contracts.ts").ObjectRef;
    }>(event.payload);
    if (
      value.key === legacy.legacy_key &&
      value.source_ref &&
      (value.loop_id === cycle.owner_id || job.owner_id === cycle.owner_id)
    )
      refs.set(value.source_ref.sha256, value.source_ref);
  }
  if (refs.size !== 1)
    throw Error(
      "EXTRACTION_SOURCE_INTEGRITY_BLOCKED: restore uniquely authenticated original source evidence; no model retry",
    );
  const ref = [...refs.values()][0],
    messages = store.read<ExtractionMessage[]>(ref);
  if (
    !Array.isArray(messages) ||
    !messages.length ||
    messages.some(
      (m) =>
        !m ||
        typeof m.id !== "string" ||
        typeof m.text !== "string" ||
        !["user", "assistant"].includes(m.role ?? ""),
    )
  )
    throw Error("EXTRACTION_SOURCE_INTEGRITY_BLOCKED");
  const manifest = store.read<import("./maintenance-cycle.ts").CycleManifest>(
    cycle.source_manifest_ref,
  );
  const raw = messages.map((message) => {
    const source = manifest.sources.find(
      (s) =>
        s.id === message.id &&
        s.extraction_key === extractionSourceKey(message),
    );
    if (!source)
      throw Error(
        "EXTRACTION_SOURCE_INTEGRITY_BLOCKED: source identity not in frozen owner manifest",
      );
    return store.read<AgentMessage>(source.message_ref);
  });
  const existing = store
    .all<MemoryExtractionJob>("MemoryExtractionJob")
    .find(
      (j) =>
        j.id !== job.id &&
        !j.repaired_by &&
        j.session_id === job.session_id &&
        JSON.stringify(j.source_keys) ===
          JSON.stringify(messages.map(extractionSourceKey)),
    );
  const replacement: MemoryExtractionJob = existing ?? {
    ...job,
    id: stableID("extraction-source-repair:" + job.id + ":" + ref.sha256),
    revision: 1,
    updated_at: new Date().toISOString(),
    policy_id: "commitment-extraction-v2",
    owner_id: cycle.owner_id,
    source_ref: ref,
    evidence_ref: store.put(raw),
    source_keys: messages.map(extractionSourceKey),
    source_event_ids: messages
      .map((m) => m.id)
      .filter((id) => !!store.eventById(id)),
    source_end_sequence: cycle.source_end_sequence,
    state: "QUEUED",
    merged: false,
    round: 0,
    generation: 0,
    next_attempt_at: null,
    error: null,
    quotes: [],
    call_id: null,
    candidate_ref: null,
    existing_ref: null,
    progress_ref: undefined,
    packing_ref: undefined,
    repaired_from: job.id,
    merge_error: null,
    merge_next_attempt_at: null,
    merge_attempts: 0,
    ambiguous_quotes: [],
  };
  verifyExtractionSource(store, replacement);
  return [
    ...(existing ? [] : [replacement]),
    revise(job, { repaired_by: replacement.id }),
  ];
}
