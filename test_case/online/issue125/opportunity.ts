import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type {
  CompactionJob,
  Consciousness,
  Input,
  MaintenanceCycle,
  MemoryExtractionJob,
  Operation,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { Scenario } from "./plan.ts";
import { retryNow } from "../../../src/pi_secretary/src/model-retry.ts";

// One scheduled retry of the failed prefix. Never advance the deadline on
// unrelated progress or adopt another job's backoff. settle joins the current
// ordinary pass (including its captured tail, extraction, index and fit check).
export async function capacityOpportunity(
  app: App,
  name: string,
  settle: () => Promise<void>,
  snap: (name: string, data: object) => void,
  wait: (ms: number) => Promise<void> = sleep,
) {
  const { host, store } = app;
  const state = () => host.session.state;
  if (state() !== "CAPACITY_BLOCKED") return;
  const prefix =
    store.get<Consciousness>("Consciousness", host.session.consciousness_id)
      .covered_event_sequence ?? 0;
  const findOwners = () =>
    store
      .all<CompactionJob>("CompactionJob")
      .filter(
        (j) =>
          j.session_id === host.sessionID &&
          j.mode === "WORKING_MEMORY" &&
          ["FAILED", "SUMMARIZING"].includes(j.state) &&
          (j.source_start_sequence ?? 0) === prefix,
      );
  const candidates = findOwners();
  const owner = candidates.length === 1 ? candidates[0] : undefined;
  const due = owner?.next_attempt_at;
  const pending = () =>
    store
      .all<Input>("Input")
      .filter(
        (i) =>
          i.session_id === host.sessionID &&
          ["ACCEPTED", "CLAIMED"].includes(i.state),
      );
  const backlog = pending();
  const blocked = store
    .events("model.capacity_blocked")
    .findLast((e) => e.scope.session_id === host.sessionID);
  const failed =
    blocked && store.read<{ loop_id: string; sent: boolean }>(blocked.payload);
  const started = performance.now();
  const evidence = {
    block: blocked?.event_id,
    blockedAt: blocked?.occurred_at,
    failedAt: owner?.updated_at,
    upper: owner?.source_end_sequence,
    generation: owner?.retry_generation,
    round: owner?.retry_round,
    firstError: owner?.validation_errors,
    owner: owner?.id,
    due,
    prefix,
    backlog: backlog.map((i) => i.id),
  };
  snap("capacity-" + name + "-first", evidence);
  assert(
    owner && due && Number.isFinite(Date.parse(due)),
    "NO_SCHEDULED_SUMMARY",
  );
  assert(
    blocked &&
      failed?.sent === false &&
      backlog.length &&
      backlog.some(
        (i) => i.state === "ACCEPTED" || i.loop_id === failed.loop_id,
      ),
    "UNBOUND_CAPACITY_BLOCK",
  );
  const deadline = Date.parse(due);
  const idleLimit =
    performance.now() + Math.max(0, deadline - retryNow(store)) + 5000;
  const resolved = () => {
    assert(
      !store
        .all<Operation>("Operation")
        .some((o) => o.effect === "UNKNOWN" || o.state === "RESULT_UNKNOWN"),
      "UNKNOWN_EFFECT",
    );
  };
  try {
    resolved();
    for (;;) {
      // Do not start a late retry, but allow an on-time pass to run to its
      // native boundary. Neither the poll interval nor its duration buys time.
      if (retryNow(store) > deadline + 5000 || performance.now() > idleLimit)
        throw Error("NO_PROGRESS_SUMMARY_RETRY");
      assert.equal(state(), "CAPACITY_BLOCKED", "CAPACITY_OWNER_CHANGED");
      assert.deepEqual(findOwners(), [owner], "CAPACITY_OWNER_CHANGED");
      assert.deepEqual(pending(), backlog, "CAPACITY_INPUT_DRIFT");
      assert.equal(
        store.get<Consciousness>("Consciousness", host.session.consciousness_id)
          .covered_event_sequence ?? 0,
        prefix,
        "CAPACITY_PREFIX_DRIFT",
      );
      resolved();
      if (retryNow(store) < deadline) {
        await wait(Math.min(300, Math.max(1, deadline - retryNow(store))));
        continue;
      }
      await settle();
      resolved();
      const current: CompactionJob = store.get<CompactionJob>(
        "CompactionJob",
        owner.id,
      );
      assert.equal(current.retry_generation, owner.retry_generation);
      if (current.revision !== owner.revision) {
        assert.equal(
          current.retry_round,
          (owner.retry_round ?? 0) + 1,
          "UNEXPECTED_RETRY_ROUND",
        );
        assert.equal(
          current.source_start_sequence,
          owner.source_start_sequence,
        );
        assert.equal(current.source_end_sequence, owner.source_end_sequence);
        assert.deepEqual(current.source_event_ids, owner.source_event_ids);
        assert.equal(current.session_id, owner.session_id);
        assert.equal(current.state, "COMMITTED", "SUMMARY_RETRY_UNRESOLVED");
        assert.equal(state(), "IDLE", "STILL_BLOCKED_AFTER_RETRY");
        // One normal boundary for the original batch. No new command.
        await settle();
        resolved();
        assert.equal(state(), "IDLE", "BLOCKED_AFTER_RECHECK");
        const cycle = store
          .all<MaintenanceCycle>("MaintenanceCycle")
          .filter(
            (c) => c.owner_id === owner.id && c.session_id === host.sessionID,
          );
        assert(
          cycle.length === 1 &&
            cycle[0].state === "COMPLETE" &&
            cycle[0].proof_ref &&
            cycle[0].source_end_sequence === owner.source_end_sequence,
          "INCOMPLETE_CAPACITY_CYCLE",
        );
        assert.equal(
          store.events("model.capacity_blocked").at(-1)?.event_id,
          blocked.event_id,
          "CAPACITY_REBLOCKED",
        );
        for (const input of backlog) {
          const handled = store.get<Input>("Input", input.id);
          assert.equal(handled.state, "HANDLED", "INPUT_STILL_PENDING");
          if (input.state === "CLAIMED")
            assert.equal(handled.loop_id, input.loop_id);
          assert.equal(store.inputAcceptedEventIDs(input.id).length, 1);
          assert.equal(
            store
              .events("input.handled")
              .filter((e) =>
                store
                  .read<{ inputs: string[] }>(e.payload)
                  .inputs.includes(input.id),
              ).length,
            1,
            "HANDLED_COUNT",
          );
        }
        return;
      }
      assert.equal(state(), "CAPACITY_BLOCKED", "CAPACITY_OWNER_CHANGED");
      if (retryNow(store) > deadline + 5000 || performance.now() > idleLimit)
        throw Error("NO_PROGRESS_SUMMARY_RETRY");
      await wait(300);
    }
  } finally {
    snap("capacity-" + name + "-after", {
      ...evidence,
      elapsedMs: performance.now() - started,
    });
  }
}

// Only the retention observations can continue with an unresolved proposal.
// A pending boundary explains a gap. It never earns a completion or exit proof.
export function dispositionGap(
  app: App,
  scenario: Scenario,
  target: number,
  count: number,
) {
  const { host, store } = app;
  if (
    !["T1", "T2", "T3", "T3U", "TO"].includes(scenario) ||
    !host.withdrawalIdle ||
    host.session.state !== "IDLE" ||
    store.get<Consciousness>("Consciousness", host.session.consciousness_id)
      .covered_event_sequence !== target ||
    store
      .all<Input>("Input")
      .some((i) => i.session_id === host.sessionID && i.state !== "HANDLED")
  )
    return;
  const cycles = store
    .all<MaintenanceCycle>("MaintenanceCycle")
    .filter((c) => c.session_id === host.sessionID && c.state !== "SUPERSEDED");
  const pending = cycles.filter((c) => c.state !== "COMPLETE");
  const reason = "PROPOSAL_DISPOSITION_REQUIRED";
  if (
    !pending.length ||
    cycles.some((c) => c.owner_type !== "CompactionJob") ||
    pending.some(
      (c) =>
        c.state !== "PENDING" ||
        c.reason !== reason ||
        c.summary_state !== "COMMITTED" ||
        c.next_attempt_at ||
        c.proof_ref,
    )
  )
    return;
  const summaries = store
    .all<CompactionJob>("CompactionJob")
    .filter(
      (j) => j.session_id === host.sessionID && j.mode === "WORKING_MEMORY",
    );
  const extracted = store
    .all<MemoryExtractionJob>("MemoryExtractionJob")
    .filter((j) => j.session_id === host.sessionID);
  if (
    summaries.some(
      (j) => !["COMMITTED", "STALE"].includes(j.state) || j.next_attempt_at,
    ) ||
    store
      .all<Operation>("Operation")
      .some((o) => o.state === "RESULT_UNKNOWN" || o.effect === "UNKNOWN") ||
    extracted.some(
      (j) =>
        j.state !== "SUCCEEDED" ||
        !j.merged ||
        j.merge_error ||
        j.next_attempt_at ||
        j.merge_next_attempt_at,
    )
  )
    return;
  for (const c of pending) {
    if (
      !summaries.some(
        (j) =>
          j.id === c.owner_id &&
          j.state === "COMMITTED" &&
          j.source_start_sequence === c.source_start_sequence &&
          j.source_end_sequence === c.source_end_sequence,
      )
    )
      return;
    const jobs = extracted.filter((j) => c.extraction_job_ids.includes(j.id));
    if (
      jobs.length !== c.extraction_job_ids.length ||
      !c.required_source_keys.every((key) =>
        jobs.some((j) => j.source_keys.includes(key)),
      )
    )
      return;
  }
  // A later prefix may already be complete while the earlier gap still
  // explains a shortfall in the number of distinct completed boundaries.
  const completed = [
    ...new Set(
      cycles
        .filter((c) => c.state === "COMPLETE")
        .map((c) => c.source_end_sequence),
    ),
  ];
  if (
    !cycles.some((c) => c.source_end_sequence === target) ||
    new Set(cycles.map((c) => c.source_end_sequence)).size < count ||
    (completed.includes(target) && completed.length >= count)
  )
    return;
  return {
    reason,
    target,
    count,
    completedCount: completed.length,
    completed,
    pending: pending.map((c) => ({
      cycle: c.id,
      owner: c.owner_id,
      upper: c.source_end_sequence,
      firstError: c.first_error,
    })),
  };
}
