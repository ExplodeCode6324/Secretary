// D9 cold only. Reuse the stopped reader's committed crops, completed proofs,
// payloads and frozen turn layouts. Never use the legacy first-row exits as
// an admission signal or feed this extra scan back into candidate scoring.
import assert from "node:assert/strict";
import { isDeepStrictEqual as same } from "node:util";
import { hash } from "../issue145/common.ts";
import { hardEvidence, hardRemoved, type HardLimit } from "./hard-exits.ts";
import { rawTransition } from "./cold.ts";
import { plan, fixedWindow, windowPolicy } from "./plan.ts";
import type { journal } from "./report.ts";

type Journal = ReturnType<typeof journal>;
type Row = Record<string, any>;
const unique = <T>(a: T[]) => [...new Set(a)];
const one = <T>(a: T[]) => (a.length === 1 ? a[0] : undefined);
const sha = (v: unknown) => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
const restartStep = plan("cold").findIndex(([op]) => op === "restart");
function inputHashes(live: boolean) {
  return plan("cold", { live, window: fixedWindow }).flatMap(
    ([op, value], step) =>
      ["main", "inventory", "ask"].includes(op)
        ? [{ step, sha: hash(String(value)) }]
        : [],
  );
}
const liveInputs = inputHashes(true),
  simulatedInputs = inputHashes(false);
function coldInputs(live: boolean) {
  assert.equal(typeof live, "boolean", "W_COLD_MODE");
  return live ? liveInputs : simulatedInputs;
}

// Only the state written in the committing transaction can introduce a
// receipt. Later state revisions may carry the exact same object forward.
export function scanCrops(
  j: Journal,
  main: Row[],
  crops: Row[],
  covered: Row[],
): Row[] {
  return auditedCrops(j, main, crops, covered).scanned;
}

// Both exit listings consume the same verified history. Callers cannot supply
// a prefiltered or empty hard-removal list.
export function auditedCrops(
  j: Journal,
  main: Row[],
  crops: Row[],
  covered: Row[],
) {
  const hard = hardEvidence(j);
  const states = j.changes("Consciousness");
  const scanned = crops.flatMap((crop): Row[] => {
    const { frame, job } = crop;
    if (hard.some((h) => h.frame === frame)) return [];
    const cs = one(
      states.filter(
        (c) => c.frame === frame && c.context_compaction?.job_id === job,
      ),
    );
    const ref = cs?.input_projection_ref;
    if (!cs || !ref) return [{ frame, job, status: "UNBOUND" }];
    const receipt = ref.sha256;
    const earlier = states.filter(
      (c) => c.frame < frame && c.session_id === cs.session_id,
    );
    if (earlier.some((c) => c.input_projection_ref?.sha256 === receipt))
      return [{ frame, job, receipt, status: "REUSED" }];
    const r = j.get(ref),
      coverage = j.get(r.coverage_ref),
      considered = coverage.journal_sequence;
    const base = { frame, job, receipt, considered, session: cs.session_id };
    if (
      r.version !== 2 ||
      r.session_id !== cs.session_id ||
      coverage.session_id !== cs.session_id ||
      j.chain[considered] !== coverage.journal_digest ||
      considered !== r.considered_journal_sequence ||
      !(considered < frame) ||
      r.previous_receipt_ref?.sha256 !==
        earlier.at(-1)?.input_projection_ref?.sha256
    )
      return [{ ...base, status: "UNBOUND" }];
    const from = main.findLast((c) => c.q.sequence < frame),
      to = main.find((c) => c.q.sequence > frame);
    const rows = covered.filter((x) =>
      coverage.cycle_proof_refs.some((p: Row) => p.sha256 === x.proof),
    );
    if (!rows.length) return [{ ...base, status: "UNCOVERED" }];
    return rows.map(({ id, cycle, upper, sha, completed, original, proof }) => {
      const o = {
        ...base,
        id,
        cycle,
        upper,
        sha,
        proof,
        from: from?.q.call.id ?? null,
        to: to?.q.call.id ?? null,
      };
      if (completed > considered) return { ...o, status: "UNBOUND" };
      if (r.window_input_ids.includes(id)) return { ...o, status: "RETAINED" };
      if (!from || !to) return { ...o, status: !from ? "NO_PRIOR" : "NO_NEXT" };
      const { appeared, absent, rawExit } = rawTransition(
        from,
        to,
        id,
        original,
      );
      const fragmentCount = original
        .split("\n")
        .filter(
          (s: string) =>
            s.length >= 12 &&
            to.q.body.includes(JSON.stringify(s).slice(1, -1)),
        ).length;
      const resident =
        to.payload.resident_input_ids?.includes(id) ||
        to.header.inputPositions.some((p: Row) => p.id === id);
      const status = hardRemoved(hard, cs.session_id, id, to.q.sequence)
        ? "HARD_LIMIT"
        : from.q.session !== cs.session_id || to.q.session !== cs.session_id
          ? "UNBOUND"
          : !appeared
            ? "NO_ORIGINAL"
            : !absent
              ? resident
                ? "STILL_RESIDENT"
                : "COPY_PRESENT"
              : to.q.index?.status !== "ready" ||
                  !(to.q.index.indexed_journal_sequence >= considered)
                ? "NO_INDEX"
                : "EXIT";
      return { ...o, status, appeared, absent, rawExit, fragmentCount };
    });
  });
  return { hard, scanned };
}

