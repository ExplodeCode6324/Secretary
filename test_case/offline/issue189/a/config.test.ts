import test from "node:test";
import assert from "node:assert/strict";
import { normalizeContext, Type } from "@earendil-works/pi-ai";
import { getModel } from "@earendil-works/pi-ai/compat";
import {
  assertFinalPayload,
  assertRequestBudget,
  budgetConfig,
  requestBudget,
  summaryOutputBudget,
  transcriptFingerprint,
  type BudgetRole,
} from "../../../../src/pi_secretary/src/budget.ts";
import {
  fixtureModel,
  replyStream,
} from "../../../../src/pi_secretary/src/model.ts";
import { extractionFits } from "../../../../src/pi_secretary/src/maintenance-repair.ts";
import {
  EXTRACTION_SYSTEM,
  extractionRequest,
} from "../../../../src/pi_secretary/src/memory-extraction.ts";
import { id } from "../../../../src/pi_secretary/src/store.ts";
import { withApp } from "../../issue147/helpers/regression-harness.ts";
import { model, setEnv, context, calibration } from "./helpers.ts";

const roles: BudgetRole[] = [
  "main",
  "task",
  "summary",
  "extraction",
  "alignment",
];
const tools = [
  { name: "read", description: "test", parameters: Type.Object({}) },
];
const withTool = normalizeContext({
  messages: context.messages,
  tools,
}).messages;

test("product defaults, inherited ceilings by suffix, independent requests and retry tiers", (t) => {
  setEnv(t, {});
  assert.deepEqual(
    roles.map((r) => budgetConfig(r).outputTokens),
    [4096, 4096, 16384, 4096, 16384],
  );
  process.env.SECRETARY_MAIN_OUTPUT_TOKENS = "20000";
  assert.equal(requestBudget(model, []).effective_output_tokens, 4096);
  Object.assign(process.env, {
    SECRETARY_MAIN_CONTEXT_WINDOW: "100000",
    SECRETARY_MAIN_INPUT_TOKENS: "86000",
    SECRETARY_SUMMARY_INPUT_TOKENS: "83000",
    SECRETARY_MAIN_REQUEST_OUTPUT_TOKENS: "3300",
    SECRETARY_SUMMARY_REQUEST_OUTPUT_TOKENS: "4096",
    SECRETARY_SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS: "12000",
  });
  assert.deepEqual(
    roles.map((r) => budgetConfig(r).inputLimit),
    [86000, null, 83000, 86000, 83000],
  );
  assert.deepEqual(
    roles.map((r) => budgetConfig(r).outputLimit),
    [20000, null, 20000, 20000, 20000],
  );
  assert.deepEqual(
    roles.map((r) => budgetConfig(r).contextLimit),
    [100000, null, 100000, 100000, 100000],
  );
  assert.deepEqual(
    roles.map((r) => budgetConfig(r).outputTokens),
    [3300, 4096, 4096, 4096, 16384],
  );
  Object.assign(process.env, calibration);
  for (const retired of [
    "SECRETARY_MAX_OUTPUT_TOKENS",
    "SECRETARY_COMPACTION_OUTPUT_TOKENS",
    "SECRETARY_COMPACTION_RETRY_OUTPUT_TOKENS",
  ]) {
    process.env[retired] = "4096";
    assert.throws(() => requestBudget(model, []), /BUDGET_CONFIG_RETIRED/);
    delete process.env[retired];
  }
  for (const [index, role] of roles.entries()) {
    const b = requestBudget(model, [], { role }),
      p = b.generation_policy!;
    assert.equal(
      b.requested_output_tokens,
      [8192, 6144, 8192, 4096, 4096][index],
    );
    assert.equal(b.effective_output_tokens, b.requested_output_tokens);
    assert.equal(
      p.retry_request_output_tokens,
      [null, null, 16384, null, 8192][index],
    );
    assert.equal(p.memory_layout_version, role === "main" ? 2 : undefined);
    assert.equal(p.requested_reasoning, role === "alignment" ? "off" : "low");
    assert.equal(p.adapter_reasoning, p.requested_reasoning);
    assert.equal(p.reasoning_token_limit, "unsupported");
    assert.equal(p.reasoning_fallback, null);
    if (p.retry_request_output_tokens) {
      const retry = requestBudget(model, [], { role, tier: "retry" });
      assert.equal(
        retry.effective_output_tokens,
        p.retry_request_output_tokens,
      );
      assert.equal(
        summaryOutputBudget(model, 2, role),
        retry.effective_output_tokens,
      );
      assert.notEqual(retry.policy_id, b.policy_id);
    } else
      assert.throws(
        () => requestBudget(model, [], { role, tier: "retry" }),
        /CONFIG_INVALID/,
      );
  }
});

