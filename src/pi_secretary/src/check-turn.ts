import type { Input, MainPromptSnapshot } from "./contracts.ts";
import { hash, type Store } from "./store.ts";
import type { AgentMessage } from "./model.ts";
import { isVerifiedTurnContextMessage } from "./turn-context.ts";
import { checkHistoryTools } from "./history-tools.ts";
import { attachmentForm } from "./attachment-form.ts";
import { inputMessage } from "./input-projection.ts";

// Validate the saved coordinator boundary before reconciling any tool and
// again before projection. Only the trailing tool group may be incomplete.
export function checkTurn(
  store: Store,
  snapshot: MainPromptSnapshot,
  batch: Input[],
  messages: AgentMessage[],
  at: number,
  allowPending: boolean,
) {
  const turn = messages[at];
  if (
    !Number.isSafeInteger(at) ||
    at < 1 ||
    !isVerifiedTurnContextMessage(store, turn) ||
    turn.secretary_turn_context.loop_id !== snapshot.id ||
    messages.some((m, i) => i !== at && "secretary_turn_context" in m) ||
    hash(JSON.stringify(messages[0])) !== snapshot.system_message.sha256
  )
    throw Error("PROMPT_CHECKPOINT_MISMATCH");
  if (allowPending) checkHistoryTools(messages.slice(0, at));
  const currentIDs = new Set(batch.map((i) => i.id));
  if (
    messages
      .slice(0, at)
      .some(
        (m) =>
          "secretary_input" in m &&
          currentIDs.has((m.secretary_input as { input_id: string }).input_id),
      )
  )
    throw Error("INPUT_CHECKPOINT_MISMATCH");
  let pos = at + 1;
  for (const input of batch) {
    const m = messages[pos++],
      accepted = store.inputAcceptedEventIDs(input.id);
    const source = accepted.length === 1 && store.eventById(accepted[0]);
    const original = source && store.read<Input>(source.payload);
    if (
      !m ||
      m.role !== "user" ||
      !source ||
      source.scope.session_id !== snapshot.session_id ||
      !original ||
      original.id !== input.id ||
      original.session_id !== snapshot.session_id ||
      original.state !== "ACCEPTED" ||
      original.loop_id !== null ||
      original.feedback_id !== input.feedback_id ||
      JSON.stringify(original.failure_action) !==
        JSON.stringify(input.failure_action) ||
      original.producer !== input.producer ||
      original.received_at !== input.received_at ||
      original.payload.sha256 !== input.payload.sha256 ||
      JSON.stringify(original.attachments) !== JSON.stringify(input.attachments)
    )
      throw Error("INPUT_CHECKPOINT_MISMATCH");
    if (input.attachments?.length) {
      const form = attachmentForm(store, m);
      if (form?.input.id !== input.id || form.mode !== "full")
        throw Error("ATTACHMENT_CHECKPOINT_MISMATCH");
    } else if (JSON.stringify(m) !== JSON.stringify(inputMessage(store, input)))
      throw Error("INPUT_CHECKPOINT_MISMATCH");
  }
  while (pos < messages.length) {
    const m = messages[pos++];
    if (m.role !== "assistant") throw Error("TOOL_CHECKPOINT_MISMATCH");
    const ids = new Set<string>();
    for (const part of m.content) {
      if (part.type !== "toolCall") continue;
      if (ids.has(part.id)) throw Error("TOOL_CHECKPOINT_MISMATCH");
      ids.add(part.id);
      const result = messages[pos++];
      if (!result && allowPending) continue;
      if (
        result?.role !== "toolResult" ||
        result.toolCallId !== part.id ||
        result.toolName !== part.name
      )
        throw Error("TOOL_CHECKPOINT_MISMATCH");
    }
  }
}
