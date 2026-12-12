/** A field receipt does not rewrite the original obligation, summary or
 * activity. Tell readers which claim changed, including after a later progress
 * receipt. Never infer replacements by searching for words in another field. */
import type {
  AlignmentFinding,
  MemoryDeltaReceipt,
  WorkItem,
} from "./contracts.ts";
import type { AlignmentProposal } from "./memory-alignment-contract.ts";
import { summaryEdit } from "./alignment-summary.ts";
import { logSourceDocument } from "./memory-sources.ts";
import { now, type Store } from "./store.ts";
import { worldConflicts } from "./world-accept.ts";
import { currentFactPredicate, worldSnapshot } from "./world-recall.ts";

/** Compare the adopted field only. A list entry can move, and a removal
 * remains in effect while its old value is absent. */
export function fieldPresent(
  item: WorkItem,
  patch: NonNullable<AlignmentProposal["patch"]>,
) {
  const { field, value, preimage } = patch;
  if (field === "source_refs") return false;
  if (field === "summary") return item.summary === value;
  return value === null
    ? typeof preimage === "string" &&
        !!preimage &&
        !item[field].includes(preimage)
    : typeof value === "string" && item[field].includes(value);
}

// One lazy snapshot per synchronous read. Never carry freshness or evidence
// status across requests, and do no World work for Log-only corrections.
function worldEvidence(store: Store) {
  let active: Map<string, number> | undefined;
  return (id: string, revision: number) => {
    if (!active) {
      const at = now();
      const view = worldSnapshot(store, at);
      const current = currentFactPredicate(view, at);
      const conflicts = new Set(
        worldConflicts(view.facts, at).flatMap((g) => g.fact_ids),
      );
      active = new Map();
      for (const fact of view.facts)
        if (
          fact.source_kind === "MASTER" &&
          !fact.stale &&
          fact.evidence_status === "ACTIVE" &&
          current(fact) &&
          !conflicts.has(fact.id)
        )
          active.set(fact.id, fact.revision);
    }
    return active.get(id) === revision;
  };
}

/** Only an explicit read-only recheck retains the adoption while its
 * verdict is pending or uncertain. A historical receipt on a lost, replaced
 * or superseded claim is not by itself evidence of current adoption. */
export function retainsAdoption(store: Store, f: AlignmentFinding) {
  return (
    f.state === "ADOPTED" ||
    ((f.state === "PENDING_FORWARD_CHECK" || f.state === "UNRESOLVED") &&
      !!f.mutation_receipt_id &&
      store.read<{ recheck_receipt_id?: string }>(f.details_ref)
        .recheck_receipt_id === f.mutation_receipt_id)
  );
}

