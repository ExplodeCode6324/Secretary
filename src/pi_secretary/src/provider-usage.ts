// Only independently witnessed counters belong here. The SDK fills absent
// fields with zero and OpenCode billing input excludes cache hits.
export type ProviderUsage = {
  prompt: number | null;
  cached: number | null;
  output: number | null;
  reasoning: number | null;
};
export function rawUsage(value: unknown): ProviderUsage {
  const usage = value as Record<string, unknown>;
  function read(...paths: string[]) {
    let found: number | null = null;
    for (const path of paths) {
      let v: unknown = usage;
      for (const field of path.split(".")) {
        if (v === undefined) break;
        if (!v || typeof v !== "object" || Array.isArray(v)) return null;
        v = (v as Record<string, unknown>)[field];
      }
      if (v === undefined) continue;
      if (
        typeof v !== "number" ||
        !Number.isSafeInteger(v) ||
        v < 0 ||
        (found !== null && v !== found)
      )
        return null;
      found = v;
    }
    return found;
  }
  const prompt = read("prompt_tokens", "input_tokens");
  const output = read("completion_tokens", "output_tokens");
  const reasoning = read(
    "completion_tokens_details.reasoning_tokens",
    "output_tokens_details.reasoning_tokens",
    "opencode.tokens.reasoning",
  );
  const hits = read(
    "prompt_tokens_details.cached_tokens",
    "input_tokens_details.cached_tokens",
    "prompt_cache_hit_tokens",
    "cached_tokens",
  );
  const writes =
    usage &&
    typeof usage === "object" &&
    usage.prompt_tokens_details &&
    typeof usage.prompt_tokens_details === "object" &&
    "cache_write_tokens" in usage.prompt_tokens_details
      ? read("prompt_tokens_details.cache_write_tokens")
      : 0;
  const cached =
    hits !== null &&
    writes !== null &&
    prompt !== null &&
    hits + writes <= prompt
      ? hits + writes
      : null;
  if (
    usage &&
    typeof usage === "object" &&
    "total_tokens" in usage &&
    prompt !== null &&
    output !== null &&
    read("total_tokens") !== prompt + output
  )
    return { prompt: null, cached: null, output: null, reasoning: null };
  return {
    prompt,
    cached,
    output,
    reasoning:
      reasoning !== null && output !== null && reasoning > output
        ? null
        : reasoning,
  };
}

// Consume the existing SSE clone alongside Pi. Never await connection close
// on the saved-response path. Discard conflicting observations per counter.
export async function providerUsage(
  response: Response,
  signal?: AbortSignal,
): Promise<ProviderUsage | undefined> {
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal?.addEventListener("abort", cancel, { once: true });
  let buffer = "",
    bytes = 0,
    observed: ProviderUsage | undefined;
  function consume(line: string) {
    if (!line.startsWith("data:")) return false;
    const data = line.slice(5).trim();
    if (data === "[DONE]") return true;
    const event = JSON.parse(data);
    const usage = event.usage ?? event.response?.usage;
    if (usage !== undefined && usage !== null) {
      const next = rawUsage(usage);
      if (!observed) observed = next;
      else
        for (const key of Object.keys(observed) as (keyof ProviderUsage)[])
          if (observed[key] !== next[key]) observed[key] = null;
    }
    return (
      event.type === "response.completed" ||
      event.type === "response.incomplete"
    );
  }
  try {
    if (!response.ok || signal?.aborted) return;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        if (signal?.aborted) return;
        buffer += decoder.decode();
        if (buffer) consume(buffer);
        return observed;
      }
      bytes += value.byteLength;
      if (bytes > 16 * 1024 * 1024) return;
      buffer += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffer.indexOf("\n")) >= 0) {
        if (end > 1024 * 1024) return;
        if (consume(buffer.slice(0, end))) return observed;
        buffer = buffer.slice(end + 1);
      }
      if (buffer.length > 1024 * 1024) return;
    }
  } catch {
    return;
  } finally {
    signal?.removeEventListener("abort", cancel);
    cancel();
    reader.releaseLock();
  }
}

// Existing #123 consumers take a prompt-only callback.
export async function providerPromptTokens(
  response: Response,
  onPrompt?: (value: number) => void,
): Promise<number | undefined> {
  const prompt = (await providerUsage(response))?.prompt;
  if (prompt === null || prompt === undefined) return;
  onPrompt?.(prompt);
  return prompt;
}
