import type {
  Consciousness,
  Input,
  Feedback,
  TaskResult,
  TaskPlan,
  Operation,
  Execution,
  TaskProposal,
  MemoryCommitment,
  MemoryItemState,
  MemoryDeltaReceipt,
  WorkItem,
  ObjectRef,
} from "./contracts.ts";
import { base, hash, id, revise, next, type Store } from "./store.ts";
import { stableID } from "./execution-utils.ts";
import { migrateCommitments } from "./memory.ts";

export const MEMORY_LIMITS = {
  targets: 4096,
  authorityBytes: 16 * 1024 * 1024,
  commitmentBytes: 512 * 1024,
  headerBytes: 32 * 1024,
  slots: 12,
  readBytes: 16 * 1024,
  readCount: 20,
} as const;
export type Delta = {
  target_kind: "item" | "commitment";
  target_id?: string;
  target_revision: number;
  change:
    | "create"
    | "progress"
    | "waiting"
    | "partial"
    | "complete"
    | "cancel"
    | "reopen";
  source_event_ids: string[];
  source_quote: string;
  interpretation: string;
  obligation_scope: string;
  residual_scope?: string;
  text?: string;
  task_refs?: string[];
};
export type DeltaContext = {
  sessionID: string;
  loopID: string;
  operationID: string;
};
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
const revision = (v: { revision?: number }) => v.revision ?? 1;
function fail(code: string, detail: object = {}): never {
  throw Error(`${code}: ${JSON.stringify(detail)}`);
}

export function memoryItems(store: Store, cs: Consciousness): WorkItem[] {
  const legacy = cs.legacy_items_ref
    ? store.read<WorkItem[]>(cs.legacy_items_ref)
    : [];
  const items = new Map(
    [...legacy, ...cs.items].map((i) => [i.item_id, structuredClone(i)]),
  );
  for (const r of store.indexed<MemoryItemState>(
    "MemoryItemState",
    "session_id",
    [cs.session_id],
  ))
    items.set(r.id, {
      ...structuredClone(r.item),
      state: r.state,
      revision: r.item.revision ?? r.revision,
    });
  return [...items.values()];
}

/** Pure, deterministic and bounded rendering; the full ledger is never a prompt. */
export function selectMemoryProjection(
  items: WorkItem[],
  commitments: MemoryCommitment[],
) {
  const order = (
    a: WorkItem | MemoryCommitment,
    b: WorkItem | MemoryCommitment,
  ) => {
    const priority = (x: WorkItem | MemoryCommitment) =>
      "constraints" in x && x.constraints.length
        ? 0
        : (x.state ?? "OPEN") === "OPEN"
          ? 1
          : 2;
    return (
      priority(a) - priority(b) ||
      (b.last_source_sequence ?? 0) - (a.last_source_sequence ?? 0) ||
      ("item_id" in a ? a.item_id : a.id).localeCompare(
        "item_id" in b ? b.item_id : b.id,
      )
    );
  };
  const selectedItems: WorkItem[] = [],
    selectedCommitments: MemoryCommitment[] = [];
  const counts = {
    items_total: items.length,
    items_open: items.filter((i) => (i.state ?? "OPEN") === "OPEN").length,
    items_selected: 0,
    commitments_total: commitments.length,
    commitments_open: commitments.filter((c) => c.state === "OPEN").length,
    commitments_selected: 0,
  };
  const fits = () =>
    bytes({
      items: selectedItems,
      commitments: selectedCommitments,
      projection: counts,
    }) <=
    MEMORY_LIMITS.headerBytes - 256;
  for (const item of [...items].sort(order)) {
    if (selectedItems.length >= MEMORY_LIMITS.slots) break;
    selectedItems.push(item);
    if (!fits()) selectedItems.pop();
  }
  for (const c of [...commitments].sort(order)) {
    if (selectedCommitments.length >= MEMORY_LIMITS.slots) break;
    selectedCommitments.push(c);
    if (!fits()) selectedCommitments.pop();
  }
  counts.items_selected = selectedItems.length;
  counts.commitments_selected = selectedCommitments.length;
  return {
    items: selectedItems,
    commitment_projection: selectedCommitments,
    memory_projection: counts,
  };
}

