import test from "node:test";
import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import {
  budgetConfig,
  requestBudget,
} from "../../../src/pi_secretary/src/budget.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import type { WorldAssertion } from "../../../src/pi_secretary/src/contracts.ts";
import {
  canonicalHeader,
  WORKING_MEMORY_PREFIX,
} from "../../../src/pi_secretary/src/context-projection.ts";
import {
  readMainWorld,
  readMainSource,
} from "../../../src/pi_secretary/src/main-memory.ts";
import { queryMemoryState } from "../../../src/pi_secretary/src/memory-state.ts";
import {
  withApp,
  memory,
  countStream,
  itemCandidate,
  textReply,
} from "../issue147/helpers/regression-harness.ts";
import {
  fixture,
  maintenanceModel,
  input,
  until,
  findings,
  deltas,
  tick,
  reviews,
} from "./helpers/wp4.ts";
import {
  replyStream,
  fixtureStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";

process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "10";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";

test("an effective owner correction reaches Main, item reads and later review without rewriting compound scope, progress or history", () =>
  fixture(async (app, s, f) => {
    const { store, host } = app;
    const original = "Route via East",
      replacement = "Route via West",
      keep = "Keep the courier sealed";
    const body = original + ". " + keep + ".";
    const event = await input(app, body);
    await host.compact();
    const item = itemCandidate({
      item_id: id(),
      summary: body,
      constraints: [original, keep],
      obligation_scope: "Transfer. " + body,
      source_event_ids: [event],
      source_refs: [store.eventById(event)!.payload],
      revision: 1,
      state: "OPEN",
      progress: "WAITING",
      residual_scope: "Await confirmation",
      last_activity_at: store.eventById(event)!.occurred_at,
      last_source_sequence: store.eventSequence,
      semantic_at: store.eventById(event)!.occurred_at,
    });
    store.commit([revise(memory(app), { items: [item] })]);
    const scope = {
      session_id: host.sessionID,
      task_id: null,
      execution_id: null,
    };
    const common = { subject: "role:master", predicate: "entity.note" };
    app.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [{ ...common, intent: "ASSERT", value: original }],
      },
      scope,
    );
    const prior = store.all<WorldAssertion>("WorldAssertion")[0];
    app.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            ...common,
            intent: "CORRECT",
            target_fact_id: prior.id,
            expected_target_revision: prior.revision,
            value: replacement,
          },
        ],
      },
      scope,
    );
    const correction = store
      .all<WorldAssertion>("WorldAssertion")
      .find((a) => a.value === replacement)!;
    const source = readMainWorld(store, correction.id);
    assert("owner_evidence" in source);
    assert("owner_evidence" in readMainSource(store, source.ref!));
    assert(!("owner_evidence" in readMainWorld(store, prior.id)));
    s.propose = (p) =>
      p.sources
        .filter((a) => a.ref.id === correction.id)
        .map((a) => ({
          target_kind: "item",
          target_id: item.item_id,
          target_revision: 1,
          scope: item.obligation_scope!,
          change: "field_patch",
          source_id: a.key,
          quote: replacement,
          reason: "Updated route",
          patch: {
            field: "constraints",
            index: 0,
            preimage: original,
            value: replacement,
          },
        }));
    await until(app, () => findings(app)[0]?.state === "ADOPTED");
    const [updated] = memory(app).items;
    assert.deepEqual(updated.constraints, [replacement, keep]);
    for (const k of [
      "summary",
      "obligation_scope",
      "progress",
      "residual_scope",
      "source_event_ids",
      "last_activity_at",
      "last_source_sequence",
      "semantic_at",
    ] as const)
      assert.deepEqual(updated[k], item[k]);
    assert.equal(deltas(app)[0].semantic_at, correction.observed_at);
    const header = canonicalHeader(memory(app), store);
    const note = JSON.parse(
      header.slice(WORKING_MEMORY_PREFIX.length),
    ).field_corrections;
    assert.deepEqual(note.rows, [
      {
        item_id: item.item_id,
        field: "constraints",
        superseded: original,
        replacement,
        source: "world",
        source_id: correction.id,
        semantic_at: correction.observed_at,
      },
    ]);
    const main = countStream({
      main: (_, n) =>
        n === 1
          ? [
              {
                type: "toolCall",
                id: id(),
                name: "memory_state",
                arguments: { target_id: item.item_id, target_kind: "item" },
              },
            ]
          : textReply("Recorded."),
    });
    s.ordinary = main.stream;
    await input(app, "Read the current route.");
    const calls = main.calls.filter((c) => c.role === "main");
    assert.equal(calls.length, 2);
    assert(
      calls[0].messages.some(
        (m) =>
          contentText(
            (m as { content: Parameters<typeof contentText>[0] }).content,
          ) === header,
      ),
    );
    const page = JSON.parse(
      contentText(
        (
          calls[1].messages.at(-1) as {
            content: Parameters<typeof contentText>[0];
          }
        ).content,
      ),
    );
    assert.deepEqual(page.results[0].field_corrections, note);
    // Deliberately wrong synthetic forward judgment. Even an all-clear cannot
    // restore a superseded exact preimage from the original earlier batch.
    s.propose = (p) =>
      p.sources
        .filter((a) => a.ref.id === event)
        .map((a) => ({
          target_kind: "item",
          target_id: item.item_id,
          target_revision: 2,
          scope: item.obligation_scope!,
          change: "field_patch",
          source_id: a.key,
          quote: original,
          reason: "Incorrect reverse",
          patch: {
            field: "constraints",
            index: 0,
            preimage: replacement,
            value: original,
          },
        }));
    await until(app, () => findings(app).some((v) => v.state === "UNRESOLVED"));
    const rejected = findings(app).find((v) => v.state === "UNRESOLVED")!;
    assert.equal(
      store.read<{ reason: string }>(rejected.details_ref).reason,
      "MEMORY_SUPERSEDED_FIELD",
    );
    assert(rejected.forward_ref);
    assert(
      s.packets.some(
        (p) =>
          p.proposal?.quote === original && "field_corrections" in p.ledger[0],
      ),
    );
    assert.equal(deltas(app).length, 1);
    const after = canonicalHeader(memory(app), store);
    assert.deepEqual(
      JSON.parse(after.slice(WORKING_MEMORY_PREFIX.length)).field_corrections,
      note,
    );
    assert.deepEqual(
      memory(app).items.find((i) => i.item_id === item.item_id),
      updated,
    );
    const reopened = await f.restart();
    assert.equal(canonicalHeader(memory(reopened), reopened.store), after);
    reopened.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [
          { ...common, intent: "RETRACT", target_fact_id: correction.id },
        ],
      },
      scope,
    );
    assert(!("owner_evidence" in readMainWorld(reopened.store, correction.id)));
    const reread = JSON.stringify(
      queryMemoryState(reopened.store, scope.session_id),
    );
    assert.match(reread, /RECHECK_SOURCE/);
    assert(!reread.includes('"replacement"'));
    assert.deepEqual(memory(reopened).items[0], updated);
  }));

