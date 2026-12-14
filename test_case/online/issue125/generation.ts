import assert from "node:assert/strict";
import {
  rawUsage,
  type ProviderUsage,
} from "../../../src/pi_secretary/src/provider-usage.ts";
import { model, roles, readMatrix, type Window } from "./plan.ts";

type Row = Record<string, any>;

// Compare final HTTP bytes with the independently frozen role policy.
// The catalog window is larger than this deployment, so none of the selected
// tiers can require a Pi or half-window clamp in this exercise.
export function generation(
  role: string,
  body: Row,
  budget: Row,
  window?: Window,
) {
  const selected = window === undefined ? null : readMatrix(window);
  const capacity = selected?.window ?? 100000,
    safety = selected?.safety ?? 5000;
  assert(Object.hasOwn(roles, role));
  const expected = (selected?.roles ?? roles)[role as keyof typeof roles],
    p = budget.generation_policy;
  assert.equal(budget.role, role);
  assert.equal(budget.catalog_context_window, model.contextWindow);
  assert.equal(budget.catalog_max_output_tokens, model.maxTokens);
  assert.equal(budget.effective_context_window, capacity);
  assert(p && ["initial", "retry"].includes(p.tier), "NO_GENERATION_POLICY");
  const requested = p.tier === "retry" ? expected.retry : expected.initial;
  assert(requested, "INVALID_TIER");
  const business = selected ? p.business_output_limit_tokens : null;
  assert(
    business === null ||
      (Number.isSafeInteger(business) && business > 0 && business < requested),
    "INVALID_BUSINESS_LIMIT",
  );
  const output = business ?? requested;
  assert.deepEqual(p, {
    version: 1,
    tier: p.tier,
    initial_request_output_tokens: expected.initial,
    retry_request_output_tokens: expected.retry,
    deployment_context_window: capacity,
    input_limit_tokens: selected?.window ?? null,
    role_output_limit_tokens: expected.limit,
    business_output_limit_tokens: business,
    requested_reasoning: expected.reasoning,
    adapter_reasoning: expected.reasoning,
    reasoning_fallback: null,
    reasoning_token_limit: "unsupported",
    reduction_reasons: business === null ? [] : ["business_limit"],
    ...(role === "main" ? { memory_layout_version: 2 } : {}),
  });
  assert.match(budget.policy_id, /^[a-f0-9]{64}$/);
  assert.equal(budget.requested_output_tokens, requested);
  assert.equal(budget.effective_output_tokens, output);
  const reserve = body.tools?.length ? 4096 : 0;
  assert.equal(budget.safety_margin_tokens, safety);
  assert.equal(budget.tool_reserve_tokens, reserve);
  assert.equal(
    budget.usable_input_tokens,
    capacity - safety - reserve - output,
  );
  assert(
    Number.isSafeInteger(budget.estimated_tokens) &&
      budget.estimated_tokens > 0 &&
      budget.estimated_tokens <= budget.usable_input_tokens,
    "WIRE_INPUT_OVERFLOW",
  );
  assert.equal(
    budget.occupancy,
    budget.estimated_tokens / budget.usable_input_tokens,
  );
  if (selected) {
    assert.equal(budget.deployment_limit_verified, true);
    const main = body.messages.find(
      (m: Row) =>
        ["system", "developer"].includes(m.role) &&
        typeof m.content === "string" &&
        m.content.includes("sole main session"),
    );
    const rendered = main
      ? [
          ...main.content.matchAll(
            /<(?:derived-world-profile|world-recall-data)>[\s\S]*?<\/(?:derived-world-profile|world-recall-data)>/g,
          ),
        ].reduce((n, m) => n + Buffer.byteLength(m[0]), 0)
      : 0;
    assert.equal(
      budget.world_reserve_tokens,
      role === "main" && main ? Math.max(0, selected.world - rendered) : 0,
      "WORLD_RESERVE",
    );
  }
  assert.equal(body.model, model.id);
  assert.equal(body.stream, true);
  assert.equal(body.stream_options?.include_usage, true);
  assert.equal(body.max_tokens, output);
  const off = expected.reasoning === "off";
  assert.deepEqual(body.thinking, { type: off ? "disabled" : "enabled" });
  assert.equal(body.reasoning_effort, off ? undefined : "low");
  for (const field of [
    "budget_tokens",
    "max_output_tokens",
    "max_completion_tokens",
    "reasoning",
    "thinking_budget",
    "thinking_budget_tokens",
    "thinking_token_budget",
  ])
    assert(!Object.hasOwn(body, field), "CONFLICTING_WIRE_FIELD");
  if (role === "main" || role === "task")
    assert(
      body.tools?.length &&
        body.tools.every(
          (t: Row) =>
            t.type === "function" &&
            t.function?.name &&
            t.function?.parameters?.type === "object",
        ),
      "BAD_TOOL_SHAPE",
    );
  const pending = new Set<string>();
  for (const m of body.messages) {
    if (m.role === "tool") {
      assert(m.tool_call_id && pending.delete(m.tool_call_id), "UNBOUND_TOOL");
      continue;
    }
    assert.equal(pending.size, 0, "MISSING_TOOL_RESULT");
    if (m.tool_calls?.length) {
      assert.equal(m.role, "assistant");
      assert.equal(
        typeof m.reasoning_content,
        "string",
        "MISSING_REASONING_CONTENT",
      );
      for (const tool of m.tool_calls) {
        assert(tool.id && !pending.has(tool.id), "DUPLICATE_TOOL_ID");
        pending.add(tool.id);
      }
    }
  }
  assert.equal(pending.size, 0, "MISSING_TOOL_RESULT");
  return {
    output_field: "max_tokens",
    output_tokens: output,
    thinking_type: body.thinking.type,
    reasoning_effort: body.reasoning_effort ?? null,
  };
}

// A complete private stream can arrive after Core's best-effort observation.
// Keep that separate. Reconcile repeated observations field by field.
export function observation(wire: string, off = false) {
  let counts: ProviderUsage | undefined;
  let reasoningBytes = 0;
  for (const line of wire.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const raw = line.slice(5).trim();
    if (raw === "[DONE]") break;
    const frame = JSON.parse(raw);
    for (const { delta } of frame.choices) {
      const reasoning =
        delta?.reasoning_content || delta?.reasoning || delta?.reasoning_text;
      if (reasoning) reasoningBytes += Buffer.byteLength(reasoning);
    }
    const usage = frame.usage;
    if (usage == null) continue;
    if (off)
      for (const value of [
        usage.completion_tokens_details?.reasoning_tokens,
        usage.output_tokens_details?.reasoning_tokens,
        usage.opencode?.tokens?.reasoning,
      ])
        if (value != null) assert.equal(value, 0, "UNEXPECTED_REASONING_USAGE");
    if (usage.opencode?.billing_source != null)
      assert(
        ["go", "balance"].includes(usage.opencode.billing_source),
        "UNEXPECTED_BILLING_ROUTE",
      );
    const seen = rawUsage(usage);
    if (!counts) counts = seen;
    else
      for (const key of Object.keys(seen) as (keyof ProviderUsage)[])
        if (counts[key] !== seen[key]) counts[key] = null;
  }
  if (off) assert.equal(reasoningBytes, 0, "UNEXPECTED_REASONING_CONTENT");
  return {
    counts: counts ?? {
      prompt: null,
      cached: null,
      output: null,
      reasoning: null,
    },
    reasoningBytes,
  };
}
