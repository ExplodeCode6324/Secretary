import test from "node:test";
import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type {
  CompactionJob,
  Input,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  requestBudget,
  budgetConfig,
} from "../../../src/pi_secretary/src/budget.ts";
import {
  completedProofs,
  proofSources,
  unprocessedMessages,
  finalizeCycles,
} from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { alignmentPublication } from "../../../src/pi_secretary/src/memory-alignment-frame.ts";
import { getInstructions } from "../../../src/pi_secretary/src/instructions.ts";
import { emptySettings } from "../../../src/pi_secretary/src/settings-payload.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  cycles,
  jobs,
  memory,
  countStream,
  textReply,
  extractionReply,
  summaryReply,
} from "../issue147/helpers/regression-harness.ts";
import { assertDue, stagedApp, waitForStage } from "./helpers/stages.ts";
import {
  Script,
  maintenanceModel,
  assertBelowMaintenance,
  fixture,
  maintenanceFixture,
  tick,
  until,
  input,
  schedule,
  reviews,
  deltas,
  findings,
  create,
  rule,
  signal,
  at,
} from "./helpers/wp4.ts";
process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "10";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";

const latest = (app: App) =>
  app.store
    .all<CompactionJob>("CompactionJob")
    .findLast((j) => j.mode === "WORKING_MEMORY")!;
async function apply(app: App) {
  const content = "Use private storage for all receipts.";
  app.settings.save(
    {
      ...emptySettings(),
      instructions: {
        content,
        expected_revision: getInstructions(app.store).revision,
      },
    },
    app.settings.draft().revision,
  );
  app.settings.request(app.settings.draft().revision, id());
  await app.settings.tick();
  const result = app.settings.applications().at(-1)!;
  assert.equal(result.state, "APPLIED", result.error ?? "");
  assert.equal(getInstructions(app.store).content, content);
}
for (const kind of ["cadence", "pressure"]) {
  const run = kind === "pressure" ? maintenanceFixture : fixture;
  test(kind + " runs an actual ordinary summary before due alignment", () =>
    run(async (app, s) => {
      const { host } = app;
      await input(
        app,
        "Preserve ordinary summary priority: " + "sample ".repeat(240),
      );
      assert.equal(cycles(app).length, 0);
      const name =
        kind === "pressure"
          ? "SECRETARY_MAIN_INPUT_TOKENS"
          : "SECRETARY_MEMORY_UPDATE_TURNS";
      const prev = process.env[name];
      process.env[name] =
        kind === "pressure"
          ? String(
              Math.ceil(
                requestBudget(host.model, host.previewContext())
                  .estimated_tokens / 0.7,
              ),
            )
          : "1";
      try {
        if (kind === "pressure") {
          process.env.SECRETARY_SUMMARY_INPUT_TOKENS = "56000";
          process.env.SECRETARY_EXTRACTION_INPUT_TOKENS = "56000";
          assert(
            requestBudget(host.model, host.previewContext()).occupancy >=
              budgetConfig().normal,
          );
        }
        await tick(app);
        assert(schedule(app).pending);
        assert.equal(reviews(app).length, 0);
        assert.equal(
          cycles(app)[0]?.state,
          "COMPLETE",
          JSON.stringify(latest(app)?.validation_errors),
        );
        assert(s.order.includes("summary"));
      } finally {
        if (prev === undefined) delete process.env[name];
        else process.env[name] = prev;
        delete process.env.SECRETARY_SUMMARY_INPUT_TOKENS;
        delete process.env.SECRETARY_EXTRACTION_INPUT_TOKENS;
      }
      if (kind === "pressure") assertBelowMaintenance(app);
      await tick(app);
      assert.equal(reviews(app).length, 1);
      assert(s.order.indexOf("alignment") > s.order.indexOf("extraction"));
    }),
  );
}

