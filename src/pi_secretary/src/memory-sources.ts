/** Shared host-only source access. Journal/CAS are authority; no SQL or model call.
 * A source identity is not permission to write World or Consciousness. */
import { contentText } from "@earendil-works/pi-ai";
import type { AgentMessage } from "./model.ts";
import type {
  Execution,
  Feedback,
  Input,
  Notification,
  ObjectRef,
  Operation,
  OperationLogRecord,
  Session,
  TaskPlan,
  TaskProposal,
  TaskResult,
  WorldGenesis,
} from "./contracts.ts";
import { proposalRfcQuery } from "./rfc-request.ts";
import { TaskEvidence } from "./task-evidence.ts";
import { hash, now, type Store } from "./store.ts";
import {
  assertActiveSourceEvents,
  attachmentForm,
  attachmentTag,
  withdrawnSource,
} from "./attachment-form.ts";
import { handledEnvironmentText } from "./input-origin.ts";
import { isVerifiedTurnContextMessage } from "./turn-context.ts";
import {
  currentFactPredicate,
  isCurrentFact,
  worldSnapshot,
  worldSnapshotAt,
  type FactView,
  type WorldSnapshot,
} from "./world-recall.ts";
import { resolveWorldEntity, worldConflicts } from "./world-accept.ts";
import { WORLD_POLICY } from "./world-catalog.ts";

export const SOURCE_CONTRACT = 1;
export const SOURCE_POLICY = "memory-sources-v1";
export type SourceStatus =
  | "ready"
  | "sliced"
  | "withdrawn"
  | "retired"
  | "missing_event"
  | "missing_fact"
  | "missing_cas"
  | "corrupt_cas"
  | "unavailable"
  | "unsupported_format"
  | "unsupported_source"
  | "derived";
