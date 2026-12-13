/** Host-only read selection. This receipt never changes raw coverage or World. */
import type {
  Consciousness,
  MemoryDeltaReceipt,
  MemoryItemState,
  ObjectRef,
  OperationLogRecord,
  WorkItem,
} from "./contracts.ts";
import type { MemoryDeltaResult } from "./memory-state.ts";
import { hash, now, type Store } from "./store.ts";
import {
  listSources,
  logSourceDocument,
  readSource,
  type SourceListOptions,
  type SourceRead,
  type SourceRef,
} from "./memory-sources.ts";
import { worldSnapshot } from "./world-recall.ts";

export const SUPPLEMENT_POLICY = "maintenance-supplements-v1";
const SELECTION_POLICY = "durable-item-lineage-v1";
export type SupplementEntry = {
  ref: SourceRef;
  role:
    | "current_original"
    | "task_original"
    | "effective_world"
    | "older_original"
    | "world_evidence";
  status: string;
  reason: string;
  required: boolean;
  item_ids: string[];
  provenance?: string;
  original_event_ids: string[];
  body_hash?: string;
  slices: { offset: number; end: number; ref: ObjectRef }[];
  next_offset: number | null;
  complete: boolean;
};
type Range = {
  options: SourceListOptions;
  cursor: string | null;
  done: boolean;
  pending: SourceRead[];
  reason: string;
  pages: {
    range: ReturnType<typeof listSources>["range"];
    coverage: ReturnType<typeof listSources>["coverage"];
    status: string;
  }[];
};
export type MaintenanceSupplements = {
  policy: typeof SUPPLEMENT_POLICY;
  /** Optional on old frozen receipts; their selected ranges are never rebuilt. */
  selection_policy?: typeof SELECTION_POLICY;
  state: "SELECTING" | "READING" | "COMPLETE";
  session_id: string;
  source_end: number;
  journal_sequence: number;
  selection_hash: string;
  ranges: Range[];
  entries: SupplementEntry[];
  entities: { id: string; names: string[] }[];
  item_links: {
    item_id: string;
    source_ids: string[];
    task_ids: string[];
    entity_ids: string[];
    lineage_receipt_ids?: string[];
    origin_ref?: ObjectRef;
  }[];
  observations: { source_id: string; status: string; reason: string }[];
};
export type SupplementFragment = Omit<
  SupplementEntry,
  "slices" | "next_offset"
> & {
  offset: number;
  end: number;
  text: string;
};
const kinds = ["input.accepted", "execution.finished", "feedback.delivered"];
const normalized = (s: string) => s.normalize("NFKC").toLocaleLowerCase();
const mentions = (s: string, names: string[]) =>
  names.some((n) => n.length > 1 && normalized(s).includes(normalized(n)));

/** Latest activity sources replace one another. Discovery instead follows the
 * immutable admission snapshot and committed delta receipts for this identity.
 * Both are existing journal authority, indexed without scanning all Log bodies.
 * No new lifecycle metadata or writer is needed, including after cold replay. */
export function itemLineage(
  store: Store,
  sessionID: string,
  item: WorkItem,
  sourceEnd: number,
) {
  const withinBoundary = (id: string) => {
    const event = store.eventById(id);
    return event?.scope.session_id === sessionID && event.sequence <= sourceEnd;
  };
  const receipts = store
    .indexed<MemoryDeltaReceipt>("MemoryDeltaReceipt", "target_id", [
      item.item_id,
    ])
    .filter(
      (r) =>
        r.session_id === sessionID &&
        r.target_kind === "item" &&
        r.actual_revision <= (item.revision ?? 1) &&
        r.source_event_ids.every(withinBoundary),
    );
  const first = store.firstSequence("MemoryItemState", item.item_id);
  const snapshot = store.projectionFrames[first - 1]?.mutations.find(
    (m) => m.object_type === "MemoryItemState" && m.object_id === item.item_id,
  )?.snapshot;
  const origin = snapshot ? store.read<MemoryItemState>(snapshot) : undefined;
  const eligibleOrigin =
    origin?.session_id === sessionID &&
    (origin.item.revision ?? 1) <= (item.revision ?? 1) &&
    (origin.item.source_event_ids ?? []).every(withinBoundary);
  const versions = [
    item,
    ...(eligibleOrigin ? [origin.item] : []),
    ...receipts.map(
      (r) => store.read<MemoryDeltaResult>(r.result_ref).post_state,
    ),
  ];
  return {
    source_ids: [
      ...new Set(
        [
          ...versions.flatMap((i) => i.source_event_ids ?? []),
          ...receipts.flatMap((r) => r.source_event_ids),
        ].filter(withinBoundary),
      ),
    ],
    task_ids: [...new Set(versions.flatMap((i) => i.task_refs))],
    lineage_receipt_ids: receipts.map((r) => r.id),
    ...(eligibleOrigin ? { origin_ref: snapshot } : {}),
  };
}

