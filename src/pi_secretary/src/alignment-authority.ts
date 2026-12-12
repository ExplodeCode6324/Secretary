import { summaryEdit } from "./alignment-summary.ts";
import { isDeepStrictEqual } from "node:util";
import type {
  AlignmentFinding,
  AlignmentJob,
  MemoryDeltaReceipt,
  ObjectRef,
} from "./contracts.ts";
import {
  AlignmentStale,
  type AlignmentAuthority,
  type AlignmentChanges,
  type AlignmentContext,
  type AlignmentFindingDetails,
  type AlignmentForwardProof,
  type AlignmentProposal,
  type AlignmentSelection,
  type AlignmentJudgment,
} from "./memory-alignment-contract.ts";
import {
  AUTHORITY_POLICY,
  dependencies,
  evidence,
  owner,
  scopeKey,
  selectedRead,
  validateProposal,
  type Evidence,
} from "./alignment-evidence.ts";
import {
  admitWorld,
  existingWorld,
  worldBatch,
  worldDisposition,
} from "./alignment-world.ts";
import type { World } from "./world.ts";
import { canonicalValue } from "./world-accept.ts";
import { alignmentPublication } from "./memory-alignment-frame.ts";
import { base, hash, revise, type Store } from "./store.ts";
import { stableID } from "./execution-utils.ts";
import { fieldPresent, retainsAdoption } from "./memory-field-corrections.ts";
import {
  prepareAlignmentDelta,
  type PreparedDelta,
  type MemoryDeltaResult,
} from "./memory-state.ts";

type Details = AlignmentFindingDetails & {
  discovery_job_id: string;
  observed_at?: string;
  body_hash?: string;
  previous?: ObjectRef;
  recheck_receipt_id?: string;
};
type Finding = AlignmentFinding;
type Proposal = AlignmentProposal;
const digest = (data: unknown) => hash(JSON.stringify(data));
function key(ctx: AlignmentContext, p: Proposal, ev?: Evidence) {
  return digest([
    ctx.job.domain,
    ctx.sessionID,
    ev?.ref.source ?? "invalid",
    p.source_id,
    hash(p.quote ?? ""),
    p.target_kind,
    scopeKey(p.scope ?? ""),
  ]);
}
const findingID = (key: string) => stableID("alignment-finding:" + key);
const details = (store: Store, f: Finding) =>
  store.read<Details>(f.details_ref);

// Preserve the original claim key for every first adoption, including old
// journals. A second copy of the same authenticated World substitution in
// the other field needs its own proof and receipt. Neither proposed wording,
// the list position nor a new target revision grants another identity.
function companionKey(
  ctx: AlignmentContext,
  root: string,
  p: Proposal,
  ev?: Evidence,
) {
  if (
    !ev?.priorWorld ||
    p.change !== "field_patch" ||
    !p.patch ||
    !summaryEdit(p, ev.priorWorld.edit)
  )
    return;
  const first = ctx.store.find<Finding>("AlignmentFinding", findingID(root));
  if (
    !first?.mutation_receipt_id ||
    first.state !== "ADOPTED" ||
    first.target_id !== p.target_id ||
    first.scope !== p.scope
  )
    return;
  const prior = details(ctx.store, first).proposal;
  if (
    prior.change !== "field_patch" ||
    prior.patch?.field === p.patch.field ||
    !summaryEdit(prior, ev.priorWorld.edit)
  )
    return;
  return digest([root, "world-correction", p.patch.field]);
}

function overlaps(body: string, old: string, quote: string) {
  if (!quote || !old) return false;
  if (old.includes(quote) || quote.includes(old)) return true;
  // Search locally around each occurrence. Ambiguous overlapping spans must
  // never acquire fresh approval simply by moving the quotation boundaries.
  for (let at = body.indexOf(old); at >= 0; at = body.indexOf(old, at + 1)) {
    const other = body.indexOf(quote, Math.max(0, at - quote.length + 1));
    if (other >= 0 && other < at + old.length) return true;
  }
  return false;
}

