import type {
  AlignmentFinding,
  AlignmentJob,
  AlignmentLane,
  AlignmentSweep,
  ObjectRef,
} from "./contracts.ts";
import {
  ALIGNMENT_POLICY,
  AlignmentStale,
  invalidAlignmentResponse,
  type AlignmentChanges,
  type AlignmentContext,
  type AlignmentReads,
  type AlignmentReview,
  type AlignmentSelection,
} from "./memory-alignment-contract.ts";
import { base, revise } from "./store.ts";
import { retryNow } from "./model-retry.ts";
import { stableID } from "./execution-utils.ts";
import type { SourceRead } from "./memory-sources.ts";
import {
  active,
  inventory,
  signature,
  verifySources,
  type Inventory,
  type Unit,
} from "./alignment-sources.ts";
import {
  classify,
  planSegment,
  retryOutputBudget,
  retryTranscript,
  verifyBasis,
  type Decision,
} from "./alignment-judgment.ts";
import {
  forwardPage,
  publishForward,
  type Coverage,
} from "./alignment-forward.ts";

type Lane = keyof Inventory;
const rotation: AlignmentLane[] = [
  "claim",
  "current-work",
  "history",
  "forward-check",
];
const next = (lane: AlignmentLane) =>
  rotation[(rotation.indexOf(lane) + 1) % rotation.length];
type Cursor = {
  version: 1;
  lists: Record<Lane, ObjectRef>;
  remaining: Record<Lane, number>;
  forward: string[];
  requested: string[];
};
type Hole = { lane: AlignmentLane; id: string; status: string; offset: number };
type Plan = ReturnType<typeof planSegment>;
type Selection = AlignmentSelection & {
  sweep: AlignmentSweep;
  selected: Unit[];
  finding?: AlignmentFinding;
  coverage_ref?: ObjectRef;
  read_plan_ref: ObjectRef;
  dependencies_ref: ObjectRef;
  stale?: boolean;
};
type Packet = AlignmentReads &
  Pick<Plan, "maxTokens" | "messages" | "requested">;

function freeze(ctx: AlignmentContext) {
  const { store, sessionID, job, sweep: prior } = ctx;
  if (
    prior?.state === "IN_PROGRESS" &&
    prior.genesis === job.genesis &&
    prior.policy_id === ALIGNMENT_POLICY
  )
    return revise(prior, { last_job_id: job.id });
  const generation = (prior?.generation ?? 0) + 1;
  const work = active(ctx);
  const lists = inventory(ctx, work, prior);
  const cursor: Cursor = {
    version: 1,
    lists: {
      claim: store.put(lists.claim),
      "current-work": store.put(lists["current-work"]),
      history: store.put(lists.history),
    },
    remaining: {
      claim: lists.claim.length,
      "current-work": lists["current-work"].length,
      history: lists.history.length,
    },
    forward: prior ? store.read<Cursor>(prior.cursor_ref).forward : [],
    requested: [],
  };
  const sweep: AlignmentSweep = {
    ...base(stableID("alignment-sweep:" + sessionID + ":" + generation)),
    schema_version: 1,
    record_type: "AlignmentSweep",
    policy_id: ALIGNMENT_POLICY,
    session_id: sessionID,
    domain: job.domain,
    genesis: job.genesis,
    generation,
    state: "IN_PROGRESS",
    config_version: job.config_version,
    journal_sequence: store.sequence,
    journal_digest: store.digest,
    upper_event_sequence: store.eventSequence,
    ...work,
    next_lane: prior?.next_lane ?? "claim",
    cursor_ref: store.put(cursor),
    holes_ref: null,
    hole_count: 0,
    reviewed_count: 0,
    last_job_id: job.id,
  };
  return sweep;
}

function queue(ctx: AlignmentContext, cursor: Cursor) {
  const { store, sessionID } = ctx;
  const pending = store
    .indexed<AlignmentFinding>("AlignmentFinding", "session_id", [sessionID])
    .filter(
      (f) =>
        f.genesis === ctx.job.genesis && f.state === "PENDING_FORWARD_CHECK",
    );
  const ids = new Set(pending.map((f) => f.id));
  cursor.forward = [
    ...new Set([
      ...cursor.forward.filter((id) => ids.has(id)),
      ...pending.map((f) => f.id),
    ]),
  ];
  return cursor.forward
    .map((id) => store.get<AlignmentFinding>("AlignmentFinding", id))
    .find(
      (f) =>
        !f.next_attempt_at || Date.parse(f.next_attempt_at) <= retryNow(store),
    );
}