/** Freeze every initial range/cursor before reading its first original. Selection
 * is anchored in current input, item source identity, task identity and World
 * evidence. A session-only all-history scan is deliberately not a fallback. */
export function createMaintenanceSupplements(
  store: Store,
  cs: Consciousness,
  delta: OperationLogRecord[],
  sourceEnd: number,
): MaintenanceSupplements {
  const world = worldSnapshot(store, now());
  const current = delta.map((e) => logSourceDocument(store, e.event_id));
  const originals = current.flatMap((row) =>
    row.original_event_ids.flatMap((originalID) => {
      const original = logSourceDocument(store, originalID);
      // Feedback Inputs and Main user projections are derivatives. Follow only
      // their authenticated typed original IDs, never an arbitrary CAS pointer.
      return original.status === "derived" &&
        original.original_event_ids.some((id) => id !== originalID)
        ? original.original_event_ids.map((id) => logSourceDocument(store, id))
        : [original];
    }),
  );
  const deltaText = current.map((r) => r.body ?? "").join("\n");
  const itemLinks = cs.items
    .filter((i) => (i.state ?? "OPEN") === "OPEN")
    .map((i) => ({
      item: i,
      lineage: itemLineage(store, cs.session_id, i, sourceEnd),
    }))
    .map(({ item: i, lineage }) => ({
      item_id: i.item_id,
      ...lineage,
      entity_ids: world.entities
        .filter(
          (e) =>
            world.facts.some(
              (f) =>
                f.subject_id === e.id &&
                f.evidence_event_ids.some((id) =>
                  lineage.source_ids.includes(id),
                ),
            ) ||
            mentions(i.obligation_scope ?? "", [
              e.display_name,
              ...e.aliases,
            ]) ||
            (mentions(deltaText, [e.display_name, ...e.aliases]) &&
              mentions(i.summary, [e.display_name, ...e.aliases])),
        )
        .map((e) => e.id),
    }));
  const linkedIDs = new Set([
    ...current.flatMap((r) => r.original_event_ids),
    ...itemLinks.flatMap((i) => i.source_ids),
  ]);
  const entityIDs = new Set([
    ...world.entities
      .filter((e) => mentions(deltaText, [e.display_name, ...e.aliases]))
      .map((e) => e.id),
    ...itemLinks.flatMap((i) => i.entity_ids),
    ...world.facts
      .filter((f) => f.evidence_event_ids.some((id) => linkedIDs.has(id)))
      .map((f) => f.subject_id),
  ]);
  const entities = world.entities
    .filter((e) => entityIDs.has(e.id))
    .map((e) => ({ id: e.id, names: [e.display_name, ...e.aliases] }));
  const options: { options: SourceListOptions; reason: string }[] =
    entities.map((e) => ({
      options: { source: "world", subject: e.id },
      reason: "effective World for delta/item entity",
    }));
  const tasks = [
    ...new Set([
      ...delta.flatMap((e) => (e.scope.task_id ? [e.scope.task_id] : [])),
      ...originals.flatMap((r) => (r.task_id ? [r.task_id] : [])),
      ...itemLinks.flatMap((i) => i.task_ids),
    ]),
  ];
  for (const task of tasks)
    options.push({
      options: {
        source: "log",
        task_id: task,
        session_id: cs.session_id,
        event_kinds: kinds,
      },
      reason: "typed originals for linked task",
    });
  const anchors = [...linkedIDs].flatMap((id) => {
    const e = store.eventById(id);
    return e?.scope.session_id === cs.session_id ? [e.sequence] : [];
  });
  // Stable item lineage bounds an older range, even when its old constraint was
  // omitted from the summary. No summary-keyword query or PG is involved.
  if (itemLinks.some((i) => i.source_ids.length) && anchors.length)
    options.push({
      options: {
        source: "log",
        session_id: cs.session_id,
        after_sequence: Math.max(0, Math.min(...anchors) - 1),
        event_kinds: kinds,
      },
      reason: "bounded item lineage range",
    });
  // A newly mentioned known entity uses its earliest authenticated World evidence
  // as its lower bound; unrelated sessions and later appends stay outside it.
  else if (entities.length) {
    const starts = world.facts
      .filter((f) => entityIDs.has(f.subject_id))
      .flatMap((f) => f.evidence_event_ids)
      .flatMap((id) => {
        const e = store.eventById(id);
        return e?.scope.session_id === cs.session_id ? [e.sequence] : [];
      });
    if (starts.length)
      options.push({
        options: {
          source: "log",
          session_id: cs.session_id,
          after_sequence: Math.max(0, Math.min(...starts) - 1),
          event_kinds: kinds,
        },
        reason: "bounded entity evidence range",
      });
  }
  const ranges = options.map(({ options, reason }) => {
    const page = listSources(store, { ...options, limit: 20, scan_limit: 100 });
    return {
      options,
      reason,
      cursor: page.next_cursor,
      done: !page.next_cursor,
      pending: page.rows,
      pages: [
        { range: page.range, coverage: page.coverage, status: page.status },
      ],
    };
  });
  const state: MaintenanceSupplements = {
    policy: SUPPLEMENT_POLICY,
    selection_policy: SELECTION_POLICY,
    state: "SELECTING",
    session_id: cs.session_id,
    source_end: sourceEnd,
    journal_sequence: store.sequence,
    selection_hash: hash(
      JSON.stringify({
        selection_policy: SELECTION_POLICY,
        options,
        entities,
        itemLinks,
        sourceEnd,
      }),
    ),
    ranges,
    entries: [],
    entities,
    item_links: itemLinks,
    observations: options.length
      ? []
      : [
          {
            source_id: cs.id,
            status: "not_selected",
            reason:
              "No authenticated older item lineage, linked task or known World entity range",
          },
        ],
  };
  for (const row of originals)
    addEntry(
      state,
      row,
      row.kind === "task" ? "task_original" : "current_original",
      true,
      "authenticated original of current delta",
    );
  return state;
}
function itemIDs(state: MaintenanceSupplements, row: SourceRead) {
  return state.item_links
    .filter(
      (i) =>
        i.source_ids.some((id) => row.original_event_ids.includes(id)) ||
        (!!row.task_id && i.task_ids.includes(row.task_id)) ||
        (!!row.fact && i.entity_ids.includes(row.fact.subject_id)) ||
        state.entities.some(
          (e) =>
            i.entity_ids.includes(e.id) && mentions(row.body ?? "", e.names),
        ),
    )
    .map((i) => i.item_id);
}
function addEntry(
  state: MaintenanceSupplements,
  row: SourceRead,
  role: SupplementEntry["role"],
  required: boolean,
  reason: string,
) {
  if (!row.ref) {
    if (required)
      throw Error(
        `SUPPLEMENT_REQUIRED_UNAVAILABLE:${row.event_id ?? row.fact_id}:${row.status}`,
      );
    return;
  }
  if (
    state.entries.some(
      (e) => e.ref.source === row.ref!.source && e.ref.id === row.ref!.id,
    )
  )
    return;
  state.entries.push({
    ref: row.ref,
    role,
    status: row.status,
    reason,
    required,
    item_ids: itemIDs(state, row),
    provenance: row.provenance,
    original_event_ids: row.original_event_ids,
    body_hash: row.body_hash,
    slices: [],
    next_offset: 0,
    complete: false,
  });
}
/** Persist after every page/slice. A restart resumes the exact selected refs and
 * frozen cursors; unavailable required originals remain visibly unfinished. */
