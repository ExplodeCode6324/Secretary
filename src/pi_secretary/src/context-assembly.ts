import { assembleMainSystem } from "./main-system.ts";
import { attachmentTag } from "./attachment-form.ts";
import { putEvidence } from "./evidence.ts";
import { contentText } from "@earendil-works/pi-ai";
import { sameBytes } from "./crop-publication.ts";
import {
  assertRequestBudget,
  requestBudget,
  type BudgetOptions,
  type RequestBudget,
} from "./budget.ts";
import {
  pendingHardLimit,
  hardToken,
  mainScope,
  pressureBoundary,
} from "./hard-limit.ts";
import {
  buildCompaction,
  buildHardCap,
  verifyCropPublication,
  type ProjectionCandidate,
  advanceMemory,
  projectContext,
  workingMemoryMessage,
} from "./context-projection.ts";
import { readMemory } from "./context-memory.ts";
import { saveContext } from "./context.ts";
import type {
  CompactionJob,
  Consciousness,
  Context,
  MainPromptSnapshot,
} from "./contracts.ts";
import type { HostContext } from "./host-context.ts";
import { selectInputProjection } from "./input-projection.ts";
import { BASE_SYSTEM } from "./instructions.ts";
import { Agent, type AgentMessage } from "./model.ts";
import { base, hash, id, revise, type Stored } from "./store.ts";

type ContextAssemblyContext = Pick<
  HostContext,
  | "memory"
  | "model"
  | "project"
  | "scheduler"
  | "session"
  | "sessionID"
  | "store"
  | "stream"
  | "tools"
  | "world"
>;

export function history(this: ContextAssemblyContext): AgentMessage[] {
  const s = this.session;
  if (!s.last_context_id) return [];
  const c = this.store.get<Context>("Context", s.last_context_id);
  if (c.adapter_version !== "pi-0.87.0" || c.provider_profile !== this.model.id)
    throw Error("INCOMPATIBLE_CONTEXT");
  if (c.session_id !== this.sessionID || c.purpose !== "MAIN")
    throw Error("PROMPT_CHECKPOINT_MISMATCH");
  return this.project(this.store.read<AgentMessage[]>(c.raw_context));
}

// Idle projections estimate the next turn at the end of completed history.
// Active projections use the same frozen bytes as Main, including when a
// capacity block is relieved by maintenance outside the agent loop.
type CropContext = Pick<
  HostContext,
  "store" | "session" | "sessionID" | "world" | "model" | "project" | "memory"
>;

function layoutFor(
  host: CropContext,
  messages: AgentMessage[],
  cs: Consciousness,
) {
  const { store, session } = host;
  if (!session.active_loop_id)
    return {
      header: workingMemoryMessage(cs, store),
      protectedFromIndex: messages.length,
    };
  const snapshot = store.find<MainPromptSnapshot>(
    "MainPromptSnapshot",
    session.active_loop_id,
  );
  if (snapshot?.memory_layout_version !== 2)
    throw Error("MAIN_MEMORY_LAYOUT_UNSUPPORTED");
  const checkpoint = session.last_context_id
    ? store.get<Context>("Context", session.last_context_id)
    : undefined;
  const active = checkpoint?.loop_id === snapshot.id ? checkpoint : undefined;
  const { header } = advanceMemory(
    store,
    readMemory(store, session, active ?? snapshot),
    cs,
  );
  if (active && active.protected_from_index === undefined)
    throw Error("PROMPT_CHECKPOINT_MISMATCH");
  return {
    header,
    protectedFromIndex: active?.protected_from_index ?? messages.length,
  };
}

export function project(
  this: ContextAssemblyContext,
  messages: AgentMessage[],
): AgentMessage[] {
  const consciousness = this.memory();
  return projectContext({
    store: this.store,
    sessionID: this.sessionID,
    consciousness,
    layout: layoutFor(this, messages, consciousness),
    messages,
  });
}

