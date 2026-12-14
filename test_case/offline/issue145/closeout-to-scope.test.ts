import assert from "node:assert/strict";
import test from "node:test";
import { contentText } from "@earendil-works/pi-ai";
import type {
  CompactionJob,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import {
  createSummaryPlan,
  runSummary,
  type SummaryCandidate,
  type SummaryPlan,
} from "../../../src/pi_secretary/src/summary.ts";
import {
  countStream,
  itemCandidate,
  memory,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";
import { input } from "./helpers/wp4.ts";

process.env.SECRETARY_SUMMARY_INPUT_TOKENS = "32000";
process.env.SECRETARY_SUMMARY_REQUEST_OUTPUT_TOKENS = "2048";
process.env.SECRETARY_SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS = "4096";
const model = { ...fixtureModel, contextWindow: 200_000, maxTokens: 8192 };
const scope = ({ obligation_scope, residual_scope, progress }: WorkItem) => ({
  obligation_scope,
  residual_scope,
  progress,
});

test("ordinary segments keep frozen scope by ID despite reordered, forged and contradictory presentations", () => {
  const packets: WorkItem[][] = [];
  const calls = countStream({
    summary: ({ messages }) => {
      const last = (messages as AgentMessage[]).at(-1)!;
      assert.equal(last.role, "user");
      const previous: WorkItem[] = JSON.parse(
        contentText(last.content),
      ).previous_items;
      packets.push(previous);
      const items = previous
        .map(({ item_id, summary }) => ({
          item_id,
          tier: "ACTIVE",
          summary: summary.startsWith("Proof")
            ? "Proof was cancelled."
            : summary,
          goals: [],
          constraints: [],
          decisions: [],
          open_questions: [],
          unfulfilled_commitments: [],
          task_refs: [],
          pending_owner: null,
          state: "CANCELLED",
          progress: "NONE",
          obligation_scope: "Forged",
          residual_scope: "",
        }))
        .reverse();
      return textReply(JSON.stringify({ items }));
    },
  });
  return withApp(
    "issue145-to-",
    calls.stream,
    async ({ app }) => {
      const source = await input(
        app,
        "Background only. " + "archive ".repeat(90),
      );
      const make = (summary: string, fields: Partial<WorkItem>) =>
        itemCandidate({
          item_id: id(),
          summary,
          state: "OPEN",
          revision: 1,
          source_refs: [app.store.eventById(source)!.payload],
          ...fields,
        });
      const frozen = [
        make("Proof on hold.", {
          obligation_scope: "Read both editions.",
          residual_scope: 'Only "East" after notice.\nKeep the signed copy.',
          progress: "WAITING",
        }),
        make("Inventory.", {
          obligation_scope: "Count samples.",
          residual_scope: "Two remain.",
          progress: "PARTIAL",
        }),
        make("Background.", {}),
      ];
      app.store.commit([revise(memory(app), { items: frozen })]);
      await app.host.compact();
      const [job] = app.store.all<CompactionJob>("CompactionJob");
      assert.equal(job.state, "COMMITTED", job.validation_errors.join(" "));
      const { plan, candidate } = app.store.read<{
        plan: SummaryPlan;
        candidate: SummaryCandidate;
      }>(job.progress_ref!);
      assert.ok(packets.length > 1);
      assert.equal(packets.length, plan.chunks.length);
      for (const rows of [...packets, memory(app).items]) {
        for (const item of frozen) {
          const row = rows.find((i) => i.item_id === item.item_id)!;
          assert.equal(row.state, "OPEN");
          assert.deepEqual(scope(row), scope(item));
        }
      }
      for (const item of candidate.items)
        assert.deepEqual(scope(item), scope(frozen[2]));
      // The host cannot infer the meaning of arbitrary prose or make it a lifecycle operation.
      assert.equal(
        memory(app).items.find((i) => i.item_id === frozen[0].item_id)!.summary,
        "Proof was cancelled.",
      );
    },
    { model },
  );
});

test("only new scoped ordinary plans project host fields, with a frozen escaped-byte bound", () => {
  const calls = countStream();
  return withApp(
    "issue145-to-budget-",
    calls.stream,
    async ({ app }) => {
      const refs = [app.store.put("proof")];
      const item = itemCandidate({
        item_id: id(),
        summary: "Proof",
        source_refs: refs,
        obligation_scope: "Read both editions.",
        residual_scope: 'Wait for "A".\n'.repeat(16),
        progress: "WAITING",
      });
      const args = { model, refs, commitments: [], sources: [], items: [item] };
      const legacy = createSummaryPlan(args);
      const plan = createSummaryPlan({ ...args, ordinary: true });
      assert.equal(legacy.item_scopes, undefined);
      assert.equal(plan.prior_bytes, legacy.prior_bytes);
      assert.ok(plan.prior_input_bytes > legacy.prior_input_bytes);
      assert.equal(plan.max_candidate_bytes, legacy.max_candidate_bytes);
      const plain = {
        ...args,
        items: [
          itemCandidate({ item_id: id(), summary: "Note", source_refs: refs }),
        ],
      };
      const a = createSummaryPlan(plain);
      const b = createSummaryPlan({ ...plain, ordinary: true });
      assert.equal(legacy.addition_feedback_hash, undefined);
      assert.equal(a.addition_feedback_hash, undefined);
      assert.match(plan.addition_feedback_hash!, /^[0-9a-f]{64}$/);
      assert.deepEqual(b, {
        ...a,
        created_at: b.created_at,
        addition_feedback_hash: plan.addition_feedback_hash,
      });
      assert.throws(
        () =>
          createSummaryPlan({
            ...args,
            ordinary: true,
            items: [{ ...item, residual_scope: '"'.repeat(4000) }],
          }),
        /SUMMARY_FIXED_INPUT_CAPACITY_BLOCKED/,
      );

      // Compare persisted plans given the same stripped presentation.
      const prior = itemCandidate({
        item_id: item.item_id,
        summary: "Proof",
        source_refs: refs,
      });
      const run = (p: SummaryPlan) =>
        runSummary({
          ordinary: true,
          model,
          refs,
          commitments: [],
          plan: app.store.read<SummaryPlan>(app.store.put(p)),
          store: app.store,
          sessionID: app.host.sessionID,
          loopID: id(),
          stream: calls.stream,
          consciousnessRevision: 1,
          candidate: { items: [prior], completed: 0 },
          checkpoint: () => {},
        });
      await run(legacy);
      await run(plan);
      const seen = calls.calls.map(({ messages }) => {
        const message = (messages as AgentMessage[]).at(-1)!;
        assert.equal(message.role, "user");
        return JSON.parse(contentText(message.content)).previous_items[0];
      });
      assert.deepEqual(seen, [prior, { ...prior, ...scope(item) }]);
      await assert.rejects(
        run({
          ...plan,
          prior_input_bytes: Buffer.byteLength(JSON.stringify(prior)) + 64,
        }),
        /SUMMARY_PRIOR_INPUT_BOUND_EXCEEDED/,
      );
      assert.equal(calls.calls.length, 2);
    },
    { model },
  );
});
