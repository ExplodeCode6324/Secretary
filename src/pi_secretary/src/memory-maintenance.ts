import { failuresFor } from "./failure-handling.ts";
import { beginPressure, pendingHardLimit } from "./hard-limit.ts";
import { finishPressure } from "./context-assembly.ts";
import { alignmentReady, runAlignment } from "./memory-alignment.ts";
import { restoreMaintenanceCycles } from "./maintenance-recovery.ts";
import { finalizeCycles } from "./maintenance-cycle.ts";
import { resolveCommitmentUI } from "./memory-state.ts";
import { inputMessage } from "./input-projection.ts";
import { projectAttachmentResidency } from "./attachment-form.ts";
import {
  assertRequestBudget,
  budgetConfig,
  requestBudget,
  modelPolicy,
} from "./budget.ts";
import type {
  CompactionJob,
  Consciousness,
  Context,
  Input,
  MemoryExtractionJob,
  MaintenanceCycle,
} from "./contracts.ts";
import type { HostContext } from "./host-context.ts";
import {
  drainExtractions,
  retryExtractions as retryMemoryExtractions,
} from "./memory-extraction.ts";
import { migrateCommitments } from "./memory.ts";
import { summaryCoolingDown } from "./memory-summary.ts";
import { retryNow } from "./model-retry.ts";
import { type AgentMessage } from "./model.ts";
import { id, revise } from "./store.ts";

type MemoryMaintenanceContext = Pick<
  HostContext,
  | "active"
  | "capacityAttemptKey"
  | "compact"
  | "completedSequence"
  | "crop"
  | "extractPending"
  | "extraction"
  | "fullMemoryRefresh"
  | "history"
  | "maintain"
  | "maintenance"
  | "maintenanceOwner"
  | "queuedCompact"
  | "alignmentRunner"
  | "closing"
  | "memory"
  | "memoryDue"
  | "model"
  | "pendingSummary"
  | "pressureCache"
  | "pressureKey"
  | "project"
  | "session"
  | "sessionID"
  | "settingsBlocked"
  | "store"
  | "stream"
  | "summaryDue"
  | "tools"
  | "world"
>;

export function memory(this: MemoryMaintenanceContext) {
  return this.store.get<Consciousness>(
    "Consciousness",
    this.session.consciousness_id,
  );
}

export function completedSequence(this: MemoryMaintenanceContext) {
  return (
    this.store
      .events("input.handled")
      .findLast((e) => e.scope.session_id === this.sessionID)?.sequence ?? 0
  );
}

export function memoryDue(this: MemoryMaintenanceContext) {
  if (
    this.settingsBlocked() ||
    !["IDLE", "CAPACITY_BLOCKED"].includes(this.session.state) ||
    this.maintenance
  )
    return false;
  const cs = this.memory(),
    start = cs.covered_event_sequence ?? 0;
  const turns = this.store
    .eventsSince("input.handled", start)
    .filter(
      (l) =>
        l.scope.session_id === this.sessionID &&
        l.event_type === "input.handled" &&
        l.sequence > start,
    );
  if (this.pendingSummary()) return this.summaryDue();
  if (!turns.length) return false;
  if (summaryCoolingDown(this)) return false;
  const jobs = this.store
    .all<CompactionJob>("CompactionJob")
    .filter(
      (j) => j.session_id === this.sessionID && j.mode !== "CONTEXT_COMPACTION",
    );
  const critical = this.store
    .eventsSince("feedback.delivered", start)
    .some(
      (l) =>
        l.scope.session_id === this.sessionID &&
        l.sequence > start &&
        l.sequence <= this.completedSequence() &&
        l.event_type === "feedback.delivered",
    );
  const last = jobs.at(-1);
  if (
    !critical &&
    last &&
    Date.now() - Date.parse(last.updated_at) <
      Number(process.env.SECRETARY_MEMORY_MIN_INTERVAL_SECONDS ?? 120) * 1000
  )
    return false;
  const oldest = turns[0].occurred_at;
  return (
    critical ||
    turns.length >= Number(process.env.SECRETARY_MEMORY_UPDATE_TURNS ?? 8) ||
    (!!oldest &&
      Date.now() - Date.parse(oldest) >=
        Number(process.env.SECRETARY_MEMORY_UPDATE_SECONDS ?? 60) * 1000)
  );
}