function selection(
  host: CropContext,
  messages: AgentMessage[],
  eligible: number,
  budgetOptions: BudgetOptions,
) {
  const cs = host.memory();
  // Freeze the revision AND the timestamp used for the predicted idle header.
  const next = revise(cs, {});
  const search = host.world?.memorySearch;
  const indexedSequence =
    search?.state === "ready" ? search.indexedSequence : null;
  return {
    next,
    args: {
      store: host.store,
      sessionID: host.sessionID,
      consciousness: cs,
      messages,
      layout: layoutFor(host, messages, cs),
      replacementHeader: layoutFor(host, messages, next).header,
      protectedFromIndex: eligible,
      model: host.model,
      budgetOptions,
      indexedSequence,
      searchReady:
        indexedSequence !== null && indexedSequence >= host.store.sequence,
    },
  };
}

function publication(
  host: CropContext,
  next: Consciousness,
  candidate: ProjectionCandidate,
  before: RequestBudget,
) {
  const cs = host.memory();
  const sourceRef = putEvidence(host.store, candidate.source);
  const messagesRef = putEvidence(host.store, candidate.replacement);
  const job: CompactionJob = {
    schema_version: 1,
    record_type: "CompactionJob",
    ...base(),
    session_id: host.sessionID,
    state: "COMMITTED",
    base_revision: cs.revision,
    source_refs: [sourceRef],
    source_event_ids: [],
    covered_event_ids: [],
    candidate_ref: messagesRef,
    validation_errors: [],
    mode: "CONTEXT_COMPACTION",
    policy_id: before.policy_id,
    source_end_sequence: cs.covered_event_sequence ?? 0,
    target_reached: candidate.targetReached,
  };
  const changed: Consciousness = {
    ...next,
    ...(candidate.inputProjectionRef
      ? { input_projection_ref: candidate.inputProjectionRef }
      : {}),
    context_compaction: {
      ...(candidate.source.some(attachmentTag)
        ? { attachment_form_version: 1 as const }
        : {}),
      job_id: job.id,
      source_ref: sourceRef,
      messages_ref: messagesRef,
      source_end_sequence: cs.covered_event_sequence ?? 0,
    },
  };
  return { jobID: job.id, changes: [job, changed] as Stored[] };
}

function measured(
  host: CropContext,
  original: AgentMessage[],
  candidate: ProjectionCandidate,
  after: RequestBudget,
  options: BudgetOptions,
) {
  const view = host.project(original);
  if (
    !sameBytes(view, candidate.projected) ||
    !sameBytes(requestBudget(host.model, view, options), after)
  )
    throw Error("CONTEXT_CROP_PROJECTION_MISMATCH");
  return view;
}

export function crop(
  this: ContextAssemblyContext,
  original: AgentMessage[],
  eligible: number,
  options: BudgetOptions = {},
): AgentMessage[] {
  const { next, args } = selection(this, original, eligible, options);
  const candidate = buildCompaction(args);
  const current = this.project(original);
  if (!candidate) return current;
  const before = requestBudget(this.model, current, options),
    after = requestBudget(this.model, candidate.projected, options);
  if (after.estimated_tokens >= before.estimated_tokens) return current;
  const { changes, jobID } = publication(this, next, candidate, before);
  const events = [
    this.store.event("context.compacted", {
      job_id: jobID,
      before,
      after,
      target_reached: candidate.targetReached,
      reason: candidate.targetReached
        ? "TARGET_REACHED"
        : "PRESERVED_INPUT_OR_ACTIVE_PROTOCOL_EXCEEDS_TARGET",
    }),
  ];
  verifyCropPublication(this.store, changes, events);
  this.store.commit(changes, events);
  return measured(this, original, candidate, after, options);
}

