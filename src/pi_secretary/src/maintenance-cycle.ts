/** Source-bounded maintenance bookkeeping. All proof publication uses the owner's
 * existing journal transaction; model work is never performed by this module. */
import type { AgentMessage } from "./model.ts";
import type {
  Consciousness,
  CompactionJob,
  SettingsApplication,
  MemoryExtractionJob,
  MaintenanceCycle,
  ObjectRef,
  WorkItem,
  JournalTransaction,
} from "./contracts.ts";
import { base, hash, revise, type Store, type Stored } from "./store.ts";
import { stableID } from "./execution-utils.ts";
import {
  authenticatedIdentityHash,
  assertActiveSourceEvents,
  typedMessageText,
  withdrawnSource,
  attachmentTag,
  attachmentForm,
} from "./attachment-form.ts";
import {
  extractionSourceKey,
  legacySettingsAliases,
  type ExtractionMessage,
} from "./extraction-identity.ts";

export type CycleSource = {
  id: string;
  message_ref: ObjectRef;
  identity_hash: string;
  extraction_key: string | null;
};
export type CycleManifest = {
  version: 1;
  session_id: string;
  owner_type: MaintenanceCycle["owner_type"];
  owner_id: string;
  start: number;
  end: number;
  sources: CycleSource[];
  extraction_messages: ExtractionMessage[];
  refs: ObjectRef[];
};
export type Proposal = {
  id: string;
  cycle_id: string;
  owner_id: string;
  kind: "item" | "commitment";
  candidate_ref: ObjectRef;
  item?: WorkItem;
  quote?: string;
};
export type Disposition = {
  action: "link_current" | "reject" | "defer" | "adopt_into_authority";
  operation_id: string;
  target_id?: string;
  target_revision?: number;
  source_quote: string;
  note: string;
  resolved?: boolean;
};
export type CycleProof = {
  version: 1;
  cycle_id: string;
  session_id: string;
  manifest_ref: ObjectRef;
  owner_ref: ObjectRef;
  extraction_refs: ObjectRef[];
  dispositions_ref: ObjectRef;
  journal_sequence: number;
  withdrawn_source_ids?: string[];
};

type Owner = CompactionJob | SettingsApplication;
const get = <T extends Stored>(
  store: Store,
  records: Stored[],
  type: T["record_type"],
  id: string,
): T | undefined =>
  (records.find((r) => r.record_type === type && r.id === id) ??
    store.find(type, id)) as T | undefined;

export function cycleManifest(
  store: Store,
  cycle: MaintenanceCycle,
): CycleManifest {
  const value = store.read<CycleManifest>(cycle.source_manifest_ref);
  if (
    value.version !== 1 ||
    value.session_id !== cycle.session_id ||
    value.owner_id !== cycle.owner_id ||
    value.owner_type !== cycle.owner_type ||
    value.start !== cycle.source_start_sequence ||
    value.end !== cycle.source_end_sequence ||
    cycle.id !== cycleID(value)
  )
    throw Error("MAINTENANCE_SOURCE_INTEGRITY");
  return value;
}
const cycleID = (manifest: CycleManifest) =>
  stableID("maintenance-cycle-v1:" + hash(JSON.stringify(manifest)));