export function pressureKey(this: MemoryMaintenanceContext) {
  const { store, session, sessionID } = this;
  const pending = pendingHardLimit(store, sessionID);
  const previous = pending?.outcome;
  const search = this.world?.memorySearch;
  // Audit writes alone change neither the recoverable sources nor this key.
  const restored =
    previous &&
    (previous.indexed_sequence === null ||
      previous.indexed_sequence < previous.considered_journal_sequence) &&
    search?.state === "ready" &&
    search.indexedSequence >= store.sequence;
  return JSON.stringify([
    sessionID,
    session.last_context_id,
    this.memory().revision,
    pending?.intent.event_id,
    budgetConfig(),
    modelPolicy(this.model),
    restored,
    pending &&
      store
        .all<MaintenanceCycle>("MaintenanceCycle")
        .filter((c) => c.session_id === sessionID && c.state === "COMPLETE")
        .map((c) => c.completion_journal_sequence),
  ]);
}

type HistoryHost = Pick<
  HostContext,
  | "store"
  | "session"
  | "sessionID"
  | "model"
  | "world"
  | "history"
  | "project"
  | "crop"
  | "memory"
  | "tools"
>;

// Measure the retained boundary, never the not-yet-claimed queue. During an
// active turn use the frozen tool set and do not invent a prefix baseline.
export function historyPressure(host: HistoryHost) {
  const { session, store } = host;
  if (
    !session.last_context_id ||
    !["IDLE", "CAPACITY_BLOCKED"].includes(session.state)
  )
    return;
  const options = session.active_loop_id
    ? { tools: host.tools(session.active_loop_id) }
    : {};
  const messages = store.read<AgentMessage[]>(
    store.get<Context>("Context", session.last_context_id).raw_context,
  );
  const last = messages.at(-1);
  // Mirror Main replay: an error diagnostic remains in the journal but is
  // never part of the recovered provider request.
  const recovering =
    session.active_loop_id &&
    last?.role === "assistant" &&
    (last.stopReason === "error" || last.stopReason === "aborted");
  const retained = recovering ? messages.slice(0, -1) : messages;
  const before = requestBudget(
    host.model,
    recovering ? host.project(retained) : host.history(),
    options,
  );
  const intent = beginPressure(store, session, before);
  if (intent) return { options, messages: retained };
}

export async function finishHistoryPressure(host: HistoryHost) {
  const boundary = historyPressure(host);
  if (boundary)
    return finishPressure(host, boundary.messages, boundary.options);
}