for (const kind of ["extraction", "merge"]) {
  test(
    kind +
      " failure yields until due, retry completes before the next alignment and never repeats successful work",
    () =>
      maintenanceFixture(async (app, s) => {
        const { store, host } = app;
        let fail = true;
        s.ordinary = countStream({
          extraction: () =>
            kind === "extraction" && fail
              ? textReply("invalid")
              : extractionReply([]),
        }).stream;
        await input(app, "Keep original through retry.");
        const commit = store.commit.bind(store);
        store.commit = (...args) => {
          if (
            kind === "merge" &&
            fail &&
            args[0].some(
              (r) => r.record_type === "MemoryExtractionJob" && r.merged,
            )
          )
            throw Error("FIXTURE_MERGE_FAILED");
          commit(...args);
        };
        await host.compact();
        const old = jobs(app).at(-1)!;
        const due = Date.parse(
          (kind === "merge" ? old.merge_next_attempt_at : old.next_attempt_at)!,
        );
        assert(Number.isFinite(due));
        assert.equal(cycles(app)[0].proof_ref, null);
        await tick(app);
        assert.equal(reviews(app).length, 1);
        assert.equal(jobs(app).at(-1)?.revision, old.revision);
        fail = false;
        store.commit = commit;
        const before = s.order.length;
        let observed = false;
        s.before = () => {
          observed = true;
          assert.equal(jobs(app).at(-1)?.merged, true);
          assert.equal(cycles(app)[0].state, "COMPLETE");
        };
        assertBelowMaintenance(app);
        await tick(app, due);
        assert(observed);
        assert.equal(
          reviews(app).at(-1)?.state,
          "NO_CHANGE",
          reviews(app).at(-1)?.last_error ?? "",
        );
        assert.deepEqual(
          s.order.slice(before),
          kind === "extraction" ? ["extraction", "alignment"] : ["alignment"],
        );
      }),
  );
}

test("terminal extraction cannot release its originals or obstruct effective Settings and a later Main", () =>
  fixture(async (app, s) => {
    const { store, host } = app;
    s.ordinary = countStream({
      main: () => textReply("Noted"),
      extraction: () => textReply("invalid"),
    }).stream;
    await input(app, "Keep this source despite extraction failure");
    await host.compact();
    for (let i = 0; i < 3; i++) {
      at(app, Date.parse(jobs(app)[0].next_attempt_at!));
      await host.extractPending();
    }
    const blocked = jobs(app)[0];
    assert.equal(blocked.next_attempt_at, null);
    assert.equal(blocked.state, "FAILED");
    await tick(app);
    assert.equal(reviews(app)[0].state, "NO_CHANGE");
    assert.deepEqual(completedProofs(store, host.sessionID), []);
    // Settings may complete its own empty or disjoint manifest. Only the
    // exact original message IDs can establish this failed batch's exit.
    const original = store.events("main.message");
    await apply(app);
    const next = host.accept("Apply the new restriction.");
    await host.drain();
    assert.equal(store.get<Input>("Input", next.id).state, "HANDLED");
    const covered = completedProofs(store, host.sessionID).flatMap((p) =>
      proofSources(store, p, host.sessionID, store.sequence),
    );
    for (const e of original) {
      assert(
        !covered.some((c) => c.id === e.event_id),
        JSON.stringify(covered.map((c) => c.id)),
      );
      assert.deepEqual(
        store.completedMaintenanceForSource(host.sessionID, e.event_id),
        [],
      );
    }
    assert.equal(
      unprocessedMessages(
        store,
        host.sessionID,
        original.map((e) => store.read(e.payload)),
      ).size,
      original.length,
    );
    assert.equal(cycles(app)[0].proof_ref, null);
    assert(
      host
        .previewContext()
        .some(
          (m) =>
            m.role === "system" &&
            contentText(m.content).includes("Use private storage"),
        ),
    );
  }));

test("queued manual full refresh waits for alignment, propagates failure and retries exclusively despite a pending finding", async (t) => {
  const s = new Script();
  const app = await stagedApp(t, "10", s.stream, maintenanceModel);
  const { host, store } = app;
  await input(app, rule);
  const cs = memory(app);
  store.commit([
    revise(cs, {
      pending_raw_refs: [
        ...cs.pending_raw_refs,
        store.put([{ role: "user", content: "other", timestamp: 1 }]),
      ],
    }),
  ]);
  const entered = signal(),
    leave = signal(),
    refresh = signal(),
    finish = signal();
  s.propose = (p) => create(p);
  s.before = async () => {
    entered.open();
    await leave.wait;
  };
  const real = host.fullMemoryRefresh!;
  let attempts = 0;
  host.fullMemoryRefresh = async () => {
    attempts++;
    if (attempts === 1) throw Error("FIXTURE_REFRESH_FAILED");
    refresh.open();
    await finish.wait;
    await real();
  };
  let compact: Promise<void> | undefined;
  try {
    at(app);
    assertDue(app);
    assertBelowMaintenance(app);
    await app.pump();
    await waitForStage(app, "WP4 alignment", entered.wait);
    compact = host.compact();
    assert.equal(host.compact(), compact);
    assert.equal(attempts, 0);
    leave.open();
    await assert.rejects(compact, /FIXTURE_REFRESH_FAILED/);
    assert.equal(findings(app)[0].state, "PENDING_FORWARD_CHECK");
    assert.equal(cycles(app).length, 0);
    compact = host.compact();
    await waitForStage(app, "WP4 refresh", refresh.wait, compact);
    at(app);
    await app.pump();
    assert(schedule(app).pending);
    assert.equal(host.compact(), compact);
    assert.equal(reviews(app).length, 1);
    finish.open();
    await compact;
    assert.equal(attempts, 2);
    assert.equal(app.settings.applications().at(-1)?.state, "APPLIED");
    assert.equal(reviews(app).length, 1);
    assertBelowMaintenance(app);
    await tick(app);
    assert(reviews(app).length >= 2);
  } finally {
    leave.open();
    finish.open();
    await compact?.catch((error) =>
      console.error("WP4 compact at teardown", error),
    );
  }
});

