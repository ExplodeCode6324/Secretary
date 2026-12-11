/** Lazy upgrade of retained owners, never a fabricated processing watermark. */
import type { Store } from "./store.ts";
import type {
  CompactionJob,
  Consciousness,
  MaintenanceCycle,
  SettingsApplication,
} from "./contracts.ts";
import type { AgentMessage } from "./model.ts";
import {
  summaryMessage,
  typedMessageText,
  authenticatedIdentityHash,
} from "./attachment-form.ts";
import { isHostNoticeMessage } from "./input-origin.ts";
import { freezeCycle, finalizeCycles } from "./maintenance-cycle.ts";
import { enqueueExtractions } from "./memory-extraction.ts";
import type { SettingsSource } from "./settings-memory.ts";

export function restoreMaintenanceCycles(
  store: Store,
  sessionID: string,
  limit = 32,
) {
  const linked = new Set(
    store
      .indexed<MaintenanceCycle>("MaintenanceCycle", "session_id", [sessionID])
      .map((c) => c.owner_id),
  );
  const blocked = new Set(
    store
      .events("memory.maintenance.integrity_blocked")
      .filter((e) => e.scope.session_id === sessionID)
      .map((e) => store.read<{ owner_id: string }>(e.payload).owner_id),
  );
  const owners = [
    ...store
      .all<CompactionJob>("CompactionJob")
      .filter((j) => j.session_id === sessionID && j.mode === "WORKING_MEMORY"),
    ...store
      .all<SettingsApplication>("SettingsApplication")
      .filter((j) => j.session_id === sessionID && j.state === "APPLIED"),
  ]
    .filter((o) => !linked.has(o.id))
    // A damaged historical owner must not starve later verifiable owners.
    // Retain blocked owners for a later retry after their CAS is restored.
    .sort((a, b) => Number(blocked.has(a.id)) - Number(blocked.has(b.id)))
    .slice(0, limit);
  for (const owner of owners) {
    try {
      if (owner.record_type === "CompactionJob") {
        // Find the actual frozen authority revision. Missing old evidence is not
        // replaced with today's authority or an invented empty source set.
        let frozen: Consciousness | undefined;
        for (const frame of store.projectionFrames)
          for (const mutation of frame.mutations)
            if (
              mutation.object_type === "Consciousness" &&
              mutation.new_revision === owner.base_revision
            ) {
              const candidate = store.read<Consciousness>(mutation.snapshot);
              if (candidate.session_id === sessionID) frozen = candidate;
            }
        if (
          !frozen ||
          !owner.source_refs.length ||
          owner.source_end_sequence === undefined
        )
          throw Error("LEGACY_MAINTENANCE_SOURCE_INTEGRITY_BLOCKED");
        const sources = owner.source_event_ids.map((id) => {
          const event = store.eventById(id);
          if (
            !event ||
            event.scope.session_id !== sessionID ||
            event.event_type !== "main.message"
          )
            throw Error("LEGACY_MAINTENANCE_SOURCE_INTEGRITY_BLOCKED");
          return { id, message: store.read<AgentMessage>(event.payload) };
        });
        const evidence = new Set(
          owner.source_refs.flatMap((ref) => {
            const raw = store.read<unknown>(ref);
            if (!Array.isArray(raw))
              throw Error("LEGACY_MAINTENANCE_SOURCE_INTEGRITY_BLOCKED");
            return raw.map((m) =>
              authenticatedIdentityHash(store, m as AgentMessage),
            );
          }),
        );
        if (
          sources.some(
            (s) =>
              !summaryMessage(store, s.message) ||
              !evidence.has(authenticatedIdentityHash(store, s.message)),
          )
        )
          throw Error("LEGACY_MAINTENANCE_SOURCE_INTEGRITY_BLOCKED");
        const extractionMessages = sources.flatMap(({ id, message: m }) =>
          (m.role === "user" || m.role === "assistant") &&
          !isHostNoticeMessage(store, m) &&
          !!typedMessageText(store, m)
            ? [{ id, role: m.role, text: typedMessageText(store, m)! }]
            : [],
        );
        freezeCycle(store, {
          owner,
          consciousness: frozen,
          start: owner.source_start_sequence ?? 0,
          end: owner.source_end_sequence,
          refs: owner.source_refs,
          sources,
          extractionMessages,
        });
        enqueueExtractions({
          store,
          sessionID,
          loopID: owner.id,
          source: null,
          completeMessages: extractionMessages,
        });
      } else {
        if (!owner.source_ref)
          throw Error("LEGACY_MAINTENANCE_SOURCE_INTEGRITY_BLOCKED");
        const source = store.read<SettingsSource>(owner.source_ref);
        if (!source.plan || !source.extraction_messages || !source.refs.length)
          throw Error("LEGACY_MAINTENANCE_SOURCE_INTEGRITY_BLOCKED");
        const raw = store.read<AgentMessage[]>(source.refs.at(-1)!);
        let index = 0;
        const counts = new Map<string, number>();
        const sources = raw.map((message) => {
          const digest = authenticatedIdentityHash(store, message),
            n = (counts.get(digest) ?? 0) + 1;
          counts.set(digest, n);
          const text = typedMessageText(store, message);
          return {
            id:
              (message.role === "user" || message.role === "assistant") &&
              !isHostNoticeMessage(store, message) &&
              text
                ? source.extraction_messages[index++]?.id
                : `${digest}:${n}`,
            message,
          };
        });
        if (
          sources.some((s) => !s.id) ||
          index !== source.extraction_messages.length
        )
          throw Error("LEGACY_MAINTENANCE_SOURCE_INTEGRITY_BLOCKED");
        freezeCycle(store, {
          owner,
          consciousness: source.consciousness,
          start: source.consciousness.covered_event_sequence ?? 0,
          end: source.end_sequence,
          refs: source.refs,
          sources,
          extractionMessages: source.extraction_messages,
        });
        enqueueExtractions({
          store,
          sessionID,
          loopID: owner.id,
          source: null,
          completeMessages: source.extraction_messages,
        });
      }
    } catch (error) {
      if (!store.writable) throw error;
      // One durable integrity notice per owner. No implicit dismissal or repeated
      // model retry. Verified CAS restoration can make a later explicit retry work.
      const prior = store
        .events("memory.maintenance.integrity_blocked")
        .some(
          (e) =>
            store.read<{ owner_id: string }>(e.payload).owner_id === owner.id,
        );
      if (!prior)
        store.commit(
          [],
          [
            store.event(
              "memory.maintenance.integrity_blocked",
              {
                owner_id: owner.id,
                owner_type: owner.record_type,
                reason: String(error),
                next_action: "RESTORE_VERIFIED_SOURCE_THEN_OWNER_RETRY",
              },
              { session_id: sessionID, task_id: null, execution_id: null },
            ),
          ],
        );
    }
  }
  finalizeCycles(store, sessionID);
}
