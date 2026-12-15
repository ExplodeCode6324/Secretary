import { fieldContext } from "./memory-field-corrections.ts";
import { unprocessedMessages } from "./maintenance-cycle.ts";
import { MEMORY_LIMITS, selectMemoryProjection } from "./memory-state.ts";
import {
  isActiveTurnContext,
  stripCompletedTurnContexts,
} from "./turn-context.ts";
import { attachmentForm, attachmentTag } from "./attachment-form.ts";
import {
  applyInputProjection,
  selectInputProjection,
  verifyReceiptTransition,
} from "./input-projection.ts";
import { contentText } from "@earendil-works/pi-ai";
import type { Api, Model } from "@earendil-works/pi-ai";
import type { AgentMessage } from "./model.ts";
import type { Consciousness, Context, Input, Session } from "./contracts.ts";
import { budgetConfig, requestBudget } from "./budget.ts";
import { migrateCommitments } from "./memory.ts";
import { historicalMasterMessages } from "./historical-inputs.ts";
import { hash, type Store, type Stored } from "./store.ts";
import { originalHardTool, type HardToolPlan } from "./hard-tool-result.ts";
import { selectHardCap, type HardCapArgs } from "./context-hard-cap.ts";
import { verifiedOwner, verifyPending } from "./crop-chain.ts";
import { requireCrop, sameBytes, type CropRules } from "./crop-publication.ts";
import { checkHistoryTools } from "./history-tools.ts";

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
  budgetOptions?: import("./budget.ts").BudgetOptions;
  replacementHeader?: HeaderMessage;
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