test("M1 defaults; tools, safety, input and single-token preflight boundary", (t) => {
  setEnv(t, calibration);
  for (const [role, expected, usable] of [
    ["main", 8192, 82712],
    ["task", 6144, 84760],
  ] as const) {
    const b = assertRequestBudget(model, withTool, { role });
    assert.equal(b.effective_output_tokens, expected);
    assert.equal(b.usable_input_tokens, usable);
    assert.equal(b.tool_reserve_tokens, 4096);
    assert.equal(
      requestBudget(model, withTool, { role, tools: [] }).usable_input_tokens,
      usable + 4096,
    );
    assert.deepEqual(
      b,
      requestBudget(model, withTool, { role, maxTokens: expected }),
    );
    const empty = [{ role: "user" as const, content: "", timestamp: 1 }];
    const n = requestBudget(model, empty, { role });
    empty[0].content = "x".repeat(n.usable_input_tokens - n.estimated_tokens);
    assert.equal(assertRequestBudget(model, empty, { role }).occupancy, 1);
    empty[0].content += "x";
    assert.throws(
      () => assertRequestBudget(model, empty, { role }),
      /CAPACITY_BLOCKED/,
    );
  }
});

test("record effective reductions; Pi cannot inflate Responses or hide malformed config", (t) => {
  setEnv(t, {
    SECRETARY_SUMMARY_CONTEXT_WINDOW: "50000",
    SECRETARY_SUMMARY_REQUEST_OUTPUT_TOKENS: "35000",
    SECRETARY_SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS: "41000",
    SECRETARY_SUMMARY_OUTPUT_TOKENS: "31000",
  });
  const small = { ...model, maxTokens: 28000 };
  const b = requestBudget(small, [], { role: "summary", maxTokens: 20000 });
  assert.deepEqual(b.generation_policy?.reduction_reasons, [
    "role_limit",
    "model_limit",
    "half_window",
    "business_limit",
  ]);
  assert.equal(b.requested_output_tokens, 35000);
  assert.equal(b.effective_output_tokens, 20000);
  assert.equal(summaryOutputBudget(small, 1), 23750);
  const tiny = { ...model, contextWindow: 5120 };
  assert.deepEqual(
    requestBudget(tiny, []).generation_policy?.reduction_reasons,
    ["pi_context"],
  );
  assert.throws(
    () =>
      requestBudget({ ...model, api: "openai-responses" }, [], {
        maxTokens: 15,
      }),
    /OUTPUT_LIMIT/,
  );
  for (const [key, v] of [
    ["MAIN_REQUEST_OUTPUT_TOKENS", "0"],
    ["MAIN_REQUEST_OUTPUT_TOKENS", ""],
    ["MAIN_REQUEST_OUTPUT_TOKENS", "9007199254740992"],
    ["TASK_RETRY_REQUEST_OUTPUT_TOKENS", "2"],
    ["CONTEXT_SAFETY_RATIO", "1"],
    ["TASK_REQUEST_OUTPUT_TOKENS", "1.5"],
    ["ALIGNMENT_RETRY_REQUEST_OUTPUT_TOKENS", "100"],
    ["SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS", "30000"],
    ["EXTRACTION_THINKING_BUDGET", "512"],
    ["ALIGNMENT_REASONING", "auto"],
  ]) {
    const name = "SECRETARY_" + key,
      old = process.env[name];
    process.env[name] = v;
    const role = roles.find((r) => key.startsWith(r.toUpperCase())) ?? "main";
    assert.throws(() => requestBudget(model, [], { role }), /BUDGET_/, key);
    if (old === undefined) delete process.env[name];
    else process.env[name] = old;
  }
  delete process.env.SECRETARY_SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS;
  assert.throws(() => budgetConfig("summary"), /BUDGET_CONFIG/);
});