test("ordinary v5 retains a historical-only adopted constraint twice, rejects a new topic and holds exit until a real replacement", () =>
  fixture(async (app, s) => {
    const { store, host } = app;
    const original = await input(app, rule);
    await host.compact();
    assert(!memory(app).items.some((i) => i.constraints.includes(rule)));
    s.propose = (p) => create(p);
    await until(app, () => findings(app)[0]?.state === "ADOPTED");
    const adopted = findings(app)[0].target_id!;
    const row = () => memory(app).items.find((i) => i.item_id === adopted)!;
    const activity = row().last_activity_at;
    let move = false;
    const scripted = countStream({
      main: () => textReply("Noted"),
      summary: () => {
        const i = row();
        return summaryReply([
          {
            ...(move ? {} : { item_id: adopted }),
            tier: "ACTIVE",
            summary: move ? "New topic" : i.summary,
            constraints: [rule],
            goals: [],
            decisions: [],
            task_refs: [],
            open_questions: [],
            unfulfilled_commitments: [],
            pending_owner: "MAIN",
            ...(move
              ? {
                  constraint_sources: [
                    {
                      constraint: rule,
                      source_quote: rule,
                      source_ref: original,
                    },
                  ],
                }
              : {}),
          },
        ]);
      },
    });
    s.ordinary = scripted.stream;
    for (let i = 1; i <= 2; i++) {
      await input(app, "Routine update " + i);
      await host.compact();
      assert.equal(
        latest(app).state,
        "COMMITTED",
        latest(app).validation_errors.join("\n"),
      );
      assert.equal(latest(app).policy_id, "bounded-summary-v5");
      assert.deepEqual(row().constraints, [rule]);
      assert.equal(row().last_activity_at, activity);
    }
    move = true;
    await input(app, "Routine third update");
    const raw = store.events("main.message").at(-1)!;
    const before = memory(app);
    await host.compact();
    const error = latest(app);
    assert.equal(error.state, "FAILED");
    assert.match(
      error.validation_errors.join("\n"),
      /SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT/,
    );
    assert.deepEqual(memory(app), before);
    assert.equal(row().last_activity_at, activity);
    const cycle = cycles(app).at(-1)!;
    assert.equal(cycle.proof_ref, null);
    const ordinary = completedProofs(store, host.sessionID);
    await until(app, () =>
      reviews(app).some(
        (j) => j.lane === "history" && j.updated_at >= error.updated_at,
      ),
    );
    finalizeCycles(store, host.sessionID);
    assert.equal(latest(app).id, error.id);
    assert.equal(latest(app).state, "FAILED");
    assert.equal(cycles(app).at(-1)?.superseded_by, null);
    assert.deepEqual(completedProofs(store, host.sessionID), ordinary);
    assert.deepEqual(
      store.completedMaintenanceForSource(host.sessionID, raw.event_id),
      [],
    );
    assert.equal(
      unprocessedMessages(store, host.sessionID, [store.read(raw.payload)])
        .size,
      1,
    );
    assert.throws(
      () =>
        alignmentPublication(store, {
          ...reviews(app)[0],
          publication_ref: ordinary[0],
        }),
      /INVALID_AlignmentPublication/,
    );
    assert.equal(deltas(app).length, 1);
    move = false;
    await apply(app);
    const accepted = host.accept("Continue with local storage");
    await host.drain();
    assert.equal(store.get<Input>("Input", accepted.id).state, "HANDLED");
    assert(row().constraints.includes(rule));
    const replacement = cycles(app).find(
      (c) => c.owner_type === "SettingsApplication",
    )!;
    assert.equal(replacement.state, "COMPLETE", replacement.reason ?? "");
    assert.equal(
      cycles(app).find((c) => c.id === cycle.id)!.superseded_by,
      replacement.id,
    );
    assert(
      proofSources(
        store,
        replacement.proof_ref!,
        host.sessionID,
        store.sequence,
      ).some((src) => src.id === raw.event_id),
    );
  }));
