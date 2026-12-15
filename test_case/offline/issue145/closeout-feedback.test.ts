import assert from "node:assert/strict";
import test from "node:test";
import { hash } from "../../../src/pi_secretary/src/store.ts";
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
    assert.deepEqual(errors, [
      null,
      hint,
      "constraint_additions[]. Match the exact constraint and a verbatim authorized source_quote. Use only visible source_ref. Return complete JSON preserving facts and conflicts.",
    ]);
    assert.deepEqual(
      systems.map((system) => hash(system)),
      Array(3).fill(
        "26755c8ca3ceec37787d7d5b9c645389839e16cdd4d43ef6978dca6b79fe6a1b",
      ),
    );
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

test("ordinary output binds guidance and system without changing Settings or generation limits", () => {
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
    const {
      addition_feedback_hash,
      ordinary_output,
      system,
      system_hash,
      ...rest
    } = plan;
    assert.ok(addition_feedback_hash);
    assert.equal(ordinary_output?.version, "ordinary-summary-output-v5");
    assert.equal(hash(system), system_hash);
    assert.equal(
      hash(SUMMARY_SYSTEM),
      "3cfab92741d2075cc024f6ca6d7c61f625e94f7036b14cc7a75204311af5b8d3",
    );
    assert.deepEqual(
      { ...rest, system: SUMMARY_SYSTEM, system_hash: hash(SUMMARY_SYSTEM) },
      { ...base, created_at: plan.created_at },
    );
    assertSummaryAuthorityPolicy(app.store, base, []);
    assertSummaryAuthorityPolicy(
      app.store,
      { ...base, addition_feedback_hash },
      [],
    );
    assertSummaryAuthorityPolicy(app.store, plan, []);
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