test("reasoning capability, fallback and configuration-sensitive prefix calibration", (t) => {
  setEnv(t, {});
  const original = getModel("opencode-go", "deepseek-v4.1-flash");
  const fallback = requestBudget(original, [], {
    role: "alignment",
  }).generation_policy!;
  assert.deepEqual(
    [
      fallback.requested_reasoning,
      fallback.adapter_reasoning,
      fallback.reasoning_fallback,
    ],
    ["off", "low", "off_unsupported"],
  );
  assert.equal(
    requestBudget(fixtureModel, []).generation_policy?.adapter_reasoning,
    null,
  );
  process.env.SECRETARY_ALIGNMENT_REASONING = "off";
  assert.throws(
    () => requestBudget(original, [], { role: "alignment" }),
    /UNSUPPORTED/,
  );
  process.env.SECRETARY_MAIN_REASONING = "low";
  assert.throws(() => requestBudget(fixtureModel, []), /UNSUPPORTED/);
  for (const low of [null, "high"] as const)
    assert.throws(
      () =>
        requestBudget(
          { ...model, thinkingLevelMap: { ...model.thinkingLevelMap, low } },
          [],
        ),
      /UNSUPPORTED/,
    );
  const b = requestBudget(model, context.messages);
  const baseline = {
    callID: id(),
    promptTokens: 20,
    transcript: transcriptFingerprint(model, context.messages, b),
    fingerprint: { configuration: "", messages: [] },
  };
  assert.equal(
    requestBudget(model, context.messages, { baseline }).count_source,
    "usage_derived_estimate",
  );
  for (const changed of [
    requestBudget(
      { ...model, baseUrl: "http://127.0.0.1/changed" },
      context.messages,
      { baseline },
    ),
    requestBudget(original, context.messages, { baseline }),
    requestBudget(model, context.messages, { baseline, role: "task" }),
    requestBudget(model, context.messages, { baseline, maxTokens: 2030 }),
  ]) {
    assert.notEqual(changed.policy_id, b.policy_id);
    assert.equal(changed.count_source, "conservative_fallback");
  }
  process.env.SECRETARY_MAIN_REASONING = "off";
  assert.equal(
    requestBudget(model, context.messages, { baseline }).count_source,
    "conservative_fallback",
  );
  const wire = {
    model: model.id,
    max_tokens: 4096,
    thinking: { type: "enabled" },
    reasoning_effort: "low",
    messages: [{ role: "user", content: "x".repeat(1000000) }],
  };
  assert.throws(() => assertFinalPayload(model, wire, b), /CAPACITY_BLOCKED/);
});

test("extraction packing boundary and Agent send both honor the independent request", async (t) => {
  setEnv(t, {
    SECRETARY_EXTRACTION_CONTEXT_WINDOW: "16000",
    SECRETARY_EXTRACTION_REQUEST_OUTPUT_TOKENS: "7200",
  });
  const source = "x".repeat(7500);
  assert.equal(extractionFits(model, EXTRACTION_SYSTEM, source, []), false);
  process.env.SECRETARY_EXTRACTION_REQUEST_OUTPUT_TOKENS = "2400";
  assert.equal(extractionFits(model, EXTRACTION_SYSTEM, source, []), true);
  let sent: number | undefined;
  await withApp(
    "a189-extraction-",
    (m, _c, o) => {
      sent = o?.maxTokens;
      return replyStream([{ type: "text", text: '{"quotes":[]}' }], m);
    },
    async ({ app }) => {
      assert.deepEqual(
        await extractionRequest({
          store: app.store,
          model,
          stream: app.host.stream,
          sessionID: app.host.sessionID,
          loopID: id(),
          consciousnessRevision: 1,
          source,
          existing: [],
        }),
        [],
      );
      assert.equal(sent, 2400);
    },
    { model },
  );
});
