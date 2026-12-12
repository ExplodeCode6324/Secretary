import type { App } from "./app.ts";
import type {
  Consciousness,
  MemoryCommitment,
  MemoryDeltaReceipt,
  WorkItem,
} from "./contracts.ts";
import { memoryItems, queryMemoryState } from "./memory-state.ts";
import { migrateCommitments } from "./memory.ts";
import { ApiError } from "./api/protocol.ts";

/** Owner-only observation: no prompt bodies, record writes, retention touches or task advancement. */
export function memoryDiagnostics(app: App, q: URLSearchParams) {
  const store = app.store,
    sessionID = app.host.sessionID;
  const kind = q.get("kind"),
    state = q.get("state"),
    rawLimit = q.get("limit");
  if (
    (kind && !["item", "commitment"].includes(kind)) ||
    (state && !["OPEN", "COMPLETED", "CANCELLED"].includes(state)) ||
    (rawLimit && !/^(?:[1-9]|1[0-9]|20)$/.test(rawLimit))
  )
    throw new ApiError("INVALID_QUERY");
  let page: ReturnType<typeof queryMemoryState>;
  try {
    page = queryMemoryState(store, sessionID, {
      ...(kind ? { target_kind: kind as "item" | "commitment" } : {}),
      ...(state ? { state: state as "OPEN" | "COMPLETED" | "CANCELLED" } : {}),
      ...(q.get("id") ? { target_id: q.get("id")! } : {}),
      ...(q.get("cursor") ? { cursor: q.get("cursor")! } : {}),
      ...(rawLimit ? { limit: Number(rawLimit) } : {}),
    });
  } catch (error) {
    if (String(error).includes("MEMORY_STALE_CURSOR"))
      throw new ApiError("STALE_OR_INVALID_CURSOR", 409);
    throw error;
  }
  const cs = store.get<Consciousness>(
    "Consciousness",
    app.host.session.consciousness_id,
  );
  const allItems = new Map(memoryItems(store, cs).map((i) => [i.item_id, i])),
    allCommitments = new Map(migrateCommitments(cs).map((c) => [c.id, c]));
  const targets = page.results.map((row) => {
    const key = row as {
      target_kind: "item" | "commitment";
      target_id: string;
    };
    const target = (
      key.target_kind === "item"
        ? allItems.get(key.target_id)
        : allCommitments.get(key.target_id)
    ) as WorkItem | MemoryCommitment;
    const receipts = store
      .indexed<MemoryDeltaReceipt>("MemoryDeltaReceipt", "target_id", [
        key.target_id,
      ])
      .filter((r) => r.session_id === sessionID);
    const sourceIDs =
      target.source_event_ids ??
      ("source_batch" in target
        ? target.source_batch?.source_event_ids
        : undefined) ??
      [];
    return {
      kind: key.target_kind,
      id: key.target_id,
      state: target.state ?? "OPEN",
      progress: target.progress ?? "NONE",
      revision: target.revision ?? null,
      projected:
        key.target_kind === "item"
          ? cs.items.some((i) => i.item_id === key.target_id)
          : (cs.commitment_projection ?? []).some(
              (c) => c.id === key.target_id,
            ),
      last_activity_at: target.last_activity_at ?? null,
      semantic_at: target.semantic_at ?? null,
      source_event_ids: sourceIDs.slice(0, 20),
      source_events: sourceIDs.slice(0, 20).map((id) => {
        const e = store.eventById(id);
        return {
          id,
          actor: e?.actor ?? null,
          type: e?.event_type ?? null,
          occurred_at: e?.occurred_at ?? null,
        };
      }),
      source_refs: target.source_refs.slice(0, 20).map((r) => ({
        content_version: r.sha256,
        bytes: String(r.bytes),
        media_type: r.media_type,
      })),
      sources_truncated:
        sourceIDs.length > 20 || target.source_refs.length > 20,
      linkage: sourceIDs.length ? "sourced" : "legacy_unresolved",
      task_ids: target.task_refs.slice(0, 20),
      receipt_count: receipts.length,
      receipts: receipts.slice(-5).map((r) => ({
        id: r.id,
        operation_id: r.operation_id,
        actor: r.actor,
        origin: r.origin ?? null,
        alignment_finding_id: r.alignment_finding_id ?? null,
        change: r.change,
        expected_revision: r.expected_revision,
        actual_revision: r.actual_revision,
        source_event_ids: r.source_event_ids,
        semantic_at: r.semantic_at,
      })),
      receipts_truncated: receipts.length > 5,
    };
  });
  return {
    memory_state_capability_version: 1,
    consciousness_revision: cs.revision,
    total: page.total,
    next_cursor: page.next_cursor,
    targets,
  };
}

export function memoryReceiptDiagnostics(app: App, q: URLSearchParams) {
  const sessionID = app.host.sessionID,
    targetID = q.get("id"),
    rawLimit = q.get("limit");
  if (rawLimit && !/^(?:[1-9]|[1-9][0-9]|100)$/.test(rawLimit))
    throw new ApiError("INVALID_QUERY");
  const records = (
    targetID
      ? app.store.indexed<MemoryDeltaReceipt>(
          "MemoryDeltaReceipt",
          "target_id",
          [targetID],
        )
      : app.store.indexed<MemoryDeltaReceipt>(
          "MemoryDeltaReceipt",
          "session_id",
          [sessionID],
        )
  ).filter((r) => r.session_id === sessionID);
  let upper = records.length,
    offset = 0;
  if (q.get("cursor"))
    try {
      const c = JSON.parse(
        Buffer.from(q.get("cursor")!, "base64url").toString(),
      );
      if (
        c.session !== sessionID ||
        c.target !== targetID ||
        !Number.isSafeInteger(c.upper) ||
        c.upper < 0 ||
        c.upper > records.length ||
        !Number.isSafeInteger(c.offset) ||
        c.offset < 0 ||
        c.offset > c.upper ||
        c.boundary !== (records[c.upper - 1]?.id ?? null)
      )
        throw Error();
      upper = c.upper;
      offset = c.offset;
    } catch {
      throw new ApiError("STALE_OR_INVALID_CURSOR", 409);
    }
  const end = Math.min(upper, offset + Number(rawLimit ?? 50));
  return {
    memory_state_capability_version: 1,
    total: upper,
    receipts: records.slice(offset, end).map((r) => ({
      id: r.id,
      target_kind: r.target_kind,
      target_id: r.target_id,
      operation_id: r.operation_id,
      actor: r.actor,
      origin: r.origin ?? null,
      alignment_finding_id: r.alignment_finding_id ?? null,
      change: r.change,
      expected_revision: r.expected_revision,
      actual_revision: r.actual_revision,
      source_event_ids: r.source_event_ids,
      semantic_at: r.semantic_at,
    })),
    next_cursor:
      end < upper
        ? Buffer.from(
            JSON.stringify({
              session: sessionID,
              target: targetID,
              upper,
              offset: end,
              boundary: records[upper - 1]?.id ?? null,
            }),
          ).toString("base64url")
        : null,
  };
}
