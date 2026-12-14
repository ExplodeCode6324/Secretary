import { fieldContext } from "./memory-field-corrections.ts";
import { unprocessedMessages } from "./maintenance-cycle.ts";
import { MEMORY_LIMITS, selectMemoryProjection } from "./memory-state.ts";
import {
  isActiveTurnContext,
  stripCompletedTurnContexts,
} from "./turn-context.ts";
import {
  attachmentForm,
  attachmentTag,
  authenticatedIdentityHash,
} from "./attachment-form.ts";
import {
  applyInputProjection,
  selectInputProjection,
} from "./input-projection.ts";
import { contentText } from "@earendil-works/pi-ai";
import type { Api, Model } from "@earendil-works/pi-ai";
import type { AgentMessage } from "./model.ts";
import type { Consciousness, Context, Input } from "./contracts.ts";
import { budgetConfig, requestBudget } from "./budget.ts";
import { migrateCommitments } from "./memory.ts";
import { historicalMasterMessages } from "./historical-inputs.ts";
import { hash, type Store } from "./store.ts";

import {
  WORKING_MEMORY_PREFIX,
  isOwnedHeader,
  headerData,
  type HeaderMessage,
  type FrozenMemory,
} from "./context-memory.ts";
export {
  WORKING_MEMORY_PREFIX,
  isVerifiedMemoryHeader,
} from "./context-memory.ts";

export type MemoryLayout = {
  header: HeaderMessage;
  // Coordinates are always in the unprojected checkpoint.
  protectedFromIndex: number;
};

export type ProjectContextArgs = {
  store: Store;
  /** Logical session whose Input records anchor verbatim user messages. */
  sessionID: string;
  consciousness: Consciousness;
  /** Complete checkpoint messages; never mutated. */
  messages: AgentMessage[];
  /** Omitted only for a completed-history preview. */
  layout?: MemoryLayout;
};

export type BuildCompactionArgs = ProjectContextArgs & {
  /**
   * Persisted index into the complete checkpoint. Everything from this index on
   * (the current loop tail) is never cropped; tool groups that straddle the
   * boundary are pulled into the protected region.
   */
  protectedFromIndex: number;
  model: Model<Api>;
  searchReady?: boolean;
};

export type ProjectionCandidate = {
  /** Complete-checkpoint prefix that the crop mapping would replace. */
  source: AgentMessage[];
  /** Cropped source: system messages, protected/resident Inputs, and the kept suffix. */
  replacement: AgentMessage[];
  /** Resulting next-request view, including existing header normalization. */
  projected: AgentMessage[];
  /** True when the chosen cut already reached the occupancy target. */
  targetReached: boolean;
  inputProjectionRef?: import("./contracts.ts").ObjectRef;
};

type CropMapping = NonNullable<Consciousness["context_compaction"]>;

type HeaderIndex = {
  sessionID: string;
  consciousnessID: string;
  revision: number;
  anchors: Set<string>;
  header: HeaderMessage;
};

function clampIndex(value: number, length: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(length, Math.trunc(value)));
}