export function verifyCycleSources(
  store: Store,
  cycle: MaintenanceCycle,
  active = true,
) {
  const manifest = cycleManifest(store, cycle);
  const seen = new Set<string>();
  for (const source of manifest.sources) {
    if (seen.has(source.id)) throw Error("MAINTENANCE_SOURCE_DUPLICATE");
    seen.add(source.id);
    const message = store.read<AgentMessage>(source.message_ref);
    if (authenticatedIdentityHash(store, message) !== source.identity_hash)
      throw Error("MAINTENANCE_SOURCE_INTEGRITY");
    const event = store.eventById(source.id);
    if (event) {
      if (
        event.event_type !== "main.message" ||
        event.scope.session_id !== cycle.session_id ||
        event.sequence > manifest.end ||
        authenticatedIdentityHash(
          store,
          store.read<AgentMessage>(event.payload),
        ) !== source.identity_hash
      )
        throw Error("MAINTENANCE_SOURCE_INTEGRITY");
    } else if (
      !new RegExp("^" + source.identity_hash + ":[1-9][0-9]*$").test(source.id)
    )
      throw Error("MAINTENANCE_SOURCE_MISSING");
    if (source.extraction_key) {
      const entry = manifest.extraction_messages.find(
        (m) => m.id === source.id,
      );
      if (
        !entry ||
        extractionSourceKey(entry) !== source.extraction_key ||
        entry.role !== message.role ||
        entry.text !==
          (attachmentForm(store, message)?.typedText ??
            typedMessageText(store, message))
      )
        throw Error("MAINTENANCE_EXTRACTION_IDENTITY");
    }
  }
  if (
    manifest.extraction_messages.some(
      (m) =>
        !manifest.sources.some(
          (s) => s.id === m.id && s.extraction_key === extractionSourceKey(m),
        ),
    )
  )
    throw Error("MAINTENANCE_EXTRACTION_IDENTITY");
  if (
    JSON.stringify(cycle.required_source_keys) !==
    JSON.stringify(manifest.extraction_messages.map(extractionSourceKey))
  )
    throw Error("MAINTENANCE_REQUIREMENTS_CHANGED");
  if (active)
    assertActiveSourceEvents(
      store,
      manifest.sources.map((s) => s.id),
    );
  return manifest;
}

export function freezeCycle(
  store: Store,
  args: {
    owner: Owner;
    consciousness: Consciousness;
    start: number;
    end: number;
    refs: ObjectRef[];
    sources: { id: string; message: AgentMessage }[];
    extractionMessages: ExtractionMessage[];
  },
): MaintenanceCycle {
  const { owner, consciousness: cs } = args;
  if (owner.record_type === "CompactionJob" && owner.mode !== "WORKING_MEMORY")
    throw Error("MAINTENANCE_CROP_NOT_CYCLE");
  const existing = store.indexed<MaintenanceCycle>(
    "MaintenanceCycle",
    "owner_id",
    [owner.id],
  );
  const manifest: CycleManifest = {
    version: 1,
    session_id: cs.session_id,
    owner_type: owner.record_type,
    owner_id: owner.id,
    start: args.start,
    end: args.end,
    refs: args.refs,
    sources: args.sources.map(({ id, message }) => ({
      id,
      message_ref: store.put(message),
      identity_hash: authenticatedIdentityHash(store, message),
      extraction_key: args.extractionMessages.some((m) => m.id === id)
        ? extractionSourceKey(args.extractionMessages.find((m) => m.id === id)!)
        : null,
    })),
    extraction_messages: args.extractionMessages,
  };
  const prior = existing.find((c) => c.id === cycleID(manifest));
  if (prior) {
    verifyCycleSources(store, prior);
    return prior;
  }
  const cycle: MaintenanceCycle = {
    schema_version: 1,
    record_type: "MaintenanceCycle",
    ...base(cycleID(manifest)),
    session_id: cs.session_id,
    owner_type: owner.record_type,
    owner_id: owner.id,
    source_manifest_ref: store.put(manifest),
    base_authority_ref: store.put(cs),
    source_start_sequence: args.start,
    source_end_sequence: args.end,
    policy_id: "maintenance-cycle-v1",
    state: "PENDING",
    summary_state: "PENDING",
    extraction_job_ids: [],
    required_source_keys: args.extractionMessages.map(extractionSourceKey),
    dispositions_ref: store.put({}),
    proof_ref: null,
    completion_journal_sequence: null,
    superseded_by: null,
    reason: "SUMMARY_PENDING",
    first_error: null,
    next_attempt_at: null,
    finalize_attempts: 0,
  };
  verifyCycleSources(store, cycle);
  store.commit([cycle]);
  return cycle;
}