export type SourceIdentity = { domain: string; genesis: string };
export type SourceRef = SourceIdentity & {
  version: 1;
  source: "log" | "world";
  id: string;
  revision: number;
  journal_sequence: number;
  payload_hash: string;
};
export type SourceRead = {
  ref?: SourceRef;
  status: SourceStatus;
  source: "log" | "world";
  event_id?: string;
  fact_id?: string;
  event_type?: string;
  occurred_at?: string;
  log_sequence?: number;
  kind?: "input" | "reply" | "task" | "notification";
  scope?: OperationLogRecord["scope"];
  scope_id?: string | null;
  task_id?: string | null;
  provenance?: string;
  url?: string;
  operation_id?: string;
  extractor?: string;
  original_event_ids: string[];
  related_event_ids?: string[];
  derived?: boolean;
  reason?: string;
  summary?: string;
  attachments?: {
    attachment_id: string;
    name: string;
    media_type: string;
    bytes: number;
    inspected: false;
  }[];
  body?: string;
  body_hash?: string;
  offset?: number;
  total_length?: number;
  next_offset?: number | null;
  truncated: boolean;
  fact?: FactView;
  current?: ReturnType<typeof currentFact>;
};
export function sourceIdentity(store: Store): SourceIdentity {
  const genesis = store.all<WorldGenesis>("WorldGenesis");
  return {
    domain:
      store.projectionFrames[0]?.digest ?? hash("empty-journal:" + store.dir),
    genesis: hash(
      JSON.stringify(
        genesis.map((g) => [g.id, g.revision, g.manifest_ref.sha256]).sort(),
      ),
    ),
  };
}
function eventRef(store: Store, event: OperationLogRecord): SourceRef {
  const frame = store.projectionFrames.find((f) =>
    f.log_records.some((e) => e.event_id === event.event_id),
  );
  if (!frame) throw Error("EVENT_NOT_COMMITTED");
  return {
    ...sourceIdentity(store),
    version: SOURCE_CONTRACT,
    source: "log",
    id: event.event_id,
    revision: 1,
    journal_sequence: frame.sequence,
    payload_hash: event.payload.sha256,
  };
}
function slice(body: string, offset: number, length: number) {
  const chars = Array.from(body);
  if (offset > chars.length) throw Error("INVALID_SOURCE_OFFSET");
  const end = Math.min(chars.length, offset + length);
  return {
    body: chars.slice(offset, end).join(""),
    body_hash: hash(body),
    offset,
    total_length: chars.length,
    next_offset: end < chars.length ? end : null,
    truncated: end < chars.length,
    status: end < chars.length ? ("sliced" as const) : ("ready" as const),
  };
}
function validateSlice(offset: number, length: number) {
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(length) ||
    length < 1 ||
    length > 4000
  )
    throw Error("INVALID_LOG_SLICE");
}
function failure(error: unknown): SourceStatus {
  const e = error as { code?: string; message?: string };
  if (e.code === "ENOENT") return "missing_cas";
  if (
    /CORRUPT_OBJECT|OBJECT_CORRUPT|UNSAFE_OBJECT|INVALID_OBJECT_BINDING|OBJECT_SYMLINK|INVALID_OBJECT_PATH|Unexpected token|JSON/.test(
      e.message ?? "",
    )
  )
    return "corrupt_cas";
  if (e.message === "ATTACHMENT_SOURCE_WITHDRAWN") return "withdrawn";
  return "unavailable";
}
function text(store: Store, ref: ObjectRef): string | undefined {
  // Typed trusted references only; never parse arbitrary paths or recursively follow JSON refs.
  if (!/^text\//.test(ref.media_type) && ref.media_type !== "application/json")
    return;
  return new TextDecoder("utf-8", { fatal: true }).decode(store.bytes(ref));
}
function relatedTaskEvents(
  store: Store,
  event: OperationLogRecord,
  value: TaskResult | Feedback,
) {
  return store
    .executionEvents(value.execution_id)
    .filter((e) => {
      if (
        e.event_id === event.event_id ||
        !["execution.finished", "feedback.delivered"].includes(e.event_type)
      )
        return false;
      try {
        const other = store.read<TaskResult | Feedback>(e.payload);
        return (
          other.task_id === value.task_id &&
          other.detail_ref.sha256 === value.detail_ref.sha256
        );
      } catch {
        return false;
      }
    })
    .map((e) => e.event_id);
}
function inputOriginalIDs(store: Store, input: Input, acceptedID: string) {
  if (!input.feedback_id) return [acceptedID];
  return store
    .events("feedback.delivered")
    .filter((e) => {
      try {
        return store.read<Feedback>(e.payload).id === input.feedback_id;
      } catch {
        return false;
      }
    })
    .map((e) => e.event_id);
}
/** Exact immutable original, with current withdrawal/retention checked before bytes. */
export function readLogSource(
  store: Store,
  eventID: string,
  offset = 0,
  length = 2000,
): SourceRead {
  validateSlice(offset, length);
  const event = store.eventById(eventID);
  // Keep RFC pages out of the general document path used for indexing,
  // summaries and automatic selection. Only an explicit Log read expands T.
  const source =
    event?.event_type === "operation.result"
      ? readExternalPage(store, event)
      : logSourceDocument(store, eventID);
  return source.body === undefined
    ? source
    : { ...source, ...slice(source.body, offset, length) };
}
function readExternalPage(store: Store, event: OperationLogRecord): SourceRead {
  const { execution_id, task_id, session_id } = event.scope;
  const result: SourceRead = {
    source: "log",
    ref: eventRef(store, event),
    event_id: event.event_id,
    event_type: event.event_type,
    occurred_at: event.occurred_at,
    log_sequence: event.sequence,
    scope: event.scope,
    original_event_ids: [],
    status: "unsupported_source",
    truncated: false,
  };
  if (
    event.actor !== "HOST" ||
    event.stream !== "TASK" ||
    session_id !== null ||
    !execution_id ||
    !task_id
  )
    return result;
  try {
    const execution = store.find<Execution>("Execution", execution_id);
    const plan = store.find<TaskPlan>("TaskPlan", task_id);
    if (
      !execution ||
      !plan ||
      execution.task_id !== plan.id ||
      (execution.scope_id ?? null) !== (plan.scope_id ?? null)
    )
      return result;
    if (execution.retention_state === "RETIRED")
      return { ...result, status: "retired" };
    const reader = new TaskEvidence(store, execution);
    const op = reader.json<Operation>(event.payload);
    if (op?.record_type !== "Operation" || op.action.action !== "rfc.read")
      return result;
    const baseline = reader.json<TaskProposal>(plan.proposal_ref);
    const proposal = reader.json<TaskProposal>(
      execution.proposal_ref ??
        store.taskPlanAt(task_id, execution.plan_revision).proposal_ref,
    );
    if (
      baseline.session_id !== store.all<Session>("Session")[0]?.id ||
      proposal.session_id !== baseline.session_id ||
      (proposal.scope_id ?? null) !== (execution.scope_id ?? null)
    )
      return result;
    const query = proposalRfcQuery(proposal);
    if (!query) return result;
    const { page, receipt, event_id } = reader.rfcPage(query, op.id);
    if (event_id !== event.event_id) return result;
    return {
      ...result,
      status: "ready",
      kind: "task",
      task_id,
      scope_id: execution.scope_id ?? null,
      provenance: "EXTERNAL",
      original_event_ids: [event_id],
      body: page.text,
      operation_id: op.id,
      url: receipt.url,
      extractor: receipt.extractor,
    };
  } catch (error) {
    return { ...result, status: failure(error) };
  }
}

/** Full original for host-side projection/selection only. Public tools use sliced
 * readLogSource; this accepts an event identity, never a caller-supplied CAS ref. */
export function logSourceDocument(
  store: Store,
  eventID: string,
  options?: { throwOnReadError: true },
): SourceRead {
  const event = store.eventById(eventID);
  const result: SourceRead = {
    source: "log",
    event_id: eventID,
    status: "missing_event",
    original_event_ids: [],
    truncated: false,
  };
  if (!event) return result;
  Object.assign(result, {
    ref: eventRef(store, event),
    event_type: event.event_type,
    occurred_at: event.occurred_at,
    log_sequence: event.sequence,
    scope: event.scope,
    task_id: event.scope.task_id,
    scope_id: null,
  });
  let body: string | undefined;
  try {
    assertActiveSourceEvents(store, [eventID]);
    if (event.event_type === "input.accepted") {
      const input = store.read<Input>(event.payload);
      const current = store.find<Input>("Input", input.id);
      if (!current) return { ...result, status: "unavailable" };
      if (current.state === "WITHDRAWN")
        return { ...result, status: "withdrawn" };
      result.kind = "input";
      result.provenance = input.producer;
      result.original_event_ids = inputOriginalIDs(store, input, eventID);
      const original =
        input.producer === "ENVIRONMENT"
          ? handledEnvironmentText(store, current)
          : undefined;
      if (input.producer !== "MASTER" && original?.event.event_id !== eventID)
        return {
          ...result,
          status: "derived",
          derived: true,
          reason: "input_projection",
        };
      result.original_event_ids = [eventID];
      body = original?.text ?? text(store, input.payload);
      if (input.attachments?.length)
        result.attachments = input.attachments.map((a) => ({
          attachment_id: a.attachment_id,
          name: a.name,
          media_type: a.content.media_type,
          bytes: a.content.bytes,
          inspected: false,
        }));
    } else if (event.event_type === "main.message") {
      const message = store.read<AgentMessage>(event.payload);
      if (withdrawnSource(store, message))
        return { ...result, status: "withdrawn" };
      if (isVerifiedTurnContextMessage(store, message))
        return {
          ...result,
          status: "derived",
          derived: true,
          provenance: "HOST",
          reason: "host_turn_context",
        };
      if (message.role === "assistant" && message.stopReason === "stop") {
        body = contentText(message.content.filter((p) => p.type === "text"));
        result.kind = "reply";
        result.provenance = "MODEL";
        result.original_event_ids = [eventID];
      } else if (message.role === "user") {
        const form = attachmentForm(store, message);
        if (form) {
          if (form.input.state === "WITHDRAWN")
            return { ...result, status: "withdrawn" };
          body = form.typedText ?? undefined;
          result.provenance = form.input.producer;
          result.original_event_ids = [attachmentTag(message)!.source_event_id];
          result.attachments = form.input.attachments!.map((a) => ({
            attachment_id: a.attachment_id,
            name: a.name,
            media_type: a.content.media_type,
            bytes: a.content.bytes,
            inspected: false,
          }));
        } else {
          const value = contentText(message.content);
          const inputs = store
            .indexed<Input>("Input", "payload.sha256", [hash(value)])
            .filter(
              (i) =>
                i.session_id === event.scope.session_id &&
                !i.attachments?.length &&
                Date.parse(i.received_at) === message.timestamp,
            );
          if (inputs.length !== 1)
            return { ...result, status: "unsupported_source" };
          const input = inputs[0];
          if (input.state === "WITHDRAWN")
            return { ...result, status: "withdrawn" };
          body = text(store, input.payload);
          result.provenance = input.producer;
          result.original_event_ids = [
            ...store.inputAcceptedEventIDs(input.id),
          ];
        }
        result.kind = "input";
        result.derived = true;
        result.reason = "input_message_projection";
        if (result.provenance !== "MASTER")
          return { ...result, status: "derived", body: undefined };
      } else
        return {
          ...result,
          status: "derived",
          derived: true,
          reason:
            message.role === "toolResult"
              ? "tool_projection"
              : "intermediate_message",
        };
    } else if (
      ["execution.finished", "feedback.delivered"].includes(event.event_type)
    ) {
      const value = store.read<TaskResult | Feedback>(event.payload);
      const execution = store.find<Execution>("Execution", value.execution_id);
      result.kind = "task";
      result.provenance = "TASK_REPORT";
      result.task_id = value.task_id;
      result.scope_id = value.scope_id ?? execution?.scope_id ?? null;
      result.original_event_ids = [eventID];
      if (execution?.retention_state === "RETIRED")
        return { ...result, status: "retired" };
      result.related_event_ids = relatedTaskEvents(store, event, value);
      body = text(store, value.detail_ref);
      result.summary = value.summary;
    } else if (event.event_type === "notification.queued") {
      const value = store.read<Notification>(event.payload);
      result.kind = "notification";
      result.provenance = "HOST";
      result.original_event_ids = [eventID];
      body = text(store, value.message);
    } else return { ...result, status: "unsupported_source" };
  } catch (error) {
    // Crop verification classifies missing evidence itself. A programming
    // error in the bounded reader must abort publication, not look like a miss.
    if (options?.throwOnReadError) throw error;
    // Suppress all payload-derived metadata on withdrawal and unavailable reads.
    return {
      source: result.source,
      ref: result.ref,
      event_id: eventID,
      event_type: event.event_type,
      occurred_at: event.occurred_at,
      log_sequence: event.sequence,
      scope: event.scope,
      original_event_ids: [],
      status: failure(error),
      truncated: false,
    };
  }
  if (body === undefined) return { ...result, status: "unsupported_format" };
  return {
    ...result,
    status: "ready",
    body,
    body_hash: hash(body),
    total_length: Array.from(body).length,
  };
}

function currentFact(
  fact: FactView | undefined,
  snapshot: WorldSnapshot,
  at: string,
  frozenRevision: number,
) {
  return {
    status: fact?.status ?? "MISSING",
    revision: fact?.revision ?? null,
    evidence_status: fact?.evidence_status ?? "EVIDENCE_UNAVAILABLE",
    as_of: at,
    effective: !!fact && isCurrentFact(fact, snapshot, at),
    same_revision: fact?.revision === frozenRevision,
    constraint_authority:
      !!fact &&
      fact.revision === frozenRevision &&
      fact.source_kind === "MASTER" &&
      fact.evidence_status === "ACTIVE" &&
      isCurrentFact(fact, snapshot, at),
    replaces_id: fact?.replaces_id ?? null,
    replaced_by_ids: snapshot.facts
      .filter((f) => f.replaces_id === fact?.id)
      .map((f) => f.id)
      .sort(),
  };
}
function worldRow(
  store: Store,
  fact: FactView,
  snapshot: WorldSnapshot,
  watermark: number,
  at: string,
): SourceRead {
  return {
    source: "world",
    fact_id: fact.id,
    ref: {
      ...sourceIdentity(store),
      version: SOURCE_CONTRACT,
      source: "world",
      id: fact.id,
      revision: fact.revision,
      journal_sequence: watermark,
      payload_hash: hash(JSON.stringify(factValue(fact))),
    },
    status: "ready",
    occurred_at: fact.observed_at,
    provenance: fact.source_kind,
    original_event_ids: fact.evidence_event_ids,
    fact,
    current: currentFact(
      snapshot.facts.find((f) => f.id === fact.id),
      snapshot,
      at,
      fact.revision,
    ),
    truncated: false,
  };
}
function factValue(fact: FactView) {
  const { evidence_status: _e, stale: _s, ...record } = fact;
  return record;
}
export function readWorldSource(
  store: Store,
  factID: string,
  options: { journal_sequence?: number; offset?: number; length?: number } = {},
): SourceRead {
  const offset = options.offset ?? 0,
    length = options.length ?? 2000;
  validateSlice(offset, length);
  const watermark = options.journal_sequence ?? store.sequence,
    at = now();
  const current = worldSnapshot(store, at);
  let snapshot: WorldSnapshot;
  try {
    snapshot =
      options.journal_sequence === undefined
        ? current
        : worldSnapshotAt(store, at, watermark);
  } catch (error) {
    return {
      source: "world",
      fact_id: factID,
      status: failure(error),
      original_event_ids: [],
      truncated: false,
    };
  }
  const fact = snapshot.facts.find((f) => f.id === factID);
  if (!fact)
    return {
      source: "world",
      fact_id: factID,
      status: "missing_fact",
      original_event_ids: [],
      truncated: false,
    };
  const row = worldRow(store, fact, current, watermark, at);
  const body =
    typeof fact.value === "string" ? fact.value : JSON.stringify(fact.value);
  return { ...row, ...slice(body, offset, length) };
}
/** Re-read a persisted selection; foreign/stale identities are never silently rebound. */
export function readSource(
  store: Store,
  ref: SourceRef,
  offset = 0,
  length = 2000,
): SourceRead {
  const identity = sourceIdentity(store);
  if (
    ref.version !== SOURCE_CONTRACT ||
    ref.domain !== identity.domain ||
    ref.genesis !== identity.genesis ||
    !["log", "world"].includes(ref.source)
  )
    throw Error("SOURCE_IDENTITY_MISMATCH");
  const result =
    ref.source === "log"
      ? readLogSource(store, ref.id, offset, length)
      : readWorldSource(store, ref.id, {
          journal_sequence: ref.journal_sequence,
          offset,
          length,
        });
  if (
    result.ref &&
    (result.ref.revision !== ref.revision ||
      result.ref.payload_hash !== ref.payload_hash ||
      result.ref.journal_sequence !== ref.journal_sequence)
  )
    throw Error("SOURCE_IDENTITY_MISMATCH");
  return result;
}

/** Reauthenticate one host-composed contiguous span of #144 slices. Public
 * calls remain bounded by validateSlice and do not accept a wider range. */
export function readSourceRange(
  store: Store,
  ref: SourceRef,
  offset: number,
  length: number,
): SourceRead {
  if (!Number.isSafeInteger(length) || length < 1)
    throw Error("INVALID_LOG_SLICE");
  let result = readSource(store, ref, offset, Math.min(4000, length));
  while (result.next_offset != null && result.next_offset - offset < length) {
    const next = readSource(
      store,
      ref,
      result.next_offset,
      Math.min(4000, length - (result.next_offset - offset)),
    );
    if (
      next.body === undefined ||
      next.body_hash !== result.body_hash ||
      next.offset !== result.next_offset
    )
      throw Error("SOURCE_IDENTITY_MISMATCH");
    result = { ...next, offset, body: result.body! + next.body };
  }
  return result;
}

export type SourceListOptions = {
  source: "log" | "world";
  cursor?: string | null;
  limit?: number;
  scan_limit?: number;
  from?: string | null;
  to?: string | null;
  scope_id?: string | null;
  task_id?: string | null;
  session_id?: string | null;
  event_kinds?: string[] | null;
  after_sequence?: number;
  subject?: string | null;
  predicate?: string | null;
  topic?: string | null;
  fact_id?: string;
  history?: boolean;
  as_of?: string;
};
type Cursor = SourceIdentity & {
  version: number;
  policy: string;
  source: "log" | "world";
  filter_digest: string;
  journal_sequence: number;
  journal_digest: string;
  upper_event_sequence: number;
  as_of: string;
  after_sequence: number;
  after_id: string;
};
const cursorKeys =
  "after_id,after_sequence,as_of,domain,filter_digest,genesis,journal_digest,journal_sequence,policy,source,upper_event_sequence,version";
function iso(value: string) {
  if (!/(Z|[+-]\d\d:\d\d)$/.test(value) || !Number.isFinite(Date.parse(value)))
    throw Error("INVALID_SOURCE_TIME");
  return new Date(value).toISOString();
}
function normalized(options: SourceListOptions) {
  const keys = [
    "source",
    "cursor",
    "limit",
    "scan_limit",
    "from",
    "to",
    "scope_id",
    "task_id",
    "session_id",
    "event_kinds",
    "after_sequence",
    "subject",
    "predicate",
    "topic",
    "fact_id",
    "history",
    "as_of",
  ];
  if (
    Object.keys(options).some((k) => !keys.includes(k)) ||
    !["log", "world"].includes(options.source)
  )
    throw Error("UNSUPPORTED_SOURCE_FILTER");
  if (
    options.source === "log" &&
    [
      options.subject,
      options.predicate,
      options.topic,
      options.fact_id,
      options.history,
    ].some((v) => v != null)
  )
    throw Error("UNSUPPORTED_SOURCE_FILTER");
  if (
    options.source === "world" &&
    (options.event_kinds != null || options.after_sequence != null)
  )
    throw Error("UNSUPPORTED_SOURCE_FILTER");
  const from = options.from ? iso(options.from) : null,
    to = options.to ? iso(options.to) : null;
  if (from && to && from >= to) throw Error("INVALID_SOURCE_TIME");
  if (
    !Number.isSafeInteger(options.after_sequence ?? 0) ||
    (options.after_sequence ?? 0) < 0
  )
    throw Error("INVALID_SOURCE_RANGE");
  for (const value of [options.scope_id, options.task_id, options.session_id])
    if (value != null && (typeof value !== "string" || !value.length))
      throw Error("INVALID_SOURCE_FILTER");
  if (
    options.event_kinds &&
    (!Array.isArray(options.event_kinds) ||
      options.event_kinds.some((k) => typeof k !== "string" || !k))
  )
    throw Error("INVALID_SOURCE_FILTER");
  return {
    source: options.source,
    from,
    to,
    scope_id: options.scope_id ?? null,
    task_id: options.task_id ?? null,
    session_id: options.session_id ?? null,
    event_kinds: options.event_kinds
      ? [...new Set(options.event_kinds)].sort()
      : null,
    after_sequence: options.after_sequence ?? 0,
    subject: options.subject ?? null,
    predicate: options.predicate ?? null,
    topic: options.topic ?? null,
    fact_id: options.fact_id ?? null,
    history: options.history ?? false,
    as_of: options.as_of ? iso(options.as_of) : null,
  };
}
function boundary(
  store: Store,
  options: SourceListOptions,
  filters: ReturnType<typeof normalized>,
): Cursor {
  const identity = sourceIdentity(store),
    digest = hash(JSON.stringify(filters)),
    policy = SOURCE_POLICY + ":" + WORLD_POLICY;
  if (!options.cursor)
    return {
      ...identity,
      version: SOURCE_CONTRACT,
      policy,
      source: options.source,
      filter_digest: digest,
      journal_sequence: store.sequence,
      journal_digest: store.digest,
      upper_event_sequence: store.eventSequence,
      as_of: filters.as_of ?? now(),
      after_sequence: filters.after_sequence,
      after_id: "",
    };
  try {
    if (options.cursor.length > 8192) throw Error();
    const c: Cursor = JSON.parse(
      Buffer.from(options.cursor, "base64url").toString(),
    );
    if (
      Object.keys(c).sort().join(",") !== cursorKeys ||
      c.version !== SOURCE_CONTRACT ||
      c.policy !== policy ||
      c.domain !== identity.domain ||
      c.genesis !== identity.genesis ||
      c.source !== options.source ||
      c.filter_digest !== digest ||
      !Number.isSafeInteger(c.upper_event_sequence) ||
      c.upper_event_sequence < 0 ||
      !Number.isSafeInteger(c.after_sequence) ||
      c.after_sequence < filters.after_sequence ||
      typeof c.after_id !== "string" ||
      iso(c.as_of) !== c.as_of ||
      (filters.as_of && c.as_of !== filters.as_of) ||
      store.journalDigestAt(c.journal_sequence) !== c.journal_digest
    )
      throw Error();
    const upper =
      store.projectionFrames
        .slice(0, c.journal_sequence)
        .flatMap((f) => f.log_records)
        .at(-1)?.sequence ?? 0;
    if (
      upper !== c.upper_event_sequence ||
      (c.source === "log" && c.after_sequence > upper)
    )
      throw Error();
    return c;
  } catch {
    throw Error("INVALID_SOURCE_CURSOR: start a new range");
  }
}
/** Freeze (or validate) an enumeration boundary without consuming its first row.
 * Host searches can replay this exact range to rank its complete membership. */
export function sourceRangeCursor(store: Store, options: SourceListOptions) {
  return Buffer.from(
    JSON.stringify(boundary(store, options, normalized(options))),
  ).toString("base64url");
}
function associations(store: Store, event: OperationLogRecord) {
  let scope_id: string | null = null,
    task_id = event.scope.task_id;
  if (["execution.finished", "feedback.delivered"].includes(event.event_type)) {
    const value = store.read<TaskResult | Feedback>(event.payload);
    scope_id =
      value.scope_id ??
      store.find<Execution>("Execution", value.execution_id)?.scope_id ??
      null;
    task_id = value.task_id;
  } else if (event.scope.execution_id)
    scope_id =
      store.find<Execution>("Execution", event.scope.execution_id)?.scope_id ??
      null;
  return { scope_id, task_id, session_id: event.scope.session_id };
}
function matchesAssociations(
  store: Store,
  event: OperationLogRecord,
  filters: ReturnType<typeof normalized>,
) {
  if (!filters.scope_id && !filters.task_id && !filters.session_id) return true;
  const a = associations(store, event);
  return (
    (!filters.scope_id || filters.scope_id === a.scope_id) &&
    (!filters.task_id || filters.task_id === a.task_id) &&
    (!filters.session_id || filters.session_id === a.session_id)
  );
}
function metadata(read: SourceRead): SourceRead {
  const {
    body: _b,
    summary: _s,
    attachments: _a,
    offset: _o,
    next_offset: _n,
    ...meta
  } = read;
  return {
    ...meta,
    status: meta.status === "sliced" ? "ready" : meta.status,
    truncated: false,
  };
}
/** Ascending stable membership; limit is returned rows, scan_limit is per-page work.
 * Empty pages may have continuation. Neither limit is an aggregate work quota. */
export function listSources(store: Store, options: SourceListOptions) {
  const filters = normalized(options),
    c = boundary(store, options, filters),
    limit = options.limit ?? 20,
    scanLimit = options.scan_limit ?? 100;
  for (const [value, max] of [
    [limit, 100],
    [scanLimit, 1000],
  ])
    if (!Number.isSafeInteger(value) || value < 1 || value > max)
      throw Error("INVALID_SOURCE_LIMIT");
  const rows: SourceRead[] = [],
    unavailable: string[] = [];
  let scanned = 0,
    skipped = 0,
    afterSequence = c.after_sequence,
    afterID = c.after_id,
    remaining = false;
  const currentAt = now();
  let conflicts: ReturnType<typeof worldConflicts> = [];
  let ready = true;
  if (options.source === "log") {
    const events = store.logs
      .filter(
        (e) =>
          e.sequence > c.after_sequence && e.sequence <= c.upper_event_sequence,
      )
      .sort(
        (a, b) =>
          a.sequence - b.sequence || a.event_id.localeCompare(b.event_id),
      );
    for (const event of events) {
      if (scanned >= scanLimit || rows.length >= limit) {
        remaining = true;
        break;
      }
      scanned++;
      afterSequence = event.sequence;
      afterID = event.event_id;
      try {
        if (
          (filters.from &&
            Date.parse(event.occurred_at) < Date.parse(filters.from)) ||
          (filters.to &&
            Date.parse(event.occurred_at) >= Date.parse(filters.to)) ||
          (filters.event_kinds &&
            !filters.event_kinds.includes(event.event_type)) ||
          !matchesAssociations(store, event, filters)
        ) {
          skipped++;
          continue;
        }
        rows.push(
          metadata(
            event.event_type === "operation.result"
              ? logSourceDocument(store, event.event_id)
              : readLogSource(store, event.event_id, 0, 1),
          ),
        );
      } catch {
        unavailable.push(event.event_id);
      }
    }
  } else {
    let frozen: WorldSnapshot;
    try {
      frozen = worldSnapshotAt(store, c.as_of, c.journal_sequence);
    } catch {
      throw Error("SOURCE_SNAPSHOT_UNAVAILABLE: start a new range");
    }
    ready = frozen.ready;
    const current = worldSnapshot(store, currentAt);
    let subject = filters.subject;
    if (subject) {
      const resolved = resolveWorldEntity(
        frozen.entities,
        subject,
        filters.history || !!filters.fact_id,
      );
      if (resolved.status !== "resolved")
        throw Error("ENTITY_" + resolved.status.toUpperCase());
      subject = resolved.entity.id;
    }
    const effective = currentFactPredicate(frozen, c.as_of);
    const members = frozen.facts.filter(
      (f) =>
        (!subject || f.subject_id === subject) &&
        (!filters.predicate || f.predicate_key === filters.predicate) &&
        (!filters.topic || f.topic === filters.topic) &&
        (!filters.fact_id || f.id === filters.fact_id) &&
        (filters.history || !!filters.fact_id || effective(f)) &&
        (!filters.from ||
          Date.parse(f.observed_at) >= Date.parse(filters.from)) &&
        (!filters.to || Date.parse(f.observed_at) < Date.parse(filters.to)),
    );
    conflicts = worldConflicts(members, c.as_of);
    for (const fact of members
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .filter((f) => f.id > c.after_id)) {
      if (scanned >= scanLimit || rows.length >= limit) {
        remaining = true;
        break;
      }
      scanned++;
      afterID = fact.id;
      try {
        if (
          (filters.scope_id || filters.task_id || filters.session_id) &&
          !fact.evidence_event_ids.some((id) => {
            const event = store.eventById(id);
            return !!event && matchesAssociations(store, event, filters);
          })
        ) {
          skipped++;
          continue;
        }
        rows.push(
          worldRow(store, fact, current, c.journal_sequence, currentAt),
        );
      } catch {
        unavailable.push(fact.id);
      }
    }
  }
  const next_cursor = remaining
    ? Buffer.from(
        JSON.stringify({
          ...c,
          after_sequence: afterSequence,
          after_id: afterID,
        }),
      ).toString("base64url")
    : null;
  return {
    source: options.source,
    status: !ready
      ? "not_ready"
      : unavailable.length
        ? "partial"
        : rows.length
          ? "ready"
          : "no_hit",
    rows,
    conflicts,
    next_cursor,
    complete: ready && !remaining && !unavailable.length,
    range: {
      ...sourceIdentity(store),
      contract_version: SOURCE_CONTRACT,
      policy: c.policy,
      filters,
      journal_sequence: c.journal_sequence,
      journal_digest: c.journal_digest,
      upper_event_sequence: c.upper_event_sequence,
      as_of: c.as_of,
      current_journal_sequence: store.sequence,
      current_upper_event_sequence: store.eventSequence,
      after_sequence: c.after_sequence,
      through_sequence: afterSequence,
      after_id: c.after_id,
      through_id: afterID,
    },
    coverage: {
      scanned,
      returned: rows.length,
      skipped,
      unavailable_ids: unavailable,
      unread: remaining,
    },
  };
}