export function projectedMemory(
  store: Store,
  cs: Consciousness,
  commitments = migrateCommitments(cs),
  items = memoryItems(store, cs),
) {
  // Freeze legacy authority once before its embedded view becomes bounded. New
  // per-item records override this immutable snapshot; no eager bulk backfill.
  const legacyRef =
    cs.legacy_items_ref ??
    (cs.items.some((item) => !store.find("MemoryItemState", item.item_id))
      ? store.put(cs.items)
      : undefined);
  return {
    ...(legacyRef ? { legacy_items_ref: legacyRef } : {}),
    commitments,
    ...selectMemoryProjection(items, commitments),
  };
}

function admit(
  cs: Consciousness,
  items: WorkItem[],
  commitments: MemoryCommitment[],
  creating: boolean,
) {
  const oldCount = cs.items.length + migrateCommitments(cs).length;
  if (creating && items.length + commitments.length > MEMORY_LIMITS.targets)
    fail("MEMORY_CAPACITY", {
      limit: MEMORY_LIMITS.targets,
      previous: oldCount,
    });
  if (
    bytes(commitments) > MEMORY_LIMITS.commitmentBytes &&
    bytes(commitments) > bytes(migrateCommitments(cs)) &&
    (creating ||
      bytes(commitments) - bytes(migrateCommitments(cs)) >
        MEMORY_LIMITS.readBytes)
  )
    fail("MEMORY_COMMITMENT_CAPACITY");
  if (creating && bytes({ items, commitments }) > MEMORY_LIMITS.authorityBytes)
    fail("MEMORY_AUTHORITY_CAPACITY");
}

function sourceFor(store: Store, context: DeltaContext, delta: Delta) {
  if (
    !delta.source_event_ids.length ||
    delta.source_event_ids.length > 20 ||
    new Set(delta.source_event_ids).size !== delta.source_event_ids.length
  )
    fail("MEMORY_INVALID_SOURCES");
  const claimed = store
    .indexed<Input>("Input", "loop_id", [context.loopID])
    .filter((i) => i.session_id === context.sessionID && i.state === "CLAIMED");
  const refs: ObjectRef[] = [],
    taskRefs = new Set<string>();
  let sequence = 0,
    at = "",
    master = false,
    unknown = false,
    partial = false,
    success = false;
  const texts: string[] = [];
  for (const eventID of delta.source_event_ids) {
    const input = claimed.find((i) =>
      store.inputAcceptedEventIDs(i.id).includes(eventID),
    );
    const event = store.eventById(eventID);
    if (
      !input ||
      !event ||
      event.event_type !== "input.accepted" ||
      event.scope.session_id !== context.sessionID
    )
      fail("MEMORY_SOURCE_OUTSIDE_ACTIVE_BATCH", { event_id: eventID });
    let semanticAt = event.occurred_at;
    if (input.producer === "MASTER") {
      if (event.actor !== "MASTER_UI" || input.failure_action)
        fail("MEMORY_INVALID_MASTER_SOURCE");
      texts.push(store.bytes(input.payload).toString());
      master = true;
      refs.push(input.payload);
    } else if (input.feedback_id) {
      const feedback = store.get<Feedback>("Feedback", input.feedback_id);
      semanticAt = feedback.created_at;
      const plan = store.get<TaskPlan>("TaskPlan", feedback.task_id);
      if (
        feedback.input_id !== input.id ||
        store.read<TaskProposal>(plan.proposal_ref).session_id !==
          context.sessionID
      )
        fail("MEMORY_TASK_SOURCE_MISMATCH");
      taskRefs.add(feedback.task_id);
      taskRefs.add(feedback.execution_id);
      texts.push(feedback.summary);
      refs.push(feedback.detail_ref);
      unknown ||= feedback.kind === "UNKNOWN";
      if (feedback.result_id) {
        const result = store.get<TaskResult>("TaskResult", feedback.result_id);
        if (
          result.execution_id !== feedback.execution_id ||
          result.task_id !== feedback.task_id
        )
          fail("MEMORY_TASK_RESULT_MISMATCH");
        texts.push(result.summary);
        refs.push(result.detail_ref);
        unknown ||= result.outcome === "UNKNOWN";
        partial ||= result.outcome === "PARTIAL";
        success ||= result.outcome === "SUCCEEDED";
      }
    } else fail("MEMORY_SOURCE_NOT_AUTHORITATIVE");
    if (event.sequence > sequence) {
      sequence = event.sequence;
      at = semanticAt;
    }
  }
  if (
    !delta.source_quote.trim() ||
    !texts.some((text) => text.includes(delta.source_quote))
  )
    fail("MEMORY_QUOTE_NOT_IN_SOURCE");
  return {
    refs: [...new Map(refs.map((r) => [r.sha256, r])).values()],
    sequence,
    at,
    master,
    unknown,
    partial,
    success,
    taskRefs,
  };
}

