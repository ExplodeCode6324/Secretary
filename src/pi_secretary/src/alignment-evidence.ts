/** Authority for an alignment proposal comes only from a selected, actually
 * read, current typed original. All provider fields are untrusted. */
import { isDeepStrictEqual } from "node:util";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import type {
  AlignmentJob,
  Consciousness,
  Execution,
  Feedback,
  Input,
  MemoryCommitment,
  Operation,
  Session,
  TaskPlan,
  TaskProposal,
  TaskResult,
  WorkItem,
  WorldAssertion,
} from "./contracts.ts";
import {
  ALIGNMENT_POLICY,
  AlignmentStale,
  type AlignmentContext,
  type AlignmentProposal,
  type AlignmentReads,
  type AlignmentSelection,
} from "./memory-alignment-contract.ts";
import { alignmentSchedule } from "./memory-alignment-schedule.ts";
import {
  logSourceDocument,
  readSourceRange,
  sourceIdentity,
  type SourceRead,
  type SourceRef,
} from "./memory-sources.ts";
import { memoryItems, type DeltaSources } from "./memory-state.ts";
import { migrateCommitments } from "./memory.ts";
import { explicitAssistantPromise } from "./memory-extraction.ts";
import { hash, now, type Store } from "./store.ts";
import { worldSnapshot } from "./world-recall.ts";
import {
  summaryEdit,
  worldSummaryEdit,
  type SummaryEdit,
} from "./alignment-summary.ts";
import { worldConflicts } from "./world-accept.ts";

export const AUTHORITY_POLICY = "alignment-authority-v1";

export function owner({ job, store, sessionID }: AlignmentContext) {
  const schedule = alignmentSchedule(store, sessionID);
  const identity = sourceIdentity(store);
  if (
    schedule.owner_job_id !== job.id ||
    schedule.state !== "active" ||
    job.policy_id !== ALIGNMENT_POLICY ||
    job.owner_epoch !== store.epoch ||
    job.domain !== identity.domain ||
    job.genesis !== identity.genesis ||
    !job.sweep_id ||
    !["VALIDATE", "PUBLISH"].includes(job.stage) ||
    job.session_id !== sessionID ||
    !isDeepStrictEqual(store.find("AlignmentJob", job.id), job)
  )
    throw new AlignmentStale("ALIGNMENT_OWNER_STALE");
  return job.sweep_id;
}

export function selectedRead(
  store: Store,
  job: AlignmentJob,
  p: AlignmentProposal,
  sources?: readonly SourceRead[],
) {
  if (!job.selection_ref || !job.read_ref) return;
  const selected = store.read<AlignmentSelection>(job.selection_ref);
  const read = store.read<AlignmentReads>(job.read_ref);
  if (
    selected.version !== 1 ||
    read.version !== 1 ||
    selected.lane !== job.lane
  )
    return;
  return read.reads.find(
    (r) =>
      r.ref?.id === p.source_id &&
      selected.refs.some((ref) => isDeepStrictEqual(ref, r.ref)) &&
      (!sources ||
        sources.some(
          (s) =>
            isDeepStrictEqual(r.ref, s.ref) &&
            r.offset === s.offset &&
            r.body === s.body &&
            r.summary === s.summary,
        )) &&
      (r.status === "ready" || r.status === "sliced") &&
      !r.derived &&
      (r.body?.includes(p.quote) || r.summary?.includes(p.quote)),
  );
}

export type Evidence = DeltaSources & {
  provenance: string;
  eventIDs: string[];
  ref: SourceRef;
  bodyHash: string;
  original: string;
  taskID?: string;
  priorWorld?: { id: string; revision: number; edit: SummaryEdit };
};

