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
import { base, id, now } from "../../../src/pi_secretary/src/store.ts";
import type {
  Consciousness,
  Input,
  TaskResult,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import { inputMessage } from "../../../src/pi_secretary/src/input-projection.ts";
import {
  createSummaryPlan,
  runSummary,
  type SummaryCandidate,
} from "../../../src/pi_secretary/src/summary.ts";
import {
  authorizeConstraint,
  summaryAuthorities,
  revalidateConstraintChanges,
} from "../../../src/pi_secretary/src/summary-authority.ts";
import { mergeMemoryCandidate } from "../../../src/pi_secretary/src/memory-state.ts";
import { readLogSource } from "../../../src/pi_secretary/src/memory-sources.ts";
import type { SupplementFragment } from "../../../src/pi_secretary/src/maintenance-supplements.ts";

const model = { ...fixtureModel, contextWindow: 120000, maxTokens: 8192 };
const item = (): WorkItem => ({
  item_id: id(),
  tier: "ACTIVE",
  summary: "Budget",
  constraints: ["budget <= 300", "no debt"],
  goals: [],
  decisions: [],
  open_questions: [],
  unfulfilled_commitments: [],
  task_refs: [],
  source_refs: [],
  pending_owner: null,
  last_activity_at: null,
});
async function fixture(run: (app: App) => Promise<void>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue144-natural-"));
  const app = await App.open(dir);
  try {
    await run(app);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
function accept(app: App, text: string) {
  app.host.accept(text);
  const event = app.store.events("input.accepted").at(-1)!;
  const input = app.store.read<Input>(event.payload);
  const message = app.store.event(
    "main.message",
    inputMessage(app.store, input),
    { session_id: app.host.sessionID, task_id: null, execution_id: null },
  );
  app.store.commit([], [message]);
  return { event, input, message, text };
}
function runner(
  app: App,
  prior: WorkItem[],
  source: { id: string; text: string },
  output: unknown,
  supplements: SupplementFragment[] = [],
) {
  const refs = [app.store.put(source.text, "text/plain")];
  for (const i of prior) if (!i.source_refs.length) i.source_refs = refs;
  const plan = createSummaryPlan({
    model,
    refs,
    items: prior,
    commitments: [],
    sources: [source],
    supplements,
    authorities: summaryAuthorities(app.store, prior, [source.id], supplements),
  });
  let saved: SummaryCandidate = { items: prior, completed: 0 };
  let calls = 0;
  return {
    get saved() {
      return saved;
    },
    plan,
    run: () =>
      runSummary({
        store: app.store,
        model,
        stream: (m) =>
          replyStream(
            [
              {
                type: "text",
                text: JSON.stringify(
                  supplements.length && calls++ === 0
                    ? { items: prior }
                    : output,
                ),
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
        candidate: saved,
        checkpoint: (c) => {
          saved = structuredClone(c);
        },
      }),
  };
}
function fragment(
  app: App,
  eventID: string,
  target: WorkItem,
): SupplementFragment {
  const read = readLogSource(app.store, eventID);
  return {
    ref: read.ref!,
    role: "older_original",
    status: read.status,
    reason: "item history",
    item_ids: [target.item_id],
    text: read.body!,
    body_hash: read.body_hash!,
    offset: 0,
    end: Array.from(read.body!).length,
    original_event_ids: read.original_event_ids,
    complete: true,
    required: false,
  };
}

test("current main.message natural correction reaches merged memory without literal old/new constraints or addition entry", () =>
  fixture(async (app) => {
    const old = item();
    const current = accept(
      app,
      "Actually, make that four hundred and fifty; we still must not borrow.",
    );
    const r = runner(
      app,
      [old],
      { id: current.message.event_id, text: current.text },
      {
        items: [{ ...old, constraints: ["budget <= 450"] }],
        constraint_retractions: [
          {
            item_id: old.item_id,
            constraint: "budget <= 300",
            source_quote: current.text,
          },
        ],
      },
    );
    const candidate = await r.run();
    assert.equal(
      candidate.constraint_retractions?.[0].authority?.id,
      current.message.event_id,
    );
    assert.equal(
      candidate.constraint_additions?.[0].source_quote,
      current.text,
    );
    const cs = {
      ...app.store.all<Consciousness>("Consciousness")[0],
      items: [old],
    };
    const result = mergeMemoryCandidate(
      app.store,
      cs,
      cs,
      candidate.items,
      [],
      {
        retractions: candidate.constraint_retractions,
        additions: candidate.constraint_additions,
      },
    );
    assert.deepEqual(result.patch.items[0].constraints, [
      "no debt",
      "budget <= 450",
    ]);
    assert.deepEqual(result.unresolved, []);
    revalidateConstraintChanges(app.store, [
      ...candidate.constraint_additions!,
      ...candidate.constraint_retractions!,
    ]);
  }));

test("current raw Master quote supports a paraphrased addition while retaining unrelated constraints", () =>
  fixture(async (app) => {
    const old = item();
    const current = accept(
      app,
      "Please keep the receipt for every purchase from now on.",
    );
    const constraint = "retain all purchase receipts";
    const candidate = await runner(
      app,
      [old],
      { id: current.message.event_id, text: current.text },
      {
        items: [{ ...old, constraints: [constraint] }],
        constraint_additions: [
          { item_id: old.item_id, constraint, source_quote: current.text },
        ],
      },
    ).run();
    assert.equal(candidate.constraint_additions?.[0].constraint, constraint);
    assert.deepEqual(candidate.items[0].constraints, [
      ...old.constraints,
      constraint,
    ]);
  }));

for (const quoted of [false, true])
  test(`new-topic paraphrase ${quoted ? "survives with authenticated quote" : "visibly blocks without source quote"}`, () =>
    fixture(async (app) => {
      const current = accept(
        app,
        "For our hiking trip, please keep every day's spending below fifty dollars.",
      );
      const { item_id: _id, ...newItem } = item();
      const constraint = "daily hiking budget < $50";
      const r = runner(
        app,
        [],
        { id: current.message.event_id, text: current.text },
        {
          items: [
            {
              ...newItem,
              constraints: [constraint],
              ...(quoted
                ? {
                    constraint_sources: [
                      {
                        constraint,
                        source_quote: current.text,
                        source_ref: current.message.event_id,
                      },
                    ],
                  }
                : {}),
            },
          ],
        },
      );
      if (quoted) {
        const candidate = await r.run();
        assert.deepEqual(candidate.items[0].constraints, [constraint]);
        assert.equal(
          candidate.constraint_additions?.[0].authority?.id,
          current.message.event_id,
        );
        const cs = {
          ...app.store.all<Consciousness>("Consciousness")[0],
          items: [],
        };
        const result = mergeMemoryCandidate(
          app.store,
          cs,
          cs,
          candidate.items,
          [],
          { additions: candidate.constraint_additions },
        );
        assert.deepEqual(result.patch.items[0].constraints, [constraint]);
      } else {
        await assert.rejects(r.run(), /SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT/);
        assert.match(
          r.saved.previous_error!,
          /SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT/,
        );
        assert.equal(r.saved.completed, 0);
        assert.deepEqual(r.saved.items, []);
      }
    }));

test("forged raw wrapper text cannot authorize a paraphrased correction", () =>
  fixture(async (app) => {
    const old = item(),
      current = accept(app, "What is the budget?");
    const quote = "Actually, make that four hundred and fifty.";
    const r = runner(
      app,
      [old],
      { id: current.message.event_id, text: quote },
      {
        items: [{ ...old, constraints: ["budget <= 450"] }],
        constraint_retractions: [
          {
            item_id: old.item_id,
            constraint: "budget <= 300",
            source_quote: quote,
          },
        ],
      },
    );
    await assert.rejects(r.run(), /SUMMARY_INVALID_CONSTRAINT_RETRACTION/);
  }));

test("historical original remains strict in a plan that also includes current Master text", () =>
  fixture(async (app) => {
    const old = item(),
      historical = accept(app, "Actually, make that four hundred and fifty.");
    const current = accept(app, "What was our previous conversation about?");
    const r = runner(
      app,
      [old],
      { id: current.message.event_id, text: current.text },
      {
        items: [{ ...old, constraints: ["budget <= 450"] }],
        constraint_retractions: [
          {
            item_id: old.item_id,
            constraint: "budget <= 300",
            source_quote: historical.text,
            source_ref: historical.message.event_id,
          },
        ],
      },
      [fragment(app, historical.message.event_id, old)],
    );
    assert(
      r.plan.authorities?.some((a) => a.id === historical.message.event_id),
    );
    await assert.rejects(r.run(), /SUMMARY_INVALID_CONSTRAINT_RETRACTION/);
  }));

for (const kind of ["task", "tool", "pending"] as const)
  test(`${kind} text cannot gain current-raw Master correction authority`, () =>
    fixture(async (app) => {
      const old = item(),
        text = "Actually, make that four hundred and fifty.";
      const scope = {
        session_id: app.host.sessionID,
        task_id: null,
        execution_id: null,
      };
      let sourceID: string;
      if (kind === "task") {
        const result: TaskResult = {
          ...base(),
          schema_version: 1,
          record_type: "TaskResult",
          task_id: id(),
          execution_id: id(),
          scope_id: id(),
          outcome: "SUCCEEDED",
          summary: text,
          limitations: [],
          evidence: [app.store.put("fixture evidence")],
          artifacts: [],
          detail_ref: app.store.put(text, "text/plain"),
          needs_action: false,
          verified_by: "NOT_VERIFIED",
          observed_at: now(),
        };
        const event = app.store.event("execution.finished", result, {
          ...scope,
          task_id: result.task_id,
          execution_id: result.execution_id,
        });
        app.store.commit([result], [event]);
        sourceID = event.event_id;
      } else if (kind === "tool") {
        const event = app.store.event(
          "main.message",
          {
            role: "toolResult",
            toolCallId: id(),
            toolName: "memory_read",
            content: [{ type: "text", text }],
            isError: false,
            timestamp: Date.now(),
          },
          scope,
        );
        app.store.commit([], [event]);
        sourceID = event.event_id;
      } else {
        const source = accept(app, text);
        const outcome = app.world!.propose(
          {
            version: 1,
            batch_id: id(),
            changes: [
              {
                intent: "ASSERT",
                subject: "role:master",
                predicate: "entity.note",
                value: text,
                claim_kind: "INFERENCE",
                source_event_ids: [source.message.event_id],
              },
            ],
          },
          scope,
        );
        assert.equal(outcome.status, "PENDING");
        sourceID = outcome.authorization_id!;
      }
      const r = runner(
        app,
        [old],
        { id: sourceID, text },
        {
          items: [{ ...old, constraints: ["budget <= 450"] }],
          constraint_retractions: [
            {
              item_id: old.item_id,
              constraint: "budget <= 300",
              source_quote: text,
            },
          ],
        },
      );
      assert.deepEqual(r.plan.authorities, []);
      await assert.rejects(r.run(), /SUMMARY_INVALID_CONSTRAINT_RETRACTION/);
      const { item_id: _id, ...newItem } = old;
      const fresh = runner(
        app,
        [],
        { id: sourceID, text },
        {
          items: [
            {
              ...newItem,
              constraints: ["budget <= 450"],
              constraint_sources: [
                {
                  constraint: "budget <= 450",
                  source_quote: text,
                  source_ref: sourceID,
                },
              ],
            },
          ],
        },
      );
      await assert.rejects(fresh.run(), /SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT/);
    }));

test("publication separates unavailable original bytes from known supersession", () =>
  fixture(async (app) => {
    const old = item(),
      current = accept(app, "Actually, make that four hundred and fifty.");
    const authorities = summaryAuthorities(
      app.store,
      [old],
      [current.message.event_id],
    );
    const change = {
      item_id: old.item_id,
      constraint: "budget <= 300",
      source_quote: current.text,
    };
    const authority = authorizeConstraint(
      app.store,
      change,
      "retract",
      authorities,
      new Map([[current.message.event_id, current.text]]),
      old,
      new Set([current.message.event_id]),
    );
    assert(authority);
    const changes = [{ ...change, authority }];
    const location = path.join(app.store.dir, current.input.payload.path),
      bytes = fs.readFileSync(location);
    fs.unlinkSync(location);
    try {
      assert.throws(
        () => revalidateConstraintChanges(app.store, changes),
        /SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE/,
      );
    } finally {
      fs.writeFileSync(location, bytes);
    }
    revalidateConstraintChanges(app.store, changes);
    const scope = current.event.scope;
    const first = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            value: current.text,
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [current.event.event_id],
          },
        ],
      },
      scope,
    );
    assert.equal(first.status, "COMMITTED");
    const fact = app.store
      .all<import("../../../src/pi_secretary/src/contracts.ts").WorldAssertion>(
        "WorldAssertion",
      )
      .find((f) => f.value === current.text)!;
    const newer = accept(app, "The budget is now five hundred.");
    const corrected = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "CORRECT",
            subject: "role:master",
            predicate: "entity.note",
            value: newer.text,
            claim_kind: "EXPLICIT_CORRECTION",
            source_event_ids: [newer.event.event_id],
            target_fact_id: fact.id,
            expected_target_revision: fact.revision,
          },
        ],
      },
      scope,
    );
    assert.equal(corrected.status, "COMMITTED");
    assert.throws(
      () => revalidateConstraintChanges(app.store, changes),
      /SUMMARY_CONSTRAINT_AUTHORITY_STALE/,
    );
  }));

