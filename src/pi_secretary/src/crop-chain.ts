import { activationNotice } from "./settings-notice.ts";
import { isDeepStrictEqual as equal } from "node:util";
import { hash, type Store, type Stored } from "./store.ts";
import type {
  Session,
  CompactionJob,
  Consciousness,
  Context,
  MainPromptSnapshot,
  Input,
  SettingsApplication,
  OperationLogRecord,
  ObjectRef,
} from "./contracts.ts";
import type { AgentMessage } from "./model.ts";
import type { SettingsSource } from "./settings-memory.ts";
import type { HardToolPlan } from "./hard-tool-result.ts";
import { atPublication } from "./crop-boundary.ts";
import {
  requireCrop,
  sameBytes,
  validatePublication,
  type CropOwner,
  type CropRules,
} from "./crop-publication.ts";
import { checkTurn } from "./check-turn.ts";
import {
  attachmentForm,
  attachmentTag,
  projectAttachmentResidency,
} from "./attachment-form.ts";
import { applyInputProjection } from "./input-projection.ts";
import { isVerifiedMemoryHeader } from "./context-memory.ts";

type Frame = Store["projectionFrames"][number];
type Chain = {
  session?: Session;
  cs?: Consciousness;
  attached: boolean;
  tracked: boolean;
};
type Anchor = {
  sequence: number;
  digest: string;
  mapping: string;
  ownerRef?: ObjectRef;
  state: Chain;
};
const cache = new WeakMap<Store, Map<string, Anchor>>();

function change<T extends Stored>(
  store: Store,
  frame: Frame,
  type: T["record_type"],
  id: string,
) {
  const mutation = frame.mutations.find(
    (m) => m.object_type === type && m.object_id === id,
  );
  return mutation && store.read<T>(mutation.snapshot);
}

function checkpoint(store: Store, session: Session) {
  const context =
    session.last_context_id &&
    store.get<Context>("Context", session.last_context_id);
  requireCrop(
    context &&
      context.revision === 1 &&
      context.purpose === "MAIN" &&
      context.session_id === session.id &&
      context.capture_kind === "CHECKPOINT",
  );
  const frame =
    store.projectionFrames[store.firstSequence("Context", context.id) - 1];
  const digest = hash(JSON.stringify(context));
  requireCrop(
    frame &&
      frame.mutations.some(
        (m) =>
          m.object_type === "Context" &&
          m.object_id === context.id &&
          m.snapshot.sha256 === digest,
      ) &&
      frame.log_records.filter(
        (e) =>
          e.event_type === "model.context" &&
          e.scope.session_id === session.id &&
          e.payload.sha256 === digest,
      ).length === 1,
  );
  const raw = store.read<AgentMessage[]>(context.raw_context);
  requireCrop(
    context.messages.length === raw.length &&
      context.messages.every(
        (m, i) => m.content.sha256 === hash(JSON.stringify(raw[i])),
      ),
  );
  const owner = change<Session>(store, frame, "Session", session.id);
  if (owner?.last_context_id !== context.id) {
    const id = context.settings_application_id;
    const app =
      id && store.find<SettingsApplication>("SettingsApplication", id);
    requireCrop(
      app &&
        app.state === "APPLIED" &&
        app.session_id === session.id &&
        app.context_id === context.id,
    );
  }
  if (session.active_loop_id && context.loop_id === session.active_loop_id) {
    requireCrop(
      context.protected_from_index !== undefined &&
        equal(context.input_ids, session.claimed_input_ids),
    );
    checkTurn(
      store,
      store.get<MainPromptSnapshot>(
        "MainPromptSnapshot",
        session.active_loop_id,
      ),
      session.claimed_input_ids.map((id) => store.get<Input>("Input", id)),
      raw,
      context.protected_from_index,
      true,
    );
  }
  return context;
}
function ownerAt(store: Store, state: Chain): CropOwner {
  const { session, cs, attached } = state;
  requireCrop(
    session &&
      cs &&
      cs.id === session.consciousness_id &&
      session.id === cs.session_id,
  );
  return { session, cs, attached, checkpoint: checkpoint(store, session) };
}
function materialized(store: Store, owner: CropOwner, rules: CropRules) {
  return rules
    .history(
      store,
      owner,
      store.read<AgentMessage[]>(owner.checkpoint.raw_context),
      true,
    )
    .filter((m) => m.role !== "system" && !isVerifiedMemoryHeader(store, m));
}

