/** Per-finding, resumable proof. Neither the sweep cursor nor a high Log
 * sequence is a negative-evidence proof. Retain the exact classified intervals. */
import type {
  AlignmentFinding,
  AlignmentJob,
  AlignmentSweep,
} from "./contracts.ts";
import {
  AlignmentStale,
  type AlignmentAuthority,
  type AlignmentChanges,
  type AlignmentContext,
  type AlignmentForwardProof,
  type AlignmentReads,
  type AlignmentSelection,
} from "./memory-alignment-contract.ts";
import { alignmentPublication } from "./memory-alignment-frame.ts";
import {
  digest,
  forwardUnits,
  hasNewSources,
  authorityVersion,
  signature,
  sourceSlice,
  type Unit,
} from "./alignment-sources.ts";
import type { Decision, Rating } from "./alignment-judgment.ts";
import { retryNow } from "./model-retry.ts";
import { revise } from "./store.ts";
import type { SourceRead } from "./memory-sources.ts";

type Span = { job_id: string; start: number; end: number; verdict: Rating };
type Entry = Unit & { parts: Span[]; done?: boolean; hole?: string };
export type Coverage = {
  version: 1;
  finding_key: string;
  dependencies_hash: string;
  from_sequence: number;
  entries: Entry[];
  remaining: number;
  hole_count: number;
  authority: string;
  upper_event_sequence: number;
  journal_sequence: number;
  journal_digest: string;
};
function counts(c: Coverage) {
  c.remaining = c.entries.filter((e) => !e.done).length;
  c.hole_count = c.entries.filter((e) => e.hole).length;
}
function identity(f: AlignmentFinding) {
  return {
    finding_key: f.finding_key,
    dependencies_hash: f.dependencies_ref.sha256,
    from_sequence: f.source_sequence,
  };
}
function bound(ctx: AlignmentContext) {
  const { store } = ctx;
  return {
    upper_event_sequence: store.eventSequence,
    journal_sequence: store.sequence,
    journal_digest: store.digest,
  };
}
function matches(
  ctx: AlignmentContext,
  f: AlignmentFinding,
  p: AlignmentForwardProof | Coverage,
) {
  return (
    p.version === 1 &&
    p.finding_key === f.finding_key &&
    p.dependencies_hash === f.dependencies_ref.sha256 &&
    p.from_sequence === f.source_sequence &&
    p.upper_event_sequence <= ctx.store.eventSequence &&
    ctx.store.journalDigestAt(p.journal_sequence) === p.journal_digest
  );
}

function refresh(
  ctx: AlignmentContext,
  sweep: AlignmentSweep,
  finding: AlignmentFinding,
  prior?: Coverage,
): Coverage {
  const authority = authorityVersion(ctx, sweep);
  const unchanged = prior?.authority === authority;
  // Intermediate pages only consume the frozen manifest. Avoid rescanning
  // every historical body per segment. Re-authenticate the whole negative
  // range at the last page, and refresh earlier on actual source arrivals.
  if (
    prior &&
    unchanged &&
    prior.remaining &&
    !prior.hole_count &&
    !hasNewSources(ctx.store, prior.upper_event_sequence)
  )
    return { ...prior, ...bound(ctx) };
  const previous = new Map(prior?.entries.map((e) => [e.id, e]));
  const entries: Entry[] = forwardUnits(ctx, finding, sweep).map((u) => {
    const old = previous.get(u.id);
    if (old?.hole && u.missing) return { ...u, parts: [], hole: u.missing };
    if (
      unchanged &&
      old?.ref &&
      u.ref &&
      old.ref.payload_hash === u.ref.payload_hash &&
      old.ref.revision === u.ref.revision
    ) {
      if (
        !old.signature ||
        old.signature === signature(sourceSlice(ctx.store, u.ref))
      )
        return { ...old, ref: u.ref };
    }
    return { ...u, parts: [] };
  });
  const c: Coverage = {
    version: 1,
    ...identity(finding),
    ...bound(ctx),
    authority,
    entries,
    remaining: 0,
    hole_count: 0,
  };
  counts(c);
  return c;
}
export function forwardPage(
  ctx: AlignmentContext,
  sweep: AlignmentSweep,
  finding: AlignmentFinding,
) {
  let previous: Coverage | undefined;
  if (finding.forward_ref) {
    const p = ctx.store.read<AlignmentForwardProof>(finding.forward_ref);
    if (matches(ctx, finding, p)) {
      const c = ctx.store.read<Coverage>(p.coverage_ref);
      if (matches(ctx, finding, c)) previous = c;
    }
  }
  const coverage = refresh(ctx, sweep, finding, previous);
  // Unreadable members rotate behind intact unclassified work.
  const units = coverage.entries
    .filter((e) => !e.done)
    .sort((a, b) => Number(!!a.hole) - Number(!!b.hole));
  return { coverage, units };
}
function add(
  c: Coverage,
  job: AlignmentJob,
  selected: Unit[],
  reads: SourceRead[],
  decision: Decision,
) {
  for (const u of selected) {
    const e = c.entries.find((v) => v.id === u.id)!;
    const r = reads.find((v) => v.ref?.id === u.id);
    const assessment = decision.assessments.find((a) => a.id === u.id);
    if (!assessment || !r) {
      e.hole = r?.status ?? u.missing ?? "unavailable";
      continue;
    }
    delete e.hole;
    if (u.offset === 0) e.parts = [];
    const end = r.next_offset ?? r.total_length ?? 0;
    e.parts.push({
      job_id: job.id,
      start: u.offset,
      end,
      verdict: assessment.verdict,
    });
    e.offset = end;
    e.signature = signature(r);
    e.done = !r.truncated;
  }
  counts(c);
}
function verdict(c: Coverage): AlignmentForwardProof["disposition"] {
  if (c.remaining || c.hole_count) return "PENDING";
  const parts = c.entries.flatMap((e) => e.parts);
  if (!parts.length || parts.some((p) => p.verdict === "uncertain"))
    return "UNRESOLVED";
  return parts.some((p) => p.verdict === "superseded")
    ? "SUPERSEDED"
    : "CONFIRMED";
}

