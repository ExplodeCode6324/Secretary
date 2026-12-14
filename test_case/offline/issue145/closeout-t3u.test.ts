import assert from "node:assert/strict";
import test from "node:test";
import {
  budgetConfig,
  requestBudget,
} from "../../../src/pi_secretary/src/budget.ts";
import { fixtureModel } from "../../../src/pi_secretary/src/model.ts";
import { alignmentDiagnostics } from "../../../src/pi_secretary/src/alignment-diagnostics.ts";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type { AlignmentProposal } from "../../../src/pi_secretary/src/memory-alignment-contract.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import { reversesFieldCorrection } from "../../../src/pi_secretary/src/memory-field-corrections.ts";
import {
  canonicalHeader,
  WORKING_MEMORY_PREFIX,
} from "../../../src/pi_secretary/src/context-projection.ts";
import { testPostgres } from "../helpers/postgres.ts";
import { scenario } from "../issue21/helpers.ts";
import {
  countStream,
  itemCandidate,
  cycles,
  memory,
  summaryReply,
  textReply,
} from "../issue147/helpers/regression-harness.ts";
import {
  Script,
  fixture,
  input,
  until,
  findings,
  deltas,
  tick,
  reviews,
} from "./helpers/wp4.ts";

process.env.SECRETARY_MEMORY_UPDATE_TURNS = "1000";
process.env.SECRETARY_COMPACTION_THRESHOLD = "0.70";
process.env.SECRETARY_RECENT_INPUT_MAX_COUNT = "0";
process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "10";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";
const scope = "Proofread every page after notice.";
const oldClause = "Both editions planned, pending confirmation.";
const keep = "Keep the signed cover. ";
const question = "Review both editions?";
const other = "Which paper size?";
const cancel = "Cancel the proofreading.";
const tail =
  "Keep the proofreading, English only. Wait for my notice before starting.";
const row = (app: App) =>
  memory(app).items.find((i) => i.obligation_scope === scope)!;
const hostWrites = (app: App) =>
  deltas(app).filter((d) => d.origin === "ALIGNMENT");

// Simulate the pre-existing ordinary presentation. Drive cancellation and
// reopening through Main's real memory_update with distinct claimed events.
async function seed(app: App, s: Script) {
  const event = await input(app, scope);
  const original = app.store.eventById(event)!;
  const item = itemCandidate({
    item_id: id(),
    summary: keep + oldClause,
    decisions: ["Two editions exist."],
    open_questions: [question, other],
    obligation_scope: scope,
    state: "OPEN",
    revision: 1,
    last_source_sequence: original.sequence,
    source_event_ids: [event],
    last_activity_at: original.occurred_at,
    source_refs: [original.payload],
    pending_owner: "MAIN",
  });
  app.store.commit([revise(memory(app), { items: [item] })]);
  return async (change: "cancel" | "reopen" | "progress", quote: string) => {
    const before = row(app);
    const accepted = app.host.accept(quote);
    const events = app.store.inputAcceptedEventIDs(accepted.id);
    s.ordinary = countStream({
      main: (_, n) =>
        n === 1
          ? [
              {
                type: "toolCall",
                id: id(),
                name: "memory_update",
                arguments: {
                  target_kind: "item",
                  target_id: before.item_id,
                  target_revision: before.revision!,
                  change,
                  source_event_ids: [...events],
                  source_quote: quote,
                  interpretation: "Explicit current instruction",
                  obligation_scope: scope,
                },
              },
            ]
          : textReply("Recorded " + change),
    }).stream;
    await app.host.drain();
    assert.equal(deltas(app).at(-1)?.change, change);
    return events[0];
  };
}

function propose(
  app: App,
  s: Script,
  event: string,
  extra: Partial<AlignmentProposal> = {},
) {
  const current = row(app);
  s.propose = (p) =>
    p.sources
      .filter((a) => a.ref.id === event)
      .map((a) => ({
        source_id: a.key,
        target_kind: "item",
        target_id: current.item_id,
        target_revision: current.revision,
        scope,
        quote: tail,
        reason: "Only one edition remains, on hold.",
        change: "waiting",
        residual_scope: tail,
        resolution: {
          summary_from: oldClause,
          answered_question: { index: 0, preimage: question },
        },
        ...extra,
      }));
}