export function maintainIfNeeded(
  this: MemoryMaintenanceContext,
  allowAlignment = true,
) {
  if (
    this.closing ||
    this.active ||
    this.maintenance ||
    this.extraction ||
    this.queuedCompact ||
    (this.session.active_loop_id && this.session.state === "IDLE") ||
    this.settingsBlocked() ||
    !["IDLE", "CAPACITY_BLOCKED"].includes(this.session.state)
  )
    return;
  finalizeCycles(this.store, this.sessionID);
  const key = this.pressureKey();
  if (this.pressureCache?.key !== key)
    this.pressureCache = {
      key,
      pressured:
        !!this.session.last_context_id &&
        requestBudget(this.model, this.history()).occupancy >=
          budgetConfig().normal,
    };
  const pressure =
    this.pressureCache.pressured &&
    this.capacityAttemptKey !== key &&
    !summaryCoolingDown(this);
  const extractionDue = this.store
    .indexed<MemoryExtractionJob>("MemoryExtractionJob", "pending_extraction", [
      true,
    ])
    .some(
      (j) =>
        j.session_id === this.sessionID &&
        !j.merged &&
        (!j.merge_error ||
          (!!j.merge_next_attempt_at &&
            Date.parse(j.merge_next_attempt_at) <= retryNow(this.store))) &&
        (j.state !== "FAILED" ||
          (!!j.next_attempt_at &&
            Date.parse(j.next_attempt_at) <= retryNow(this.store))),
    );
  const pending = pendingHardLimit(this.store, this.sessionID);
  const due = this.memoryDue() || extractionDue;
  const recheck =
    this.capacityAttemptKey !== key &&
    (pending || this.pressureCache.pressured);
  if (due || pressure || recheck) {
    // A recovered index or a changed policy permits a local check. It does
    // not create a new summary or extraction opportunity.
    void this.compact(false, !due && (!pressure || !!pending)).catch((error) =>
      console.error(String(error)),
    );
    return;
  }
  if (!allowAlignment) return;
  const runner = this.alignmentRunner;
  if (
    !runner ||
    this.session.state !== "IDLE" ||
    this.session.active_loop_id ||
    !alignmentReady(this.store, this.sessionID) ||
    this.store
      .indexed<Input>("Input", "state", ["ACCEPTED", "CLAIMED"])
      .some((i) => i.session_id === this.sessionID)
  )
    return;
  this.maintenanceOwner = "alignment";
  this.maintenance = Promise.resolve()
    .then(() => runAlignment(this, runner))
    .finally(() => {
      this.maintenanceOwner = undefined;
      this.maintenance = undefined;
    });
  void this.maintenance.catch((error) => console.error(String(error)));
}

