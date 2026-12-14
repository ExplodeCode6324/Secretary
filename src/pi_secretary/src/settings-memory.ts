import { fieldContext } from "./memory-field-corrections.ts";
import {
  createMaintenanceSupplements,
  readMaintenanceSupplements,
  supplementFragments,
  revalidateSupplements,
  type MaintenanceSupplements,
} from "./maintenance-supplements.ts";
import {
  summaryAuthorities,
  revalidateConstraintChanges,
} from "./summary-authority.ts";
import { freezeCycle } from "./maintenance-cycle.ts";
import type { Store } from "./store.ts";
import { selectMemoryProjection } from "./memory-state.ts";
import {
  isVerifiedMemoryHeader,
  historicalHeaders,
  projectContext,
  workingMemoryMessage,
} from "./context-projection.ts";
import { isHostNoticeMessage } from "./input-origin.ts";
import { contentText } from "@earendil-works/pi-ai";
import { activitiesFor } from "./activity.ts";
import { enqueueExtractions } from "./memory-extraction.ts";
import { hash } from "./store.ts";
import {
  authenticatedIdentityHash,
  typedMessageText,
  summaryMessage,
  attachmentMessage,
  attachmentForm,
  attachmentTag,
  assertActiveSourceEvents,
} from "./attachment-form.ts";
import { putEvidence } from "./evidence.ts";
import { historicalMasterText } from "./historical-inputs.ts";
import { type AgentMessage } from "./model.ts";
import type { Host } from "./host.ts";
import type {
  Consciousness,
  CompactionJob,
  Context,
  Input,
  MemoryCommitment,
  ObjectRef,
  WorkItem,
} from "./contracts.ts";
import { migrateCommitments, reconcileCommitments } from "./memory.ts";
import {
  SUMMARY_POLICY,
  assertSummaryAuthorityPolicy,
  createSummaryPlan,
  runSummary,
  type SummaryPlan,
  type SummaryCandidate,
} from "./summary.ts";
import type { SettingsPayload } from "./settings-payload.ts";
export type SettingsSource = {
  retained_ref?: ObjectRef;
  supplement_ref?: ObjectRef;
  attachment_boundary?: import("./attachment-form.ts").FormBoundary;
  consciousness: Consciousness;
  context_id: string | null;
  end_sequence: number;
  refs: ObjectRef[];
  message_hashes: string[];
  chunks: string[];
  plan: SummaryPlan;
  extraction_messages: {
    id: string;
    text: string;
    role?: "user" | "assistant";
  }[];
  anchors: {
    input_id: string;
    text: string;
    attachment_message?: AgentMessage;
  }[];
  changes: unknown;
};
export type SettingsCandidate = SummaryCandidate & {
  items: WorkItem[];
  commitments: MemoryCommitment[];
  extraction_complete?: boolean;
};
export function settingsSource(
  host: Host,
  changes: unknown,
  checkpoint?: (ref: ObjectRef) => void,
  supplementRef?: ObjectRef,
): SettingsSource {
  const store = host.store,
    session = host.session;
  const cs = store.get<Consciousness>(
    "Consciousness",
    session.consciousness_id,
  );
  const refs = [...cs.pending_raw_refs];
  if (session.last_context_id) {
    const context = store.get<Context>("Context", session.last_context_id);
    if (context.pending_tool_call_ids.length)
      throw Error("PENDING_TOOLS_REQUIRE_RECOVERY");
    refs.push(context.raw_context);
  }
  const covered = new Set(cs.covered_message_hashes ?? []);
  if (cs.last_job_id) {
    const job = store.get<CompactionJob>("CompactionJob", cs.last_job_id);
    if (job.state === "COMMITTED" && job.mode === "WORKING_MEMORY")
      for (const eventID of job.covered_event_ids) {
        const event = store.logs.find(
          (e) =>
            e.event_id === eventID &&
            e.event_type === "main.message" &&
            e.scope.session_id === session.id &&
            e.sequence <= (job.source_end_sequence ?? 0),
        );
        if (!event) throw Error("INVALID_SETTINGS_SUMMARY_COVERAGE");
        const message = store.read<AgentMessage>(event.payload);
        // Raw hashes retain same-form historical coverage; authenticated keys
        // below are the only path that pairs different attachment renderings.
        covered.add(hash(JSON.stringify(message)));
        covered.add(authenticatedIdentityHash(store, message));
      }
  }
  const uniqueRefs = [...new Map(refs.map((r) => [r.sha256, r])).values()];
  const messages = new Map<string, AgentMessage>();
  for (const ref of uniqueRefs) {
    const raw = store.read<AgentMessage[]>(ref);
    if (!Array.isArray(raw)) throw Error("INVALID_MEMORY_SOURCE");
    const occurrences = new Map<string, number>();
    const headers = historicalHeaders(
      store,
      { sessionID: session.id, revision: cs.revision },
      raw,
    );
    for (const m of raw) {
      if (
        headers.size &&
        m.role === "user" &&
        headers.has(hash(JSON.stringify(m)))
      )
        continue;
      if (!summaryMessage(store, m)) continue;
      const key = authenticatedIdentityHash(store, m);
      const occurrence = (occurrences.get(key) ?? 0) + 1;
      occurrences.set(key, occurrence);
      if (
        m.role !== "system" &&
        !covered.has(key) &&
        !covered.has(hash(JSON.stringify(m)))
      )
        messages.set(`${key}:${occurrence}`, m);
    }
  }
  const snapshotKeys = new Map<string, string[]>();
  for (const key of messages.keys()) {
    const digest = key.slice(0, 64);
    const keys = snapshotKeys.get(digest) ?? [];
    keys.push(key);
    snapshotKeys.set(digest, keys);
  }
  // Include session events absent from the latest context/reference collection.
  for (const event of store.logs) {
    if (
      event.scope.session_id !== session.id ||
      event.event_type !== "main.message" ||
      event.sequence <= (cs.covered_event_sequence ?? 0)
    )
      continue;
    const m = store.read<AgentMessage>(event.payload);
    if (!summaryMessage(store, m)) continue;
    const key = authenticatedIdentityHash(store, m);
    if (m.role !== "system") {
      // Replace at most one snapshot occurrence; retain every distinct event ID.
      const snapshotKey = snapshotKeys.get(key)?.shift();
      if (snapshotKey) messages.delete(snapshotKey);
      messages.set(event.event_id, m);
    }
  }
  // Keep event identities in new-policy stores, including identical message bodies.
  // The complete evidence snapshot backs extraction even for events absent from Context.
  const evidence = putEvidence(store, [...messages.values()]);
  // An empty current batch is still evidence; never substitute an older Context.
  uniqueRefs.push(evidence);
  let supplements = supplementRef
    ? store.read<MaintenanceSupplements>(supplementRef)
    : createMaintenanceSupplements(
        store,
        cs,
        [...messages.keys()].flatMap((id) => {
          const e = store.eventById(id);
          return e ? [e] : [];
        }),
        store.eventSequence,
      );
  supplements = readMaintenanceSupplements(store, supplements, (value) => {
    supplementRef = store.put(value);
    checkpoint?.(supplementRef);
  });
  const fragments = supplementFragments(store, supplements);
  const notice = settingsNotice(changes);
  const plan = createSummaryPlan({
    supplements: fragments,
    authorities: summaryAuthorities(
      store,
      cs.items,
      [...messages.keys()],
      fragments,
      notice,
    ),
    model: host.model,
    refs: uniqueRefs,
    items: cs.items,
    commitments: migrateCommitments(cs),
    sources: [...messages].map(([id, message]) => ({
      id,
      text: JSON.stringify(summaryMessage(store, message)),
    })),
    extra: {
      ...fieldContext(store, cs.session_id, cs.items),
      settings_changes: settingsNotice(changes),
    },
  });
  const chunks = plan.chunks;
  return {
    supplement_ref: supplementRef,
    ...(Array.from(messages.values()).some((m) => attachmentForm(store, m)) ||
    store
      .all<Input>("Input")
      .some(
        (i) =>
          i.session_id === session.id &&
          i.producer === "MASTER" &&
          i.state === "HANDLED" &&
          i.attachments?.length,
      )
      ? {
          attachment_boundary: {
            session_id: session.id,
            journal_sequence: store.sequence,
            journal_digest: store.digest,
          },
        }
      : {}),
    retained_ref: store.put(
      (session.last_context_id
        ? projectContext({
            store,
            sessionID: session.id,
            consciousness: cs,
            messages: store.read<AgentMessage[]>(
              store.get<Context>("Context", session.last_context_id)
                .raw_context,
            ),
          })
        : []
      ).filter((m) => m.role !== "system" && !isVerifiedMemoryHeader(store, m)),
    ),
    consciousness: cs,
    context_id: session.last_context_id,
    end_sequence: store.eventSequence,
    refs: uniqueRefs,
    message_hashes: [
      ...new Set([
        ...covered,
        ...[...messages.values()].map((m) =>
          attachmentTag(m)
            ? authenticatedIdentityHash(store, m)
            : hash(JSON.stringify(m)),
        ),
      ]),
    ],
    chunks,
    plan,
    extraction_messages: [...messages]
      .filter(
        ([, m]) =>
          (m.role === "user" || m.role === "assistant") &&
          !isHostNoticeMessage(store, m) &&
          !!typedMessageText(store, m),
      )
      .map(([id, m]) => ({
        id,
        text: typedMessageText(store, m) ?? "",
        role: m.role as "user" | "assistant",
      })),
    anchors: store
      .all<Input>("Input")
      .filter(
        (i) =>
          i.session_id === session.id &&
          i.producer === "MASTER" &&
          i.state === "HANDLED",
      )
      .map((i) => ({
        input_id: i.id,
        text: store.bytes(i.payload).toString(),
        ...(i.attachments?.length
          ? { attachment_message: attachmentMessage(store, i, "stub") }
          : {}),
      })),
    changes,
  };
}
export function settingsNotice(changes: unknown) {
  const value = changes as {
    world:
      | import("./contracts.ts").WorldChange[]
      | import("./contracts.ts").WorldCatalogChange[];
    instructions: SettingsPayload["instructions"];
    runtime_change?: string;
  };
  return {
    // expected_revision is a compare-and-swap precondition, not the active version.
    // Keep it in the durable settings payload, never present it as memory content.
    instructions: value.instructions
      ? { content: value.instructions.content }
      : null,
    runtime_change: value.runtime_change,
    world: value.world.map((c) =>
      c.record_type === "WorldChange"
        ? {
            mode: c.mode,
            subject_id: c.subject_id,
            predicate_key: c.predicate_key,
            scope_key: c.scope_key,
            value: c.value,
            object_entity_id: c.object_entity_id,
            assertion_id: c.assertion_id,
            replaces_assertion_id: c.replaces_assertion_id,
            valid_from: c.valid_from,
            valid_to: c.valid_to,
          }
        : {
            kind: c.kind,
            entity_id: c.entity_id,
            display_name: c.display_name,
          },
    ),
  };
}
export function settingsExtractionEvidence(
  host: Host,
  source: SettingsSource,
): ObjectRef {
  const ref = source.refs.at(-1);
  if (!ref) throw Error("INVALID_SETTINGS_EXTRACTION_EVIDENCE");
  const raw = host.store.read<AgentMessage[]>(ref);
  if (!Array.isArray(raw)) throw Error("INVALID_SETTINGS_EXTRACTION_EVIDENCE");
  const messages = raw.filter(
    (m) =>
      (m.role === "user" || m.role === "assistant") &&
      !isHostNoticeMessage(host.store, m) &&
      !!typedMessageText(host.store, m),
  );
  const events = new Map(
    host.store.logs.map((event) => [event.event_id, event]),
  );
  if (
    messages.length !== source.extraction_messages.length ||
    messages.some((message, index) => {
      const expected = source.extraction_messages[index];
      const form = attachmentForm(
        host.store,
        message,
        source.attachment_boundary,
      );
      if (form && !source.attachment_boundary) return true;
      if (
        message.role !== expected.role ||
        typedMessageText(host.store, message) !== expected.text
      )
        return true;
      if (/^[a-f0-9]{64}:\d+$/.test(expected.id))
        // A raw snapshot ID is same-form evidence, never a full/stub alias.
        return ![
          hash(JSON.stringify(message)),
          authenticatedIdentityHash(host.store, message),
        ].includes(expected.id.slice(0, 64));
      const event = events.get(expected.id);
      return (
        !event ||
        event.event_type !== "main.message" ||
        event.scope.session_id !== host.sessionID ||
        event.sequence > source.end_sequence ||
        authenticatedIdentityHash(host.store, message) !==
          authenticatedIdentityHash(
            host.store,
            host.store.read<AgentMessage>(event.payload),
          )
      );
    })
  )
    throw Error("INVALID_SETTINGS_EXTRACTION_EVIDENCE");
  return ref;
}
export async function summarizeSettings(
  host: Host,
  applicationID: string,
  source: SettingsSource,
  candidate: SettingsCandidate | null,
  checkpoint: (candidate: SettingsCandidate) => void,
) {
  // Pre-v2 saved settings sources have no frozen extraction evidence. Keep
  // them blocked rather than silently interpreting a historical Context as it.
  if (!source.plan || !Array.isArray(source.extraction_messages))
    throw Error("SETTINGS_SOURCE_UPGRADE_REQUIRED");
  // Validate the frozen evidence before deciding that its policy needs rebuilding.
  if (source.plan.version !== SUMMARY_POLICY)
    settingsExtractionEvidence(host, source);
  qualifySettingsSummary(host.store, source);
  const evidence =
    source.chunks.length && !candidate?.extraction_complete
      ? settingsExtractionEvidence(host, source)
      : null;
  const raw = host.store.read<AgentMessage[]>(source.refs.at(-1)!);
  let extractionIndex = 0;
  const occurrences = new Map<string, number>();
  const sources = raw.map((message) => {
    const digest = authenticatedIdentityHash(host.store, message);
    const occurrence = (occurrences.get(digest) ?? 0) + 1;
    occurrences.set(digest, occurrence);
    const extracted =
      (message.role === "user" || message.role === "assistant") &&
      !isHostNoticeMessage(host.store, message) &&
      !!typedMessageText(host.store, message);
    return {
      id: extracted
        ? source.extraction_messages[extractionIndex++].id
        : `${digest}:${occurrence}`,
      message,
    };
  });
  freezeCycle(host.store, {
    owner: host.store.get("SettingsApplication", applicationID),
    consciousness: source.consciousness,
    start: source.consciousness.covered_event_sequence ?? 0,
    end: source.end_sequence,
    refs: source.refs,
    sources,
    extractionMessages: source.extraction_messages,
  });
  let current: SettingsCandidate = candidate ?? {
    items: source.consciousness.items,
    commitments: migrateCommitments(source.consciousness),
    completed: 0,
  };
  const activity = activitiesFor(host.store),
    activityID = "settings:" + applicationID;
  const summary = await runSummary({
    store: host.store,
    model: host.model,
    stream: host.stream,
    sessionID: host.sessionID,
    loopID: applicationID,
    generation:
      host.store.find<import("./contracts.ts").SettingsApplication>(
        "SettingsApplication",
        applicationID,
      )?.summary_generation ?? 0,
    consciousnessRevision: source.consciousness.revision,
    refs: source.refs,
    plan: source.plan,
    validateSources: () => {
      assertActiveSourceEvents(
        host.store,
        source.extraction_messages.map((m) => m.id),
      );
      if (source.supplement_ref)
        revalidateSupplements(
          host.store,
          host.store.read<MaintenanceSupplements>(source.supplement_ref),
        );
    },
    commitments: migrateCommitments(source.consciousness),
    candidate: current,
    checkpoint: (value) => {
      current = { ...current, ...value };
      checkpoint(current);
    },
    progress: (index, attempt) =>
      activity.step(activityID, "正在重建设置上下文", {
        current: index + 1,
        completed: current.completed,
        total: source.chunks.length,
        attempt,
        max_attempts: 1,
      }),
  });
  current = { ...current, ...summary };
  if (!current.extraction_complete && source.chunks.length) {
    activity.step(activityID, "正在提取承诺", {
      current: source.chunks.length,
      completed: current.completed,
      total: source.chunks.length,
    });
    if (!evidence) throw Error("INVALID_SETTINGS_EXTRACTION_EVIDENCE");
    enqueueExtractions({
      store: host.store,
      sessionID: host.sessionID,
      loopID: applicationID,
      taskRefs: current.items[0]?.task_refs ?? [],
      source: null,
      completeMessages: source.extraction_messages,
    });
    const proposed = structuredClone(current.items);
    proposed.forEach((item) => {
      item.unfulfilled_commitments = [];
    });
    // settingsSource appends the complete current extraction evidence last.
    // Historical Context refs can contain the same quote from another event;
    // they must not claim a newly extracted commitment before its actual batch.
    if (!evidence) throw Error("INVALID_SETTINGS_EXTRACTION_EVIDENCE");
    const commitments = reconcileCommitments(
      host.store,
      { ...source.consciousness, commitments: current.commitments },
      proposed,
      evidence,
      current.resolutions ?? [],
      source.end_sequence,
      {
        owner_type: "SettingsApplication",
        owner_id: applicationID,
        source_event_ids: source.extraction_messages
          .filter((m) => !/^[a-f0-9]{64}:\d+$/.test(m.id))
          .map((m) => m.id),
        source_end_sequence: source.end_sequence,
      },
    );
    current = { ...current, commitments, extraction_complete: true };
    checkpoint(current);
  }
  assertActiveSourceEvents(
    host.store,
    source.extraction_messages.map((m) => m.id),
  );
  validateSettingsSummary(host.store, source, current);
  return current;
}
function qualifySettingsSummary(store: Store, source: SettingsSource) {
  if (source.plan.version !== SUMMARY_POLICY) {
    for (const ref of source.refs) store.bytes(ref);
    // Snapshot aliases do not replace the original accepted Master payloads.
    for (const anchor of source.anchors)
      store.bytes(store.get<Input>("Input", anchor.input_id).payload);
  }
  assertSummaryAuthorityPolicy(
    store,
    source.plan,
    source.extraction_messages.map((m) => m.id),
  );
}
export function validateSettingsSummary(
  store: Store,
  source: SettingsSource,
  candidate: SettingsCandidate,
) {
  qualifySettingsSummary(store, source);
  if (source.supplement_ref)
    revalidateSupplements(
      store,
      store.read<MaintenanceSupplements>(source.supplement_ref),
    );
  if (source.plan.version === SUMMARY_POLICY) {
    revalidateConstraintChanges(store, candidate.constraint_additions);
    revalidateConstraintChanges(store, candidate.constraint_retractions);
  }
}
export function rebuiltMessages(
  store: Store,
  source: SettingsSource,
  candidate: SettingsCandidate,
  applicationID: string,
  revision: number,
): AgentMessage[] {
  return [
    {
      role: "user",
      timestamp: Date.now(),
      content:
        "Settings activation record (host-owned current versions; supersedes conflicting historical statements; retractions do not assert their opposite): " +
        JSON.stringify({
          application_id: applicationID,
          changes: settingsNotice(source.changes),
        }),
    },
    ...(source.retained_ref
      ? store.read<AgentMessage[]>(source.retained_ref)
      : []),
    ...(!source.retained_ref && source.anchors.length
      ? [
          {
            role: "user" as const,
            timestamp: Date.now(),
            content: historicalMasterText(source.anchors),
          },
        ]
      : []),
    workingMemoryMessage(
      {
        ...source.consciousness,
        revision,
        ...selectMemoryProjection(candidate.items, candidate.commitments),
        commitments: candidate.commitments,
      },
      store,
    ),
  ];
}