function reobserveWorld(ctx: AlignmentContext, old: Finding, sweepID: string) {
  if (!old.world_receipt_ref || !ctx.world?.ready) return;
  const prior = ctx.store.read<ReturnType<World["batch"]>>(
    old.world_receipt_ref,
  );
  const view = ctx.world.batch(prior.batch_id, null);
  if (
    view.status === prior.status &&
    view.undone_by_batch_id === prior.undone_by_batch_id
  )
    return;
  return revise(old, {
    state: worldDisposition(view),
    world_receipt_ref: ctx.store.put(view),
    job_id: ctx.job.id,
    sweep_id: sweepID,
  });
}

/** Re-observation asks whether the receipt still describes the target.
 * New writes require the full dependency hash. Ordinary Task activity
 * alone cannot revoke a previously adopted correction. */
function adoptedEffect(
  ctx: AlignmentContext,
  previous: Finding,
  prior: Proposal,
  ev: Evidence,
  candidate: Proposal,
) {
  if (!previous.mutation_receipt_id || !previous.target_id) return;
  const { store } = ctx;
  const receipt = store.get<MemoryDeltaReceipt>(
    "MemoryDeltaReceipt",
    previous.mutation_receipt_id,
  );
  const { matches, ref } = dependencies(
    ctx,
    { ...prior, change: "keep", target_id: previous.target_id },
    ev,
  );
  const current = matches[0];
  if (!current || (current.revision ?? 1) < receipt.actual_revision) return;
  type Authority = { source: unknown; settings: unknown; world: unknown };
  const before = store.read<Authority>(previous.dependencies_ref);
  const latest = store.read<Authority>(ref);
  if (!isDeepStrictEqual(before.source, latest.source)) return;
  const { post_state: post } = store.read<MemoryDeltaResult>(
    receipt.result_ref,
  );
  if (post.obligation_scope !== current.obligation_scope) return;
  if (receipt.change === "field_patch") {
    if (!prior.patch || !("item_id" in current)) return;
    const present =
      prior.patch.field === "source_refs"
        ? ev.refs.every((source) =>
            current.source_refs.some((r) => r.sha256 === source.sha256),
          )
        : fieldPresent(current, prior.patch);
    if (!present) return;
    // Only a new review of the same applied change can supersede it. A
    // conflict, a redirected edit or a changed interpretation cannot do so.
    if (
      candidate.change === "field_patch" &&
      candidate.target_id === receipt.target_id &&
      candidate.scope === prior.scope &&
      isDeepStrictEqual(candidate.patch, prior.patch) &&
      (!isDeepStrictEqual(before.settings, latest.settings) ||
        !isDeepStrictEqual(before.world, latest.world) ||
        (previous.state === "UNRESOLVED" && !previous.forward_ref))
    )
      return "recheck";
    return "keep";
  }
  if (receipt.change === "create") {
    const present =
      "item_id" in post && "item_id" in current
        ? post.constraints.every((v) => current.constraints.includes(v)) &&
          post.decisions.every((v) => current.decisions.includes(v))
        : "text" in post && "text" in current && post.text === current.text;
    if (present) return "keep";
    return;
  }
  // A subsequent field-only edit need not invalidate a lifecycle receipt.
  if (
    current.state === post.state &&
    current.progress === post.progress &&
    current.residual_scope === post.residual_scope &&
    isDeepStrictEqual(current.source_event_ids, post.source_event_ids)
  )
    return "keep";
}

