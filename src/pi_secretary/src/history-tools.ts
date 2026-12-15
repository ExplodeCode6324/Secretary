import type { AgentMessage } from "./model.ts";

// A checkpoint boundary cannot interrupt a protocol group. Validate again
// after applying an exact mapping, as one half could be absent from the CAS.
export function checkHistoryTools(history: AgentMessage[]) {
  const pending = new Map<string, string>();
  for (const m of history) {
    if (m.role === "toolResult") {
      if (
        !pending.has(m.toolCallId) ||
        pending.get(m.toolCallId) !== m.toolName
      )
        throw Error("PROMPT_CHECKPOINT_MISMATCH: orphan tool result");
      pending.delete(m.toolCallId);
      continue;
    }
    if (pending.size) throw Error("PROMPT_CHECKPOINT_MISMATCH: tool boundary");
    if (m.role === "assistant")
      for (const p of m.content) {
        if (p.type !== "toolCall") continue;
        if (pending.has(p.id))
          throw Error("PROMPT_CHECKPOINT_MISMATCH: duplicate tool call");
        pending.set(p.id, p.name);
      }
  }
  if (pending.size) throw Error("PROMPT_CHECKPOINT_MISMATCH: tool boundary");
}

