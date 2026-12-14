import { isDeepStrictEqual } from "node:util";
import { fieldContext } from "./memory-field-corrections.ts";
import {
  createMaintenanceSupplements,
  readMaintenanceSupplements,
  supplementFragments,
  revalidateSupplements,
  publicationStale,
  type MaintenanceSupplements,
} from "./maintenance-supplements.ts";
import {
  summaryAuthorities,
  revalidateConstraintChanges,
} from "./summary-authority.ts";
import { freezeCycle, withCyclePublication } from "./maintenance-cycle.ts";
import { mergeMemoryCandidate } from "./memory-state.ts";
import {
  summaryMessage,
  typedMessageText,
  assertActiveSourceEvents,
} from "./attachment-form.ts";
import { putEvidence } from "./evidence.ts";
import { contentText } from "@earendil-works/pi-ai";
import { activitiesFor } from "./activity.ts";
import type {
  CompactionJob,
  Consciousness,
  Execution,
  Notification,
  TaskPlan,
  TaskProposal,
  TaskResult,
  Session,
} from "./contracts.ts";
import { stableID } from "./execution-utils.ts";
import type { HostContext } from "./host-context.ts";
import { isHostNoticeMessage } from "./input-origin.ts";
import { enqueueExtractions } from "./memory-extraction.ts";
import { migrateCommitments, reconcileCommitments } from "./memory.ts";
import { maintenanceRetryAt, retryNow } from "./model-retry.ts";
import { type AgentMessage } from "./model.ts";
import { presentedNotification } from "./notification-service.ts";
import { base, hash, id, now, revise, type Store } from "./store.ts";
import {
  SUMMARY_POLICY,
  SUMMARY_SYSTEM,
  ORDINARY_SUMMARY_SYSTEM,
  assertSummaryAuthorityPolicy,
  assertSummaryCheckpoint,
  revalidateSummaryOutput,
  frozenSemanticAt,
  createSummaryPlan,
  runSummary,
  type SummaryCandidate,
  type SummaryPlan,
} from "./summary.ts";

type MemorySummaryContext = Pick<
  HostContext,
  | "completedSequence"
  | "memory"
  | "model"
  | "notifyFailure"
  | "pendingSummary"
  | "session"
  | "sessionID"
  | "settingsBlocked"
  | "store"
  | "stream"
  | "summaryDue"
>;

