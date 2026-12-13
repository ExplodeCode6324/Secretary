/** Alignment enumerates typed journal sources independently of ordinary summary,
 * projection and search coverage. Manifests contain identities, never CAS paths
 * supplied by a model. Byte access still goes through #144. */
import type {
  AlignmentSweep,
  AlignmentFinding,
  Consciousness,
  MemoryCommitment,
  MemoryDeltaReceipt,
  Session,
  TaskPlan,
  TaskProposal,
  WorkItem,
  WorkScope,
  WorldAssertion,
} from "./contracts.ts";
import type { AlignmentContext } from "./memory-alignment-contract.ts";
import { AlignmentStale } from "./memory-alignment-contract.ts";
import { itemLineage } from "./maintenance-supplements.ts";
import { memoryItems } from "./memory-state.ts";
import { migrateCommitments } from "./memory.ts";
import { hash, now, type Store } from "./store.ts";
import {
  listSources,
  readSource,
  readLogSource,
  sourceRangeCursor,
  sourceIdentity,
  type SourceListOptions,
  type SourceRead,
  type SourceRef,
} from "./memory-sources.ts";
import { currentFactPredicate, worldSnapshot } from "./world-recall.ts";
import { assertActiveSourceEvents } from "./attachment-form.ts";

const kinds = [
  "input.accepted",
  "main.message",
  "execution.finished",
  "feedback.delivered",
  "notification.queued",
  "world.owner_requested",
];
export const digest = (value: unknown) => hash(JSON.stringify(value));
export function targets({ store, sessionID }: AlignmentContext) {
  const cs = store.get<Consciousness>(
    "Consciousness",
    store.get<Session>("Session", sessionID).consciousness_id,
  );
  const rows = new Map<string, WorkItem | MemoryCommitment>();
  for (const i of memoryItems(store, cs)) rows.set(i.item_id, i);
  for (const c of migrateCommitments(cs)) rows.set(c.id, c);
  return rows;
}
export function active({ store, sessionID }: AlignmentContext) {
  return {
    active_scope_ids: store
      .all<WorkScope>("Scope")
      .filter((s) => s.state === "ACTIVE")
      .map((s) => s.id)
      .sort(),
    active_task_ids: store
      .all<TaskPlan>("TaskPlan")
      .filter((t) => taskSession(store, t.id) === sessionID)
      .filter(
        (t) =>
          t.state === "ACTIVE" ||
          t.state === "PAUSED" ||
          t.state === "INITIALIZING",
      )
      .map((t) => t.id)
      .sort(),
  };
}
export type Unit = {
  id: string;
  ref?: SourceRef;
  target?: string;
  offset: number;
  // A slice can continue only on the same authenticated body.
  signature?: string;
  missing?: string;
};
export type Inventory = {
  history: Unit[];
  "current-work": Unit[];
  claim: Unit[];
};
type Active = ReturnType<typeof active>;
function joined(a: Active, b: Active) {
  return {
    active_scope_ids: [
      ...new Set([...a.active_scope_ids, ...b.active_scope_ids]),
    ].sort(),
    active_task_ids: [
      ...new Set([...a.active_task_ids, ...b.active_task_ids]),
    ].sort(),
  };
}

function* pages(store: Store, options: SourceListOptions) {
  let cursor: string | null = sourceRangeCursor(store, options);
  do {
    const page = listSources(store, {
      ...options,
      cursor,
      limit: 32,
      scan_limit: 256,
    });
    yield page;
    cursor = page.next_cursor;
  } while (cursor);
}
const unit = (ref: SourceRef): Unit => ({ id: ref.id, ref, offset: 0 });
const missing = (id: string, reason: string): Unit => ({
  id,
  missing: reason,
  offset: 0,
});