function creationID(sessionID: string, delta: Delta) {
  return stableID(
    `memory-create:${sessionID}:${hash(JSON.stringify([delta.target_kind, [...delta.source_event_ids].sort(), delta.text, delta.obligation_scope]))}`,
  );
}
export function recoveredMemoryDelta(
  store: Store,
  sessionID: string,
  operationID: string,
  delta: Delta,
) {
  let receipt = store.find<MemoryDeltaReceipt>(
    "MemoryDeltaReceipt",
    stableID(`memory-delta:${sessionID}:${operationID}`),
  );
  if (!receipt && delta.change === "create" && !delta.target_id)
    receipt = store
      .indexed<MemoryDeltaReceipt>("MemoryDeltaReceipt", "target_id", [
        creationID(sessionID, delta),
      ])
      .find((r) => r.session_id === sessionID && r.change === "create");
  if (!receipt) return;
  if (receipt.payload_hash !== hash(JSON.stringify(delta)))
    fail("MEMORY_OPERATION_CONFLICT");
  return store.read<MemoryDeltaResult>(receipt.result_ref);
}
export type MemoryDeltaResult = {
  target_kind: "item" | "commitment";
  target_id: string;
  revision: number;
  consciousness_revision: number;
  receipt_id: string;
  state: "OPEN" | "COMPLETED" | "CANCELLED";
  post_state: WorkItem | MemoryCommitment;
  source_event_ids: string[];
  semantic_at: string;
};