function select(ctx: AlignmentContext, staleID?: string): Selection {
  const { store } = ctx;
  const sweep = freeze(ctx);
  const cursor = store.read<Cursor>(sweep.cursor_ref);
  const available = queue(ctx, cursor);
  sweep.cursor_ref = store.put(cursor);
  let lane: AlignmentLane = sweep.next_lane;
  let units: Unit[] = [],
    finding: AlignmentFinding | undefined,
    coverage_ref: ObjectRef | undefined;
  const previous = staleID
    ? store.find<AlignmentFinding>("AlignmentFinding", staleID)
    : undefined;
  if (previous?.state === "PENDING_FORWARD_CHECK") {
    finding = previous;
    lane = "forward-check";
  } else
    for (let i = 0; i < rotation.length; i++, lane = next(lane)) {
      if (lane === "forward-check") {
        if (!available) continue;
        finding = available;
        const page = forwardPage(ctx, sweep, finding);
        units = page.units;
        coverage_ref = store.put(page.coverage);
        break;
      }
      if (!cursor.remaining[lane]) continue;
      units = store.read<Unit[]>(cursor.lists[lane]);
      break;
    }
  // Empty domains still receive a versioned enumeration witness. They do not
  // generate a model call or fictitious read.
  if (!finding && !units.length) lane = "history";
  const { selected, sources, messages, maxTokens, requested, snapshot } =
    planSegment(ctx, sweep, lane, units, finding);
  const packet: Packet = {
    version: 1,
    reads: sources,
    messages,
    maxTokens,
    requested,
  };
  return {
    version: 1,
    lane,
    sweep,
    selected,
    refs: sources.map((r) => r.ref!),
    finding_id: finding?.id,
    finding,
    coverage_ref,
    read_plan_ref: store.put(packet),
    dependencies_ref: store.put(snapshot),
    stale: !!staleID && finding === previous,
  };
}

function acquire(ctx: AlignmentContext) {
  const { store, job } = ctx;
  let selection_ref = job.selection_ref;
  let staleID: string | undefined;
  let retry: AlignmentJob | undefined;
  if (job.replaces_id) {
    const old = store.get<AlignmentJob>("AlignmentJob", job.replaces_id);
    if (old.state === "STALE" && old.selection_ref) {
      if (old.result_ref && invalidAlignmentResponse(old.last_error)) {
        selection_ref ??= old.selection_ref;
        if (selection_ref.sha256 === old.selection_ref.sha256) retry = old;
      } else if (
        /ALIGNMENT_((DEPENDENCY|SOURCE|FINDING|FORWARD_PROOF)_STALE|TARGET_CHANGED)/.test(
          old.last_error ?? "",
        )
      )
        staleID = store.read<Selection>(old.selection_ref).finding_id;
    }
  }
  if (!selection_ref) selection_ref = store.put(select(ctx, staleID));
  const s = store.read<Selection>(selection_ref);
  if (
    s.version !== 1 ||
    s.sweep.session_id !== ctx.sessionID ||
    s.sweep.genesis !== job.genesis ||
    s.sweep.policy_id !== job.policy_id ||
    s.sweep.journal_digest !== store.journalDigestAt(s.sweep.journal_sequence)
  )
    throw new AlignmentStale("ALIGNMENT_SELECTION_STALE");
  if (!job.selection_ref)
    ctx.checkpoint({
      stage: "SELECT",
      lane: s.lane,
      sweep_id: s.sweep.id,
      selection_ref,
      dependencies_ref: s.dependencies_ref,
    });
  if (!job.read_ref)
    ctx.checkpoint({ stage: "READ", read_ref: s.read_plan_ref });
  if (
    ctx.job.read_ref?.sha256 !== s.read_plan_ref.sha256 ||
    ctx.job.dependencies_ref?.sha256 !== s.dependencies_ref.sha256
  )
    throw Error("ALIGNMENT_SEGMENT_MISMATCH");
  const packet = store.read<Packet>(s.read_plan_ref);
  verifySources(ctx, s.sweep, packet.reads);
  return { s, packet, retry };
}

