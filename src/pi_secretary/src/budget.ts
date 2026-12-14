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
import type { GenerationPolicy } from "./contracts.ts";
import type { AgentMessage } from "./model.ts";

export type BudgetRole =
  "main" | "task" | "summary" | "extraction" | "alignment";
export const BUDGET_POLICY = "request-local-tokenizer-v3";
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
function limits(role: BudgetRole) {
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
  return config;
}
export function budgetConfig(role: BudgetRole = "main") {
  const prefix = "SECRETARY_" + role.toUpperCase();
  const twoTiers = role === "summary" || role === "alignment";
  for (const key of [
    "SECRETARY_MAX_OUTPUT_TOKENS",
    "SECRETARY_COMPACTION_OUTPUT_TOKENS",
    "SECRETARY_COMPACTION_RETRY_OUTPUT_TOKENS",
  ])
    if (process.env[key] !== undefined)
      throw Error("BUDGET_CONFIG_RETIRED: " + key);
  const outputTokens = integer(
    prefix + "_REQUEST_OUTPUT_TOKENS",
    twoTiers ? 16384 : 4096,
  )!;
  const retry = integer(prefix + "_RETRY_REQUEST_OUTPUT_TOKENS", null);
  const retryOutputTokens = twoTiers ? (retry ?? 32768) : null;
  if (
    (!twoTiers && retry !== null) ||
    (retryOutputTokens !== null && retryOutputTokens < outputTokens)
  )
    throw Error(
      "BUDGET_CONFIG_INVALID: " + prefix + "_RETRY_REQUEST_OUTPUT_TOKENS",
    );
  const raw = process.env[prefix + "_REASONING"];
  const reasoning = raw ?? (role === "alignment" ? "off" : "low");
  if (reasoning !== "off" && reasoning !== "low")
    throw Error("BUDGET_CONFIG_INVALID: " + prefix + "_REASONING");
  for (const suffix of [
    "REASONING_TOKENS",
    "REASONING_BUDGET_TOKENS",
    "THINKING_BUDGET",
    "THINKING_BUDGET_TOKENS",
    "THINKING_TOKEN_BUDGET",
  ])
    if (process.env[prefix + "_" + suffix] !== undefined)
      throw Error("BUDGET_REASONING_TOKEN_LIMIT_UNSUPPORTED");
  return {
    ...limits(role),
    outputTokens,
    retryOutputTokens,
    reasoning: reasoning as "low" | "off",
    reasoningExplicit: raw !== undefined,
  };
}
type Config = ReturnType<typeof budgetConfig>;
function deepSeek(model: Model<Api>) {
  const format = (model.compat as { thinkingFormat?: string } | undefined)
    ?.thinkingFormat;
  return (
    model.api === "openai-completions" &&
    (format === "deepseek" || (model.provider === "deepseek" && !format))
  );
}
export function reasoningPolicy(
  model: Model<Api>,
  config: Config,
): Pick<
  GenerationPolicy,
  | "requested_reasoning"
  | "adapter_reasoning"
  | "reasoning_fallback"
  | "reasoning_token_limit"
