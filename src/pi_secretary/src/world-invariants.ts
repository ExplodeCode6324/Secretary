import { isDeepStrictEqual } from "node:util";
import type { Store, Stored } from "./store.ts";
import type {
  JournalTransaction,
  WorldEntity,
  WorldAssertion,
  CoreIdentity,
  AssistantProfile,
  Operation,
  AuthorizationRequest,
  AuthorizationRule,
  Input,
  ApiCommand,
} from "./contracts.ts";
import { roleID, acceptWorldChange, type WorldBatch } from "./world-accept.ts";
import {
  WORLD_ADMISSION_POLICY,
  WORLD_AUTO_RULE_ID,
  WORLD_THIRD_PARTY_ACTION,
  evaluateWorldAdmission,
} from "./world-admission.ts";
import {
  findBatchCommitFrame,
  prepareWorldUndo,
  undoneByBatchID,
  verifyMainUndoAuthority,
} from "./world-undo.ts";
import { validateWorldLabel } from "./world-catalog.ts";
/** Runs on live commit and historical replay; legacy record decoding is deliberately retained. */
export function validateWorldFrame(
  store: Store,
  txn: JournalTransaction,
  staged: Stored[],
  replay = false,
) {
  const relevant =
    staged.some(
      (r) =>
        r.record_type.startsWith("World") ||
        r.record_type === "AssistantProfile" ||
        (r.record_type === "Operation" &&
          r.state === "SUCCEEDED" &&
          store.find<Operation>("Operation", r.id)?.state === "AUTHORIZED"),
    ) ||
    txn.log_records.some((e) =>
      ["world.undo_requested", "world.undone"].includes(e.event_type),
    );
  if (!relevant) return;
  const candidate = new Map(staged.map((r) => [r.record_type + ":" + r.id, r]));
  const get = (type: Stored["record_type"], id: string) =>
    candidate.get(type + ":" + id) ?? store.find(type, id);
  const entities = [
    ...store
      .all<WorldEntity>("WorldEntity")
      .filter((e) => !candidate.has("WorldEntity:" + e.id)),
    ...staged.filter((e): e is WorldEntity => e.record_type === "WorldEntity"),
  ];
  const worldMutations = staged.filter(
    (r) =>
      r.record_type === "WorldEntity" || r.record_type === "WorldAssertion",
  );
  const applying = staged.filter(
    (r): r is Operation =>
      r.record_type === "Operation" &&
      r.state === "SUCCEEDED" &&
      store.find<Operation>("Operation", r.id)?.state === "AUTHORIZED",
  );
  if (
    txn.log_records.some((e) => e.event_type === "operation.journal_applied") &&
    applying.length !== 1
  )
    throw Error("WORLD_APPLY_BUNDLE_REQUIRED");
  const genesis = staged.find((r) => r.record_type === "WorldGenesis");
  const ownerEvent = txn.log_records.find(
    (e) => e.event_type === "world.owner_requested",
  );
  const undoEvent = txn.log_records.find(
    (e) => e.event_type === "world.undo_requested",
  );
  const undoneEvent = txn.log_records.find(
    (e) => e.event_type === "world.undone",
  );
  if (Boolean(undoEvent) !== Boolean(undoneEvent))
    throw Error("WORLD_UNDO_NOT_ATOMIC");
  if (undoEvent && !worldMutations.length)
    throw Error("WORLD_UNDO_NOT_ATOMIC");
  if (genesis?.record_type === "WorldGenesis") {
    if (
      store.all("WorldGenesis").length ||
      store.all("WorldEntity").length ||
      store.all("WorldAssertion").length ||
      genesis.revision !== 1 ||
      genesis.entity_count !== entities.length ||
      genesis.assertion_count !==
        staged.filter((r) => r.record_type === "WorldAssertion").length ||
      !txn.log_records.some(
        (e) =>
          e.event_type === "world.genesis" &&
          isDeepStrictEqual(store.read(e.payload), genesis),
      )
    )
      throw Error("WORLD_GENESIS_NOT_ATOMIC");
    for (const role of ["MASTER", "SECRETARY"])
      if (entities.filter((e) => e.role === role).length !== 1)
        throw Error("WORLD_GENESIS_ROLE_MISSING");
  } else if (
    worldMutations.length &&
    !txn.log_records.some((e) => e.event_type === "operation.journal_applied")
  ) {
    const profileChange = staged.find(
      (r) => r.record_type === "AssistantProfile",
    );
    if (profileChange) {
      if (
        worldMutations.length !== 1 ||
        worldMutations[0].record_type !== "WorldEntity" ||
        worldMutations[0].role !== "SECRETARY"
      )
        throw Error("WORLD_PROFILE_EXTRA_MUTATION");
      const previous = store.find<WorldEntity>(
        "WorldEntity",
        worldMutations[0].id,
      );
      if (
        !previous ||
        !isDeepStrictEqual(previous.aliases, worldMutations[0].aliases)
      )
        throw Error("WORLD_PROFILE_EXTRA_MUTATION");
    } else if (ownerEvent) {
      if (ownerEvent.actor !== "MASTER_UI")
        throw Error("WORLD_OWNER_EVIDENCE_REQUIRED");
      if (!replay) {
        const expected = acceptWorldChange(
          store,
          store.read<WorldBatch>(ownerEvent.payload),
          {
            kind: "OWNER",
            scope: ownerEvent.scope,
            event: ownerEvent,
            owner_epoch: store.epoch,
          },
          worldMutations[0].updated_at,
        );
        if (!isDeepStrictEqual(expected.records, worldMutations))
          throw Error("WORLD_OWNER_MUTATIONS_MISMATCH");
      }
    } else if (undoEvent && undoneEvent) {
      if (!["MASTER_UI", "MAIN"].includes(undoEvent.actor))
        throw Error("WORLD_UNDO_AUTHORITY_REQUIRED");
      const req = store.read<{
        batch_id: string;
        undo_batch_id: string;
        reason?: string | null;
        expected_revisions?: Record<string, number>;
        source_event_ids?: string[];
      }>(undoEvent.payload);
      const undone = store.read<{
        batch_id: string;
        undo_batch_id: string;
        undone_at: string;
      }>(undoneEvent.payload);
      const changedEvent = txn.log_records.find(
        (e) => e.event_type === "world.changed",
      );
      const apiCmds = staged.filter(
        (r): r is ApiCommand => r.record_type === "ApiCommand",
      );
      if (
        !req.batch_id ||
        !req.undo_batch_id ||
        req.batch_id !== undone.batch_id ||
        req.undo_batch_id !== undone.undo_batch_id ||
        !changedEvent ||
        store.read<{ batch_id?: string; undo_of_batch_id?: string }>(
          changedEvent.payload,
        ).batch_id !== req.undo_batch_id ||
        store.read<{ undo_of_batch_id?: string }>(changedEvent.payload)
          .undo_of_batch_id !== req.batch_id ||
        apiCmds.length > 1 ||
        staged.length !== worldMutations.length + apiCmds.length ||
        staged.some(
          (r) =>
            !["WorldEntity", "WorldAssertion", "ApiCommand"].includes(
              r.record_type,
            ),
        ) ||
        (apiCmds.length === 1 &&
          apiCmds[0].command !== `world/batches/${req.batch_id}/undo`) ||
        !findBatchCommitFrame(store, req.batch_id)
      )
        throw Error("WORLD_UNDO_NOT_ATOMIC");
      if (undoneByBatchID(store, req.batch_id))
        throw Error("WORLD_BATCH_ALREADY_UNDONE");
      if (undoEvent.actor === "MAIN") {
        if (apiCmds.length > 0) throw Error("WORLD_UNDO_NOT_ATOMIC");
        verifyMainUndoAuthority(
          store,
          req.batch_id,
          undoEvent.scope,
          req.source_event_ids,
          replay,
        );
      }
      if (!replay) {
        const expected = prepareWorldUndo(
          store,
          req.batch_id,
          {
            undoBatchID: req.undo_batch_id,
            reason: req.reason ?? null,
            expected_revisions: req.expected_revisions,
            actor: undoEvent.actor as "MASTER_UI" | "MAIN",
            scope: undoEvent.scope,
            source_event_ids: req.source_event_ids,
          },
          worldMutations[0].updated_at,
        );
        if (
          expected.status !== "READY" ||
          !isDeepStrictEqual(expected.records, worldMutations)
        )
          throw Error("WORLD_UNDO_MUTATIONS_MISMATCH");
      }
    } else throw Error("WORLD_ACCEPTOR_REQUIRED");
  }
  const owner = store.all<CoreIdentity>("CoreIdentity")[0];
  for (const role of ["MASTER", "SECRETARY"] as const)
    if (entities.filter((e) => e.role === role).length > 1)
      throw Error("DUPLICATE_WORLD_ROLE");
  for (const r of staged) {
    if (r.record_type === "WorldGenesis" && store.find("WorldGenesis", r.id))
      throw Error("WORLD_GENESIS_IMMUTABLE");
    if (r.record_type === "WorldEntity") {
      if (!replay) {
        validateWorldLabel(r.display_name);
        r.aliases.forEach(validateWorldLabel);
      }
      const old = store.find<WorldEntity>("WorldEntity", r.id);
      if (
        old &&
        ["kind", "role", "external_key"].some(
          (k) => !isDeepStrictEqual((old as any)[k], (r as any)[k]),
        )
      )
        throw Error("WORLD_ENTITY_IDENTITY_IMMUTABLE");
      if (
        r.role &&
        (!owner ||
          r.id !== roleID(owner.owner_id, r.role) ||
          r.kind !== (r.role === "MASTER" ? "PERSON" : "SERVICE") ||
          r.external_key !== "core-owner:" + owner.owner_id + ":" + r.role ||
          r.retired_at)
      )
        throw Error("WORLD_ROLE_PROTECTED");
      if (r.role === "SECRETARY") {
        const p =
          staged.find(
            (x): x is AssistantProfile => x.record_type === "AssistantProfile",
          ) ?? store.all<AssistantProfile>("AssistantProfile")[0];
        if (!p || r.display_name !== (p.name.trim() || "Secretary"))
          throw Error("SECRETARY_PROFILE_NOT_ATOMIC");
      }
    }
    if (
      r.record_type === "AssistantProfile" &&
      store.all("WorldGenesis").length
    ) {
      if (!replay && r.name.trim()) validateWorldLabel(r.name);
      const e = entities.find((e) => e.role === "SECRETARY");
      if (!e || e.display_name !== (r.name.trim() || "Secretary"))
        throw Error("SECRETARY_PROFILE_NOT_ATOMIC");
    }
    if (r.record_type === "WorldAssertion") {
      const old = store.find<WorldAssertion>("WorldAssertion", r.id);
      if (old) {
        const strip = ({
          revision,
          updated_at,
          status,
          ...body
        }: WorldAssertion) => body;
        if (
          old.status !== "LIVE" ||
          !["SUPERSEDED", "RETRACTED"].includes(r.status) ||
          !isDeepStrictEqual(strip(old), strip(r))
        )
          throw Error("WORLD_ASSERTION_IMMUTABLE");
      }
      if (
        !get("WorldEntity", r.subject_id) ||
        (r.object_entity_id && !get("WorldEntity", r.object_entity_id))
      )
        throw Error("WORLD_ENTITY_REFERENCE_MISSING");
      for (const id of r.evidence_event_ids)
        if (
          !store.eventById(id) &&
          !txn.log_records.some((e) => e.event_id === id)
        )
          throw Error("WORLD_EVIDENCE_REFERENCE_MISSING");
    }
    if (r.record_type !== "Operation") continue;
    const old = store.find<Operation>("Operation", r.id);
    if (old?.state !== "AUTHORIZED" || r.state !== "SUCCEEDED") continue;
    // Scope imports have their own strict whole-frame validator.
    if (r.action.action === "scope.import") {
      if (
        r.rule_id === WORLD_AUTO_RULE_ID ||
        old.rule_id === WORLD_AUTO_RULE_ID
      )
        throw Error("WORLD_AUTO_ACTION_FORBIDDEN");
      if (worldMutations.length || genesis || ownerEvent || undoEvent)
        throw Error("WORLD_FRAME_UNEXPECTED_MUTATION");
      continue;
    }
    if (r.action.action !== "world.change")
      throw Error("JOURNAL_APPLY_ACTION_FORBIDDEN");
    if (old.owner_epoch !== txn.owner_epoch) throw Error("STALE_OWNER");
    const isAuto =
      old.rule_id === WORLD_AUTO_RULE_ID || r.rule_id === WORLD_AUTO_RULE_ID;
    if (isAuto) {
      const admission = r.world_admission;
      if (
        old.rule_id !== WORLD_AUTO_RULE_ID ||
        r.rule_id !== WORLD_AUTO_RULE_ID ||
        old.rule_revision !== 1 ||
        r.rule_revision !== 1 ||
        old.authorization_id !== null ||
        r.authorization_id !== null ||
        !isDeepStrictEqual(old.action, r.action) ||
        !isDeepStrictEqual(old.scope, r.scope) ||
        old.action.parameters_hash !== old.action.parameters_ref.sha256 ||
        r.effect !== "APPLIED" ||
        !r.receipt ||
        !admission ||
        admission.mode !== "AUTO_POLICY" ||
        admission.policy_version !== WORLD_ADMISSION_POLICY ||
        ![
          "MASTER_EXPLICIT_FACT",
          "MASTER_EXPLICIT_CORRECTION",
          "MASTER_EXPLICIT_RETRACTION",
          "MASTER_AUTHORIZED_THIRD_PARTY",
        ].includes(admission.basis) ||
        !admission.source_event_ids.length
      )
        throw Error("WORLD_AUTO_GRANT_NOT_ATOMIC");
      if (
        staged.length !== worldMutations.length + 1 ||
        staged.some(
          (x) =>
            !["WorldEntity", "WorldAssertion", "Operation"].includes(
              x.record_type,
            ),
        ) ||
        applying.length !== 1
      )
        throw Error("WORLD_FRAME_UNEXPECTED_MUTATION");
      const receipt = store.read<any>(r.receipt);
      if (
        !txn.log_records.some(
          (e) =>
            e.event_type === "operation.journal_applied" &&
            isDeepStrictEqual(store.read(e.payload), r),
        ) ||
        !txn.log_records.some(
          (e) =>
            e.event_type === "world.changed" &&
            isDeepStrictEqual(store.read(e.payload), receipt),
        )
      )
        throw Error("WORLD_RESULT_NOT_ATOMIC");
      const batch = store.read<WorldBatch>(old.action.parameters_ref);
      if (
        batch.changes.some((c) => c.intent === "RETIRE_ENTITY") ||
        worldMutations.some(
          (m) => m.record_type === "WorldEntity" && m.retired_at !== null,
        )
      )
        throw Error("WORLD_AUTO_ADMISSION_MISMATCH");
      const isMasterTextEvent = (eventID: string) => {
        const e = store.eventById(eventID);
        if (!e || e.actor !== "MASTER_UI") return false;
        if (e.event_type === "world.owner_requested") return true;
        if (e.event_type === "input.accepted") {
          const inp = store.read<Input>(e.payload);
          return inp.producer === "MASTER" && !inp.attachments?.length;
        }
        return false;
      };
      for (const evID of admission.source_event_ids) {
        if (!store.eventById(evID))
          throw Error("WORLD_AUTO_ADMISSION_MISMATCH");
      }
      if (admission.basis === "MASTER_AUTHORIZED_THIRD_PARTY") {
        const grant = admission.authorized_grant_id
          ? store.find<AuthorizationRule>(
              "AuthorizationRule",
              admission.authorized_grant_id,
            )
          : undefined;
        if (
          !grant ||
          grant.created_by !== "MASTER_UI" ||
          !grant.actions.includes(WORLD_THIRD_PARTY_ACTION)
        )
          throw Error("WORLD_AUTO_ADMISSION_MISMATCH");
        for (const m of worldMutations) {
          if (m.record_type !== "WorldAssertion") continue;
          if (m.source_kind === "MASTER") {
            if (!m.evidence_event_ids.every(isMasterTextEvent))
              throw Error("WORLD_AUTO_ADMISSION_MISMATCH");
          } else if (
            m.source_kind !== "TASK_REPORT" &&
            m.source_kind !== "OBSERVATION"
          ) {
            throw Error("WORLD_AUTO_ADMISSION_MISMATCH");
          }
        }
      } else {
        if (!admission.source_event_ids.every(isMasterTextEvent))
          throw Error("WORLD_AUTO_ADMISSION_MISMATCH");
      }
      if (replay) continue;
      const expected = acceptWorldChange(
        store,
        batch,
        { kind: "MODEL", scope: old.scope, owner_epoch: txn.owner_epoch },
        receipt.applied_at,
      );
      const evaluated = evaluateWorldAdmission(
        store,
        batch,
        expected,
        old.scope,
        receipt.applied_at,
      );
      const actual = staged.filter((x) =>
        ["WorldEntity", "WorldAssertion"].includes(x.record_type),
      );
      if (
        evaluated.admission.mode !== "AUTO_POLICY" ||
        evaluated.admission.basis !== admission.basis ||
        (evaluated.admission.authorized_grant_id ?? null) !==
          (admission.authorized_grant_id ?? null) ||
        !isDeepStrictEqual(
          evaluated.admission.source_event_ids,
          admission.source_event_ids,
        ) ||
        !isDeepStrictEqual(
          evaluated.admission.target_revisions,
          admission.target_revisions,
        ) ||
        !isDeepStrictEqual(expected.records, actual) ||
        !isDeepStrictEqual(expected.result_ids, receipt.result_ids) ||
        !isDeepStrictEqual(expected.conflicts, receipt.conflicts)
      )
        throw Error("WORLD_AUTO_ADMISSION_MISMATCH");
      continue;
    }
    const a = old.authorization_id
      ? store.find<AuthorizationRequest>(
          "AuthorizationRequest",
          old.authorization_id,
        )
      : undefined;
    const consumed = a
      ? candidate.get("AuthorizationRequest:" + a.id)
      : undefined;
    if (
      !a ||
      a.state !== "APPROVED" ||
      consumed?.record_type !== "AuthorizationRequest" ||
      consumed.state !== "CONSUMED" ||
      !consumed.consumed_at ||
      !isDeepStrictEqual(a.action, old.action) ||
      !isDeepStrictEqual(old.action, r.action) ||
      r.effect !== "APPLIED" ||
      !r.receipt ||
      r.rule_id ||
      r.authorization_id !== old.authorization_id ||
      !isDeepStrictEqual(r.scope, old.scope) ||
      consumed.operation_id !== old.id ||
      !isDeepStrictEqual(consumed.action, a.action) ||
      !isDeepStrictEqual(consumed.scope, a.scope) ||
      consumed.decided_by !== a.decided_by ||
      consumed.decision_id !== a.decision_id ||
      !isDeepStrictEqual(a.scope, old.scope) ||
      (a.expires_at && Date.parse(a.expires_at) <= Date.parse(txn.committed_at))
    )
      throw Error("WORLD_GRANT_NOT_ATOMIC");
    if (
      staged.length !== worldMutations.length + 2 ||
      staged.some(
        (x) =>
          ![
            "WorldEntity",
            "WorldAssertion",
            "AuthorizationRequest",
            "Operation",
          ].includes(x.record_type),
      ) ||
      applying.length !== 1
    )
      throw Error("WORLD_FRAME_UNEXPECTED_MUTATION");
    const receipt = store.read<any>(r.receipt);
    if (
      !txn.log_records.some(
        (e) =>
          e.event_type === "operation.journal_applied" &&
          isDeepStrictEqual(store.read(e.payload), r),
      ) ||
      !txn.log_records.some(
        (e) =>
          e.event_type === "world.changed" &&
          isDeepStrictEqual(store.read(e.payload), receipt),
      )
    )
      throw Error("WORLD_RESULT_NOT_ATOMIC");
    // Historical frames retain structural integrity checks above, but never
    // re-run today's catalog, provenance policy or conflict algorithm.
    if (replay) continue;
    const expected = acceptWorldChange(
      store,
      store.read<WorldBatch>(old.action.parameters_ref),
      { kind: "MODEL", scope: old.scope, owner_epoch: txn.owner_epoch },
      receipt.applied_at,
    );
    const actual = staged.filter((x) =>
      ["WorldEntity", "WorldAssertion"].includes(x.record_type),
    );
    if (
      !isDeepStrictEqual(expected.records, actual) ||
      !isDeepStrictEqual(expected.result_ids, receipt.result_ids) ||
      !isDeepStrictEqual(expected.conflicts, receipt.conflicts)
    )
      throw Error("WORLD_APPROVED_MUTATIONS_MISMATCH");
  }
}