const observe: AlignmentAuthority["observe"] = (ctx, p, sources, pending) => {
  const { store, job, sessionID } = ctx;
  const sweepID = owner(ctx);
  if (
    !p ||
    typeof p.quote !== "string" ||
    typeof p.source_id !== "string" ||
    typeof p.reason !== "string" ||
    typeof p.scope !== "string" ||
    !["item", "world", "commitment", "pointer"].includes(p.target_kind)
  )
    throw Error("ALIGNMENT_MALFORMED_PROPOSAL");
  const submitted = JSON.stringify(p);
  if (
    job.lane === "forward-check" ||
    !job.candidate_ref ||
    !store
      .read<AlignmentJudgment>(job.candidate_ref)
      .proposals.some((candidate) => JSON.stringify(candidate) === submitted)
  )
    throw Error("ALIGNMENT_PROPOSAL_NOT_SELECTED");
  const read = selectedRead(store, job, p, sources);
  const ev = read && evidence(store, sessionID, read, p);
  const invalid = !ev
    ? "SOURCE_OR_QUOTE_NOT_VERIFIED"
    : !p.scope.trim() ||
        !p.reason.trim() ||
        p.scope.length > 4000 ||
        p.reason.length > 4000
      ? "MISSING_SCOPE_OR_REASON"
      : validateProposal(p, ev);
  const root = key(ctx, p, ev);
  const companion = !invalid && companionKey(ctx, root, p, ev);
  const findingKey = companion || root;
  const id = findingID(findingKey);
  const staged = pending.find((f) => f.id === id);
  if (staged) return;
  const previous = store.find<Finding>("AlignmentFinding", id);
  let recheck: string | undefined;
  if (
    previous?.mutation_receipt_id &&
    retainsAdoption(store, previous) &&
    ev &&
    read &&
    !invalid
  ) {
    const prior = details(store, previous).proposal;
    // A linked World substitution depends on a predecessor fact.
    // Reconstruct that witness even if the new proposal omits the patch.
    const original =
      ev.ref.source === "world" &&
      (prior.patch?.field === "summary" ||
        prior.patch?.field === "constraints" ||
        ev.priorWorld)
        ? evidence(store, sessionID, read, prior)
        : ev;
    const effect = original && adoptedEffect(ctx, previous, prior, original, p);
    if (effect === "keep") return;
    if (effect === "recheck") recheck = previous.mutation_receipt_id;
  }
  const deps = ev && !invalid ? dependencies(ctx, p, ev) : undefined;
  if (companion && !recheck) {
    const current = deps?.matches[0];
    const patch = p.patch!;
    if (
      !current ||
      !("item_id" in current) ||
      (current.revision ?? 1) !== p.target_revision ||
      (patch.field === "summary"
        ? current.summary
        : current.constraints[patch.index!]) !== patch.preimage
    )
      return;
  }
  const depsRef = deps?.ref ?? store.put({ version: 1, invalid });
  let state: Finding["state"] =
    invalid || p.change === "conflict"
      ? "UNRESOLVED"
      : p.change === "keep"
        ? "NO_CHANGE"
        : p.change === "pointer"
          ? "POINTER_ONLY"
          : "PENDING_FORWARD_CHECK";
  let reason = invalid ?? p.reason;
  if (previous) {
    const update = reobserveWorld(ctx, previous, sweepID);
    if (update) return update;
    const prior = details(store, previous);
    const correctedPreimage =
      previous.state === "UNRESOLVED" &&
      prior.reason === "MEMORY_FIELD_PREIMAGE_MISMATCH" &&
      prior.proposal.change === "field_patch" &&
      !!previous.forward_ref &&
      store.read<AlignmentForwardProof>(previous.forward_ref).disposition ===
        "CONFIRMED" &&
      previous.target_id === p.target_id &&
      previous.target_revision === p.target_revision &&
      p.change === "field_patch" &&
      p.patch?.field === "summary" &&
      deps?.matches.length === 1 &&
      "item_id" in deps.matches[0] &&
      deps.matches[0].summary === p.patch.preimage &&
      !!summaryEdit(p, ev?.priorWorld?.edit);
    // A malformed field edit is not a verdict on a new waiting instruction.
    // Keep the first failure and obtain an entirely new forward proof.
    const correctedWaiting =
      previous.state === "UNRESOLVED" &&
      prior.proposal.change === "field_patch" &&
      ((prior.reason === "UNSOURCED_PATCH" && !previous.forward_ref) ||
        (prior.reason === "MEMORY_PATCH_INVALID" &&
          !!previous.forward_ref &&
          store.read<AlignmentForwardProof>(previous.forward_ref)
            .disposition === "CONFIRMED" &&
          prior.proposal.patch?.field === "open_questions")) &&
      previous.target_id === p.target_id &&
      previous.target_revision === p.target_revision &&
      p.change === "waiting" &&
      !!p.resolution &&
      state === "PENDING_FORWARD_CHECK";
    const replan =
      correctedWaiting ||
      correctedPreimage ||
      (previous.state === "UNRESOLVED" &&
        !previous.forward_ref &&
        !previous.world_receipt_ref &&
        state === "PENDING_FORWARD_CHECK" &&
        previous.revision > 1 &&
        previous.job_id === prior.discovery_job_id);
    if (
      invalid ||
      (!replan && previous.dependencies_ref.sha256 === depsRef.sha256) ||
      (previous.state === "ADOPTED" &&
        (p.change === "keep" ||
          (p.change === "create" && deps?.matches.length))) ||
      (previous.world_receipt_ref && previous.state !== "REJECTED") ||
      (previous.state === "PENDING_FORWARD_CHECK" &&
        state !== "PENDING_FORWARD_CHECK")
    )
      return;
    // A denial is tied to the original authority, not the model's latest
    // suggested subject/value. Only a change in the old dependency can reopen.
    if (
      previous.state === "REJECTED" &&
      ev &&
      dependencies(ctx, details(store, previous).proposal, ev).ref.sha256 ===
        previous.dependencies_ref.sha256
    )
      return;
  } else if (ev && state === "PENDING_FORWARD_CHECK") {
    const existing = [
      ...pending,
      ...store.indexed<Finding>("AlignmentFinding", "session_id", [sessionID]),
    ];
    for (const old of existing) {
      if (
        (companion && old.finding_key === root) ||
        old.target_kind !== p.target_kind ||
        old.source_refs[0]?.id !== ev.ref.id
      )
        continue;
      const prior = details(store, old).proposal;
      if (!overlaps(ev.original, prior.quote, p.quote)) continue;
      if (
        scopeKey(old.scope) !== scopeKey(p.scope) &&
        !(
          p.target_kind === "world" &&
          prior.world_change?.predicate === p.world_change?.predicate
        )
      )
        continue;
      if (old.world_receipt_ref) return reobserveWorld(ctx, old, sweepID);
      if (
        old.state === "REJECTED" ||
        old.state === "SUPERSEDED" ||
        old.state === "ADOPTED" ||
        old.state === "PENDING_FORWARD_CHECK"
      )
        return;
      reason = "AMBIGUOUS_OVERLAPPING_QUOTE";
      state = "UNRESOLVED";
    }
  }
  if (p.change === "create" && deps?.matches.length) {
    state = "UNRESOLVED";
    reason = "EXISTING_OR_AMBIGUOUS_TARGET";
  }
  const info: Details = {
    version: 1,
    proposal: p,
    reason,
    discovery_job_id: job.id,
    observed_at: ev?.at,
    body_hash: ev?.bodyHash,
    previous: previous?.details_ref,
    recheck_receipt_id: recheck,
  };
  return {
    ...(previous ? revise(previous, {}) : base(id)),
    schema_version: 1,
    record_type: "AlignmentFinding",
    domain: job.domain,
    genesis: job.genesis,
    session_id: sessionID,
    policy_id: AUTHORITY_POLICY,
    state,
    job_id: job.id,
    sweep_id: sweepID,
    finding_key: findingKey,
    source_refs: ev ? [ev.ref] : [],
    source_sequence: ev?.sequence ?? 0,
    quote_hash: hash(p.quote),
    provenance: ev?.provenance ?? "UNRESOLVED",
    target_kind: p.target_kind,
    target_id: typeof p.target_id === "string" ? p.target_id : null,
    target_revision: recheck
      ? previous!.target_revision
      : Number.isSafeInteger(p.target_revision) && p.target_revision! >= 0
        ? p.target_revision!
        : null,
    scope: p.scope,
    details_ref: store.put(info),
    dependencies_ref: depsRef,
    forward_ref: null,
    forward_upper_sequence: null,
    next_attempt_at: null,
    mutation_receipt_id: previous?.mutation_receipt_id ?? null,
    world_receipt_ref: null,
  };
};