export function evidence(
  store: Store,
  sessionID: string,
  read: SourceRead,
  p: AlignmentProposal,
): Evidence | undefined {
  const ref = read.ref;
  if (!ref || !p.quote?.trim() || ref.id !== p.source_id || !read.body_hash)
    return;
  const doc = readSourceRange(
    store,
    ref,
    read.offset ?? 0,
    Math.max(1, Array.from(read.body ?? "").length),
  );
  if (
    read.body_hash !== doc.body_hash ||
    doc.body !== read.body ||
    doc.derived ||
    (doc.status !== "ready" && doc.status !== "sliced") ||
    !(
      doc.body?.includes(p.quote) ||
      (doc.summary?.includes(p.quote) && doc.summary === read.summary)
    )
  )
    return;
  const events = doc.original_event_ids.map((id) => store.eventById(id));
  const event = events[0];
  if (!event || events.some((e) => !e)) return;
  const value: Evidence = {
    ref,
    bodyHash: read.body_hash,
    original: doc.body ?? "",
    eventIDs: doc.original_event_ids,
    refs: events.map((e) => e!.payload),
    sequence: Math.min(...events.map((e) => e!.sequence)),
    at: doc.occurred_at!,
    provenance: doc.provenance ?? "UNRESOLVED",
    master: false,
    success: false,
    partial: false,
    unknown: false,
    taskRefs: new Set(),
  };
  if (ref.source === "world") {
    if (
      !doc.current?.same_revision ||
      !doc.current.effective ||
      doc.current.evidence_status !== "ACTIVE" ||
      doc.fact?.stale
    )
      return;
    const at = now();
    const { facts } = worldSnapshot(store, at);
    if (worldConflicts(facts, at).some((g) => g.fact_ids.includes(ref.id)))
      return;
    value.master = doc.current.constraint_authority;
    if (
      value.master &&
      (p.patch?.field === "summary" ||
        (p.patch?.field === "constraints" &&
          typeof p.patch.preimage === "string")) &&
      typeof p.patch.value === "string" &&
      doc.fact?.replaces_id &&
      doc.fact.value === p.quote
    ) {
      const old = facts.find((v) => v.id === doc.fact!.replaces_id);
      if (
        old?.status === "SUPERSEDED" &&
        old.evidence_status === "ACTIVE" &&
        old.source_kind === "MASTER" &&
        old.subject_id === doc.fact.subject_id &&
        old.predicate_key === doc.fact.predicate_key &&
        old.topic === doc.fact.topic &&
        typeof old.value === "string"
      ) {
        const edit = worldSummaryEdit(old.value, p.quote);
        if (edit)
          value.priorWorld = { id: old.id, revision: old.revision, edit };
      }
    }
    return value;
  }
  if (
    (event.scope.session_id !== sessionID &&
      !(
        event.scope.session_id === null &&
        event.event_type === "execution.finished"
      )) ||
    event.event_id !== ref.id ||
    event.payload.sha256 !== ref.payload_hash ||
    events.length !== 1
  )
    return;
  if (event.event_type === "input.accepted") {
    const input = store.read<Input>(event.payload);
    if (
      event.actor !== "MASTER_UI" ||
      input.producer !== "MASTER" ||
      input.session_id !== sessionID ||
      input.failure_action ||
      !store.inputAcceptedEventIDs(input.id).includes(ref.id)
    )
      return;
    // The overlap guard must see the whole original even when later
    // discovery used a different slice boundary for the same source.
    value.original = store.bytes(input.payload).toString();
    value.refs = [input.payload];
    value.master = true;
  } else if (event.event_type === "main.message") {
    const msg = store.read<AssistantMessage>(event.payload);
    if (
      event.actor !== "MAIN" ||
      event.scope.task_id ||
      event.scope.execution_id ||
      msg.role !== "assistant" ||
      msg.stopReason !== "stop" ||
      msg.errorMessage ||
      msg.content.some((part) => part.type === "toolCall") ||
      doc.provenance !== "MODEL"
    )
      return;
    value.original = logSourceDocument(store, ref.id).body!;
  } else if (doc.kind === "task") {
    const payload = store.read<Feedback | TaskResult>(event.payload);
    const plan = store.find<TaskPlan>("TaskPlan", payload.task_id);
    const run = store.find<Execution>("Execution", payload.execution_id);
    if (
      !plan ||
      !run ||
      run.task_id !== plan.id ||
      event.scope.task_id !== plan.id ||
      store.read<TaskProposal>(plan.proposal_ref).session_id !== sessionID ||
      (payload.record_type === "TaskResult"
        ? event.scope.execution_id !== run.id
        : payload.record_type !== "Feedback" ||
          !store.find("Feedback", payload.id))
    )
      return;
    const feedback = payload.record_type === "Feedback" ? payload : undefined;
    if (feedback) {
      const live = store.get<Feedback>("Feedback", feedback.id);
      if (
        live.task_id !== plan.id ||
        live.execution_id !== run.id ||
        live.kind !== feedback.kind ||
        live.summary !== feedback.summary ||
        live.result_id !== feedback.result_id ||
        live.detail_ref.sha256 !== feedback.detail_ref.sha256 ||
        live.state === "SUPPRESSED"
      )
        return;
    }
    const result =
      payload.record_type === "TaskResult"
        ? payload
        : feedback?.result_id
          ? store.find<TaskResult>("TaskResult", feedback.result_id)
          : undefined;
    if (
      result &&
      (result.task_id !== plan.id ||
        result.execution_id !== run.id ||
        !isDeepStrictEqual(result, store.find("TaskResult", result.id)))
    )
      return;
    value.taskID = plan.id;
    value.taskRefs = new Set([run.id, plan.id]);
    value.at = feedback?.created_at ?? result!.observed_at;
    value.refs = [payload.detail_ref];
    value.success =
      result?.outcome === "SUCCEEDED" &&
      run.state === "SUCCEEDED" &&
      !result.needs_action;
    value.partial = result?.outcome === "PARTIAL";
    value.unknown =
      result?.outcome === "UNKNOWN" || feedback?.kind === "UNKNOWN";
  } else if (doc.kind !== "notification") return;
  return value;
}