function advance(
  ctx: AlignmentContext,
  s: Selection,
  reads: SourceRead[],
  d: Decision,
) {
  const { store } = ctx;
  const { lane, sweep } = s;
  sweep.last_job_id = ctx.job.id;
  const cursor = store.read<Cursor>(sweep.cursor_ref);
  const holes: Hole[] = sweep.holes_ref
    ? store.read<Hole[]>(sweep.holes_ref)
    : [];
  let continuation: Unit | undefined;
  for (const u of s.selected) {
    const read = reads.find((r) => r.ref?.id === u.id);
    if (u.missing || (read && !d.judged_ids.includes(u.id))) {
      holes.push({
        lane,
        id: u.id,
        offset: u.offset,
        status: u.missing ?? read!.status,
      });
    } else if (read?.truncated) {
      continuation = {
        ...u,
        offset: read.next_offset!,
        signature: signature(read),
      };
    } else sweep.reviewed_count++;
  }
  if (lane === "forward-check") {
    cursor.forward = cursor.forward.filter((id) => id !== s.finding_id);
    if (s.finding_id) cursor.forward.push(s.finding_id);
  } else {
    const list = store.read<Unit[]>(cursor.lists[lane]);
    list.splice(0, s.selected.length);
    if (continuation) list.unshift(continuation);
    // Extra context gets a separate entry on current-work. In particular,
    // it cannot reorder or consume an unjudged historical source.
    const work =
      lane === "current-work"
        ? list
        : store.read<Unit[]>(cursor.lists["current-work"]);
    for (const id of d.requested_ids ?? []) {
      if (cursor.requested.includes(id)) continue;
      const offered =
        list.find((u) => u.id === id) ?? s.selected.find((u) => u.id === id);
      if (!offered?.ref) continue;
      cursor.requested.push(id);
      const existing = work.findIndex((u) => u.id === id);
      if (existing >= 0 && work[existing].offset) continue; // automatic continuation already leads
      if (existing >= 0) work.splice(existing, 1);
      work.splice(work[0]?.offset ? 1 : 0, 0, {
        id,
        ref: offered.ref,
        offset: 0,
      });
    }
    if (d.requested_ids?.length) {
      cursor.lists["current-work"] = store.put(work);
      cursor.remaining["current-work"] = work.length;
    }
    cursor.lists[lane] = store.put(list);
    cursor.remaining[lane] = list.length;
  }
  sweep.next_lane = next(lane);
  sweep.holes_ref = holes.length ? store.put(holes) : null;
  sweep.hole_count = holes.length;
  sweep.cursor_ref = store.put(cursor);
  // COMPLETE describes only this frozen discovery range. Pending findings
  // keep their own queue/proofs as the next generation starts from the origin.
  if (Object.values(cursor.remaining).every((n) => !n))
    sweep.state = "COMPLETE";
  return sweep;
}

export const reviewAlignmentSegment: AlignmentReview = async (
  ctx,
  authority,
) => {
  const { store } = ctx;
  const { s, packet, retry } = acquire(ctx);
  const { reads, messages, maxTokens, requested } = packet;
  let d: Decision;
  if (ctx.job.candidate_ref) d = store.read<Decision>(ctx.job.candidate_ref);
  else {
    if (!ctx.job.result_ref) ctx.checkpoint({ stage: "JUDGE" });
    const transcript =
      retry && messages
        ? retryTranscript(
            ctx,
            messages,
            maxTokens,
            retry.last_error,
            reads,
            !!s.finding,
          )
        : messages;
    const answer = transcript
      ? await ctx.judge(
          transcript,
          retry && !ctx.job.call_id
            ? retryOutputBudget(ctx, transcript, maxTokens)
            : maxTokens,
        )
      : undefined;
    d = classify(reads, requested, !!s.finding, answer);
    ctx.checkpoint({ stage: "VALIDATE", candidate_ref: store.put(d) });
  }
  return {
    publish() {
      verifySources(ctx, s.sweep, reads);
      const targetIDs = new Set(
        [
          ...s.selected.map((u) => u.target),
          ...d.proposals.map((p) => p.target_id),
          s.finding?.target_id,
        ].filter((v): v is string => !!v),
      );
      verifyBasis(
        ctx,
        s.sweep,
        store.read(s.dependencies_ref),
        targetIDs,
        reads,
      );
      const sweep = advance(ctx, s, reads, d);
      let result: AlignmentChanges;
      if (s.finding) {
        if (s.stale) {
          // A stale target must be reinterpreted by discovery, never force-rebased
          // onto a different preimage. WP3 reopens this lineage on dependency change.
          result = {
            state: "NO_CHANGE",
            records: [
              revise(s.finding, {
                state: "UNRESOLVED",
                next_attempt_at: null,
                forward_ref: null,
                forward_upper_sequence: null,
              }),
            ],
          };
        } else
          result = publishForward(
            ctx,
            authority,
            sweep,
            s.finding,
            store.read<Coverage>(s.coverage_ref!),
            s.selected,
            reads,
            d,
          );
      } else {
        const findings = new Map<string, AlignmentFinding>();
        for (const proposal of d.proposals) {
          const f = authority.observe(ctx, proposal, reads, [
            ...findings.values(),
          ]);
          if (f) findings.set(f.id, f);
        }
        result = { state: "NO_CHANGE", records: [...findings.values()] };
      }
      return { ...result, records: [sweep, ...(result.records ?? [])] };
    },
  };
};
