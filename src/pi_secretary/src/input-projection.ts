import {
  completedProofs,
  proofSources,
  type CycleSource,
} from "./maintenance-cycle.ts";
import { isVerifiedTurnContextMessage } from "./turn-context.ts";
import { attachmentMessage, attachmentForm } from "./attachment-form.ts";
import {
  isHostNoticeMessage,
  environmentDelivery,
  handledEnvironmentText,
  plainInputMessage,
} from "./input-origin.ts";
import { contentText, type Api, type Model } from "@earendil-works/pi-ai";
import type { AgentMessage } from "./model.ts";
import type {
  Consciousness,
  Input,
  ObjectRef,
  CompactionJob,
  SettingsApplication,
} from "./contracts.ts";
import { hash, shapeDefinition, type Store } from "./store.ts";
import { requestBudget, budgetConfig } from "./budget.ts";
import {
  historicalMasterAnchors,
  historicalMasterText,
  historicalSubset,
} from "./historical-inputs.ts";
import type { SettingsSource } from "./settings-memory.ts";
import {
  authenticatedIdentityHash,
  typedMessageText,
} from "./attachment-form.ts";

export type CoverageSnapshot = {
  version: 1 | 2 | 3;
  session_id: string;
  journal_sequence: number;
  journal_digest: string;
  settings_application_id?: string;
  cycle_proof_refs?: ObjectRef[];
  environment_input_ids?: string[];
};
export type InputProjectionReceipt = {
  version: 1 | 2;
  session_id: string;
  policy_id: string;
  considered_journal_sequence: number;
  coverage_ref: ObjectRef;
  window_input_ids: string[];
  previous_receipt_ref?: ObjectRef | null;
};
export function inputWindowConfig() {
  const count = Number(process.env.SECRETARY_RECENT_INPUT_MAX_COUNT ?? 12);
  const ratio = Number(process.env.SECRETARY_RECENT_INPUT_BUDGET_RATIO ?? 0.15);
  if (
    !Number.isSafeInteger(count) ||
    count < 0 ||
    count > 100 ||
    !Number.isFinite(ratio) ||
    ratio < 0 ||
    ratio > 0.25 ||
    process.env.SECRETARY_RECENT_INPUT_MAX_COUNT?.trim() === "" ||
    process.env.SECRETARY_RECENT_INPUT_BUDGET_RATIO?.trim() === ""
  )
    throw Error("INPUT_WINDOW_CONFIG_INVALID");
  return { count, ratio };
}
export function inputMessage(
  store: Store,
  input: Input,
): Extract<AgentMessage, { role: "user" }> {
  if (input.attachments?.length)
    return attachmentMessage(store, input) as Extract<
      AgentMessage,
      { role: "user" }
    >;
  return plainInputMessage(input, store.bytes(input.payload).toString());
}
function inputs(store: Store, sessionID: string) {
  return store
    .indexed<Input>("Input", "session_id", [sessionID])
    .filter(
      (i) =>
        i.session_id === sessionID &&
        (i.producer === "MASTER" || i.producer === "ENVIRONMENT"),
    );
}
// Untagged legacy messages require a unique occurrence identity. Text alone is never authority.
export function identify(
  store: Store,
  sessionID: string,
  message: AgentMessage,
  proof?: {
    snapshot: CoverageSnapshot;
    source?: CycleSource;
    candidates: Set<string>;
  },
): Input | undefined {
  if (
    message.role !== "user" ||
    "secretary_memory_header" in message ||
    isVerifiedTurnContextMessage(store, message)
  )
    return;
  const tag = (
    message as unknown as {
      secretary_input?: {
        version: number;
        session_id: string;
        input_id: string;
        content_sha256: string;
      };
    }
  ).secretary_input;
  const form = attachmentForm(store, message);
  if (form) return form.input.session_id === sessionID ? form.input : undefined;
  const text = contentText(message.content);
  if (tag) {
    const input = store.find<Input>("Input", tag.input_id);
    if (
      tag.version === 1 &&
      tag.session_id === sessionID &&
      input?.session_id === sessionID &&
      !input.attachments?.length &&
      tag.content_sha256 === input.payload.sha256 &&
      hash(text) === input.payload.sha256 &&
      message.timestamp === Date.parse(input.received_at)
    ) {
      if (input.producer === "MASTER") return input;
      if (
        input.producer !== "ENVIRONMENT" ||
        (proof &&
          (!proof.candidates.has(input.id) ||
            proof.source?.extraction_key !== null))
      )
        return;
      const original =
        !proof && input.state === "CLAIMED"
          ? environmentDelivery(store, input)
          : handledEnvironmentText(
              store,
              input,
              proof?.snapshot.journal_sequence,
            );
      // Settings may use an occurrence key. Both paths need the exact tagged
      // main.message CAS, never the legacy fingerprint that omits the tag.
      if (
        original &&
        hash(JSON.stringify(message)) === original.message.payload.sha256 &&
        (!proof ||
          proof.source?.id === original.message.event_id ||
          /^[a-f0-9]{64}:[1-9][0-9]*$/.test(proof.source?.id ?? ""))
      )
        return input;
    }
    return;
  }
  const candidates = store
    .indexed<Input>("Input", "payload.sha256", [hash(text)])
    .filter(
      (i) =>
        i.session_id === sessionID &&
        !i.attachments?.length &&
        i.payload.sha256 === hash(text) &&
        Date.parse(i.received_at) === message.timestamp,
    );
  if (candidates.length === 1 && candidates[0].producer === "MASTER")
    return candidates[0];
}
function verifySnapshot(store: Store, value: CoverageSnapshot) {
  shapeDefinition("InputCoverageSnapshot", value);
  const digest =
    value.journal_sequence === 0
      ? "0".repeat(64)
      : store.projectionFrames.find(
          (f) => f.sequence === value.journal_sequence,
        )?.digest;
  if (digest !== value.journal_digest)
    throw Error("INPUT_COVERAGE_SOURCE_MISMATCH");
}
// Bound individual immutable coverage views; cumulative exits are cached separately.
const coverageCache = new WeakMap<Store, Map<string, Set<string>>>();
function coveredInputs(
  store: Store,
  snapshot: CoverageSnapshot,
  pending?: { id: string; source: SettingsSource },
): Set<string> {
  verifySnapshot(store, snapshot);
  if (
    snapshot.settings_application_id &&
    pending?.id !== snapshot.settings_application_id &&
    store.find<SettingsApplication>(
      "SettingsApplication",
      snapshot.settings_application_id,
    )?.state !== "APPLIED"
  )
    throw Error("INPUT_PROJECTION_OWNER_NOT_APPLIED");
  const key = hash(JSON.stringify(snapshot));
  let cache = coverageCache.get(store);
  if (!cache) coverageCache.set(store, (cache = new Map()));
  const cached = cache.get(key);
  if (cached) return cached;
  const result = new Set<string>();
  // Older snapshots deliberately stay MASTER-only. Their coverage minus
  // window calculation must never infer an exit for an unconsidered producer.
  const candidates = new Set(
    snapshot.version === 3 ? snapshot.environment_input_ids : [],
  );
  const observe = (message: AgentMessage, source?: CycleSource) => {
    const input = identify(store, snapshot.session_id, message, {
      snapshot,
      source,
      candidates,
    });
    if (input && input.state !== "WITHDRAWN") result.add(input.id);
  };
  if (snapshot.version === 2 || snapshot.version === 3) {
    for (const ref of snapshot.cycle_proof_refs ?? [])
      for (const source of proofSources(
        store,
        ref,
        snapshot.session_id,
        snapshot.journal_sequence,
      ))
        observe(store.read<AgentMessage>(source.message_ref), source);
    cache.set(key, result);
    if (cache.size > 256) cache.delete(cache.keys().next().value!);
    return result;
  }
  // Inspect immutable owner snapshots at the frozen boundary, never a mutable watermark alone.
  const owners = new Map<string, CompactionJob | SettingsApplication>();
  for (const frame of store.projectionFrames) {
    if (frame.sequence > snapshot.journal_sequence) break;
    for (const mutation of frame.mutations) {
      if (
        !["CompactionJob", "SettingsApplication"].includes(mutation.object_type)
      )
        continue;
      const owner = store.read<CompactionJob | SettingsApplication>(
        mutation.snapshot,
      );
      if (owner.session_id === snapshot.session_id) owners.set(owner.id, owner);
    }
  }
  const settingsEvidence = (source: SettingsSource) => {
    if (source.consciousness.session_id !== snapshot.session_id)
      throw Error("INVALID_INPUT_SETTINGS_COVERAGE");
    // Old sources without frozen extraction identities do not grant exit eligibility.
    if (!source.plan || !Array.isArray(source.extraction_messages)) return;
    const ref = source.refs.at(-1);
    if (!ref) throw Error("INVALID_INPUT_SETTINGS_COVERAGE");
    const raw = store
      .read<AgentMessage[]>(ref)
      .filter(
        (m) =>
          (m.role === "user" || m.role === "assistant") &&
          !isHostNoticeMessage(store, m) &&
          !!typedMessageText(store, m),
      );
    if (raw.length !== source.extraction_messages.length)
      throw Error("INVALID_INPUT_SETTINGS_COVERAGE");
    raw.forEach((message, index) => {
      const form = attachmentForm(store, message, source.attachment_boundary);
      if (form && !source.attachment_boundary)
        throw Error("INVALID_INPUT_SETTINGS_COVERAGE");
      const entry = source.extraction_messages[index];
      const event = store.eventById(entry.id);
      const exact = /^[a-f0-9]{64}:\d+$/.test(entry.id)
        ? authenticatedIdentityHash(store, message) === entry.id.slice(0, 64)
        : !!event &&
          event.event_type === "main.message" &&
          event.scope.session_id === snapshot.session_id &&
          event.sequence <= source.end_sequence &&
          authenticatedIdentityHash(
            store,
            store.read<AgentMessage>(event.payload),
          ) === authenticatedIdentityHash(store, message);
      if (
        !exact ||
        entry.role !== message.role ||
        entry.text !== typedMessageText(store, message)
      )
        throw Error("INVALID_INPUT_SETTINGS_COVERAGE");
      observe(message);
    });
    // Image-only inputs have summary metadata but deliberately no quote source.
    for (const message of store.read<AgentMessage[]>(ref)) {
      const form = attachmentForm(store, message, source.attachment_boundary);
      if (form) {
        if (!source.attachment_boundary)
          throw Error("INVALID_INPUT_SETTINGS_COVERAGE");
        observe(message);
      }
    }
  };
  for (const owner of owners.values()) {
    if (
      owner.record_type === "CompactionJob" &&
      owner.state === "COMMITTED" &&
      owner.mode === "WORKING_MEMORY" &&
      owner.candidate_ref
    ) {
      const evidence = new Set(
        owner.source_refs.flatMap((ref) =>
          store
            .read<AgentMessage[]>(ref)
            .map((m) => authenticatedIdentityHash(store, m)),
        ),
      );
      for (const eventID of owner.source_event_ids) {
        const event = store.eventById(eventID);
        if (
          !event ||
          event.event_type !== "main.message" ||
          event.scope.session_id !== snapshot.session_id ||
          event.sequence > (owner.source_end_sequence ?? 0)
        )
          throw Error("INVALID_INPUT_SUMMARY_COVERAGE");
        const message = store.read<AgentMessage>(event.payload);
        if (
          !evidence.has(authenticatedIdentityHash(store, message)) ||
          !owner.covered_event_ids.includes(eventID)
        )
          throw Error("INVALID_INPUT_SUMMARY_COVERAGE");
        observe(message);
      }
    } else if (
      owner.record_type === "SettingsApplication" &&
      owner.state === "APPLIED" &&
      owner.source_ref
    )
      settingsEvidence(store.read<SettingsSource>(owner.source_ref));
  }
  if (snapshot.settings_application_id) {
    if (pending?.id === snapshot.settings_application_id)
      settingsEvidence(pending.source);
    else {
      const app = store.find<SettingsApplication>(
        "SettingsApplication",
        snapshot.settings_application_id,
      );
      if (
        !app ||
        app.state !== "APPLIED" ||
        app.session_id !== snapshot.session_id ||
        !app.source_ref
      )
        throw Error("INPUT_PROJECTION_OWNER_NOT_APPLIED");
      settingsEvidence(store.read<SettingsSource>(app.source_ref));
    }
  }
  cache.set(key, result);
  if (cache.size > 256) cache.delete(cache.keys().next().value!);
  return result;
}
function receipt(
  store: Store,
  cs: Consciousness,
): InputProjectionReceipt | undefined {
  if (!cs.input_projection_ref) return;
  const value = store.read<InputProjectionReceipt>(cs.input_projection_ref);
  shapeDefinition("InputProjectionReceipt", value);
  if (value.session_id !== cs.session_id)
    throw Error("INPUT_PROJECTION_SESSION_MISMATCH");
  return value;
}
function rewrite(
  store: Store,
  sessionID: string,
  csID: string,
  messages: AgentMessage[],
  keep: (input: Input, index: number) => boolean,
  pending?: SettingsSource,
  identities = new Map<AgentMessage, Input | undefined>(),
): AgentMessage[] {
  const historical = pending
    ? new Map(
        messages
          .filter(
            (m) =>
              !pending.retained_ref &&
              pending.anchors.length > 0 &&
              m.role === "user" &&
              !("secretary_input" in m) &&
              m.content === historicalMasterText(pending.anchors),
          )
          .map((m) => [m, pending.anchors]),
      )
    : historicalMasterAnchors(store, sessionID, csID, messages);
  return messages.flatMap((message, index) => {
    const anchors = historical.get(message);
    if (anchors) {
      const selected = anchors.filter((a) =>
        keep(store.get<Input>("Input", a.input_id), index),
      );
      return selected.length
        ? [
            selected.length === anchors.length
              ? message
              : pending
                ? ({
                    ...message,
                    content: historicalMasterText(selected),
                  } as AgentMessage)
                : historicalSubset(store, message, selected),
          ]
        : [];
    }
    if (!identities.has(message))
      identities.set(message, identify(store, sessionID, message));
    const input = identities.get(message);
    return !input || keep(input, index) ? [message] : [];
  });
}
const publicationCache = new WeakMap<
  Store,
  { frames: number; refs: Map<string, number> }