> {
  const requested = config.reasoning;
  const compat = model.compat as
    { supportsReasoningEffort?: boolean; thinkingFormat?: string } | undefined;
  const levels = model.thinkingLevelMap;
  const responses = model.api === "openai-responses";
  const supported =
    responses ||
    (model.api === "openai-completions" &&
      (deepSeek(model) ||
        !compat?.thinkingFormat ||
        compat.thinkingFormat === "openai"));
  const low =
    supported &&
    compat?.supportsReasoningEffort !== false &&
    (levels?.low === "low" || (!deepSeek(model) && levels?.low === undefined));
  const off =
    supported &&
    levels?.off !== null &&
    ((deepSeek(model) && levels?.off === undefined) ||
      (responses &&
        model.provider !== "github-copilot" &&
        levels?.off === undefined) ||
      (compat?.supportsReasoningEffort !== false &&
        ["none", "off"].includes(levels?.off ?? "")));
  const adapter = !model.reasoning
    ? null
    : requested === "off" && off
      ? "off"
      : low
        ? "low"
        : null;
  if (config.reasoningExplicit && adapter !== requested)
    throw Error("BUDGET_REASONING_UNSUPPORTED: " + requested);
  if (model.reasoning && deepSeek(model) && !adapter)
    throw Error("BUDGET_REASONING_MAPPING_UNSUPPORTED");
  return {
    requested_reasoning: requested,
    adapter_reasoning: adapter,
    reasoning_fallback: !model.reasoning
      ? "model_unsupported"
      : !adapter
        ? "adapter_unsupported"
        : requested !== adapter
          ? "off_unsupported"
          : null,
    reasoning_token_limit: "unsupported",
  };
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
  generation_policy?: GenerationPolicy;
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
  tier?: GenerationPolicy["tier"];
  maxTokens?: number;
  tools?: Tool[];
  baseline?: RequestBaseline;
};
export function requestBudget(
  model: Model<Api>,
  messages: AgentMessage[],
  options: BudgetOptions = {},
): RequestBudget {
  const role = options.role ?? "main";
  const config = budgetConfig(role);
  const capacity = Math.min(
    validCapacity(model.contextWindow, "model.contextWindow"),
    config.contextLimit ?? Infinity,
  );
  const tier = options.tier ?? "initial";
  if (tier === "retry" && config.retryOutputTokens === null)
    throw Error("BUDGET_CONFIG_INVALID: retry tier for " + role);
  const requested =
    tier === "retry" ? config.retryOutputTokens! : config.outputTokens;
  const safety = safetyMargin(config, capacity);
  const policy: GenerationPolicy = {
    version: 1,
    tier,
    initial_request_output_tokens: config.outputTokens,
    retry_request_output_tokens: config.retryOutputTokens,
    deployment_context_window: config.contextLimit,
    input_limit_tokens: config.inputLimit,
    role_output_limit_tokens: config.outputLimit,
    business_output_limit_tokens: null,
    ...reasoningPolicy(model, config),
    reduction_reasons: [],
    ...(role === "main" ? { memory_layout_version: 2 } : {}),
  };
  let output = requested;
  function narrow(
    limit: number | null,
    reason: GenerationPolicy["reduction_reasons"][number],
  ) {
    if (limit !== null && limit < output) {
      output = limit;
      policy.reduction_reasons.push(reason);
    }
  }
  narrow(config.outputLimit, "role_limit");
  narrow(validCapacity(model.maxTokens, "model.maxTokens"), "model_limit");
  if (config.retryOutputTokens !== null)
    narrow(halfWindow(capacity, safety), "half_window");
  // Callers may carry an already narrowed plan, never enlarge the selected tier.
  if (
    options.maxTokens !== undefined &&
    validCapacity(options.maxTokens, "maxTokens") < output
  ) {
    policy.business_output_limit_tokens = options.maxTokens;
    narrow(options.maxTokens, "business_limit");
  }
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
  narrow(
    clampMaxTokensToContext(
      model,
      (vision.profile
        ? (vision.value as typeof context)
        : context) as Parameters<typeof clampMaxTokensToContext>[1],
      output,
    ),
    "pi_context",
  );
  if (model.api === "openai-responses") {
    if (output < 16)
      throw Error(
        "CAPACITY_OUTPUT_LIMIT: Responses requires at least 16 output tokens",
      );
    if (
      (model.compat as { supportsMaxOutputTokens?: boolean } | undefined)
        ?.supportsMaxOutputTokens === false
    )
      throw Error("CAPACITY_OUTPUT_LIMIT: adapter disables output ceiling");
  }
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
    role,
    generation_policy: policy,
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
    policy_id: fingerprintHash({
      config,
      role,
      policy,
      output,
      model: modelPolicy(model),
      vision_profile: vision.profile,
    }),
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
  return assertFits(requestBudget(model, messages, options));
}
// A resumed request must reproduce the current policy and its stored
// per-attempt business limit. A saved reply needs no new capacity check.
export function recoveredBudget(
  model: Model<Api>,
  messages: AgentMessage[],
  options: BudgetOptions,
  frozen: RequestBudget,
  saved: boolean,
) {
  const policy = frozen.generation_policy;
  if (!policy) throw Error("BUDGET_MODEL_RECOVERY_POLICY_REQUIRED");
  const current = requestBudget(model, messages, {
    role: options.role,
    tier: policy.tier,
    maxTokens:
      options.maxTokens ?? policy.business_output_limit_tokens ?? undefined,
  });
  if (
    current.role !== frozen.role ||
    current.policy_id !== frozen.policy_id ||
    policy.tier !== (options.tier ?? "initial") ||
    JSON.stringify(current.generation_policy) !== JSON.stringify(policy) ||
    current.requested_output_tokens !== frozen.requested_output_tokens ||
    current.effective_output_tokens !== frozen.effective_output_tokens ||
    current.usable_input_tokens !== frozen.usable_input_tokens ||
    current.effective_context_window !== frozen.effective_context_window ||
    current.tool_reserve_tokens !== frozen.tool_reserve_tokens ||
    current.safety_margin_tokens !== frozen.safety_margin_tokens ||
    current.world_reserve_tokens !== frozen.world_reserve_tokens ||
    current.vision_profile_id !== frozen.vision_profile_id ||
    current.catalog_context_window !== frozen.catalog_context_window ||
    current.catalog_max_output_tokens !== frozen.catalog_max_output_tokens
  )
    throw Error("BUDGET_MODEL_RECOVERY_IDENTITY_MISMATCH");
  return saved ? current : assertFits(current);
}
function assertFits(budget: RequestBudget) {
  if (
    budget.usable_input_tokens <= 0 ||
    budget.estimated_tokens > budget.usable_input_tokens
  )
    throw Error(
      `CAPACITY_BLOCKED: input=${budget.estimated_tokens}, usable=${budget.usable_input_tokens}, output=${budget.effective_output_tokens}`,
    );
  return budget;
}
export function modelPolicy(model: Model<Api>) {
  return {
    provider: model.provider,
    api: model.api,
    baseUrl: model.baseUrl,
    model: model.id,
    contextWindow: model.contextWindow,
    maxTokens: model.maxTokens,
    compat: model.compat,
    reasoning: model.reasoning,
    thinkingLevelMap: model.thinkingLevelMap,
    samplingParams: model.samplingParams,
    input: model.input,
    inputLimits: model.inputLimits,
  };
}
function safetyMargin(config: Config, capacity: number) {
  return (
    config.safetyTokens ??
    Math.max(2048, Math.ceil(capacity * config.safetyRatio))
  );
}
function halfWindow(capacity: number, safety: number) {
  const available = Math.floor((capacity - safety) / 2);
  if (available < 1)
    throw Error("CAPACITY_BLOCKED: no summary input/output budget");
  return available;
}
export function summaryOutputBudget(
  model: Model<Api>,
  attempt: 1 | 2,
  role: BudgetRole = "summary",
) {
  return requestBudget(model, [], {
    role,
    tier:
      attempt === 2 && (role === "summary" || role === "alignment")
        ? "retry"
        : "initial",
  }).effective_output_tokens;
}
export function streamReasoning(model: Model<Api>, budget: RequestBudget) {
  const policy = budget.generation_policy;
  if (!policy) throw Error("BUDGET_GENERATION_POLICY_REQUIRED");
  const level = policy.adapter_reasoning;
  return !model.reasoning || level === "off" ? undefined : (level ?? "low");
}
function verifyReasoning(
  model: Model<Api>,
  body: Record<string, unknown>,
  budget: RequestBudget,
) {
  const thinking = body.thinking as
    { type?: unknown; budget_tokens?: unknown } | undefined;
  if (
    [
      "thinking.budget_tokens",
      "thinking_token_budget",
      "thinking_budget",
      "thinking_budget_tokens",
    ].some((key) => Object.hasOwn(body, key)) ||
    (thinking && Object.hasOwn(thinking, "budget_tokens"))
  )
    throw Error("BUDGET_REASONING_TOKEN_LIMIT_UNSUPPORTED");
  const mismatch = () => {
    throw Error("CAPACITY_REASONING_CHANGED_BY_ADAPTER");
  };
  const level = streamReasoning(model, budget);
  const nested = body.reasoning as { effort?: unknown } | undefined;
  if (
    body.enable_thinking !== undefined ||
    body.chat_template_kwargs !== undefined ||
    body.chat_template_args !== undefined
  )
    mismatch();
  if (!model.reasoning) {
    if (
      thinking !== undefined ||
      body.reasoning_effort !== undefined ||
      nested !== undefined
    )
      mismatch();
  } else if (deepSeek(model)) {
    if (
      nested !== undefined ||
      thinking?.type !== (level ? "enabled" : "disabled") ||
      Object.keys(thinking ?? {}).length !== 1 ||
      (level && model.thinkingLevelMap?.low !== "low") ||
      (!level && model.thinkingLevelMap?.off === null) ||
      body.reasoning_effort !== level
    )
      mismatch();
  } else if (budget.generation_policy?.adapter_reasoning) {
    const responses = model.api === "openai-responses";
    if (
      thinking !== undefined ||
      (responses ? body.reasoning_effort : nested) !== undefined ||
      (responses ? nested?.effort : body.reasoning_effort) !==
        (level ?? model.thinkingLevelMap?.off ?? "none")
    )
      mismatch();
  }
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
  const fields = [
    "max_tokens",
    "max_completion_tokens",
    "max_output_tokens",
  ].filter((key) => Object.hasOwn(body, key));
  const output = body[fields[0]];
  if (
    fields.length !== 1 ||
    typeof output !== "number" ||
    !Number.isSafeInteger(output) ||
    output <= 0
  )
    throw Error("CAPACITY_OUTPUT_LIMIT_MISSING_OR_AMBIGUOUS");
  const field =
    model.api === "openai-responses"
      ? "max_output_tokens"
      : (model.compat as { maxTokensField?: string } | undefined)
          ?.maxTokensField;
  if (
    output !== budget.effective_output_tokens ||
    (field && fields[0] !== field) ||
    (model.api !== "openai-responses" && fields[0] === "max_output_tokens")
  )
    throw Error("CAPACITY_OUTPUT_LIMIT_CHANGED_BY_ADAPTER");
  if (body.model !== model.id) throw Error("CAPACITY_PAYLOAD_MODEL_CHANGED");
  verifyReasoning(model, body, budget);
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
// The final Pi wrapper also witnesses custom fetch injection and checks
// that a stream decorator did not replace the body after the durable hook.
export type StreamHooks = {
  payloadHash?: string;
  capture: (response: Response) => void;
};
export const streamHooks = new WeakMap<object, StreamHooks>();

export function checkpointTokens(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value), "utf8") + 256;
}
