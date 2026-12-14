import { isVerifiedMemoryHeader } from "./context-memory.ts";
import { isDeepStrictEqual } from "node:util";
import { isVerifiedTurnContextMessage } from "./turn-context.ts";
import { hash, type Store } from "./store.ts";
import { stableID } from "./execution-utils.ts";
import type { Input, Session } from "./contracts.ts";

/** Use durable input identity, not a textual prefix a Master might also quote. */
export function isTimerMessage(store: Store, value: unknown): boolean {
  return messageProducer(store, value) === "TIMER";
}
export function isHostNoticeMessage(store: Store, value: unknown): boolean {
  return (
    isVerifiedTurnContextMessage(store, value) ||
    isVerifiedMemoryHeader(store, value) ||
    ["TIMER", "ENVIRONMENT"].includes(messageProducer(store, value) ?? "")
  );
}
export function messageProducer(
  store: Store,
  value: unknown,
): Input["producer"] | undefined {
  if (
    !value ||
    typeof value !== "object" ||
    !("role" in value) ||
    value.role !== "user" ||
    !("secretary_input" in value)
  )
    return;
  const identity = value.secretary_input as
    { input_id?: string; session_id?: string } | undefined;
  if (!identity?.input_id) return;
  const input = store.find<Input>("Input", identity.input_id);
  return input?.session_id === identity.session_id
    ? input?.producer
    : undefined;
}

/** Plain inputs use the exact local tag in both the checkpoint and main.message.
 * Its CAS digest includes the tag, unlike the legacy message fingerprint. */
export function plainInputMessage(input: Input, text: string) {
  return {
    role: "user" as const,
    content: text,
    timestamp: Date.parse(input.received_at),
    secretary_input: {
      version: 1,
      session_id: input.session_id,
      input_id: input.id,
      content_sha256: input.payload.sha256,
    },
  };
}

/** Authenticate the current request's occurrence for residency diagnostics.
 * The acceptance, command receipt and first mutation must be atomic.
 * Reading or retiring an original also requires the handling frame below. */
export function environmentDelivery(store: Store, input: Input) {
  if (
    input.producer !== "ENVIRONMENT" ||
    input.session_id !== store.all<Session>("Session")[0]?.id ||
    (input.state !== "HANDLED" && input.state !== "CLAIMED") ||
    !input.loop_id ||
    input.withdrawal ||
    input.attachments ||
    input.content_digest ||
    input.failure_action ||
    input.feedback_id !== null ||
    input.guidance_id ||
    input.dedupe_key.startsWith("scope-import-result:") ||
    input.payload.media_type !== "text/plain"
  )
    return;
  const first = store.firstSequence("Input", input.id);
  const frame = store.projectionFrames[first - 1];
  const ids = store.inputAcceptedEventIDs(input.id);
  if (
    !frame ||
    ids.length !== 1 ||
    store.receiptSequence(input.dedupe_key) !== first
  )
    return;
  const event = frame.log_records.find((e) => e.event_id === ids[0]);
  if (
    !event ||
    event.event_type !== "input.accepted" ||
    event.actor !== "HOST" ||
    event.scope.session_id !== input.session_id ||
    event.scope.task_id !== null ||
    event.scope.execution_id !== null ||
    !frame.mutations.some(
      (m) =>
        m.object_type === "Input" &&
        m.object_id === input.id &&
        m.snapshot.sha256 === event.payload.sha256,
    )
  )
    return;
  const accepted = store.read<Input>(event.payload);
  if (
    accepted.state !== "ACCEPTED" ||
    accepted.loop_id !== null ||
    !isDeepStrictEqual(
      {
        ...accepted,
        revision: input.revision,
        updated_at: input.updated_at,
        state: input.state,
        loop_id: input.loop_id,
      },
      input,
    )
  )
    return;
  const text = store.bytes(input.payload).toString();
  if (!text.trim() || hash(text) !== input.payload.sha256) return;
  const digest = hash(JSON.stringify({ text, producer: input.producer }));
  try {
    if (store.receipt(input.dedupe_key, digest) !== input.id) return;
  } catch (error) {
    if (error instanceof Error && error.message === "REQUEST_CONFLICT") return;
    throw error;
  }
  const message = store.eventById(stableID("main.input.message:" + input.id));
  if (
    !message ||
    message.event_type !== "main.message" ||
    message.actor !== "MAIN" ||
    message.scope.session_id !== input.session_id ||
    message.scope.task_id !== null ||
    message.scope.execution_id !== null ||
    message.sequence <= event.sequence ||
    message.payload.sha256 !==
      hash(JSON.stringify(plainInputMessage(input, text)))
  )
    return;
  store.bytes(message.payload);
  return { first, text, event, message };
}

export function handledEnvironmentText(
  store: Store,
  input: Input,
  boundary = store.sequence,
) {
  if (input.state !== "HANDLED") return;
  const delivered = environmentDelivery(store, input);
  if (!delivered) return;
  const { first, text, event, message } = delivered;
  // Read the handling frame at the frozen boundary. A later HANDLED state
  // cannot retrospectively authorize a projection or an earlier search hit.
  for (let n = first; n < boundary; n++) {
    const candidate = store.projectionFrames[n];
    const handled = candidate.log_records.find(
      (e) =>
        e.event_type === "input.handled" &&
        e.actor === "HOST" &&
        e.scope.session_id === input.session_id &&
        e.scope.task_id === null &&
        e.scope.execution_id === null &&
        e.sequence > message.sequence,
    );
    if (!handled) continue;
    if (
      !candidate.mutations.some(
        (m) =>
          m.object_type === "Input" &&
          m.object_id === input.id &&
          m.snapshot.sha256 === hash(JSON.stringify(input)),
      ) ||
      !store
        .read<{ inputs: string[] }>(handled.payload)
        .inputs.includes(input.id)
    )
      return;
    return { text, event, message, handledSequence: candidate.sequence };
  }
}