>();
function publishedReceipts(store: Store) {
  let cache = publicationCache.get(store);
  if (!cache)
    publicationCache.set(store, (cache = { frames: 0, refs: new Map() }));
  for (; cache.frames < store.projectionFrames.length; cache.frames++) {
    const frame = store.projectionFrames[cache.frames];
    for (const mutation of frame.mutations) {
      if (
        mutation.object_type !== "Consciousness" &&
        mutation.object_type !== "SettingsApplication"
      )
        continue;
      const owner = store.read<Consciousness | SettingsApplication>(
        mutation.snapshot,
      );
      if (
        !owner.input_projection_ref ||
        (owner.record_type === "SettingsApplication" &&
          owner.state !== "APPLIED")
      )
        continue;
      const key = owner.session_id + ":" + owner.input_projection_ref.sha256;
      if (!cache.refs.has(key)) cache.refs.set(key, frame.sequence);
    }
  }
  return cache.refs;
}
// Keep only a few complete heads, avoiding a full cumulative Set per ancestor.
// A cold replay verifies the chain once; a new head reuses its verified parent.
const exitCache = new WeakMap<Store, Map<string, Set<string>>>();
function exitedInputs(
  store: Store,
  value: InputProjectionReceipt,
): Set<string> {
  const publications = publishedReceipts(store);
  let cache = exitCache.get(store);
  if (!cache) exitCache.set(store, (cache = new Map()));
  const key = hash(JSON.stringify(value));
  const known = cache.get(key);
  if (known) return known;
  const result = new Set<string>(),
    seen = new Set<string>();
  let current: InputProjectionReceipt | undefined = value;
  let upper = value.considered_journal_sequence;
  while (current) {
    shapeDefinition("InputProjectionReceipt", current);
    if (
      current.session_id !== value.session_id ||
      current.considered_journal_sequence > upper
    )
      throw Error("INPUT_PROJECTION_ANCESTRY_MISMATCH");
    const ancestor = cache.get(hash(JSON.stringify(current)));
    if (ancestor) {
      for (const id of ancestor) result.add(id);
      break;
    }
    const snapshot = store.read<CoverageSnapshot>(current.coverage_ref);
    if (
      snapshot.session_id !== value.session_id ||
      snapshot.journal_sequence > current.considered_journal_sequence ||
      (snapshot.version === 3 &&
        (current.version !== 2 ||
          snapshot.journal_sequence !== current.considered_journal_sequence))
    )
      throw Error("INPUT_PROJECTION_SOURCE_MISMATCH");
    const coverage = coveredInputs(store, snapshot),
      kept = new Set(current.window_input_ids);
    for (const id of coverage)
      if (
        !kept.has(id) &&
        store.firstSequence("Input", id) <= current.considered_journal_sequence
      )
        result.add(id);
    const ref: ObjectRef | null | undefined =
      current.version === 2 ? current.previous_receipt_ref : null;
    if (!ref) break;
    const published = publications.get(value.session_id + ":" + ref.sha256);
    if (
      published === undefined ||
      published > current.considered_journal_sequence
    )
      throw Error("INPUT_PROJECTION_ANCESTRY_UNPUBLISHED");
    if (seen.has(ref.sha256)) throw Error("INPUT_PROJECTION_ANCESTRY_CYCLE");
    seen.add(ref.sha256);
    upper = current.considered_journal_sequence;
    current = store.read<InputProjectionReceipt>(ref);
  }
  cache.set(key, result);
  if (cache.size > 8) cache.delete(cache.keys().next().value!);
  return result;
}
export function applyInputProjection(
  store: Store,
  cs: Consciousness,
  messages: AgentMessage[],
): AgentMessage[] {
  const previous = receipt(store, cs);
  if (!previous) return messages;
  const exited = exitedInputs(store, previous);
  return rewrite(
    store,
    cs.session_id,
    cs.id,
    messages,
    (i) => !exited.has(i.id),
  );
}
export function selectInputProjection(args: {
  store: Store;
  consciousness: Consciousness;
  messages: AgentMessage[];
  model: Model<Api>;
  protectedFromIndex: number;
  searchReady: boolean;
  budgetOptions?: import("./budget.ts").BudgetOptions;
  pending?: { id: string; source: SettingsSource };
}): { messages: AgentMessage[]; receiptRef?: ObjectRef } {
  const { store, consciousness: cs, model, protectedFromIndex, pending } = args;
  const protectedIDs = new Set<string>();
  const identities = new Map<AgentMessage, Input | undefined>();
  const occurrences = new Map<string, number>();
  rewrite(
    store,
    cs.session_id,
    cs.id,
    args.messages,
    (i, index) => {
      // The active request can report a claimed occurrence as resident.
      // It is never a source in this receipt until handling completes.
      if (i.producer === "ENVIRONMENT" && i.state !== "HANDLED") return true;
      if (index >= protectedFromIndex) protectedIDs.add(i.id);
      if (i.producer === "ENVIRONMENT")
        occurrences.set(i.id, (occurrences.get(i.id) ?? 0) + 1);
      return true;
    },
    pending?.source,
    identities,
  );
  const previous = receipt(store, cs);
  const oldExits = previous ? exitedInputs(store, previous) : new Set<string>();
  let messages = rewrite(
    store,
    cs.session_id,
    cs.id,
    args.messages,
    (i) => !oldExits.has(i.id),
    pending?.source,
    identities,
  );
  if (!args.searchReady)
    return { messages, receiptRef: cs.input_projection_ref };
  if (
    !store.indexed<import("./contracts.ts").MaintenanceCycle>(
      "MaintenanceCycle",
      "session_id",
      [cs.session_id],
    ).length
  )
    return { messages, receiptRef: cs.input_projection_ref };
  // Explicit candidates prevent absent, ambiguous or malformed occurrences
  // from becoming silent exits when the receipt is replayed after restart.
  const candidates = [...occurrences].flatMap(([id, n]) =>
    n === 1 && !oldExits.has(id) ? [id] : [],
  );
  const snapshot: CoverageSnapshot = {
    ...(candidates.length
      ? { version: 3 as const, environment_input_ids: candidates }
      : { version: 2 as const }),
    session_id: cs.session_id,
    journal_sequence: store.sequence,
    journal_digest: store.digest,
    cycle_proof_refs: completedProofs(store, cs.session_id),
  };
  const coverage = coveredInputs(store, snapshot, pending);
  const eligible = inputs(store, cs.session_id).filter(
    (i) => i.state === "HANDLED" && coverage.has(i.id) && !oldExits.has(i.id),
  );
  // Only inputs actually present in this projection may consume the window. Never resurrect removed raw text.
  const present = new Set<string>();
  rewrite(
    store,
    cs.session_id,
    cs.id,
    messages,
    (i, index) => {
      if (!protectedIDs.has(i.id)) present.add(i.id);
      return true;
    },
    pending?.source,
    identities,
  );
  const config = inputWindowConfig(),
    selected = new Set<string>();
  const mandatory = rewrite(
    store,
    cs.session_id,
    cs.id,
    messages,
    (i, index) =>
      protectedIDs.has(i.id) || i.state !== "HANDLED" || !coverage.has(i.id),
    pending?.source,
    identities,
  );
  const baseBudget = requestBudget(model, mandatory, args.budgetOptions);
  const allowance = Math.min(
    baseBudget.usable_input_tokens * config.ratio,
    Math.max(
      0,
      baseBudget.usable_input_tokens * budgetConfig().target -
        baseBudget.estimated_tokens,
    ),
  );
  for (const input of eligible.sort(
    (a, b) =>
      store.firstSequence("Input", b.id) - store.firstSequence("Input", a.id),
  )) {
    if (selected.size >= config.count) break;
    if (!present.has(input.id)) continue;
    const trial = new Set([...selected, input.id]);
    const next = rewrite(
      store,
      cs.session_id,
      cs.id,
      messages,
      (i, index) =>
        protectedIDs.has(i.id) ||
        i.state !== "HANDLED" ||
        !coverage.has(i.id) ||
        trial.has(i.id),
      pending?.source,
      identities,
    );
    const cost =
      requestBudget(model, next, args.budgetOptions).estimated_tokens -
      baseBudget.estimated_tokens;
    if (cost <= allowance) selected.add(input.id);
  }
  messages = rewrite(
    store,
    cs.session_id,
    cs.id,
    messages,
    (i, index) =>
      protectedIDs.has(i.id) ||
      i.state !== "HANDLED" ||
      !coverage.has(i.id) ||
      selected.has(i.id),
    pending?.source,
    identities,
  );
  // Protected IDs are resident too; otherwise applying this receipt could drop
  // a protected turn immediately after selecting it.
  const value: InputProjectionReceipt = {
    version: 2,
    session_id: cs.session_id,
    policy_id: hash(
      JSON.stringify({
        config,
        budget: baseBudget.policy_id,
        ...(snapshot.version === 3 ? { coverage: 3 } : {}),
      }),
    ),
    considered_journal_sequence: store.sequence,
    coverage_ref: store.put(snapshot),
    window_input_ids: [...new Set([...selected, ...protectedIDs])],
    previous_receipt_ref: cs.input_projection_ref ?? null,
  };
  shapeDefinition("InputProjectionReceipt", value);
  return { messages, receiptRef: store.put(value) };
}

