import { isDeepStrictEqual } from "node:util";
import type { AlignmentFinding, Operation } from "./contracts.ts";
import type { World } from "./world.ts";
import type {
  AlignmentContext,
  AlignmentProposal,
} from "./memory-alignment-contract.ts";
import {
  canonicalValue,
  type WorldBatch,
  type WorldEdit,
  WORLD_CLAIM_KINDS,
} from "./world-accept.ts";
import { hash } from "./store.ts";
import { stableID } from "./execution-utils.ts";
import { semanticFingerprint } from "./world-admission.ts";
import type { Evidence } from "./alignment-evidence.ts";

type Admission = ReturnType<World["propose"]>;
export function worldDisposition(view: Admission): AlignmentFinding["state"] {
  if (view.undone_by_batch_id) return "SUPERSEDED";
  if (view.status === "COMMITTED") return "ADOPTED";
  if (view.status === "REJECTED" || view.status === "EXPIRED")
    return "REJECTED";
  return "UNRESOLVED";
}

/** Bind all operation identity, evidence and grants on the host. Historical
 * third-party reports never inherit a new third-party grant. */
export function worldBatch(
  ctx: AlignmentContext,
  finding: AlignmentFinding,
  p: AlignmentProposal,
  ev: Evidence,
): WorldBatch | undefined {
  const c = p.world_change;
  if (
    !ctx.world?.ready ||
    !c ||
    !["ASSERT", "CORRECT", "RETRACT"].includes(c.intent) ||
    !c.claim_kind ||
    !WORLD_CLAIM_KINDS.includes(c.claim_kind) ||
    !c.subject ||
    !c.predicate ||
    typeof c.subject !== "string" ||
    !c.subject.trim() ||
    c.subject.length > 256 ||
    typeof c.predicate !== "string" ||
    [c.valid_from, c.valid_to, c.fresh_until].some(
      (date) =>
        date != null &&
        (typeof date !== "string" || !Number.isFinite(Date.parse(date))),
    ) ||
    (c.topic !== undefined && typeof c.topic !== "string") ||
    c.authorized_grant_id ||
    c.claim_kind === "AUTHORIZED_THIRD_PARTY" ||
    (c.source_event_ids &&
      (c.source_event_ids.length !== 1 || c.source_event_ids[0] !== ev.ref.id))
  )
    return;
  if (c.intent !== "ASSERT") {
    if (
      !p.target_id ||
      !Number.isSafeInteger(p.target_revision) ||
      p.target_revision! < 1 ||
      c.target_fact_id !== p.target_id ||
      c.expected_target_revision !== p.target_revision
    )
      return;
  } else if (
    c.target_fact_id ||
    p.target_id ||
    p.target_revision ||
    c.expected_target_revision
  )
    return;
  if (
    c.claim_kind.startsWith("EXPLICIT_") ||
    c.claim_kind === "DIRECT_STATEMENT"
  ) {
    if (
      !ev.master ||
      (c.intent !== "RETRACT" &&
        (typeof c.value !== "string" ||
          !c.value.trim() ||
          !p.quote.includes(c.value)))
    )
      return;
  }
  const change: WorldEdit = {
    intent: c.intent,
    subject: c.subject,
    predicate: c.predicate,
    topic: c.topic,
    value: canonicalValue(c.value),
    target_fact_id: c.target_fact_id,
    expected_target_revision: c.expected_target_revision,
    source_event_ids: ev.eventIDs,
    claim_kind: ev.taskID ? "THIRD_PARTY_REPORT" : c.claim_kind,
    valid_from: c.valid_from ?? ev.at,
    valid_to: c.valid_to,
    fresh_until: c.fresh_until,
  };
  const batch: WorldBatch = { version: 1, batch_id: "", changes: [change] };
  batch.batch_id = stableID(
    "alignment-world:" +
      hash(
        JSON.stringify([
          finding.finding_key,
          finding.dependencies_ref.sha256,
          semanticFingerprint(ctx.store, batch),
        ]),
      ),
  );
  return batch;
}

export function existingWorld(ctx: AlignmentContext, batch: WorldBatch) {
  // The World journal can survive a crash before the alignment frame. Rebind
  // that receipt without running admission a second time or losing a denial.
  const op = ctx.store
    .all<Operation>("Operation")
    .find(
      (o) =>
        o.action.action === "world.change" &&
        o.scope.session_id === ctx.sessionID &&
        o.action.intent_id === batch.batch_id,
    );
  if (op) return ctx.world!.batch(batch.batch_id, ctx.sessionID);
  const c = batch.changes[0];
  const subject = ctx.world!.resolve(c.subject!);
  if (subject.status !== "resolved") return;
  // Ordinary Main may already have submitted this exact evidence and
  // value for manual approval. A review must not upgrade or replay it.
  for (const prior of ctx.store.all<Operation>("Operation")) {
    if (
      prior.action.action !== "world.change" ||
      prior.scope.session_id !== ctx.sessionID ||
      !prior.authorization_id ||
      !prior.world_admission?.source_event_ids.includes(c.source_event_ids![0])
    )
      continue;
    const previous = ctx.store.read<WorldBatch>(prior.action.parameters_ref);
    if (
      !previous.changes.some(
        (edit) =>
          edit.intent === c.intent &&
          edit.subject === c.subject &&
          edit.predicate === c.predicate &&
          edit.target_fact_id === c.target_fact_id &&
          edit.expected_target_revision === c.expected_target_revision &&
          edit.source_event_ids?.includes(c.source_event_ids![0]) &&
          isDeepStrictEqual(canonicalValue(edit.value), c.value),
      )
    )
      continue;
    const view = ctx.world!.batch(previous.batch_id, ctx.sessionID);
    if (view.status !== "COMMITTED") return view;
  }
  if (c.intent === "ASSERT") {
    const duplicate = ctx
      .world!.assertions()
      .find(
        (f) =>
          f.subject_id === subject.entity.id &&
          f.predicate_key === c.predicate &&
          f.status === "LIVE" &&
          (c.topic ?? "other") === f.topic &&
          isDeepStrictEqual(c.value, f.value) &&
          f.evidence_event_ids.includes(c.source_event_ids![0]),
      );
    if (duplicate) return "NO_CHANGE";
  }
}

export function admitWorld(
  ctx: AlignmentContext,
  batch: WorldBatch,
): Admission | undefined {
  const scope = {
    session_id: ctx.sessionID,
    task_id: null,
    execution_id: null,
  };
  try {
    // The preview is pure. Invalid model fields become a visible finding,
    // whereas storage or commit failures during propose propagate to recovery.
    ctx.world!.preview(batch, scope);
  } catch (error) {
    if (
      /^(INVALID_|UNKNOWN_PREDICATE|ENTITY_|STALE_TARGET_REVISION|TARGET_FACT_MISMATCH|GUIDELINE_|PREDICATE_RETIRED|SOURCE_|EVIDENCE_)/.test(
        (error as Error).message,
      )
    )
      return;
    throw error;
  }
  return ctx.world!.propose(batch, scope);
}
