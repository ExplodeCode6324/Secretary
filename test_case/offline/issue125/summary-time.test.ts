import assert from "node:assert/strict";
import test from "node:test";
import { legacyPlan } from "./summary-legacy.ts";
import { contentText } from "@earendil-works/pi-ai";
import type {
  CompactionJob,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import { projectTaskMemory } from "../../../src/pi_secretary/src/memory-state.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import {
  assertSummaryAuthorityPolicy,
  parseSummarySegment,
  type SummaryCandidate,
  type SummaryPlan,
} from "../../../src/pi_secretary/src/summary.ts";
import { input } from "../issue145/helpers/wp4.ts";
import {
  advanceRetryClock,
  countStream,
  memory,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";

process.env.SECRETARY_MEMORY_UPDATE_TURNS = "1000";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";

test("an unscoped item's Task time guards later segments and survives retry, restart and ordinary publication", async () => {
  const calls = countStream();
  await withApp(
    "ordinary-task-time-",
    calls.stream,
    async (f) => {
      const app = f.app;
      const rule = "Use recycled paper";
      const retract = "Cancel the recycled paper requirement.";
      await input(app, rule);
      const task = app.scheduler.propose(
        "Check availability",
        id(),
        app.host.sessionID,
        { acceptance: ["Return a stock report."] },
      );
      const proposal = {
        tier: "ACTIVE",
        summary: "Paper supplies",
        goals: [],
        constraints: [rule],
        decisions: [],
        open_questions: [],
        unfulfilled_commitments: [],
        task_refs: [task.id],
        pending_owner: "MAIN",
      };
      const packets: {
        chunk: number;
        previous_error: string | null;
        source_chunk: string;
        previous_items: WorkItem[];
      }[] = [];
      let rejected: unknown;
      calls.script.summary = ({ messages }) => {
        const msg = (messages as AgentMessage[]).at(-1)!;
        assert.equal(msg.role, "user");
        const body = JSON.parse(contentText(msg.content));
        const [prior] = body.previous_items;
        // The offline assistant repeats its input. Only the Master message
        // is a candidate source for a retraction.
        const source = body.source_authority.find(
          (a: { id: string; kind: string }) =>
            a.kind === "MASTER_ORIGINAL" &&
            JSON.parse(body.source_chunk).some(
              (part: { source_id: string; fragment: string }) =>
                part.source_id === a.id && part.fragment.includes(retract),
            ),
        );
        if (source) {
          packets.push(body);
          if (packets.length === 1) {
            rejected = {
              items: [
                {
                  ...prior,
                  constraints: [],
                  semantic_at: "2000-01-01T00:00:00.000Z",
                },
              ],
              constraint_retractions: [
                {
                  item_id: prior.item_id,
                  constraint: rule,
                  source_quote: retract,
                  source_ref: source.id,
                },
              ],
            };
            return textReply(JSON.stringify(rejected));
          }
        }
        return textReply(JSON.stringify({ items: [prior ?? proposal] }));
      };
      await app.host.compact();
      const before = memory(app).items[0];
      assert.equal(before.state, "OPEN");
      assert.deepEqual(before.task_refs, [task.id]);
      assert.equal(before.semantic_at, undefined);
      await input(app, "Catalogue notes. ".repeat(1100) + retract);
      app.scheduler.tick();
      await app.scheduler.idle();
      app.host.deliverFeedback();
      projectTaskMemory(app.store, app.host.sessionID);
      const dated = memory(app).items[0];
      assert.ok(dated.semantic_at);
      assert.equal(dated.obligation_scope, undefined);
      assert.equal(dated.progress, undefined);
      assert.equal(dated.item_id, before.item_id);

      await app.host.compact();
      const job = app.store.all<CompactionJob>("CompactionJob").at(-1)!;
      assert.equal(job.state, "FAILED", job.validation_errors.join(" "));
      assert.match(
        job.validation_errors.at(-1)!,
        /SUMMARY_INVALID_CONSTRAINT_RETRACTION/,
      );
      assert.ok(!job.final_candidate_ref);
      assert.equal(packets.length, 1);
      assert.ok(packets[0].chunk > 1);
      assert.equal(packets[0].previous_items[0].semantic_at, undefined);
      const { plan, candidate } = app.store.read<{
        plan: SummaryPlan;
        candidate: SummaryCandidate;
      }>(job.progress_ref!);
      assert.equal(candidate.completed + 1, packets[0].chunk);
      assert.equal(plan.item_evidence, undefined);
      assert.equal(
        plan.ordinary_output?.item_semantic_at?.[dated.item_id],
        dated.semantic_at,
      );
      const damaged = structuredClone(plan);
      delete damaged.ordinary_output!.item_semantic_at![dated.item_id];
      assert.throws(
        () =>
          assertSummaryAuthorityPolicy(
            app.store,
            damaged,
            job.source_event_ids,
          ),
        /SUMMARY_OUTPUT_CONTRACT_MISMATCH/,
      );

      // The original v1 marker for this exact unscoped prompt must still
      // recognize its saved parser. No old candidate is submitted for publication.
      const legacy = legacyPlan(plan, {
        version: "ordinary-summary-output-v1",
        hash: "0ba4a5591922275aabd174fc4e60488bac3923710d77ecc51c083bba1332afb5",
      });
      assertSummaryAuthorityPolicy(app.store, legacy, job.source_event_ids);
      const original = parseSummarySegment({
        store: app.store,
        plan: legacy,
        candidate: {
          ...candidate,
          ordinary_output_hash: legacy.ordinary_output!.hash,
        },
        refs: job.source_refs,
        loopID: job.id,
        attempt: 1,
        text: JSON.stringify(rejected),
        ordinary: true,
      });
      assert.equal(original.constraint_retractions?.length, 1);

      const reopened = await f.restart();
      await advanceRetryClock(reopened, 600);
      await reopened.host.compact(false);
      const done = reopened.store.get<CompactionJob>("CompactionJob", job.id);
      assert.equal(done.state, "COMMITTED", done.validation_errors.join(" "));
      assert.equal(packets.length, 2);
      assert.equal(packets[1].chunk, packets[0].chunk);
      assert.equal(packets[1].source_chunk, packets[0].source_chunk);
      assert.match(packets[1].previous_error!, /source_quote/);
      const after = memory(reopened).items.find(
        (i) => i.item_id === dated.item_id,
      )!;
      assert.deepEqual(after.constraints, [rule]);
      assert.equal(after.semantic_at, dated.semantic_at);
      assert.equal(after.last_activity_at, dated.last_activity_at);
      assert.equal(after.obligation_scope, undefined);
    },
    { model: { ...fixtureModel, contextWindow: 200000, maxTokens: 16384 } },
  );
});