export const scopeKey = (s: string) =>
  s.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
const sourced = (quote: string, value: unknown) =>
  typeof value === "string" && !!value.trim() && quote.includes(value);

function questionPreimage(index: unknown, preimage: unknown) {
  return (
    typeof index === "number" &&
    Number.isSafeInteger(index) &&
    index >= 0 &&
    typeof preimage === "string" &&
    !!preimage.trim()
  );
}

export function validateProposal(p: AlignmentProposal, ev: Evidence) {
  if (p.resolution !== undefined) {
    const r = p.resolution;
    if (
      !r ||
      p.change !== "waiting" ||
      p.target_kind !== "item" ||
      !ev.master ||
      ev.ref.source !== "log" ||
      !ev.original.includes(p.quote) ||
      p.residual_scope !== p.quote ||
      p.patch ||
      Object.keys(r).some(
        (k) => k !== "summary_from" && k !== "answered_question",
      ) ||
      (!r.summary_from && !r.answered_question) ||
      (r.summary_from !== undefined &&
        (typeof r.summary_from !== "string" || !r.summary_from.trim())) ||
      (r.answered_question !== undefined &&
        (!questionPreimage(
          r.answered_question?.index,
          r.answered_question?.preimage,
        ) ||
          Object.keys(r.answered_question).some(
            (k) => k !== "index" && k !== "preimage",
          )))
    )
      return "UNSOURCED_RESOLUTION";
  }
  if (p.change === "pointer" || p.change === "keep" || p.change === "conflict")
    return;
  if (ev.provenance === "MODEL") {
    if (
      p.change !== "create" ||
      p.target_kind !== "commitment" ||
      p.text !== p.quote ||
      p.task_refs?.length ||
      p.item ||
      p.patch ||
      p.world_change ||
      p.residual_scope ||
      !explicitAssistantPromise(ev.original, p.quote)
    )
      return "MODEL_PROMISE_REQUIRED";
  } else if (!ev.master && !ev.taskID) return "SOURCE_NOT_AUTHORITY";
  if (p.change === "world") {
    if (p.target_kind !== "world" || ev.ref.source !== "log" || !p.world_change)
      return "INVALID_WORLD_SOURCE";
    return;
  }
  if (
    !["commitment", "item"].includes(p.target_kind) ||
    p.world_change ||
    ![
      "create",
      "field_patch",
      "progress",
      "waiting",
      "partial",
      "complete",
      "cancel",
    ].includes(p.change)
  )
    return "INVALID_MEMORY_CHANGE";
  if (
    p.task_refs !== undefined &&
    (!Array.isArray(p.task_refs) || p.task_refs.length)
  )
    return "HISTORICAL_TASK_LINK_FORBIDDEN";
  if (
    (p.residual_scope !== undefined && typeof p.residual_scope !== "string") ||
    (p.target_id !== undefined && typeof p.target_id !== "string")
  )
    return "INVALID_MEMORY_CHANGE";
  if (p.change === "create") {
    if (
      p.target_id ||
      (p.target_revision ?? 0) !== 0 ||
      p.patch ||
      p.residual_scope ||
      (ev.ref.source === "world" && p.target_kind === "commitment") ||
      !sourced(p.quote, p.text) ||
      (ev.taskID && !ev.master)
    )
      return "UNSOURCED_CREATE";
    if (
      p.item &&
      (p.target_kind !== "item" ||
        Object.keys(p.item).some(
          (key) => !["constraints", "decisions"].includes(key),
        ) ||
        [p.item.constraints, p.item.decisions].some(
          (list) =>
            list !== undefined &&
            (!Array.isArray(list) || list.some((v) => !sourced(p.quote, v))),
        ))
    )
      return "UNSOURCED_ITEM";
  } else {
    if (
      !p.target_id ||
      !Number.isSafeInteger(p.target_revision) ||
      p.target_revision! < 1 ||
      p.item ||
      p.text
    )
      return "TARGET_REQUIRED";
    if (p.change === "field_patch") {
      if (
        p.patch?.field === "open_questions" &&
        (!ev.master ||
          ev.ref.source !== "log" ||
          !ev.original.includes(p.quote) ||
          p.patch.value !== null ||
          !questionPreimage(p.patch.index, p.patch.preimage))
      )
        return "INVALID_QUESTION_RESOLUTION";
      if (
        (!ev.master && !(ev.taskID && p.patch?.field === "source_refs")) ||
        p.target_kind !== "item" ||
        p.residual_scope ||
        !p.patch ||
        ((ev.priorWorld ||
          p.patch.replace !== undefined ||
          (p.patch.value !== null && !sourced(p.quote, p.patch.value))) &&
          !summaryEdit(p, ev.priorWorld?.edit))
      )
        return "UNSOURCED_PATCH";
    } else if (
      p.patch ||
      ev.ref.source === "world" ||
      (p.residual_scope && !sourced(p.quote, p.residual_scope))
    )
      return "UNSOURCED_LIFECYCLE";
  }
}

