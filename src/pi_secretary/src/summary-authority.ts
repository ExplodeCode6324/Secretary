/** Constraint authority is authenticated independently from model-visible text. */
import type { WorkItem } from "./contracts.ts";
import type { Store } from "./store.ts";
import { hash, now } from "./store.ts";
import {
  logSourceDocument,
  readSource,
  readWorldSource,
  type SourceRead,
  type SourceRef,
} from "./memory-sources.ts";
import { worldSnapshot, isCurrentFact } from "./world-recall.ts";
import type { SupplementFragment } from "./maintenance-supplements.ts";

export type SummaryAuthority = {
  id: string;
  kind: "MASTER_ORIGINAL" | "MASTER_WORLD" | "SETTINGS";
  ref?: SourceRef;
  item_ids: string[];
  original_event_ids: string[];
  semantic_at: string;
  scope: string;
  text_hash: string;
  /** Only settings have host-authenticated text without a source-layer ref. */
  settings_text?: string;
};
export type ConstraintChange = {
  item_id: string;
  constraint: string;
  source_quote: string;
  source_ref?: string;
  authority?: SummaryAuthority;
};
function oldWorldEvidence(store: Store, source: SourceRead) {
  const snapshot = worldSnapshot(store, now());
  const evidence = new Set(source.original_event_ids);
  return snapshot.facts.some(
    (f) =>
      f.evidence_event_ids.some((id) => evidence.has(id)) &&
      (!isCurrentFact(f, snapshot, now()) || f.evidence_status !== "ACTIVE"),
  );
}
function authenticMasterEvidence(store: Store, eventID: string) {
  const original = logSourceDocument(store, eventID);
  if (
    original.provenance === "MASTER" &&
    original.status === "ready" &&
    !!original.body
  )
    return true;
  const event = store.eventById(eventID);
  if (
    event?.event_type !== "world.owner_requested" ||
    event.actor !== "MASTER_UI"
  )
    return false;
  try {
    store.bytes(event.payload);
    return true;
  } catch {
    return false;
  }
}
function authorityFor(
  store: Store,
  row: SourceRead,
  items: WorkItem[],
  itemIDs: string[],
): SummaryAuthority | null {
  if (
    !row.ref ||
    !["ready", "sliced"].includes(row.status) ||
    row.provenance !== "MASTER" ||
    !row.body_hash
  )
    return null;
  if (row.source === "world") {
    if (!row.current?.constraint_authority || !row.fact) return null;
    // A committed assertion still needs authentic Master original evidence. A
    // caller cannot turn a Task quote into Master authority by labelling a fact.
    if (
      !row.original_event_ids.length ||
      !row.original_event_ids.every((id) => {
        return authenticMasterEvidence(store, id);
      })
    )
      return null;
  } else if (oldWorldEvidence(store, row)) return null;
  return {
    id: row.ref.id,
    kind: row.source === "world" ? "MASTER_WORLD" : "MASTER_ORIGINAL",
    ref: row.ref,
    item_ids: itemIDs.filter((id) => items.some((i) => i.item_id === id)),
    original_event_ids: row.original_event_ids,
    semantic_at: row.fact?.observed_at ?? row.occurred_at ?? "",
    scope: row.fact
      ? `${row.fact.subject_id}:${row.fact.predicate_key}`
      : (row.scope?.session_id ?? ""),
    text_hash: row.body_hash,
  };
}
export function summaryAuthorities(
  store: Store,
  items: WorkItem[],
  sourceIDs: string[],
  supplements: SupplementFragment[] = [],
  settings?: unknown,
): SummaryAuthority[] {
  const entries = new Map<string, SummaryAuthority>();
  for (const id of sourceIDs) {
    const row = logSourceDocument(store, id);
    // The current authenticated delta retains its existing same-session path.
    const authority = authorityFor(
      store,
      row,
      items,
      items.map((i) => i.item_id),
    );
    if (authority) entries.set(authority.id, authority);
  }
  for (const s of supplements) {
    const row = readSource(store, s.ref, 0, 1);
    const authority = authorityFor(store, row, items, s.item_ids);
    if (authority && !entries.has(authority.id))
      entries.set(authority.id, authority);
  }
  const changes = settings as
    | { instructions?: { content?: unknown } | null; world?: unknown[] }
    | undefined;
  if (changes?.instructions || changes?.world?.length) {
    const text = JSON.stringify({
      instructions: changes.instructions ?? null,
      world: changes.world ?? [],
    });
    entries.set("settings_changes", {
      id: "settings_changes",
      kind: "SETTINGS",
      item_ids: items.map((i) => i.item_id),
      original_event_ids: [],
      semantic_at: now(),
      scope: "authenticated Settings application",
      text_hash: hash(text),
      settings_text: text,
    });
  }
  return [...entries.values()];
}
function authentic(store: Store, a: SummaryAuthority): SourceRead | null {
  if (!a.ref) return null;
  const source = readSource(store, a.ref, 0, 4000);
  if (
    source.body_hash !== a.text_hash ||
    source.provenance !== "MASTER" ||
    !["ready", "sliced"].includes(source.status)
  )
    return null;
  if (a.kind === "MASTER_WORLD") {
    if (
      !source.current?.constraint_authority ||
      !source.original_event_ids.every((id) => {
        return authenticMasterEvidence(store, id);
      })
    )
      return null;
  } else if (oldWorldEvidence(store, source)) return null;
  return source;
}
const retracts = (text: string) =>
  !/(?:do not|don't|must not|never|不要|不许|禁止|不可|不得).{0,24}(?:retract|withdraw|revoke|cancel|replace|change|remove|取消|撤销|撤回|改为|修改|取代|替换)/iu.test(
    text,
  ) &&
  /(?:取消|撤销|撤回|废止|不再|改为|改成|更正|取代|替换|修正|不必|无需|改到|切换|retract|withdraw|revoke|cancel|no longer|replace|correct|instead|change|supersede|remove)/iu.test(
    text,
  );