export function compact(
  this: MemoryMaintenanceContext,
  reset = true,
  recheckOnly = false,
): Promise<void> {
  if (this.closing) return Promise.reject(Error("CORE_STOPPING"));
  if (this.settingsBlocked() && this.maintenanceOwner !== "refresh")
    return Promise.reject(Error("SETTINGS_APPLICATION_IN_PROGRESS"));
  if (this.queuedCompact) return this.queuedCompact;
  if (this.maintenance) {
    if (
      this.maintenanceOwner !== "alignment" &&
      (!reset || this.maintenanceOwner !== "ordinary")
    )
      return this.maintenance;
    // A running review (or automatic attempt without a manual reset) cannot
    // satisfy this request. Reserve the next ordinary boundary immediately.
    this.queuedCompact = this.maintenance.then(
      () => {
        this.queuedCompact = undefined;
        return this.compact(reset, recheckOnly);
      },
      (error) => {
        this.queuedCompact = undefined;
        throw error;
      },
    );
    return this.queuedCompact;
  }
  if (this.session.state === "RECOVERY_BLOCKED")
    return Promise.reject(Error("SESSION_RECOVERY_BLOCKED"));
  if (reset) {
    restoreMaintenanceCycles(this.store, this.sessionID);
    const pending = this.pendingSummary();
    if (pending && pending.state === "FAILED")
      this.store.commit([
        revise(pending, {
          state: "SUMMARIZING",
          retry_round: 0,
          retry_generation: (pending.retry_generation ?? 0) + 1,
          next_attempt_at: null,
        }),
      ]);
  }
  const active = this.active,
    extraction = this.extraction;
  this.maintenanceOwner = reset ? "manual" : "ordinary";
  this.maintenance = (async () => {
    if (active) await active;
    if (this.session.state === "RECOVERY_BLOCKED")
      throw Error("SESSION_RECOVERY_BLOCKED");
    if (this.session.active_loop_id && this.session.state === "IDLE")
      throw Error("MAIN_RECOVERY_REQUIRED");
    historyPressure(this);
    await extraction;
    if (recheckOnly) {
      await finishHistoryPressure(this);
      return;
    }
    if (
      this.memory().pending_raw_refs.length > 1 &&
      this.fullMemoryRefresh &&
      !this.settingsBlocked() &&
      !this.store.indexed<import("./contracts.ts").MaintenanceCycle>(
        "MaintenanceCycle",
        "open_session",
        [this.sessionID],
      ).length
    ) {
      this.maintenanceOwner = "refresh";
      await this.fullMemoryRefresh();
      if (pendingHardLimit(this.store, this.sessionID))
        await finishHistoryPressure(this);
      return;
    }
    const target = this.completedSequence();
    const before = this.memory().covered_event_sequence ?? 0;
    const pending = this.pendingSummary();
    const maySummarize =
      reset || (pending ? this.summaryDue(pending) : !summaryCoolingDown(this));
    if (maySummarize) {
      const first = await this.maintain(false, target);
      const covered = this.memory().covered_event_sequence ?? 0;
      // Recover a frozen old prefix, then cover the captured completed boundary.
      // No failed/stale/no-progress pass may turn this into an unbounded drain.
      if (
        first?.state === "COMMITTED" &&
        covered > before &&
        covered < target &&
        !this.pendingSummary() &&
        !this.settingsBlocked() &&
        ["IDLE", "CAPACITY_BLOCKED"].includes(this.session.state)
      )
        await this.maintain(false, target);
      if (
        before < target &&
        (this.memory().covered_event_sequence ?? 0) <= before
      )
        this.store.commit(
          [],
          [
            this.store.event(
              "consciousness.maintenance_stalled",
              {
                covered_event_sequence: before,
                target,
                retry_after:
                  retryNow(this.store) +
                  Number(
                    process.env.SECRETARY_MEMORY_MIN_INTERVAL_SECONDS ?? 120,
                  ) *
                    1000,
              },
              { session_id: this.sessionID, task_id: null, execution_id: null },
            ),
          ],
        );
    }
    await this.extractPending();
    if (!(await finishHistoryPressure(this)))
      await this.world?.memorySearch?.catchUp();
  })()
    .then(() => {
      if (this.session.state === "RECOVERY_BLOCKED") return;
      // Explicit maintenance may remove a capacity block, but never a recovery block.
      // Revalidate complete queued input material, not only the historical projection.
      if (
        this.session.state === "CAPACITY_BLOCKED" &&
        !pendingHardLimit(this.store, this.sessionID)
      ) {
        let next = this.history();
        let batch: Input[] | undefined;
        const last = next.at(-1);
        if (
          this.session.active_loop_id &&
          last?.role === "assistant" &&
          ["error", "aborted"].includes(last.stopReason)
        )
          next = next.slice(0, -1);
        if (!this.session.active_loop_id) {
          const previous = this.session.last_context_id
            ? this.store.get<Context>("Context", this.session.last_context_id)
                .loop_id
            : null;
          next = projectAttachmentResidency(this.store, next, previous);
          const accepted = this.store
            .all<Input>("Input")
            .filter(
              (i) => i.session_id === this.sessionID && i.state === "ACCEPTED",
            );
          const boundary = accepted.findIndex(
            (i) =>
              i.producer === "ENVIRONMENT" ||
              i.attachments?.length ||
              i.failure_action ||
              failuresFor(this.store).isolatedFeedback(i),
          );
          batch =
            boundary === 0
              ? accepted.slice(0, 1)
              : boundary > 0
                ? accepted.slice(0, boundary)
                : accepted;
          next.push(...batch.map((i) => inputMessage(this.store, i)));
        }
        try {
          assertRequestBudget(this.model, next, {
            tools: this.tools(this.session.active_loop_id ?? id(), batch),
          });
        } catch (cause) {
          // An idle decision can close while the distinct queued batch is
          // still too large. Never leave a stale hard refusal for that batch.
          if (batch?.length && String(cause).includes("CAPACITY_BLOCKED")) {
            const error = String(cause);
            this.store.commit(
              [revise(this.session, { recovery_error: error })],
              [this.store.event("host.blocked", { error })],
            );
          }
          return;
        }
        this.store.commit([
          revise(this.session, { state: "IDLE", recovery_error: null }),
        ]);
      }
    })
    .finally(() => {
      this.maintenanceOwner = undefined;
      this.maintenance = undefined;
      this.capacityAttemptKey = this.pressureKey();
    });
  return this.maintenance;
}

export function retryExtractions(
  this: MemoryMaintenanceContext,
  requestID: string,
) {
  return retryMemoryExtractions(this.store, this.sessionID, requestID);
}