testPostgres(
  "one sourced waiting refinement survives v5 processing, raw exit and a cold Main request",
  async (dsn) => {
    const s = new Script();
    await scenario(
      dsn,
      async (app, restart) => {
        const main = await seed(app, s);
        await main("cancel", cancel);
        const event = await main("reopen", tail);
        const before = row(app);
        assert.equal(before.progress, "NONE");
        propose(app, s, event);
        await until(app, () => findings(app)[0]?.state === "ADOPTED");
        const [receipt] = hostWrites(app);
        assert.equal(receipt.change, "waiting");
        assert.equal(receipt.semantic_at, before.last_activity_at);
        assert.equal(receipt.target_id, before.item_id);
        assert.equal(receipt.actual_revision, before.revision! + 1);
        assert.deepEqual(receipt.source_event_ids, [event]);
        assert(findings(app)[0].forward_ref);
        const repaired = row(app);
        assert.equal(repaired.summary, keep + tail);
        assert.equal(
          repaired.last_source_sequence,
          before.last_source_sequence,
        );
        assert.deepEqual(
          repaired.source_refs.slice(0, before.source_refs.length),
          before.source_refs,
        );
        assert.equal(
          repaired.source_refs.length,
          before.source_refs.length + 1,
        );
        // Layout 2 also renders the item before the first ordinary summary.
        // The reopen tool continuation must remain below normal pressure.
        assert.equal(cycles(app).length, 0);
        assert.equal(
          app.store.events("context.maintenance_decision").length,
          0,
        );
        const pressure = () =>
          requestBudget(app.host.model, app.host.previewContext()).occupancy;
        assert(pressure() < budgetConfig().normal);
        const script = countStream({
          main: () => textReply("Recorded"),
          summary: () =>
            summaryReply([
              {
                item_id: before.item_id,
                tier: "ACTIVE",
                summary: repaired.summary,
                decisions: repaired.decisions,
                open_questions: repaired.open_questions,
                goals: [],
                constraints: [],
                task_refs: [],
                unfulfilled_commitments: [],
                pending_owner: "MAIN",
              },
            ]),
        });
        s.ordinary = script.stream;
        s.propose = () => [];
        // Fixed window across restart. Cross the normal occupancy threshold
        // only after repair so the ordinary proof, index and crop all run.
        await input(app, "Routine archive. ".repeat(420));
        const decisions = app.store.events("context.maintenance_decision");
        assert.equal(decisions.length, 1);
        assert.equal(
          app.store.read<{ band: string }>(decisions[0].payload).band,
          "NORMAL",
        );
        await app.host.compact();
        assert.equal(
          cycles(app).at(-1)?.state,
          "COMPLETE",
          cycles(app).at(-1)?.reason ?? "",
        );
        assert(cycles(app).every((c) => c.state === "COMPLETE" && c.proof_ref));
        assert.equal(app.world!.memorySearch.state, "ready");
        assert(memory(app).input_projection_ref);
        const count = script.calls.length;
        const cold = await restart();
        assert(!cold.settings.blocked);
        const current = row(cold);
        assert.equal(memory(cold).items.length, 1);
        assert.equal(current.item_id, before.item_id);
        assert.equal(current.state, "OPEN");
        assert.equal(current.obligation_scope, scope);
        assert.equal(current.progress, "WAITING");
        assert.equal(current.residual_scope, tail);
        assert.deepEqual(current.open_questions, [other]);
        assert.deepEqual(current.decisions, before.decisions);
        assert.equal(current.summary, keep + tail);
        assert.deepEqual(current.source_event_ids, [event]);
        assert.equal(current.last_activity_at, before.last_activity_at);
        const header = canonicalHeader(memory(cold), cold.store);
        const note = JSON.parse(header.slice(WORKING_MEMORY_PREFIX.length))
          .field_corrections.rows[0];
        assert.equal(note.superseded, oldClause);
        assert.equal(note.replacement, tail);
        assert.equal(note.field, "summary");
        await input(cold, "What remains?");
        const calls = script.calls
          .slice(count)
          .filter((c) => c.role === "main");
        assert.equal(calls.length, 1);
        const messages = calls[0].messages as { content: unknown }[];
        assert(messages.some((m) => m.content === header));
        const rest = JSON.stringify(
          messages.filter((m) => m.content !== header),
        );
        for (const raw of [tail, cancel, question, oldClause])
          assert(!rest.includes(raw), raw);
        assert.equal(hostWrites(cold).length, 1);
        assert.equal(cold.store.all("TaskPlan").length, 0);
      },
      s.stream,
      // Charge the 3,412-unit repaired header at the 70% threshold, keeping
      // both the 5% safety reserve and the post-repair pressure workload.
      {
        ...fixtureModel,
        contextWindow:
          fixtureModel.contextWindow + Math.ceil(3_412 / (0.95 * 0.7)),
      },
    );
  },
);

