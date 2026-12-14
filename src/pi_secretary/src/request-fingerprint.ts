import type { ProviderUsage } from "./provider-usage.ts";
import { createHash } from "node:crypto";
import type { Api, Model } from "@earendil-works/pi-ai";

export function fingerprintHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export type RequestFingerprint = {
  configuration: string;
  messages: string[];
};
// Use the actual adapter representation, including instructions/tools and every
// non-message setting. Never compare an application transcript to a wire body.
export function requestFingerprint(
  model: Model<Api>,
  payload: unknown,
  policy: string,
): RequestFingerprint {
  const body = payload as Record<string, unknown>;
  const key = model.api === "openai-responses" ? "input" : "messages";
  const messages = body?.[key];
  if (!Array.isArray(messages)) throw Error("CAPACITY_UNCOUNTABLE_REQUEST");
  const { [key]: ignored, ...configuration } = body;
  return {
    configuration: fingerprintHash({
      provider: model.provider,
      api: model.api,
      model: model.id,
      baseUrl: model.baseUrl,
      compat: model.compat,
      thinkingLevelMap: model.thinkingLevelMap,
      reasoning: model.reasoning,
      policy,
      configuration,
    }),
    messages: messages.map(fingerprintHash),
  };
}
export function prefixLength(
  previous: RequestFingerprint,
  current: RequestFingerprint,
): number | null {
  if (
    previous.configuration !== current.configuration ||
    previous.messages.length > current.messages.length ||
    previous.messages.some((hash, i) => hash !== current.messages[i])
  )
    return null;
  return previous.messages.length;
}
export type UsageObservation = {
  status: "observed" | "unknown";
  validation: "provider_prompt_checked" | "sdk_only" | "unavailable";
  prompt_tokens: number | null;
  uncached_input_tokens: number | null;
  cached_input_tokens: number | null;
  output_tokens: number | null;
  reasoning_tokens: number | null;
  fallback_reason: string | null;
};
export function observeUsage(
  usage: unknown,
  completed = true,
  rawPrompt?: number,
  raw?: ProviderUsage | null,
): UsageObservation {
  const missing = (reason: string): UsageObservation => ({
    status: "unknown",
    validation: "unavailable",
    prompt_tokens: null,
    uncached_input_tokens: null,
    cached_input_tokens: null,
    output_tokens: null,
    reasoning_tokens: null,
    fallback_reason: reason,
  });
  if (!completed) return missing("RESPONSE_INCOMPLETE");
  if (raw === null) return missing("PROVIDER_USAGE_UNAVAILABLE");
  if (!usage || typeof usage !== "object")
    return missing("USAGE_MISSING_OR_ZERO");
  const u = usage as Record<string, number>;
  const fields = [u.input, u.cacheRead, u.cacheWrite, u.output, u.totalTokens];
  if (fields.some((v) => v === undefined))
    return missing("USAGE_MISSING_OR_ZERO");
  if (fields.some((v) => !Number.isSafeInteger(v) || v < 0))
    return missing("USAGE_MALFORMED");
  const cached = u.cacheRead + u.cacheWrite;
  const prompt = u.input + cached;
  if (
    !Number.isSafeInteger(prompt + u.output) ||
    prompt + u.output !== u.totalTokens
  )
    return missing("USAGE_MALFORMED");
  if (
    rawPrompt !== undefined &&
    (!Number.isSafeInteger(rawPrompt) ||
      rawPrompt < 0 ||
      rawPrompt !== prompt ||
      cached > rawPrompt)
  )
    return missing("USAGE_MALFORMED");
  if (!prompt && !raw) return missing("USAGE_MISSING_OR_ZERO");
  if (raw) {
    const valid = (x: number | null): x is number =>
      x !== null && Number.isSafeInteger(x) && x >= 0;
    const suppliedPrompt = prompt > 0 && raw.prompt === prompt;
    const suppliedCache = suppliedPrompt && raw.cached === cached;
    const output = raw.output === u.output ? u.output : null;
    const reasoning =
      valid(raw.reasoning) &&
      (raw.output === null || (output !== null && raw.reasoning <= output))
        ? raw.reasoning
        : null;
    return {
      status: suppliedPrompt ? "observed" : "unknown",
      validation: suppliedPrompt ? "provider_prompt_checked" : "unavailable",
      prompt_tokens: suppliedPrompt ? prompt : null,
      uncached_input_tokens: suppliedCache ? u.input : null,
      cached_input_tokens: suppliedCache ? cached : null,
      output_tokens: output,
      reasoning_tokens: reasoning,
      fallback_reason: suppliedPrompt ? null : "PROVIDER_PROMPT_UNVERIFIED",
    };
  }
  return {
    status: "observed",
    validation:
      rawPrompt === undefined ? "sdk_only" : "provider_prompt_checked",
    prompt_tokens: prompt,
    uncached_input_tokens: u.input,
    cached_input_tokens: cached,
    output_tokens: u.output || null,
    reasoning_tokens: null,
    fallback_reason: null,
  };
}
export type RequestBaseline = {
  fingerprint: RequestFingerprint;
  promptTokens: number;
  callID: string;
  transcript?: RequestFingerprint;
};
