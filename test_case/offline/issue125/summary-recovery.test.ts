import assert from "node:assert/strict";
import test from "node:test";
import { contentText } from "@earendil-works/pi-ai";
import type {
  CompactionJob,
  ModelCall,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  createSummaryPlan,
  runSummary,
  SUMMARY_SYSTEM,
  type SummaryCandidate,
  type SummaryPlan,
} from "../../../src/pi_secretary/src/summary.ts";
import { ADDITION_FEEDBACK } from "../../../src/pi_secretary/src/summary-output.ts";
import { input } from "../issue145/helpers/wp4.ts";
import {
  advanceRetryClock,
  countStream,
  cycles,
  itemCandidate,
  memory,
  textReply,
  withApp,
  type StreamCall,
} from "../issue147/helpers/regression-harness.ts";

const model = { ...fixtureModel, contextWindow: 200000, maxTokens: 16384 };
function packet(call: StreamCall) {
  const last = (call.messages as AgentMessage[]).at(-1)!;
  assert.equal(last.role, "user");
  return JSON.parse(contentText(last.content));
}

test("same-segment repair survives restart, does not erase an earlier unscoped proposal or taint the next fragment", () => {
  const calls = countStream();
  return withApp(
    "ordinary-restart-",
    calls.stream,
    async (f) => {
      const refs = [f.app.store.put("retained source")];
      const closed = itemCandidate({
        item_id: id(),
        summary: "Prior exhibit",
        state: "COMPLETED",
        revision: 2,
        source_refs: refs,
        constraints: ["one visit"],
      });
      const open = itemCandidate({
        item_id: id(),
        summary: "Reading room",
        state: "OPEN",
        revision: 1,
        source_refs: refs,
      });
      const pending = "Natural lighting";
      const items = [closed, open];
      const plan = createSummaryPlan({
        model,
        refs,
        items,
        ordinary: true,
        commitments: [],
        sources: [{ id: id(), text: "Intervening history. ".repeat(1500) }],
      });
      assert.ok(plan.chunks.length >= 3);
      const loopID = id();
      let checkpoint: SummaryCandidate = { items, completed: 0 };
      const run = (round: number) =>
        runSummary({
          model,
          store: f.app.store,
          sessionID: f.app.host.sessionID,
          loopID,
          stream: calls.stream,
          consciousnessRevision: 1,
          refs,
          plan,
          commitments: [],
          ordinary: true,
          candidate: checkpoint,
          checkpoint: (c) => {
            checkpoint = structuredClone(c);
          },
          round,
        });
      calls.script.summary = (call, n) => {
        const body = packet(call);
        if (n === 1)
          return textReply(
            JSON.stringify({
              items: [closed, { ...open, constraints: [pending] }],
            }),
          );
        if (n === 2)
          return textReply(
            JSON.stringify({
              items: [
                {
                  ...closed,
                  constraints: ["new visit"],
                  constraint_retractions: [
                    {
                      item_id: closed.item_id,
                      constraint: "one visit",
                      source_quote: "secret",
                    },
                  ],
                },
              ],
            }),
          );
        return textReply(JSON.stringify({ items: [body.previous_items[0]] }));
      };
      await assert.rejects(run(0), /SUMMARY_TERMINAL_CONSTRAINT/);
      assert.equal(checkpoint.completed, 1);
      assert.deepEqual(checkpoint.items[1].constraints, [pending]);
      assert.deepEqual(checkpoint.items[0].constraints, ["one visit"]);
      const invalid = f.app.store.all<ModelCall>("ModelCall").at(-1)!;
      assert.ok(invalid.response);
      const progressRef = f.app.store.put(checkpoint);
      const app = await f.restart();
      checkpoint = app.store.read(progressRef);
      const result = await run(1);
      assert.equal(result.completed, plan.chunks.length);
      assert.equal(calls.counts.summary, result.completed + 1);
      assert.equal(result.previous_error, null);
      assert.deepEqual(result.items[1].constraints, [pending]);
      const requests = calls.calls.map(packet);
      assert.deepEqual(
        requests.map((r) => r.chunk),
        [1, 2, 2, ...plan.chunks.slice(2).map((_, i) => i + 3)],
      );
      for (const key of ["source_chunk", "source_authority", "previous_items"])
        assert.deepEqual(requests[1][key], requests[2][key]);
      const hint = requests[2].previous_error;
      assert.match(hint, /Root only/);
      assert.match(hint, /COMPLETED/);
      assert.ok(!hint.includes(closed.item_id) && !hint.includes("secret"));
      assert.equal(requests[3].previous_error, null);
      assert.deepEqual(
        app.store.get<ModelCall>("ModelCall", invalid.id),
        invalid,
      );
      assert.ok(app.store.bytes(invalid.request).length);
      assert.ok(app.store.bytes(invalid.response).length);
    },
    { model },
  );
});

