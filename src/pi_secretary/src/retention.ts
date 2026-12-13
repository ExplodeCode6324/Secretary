import { guidanceFor } from "./guidance.ts";
import { observeResult } from "./task-result-view.ts";
import { evidenceReason, TaskEvidence } from "./task-evidence.ts";
import { currentArtifactPath } from "./artifact-path.ts";
import { Scopes } from "./scopes.ts";
import type {
  ArchiveManifest,
  Execution,
  Feedback,
  TaskResult,
  TaskPlan,
} from "./contracts.ts";
import { scopeOf, terminal, waitingKindOf } from "./execution-utils.ts";
import type { SchedulerContext } from "./scheduler-context.ts";
import { base, now, revise } from "./store.ts";
import { effectiveTaskMode } from "./task-mode.ts";

type RetentionContext = Pick<SchedulerContext, "store">;

export function detail(this: RetentionContext, eid: string) {
  const e = this.store.get<Execution>("Execution", eid);
  const plan = this.store.get<TaskPlan>("TaskPlan", e.task_id);
  const mode = effectiveTaskMode(e, plan);
  const identity = {
    ...new Scopes(this.store).workspaceView(plan, e),
    task_id: e.task_id,
    title: plan.title!,
    execution_id: e.id,
    execution_round: e.execution_round!,
    task_mode: mode.task_mode,
    task_mode_source: mode.task_mode_source,
    task_mode_revision: mode.task_mode_revision,
    waiting_kind: waitingKindOf(e),
    external_session: e.external_session ?? null,
  };
  if (e.retention_state === "RETIRED")
    return {
      ...identity,
      status: "RETIRED",
      archive: this.store
        .all<ArchiveManifest>("ArchiveManifest")
        .find((a) => a.execution_id === eid),
    };
  const { result, verification_blockers } = observeResult(this.store, plan, e);
  let detail: unknown = null,
    detailIssue: string | undefined;
  if (result) {
    try {
      detail = new TaskEvidence(this.store, e).json(result.detail_ref);
    } catch (error) {
      detailIssue = evidenceReason(error);
    }
  }
  const guidance = guidanceFor(this.store).summary(eid);
  return {
    ...identity,
    execution: e,
    ...(guidance.length ? { guidance } : {}),
    result: result
      ? {
          ...result,
          artifacts: result.artifacts.map((a) => ({
            ...a,
            result_id: result.id,
            ...currentArtifactPath(a, e),
          })),
        }
      : null,
    detail,
    ...(detailIssue ? { detail_unavailable_reason: detailIssue } : {}),
    ...(verification_blockers.length ? { verification_blockers } : {}),
  };
}

export function viewed(this: RetentionContext, eid: string) {
  const e = this.store.get<Execution>("Execution", eid);
  if (e.retention_state === "RETIRED") return;
  this.store.commit([
    revise(e, { last_activity_at: now(), retention_state: "HOT" }),
  ]);
}

export function retire(this: RetentionContext, at = Date.now()) {
  for (const e of this.store.indexed<Execution>(
    "Execution",
    "retention_state",
    ["RETIRED"],
    true,
  )) {
    if (
      !terminal(e) ||
      e.retention_state === "RETIRED" ||
      e.waiting_request_ids.length ||
      e.unknown_operation_ids.length ||
      e.pending_followup_ids.length ||
      this.store
        .indexed<Feedback>("Feedback", "execution_id", [e.id])
        .some(
          (f) =>
            f.execution_id === e.id &&
            !["HANDLED", "SUPPRESSED"].includes(f.state),
        ) ||
      at - Math.max(Date.parse(e.ended_at!), Date.parse(e.last_activity_at)) <
        e.retire_after_seconds * 1000
    )
      continue;
    const records = this.store.executionEvents(e.id);
    for (const l of records) this.store.bytes(l.payload);
    const result = this.store.get<TaskResult>("TaskResult", e.result_id!);
    this.store.bytes(result.detail_ref);
    const m: ArchiveManifest = {
      schema_version: 1,
      record_type: "ArchiveManifest",
      ...base(),
      task_id: e.task_id,
      execution_id: e.id,
      log_event_ids: records.map((r) => r.event_id),
      objects: [result.detail_ref, ...records.map((l) => l.payload)],
      verified_at: now(),
      retired_at: now(),
    };
    this.store.commit(
      [m, revise(e, { retention_state: "RETIRED" })],
      [this.store.event("archive.verified", m, scopeOf(e))],
    );
  }
}
