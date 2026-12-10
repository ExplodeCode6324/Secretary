/** Capture only the raw prompt count from the existing SSE response. The cloned
 * stream is consumed concurrently; no request/response text is retained. */
export async function providerPromptTokens(
  response: Response,
  onPrompt?: (value: number) => void,
): Promise<number | undefined> {
  if (!response.body) return undefined;
  if (!response.ok) {
    await response.body.cancel().catch(() => {});
    return undefined;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "",
    prompt: number | undefined;
  const consume = (line: string) => {
    if (!line.startsWith("data:")) return;
    try {
      const data = JSON.parse(line.slice(5).trim());
      const usage = data.usage ?? data.response?.usage;
      const value = usage?.prompt_tokens ?? usage?.input_tokens;
      if (value !== undefined) {
        prompt = value;
        onPrompt?.(value);
      }
    } catch {}
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffer.indexOf("\n")) >= 0) {
        consume(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
      }
      if (buffer.length > 1024 * 1024) {
        await reader.cancel();
        return undefined;
      }
    }
    buffer += decoder.decode();
    if (buffer) consume(buffer);
    return prompt;
  } catch {
    return undefined;
  } finally {
    reader.releaseLock();
  }
}