export async function maintain(
  this: MemorySummaryContext,
  inLoop = false,
  target = this.completedSequence(),
) {
  const session = this.session;
  if (
    this.settingsBlocked() ||
    session.state === "RECOVERY_BLOCKED" ||
    (!inLoop && !["IDLE", "CAPACITY_BLOCKED"].includes(session.state)) ||
    !session.last_context_id
  )
    return;
  const cs = this.memory(),
    pending = this.pendingSummary();
  if (pending && !this.summaryDue(pending)) return;
  if (inLoop && !pending && summaryCoolingDown(this)) return;
  const sourceRef = pending?.source_refs[0] ?? cs.pending_raw_refs[0];
  const sourceEnd =
    pending?.source_end_sequence ?? Math.min(target, this.completedSequence());
  if (!sourceRef || sourceEnd <= (cs.covered_event_sequence ?? 0)) return;
  const jobID = pending?.id ?? id();
  const activity = activitiesFor(this.store),
    activityID = "compaction:" + jobID;
  let freezingSource = true;
  let authorityRecovery = false;
  try {
    authorityRecovery =
      !!pending && legacyAuthorityRecovery(this.store, pending);
    const delta = this.store
      .eventsSince(
        "main.message",
        pending?.source_start_sequence ?? cs.covered_event_sequence ?? 0,
      )
      .filter(
        (l) =>
          l.scope.session_id === this.sessionID &&
          l.event_type === "main.message" &&
          (pending
            ? pending.source_event_ids.includes(l.event_id)
            : l.sequence > (cs.covered_event_sequence ?? 0)) &&
          l.sequence <= sourceEnd &&
          summaryMessage(
            this.store,
            this.store.read<AgentMessage>(l.payload),
          ) !== null,
      );
    const sources = delta.map((l) => l.event_id);
    const evidence = putEvidence(
      this.store,
      delta.map((l) => this.store.read<AgentMessage>(l.payload)),
    );
    let job: CompactionJob = pending
      ? revise(pending, {
          state: "SUMMARIZING",
          base_revision: cs.revision,
          retry_round:
            pending.state === "FAILED" &&
            !authorityRecovery &&
            !(
              pending.final_candidate_ref &&
              publicationStale(pending.validation_errors.at(-1))
            )
              ? (pending.retry_round ?? 0) + 1
              : (pending.retry_round ?? 0),
          next_attempt_at: null,
        })
      : {
          retry_round: 0,
          retry_generation: 0,
          schema_version: 1,
          record_type: "CompactionJob",
          ...base(jobID),
          state: "SUMMARIZING",
          session_id: this.sessionID,
          base_revision: cs.revision,
          source_event_ids: sources,
          source_refs: [sourceRef, evidence],
          candidate_ref: null,
          covered_event_ids: [],
          validation_errors: [],
          memory_version: 2,
          attempt: 1,
          source_start_sequence: cs.covered_event_sequence ?? 0,
          source_end_sequence: sourceEnd,
          mode: "WORKING_MEMORY",
          policy_id: SUMMARY_POLICY,
        };
    this.store.commit(
      [job],
      [
        this.store.event("consciousness.started", {
          job_id: job.id,
          base_revision: cs.revision,
          source_end_sequence: sourceEnd,
        }),
      ],
    );
    activity.start(
      activityID,
      { session_id: this.sessionID, task_id: null, execution_id: null },
      "compaction",
      "正在更新工作记忆",
    );
    for (const ref of job.source_refs) this.store.bytes(ref);
    const extractionMessages = delta.flatMap((l) => {
      const m = this.store.read<AgentMessage>(l.payload);
      return (m.role === "user" || m.role === "assistant") &&
        !isHostNoticeMessage(this.store, m) &&
        !!typedMessageText(this.store, m)
        ? [
            {
              id: l.event_id,
              role: m.role,
              text: typedMessageText(this.store, m)!,
            },
          ]
        : [];
    });
    const cycle = freezeCycle(this.store, {
      owner: job,
      consciousness: cs,
      start: job.source_start_sequence ?? 0,
      end: sourceEnd,
      refs: job.source_refs,
      sources: delta.map((l) => ({
        id: l.event_id,
        message: this.store.read<AgentMessage>(l.payload),
      })),
      extractionMessages,
    });
    const frozen = this.store.read<Consciousness>(cycle.base_authority_ref);
    freezingSource = false;
    const runtimeTasks = () =>
      this.store
        .all<Execution>("Execution")
        .filter((e) => {
          const plan = this.store.find<TaskPlan>("TaskPlan", e.task_id);
          return (
            !!plan &&
            this.store.read<TaskProposal>(e.proposal_ref ?? plan.proposal_ref)
              .session_id === this.sessionID
          );
        })
        .map((e) => ({
          execution_id: e.id,
          task_id: e.task_id,
          state: e.state,
          updated_at: e.updated_at,
          result: e.result_id
            ? this.store.get<TaskResult>("TaskResult", e.result_id).summary
            : null,
        }));
    const tasks = runtimeTasks();
    const saved = job.progress_ref
      ? this.store.read<{
          plan: SummaryPlan;
          candidate: SummaryCandidate;
          commitments?: ReturnType<typeof migrateCommitments>;
        }>(job.progress_ref)
      : null;
    // Unfinished legacy candidates retain immutable evidence but cannot publish
    // under v5 authority rules. Planless owners can select and freeze a v5 plan.
    if (saved || job.final_candidate_ref)
      assertSummaryAuthorityPolicy(
        this.store,
        saved?.plan,
        job.source_event_ids,
        saved?.plan.version ?? job.policy_id,
      );
    if (saved) assertSummaryCheckpoint(saved.plan, saved.candidate, job.id);
    const savedFinal = job.final_candidate_ref
      ? this.store.read<SummaryCandidate>(job.final_candidate_ref)
      : null;
    if (savedFinal) assertSummaryCheckpoint(saved?.plan, savedFinal);
    let supplements: MaintenanceSupplements | undefined;
    if (job.supplement_ref || (!saved && !job.final_candidate_ref)) {
      supplements = job.supplement_ref
        ? this.store.read<MaintenanceSupplements>(job.supplement_ref)
        : createMaintenanceSupplements(this.store, frozen, delta, sourceEnd);
      supplements = readMaintenanceSupplements(
        this.store,
        supplements,
        (state) => {
          job = revise(this.store.get<CompactionJob>("CompactionJob", job.id), {
            supplement_ref: this.store.put(state),
          });
          this.store.commit([job]);
        },
      );
    }
    const fragments = supplements
      ? supplementFragments(this.store, supplements)
      : [];
    let plan = saved?.plan;
    if (!plan) {
      const authorities = summaryAuthorities(
        this.store,
        frozen.items,
        sources,
        fragments,
      );
      // One frozen prompt covers every segment. Reserve World guidance only
      // when the plan actually supplies a MASTER_WORLD authority.
      plan = createSummaryPlan({
        ordinary: true,
        system: authorities.some((a) => a.kind === "MASTER_WORLD")
          ? ORDINARY_SUMMARY_SYSTEM
          : SUMMARY_SYSTEM,
        model: this.model,
        supplements: fragments,
        authorities,
        refs: [sourceRef, evidence],
        items: frozen.items,
        commitments: migrateCommitments(frozen),
        sources: delta.map((l) => ({
          id: l.event_id,
          text: JSON.stringify({
            event_id: l.event_id,
            sequence: l.sequence,
            source_ref: l.payload,
            message: summaryMessage(
              this.store,
              this.store.read<AgentMessage>(l.payload),
            ),
          }),
        })),
        extra: {
          ...fieldContext(this.store, this.sessionID, frozen.items),
          runtime_tasks: tasks,
          source_end_sequence: sourceEnd,
          delivered_notifications: this.store
            .events("notification.presented")
            .filter(
              (l) =>
                l.event_type === "notification.presented" &&
                l.sequence <= sourceEnd &&
                summaryMessage(
                  this.store,
                  this.store.read<AgentMessage>(l.payload),
                ) !== null,
            )
            .map((l) => {
              const n = presentedNotification(this.store, l);
              return n?.session_id === this.sessionID
                ? {
                    event_id: l.event_id,
                    state: n.state,
                    message: this.store.bytes(n.message).toString(),
                  }
                : null;
            })
            .filter(Boolean)
            .slice(-12),
        },
      });
    }
    const commitmentsBefore = saved?.commitments ?? migrateCommitments(frozen);
    if (!saved && !job.final_candidate_ref) {
      job = revise(this.store.get<CompactionJob>("CompactionJob", job.id), {
        policy_id: SUMMARY_POLICY,
        progress_ref: this.store.put({
          plan,
          candidate: {
            items: frozen.items,
            completed: 0,
            ordinary_output_hash: plan.ordinary_output?.hash,
          },
          commitments: commitmentsBefore,
        }),
      });
      this.store.commit([job]);
    }
    this.store.commit(
      [],
      [
        this.store.event(
          "consciousness.plan",
          {
            job_id: job.id,
            source_end_sequence: sourceEnd,
            system_hash: hash(plan.system),
          },
          { session_id: this.sessionID, task_id: null, execution_id: null },
        ),
      ],
    );
    const candidate =
      savedFinal ??
      (await runSummary({
        ordinary: true,
        store: this.store,
        model: this.model,
        stream: this.stream,
        sessionID: this.sessionID,
        loopID: job.id,
        consciousnessRevision: cs.revision,
        refs: [sourceRef, evidence],
        plan,
        validateSources: () => {
          assertActiveSourceEvents(this.store, job.source_event_ids);
          if (supplements) revalidateSupplements(this.store, supplements);
        },
        commitments: commitmentsBefore,
        round: job.retry_round ?? 0,
        generation: job.retry_generation ?? 0,
        candidate: saved?.candidate ?? { items: frozen.items, completed: 0 },
        checkpoint: (candidate) => {
          job = revise(this.store.get<CompactionJob>("CompactionJob", job.id), {
            progress_ref: this.store.put({
              plan,
              candidate,
              commitments: commitmentsBefore,
            }),
          });
          this.store.commit([job]);
        },
        progress: (index, attempt, error) => {
          job = revise(this.store.get<CompactionJob>("CompactionJob", job.id), {
            attempt,
            validation_errors: error
              ? [...job.validation_errors, error]
              : job.validation_errors,
          });
          this.store.commit(
            [job],
            [
              this.store.event(
                attempt > 1 ? "consciousness.retry" : "consciousness.segment",
                {
                  job_id: job.id,
                  segment: index,
                  attempt,
                  previous_error: error,
                },
              ),
            ],
          );
          activity.step(activityID, "正在更新工作记忆", {
            attempt,
            max_attempts: 4,
          });
        },
      }));
    if (!job.final_candidate_ref) {
      job = revise(this.store.get<CompactionJob>("CompactionJob", job.id), {
        final_candidate_ref: this.store.put(candidate),
      });
      this.store.commit(withCyclePublication(this.store, [job]));
    }
    assertActiveSourceEvents(this.store, job.source_event_ids);
    if (supplements) revalidateSupplements(this.store, supplements);
    assertSummaryAuthorityPolicy(this.store, plan, job.source_event_ids);
    revalidateConstraintChanges(this.store, candidate.constraint_retractions);
    revalidateConstraintChanges(this.store, candidate.constraint_additions);
    // A legacy final-only owner has no output contract to reinterpret.
    if (!savedFinal || saved)
      revalidateSummaryOutput(this.store, plan, candidate, frozen.items);
    // Carrying a frozen obligation into later segments is not an update.
    // Compare the full host copy before stripping metadata. Earlier model
    // proposals and explicit edits must survive a later omission or restart.
    const items = structuredClone(
      candidate.items.filter((item) => {
        const id = item.item_id;
        if (
          !item.obligation_scope ||
          !plan.item_evidence?.[id] ||
          candidate.constraint_additions?.some((c) => c.item_id === id) ||
          candidate.constraint_retractions?.some((c) => c.item_id === id)
        )
          return true;
        return !isDeepStrictEqual(
          item,
          frozen.items.find((i) => i.item_id === id),
        );
      }),
    );
    enqueueExtractions({
      store: this.store,
      sessionID: this.sessionID,
      loopID: job.id,
      taskRefs: items[0]?.task_refs ?? [],
      source: null,
      completeMessages: extractionMessages,
    });
    const current = this.memory(),
      latest = this.store.get<CompactionJob>("CompactionJob", job.id);
    if (
      current.settings_application_id !== cs.settings_application_id ||
      (current.covered_event_sequence ?? 0) !== (cs.covered_event_sequence ?? 0)
    ) {
      this.store.commit(
        withCyclePublication(this.store, [
          revise(latest, { state: "STALE", next_attempt_at: null }),
        ]),
        [this.store.event("consciousness.stale", { job_id: job.id })],
      );
      return this.store.get<CompactionJob>("CompactionJob", job.id);
    }
    const commitments = reconcileCommitments(
      this.store,
      current,
      items,
      evidence,
      candidate.resolutions ?? [],
      sourceEnd,
      {
        owner_type: "CompactionJob",
        owner_id: job.id,
        source_event_ids: sources,
        source_end_sequence: sourceEnd,
      },
    );
    items.forEach((item) => {
      item.unfulfilled_commitments = [];
      const at = frozenSemanticAt(plan, item.item_id);
      if (at) item.semantic_at = at;
    });
    const merged = mergeMemoryCandidate(
      this.store,
      current,
      frozen,
      items,
      commitments,
      {
        sourceEnd,
        sourceIDs: sources,
        retractions: candidate.constraint_retractions,
        additions: candidate.constraint_additions,
      },
    );
    this.store.commit(
      withCyclePublication(this.store, [
        ...merged.records,
        revise(current, {
          ...merged.patch,
          covered_event_ids: sources,
          // A retried job can cover an older prefix than the latest raw context.
          // Keep the current pending source; the job retains its own provenance.
          pending_raw_refs: current.pending_raw_refs,
          last_job_id: job.id,
          covered_event_sequence: sourceEnd,
          maintenance_version: 3,
          memory_source_ref: sourceRef,
          memory_updated_at: now(),
        }),
        revise(latest, {
          state: "COMMITTED",
          candidate_ref: this.store.put({
            items: merged.patch.items,
            commitments: merged.patch.commitments,
            unresolved_item_ids: merged.unresolved,
            proposed_items: items,
          }),
          covered_event_ids: sources,
        }),
      ]),
      [
        this.store.event("consciousness.committed", {
          job_id: job.id,
          source_end_sequence: sourceEnd,
        }),
      ],
    );
  } catch (error) {
    const latest = this.store.find<CompactionJob>("CompactionJob", jobID);
    if (!latest || latest.state === "COMMITTED" || !this.store.writable)
      throw error;
    const failure = freezingSource
      ? "SUMMARY_SOURCE_INTEGRITY_BLOCKED: " + String(error)
      : String(error);
    // A proven authority change invalidates this frozen candidate permanently.
    // Preserve its response, selection and cycle; a later maintenance pass takes
    // a fresh snapshot. Only a completed replacement can supersede the old cycle.
    const stale = !freezingSource && publicationStale(error);
    // The upgrade check itself is free. Once it records an unavailable
    // original, subsequent failed retries consume normal backoff rounds.
    // Retiring the old policy after restoration still spends no retry.
    const round =
      (latest.retry_round ?? 0) +
      Number(
        authorityRecovery &&
          !stale &&
          !freezingSource &&
          pending?.state === "FAILED" &&
          pending.validation_errors.includes(AUTHORITY_RECOVERY_CHECK),
      );
    try {
      this.store.commit(
        withCyclePublication(this.store, [
          revise(latest, {
            state: stale ? "STALE" : "FAILED",
            retry_round: round,
            validation_errors: [
              ...latest.validation_errors,
              ...(authorityRecovery &&
              !latest.validation_errors.includes(AUTHORITY_RECOVERY_CHECK)
                ? [AUTHORITY_RECOVERY_CHECK]
                : []),
              failure,
            ],
            next_attempt_at:
              freezingSource || stale
                ? null
                : maintenanceRetryAt(this.store, round, error),
          }),
        ]),
        [
          this.store.event(
            stale ? "consciousness.stale" : "consciousness.failed",
            {
              job_id: jobID,
              error: failure,
            },
          ),
        ],
      );
    } catch (writeError) {
      if (
        !freezingSource ||
        !this.store.writable ||
        summaryRefsReadable(this.store, latest)
      )
        throw writeError;
      // Store cannot write a new revision that references an absent object.
      // Record the blocker against the current revision without changing its sources.
      this.store.commit(
        [],
        [
          this.store.event(
            "memory.maintenance.integrity_blocked",
            {
              owner_id: latest.id,
              owner_type: latest.record_type,
              job_revision: latest.revision,
              reason: failure,
              next_action: "RESTORE_VERIFIED_SOURCE_THEN_OWNER_RETRY",
            },
            { session_id: this.sessionID, task_id: null, execution_id: null },
          ),
        ],
      );
      return latest;
    }
    const failed = this.store.get<CompactionJob>("CompactionJob", jobID);
    if (!stale && !failed.next_attempt_at)
      this.notifyFailure(
        `summary:${jobID}:${latest.retry_generation ?? 0}`,
        failure,
      );
  } finally {
    activity.end(
      activityID,
      this.store.find<CompactionJob>("CompactionJob", jobID)?.state ===
        "COMMITTED"
        ? "succeeded"
        : "failed",
    );
  }
  return this.store.get<CompactionJob>("CompactionJob", jobID);
}

