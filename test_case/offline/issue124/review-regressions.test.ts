import { summaryAuthorities } from "../../../src/pi_secretary/src/summary-authority.ts";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  replyStream,
} from "../../../src/pi_secretary/src/model.ts";
import {
  createSummaryPlan,
  runSummary,
} from "../../../src/pi_secretary/src/summary.ts";
import {
  mergeMemoryCandidate,
  memoryItems,
  selectMemoryProjection,
  queryMemoryState,
  MEMORY_LIMITS,
} from "../../../src/pi_secretary/src/memory-state.ts";
import { reconcileCommitments } from "../../../src/pi_secretary/src/memory.ts";
import { base, id, revise } from "../../../src/pi_secretary/src/store.ts";
import type {
  WorkItem,
  Consciousness,
  ObjectRef,
  CompactionJob,
} from "../../../src/pi_secretary/src/contracts.ts";
let sourceRef: ObjectRef;
const item = (summary: string, extra: Partial<WorkItem> = {}): WorkItem => ({
  item_id: id(),
  summary,
  tier: "ACTIVE",
  constraints: [],
  goals: [],
  decisions: [],
  open_questions: [],
  unfulfilled_commitments: [],
  task_refs: [],
  source_refs: [sourceRef],
  last_activity_at: null,
  pending_owner: null,
  ...extra,
});
async function fixture(run: (app: App) => Promise<void> | void) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "issue124-review-"));
  const app = await App.open(root);
  sourceRef = app.store.put("synthetic source", "text/plain");
  try {
    await run(app);
  } finally {
    await app.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}
test("explicit sourced constraint retraction replaces old value; omission retains unrelated constraints", async () =>
  fixture(async (app) => {
    const old = item("Budget", { constraints: ["budget <= 300", "no debt"] });
    app.store.commit([
      revise(app.store.all<Consciousness>("Consciousness")[0], {
        items: [old],
      }),
    ]);
    const cs = app.store.all<Consciousness>("Consciousness")[0];
    const text = "Replace budget <= 300 with budget <= 450, keeping no debt.";
    app.host.accept(text);
    const sourceID = app.store.events("input.accepted").at(-1)!.event_id;
    const source = app.store.put(text, "text/plain");
    const model = { ...fixtureModel, contextWindow: 120000, maxTokens: 8192 };
    const plan = createSummaryPlan({
      model,
      refs: [source],
      items: [old],
      commitments: [],
      sources: [{ id: sourceID, text }],
      authorities: summaryAuthorities(app.store, [old], [sourceID]),
    });
    const candidate = await runSummary({
      store: app.store,
      model,
      stream: (m) =>
        replyStream(
          [
            {
              type: "text",
              text: JSON.stringify({
                items: [{ ...old, constraints: ["budget <= 450"] }],
                constraint_additions: [
                  {
                    item_id: old.item_id,
                    constraint: "budget <= 450",
                    source_quote: text,
                  },
                ],
                constraint_retractions: [
                  {
                    item_id: old.item_id,
                    constraint: "budget <= 300",
                    source_quote: text,
                  },
                ],
              }),
            },
          ],
          m,
        ),
      sessionID: cs.session_id,
      loopID: id(),
      consciousnessRevision: cs.revision,
      refs: [source],
      plan,
      commitments: [],
      candidate: { items: [old], completed: 0 },
      checkpoint: () => {},
    });
    const merged = mergeMemoryCandidate(
      app.store,
      cs,
      cs,
      candidate.items,
      [],
      {
        sourceEnd: 1,
        retractions: candidate.constraint_retractions,
        additions: candidate.constraint_additions,
      },
    );
    assert.deepEqual(merged.patch.items[0].constraints, [
      "no debt",
      "budget <= 450",
    ]);
    const omitted = mergeMemoryCandidate(
      app.store,
      cs,
      cs,
      [{ ...old, constraints: [] }],
      [],
    );
    assert.deepEqual(omitted.patch.items[0].constraints, old.constraints);
  }));