// No asynchronous gap is permitted between selecting recoverable originals,
// validating their watermark and publishing the mapping and local refusal.
function hardCrop(
  host: CropContext,
  original: AgentMessage[],
  options: BudgetOptions,
  preparing: boolean,
) {
  const { store, session, sessionID } = host;
  const pending = pendingHardLimit(store, sessionID);
  if (!pending || session.state === "RECOVERY_BLOCKED")
    throw Error("CONTEXT_HARD_LIMIT_BINDING");
  const boundary = pressureBoundary(store, session);
  const { next, args } = selection(
    host,
    original,
    boundary.protected_from_index,
    options,
  );
  const candidate = buildHardCap({
    ...args,
    searchReady: args.indexedSequence !== null,
  });
  const {
    before,
    after,
    reasons,
    hard_inputs,
    reply_event_ids,
    continuation_event_ids,
    continuations,
    plans,
  } = candidate;
  const { changes, jobID } = candidate.changed
    ? publication(host, next, candidate, before)
    : { changes: [] as Stored[], jobID: null };
  const reached = after.estimated_tokens <= candidate.capTokens;
  const overflow = after.estimated_tokens > after.usable_input_tokens;
  const scope = mainScope(sessionID);
  const settings = store
    .events("settings.applied")
    .findLast(
      (e) =>
        e.sequence > pending.intent.sequence &&
        store.read<{ context_id: string }>(e.payload).context_id ===
          boundary.source_context_id,
    );
  const event = store.event(
    "context.hard_limit",
    {
      ...boundary,
      intent_event_id: pending.intent.event_id,
      indexed_sequence: args.indexedSequence,
      before,
      after,
      cap_tokens: candidate.capTokens,
      target_reached: candidate.targetReached,
      hard_limit_reached: reached,
      result: reached ? "REACHED" : "UNATTAINED",
      reasons,
      hard_inputs,
      reply_event_ids,
      continuation_event_ids,
      job_id: jobID,
      ...(!reached ? { sent: false } : {}),
      settings_capacity_blocked:
        !!settings &&
        !!store.read<{ capacity_blocked?: boolean }>(settings.payload)
          .capacity_blocked,
    },
    scope,
  );
  const events = [...continuations, event];
  // A live overflow still goes through durableStream's genuine, unsent
  // capacity refusal. A maintenance preview never creates a model event.
  const refuse = !reached && !(preparing && overflow);
  const priorBlock = pending.outcome && session.state === "CAPACITY_BLOCKED";
  const pinned =
    priorBlock &&
    store
      .eventsSince("context.hard_limit", pending.intent.sequence)
      .some(
        (e) =>
          e.scope.session_id === sessionID &&
          session.recovery_error === hardToken(e.event_id) &&
          store.read<{ intent_event_id: string }>(e.payload).intent_event_id ===
            pending.intent.event_id,
      );
  if (refuse && !pinned && !(priorBlock && overflow)) {
    let error = hardToken(event.event_id);
    if (overflow) {
      try {
        assertRequestBudget(host.model, candidate.projected, options);
      } catch (cause) {
        error = String(cause);
      }
    }
    changes.push(
      revise(session, {
        state: "CAPACITY_BLOCKED",
        recovery_error: error,
        model_blocked_call: null,
      }),
    );
    events.push(store.event("host.blocked", { error }, scope));
  }
  verifyCropPublication(store, changes, events, plans);
  const search = host.world?.memorySearch;
  if (
    store.sequence !== boundary.considered_journal_sequence ||
    (candidate.changed &&
      !(search?.state === "ready" && search.indexedSequence >= store.sequence))
  )
    throw Error("CROP_WATERMARK_MISMATCH");
  store.commit(changes, events);
  const projected = measured(host, original, candidate, after, options);
  return { projected, after, refuse };
}

export async function finishPressure(
  host: CropContext & Pick<HostContext, "crop">,
  original: AgentMessage[],
  options: BudgetOptions,
  preparing = false,
) {
  // A failed semantic summary still allows recall-safe projection. Missing
  // source evidence remains a recovery failure, even during cooldown.
  const job = host.store.latestWorkingMemoryJob(host.sessionID);
  if (
    job &&
    (job.state === "SUMMARIZING" || job.state === "FAILED") &&
    job.source_start_sequence === (host.memory().covered_event_sequence ?? 0)
  ) {
    for (const ref of job.source_refs) host.store.bytes(ref);
    for (const id of job.source_event_ids) {
      const event = host.store.eventById(id);
      if (
        !event ||
        event.scope.session_id !== host.sessionID ||
        event.event_type !== "main.message"
      )
        throw Error("SUMMARY_SOURCE_INTEGRITY_BLOCKED");
      host.store.bytes(event.payload);
    }
  }
  await host.world?.memorySearch?.catchUp();
  const boundary = pressureBoundary(host.store, host.session);
  host.crop(original, boundary.protected_from_index, options);
  // An ordinary commit advances the journal. Its old search watermark
  // cannot authorize the subsequent hard selection.
  if (host.store.sequence !== boundary.considered_journal_sequence)
    await host.world?.memorySearch?.catchUp();
  if (
    host.session.last_context_id !== boundary.source_context_id ||
    host.session.active_loop_id !== boundary.loop_id
  )
    throw Error("CONTEXT_HARD_LIMIT_BINDING");
  return hardCrop(host, original, options, preparing);
}

