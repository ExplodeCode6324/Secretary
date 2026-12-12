import { createRequire } from "node:module";
import {
  requestFingerprint,
  prefixLength,
  fingerprintHash,
  type RequestFingerprint,
  type RequestBaseline,
} from "./request-fingerprint.ts";
import { visionEstimate, assertImages, imageLeaves } from "./vision.ts";
import { createHash } from "node:crypto";
import type { Api, Model, Tool } from "@earendil-works/pi-ai";
import {
  getCurrentTools,
  getToolStateChanges,
  toToolDeclaration,
} from "@earendil-works/pi-ai/utils/transcript";
import { clampMaxTokensToContext } from "@earendil-works/pi-ai/api/simple-options";
import type { AgentMessage } from "./model.ts";

export type BudgetRole =
  "main" | "task" | "summary" | "extraction" | "alignment";
export const BUDGET_POLICY = "request-local-tokenizer-v2";
function integer(
  name: string,
  fallback: number | null,
  minimum = 1,
): number | null {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!raw.trim() || !Number.isSafeInteger(value) || value < minimum)
    throw Error(`BUDGET_CONFIG_INVALID: ${name}`);
  return value;
}
function ratio(name: string, fallback: number): number {
  const raw = process.env[name];
  const value = raw === undefined ? fallback : Number(raw);
  if (raw?.trim() === "" || !Number.isFinite(value) || value <= 0 || value >= 1)
    throw Error(`BUDGET_CONFIG_INVALID: ${name}`);
  return value;
}
export function budgetConfig(role: BudgetRole = "main") {
  const prefix = `SECRETARY_${role.toUpperCase()}`;
  const inherited = ["summary", "extraction"].includes(role);
  const limit = (suffix: string) =>
    integer(
      `${prefix}_${suffix}`,
      role === "alignment"
        ? integer(
            `SECRETARY_SUMMARY_${suffix}`,
            integer(`SECRETARY_MAIN_${suffix}`, null),
          )
        : inherited
          ? integer(`SECRETARY_MAIN_${suffix}`, null)
          : null,
    );
  const config = {
    policy: BUDGET_POLICY,
    estimatorProfile:
      "js-tiktoken-1.0.21:cl100k_base+o200k_base:message-parts:chunk512-max*1.25+256:word256-byte-fallback",
    contextLimit: limit("CONTEXT_WINDOW"),
    inputLimit: limit("INPUT_TOKENS"),
    outputLimit: limit("OUTPUT_TOKENS"),
    outputTokens: integer("SECRETARY_MAX_OUTPUT_TOKENS", 4096)!,
    summaryOutputTokens: integer("SECRETARY_COMPACTION_OUTPUT_TOKENS", 16384)!,
    summaryRetryTokens: integer(
      "SECRETARY_COMPACTION_RETRY_OUTPUT_TOKENS",
      32768,
    )!,
    toolReserve: integer("SECRETARY_TOOL_GROWTH_RESERVE", 4096, 0)!,
    safetyTokens: integer("SECRETARY_CONTEXT_SAFETY_TOKENS", null, 0),
    safetyRatio: ratio("SECRETARY_CONTEXT_SAFETY_RATIO", 0.05),
    target: ratio("SECRETARY_COMPACTION_TARGET", 0.3),
    normal: ratio("SECRETARY_COMPACTION_THRESHOLD", 0.6),
    forced: ratio("SECRETARY_COMPACTION_FORCED_THRESHOLD", 0.8),
  };
  if (!(
    config.target >= 0.25 &&
    config.target <= 0.35 &&
    config.target < config.normal &&
    config.normal < config.forced
  ))
    throw Error(
      "BUDGET_CONFIG_INVALID: require 0.25 <= target <= 0.35 < normal < forced < 1",
    );
  if (config.summaryRetryTokens < config.summaryOutputTokens)
    throw Error("BUDGET_CONFIG_INVALID: summary retry is below initial output");
  return config;
}
function validCapacity(value: number, name: string) {
  if (!Number.isSafeInteger(value) || value <= 0)
    throw Error(`BUDGET_CONFIG_INVALID: ${name}`);
  return value;
}
export function effectiveTools(
  messages: AgentMessage[],
  tools?: Tool[],
): Tool[] {
  return tools === undefined
    ? getCurrentTools(messages as Parameters<typeof getCurrentTools>[0])
    : tools.map(toToolDeclaration);
}
// Local, pinned tokenizer envelopes; no per-request counting service. This is
// calibrated fallback, not a claim that a compatible provider uses these vocabularies.
const requireTokenizer = createRequire(import.meta.url);
let encoders: import("js-tiktoken").Tiktoken[] | undefined;
const countCache = new Map<string, number>();
const segmentCounts = new Map<string, number>();
const chunkCounts = new Map<string, number>();
// Cache only hashes/counts, never message text. Separating stable message bodies
// keeps crop/window candidate loops from tokenizing the whole transcript again.
function tokenSegments(value: unknown): {
  parts: string[];
  separators: number;
} {
  if (Array.isArray(value))
    return {
      parts: ["[]", ...value.map((v) => JSON.stringify(v) ?? "null")],
      separators: value.length * 2,
    };
  if (value && typeof value === "object") {
    const shell = { ...value } as Record<string, unknown>;
    const parts: string[] = [];
    let separators = 0;
    for (const key of ["messages", "input"])
      if (Array.isArray(shell[key])) {
        const messages = shell[key] as unknown[];
        parts.push(...messages.map((v) => JSON.stringify(v) ?? "null"));
        separators += messages.length * 2;
        shell[key] = [];
      }
    return { parts: [JSON.stringify(shell), ...parts], separators };
  }
  return { parts: [JSON.stringify(value)], separators: 0 };
}
export function requestTokens(value: unknown): number {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) throw Error("CAPACITY_UNCOUNTABLE_REQUEST");
  // Bound tokenizer work for adversarial unbroken runs; retain the byte ceiling.
  // Scan maximal runs once; a bounded-repeat search retries at every position
  // and itself becomes quadratic on many nearly-long Unicode runs.
  for (const run of serialized.matchAll(/[\p{L}\p{N}\p{M}]+/gu))
    if (run[0].length >= 256)
      return Buffer.byteLength(serialized, "utf8") + 256;
  const key = createHash("sha256").update(serialized).digest("hex");
  const cached = countCache.get(key);
  if (cached !== undefined) return cached;
  if (!encoders) {
    const { getEncoding } = requireTokenizer(
      "js-tiktoken",
    ) as typeof import("js-tiktoken");
    encoders = [getEncoding("cl100k_base"), getEncoding("o200k_base")];
  }
  const segmented = tokenSegments(value);
  let tokens = segmented.separators;
  for (const part of segmented.parts) {
    const segmentKey = createHash("sha256").update(part).digest("hex");
    let count = segmentCounts.get(segmentKey);
    if (count === undefined) {
      count = 0;
      const characters = Array.from(part);
      for (let i = 0; i < characters.length; i += 512) {
        const chunk = characters.slice(i, i + 512).join("");
        const chunkKey = createHash("sha256").update(chunk).digest("hex");
        let chunkCount = chunkCounts.get(chunkKey);
        if (chunkCount === undefined)
          chunkCount = Math.max(
            ...encoders.map((e) => e.encode(chunk, [], []).length),
          );
        chunkCounts.delete(chunkKey);
        if (chunkCounts.size >= 4096)
          chunkCounts.delete(chunkCounts.keys().next().value!);
        chunkCounts.set(chunkKey, chunkCount);
        count += chunkCount;
      }
    }
    segmentCounts.delete(segmentKey);
    if (segmentCounts.size >= 4096)
      segmentCounts.delete(segmentCounts.keys().next().value!);
    segmentCounts.set(segmentKey, count);
    tokens += count;
  }
  const count = Math.ceil(tokens * 1.25) + 256;
  if (countCache.size >= 128)
    countCache.delete(countCache.keys().next().value!);
  countCache.set(key, count);
  return count;
}
function hasCalibratedProfile(model: Model<Api>) {
  return (
    ["deepseek", "openai"].includes(model.provider) &&
    ["openai-completions", "openai-responses"].includes(model.api)
  );
}
function countRequest(model: Model<Api>, value: unknown) {
  return hasCalibratedProfile(model)
    ? requestTokens(value)
    : Buffer.byteLength(JSON.stringify(value), "utf8") + 256;
}
export type RequestBudget = {
  count_method: "utf8_bytes_upper_estimate_v1" | "local_tokenizer_envelope_v2";
  role?: BudgetRole;
  catalog_context_window?: number;
  catalog_max_output_tokens?: number;
  world_reserve_tokens?: number;
  count_source?:
    "observed_usage" | "usage_derived_estimate" | "conservative_fallback";
  fallback_reason?: string | null;
  baseline_call_id?: string;
  observed_prompt_tokens?: number;
  vision_profile_id?: string;
  policy_id: string;
  estimated_tokens: number;
  effective_context_window: number;
  usable_input_tokens: number;
  requested_output_tokens: number;
  effective_output_tokens: number;
  tool_reserve_tokens: number;
  safety_margin_tokens: number;
  occupancy: number;
  deployment_limit_verified: boolean;
};
export type BudgetOptions = {
  role?: BudgetRole;
  maxTokens?: number;
  tools?: Tool[];
  baseline?: RequestBaseline;
};
export function requestBudget(
  model: Model<Api>,
  messages: AgentMessage[],
  options: BudgetOptions = {},
): RequestBudget {
  const config = budgetConfig(options.role);
  const capacity = Math.min(
    validCapacity(model.contextWindow, "model.contextWindow"),
    config.contextLimit ?? Infinity,
  );
  const requested = validCapacity(
    options.maxTokens ?? config.outputTokens,
    "maxTokens",
  );
  const maximum = Math.min(
    validCapacity(model.maxTokens, "model.maxTokens"),
    config.outputLimit ?? Infinity,
  );
  // Mirror a tool-state update, rather than prepend a second copy of schemas
  // already declared in the transcript. A projected checkpoint may have no
  // declarations yet; in that case this adds precisely the missing tools.
  const changes =
    options.tools === undefined
      ? undefined
      : getToolStateChanges(
          getCurrentTools(messages as Parameters<typeof getCurrentTools>[0]),
          options.tools.map(toToolDeclaration),
        );
  // Reserve the complete resident World caps even when the current view is empty.
  const mainSystem = messages
    .filter((m) => m.role === "system")
    .map((m) =>
      typeof m.content === "string" ? m.content : JSON.stringify(m.content),
    )
    .find((s) => s.includes("sole main session"));
  const renderedWorld = mainSystem
    ? [
        ...mainSystem.matchAll(
          /<(?:derived-world-profile|world-recall-data)>[\s\S]*?<\/(?:derived-world-profile|world-recall-data)>/g,
        ),
      ].reduce((n, m) => n + Buffer.byteLength(m[0]), 0)
    : 0;
  const worldReserve =
    options.role !== "task" && mainSystem
      ? Math.max(0, 6144 - renderedWorld)
      : 0;
  const context = {
    messages:
      changes && (changes.toolsAdded.length || changes.toolsRemoved.length)
        ? [
            ...messages,
            { role: "system" as const, content: "", timestamp: 0, ...changes },
          ]
        : messages,
  };
  for (const message of context.messages) {
    if (
      "content" in message &&
      Array.isArray(message.content) &&
      message.content.some(
        (part) =>
          !["text", "thinking", "toolCall", "image"].includes(part.type),
      )
    )
      throw Error(
        "CAPACITY_UNCOUNTABLE_NON_TEXT: configured estimator only supports text and tool JSON",
      );
  }
  const vision = visionEstimate(model, { model: model.id, ...context });
  let output = clampMaxTokensToContext(
    model,
    (vision.profile ? (vision.value as typeof context) : context) as Parameters<
      typeof clampMaxTokensToContext
    >[1],
    Math.min(requested, maximum),
  );
  if (model.api === "openai-responses") {
    output = Math.max(16, output);
    if (output > maximum)
      throw Error(
        "CAPACITY_OUTPUT_LIMIT: Responses requires at least 16 output tokens",
      );
    if (
      (model.compat as { supportsMaxOutputTokens?: boolean } | undefined)
        ?.supportsMaxOutputTokens === false
    )
      throw Error("CAPACITY_OUTPUT_LIMIT: adapter disables output ceiling");
  }
  const safety =
    config.safetyTokens ??
    Math.max(2048, Math.ceil(capacity * config.safetyRatio));
  const reserve = effectiveTools(messages, options.tools).length
    ? config.toolReserve
    : 0;
  const usable = Math.min(
    capacity - output - reserve - safety,
    (config.inputLimit ?? capacity) - reserve - safety,
  );
  const estimated =
    countRequest(model, vision.value) +
    vision.surcharge +
    32 * messages.length +
    worldReserve;
  const result: RequestBudget = {
    count_method: hasCalibratedProfile(model)
      ? "local_tokenizer_envelope_v2"
      : "utf8_bytes_upper_estimate_v1",
    role: options.role ?? "main",
    catalog_context_window: model.contextWindow,
    catalog_max_output_tokens: model.maxTokens,
    world_reserve_tokens: worldReserve,
    count_source: "conservative_fallback",
    fallback_reason: hasCalibratedProfile(model)
      ? "NO_TRUSTED_PREFIX_BASELINE"
      : "UNCALIBRATED_PROVIDER_BYTE_FALLBACK",
    ...(vision.profile
      ? {
          vision_profile_id: createHash("sha256")
            .update(JSON.stringify(vision.profile))
            .digest("hex"),
        }
      : {}),
    policy_id: createHash("sha256")
      .update(
        JSON.stringify({
          config,
          ...(vision.profile
            ? {
                vision_policy: "attachment-vision-v1",
                vision_profile: vision.profile,
              }
            : {}),
          provider: model.provider,
          api: model.api,
          baseUrl: model.baseUrl,
          model: model.id,
          contextWindow: model.contextWindow,
          maxTokens: model.maxTokens,
          compat: model.compat,
        }),
      )
      .digest("hex"),
    estimated_tokens: estimated,
    effective_context_window: capacity,
    usable_input_tokens: usable,
    requested_output_tokens: requested,
    effective_output_tokens: output,
    tool_reserve_tokens: reserve,
    safety_margin_tokens: safety,
    occupancy: usable > 0 ? estimated / usable : 1 + estimated,
    deployment_limit_verified: config.contextLimit !== null,
  };
  const previous = options.baseline;
  if (previous?.transcript && !vision.profile) {
    const current = transcriptFingerprint(
      model,
      messages,
      result,
      options.tools,
    );
    const length = prefixLength(previous.transcript, current);
    if (length !== null) {
      const tail = messages.slice(length);
      result.estimated_tokens =
        previous.promptTokens +
        (tail.length ? countRequest(model, tail) + 32 * tail.length : 0) +
        worldReserve;
      result.occupancy =
        usable > 0
          ? result.estimated_tokens / usable
          : 1 + result.estimated_tokens;
      result.count_source = "usage_derived_estimate";
      result.fallback_reason = null;
      result.baseline_call_id = previous.callID;
    } else result.fallback_reason = "REQUEST_PREFIX_OR_CONFIGURATION_CHANGED";
  }
  return result;
}
export function transcriptFingerprint(
  model: Model<Api>,
  messages: AgentMessage[],
  budget: RequestBudget,
  tools?: Tool[],
): RequestFingerprint {
  return {
    configuration: fingerprintHash({
      provider: model.provider,
      api: model.api,
      model: model.id,
      baseUrl: model.baseUrl,
      compat: model.compat,
      policy: budget.policy_id,
      output: budget.effective_output_tokens,
      tools: effectiveTools(messages, tools),
    }),
    messages: messages.map(fingerprintHash),
  };
}
export function assertRequestBudget(
  model: Model<Api>,
  messages: AgentMessage[],
  options: BudgetOptions = {},
) {
  const budget = requestBudget(model, messages, options);
  if (
    budget.usable_input_tokens <= 0 ||
    budget.estimated_tokens > budget.usable_input_tokens
  )
    throw Error(
      `CAPACITY_BLOCKED: input=${budget.estimated_tokens}, usable=${budget.usable_input_tokens}, output=${budget.effective_output_tokens}`,
    );
  return budget;
}
export function summaryOutputBudget(
  model: Model<Api>,
  attempt: 1 | 2,
  role: BudgetRole = "summary",
) {
  const config = budgetConfig(role);
  const capacity = Math.min(
    validCapacity(model.contextWindow, "model.contextWindow"),
    config.contextLimit ?? Infinity,
  );
  const safety =
    config.safetyTokens ??
    Math.max(2048, Math.ceil(capacity * config.safetyRatio));
  const available = Math.floor((capacity - safety) / 2);
  if (available < 1)
    throw Error("CAPACITY_BLOCKED: no summary input/output budget");
  return Math.min(
    attempt === 1 ? config.summaryOutputTokens : config.summaryRetryTokens,
    validCapacity(model.maxTokens, "model.maxTokens"),
    config.outputLimit ?? Infinity,
    available,
  );
}
// Public provider hook runs after adapter transformations and before its HTTP send.
// Bound both the final body and output field. Missing output caps cannot silently pass.
export function assertFinalPayload(
  model: Model<Api>,
  payload: unknown,
  budget: RequestBudget,
  expected?: unknown,
  baseline?: RequestBaseline,
): { inputTokens: number; outputTokens: number } {
  if (model.api !== "openai-completions" && model.api !== "openai-responses")
    throw Error(`CAPACITY_UNSUPPORTED_ADAPTER: ${model.api}`);
  const body = payload as Record<string, unknown>;
  if (!body || typeof body !== "object")
    throw Error("CAPACITY_INVALID_PAYLOAD");
  const fields =
    model.api === "openai-responses"
      ? [body.max_output_tokens]
      : [body.max_tokens, body.max_completion_tokens];
  const values = fields.filter((value) => value !== undefined);
  if (
    values.length !== 1 ||
    typeof values[0] !== "number" ||
    !Number.isSafeInteger(values[0]) ||
    values[0] <= 0
  )
    throw Error("CAPACITY_OUTPUT_LIMIT_MISSING_OR_AMBIGUOUS");
  const output = values[0];
  if (output !== budget.effective_output_tokens)
    throw Error("CAPACITY_OUTPUT_LIMIT_CHANGED_BY_ADAPTER");
  if (body.model !== model.id) throw Error("CAPACITY_PAYLOAD_MODEL_CHANGED");
  if (expected !== undefined) assertImages(expected, body);
  const vision = visionEstimate(model, body);
  if (
    (vision.profile
      ? createHash("sha256")
          .update(JSON.stringify(vision.profile))
          .digest("hex")
      : undefined) !== budget.vision_profile_id
  )
    throw Error("ATTACHMENT_BUDGET_PROFILE_CHANGED");
  if (
    imageLeaves(body).length &&
    Buffer.byteLength(JSON.stringify(body)) > wireLimit()
  )
    throw Error("CAPACITY_BLOCKED: attachment wire limit");
  let input =
    countRequest(model, vision.value) +
    vision.surcharge +
    (budget.world_reserve_tokens ?? 0);
  budget.count_source = "conservative_fallback";
  budget.fallback_reason = "NO_TRUSTED_PREFIX_BASELINE";
  delete budget.baseline_call_id;
  if (baseline) {
    const fingerprint = requestFingerprint(model, body, budget.policy_id);
    const length = prefixLength(baseline.fingerprint, fingerprint);
    if (length !== null && !vision.profile) {
      const messages = (
        model.api === "openai-responses" ? body.input : body.messages
      ) as unknown[];
      const tail = messages.slice(length);
      input =
        baseline.promptTokens +
        (tail.length ? countRequest(model, tail) + 32 * tail.length : 0) +
        (budget.world_reserve_tokens ?? 0);
      budget.count_source = tail.length
        ? "usage_derived_estimate"
        : "observed_usage";
      budget.fallback_reason = null;
      budget.baseline_call_id = baseline.callID;
    } else budget.fallback_reason = "REQUEST_PREFIX_OR_CONFIGURATION_CHANGED";
  }
  budget.estimated_tokens = input;
  budget.occupancy =
    budget.usable_input_tokens > 0
      ? input / budget.usable_input_tokens
      : 1 + input;
  if (input > budget.usable_input_tokens)
    throw Error(
      `CAPACITY_BLOCKED: final payload=${input}, usable=${budget.usable_input_tokens}`,
    );
  return { inputTokens: input, outputTokens: output };
}

function wireLimit() {
  const raw = process.env.SECRETARY_ATTACHMENT_WIRE_BYTES;
  const n = raw === undefined ? 24 * 1024 ** 2 : Number(raw);
  if (!Number.isSafeInteger(n) || n <= 0 || n > 24 * 1024 ** 2)
    throw Error("ATTACHMENT_CONFIG_INVALID");
  return n;
}

// Transport owns the role and final budget; credential wrappers reuse it.
export const streamBudgets = new WeakMap<object, RequestBudget>();

export function checkpointTokens(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value), "utf8") + 256;
}
