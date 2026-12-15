import { contentText } from "@earendil-works/pi-ai";
import type {
  Context,
  Input,
  OperationLogRecord,
  Session,
} from "./contracts.ts";
import type { AgentMessage } from "./model.ts";
import { hash, type Store } from "./store.ts";
import { stableID } from "./execution-utils.ts";
import { handledEnvironmentText, plainInputMessage } from "./input-origin.ts";
import { identify } from "./input-projection.ts";
import { logSourceDocument } from "./memory-sources.ts";

export type HardInput = {
  input_id: string;
  accepted_event_id: string;
  message_event_id: string;
  body_hash: string;
};

type Frame = Store["projectionFrames"][number];
type Occurrence = { frame: Frame; event: OperationLogRecord };
type Original = { input: HardInput } | { reply: string };

// A missing/corrupt immutable object or conflicting receipt prevents a
// candidate. Unbound methods, TypeErrors and unexpected failures are fatal.
function requireEvidenceError(error: unknown) {
  if (
    error instanceof Error &&
    (("code" in error &&
      ["ENOENT", "ERR_ENCODING_INVALID_ENCODED_DATA"].includes(
        String(error.code),
      )) ||
      [
        "NOT_FOUND",
        "CROP_SOURCE_MISSING",
        "REQUEST_CONFLICT",
        "CORRUPT_OBJECT",
        "INVALID_MESSAGE_LIST",
        "INVALID_OBJECT_PATH",
        "OBJECT_SYMLINK",
        "ATTACHMENT_SOURCE_WITHDRAWN",
        "INVALID_IMAGE_EVIDENCE",
        "IMAGE_EVIDENCE_HASH_MISMATCH",
      ].includes(error.message))
  )
    return;
  throw error;
}

function main(e: OperationLogRecord, session: string) {
  return (
    e.stream === "MAIN" &&
    e.scope.session_id === session &&
    e.scope.task_id === null &&
    e.scope.execution_id === null
  );
}
function originalBody(
  store: Store,
  event: OperationLogRecord,
  text: string,
  kind: "input" | "reply",
  producer: string,
) {
  const source = logSourceDocument(store, event.event_id, {
    throwOnReadError: true,
  });
  return (
    source.status === "ready" &&
    !source.derived &&
    !source.truncated &&
    source.kind === kind &&
    source.provenance === producer &&
    source.body === text &&
    source.body_hash === hash(text) &&
    source.ref?.payload_hash === event.payload.sha256 &&
    source.original_event_ids.length === 1 &&
    source.original_event_ids[0] === event.event_id
  );
}
function only<T>(values: T[] | undefined) {
  return values?.length === 1 ? values[0] : undefined;
}
function index<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const values = map.get(key);
  if (values) values.push(value);
  else map.set(key, [value]);
}
function replyKey(message: AgentMessage) {
  const copy = { ...message } as AgentMessage & { display_call_id?: string };
  delete copy.display_call_id;
  return hash(JSON.stringify(copy));
}
function tagged(message: AgentMessage) {
  return message.role === "user" && "secretary_input" in message
    ? (message.secretary_input as { input_id?: string } | undefined)?.input_id
    : undefined;
}

