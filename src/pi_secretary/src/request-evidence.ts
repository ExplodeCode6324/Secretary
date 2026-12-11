import type { Api, Model } from "@earendil-works/pi-ai";
import { fingerprintHash } from "./request-fingerprint.ts";
import { requestTokens, type BudgetRole } from "./budget.ts";
import type { AgentMessage } from "./model.ts";
import { contentText } from "@earendil-works/pi-ai";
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
  const dynamic = new Set(
    messages
      .filter((m) => isVerifiedTurnContextMessage(store, m))
      .map((m) => contentText(m.content)),
  );
  const memory = new Set(
    messages
      .filter((m) => "secretary_memory_header" in m)
      .map((m) => ("content" in m ? contentText(m.content) : "")),
  );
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
    if (key === "tools") add("tool_definitions", value);
    else if (key === "instructions") add("system_static", value, 1);
    else if ((key === "messages" || key === "input") && Array.isArray(value)) {
      for (const message of value) {
        const text =
          typeof message.content === "string"
            ? message.content
            : Array.isArray(message.content)
              ? message.content
                  .map((p: { text?: string }) => p.text ?? "")
                  .join("")
              : "";
        const kind = ["system", "developer"].includes(message.role)
          ? "system_static"
          : dynamic.has(text)
            ? "dynamic_turn_context"
            : memory.has(text)
              ? "working_memory"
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
    ? blocks.findIndex(
        (b, i) =>
          b.sha256 !== prior.blocks[i]?.sha256 ||
          b.kind !== prior.blocks[i]?.kind,
      )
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
