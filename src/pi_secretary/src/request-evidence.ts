import type { Api, Model } from "@earendil-works/pi-ai";
import { fingerprintHash } from "./request-fingerprint.ts";
import { requestTokens, type BudgetRole } from "./budget.ts";
import type { AgentMessage } from "./model.ts";
import { sanitizeSurrogates } from "@earendil-works/pi-ai/utils/sanitize-unicode";
import { isVerifiedMemoryHeader } from "./context-memory.ts";
import { isVerifiedTurnContextMessage } from "./turn-context.ts";
import type { Store } from "./store.ts";
export type RequestBlock = {
  index: number;
  kind: string;
  sha256: string;
  bytes: number;
  estimated_tokens: number;
  message_count: number;
};
export type RequestEvidence = {
  evidence_version: 1;
  role: BudgetRole;
  model_config: {
    provider: string;
    api: string;
    model: string;
    compat_hash: string;
  };
  blocks: RequestBlock[];
  previous_call_id: string | null;
  earliest_changed_block: number | null;
  prefix_match_bytes: number;
  prefix_match_kind: "verified_chunk_lower_bound";
  wire_chunks: { sha256: string; bytes: number }[];
};
// Match the complete ordered sequence of provider user occurrences. Pi may
// insert/delete non-user messages and split assistant calls. A user-count
// change (for example a tool image), unknown transform or reordered material
// means no provable host position, even when some bytes happen to match.
function userKinds(
  store: Store,
  messages: AgentMessage[],
  wire: { role?: string; content?: unknown }[],
  responses: boolean,
) {
  if (
    !responses &&
    (wire.length !== messages.length ||
      messages.some((m, i) => {
        const actual = wire[i].role;
        return m.role === "system"
          ? actual !== "system" && actual !== "developer"
          : actual !== (m.role === "toolResult" ? "tool" : m.role);
      }))
  )
    return;
  const users = messages.filter((m) => m.role === "user");
  const sent = wire.filter((m) => m.role === "user");
  if (users.length !== sent.length) return;
  const kinds: string[] = [];
  for (const [i, user] of users.entries()) {
    const text = (value: string) => ({
      type: responses ? "input_text" : "text",
      text: sanitizeSurrogates(value),
    });
    const expected =
      typeof user.content === "string"
        ? responses
          ? [text(user.content)]
          : sanitizeSurrogates(user.content)
        : user.content.map((part) => {
            if (part.type === "text") return text(part.text);
            const url = "data:" + part.mimeType + ";base64," + part.data;
            return responses
              ? { type: "input_image", detail: "auto", image_url: url }
              : { type: "image_url", image_url: { url } };
          });
    if (JSON.stringify(sent[i].content) !== JSON.stringify(expected)) return;
    kinds.push(
      isVerifiedTurnContextMessage(store, user)
        ? "dynamic_turn_context"
        : isVerifiedMemoryHeader(store, user)
          ? "working_memory"
          : "secretary_turn_context" in user ||
              "secretary_memory_header" in user
            ? "unknown"
            : "conversation_history",
    );
  }
  return kinds;
}

export function requestEvidence(
  store: Store,
  model: Model<Api>,
  payload: unknown,
  role: BudgetRole,
  messages: AgentMessage[],
  previous?: {
    call_id: string;
    evidence?: RequestEvidence;
    payload_ref?: import("./contracts.ts").ObjectRef;
  },
): RequestEvidence {
  const body = payload as Record<string, unknown>;
  const blocks: RequestBlock[] = [];
  const add = (kind: string, value: unknown, message_count = 0) =>
    blocks.push({
      index: blocks.length,
      kind,
      sha256: fingerprintHash(value),
      bytes: Buffer.byteLength(JSON.stringify(value)),
      estimated_tokens: requestTokens(value),
      message_count,
    });
  // Preserve serialized property/message order; do not claim a provider's internal
  // cache layout. The full payload reference remains the authoritative wire body.
  for (const [key, value] of Object.entries(body)) {
    if (value === undefined) continue; // Pi options omitted by JSON.stringify do not occupy wire blocks.
    if (key === "tools") add("tool_definitions", value);
    else if (key === "instructions") add("system_static", value, 1);
    else if ((key === "messages" || key === "input") && Array.isArray(value)) {
      const kinds = userKinds(store, messages, value, key === "input");
      let userIndex = 0;
      for (const message of value) {
        const kind = ["system", "developer"].includes(message.role)
          ? "system_static"
          : message.role === "user"
            ? (kinds?.[userIndex++] ?? "unknown")
            : "conversation_history";
        if (kind === "system_static" && typeof message.content === "string") {
          const at = message.content.search(
            /<derived-world-profile>|\nAvailable scopes \(data\):/,
          );
          if (at >= 0) {
            add(
              "system_static",
              { ...message, content: message.content.slice(0, at) },
              1,
            );
            add("stable_context", message.content.slice(at));
          } else add(kind, message, 1);
        } else add(kind, message, 1);
      }
    } else add("model_configuration", { [key]: value });
  }
  const prior = previous?.evidence;
  const changed = prior
    ? blocks.findIndex((b, i) => b.sha256 !== prior.blocks[i]?.sha256)
    : -1;
  const wire = Buffer.from(JSON.stringify(payload));
  const wire_chunks: { sha256: string; bytes: number }[] = [];
  for (let i = 0; i < wire.length; i += 4096) {
    const chunk = wire.subarray(i, i + 4096);
    wire_chunks.push({
      sha256: fingerprintHash(chunk.toString("base64")),
      bytes: chunk.length,
    });
  }
  let prefix = 0;
  for (let i = 0; i < wire_chunks.length; i++) {
    if (wire_chunks[i].sha256 !== prior?.wire_chunks?.[i]?.sha256) break;
    prefix += wire_chunks[i].bytes;
  }
  return {
    evidence_version: 1,
    role,
    model_config: {
      provider: model.provider,
      api: model.api,
      model: model.id,
      compat_hash: fingerprintHash(model.compat ?? {}),
    },
    blocks,
    previous_call_id: previous?.call_id ?? null,
    earliest_changed_block:
      changed >= 0
        ? changed
        : prior && prior.blocks.length !== blocks.length
          ? blocks.length
          : null,
    prefix_match_bytes: prefix,
    prefix_match_kind: "verified_chunk_lower_bound",
    wire_chunks,
  };
}
