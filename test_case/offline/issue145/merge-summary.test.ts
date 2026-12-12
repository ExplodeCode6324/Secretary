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
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  createSummaryPlan,
  runSummary,
  type SummaryPlan,
} from "../../../src/pi_secretary/src/summary.ts";
import { summaryAuthorities } from "../../../src/pi_secretary/src/summary-authority.ts";
import {
  countStream,
  itemCandidate,
  memory,
  summaryReply,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";
import { input } from "./helpers/wp4.ts";

process.env.SECRETARY_MEMORY_UPDATE_TURNS = "1000";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";
const model = { ...fixtureModel, contextWindow: 200000, maxTokens: 8192 };
const targetID = id();
const rule = "signed copies";
const oldText = "Cancel the signed copies requirement.";
const latest = "Only the annex. Wait for notice.";
const present = (summary: string, open_questions: string[] = []) => ({
  item_id: targetID,
  summary,
  open_questions,
  tier: "ACTIVE",
  goals: [],
  decisions: [],
  constraints: [],
  unfulfilled_commitments: [],
  task_refs: [],
  pending_owner: null,
});

for (const variant of ["unrelated", "linked", "retract"] as const)
  test(
    "ordinary compaction retains the current scope against older Log evidence: " +
      variant,
    async () => {
      let stage = false,
        historical = "",
        checked = 0;
      const calls = countStream({
        main: () => textReply("Recorded."),
        summary: ({ messages }) => {
          if (!stage)
            return summaryReply([
              { ...present("History"), item_id: undefined },
            ]);
          const msg = (messages as AgentMessage[]).at(-1)!;
          assert.equal(msg.role, "user");
          const p = JSON.parse(contentText(msg.content));
          const supplement = p.source_chunk === "[]";
          if (supplement) {
            const a = p.source_authority.find(
              (a: { id: string }) => a.id === historical,
            );
            assert.equal(
              a.item_ids.includes(targetID),
              variant !== "unrelated",
            );
            checked++;
          }
          const proposal = supplement
            ? {
                ...present("Withdrawn."),
                tier: "MINIMAL",
                semantic_at: "2000-01-01T00:00:00.000Z",
              }
            : present(latest);
          return textReply(
            JSON.stringify({
              items: [proposal],
              ...(supplement && variant === "retract"
                ? {
                    constraint_retractions: [
                      {
                        item_id: targetID,
                        constraint: rule,
                        source_quote: oldText,
                        source_ref: historical,
                      },
                    ],
                  }
                : {}),
            }),
          );
        },
      });
      await withApp(
        "issue145-scope-",
        calls.stream,
        async ({ app }) => {
          historical = await input(app, oldText);
          await app.host.compact();
          const active = await input(app, latest);
          const e = app.store.eventById(active)!;
          const target = itemCandidate({
            item_id: targetID,
            summary: "Initial",
            constraints: [rule],
            state: "OPEN",
            revision: 1,
            source_refs: [e.payload],
            obligation_scope: "Review",
            progress: "WAITING",
            residual_scope: latest,
            last_activity_at: e.occurred_at,
            semantic_at: e.occurred_at,
            last_source_sequence: e.sequence,
            source_event_ids:
              variant === "unrelated" ? [active] : [historical, active],
          });
          const items = [target];
          if (variant === "unrelated")
            items.push(
              itemCandidate({
                item_id: id(),
                summary: "Packing",
                source_refs: [app.store.eventById(historical)!.payload],
                source_event_ids: [historical],
              }),
            );
          app.store.commit([revise(memory(app), { items })]);
          stage = true;
          await app.host.compact();
          const job = app.store.all<CompactionJob>("CompactionJob").at(-1)!;
          assert.equal(checked, 1, job.validation_errors.join(" "));
          const after = memory(app).items.find((i) => i.item_id === targetID)!;
          if (variant === "retract") {
            assert.equal(job.state, "FAILED");
            assert.match(
              job.validation_errors.at(-1)!,
              /SUMMARY_INVALID_CONSTRAINT_RETRACTION/,
            );
            assert.deepEqual(after, target);
            return;
          }
          assert.equal(job.state, "COMMITTED", job.validation_errors.join(" "));
          assert.equal(after.summary, latest);
          assert.deepEqual(after.open_questions, []);
          for (const k of [
            "constraints",
            "state",
            "residual_scope",
            "progress",
            "semantic_at",
            "last_activity_at",
            "source_event_ids",
          ] as const)
            assert.deepEqual(after[k], target[k]);
        },
        { model },
      );
    },
  );

test("a settled scoped item survives omission and unsupported reconfirmation, but accepts current evidence", async () => {
  const calls = countStream();
  await withApp(
    "issue145-open-",
    calls.stream,
    async ({ app }) => {
      const current = await input(app, latest);
      const e = app.store.eventById(current)!;
      const refs = [e.payload];
      const target = itemCandidate({
        item_id: targetID,
        summary: "Both editions",
        source_event_ids: [current],
        state: "OPEN",
        revision: 2,
        obligation_scope: "Proof",
        progress: "NONE",
        residual_scope: "",
        last_activity_at: e.occurred_at,
        semantic_at: e.occurred_at,
        source_refs: refs,
      });
      const other = itemCandidate({
        item_id: id(),
        summary: "Other",
        source_refs: refs,
      });
      const items = [target, other];
      const next = await input(app, "Which ink?");
      const plan = createSummaryPlan({
        model,
        ordinary: true,
        refs,
        items,
        commitments: [],
        sources: [
          { id: current, text: latest },
          { id: next, text: "Which ink?" },
        ],
        authorities: summaryAuthorities(app.store, items, [current, next]),
      });
      const [first, last] = JSON.parse(plan.chunks[0]);
      plan.chunks = [
        JSON.stringify([first]),
        JSON.stringify([{ source_id: id(), fragment: "Tool diagnostics" }]),
        JSON.stringify([last]),
      ];
      const run = (p: SummaryPlan, replies: unknown[][]) => {
        const requests: WorkItem[][] = [];
        const stream = countStream({
          summary: ({ messages }, n) => {
            const msg = (messages as AgentMessage[]).at(-1)!;
            assert.equal(msg.role, "user");
            requests.push(JSON.parse(contentText(msg.content)).previous_items);
            return summaryReply(replies[n - 1]);
          },
        }).stream;
        const done = runSummary({
          ordinary: true,
          store: app.store,
          sessionID: app.host.sessionID,
          loopID: id(),
          model,
          refs,
          stream,
          plan: app.store.read<SummaryPlan>(app.store.put(p)),
          commitments: [],
          candidate: { items, completed: 0 },
          checkpoint: () => {},
          consciousnessRevision: 1,
        });
        return { requests, done };
      };
      const wrong = present("Scope disputed", ["Confirm again?"]);
      const correct = present(latest);
      const replay = run(plan, [
        [correct, other],
        [wrong, other],
        [wrong, other],
      ]);
      const result = await replay.done;
      assert.equal(replay.requests[2][0].summary, latest);
      assert.equal(result.items[0].summary, latest);
      assert.deepEqual(result.items[0].open_questions, []);
      // A frozen pre-guard plan still interprets its saved replies as before.
      const { item_evidence: _evidence, ...legacy } = plan;
      const prior = await run(legacy, [
        [correct, other],
        [wrong, other],
        [wrong, other],
      ]).done;
      assert.equal(prior.items[0].summary, wrong.summary);
      const linked = await run({ ...plan, chunks: plan.chunks.slice(0, 1) }, [
        [present("Revised", ["When should it start?"])],
      ]).done;
      assert.deepEqual(linked.items[0].open_questions, [
        "When should it start?",
      ]);
      const omitted = run(plan, [
        [correct, other],
        [other],
        [present("Current", ["Which ink?"])],
      ]);
      const updated = await omitted.done;
      assert.equal(
        omitted.requests[2].find((i) => i.item_id === targetID)?.summary,
        latest,
      );
      assert.deepEqual(updated.items[0].open_questions, ["Which ink?"]);
      const bytes = run(
        { ...plan, prior_bytes: Buffer.byteLength(JSON.stringify(items)) },
        [[{ ...present("z".repeat(1200)), item_id: other.item_id }]],
      );
      await assert.rejects(bytes.done, /SUMMARY_PRIOR_BOUND_EXCEEDED/);
      assert.equal(bytes.requests.length, 1);
      const overflow = run(plan, [
        [
          ...Array.from({ length: 12 }, () => ({
            ...present("x"),
            item_id: undefined,
          })),
        ],
      ]);
      await assert.rejects(overflow.done, /MEMORY_ITEM_LIMIT/);
      assert.equal(overflow.requests.length, 1);
    },
    { model },
  );
});