/** Durable throttling also applies to critical feedback and pressure triggers. */
export function summaryCoolingDown(
  context: Pick<MemorySummaryContext, "store" | "sessionID">,
) {
  const { store, sessionID } = context;
  const last = store.latestWorkingMemoryJob(sessionID);
  const staleUntil =
    last?.state === "STALE"
      ? Date.parse(last.updated_at) +
        Number(process.env.SECRETARY_MEMORY_MIN_INTERVAL_SECONDS ?? 120) * 1000
      : 0;
  const event = store
    .events("consciousness.maintenance_stalled")
    .findLast((e) => e.scope.session_id === sessionID);
  const stalled = event
    ? store.read<{ retry_after: number; covered_event_sequence: number }>(
        event.payload,
      )
    : null;
  const session = store.get<Session>("Session", sessionID);
  const covered =
    store.get<Consciousness>("Consciousness", session.consciousness_id)
      .covered_event_sequence ?? 0;
  // A successful retry supersedes the older no-progress outcome. Task churn
  // alone cannot do this: only committed working-memory coverage can advance.
  const stalledUntil =
    stalled && covered <= stalled.covered_event_sequence
      ? stalled.retry_after
      : 0;
  return retryNow(store) < Math.max(staleUntil, stalledUntil);
}

export function notifyFailure(
  this: MemorySummaryContext,
  key: string,
  message: string,
) {
  const recordID = stableID("model-maintenance-failure:" + key);
  if (this.store.find("Notification", recordID)) return;
  const n: Notification = {
    schema_version: 1,
    record_type: "Notification",
    ...base(recordID),
    state: "QUEUED",
    session_id: this.sessionID,
    channel: "local-ui",
    message: this.store.put(message, "text/plain"),
    delivery_key: recordID,
    receipt: null,
    requested_at: now(),
  };
  this.store.commit(
    [n],
    [
      this.store.event("notification.queued", n, {
        session_id: this.sessionID,
        task_id: null,
        execution_id: null,
      }),
    ],
  );
}