export function applyMemoryDelta(
  store: Store,
  context: DeltaContext,
  delta: Delta,
): MemoryDeltaResult {
  const previous = recoveredMemoryDelta(
    store,
    context.sessionID,
    context.operationID,
    delta,
  );
  if (previous) return previous;
  shapeDelta(delta);
  const cs = store
    .all<Consciousness>("Consciousness")
    .find((c) => c.session_id === context.sessionID);
  if (!cs) fail("MEMORY_SESSION_NOT_FOUND");
  const sources = sourceFor(store, context, delta);
  const items = memoryItems(store, cs),
    commitments = migrateCommitments(cs);
  const targetID = delta.target_id ?? creationID(context.sessionID, delta);
  const old =
    delta.target_kind === "item"
      ? items.find((i) => i.item_id === targetID)
      : commitments.find((c) => c.id === targetID);
  const creating = delta.change === "create";
  if (creating && delta.target_id) fail("MEMORY_HOST_ASSIGNED_ID_REQUIRED");
  if (creating ? !!old || delta.target_revision !== 0 : !old)
    fail("MEMORY_TARGET_CONFLICT");
  if (old && revision(old) !== delta.target_revision)
    fail("MEMORY_REVISION_CONFLICT", {
      expected: delta.target_revision,
      actual: revision(old),
    });
  const projectedReceipt = old?.last_receipt_id
    ? store.find<MemoryDeltaReceipt>("MemoryDeltaReceipt", old.last_receipt_id)
    : undefined;
  const refinesHostReceipt =
    !sources.master &&
    projectedReceipt?.actor === "HOST" &&
    projectedReceipt.target_id === targetID &&
    projectedReceipt.change === "progress" &&
    sources.sequence === old?.last_source_sequence &&
    JSON.stringify([...projectedReceipt.source_event_ids].sort()) ===
      JSON.stringify([...delta.source_event_ids].sort());
  if (
    old &&
    ((sources.sequence <= (old.last_source_sequence ?? 0) &&
      !refinesHostReceipt) ||
      (old.semantic_at && sources.at < old.semantic_at))
  )
    fail("MEMORY_STALE_SOURCE");
  if (old && (old.state ?? "OPEN") !== "OPEN" && delta.change !== "reopen")
    fail("MEMORY_TERMINAL_TARGET");
  if (
    delta.change === "reopen" &&
    (!old || (old.state ?? "OPEN") === "OPEN" || !sources.master)
  )
    fail("MEMORY_REOPEN_REQUIRES_NEW_MASTER_SOURCE");
  if (old && delta.change === "complete") {
    const executions = new Set(
      old.task_refs
        .flatMap((ref) =>
          store
            .indexed<Execution>("Execution", "task_id", [ref])
            .map((e) => e.id),
        )
        .concat(old.task_refs),
    );
    if (
      [...executions].some((executionID) =>
        store
          .indexed<Operation>("Operation", "scope.execution_id", [executionID])
          .some((op) => op.state === "RESULT_UNKNOWN"),
      )
    )
      fail("MEMORY_UNKNOWN_EFFECT_REQUIRES_RECONCILIATION");
  }
  if (old?.obligation_scope && old.obligation_scope !== delta.obligation_scope)
    fail("MEMORY_OBLIGATION_SCOPE_MISMATCH");
  if (
    !sources.master &&
    old &&
    !old.task_refs.some((t) => sources.taskRefs.has(t))
  )
    fail("MEMORY_TASK_TARGET_MISMATCH");
  if (
    !sources.master &&
    ["complete", "cancel", "reopen", "create"].includes(delta.change) &&
    (delta.change !== "complete" ||
      !sources.success ||
      sources.unknown ||
      sources.partial ||
      !!delta.residual_scope)
  )
    fail("MEMORY_TASK_CANNOT_DISCHARGE_SCOPE");
  if (
    ["complete", "cancel"].includes(delta.change) &&
    delta.residual_scope?.trim()
  )
    fail("MEMORY_RESIDUAL_OBLIGATION_OPEN");
  if (
    ["partial", "waiting"].includes(delta.change) &&
    !delta.residual_scope?.trim()
  )
    fail("MEMORY_RESIDUAL_SCOPE_REQUIRED");
  for (const taskID of delta.task_refs ?? []) {
    const task = store.find<TaskPlan>("TaskPlan", taskID);
    if (
      !task ||
      store.read<TaskProposal>(task.proposal_ref).session_id !==
        context.sessionID
    )
      fail("MEMORY_INVALID_TASK_LINK");
  }
  const state = (
    delta.change === "create"
      ? "OPEN"
      : next(
          delta.target_kind === "item" ? "MemoryItemState" : "MemoryCommitment",
          old?.state ?? "OPEN",
          delta.change,
        )
  ) as "OPEN" | "COMPLETED" | "CANCELLED";
  const receiptID = stableID(
    `memory-delta:${context.sessionID}:${context.operationID}`,
  );
  const metadata = {
    revision: old ? revision(old) + 1 : 1,
    progress:
      delta.change === "partial"
        ? ("PARTIAL" as const)
        : delta.change === "waiting"
          ? ("WAITING" as const)
          : ("NONE" as const),
    obligation_scope: old?.obligation_scope ?? delta.obligation_scope,
    residual_scope: delta.residual_scope ?? "",
    source_event_ids: [...delta.source_event_ids],
    last_source_sequence: sources.sequence,
    last_operation_id: stableID(context.operationID),
    last_receipt_id: receiptID,
    last_activity_at: sources.at,
    semantic_at: sources.at,
    interpretation: delta.interpretation,
  };
  const records: MemoryItemState[] = [];
  let target: WorkItem | MemoryCommitment;
  if (delta.target_kind === "item") {
    const oldItem = old as WorkItem | undefined;
    target = {
      ...(oldItem ?? {
        item_id: targetID,
        tier: "ACTIVE",
        summary: delta.text!,
        goals: [],
        constraints: [],
        decisions: [],
        open_questions: [],
        unfulfilled_commitments: [],
        task_refs: delta.task_refs ?? [],
        source_refs: sources.refs,
        pending_owner: "MAIN",
      }),
      ...metadata,
      state,
    };
    // Existing identity keeps its origin; latest provenance is carried separately by the receipt.
    const saved = store.find<MemoryItemState>("MemoryItemState", targetID);
    records.push({
      ...(saved ? revise(saved, {}) : base(targetID)),
      schema_version: 1,
      record_type: "MemoryItemState",
      session_id: context.sessionID,
      state,
      item: target,
    });
    const index = items.findIndex((i) => i.item_id === targetID);
    if (index < 0) items.push(target);
    else items[index] = target;
  } else {
    target = {
      ...((old as MemoryCommitment | undefined) ?? {
        id: targetID,
        text: delta.text!,
        source_refs: sources.refs,
        task_refs: delta.task_refs ?? [],
        resolution_event_ids: [],
      }),
      ...metadata,
      state,
      resolution_event_ids: state === "OPEN" ? [] : [...delta.source_event_ids],
    };
    const index = commitments.findIndex((c) => c.id === targetID);
    if (index < 0) commitments.push(target);
    else commitments[index] = target;
  }
  admit(cs, items, commitments, creating);
  const postState = revise(cs, {
    ...projectedMemory(store, cs, commitments, items),
    memory_updated_at: sources.at,
  });
  const result: MemoryDeltaResult = {
    target_kind: delta.target_kind,
    target_id: targetID,
    revision: metadata.revision,
    consciousness_revision: postState.revision,
    receipt_id: receiptID,
    state,
    post_state: target,
    source_event_ids: delta.source_event_ids,
    semantic_at: sources.at,
  };
  const receipt: MemoryDeltaReceipt = {
    ...base(receiptID),
    schema_version: 1,
    record_type: "MemoryDeltaReceipt",
    session_id: context.sessionID,
    operation_id: context.operationID,
    payload_hash: hash(JSON.stringify(delta)),
    target_kind: delta.target_kind,
    target_id: targetID,
    source_event_ids: delta.source_event_ids,
    expected_revision: delta.target_revision,
    actual_revision: metadata.revision,
    result_ref: store.put(result),
    semantic_at: sources.at,
    actor: "MAIN",
    change: delta.change,
  };
  store.commit(
    [...records, postState, receipt],
    [
      store.event(
        "memory.delta.committed",
        { ...result, interpretation: delta.interpretation },
        { session_id: context.sessionID, task_id: null, execution_id: null },
        "MAIN",
      ),
    ],
  );
  return result;
}
function shapeDelta(d: Delta) {
  if (
    !["item", "commitment"].includes(d.target_kind) ||
    ![
      "create",
      "progress",
      "waiting",
      "partial",
      "complete",
      "cancel",
      "reopen",
    ].includes(d.change) ||
    !Number.isSafeInteger(d.target_revision) ||
    d.target_revision < 0 ||
    !d.interpretation?.trim() ||
    d.interpretation.length > 4000 ||
    !d.obligation_scope?.trim() ||
    d.obligation_scope.length > 4000 ||
    (d.residual_scope?.length ?? 0) > 4000 ||
    (d.task_refs?.length ?? 0) > 20 ||
    (d.change === "create" && (!d.text?.trim() || d.text.length > 1800)) ||
    (d.change !== "create" && !d.target_id)
  )
    fail("MEMORY_INVALID_DELTA");
}