// A mapping is applied only while the raw prefix is still present. A new
// loop's attachment transformations are verified at its checkpoint transition.
function applyCrop(
  store: Store,
  messages: AgentMessage[],
  mapping: CropMapping,
) {
  const source = store.read<AgentMessage[]>(mapping.source_ref);
  requireCrop(
    source.length && sameBytes(source, messages.slice(0, source.length)),
  );
  const replacement = store.read<AgentMessage[]>(mapping.messages_ref);
  for (const m of replacement) if (attachmentTag(m)) attachmentForm(store, m);
  return replacement.concat(messages.slice(source.length));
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

export { checkHistoryTools } from "./history-tools.ts";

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

// Build and verify from the same set of legal cut points. Published choices
// remain valid if the estimator or operator's preferred window changes.
function ordinaryCuts(
  store: Store,
  index: HeaderIndex,
  history: AgentMessage[],
) {
  const protectedMessages = historicalMasterMessages(
    store,
    index.sessionID,
    index.consciousnessID,
    history,
  );
  const original = history.map((m) =>
    originalHardTool(store, index.sessionID, m),
  );
  const pinned = unprocessedMessages(store, index.sessionID, original);
  original.forEach((m, i) => {
    if (pinned.has(m)) protectedMessages.add(history[i]);
  });
  const keep = (m: AgentMessage) =>
    isMandatory(store, index, m, protectedMessages);
  const anchors = history.filter(keep);
  function* candidates() {
    for (const cut of cutBoundaries(history)) {
      // A boundary follows a complete reply or ends a validated history.
      yield history.slice(0, cut).filter(keep).concat(history.slice(cut));
    }
  }
  return { anchors, candidates };
}

const rules: CropRules = {
  history(store, owner, source, normalized) {
    const { cs, attached } = owner;
    const view = attached
      ? applyCrop(store, source, cs.context_compaction!)
      : source;
    if (!normalized) return view;
    // Only the header's position matters. Historical proof must never
    // re-render current mutable corrections or depend on today's World.
    const index = headerIndex(store, cs.session_id, cs, {
      header: workingMemoryMessage(cs),
      protectedFromIndex: source.length,
    });
    const prefix = normalizeHeaders(store, index, view).slice(0, -1);
    return applyInputProjection(store, cs, prefix);
  },
  ordinary(store, owner, cs, source, replacement) {
    const prior = owner.cs;
    requireCrop(
      prior.memory_source_ref &&
        (prior.covered_event_sequence ?? 0) >=
          completedSequence(store, prior.session_id),
    );
    store.bytes(prior.memory_source_ref);
    verifyReceiptTransition(store, prior, cs);
    const projected = rules.history(store, owner, source, true);
    const index = headerIndex(store, cs.session_id, cs, {
      header: workingMemoryMessage(cs),
      protectedFromIndex: source.length,
    });
    // P12 retained some host-only carriers in ordinary replacements. Both
    // forms require the very same receipts, sources and full protocol groups.
    const raw = rules.history(store, owner, source, false);
    for (const history of sameBytes(raw, projected)
      ? [projected]
      : [projected, raw]) {
      checkHistoryTools(history);
      for (const cut of ordinaryCuts(store, index, history).candidates())
        if (sameBytes(applyInputProjection(store, cs, cut), replacement))
          return;
    }
    throw Error("CONTEXT_CROP_UNPROVEN_CUT");
  },
};

export function verifyCropPublication(
  store: Store,
  changes: Stored[],
  events: import("./contracts.ts").OperationLogRecord[],
  plans: HardToolPlan[] = [],
) {
  verifyPending(store, changes, events, plans, rules);
}

/** Authenticate publication and the current owner, then apply exactly one
 * mapping, the host layout and ordinary receipts before appending the tail. */
export function projectContext(args: ProjectContextArgs): AgentMessage[] {
  const { store, sessionID, consciousness, messages, layout } = args;
  const index = headerIndex(store, sessionID, consciousness, layout);
  const owner = verifiedOwner(store, consciousness, rules);
  const checkpoint = owner?.checkpoint;
  const boundary =
    checkpoint && owner.session.active_loop_id === checkpoint.loop_id
      ? checkpoint.protected_from_index
      : checkpoint?.messages.length;
  const at = layout?.protectedFromIndex ?? boundary ?? messages.length;
  if (at !== clampIndex(at, messages.length))
    throw Error("PROMPT_CHECKPOINT_MISMATCH: tool boundary");
  const prefix = messages.slice(0, at);
  if (layout) checkHistoryTools(prefix);
  if (checkpoint) {
    requireCrop(
      boundary === at &&
        checkpoint.messages
          .slice(0, at)
          .every(
            (m, i) => m.content.sha256 === hash(JSON.stringify(prefix[i])),
          ),
    );
  }
  const view = owner?.attached
    ? applyCrop(store, prefix, consciousness.context_compaction!)
    : prefix;
  if (layout) checkHistoryTools(view);
  return [
    ...applyInputProjection(
      store,
      consciousness,
      normalizeHeaders(store, index, view),
    ),
    ...messages.slice(at),
  ];
}

/** Compare a proposed selection before persistence. This helper has no
 * publication authority. Live requests always pass through projectContext. */
export function projectCropCandidate(
  args: ProjectContextArgs,
  candidate: ProjectionCandidate,
): AgentMessage[] {
  const { store, sessionID, consciousness, messages, layout } = args;
  const at = layout?.protectedFromIndex ?? candidate.source.length;
  requireCrop(
    candidate.source.length === at &&
      sameBytes(candidate.source, messages.slice(0, at)),
  );
  checkHistoryTools(candidate.source);
  checkHistoryTools(candidate.replacement);
  const index = headerIndex(store, sessionID, consciousness, layout);
  const cs = candidate.inputProjectionRef
    ? { ...consciousness, input_projection_ref: candidate.inputProjectionRef }
    : consciousness;
  return [
    ...applyInputProjection(
      store,
      cs,
      normalizeHeaders(store, index, candidate.replacement),
    ),
    ...messages.slice(at),
  ];
}

function start(args: BuildCompactionArgs) {
  const {
    store,
    sessionID,
    consciousness,
    messages,
    layout,
    protectedFromIndex,
  } = args;
  if (layout && layout.protectedFromIndex !== protectedFromIndex)
    throw Error("PROMPT_CHECKPOINT_MISMATCH");
  const index = headerIndex(store, sessionID, consciousness, layout);
  const limit = layout
    ? protectedFromIndex
    : toolSafeLimit(messages, protectedFromIndex);
  const source = messages.slice(0, limit),
    tail = messages.slice(limit);
  const current = projectContext({
    ...args,
    layout: layout ?? { header: index.header, protectedFromIndex: limit },
  });
  const history = current.slice(0, current.length - tail.length - 1);
  return { index, source, tail, current, history };
}

export function buildHardCap(args: HardCapArgs) {
  const { index, source, tail, current, history } = start(args);
  requireCrop(source.length === args.protectedFromIndex);
  if (args.basis === "MAIN_REQUEST") {
    const session = args.store.get<Session>("Session", args.sessionID);
    requireCrop(
      session.state === "RUNNING" &&
        session.active_loop_id &&
        session.last_context_id &&
        args.layout,
    );
    const checkpoint = args.store.get<Context>(
      "Context",
      session.last_context_id,
    );
    requireCrop(
      checkpoint.session_id === session.id &&
        checkpoint.loop_id === session.active_loop_id &&
        checkpoint.capture_kind === "CHECKPOINT" &&
        checkpoint.purpose === "MAIN" &&
        checkpoint.protected_from_index === args.protectedFromIndex &&
        sameBytes(args.store.read(checkpoint.raw_context), args.messages),
    );
  }
  return selectHardCap(args, history, current, (prefix) => [
    ...prefix,
    args.replacementHeader ?? index.header,
    ...tail,
  ]);
}

/** Ordinary eligibility, complete proof and 30% target stay independent of
 * the post-maintenance hard cap. Both compose over the prior applied view. */
export function buildCompaction(
  args: BuildCompactionArgs,
): ProjectionCandidate | null {
  const {
    store,
    sessionID,
    consciousness,
    messages,
    model,
    searchReady = false,
    budgetOptions,
  } = args;
  if (!messages.length) return null;
  const { index, source, tail, current, history } = start(args);
  const config = budgetConfig();
  const budget = (view: AgentMessage[]) =>
    requestBudget(model, view, budgetOptions);
  if (
    !source.length ||
    budget(current).occupancy < config.normal ||
    (consciousness.covered_event_sequence ?? 0) <
      completedSequence(store, sessionID) ||
    !consciousness.memory_source_ref
  )
    return null;
  const { anchors, candidates } = ordinaryCuts(store, index, history);
  const project = (prefix: AgentMessage[]) => [
    ...prefix,
    args.replacementHeader ?? index.header,
    ...tail,
  ];
  const { receiptRef } = selectInputProjection({
    store,
    consciousness,
    messages: project(anchors),
    model,
    budgetOptions,
    protectedFromIndex: anchors.length + 1,
    searchReady,
  });
  const selected = receiptRef
    ? { ...consciousness, input_projection_ref: receiptRef }
    : consciousness;
  const apply = (prefix: AgentMessage[]) =>
    applyInputProjection(store, selected, prefix);
  const mandatory = apply(anchors);
  if (sameBytes(mandatory, history)) return null;
  const result = (
    replacement: AgentMessage[],
    targetReached: boolean,
  ): ProjectionCandidate => {
    checkHistoryTools(replacement);
    return {
      source,
      replacement,
      projected: project(replacement),
      targetReached,
      inputProjectionRef: receiptRef,
    };
  };
  if (budget(project(mandatory)).occupancy > config.target)
    return result(mandatory, false);
  for (const cut of candidates()) {
    const replacement = apply(cut);
    if (
      !sameBytes(replacement, history) &&
      budget(project(replacement)).occupancy <= config.target
    )
      return result(replacement, true);
  }
  return result(mandatory, false);
}