function authenticate(ctx: AlignmentContext, f: Finding) {
  const { store, sessionID, job } = ctx;
  const before = store.get<Finding>("AlignmentFinding", f.id);
  const selection =
    job.selection_ref && store.read<AlignmentSelection>(job.selection_ref);
  if (
    job.lane !== "forward-check" ||
    !selection ||
    selection.finding_id !== f.id ||
    before.state !== "PENDING_FORWARD_CHECK" ||
    before.session_id !== sessionID ||
    before.policy_id !== AUTHORITY_POLICY ||
    before.domain !== job.domain ||
    before.genesis !== job.genesis ||
    (f.revision !== before.revision && f.revision !== before.revision + 1) ||
    !isDeepStrictEqual(
      {
        ...before,
        revision: f.revision,
        updated_at: f.updated_at,
        job_id: f.job_id,
        sweep_id: f.sweep_id,
        state: f.state,
        next_attempt_at: f.next_attempt_at,
        forward_ref: f.forward_ref,
        forward_upper_sequence: f.forward_upper_sequence,
      },
      f,
    )
  )
    throw new AlignmentStale("ALIGNMENT_FINDING_STALE");
  const info = details(store, before);
  const p = info.proposal;
  const discovery = store.get<AlignmentJob>(
    "AlignmentJob",
    info.discovery_job_id,
  );
  const read = selectedRead(store, discovery, p);
  const ev = read && evidence(store, sessionID, read, p);
  const root = key(ctx, p, ev);
  if (
    info.version !== 1 ||
    !discovery.publication_ref ||
    discovery.session_id !== sessionID ||
    !alignmentPublication(store, discovery).finding_ids.includes(f.id) ||
    !discovery.candidate_ref ||
    !store
      .read<AlignmentJudgment>(discovery.candidate_ref)
      .proposals.some((candidate) => isDeepStrictEqual(candidate, p)) ||
    !ev ||
    !isDeepStrictEqual([ev.ref], before.source_refs) ||
    ev.sequence !== f.source_sequence ||
    ev.provenance !== f.provenance ||
    ev.bodyHash !== info.body_hash ||
    ev.at !== info.observed_at ||
    (root !== f.finding_key &&
      companionKey(ctx, root, p, ev) !== f.finding_key) ||
    findingID(f.finding_key) !== f.id ||
    hash(p.quote) !== f.quote_hash ||
    validateProposal(p, ev)
  )
    throw new AlignmentStale("ALIGNMENT_SOURCE_STALE");
  return { p, ev, info, before };
}