export function queryMemoryState(
  store: Store,
  sessionID: string,
  query: {
    target_kind?: "item" | "commitment";
    target_id?: string;
    state?: "OPEN" | "COMPLETED" | "CANCELLED";
    cursor?: string;
    limit?: number;
  } = {},
) {
  const cs = store
    .all<Consciousness>("Consciousness")
    .find((c) => c.session_id === sessionID);
  if (!cs) fail("MEMORY_SESSION_NOT_FOUND");
  const fingerprint = hash(
    JSON.stringify([
      sessionID,
      query.target_kind,
      query.target_id,
      query.state,
    ]),
  );
  let offset = 0;
  if (query.cursor) {
    try {
      const c = JSON.parse(Buffer.from(query.cursor, "base64url").toString());
      if (
        c.revision !== cs.revision ||
        c.fingerprint !== fingerprint ||
        !Number.isSafeInteger(c.offset) ||
        c.offset < 0
      )
        fail("MEMORY_STALE_CURSOR");
      offset = c.offset;
    } catch {
      fail("MEMORY_STALE_CURSOR");
    }
  }
  const rows = [
    ...(!query.target_kind || query.target_kind === "item"
      ? memoryItems(store, cs).map((value) => ({
          target_kind: "item" as const,
          target_id: value.item_id,
          value,
        }))
      : []),
    ...(!query.target_kind || query.target_kind === "commitment"
      ? migrateCommitments(cs).map((value) => ({
          target_kind: "commitment" as const,
          target_id: value.id,
          value,
        }))
      : []),
  ]
    .filter(
      (r) =>
        (!query.target_id || r.target_id === query.target_id) &&
        (!query.state || (r.value.state ?? "OPEN") === query.state),
    )
    .sort((a, b) => a.target_id.localeCompare(b.target_id));
  const results: object[] = [];
  const limit = Math.max(
    1,
    Math.min(MEMORY_LIMITS.readCount, query.limit ?? MEMORY_LIMITS.readCount),
  );
  for (const row of rows.slice(offset, offset + limit)) {
    let entry: object = {
      ...row,
      revision: revision(row.value),
      legacy_linkage: row.value.source_event_ids ? "sourced" : "unresolved",
    };
    if (bytes(entry) > MEMORY_LIMITS.readBytes / 2)
      entry = {
        target_kind: row.target_kind,
        target_id: row.target_id,
        revision: revision(row.value),
        state: row.value.state ?? "OPEN",
        truncated: true,
        source_refs: row.value.source_refs.slice(0, 4),
        text_excerpt: ("summary" in row.value
          ? row.value.summary
          : row.value.text
        ).slice(0, 2000),
      };
    if (bytes(results) + bytes(entry) > MEMORY_LIMITS.readBytes - 1024) break;
    results.push(entry);
  }
  const next = offset + results.length;
  return {
    consciousness_revision: cs.revision,
    total: rows.length,
    results,
    next_cursor:
      next < rows.length
        ? Buffer.from(
            JSON.stringify({
              revision: cs.revision,
              fingerprint,
              offset: next,
            }),
          ).toString("base64url")
        : null,
  };
}

