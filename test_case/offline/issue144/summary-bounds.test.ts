import test from "node:test";
import assert from "node:assert/strict";
import {
  fixtureModel,
  replyStream,
} from "../../../src/pi_secretary/src/model.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import type { WorkItem } from "../../../src/pi_secretary/src/contracts.ts";
import {
  createSummaryPlan,
  runSummary,
  type SummaryCandidate,
} from "../../../src/pi_secretary/src/summary.ts";
import {
  countStream,
  withApp,
} from "../issue147/helpers/regression-harness.ts";

const model = { ...fixtureModel, contextWindow: 200_000, maxTokens: 8192 };
const item = (constraints: string[]): WorkItem => ({
  item_id: id(),
  revision: 1,
  state: "OPEN",
  tier: "ACTIVE",
  summary: "Retained topic",
  goals: [],
  constraints,
  decisions: [],
  open_questions: [],
  unfulfilled_commitments: [],
  task_refs: [],
  pending_owner: "MAIN",
  source_refs: [],
  last_activity_at: null,
});

// The raw response must be bounded before either host deduplication/retention
// or new-topic authority filtering can change its lists.
for (const mode of ["existing-duplicates", "new-topic", "long-value"] as const)
  test(`summary rejects invalid raw constraints before host enrichment (${mode})`, async () => {
    await withApp(
      "issue144-raw-bounds-",
      countStream().stream,
      async ({ app }) => {
        const refs = [app.store.put("retained source")];
        const old = { ...item(["rule"]), source_refs: refs };
        const plan = createSummaryPlan({
          model,
          refs,
          items: [old],
          commitments: [],
          sources: [{ id: id(), text: "Background only" }],
        });
        const { item_id: _id, ...semantic } = old;
        let checkpoint: SummaryCandidate = { items: [old], completed: 0 };
        await assert.rejects(
          runSummary({
            store: app.store,
            model,
            stream: (m) =>
              replyStream(
                [
                  {
                    type: "text",
                    text: JSON.stringify({
                      items: [
                        {
                          ...semantic,
                          ...(mode === "new-topic"
                            ? {}
                            : { item_id: old.item_id }),
                          constraints:
                            mode === "long-value"
                              ? ["x".repeat(1201)]
                              : Array(17).fill("rule"),
                        },
                      ],
                    }),
                  },
                ],
                m,
              ),
            sessionID: app.host.sessionID,
            loopID: id(),
            consciousnessRevision: 1,
            refs,
            plan,
            commitments: [],
            candidate: checkpoint,
            checkpoint: (c) => {
              checkpoint = structuredClone(c);
            },
          }),
          /MEMORY_FIELD_LIMIT/,
        );
        assert.equal(checkpoint.completed, 0);
        assert.deepEqual(
          checkpoint.items,
          [old],
          "failed response never replaces retained state",
        );
      },
      { model },
    );
  });

test("legacy constraint retention still respects the frozen enriched-byte bound", async () => {
  await withApp(
    "issue144-enriched-bound-",
    countStream().stream,
    async ({ app }) => {
      const refs = [app.store.put("legacy source")];
      const old = {
        ...item(
          Array.from({ length: 20 }, (_, n) => `${n}-${"x".repeat(1000)}`),
        ),
        source_refs: refs,
      };
      const plan = createSummaryPlan({
        model,
        refs,
        items: [old],
        commitments: [],
        sources: [{ id: id(), text: "A proposed addition" }],
      });
      assert.equal(plan.prior_bytes, Buffer.byteLength(JSON.stringify([old])));
      let checkpoint: SummaryCandidate = { items: [old], completed: 0 };
      await assert.rejects(
        runSummary({
          store: app.store,
          model,
          stream: (m) =>
            replyStream(
              [
                {
                  type: "text",
                  text: JSON.stringify({
                    items: [{ ...old, constraints: ["new proposal"] }],
                  }),
                },
              ],
              m,
            ),
          sessionID: app.host.sessionID,
          loopID: id(),
          consciousnessRevision: 1,
          refs,
          plan,
          commitments: [],
          candidate: checkpoint,
          checkpoint: (c) => {
            checkpoint = structuredClone(c);
          },
        }),
        /SUMMARY_PRIOR_BOUND_EXCEEDED/,
      );
      assert.equal(checkpoint.completed, 0);
      assert.deepEqual(
        checkpoint.items,
        [old],
        "capacity failure cannot truncate retained constraints",
      );
    },
    { model },
  );
});