function* corrections(
  store: Store,
  sessionID: string,
  item: WorkItem,
  activeWorld = worldEvidence(store),
) {
  const findings = store.indexed<AlignmentFinding>(
    "AlignmentFinding",
    "target_id",
    [item.item_id],
  );
  const seen = new Set<string>();
  for (const f of findings.sort(
    (a, b) => (b.target_revision ?? 0) - (a.target_revision ?? 0),
  )) {
    if (
      f.target_kind !== "item" ||
      f.session_id !== sessionID ||
      f.provenance !== "MASTER" ||
      !f.mutation_receipt_id ||
      !f.target_revision ||
      f.target_revision > (item.revision ?? 1) ||
      !retainsAdoption(store, f)
    )
      continue;
    const receipt = store.get<MemoryDeltaReceipt>(
      "MemoryDeltaReceipt",
      f.mutation_receipt_id,
    );
    if (
      receipt.origin !== "ALIGNMENT" ||
      receipt.actor !== "HOST" ||
      receipt.session_id !== sessionID ||
      receipt.target_kind !== "item" ||
      receipt.target_id !== item.item_id ||
      receipt.actual_revision !== f.target_revision ||
      (receipt.change !== "field_patch" && receipt.change !== "waiting") ||
      receipt.alignment_finding_id !== f.id ||
      !receipt.payload_ref
    )
      continue;
    const { patch, source_quote, resolution } = store.read<
      Pick<AlignmentProposal, "patch" | "resolution"> & { source_quote: string }
    >(receipt.payload_ref);
    if (!patch || patch.field === "source_refs") continue;
    if (
      receipt.change === "waiting" &&
      (patch.field !== "summary" ||
        !resolution?.summary_from ||
        resolution.summary_from !== patch.replace?.from ||
        patch.replace.to !== source_quote ||
        !summaryEdit({ patch, quote: source_quote }))
    )
      continue;
    const { field, preimage, value } = patch;
    if (
      (typeof preimage !== "string" && preimage !== null) ||
      (typeof value !== "string" && value !== null)
    )
      continue;
    const key = JSON.stringify([field, value ?? preimage]);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!fieldPresent(item, patch)) continue;
    const ref = f.source_refs[0];
    if (!ref) continue;
    let active = false;
    if (ref.source === "world") {
      active = activeWorld(ref.id, ref.revision);
    } else {
      const row = logSourceDocument(store, ref.id);
      active =
        row.status === "ready" &&
        row.provenance === "MASTER" &&
        row.ref?.payload_hash === ref.payload_hash;
    }
    yield {
      field,
      preimage,
      value,
      active,
      edit:
        field === "summary" && typeof source_quote === "string"
          ? summaryEdit({ patch, quote: source_quote })
          : undefined,
      source: ref.source,
      source_id: ref.id,
      semantic_at: receipt.semantic_at,
      sequence: f.source_sequence,
    };
  }
}

// An older/equal original cannot undo the very replacement already verified
// against it. Do not compare to the item's activity watermark: a different
// surviving qualifier can legitimately predate newer progress.
export function reversesFieldCorrection(
  store: Store,
  sessionID: string,
  item: WorkItem,
  patch: NonNullable<AlignmentProposal["patch"]>,
  sequence: number,
) {
  for (const c of corrections(store, sessionID, item)) {
    if (!c.active || c.field !== patch.field || sequence > c.sequence) continue;
    if (
      typeof c.preimage === "string" &&
      patch.value === c.preimage &&
      (patch.preimage === c.value || patch.preimage === null)
    )
      return true;
    if (
      typeof c.value === "string" &&
      patch.preimage === c.value &&
      patch.value === null
    )
      return true;
  }
  return false;
}

/** Bounded read-only context. No quote from an unavailable or superseded
 * source is promoted. The full identity and proof remain in the ledger. */
export function fieldContext(
  store: Store,
  sessionID: string,
  items: WorkItem[],
  limit = 4096,
) {
  const rows: object[] = [];
  const result = {
    field_corrections: {
      guidance:
        "MASTER evidence adopted for this claim only. Use the replacement over older duplicates in summaries, original obligation_scope and history. Preserve other terms and exact scope for updates. Newer evidence and settings prevail. Recheck unavailable sources.",
      rows,
      truncated: false,
    },
  };
  const activeWorld = worldEvidence(store);
  for (const item of items)
    for (const c of corrections(store, sessionID, item, activeWorld)) {
      rows.push({
        item_id: item.item_id,
        field: c.field,
        source: c.source,
        source_id: c.source_id,
        semantic_at: c.semantic_at,
        ...(c.active
          ? {
              superseded: c.edit?.from ?? c.preimage,
              replacement: c.edit?.to ?? c.value,
            }
          : { status: "RECHECK_SOURCE" }),
      });
      if (Buffer.byteLength(JSON.stringify(result)) > limit) {
        rows.pop();
        result.field_corrections.truncated = true;
        return rows.length
          ? result
          : {
              field_corrections: {
                truncated: true,
                verify: "memory_state and memory_read",
              },
            };
      }
    }
  return rows.length ? result : {};
}