export function residentInputIDs(
  store: Store,
  sessionID: string,
  messages: AgentMessage[],
): string[] {
  return [
    ...new Set(
      messages
        .map((m) => identify(store, sessionID, m)?.id)
        .filter((id): id is string => !!id),
    ),
  ];
}

// A new ordinary receipt cannot be borrowed from a later publication or
// introduce an unrelated branch. The receipt itself owns the saved window.
export function verifyReceiptTransition(
  store: Store,
  prior: Consciousness,
  current: Consciousness,
) {
  const value = receipt(store, current);
  if (!value) {
    if (prior.input_projection_ref)
      throw Error("INPUT_PROJECTION_ANCESTRY_MISMATCH");
    return;
  }
  if (
    current.input_projection_ref!.sha256 !== prior.input_projection_ref?.sha256
  ) {
    if (
      value.considered_journal_sequence !== store.sequence ||
      (value.version === 2 &&
        (value.previous_receipt_ref?.sha256 ?? null) !==
          (prior.input_projection_ref?.sha256 ?? null)) ||
      new Set(value.window_input_ids).size !== value.window_input_ids.length
    )
      throw Error("INPUT_PROJECTION_ANCESTRY_MISMATCH");
    const snapshot = store.read<CoverageSnapshot>(value.coverage_ref);
    if (
      snapshot.version >= 2 &&
      (snapshot.journal_sequence !== store.sequence ||
        JSON.stringify(snapshot.cycle_proof_refs) !==
          JSON.stringify(completedProofs(store, prior.session_id)))
    )
      throw Error("INPUT_PROJECTION_SOURCE_MISMATCH");
  }
  exitedInputs(store, value);
}