function verifyProof(store: Store, f: Finding, proof: AlignmentForwardProof) {
  if (
    !f.forward_ref ||
    !isDeepStrictEqual(store.read(f.forward_ref), proof) ||
    proof.version !== 1 ||
    proof.finding_key !== f.finding_key ||
    proof.dependencies_hash !== f.dependencies_ref.sha256 ||
    proof.from_sequence !== f.source_sequence ||
    proof.upper_event_sequence < f.source_sequence ||
    proof.upper_event_sequence !== store.eventSequence ||
    proof.journal_sequence !== store.sequence ||
    store.journalDigestAt(proof.journal_sequence) !== proof.journal_digest
  )
    throw new AlignmentStale("ALIGNMENT_FORWARD_PROOF_STALE");
  store.bytes(proof.coverage_ref);
}

function memoryChange(
  ctx: AlignmentContext,
  p: Proposal,
  ev: Evidence,
  finding: Finding,
) {
  if (p.target_kind !== "item" && p.target_kind !== "commitment")
    throw Error("MEMORY_INVALID_TARGET");
  const delta: PreparedDelta = {
    target_kind: p.target_kind,
    target_id: p.target_id,
    target_revision: p.target_revision ?? 0,
    change: p.change as PreparedDelta["change"],
    source_event_ids: ev.eventIDs,
    source_quote: p.quote,
    interpretation: p.reason,
    obligation_scope: p.scope,
    text: p.text,
    residual_scope: p.residual_scope,
  };
  const edit = summaryEdit(p, ev.priorWorld?.edit);
  const patch = edit ? { ...p.patch!, replace: edit } : p.patch;
  const item = p.item && {
    constraints: p.item.constraints ?? [],
    decisions: p.item.decisions ?? [],
  };
  // The evidence and semantic preimage identify the operation. The model's
  // explanation, job, audit time and proof extension are not part of its key.
  const operationID = stableID(
    "alignment-delta:" +
      digest(
        canonicalValue({
          finding: finding.finding_key,
          ...delta,
          obligation_scope: scopeKey(delta.obligation_scope),
          interpretation: undefined,
          patch,
          resolution: p.resolution,
          item,
        }),
      ),
  );
  const prior = ctx.store.find<MemoryDeltaReceipt>(
    "MemoryDeltaReceipt",
    stableID(`memory-delta:${ctx.sessionID}:${operationID}`),
  );
  if (prior) throw Error("MEMORY_OPERATION_ALREADY_APPLIED");
  return prepareAlignmentDelta(
    ctx.store,
    { sessionID: ctx.sessionID, operationID },
    delta,
    ev,
    {
      findingID: finding.id,
      provenance: ev.provenance,
      proof: finding.forward_ref!,
      patch,
      resolution: p.resolution,
      replaced_world: ev.priorWorld && {
        id: ev.priorWorld.id,
        revision: ev.priorWorld.revision,
      },
      item,
    },
  );
}