export function proposalsForCycle(
  store: Store,
  cycle: MaintenanceCycle,
  records: Stored[] = [],
): Proposal[] {
  const owners = [
    get<Owner>(store, records, cycle.owner_type, cycle.owner_id),
    ...cycle.extraction_job_ids.map((id) =>
      get<MemoryExtractionJob>(store, records, "MemoryExtractionJob", id),
    ),
  ];
  const result: Proposal[] = [];
  for (const owner of owners) {
    if (
      !owner?.candidate_ref ||
      !["COMMITTED", "APPLIED", "SUCCEEDED"].includes(owner.state)
    )
      continue;
    const candidate = store.read<{
      unresolved_item_ids?: string[];
      proposed_items?: WorkItem[];
      unresolved_quotes?: string[];
    }>(owner.candidate_ref);
    for (const id of candidate.unresolved_item_ids ?? []) {
      const item = candidate.proposed_items?.find((i) => i.item_id === id);
      if (!item) throw Error("MAINTENANCE_CANDIDATE_MISSING");
      result.push({
        id: stableID(`${cycle.id}:${owner.id}:item:${id}`),
        cycle_id: cycle.id,
        owner_id: owner.id,
        kind: "item",
        candidate_ref: owner.candidate_ref,
        item,
      });
    }
    for (const quote of candidate.unresolved_quotes ?? [])
      result.push({
        id: stableID(`${cycle.id}:${owner.id}:quote:${hash(quote)}`),
        cycle_id: cycle.id,
        owner_id: owner.id,
        kind: "commitment",
        candidate_ref: owner.candidate_ref,
        quote,
      });
  }
  return result;
}

export function withdrawnCycleSources(
  store: Store,
  cycle: MaintenanceCycle,
): string[] {
  return cycleManifest(store, cycle)
    .sources.filter((source) => {
      const message = store.read<AgentMessage>(source.message_ref);
      if (!withdrawnSource(store, message)) return false;
      const tag = attachmentTag(message)!;
      if (
        !store
          .events("input.withdrawn")
          .some(
            (e) =>
              e.actor === "MASTER_UI" &&
              e.scope.session_id === cycle.session_id &&
              store.read<{ id: string }>(e.payload).id === tag.input_id,
          )
      )
        throw Error("MAINTENANCE_WITHDRAWAL_EVIDENCE_MISSING");
      return true;
    })
    .map((s) => s.id);
}
function requirements(
  store: Store,
  cycle: MaintenanceCycle,
  records: Stored[],
) {
  const manifest = verifyCycleSources(store, cycle, false);
  const withdrawn = withdrawnCycleSources(store, cycle);
  const waived = new Set(
    manifest.sources
      .filter((s) => withdrawn.includes(s.id))
      .map((s) => s.extraction_key),
  );
  const allWithdrawn =
    manifest.sources.length > 0 && withdrawn.length === manifest.sources.length;
  if (cycle.required_source_keys.every((key) => waived.has(key)))
    return {
      jobs: [],
      missing: false,
      withdrawn,
      allWithdrawn,
      sources: manifest.sources,
    };
  const stagedJobs = records.filter(
    (r): r is MemoryExtractionJob =>
      r.record_type === "MemoryExtractionJob" &&
      r.session_id === cycle.session_id,
  );
  const stagedByID = new Map(stagedJobs.map((j) => [j.id, j]));
  const applications = store.indexed<SettingsApplication>(
    "SettingsApplication",
    "session_id",
    [cycle.session_id],
  );
  const settingsOwners = new Set(
    applications
      .filter(
        (app) =>
          stagedJobs.some((j) => j.owner_id === app.id) ||
          store
            .indexed<MemoryExtractionJob>("MemoryExtractionJob", "owner_id", [
              app.id,
            ])
            .some(
              (j) => j.session_id === cycle.session_id && !stagedByID.has(j.id),
            ),
      )
      .map((app) => app.id),
  );
  const aliases = legacySettingsAliases(
    store,
    cycle.session_id,
    settingsOwners,
    applications,
  );
  const keys = new Set<string>();
  for (const key of cycle.required_source_keys) {
    if (waived.has(key)) continue;
    keys.add(key);
    for (const alias of aliases.get(key)?.keys ?? []) keys.add(alias);
  }
  const known = [
    ...store
      .indexed<MemoryExtractionJob>("MemoryExtractionJob", "source_keys", [
        ...keys,
      ])
      .filter(
        (j) => j.session_id === cycle.session_id && !stagedByID.has(j.id),
      ),
    ...stagedJobs.filter((j) => j.source_keys.some((key) => keys.has(key))),
  ];
  const jobs: MemoryExtractionJob[] = [];
  let missing = false;
  for (const key of cycle.required_source_keys) {
    if (waived.has(key)) continue;
    const alias = aliases.get(key);
    if (
      alias?.ambiguous &&
      known.some((j) => j.source_keys.some((k) => alias.keys.includes(k)))
    )
      throw Error("MAINTENANCE_LEGACY_IDENTITY_AMBIGUOUS");
    const acceptable = new Set([key, ...(alias?.keys ?? [])]);
    const matches = known.filter(
      (j) => !j.repaired_by && j.source_keys.some((k) => acceptable.has(k)),
    );
    if (matches.length !== 1) {
      missing = true;
      continue;
    }
    const job = matches[0];
    const source = store.read<unknown>(job.source_ref);
    const entry = manifest.extraction_messages.find(
      (m) => extractionSourceKey(m) === key,
    )!;
    if (
      !Array.isArray(source) ||
      !source.some(
        (m) =>
          m &&
          acceptable.has(extractionSourceKey(m as ExtractionMessage)) &&
          m.text === entry.text &&
          m.role === entry.role,
      )
    )
      throw Error("MAINTENANCE_EXTRACTION_SOURCE_MISMATCH");
    if (!jobs.some((j) => j.id === job.id)) jobs.push(job);
  }
  return { jobs, missing, withdrawn, allWithdrawn, sources: manifest.sources };
}