test("an unmarked saved ordinary v5 plan resumes its original mirror guidance and projection", () => {
  const calls = countStream();
  return withApp(
    "ordinary-v5-",
    calls.stream,
    async ({ app }) => {
      const refs = [app.store.put("retained source")];
      const item = itemCandidate({
        summary: "Prior exhibit",
        item_id: id(),
        source_refs: refs,
        state: "CANCELLED",
      });
      const options = {
        model,
        refs,
        items: [item],
        commitments: [],
        sources: [{ id: id(), text: "History" }],
      };
      const plan = {
        ...createSummaryPlan(options),
        addition_feedback_hash: createSummaryPlan({
          ...options,
          ordinary: true,
        }).addition_feedback_hash,
      };
      calls.script.summary = () =>
        textReply(
          JSON.stringify({
            items: [
              {
                ...item,
                constraints: ["legacy proposal"],
                constraint_additions: [{}],
              },
            ],
          }),
        );
      const result = await runSummary({
        model,
        store: app.store,
        stream: calls.stream,
        sessionID: app.host.sessionID,
        loopID: id(),
        consciousnessRevision: 1,
        refs,
        plan: app.store.read<SummaryPlan>(app.store.put(plan)),
        commitments: [],
        ordinary: true,
        round: 1,
        candidate: {
          completed: 0,
          attempts: { "0": 1 },
          items: [item],
          previous_error: "Error: SUMMARY_INVALID_CONSTRAINT_ADDITION",
          missing_addition_mirror: true,
        },
        checkpoint: () => {},
      });
      assert.equal(calls.calls[0].system, SUMMARY_SYSTEM);
      assert.equal(packet(calls.calls[0]).previous_error, ADDITION_FEEDBACK);
      assert.deepEqual(result.items[0].constraints, ["legacy proposal"]);
      assert.equal(result.ordinary_output_hash, undefined);
    },
    { model },
  );
});

test("a missing output marker on a stored final owner blocks publication without a resend", () => {
  const calls = countStream();
  return withApp(
    "ordinary-final-",
    calls.stream,
    async (f) => {
      await input(f.app, "Read the latest catalogue.");
      const { store, host } = f.app;
      const commit = store.commit.bind(store);
      let armed = true;
      store.commit = (...args) => {
        const result = commit(...args);
        if (
          armed &&
          args[0].some(
            (row) =>
              row.record_type === "CompactionJob" &&
              (row as CompactionJob).final_candidate_ref,
          )
        ) {
          armed = false;
          throw Error("AFTER_FINAL_CHECKPOINT");
        }
        return result;
      };
      await host.compact();
      const failed = store.all<CompactionJob>("CompactionJob").at(-1)!;
      assert.equal(failed.state, "FAILED");
      assert.match(failed.validation_errors.at(-1)!, /AFTER_FINAL_CHECKPOINT/);
      const saved = store.read<{
        plan: SummaryPlan;
        candidate: SummaryCandidate;
      }>(failed.progress_ref!);
      assert.ok(saved.plan.ordinary_output);
      delete saved.plan.ordinary_output;
      store.commit([revise(failed, { progress_ref: store.put(saved) })]);
      const count = calls.counts.summary;
      const app = await f.restart();
      await advanceRetryClock(app, 600);
      await app.host.compact(false);
      const blocked = app.store.get<CompactionJob>("CompactionJob", failed.id);
      assert.equal(blocked.state, "FAILED");
      assert.match(
        blocked.validation_errors.at(-1)!,
        /SUMMARY_OUTPUT_CONTRACT_MISMATCH/,
      );
      assert.deepEqual(blocked.final_candidate_ref, failed.final_candidate_ref);
      assert.equal(calls.counts.summary, count);
      assert.equal(cycles(app)[0].proof_ref, null);
      assert.equal(memory(app).covered_event_sequence ?? 0, 0);
      app.store.commit([
        revise(blocked, { progress_ref: failed.progress_ref }),
      ]);
      await advanceRetryClock(app, 3000);
      await app.host.compact(false);
      const done = app.store.get<CompactionJob>("CompactionJob", failed.id);
      assert.equal(done.state, "COMMITTED", done.validation_errors.join(" "));
      assert.equal(calls.counts.summary, count);
      assert.deepEqual(done.final_candidate_ref, failed.final_candidate_ref);
    },
    { model },
  );
});
