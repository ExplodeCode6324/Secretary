import test from "node:test";
import assert from "node:assert/strict";
import {
  observeUsage,
  requestFingerprint,
  prefixLength,
} from "../../../src/pi_secretary/src/request-fingerprint.ts";
import {
  requestBudget,
  assertFinalPayload,
  requestTokens,
} from "../../../src/pi_secretary/src/budget.ts";
import { fixtureModel } from "../../../src/pi_secretary/src/model.ts";
const messages = [
  { role: "user" as const, content: "hello 中文", timestamp: 0 },
];
const body = {
  model: fixtureModel.id,
  messages: [{ role: "user", content: "hello 中文" }],
  max_tokens: 4096,
};
test("usage includes cached input and rejects missing, zero, malformed and interrupted observations", () => {
  const usage = {
    input: 100,
    cacheRead: 700,
    cacheWrite: 200,
    output: 50,
    totalTokens: 1050,
  };
  assert.equal(observeUsage(usage).prompt_tokens, 1000);
  for (const bad of [
    undefined,
    {},
    { ...usage, totalTokens: 50 },
    { ...usage, input: -1 },
    { ...usage, input: NaN },
    { ...usage, cacheRead: Infinity },
    { input: 0, cacheRead: 0, cacheWrite: 0, output: 0, totalTokens: 0 },
  ])
    assert.equal(observeUsage(bad).status, "unknown");
  assert.equal(
    observeUsage(usage, false).fallback_reason,
    "RESPONSE_INCOMPLETE",
  );
});
test("final prefix baseline only survives append-only and identical model/configuration", () => {
  const budget = requestBudget(fixtureModel, messages);
  const fingerprint = requestFingerprint(fixtureModel, body, budget.policy_id);
  const baseline = { fingerprint, promptTokens: 1000, callID: "old" };
  const current = {
    ...body,
    messages: [...body.messages, { role: "assistant", content: "reply" }],
  };
  assert.equal(
    prefixLength(
      fingerprint,
      requestFingerprint(fixtureModel, current, budget.policy_id),
    ),
    1,
  );
  assertFinalPayload(fixtureModel, current, budget, undefined, baseline);
  assert.equal(budget.count_source, "usage_derived_estimate");
  assert(budget.estimated_tokens > 1000);
  for (const changed of [
    { ...body, messages: [] },
    { ...body, messages: [{ role: "user", content: "changed" }] },
    { ...body, tools: [] },
  ]) {
    assertFinalPayload(fixtureModel, changed, budget, undefined, baseline);
    assert.equal(budget.count_source, "conservative_fallback");
    assert.equal(
      budget.fallback_reason,
      "REQUEST_PREFIX_OR_CONFIGURATION_CHANGED",
    );
  }
  assert.equal(
    prefixLength(
      fingerprint,
      requestFingerprint(
        { ...fixtureModel, compat: { supportsDeveloperRole: false } },
        body,
        budget.policy_id,
      ),
    ),
    null,
  );
});
test("roles report catalog separately from effective limits and preserve reserves", () => {
  const key = "SECRETARY_EXTRACTION_CONTEXT_WINDOW";
  const prior = process.env[key];
  process.env[key] = "20000";
  try {
    const budget = requestBudget(fixtureModel, messages, {
      role: "extraction",
    });
    assert.equal(budget.catalog_context_window, fixtureModel.contextWindow);
    assert.equal(budget.effective_context_window, 20000);
    assert.equal(budget.role, "extraction");
    assert.equal(
      budget.usable_input_tokens +
        budget.effective_output_tokens +
        budget.safety_margin_tokens +
        budget.tool_reserve_tokens,
      20000,
    );
  } finally {
    if (prior === undefined) delete process.env[key];
    else process.env[key] = prior;
  }
});
test("estimator preserves byte fallback for rare Unicode and explicitly counts JSON overhead", () => {
  assert(requestTokens("𠮷😀\\u0000".repeat(100)) >= 800);
  assert(
    requestTokens({ code: "const answer = 42;".repeat(100) }) >
      requestTokens(""),
  );
  assert(
    requestTokens("中文容量测试。 ".repeat(1000)) <
      Buffer.byteLength(JSON.stringify("中文容量测试。 ".repeat(1000))) + 256,
  );
});

test("maintenance role overrides inherit Main deployment limits when not independently configured", () => {
  const key = "SECRETARY_MAIN_CONTEXT_WINDOW",
    prior = process.env[key];
  process.env[key] = "20000";
  try {
    for (const role of ["summary", "extraction", "alignment"] as const)
      assert.equal(
        requestBudget(fixtureModel, messages, { role })
          .effective_context_window,
        20000,
      );
  } finally {
    if (prior === undefined) delete process.env[key];
    else process.env[key] = prior;
  }
});
test("raw provider prompt count catches SDK-clamped malformed cache usage", () => {
  assert.equal(
    observeUsage(
      { input: 0, cacheRead: 100, cacheWrite: 0, output: 20, totalTokens: 120 },
      true,
      80,
    ).fallback_reason,
    "USAGE_MALFORMED",
  );
});

test("pinned tokenizer envelope covers independent Python tokenizer corpus", async () => {
  const fs = await import("node:fs");
  const corpus = JSON.parse(
    fs.readFileSync(
      new URL("./fixtures/tokenizer-corpus.json", import.meta.url),
      "utf8",
    ),
  );
  for (const row of corpus.rows) {
    const estimate = requestTokens(row.text);
    for (const [encoding, count] of Object.entries(row.tokens))
      assert(estimate >= Number(count), `${row.name}: ${encoding}`);
  }
});