/** Append cycle mutations to the authority/owner/merge frame being published. */
export function withCyclePublication(
  store: Store,
  records: Stored[],
  sessionID?: string,
): Stored[] {
  const supplied = new Map(
    records
      .filter(
        (r): r is MaintenanceCycle => r.record_type === "MaintenanceCycle",
      )
      .map((r) => [r.id, r]),
  );
  const result: Stored[] = records.filter(
    (r) => r.record_type !== "MaintenanceCycle",
  );
  const sessions = sessionID
    ? [sessionID]
    : [
        ...new Set(
          records.flatMap((r) =>
            "session_id" in r && r.session_id ? [r.session_id] : [],
          ),
        ),
      ];
  const open = sessions.length
    ? store.indexed<MaintenanceCycle>(
        "MaintenanceCycle",
        "open_session",
        sessions,
      )
    : store.indexed<MaintenanceCycle>("MaintenanceCycle", "state", [
        "PENDING",
        "TERMINAL_FAILED",
      ]);
  const candidates = new Map(open.map((cycle) => [cycle.id, cycle]));
  for (const id of supplied.keys()) {
    if (candidates.has(id)) continue;
    const previous = store.find<MaintenanceCycle>("MaintenanceCycle", id);
    if (previous) candidates.set(id, previous);
  }
  for (const before of candidates.values()) {
    const cycle = supplied.get(before.id) ?? before;
    if (cycle.state === "COMPLETE" || cycle.state === "SUPERSEDED") {
      if (supplied.has(cycle.id)) result.push(cycle);
      continue;
    }
    let patch: Partial<MaintenanceCycle>;
    try {
      const owner = get<Owner>(
        store,
        records,
        cycle.owner_type,
        cycle.owner_id,
      );
      if (!owner || owner.session_id !== cycle.session_id)
        throw Error("MAINTENANCE_OWNER_MISSING");
      const { jobs, missing, withdrawn, allWithdrawn } = requirements(
        store,
        cycle,
        records,
      );
      const current = { ...cycle, extraction_job_ids: jobs.map((j) => j.id) };
      const summaryDone =
        allWithdrawn ||
        owner.state === "COMMITTED" ||
        owner.state === "APPLIED";
      const dispositions = store.read<Record<string, Disposition>>(
        cycle.dispositions_ref,
      );
      const pending = (
        allWithdrawn ? [] : proposalsForCycle(store, current, records)
      ).filter(
        (p) =>
          !dispositions[p.id] ||
          dispositions[p.id].action === "defer" ||
          dispositions[p.id].resolved === false,
      );
      const failed = jobs.find(
        (j) => j.state === "FAILED" && !j.next_attempt_at,
      );
      const error =
        jobs.find((j) => j.merge_error)?.merge_error ??
        jobs.find((j) => j.error)?.error ??
        (owner.record_type === "CompactionJob"
          ? owner.validation_errors.at(-1)
          : owner.error) ??
        null;
      const reason = !summaryDone
        ? owner.state === "STALE"
          ? "SUMMARY_STALE_REPLACEMENT_REQUIRED"
          : owner.state === "FAILED"
            ? "SUMMARY_REPAIR_REQUIRED"
            : "SUMMARY_PENDING"
        : missing
          ? "EXTRACTION_ASSOCIATION_PENDING"
          : failed
            ? withdrawn.length
              ? "SOURCE_WITHDRAWN_REPAIR_REQUIRED"
              : (failed.error ?? "EXTRACTION_REPAIR_REQUIRED")
            : jobs.some((j) => j.state !== "SUCCEEDED")
              ? "EXTRACTION_PENDING"
              : jobs.some((j) => !j.merged)
                ? (jobs.find((j) => j.merge_error)?.merge_error ??
                  "MERGE_PENDING")
                : pending.length
                  ? "PROPOSAL_DISPOSITION_REQUIRED"
                  : null;
      const complete = reason === null;
      patch = {
        withdrawn_source_ids: withdrawn,
        extraction_job_ids: jobs.map((j) => j.id),
        summary_state: allWithdrawn
          ? "NOT_REQUIRED"
          : summaryDone
            ? "COMMITTED"
            : ("final_candidate_ref" in owner && owner.final_candidate_ref) ||
                owner.candidate_ref
              ? "SAVED"
              : "PENDING",
        state: complete
          ? "COMPLETE"
          : withdrawn.length
            ? "PENDING"
            : failed ||
                (owner.state === "FAILED" &&
                  owner.record_type === "CompactionJob" &&
                  !owner.next_attempt_at)
              ? "TERMINAL_FAILED"
              : "PENDING",
        reason,
        first_error: cycle.first_error ?? error,
        next_attempt_at:
          jobs
            .map((j) => j.merge_next_attempt_at ?? j.next_attempt_at)
            .filter((t): t is string => !!t)
            .sort()[0] ??
          (owner.record_type === "CompactionJob"
            ? owner.next_attempt_at
            : null) ??
          null,
      };
      if (complete) {
        const proof: CycleProof = {
          version: 1,
          cycle_id: cycle.id,
          session_id: cycle.session_id,
          manifest_ref: cycle.source_manifest_ref,
          owner_ref: store.put(owner),
          extraction_refs: jobs.map((j) => store.put(j)),
          dispositions_ref: cycle.dispositions_ref,
          journal_sequence: store.sequence + 1,
          withdrawn_source_ids: withdrawn,
        };
        patch.finalize_attempts = cycle.finalize_attempts + 1;
        patch.proof_ref = store.put(proof);
        patch.completion_journal_sequence = store.sequence + 1;
      }
    } catch (error) {
      // Never publish a new record pointing at missing/corrupt CAS. The
      // read-only diagnostic verifies these refs and reports integrity blocked;
      // verified restoration leaves the original pending obligation retryable.
      try {
        for (const ref of [
          cycle.source_manifest_ref,
          cycle.base_authority_ref,
          cycle.dispositions_ref,
        ])
          store.bytes(ref);
      } catch {
        continue;
      }
      patch = {
        state: "PENDING",
        reason: "SOURCE_INTEGRITY_BLOCKED: " + String(error),
        first_error: cycle.first_error ?? String(error),
        next_attempt_at: null,
      };
    }
    if (
      Object.entries(patch).some(
        ([k, v]) =>
          JSON.stringify(cycle[k as keyof MaintenanceCycle]) !==
          JSON.stringify(v),
      )
    ) {
      result.push(
        supplied.has(cycle.id) ? { ...cycle, ...patch } : revise(cycle, patch),
      );
    } else if (supplied.has(cycle.id)) result.push(cycle);
  }
  const completing = result.filter(
    (record): record is MaintenanceCycle =>
      record.record_type === "MaintenanceCycle" && record.state === "COMPLETE",
  );
  for (const old of open) {
    const owner = get<Owner>(store, records, old.owner_type, old.owner_id);
    if (owner?.state !== "STALE" && owner?.state !== "FAILED") continue;
    let original: CycleManifest;
    try {
      original = cycleManifest(store, old);
    } catch {
      continue;
    }
    const sameSources = (candidate: MaintenanceCycle) => {
      if (candidate.id === old.id || candidate.session_id !== old.session_id)
        return false;
      try {
        const sources = verifyCycleSources(store, candidate, false).sources;
        return original.sources.every((source) =>
          sources.some(
            (other) =>
              other.id === source.id &&
              other.identity_hash === source.identity_hash,
          ),
        );
      } catch {
        // A corrupt manifest cannot supersede another source obligation.
        return false;
      }
    };
    const replacement =
      completing.find(sameSources) ??
      store
        .completedMaintenanceForSource(
          old.session_id,
          original.sources[0]?.id ?? "",
        )
        .find(sameSources);
    if (!replacement) continue;
    const at = result.findIndex(
      (r) => r.record_type === "MaintenanceCycle" && r.id === old.id,
    );
    const next = revise(old, {
      state: "SUPERSEDED",
      reason: "REPLACED_BY_COMPLETED_CYCLE",
      superseded_by: replacement.id,
      next_attempt_at: null,
    });
    if (at < 0) result.push(next);
    else result[at] = next;
  }
  return result;
}

