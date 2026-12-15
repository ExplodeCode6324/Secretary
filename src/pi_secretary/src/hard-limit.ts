import type { Context, OperationLogRecord, Session } from "./contracts.ts";
import { budgetConfig, type RequestBudget } from "./budget.ts";
import { capTokens } from "./context-hard-cap.ts";
import type { Store } from "./store.ts";

export const mainScope = (session_id: string) => ({
  session_id,
  task_id: null,
  execution_id: null,
});

export const hardToken = (eventID: string) =>
  "CAPACITY_BLOCKED: CONTEXT_HARD_LIMIT:" + eventID;

export function pressureBoundary(store: Store, session: Session) {
  const source =
    session.last_context_id &&
    store.get<Context>("Context", session.last_context_id);
  if (
    !source ||
    source.session_id !== session.id ||
    source.purpose !== "MAIN" ||
    source.capture_kind !== "CHECKPOINT"
  )
    throw Error("PROMPT_CHECKPOINT_MISMATCH");
  const protected_from_index =
    source.loop_id === session.active_loop_id
      ? source.protected_from_index
      : source.messages.length;
  if (protected_from_index === undefined)
    throw Error("PROMPT_CHECKPOINT_MISMATCH");
  return {
    version: 1,
    mode: "HARD_CAP",
    session_id: session.id,
    source_context_id: source.id,
    loop_id: session.active_loop_id,
    protected_from_index,
    considered_journal_sequence: store.sequence,
    journal_digest: store.digest,
  };
}

type Intent = ReturnType<typeof pressureBoundary> & { before: RequestBudget };
type Outcome = Intent & {
  intent_event_id: string;
  hard_limit_reached: boolean;
  cap_tokens: number;
  result: "REACHED" | "UNATTAINED";
  indexed_sequence: number | null;
  after: RequestBudget;
};

function readDecision<T extends Intent>(
  store: Store,
  event: OperationLogRecord,
) {
  const data = store.read<T>(event.payload);
  const sequence = data.considered_journal_sequence;
  if (
    event.actor !== "HOST" ||
    event.stream !== "MAIN" ||
    event.scope.execution_id !== null ||
    event.scope.task_id !== null ||
    event.scope.session_id !== data.session_id ||
    data.version !== 1 ||
    data.mode !== "HARD_CAP" ||
    data.before.role !== "main" ||
    !store.projectionFrames[sequence]?.log_records.some(
      (e) => e.event_id === event.event_id,
    ) ||
    data.journal_digest !== store.journalDigestAt(sequence)
  )
    throw Error("CONTEXT_HARD_LIMIT_BINDING");
  return data;
}

// The durable obligation is the session's open decision. A status string,
// a fresh checkpoint, or a full-capacity fit is never evidence of completion.
export function pendingHardLimit(store: Store, sessionID: string) {
  const own = (e: OperationLogRecord) => e.scope.session_id === sessionID;
  const intent = store.events("context.hard_limit_intent").findLast(own);
  if (!intent) return;
  readDecision<Intent>(store, intent);
  const event = store.events("context.hard_limit").findLast(own);
  if (!event || event.sequence < intent.sequence) return { intent };
  const outcome = readDecision<Outcome>(store, event);
  const reached = outcome.after.estimated_tokens <= capTokens(outcome.after);
  if (
    outcome.intent_event_id !== intent.event_id ||
    outcome.after.role !== "main" ||
    outcome.cap_tokens !== capTokens(outcome.after) ||
    outcome.hard_limit_reached !== reached ||
    outcome.result !== (reached ? "REACHED" : "UNATTAINED")
  )
    throw Error("CONTEXT_HARD_LIMIT_BINDING");
  if (!reached) return { intent, outcome, event };
}

export function beginPressure(
  store: Store,
  session: Session,
  before: RequestBudget,
  inLoop = false,
) {
  const pending = pendingHardLimit(store, session.id);
  if (pending) return pending.intent;
  if (before.occupancy < budgetConfig().normal) return;
  const boundary = pressureBoundary(store, session);
  const event = store.event(
    "context.hard_limit_intent",
    { ...boundary, before },
    mainScope(session.id),
  );
  const events = inLoop
    ? [
        store.event("context.maintenance_decision", {
          source_context_id: boundary.source_context_id,
          band: before.occupancy >= budgetConfig().forced ? "FORCED" : "NORMAL",
          budget: before,
        }),
      ]
    : [];
  store.commit([], [...events, event]);
  return event;
}