test("malformed proposals, invalid verdicts and unoffered IDs elicit fixed hints on identical packets, without accepting bad judgments", async () => {
  const systems: string[] = [];
  const messages: string[] = [];
  const stream: StreamFn = async (m, c, o) => {
    const system = contentText(c.messages[0].content);
    if (!system.startsWith("ALIGNMENT_V1.")) return fixtureStream(m, c, o);
    systems.push(system);
    const text = contentText(c.messages.at(-1)!.content);
    messages.push(text);
    const parsed = JSON.parse(text);
    const n = systems.length;
    const response = {
      assessments: parsed.sources.map((a: { key: string }) => ({
        id: a.key,
        verdict: n === 2 ? "unclear" : "clear",
        reason: "checked",
      })),
      proposals:
        n === 1
          ? [
              {
                target_kind: "item",
                change: "field_patch",
                source_id: "s1",
                reason: "untrusted-value-never-copy-me",
              },
            ]
          : [],
      requested_ids: n === 3 ? ["foreign-id"] : [],
    };
    return replyStream([{ type: "text", text: JSON.stringify(response) }], m);
  };
  await withApp("issue145-format-", stream, async ({ app }) => {
    await input(app, "Evidence for a format check.");
    for (let n = 1; n <= 4; n++) {
      await tick(app);
      assert.equal(systems.length, n);
    }
    assert.equal(new Set(messages).size, 1);
    assert.match(systems[1], /Previous format invalid.*quote, scope/);
    assert.match(systems[2], /Previous format invalid.*verdict/);
    assert.match(systems[3], /Previous format invalid.*offered_ids/);
    assert(
      !systems.some((text) => text.includes("untrusted-value-never-copy-me")),
    );
    assert.equal(deltas(app).length, 0);
    assert.deepEqual(
      reviews(app).map((j) => [j.state, j.no_progress_count]),
      [
        ["STALE", 1],
        ["STALE", 2],
        ["STALE", 3],
        ["NO_CHANGE", 0],
      ],
    );
  });
});