export function extractPending(this: MemoryMaintenanceContext): Promise<void> {
  if (this.maintenanceOwner === "alignment" && this.maintenance)
    return this.maintenance.then(() => this.extractPending());
  if (this.extraction) return this.extraction;
  this.extraction = drainExtractions({
    store: this.store,
    model: this.model,
    stream: this.stream,
    sessionID: this.sessionID,
  }).finally(() => {
    this.extraction = undefined;
  });
  return this.extraction;
}

export function memoryStatus(this: MemoryMaintenanceContext) {
  const cs = this.store.get<Consciousness>(
    "Consciousness",
    this.session.consciousness_id,
  );
  const jobs = this.store
    .all<CompactionJob>("CompactionJob")
    .filter((j) => j.session_id === this.sessionID);
  const working = jobs.filter((j) => j.mode !== "CONTEXT_COMPACTION");
  const latest = working.at(-1);
  const successful = working.filter((j) => j.state === "COMMITTED").at(-1);
  const activation = cs.settings_application_id
    ? this.store.find("SettingsApplication", cs.settings_application_id)
    : undefined;
  const activationNewer =
    activation && (!latest || activation.updated_at > latest.updated_at);
  return {
    revision: cs.revision,
    extraction_pending_count: this.store
      .all<MemoryExtractionJob>("MemoryExtractionJob")
      .filter(
        (j) =>
          j.session_id === this.sessionID &&
          !j.merged &&
          (j.state !== "FAILED" || j.next_attempt_at !== null),
      ).length,
    extraction_failed_count: this.store
      .all<MemoryExtractionJob>("MemoryExtractionJob")
      .filter(
        (j) =>
          j.session_id === this.sessionID &&
          j.state === "FAILED" &&
          !j.next_attempt_at,
      ).length,
    extraction: this.store
      .all<MemoryExtractionJob>("MemoryExtractionJob")
      .filter((j) => j.session_id === this.sessionID && !j.merged)
      .map((j) => ({
        id: j.id,
        state: j.state,
        round: j.round,
        next_attempt_at: j.next_attempt_at,
        error: j.error,
      })),
    next_attempt_at: latest?.next_attempt_at ?? null,
    retry_round: latest?.retry_round ?? 0,
    maintenance_mode: latest?.mode ?? "WORKING_MEMORY",
    compaction_target_reached:
      jobs.filter((j) => j.mode === "CONTEXT_COMPACTION").at(-1)
        ?.target_reached ?? null,
    state: activationNewer
      ? "SETTINGS_APPLIED"
      : (latest?.state ?? "NOT_NEEDED"),
    last_success_at:
      activation &&
      (!successful || activation.updated_at > successful.updated_at)
        ? activation.updated_at
        : (successful?.updated_at ?? null),
    pending_source_bytes: cs.pending_raw_refs.reduce(
      (n, r) => n + this.store.contentBytes(r),
      0,
    ),
    attempt: latest?.attempt ?? 0,
    errors: latest?.validation_errors ?? [],
    commitments: migrateCommitments(cs),
    covered_event_sequence: cs.covered_event_sequence ?? null,
    input_projection_ref: cs.input_projection_ref ?? null,
    input_exit:
      this.world?.memorySearch?.state === "ready" &&
      this.world.memorySearch.indexedSequence >= this.store.sequence
        ? "available"
        : "disabled_search_not_ready",
    search: this.world?.memorySearch?.status() ?? {
      status: "not_configured",
    },
  };
}

export function resolveMemoryCommitment(
  this: MemoryMaintenanceContext,
  commitmentID: string,
  state: "COMPLETED" | "CANCELLED",
  note: string,
) {
  if (this.settingsBlocked()) throw Error("SETTINGS_APPLICATION_IN_PROGRESS");
  if (!note.trim()) throw Error("RESOLUTION_NOTE_REQUIRED");
  const cs = this.store.get<Consciousness>(
    "Consciousness",
    this.session.consciousness_id,
  );
  resolveCommitmentUI(this.store, cs, commitmentID, state, note);
}
