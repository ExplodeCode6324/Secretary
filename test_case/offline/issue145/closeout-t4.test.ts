import assert from "node:assert/strict";
import test from "node:test";
import { contentText } from "@earendil-works/pi-ai";
import type {
  CompactionJob,
  Input,
  WorkItem,
  WorldAssertion,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  ORDINARY_SUMMARY_SYSTEM,
  withOrdinaryOutputContract,
  createSummaryPlan,
  type SummaryCandidate,
} from "../../../src/pi_secretary/src/summary.ts";
import type { SummaryAuthority } from "../../../src/pi_secretary/src/summary-authority.ts";
import {
  proofSources,
  proposalsForCycle,
} from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import {
  countStream,
  cycles,
  memory,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";
import { input } from "./helpers/wp4.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";

const rule = "Use blue paper for the brochure";
const topic = "Check the brochure before printing";
const inventory = "Retain inventory receipts";
const pending = "Confirm the number of copies";

test("ordinary raw and World plans specify the same output contract", () => {
  const calls = countStream();
  return withApp("issue145-raw-", calls.stream, async ({ app }) => {
    await input(app, topic);
    await app.host.compact();
    const summaries = calls.calls.filter((call) => call.role === "summary");
    assert.ok(summaries.length);
    const plan = createSummaryPlan({
      model: fixtureModel,
      refs: [],
      items: [],
      commitments: [],
      sources: [],
    });
    const raw = withOrdinaryOutputContract(plan);
    const world = withOrdinaryOutputContract({
      ...plan,
      system: ORDINARY_SUMMARY_SYSTEM,
    });
    for (const call of summaries) assert.equal(call.system, raw.system);
    assert.equal(
      world.system_hash,
      "db44548a60a26d81752fc99e33b7c5175a9733221715d2119a9c78f8e8dc624e",
    );
    assert.ok(world.system.startsWith(raw.system));
    assert.doesNotMatch(raw.system, /read-only background/);
  });
});

for (const mode of [
  "linked",
  "unlinked",
  "unresolved raw",
  "forged quote",
  "mixed",
] as const) {
  test("ordinary World addition with " + mode + " evidence", () => {
    const calls = countStream();
    return withApp(
      "issue145-t4-",
      calls.stream,
      async (f) => {
        const { app } = f;
        const { store, host } = app;
        let worldReads = 0;
        const linked = mode === "linked";
        calls.script.main = (_, n) => {
          if (n !== 1 && n !== 3) return textReply("Recorded.");
          const scope = n === 1 ? topic : inventory;
          const claimed = store
            .all<Input>("Input")
            .find((i) => i.state === "CLAIMED")!;
          return [
            {
              type: "toolCall",
              id: id(),
              name: "memory_update",
              arguments: {
                target_kind: "item",
                change: "create",
                target_revision: 0,
                source_event_ids: store.inputAcceptedEventIDs(claimed.id),
                source_quote: store.bytes(claimed.payload).toString(),
                interpretation: "Register the item.",
                obligation_scope: scope,
                text: scope,
              },
            },
          ];
        };
        calls.script.summary = ({ messages, system }) => {
          assert.match(system, /read-only background/);
          assert.match(system, /Operations only at root/);
          const message = (messages as AgentMessage[]).at(-1)!;
          assert.equal(message.role, "user");
          const body = JSON.parse(contentText(message.content));
          const previous: WorkItem[] = body.previous_items;
          const world: SummaryAuthority | undefined =
            body.source_authority.find(
              (a: SummaryAuthority) => a.kind === "MASTER_WORLD",
            );
          const target = previous.find((i) => i.summary === topic)!;
          const other = previous.find((i) => i.summary === inventory)!;
          if (!world) {
            const items = previous.map((i) => ({ ...i }));
            if (mode === "unresolved raw" && body.source_chunk !== "[]")
              items.find((i) => i.item_id === target.item_id)!.constraints = [
                pending,
              ];
            return textReply(JSON.stringify({ items }));
          }
          worldReads++;
          assert.deepEqual(world.item_ids, linked ? [target.item_id] : []);
          assert.equal(body.source_chunk, "[]");
          assert.equal(JSON.parse(body.supplemental_context)[0].fragment, rule);
          return textReply(
            JSON.stringify({
              items: [
                {
                  ...target,
                  summary: rule,
                  decisions: [rule],
                  constraints: [rule, ...(mode === "mixed" ? [pending] : [])],
                },
                { ...other, summary: "Inventory logged" },
              ],
              constraint_additions: [
                {
                  item_id: target.item_id,
                  constraint: rule,
                  source_ref: world.id,
                  source_quote: mode === "forged quote" ? rule + "!" : rule,
                },
              ],
            }),
          );
        };
        const original = await input(app, linked ? topic + ". " + rule : topic);
        const item = memory(app).items[0];
        assert.equal(item.summary, topic);
        const scope = {
          session_id: host.sessionID,
          task_id: null,
          execution_id: null,
        };
        const note = {
          intent: "ASSERT" as const,
          subject: "role:master",
          predicate: "entity.note",
          value: rule,
        };
        const receipt = linked
          ? app.world!.propose(
              {
                version: 1,
                batch_id: id(),
                changes: [
                  {
                    ...note,
                    claim_kind: "DIRECT_STATEMENT",
                    source_event_ids: [original],
                  },
                ],
              },
              scope,
            )
          : app.world!.ownerChange(
              { version: 1, batch_id: id(), changes: [note] },
              scope,
            );
        assert.equal(receipt.status, "COMMITTED");
        const fact = store.all<WorldAssertion>("WorldAssertion")[0];
        // Select the role by delta alone. Without the typed shared event,
        // the World assertion and the item have no common lineage.
        await input(app, "Master acknowledged the inventory. " + inventory);
        await host.compact();
        const job = store.all<CompactionJob>("CompactionJob")[0];
        const [cycle] = cycles(app);
        assert.equal(worldReads, 1, job.validation_errors.join(" "));
        assert.equal(job.attempt, 1);
        if (mode === "forged quote" || mode === "mixed") {
          assert.equal(job.state, "FAILED");
          assert.match(
            job.validation_errors[0],
            /SUMMARY_INVALID_CONSTRAINT_ADDITION/,
          );
          assert.equal(cycle.proof_ref, null);
          return;
        }
        assert.equal(job.state, "COMMITTED", job.validation_errors.join(" "));
        const candidate = store.read<SummaryCandidate>(
          job.final_candidate_ref!,
        );
        const updated = memory(app).items.find(
          (i) => i.item_id === item.item_id,
        )!;
        assert.ok(
          memory(app).items.some((i) => i.summary === "Inventory logged"),
        );
        assert.equal(updated.summary, linked ? rule : topic);
        assert.deepEqual(updated.constraints, linked ? [rule] : []);
        assert.deepEqual(updated.decisions, linked ? [rule] : []);
        assert.deepEqual(
          store.get<WorldAssertion>("WorldAssertion", fact.id),
          fact,
        );
        if (linked) {
          assert.equal(
            candidate.constraint_additions?.[0].authority?.id,
            fact.id,
          );
          assert.equal(candidate.rejected_world_additions, undefined);
        } else {
          assert.deepEqual(candidate.constraint_additions, []);
          assert.equal(candidate.rejected_world_additions?.length, 1);
          const rejection = candidate.rejected_world_additions![0];
          assert.equal(rejection.item_id, item.item_id);
          assert.equal(rejection.source_ref, fact.id);
          assert.equal(rejection.reason, "NO_ITEM_SCOPE");
        }
        if (mode === "unresolved raw") {
          assert.equal(cycle.reason, "PROPOSAL_DISPOSITION_REQUIRED");
          assert.equal(cycle.proof_ref, null);
          assert.deepEqual(
            proposalsForCycle(store, cycle)[0].item?.constraints,
            [pending],
          );
          return;
        }
        assert.equal(cycle.state, "COMPLETE");
        assert.deepEqual(
          proofSources(
            store,
            cycle.proof_ref!,
            host.sessionID,
            store.sequence,
          ).map((s) => s.id),
          job.source_event_ids,
        );
        const reopened = await f.restart();
        assert.deepEqual(cycles(reopened)[0], cycle);
        assert.deepEqual(
          memory(reopened).items.find((i) => i.item_id === item.item_id),
          updated,
        );
      },
      // Keep both tool transactions in the same raw batch. The P12 replay
      // tests request pressure independently at the original 65,536 window.
      { model: { ...fixtureModel, contextWindow: 120000 } },
    );
  });
}
