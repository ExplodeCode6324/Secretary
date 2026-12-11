import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  Store,
  base,
  id,
  revise,
  now,
} from "../../../src/pi_secretary/src/store.ts";
import type {
  Consciousness,
  Input,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  applyMemoryDelta,
  queryMemoryState,
  recoveredMemoryDelta,
  type Delta,
} from "../../../src/pi_secretary/src/memory-state.ts";
import { canonicalHeader } from "../../../src/pi_secretary/src/context-projection.ts";

async function fixture(
  body: (f: {
    store: Store;
    cs: () => Consciousness;
    source: (text: string) => { loopID: string; eventID: string; at: string };
    restart: () => Promise<Store>;
    sessionID: string;
  }) => Promise<void>,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue124-state-"));
  let store = await Store.open(dir);
  const sessionID = id(),
    csID = id();
  store.commit([
    {
      ...base(sessionID),
      schema_version: 1,
      record_type: "Session",
      state: "IDLE",
      owner_epoch: store.epoch,
      active_loop_id: null,
      claimed_input_ids: [],
      last_context_id: null,
      consciousness_id: csID,
      last_journal_seq: 0,
      recovery_error: null,
    },
    {
      ...base(csID),
      schema_version: 1,
      record_type: "Consciousness",
      session_id: sessionID,
      items: [],
      pending_raw_refs: [],
      covered_event_ids: [],
      last_job_id: null,
    },
  ]);
  const source = (text: string) => {
    const loopID = id();
    const input: Input = {
      ...base(),
      schema_version: 1,
      record_type: "Input",
      session_id: sessionID,
      dedupe_key: id(),
      producer: "MASTER",
      state: "ACCEPTED",
      payload: store.put(text, "text/plain"),
      loop_id: null,
      received_at: now(),
      feedback_id: null,
    };
    const event = store.event(
      "input.accepted",
      input,
      { session_id: sessionID, task_id: null, execution_id: null },
      "MASTER_UI",
    );
    store.commit([input], [event]);
    store.commit([revise(input, { state: "CLAIMED", loop_id: loopID })]);
    return { loopID, eventID: event.event_id, at: event.occurred_at };
  };
  try {
    await body({
      store,
      cs: () => store.get<Consciousness>("Consciousness", csID),
      source,
      sessionID,
      restart: async () => {
        await store.close();
        store = await Store.open(dir);
        return store;
      },
    });
  } finally {
    await store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const create = (
  eventID: string,
  kind: Delta["target_kind"] = "commitment",
): Delta => ({
  target_kind: kind,
  target_revision: 0,
  change: "create",
  source_event_ids: [eventID],
  source_quote: "prepare two parts",
  interpretation: "Master asks for both parts",
  obligation_scope: "both parts",
  text: "prepare two parts",
});

test("general commitment partial/terminal state is atomic, replay-safe and survives restart without a summary", async () =>
  fixture(async (f) => {
    const source = f.source("prepare two parts"),
      operationID = id();
    const a = applyMemoryDelta(
      f.store,
      { sessionID: f.sessionID, loopID: source.loopID, operationID },
      create(source.eventID),
    );
    assert.equal(a.state, "OPEN");
    assert.equal(f.cs().last_job_id, null);
    const progress = f.source("first part is done; second remains");
    const partial: Delta = {
      ...create(progress.eventID),
      target_id: a.target_id,
      target_revision: 1,
      change: "partial",
      source_quote: "first part is done; second remains",
      residual_scope: "second part",
    };
    const b = applyMemoryDelta(
      f.store,
      { sessionID: f.sessionID, loopID: progress.loopID, operationID: id() },
      partial,
    );
    assert.equal(b.state, "OPEN");
    assert.equal(b.post_state.progress, "PARTIAL");
    const done = f.source("both parts done");
    const close: Delta = {
      ...partial,
      target_revision: 2,
      change: "complete",
      source_event_ids: [done.eventID],
      source_quote: "both parts done",
      residual_scope: "",
    };
    const op = id();
    const c = applyMemoryDelta(
      f.store,
      { sessionID: f.sessionID, loopID: done.loopID, operationID: op },
      close,
    );
    assert.equal(c.state, "COMPLETED");
    assert.equal(c.post_state.last_activity_at, done.at);
    const before = f.store.sequence;
    assert.deepEqual(recoveredMemoryDelta(f.store, f.sessionID, op, close), c);
    assert.equal(f.store.sequence, before);
    assert.throws(
      () =>
        recoveredMemoryDelta(f.store, f.sessionID, op, {
          ...close,
          change: "cancel",
        }),
      /OPERATION_CONFLICT/,
    );
    const store = await f.restart();
    assert.deepEqual(recoveredMemoryDelta(store, f.sessionID, op, close), c);
    assert.equal(f.cs().commitments?.[0].state, "COMPLETED");
  }));

test("ordinary item retains host identity and next-header projection, rejects stale or cross-batch sources", async () =>
  fixture(async (f) => {
    const source = f.source("prepare two parts");
    const a = applyMemoryDelta(
      f.store,
      { sessionID: f.sessionID, loopID: source.loopID, operationID: id() },
      create(source.eventID, "item"),
    );
    const done = f.source("cancel both parts");
    const cancel: Delta = {
      ...create(done.eventID, "item"),
      target_id: a.target_id,
      target_revision: 1,
      change: "cancel",
      source_quote: "cancel both parts",
    };
    const b = applyMemoryDelta(
      f.store,
      { sessionID: f.sessionID, loopID: done.loopID, operationID: id() },
      cancel,
    );
    assert.equal(f.cs().items[0].item_id, a.target_id);
    assert(canonicalHeader(f.cs()).includes("CANCELLED"));
    assert.equal(f.cs().maintenance_version, undefined);
    assert.equal(b.revision, 2);
    assert.throws(
      () =>
        applyMemoryDelta(
          f.store,
          { sessionID: f.sessionID, loopID: source.loopID, operationID: id() },
          cancel,
        ),
      /SOURCE_OUTSIDE_ACTIVE_BATCH/,
    );
    assert.throws(
      () =>
        applyMemoryDelta(
          f.store,
          { sessionID: f.sessionID, loopID: done.loopID, operationID: id() },
          cancel,
        ),
      /REVISION_CONFLICT/,
    );
    const reminder = f.source("prepare two parts");
    assert.throws(
      () =>
        applyMemoryDelta(
          f.store,
          {
            sessionID: f.sessionID,
            loopID: reminder.loopID,
            operationID: id(),
          },
          {
            ...cancel,
            target_revision: 2,
            change: "progress",
            source_event_ids: [reminder.eventID],
            source_quote: "prepare two parts",
          },
        ),
      /TERMINAL_TARGET/,
    );
  }));

test("thirteen open obligations remain readable and cancellable through bounded nonmutating lookup", async () =>
  fixture(async (f) => {
    const source = f.source("prepare two parts");
    const ids: string[] = [];
    for (let i = 0; i < 13; i++)
      ids.push(
        applyMemoryDelta(
          f.store,
          { sessionID: f.sessionID, loopID: source.loopID, operationID: id() },
          { ...create(source.eventID), text: `prepare two parts ${i}` },
        ).target_id,
      );
    assert.equal(f.cs().commitments?.length, 13);
    assert.equal(f.cs().commitment_projection?.length, 12);
    assert(Buffer.byteLength(canonicalHeader(f.cs())) < 32768);
    const seq = f.store.sequence;
    const page = queryMemoryState(f.store, f.sessionID, { limit: 10 });
    assert.equal(page.results.length, 10);
    assert.equal(page.total, 13);
    assert.equal(
      queryMemoryState(f.store, f.sessionID, {
        cursor: page.next_cursor!,
        limit: 10,
      }).results.length,
      3,
    );
    assert.equal(f.store.sequence, seq);
    const done = f.source("cancel both parts");
    applyMemoryDelta(
      f.store,
      { sessionID: f.sessionID, loopID: done.loopID, operationID: id() },
      {
        ...create(done.eventID),
        target_id: ids[12],
        target_revision: 1,
        change: "cancel",
        source_quote: "cancel both parts",
      },
    );
    assert.equal(f.cs().memory_projection?.commitments_open, 12);
    assert.throws(
      () =>
        queryMemoryState(f.store, f.sessionID, { cursor: page.next_cursor! }),
      /STALE_CURSOR/,
    );
  }));

test("one sourced creation deduplicates distinct tool operations and failed atomic commit leaves no authority", async () =>
  fixture(async (f) => {
    const source = f.source("prepare two parts");
    const delta = create(source.eventID, "item");
    const context = {
      sessionID: f.sessionID,
      loopID: source.loopID,
      operationID: id(),
    };
    const before = [f.store.sequence, f.store.eventSequence, f.store.digest];
    const commit = f.store.commit.bind(f.store);
    f.store.commit = (() => {
      throw Error("INJECTED_BEFORE_COMMIT");
    }) as typeof f.store.commit;
    assert.throws(
      () => applyMemoryDelta(f.store, context, delta),
      /INJECTED_BEFORE_COMMIT/,
    );
    assert.deepEqual(
      [f.store.sequence, f.store.eventSequence, f.store.digest],
      before,
    );
    assert.equal(f.store.all("MemoryItemState").length, 0);
    assert.equal(f.store.all("MemoryDeltaReceipt").length, 0);
    f.store.commit = commit;
    const result = applyMemoryDelta(f.store, context, delta);
    const committed = f.store.sequence;
    assert.deepEqual(
      applyMemoryDelta(f.store, { ...context, operationID: id() }, delta),
      result,
    );
    assert.equal(f.store.sequence, committed);
  }));