export function readMaintenanceSupplements(
  store: Store,
  initial: MaintenanceSupplements,
  checkpoint: (state: MaintenanceSupplements) => void,
): MaintenanceSupplements {
  const state = structuredClone(initial);
  if (state.policy !== SUPPLEMENT_POLICY)
    throw Error("SUPPLEMENT_POLICY_RECOVERY_MISMATCH");
  if (state.state === "COMPLETE") return state;
  checkpoint(state);
  for (const range of state.ranges) {
    for (;;) {
      if (range.pages.some((page) => page.coverage.unavailable_ids.length)) {
        checkpoint(state);
        throw Error("SUPPLEMENT_RANGE_UNAVAILABLE");
      }
      for (const meta of range.pending) {
        if (
          meta.log_sequence !== undefined &&
          meta.log_sequence > state.source_end
        )
          continue;
        // Listing is metadata, never claim that its one-byte probe read a body.
        const linked = state.item_links.some(
          (i) =>
            i.source_ids.some((id) => meta.original_event_ids.includes(id)) ||
            (!!meta.task_id && i.task_ids.includes(meta.task_id)),
        );
        const world = meta.source === "world";
        const row = meta.ref ? readSource(store, meta.ref, 0, 4000) : meta;
        const selectionBody =
          row.source === "log" && row.event_id
            ? logSourceDocument(store, row.event_id).body
            : row.body;
        const entity = state.entities.some((e) =>
          mentions(selectionBody ?? "", e.names),
        );
        const taskRange = !!range.options.task_id;
        if (world || linked || entity || taskRange) {
          addEntry(
            state,
            row,
            world
              ? "effective_world"
              : row.kind === "task"
                ? "task_original"
                : "older_original",
            world ? row.provenance === "MASTER" : linked || taskRange || entity,
            range.reason,
          );
          if (world)
            for (const original of row.original_event_ids)
              addEntry(
                state,
                logSourceDocument(store, original),
                "world_evidence",
                row.provenance === "MASTER",
                "original evidence of selected World fact",
              );
        }
      }
      range.pending = [];
      checkpoint(state);
      if (range.done) break;
      const page = listSources(store, {
        ...range.options,
        cursor: range.cursor,
        limit: 20,
        scan_limit: 100,
      });
      if (page.next_cursor === range.cursor)
        throw Error("SUPPLEMENT_ENUMERATION_NO_PROGRESS");
      range.cursor = page.next_cursor;
      range.done = !page.next_cursor;
      range.pending = page.rows;
      range.pages.push({
        range: page.range,
        coverage: page.coverage,
        status: page.status,
      });
      checkpoint(state);
    }
  }
  state.state = "READING";
  checkpoint(state);
  for (const entry of state.entries) {
    while (!entry.complete) {
      const offset = entry.next_offset ?? 0;
      const row = readSource(store, entry.ref, offset, 4000);
      entry.status = row.status;
      if (row.body === undefined || !["ready", "sliced"].includes(row.status)) {
        // Historical withdrawn/retired material is explicitly deferred, never
        // standing authority. Required missing/corrupt content blocks publication.
        if (
          ["withdrawn", "retired", "derived", "unsupported_source"].includes(
            row.status,
          ) ||
          !entry.required
        ) {
          state.observations.push({
            source_id: entry.ref.id,
            status: row.status,
            reason: "deferred: unavailable for current authority",
          });
          entry.complete = true;
          entry.next_offset = null;
          checkpoint(state);
          break;
        }
        checkpoint(state);
        throw Error(
          `SUPPLEMENT_REQUIRED_UNAVAILABLE:${entry.ref.id}:${row.status}`,
        );
      }
      if (entry.body_hash && entry.body_hash !== row.body_hash)
        throw Error("SUPPLEMENT_BODY_HASH_CHANGED");
      entry.body_hash = row.body_hash;
      entry.slices.push({
        offset,
        end: offset + Array.from(row.body).length,
        ref: store.put(row.body, "text/plain"),
      });
      entry.next_offset = row.next_offset ?? null;
      entry.complete = entry.next_offset === null;
      checkpoint(state);
    }
  }
  state.state = "COMPLETE";
  checkpoint(state);
  return state;
}
export function supplementFragments(
  store: Store,
  state: MaintenanceSupplements,
): SupplementFragment[] {
  if (state.state !== "COMPLETE") throw Error("SUPPLEMENT_UNFINISHED");
  return state.entries
    .filter((entry) => entry.role !== "current_original")
    .flatMap((entry) => {
      const { slices, next_offset: _n, ...metadata } = entry;
      return slices.map((slice) => ({
        ...metadata,
        offset: slice.offset,
        end: slice.end,
        text: store.bytes(slice.ref).toString(),
      }));
    });
}
/** Read receipts survive unchanged; current validity is independently checked. */
export function publicationStale(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /^(?:SUPPLEMENT_PUBLICATION_STALE(?::|$)|SUMMARY_CONSTRAINT_AUTHORITY_STALE$|SUMMARY_AUTHORITY_POLICY_REPLAN_REQUIRED$)/.test(
    message.replace(/^Error: /, ""),
  );
}

export function revalidateSupplements(
  store: Store,
  state: MaintenanceSupplements,
) {
  if (state.state !== "COMPLETE") throw Error("SUPPLEMENT_UNFINISHED");
  for (const e of state.entries.filter((e) => e.required && e.slices.length)) {
    const row = readSource(store, e.ref, 0, 1);
    // An unavailable original is not proof that authority changed. Keep the
    // frozen candidate repairable; do not escape missing/corrupt data by silently
    // starting a new selection that might omit it.
    if (
      !["ready", "sliced", "withdrawn", "retired"].includes(row.status) ||
      row.current?.evidence_status === "EVIDENCE_UNAVAILABLE"
    )
      throw Error(`SUPPLEMENT_REQUIRED_UNAVAILABLE:${e.ref.id}:${row.status}`);
    if (
      !["ready", "sliced"].includes(row.status) ||
      row.body_hash !== e.body_hash ||
      (e.ref.source === "world" &&
        (!row.current?.same_revision || !row.current.effective))
    )
      throw Error(`SUPPLEMENT_PUBLICATION_STALE:${e.ref.id}:${row.status}`);
  }
}