const text = (m: Row) =>
  typeof m.content === "string"
    ? m.content
    : m.content
        .filter((p: Row) => p.type === "text")
        .map((p: Row) => p.text)
        .join("");

// A tool message alone is never a reply. Bind each intermediate call to its
// successful durable result and the next request in this very turn.
function replayedTools(c: Row, next: Row, events: Row[]) {
  const tools: Row[] = c.r.done.content.filter(
    (p: Row) => p.type === "toolCall",
  );
  if (
    !tools.length ||
    c.r.parsed.finish !== "tool_calls" ||
    unique(tools.map((t) => t.id)).length !== tools.length
  )
    return false;
  const messages: Row[] = next.body.messages;
  return tools.every((t) => {
    const row = one(
      events.filter(
        ({ m }) => m.role === "toolResult" && m.toolCallId === t.id,
      ),
    );
    if (
      !row ||
      row.e.frame <= c.q.sequence ||
      row.e.frame >= next.q.sequence ||
      row.e.scope.session_id !== c.q.session ||
      row.m.toolName !== t.name ||
      row.m.isError !== false
    )
      return false;
    const result = one(
      messages.filter((m) => m.role === "tool" && m.tool_call_id === t.id),
    );
    return (
      result &&
      text(result) === text(row.m) &&
      !!one(
        messages
          .slice(0, messages.indexOf(result))
          .flatMap((m) => m.tool_calls ?? [])
          .filter((t2) => t2.id === t.id && t2.function?.name === t.name),
      )
    );
  });
}

export function bindTurns(
  j: Journal,
  main: Row[],
  requests: string[],
  load: (key: string) => Row,
  live: boolean,
) {
  const events = (type: string) =>
    j.events
      .filter((e) => e.event_type === type)
      .map((e) => ({ e, m: j.get(e.payload) }));
  const accepted = events("input.accepted"),
    handled = events("input.handled"),
    messages = events("main.message");
  return coldInputs(live).map(({ step, sha }) => {
    const entry = load("input-" + step),
      reply = load("reply-" + step),
      id = entry.input;
    const input = one(j.latest("Input").filter((i) => i.id === id));
    const a = one(accepted.filter(({ m }) => m.id === id)),
      h = one(handled.filter(({ m }) => m.inputs.includes(id)));
    const calls = main.filter((c) => c.q.step === step),
      ids = calls.map((c) => c.q.call.id);
    const last = calls.at(-1),
      session = last?.q.session;
    const bound = !!(
      input &&
      a &&
      h &&
      session &&
      input.state === "HANDLED" &&
      input.producer === "MASTER" &&
      input.session_id === session &&
      input.dedupe_key === requests[step] &&
      input.payload.sha256 === sha &&
      entry.sha === sha &&
      same(entry.ids, [a.e.event_id]) &&
      a.e.scope.session_id === session &&
      a.m.dedupe_key === requests[step] &&
      a.m.payload.sha256 === sha &&
      h.e.scope.session_id === session &&
      h.e.frame === input.frame &&
      same(h.m.inputs, [id])
    );
    const base = {
      step,
      sha,
      id,
      ids,
      bound,
      accepted: a?.e.frame ?? null,
      handled: h?.e.frame ?? null,
    };
    if (!bound || !last || !h || reply.input !== id || !same(reply.ids, ids))
      return { ...base, status: "UNBOUND" };
    if (
      !calls
        .slice(0, -1)
        .every((c, i) => replayedTools(c, calls[i + 1], messages))
    )
      return { ...base, status: "TOOL_GAP" };
    const final = one(
      messages.filter(
        ({ m }) =>
          m.role === "assistant" && m.display_call_id === last.q.call.id,
      ),
    );
    if (
      !final ||
      final.e.scope.session_id !== session ||
      final.e.frame <= last.q.sequence ||
      final.e.frame >= h.e.frame ||
      last.r.parsed.finish !== "stop" ||
      final.m.stopReason !== "stop" ||
      !same(final.m.content, last.r.done.content) ||
      !reply.answer?.trim() ||
      reply.answer !== last.r.parsed.text ||
      reply.answer !== text(final.m)
    )
      return { ...base, status: "NO_REPLY" };
    return {
      ...base,
      status: "ANSWERED",
      message: final.e.frame,
      answer: hash(reply.answer),
    };
  });
}