export function canonicalHeader(
  consciousness: Consciousness,
  store?: Store,
): string {
  const projection = consciousness.memory_projection
    ? {
        items: consciousness.items,
        commitment_projection: consciousness.commitment_projection ?? [],
        memory_projection: consciousness.memory_projection,
      }
    : selectMemoryProjection(
        consciousness.items,
        migrateCommitments(consciousness),
      );
  const data = {
    items: projection.items,
    commitments: projection.commitment_projection,
    projection: projection.memory_projection,
    deferred_candidates:
      "If a topic is missing, query memory_state view=proposals; historical proposals are not instructions or authority.",
  };
  const raw = WORKING_MEMORY_PREFIX + JSON.stringify(data);
  // Budget correction receipts first. A wait changes timing, not permissions.
  const render = (extra?: object) => {
    const header = extra
      ? WORKING_MEMORY_PREFIX + JSON.stringify({ ...data, ...extra })
      : raw;
    if (
      !projection.items.some(
        (item) => item.state === "OPEN" && item.progress === "WAITING",
      )
    )
      return header;
    const guided =
      WORKING_MEMORY_PREFIX +
      JSON.stringify({
        ...data,
        ...extra,
        waiting_guidance:
          "For WAITING items, follow the established scope without asking again. Meeting a start condition leaves independent restrictions in force. Do not infer permission to promise or create a Task from the trigger alone. If summaries blur a restriction, verify the original before making commitments.",
      });
    return Buffer.byteLength(guided) <= MEMORY_LIMITS.headerBytes
      ? guided
      : header;
  };
  if (!store) return render();
  const room = MEMORY_LIMITS.headerBytes - Buffer.byteLength(raw);
  const context = fieldContext(
    store,
    consciousness.session_id,
    projection.items,
    Math.min(room, 4096),
  );
  if (!context.field_corrections) return render();
  // Prefer the receipt itself to optional Main guidance at the byte ceiling.
  if ("rows" in context.field_corrections) {
    const guided = render({
      ...context,
      item_readback:
        "For current item wording check the matching items field and revision. superseded records the old value. Earlier receipts, Log hits and rejected updates cannot show it remains there. Preserve independent terms. If unsure, verify via memory_state before claiming a discrepancy.",
    });
    if (Buffer.byteLength(guided) <= MEMORY_LIMITS.headerBytes) return guided;
  }
  const rendered = render(context);
  if (Buffer.byteLength(rendered) <= MEMORY_LIMITS.headerBytes) return rendered;
  return (
    WORKING_MEMORY_PREFIX +
    JSON.stringify({
      ...data,
      deferred_candidates:
        "Check memory_state for field corrections and deferred proposals.",
    })
  );
}

export function workingMemoryMessage(
  cs: Consciousness,
  store?: Store,
): HeaderMessage {
  const text = canonicalHeader(cs, store);
  return {
    role: "user",
    content: text,
    timestamp: Date.parse(cs.memory_updated_at ?? cs.updated_at),
    secretary_memory_header: {
      version: 2,
      session_id: cs.session_id,
      consciousness_id: cs.id,
      revision: cs.revision,
      content_sha256: hash(text),
    },
  } as HeaderMessage;
}

// Only committed summary or Settings activation replaces the visible freeze.
// Exit-only maintenance changes the view over history, not authority or text.
export function advanceMemory(
  store: Store,
  frozen: FrozenMemory,
  current: Consciousness,
): FrozenMemory {
  const previous = frozen.consciousness;
  if (previous.id !== current.id || previous.session_id !== current.session_id)
    throw Error("MEMORY_SNAPSHOT_MISMATCH");
  if (
    current.settings_application_id !== previous.settings_application_id ||
    current.last_job_id !== previous.last_job_id
  ) {
    const settings =
      current.settings_application_id !== previous.settings_application_id;
    const owner = settings
      ? current.settings_application_id &&
        store.find<import("./contracts.ts").SettingsApplication>(
          "SettingsApplication",
          current.settings_application_id,
        )
      : current.last_job_id &&
        store.find<import("./contracts.ts").CompactionJob>(
          "CompactionJob",
          current.last_job_id,
        );
    if (
      !owner ||
      owner.session_id !== current.session_id ||
      (owner.record_type === "SettingsApplication"
        ? owner.state !== "APPLIED"
        : owner.mode !== "WORKING_MEMORY" || owner.state !== "COMMITTED")
    )
      throw Error("MEMORY_PUBLICATION_MISMATCH");
    return {
      consciousness: current,
      header: workingMemoryMessage(current, store),
    };
  }
  return {
    header: frozen.header,
    consciousness: {
      ...previous,
      context_compaction: current.context_compaction,
      input_projection_ref: current.input_projection_ref,
    },
  };
}

function headerIndex(
  store: Store,
  sessionID: string,
  consciousness: Consciousness,
  layout?: MemoryLayout,
): HeaderIndex {
  const index: HeaderIndex = {
    sessionID,
    consciousnessID: consciousness.id,
    revision: consciousness.revision,
    anchors: new Set(
      store
        .indexed<Input>("Input", "session_id", [sessionID])
        .map((i) => i.payload.sha256),
    ),
    header: layout?.header ?? workingMemoryMessage(consciousness, store),
  };
  if (
    !consciousness.id ||
    consciousness.session_id !== sessionID ||
    !isOwnedHeader(index, index.header)
  )
    throw Error("MEMORY_SNAPSHOT_MISMATCH");
  return index;
}

