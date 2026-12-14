import assert from "node:assert/strict";
import test from "node:test";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type {
  CompactionJob,
  Context,
  ModelCall,
} from "../../../src/pi_secretary/src/contracts.ts";
import { fixtureModel } from "../../../src/pi_secretary/src/model.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import type {
  SummaryCandidate,
  SummaryPlan,
} from "../../../src/pi_secretary/src/summary.ts";
import { input } from "../issue145/helpers/wp4.ts";
import {
  countStream,
  memory,
  summaryReply,
  withApp,
  workingCycles,
} from "../issue147/helpers/regression-harness.ts";

// As in #189, use external transport semantics with an entirely local stream.
// The built-in "fixture" provider permits resends after a simulated reset.
const model = {
  ...fixtureModel,
  provider: "local-diagnostic",
  contextWindow: 131072,
};

function owner(app: App) {
  const jobs = app.store
    .all<CompactionJob>("CompactionJob")
    .filter((job) => job.mode === "WORKING_MEMORY");
  assert.equal(jobs.length, 1);
  return jobs[0];
}

function summaryCalls(app: App, ownerID: string) {
  return app.store.all<ModelCall>("ModelCall").filter((call) => {
    const context = app.store.get<Context>("Context", call.context_id);
    return (
      context.loop_id === ownerID && context.request_budget?.role === "summary"
    );
  });
}

for (const attempt of [1, 2, 3, 4]) {
  test(`ordinary summary attempt ${attempt}: an unknown outcome survives restart and blocks a new generation`, () => {
    const calls = countStream({
      summary: (_, n) => {
        if (n === attempt) throw Error("ECONNRESET");
        return summaryReply([
          { summary: "Reading room", constraint_retractions: [] },
        ]);
      },
    });
    return withApp(
      "ordinary-transport-",
      calls.stream,
      async (f) => {
        const { app } = f;
        await input(app, "Keep the reading room catalogue on file.");
        let now = Date.now();
        retryRuntime.set(app.store, { now: () => now });
        await app.host.compact(false);
        const first = owner(app);
        for (let n = 1; n < attempt; n++) {
          const invalid = owner(app);
          assert.equal(invalid.state, "FAILED");
          assert.match(
            invalid.validation_errors.at(-1)!,
            /SUMMARY_CONSTRAINT_PLACEMENT/,
          );
          assert.equal(calls.counts.summary, n);
          now += [300, 1800, 7200][n - 1] * 1000;
          assert.equal(invalid.next_attempt_at, new Date(now).toISOString());
          await app.host.compact(false);
        }

        const failed = owner(app);
        assert.equal(failed.id, first.id);
        assert.equal(failed.retry_generation, 0);
        assert.equal(failed.retry_round, attempt - 1);
        const { plan, candidate } = app.store.read<{
          plan: SummaryPlan;
          candidate: SummaryCandidate;
        }>(failed.progress_ref!);
        assert.ok(plan.ordinary_output);
        assert.equal(candidate.ordinary_output_hash, plan.ordinary_output.hash);
        assert.equal(candidate.completed, 0);
        assert.equal(candidate.attempts?.["0"], attempt);
        const history = summaryCalls(app, first.id);
        assert.equal(history.length, attempt);
        assert.equal(
          new Set(history.map((c) => c.request_slot_id)).size,
          attempt,
        );
        const lost = history.at(-1)!;
        const unknown = "BUDGET_MODEL_RECOVERY_OUTCOME_UNKNOWN:" + lost.id;
        assert.ok(candidate.previous_error?.includes(unknown));
        assert.equal(lost.state, "INTERRUPTED");
        assert.ok(lost.error?.startsWith(unknown));
        assert.match(lost.error!, /ECONNRESET/);
        assert.equal(lost.transport_attempt, 1);
        assert.equal(lost.retry_at, null);
        assert.equal(lost.response, null);

        function protectedOwner(current: App) {
          const job = owner(current);
          assert.equal(job.id, first.id);
          assert.equal(job.state, "FAILED");
          assert.ok(job.validation_errors.at(-1)?.includes(unknown));
          assert.equal(job.next_attempt_at, null);
          assert.deepEqual(job.source_event_ids, first.source_event_ids);
          assert.deepEqual(job.source_refs, first.source_refs);
          assert.deepEqual(job.covered_event_ids, []);
          assert.equal(job.candidate_ref, null);
          assert.equal(job.final_candidate_ref, undefined);
          assert.equal(memory(current).covered_event_sequence ?? 0, 0);
          assert.equal(workingCycles(current).length, 1);
          assert.equal(workingCycles(current)[0].proof_ref, null);
          assert.equal(current.store.all("MemoryExtractionJob").length, 0);
          assert.equal(current.store.events("model.call_abandoned").length, 0);
          assert.equal(calls.counts.summary, attempt);
          assert.deepEqual(summaryCalls(current, job.id), history);
          for (const call of history) {
            assert.ok(current.store.bytes(call.request).length);
            if (call.id !== lost.id) {
              assert.equal(call.state, "RESPONSE_SAVED");
              assert.ok(current.store.bytes(call.response!).length);
            }
          }
        }

        protectedOwner(app);
        const reopened = await f.restart();
        retryRuntime.set(reopened.store, { now: () => now + 86400000 });
        await reopened.host.compact(false);
        assert.deepEqual(owner(reopened), failed);
        protectedOwner(reopened);
        // Even an explicit compact with a fresh slot cannot settle this debit.
        await reopened.host.compact();
        assert.equal(owner(reopened).retry_generation, 1);
        protectedOwner(reopened);
      },
      { model },
    );
  });
}