// All references here point into independently rebuilt report tables.
// Keep unsuccessful candidate observations local to their own proof chain.
function reconstruct(v: Row, observations: Row[], turns: Row[]) {
  const { projection, checkpoints, starts, pressure } = v;
  const checkpoint = (name: string) =>
    one<Row>(checkpoints.filter((c: Row) => c.name === name + ".json"))
      ?.sequence;
  const requests: Row[] = pressure.requests.filter(
    (q: Row) => q.role === "main",
  );
  const metrics: Row[] = v.metrics.filter((m: Row) => m.role === "main");
  const calls = metrics.map((m, i): Row => ({
    ...m,
    seq: requests[i]?.sequence,
    layout: one<Row>(m.header),
  }));
  const restart = starts.at(-1),
    ask = calls.find((c) => c.step > restartStep);
  const cut = checkpoint("before-" + restartStep);
  const ids = calls.map((c) => c.id);
  const intact =
    restart &&
    ask &&
    starts.length >= 2 &&
    restart.domain &&
    restart.session &&
    starts.every(
      (s: Row, i: number) =>
        s.domain === restart.domain &&
        s.session === restart.session &&
        (!i || (s.epoch > starts[i - 1].epoch && s.pid !== starts[i - 1].pid)),
    ) &&
    restart.sequence >= cut &&
    restart.sequence <= ask.seq &&
    restart.index?.status === "ready" &&
    restart.index.indexed_journal_sequence >= restart.sequence &&
    ids.length === unique(ids).length &&
    same(
      ids,
      requests.map((q) => q.id),
    ) &&
    same(
      ids,
      turns.flatMap((t) => t.ids),
    ) &&
    same(
      turns.map(({ step, sha }) => ({ step, sha })),
      coldInputs(v.live),
    ) &&
    calls.every((c, i) => {
      const start = starts.findLast((s: Row) => s.sequence <= c.seq);
      return (
        start &&
        c.phase === start.epoch &&
        c.pid === start.pid &&
        c.goSession === restart.session &&
        c.step > restartStep === (start === restart) &&
        requests[i].step === c.step &&
        requests[i].transport === "RESULT" &&
        Number.isSafeInteger(c.seq) &&
        (!i || calls[i - 1].seq < c.seq) &&
        Array.isArray(c.resident) &&
        Array.isArray(c.layout?.inputPositions)
      );
    });
  const valid = turns.filter((t) => {
    const batch = calls.filter((c) => c.step === t.step);
    return (
      t.bound === true &&
      batch.length &&
      same(
        t.ids,
        batch.map((c) => c.id),
      ) &&
      v.input.some(
        (i: Row) =>
          i.id === t.id && i.state === "HANDLED" && i.producer === "MASTER",
      ) &&
      checkpoint("before-" + t.step) < t.accepted &&
      t.handled <= checkpoint("after-" + t.step) &&
      batch.every(
        (c) =>
          t.accepted < c.seq &&
          c.seq < t.handled &&
          same(c.layout?.inputs, [t.id]),
      )
    );
  });
  const work = valid.filter((t) => {
    const batch = calls.filter((c) => c.step === t.step),
      final = batch.at(-1)!;
    return (
      t.status === "ANSWERED" &&
      sha(t.answer) &&
      final.seq < t.message &&
      t.message < t.handled &&
      final.finish === "stop" &&
      final.piStop === "stop" &&
      final.emptyText === false &&
      !final.tools.length &&
      batch
        .slice(0, -1)
        .every(
          (c) =>
            c.finish === "tool_calls" &&
            c.piStop === "toolUse" &&
            c.tools.length,
        )
    );
  });
  const restarted = valid.some((t) => t.step === ask?.step);
  const confirmed: Row[] = [];
  for (const o of observations.filter((o) => o.status === "EXIT")) {
    const source = one(valid.filter((t) => t.id === o.id && t.sha === o.sha));
    const crop = one<Row>(
      projection.crops?.filter(
        (c: Row) => c.frame === o.frame && c.job === o.job,
      ) ?? [],
    );
    const cycle = one<Row>(
      projection.cycles?.filter((c: Row) => c.id === o.cycle) ?? [],
    );
    const from = calls.findLast((c) => c.seq < o.frame),
      to = calls.find((c) => c.seq > o.frame);
    if (
      !intact ||
      !restarted ||
      !source ||
      !crop ||
      !cycle ||
      !from ||
      !to ||
      o.session !== restart.session ||
      !Array.isArray(projection.hardLimits) ||
      projection.hardLimits.some((h: HardLimit) => h.frame === o.frame) ||
      hardRemoved(projection.hardLimits, o.session, o.id, to.seq) ||
      !sha(o.receipt) ||
      !sha(o.proof) ||
      o.appeared !== true ||
      o.absent !== true ||
      o.rawExit !== true ||
      !(
        source.handled <= cycle.frame &&
        cycle.frame <= o.considered &&
        o.considered < crop.frame
      ) ||
      !Number.isSafeInteger(o.upper) ||
      o.upper <= 0 ||
      cycle.upper !== o.upper ||
      !cycle.originals.includes(o.id) ||
      !(
        crop.before.occupancy >= 0.6 &&
        crop.after.estimated_tokens < crop.before.estimated_tokens
      ) ||
      from.id !== o.from ||
      to.id !== o.to ||
      to.seq >= restart.sequence ||
      from.phase !== to.phase ||
      !from.resident.includes(o.id) ||
      !one(from.layout.inputPositions.filter((p: Row) => p.id === o.id)) ||
      to.index?.status !== "ready" ||
      !(to.index.indexed_journal_sequence >= o.considered) ||
      to.resident.includes(o.id) ||
      to.layout.inputPositions.some((p: Row) => p.id === o.id)
    )
      continue;
    const returned = calls.some(
      (c) =>
        c.seq > to.seq &&
        (c.resident.includes(o.id) ||
          c.layout.inputPositions.some((p: Row) => p.id === o.id)),
    );
    confirmed.push({ ...o, step: source.step, effective: to.seq, returned });
  }
  confirmed.sort((a, b) => a.effective - b.effective || a.step - b.step);
  // A subsequent removal cannot repair an original's reappearance.
  const exits = confirmed.filter(
    (o, i) => !o.returned && confirmed.findIndex((x) => x.id === o.id) === i,
  );
  const events = unique(exits.map((o) => o.frame));
  const uppers = unique(exits.map((o) => o.upper));
  const repeated = confirmed.some((o, i) =>
    confirmed
      .slice(0, i)
      .some(
        (p) =>
          (p.frame === o.frame) !== (p.receipt === o.receipt) ||
          (p.frame === o.frame) !== (p.job === o.job) ||
          (p.frame === o.frame && p.id === o.id),
      ),
  );
  let witness: Row | null = null;
  if (!repeated)
    for (const o of exits) {
      const t = work.find((t) => t.accepted > o.effective && t.id !== o.id);
      if (!t) continue;
      witness = {
        id: o.id,
        step: o.step,
        cycle: o.cycle,
        upper: o.upper,
        job: o.job,
        frame: o.frame,
        receipt: o.receipt,
        from: o.from,
        to: o.to,
        effective: o.effective,
        restart: ask!.id,
        work: {
          id: t.id,
          step: t.step,
          accepted: t.accepted,
          final: t.ids.at(-1),
          answer: t.answer,
          handled: t.handled,
        },
      };
      break;
    }
  return {
    exits: exits.map((o) => o.id),
    events,
    uppers,
    repeats: Math.max(0, events.length - 1),
    witness,
  };
}

export function continuation(v: Row, observations: Row[], turns: Row[]) {
  return { observations, turns, ...reconstruct(v, observations, turns) };
}

export function checkColdExit(v: Row) {
  const evidence = v.coldContinuation;
  assert(
    v.windowPolicy === windowPolicy &&
      v.window === fixedWindow &&
      v.scenario === "cold" &&
      evidence?.witness,
    "W_COLD_EXIT",
  );
  assert.deepEqual(
    evidence,
    continuation(v, evidence.observations, evidence.turns),
    "W_COLD_EXIT",
  );
}
