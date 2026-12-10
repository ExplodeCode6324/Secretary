import type {
  AuthorizationRule,
  Scope,
  WorldAdmission,
  WorldAssertion,
  WorldClaimKind,
  WorldEntity,
} from "./contracts.ts";
import { hash, type Store } from "./store.ts";
import { stableID } from "./execution-utils.ts";
import {
  canonicalValue,
  evidenceSource,
  resolveWorldEntity,
  worldConflicts,
  type WorldBatch,
} from "./world-accept.ts";
import { normalize, predicate } from "./world-catalog.ts";
import { liveFacts, worldSnapshot } from "./world-recall.ts";

export const WORLD_ADMISSION_POLICY = "world-admission-v1" as const;
export const WORLD_AUTO_RULE_ID = "builtin:world-auto-v1" as const;
export const WORLD_THIRD_PARTY_ACTION = "world.record_third_party" as const;
export const WORLD_UNDO_WINDOW_MS = 15 * 60 * 1000;

export type ThirdPartyWorldConstraints = {
  kind: "world-third-party";
  source_kinds: ("TASK_REPORT" | "OBSERVATION")[];
  predicates?: string[];
  subject_ids?: string[];
};

export type WorldAdmissionEvaluation = {
  admission: WorldAdmission;
  auto_eligible_indices: number[];
  reasons: string[];
};

export function validThirdPartyConstraints(
  value: unknown,
): value is ThirdPartyWorldConstraints {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const c = value as Record<string, unknown>;
  const keys = Object.keys(c);
  if (
    c.kind !== "world-third-party" ||
    !keys.every((k) =>
      ["kind", "source_kinds", "predicates", "subject_ids"].includes(k),
    )
  )
    return false;
  if (
    !Array.isArray(c.source_kinds) ||
    c.source_kinds.length < 1 ||
    c.source_kinds.some((s) => s !== "TASK_REPORT" && s !== "OBSERVATION")
  )
    return false;
  if (
    c.predicates !== undefined &&
    (!Array.isArray(c.predicates) ||
      c.predicates.length < 1 ||
      c.predicates.some(
        (p) => typeof p !== "string" || !p || p === "entity.guideline",
      ))
  )
    return false;
  if (
    c.subject_ids !== undefined &&
    (!Array.isArray(c.subject_ids) ||
      c.subject_ids.length < 1 ||
      c.subject_ids.some((s) => typeof s !== "string" || !s))
  )
    return false;
  return true;
}

export function verifyThirdPartyGrant(
  store: Store,
  grantID: string,
  sourceKind: WorldAssertion["source_kind"],
  predicateKey: string,
  subjectID: string,
  at: string,
): { ok: true; rule: AuthorizationRule } | { ok: false; reason: string } {
  if (sourceKind !== "TASK_REPORT" && sourceKind !== "OBSERVATION")
    return { ok: false, reason: "THIRD_PARTY_SOURCE_REQUIRED" };
  if (predicateKey === "entity.guideline")
    return { ok: false, reason: "GUIDELINE_MASTER_ONLY" };
  const rule = store.find<AuthorizationRule>("AuthorizationRule", grantID);
  if (!rule) return { ok: false, reason: "GRANT_NOT_FOUND" };
  const nowMs = Date.parse(at);
  if (
    rule.state !== "ENABLED" ||
    rule.created_by !== "MASTER_UI" ||
    !rule.actions.includes(WORLD_THIRD_PARTY_ACTION) ||
    Date.parse(rule.valid_from) > nowMs ||
    (rule.expires_at && Date.parse(rule.expires_at) <= nowMs)
  )
    return { ok: false, reason: "GRANT_INACTIVE" };
  const constraints = store.read<unknown>(rule.parameter_constraints);
  if (!validThirdPartyConstraints(constraints))
    return { ok: false, reason: "GRANT_INVALID_CONSTRAINTS" };
  if (!constraints.source_kinds.includes(sourceKind))
    return { ok: false, reason: "GRANT_SOURCE_MISMATCH" };
  if (
    constraints.predicates?.length &&
    !constraints.predicates.includes(predicateKey)
  )
    return { ok: false, reason: "GRANT_PREDICATE_MISMATCH" };
  if (
    constraints.subject_ids?.length &&
    !constraints.subject_ids.includes(subjectID)
  )
    return { ok: false, reason: "GRANT_SUBJECT_MISMATCH" };
  return { ok: true, rule };
}

