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
  fallback_reason: string | null;
};
export function observeUsage(
  usage: unknown,
  completed = true,
  rawPrompt?: number,
): UsageObservation {
  const missing = (reason: string): UsageObservation => ({
    status: "unknown",
    validation: "unavailable",
    prompt_tokens: null,
    uncached_input_tokens: null,
    cached_input_tokens: null,
    output_tokens: null,
    fallback_reason: reason,
  });
  if (!completed) return missing("RESPONSE_INCOMPLETE");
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
  if (!prompt) return missing("USAGE_MISSING_OR_ZERO");
  return {
    status: "observed",
    validation:
      rawPrompt === undefined ? "sdk_only" : "provider_prompt_checked",
    prompt_tokens: prompt,
    uncached_input_tokens: u.input,
    cached_input_tokens: cached,
    output_tokens: u.output,
    fallback_reason: null,
  };
}
export type RequestBaseline = {
  fingerprint: RequestFingerprint;
  promptTokens: number;
  callID: string;
  transcript?: RequestFingerprint;
};
