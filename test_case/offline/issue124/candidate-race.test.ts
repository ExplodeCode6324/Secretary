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
  applyMemoryDelta,
  type Delta,
} from "../../../src/pi_secretary/src/memory-state.ts";
import type {
  CompactionJob,
  Consciousness,
  Input,
  MemoryDeltaReceipt,
  MemoryExtractionJob,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import { id, now, revise } from "../../../src/pi_secretary/src/store.ts";

const model = { ...fixtureModel, contextWindow: 120_000, maxTokens: 8192 };
// The stream helper exposes both a visibility promise and a release gate.
function control() {
  let armed = false;
  let signal!: () => void;
  let release!: () => void;
  let opened = false;
  const entered = new Promise<void>((resolve) => (signal = resolve));
  const released = new Promise<void>((resolve) => (release = resolve));
  return {
    arm: () => (armed = true),
    entered,
    release: () => {
      opened = true;
      release();
    },
    async hold() {
      signal();
      await released;
      return opened;
    },
    get armed() {
      return armed;
    },
  };
}
const item = (summary: string): WorkItem => ({
  item_id: id(),
  tier: "ACTIVE",
  summary,
  goals: [],
  constraints: [],
  decisions: [],
  open_questions: [],
  unfulfilled_commitments: [],
  task_refs: [],
  source_refs: [],
  last_activity_at: null,
  pending_owner: "MAIN",
});
async function fixture(
  run: (f: {
    app: App;
    accept: (text: string) => { loopID: string; eventID: string };
  }) => Promise<void>,
  stream: StreamFn,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue124-race-"));
  const app = await App.open(dir, { model, stream });
  const accept = (text: string) => {
    app.host.accept(text);
    const input = app.store
      .indexed<Input>("Input", "session_id", [app.host.sessionID])
      .at(-1)!;
    const loopID = id();
    app.store.commit([revise(input, { state: "CLAIMED", loop_id: loopID })]);
    return {
      loopID,
      eventID: app.store.inputAcceptedEventIDs(input.id)[0],
    };
  };
  try {
    await run({ app, accept });
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const createItem = (
  app: App,
  accept: (text: string) => { loopID: string; eventID: string },
  text: string,
  kind: "item" | "commitment" = "item",
) => {
  const source = accept(text);
  const delta: Delta = {
    target_kind: kind,
    target_revision: 0,
    change: "create",
    source_event_ids: [source.eventID],
    source_quote: text,
    interpretation: "explicit item request",
    obligation_scope: text,
    text,
  };
  return {
    source,
    delta,
    result: applyMemoryDelta(
      app.store,
      {
        sessionID: app.host.sessionID,
        loopID: source.loopID,
        operationID: id(),
      },
      delta,
    ),
  };
};
const commitDelta = (
  app: App,
  source: { loopID: string; eventID: string },
  delta: Delta,
) =>
  applyMemoryDelta(
    app.store,
    { sessionID: app.host.sessionID, loopID: source.loopID, operationID: id() },
    delta,
  );
const latestJob = (app: App, mode = "WORKING_MEMORY") =>
  app.store
    .all<CompactionJob>("CompactionJob")
    .filter((j) => j.mode === mode)
    .at(-1)!;

test("in-flight summary candidate merges after an unrelated bookkeeping revision", async () => {
  const summary = control();
  const stream: StreamFn = async (m, c, o) => {
    const system = contentText(c.messages[0].content);
    if (system.includes("COMMITMENT_EXTRACTION:"))
      return replyStream([{ type: "text", text: '{"quotes":[]}' }], m);
    if (system.includes("CONSCIOUSNESS:")) {
      if (summary.armed) await summary.hold();
      const packet = JSON.parse(
        contentText(c.messages.findLast((x) => x.role === "user")!.content),
      );
      const previous: WorkItem[] = packet.previous_items ?? [];
      const proposed = previous.length
        ? previous.map((value) => ({
            ...value,
            summary: value.summary + " (checked)",
          }))
        : [
            (() => {
              const fresh = { ...item("Bookkeeping race topic") } as {
                item_id?: string;
              };
              delete fresh.item_id;
              return fresh;
            })(),
          ];
      return replyStream(
        [{ type: "text", text: JSON.stringify({ items: proposed }) }],
        m,
      );
    }
    return replyStream([{ type: "text", text: "ok" }], m);
  };
  await fixture(async ({ app, accept }) => {
    createItem(app, accept, "bookkeeping race obligation");
    app.host.accept("New source needed for a summary.");
    await app.host.drain();
    summary.arm();
    const running = app.host.compact();
    await summary.entered;
    const cs = app.store.get<Consciousness>(
      "Consciousness",
      app.host.session.consciousness_id,
    );
    const before = cs.revision;
    app.store.commit([revise(cs, { memory_updated_at: now() })]);
    assert.equal(
      app.store.get<Consciousness>(
        "Consciousness",
        app.host.session.consciousness_id,
      ).revision,
      before + 1,
      "unrelated bookkeeping bumps only the Store/Global revision",
    );
    summary.release();
    await running;
    const job = latestJob(app);
    assert.equal(job.state, "COMMITTED", job.validation_errors.join("\n"));
    assert.equal(job.progress_ref !== null, true);
    const after = app.store.get<Consciousness>(
      "Consciousness",
      app.host.session.consciousness_id,
    );
    assert(
      after.items.some((value) => value.summary.endsWith("(checked)")),
      "candidate still merged despite unrelated revision",
    );
    assert.equal(
      after.items.find((value) => value.summary.endsWith("(checked)"))!
        .last_activity_at,
      app.store.eventById(
        app.store
          .all<MemoryDeltaReceipt>("MemoryDeltaReceipt")
          .find((r) => r.change === "create")!.source_event_ids[0],
      )!.occurred_at,
      "paraphrase merge did not refresh activity",
    );
  }, stream);
});

test("in-flight summary candidate cannot overwrite a terminal delta committed while paused", async () => {
  const summary = control();
  const stream: StreamFn = async (m, c, o) => {
    const system = contentText(c.messages[0].content);
    if (system.includes("COMMITMENT_EXTRACTION:"))
      return replyStream([{ type: "text", text: '{"quotes":[]}' }], m);
    if (system.includes("CONSCIOUSNESS:")) {
      if (summary.armed) await summary.hold();
      const packet = JSON.parse(
        contentText(c.messages.findLast((x) => x.role === "user")!.content),
      );
      const previous: WorkItem[] = packet.previous_items ?? [];
      return replyStream(
        [
          {
            type: "text",
            text: JSON.stringify({
              items: previous.map((value) => ({
                ...value,
                summary: value.summary,
              })),
            }),
          },
        ],
        m,
      );
    }
    return replyStream([{ type: "text", text: "ok" }], m);
  };
  await fixture(async ({ app, accept }) => {
    const created = createItem(app, accept, "paused summary target");
    app.host.accept(
      "A later summary source that must not outrun the terminal delta.",
    );
    await app.host.drain();
    summary.arm();
    const running = app.host.compact();
    await summary.entered;
    const finish = accept("finish the paused summary target");
    const completed = commitDelta(app, finish, {
      ...created.delta,
      target_id: created.result.target_id,
      target_revision: 1,
      change: "complete",
      source_event_ids: [finish.eventID],
      source_quote: "finish the paused summary target",
    });
    assert.equal(completed.state, "COMPLETED");
    summary.release();
    await running;
    const job = latestJob(app);
    assert.equal(job.state, "COMMITTED", job.validation_errors.join("\n"));
    const cs = app.store.get<Consciousness>(
      "Consciousness",
      app.host.session.consciousness_id,
    );
    const target = cs.items.find(
      (value) => value.item_id === created.result.target_id,
    )!;
    assert.equal(target.state, "COMPLETED");
    assert.equal(target.revision, 2);
    assert.equal(
      target.last_activity_at,
      app.store.eventById(finish.eventID)!.occurred_at,
      "summary merge did not refresh or overwrite activity",
    );
    const receipts = app.store
      .all<MemoryDeltaReceipt>("MemoryDeltaReceipt")
      .filter((r) => r.target_id === created.result.target_id);
    assert.equal(receipts.length, 2);
  }, stream);
});

test("delayed extraction merge retains a commitment cancelled while its call was paused", async () => {
  const extraction = control();
  const stream: StreamFn = async (m, c, o) => {
    const system = contentText(c.messages[0].content);
    if (system.includes("COMMITMENT_EXTRACTION:")) {
      if (extraction.armed) await extraction.hold();
      return replyStream(
        [
          {
            type: "text",
            text: JSON.stringify({
              quotes: ["send the synthetic report after review"],
            }),
          },
        ],
        m,
      );
    }
    if (system.includes("CONSCIOUSNESS:"))
      return replyStream(
        [
          {
            type: "text",
            text: JSON.stringify({
              items: [
                {
                  ...item("Extraction race topic"),
                  item_id: undefined,
                },
              ],
            }),
          },
        ],
        m,
      );
    return replyStream([{ type: "text", text: "ok" }], m);
  };
  await fixture(async ({ app, accept }) => {
    const text = "send the synthetic report after review";
    const created = createItem(app, accept, text, "commitment");
    app.host.accept("Please send the synthetic report after review. " + text);
    await app.host.drain();
    extraction.arm();
    const running = app.host.compact();
    // Extraction is enqueued by summary and drained inside compact; the hold
    // starts at its first model call.
    await extraction.entered;
    const cancel = accept("cancel the synthetic report request");
    commitDelta(app, cancel, {
      ...created.delta,
      target_id: created.result.target_id,
      target_revision: 1,
      change: "cancel",
      source_event_ids: [cancel.eventID],
      source_quote: "cancel the synthetic report request",
    });
    extraction.release();
    await running;
    const cs = app.store.get<Consciousness>(
      "Consciousness",
      app.host.session.consciousness_id,
    );
    const ledger = cs.commitments ?? [];
    assert.equal(
      ledger.filter((c) => c.text === text).length,
      1,
      "no duplicate commitment from the delayed extraction",
    );
    assert.equal(
      ledger.find((c) => c.id === created.result.target_id)!.state,
      "CANCELLED",
    );
    const job = app.store
      .all<MemoryExtractionJob>("MemoryExtractionJob")
      .at(-1)!;
    assert.equal(job.state, "SUCCEEDED");
    assert.equal(job.merged, true);
    const saved = app.store.read<{
      commitments: { id: string; state: string }[];
      unresolved_reason: string | null;
    }>(job.candidate_ref!);
    assert.equal(
      saved.commitments.find((c) => c.id === created.result.target_id)!.state,
      "CANCELLED",
    );
  }, stream);
});

test("late reworded extraction uses real journal cuts and cannot recreate a closed Main target", async () => {
  const extraction = control();
  const stream: StreamFn = async (m, c, o) => {
    const system = contentText(c.messages[0].content);
    if (system.includes("COMMITMENT_EXTRACTION:")) {
      if (extraction.armed) await extraction.hold();
      return replyStream(
        [
          {
            type: "text",
            text: JSON.stringify({
              quotes: ["send the synthetic report after review"],
            }),
          },
        ],
        m,
      );
    }
    if (system.includes("CONSCIOUSNESS:"))
      return replyStream(
        [
          {
            type: "text",
            text: JSON.stringify({
              items: [
                {
                  ...item("Extraction race topic"),
                  item_id: undefined,
                },
              ],
            }),
          },
        ],
        m,
      );
    return replyStream([{ type: "text", text: "ok" }], m);
  };
  await fixture(async ({ app, accept }) => {
    const text = "deliver the report after approval";
    const created = createItem(app, accept, text, "commitment");
    app.host.accept("Please send the synthetic report after review. " + text);
    await app.host.drain();
    extraction.arm();
    const running = app.host.compact();
    // Extraction is enqueued by summary and drained inside compact; the hold
    // starts at its first model call.
    await extraction.entered;
    const cancel = accept("cancel the synthetic report request");
    commitDelta(app, cancel, {
      ...created.delta,
      target_id: created.result.target_id,
      target_revision: 1,
      change: "cancel",
      source_event_ids: [cancel.eventID],
      source_quote: "cancel the synthetic report request",
    });
    extraction.release();
    await running;
    const cs = app.store.get<Consciousness>(
      "Consciousness",
      app.host.session.consciousness_id,
    );
    const ledger = cs.commitments ?? [];
    assert.equal(
      ledger.length,
      1,
      "late differently-worded quote must not become a new OPEN obligation",
    );
    assert.equal(
      ledger.filter((c) => c.text === text).length,
      1,
      "no duplicate commitment from the delayed extraction",
    );
    assert.equal(
      ledger.find((c) => c.id === created.result.target_id)!.state,
      "CANCELLED",
    );
    const job = app.store
      .all<MemoryExtractionJob>("MemoryExtractionJob")
      .at(-1)!;
    assert(job.source_event_ids.length > 0);
    assert(
      job.source_event_ids.every(
        (eventID) =>
          app.store.eventById(eventID)?.event_type === "main.message",
      ),
    );
    assert.equal(
      app.store.eventById(cancel.eventID)?.event_type,
      "input.accepted",
    );
    assert(
      job.source_end_sequence < app.store.eventById(cancel.eventID)!.sequence,
    );
    assert.equal(job.state, "SUCCEEDED");
    assert.equal(job.merged, true);
    const saved = app.store.read<{
      commitments: { id: string; state: string }[];
      unresolved_reason: string | null;
    }>(job.candidate_ref!);
    assert.equal(
      saved.commitments.find((c) => c.id === created.result.target_id)!.state,
      "CANCELLED",
    );
  }, stream);
});

test("late summary new identity is deferred using the real message/input sequence cut", async () => {
  const summary = control();
  const stream: StreamFn = async (m, c, o) => {
    const system = contentText(c.messages[0].content);
    if (system.includes("COMMITMENT_EXTRACTION:"))
      return replyStream([{ type: "text", text: '{"quotes":[]}' }], m);
    if (system.includes("CONSCIOUSNESS:")) {
      if (summary.armed) await summary.hold();
      const packet = JSON.parse(
        contentText(c.messages.findLast((x) => x.role === "user")!.content),
      );
      const previous: WorkItem[] = packet.previous_items ?? [];
      return replyStream(
        [
          {
            type: "text",
            text: JSON.stringify({
              items: [
                ...previous.map((value) => ({
                  ...value,
                  summary: value.summary,
                })),
                ...(summary.armed
                  ? [{ ...item("late shadow target"), item_id: undefined }]
                  : []),
              ],
            }),
          },
        ],
        m,
      );
    }
    return replyStream([{ type: "text", text: "ok" }], m);
  };
  await fixture(async ({ app, accept }) => {
    const created = createItem(app, accept, "paused summary target");
    app.host.accept(
      "A later summary source that must not outrun the terminal delta.",
    );
    await app.host.drain();
    summary.arm();
    const running = app.host.compact();
    await summary.entered;
    const finish = accept("finish the paused summary target");
    const completed = commitDelta(app, finish, {
      ...created.delta,
      target_id: created.result.target_id,
      target_revision: 1,
      change: "complete",
      source_event_ids: [finish.eventID],
      source_quote: "finish the paused summary target",
    });
    assert.equal(completed.state, "COMPLETED");
    summary.release();
    await running;
    const job = latestJob(app);
    assert.equal(job.state, "COMMITTED", job.validation_errors.join("\n"));
    const cs = app.store.get<Consciousness>(
      "Consciousness",
      app.host.session.consciousness_id,
    );
    const target = cs.items.find(
      (value) => value.item_id === created.result.target_id,
    )!;
    assert(!cs.items.some((i) => i.summary === "late shadow target"));
    const pending = app.store.read<{ unresolved_item_ids: string[] }>(
      job.candidate_ref!,
    );
    assert.equal(pending.unresolved_item_ids.length, 1);
    assert(
      job.source_event_ids.every(
        (eventID) =>
          app.store.eventById(eventID)?.event_type === "main.message",
      ),
    );
    assert.equal(
      app.store.eventById(finish.eventID)?.event_type,
      "input.accepted",
    );
    assert(
      job.source_end_sequence! < app.store.eventById(finish.eventID)!.sequence,
    );
    assert.equal(target.state, "COMPLETED");
    assert.equal(target.revision, 2);
    assert.equal(
      target.last_activity_at,
      app.store.eventById(finish.eventID)!.occurred_at,
      "summary merge did not refresh or overwrite activity",
    );
    const receipts = app.store
      .all<MemoryDeltaReceipt>("MemoryDeltaReceipt")
      .filter((r) => r.target_id === created.result.target_id);
    assert.equal(receipts.length, 2);
  }, stream);
});
