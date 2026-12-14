import { contentText } from "@earendil-works/pi-ai";
import type { AgentMessage } from "./model.ts";
import type { MainPromptSnapshot, Session } from "./contracts.ts";
import { hash, type Store } from "./store.ts";
export type TurnContextMessage = Extract<AgentMessage, { role: "user" }> & {
  secretary_turn_context: {
    version: 1;
    session_id: string;
    loop_id: string;
    content_sha256: string;
  };
};
export function turnContextMessage(
  sessionID: string,
  loopID: string,
  text: string,
): TurnContextMessage {
  const content = `<host-turn-context>\n${text}\n</host-turn-context>`;
  return {
    role: "user",
    content,
    timestamp: 0,
    secretary_turn_context: {
      version: 1,
      session_id: sessionID,
      loop_id: loopID,
      content_sha256: hash(content),
    },
  };
}
// Text is never authority. The tag must match the immutable, committed snapshot.
export function isVerifiedTurnContextMessage(
  store: Store,
  value: unknown,
): value is TurnContextMessage {
  if (!value || typeof value !== "object") return false;
  const m = value as TurnContextMessage,
    tag = m.secretary_turn_context;
  if (
    m.role !== "user" ||
    typeof m.content !== "string" ||
    m.timestamp !== 0 ||
    "secretary_input" in m ||
    "secretary_memory_header" in m ||
    !tag ||
    tag.version !== 1 ||
    typeof tag.loop_id !== "string"
  )
    return false;
  const snapshot = store.find<MainPromptSnapshot>(
    "MainPromptSnapshot",
    tag.loop_id,
  );
  if (
    !snapshot?.turn_context_message ||
    snapshot.revision !== 1 ||
    snapshot.id !== tag.loop_id ||
    snapshot.session_id !== tag.session_id ||
    snapshot.turn_context_hash !== tag.content_sha256 ||
    hash(contentText(m.content)) !== tag.content_sha256
  )
    return false;
  return (
    hash(JSON.stringify(m)) === snapshot.turn_context_message.sha256 &&
    store
      .bytes(snapshot.turn_context_message)
      .equals(Buffer.from(JSON.stringify(m)))
  );
}
export function isActiveTurnContext(store: Store, value: unknown): boolean {
  return (
    isVerifiedTurnContextMessage(store, value) &&
    store.find<Session>("Session", value.secretary_turn_context.session_id)
      ?.active_loop_id === value.secretary_turn_context.loop_id
  );
}
export function stripCompletedTurnContexts(
  store: Store,
  messages: AgentMessage[],
): AgentMessage[] {
  return messages.filter(
    (m) =>
      !isVerifiedTurnContextMessage(store, m) || isActiveTurnContext(store, m),
  );
}