const prepare: AlignmentAuthority["prepare"] = (ctx, f, assertForward) => {
  const { store, job } = ctx;
  const sweepID = owner(ctx);
  const { p, ev, info, before } = authenticate(ctx, f);
  const finding = revise(before, {
    job_id: job.id,
    sweep_id: sweepID,
    forward_ref: f.forward_ref,
    forward_upper_sequence: f.forward_upper_sequence,
    next_attempt_at: null,
  });
  function done(state: Finding["state"], reason?: string): AlignmentChanges {
    if (reason) finding.details_ref = store.put({ ...info, reason });
    finding.state = state;
    return { state: "NO_CHANGE", records: [finding] };
  }
  const proof = assertForward(f);
  verifyProof(store, f, proof);
  finding.forward_upper_sequence = proof.upper_event_sequence;
  // A recheck can confirm or retire a receipt, never replay its write. Even
  // supersession must still bind the authority and target that were reviewed.
  if (info.recheck_receipt_id) {
    if (
      info.recheck_receipt_id !== finding.mutation_receipt_id ||
      dependencies(ctx, p, ev).ref.sha256 !== f.dependencies_ref.sha256
    )
      throw new AlignmentStale("ALIGNMENT_DEPENDENCY_STALE");
    if (proof.disposition === "CONFIRMED") return done("ADOPTED");
  }
  if (proof.disposition === "SUPERSEDED") return done("SUPERSEDED");
  if (proof.disposition === "PENDING") return done("PENDING_FORWARD_CHECK");
  if (proof.disposition !== "CONFIRMED") return done("UNRESOLVED");
  const batch = p.change === "world" && worldBatch(ctx, finding, p, ev);
  if (batch) {
    const saved = existingWorld(ctx, batch);
    if (saved === "NO_CHANGE")
      return done("NO_CHANGE", "WORLD_ALREADY_RECORDED");
    if (saved) {
      finding.world_receipt_ref = store.put(saved);
      return done(worldDisposition(saved));
    }
  }
  const deps = dependencies(ctx, p, ev);
  if (deps.ref.sha256 !== f.dependencies_ref.sha256)
    throw new AlignmentStale("ALIGNMENT_DEPENDENCY_STALE");
  if (
    p.change === "complete" &&
    ev.taskID &&
    deps.matches.some((t) => t.task_refs.some((id) => !ev.taskRefs.has(id)))
  )
    return done("UNRESOLVED", "TASK_CANNOT_DISCHARGE_OTHER_SCOPE");
  if (p.change === "world") {
    const view = batch && admitWorld(ctx, batch);
    if (!view) return done("UNRESOLVED", "WORLD_VALIDATION_FAILED");
    finding.world_receipt_ref = store.put(view);
    return { ...done(worldDisposition(view)), state: "COMMITTED" };
  }
  try {
    const changes = memoryChange(ctx, p, ev, finding);
    finding.mutation_receipt_id = changes.result.receipt_id;
    finding.target_id = changes.result.target_id;
    finding.target_revision = changes.result.revision;
    finding.state = "ADOPTED";
    return {
      state: "COMMITTED",
      records: [...changes.records, finding],
      events: changes.events,
    };
  } catch (error) {
    const code = (error as Error).message.split(":")[0];
    if (!/^MEMORY_[A-Z_]+$/.test(code)) throw error;
    return done(code === "MEMORY_NO_CHANGE" ? "NO_CHANGE" : "UNRESOLVED", code);
  }
};

export const alignmentAuthority: AlignmentAuthority = {
  observe,
  prepare,
  verifyPending(ctx, finding) {
    owner(ctx);
    const { p, ev } = authenticate(ctx, finding);
    if (dependencies(ctx, p, ev).ref.sha256 === finding.dependencies_ref.sha256)
      return;
    // #146 can commit before the review frame. Its durable operation must
    // still be rebound, never dispatched again or discarded as stale.
    if (p.change === "world") {
      const batch = worldBatch(ctx, finding, p, ev);
      if (batch && existingWorld(ctx, batch)) return;
    }
    throw new AlignmentStale("ALIGNMENT_DEPENDENCY_STALE");
  },
};