/** Candidate proposals cannot overwrite authority captured after their frozen base. */
export function mergeMemoryCandidate(
  store: Store,
  current: Consciousness,
  frozen: Consciousness,
  candidates: WorkItem[],
  proposedCommitments: MemoryCommitment[],
) {
  const all = memoryItems(store, current),
    byID = new Map(all.map((i) => [i.item_id, i]));
  const frozenByID = new Map(frozen.items.map((i) => [i.item_id, i]));
  const records: MemoryItemState[] = [],
    unresolved: string[] = [];
  for (const proposal of candidates) {
    const old = byID.get(proposal.item_id),
      before = frozenByID.get(proposal.item_id);
    if (old) {
      if (
        !before ||
        revision(old) !== revision(before) ||
        (old.state ?? "OPEN") !== "OPEN"
      )
        continue;
      // Only semantic presentation changes here. Main/host owns activity and lifecycle.
      const merged: WorkItem = {
        ...proposal,
        item_id: old.item_id,
        state: old.state ?? "OPEN",
        revision: revision(old),
        last_activity_at: old.last_activity_at,
        source_refs: old.source_refs,
        constraints: [
          ...new Set([...old.constraints, ...proposal.constraints]),
        ],
        ...(old.source_event_ids
          ? { source_event_ids: old.source_event_ids }
          : {}),
        ...(old.last_source_sequence !== undefined
          ? { last_source_sequence: old.last_source_sequence }
          : {}),
        ...(old.last_receipt_id
          ? { last_receipt_id: old.last_receipt_id }
          : {}),
        ...(old.obligation_scope
          ? {
              obligation_scope: old.obligation_scope,
              residual_scope: old.residual_scope,
              progress: old.progress,
            }
          : {}),
      };
      if (JSON.stringify(merged) !== JSON.stringify(old))
        merged.revision = revision(old) + 1;
      byID.set(old.item_id, merged);
    } else {
      // A candidate without identity cannot prove it is a new obligation when
      // terminal targets or concurrent deltas exist. Retain it as an unresolved
      // proposal in the job's immutable candidate instead of creating OPEN state.
      if (
        all.some(
          (i) =>
            (i.state ?? "OPEN") !== "OPEN" ||
            (i.last_source_sequence ?? 0) >
              (frozen.covered_event_sequence ?? 0),
        ) ||
        migrateCommitments(current).some((c) => c.state !== "OPEN")
      ) {
        unresolved.push(proposal.item_id);
        continue;
      }
      byID.set(proposal.item_id, { ...proposal, revision: 1, state: "OPEN" });
    }
  }
  for (const item of byID.values()) {
    const old = store.find<MemoryItemState>("MemoryItemState", item.item_id);
    if (old && JSON.stringify(old.item) === JSON.stringify(item)) continue;
    records.push({
      ...(old ? revise(old, {}) : base(item.item_id)),
      schema_version: 1,
      record_type: "MemoryItemState",
      session_id: current.session_id,
      state: item.state ?? "OPEN",
      item,
    });
  }
  const commitments = migrateCommitments(current),
    currentIDs = new Set(commitments.map((c) => c.id));
  for (const proposal of proposedCommitments) {
    const old = commitments.find((c) => c.id === proposal.id);
    const before = migrateCommitments(frozen).find((c) => c.id === proposal.id);
    if (old) {
      // Only the narrow result-reporting rule may propose terminal state here.
      if (
        before &&
        revision(old) === revision(before) &&
        old.state === "OPEN" &&
        proposal.state !== "OPEN"
      )
        Object.assign(old, proposal, { revision: revision(old) + 1 });
    } else if (!currentIDs.has(proposal.id)) {
      commitments.push(proposal);
      currentIDs.add(proposal.id);
    }
  }
  const items = [...byID.values()];
  admit(
    current,
    items,
    commitments,
    items.length > all.length ||
      commitments.length > migrateCommitments(current).length,
  );
  return {
    records,
    unresolved,
    patch: projectedMemory(store, current, commitments, items),
  };
}