/** Startup/pump repair is local and idempotent; no dispatch, crop or index writes. */
export function finalizeCycles(store: Store, sessionID: string) {
  const records = withCyclePublication(store, [], sessionID).filter(
    (r) => r.record_type === "MaintenanceCycle" && r.session_id === sessionID,
  );
  if (records.length) store.commit(records);
}

/** Completed proof snapshots only: frozen boundary reads never consult future revisions. */
export function completedProofs(
  store: Store,
  sessionID: string,
  boundary = store.sequence,
): ObjectRef[] {
  const proofs: ObjectRef[] = [];
  for (const cycle of store.indexed<MaintenanceCycle>(
    "MaintenanceCycle",
    "session_id",
    [sessionID],
  ))
    if (
      cycle.state === "COMPLETE" &&
      cycle.proof_ref &&
      cycle.completion_journal_sequence! <= boundary
    )
      proofs.push(cycle.proof_ref);
  return proofs;
}
export function proofSources(
  store: Store,
  proofRef: ObjectRef,
  sessionID: string,
  boundary: number,
): CycleSource[] {
  const proof = store.read<CycleProof>(proofRef);
  if (
    proof.version !== 1 ||
    proof.session_id !== sessionID ||
    proof.journal_sequence > boundary
  )
    throw Error("MAINTENANCE_PROOF_BOUNDARY");
  const frame = store.projectionFrames.find(
    (f) => f.sequence === proof.journal_sequence,
  );
  const mutation = frame?.mutations.find(
    (m) =>
      m.object_type === "MaintenanceCycle" && m.object_id === proof.cycle_id,
  );
  if (!mutation) throw Error("MAINTENANCE_PROOF_UNPUBLISHED");
  const cycle = store.read<MaintenanceCycle>(mutation.snapshot);
  if (
    cycle.state !== "COMPLETE" ||
    cycle.proof_ref?.sha256 !== proofRef.sha256 ||
    cycle.source_manifest_ref.sha256 !== proof.manifest_ref.sha256
  )
    throw Error("MAINTENANCE_PROOF_MISMATCH");
  return verifyCycleSources(store, cycle, false).sources.filter((source) => {
    if (
      proof.withdrawn_source_ids?.includes(source.id) ||
      withdrawnSource(store, store.read<AgentMessage>(source.message_ref))
    )
      return false;
    try {
      assertActiveSourceEvents(store, [source.id]);
      return true;
    } catch (error) {
      if (/WITHDRAWN/.test(String(error))) return false;
      throw error;
    }
  });
}

