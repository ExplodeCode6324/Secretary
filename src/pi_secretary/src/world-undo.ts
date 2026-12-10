import type {
  Input,
  Operation,
  Scope,
  WorldAssertion,
  WorldEntity,
} from "./contracts.ts";
import { stableID } from "./execution-utils.ts";
import { base, revise, type Store, type Stored } from "./store.ts";
import { evidenceSource } from "./world-accept.ts";
import { WORLD_AUTO_RULE_ID } from "./world-admission.ts";
import { predicate } from "./world-catalog.ts";

export type WorldUndoConflict = {
  kind:
    | "FACT_SUPERSEDED"
    | "FACT_REVISION_CHANGED"
    | "NEWER_FACT_IN_SLOT"
    | "ENTITY_REVISION_CHANGED"
    | "ENTITY_REFERENCED_BY_NEWER_FACTS"
    | "ENTITY_RETIRED"
    | "EXPECTED_REVISION_MISMATCH"
    | "SECRETARY_RENAME_USE_PROFILE";
  record_id: string;
  fact_id?: string;
  entity_id?: string;
  current_status?: string | null;
  expected_revision?: number | null;
  current_revision?: number | null;
  current_live_facts: WorldAssertion[];
};

export type WorldUndoResult =
  | {
      status: "UNDONE";
      batch_id: string;
      undo_batch_id: string;
      reason: string | null;
      undone_at: string;
      retracted_fact_ids: string[];
      restored_fact_ids: string[];
      edited_entity_ids: string[];
      retired_entity_ids: string[];
      result_ids: string[];
    }
  | {
      status: "CONFLICT";
      batch_id: string;
      undo_batch_id: null;
      conflicts: WorldUndoConflict[];
      current_live_facts: WorldAssertion[];
    };

export type PreparedWorldUndo =
  | {
      status: "READY";
      records: Stored[];
      result: Extract<WorldUndoResult, { status: "UNDONE" }>;
      validated_source_event_ids?: string[];
    }
  | {
      status: "CONFLICT";
      result: Extract<WorldUndoResult, { status: "CONFLICT" }>;
    };

export type PrepareUndoOptions = {
  undoBatchID: string;
  reason?: string | null;
  expected_revisions?: Record<string, number>;
  actor?: "MASTER_UI" | "MAIN";
  scope?: Scope;
  source_event_ids?: string[];
};

export function verifyMainUndoSourceEvents(
  store: Store,
  ids: unknown,
  scope: Scope,
  replay = false,
): string[] {
  if (
    !Array.isArray(ids) ||
    ids.length < 1 ||
    ids.length > 20 ||
    ids.some((x) => typeof x !== "string" || !x.trim()) ||
    new Set(ids).size !== ids.length
  ) {
    throw Error("WORLD_UNDO_MASTER_EVIDENCE_REQUIRED");
  }
  const sourceEventIDs = ids as string[];
  for (const evID of sourceEventIDs) {
    const ev = store.eventById(evID);
    if (
      !ev ||
      ev.scope.session_id !== scope.session_id ||
      ev.actor !== "MASTER_UI" ||
      ev.event_type !== "input.accepted"
    ) {
      throw Error("WORLD_UNDO_MASTER_EVIDENCE_REQUIRED");
    }
    const input = store.read<Input>(ev.payload);
    if (input.producer !== "MASTER" || input.attachments?.length) {
      throw Error("WORLD_UNDO_MASTER_EVIDENCE_REQUIRED");
    }
  }
  if (!replay) {
    try {
      const source = evidenceSource(store, sourceEventIDs, scope);
      if (source.kind !== "MASTER") {
        throw Error("WORLD_UNDO_MASTER_EVIDENCE_REQUIRED");
      }
    } catch {
      throw Error("WORLD_UNDO_MASTER_EVIDENCE_REQUIRED");
    }
  }
  return sourceEventIDs;
}

export function verifyMainUndoAuthority(
  store: Store,
  batchID: string,
  scope: Scope | undefined,
  sourceEventIDs: unknown,
  replay = false,
): string[] {
  const op = store
    .all<Operation>("Operation")
    .find(
      (o) =>
        o.action.action === "world.change" && o.action.intent_id === batchID,
    );
  if (
    !op ||
    op.state !== "SUCCEEDED" ||
    op.rule_id !== WORLD_AUTO_RULE_ID ||
    op.world_admission?.mode !== "AUTO_POLICY"
  ) {
    throw Error("WORLD_UNDO_AUTO_ONLY");
  }
  if (!scope || op.scope.session_id !== scope.session_id) {
    throw Error("WORLD_UNDO_SESSION_MISMATCH");
  }
  return verifyMainUndoSourceEvents(store, sourceEventIDs, scope, replay);
}