export function resolveCommitmentUI(
  store: Store,
  cs: Consciousness,
  targetID: string,
  state: "COMPLETED" | "CANCELLED",
  note: string,
) {
  const commitments = migrateCommitments(cs),
    target = commitments.find((c) => c.id === targetID);
  if (!target || target.state !== "OPEN") fail("OPEN_COMMITMENT_NOT_FOUND");
  if (!note.trim()) fail("RESOLUTION_NOTE_REQUIRED");
  const event = store.event(
    "consciousness.master_resolved",
    { commitment_id: targetID, state, note },
    { session_id: cs.session_id, task_id: null, execution_id: null },
    "MASTER_UI",
  );
  const expectedRevision = revision(target),
    receiptID = id(),
    operationID = id();
  Object.assign(target, {
    state,
    revision: expectedRevision + 1,
    progress: "NONE",
    residual_scope: "",
    resolution_event_ids: [event.event_id],
    source_event_ids: [event.event_id],
    last_source_sequence: event.sequence,
    last_activity_at: event.occurred_at,
    semantic_at: event.occurred_at,
    last_receipt_id: receiptID,
    last_operation_id: operationID,
  });
  const postState = revise(cs, {
    ...projectedMemory(store, cs, commitments),
    memory_updated_at: event.occurred_at,
  });
  const result: MemoryDeltaResult = {
    target_kind: "commitment",
    target_id: targetID,
    revision: expectedRevision + 1,
    consciousness_revision: postState.revision,
    receipt_id: receiptID,
    state,
    post_state: target,
    source_event_ids: [event.event_id],
    semantic_at: event.occurred_at,
  };
  const receipt: MemoryDeltaReceipt = {
    ...base(receiptID),
    schema_version: 1,
    record_type: "MemoryDeltaReceipt",
    session_id: cs.session_id,
    operation_id: operationID,
    payload_hash: hash(JSON.stringify({ targetID, state, note })),
    target_kind: "commitment",
    target_id: targetID,
    source_event_ids: [event.event_id],
    expected_revision: expectedRevision,
    actual_revision: expectedRevision + 1,
    result_ref: store.put(result),
    semantic_at: event.occurred_at,
    actor: "MASTER_UI",
    change: state === "COMPLETED" ? "complete" : "cancel",
  };
  store.commit([postState, receipt], [event]);
}