function logUnit(store: Store, id: string) {
  const row = readLogSource(store, id, 0, 1);
  return row.ref ? unit(row.ref) : missing(id, row.status);
}
// Execution streams intentionally carry a null session ID. Resolve their
// durable TaskProposal, including closed Tasks without any delivered feedback.
function taskSession(store: Store, id: string | null) {
  const plan = id && store.find<TaskPlan>("TaskPlan", id);
  if (!plan) return;
  try {
    return store.read<TaskProposal>(plan.proposal_ref).session_id;
  } catch {
    return null;
  }
}
function sessionLog(ctx: AlignmentContext, after_sequence = 0) {
  const { store, sessionID } = ctx;
  const result: Unit[] = [];
  for (const p of pages(store, {
    source: "log",
    event_kinds: kinds,
    session_id: sessionID,
    after_sequence,
  })) {
    for (const r of p.rows) {
      result.push(unit(r.ref!));
      // A feedback Input can project a Task-domain original outside the
      // session stream. An authenticated edge includes that original too.
      if (r.derived)
        for (const id of r.original_event_ids) {
          const e = store.eventById(id);
          if (
            e &&
            e.sequence > after_sequence &&
            (!e.scope.session_id || e.scope.session_id === sessionID)
          )
            result.push(logUnit(store, id));
        }
    }
    for (const id of p.coverage.unavailable_ids)
      if (store.eventById(id)?.scope.session_id === sessionID)
        result.push(logUnit(store, id));
  }
  for (const e of store.eventsSince("execution.finished", after_sequence)) {
    if (e.sequence <= after_sequence || e.scope.session_id) continue;
    const owner = taskSession(store, e.scope.task_id);
    if (owner === sessionID) result.push(logUnit(store, e.event_id));
    else if (owner === null) result.push(missing(e.event_id, "unavailable"));
  }
  return distinct(result).sort(
    (a, b) => store.eventById(a.id)!.sequence - store.eventById(b.id)!.sequence,
  );
}

