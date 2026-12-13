import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type {
  CompactionJob,
  Consciousness,
  Input,
  Operation,
} from "../../../src/pi_secretary/src/contracts.ts";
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
  const candidates = store
    .all<CompactionJob>("CompactionJob")
    .filter(
      (j) =>
        j.session_id === host.sessionID &&
        j.mode === "WORKING_MEMORY" &&
        j.state === "FAILED" &&
        (j.source_start_sequence ?? 0) === prefix,
    );
  const owner = candidates.length === 1 ? candidates[0] : undefined;
  const due = owner?.next_attempt_at;
  const backlog = store
    .all<Input>("Input")
    .filter(
      (i) =>
        i.session_id === host.sessionID &&
        ["ACCEPTED", "CLAIMED"].includes(i.state),
    );
  const evidence = {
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
        assert.equal(current.source_end_sequence, owner.source_end_sequence);
        assert.equal(current.state, "COMMITTED", "SUMMARY_RETRY_UNRESOLVED");
        assert.equal(state(), "IDLE", "STILL_BLOCKED_AFTER_RETRY");
        // One normal boundary for the original batch. No new command.
        await settle();
        resolved();
        assert.equal(state(), "IDLE", "BLOCKED_AFTER_RECHECK");
        for (const input of backlog) {
          const handled = store.get<Input>("Input", input.id);
          assert.equal(handled.state, "HANDLED", "INPUT_STILL_PENDING");
          if (input.state === "CLAIMED")
            assert.equal(handled.loop_id, input.loop_id);
          assert.equal(store.inputAcceptedEventIDs(input.id).length, 1);
        }
        return;
      }
      assert.equal(state(), "CAPACITY_BLOCKED", "CAPACITY_OWNER_CHANGED");
      if (retryNow(store) > deadline + 5000 || performance.now() > idleLimit)
        throw Error("NO_PROGRESS_SUMMARY_RETRY");
      await wait(300);
    }
  } finally {
    snap("capacity-" + name + "-after", evidence);
  }
}
