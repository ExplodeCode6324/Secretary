import { assembleMainSystem } from "./main-system.ts";
import { attachmentTag } from "./attachment-form.ts";
import { putEvidence } from "./evidence.ts";
import { contentText } from "@earendil-works/pi-ai";
import { requestBudget } from "./budget.ts";
import {
  buildCompaction,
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
import { base, hash, id, revise } from "./store.ts";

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
function layoutFor(
  host: ContextAssemblyContext,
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

export function crop(
  this: ContextAssemblyContext,
  original: AgentMessage[],
  eligible: number,
): AgentMessage[] {
  const cs = this.memory();
  const candidate = buildCompaction({
    store: this.store,
    sessionID: this.sessionID,
    consciousness: { ...cs, revision: cs.revision + 1 },
    messages: original,
    layout: layoutFor(this, original, cs),
    protectedFromIndex: eligible,
    model: this.model,
    searchReady:
      this.world?.memorySearch?.state === "ready" &&
      this.world.memorySearch.indexedSequence >= this.store.sequence,
  });
  if (!candidate) return this.project(original);
  const sourceRef = putEvidence(this.store, candidate.source),
    messagesRef = putEvidence(this.store, candidate.replacement);
  if (
    cs.context_compaction?.source_ref.sha256 === sourceRef.sha256 &&
    cs.context_compaction.messages_ref.sha256 === messagesRef.sha256
  )
    return this.project(original);
  const before = requestBudget(this.model, this.project(original)),
    after = requestBudget(this.model, candidate.projected);
  if (after.estimated_tokens >= before.estimated_tokens)
    return this.project(original);
  const job: CompactionJob = {
    schema_version: 1,
    record_type: "CompactionJob",
    ...base(),
    session_id: this.sessionID,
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
  this.store.commit(
    [
      job,
      revise(cs, {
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
      }),
    ],
    [
      this.store.event("context.compacted", {
        job_id: job.id,
        before,
        after,
        target_reached: candidate.targetReached,
        reason: candidate.targetReached
          ? "TARGET_REACHED"
          : "PRESERVED_INPUT_OR_ACTIVE_PROTOCOL_EXCEEDS_TARGET",
      }),
    ],
  );
  return this.project(original);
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
