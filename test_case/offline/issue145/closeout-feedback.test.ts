import assert from "node:assert/strict";
import test from "node:test";
import { contentText } from "@earendil-works/pi-ai";
import type {
  CompactionJob,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import {
  SUMMARY_SYSTEM,
  assertSummaryAuthorityPolicy,
  createSummaryPlan,
  type SummaryCandidate,
} from "../../../src/pi_secretary/src/summary.ts";
import {
  advanceRetryClock,
  countStream,
  cycles,
  memory,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";
import { input } from "./helpers/wp4.ts";

const invalid = "Error: SUMMARY_INVALID_CONSTRAINT_ADDITION";
const rule = "Use the private paper sample Q413";
const quote = rule + " for the cover.";

test("ordinary retry explains a missing constraint only until the next response", () => {
  const calls = countStream({ main: () => textReply("Recorded.") });
  return withApp("issue145-feedback-", calls.stream, async (f) => {
    await input(f.app, "Check the cover before printing.");
    await f.app.host.compact();
    const prior = memory(f.app);
    const target = prior.items[0];
    assert.deepEqual(target.constraints, []);
    const errors: (string | null)[] = [];
    const systems: string[] = [];
    calls.script.summary = ({ messages, system }) => {
      const last = (messages as AgentMessage[]).at(-1)!;
      assert.equal(last.role, "user");
      const body = JSON.parse(contentText(last.content));
      const items: WorkItem[] = body.previous_items;
      if (body.source_chunk === "[]")
        return textReply(JSON.stringify({ items }));
      errors.push(body.previous_error);
      systems.push(system);
      const item = items.find((i) => i.item_id === target.item_id)!;
      // Only the model can fix the omission. The first correction has a forged quote.
      if (errors.length !== 1) item.constraints = [rule];
      return textReply(
        JSON.stringify({
          items,
          constraint_additions: [
            {
              item_id: target.item_id,
              constraint: rule,
              source_quote: errors.length === 2 ? "forged" : quote,
            },
          ],
        }),
      );
    };
    await input(f.app, quote);
    const job = () =>
      f.app.store
        .all<CompactionJob>("CompactionJob")
        .findLast((j) => j.mode === "WORKING_MEMORY")!;
    for (let n = 1; n <= 2; n++) {
      if (n === 2) await advanceRetryClock(f.app, 600);
      await f.app.host.compact(n === 1);
      const failed = job();
      assert.equal(failed.state, "FAILED", failed.validation_errors.join(" "));
      assert.equal(failed.attempt, n);
      assert.equal(failed.validation_errors.at(-1), "Error: " + invalid);
      assert.ok(failed.next_attempt_at);
      assert.equal(
        cycles(f.app).find((c) => c.owner_id === failed.id)!.proof_ref,
        null,
      );
      assert.equal(
        memory(f.app).covered_event_sequence,
        prior.covered_event_sequence,
      );
      assert.deepEqual(memory(f.app).items[0].constraints, []);
      if (n === 1) await f.restart();
    }
    assert.equal(errors[0], null);
    const hint = errors[1]!;
    assert.match(hint, /constraint_additions/);
    assert.match(hint, /same item_id/);
    assert.match(hint, /constraints/);
    assert.ok(
      hint.length <= 512 &&
        !hint.includes(rule) &&
        !hint.includes(target.item_id),
    );
    await advanceRetryClock(f.app, 3000);
    await f.app.host.compact(false);
    assert.deepEqual(errors, [null, hint, invalid]);
    assert.deepEqual(systems, Array(3).fill(SUMMARY_SYSTEM));
    const committed = job();
    assert.equal(
      committed.state,
      "COMMITTED",
      committed.validation_errors.join(" "),
    );
    assert.equal(committed.attempt, 3);
    assert.equal(memory(f.app).last_job_id, committed.id);
    assert.ok(
      committed.validation_errors.every(
        (e) => e === invalid || e === "Error: " + invalid,
      ),
    );
    const saved = f.app.store.read<SummaryCandidate>(
      committed.final_candidate_ref!,
    );
    assert.equal(
      saved.constraint_additions?.[0].authority?.kind,
      "MASTER_ORIGINAL",
    );
    assert.deepEqual(memory(f.app).items[0].constraints, [rule]);
    assert.ok(
      cycles(f.app).find((c) => c.owner_id === committed.id)!.proof_ref,
    );
  });
});

test("ordinary feedback freezes separately from system, settings and budget", () => {
  const calls = countStream();
  return withApp("issue145-feedback-plan-", calls.stream, async ({ app }) => {
    const options = {
      model: fixtureModel,
      refs: [],
      items: [],
      commitments: [],
      sources: [{ id: "raw", text: quote }],
    };
    const base = createSummaryPlan(options);
    const plan = createSummaryPlan({ ...options, ordinary: true });
    const { addition_feedback_hash, ...legacy } = plan;
    assert.ok(addition_feedback_hash);
    assert.deepEqual(legacy, { ...base, created_at: plan.created_at });
    assertSummaryAuthorityPolicy(app.store, legacy, []);
    assert.throws(
      () =>
        assertSummaryAuthorityPolicy(
          app.store,
          { ...plan, addition_feedback_hash: "corrupt" },
          [],
        ),
      /SUMMARY_ADDITION_FEEDBACK_HASH_MISMATCH/,
    );
  });
});
