import assert from "node:assert/strict";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import {
  budgetConfig,
  type RequestBudget,
} from "../../../src/pi_secretary/src/budget.ts";
import type { Context } from "../../../src/pi_secretary/src/contracts.ts";
import { pendingHardLimit } from "../../../src/pi_secretary/src/hard-limit.ts";
import { fixtureModel } from "../../../src/pi_secretary/src/model.ts";

type Outcome = {
  version: 1;
  mode: "HARD_CAP";
  session_id: string;
  loop_id: string | null;
  source_context_id: string;
  protected_from_index: number;
  intent_event_id: string;
  considered_journal_sequence: number;
  journal_digest: string;
  indexed_sequence: number | null;
  before: RequestBudget;
  after: RequestBudget;
  cap_tokens: number;
  result: "REACHED" | "UNATTAINED";
  hard_limit_reached: boolean;
  target_reached: boolean;
  reasons: string[];
  hard_inputs: { input_id: string; accepted_event_id: string }[];
  reply_event_ids: string[];
  continuation_event_ids: string[];
  job_id: string | null;
  sent?: false;
  settings_capacity_blocked: boolean;
};

export const model = () => ({
  ...fixtureModel,
  contextWindow: 200000,
  maxTokens: 8192,
});
type Search = "ready" | "behind" | "unavailable";
export function index(app: App, state: Search) {
  const { store, world } = app;
  const search = world!.memorySearch;
  assert(!search.pool);
  search.state = state === "unavailable" ? "unavailable" : "ready";
  Object.defineProperty(search, "indexedSequence", {
    configurable: true,
    get: () =>
      state === "ready" ? store.sequence : Math.max(0, store.sequence - 1),
  });
  search.catchUp = async () => {};
}
export function result(app: App) {
  const { store, host } = app;
  const event = store.events("context.hard_limit").at(-1);
  assert(event, host.session.recovery_error ?? "missing pressure outcome");
  const value = store.read<Outcome>(event.payload);
  const at = value.considered_journal_sequence;
  assert.equal(value.session_id, host.sessionID);
  assert.equal(
    value.intent_event_id,
    store.events("context.hard_limit_intent").at(-1)!.event_id,
  );
  assert.equal(value.version, 1);
  assert.equal(value.mode, "HARD_CAP");
  assert.equal(value.journal_digest, store.journalDigestAt(at));
  const publication = store.projectionFrames[at];
  assert(publication.log_records.some((e) => e.event_id === event.event_id));
  if (value.job_id) {
    assert(
      publication.mutations.some(
        (r) =>
          r.object_type === "CompactionJob" && r.object_id === value.job_id,
      ),
    );
    assert(
      publication.mutations.some(
        (r) =>
          r.object_type === "Consciousness" &&
          r.object_id === host.session.consciousness_id,
      ),
    );
    assert(value.indexed_sequence !== null && value.indexed_sequence >= at);
  }
  assert.equal(
    value.cap_tokens,
    Math.floor((value.after.usable_input_tokens * 35) / 100),
  );
  const reached = value.after.estimated_tokens <= value.cap_tokens;
  assert.equal(value.result, reached ? "REACHED" : "UNATTAINED");
  assert.equal(value.hard_limit_reached, reached);
  assert.equal(
    value.target_reached,
    value.after.occupancy <= budgetConfig().target,
  );
  assert.equal(!!pendingHardLimit(store, host.sessionID), !reached);
  return value;
}
export function mainRequests({ store }: App) {
  return store
    .all<Context>("Context")
    .filter((c) => c.capture_kind === "MODEL_REQUEST" && c.purpose === "MAIN");
}