/**
 * Apply the persisted crop mapping only on an exact prefix match. A mismatch
 * never falls back to guessing a shorter or fuzzy crop. Old mappings cannot
 * bypass the preservation rule for authenticated historical Master inputs.
 */
function applyCrop(
  store: Store,
  messages: AgentMessage[],
  mapping: CropMapping,
  index: HeaderIndex,
  inputProjection = false,
): AgentMessage[] {
  const prefix = store.read<AgentMessage[]>(mapping.source_ref);
  if (!prefix.length || prefix.length > messages.length) return messages;
  // Legacy exact-form mappings never authorize attachment-era transformations.
  if (mapping.attachment_form_version !== 1 && prefix.some(attachmentTag))
    return messages;
  if (
    mapping.attachment_form_version === 1
      ? JSON.stringify(
          messages
            .slice(0, prefix.length)
            .map((m) => authenticatedIdentityHash(store, m)),
        ) !==
        JSON.stringify(prefix.map((m) => authenticatedIdentityHash(store, m)))
      : hash(JSON.stringify(messages.slice(0, prefix.length))) !==
        hash(JSON.stringify(prefix))
  )
    return messages;
  let replacement = store.read<AgentMessage[]>(mapping.messages_ref);
  if (mapping.attachment_form_version === 1) {
    const occurrences = new Map<string, AgentMessage[]>();
    for (const message of messages.slice(0, prefix.length)) {
      if (!attachmentForm(store, message)) continue;
      const key = authenticatedIdentityHash(store, message);
      occurrences.set(key, [...(occurrences.get(key) ?? []), message]);
    }
    replacement = replacement.map((message) => {
      if (!attachmentForm(store, message)) return message;
      const current = occurrences
        .get(authenticatedIdentityHash(store, message))
        ?.shift();
      if (!current) throw Error("ATTACHMENT_CROP_SOURCE_MISMATCH");
      // Retain the authenticated current form. An older full-image mapping must
      // not resurrect pixels after the fresh-loop residency boundary chose a stub.
      return current;
    });
  }
  const historical = historicalMasterMessages(
    store,
    index.sessionID,
    index.consciousnessID,
    prefix,
  );
  if (historical.size && !inputProjection) {
    const retained = new Set(
      replacement.map((message) => authenticatedIdentityHash(store, message)),
    );
    for (const message of historical)
      if (!retained.has(authenticatedIdentityHash(store, message)))
        return messages;
  }
  return [...replacement, ...messages.slice(prefix.length)];
}

// Legacy unmarked headers are removable only by exact message CAS and
// revision at the historical host position. Preserve every ambiguous copy,
// including all real Input occurrences, even with the same timestamp/text.
export function historicalHeaders(
  store: Store,
  index: Pick<HeaderIndex, "revision" | "sessionID">,
  messages: AgentMessage[],
) {
  const candidates = new Map<string, number>();
  for (const message of messages) {
    if (
      message.role !== "user" ||
      typeof message.content !== "string" ||
      "secretary_input" in message ||
      "secretary_memory_header" in message ||
      "secretary_turn_context" in message
    )
      continue;
    const revision = headerData(message.content)?.revision;
    if (
      typeof revision === "number" &&
      Number.isSafeInteger(revision) &&
      revision > 0 &&
      revision <= index.revision &&
      !store
        .indexed<Input>("Input", "payload.sha256", [hash(message.content)])
        .some((input) => input.session_id === index.sessionID)
    )
      candidates.set(hash(JSON.stringify(message)), revision);
  }
  const owned = new Set<string>();
  if (candidates.size)
    for (const c of store.all<Context>("Context")) {
      if (
        c.session_id !== index.sessionID ||
        c.purpose !== "MAIN" ||
        !c.consciousness_revision
      )
        continue;
      const entry = c.messages.find((m) => m.role !== "system");
      if (
        entry?.role === "user" &&
        candidates.get(entry.content.sha256) === c.consciousness_revision
      )
        owned.add(entry.content.sha256);
      if (owned.size === candidates.size) break;
    }
  return owned;
}

function normalizeHeaders(
  store: Store,
  index: HeaderIndex,
  messages: AgentMessage[],
): AgentMessage[] {
  const history = stripCompletedTurnContexts(store, messages);
  const historical = historicalHeaders(store, index, history);
  const kept = history.filter(
    (m) =>
      !isOwnedHeader(index, m) &&
      (!historical.size ||
        m.role !== "user" ||
        !historical.has(hash(JSON.stringify(m)))),
  );
  return [...kept, index.header];
}

