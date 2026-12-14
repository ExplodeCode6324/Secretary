import type {
  Consciousness,
  MainPromptSnapshot,
  Session,
  Context,
} from "./contracts.ts";
import type { AgentMessage } from "./model.ts";
import { hash, shapeDefinition, type Store } from "./store.ts";

export const WORKING_MEMORY_PREFIX =
  "Working memory (source history remains queryable): ";

export type HeaderMessage = Extract<AgentMessage, { role: "user" }> & {
  content: string;
  secretary_memory_header: {
    version: 1 | 2;
    session_id: string;
    consciousness_id: string;
    revision: number;
    content_sha256: string;
  };
};

export function headerData(text: string) {
  if (!text.startsWith(WORKING_MEMORY_PREFIX)) return;
  try {
    const value = JSON.parse(text.slice(WORKING_MEMORY_PREFIX.length));
    if (Array.isArray(value?.items) && Array.isArray(value?.commitments))
      return value as Record<string, unknown>;
  } catch {
    /* User text can begin with the host prefix. */
  }
}

// A user can quote any host text. Only a host object, never an Input or
// attachment, can own a header. Older revisions may need removing on replay.
export function isOwnedHeader(
  owner: { sessionID: string; consciousnessID: string; revision: number },
  value: unknown,
): value is HeaderMessage {
  if (
    !value ||
    typeof value !== "object" ||
    "secretary_input" in value ||
    "secretary_turn_context" in value
  )
    return false;
  const message = value as HeaderMessage,
    tag = message.secretary_memory_header;
  if (
    message.role !== "user" ||
    typeof message.content !== "string" ||
    !tag ||
    tag.session_id !== owner.sessionID ||
    tag.consciousness_id !== owner.consciousnessID ||
    !Number.isSafeInteger(tag.revision) ||
    tag.revision <= 0 ||
    tag.revision > owner.revision ||
    tag.content_sha256 !== hash(message.content)
  )
    return false;
  const data = headerData(message.content);
  return (
    !!data &&
    ((tag.version === 2 &&
      !!data.projection &&
      typeof data.projection === "object") ||
      (tag.version === 1 && data.revision === tag.revision))
  );
}

export function isVerifiedMemoryHeader(
  store: Store,
  value: unknown,
): value is HeaderMessage {
  const tag = (value as HeaderMessage | null)?.secretary_memory_header;
  if (typeof tag?.session_id !== "string") return false;
  const session = store.find<Session>("Session", tag.session_id);
  const cs =
    session &&
    store.find<Consciousness>("Consciousness", session.consciousness_id);
  return (
    !!cs &&
    cs.session_id === tag.session_id &&
    isOwnedHeader(
      {
        sessionID: cs.session_id,
        consciousnessID: cs.id,
        revision: cs.revision,
      },
      value,
    )
  );
}

export type FrozenMemory = {
  consciousness: Consciousness;
  header: HeaderMessage;
};

// Never re-render a saved header from mutable field-correction evidence.
// The two refs are a pair even when only the exit mapping has advanced.
export function readMemory(
  store: Store,
  session: Session,
  owner: MainPromptSnapshot | Context,
): FrozenMemory {
  if (
    owner.revision !== 1 ||
    !owner.memory_snapshot_ref ||
    !owner.memory_message_ref ||
    owner.session_id !== session.id
  )
    throw Error("MEMORY_SNAPSHOT_MISMATCH");
  const consciousness = store.read<Consciousness>(owner.memory_snapshot_ref),
    header = store.read<HeaderMessage>(owner.memory_message_ref);
  shapeDefinition("Consciousness", consciousness);
  if (
    hash(JSON.stringify(consciousness)) !== owner.memory_snapshot_ref.sha256 ||
    hash(JSON.stringify(header)) !== owner.memory_message_ref.sha256 ||
    consciousness.session_id !== session.id ||
    consciousness.id !== session.consciousness_id ||
    !isVerifiedMemoryHeader(store, header) ||
    header.secretary_memory_header.session_id !== session.id ||
    header.secretary_memory_header.version !== 2 ||
    header.secretary_memory_header.revision !== consciousness.revision ||
    header.timestamp !==
      Date.parse(consciousness.memory_updated_at ?? consciousness.updated_at) ||
    (owner.record_type === "MainPromptSnapshot" &&
      (consciousness.settings_application_id ?? null) !==
        (owner.settings_application_id ?? null)) ||
    (owner.record_type === "Context" &&
      owner.consciousness_revision !== consciousness.revision)
  )
    throw Error("MEMORY_SNAPSHOT_MISMATCH");
  return { consciousness, header };
}