function literalAddition(change: ConstraintChange) {
  const position = change.source_quote.indexOf(change.constraint);
  return (
    position >= 0 &&
    !/(?:no longer|do not|don't|must not|不再|无需|不用|取消|撤销)\s*$/iu.test(
      change.source_quote.slice(0, position),
    )
  );
}

/** A genuine literal World quote can still lack ANY item scope. Recognizing
 * this specific rejection does not grant a write or create an item link. */
export function readOnlyWorldAddition(
  store: Store,
  change: ConstraintChange,
  source: SummaryAuthority,
  fragment: string,
) {
  return (
    source.kind === "MASTER_WORLD" &&
    source.item_ids.length === 0 &&
    source.id === change.source_ref &&
    !!change.constraint.trim() &&
    fragment.includes(change.source_quote) &&
    literalAddition(change) &&
    !!authentic(store, source)
  );
}

/** Current raw Master text retains the summary's semantic interpretation
 * contract. Historical supplements keep the stricter scoped/literal contract;
 * merely placing their text beside a raw source never upgrades their authority. */
export function authorizeConstraint(
  store: Store,
  change: ConstraintChange,
  operation: "add" | "retract",
  authorities: SummaryAuthority[],
  visible: Map<string, string>,
  item: Pick<WorkItem, "semantic_at">,
  currentRawIDs: ReadonlySet<string> = new Set(),
): SummaryAuthority | null {
  const eligible = authorities.filter(
    (a) =>
      (!change.source_ref || a.id === change.source_ref) &&
      (a.item_ids.includes(change.item_id) ||
        (a.kind === "MASTER_ORIGINAL" && currentRawIDs.has(a.id))) &&
      !!visible.get(a.id)?.includes(change.source_quote),
  );
  for (const a of eligible) {
    if (a.kind !== "SETTINGS" && !authentic(store, a)) continue;
    if (
      operation === "retract" &&
      a.kind === "MASTER_ORIGINAL" &&
      item.semantic_at &&
      a.semantic_at < item.semantic_at
    )
      continue;
    if (a.kind === "MASTER_ORIGINAL" && currentRawIDs.has(a.id)) {
      // The quote must be real original text, not forged wrapper metadata or
      // a Task/tool quote that happens to be visible in the same request.
      const original = logSourceDocument(store, a.id);
      if (change.source_quote && original.body?.includes(change.source_quote))
        return a;
      continue;
    }
    if (operation === "add" && !literalAddition(change)) continue;
    if (operation === "retract") {
      if (a.kind === "MASTER_WORLD") {
        const row = authentic(store, a)!;
        const old = row.fact?.replaces_id
          ? readWorldSource(store, row.fact.replaces_id, { length: 4000 })
          : null;
        // Replacement only applies to the named prior fact value. Merely reading
        // a current fact cannot authorize an unrelated removal.
        if (
          !(old?.body && change.constraint === old.body) &&
          !(
            retracts(change.source_quote) &&
            change.source_quote.includes(change.constraint)
          )
        )
          continue;
      } else if (a.kind === "SETTINGS") {
        // Host-authenticated Settings changes retain their distinct correction
        // semantics (their structured replacement often omits the old value).
        if (!a.settings_text || !a.settings_text.includes(change.source_quote))
          continue;
      } else if (
        !retracts(change.source_quote) ||
        !change.source_quote.includes(change.constraint)
      )
        continue;
    }
    return a;
  }
  return null;
}
/** Repeat current validity at the atomic publication boundary; item revisions
 * and Settings compare-and-swap remain enforced by their existing merge paths. */
export function revalidateConstraintChanges(
  store: Store,
  changes: ConstraintChange[] = [],
) {
  for (const c of changes) {
    if (!c.authority) throw Error("SUMMARY_CONSTRAINT_AUTHORITY_MISSING");
    if (c.authority.kind !== "SETTINGS") {
      const a = c.authority;
      const unavailable = (s: SourceRead) =>
        [
          "missing_cas",
          "corrupt_cas",
          "unavailable",
          "missing_event",
          "missing_fact",
        ].includes(s.status);
      let source: SourceRead | null;
      try {
        source = a.ref ? readSource(store, a.ref, 0, 1) : null;
      } catch (error) {
        if (
          error instanceof Error &&
          error.message === "SOURCE_IDENTITY_MISMATCH"
        )
          throw Error("SUMMARY_CONSTRAINT_AUTHORITY_STALE");
        throw error;
      }
      if (source && unavailable(source))
        throw Error("SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE");
      if (
        source?.status === "withdrawn" ||
        source?.status === "retired" ||
        (source?.current &&
          (!source.current.same_revision ||
            source.current.status !== "LIVE" ||
            source.current.evidence_status === "EVIDENCE_WITHDRAWN"))
      )
        throw Error("SUMMARY_CONSTRAINT_AUTHORITY_STALE");
      if (source?.current?.evidence_status === "EVIDENCE_UNAVAILABLE")
        throw Error("SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE");
      for (const id of a.original_event_ids) {
        const event = store.eventById(id);
        if (event?.event_type === "world.owner_requested") {
          try {
            store.bytes(event.payload);
          } catch {
            throw Error("SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE");
          }
        } else if (unavailable(logSourceDocument(store, id))) {
          throw Error("SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE");
        }
      }
      if (!authentic(store, a))
        throw Error("SUMMARY_CONSTRAINT_AUTHORITY_STALE");
    }
  }
}
