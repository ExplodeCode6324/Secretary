// Independent lower bound for a *single* resident request, never a running
// sum of prompts. Keep native, serialized and trustworthy provider evidence.
import assert from "node:assert/strict";
import { getEncoding } from "js-tiktoken";
import type { journal, projections } from "./report.ts";
import { lowerBound } from "./selection.ts";

type Row = Record<string, any>;
let tokenizer: ReturnType<typeof getEncoding> | undefined;
// Same independent serialized estimate as measurement/v3/runtime/script.ts.
function serialized(text: string) {
  tokenizer ??= getEncoding("cl100k_base");
  let count = 0;
  for (let i = 0; i < text.length; i += 1024)
    count += tokenizer.encode(text.slice(i, i + 1024), [], []).length;
  return count;
}
export function pressure(
  budget: Row,
  preflight: Row,
  body: string | null,
  prompt: number | null,
) {
  const {
    effective_context_window: window,
    safety_margin_tokens: safety,
    effective_output_tokens: output,
    tool_reserve_tokens: tools,
  } = budget;
  const measured = body === null ? null : serialized(body);
  const native = budget.estimated_tokens,
    assembly = preflight.estimated_tokens;
  // Native estimates already include the unrendered remainder of World.
  const values = [
    native,
    assembly,
    ...(measured === null ? [] : [measured]),
    ...(prompt === null ? [] : [prompt]),
  ];
  assert(
    values.every((v) => Number.isSafeInteger(v) && v > 0),
    "PRESSURE_INPUT",
  );
  assert.equal(window, preflight.effective_context_window);
  assert.equal(window - safety - output - tools, budget.usable_input_tokens);
  const resident = Math.max(...values);
  const x = resident + output + tools;
  return {
    assembly,
    native,
    method: budget.count_method,
    source: budget.count_source,
    assemblyMethod: preflight.count_method,
    assemblySource: preflight.count_source,
    world: budget.world_reserve_tokens,
    serializedCl100k: measured,
    prompt,
    resident,
    output,
    tools,
    x,
    lowerBound: lowerBound(x),
    window,
    safety,
    headroom: window - safety - x,
  };
}
export function summarizePressure(
  calls: { q: Row; r: Row | null }[],
  live: boolean,
  events: Row[],
  get: (ref: Row) => Row,
) {
  const requests = calls.map(({ q, r }) => ({
    id: q.call.id,
    transport: r ? "RESULT" : "UNKNOWN",
    role: q.role,
    step: q.step,
    sequence: q.sequence,
    tier: q.budget.generation_policy.tier,
    ...pressure(
      q.budget,
      q.preflight,
      q.body,
      live && r ? r.observation.counts.prompt : null,
    ),
  }));
  const blocked = events
    .filter((e) => e.event_type === "model.capacity_blocked")
    .map((e) => {
      const p = get(e.payload);
      assert.equal(p.sent, false);
      const b = p.request_budget;
      // A final-payload refusal has no serialized bytes in the journal. Keep
      // the available assembly and error, never invent a final estimate.
      return {
        recovered: false,
        successor: null as string | null,
        crops: [] as number[],
        frame: e.frame,
        id: e.event_id,
        loop: p.loop_id,
        stage: p.stage ?? "assembly",
        role: b?.role ?? null,
        error: p.error,
        request: p.request_ref?.sha256 ?? null,
        budget: b ?? null,
        estimate: b?.estimated_tokens ? pressure(b, b, null, null) : null,
      };
    });
  const peak = requests.reduce<(typeof requests)[number] | null>(
    (best, row) => (!best || row.x > best.x ? row : best),
    null,
  );
  const peakByRole = Object.fromEntries(
    ["main", "task", "summary", "extraction", "alignment"].map((role) => [
      role,
      requests
        .filter((row) => row.role === role)
        .sort((a, b) => b.x - a.x)[0] ?? null,
    ]),
  );
  return { requests, peak, peakByRole, blocked };
}

export function verifyRecovery(
  pressure: ReturnType<typeof summarizePressure>,
  j: ReturnType<typeof journal>,
  projection: ReturnType<typeof projections>,
  main: { q: Row; header?: Row }[],
  names: string[],
  load: (name: string) => Row,
) {
  for (const block of pressure.blocked) {
    // An unsent block stays visible even when native maintenance later frees
    // space. Only the same action and loop can supply the missing request.
    const first = names
      .filter((n) => /^capacity-(research-)?\d+-first\.json$/.test(n))
      .map((n) => ({ name: n, s: load(n.slice(0, -5)) }))
      .filter(({ s }) => s.block === block.id);
    if (first.length !== 1) continue;
    const [{ name, s }] = first;
    const after = load(name.replace("-first.json", "-after"));
    assert(
      s.sessionState.state === "CAPACITY_BLOCKED" &&
        after.sessionState.state === "IDLE" &&
        s.session === after.session &&
        s.epoch === after.epoch &&
        s.step === after.step &&
        s.block === after.block &&
        s.owner === after.owner &&
        s.sequence >= block.frame &&
        s.digest === j.chain[s.sequence] &&
        after.digest === j.chain[after.sequence],
      "CAPACITY_SNAPSHOT",
    );
    const owner = (frame: number) =>
      j.latest("CompactionJob", frame).find((job) => job.id === s.owner);
    const old = owner(s.sequence),
      now = owner(after.sequence);
    assert(
      old &&
        now &&
        old.state === "FAILED" &&
        now.state === "COMMITTED" &&
        old.session_id === s.session &&
        now.session_id === s.session &&
        old.next_attempt_at === s.due &&
        old.retry_generation === now.retry_generation &&
        now.retry_round === (old.retry_round ?? 0) + 1 &&
        old.source_start_sequence === now.source_start_sequence &&
        old.source_end_sequence === now.source_end_sequence,
      "CAPACITY_RETRY_IDENTITY",
    );
    const cycle = j
      .latest("MaintenanceCycle", after.sequence)
      .find((c) => c.owner_id === s.owner);
    assert(
      cycle &&
        projection.cycles.some(
          (c) => c.id === cycle.id && c.upper === old.source_end_sequence,
        ),
      "CAPACITY_PROOF",
    );
    const next = main.find(
      (c) =>
        c.q.sequence > s.sequence &&
        c.q.sequence <= after.sequence &&
        c.header?.loop === block.loop,
    );
    assert(
      next &&
        s.backlog.length > 0 &&
        s.backlog.every(
          (id: string) =>
            j
              .latest("Input", after.sequence)
              .some((i) => i.id === id && i.state === "HANDLED") &&
            j.events.filter(
              (e) =>
                e.event_type === "input.handled" &&
                j.get(e.payload).inputs.includes(id),
            ).length === 1,
        ),
      "CAPACITY_ORIGINAL_BATCH",
    );
    assert(
      next.header?.inputs.some((id: string) => s.backlog.includes(id)),
      "CAPACITY_LOOP",
    );
    block.recovered = true;
    block.successor = next.q.call.id;
    assert(projection.crops, "MISSING_CROP_EVIDENCE");
    block.crops = projection.crops
      .filter((c) => c.frame > s.sequence && c.frame <= next.q.sequence)
      .map((c) => c.frame);
  }
}