/** New raw exits require proof; legacy mappings are replayed independently. */
export function unprocessedMessages(
  store: Store,
  sessionID: string,
  messages: AgentMessage[],
): Set<AgentMessage> {
  const sources = completedProofs(store, sessionID).flatMap((ref) =>
    proofSources(store, ref, sessionID, store.sequence),
  );
  const processed = new Set(sources.map((s) => s.identity_hash));
  const sourceIDs = new Set(sources.map((s) => s.id));
  for (const event of store.events("main.message"))
    if (event.scope.session_id === sessionID && !sourceIDs.has(event.event_id))
      processed.delete(
        authenticatedIdentityHash(
          store,
          store.read<AgentMessage>(event.payload),
        ),
      );
  const pinned = new Set(
    messages.filter(
      (m) =>
        m.role !== "system" &&
        !processed.has(authenticatedIdentityHash(store, m)),
    ),
  );
  // Preserve whole call/result protocol groups, even when only one side is pinned.
  for (const message of messages)
    if (message.role === "assistant") {
      const ids = message.content.flatMap((p) =>
        p.type === "toolCall" ? [p.id] : [],
      );
      const results = messages.filter(
        (m) => m.role === "toolResult" && ids.includes(m.toolCallId),
      );
      if (pinned.has(message) || results.some((m) => pinned.has(m))) {
        pinned.add(message);
        results.forEach((m) => pinned.add(m));
      }
    }
  return pinned;
}

