import {
  fieldContext,
  reversesFieldCorrection,
} from "./memory-field-corrections.ts";
import { proposalsForCycle, type Disposition } from "./maintenance-cycle.ts";
import type { ConstraintRetraction } from "./summary.ts";
import type {
  AlignmentFinding,
  CompactionJob,
  MemoryExtractionJob,
  SettingsApplication,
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
import type { AlignmentProposal } from "./memory-alignment-contract.ts";
import { isDeepStrictEqual } from "node:util";
import { boundedItems, migrateCommitments } from "./memory.ts";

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
  reopen_progress?: "WAITING" | "PARTIAL";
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
      ("tier" in a ? { ACTIVE: 0, QUIET: 1, MINIMAL: 2 }[a.tier] : 0) -
        ("tier" in b ? { ACTIVE: 0, QUIET: 1, MINIMAL: 2 }[b.tier] : 0) ||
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
  let latestMasterText: string | undefined;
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
      const text = store.bytes(input.payload).toString();
      texts.push(text);
      if (event.sequence > sequence) latestMasterText = text;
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
  // An unrelated newer event must not lend a stale quote its sequence or
  // elevate a Task report into permission to reopen.
  if (
    delta.change === "reopen" &&
    (taskRefs.size || !latestMasterText?.includes(delta.source_quote))
  )
    fail("MEMORY_REOPEN_REQUIRES_NEW_MASTER_SOURCE");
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

function creationID(sessionID: string, delta: PreparedDelta) {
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
  if (
    receipt.origin === "ALIGNMENT" ||
    receipt.payload_hash !== hash(JSON.stringify(delta))
  )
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
  const prepared = prepareMemoryDelta(
    store,
    context,
    delta,
    sourceFor(store, context, delta),
  );
  store.commit(prepared.records, prepared.events);
  return prepared.result;
}

export type DeltaSources = ReturnType<typeof sourceFor>;
export type PreparedDelta = Omit<Delta, "change"> & {
  change: Delta["change"] | "field_patch";
};
type AlignmentDelta = {
  findingID: string;
  provenance: string;
  proof: ObjectRef;
  patch?: AlignmentProposal["patch"];
  resolution?: AlignmentProposal["resolution"];
  replaced_world?: { id: string; revision: number };
  item?: Pick<WorkItem, "constraints" | "decisions">;
};

function patchItem(
  item: WorkItem,
  patch: AlignmentProposal["patch"],
  refs: ObjectRef[],
) {
  if (!patch) fail("MEMORY_PATCH_REQUIRED");
  const { field, preimage, index, value } = patch;
  const next = structuredClone(item);
  if (field === "source_refs") {
    if (
      index !== undefined ||
      value !== null ||
      !isDeepStrictEqual(preimage, item.source_refs)
    )
      fail("MEMORY_FIELD_PREIMAGE_MISMATCH");
  } else if (field === "summary") {
    if (
      index !== undefined ||
      preimage !== item.summary ||
      typeof value !== "string" ||
      !value.trim()
    )
      fail("MEMORY_FIELD_PREIMAGE_MISMATCH");
    next.summary = value;
  } else if (field === "open_questions") {
    if (
      value !== null ||
      index === undefined ||
      !Number.isSafeInteger(index) ||
      typeof preimage !== "string" ||
      !preimage.trim() ||
      item.open_questions[index] !== preimage
    )
      fail("MEMORY_FIELD_PREIMAGE_MISMATCH");
    next.open_questions.splice(index, 1);
  } else if (field === "constraints" || field === "decisions") {
    const list = next[field];
    if (value !== null && (typeof value !== "string" || !value.trim()))
      fail("MEMORY_PATCH_INVALID");
    if (
      preimage === null &&
      value !== null &&
      (index === undefined || index === list.length)
    ) {
      if (!list.includes(value)) list.push(value);
    } else {
      if (
        index === undefined ||
        !Number.isSafeInteger(index) ||
        typeof preimage !== "string" ||
        list[index] !== preimage
      )
        fail("MEMORY_FIELD_PREIMAGE_MISMATCH");
      if (value !== null && list[index] !== value && list.includes(value))
        fail("MEMORY_DUPLICATE_FIELD");
      list.splice(index, 1, ...(value === null ? [] : [value]));
    }
  } else fail("MEMORY_PATCH_INVALID");
  if (field !== "source_refs" && isDeepStrictEqual(item, next))
    fail("MEMORY_NO_CHANGE");
  for (const ref of refs)
    if (!next.source_refs.some((r) => r.sha256 === ref.sha256))
      next.source_refs.push(ref);
  if (isDeepStrictEqual(item, next)) fail("MEMORY_NO_CHANGE");
  return next;
}

/** Host-only. The authority prepares exactly one verified finding for the
 * alignment publication frame. Main has no way to supply this context. */
export function prepareAlignmentDelta(
  store: Store,
  context: Pick<DeltaContext, "operationID" | "sessionID">,
  delta: PreparedDelta,
  sources: DeltaSources,
  alignment: AlignmentDelta,
) {
  if (delta.change === "reopen") fail("MEMORY_HISTORY_CANNOT_REOPEN");
  shapeDelta(delta, true);
  return prepareMemoryDelta(store, context, delta, sources, alignment);
}

// Main may have consumed the only qualifying event just to reopen. A waiting
// refinement can fill an empty residual on that exact post-state once. Never
// give history authority to reopen, discharge, or overwrite a later action.
function fillsReopen(
  store: Store,
  sessionID: string,
  old: WorkItem | MemoryCommitment,
  receipt: MemoryDeltaReceipt | undefined,
  d: PreparedDelta,
  source: DeltaSources,
) {
  return (
    d.change === "waiting" &&
    d.target_kind === "item" &&
    source.master &&
    "item_id" in old &&
    old.state === "OPEN" &&
    old.progress === "NONE" &&
    old.residual_scope === "" &&
    old.obligation_scope === d.obligation_scope &&
    d.residual_scope === d.source_quote &&
    source.sequence === old.last_source_sequence &&
    source.at === old.semantic_at &&
    d.source_event_ids.length === 1 &&
    isDeepStrictEqual(old.source_event_ids, d.source_event_ids) &&
    receipt?.origin === "MAIN" &&
    receipt.actor === "MAIN" &&
    receipt.session_id === sessionID &&
    receipt.change === "reopen" &&
    receipt.target_kind === "item" &&
    receipt.target_id === old.item_id &&
    receipt.actual_revision === revision(old) &&
    receipt.semantic_at === source.at &&
    isDeepStrictEqual(receipt.source_event_ids, d.source_event_ids) &&
    !!receipt.payload_ref &&
    store.read<Delta>(receipt.payload_ref).source_quote === d.source_quote
  );
}

const reopenHint =
  "Retry reopen on this ID without text. For a narrower scope set reopen_progress=PARTIAL or WAITING if on hold. Quote one new Master instruction including limits and conditions. Its exact source_quote becomes residual_scope.";

/** One lifecycle, projection, capacity and receipt pipeline. No journal write
 * until Main or the alignment owner publishes the complete frame. */
function prepareMemoryDelta(
  store: Store,
  context: Pick<DeltaContext, "operationID" | "sessionID">,
  delta: PreparedDelta,
  sources: DeltaSources,
  alignment?: AlignmentDelta,
) {
  const cs = store
    .all<Consciousness>("Consciousness")
    .find((c) => c.session_id === context.sessionID);
  if (!cs) fail("MEMORY_SESSION_NOT_FOUND");
  const patching = delta.change === "field_patch";
  if (
    patching &&
    (!alignment?.patch ||
      delta.target_kind !== "item" ||
      (!sources.master &&
        !(
          alignment.provenance === "TASK_REPORT" &&
          alignment.patch.field === "source_refs"
        )))
  )
    fail("MEMORY_PATCH_FORBIDDEN");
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
    !alignment &&
    !sources.master &&
    projectedReceipt?.origin !== "ALIGNMENT" &&
    projectedReceipt?.actor === "HOST" &&
    projectedReceipt.target_id === targetID &&
    projectedReceipt.change === "progress" &&
    sources.sequence === old?.last_source_sequence &&
    JSON.stringify([...projectedReceipt.source_event_ids].sort()) ===
      JSON.stringify([...delta.source_event_ids].sort());
  if (
    old &&
    !patching &&
    ((sources.sequence <= (old.last_source_sequence ?? 0) &&
      !refinesHostReceipt &&
      !(
        alignment?.provenance === "MASTER" &&
        fillsReopen(
          store,
          context.sessionID,
          old,
          projectedReceipt,
          delta,
          sources,
        )
      )) ||
      (old.semantic_at && sources.at < old.semantic_at) ||
      (alignment && old.last_activity_at && sources.at < old.last_activity_at))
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
    fail("MEMORY_OBLIGATION_SCOPE_MISMATCH", {
      retry:
        "Keep the same target ID. Copy obligation_scope verbatim from memory_state. Never create a replacement.",
      ...(delta.change === "reopen" ? { reopen: reopenHint } : {}),
    });
  if (delta.change === "reopen") {
    if (
      old &&
      "item_id" in old &&
      delta.text !== undefined &&
      delta.text !== old.summary &&
      !delta.reopen_progress
    )
      fail("MEMORY_REOPEN_TEXT", { retry: reopenHint });
    if (
      delta.reopen_progress &&
      (delta.source_event_ids.length !== 1 ||
        (delta.residual_scope !== undefined &&
          delta.residual_scope !== delta.source_quote))
    )
      fail("MEMORY_REOPEN_SCOPE", { retry: reopenHint });
  }
  if (
    !sources.master &&
    old &&
    !old.task_refs.some((t) => sources.taskRefs.has(t))
  )
    fail("MEMORY_TASK_TARGET_MISMATCH");
  const modelPromise =
    alignment?.provenance === "MODEL" &&
    creating &&
    delta.target_kind === "commitment" &&
    delta.text === delta.source_quote &&
    !delta.task_refs?.length &&
    !delta.residual_scope;
  if (
    !sources.master &&
    !modelPromise &&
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
    patching
      ? (old!.state ?? "OPEN")
      : delta.change === "create"
        ? "OPEN"
        : next(
            delta.target_kind === "item"
              ? "MemoryItemState"
              : "MemoryCommitment",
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
      delta.reopen_progress ??
      (delta.change === "partial"
        ? ("PARTIAL" as const)
        : delta.change === "waiting"
          ? ("WAITING" as const)
          : ("NONE" as const)),
    obligation_scope: old?.obligation_scope ?? delta.obligation_scope,
    residual_scope: delta.reopen_progress
      ? delta.source_quote
      : (delta.residual_scope ?? ""),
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
    let oldItem = old as WorkItem | undefined;
    if (alignment?.resolution) {
      if (
        !oldItem ||
        !sources.master ||
        alignment.provenance !== "MASTER" ||
        delta.change !== "waiting" ||
        delta.residual_scope !== delta.source_quote
      )
        fail("MEMORY_PATCH_FORBIDDEN");
      const { summary_from: from, answered_question: question } =
        alignment.resolution;
      if (from) {
        const preimage = oldItem.summary;
        const at = preimage.indexOf(from);
        if (at < 0 || preimage.lastIndexOf(from) !== at || from === preimage)
          fail("MEMORY_FIELD_PREIMAGE_MISMATCH");
        const patch = {
          field: "summary" as const,
          preimage,
          value:
            preimage.slice(0, at) +
            delta.source_quote +
            preimage.slice(at + from.length),
          replace: { from, to: delta.source_quote },
        };
        if (
          reversesFieldCorrection(
            store,
            context.sessionID,
            oldItem,
            patch,
            sources.sequence,
          )
        )
          fail("MEMORY_SUPERSEDED_FIELD");
        oldItem = patchItem(oldItem, patch, sources.refs);
        // Retain the verified splice so older field edits cannot undo it.
        alignment = { ...alignment, patch };
      }
      if (question)
        oldItem = patchItem(
          oldItem,
          { ...question, field: "open_questions", value: null },
          sources.refs,
        );
      boundedItems([oldItem]);
    }
    if (
      patching &&
      reversesFieldCorrection(
        store,
        context.sessionID,
        oldItem!,
        alignment!.patch!,
        sources.sequence,
      )
    )
      fail("MEMORY_SUPERSEDED_FIELD");
    target = patching
      ? {
          ...patchItem(oldItem!, alignment!.patch, sources.refs),
          revision: metadata.revision,
          last_operation_id: metadata.last_operation_id,
          last_receipt_id: receiptID,
        }
      : {
          ...(oldItem ?? {
            item_id: targetID,
            tier: "ACTIVE",
            summary: delta.text!,
            goals: [],
            constraints: alignment?.item?.constraints ?? [],
            decisions: alignment?.item?.decisions ?? [],
            open_questions: [],
            unfulfilled_commitments: [],
            task_refs: delta.task_refs ?? [],
            source_refs: sources.refs,
            pending_owner: "MAIN",
          }),
          ...metadata,
          state,
        };
    if (alignment && (creating || patching)) boundedItems([target]);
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
    memory_updated_at:
      cs.memory_updated_at && cs.memory_updated_at > sources.at
        ? cs.memory_updated_at
        : sources.at,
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
  const actor = alignment ? "HOST" : "MAIN";
  const origin = alignment ? "ALIGNMENT" : "MAIN";
  const payload = alignment
    ? {
        version: "memory-delta-v2",
        policy_id: "alignment-authority-v1",
        ...delta,
        ...alignment,
      }
    : delta;
  const payloadRef = store.put(payload);
  const receipt: MemoryDeltaReceipt = {
    ...base(receiptID),
    schema_version: 1,
    record_type: "MemoryDeltaReceipt",
    session_id: context.sessionID,
    operation_id: context.operationID,
    payload_hash: payloadRef.sha256,
    payload_ref: payloadRef,
    origin,
    ...(alignment ? { alignment_finding_id: alignment.findingID } : {}),
    target_kind: delta.target_kind,
    target_id: targetID,
    source_event_ids: delta.source_event_ids,
    expected_revision: delta.target_revision,
    actual_revision: metadata.revision,
    result_ref: store.put(result),
    semantic_at: sources.at,
    actor,
    change: delta.change,
  };
  return {
    result,
    records: [...records, postState, receipt],
    events: [
      store.event(
        "memory.delta.committed",
        { ...result, actor, origin, interpretation: delta.interpretation },
        { session_id: context.sessionID, task_id: null, execution_id: null },
        actor,
      ),
    ],
  };
}
function shapeDelta(d: PreparedDelta, host = false) {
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
      ...(host ? ["field_patch"] : []),
    ].includes(d.change) ||
    !Number.isSafeInteger(d.target_revision) ||
    d.target_revision < 0 ||
    !d.interpretation?.trim() ||
    d.interpretation.length > 4000 ||
    !d.obligation_scope?.trim() ||
    d.obligation_scope.length > 4000 ||
    (d.residual_scope?.length ?? 0) > 4000 ||
    (d.reopen_progress !== undefined &&
      (host ||
        d.change !== "reopen" ||
        !["WAITING", "PARTIAL"].includes(d.reopen_progress) ||
        d.source_quote.length > 4000)) ||
    (d.task_refs?.length ?? 0) > 20 ||
    (d.change === "create" && (!d.text?.trim() || d.text.length > 1800)) ||
    (d.change !== "create" && !d.target_id)
  )
    fail("MEMORY_INVALID_DELTA");
}

/** Deferred proposals remain evidence, never executable obligations. Bounded and read-only. */
function queryMemoryProposals(
  store: Store,
  sessionID: string,
  cursor?: string,
  limit = 20,
) {
  const rows: {
    proposal_id: string;
    kind: string;
    text: string;
    candidate_ref: ObjectRef;
    cycle_id?: string;
    cycle_revision?: number;
    memory_revision?: number;
    disposition?: string;
  }[] = [];
  const cycles = store
    .all<import("./contracts.ts").MaintenanceCycle>("MaintenanceCycle")
    .filter((c) => c.session_id === sessionID);
  const linked = new Set(
    cycles.flatMap((c) => [c.owner_id, ...c.extraction_job_ids]),
  );
  const cs = store
    .all<Consciousness>("Consciousness")
    .find((c) => c.session_id === sessionID)!;
  for (const cycle of cycles) {
    if (["COMPLETE", "SUPERSEDED"].includes(cycle.state)) continue;
    const dispositions = store.read<Record<string, Disposition>>(
      cycle.dispositions_ref,
    );
    for (const p of proposalsForCycle(store, cycle)) {
      const disposition = dispositions[p.id];
      if (
        disposition &&
        disposition.action !== "defer" &&
        disposition.resolved !== false
      )
        continue;
      rows.push({
        proposal_id: p.id,
        kind: p.kind,
        text: (
          p.quote ??
          p.item!.summary +
            "\nProposed constraints: " +
            JSON.stringify(p.item!.constraints)
        ).slice(0, 4000),
        candidate_ref: p.candidate_ref,
        cycle_id: cycle.id,
        cycle_revision: cycle.revision,
        memory_revision: cs.revision,
        disposition: disposition?.action ?? "pending",
      });
    }
  }
  for (const job of [
    ...store.all<CompactionJob>("CompactionJob"),
    ...store.all<MemoryExtractionJob>("MemoryExtractionJob"),
    ...store.all<SettingsApplication>("SettingsApplication"),
  ]) {
    if (
      job.session_id !== sessionID ||
      linked.has(job.id) ||
      !job.candidate_ref ||
      !(
        job.state === "COMMITTED" ||
        job.state === "APPLIED" ||
        (job.state === "SUCCEEDED" && "merged" in job && job.merged)
      )
    )
      continue;
    const candidate = store.read<{
      unresolved_item_ids?: string[];
      proposed_items?: WorkItem[];
      unresolved_quotes?: string[];
    }>(job.candidate_ref);
    for (const target of candidate.unresolved_item_ids ?? []) {
      const item = candidate.proposed_items?.find((i) => i.item_id === target);
      if (item)
        rows.push({
          proposal_id: target,
          kind: "item",
          text: (
            item.summary +
            "\nProposed constraints: " +
            JSON.stringify(item.constraints)
          ).slice(0, 4000),
          candidate_ref: job.candidate_ref,
        });
    }
    for (const [n, quote] of (candidate.unresolved_quotes ?? []).entries())
      rows.push({
        proposal_id: `${job.id}:${n}`,
        kind: "commitment",
        text: quote.slice(0, 1200),
        candidate_ref: job.candidate_ref,
      });
  }
  const fingerprint = hash(JSON.stringify([sessionID, rows]));
  let offset = 0;
  if (cursor) {
    try {
      const saved = JSON.parse(Buffer.from(cursor, "base64url").toString());
      if (
        saved.fingerprint !== fingerprint ||
        !Number.isSafeInteger(saved.offset) ||
        saved.offset < 0
      )
        fail("MEMORY_STALE_CURSOR");
      offset = saved.offset;
    } catch {
      fail("MEMORY_STALE_CURSOR");
    }
  }
  const results: typeof rows = [];
  for (const row of rows.slice(
    offset,
    offset + Math.max(1, Math.min(20, limit)),
  )) {
    if (bytes(results) + bytes(row) > MEMORY_LIMITS.readBytes - 1024) break;
    results.push(row);
  }
  return {
    view: "proposals",
    status: "UNRESOLVED_NOT_AUTHORITY",
    total: rows.length,
    results,
    next_cursor:
      offset + results.length < rows.length
        ? Buffer.from(
            JSON.stringify({ fingerprint, offset: offset + results.length }),
          ).toString("base64url")
        : null,
  };
}

export function queryMemoryState(
  store: Store,
  sessionID: string,
  query: {
    view?: "authority" | "proposals" | "alignment_findings";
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
  if (query.view === "alignment_findings") {
    const rows = store
      .indexed<AlignmentFinding>("AlignmentFinding", "session_id", [sessionID])
      .filter(
        (f) =>
          (!query.target_id || f.target_id === query.target_id) &&
          (!query.target_kind || f.target_kind === query.target_kind),
      )
      .sort((a, b) => a.id.localeCompare(b.id));
    const fingerprint = hash(
      JSON.stringify([
        sessionID,
        "alignment_findings",
        query.target_id,
        query.target_kind,
        rows.map((f) => [f.id, f.revision]),
      ]),
    );
    let offset = 0;
    if (query.cursor) {
      try {
        const c = JSON.parse(Buffer.from(query.cursor, "base64url").toString());
        if (
          c.fingerprint !== fingerprint ||
          !Number.isSafeInteger(c.offset) ||
          c.offset < 0 ||
          c.offset >= rows.length
        )
          fail("MEMORY_STALE_CURSOR");
        offset = c.offset;
      } catch {
        fail("MEMORY_STALE_CURSOR");
      }
    }
    const results: object[] = [];
    const limit = Math.max(
      1,
      Math.min(MEMORY_LIMITS.readCount, query.limit ?? MEMORY_LIMITS.readCount),
    );
    for (const f of rows.slice(offset, offset + limit)) {
      // No raw quote or candidate instructions. Main can request verified
      // originals by typed ref, subject to live withdrawal and retention.
      const entry = {
        finding_id: f.id,
        revision: f.revision,
        disposition: f.state,
        provenance: f.provenance,
        target_kind: f.target_kind,
        target_id: f.target_id?.slice(0, 128),
        target_revision: f.target_revision,
        scope: f.scope.slice(0, 512),
        source_refs: f.source_refs.slice(0, 4),
        truncated: f.scope.length > 512 || f.source_refs.length > 4,
        quote_hash: f.quote_hash,
        forward_upper_sequence: f.forward_upper_sequence,
        mutation_receipt_id: f.mutation_receipt_id,
      };
      if (bytes(results) + bytes(entry) > MEMORY_LIMITS.readBytes - 1024) break;
      results.push(entry);
    }
    const next = offset + results.length;
    return {
      view: query.view,
      status: "REVIEW_EVIDENCE_NOT_AUTHORITY",
      results,
      total: rows.length,
      next_cursor:
        next < rows.length
          ? Buffer.from(JSON.stringify({ fingerprint, offset: next })).toString(
              "base64url",
            )
          : null,
    };
  }
  if (query.view === "proposals")
    return queryMemoryProposals(store, sessionID, query.cursor, query.limit);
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
    const repairs =
      row.target_kind === "item"
        ? fieldContext(store, sessionID, [row.value])
        : {};
    let entry: object = {
      ...row,
      revision: revision(row.value),
      legacy_linkage: row.value.source_event_ids ? "sourced" : "unresolved",
      ...repairs,
    };
    if (bytes(entry) > MEMORY_LIMITS.readBytes / 2)
      entry = {
        target_kind: row.target_kind,
        target_id: row.target_id,
        revision: revision(row.value),
        state: row.value.state ?? "OPEN",
        truncated: true,
        source_refs: row.value.source_refs.slice(0, 4),
        ...repairs,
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
  evidence: {
    sourceEnd?: number;
    sourceIDs?: string[];
    retractions?: ConstraintRetraction[];
    additions?: ConstraintRetraction[];
  } = {},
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
      ) {
        if (proposal.constraints.some((c) => !old.constraints.includes(c)))
          unresolved.push(old.item_id);
        continue;
      }
      // Only semantic presentation changes here. Main/host owns activity and lifecycle.
      const merged: WorkItem = {
        ...proposal,
        item_id: old.item_id,
        state: old.state ?? "OPEN",
        revision: revision(old),
        last_activity_at: old.last_activity_at,
        source_refs: old.source_refs,
        constraints: [
          ...new Set([
            ...old.constraints.filter(
              (value) =>
                !evidence.retractions?.some(
                  (r) => r.item_id === old.item_id && r.constraint === value,
                ),
            ),
            ...proposal.constraints.filter(
              (value) =>
                old.constraints.includes(value) ||
                evidence.additions?.some(
                  (r) => r.item_id === old.item_id && r.constraint === value,
                ),
            ),
          ]),
        ],
        ...(old.source_event_ids
          ? { source_event_ids: old.source_event_ids }
          : {}),
        last_source_sequence: Math.max(
          old.last_source_sequence ?? 0,
          evidence.sourceEnd ?? 0,
        ),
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
      if (merged.constraints.length > Math.max(16, old.constraints.length)) {
        merged.constraints = old.constraints;
        unresolved.push(old.item_id);
      } else if (
        proposal.constraints.some(
          (value) => !merged.constraints.includes(value),
        )
      ) {
        unresolved.push(old.item_id);
      }
      if (JSON.stringify(merged) !== JSON.stringify(old))
        merged.revision = revision(old) + 1;
      byID.set(old.item_id, merged);
    } else {
      // Candidate message IDs and delta input IDs are different namespaces.
      // Compare their durable journal cut: a later terminal event makes a new
      // identity from the older batch ambiguous, regardless of model wording.
      const overlaps = (i: WorkItem | MemoryCommitment) =>
        evidence.sourceEnd !== undefined &&
        (i.last_source_sequence ?? 0) > evidence.sourceEnd;
      if (
        all.some((i) => (i.state ?? "OPEN") !== "OPEN" && overlaps(i)) ||
        migrateCommitments(current).some(
          (c) => c.state !== "OPEN" && overlaps(c),
        )
      ) {
        unresolved.push(proposal.item_id);
        continue;
      }
      const next = {
        ...proposal,
        revision: 1,
        state: "OPEN" as const,
        last_source_sequence: evidence.sourceEnd ?? 0,
        ...(evidence.sourceIDs?.length
          ? { source_event_ids: evidence.sourceIDs }
          : {}),
      };
      try {
        admit(
          current,
          [...byID.values(), next],
          migrateCommitments(current),
          true,
        );
      } catch (error) {
        if (!String(error).includes("MEMORY_")) throw error;
        // Preserve the proposal in the job candidate, readable through memory_state.
        // Capacity blocks admission, not compaction/Settings of existing authority.
        unresolved.push(proposal.item_id);
        continue;
      }
      byID.set(proposal.item_id, next);
    }
  }
  if (evidence.sourceEnd !== undefined) {
    const retained = new Set(candidates.map((i) => i.item_id));
    for (const [key, old] of byID) {
      if (
        !retained.has(key) &&
        frozenByID.has(key) &&
        !old.obligation_scope &&
        !old.constraints.length &&
        !old.unfulfilled_commitments.length &&
        revision(old) === revision(frozenByID.get(key)!) &&
        old.tier !== "MINIMAL"
      )
        byID.set(key, { ...old, tier: "MINIMAL", revision: revision(old) + 1 });
    }
  }
  for (const item of byID.values()) {
    const old = store.find<MemoryItemState>("MemoryItemState", item.item_id);
    const prior = old?.item ?? all.find((i) => i.item_id === item.item_id);
    if (prior && JSON.stringify(prior) === JSON.stringify(item)) continue;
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

/** Narrow explicit Master-authorized candidate admission. Caller independently
 * authenticates the decision and original source; this helper retains #124's
 * full authority limits, lifecycle guards and existing constraint merge path. */
export function adoptMaintenanceAuthority(
  store: Store,
  cs: Consciousness,
  args: {
    action:
      | "create_item"
      | "create_commitment"
      | "adopt_constraint"
      | "retract_constraint"
      | "replace_constraint";
    target_id: string;
    target_revision: number;
    value?: string;
    old_constraint?: string;
    source_quote: string;
    source_refs: ObjectRef[];
    source_event_ids: string[];
    source_end: number;
    cycle_id: string;
    decision_event_id: string;
    operation_id: string;
    proposal_item?: WorkItem;
  },
) {
  const all = memoryItems(store, cs),
    commitments = migrateCommitments(cs);
  const stamp = new Date().toISOString();
  if (args.action === "create_commitment") {
    if (
      args.target_revision !== 0 ||
      commitments.some((c) => c.id === args.target_id) ||
      all.some((i) => i.item_id === args.target_id)
    )
      fail("MEMORY_TARGET_CONFLICT");
    const value = args.value ?? args.source_quote;
    if (!value || value.length > 1200 || !args.source_quote.includes(value))
      fail("MEMORY_INVALID_SOURCE_QUOTE");
    const next: MemoryCommitment = {
      id: args.target_id,
      revision: 1,
      state: "OPEN",
      text: value,
      source_refs: args.source_refs,
      task_refs: [],
      resolution_event_ids: [],
      source_event_ids: [...args.source_event_ids, args.decision_event_id],
      last_source_sequence: store.eventSequence + 1,
      last_activity_at: stamp,
      obligation_scope: value,
      residual_scope: value,
      last_receipt_id: args.operation_id,
    };
    const list = [...commitments, next];
    admit(cs, all, list, true);
    return {
      records: [] as MemoryItemState[],
      patch: projectedMemory(store, cs, list, all),
      target_revision: 1,
    };
  }
  if (args.action === "create_item") {
    if (
      args.target_revision !== 0 ||
      all.some((i) => i.item_id === args.target_id) ||
      commitments.some((c) => c.id === args.target_id)
    )
      fail("MEMORY_TARGET_CONFLICT");
    const proposed = args.proposal_item;
    if (
      !proposed ||
      proposed.constraints.some((c) => !args.source_quote.includes(c))
    )
      fail("MEMORY_INVALID_SOURCE_QUOTE");
    const item: WorkItem = {
      ...proposed,
      item_id: args.target_id,
      summary: args.source_quote.slice(0, 1800),
      state: "OPEN",
      revision: 1,
      goals: [],
      decisions: [],
      open_questions: [],
      unfulfilled_commitments: [],
      task_refs: [],
      source_refs: args.source_refs,
      source_event_ids: [...args.source_event_ids, args.decision_event_id],
      last_source_sequence: store.eventSequence + 1,
      last_activity_at: stamp,
      last_receipt_id: args.operation_id,
    };
    admit(cs, [...all, item], commitments, true);
    return {
      records: [
        {
          schema_version: 1,
          record_type: "MemoryItemState",
          ...base(item.item_id),
          session_id: cs.session_id,
          state: "OPEN",
          item,
        },
      ] as MemoryItemState[],
      patch: projectedMemory(store, cs, commitments, [...all, item]),
      target_revision: 1,
    };
  }
  const old = all.find((i) => i.item_id === args.target_id);
  if (!old || revision(old) !== args.target_revision)
    fail("MEMORY_TARGET_CONFLICT");
  if ((old.state ?? "OPEN") !== "OPEN") fail("MEMORY_TERMINAL_TARGET");
  const priorControl = old.last_receipt_id
    ? store.find<Operation>("Operation", old.last_receipt_id)
    : undefined;
  if (
    (old.last_source_sequence ?? 0) > args.source_end &&
    !(
      priorControl?.action.action === "memory.maintenance.control" &&
      priorControl.action.resource === args.cycle_id
    )
  )
    fail("MEMORY_NEWER_AUTHORITY");
  const removing = args.action !== "adopt_constraint",
    adding = args.action !== "retract_constraint";
  if (
    removing &&
    (!args.old_constraint ||
      !old.constraints.includes(args.old_constraint) ||
      !args.source_quote.includes(args.old_constraint))
  )
    fail("MEMORY_INVALID_RETRACTION");
  if (
    adding &&
    (!args.value ||
      !args.source_quote.includes(args.value) ||
      !args.proposal_item?.constraints.includes(args.value))
  )
    fail("MEMORY_INVALID_SOURCE_QUOTE");
  const constraints = [
    ...new Set([
      ...old.constraints.filter((c) => !removing || c !== args.old_constraint),
      ...(adding ? [args.value!] : []),
    ]),
  ];
  if (constraints.length > Math.max(16, old.constraints.length))
    fail("MEMORY_CONSTRAINT_CAPACITY");
  const proposal = { ...old, constraints };
  const merged = mergeMemoryCandidate(
    store,
    cs,
    { ...cs, items: all },
    [proposal],
    commitments,
    {
      // Do not demote unrelated items in this explicitly scoped operation.
      additions: adding
        ? [
            {
              item_id: old.item_id,
              constraint: args.value!,
              source_quote: args.source_quote,
            },
          ]
        : [],
      retractions: removing
        ? [
            {
              item_id: old.item_id,
              constraint: args.old_constraint!,
              source_quote: args.source_quote,
            },
          ]
        : [],
    },
  );
  if (merged.unresolved.includes(old.item_id))
    fail("MEMORY_CONSTRAINT_CAPACITY");
  const updated = merged.records.find((r) => r.id === old.item_id)?.item ?? old;
  const item = {
    ...updated,
    revision: revision(old) + 1,
    last_activity_at: stamp,
    last_source_sequence: store.eventSequence + 1,
    last_receipt_id: args.operation_id,
    source_event_ids: [...(old.source_event_ids ?? []), args.decision_event_id],
    source_refs: [
      ...new Map(
        [...old.source_refs, ...args.source_refs].map((r) => [r.sha256, r]),
      ).values(),
    ],
  };
  const record = store.find<MemoryItemState>("MemoryItemState", item.item_id);
  const records = [
    {
      ...(record ? revise(record, {}) : base(item.item_id)),
      schema_version: 1,
      record_type: "MemoryItemState",
      session_id: cs.session_id,
      state: "OPEN",
      item,
    },
  ] as MemoryItemState[];
  const items = all.map((i) => (i.item_id === item.item_id ? item : i));
  admit(cs, items, commitments, false);
  return {
    records,
    patch: projectedMemory(store, cs, commitments, items),
    target_revision: item.revision,
  };
}