// Resolve each *occurrence* at the decision watermark. Distinct IDs may
// legitimately carry equal text. Duplicate IDs or indistinguishable replies
// have no unique witness and stay resident.
export function historicalOriginals(
  store: Store,
  sessionID: string,
  prefix: AgentMessage[],
) {
  const inputs = new Map<string, Occurrence[]>(),
    replies = new Map<string, Occurrence[]>(),
    handled = new Map<string, Occurrence[]>(),
    residents = new Map<string, AgentMessage[]>();
  for (const m of prefix) {
    const key = tagged(m) ?? (m.role === "assistant" ? replyKey(m) : undefined);
    if (key) index(residents, key, m);
  }
  const owners = new Map<string, Frame>();
  let owner: Frame | undefined;
  // Missing message bytes could hide a duplicate. They disable selection
  // instead of making the remaining matching event appear unique.
  try {
    for (const frame of store.projectionFrames) {
      if (
        frame.mutations.some(
          (m) => m.object_type === "Session" && m.object_id === sessionID,
        )
      )
        owner = frame;
      for (const event of frame.log_records) {
        if (event.scope.session_id !== sessionID) continue;
        if (event.event_type === "input.handled") {
          for (const id of store.read<{ inputs: string[] }>(event.payload)
            .inputs)
            index(handled, id, { event, frame });
        } else if (event.event_type === "main.message") {
          const m = store.read<AgentMessage>(event.payload);
          const id = tagged(m);
          if (id) {
            index(inputs, id, { event, frame });
            if (owner) owners.set(event.event_id, owner);
          }
          if (m.role === "assistant" && m.stopReason === "stop")
            index(replies, replyKey(m), { event, frame });
        }
      }
    }
  } catch (error) {
    requireEvidenceError(error);
    return (_message: AgentMessage): Original | undefined => undefined;
  }

  function inputPosition(input: Input, message: OperationLogRecord) {
    const frame = owners.get(message.event_id);
    const ref = frame?.mutations.find(
      (m) => m.object_type === "Session" && m.object_id === sessionID,
    );
    if (!ref) return false;
    const owner = store.read<Session>(ref.snapshot);
    if (!owner.last_context_id || owner.active_loop_id !== input.loop_id)
      return false;
    const c = store.get<Context>("Context", owner.last_context_id);
    const index = owner.claimed_input_ids.indexOf(input.id);
    return (
      index >= 0 &&
      c.revision === 1 &&
      c.purpose === "MAIN" &&
      c.capture_kind === "CHECKPOINT" &&
      c.session_id === sessionID &&
      c.loop_id === input.loop_id &&
      c.protected_from_index !== undefined &&
      JSON.stringify(c.input_ids) === JSON.stringify(owner.claimed_input_ids) &&
      c.messages[c.protected_from_index + 1 + index]?.content.sha256 ===
        message.payload.sha256
    );
  }

  function finish(input: Input, message: OperationLogRecord) {
    const done = only(handled.get(input.id));
    if (
      !done ||
      !main(done.event, sessionID) ||
      done.event.actor !== "HOST" ||
      done.event.sequence <= message.sequence ||
      input.session_id !== sessionID ||
      input.state !== "HANDLED" ||
      !input.loop_id ||
      input.withdrawal ||
      !done.frame.mutations.some(
        (m) =>
          m.object_type === "Input" &&
          m.object_id === input.id &&
          m.snapshot.sha256 === hash(JSON.stringify(input)),
      )
    )
      return;
    return done.frame;
  }

  function inputProof(message: AgentMessage): Original | undefined {
    if (message.role !== "user" || typeof message.content !== "string") return;
    const key = tagged(message);
    if (!key || !only(residents.get(key))) return;
    const input = identify(store, sessionID, message);
    if (
      !input ||
      input.id !== key ||
      (input.producer !== "MASTER" && input.producer !== "ENVIRONMENT") ||
      input.feedback_id !== null ||
      input.guidance_id ||
      input.failure_action ||
      input.attachments ||
      input.content_digest ||
      input.payload.media_type !== "text/plain" ||
      !message.content.trim() ||
      JSON.stringify(message) !==
        JSON.stringify(plainInputMessage(input, message.content))
    )
      return;
    const acceptedIDs = store.inputAcceptedEventIDs(key);
    const seq = store.firstSequence("Input", key);
    const first = store.projectionFrames[seq - 1];
    const event =
      acceptedIDs.length === 1 &&
      first?.log_records.find((e) => e.event_id === acceptedIDs[0]);
    const entry = only(inputs.get(key));
    if (
      !event ||
      !main(event, sessionID) ||
      event.event_type !== "input.accepted" ||
      event.actor !== (input.producer === "MASTER" ? "MASTER_UI" : "HOST") ||
      !first.mutations.some(
        (m) =>
          m.object_type === "Input" &&
          m.object_id === key &&
          m.expected_revision === 0 &&
          m.snapshot.sha256 === event.payload.sha256,
      ) ||
      !entry ||
      entry.event.event_id !== stableID("main.input.message:" + key) ||
      entry.event.actor !== "MAIN" ||
      !main(entry.event, sessionID) ||
      entry.event.sequence <= event.sequence ||
      entry.event.payload.sha256 !== hash(JSON.stringify(message)) ||
      !inputPosition(input, entry.event) ||
      !finish(input, entry.event)
    )
      return;
    const accepted = store.read<Input>(event.payload);
    if (
      accepted.state !== "ACCEPTED" ||
      accepted.loop_id !== null ||
      JSON.stringify({
        ...accepted,
        revision: input.revision,
        updated_at: input.updated_at,
        state: input.state,
        loop_id: input.loop_id,
      }) !== JSON.stringify(input) ||
      store.receiptSequence(input.dedupe_key) !== seq ||
      store.receipt(
        input.dedupe_key,
        hash(
          JSON.stringify({ text: message.content, producer: input.producer }),
        ),
      ) !== key ||
      (input.producer === "ENVIRONMENT" &&
        !handledEnvironmentText(store, input)) ||
      !originalBody(store, event, message.content, "input", input.producer)
    )
      return;
    return {
      input: {
        input_id: key,
        accepted_event_id: event.event_id,
        message_event_id: entry.event.event_id,
        body_hash: input.payload.sha256,
      },
    };
  }

  function replyProof(message: AgentMessage): Original | undefined {
    if (
      message.role !== "assistant" ||
      message.stopReason !== "stop" ||
      !message.content.length ||
      message.content.some((p) => p.type !== "text") ||
      "display_call_id" in message
    )
      return;
    const key = replyKey(message),
      entry = only(replies.get(key));
    if (
      !only(residents.get(key)) ||
      !entry ||
      !main(entry.event, sessionID) ||
      entry.event.actor !== "MAIN"
    )
      return;
    const context = only(
      entry.frame.mutations.filter((m) => m.object_type === "Context"),
    );
    const session = only(
      entry.frame.mutations.filter(
        (m) => m.object_type === "Session" && m.object_id === sessionID,
      ),
    );
    if (!context || !session) return;
    const c = store.read<Context>(context.snapshot);
    const owner = store.read<Session>(session.snapshot);
    if (
      c.purpose !== "MAIN" ||
      c.capture_kind !== "CHECKPOINT" ||
      c.session_id !== sessionID ||
      owner.active_loop_id !== c.loop_id ||
      owner.last_context_id !== c.id ||
      !c.input_ids.length ||
      JSON.stringify(c.input_ids) !== JSON.stringify(owner.claimed_input_ids) ||
      c.messages.at(-1)?.content.sha256 !== key ||
      JSON.stringify(store.read<AgentMessage[]>(c.raw_context).at(-1)) !==
        JSON.stringify(message)
    )
      return;
    let done: Frame | undefined;
    for (const id of c.input_ids) {
      const input = store.get<Input>("Input", id);
      const frame = finish(input, entry.event);
      if (!frame || (done && done !== frame) || input.loop_id !== c.loop_id)
        return;
      done = frame;
    }
    const text = contentText(message.content);
    if (text.trim() && originalBody(store, entry.event, text, "reply", "MODEL"))
      return { reply: entry.event.event_id };
  }
  return (message: AgentMessage) => {
    try {
      return message.role === "user"
        ? inputProof(message)
        : replyProof(message);
    } catch (error) {
      requireEvidenceError(error);
      // Unreadable or conflicting evidence never supplies an exit. On replay
      // the corresponding claimed removal will therefore fail exact matching.
      return undefined;
    }
  };
}