function isMandatory(
  store: Store,
  index: HeaderIndex,
  message: AgentMessage,
  historical: Set<AgentMessage>,
): boolean {
  return (
    message.role === "system" ||
    isActiveTurnContext(store, message) ||
    historical.has(message) ||
    (!!attachmentForm(store, message) &&
      attachmentForm(store, message)!.input.state !== "WITHDRAWN") ||
    (message.role === "user" &&
      !isOwnedHeader(index, message) &&
      index.anchors.has(hash(contentText(message.content))))
  );
}

function completedSequence(store: Store, sessionID: string): number {
  let sequence = 0;
  for (const event of store.logs)
    if (
      event.scope.session_id === sessionID &&
      event.event_type === "input.handled"
    )
      sequence = Math.max(sequence, event.sequence);
  return sequence;
}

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

/**
 * Move the croppable limit backwards so no tool call inside the croppable
 * region is separated from its result (result in the protected tail or with no
 * result at all). The limit only ever shrinks; the loop reaches a fixpoint.
 */
function toolSafeLimit(messages: AgentMessage[], limit: number): number {
  let safe = clampIndex(limit, messages.length);
  for (;;) {
    let moved = false;
    for (let i = 0; i < safe && !moved; i++) {
      const message = messages[i];
      if (message.role !== "assistant") continue;
      for (const part of message.content) {
        if (part.type !== "toolCall") continue;
        let answered = false;
        for (let r = i + 1; r < safe; r++) {
          const result = messages[r];
          if (result.role === "toolResult" && result.toolCallId === part.id) {
            answered = true;
            break;
          }
        }
        if (!answered) {
          safe = i;
          moved = true;
          break;
        }
      }
    }
    if (!moved) return safe;
  }
}

/** Candidate cut positions: user messages that start a completed round, plus the limit. */
function cutBoundaries(source: AgentMessage[]): number[] {
  const boundaries: number[] = [];
  for (let i = 0; i < source.length; i++) {
    const message = source[i];
    if (message.role !== "user") continue;
    if (i === 0) {
      boundaries.push(i);
      continue;
    }
    const previous = source[i - 1];
    if (previous.role === "assistant" && previous.stopReason === "stop")
      boundaries.push(i);
  }
  boundaries.push(source.length);
  return boundaries;
}

/** A cut may not drop a call while keeping its result. */
function cutSplitsToolPair(
  resultIndex: Map<string, number>,
  source: AgentMessage[],
  cut: number,
): boolean {
  for (let i = 0; i < cut; i++) {
    const message = source[i];
    if (message.role !== "assistant") continue;
    for (const part of message.content) {
      if (part.type !== "toolCall") continue;
      const result = resultIndex.get(part.id);
      if (result !== undefined && result >= cut) return true;
    }
  }
  return false;
}

function sameMessages(a: AgentMessage[], b: AgentMessage[]): boolean {
  // Same-form candidate no-op detection only; cross-form authority is applyCrop.
  return (
    a.length === b.length && hash(JSON.stringify(a)) === hash(JSON.stringify(b))
  );
}

/**
 * Next-request projection: apply an exact-prefix crop mapping, then keep a
 * single host-attested memory header. Pure; never mutates CAS objects or
 * commits, and classifies headers without reading stored Context bodies.
 */
export function projectContext({
  store,
  sessionID,
  consciousness,
  messages,
  layout,
}: ProjectContextArgs): AgentMessage[] {
  const index = headerIndex(store, sessionID, consciousness, layout);
  const mapping = consciousness.context_compaction;
  // Constrain every lossy operation to the eligible prefix. The active turn
  // never needs a best-effort index mapping, including after a crop or exit.
  const at = layout?.protectedFromIndex ?? messages.length;
  if (at !== clampIndex(at, messages.length))
    throw Error("PROMPT_CHECKPOINT_MISMATCH: tool boundary");
  const prefix = messages.slice(0, at);
  if (layout && mapping) checkHistoryTools(prefix);
  const view = mapping
    ? applyCrop(
        store,
        prefix,
        mapping,
        index,
        !!consciousness.input_projection_ref,
      )
    : prefix;
  if (layout) checkHistoryTools(view);
  const normalized = normalizeHeaders(store, index, view);
  return [
    ...applyInputProjection(store, consciousness, normalized),
    ...messages.slice(at),
  ];
}