/** A receipt must point to a real judgment, bound to this finding and this
 * slice. Recheck the persisted job witnesses on final adoption, including
 * earlier generations. The last job is in the current publication frame. */
function authenticate(
  ctx: AlignmentContext,
  sweep: AlignmentSweep,
  finding: AlignmentFinding,
  proof: AlignmentForwardProof,
) {
  const { store } = ctx;
  if (
    !matches(ctx, finding, proof) ||
    proof.upper_event_sequence !== store.eventSequence ||
    proof.journal_sequence !== store.sequence ||
    proof.disposition === "PENDING"
  )
    throw new AlignmentStale("ALIGNMENT_FORWARD_BOUNDARY");
  const c = store.read<Coverage>(proof.coverage_ref);
  if (
    !matches(ctx, finding, c) ||
    c.remaining ||
    c.hole_count ||
    c.journal_sequence !== store.sequence ||
    c.upper_event_sequence !== store.eventSequence ||
    authorityVersion(ctx, sweep) !== c.authority ||
    verdict(c) !== proof.disposition
  )
    throw new AlignmentStale("ALIGNMENT_FORWARD_INCOMPLETE");
  const jobs = new Map<string, { reads: SourceRead[]; decision: Decision }>();
  for (const e of c.entries) {
    let offset = 0;
    if (
      !e.ref ||
      !e.done ||
      !e.parts.length ||
      signature(sourceSlice(store, e.ref)) !== e.signature
    )
      throw Error("ALIGNMENT_FORWARD_GAP");
    for (const span of e.parts) {
      let witness = jobs.get(span.job_id);
      if (!witness) {
        const job = store.get<AlignmentJob>("AlignmentJob", span.job_id);
        if (job.id !== ctx.job.id) alignmentPublication(store, job);
        if (
          job.session_id !== ctx.sessionID ||
          job.domain !== finding.domain ||
          job.genesis !== finding.genesis ||
          job.lane !== "forward-check" ||
          store.read<AlignmentSelection>(job.selection_ref!).finding_id !==
            finding.id
        )
          throw Error("ALIGNMENT_FORWARD_FOREIGN");
        witness = {
          reads: store.read<AlignmentReads>(job.read_ref!).reads,
          decision: store.read<Decision>(job.candidate_ref!),
        };
        jobs.set(job.id, witness);
      }
      const read = witness.reads.find((r) => r.ref?.id === e.id);
      const classified = witness.decision.assessments.find(
        (a) => a.id === e.id,
      );
      if (
        !read ||
        signature(read) !== e.signature ||
        !classified ||
        classified.verdict !== span.verdict ||
        span.start !== offset ||
        span.start !== (read.offset ?? 0) ||
        span.end !== (read.next_offset ?? read.total_length ?? 0)
      )
        throw Error("ALIGNMENT_FORWARD_GAP");
      offset = span.end;
    }
    if (offset !== e.offset) throw Error("ALIGNMENT_FORWARD_GAP");
  }
  return proof;
}

export function publishForward(
  ctx: AlignmentContext,
  authority: AlignmentAuthority,
  sweep: AlignmentSweep,
  finding: AlignmentFinding,
  c: Coverage,
  selected: Unit[],
  reads: SourceRead[],
  decision: Decision,
): AlignmentChanges {
  const { store, job } = ctx;
  if (
    store.get<AlignmentFinding>("AlignmentFinding", finding.id).revision !==
    finding.revision
  )
    throw new AlignmentStale("ALIGNMENT_FINDING_CHANGED");
  add(c, job, selected, reads, decision);
  // This is inside WP1's synchronous publication callback. New post-U work
  // extends the proof before any authority callback, without losing good pages.
  const latest = refresh(ctx, sweep, finding, c);
  const proof: AlignmentForwardProof = {
    version: 1,
    ...identity(finding),
    ...bound(ctx),
    coverage_ref: store.put(latest),
    disposition: verdict(latest),
  };
  const waiting =
    latest.remaining > 0 && latest.remaining === latest.hole_count;
  const updated = revise(finding, {
    forward_ref: store.put(proof),
    forward_upper_sequence: proof.upper_event_sequence,
    next_attempt_at: waiting
      ? new Date(retryNow(store) + 1000).toISOString()
      : null,
  });
  if (proof.disposition === "PENDING") {
    if (!latest.hole_count) authority.verifyPending?.(ctx, updated);
    return { state: "NO_CHANGE", records: [updated] };
  }
  let verified = false;
  const changes = authority.prepare(ctx, updated, (f) => {
    if (
      f.id !== updated.id ||
      f.forward_ref?.sha256 !== updated.forward_ref?.sha256
    )
      throw Error("ALIGNMENT_FORWARD_FOREIGN");
    const authenticated = authenticate(ctx, sweep, f, proof);
    verified = true;
    return authenticated;
  });
  if (!verified && changes.state === "COMMITTED")
    throw Error("ALIGNMENT_FORWARD_REQUIRED");
  return changes;
}