export function findBatchCommitFrame(store: Store, batchID: string) {
  return store.projectionFrames.find((frame) =>
    frame.log_records.some(
      (e) =>
        e.event_type === "world.changed" &&
        (store.read<{ batch_id?: string }>(e.payload)?.batch_id === batchID),
    ),
  );
}

export function undoneByBatchID(store: Store, batchID: string): string | null {
  const ev = store
    .events("world.undone")
    .find((e) => store.read<{ batch_id?: string }>(e.payload)?.batch_id === batchID);
  return ev ? store.read<{ undo_batch_id: string }>(ev.payload).undo_batch_id : null;
}

function snapshotBefore<T extends Stored>(
  store: Store,
  objectType: T["record_type"],
  objectID: string,
  beforeSequence: number,
  expectedRevision: number,
): T | undefined {
  for (let i = store.projectionFrames.length - 1; i >= 0; i--) {
    const frame = store.projectionFrames[i];
    if (frame.sequence >= beforeSequence) continue;
    for (const m of frame.mutations) {
      if (
        m.object_type === objectType &&
        m.object_id === objectID &&
        m.new_revision === expectedRevision
      ) {
        return store.read<T>(m.snapshot);
      }
    }
  }
  return undefined;
}

/** Pure deterministic compensating undo planner & version-safety verifier. */
export function prepareWorldUndo(
  store: Store,
  batchID: string,
  options: PrepareUndoOptions,
  at: string,
): PreparedWorldUndo {
  const op = store
    .all<Operation>("Operation")
    .find(
      (o) =>
        o.action.action === "world.change" && o.action.intent_id === batchID,
    );
  if (op && op.state !== "SUCCEEDED") {
    throw Error("WORLD_BATCH_NOT_COMMITTED");
  }
  const batchFrame = findBatchCommitFrame(store, batchID);
  if (!batchFrame) {
    throw Error("WORLD_BATCH_NOT_FOUND");
  }
  if (undoneByBatchID(store, batchID)) {
    throw Error("WORLD_BATCH_ALREADY_UNDONE");
  }
  const validatedSourceEventIDs =
    options.actor === "MAIN"
      ? verifyMainUndoAuthority(
          store,
          batchID,
          options.scope,
          options.source_event_ids,
          false,
        )
      : [];
  if (options.expected_revisions) {
    for (const [, rev] of Object.entries(options.expected_revisions)) {
      if (!Number.isSafeInteger(rev) || rev < 1) {
        throw Error("INVALID_EXPECTED_REVISIONS");
      }
    }
  }

  const allLiveFacts = store
    .all<WorldAssertion>("WorldAssertion")
    .filter((f) => f.status === "LIVE");

  const slotLiveFacts = (
    subjectID: string,
    predicateKey: string,
    topic: string,
  ): WorldAssertion[] => {
    const pred = predicate(predicateKey);
    return allLiveFacts.filter(
      (f) =>
        f.subject_id === subjectID &&
        f.predicate_key === predicateKey &&
        (pred?.cardinality === "SINGLE" || f.topic === topic),
    );
  };

  const hasNewerSlotFact = (
    subjectID: string,
    predicateKey: string,
    topic: string,
    excludeID: string,
  ): boolean => {
    const pred = predicate(predicateKey);
    const others = slotLiveFacts(subjectID, predicateKey, topic).filter(
      (f) => f.id !== excludeID,
    );
    if (pred?.cardinality === "SINGLE") return others.length > 0;
    return others.some(
      (f) =>
        f.replaces_id === excludeID ||
        store.firstSequence("WorldAssertion", f.id) > batchFrame.sequence,
    );
  };

  const conflicts: WorldUndoConflict[] = [];

  if (options.expected_revisions) {
    for (const [recordID, expectedRev] of Object.entries(
      options.expected_revisions,
    )) {
      const fact = store.find<WorldAssertion>("WorldAssertion", recordID);
      const entity = fact
        ? undefined
        : store.find<WorldEntity>("WorldEntity", recordID);
      const current = fact ?? entity;
      if (!current || current.revision !== expectedRev) {
        conflicts.push({
          kind: "EXPECTED_REVISION_MISMATCH",
          record_id: recordID,
          ...(fact ? { fact_id: fact.id } : entity ? { entity_id: entity.id } : {}),
          current_status: fact ? fact.status : null,
          expected_revision: expectedRev,
          current_revision: current?.revision ?? null,
          current_live_facts: fact
            ? slotLiveFacts(fact.subject_id, fact.predicate_key, fact.topic)
            : [],
        });
      }
    }
  }

  const createdFacts: WorldAssertion[] = [];
  const transitionedFacts = new Map<
    string,
    { pre: WorldAssertion; post: WorldAssertion }
  >();
  const createdEntities: WorldEntity[] = [];
  const modifiedEntities: { pre: WorldEntity; post: WorldEntity }[] = [];

  for (const m of batchFrame.mutations) {
    if (m.object_type === "WorldAssertion") {
      const post = store.read<WorldAssertion>(m.snapshot);
      if (m.expected_revision === 0) {
        createdFacts.push(post);
      } else {
        const pre = snapshotBefore<WorldAssertion>(
          store,
          "WorldAssertion",
          m.object_id,
          batchFrame.sequence,
          m.expected_revision,
        );
        if (pre) transitionedFacts.set(post.id, { pre, post });
      }
    } else if (m.object_type === "WorldEntity") {
      const post = store.read<WorldEntity>(m.snapshot);
      if (m.expected_revision === 0) {
        createdEntities.push(post);
      } else {
        const pre = snapshotBefore<WorldEntity>(
          store,
          "WorldEntity",
          m.object_id,
          batchFrame.sequence,
          m.expected_revision,
        );
        if (pre) modifiedEntities.push({ pre, post });
      }
    }
  }

  // Pair CORRECT mutations (A -> B where B.replaces_id === A.id and A transitioned to SUPERSEDED)
  const correctPairs: { preA: WorldAssertion; postA: WorldAssertion; postB: WorldAssertion }[] = [];
  const standaloneAsserts: WorldAssertion[] = [];
  const pairedOldIDs = new Set<string>();

  for (const factB of createdFacts) {
    const oldEntry = factB.replaces_id
      ? transitionedFacts.get(factB.replaces_id)
      : undefined;
    if (oldEntry && oldEntry.post.status === "SUPERSEDED") {
      correctPairs.push({
        preA: oldEntry.pre,
        postA: oldEntry.post,
        postB: factB,
      });
      pairedOldIDs.add(oldEntry.pre.id);
    } else {
      standaloneAsserts.push(factB);
    }
  }

  const standaloneRetracts: { pre: WorldAssertion; post: WorldAssertion }[] = [];
  for (const [id, entry] of transitionedFacts) {
    if (!pairedOldIDs.has(id) && entry.post.status === "RETRACTED") {
      standaloneRetracts.push(entry);
    }
  }

  const mutations: Stored[] = [];
  const retractedIDs = new Set<string>();
  const restoredFactIDs: string[] = [];
  const editedEntityIDs: string[] = [];
  const retiredEntityIDs: string[] = [];

  // 1. Standalone ASSERTs -> retract if still LIVE at post-batch revision
  for (const factB of standaloneAsserts) {
    const cur = store.find<WorldAssertion>("WorldAssertion", factB.id);
    if (!cur || cur.status !== "LIVE" || cur.revision !== factB.revision) {
      conflicts.push({
        kind: "FACT_SUPERSEDED",
        record_id: factB.id,
        fact_id: factB.id,
        current_status: cur?.status ?? null,
        expected_revision: factB.revision,
        current_revision: cur?.revision ?? null,
        current_live_facts: slotLiveFacts(
          factB.subject_id,
          factB.predicate_key,
          factB.topic,
        ),
      });
      continue;
    }
    retractedIDs.add(cur.id);
    mutations.push({ ...revise(cur, { status: "RETRACTED" }), updated_at: at });
  }

  // 2. CORRECT (A -> B) -> retract B + create compensating assertion restoring A
  for (const { preA, postB } of correctPairs) {
    const curB = store.find<WorldAssertion>("WorldAssertion", postB.id);
    if (!curB || curB.status !== "LIVE" || curB.revision !== postB.revision) {
      conflicts.push({
        kind: "FACT_SUPERSEDED",
        record_id: postB.id,
        fact_id: postB.id,
        current_status: curB?.status ?? null,
        expected_revision: postB.revision,
        current_revision: curB?.revision ?? null,
        current_live_facts: slotLiveFacts(
          postB.subject_id,
          postB.predicate_key,
          postB.topic,
        ),
      });
      continue;
    }
    if (
      hasNewerSlotFact(
        postB.subject_id,
        postB.predicate_key,
        postB.topic,
        postB.id,
      )
    ) {
      conflicts.push({
        kind: "NEWER_FACT_IN_SLOT",
        record_id: postB.id,
        fact_id: postB.id,
        current_status: curB.status,
        expected_revision: postB.revision,
        current_revision: curB.revision,
        current_live_facts: slotLiveFacts(
          postB.subject_id,
          postB.predicate_key,
          postB.topic,
        ),
      });
      continue;
    }
    const subjEntity = store.find<WorldEntity>("WorldEntity", preA.subject_id);
    const objEntity = preA.object_entity_id
      ? store.find<WorldEntity>("WorldEntity", preA.object_entity_id)
      : undefined;
    if (
      !subjEntity ||
      subjEntity.retired_at ||
      (preA.object_entity_id && (!objEntity || objEntity.retired_at))
    ) {
      conflicts.push({
        kind: "ENTITY_RETIRED",
        record_id: preA.subject_id,
        entity_id: preA.subject_id,
        fact_id: postB.id,
        current_live_facts: slotLiveFacts(
          postB.subject_id,
          postB.predicate_key,
          postB.topic,
        ),
      });
      continue;
    }
    retractedIDs.add(curB.id);
    mutations.push({ ...revise(curB, { status: "RETRACTED" }), updated_at: at });
    const restored: WorldAssertion = {
      ...base(stableID(options.undoBatchID + ":restore:" + preA.id)),
      updated_at: at,
      schema_version: 1,
      record_type: "WorldAssertion",
      subject_id: preA.subject_id,
      predicate_key: preA.predicate_key,
      topic: preA.topic,
      value: structuredClone(preA.value),
      object_entity_id: preA.object_entity_id,
      keywords: [...preA.keywords],
      source_kind: preA.source_kind,
      evidence_event_ids: validatedSourceEventIDs.length
        ? [...new Set([...preA.evidence_event_ids, ...validatedSourceEventIDs])]
        : [...preA.evidence_event_ids],
      valid_from: preA.valid_from,
      valid_to: preA.valid_to,
      observed_at: preA.observed_at,
      fresh_until: preA.fresh_until,
      note: preA.note,
      status: "LIVE",
      replaces_id: postB.id,
      change_id: stableID(options.undoBatchID + ":change:" + postB.id),
    };
    restoredFactIDs.push(restored.id);
    mutations.push(restored);
  }

  // 3. Standalone RETRACT (A -> RETRACTED) -> restore A if no newer live fact in slot
  for (const { pre, post } of standaloneRetracts) {
    const curA = store.find<WorldAssertion>("WorldAssertion", post.id);
    if (!curA || curA.status !== "RETRACTED" || curA.revision !== post.revision) {
      conflicts.push({
        kind: "FACT_REVISION_CHANGED",
        record_id: post.id,
        fact_id: post.id,
        current_status: curA?.status ?? null,
        expected_revision: post.revision,
        current_revision: curA?.revision ?? null,
        current_live_facts: slotLiveFacts(
          pre.subject_id,
          pre.predicate_key,
          pre.topic,
        ),
      });
      continue;
    }
    if (hasNewerSlotFact(pre.subject_id, pre.predicate_key, pre.topic, pre.id)) {
      conflicts.push({
        kind: "NEWER_FACT_IN_SLOT",
        record_id: post.id,
        fact_id: post.id,
        current_status: curA.status,
        expected_revision: post.revision,
        current_revision: curA.revision,
        current_live_facts: slotLiveFacts(
          pre.subject_id,
          pre.predicate_key,
          pre.topic,
        ),
      });
      continue;
    }
    const subjEntity = store.find<WorldEntity>("WorldEntity", pre.subject_id);
    const objEntity = pre.object_entity_id
      ? store.find<WorldEntity>("WorldEntity", pre.object_entity_id)
      : undefined;
    if (
      !subjEntity ||
      subjEntity.retired_at ||
      (pre.object_entity_id && (!objEntity || objEntity.retired_at))
    ) {
      conflicts.push({
        kind: "ENTITY_RETIRED",
        record_id: pre.subject_id,
        entity_id: pre.subject_id,
        fact_id: post.id,
        current_live_facts: slotLiveFacts(
          pre.subject_id,
          pre.predicate_key,
          pre.topic,
        ),
      });
      continue;
    }
    const restored: WorldAssertion = {
      ...base(stableID(options.undoBatchID + ":restore:" + pre.id)),
      updated_at: at,
      schema_version: 1,
      record_type: "WorldAssertion",
      subject_id: pre.subject_id,
      predicate_key: pre.predicate_key,
      topic: pre.topic,
      value: structuredClone(pre.value),
      object_entity_id: pre.object_entity_id,
      keywords: [...pre.keywords],
      source_kind: pre.source_kind,
      evidence_event_ids: validatedSourceEventIDs.length
        ? [...new Set([...pre.evidence_event_ids, ...validatedSourceEventIDs])]
        : [...pre.evidence_event_ids],
      valid_from: pre.valid_from,
      valid_to: pre.valid_to,
      observed_at: pre.observed_at,
      fresh_until: pre.fresh_until,
      note: pre.note,
      status: "LIVE",
      replaces_id: pre.id,
      change_id: stableID(options.undoBatchID + ":restore-change:" + pre.id),
    };
    restoredFactIDs.push(restored.id);
    mutations.push(restored);
  }

  // 4. CREATE_ENTITY -> retire if unchanged and no remaining live facts reference it
  for (const entity of createdEntities) {
    const curE = store.find<WorldEntity>("WorldEntity", entity.id);
    if (
      !curE ||
      curE.retired_at !== null ||
      curE.revision !== entity.revision ||
      curE.role
    ) {
      conflicts.push({
        kind: "ENTITY_REVISION_CHANGED",
        record_id: entity.id,
        entity_id: entity.id,
        expected_revision: entity.revision,
        current_revision: curE?.revision ?? null,
        current_live_facts: allLiveFacts.filter(
          (f) => f.subject_id === entity.id || f.object_entity_id === entity.id,
        ),
      });
      continue;
    }
    const referencing = allLiveFacts.filter(
      (f) =>
        !retractedIDs.has(f.id) &&
        (f.subject_id === entity.id || f.object_entity_id === entity.id),
    );
    if (referencing.length > 0) {
      conflicts.push({
        kind: "ENTITY_REFERENCED_BY_NEWER_FACTS",
        record_id: entity.id,
        entity_id: entity.id,
        expected_revision: entity.revision,
        current_revision: curE.revision,
        current_live_facts: referencing,
      });
      continue;
    }
    retiredEntityIDs.push(curE.id);
    mutations.push({ ...revise(curE, { retired_at: at }), updated_at: at });
  }

  // 5. EDIT_ENTITY / RETIRE_ENTITY -> restore previous display_name, aliases & retired_at if revision unchanged
  for (const { pre, post } of modifiedEntities) {
    const curE = store.find<WorldEntity>("WorldEntity", post.id);
    if (!curE || curE.revision !== post.revision) {
      conflicts.push({
        kind: "ENTITY_REVISION_CHANGED",
        record_id: post.id,
        entity_id: post.id,
        expected_revision: post.revision,
        current_revision: curE?.revision ?? null,
        current_live_facts: allLiveFacts.filter(
          (f) => f.subject_id === post.id || f.object_entity_id === post.id,
        ),
      });
      continue;
    }
    if (curE.role === "SECRETARY" && pre.display_name !== curE.display_name) {
      conflicts.push({
        kind: "SECRETARY_RENAME_USE_PROFILE",
        record_id: post.id,
        entity_id: post.id,
        expected_revision: post.revision,
        current_revision: curE.revision,
        current_live_facts: [],
      });
      continue;
    }
    editedEntityIDs.push(curE.id);
    mutations.push({
      ...revise(curE, {
        display_name: pre.display_name,
        aliases: [...pre.aliases],
        retired_at: pre.retired_at,
      }),
      updated_at: at,
    });
  }

  if (conflicts.length > 0) {
    const uniqueLive = new Map<string, WorldAssertion>();
    for (const c of conflicts) {
      for (const f of c.current_live_facts) uniqueLive.set(f.id, f);
    }
    return {
      status: "CONFLICT",
      result: {
        status: "CONFLICT",
        batch_id: batchID,
        undo_batch_id: null,
        conflicts,
        current_live_facts: [...uniqueLive.values()],
      },
    };
  }

  return {
    status: "READY",
    records: mutations,
    ...(validatedSourceEventIDs.length
      ? { validated_source_event_ids: validatedSourceEventIDs }
      : {}),
    result: {
      status: "UNDONE",
      batch_id: batchID,
      undo_batch_id: options.undoBatchID,
      reason: options.reason ?? null,
      undone_at: at,
      retracted_fact_ids: [...retractedIDs],
      restored_fact_ids: restoredFactIDs,
      edited_entity_ids: editedEntityIDs,
      retired_entity_ids: retiredEntityIDs,
      result_ids: mutations.map((m) => m.id),
    },
  };
}