export function pendingSummary(this: MemorySummaryContext) {
  const start = this.memory().covered_event_sequence ?? 0;
  return this.store
    .indexed<CompactionJob>("CompactionJob", "state", ["FAILED", "SUMMARIZING"])
    .findLast(
      (j) =>
        j.session_id === this.sessionID &&
        j.mode === "WORKING_MEMORY" &&
        (j.source_start_sequence ?? 0) === start &&
        ["FAILED", "SUMMARIZING"].includes(j.state),
    );
}

function summaryRefsReadable(store: Store, job: CompactionJob) {
  try {
    for (const ref of [
      ...job.source_refs,
      job.candidate_ref,
      job.progress_ref,
      job.final_candidate_ref,
      job.supplement_ref,
    ]) {
      if (ref) store.bytes(ref);
    }
    return true;
  } catch {
    return false;
  }
}

// Persist a one-time recovery audit in the existing validation history. A
// missing original must not turn an exhausted legacy owner into a busy loop;
// restoring evidence and the existing explicit retry remain available.
const AUTHORITY_RECOVERY_CHECK = "SUMMARY_AUTHORITY_POLICY_RECOVERY_CHECK";
function legacyAuthorityRecovery(store: Store, job: CompactionJob) {
  if (!job.progress_ref && !job.final_candidate_ref) return false;
  if (job.policy_id !== SUMMARY_POLICY) return true;
  try {
    return (
      !!job.progress_ref &&
      store.read<{ plan: SummaryPlan }>(job.progress_ref).plan.version !==
        SUMMARY_POLICY
    );
  } catch {
    return false; // Corrupt progress retains the ordinary integrity-repair path.
  }
}

export function summaryDue(
  this: MemorySummaryContext,
  job = this.pendingSummary(),
) {
  if (!job) return false;
  const due =
    job.state === "SUMMARIZING" ||
    (job.state === "FAILED" &&
      !job.validation_errors.includes(AUTHORITY_RECOVERY_CHECK) &&
      legacyAuthorityRecovery(this.store, job)) ||
    // Pre-fix owners may have exhausted retries for a saved stale candidate.
    // Recheck that exact candidate once through the normal validator; a genuine
    // read fault remains FAILED, while confirmed staleness releases this owner.
    (job.state === "FAILED" &&
      !!job.final_candidate_ref &&
      publicationStale(job.validation_errors.at(-1))) ||
    (!!job.next_attempt_at &&
      Date.parse(job.next_attempt_at) <= retryNow(this.store));
  if (!due) return false;
  const blocked = this.store
    .events("memory.maintenance.integrity_blocked")
    .some((event) => {
      if (event.scope.session_id !== this.sessionID) return false;
      const notice = this.store.read<{
        owner_id: string;
        job_revision?: number;
      }>(event.payload);
      return notice.owner_id === job.id && notice.job_revision === job.revision;
    });
  return !blocked || summaryRefsReadable(this.store, job);
}