test("unrelated terminal targets do not suppress a new summary topic or extracted promise", async () =>
  fixture((app) => {
    const closed = item("Finished topic", {
      state: "COMPLETED",
      last_source_sequence: 2,
      source_event_ids: [id()],
    });
    const commitment = {
      id: id(),
      text: "old promise",
      state: "CANCELLED" as const,
      source_refs: [sourceRef],
      task_refs: [],
      resolution_event_ids: [],
    };
    app.store.commit([
      revise(app.store.all<Consciousness>("Consciousness")[0], {
        items: [closed],
        commitments: [commitment],
      }),
    ]);
    const cs = app.store.all<Consciousness>("Consciousness")[0],
      fresh = item("New topic");
    const merged = mergeMemoryCandidate(
      app.store,
      cs,
      cs,
      [fresh],
      [commitment],
      { sourceEnd: 10, sourceIDs: [id()] },
    );
    assert.deepEqual(merged.unresolved, []);
    assert(merged.patch.items.some((i) => i.item_id === fresh.item_id));
    const evidence = app.store.put(
      JSON.stringify([
        { role: "user", content: "I will deliver the new report" },
      ]),
    );
    const commitments = reconcileCommitments(
      app.store,
      cs,
      [
        item("new", {
          unfulfilled_commitments: ["I will deliver the new report"],
        }),
      ],
      evidence,
    );
    assert(
      commitments.some(
        (c) => c.text === "I will deliver the new report" && c.state === "OPEN",
      ),
    );
    assert.equal(
      commitments.find((c) => c.id === commitment.id)?.state,
      "CANCELLED",
    );
  }));
test("newest active summary topic is selected beyond twelve topics; omitted background is retained as MINIMAL", async () =>
  fixture((app) => {
    const older = Array.from({ length: 13 }, (_, n) =>
      item(`Old ${n}`, {
        item_id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
        last_source_sequence: n + 1,
      }),
    );
    app.store.commit([
      revise(app.store.all<Consciousness>("Consciousness")[0], {
        items: older,
      }),
    ]);
    const cs = app.store.all<Consciousness>("Consciousness")[0],
      fresh = item("Current", {
        item_id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      });
    const merged = mergeMemoryCandidate(app.store, cs, cs, [fresh], [], {
      sourceEnd: 100,
      sourceIDs: [id()],
    });
    assert.equal(merged.patch.items[0].item_id, fresh.item_id);
    app.store.commit([...merged.records, revise(cs, merged.patch)]);
    const all = memoryItems(
      app.store,
      app.store.all<Consciousness>("Consciousness")[0],
    );
    assert.equal(all.length, 14);
    assert(
      all
        .filter((i) => i.item_id !== fresh.item_id)
        .every((i) => i.tier === "MINIMAL"),
    );
    assert.equal(
      all.find((i) => i.item_id === fresh.item_id)?.last_source_sequence,
      100,
    );
    assert.equal(
      all.find((i) => i.item_id === fresh.item_id)?.last_activity_at,
      null,
    );
    const sameTier = older.map((i) => ({ ...i, tier: "ACTIVE" as const }));
    assert.equal(
      selectMemoryProjection(
        [...sameTier, { ...fresh, last_source_sequence: 100 }],
        [],
      ).items[0].item_id,
      fresh.item_id,
    );
  }));
test("full authority defers new summary admission without blocking maintenance or deleting authority", async () =>
  fixture((app) => {
    const full = Array.from({ length: MEMORY_LIMITS.targets }, (_, n) =>
      item(`old ${n}`),
    );
    app.store.commit([
      revise(app.store.all<Consciousness>("Consciousness")[0], {
        items: full.slice(0, 12),
        legacy_items_ref: app.store.put(full),
      }),
    ]);
    const cs = app.store.all<Consciousness>("Consciousness")[0],
      fresh = item("new beyond capacity");
    const merged = mergeMemoryCandidate(app.store, cs, cs, [fresh], [], {
      sourceEnd: 50,
    });
    assert.deepEqual(merged.unresolved, [fresh.item_id]);
    const job: CompactionJob = {
      ...base(),
      schema_version: 1,
      record_type: "CompactionJob",
      state: "COMMITTED",
      session_id: cs.session_id,
      base_revision: cs.revision,
      source_event_ids: [],
      source_refs: [sourceRef],
      covered_event_ids: [],
      validation_errors: [],
      candidate_ref: app.store.put({
        unresolved_item_ids: merged.unresolved,
        proposed_items: [fresh],
      }),
    };
    app.store.commit([job]);
    const sequence = app.store.sequence;
    const pending = queryMemoryState(app.store, cs.session_id, {
      view: "proposals",
    });
    assert.equal(pending.total, 1);
    assert.equal(
      (pending.results[0] as { proposal_id: string }).proposal_id,
      fresh.item_id,
    );
    assert.equal(app.store.sequence, sequence);
    app.store.commit([...merged.records, revise(cs, merged.patch)]);
    assert.equal(
      memoryItems(app.store, app.store.all<Consciousness>("Consciousness")[0])
        .length,
      MEMORY_LIMITS.targets,
    );
  }));