// The fifth turn carries a 3,258-unit header with both corrections.
// Offset only that charge at 60% normal pressure and 5% safety.
const correctionModel = {
  ...maintenanceModel,
  contextWindow:
    maintenanceModel.contextWindow + Math.ceil(3_258 / (0.95 * 0.6)),
};
const correctionFixture = (work: Parameters<typeof fixture>[0]) =>
  fixture(work, correctionModel);
test("older independent evidence survives newer progress and a fresh Master source can reinstate the original value", () =>
  correctionFixture(async (app, s) => {
    const assertBelowMaintenance = () => {
      const budget = requestBudget(app.host.model, app.host.previewContext());
      assert.equal(
        budget.effective_context_window,
        correctionModel.contextWindow,
      );
      assert(budget.occupancy < budgetConfig().normal, JSON.stringify(budget));
      assert.equal(app.store.all("MaintenanceCycle").length, 0);
    };
    const { store } = app;
    const original = "Use violet",
      revised = "Use silver",
      qualifier = "Keep the seal intact";
    const first = await input(app, original);
    const older = await input(app, qualifier);
    const correction = await input(app, revised);
    const progress = await input(
      app,
      "The sample is complete. Finish packaging.",
    );
    const activity = store.eventById(progress)!.occurred_at;
    const item = itemCandidate({
      item_id: id(),
      summary: "Prepare a sample and pack it.",
      obligation_scope: "sample and package",
      source_event_ids: [progress],
      source_refs: [store.eventById(first)!.payload],
      revision: 1,
      state: "OPEN",
      progress: "PARTIAL",
      residual_scope: "packaging",
      last_activity_at: activity,
      semantic_at: activity,
      last_source_sequence: store.eventById(progress)!.sequence,
      decisions: [original],
    });
    store.commit([
      revise(memory(app), { items: [item], memory_updated_at: activity }),
    ]);
    assertBelowMaintenance();
    const row = () =>
      memory(app).items.find((i) => i.item_id === item.item_id)!;
    const replace = async (
      source: string,
      preimage: string | null,
      value: string,
    ) => {
      const before = deltas(app).length;
      s.propose = (p) =>
        p.sources
          .filter((a) => a.ref.id === source)
          .map((a) => ({
            target_kind: "item",
            target_id: item.item_id,
            target_revision: row().revision,
            scope: item.obligation_scope!,
            change: "field_patch",
            source_id: a.key,
            quote: value,
            reason: "original",
            patch: {
              field: preimage === null ? "constraints" : "decisions",
              index: 0,
              preimage,
              value,
            },
          }));
      await until(app, () => deltas(app).length === before + 1);
      s.propose = () => [];
      assert.equal(row().last_activity_at, activity);
      assert.equal(row().semantic_at, activity);
      assert.equal(row().progress, "PARTIAL");
      assert.equal(row().residual_scope, "packaging");
      assert.equal(
        deltas(app).at(-1)?.semantic_at,
        store.eventById(source)!.occurred_at,
      );
    };
    await replace(correction, original, revised);
    assertBelowMaintenance();
    await replace(older, null, qualifier);
    assert.deepEqual(row().decisions, [revised]);
    assert.equal(memory(app).memory_updated_at, activity);
    const fresh = await input(app, "Reinstate the initial choice. " + original);
    assertBelowMaintenance();
    await replace(fresh, revised, original);
    assert.deepEqual(row().decisions, [original]);
    assert.deepEqual(row().constraints, [qualifier]);
    const view = JSON.parse(
      canonicalHeader(memory(app), store).slice(WORKING_MEMORY_PREFIX.length),
    );
    const updates = view.field_corrections.rows.filter(
      (v: { field: string }) => v.field === "decisions",
    );
    assert.equal(updates.length, 1);
    assert.equal(updates[0].replacement, original);
    assert.equal(updates[0].source_id, fresh);
    assertBelowMaintenance();
  }));