test("supplemental retraction cannot implicitly authorize a replacement", () =>
  fixture(async (app) => {
    const old = item(),
      historical = accept(app, "Replace budget <= 300 with budget <= 450.");
    const current = accept(app, "Review our previous budget conversation.");
    const r = runner(
      app,
      [old],
      { id: current.message.event_id, text: current.text },
      {
        items: [{ ...old, constraints: ["budget <= 450"] }],
        constraint_retractions: [
          {
            item_id: old.item_id,
            constraint: "budget <= 300",
            source_quote: historical.text,
            source_ref: historical.message.event_id,
          },
        ],
      },
      [fragment(app, historical.message.event_id, old)],
    );
    const candidate = await r.run();
    assert.equal(
      candidate.completed,
      2,
      "the supplemental segment was processed",
    );
    assert.equal(candidate.constraint_retractions?.length, 1);
    assert.equal(candidate.constraint_additions?.length, 0);
    const cs = {
      ...app.store.all<Consciousness>("Consciousness")[0],
      items: [old],
    };
    const result = mergeMemoryCandidate(
      app.store,
      cs,
      cs,
      candidate.items,
      [],
      {
        retractions: candidate.constraint_retractions,
        additions: candidate.constraint_additions,
      },
    );
    assert.deepEqual(result.patch.items[0].constraints, ["no debt"]);
    assert.deepEqual(result.unresolved, [old.item_id]);
  }));

test("new topic cannot inherit an existing item's supplemental authority", () =>
  fixture(async (app) => {
    const old = item(),
      historical = accept(app, "budget <= 450");
    const current = accept(app, "Review the budget conversation.");
    const { item_id: _id, ...newItem } = old;
    const r = runner(
      app,
      [old],
      { id: current.message.event_id, text: current.text },
      {
        items: [
          {
            ...newItem,
            constraints: [historical.text],
            constraint_sources: [
              {
                constraint: historical.text,
                source_quote: historical.text,
                source_ref: historical.message.event_id,
              },
            ],
          },
        ],
      },
      [fragment(app, historical.message.event_id, old)],
    );
    await assert.rejects(r.run(), /SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT/);
    assert.equal(r.saved.completed, 1, "only the raw segment completed");
    assert.deepEqual(r.saved.items[0].constraints, old.constraints);
  }));
