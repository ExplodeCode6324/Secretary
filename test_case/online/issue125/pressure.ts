// Independent lower bound for a *single* resident request, never a running
// sum of prompts. Keep native, serialized and trustworthy provider evidence.
import assert from "node:assert/strict";
import { getEncoding } from "js-tiktoken";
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
  calls: { q: Row; r: Row }[],
  live: boolean,
  events: Row[],
  get: (ref: Row) => Row,
) {
  const requests = calls.map(({ q, r }) => ({
    id: q.call.id,
    role: q.role,
    step: q.step,
    sequence: q.sequence,
    tier: q.budget.generation_policy.tier,
    ...pressure(
      q.budget,
      q.preflight,
      q.body,
      live ? r.observation.counts.prompt : null,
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
