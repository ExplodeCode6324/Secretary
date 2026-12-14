import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import {
  createSummaryPlan,
  runSummary,
  type SummaryCandidate,
} from "../../../src/pi_secretary/src/summary.ts";
import {
  applyMemoryDelta,
  memoryItems,
  mergeMemoryCandidate,
  queryMemoryState,
  type Delta,
} from "../../../src/pi_secretary/src/memory-state.ts";
import type {
  CompactionJob,
  Consciousness,
  Input,
  MemoryItemState,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import { base, id, now, revise } from "../../../src/pi_secretary/src/store.ts";
import { stableID } from "../../../src/pi_secretary/src/execution-utils.ts";

const model = { ...fixtureModel, contextWindow: 200_000, maxTokens: 8192 };
const ENV = {
  SECRETARY_SUMMARY_INPUT_TOKENS: "32000",
  SECRETARY_SUMMARY_REQUEST_OUTPUT_TOKENS: "2048",
  SECRETARY_SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS: "4096",
  SECRETARY_MEMORY_UPDATE_TURNS: "1000",
  SECRETARY_MEMORY_UPDATE_SECONDS: "100000",
};
type Counters = { summary: number; other: number };
async function fixture(
  run: (f: {
    app: App;
    reopen: (stream?: StreamFn) => Promise<App>;
    counters: Counters;
  }) => Promise<void>,
  baseStream: StreamFn,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue124-summary-"));
  const saved = Object.fromEntries(
    Object.keys(ENV).map((k) => [k, process.env[k]]),
  );
  Object.assign(process.env, ENV);
  const counters: Counters = { summary: 0, other: 0 };
  const counted = (inner: StreamFn): StreamFn => (m, c, o) => {
    const system = contentText(c.messages[0].content);
    if (system.includes("CONSCIOUSNESS:")) counters.summary++;
    else counters.other++;
    return inner(m, c, o);
  };
  let app = await App.open(dir, { model, stream: counted(baseStream) });
  try {
    await run({
      app,
      counters,
      reopen: async (replacement = baseStream) => {
        await app.close();
        app = await App.open(dir, { model, stream: counted(replacement) });
        return app;
      },
    });
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
    for (const [k, v] of Object.entries(saved))
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  }
}
type Semantic = Omit<WorkItem, "item_id" | "source_refs"> & {
  item_id?: string;
  source_refs?: WorkItem["source_refs"];
};
const active = (
  summary: string,
  extra: Partial<Omit<WorkItem, "item_id" | "source_refs">> = {},
): Semantic => ({
  tier: "ACTIVE",
  summary,
  goals: [],
  constraints: [],
  decisions: [],
  open_questions: [],
  unfulfilled_commitments: [],
  task_refs: [],
  pending_owner: "MAIN",
  ...extra,
}) as Semantic;
const stored = (
  value: Semantic,
  fallbackRef?: WorkItem["source_refs"][number],
): WorkItem =>
  ({
    ...value,
    item_id: value.item_id ?? id(),
    source_refs: value.source_refs?.length
      ? value.source_refs
      : fallbackRef
        ? [fallbackRef]
        : [],
    last_activity_at: value.last_activity_at ?? null,
  }) as WorkItem;
function packet(context: Parameters<StreamFn>[1]) {
  const message = context.messages.findLast((m) => m.role === "user")!;
  return JSON.parse(contentText(message.content));
}
function summaryStream(script?: { interruptAt?: number }): StreamFn {
  let calls = 0;
  return (m, c) => {
    const system = contentText(c.messages[0].content);
    if (system.includes("COMMITMENT_EXTRACTION:"))
      return replyStream([{ type: "text", text: '{"quotes":[]}' }], m);
    if (system.includes("CONSCIOUSNESS:")) {
      calls++;
      if (script?.interruptAt === calls) throw Error("SYNTHETIC_SUMMARY_CRASH");
      const body = packet(c);
      const previous: WorkItem[] = body.previous_items ?? [];
      const chunk: number = body.chunk ?? 1;
      const knownB = previous.find((i) => i.summary.startsWith("Topic B"));
      const constraintVisible = String(body.source_chunk).includes(
        "retain A constraint",
      );
      const retainConstraint = constraintVisible ||
        previous[0]?.constraints.includes("retain A constraint");
      const items: Semantic[] = [
        {
          ...active(
            chunk === 1 && !previous.length
              ? "Stable topic A"
              : "Stable topic A, paraphrased summary",
            { constraints: retainConstraint ? ["retain A constraint"] : [] },
          ),
          ...(previous[0]?.item_id
            ? { item_id: previous[0].item_id }
            : {}),
        },
      ];
      if (knownB)
        items.push({
          ...active("Topic B appears with its own source time", {
            goals: ["track B"],
          }),
          item_id: knownB.item_id,
        });
      else if (chunk >= 2)
        items.push(
          active("Topic B appears with its own source time", {
            goals: ["track B"],
          }),
        );
      return replyStream(
        [{
          type: "text",
          text: JSON.stringify({
            items,
            ...(constraintVisible && previous[0]?.item_id &&
              !previous[0].constraints.includes("retain A constraint") ? {
                constraint_additions: [{
                  item_id: previous[0].item_id,
                  constraint: "retain A constraint",
                  source_quote: "retain A constraint",
                }],
              } : {}),
          }),
        }],
        m,
      );
    }
    return replyStream([{ type: "text", text: "Acknowledged." }], m);
  };
}
const sourceTimes = (app: App, chunk: string) => {
  const sources = chunk.startsWith("[]") ? [] : JSON.parse(chunk);
  return sources
    .flatMap((s: { source_id?: string; id?: string }) => {
      const event = app.store.eventById(s.source_id ?? s.id!);
      return event ? [event.occurred_at] : [];
    })
    .sort();
};
const maxTime = (times: string[]) =>
  new Date(Math.max(...times.map((t) => Date.parse(t)))).toISOString();
async function turns(app: App, prefix: string, count: number) {
  for (let i = 0; i < count; i++) {
    // The identity fixture proposes a standing constraint: ground it in the
    // actual Master input instead of relying on silent removal by summary.
    app.host.accept(
      `${prefix}-${i} retain A constraint ` + `source-${i} `.repeat(600),
    );
    await app.host.drain();
    assert.equal(app.host.session.state, "IDLE");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

test("real multi-chunk summary keeps model-visible IDs, per-chunk source activity and restart identity", async () => {
  await fixture(
    async ({ app, reopen, counters }) => {
      await turns(app, "CHUNK", 8);
      await app.host.compact();
      const first = app.store
        .all<CompactionJob>("CompactionJob")
        .filter((j) => j.mode === "WORKING_MEMORY")
        .at(-1)!;
      assert.equal(first.state, "COMMITTED", first.validation_errors.join("\n"));
      const progress = app.store.read<{
        plan: { chunks: string[] };
        candidate: SummaryCandidate;
      }>(first.progress_ref!);
      assert(progress.plan.chunks.length > 1, "fixture must exercise chunks");
      const chunks = progress.plan.chunks.length;
      assert(counters.summary >= chunks);
      const cs = app.store.get<Consciousness>(
        "Consciousness",
        app.host.session.consciousness_id,
      );
      assert.equal(cs.maintenance_version, 3);
      const a = cs.items.find((i) => i.summary.startsWith("Stable topic A"))!;
      const b = cs.items.find((i) => i.summary.startsWith("Topic B"))!;
      assert(a && b, JSON.stringify(cs.items.map((i) => i.summary)));
      assert.deepEqual(a.constraints, ["retain A constraint"]);
      const chunkZero = sourceTimes(app, progress.plan.chunks[0]);
      assert.equal(
        a.last_activity_at,
        maxTime(chunkZero),
        "first chunk activity derives from its real source events",
      );
      assert(b.last_activity_at, "Topic B keeps a real source time");
      assert.equal(b.last_activity_at, maxTime(sourceTimes(app, progress.plan.chunks[1])));
      const ids = [a.item_id, b.item_id];
      assert.deepEqual(
        app.store
          .all<MemoryItemState>("MemoryItemState")
          .map((r) => r.id)
          .sort(),
        [...ids].sort(),
      );
      const activity = [a.last_activity_at, b.last_activity_at];

      // A later paraphrase and an incidental keyword mention must not advance
      // event-based activity or reallocate identity.
      app.host.accept(
        "Unrelated historical note that only mentions Stable topic A.",
      );
      await app.host.drain();
      await app.host.compact();
      const second = app.store.get<Consciousness>(
        "Consciousness",
        app.host.session.consciousness_id,
      );
      assert.deepEqual(
        second.items.map((i) => i.item_id).sort(),
        [...ids].sort(),
      );
      assert.deepEqual(
        second.items.map((i) => i.last_activity_at).sort(),
        [...activity].sort(),
        "check/paraphrase/keyword mention is not new activity",
      );

      const restarted = await reopen();
      const persisted = restarted.store.get<Consciousness>(
        "Consciousness",
        restarted.host.session.consciousness_id,
      );
      assert.deepEqual(
        persisted.items.map((i) => [i.item_id, i.last_activity_at]).sort(),
        second.items.map((i) => [i.item_id, i.last_activity_at]).sort(),
      );
      restarted.host.accept("After restart, report the state without tools.");
      await restarted.host.drain();
      const again = restarted.store.get<Consciousness>(
        "Consciousness",
        restarted.host.session.consciousness_id,
      );
      assert.deepEqual(
        again.items.map((i) => i.item_id).sort(),
        [...ids].sort(),
      );
    },
    summaryStream(),
  );
});

test("summary restart after a failed chunk resumes the same previous_items identity", async () => {
  await fixture(
    async ({ app, reopen, counters }) => {
      await turns(app, "RESUME", 8);
      await app.host.compact();
      const failed = app.store
        .all<CompactionJob>("CompactionJob")
        .filter((j) => j.mode === "WORKING_MEMORY")
        .at(-1)!;
      assert.equal(failed.state, "FAILED");
      assert(
        failed.validation_errors.some((e) =>
          e.includes("SYNTHETIC_SUMMARY_CRASH"),
        ),
        failed.validation_errors.join("\n"),
      );
      const checkpoint = app.store.read<{
        plan: { chunks: string[] };
        candidate: SummaryCandidate;
      }>(failed.progress_ref!);
      assert(checkpoint.plan.chunks.length > 1);
      assert.equal(checkpoint.candidate.completed, 1);
      const held = checkpoint.candidate.items[0];
      assert(held?.item_id, "first chunk candidate has a host identity");
      const heldActivity = held.last_activity_at;
      const firstChunk = sourceTimes(app, checkpoint.plan.chunks[0]);
      assert.equal(heldActivity, maxTime(firstChunk));
      const beforeRetry = counters.summary;

      const restarted = await reopen();
      await restarted.host.compact();
      const committed = restarted.store
        .all<CompactionJob>("CompactionJob")
        .filter((j) => j.mode === "WORKING_MEMORY")
        .at(-1)!;
      assert.equal(
        committed.state,
        "COMMITTED",
        committed.validation_errors.join("\n"),
      );
      assert.equal(committed.retry_generation, 1);
      assert.equal(
        counters.summary - beforeRetry,
        checkpoint.plan.chunks.length - 1,
        "completed chunks are not re-sent",
      );
      const cs = restarted.store.get<Consciousness>(
        "Consciousness",
        restarted.host.session.consciousness_id,
      );
      const item = cs.items.find((i) => i.item_id === held.item_id);
      assert(item, "the pre-crash identity survives the resumed chunks");
      assert.deepEqual(item.constraints, ["retain A constraint"]);
      assert.equal(item.last_activity_at, heldActivity);
      assert(
        cs.items.some((i) => i.summary.startsWith("Topic B")),
        "later chunks still add their own identity",
      );
    },
    summaryStream({ interruptAt: 2 }),
  );
});

test("summary rejects unknown, duplicate and cross-session candidate IDs without committing", async () => {
  await fixture(
    async ({ app }) => {
      const foreignDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "issue124-foreign-"),
      );
      const foreign = await App.open(foreignDir, {
        model,
        stream: summaryStream(),
      });
      let foreignID: string;
      try {
        foreign.host.accept("foreign session obligation");
        const input = foreign.store
          .indexed<Input>("Input", "session_id", [foreign.host.sessionID])
          .at(-1)!;
        const loopID = id();
        foreign.store.commit([
          revise(input, { state: "CLAIMED", loop_id: loopID }),
        ]);
        foreignID = applyMemoryDelta(
          foreign.store,
          {
            sessionID: foreign.host.sessionID,
            loopID,
            operationID: id(),
          },
          {
            target_kind: "item",
            target_revision: 0,
            change: "create",
            source_event_ids: [
              foreign.store.inputAcceptedEventIDs(input.id)[0],
            ],
            source_quote: "foreign session obligation",
            interpretation: "foreign session source",
            obligation_scope: "foreign scope",
            text: "foreign session obligation",
          },
        ).target_id;
      } finally {
        await foreign.close();
        fs.rmSync(foreignDir, { recursive: true, force: true });
      }
      const refs = [app.store.put([{ role: "user", content: "source" }])];
      const plan = createSummaryPlan({
        model,
        refs,
        items: [],
        commitments: [],
        sources: [{ id: "source", text: "source" }],
      });
      const run = (itemID: string) =>
        runSummary({
          store: app.store,
          model,
          stream: (m) =>
            replyStream(
              [
                {
                  type: "text",
                  text: JSON.stringify({
                    items: [{ ...active("candidate"), item_id: itemID }],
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
          candidate: { items: [], completed: 0 },
          checkpoint: () => {},
        });
      const records = app.store.all("MemoryItemState").length;
      const revision = app.store.get<Consciousness>(
        "Consciousness",
        app.host.session.consciousness_id,
      ).revision;
      await assert.rejects(run(foreignID), /SUMMARY_INVALID_ITEM_ID/);
      await assert.rejects(run(id()), /SUMMARY_INVALID_ITEM_ID/);
      assert.equal(app.store.all("MemoryItemState").length, records);
      assert.equal(
        app.store.get<Consciousness>(
          "Consciousness",
          app.host.session.consciousness_id,
        ).revision,
        revision,
        "rejected candidates did not commit authority",
      );
      const stable = stableID("summary-item:duplicate-fixture");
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
                      { ...active("dup"), item_id: stable },
                      { ...active("dup2"), item_id: stable },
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
          candidate: {
            items: [stored({ ...active("existing"), item_id: stable }, refs[0])],
            completed: 0,
          },
          checkpoint: () => {},
        }),
        /SUMMARY_DUPLICATE_ITEM_ID/,
      );
      assert.equal(app.store.all("MemoryItemState").length, records);
    },
    summaryStream(),
  );
});

test("ordinary item progress advances activity only from its real event and legacy targets stay visibly unresolved", async () => {
  await fixture(
    async ({ app }) => {
      const accept = (text: string) => {
        app.host.accept(text);
        const input = app.store
          .indexed<Input>("Input", "session_id", [app.host.sessionID])
          .at(-1)!;
        const loopID = id();
        app.store.commit([
          revise(input, { state: "CLAIMED", loop_id: loopID }),
        ]);
        return {
          loopID,
          eventID: app.store.inputAcceptedEventIDs(input.id)[0],
        };
      };
      const created = accept("prepare two ordinary parts");
      const create: Delta = {
        target_kind: "item",
        target_revision: 0,
        change: "create",
        source_event_ids: [created.eventID],
        source_quote: "prepare two ordinary parts",
        interpretation: "explicit item request",
        obligation_scope: "both parts",
        text: "prepare two ordinary parts",
      };
      const a = applyMemoryDelta(
        app.store,
        {
          sessionID: app.host.sessionID,
          loopID: created.loopID,
          operationID: id(),
        },
        create,
      );
      assert.equal(
        a.post_state.last_activity_at,
        app.store.eventById(created.eventID)!.occurred_at,
      );
      const progress = accept("first ordinary part done; second remains");
      const b = applyMemoryDelta(
        app.store,
        {
          sessionID: app.host.sessionID,
          loopID: progress.loopID,
          operationID: id(),
        },
        {
          ...create,
          target_id: a.target_id,
          target_revision: 1,
          change: "partial",
          source_event_ids: [progress.eventID],
          source_quote: "first ordinary part done; second remains",
          residual_scope: "second part",
        },
      );
      assert.equal(b.state, "OPEN");
      assert.equal(b.post_state.progress, "PARTIAL");
      assert.equal(
        b.post_state.last_activity_at,
        app.store.eventById(progress.eventID)!.occurred_at,
      );
      const cs = app.store.get<Consciousness>(
        "Consciousness",
        app.host.session.consciousness_id,
      );
      const legacy: WorkItem = stored({
        ...active("Legacy imported topic"),
        item_id: id(),
        source_refs: [app.store.put("legacy source")],
        last_activity_at: null,
      });
      app.store.commit([revise(cs, { items: [...cs.items, legacy] })]);
      const page = queryMemoryState(app.store, app.host.sessionID, {
        target_id: legacy.item_id,
      }) as { results: { legacy_linkage: string }[] };
      assert.equal(page.results[0].legacy_linkage, "unresolved");
      assert.equal(
        memoryItems(
          app.store,
          app.store.get<Consciousness>(
            "Consciousness",
            app.host.session.consciousness_id,
          ),
        ).find((i) => i.item_id === legacy.item_id)!.last_activity_at,
        null,
      );
    },
    summaryStream(),
  );
});

test("source-free summary reconciliation cannot refresh a target or manufacture a new one", async () => {
  await fixture(
    async ({ app }) => {
      const source = app.store.put([
        { role: "user", content: "stable constraint" },
      ]);
      const frozen = app.store.get<Consciousness>(
        "Consciousness",
        app.host.session.consciousness_id,
      );
      const item: WorkItem = {
        ...active("Stable constraint"),
        item_id: stableID("fixture-item"),
        source_refs: [source],
        last_activity_at: now(),
        revision: 1,
        state: "OPEN",
      };
      app.store.commit([revise(frozen, { items: [item] })]);
      const current = app.store.get<Consciousness>(
        "Consciousness",
        app.host.session.consciousness_id,
      );
      const plan = createSummaryPlan({
        model,
        refs: [source],
        items: [item],
        commitments: [],
        sources: [],
      });
      assert.equal(plan.chunks.length, 1);
      assert(plan.chunks[0].startsWith("No new source messages"));
      let calls = 0;
      const result = await runSummary({
        store: app.store,
        model,
        stream: (m, c) => {
          calls++;
          const body = packet(c);
          assert.equal(body.previous_items[0].item_id, item.item_id);
          return replyStream(
            [
              {
                type: "text",
                text: JSON.stringify({
                  items: [
                    {
                      ...item,
                      summary: "Stable constraint (paraphrased check)",
                      constraints: ["stable constraint"],
                    },
                  ],
                }),
              },
            ],
            m,
          );
        },
        sessionID: app.host.sessionID,
        loopID: id(),
        consciousnessRevision: current.revision,
        refs: [source],
        plan,
        commitments: [],
        candidate: { items: [item], completed: 0 },
        checkpoint: () => {},
      });
      assert.equal(calls, 1);
      assert.equal(result.items[0].last_activity_at, item.last_activity_at);
      const merged = mergeMemoryCandidate(
        app.store,
        current,
        current,
        result.items,
        [],
      );
      app.store.commit([...merged.records, revise(current, merged.patch)]);
      const after = app.store.get<Consciousness>(
        "Consciousness",
        app.host.session.consciousness_id,
      );
      assert.equal(after.items.length, 1);
      assert.equal(after.items[0].item_id, item.item_id);
      assert.equal(after.items[0].last_activity_at, item.last_activity_at);
    },
    summaryStream(),
  );
});