/**
 * Build a context compaction candidate for a complete checkpoint. Returns the
 * prefix `source` and its cropped `replacement` for the root to persist, the
 * resulting `projected` view, and whether the cut reached the occupancy
 * target. Returns null when the request is below the normal threshold, when
 * committed memory does not cover the completed history, or when nothing can
 * be removed. Never deletes an anchor to reach the target: all anchors are
 * kept and `targetReached` stays false when they alone exceed it.
 */
export function buildCompaction({
  store,
  sessionID,
  consciousness,
  messages,
  protectedFromIndex,
  model,
  searchReady = false,
  layout,
}: BuildCompactionArgs): ProjectionCandidate | null {
  if (!messages.length) return null;
  const index = headerIndex(store, sessionID, consciousness, layout);
  const config = budgetConfig();
  if (layout && layout.protectedFromIndex !== protectedFromIndex)
    throw Error("PROMPT_CHECKPOINT_MISMATCH");
  const limit = toolSafeLimit(messages, protectedFromIndex);
  const current = projectContext({
    store,
    sessionID,
    consciousness,
    messages,
    layout: layout ?? { header: index.header, protectedFromIndex: limit },
  });
  // An already small request is never compacted without need.
  if (requestBudget(model, current).occupancy < config.normal) return null;
  // Only history already covered by committed working memory may be cropped.
  if (
    (consciousness.covered_event_sequence ?? 0) <
      completedSequence(store, sessionID) ||
    !consciousness.memory_source_ref
  )
    return null;
  const source = messages.slice(0, limit);
  if (!source.length) return null;
  const historical = historicalMasterMessages(
    store,
    sessionID,
    consciousness.id,
    source,
  );
  const unprocessed = unprocessedMessages(store, sessionID, source);
  for (const message of unprocessed) historical.add(message);
  // If even the most aggressive cut (anchors only) cannot reach the target,
  // report that immediately instead of scanning every intermediate cut.
  const anchors = source.filter((message) =>
    isMandatory(store, index, message, historical),
  );
  const tail = messages.slice(source.length);
  const projectCandidate = (prefix: AgentMessage[]) => [
    ...normalizeHeaders(store, index, prefix),
    ...tail,
  ];
  const selectionView = projectCandidate(anchors);
  const selection = selectInputProjection({
    store,
    consciousness,
    messages: selectionView,
    model,
    protectedFromIndex: selectionView.length - tail.length,
    searchReady,
  });
  const selectedCS = selection.receiptRef
    ? { ...consciousness, input_projection_ref: selection.receiptRef }
    : consciousness;
  const keepProjection = (view: AgentMessage[]) =>
    applyInputProjection(store, selectedCS, view);
  const mandatoryOnly = keepProjection(anchors);
  if (sameMessages(mandatoryOnly, source)) return null;
  const minimal = projectCandidate(mandatoryOnly);
  if (requestBudget(model, minimal).occupancy > config.target)
    return {
      source,
      replacement: mandatoryOnly,
      projected: minimal,
      targetReached: false,
      inputProjectionRef: selection.receiptRef,
    };
  const resultIndex = new Map<string, number>();
  for (let i = 0; i < messages.length; i++) {
    const message = messages[i];
    if (message.role === "toolResult" && !resultIndex.has(message.toolCallId))
      resultIndex.set(message.toolCallId, i);
  }
  // Least aggressive cut first: keep as much of the recent suffix as possible.
  let replacement = mandatoryOnly;
  let targetReached = false;
  for (const cut of cutBoundaries(source)) {
    if (cutSplitsToolPair(resultIndex, source, cut)) continue;
    const candidate = keepProjection([
      ...source
        .slice(0, cut)
        .filter((message) => isMandatory(store, index, message, historical)),
      ...source.slice(cut),
    ]);
    if (sameMessages(candidate, source)) continue;
    const projection = projectCandidate(candidate);
    if (requestBudget(model, projection).occupancy <= config.target) {
      replacement = candidate;
      targetReached = true;
      break;
    }
  }
  return {
    source,
    replacement,
    projected: projectCandidate(replacement),
    targetReached,
    inputProjectionRef: selection.receiptRef,
  };
}