/** Called only outside Settings' exclusive gate; durable feedback is the catch-up cursor. */
export function projectTaskMemory(store: Store, sessionID: string) {
  for (const input of store.indexed<Input>("Input", "session_id", [
    sessionID,
  ])) {
    if (!input.feedback_id || input.state === "WITHDRAWN") continue;
    const feedback = store.get<Feedback>("Feedback", input.feedback_id);
    if (!["RESULT", "PROGRESS", "UNKNOWN"].includes(feedback.kind)) continue;
    const task = store.get<TaskPlan>("TaskPlan", feedback.task_id);
    if (store.read<TaskProposal>(task.proposal_ref).session_id !== sessionID)
      continue;
    const sourceIDs = [...store.inputAcceptedEventIDs(input.id)];
    const sourceEvent = sourceIDs.length
      ? store.eventById(sourceIDs[0])
      : undefined;
    if (!sourceEvent) continue;
    const cs = store
      .all<Consciousness>("Consciousness")
      .find((c) => c.session_id === sessionID)!;
    const items = memoryItems(store, cs),
      commitments = migrateCommitments(cs);
    const linked = [
      ...items.map((value) => ({
        kind: "item" as const,
        value,
        id: value.item_id,
      })),
      ...commitments.map((value) => ({
        kind: "commitment" as const,
        value,
        id: value.id,
      })),
    ].filter(
      (t) =>
        (t.value.state ?? "OPEN") === "OPEN" &&
        t.value.task_refs.some((id) =>
          [feedback.task_id, feedback.execution_id].includes(id),
        ),
    );
    const records: (MemoryItemState | MemoryDeltaReceipt)[] = [];
    for (const target of linked) {
      const operationID = `task-progress:${feedback.result_id ?? feedback.id}:${target.kind}:${target.id}`;
      const receiptID = stableID(`memory-delta:${sessionID}:${operationID}`);
      if (store.find("MemoryDeltaReceipt", receiptID)) continue;
      // A late old receipt is not new activity and cannot overwrite a newer semantic delta.
      if (
        (target.value.last_source_sequence ?? 0) >= sourceEvent.sequence ||
        (target.value.last_activity_at &&
          target.value.last_activity_at > feedback.created_at)
      )
        continue;
      const expected = revision(target.value);
      Object.assign(target.value, {
        revision: expected + 1,
        last_activity_at: feedback.created_at,
        semantic_at: feedback.created_at,
        last_source_sequence: sourceEvent.sequence,
        source_event_ids: sourceIDs,
        last_receipt_id: receiptID,
        last_operation_id: stableID(operationID),
        interpretation: `Task receipt ${feedback.id}; obligation remains OPEN`,
      });
      const result: MemoryDeltaResult = {
        target_kind: target.kind,
        target_id: target.id,
        revision: expected + 1,
        consciousness_revision: cs.revision + 1,
        receipt_id: receiptID,
        state: "OPEN",
        post_state: target.value,
        source_event_ids: sourceIDs,
        semantic_at: feedback.created_at,
      };
      records.push({
        ...base(receiptID),
        schema_version: 1,
        record_type: "MemoryDeltaReceipt",
        session_id: sessionID,
        operation_id: operationID,
        payload_hash: hash(JSON.stringify([feedback.id, target.id])),
        target_kind: target.kind,
        target_id: target.id,
        source_event_ids: sourceIDs,
        expected_revision: expected,
        actual_revision: expected + 1,
        result_ref: store.put(result),
        semantic_at: feedback.created_at,
        actor: "HOST",
        change: "progress",
      });
      if (target.kind === "item") {
        const old = store.find<MemoryItemState>("MemoryItemState", target.id);
        records.push({
          ...(old ? revise(old, {}) : base(target.id)),
          schema_version: 1,
          record_type: "MemoryItemState",
          session_id: sessionID,
          state: "OPEN",
          item: target.value as WorkItem,
        });
      }
    }
    if (records.length)
      store.commit(
        [
          ...records,
          revise(cs, {
            ...projectedMemory(store, cs, commitments, items),
            memory_updated_at: feedback.created_at,
          }),
        ],
        [
          store.event(
            "memory.task.projected",
            {
              feedback_id: feedback.id,
              receipt_ids: records
                .filter((r) => r.record_type === "MemoryDeltaReceipt")
                .map((r) => r.id),
            },
            {
              session_id: sessionID,
              task_id: feedback.task_id,
              execution_id: feedback.execution_id,
            },
            "HOST",
          ),
        ],
      );
  }
}