function workSources(ctx: AlignmentContext, work: Active) {
  const { store, sessionID } = ctx;
  const tasks = new Set(work.active_task_ids),
    scopes = new Set(work.active_scope_ids);
  const linked = new Map<string, Unit>();
  for (const kind of [
    "execution.finished",
    "feedback.delivered",
    "notification.queued",
  ]) {
    for (const event of store.events(kind)) {
      const owner =
        event.scope.session_id ?? taskSession(store, event.scope.task_id);
      if (owner && owner !== sessionID) continue;
      if (owner === null) {
        linked.set(event.event_id, missing(event.event_id, "unavailable"));
        continue;
      }
      const row = readLogSource(store, event.event_id, 0, 1);
      if (
        (row.task_id && tasks.has(row.task_id)) ||
        (row.scope_id && scopes.has(row.scope_id)) ||
        (event.scope.task_id && tasks.has(event.scope.task_id)) ||
        (!row.kind && !event.scope.session_id && (tasks.size || scopes.size))
      )
        linked.set(event.event_id, unit(row.ref!));
    }
  }
  const rows = new Map<string, Unit>();
  const include = (fact: WorldAssertion) =>
    !fact.evidence_event_ids.length ||
    fact.evidence_event_ids.some((id) => {
      const e = store.eventById(id);
      return (
        !e ||
        !e.scope.session_id ||
        e.scope.session_id === sessionID ||
        linked.has(id)
      );
    });
  try {
    for (const p of pages(store, { source: "world" })) {
      if (p.status === "not_ready")
        rows.set("world", missing("world", "world_not_ready"));
      for (const id of p.coverage.unavailable_ids)
        rows.set(id, missing(id, "unavailable"));
      for (const row of p.rows) {
        if (!include(row.fact!)) continue;
        rows.set(row.ref!.id, unit(row.ref!));
        for (const id of row.original_event_ids) {
          const e = store.eventById(id);
          const session =
            e?.scope.session_id ?? taskSession(store, e?.scope.task_id ?? null);
          if (session && session !== sessionID)
            rows.set(id, missing(id, "foreign_evidence"));
          else rows.set(id, logUnit(store, id));
        }
      }
    }
  } catch (error) {
    if (!String(error).includes("SOURCE_SNAPSHOT_UNAVAILABLE")) throw error;
    // #144 refuses a historical World snapshot with incomplete evidence.
    // Keep its affected identities explicit while allowing independent Log work.
    rows.set("world", missing("world", "world_snapshot_unavailable"));
    for (const f of store
      .all<WorldAssertion>("WorldAssertion")
      .filter(include)) {
      rows.set(f.id, missing(f.id, "unavailable"));
      for (const id of f.evidence_event_ids) {
        if (store.eventById(id)?.scope.session_id === sessionID)
          rows.set(id, logUnit(store, id));
      }
    }
  }
  for (const [id, row] of linked) rows.set(id, row);
  return [...rows.values()];
}
function original(ctx: AlignmentContext, u: Unit) {
  if (u.ref?.source !== "log") return u;
  const row = readLogSource(ctx.store, u.id, 0, 1);
  if (!row.derived || row.original_event_ids.length !== 1) return u;
  const id = row.original_event_ids[0];
  return ctx.store.eventById(id)?.scope.session_id === ctx.sessionID
    ? logUnit(ctx.store, id)
    : u;
}
function distinct(units: Unit[]) {
  return [...new Map(units.map((u) => [u.id, u])).values()];
}
export function inventory(
  ctx: AlignmentContext,
  work: Active,
  prior?: AlignmentSweep,
): Inventory {
  const { store, sessionID } = ctx;
  const history = sessionLog(ctx);
  const current = workSources(ctx, work);
  const fresh = prior
    ? history.filter(
        (u) => store.eventById(u.id)!.sequence > prior.upper_event_sequence,
      )
    : [];
  const claim: Unit[] = [];
  for (const [target, row] of [...targets(ctx)].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const lineage =
      "item_id" in row
        ? itemLineage(store, sessionID, row, store.eventSequence)
        : {
            source_ids: store
              .indexed<MemoryDeltaReceipt>("MemoryDeltaReceipt", "target_id", [
                target,
              ])
              .filter(
                (r) =>
                  r.session_id === sessionID && r.target_kind === "commitment",
              )
              .flatMap((r) => r.source_event_ids),
            task_ids: row.task_refs,
          };
    const ids = new Set([
      ...(row.source_event_ids ?? []),
      ...lineage.source_ids,
      ...("source_batch" in row
        ? (row.source_batch?.source_event_ids ?? [])
        : []),
    ]);
    const linked = current.filter(
      (u) =>
        u.ref?.source === "world" ||
        lineage.task_ids.includes(store.eventById(u.id)?.scope.task_id ?? ""),
    );
    // Include effective World and its originals even when a newer correction no
    // longer shares the initial source ID with the item.
    for (const u of linked)
      if (u.ref?.source === "world")
        for (const id of store.get<WorldAssertion>("WorldAssertion", u.id)
          .evidence_event_ids)
          ids.add(id);
    for (const id of ids) {
      const e = store.eventById(id);
      if (!e || (e.scope.session_id && e.scope.session_id !== sessionID))
        linked.push(missing(id, e ? "foreign_evidence" : "missing_event"));
      else linked.push(original(ctx, logUnit(store, id)));
    }
    if (!linked.length)
      claim.push({ ...missing(target, "missing_event"), target });
    else claim.push(...distinct(linked).map((u) => ({ ...u, target })));
  }
  return {
    claim,
    history,
    "current-work": distinct(
      [...fresh, ...current].map((u) => original(ctx, u)),
    ),
  };
}

export function hasNewSources(store: Store, after: number) {
  return store.logs.slice(after).some((e) => kinds.includes(e.event_type));
}
export function forwardUnits(
  ctx: AlignmentContext,
  finding: AlignmentFinding,
  sweep: AlignmentSweep,
) {
  const origin = ctx.store.get<AlignmentSweep>(
    "AlignmentSweep",
    finding.sweep_id,
  );
  const work = joined(joined(origin, sweep), active(ctx));
  const later = sessionLog(ctx, finding.source_sequence);
  const refs = finding.source_refs.map(unit);
  return distinct([
    ...refs,
    ...later,
    ...workSources(ctx, work).map((u) => original(ctx, u)),
  ]);
}
/** Inexpensive signal to extend a check after a yield. The final proof also
 * rechecks membership and every consumed source, including its current status. */