// A fresh loop replaces the system and stores the *projected* history. A
// checkpoint in the same loop must still have the same original prefix.
function followCheckpoint(
  store: Store,
  frame: Frame,
  prior: Chain,
  next: Chain,
  rules: CropRules,
) {
  const session = next.session!;
  const before = atPublication(store, frame.sequence - 1),
    after = atPublication(store, frame.sequence);
  const previous = ownerAt(before, prior);
  const context = checkpoint(after, session);
  requireCrop(after.firstSequence("Context", context.id) === frame.sequence);
  const raw = after.read<AgentMessage[]>(context.raw_context);
  const old = before.read<AgentMessage[]>(previous.checkpoint.raw_context);
  const withdrawal = frame.log_records.find(
    (e) =>
      e.event_type === "input.withdrawn" && e.scope.session_id === session.id,
  );
  if (withdrawal) {
    const input = after.read<Input>(withdrawal.payload);
    requireCrop(
      input.state === "WITHDRAWN" &&
        input.loop_id === context.loop_id &&
        !session.active_loop_id &&
        prior.session!.active_loop_id === context.loop_id &&
        input.session_id === session.id &&
        equal(change<Input>(store, frame, "Input", input.id), input) &&
        withdrawal.actor === "MASTER_UI",
    );
    const i = old.findIndex((m) => attachmentTag(m)?.input_id === input.id);
    const pos = i === -1 ? old.length : i;
    requireCrop(
      raw.length === pos + 1 &&
        sameBytes(raw.slice(0, pos), old.slice(0, pos)) &&
        attachmentForm(after, raw[pos])?.mode === "withdrawn" &&
        attachmentTag(raw[pos])?.input_id === input.id &&
        old
          .slice(pos + 1)
          .every(
            (m) =>
              m.role === "assistant" &&
              ["error", "aborted"].includes(m.stopReason) &&
              m.content.every((p) =>
                p.type === "text"
                  ? !p.text
                  : p.type === "thinking" && !p.thinking,
              ),
          ),
    );
    return;
  }
  requireCrop(
    context.loop_id === session.active_loop_id &&
      context.protected_from_index !== undefined,
  );
  const at = context.protected_from_index;
  if (previous.checkpoint.loop_id === context.loop_id) {
    requireCrop(
      previous.checkpoint.protected_from_index === at &&
        sameBytes(raw.slice(0, at), old.slice(0, at)),
    );
    return;
  }
  const expected = projectAttachmentResidency(
    before,
    materialized(before, previous, rules),
    previous.checkpoint.loop_id,
  );
  requireCrop(sameBytes(expected, raw.slice(1, at)));
  next.attached = false;
}

// Clearing a mapping is itself a publication. The Settings source retains
// the materialized history, and its new Context may apply only ordinary exits.
function resetSettings(
  store: Store,
  frame: Frame,
  prior: Chain,
  next: Chain,
  rules: CropRules,
) {
  const cs = next.cs!,
    session = next.session!;
  const before = atPublication(store, frame.sequence - 1),
    after = atPublication(store, frame.sequence);
  const owner = ownerAt(before, prior);
  const id = cs.settings_application_id;
  const app =
    id && change<SettingsApplication>(store, frame, "SettingsApplication", id);
  requireCrop(
    app &&
      app.state === "APPLIED" &&
      app.session_id === session.id &&
      app.context_id === session.last_context_id &&
      app.source_ref &&
      !cs.context_compaction &&
      cs.revision === owner.cs.revision + 1 &&
      equal(cs.input_projection_ref, app.input_projection_ref),
  );
  const source = store.read<SettingsSource>(app.source_ref);
  const retained = materialized(before, owner, rules);
  requireCrop(
    source.context_id === owner.checkpoint.id &&
      equal(source.consciousness, owner.cs) &&
      source.retained_ref &&
      sameBytes(store.read(source.retained_ref), retained),
  );
  const context = checkpoint(after, session);
  const raw = store.read<AgentMessage[]>(context.raw_context);
  requireCrop(
    context.settings_application_id === id &&
      context.consciousness_revision === cs.revision &&
      raw[0]?.role === "system" &&
      after.get<MainPromptSnapshot>("MainPromptSnapshot", context.loop_id)
        .system_message.sha256 === hash(JSON.stringify(raw[0])) &&
      raw[1]?.role === "user" &&
      sameBytes(raw[1], {
        role: "user",
        timestamp: raw[1].timestamp,
        content: activationNotice(id, source.changes),
      }) &&
      isVerifiedMemoryHeader(after, raw.at(-1)) &&
      sameBytes(raw.slice(2, -1), applyInputProjection(after, cs, retained)),
  );
  next.attached = false;
}