export function semanticFingerprint(store: Store, batch: WorldBatch): string {
  const entities = store.all<WorldEntity>("WorldEntity");
  const facts = new Map(
    store.all<WorldAssertion>("WorldAssertion").map((f) => [f.id, f]),
  );
  const localRefs = new Map<string, string>();
  const resolveSelector = (selector?: string): string | null => {
    if (!selector) return null;
    if (localRefs.has(selector)) return localRefs.get(selector)!;
    try {
      const r = resolveWorldEntity(entities, selector);
      if (r.status === "resolved") return r.entity.id;
    } catch {
      /* fallback to normalized selector */
    }
    return "selector:" + normalize(selector);
  };
  const normalizedChanges = batch.changes.map((c, index) => {
    if (c.intent === "CREATE_ENTITY" && c.local_ref) {
      localRefs.set(c.local_ref, `$local:${index}`);
    }
    const pred = c.predicate ? predicate(c.predicate) : undefined;
    const target = c.target_fact_id ? facts.get(c.target_fact_id) : undefined;
    const normValue =
      pred?.value_type === "ENTITY" && typeof c.value === "string"
        ? resolveSelector(c.value)
        : canonicalValue(c.value ?? null);
    return {
      intent: c.intent,
      entity_kind: c.entity_kind ?? null,
      display_name: c.display_name ? normalize(c.display_name) : null,
      rename: c.rename
        ? { from: normalize(c.rename.from), to: normalize(c.rename.to) }
        : null,
      aliases: c.aliases
        ? {
            add: [...(c.aliases.add ?? [])].map(normalize).sort(),
            remove: [...(c.aliases.remove ?? [])].map(normalize).sort(),
          }
        : null,
      subject: resolveSelector(c.subject),
      predicate: c.predicate ?? null,
      topic: c.predicate ? (c.topic ?? target?.topic ?? "other") : null,
      value: c.intent === "RETRACT" ? null : normValue,
      target_fact_id: c.target_fact_id ?? null,
      valid_from: c.valid_from ?? null,
      valid_to: c.valid_to ?? null,
      fresh_until: c.fresh_until ?? null,
      claim_kind: c.claim_kind ?? "INFERENCE",
      authorized_grant_id: c.authorized_grant_id ?? null,
    };
  });
  return hash(JSON.stringify({ v: 1, changes: normalizedChanges }));
}