/** Validate completion in the same staged frame, including durable replay. */
export function validateMaintenanceFrame(
  store: Store,
  txn: JournalTransaction,
  records: Stored[],
) {
  const completed = new Map<string, string[]>();
  for (const cycle of records) {
    if (cycle.record_type !== "MaintenanceCycle") continue;
    const old = store.find<MaintenanceCycle>("MaintenanceCycle", cycle.id);
    if (
      old &&
      (old.source_manifest_ref.sha256 !== cycle.source_manifest_ref.sha256 ||
        old.base_authority_ref.sha256 !== cycle.base_authority_ref.sha256 ||
        (old.state === "COMPLETE" &&
          JSON.stringify({
            ...old,
            revision: cycle.revision,
            updated_at: cycle.updated_at,
          }) !== JSON.stringify(cycle)))
    )
      throw Error("MAINTENANCE_IDENTITY_IMMUTABLE");
    if (!old || cycle.state === "COMPLETE")
      verifyCycleSources(store, cycle, false);
    if (old && old.dispositions_ref.sha256 !== cycle.dispositions_ref.sha256) {
      const previous = store.read<Record<string, Disposition>>(
          old.dispositions_ref,
        ),
        next = store.read<Record<string, Disposition>>(cycle.dispositions_ref);
      for (const [id, decision] of Object.entries(next)) {
        if (JSON.stringify(previous[id]) === JSON.stringify(decision)) continue;
        const op = get<import("./contracts.ts").Operation>(
          store,
          records,
          "Operation",
          decision.operation_id,
        );
        const event = txn.log_records.find(
          (e) =>
            e.event_type === "memory.maintenance.decided" &&
            e.actor === "MASTER_UI" &&
            e.scope.session_id === cycle.session_id &&
            store.read<{ operation_id: string; proposal_id: string }>(e.payload)
              .operation_id === decision.operation_id &&
            store.read<{ proposal_id: string }>(e.payload).proposal_id === id,
        );
        if (
          !op ||
          op.state !== "SUCCEEDED" ||
          op.action.action !== "memory.maintenance.control" ||
          op.action.resource !== cycle.id ||
          op.scope.session_id !== cycle.session_id ||
          !event ||
          !op.receipt
        )
          throw Error("MAINTENANCE_DISPOSITION_NOT_ATOMIC");
      }
      if (Object.keys(previous).some((id) => !next[id]))
        throw Error("MAINTENANCE_DISPOSITION_REMOVED");
    }
    if (cycle.state !== "COMPLETE") {
      if (cycle.proof_ref || cycle.completion_journal_sequence)
        throw Error("MAINTENANCE_PREMATURE_PROOF");
      if (cycle.state === "SUPERSEDED") {
        const replacement = cycle.superseded_by
          ? get<MaintenanceCycle>(
              store,
              records,
              "MaintenanceCycle",
              cycle.superseded_by,
            )
          : undefined;
        if (
          !replacement ||
          replacement.state !== "COMPLETE" ||
          replacement.session_id !== cycle.session_id ||
          !cycleManifest(store, cycle).sources.every((source) =>
            verifyCycleSources(store, replacement, false).sources.some(
              (other) =>
                other.id === source.id &&
                other.identity_hash === source.identity_hash,
            ),
          )
        )
          throw Error("MAINTENANCE_INVALID_REPLACEMENT");
      }
      continue;
    }
    if (!cycle.proof_ref || cycle.completion_journal_sequence !== txn.sequence)
      throw Error("MAINTENANCE_COMPLETION_NOT_ATOMIC");
    const proof = store.read<CycleProof>(cycle.proof_ref);
    const owner = get<Owner>(store, records, cycle.owner_type, cycle.owner_id);
    if (
      !owner ||
      (!["COMMITTED", "APPLIED"].includes(owner.state) &&
        !(
          cycle.summary_state === "NOT_REQUIRED" &&
          cycleManifest(store, cycle).sources.length > 0 &&
          withdrawnCycleSources(store, cycle).length ===
            cycleManifest(store, cycle).sources.length
        )) ||
      proof.journal_sequence !== txn.sequence ||
      proof.cycle_id !== cycle.id ||
      proof.manifest_ref.sha256 !== cycle.source_manifest_ref.sha256 ||
      proof.dispositions_ref.sha256 !== cycle.dispositions_ref.sha256 ||
      hash(JSON.stringify(owner)) !== proof.owner_ref.sha256
    )
      throw Error("MAINTENANCE_COMPLETION_NOT_ATOMIC");
    // Replay uses immutable source identity, not a later withdrawal state.
    const checked = requirements(store, cycle, records);
    const jobs = checked.jobs;
    if (
      JSON.stringify(checked.withdrawn) !==
        JSON.stringify(proof.withdrawn_source_ids ?? []) ||
      JSON.stringify(checked.withdrawn) !==
        JSON.stringify(cycle.withdrawn_source_ids ?? [])
    )
      throw Error("MAINTENANCE_WITHDRAWAL_PROOF_MISMATCH");
    if (
      checked.missing ||
      JSON.stringify(jobs.map((j) => j.id)) !==
        JSON.stringify(cycle.extraction_job_ids) ||
      jobs.some((j) => j.state !== "SUCCEEDED" || !j.merged) ||
      jobs.some(
        (j) =>
          !proof.extraction_refs.some(
            (ref) => ref.sha256 === hash(JSON.stringify(j)),
          ),
      )
    )
      throw Error("MAINTENANCE_REQUIRED_STAGE_MISSING");
    const dispositions = store.read<Record<string, Disposition>>(
      cycle.dispositions_ref,
    );
    if (
      !checked.allWithdrawn &&
      proposalsForCycle(store, cycle, records).some(
        (p) =>
          !dispositions[p.id] ||
          dispositions[p.id].action === "defer" ||
          dispositions[p.id].resolved === false,
      )
    )
      throw Error("MAINTENANCE_UNRESOLVED_PROPOSAL");
    // Install only after the checked completion frame is durable. The empty
    // lookup key supports a failed owner whose frozen manifest had no sources.
    completed.set(cycle.id, [
      "",
      ...checked.sources.map((source) => source.id),
    ]);
  }
  return completed;
}
