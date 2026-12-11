import type { App } from "../../../../src/pi_secretary/src/app.ts";
import type {
  SettingsApplication,
  CompactionJob,
  Consciousness,
} from "../../../../src/pi_secretary/src/contracts.ts";
import { settingsSource } from "../../../../src/pi_secretary/src/settings-memory.ts";
import type { SettingsPayload } from "../../../../src/pi_secretary/src/settings-payload.ts";
import type { AgentMessage } from "../../../../src/pi_secretary/src/model.ts";
import { contentText } from "@earendil-works/pi-ai";
import {
  freezeCycle,
  withCyclePublication,
} from "../../../../src/pi_secretary/src/maintenance-cycle.ts";
import {
  enqueueExtractions,
  mergeExtraction,
} from "../../../../src/pi_secretary/src/memory-extraction.ts";
import { base, revise } from "../../../../src/pi_secretary/src/store.ts";

/** Resume a pre-147 frozen Settings source. Those sources predate retained_ref
 * and reconstruct authenticated historical wrappers. New Settings preserve raw
 * messages instead; legacy-wrapper assertions must exercise the legacy shape. */
export function freezeLegacySettings(app: App, requested: SettingsApplication) {
  const payload = app.store.read<SettingsPayload>(requested.payload_ref);
  const { retained_ref: _retained, ...source } = settingsSource(app.host, {
    world: [],
    instructions: payload.instructions,
  });
  app.store.commit([
    revise(requested, {
      state: "SUMMARIZING",
      source_ref: app.store.put(source),
    }),
  ]);
}

/** Explicit completed stages for synthetic crop inputs; summary coverage alone
 * is no longer permission to discard a forged wrapper or expendable filler. */
export function completeSyntheticSources(app: App, messages: AgentMessage[]) {
  const store = app.store;
  const cs = store.get<Consciousness>(
    "Consciousness",
    app.host.session.consciousness_id,
  );
  const events = messages.map((message) =>
    store.event(
      "main.message",
      message,
      { session_id: app.host.sessionID, task_id: null, execution_id: null },
      "MAIN",
    ),
  );
  store.commit([], events);
  const ref = store.put(messages);
  const owner: CompactionJob = {
    schema_version: 1,
    record_type: "CompactionJob",
    ...base(),
    session_id: app.host.sessionID,
    state: "COMMITTED",
    base_revision: cs.revision,
    source_refs: [ref],
    source_event_ids: events.map((e) => e.event_id),
    covered_event_ids: events.map((e) => e.event_id),
    candidate_ref: store.put({ items: [] }),
    validation_errors: [],
    mode: "WORKING_MEMORY",
    source_end_sequence: store.eventSequence,
  };
  store.commit([owner]);
  const extractionMessages = messages.map((m, n) => ({
    id: events[n].event_id,
    role: m.role as "user" | "assistant",
    text: "content" in m ? contentText(m.content) : "",
  }));
  freezeCycle(store, {
    owner,
    consciousness: cs,
    start: 0,
    end: owner.source_end_sequence!,
    refs: [ref],
    sources: messages.map((message, n) => ({
      id: events[n].event_id,
      message,
    })),
    extractionMessages,
  });
  for (const job of enqueueExtractions({
    store,
    sessionID: app.host.sessionID,
    loopID: owner.id,
    source: null,
    completeMessages: extractionMessages,
  })) {
    const success = revise(job, { state: "SUCCEEDED", quotes: [] });
    store.commit(withCyclePublication(store, [success]));
    mergeExtraction(store, success);
  }
}