test("a standalone indexed answer removes only the exact question without touching lifecycle", () =>
  fixture(async (app, s, f) => {
    await seed(app, s);
    const event = await input(app, tail);
    const before = row(app);
    propose(app, s, event, {
      change: "field_patch",
      resolution: undefined,
      residual_scope: undefined,
      patch: {
        field: "open_questions",
        index: 0,
        preimage: question,
        value: null,
      },
    });
    await until(app, () => findings(app)[0]?.state === "ADOPTED");
    const result = row(app);
    assert.deepEqual(result.open_questions, [other]);
    for (const k of [
      "summary",
      "state",
      "progress",
      "obligation_scope",
      "residual_scope",
      "last_source_sequence",
      "last_activity_at",
    ] as const)
      assert.equal(result[k], before[k]);
    const cold = await f.restart();
    const [entry] = alignmentDiagnostics(
      cold,
      new URLSearchParams({ view: "findings" }),
      () => null,
    ).findings;
    assert.equal(entry.details?.field, null);
    assert.equal(entry.details?.change, "field_patch");
    assert.equal(entry.mutation_receipt_id, hostWrites(cold)[0].id);
    assert(entry.forward_ref && entry.details_ref);
    assert.deepEqual(row(cold), result);
    const payload = cold.store.read<AlignmentProposal>(
      hostWrites(cold)[0].payload_ref!,
    );
    assert.equal(payload.patch?.field, "open_questions");
  }));

test("a new waiting proposal can repair an unsourced paraphrase, retaining the original failure", () =>
  fixture(async (app, s) => {
    await seed(app, s);
    const event = await input(app, tail);
    const bad = "Only the English version.";
    propose(app, s, event, {
      change: "field_patch",
      resolution: undefined,
      residual_scope: undefined,
      patch: {
        field: "summary",
        preimage: keep + oldClause,
        value: keep + bad,
        replace: { from: oldClause, to: bad },
      },
    });
    await until(app, () => findings(app)[0]?.state === "UNRESOLVED");
    const first = findings(app)[0];
    assert.equal(
      app.store.read<{ reason: string }>(first.details_ref).reason,
      "UNSOURCED_PATCH",
    );
    assert.equal(first.forward_ref, null);
    assert.equal(hostWrites(app).length, 0);
    propose(app, s, event);
    await until(app, () => findings(app)[0]?.state === "ADOPTED");
    const [latest] = findings(app);
    assert.equal(latest.id, first.id);
    assert.deepEqual(
      app.store.read<{ previous: unknown }>(latest.details_ref).previous,
      first.details_ref,
    );
    assert(latest.forward_ref);
    assert.equal(row(app).residual_scope, tail);
    assert.equal(row(app).summary, keep + tail);
  }));

test("only the exact summary reversal is protected through the waiting source boundary", () =>
  fixture(async (app, s) => {
    await seed(app, s);
    const oldEvent = await input(app, oldClause);
    const event = await input(app, tail);
    propose(app, s, event);
    await until(app, () => findings(app)[0]?.state === "ADOPTED");
    const current = row(app);
    const patch = {
      field: "summary" as const,
      preimage: current.summary,
      value: keep + oldClause,
      replace: { from: tail, to: oldClause },
    };
    const guard = (
      e: string,
      p: NonNullable<AlignmentProposal["patch"]> = patch,
    ) =>
      reversesFieldCorrection(
        app.store,
        app.host.sessionID,
        current,
        p,
        app.store.eventById(e)!.sequence,
      );
    assert(guard(oldEvent));
    assert(guard(event));
    assert(
      !guard(oldEvent, {
        field: "decisions",
        index: 0,
        preimage: current.decisions[0],
        value: keep + oldClause,
      }),
    );
    assert(!guard(await input(app, oldClause)));
  }));