export function evaluateWorldAdmission(
  store: Store,
  batch: WorldBatch,
  prepared: {
    records: unknown[];
    result_ids: string[];
    conflicts: unknown[];
  },
  scope: Scope,
  at: string,
): WorldAdmissionEvaluation {
  const snapshot = worldSnapshot(store, at);
  const existingLive = liveFacts(snapshot, at);
  const existingConflicts = worldConflicts(existingLive, at);
  const entities = new Map(
    store.all<WorldEntity>("WorldEntity").map((e) => [e.id, e]),
  );
  const facts = new Map(
    store.all<WorldAssertion>("WorldAssertion").map((f) => [f.id, f]),
  );
  const localEntityIndex = new Map<string, { id: string; index: number }>();

  const claimKinds: WorldClaimKind[] = [];
  const sourceEventIDSet = new Set<string>();
  const targetRevisions: Record<string, number> = {};
  const autoEligibleIndices: number[] = [];
  const eligibleSet = new Set<number>();
  const reasons: string[] = [];
  const grantsUsed = new Set<string>();
  let usedThirdParty = false;

  const resolveEntity = (selector?: string) => {
    if (!selector) return { entity: undefined, localIndex: undefined };
    const local = localEntityIndex.get(selector);
    if (local) return { entity: undefined, localIndex: local.index, localID: local.id };
    const r = resolveWorldEntity([...entities.values()], selector);
    return r.status === "resolved"
      ? { entity: r.entity, localIndex: undefined }
      : { entity: undefined, localIndex: undefined };
  };

  for (const [i, c] of batch.changes.entries()) {
    const claimKind: WorldClaimKind = c.claim_kind ?? "INFERENCE";
    claimKinds.push(claimKind);
    const ev = c.source_event_ids ?? [];
    for (const id of ev) sourceEventIDSet.add(id);
    const source = evidenceSource(store, ev, scope);

    if (c.intent === "CREATE_ENTITY") {
      const localID = `$local:${i}`;
      if (c.local_ref) localEntityIndex.set(c.local_ref, { id: localID, index: i });
      if (
        source.kind === "MASTER" &&
        (claimKind === "DIRECT_STATEMENT" ||
          claimKind === "EXPLICIT_CORRECTION")
      ) {
        autoEligibleIndices.push(i);
        eligibleSet.add(i);
      } else {
        reasons.push(
          source.kind !== "MASTER"
            ? `change[${i}]:MASTER_SOURCE_REQUIRED`
            : `change[${i}]:CLAIM_KIND_REQUIRES_APPROVAL`,
        );
      }
      continue;
    }

    const subj = resolveEntity(c.subject);
    if (c.intent === "EDIT_ENTITY" || c.intent === "RETIRE_ENTITY") {
      if (subj.entity) targetRevisions[subj.entity.id] = subj.entity.revision;
      if (c.intent === "RETIRE_ENTITY") {
        reasons.push(`change[${i}]:RETIRE_ENTITY_REQUIRES_APPROVAL`);
        continue;
      }
      if (subj.localIndex !== undefined && !eligibleSet.has(subj.localIndex)) {
        reasons.push(`change[${i}]:DEPENDS_ON_PENDING_ENTITY`);
        continue;
      }
      if (
        source.kind === "MASTER" &&
        (claimKind === "DIRECT_STATEMENT" ||
          claimKind === "EXPLICIT_CORRECTION")
      ) {
        autoEligibleIndices.push(i);
        eligibleSet.add(i);
      } else {
        reasons.push(
          source.kind !== "MASTER"
            ? `change[${i}]:MASTER_SOURCE_REQUIRED`
            : `change[${i}]:CLAIM_KIND_REQUIRES_APPROVAL`,
        );
      }
      continue;
    }

    // ASSERT / CORRECT / RETRACT
    const pred = predicate(c.predicate ?? "")!;
    const target = c.target_fact_id ? facts.get(c.target_fact_id) : undefined;
    if (target) targetRevisions[target.id] = target.revision;

    if (subj.localIndex !== undefined && !eligibleSet.has(subj.localIndex)) {
      reasons.push(`change[${i}]:DEPENDS_ON_PENDING_ENTITY`);
      continue;
    }
    if (pred.value_type === "ENTITY" && typeof c.value === "string") {
      const obj = resolveEntity(c.value);
      if (obj.localIndex !== undefined && !eligibleSet.has(obj.localIndex)) {
        reasons.push(`change[${i}]:DEPENDS_ON_PENDING_ENTITY`);
        continue;
      }
    }

    // Step A: source & claim_kind authorization check
    let sourceAuthorized = false;
    if (claimKind === "AUTHORIZED_THIRD_PARTY") {
      if (!c.authorized_grant_id) {
        reasons.push(`change[${i}]:AUTHORIZED_GRANT_REQUIRED`);
      } else if (!subj.entity) {
        // Entity creation in batch requires MASTER; cannot authorize third-party against uncreated entity
        reasons.push(`change[${i}]:AUTHORIZED_THIRD_PARTY_ENTITY_REQUIRED`);
      } else {
        const grant = verifyThirdPartyGrant(
          store,
          c.authorized_grant_id,
          source.kind,
          pred.predicate_key,
          subj.entity.id,
          at,
        );
        if (grant.ok) {
          sourceAuthorized = true;
          usedThirdParty = true;
          grantsUsed.add(grant.rule.id);
        } else {
          reasons.push(`change[${i}]:${grant.reason}`);
        }
      }
    } else if (
      claimKind === "DIRECT_STATEMENT" ||
      claimKind === "EXPLICIT_CORRECTION" ||
      claimKind === "EXPLICIT_RETRACTION"
    ) {
      if (source.kind !== "MASTER") {
        reasons.push(`change[${i}]:MASTER_SOURCE_REQUIRED`);
      } else {
        const intentMatches =
          (c.intent === "ASSERT" && claimKind === "DIRECT_STATEMENT") ||
          (c.intent === "CORRECT" &&
            (claimKind === "EXPLICIT_CORRECTION" ||
              claimKind === "DIRECT_STATEMENT")) ||
          (c.intent === "RETRACT" && claimKind === "EXPLICIT_RETRACTION");
        if (intentMatches) sourceAuthorized = true;
        else reasons.push(`change[${i}]:CLAIM_KIND_INTENT_MISMATCH`);
      }
    } else {
      reasons.push(`change[${i}]:CLAIM_KIND_REQUIRES_APPROVAL`);
    }

    if (!sourceAuthorized) continue;

    // Step B: Target unambiguity & conflict protection
    if (c.intent === "CORRECT" || c.intent === "RETRACT") {
      if (!target || target.status !== "LIVE") {
        reasons.push(`change[${i}]:TARGET_NOT_LIVE`);
        continue;
      }
      const inConflict = existingConflicts.some((g) =>
        g.fact_ids.includes(target.id),
      );
      if (inConflict) {
        reasons.push(`change[${i}]:CONTESTED_TARGET_REQUIRES_APPROVAL`);
        continue;
      }
      if (pred.cardinality === "SINGLE") {
        const slotCount = existingLive.filter(
          (f) =>
            f.subject_id === target.subject_id &&
            f.predicate_key === pred.predicate_key,
        ).length;
        if (slotCount > 1) {
          reasons.push(`change[${i}]:AMBIGUOUS_SINGLE_SLOT`);
          continue;
        }
      }
    } else if (c.intent === "ASSERT" && pred.cardinality === "SINGLE") {
      const generatedID = stableID(
        batch.batch_id + ":change:" + i + ":assertion",
      );
      const intraBatchContested = (
        prepared.conflicts as { status?: string; fact_ids?: string[] }[]
      ).some(
        (g) =>
          g.status === "CONTESTED" &&
          Array.isArray(g.fact_ids) &&
          g.fact_ids.includes(generatedID),
      );
      if (intraBatchContested) {
        reasons.push(`change[${i}]:SINGLE_CARDINALITY_CONFLICT_USE_CORRECT`);
        continue;
      }
      if (subj.entity) {
        let proposedObj: string | null = null;
        let proposedVal: unknown = c.value ?? null;
        if (pred.value_type === "ENTITY" && typeof c.value === "string") {
          const obj = resolveEntity(c.value);
          proposedObj = obj.entity?.id ?? obj.localID ?? null;
          proposedVal = null;
        }
        const proposedKey = JSON.stringify([
          canonicalValue(proposedVal),
          proposedObj,
        ]);
        const competing = existingLive.some(
          (f) =>
            f.subject_id === subj.entity!.id &&
            f.predicate_key === pred.predicate_key &&
            JSON.stringify([canonicalValue(f.value), f.object_entity_id]) !==
              proposedKey,
        );
        if (competing) {
          reasons.push(`change[${i}]:SINGLE_CARDINALITY_CONFLICT_USE_CORRECT`);
          continue;
        }
      }
    }

    autoEligibleIndices.push(i);
    eligibleSet.add(i);
  }

  const fingerprint = semanticFingerprint(store, batch);
  const allAuto =
    autoEligibleIndices.length === batch.changes.length &&
    grantsUsed.size <= 1;

  if (grantsUsed.size > 1) {
    reasons.push("MULTIPLE_THIRD_PARTY_GRANTS_IN_BATCH");
  }

  let basis: WorldAdmission["basis"] = "MASTER_UI_APPROVAL";
  if (allAuto) {
    if (usedThirdParty) {
      basis = "MASTER_AUTHORIZED_THIRD_PARTY";
    } else if (batch.changes.every((c) => c.intent === "RETRACT")) {
      basis = "MASTER_EXPLICIT_RETRACTION";
    } else if (
      batch.changes.some(
        (c) =>
          c.intent === "CORRECT" || c.claim_kind === "EXPLICIT_CORRECTION",
      )
    ) {
      basis = "MASTER_EXPLICIT_CORRECTION";
    } else {
      basis = "MASTER_EXPLICIT_FACT";
    }
  }

  const admission: WorldAdmission = {
    mode: allAuto ? "AUTO_POLICY" : "MANUAL_APPROVAL",
    policy_version: WORLD_ADMISSION_POLICY,
    basis,
    claim_kinds: claimKinds,
    source_event_ids: [...sourceEventIDSet],
    target_revisions: targetRevisions,
    undo_window_until: allAuto
      ? new Date(Date.parse(at) + WORLD_UNDO_WINDOW_MS).toISOString()
      : null,
    authorized_grant_id:
      allAuto && grantsUsed.size === 1 ? [...grantsUsed][0] : null,
    semantic_fingerprint: fingerprint,
    auto_eligible_indices: autoEligibleIndices,
  };

  return {
    admission,
    auto_eligible_indices: autoEligibleIndices,
    reasons,
  };
}