function walk(store: Store, sessionID: string, csID: string, rules: CropRules) {
  let bySession = cache.get(store);
  if (!bySession) cache.set(store, (bySession = new Map()));
  const anchor = bySession.get(sessionID);
  requireCrop(!anchor?.state.cs || anchor.state.cs.id === csID);
  let state: Chain = anchor?.state ?? { attached: false, tracked: false };
  let ownerRef = anchor?.ownerRef;
  if (anchor) {
    const original = ownerRef && store.read<Consciousness>(ownerRef);
    requireCrop(
      anchor.digest === store.journalDigestAt(anchor.sequence) &&
        anchor.mapping ===
          hash(JSON.stringify(original?.context_compaction ?? null)) &&
        equal(state.cs, original),
    );
  }
  for (let i = anchor?.sequence ?? 0; i < store.sequence; i++) {
    const frame = store.projectionFrames[i];
    requireCrop(frame.sequence === i + 1);
    const session = change<Session>(store, frame, "Session", sessionID);
    const mutation = frame.mutations.find(
      (m) => m.object_type === "Consciousness" && m.object_id === csID,
    );
    const cs = mutation && store.read<Consciousness>(mutation.snapshot);
    if (mutation) ownerRef = mutation.snapshot;
    const job = frame.mutations.some(
      (m) =>
        m.object_type === "CompactionJob" &&
        m.object_id === state.cs?.context_compaction?.job_id,
    );
    requireCrop(!job);
    const outcome = frame.log_records.find(
      (e) =>
        e.event_type === "context.hard_limit" &&
        e.scope.session_id === sessionID,
    );
    if (!session && !cs && !outcome) continue;
    const next: Chain = {
      ...state,
      session: session ?? state.session,
      cs: cs ?? state.cs,
    };
    requireCrop(
      (!session || session.consciousness_id === csID) &&
        (!cs || cs.session_id === sessionID),
    );
    const newMap =
      cs &&
      !equal(
        cs.context_compaction ?? null,
        state.cs?.context_compaction ?? null,
      );
    const changedOwner =
      cs && cs.settings_application_id !== state.cs?.settings_application_id;
    const moved =
      session && session.last_context_id !== state.session?.last_context_id;
    if (outcome && !newMap) {
      requireCrop(!moved && !changedOwner && !cs);
      const boundary = atPublication(store, i);
      const records = frame.mutations
        .filter((m) => m.object_type === "CompactionJob")
        .map((m) => store.read<CompactionJob>(m.snapshot));
      validatePublication(
        store,
        boundary,
        ownerAt(boundary, state),
        records,
        frame.log_records,
        frame.sequence,
        rules,
      );
    }
    if (newMap && cs.context_compaction) {
      requireCrop(!moved && !changedOwner);
      const boundary = atPublication(store, i);
      const owner = ownerAt(boundary, state);
      const records = frame.mutations
        .filter(
          (m) =>
            m.object_type === "CompactionJob" ||
            m.object_type === "Consciousness",
        )
        .map((m) => store.read<Stored>(m.snapshot));
      validatePublication(
        store,
        boundary,
        owner,
        records,
        frame.log_records,
        frame.sequence,
        rules,
      );
      next.attached = true;
      next.tracked = true;
    } else if (state.tracked && changedOwner) {
      requireCrop(moved && !outcome);
      resetSettings(store, frame, state, next, rules);
    } else {
      requireCrop(
        !newMap &&
          !(
            state.tracked &&
            cs &&
            !equal(cs.input_projection_ref, state.cs?.input_projection_ref)
          ),
      );
      if (state.tracked && moved)
        followCheckpoint(store, frame, state, next, rules);
    }
    state = next;
  }
  bySession.delete(sessionID);
  bySession.set(sessionID, {
    ownerRef,
    sequence: store.sequence,
    digest: store.digest,
    mapping: hash(JSON.stringify(state.cs?.context_compaction ?? null)),
    state,
  });
  if (bySession.size > 8) bySession.delete(bySession.keys().next().value!);
  return state;
}

export function verifiedOwner(
  store: Store,
  cs: Consciousness,
  rules: CropRules,
) {
  const state = walk(store, cs.session_id, cs.id, rules);
  requireCrop(
    equal(state.cs?.context_compaction ?? null, cs.context_compaction ?? null),
  );
  if (!state.tracked) return;
  const owner = ownerAt(store, state);
  requireCrop(
    equal(owner.cs.input_projection_ref, cs.input_projection_ref) &&
      owner.cs.id === cs.id &&
      sameBytes(owner.session, store.get<Session>("Session", cs.session_id)) &&
      sameBytes(owner.cs, store.get<Consciousness>("Consciousness", cs.id)),
  );
  return owner;
}

export function verifyPending(
  store: Store,
  records: Stored[],
  events: OperationLogRecord[],
  plans: HardToolPlan[],
  rules: CropRules,
) {
  const cs = records.find((r) => r.record_type === "Consciousness");
  const id =
    cs?.session_id ??
    events.find((e) => e.event_type === "context.hard_limit")?.scope.session_id;
  requireCrop(id);
  const boundary = atPublication(store, store.sequence);
  const session = boundary.get<Session>("Session", id);
  const state = walk(store, id, session.consciousness_id, rules);
  // The persisted JSON snapshot omits undefined optional properties. Check
  // exactly those bytes now, using the same reader as cold reconstruction.
  validatePublication(
    store,
    boundary,
    ownerAt(boundary, state),
    JSON.parse(JSON.stringify(records)) as Stored[],
    events,
    plans,
    rules,
  );
}