for (const [label, over, code] of [
  [
    "same-event discharge",
    { change: "complete", resolution: undefined, residual_scope: undefined },
    "MEMORY_STALE_SOURCE",
  ],
  ["changed original scope", { scope: "English only" }, "MEMORY_STALE_SOURCE"],
  [
    "truncated same-event quote",
    { quote: "English only.", residual_scope: "English only." },
    "MEMORY_STALE_SOURCE",
  ],
  [
    "paraphrased residual",
    { residual_scope: "No other editions." },
    "UNSOURCED_RESOLUTION",
  ],
  [
    "wrong index",
    {
      resolution: {
        summary_from: oldClause,
        answered_question: { index: 1, preimage: question },
      },
    },
    "MEMORY_FIELD_PREIMAGE_MISMATCH",
  ],
  [
    "lost sibling",
    { resolution: { summary_from: keep + oldClause } },
    "MEMORY_FIELD_PREIMAGE_MISMATCH",
  ],
  [
    "unrelated question",
    { resolution: { answered_question: { index: 1, preimage: other } } },
    "uncertain",
  ],
  ["same-event progress", {}, "MEMORY_STALE_SOURCE"],
] as const)
  test("waiting guard rejects " + label, () =>
    fixture(async (app, s) => {
      const main = await seed(app, s);
      if (label !== "same-event progress") await main("cancel", cancel);
      const event = await main(
        label === "same-event progress" ? "progress" : "reopen",
        tail,
      );
      const before = row(app);
      propose(app, s, event, over);
      if (code === "uncertain")
        s.verdict = (a, p) =>
          p.proposal && a.ref.id === event ? "uncertain" : "clear";
      await until(app, () => findings(app)[0]?.state === "UNRESOLVED");
      const f = findings(app)[0];
      if (code === "uncertain")
        assert.equal(
          app.store.read<{ disposition: string }>(f.forward_ref!).disposition,
          "UNRESOLVED",
        );
      else
        assert.equal(
          app.store.read<{ reason: string }>(f.details_ref).reason,
          code,
        );
      assert.deepEqual(row(app), before);
      assert.equal(hostWrites(app).length, 0);
    }),
  );

test("post-U keep arrives inside cancellation publication, invalidates the proof and supersedes cancellation", () =>
  fixture(async (app, s) => {
    await seed(app, s);
    const event = await input(app, cancel);
    propose(app, s, event, {
      change: "cancel",
      quote: cancel,
      resolution: undefined,
      residual_scope: undefined,
      reason: "Initial cancellation",
    });
    s.verdict = (a) => (a.body === tail ? "superseded" : "clear");
    await until(app, () => findings(app)[0]?.state === "PENDING_FORWARD_CHECK");
    const { store, host } = app;
    const commit = store.commit.bind(store);
    let late = "";
    store.commit = (...args) => {
      if (
        !late &&
        args[0].some(
          (r) =>
            r.record_type === "MemoryDeltaReceipt" && r.change === "cancel",
        )
      ) {
        late = store.inputAcceptedEventIDs(host.accept(tail).id)[0];
      }
      commit(...args);
    };
    try {
      await tick(app);
    } finally {
      store.commit = commit;
    }
    assert(late);
    assert(
      reviews(app).some(
        (j) =>
          j.state === "STALE" &&
          j.first_error?.includes("ALIGNMENT_FORWARD_BOUNDARY"),
      ),
    );
    assert.equal(row(app).state, "OPEN");
    assert.equal(hostWrites(app).length, 0);
    await until(app, () => findings(app)[0]?.state === "SUPERSEDED");
    assert(
      findings(app)[0].forward_upper_sequence! >=
        store.eventById(late)!.sequence,
    );
    assert.equal(row(app).state, "OPEN");
    assert.equal(hostWrites(app).length, 0);
  }));