export function authorityVersion(ctx: AlignmentContext, sweep: AlignmentSweep) {
  const { store, sessionID } = ctx;
  const at = now(),
    world = worldSnapshot(store, at),
    effective = currentFactPredicate(world, at);
  const work = joined(sweep, active(ctx));
  return digest([
    store.get<Session>("Session", sessionID).runtime_settings_hash,
    store.all("UserInstructions").map((i) => [i.id, i.revision]),
    work,
    work.active_task_ids.map(
      (id) => store.find<TaskPlan>("TaskPlan", id)?.revision,
    ),
    work.active_scope_ids.map(
      (id) => store.find<WorkScope>("Scope", id)?.revision,
    ),
    world.ready,
    world.facts.map((f) => [
      f.id,
      f.revision,
      f.evidence_status,
      f.stale,
      effective(f),
    ]),
  ]);
}

/** Operator World edits have an authenticated typed batch in Log. Keep that
 * additional read host-only, outside the public search/summary v5 source kinds. */
function operatorRead(
  store: Store,
  read: SourceRead,
  offset: number,
  length: number,
): SourceRead {
  const e = store.eventById(read.event_id!)!;
  if (e.actor !== "MASTER_UI" || read.status !== "unsupported_source")
    return read;
  try {
    assertActiveSourceEvents(store, [e.event_id]);
    const batch = store.read<{ version: number; changes: unknown[] }>(
      e.payload,
    );
    if (batch.version !== 1 || !Array.isArray(batch.changes)) return read;
    const text = JSON.stringify(batch),
      chars = Array.from(text),
      end = Math.min(offset + length, chars.length);
    return {
      ...read,
      status: end === chars.length ? "ready" : "sliced",
      body: chars.slice(offset, end).join(""),
      body_hash: hash(text),
      offset,
      total_length: chars.length,
      next_offset: end === chars.length ? null : end,
      truncated: end !== chars.length,
      original_event_ids: [e.event_id],
      provenance: "MASTER",
    };
  } catch {
    return { ...read, status: "unavailable" };
  }
}
export function sourceSlice(
  store: Store,
  ref: SourceRef,
  offset = 0,
  length = 4000,
): SourceRead {
  const r = readSource(store, ref, offset, length);
  if (!r.ref) return { ...r, ref }; // unavailable frozen World snapshot: retain the requested identity
  if (r.event_type === "world.owner_requested")
    return operatorRead(store, r, offset, length);
  if (r.derived) {
    if (
      r.kind === "input" &&
      r.provenance === "MASTER" &&
      !r.original_event_ids.length
    )
      return {
        ...r,
        body: undefined,
        status: "unsupported_source",
        truncated: false,
      };
    const { body: _body, ...meta } = r;
    return { ...meta, status: "derived", truncated: false };
  }
  return r;
}
export function noEffect(r: SourceRead) {
  return r.status === "withdrawn" || r.status === "derived";
}
export const readable = (r: SourceRead) =>
  r.status === "ready" || r.status === "sliced";
export function signature(r: SourceRead) {
  return digest([
    r.ref?.id,
    r.ref?.payload_hash,
    r.ref?.revision,
    r.body_hash,
    r.total_length,
    readable(r) ? "read" : r.status,
    r.original_event_ids,
    r.current && { ...r.current, as_of: undefined },
    r.fact?.stale,
  ]);
}
export function verifySources(
  ctx: AlignmentContext,
  sweep: AlignmentSweep,
  reads: SourceRead[],
) {
  const { store } = ctx;
  const identity = sourceIdentity(store);
  if (
    identity.domain !== sweep.domain ||
    identity.genesis !== sweep.genesis ||
    store.journalDigestAt(sweep.journal_sequence) !== sweep.journal_digest
  )
    throw new AlignmentStale("ALIGNMENT_BOUNDARY_CHANGED");
  for (const r of reads) {
    if (!r.ref || signature(sourceSlice(store, r.ref)) !== signature(r))
      throw new AlignmentStale("ALIGNMENT_SOURCE_CHANGED");
  }
}