export function prepareSettingsInputs(
  this: ContextAssemblyContext,
  applicationID: string,
  source: import("./settings-memory.ts").SettingsSource,
  messages: AgentMessage[],
  content: string,
) {
  const existing = this.store
    .all<MainPromptSnapshot>("MainPromptSnapshot")
    .find(
      (snapshot) =>
        snapshot.settings_application_id === applicationID &&
        snapshot.session_id === this.sessionID,
    );
  const system = existing
    ? this.store.read<AgentMessage>(existing.system_message)
    : new Agent({
        initialState: {
          model: this.model,
          systemPrompt: assembleMainSystem(
            this.store,
            content,
            this.scheduler.scopes.promptContext(),
          ).system,
          tools: this.tools(id()),
        },
        streamFn: this.stream,
      }).state.messages[0];
  const selected = selectInputProjection({
    store: this.store,
    consciousness: this.memory(),
    messages: [system, ...messages],
    model: this.model,
    protectedFromIndex: messages.length + 1,
    searchReady:
      this.world?.memorySearch?.state === "ready" &&
      this.world.memorySearch.indexedSequence >= this.store.sequence,
    pending: { id: applicationID, source },
  });
  return { ...selected, messages: selected.messages.slice(1) };
}

export function prepareSettingsContext(
  this: ContextAssemblyContext,
  applicationID: string,
  content: string,
  instructionsRevision: number,
  messages: AgentMessage[],
  memoryRevision: number,
) {
  const existing = this.store
    .all<MainPromptSnapshot>("MainPromptSnapshot")
    .find(
      (snapshot) =>
        snapshot.settings_application_id === applicationID &&
        snapshot.session_id === this.sessionID,
    );
  const loopID = existing?.id ?? id();
  const assembled = existing
    ? undefined
    : assembleMainSystem(
        this.store,
        content,
        this.scheduler.scopes.promptContext(),
      );
  const system = existing
    ? this.store.read<AgentMessage>(existing.system_message)
    : new Agent({
        streamFn: this.stream,
        initialState: {
          model: this.model,
          systemPrompt: assembled!.system,
          tools: this.tools(loopID),
        },
      }).state.messages[0];
  if (system.role !== "system") throw Error("SYSTEM_MESSAGE_MISSING");
  if (
    existing &&
    (existing.instructions_revision !== instructionsRevision ||
      hash(contentText(system.content)) !== existing.system_prompt_hash)
  )
    throw Error("SETTINGS_PROMPT_REPLAY_MISMATCH");
  const snapshot: MainPromptSnapshot = existing ?? {
    schema_version: 1,
    record_type: "MainPromptSnapshot",
    ...base(loopID),
    session_id: this.sessionID,
    base_prompt_version: hash(BASE_SYSTEM),
    instructions_revision: instructionsRevision,
    system_prompt_hash: hash(contentText(system.content)),
    system_message: this.store.put(system),
    settings_application_id: applicationID,
    recall_ref: this.store.put(assembled!.recall),
  };
  // Settings/restrictions can activate while retained source work blocks Main.
  // The caller records CAPACITY_BLOCKED; Main's dispatch gate still checks fit.
  if (!existing) this.store.commit([snapshot]);
  return saveContext(
    this.store,
    [this.store.read<AgentMessage>(snapshot.system_message), ...messages],
    { session_id: this.sessionID, task_id: null, execution_id: null },
    "MAIN",
    this.model.id,
    snapshot.id,
    this.model.contextWindow,
    { consciousnessRevision: memoryRevision, inputIDs: [] },
  );
}