test("reworded constraints remain bounded and replayed candidates cannot permanently fail maintenance", async () =>
  fixture((app) => {
    const original = item("Standing rules", {
      constraints: Array.from(
        { length: 9 },
        (_, n) => `Rule ${n}: require confirmation`,
      ),
    });
    app.store.commit([
      revise(app.store.all<Consciousness>("Consciousness")[0], {
        items: [original],
      }),
    ]);
    for (let round = 0; round < 4; round++) {
      const cs = app.store.all<Consciousness>("Consciousness")[0];
      const proposed = {
        ...cs.items[0],
        constraints: original.constraints.map(
          (_, n) => `Rephrased ${round}/${n}: confirmation required`,
        ),
      };
      // Exercise the exact same completed checkpoint twice before committing:
      // a retry of a pre-fix failed merge can now advance without another model call.
      const attempt = () =>
        mergeMemoryCandidate(app.store, cs, cs, [proposed], [], {
          sourceEnd: round + 1,
        });
      const first = attempt(),
        replay = attempt();
      assert.deepEqual(replay.patch.items, first.patch.items);
      assert.deepEqual(first.patch.items[0].constraints, original.constraints);
      assert.deepEqual(first.unresolved, [original.item_id]);
      app.store.commit([...first.records, revise(cs, first.patch)]);
    }
  }));

test("source-quoted new constraint is admitted without retracting an unrelated rule", async () =>
  fixture(async (app) => {
    const old = item("Receipts", { constraints: ["no debt"] });
    app.store.commit([
      revise(app.store.all<Consciousness>("Consciousness")[0], {
        items: [old],
      }),
    ]);
    const cs = app.store.all<Consciousness>("Consciousness")[0];
    const text = "From now on require receipts, while retaining no debt.";
    app.host.accept(text);
    const sourceID = app.store.events("input.accepted").at(-1)!.event_id;
    const ref = app.store.put(text, "text/plain");
    const model = { ...fixtureModel, contextWindow: 120000, maxTokens: 8192 };
    const plan = createSummaryPlan({
      model,
      refs: [ref],
      items: [old],
      commitments: [],
      sources: [{ id: sourceID, text }],
      authorities: summaryAuthorities(app.store, [old], [sourceID]),
    });
    const candidate = await runSummary({
      store: app.store,
      model,
      stream: (m) =>
        replyStream(
          [
            {
              type: "text",
              text: JSON.stringify({
                items: [{ ...old, constraints: ["require receipts"] }],
                constraint_additions: [
                  {
                    item_id: old.item_id,
                    constraint: "require receipts",
                    source_quote: text,
                  },
                ],
              }),
            },
          ],
          m,
        ),
      sessionID: cs.session_id,
      loopID: id(),
      consciousnessRevision: cs.revision,
      refs: [ref],
      plan,
      commitments: [],
      candidate: { items: [old], completed: 0 },
      checkpoint: () => {},
    });
    const merged = mergeMemoryCandidate(
      app.store,
      cs,
      cs,
      candidate.items,
      [],
      { additions: candidate.constraint_additions },
    );
    assert.deepEqual(merged.patch.items[0].constraints, [
      "no debt",
      "require receipts",
    ]);
    assert.deepEqual(merged.unresolved, []);
  }));