function targets(store: Store, session: Session, p: AlignmentProposal) {
  const cs = store.get<Consciousness>(
    "Consciousness",
    session.consciousness_id,
  );
  const rows: (WorkItem | MemoryCommitment)[] =
    p.target_kind === "item"
      ? memoryItems(store, cs)
      : p.target_kind === "commitment"
        ? migrateCommitments(cs)
        : [];
  return rows.filter((row) => {
    if (p.change !== "create")
      return ("item_id" in row ? row.item_id : row.id) === p.target_id;
    const text = "item_id" in row ? row.summary : row.text;
    return (
      (row.obligation_scope &&
        scopeKey(row.obligation_scope) === scopeKey(p.scope)) ||
      text === p.text ||
      ("item_id" in row &&
        p.item?.constraints?.some((c) => row.constraints.includes(c))) ||
      (!("item_id" in row) &&
        (text.includes(p.quote) || p.quote.includes(text)))
    );
  });
}

/** Identify only the authority actually relied on. A session-wide memory
 * revision, unrelated target or a later catalog watermark is not a dependency. */
export function dependencies(
  ctx: AlignmentContext,
  p: AlignmentProposal,
  ev: Evidence,
) {
  const { store, sessionID } = ctx;
  const session = store.get<Session>("Session", sessionID);
  const matches = targets(store, session, p);
  const taskIDs = new Set(matches.flatMap((t) => t.task_refs));
  if (ev.taskID) taskIDs.add(ev.taskID);
  const executions = store
    .all<Execution>("Execution")
    .filter((e) => taskIDs.has(e.task_id) || taskIDs.has(e.id));
  const operations = executions.flatMap((e) =>
    store.indexed<Operation>("Operation", "scope.execution_id", [e.id]),
  );
  const subject = p.world_change?.subject;
  const resolved =
    typeof subject === "string" &&
    subject.trim() &&
    subject.length <= 256 &&
    ctx.world?.ready &&
    ctx.world.resolve(subject);
  const entity =
    resolved && resolved.status === "resolved" ? resolved.entity : null;
  const facts = store
    .all<WorldAssertion>("WorldAssertion")
    .filter(
      (f) =>
        f.id === ev.ref.id ||
        f.id === ev.priorWorld?.id ||
        f.evidence_event_ids.some((id) => ev.eventIDs.includes(id)) ||
        (entity?.id === f.subject_id &&
          f.predicate_key === p.world_change?.predicate),
    );
  const deps = {
    version: 1,
    policy: AUTHORITY_POLICY,
    sessionID,
    source: [
      ev.ref.source,
      ev.ref.id,
      ev.ref.payload_hash,
      ev.ref.revision,
      ev.bodyHash,
      ev.eventIDs,
    ],
    settings: [
      session.runtime_settings_hash,
      store.all("UserInstructions").map((r) => [r.id, r.revision]),
    ],
    targets: matches.map((t) => hash(JSON.stringify(t))).sort(),
    tasks: [...taskIDs]
      .sort()
      .map((id) => [id, store.find("TaskPlan", id)?.revision]),
    executions: executions.map((e) => [e.id, e.revision]),
    operations: operations.map((o) => [o.id, o.revision]),
    world: [
      entity?.id,
      entity?.revision,
      facts.map((f) => [f.id, f.revision, f.status]),
    ],
  };
  return { ref: store.put(deps), matches };
}
