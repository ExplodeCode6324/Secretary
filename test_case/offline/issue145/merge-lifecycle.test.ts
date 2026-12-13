import test from "node:test";
import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import { canonicalHeader } from "../../../src/pi_secretary/src/context-projection.ts";
import type {
  Input,
  Feedback,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  applyMemoryDelta,
  MEMORY_LIMITS,
  recoveredMemoryDelta,
  type Delta,
} from "../../../src/pi_secretary/src/memory-state.ts";
import {
  fixtureModel,
  fixtureStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  countStream,
  memory,
  summaryReply,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";
import { deltas } from "./helpers/wp4.ts";

const messageText = (m: unknown) =>
  contentText((m as { content: Parameters<typeof contentText>[0] }).content);
const scope = "Check both drafts. Keep the signed copy.";
const stop = "Cancel checking both drafts.";
const tail =
  "Reinstate the second draft only. Wait for my notice before starting.";
const common = {
  target_kind: "item",
  obligation_scope: scope,
  interpretation: "Master explicitly changed the draft review",
} as const;

test("Main retries a narrowed reinstatement on the same ID, publishes its waiting condition once and retains it across restart", async () => {
  let active: StreamFn = fixtureStream;
  await withApp(
    "issue145-reopen-",
    (...args) => active(...args),
    async (f) => {
      const { app } = f;
      const submit = async (message: string, updates: Partial<Delta>[]) => {
        const input = app.host.accept(message);
        const source_event_ids = app.store.inputAcceptedEventIDs(input.id);
        const run = countStream({
          main: (_, n) =>
            n <= updates.length
              ? [
                  {
                    type: "toolCall",
                    id: id(),
                    name: "memory_update",
                    arguments: {
                      ...common,
                      source_event_ids,
                      source_quote: message,
                      ...updates[n - 1],
                    },
                  },
                ]
              : textReply("Recorded"),
        });
        // Install the script before draining the accepted batch.
        active = run.stream;
        await app.host.drain();
        assert.equal(run.counts.main, updates.length + 1);
        return run.calls
          .filter((c) => c.role === "main")
          .slice(1)
          .map((c) => messageText(c.messages.at(-1)));
      };
      await submit(scope, [
        { change: "create", target_revision: 0, text: scope },
      ]);
      const original = memory(app).items[0];
      const target_id = original.item_id;
      await submit(stop, [{ change: "cancel", target_id, target_revision: 1 }]);
      const reopen = {
        change: "reopen",
        target_id,
        target_revision: 2,
        source_quote: tail,
      } as const;
      const [mismatch, ignored, success] = await submit(
        "Keep the paper size. " + tail,
        [
          { ...reopen, obligation_scope: "second draft", text: tail },
          { ...reopen, text: tail },
          { ...reopen, reopen_progress: "WAITING" },
        ],
      );
      assert.match(
        mismatch,
        /MEMORY_OBLIGATION_SCOPE_MISMATCH.*same target ID.*reopen_progress/,
      );
      assert.match(ignored, /MEMORY_REOPEN_TEXT.*without text/);
      const item = JSON.parse(success).post_state;
      assert.equal(item.item_id, target_id);
      assert.equal(item.state, "OPEN");
      assert.equal(item.progress, "WAITING");
      assert.equal(item.obligation_scope, scope);
      assert.equal(item.residual_scope, tail);
      assert.equal(item.summary, scope);
      assert.deepEqual(item.source_refs, original.source_refs);
      assert.equal(item.revision, 3);
      assert.equal(app.store.all("MemoryItemState").length, 1);
      assert.equal(app.store.all("TaskPlan").length, 0);
      assert.deepEqual(
        deltas(app).map((r) => r.change),
        ["create", "cancel", "reopen"],
      );
      const receipt = deltas(app).at(-1)!;
      assert.equal(receipt.origin, "MAIN");
      assert.equal(receipt.actor, "MAIN");
      assert.deepEqual(item.source_event_ids, receipt.source_event_ids);
      const source = app.store.eventById(receipt.source_event_ids[0])!;
      assert.equal(item.last_source_sequence, source.sequence);
      assert.equal(item.semantic_at, source.occurred_at);
      // A fresh domain has no versioned header until ordinary maintenance.
      active = countStream({
        summary: () =>
          summaryReply([
            {
              item_id: target_id,
              tier: "ACTIVE",
              summary: tail,
              goals: [],
              constraints: [],
              decisions: [],
              open_questions: [],
              unfulfilled_commitments: [],
              task_refs: [],
              pending_owner: "MAIN",
            },
          ]),
      }).stream;
      await app.host.compact();
      const compacted = memory(app);
      assert.equal(compacted.maintenance_version, 3);
      assert.equal(compacted.items.length, 1);
      assert.equal(compacted.items[0].item_id, target_id);
      assert.equal(compacted.items[0].progress, "WAITING");
      assert.equal(compacted.items[0].residual_scope, tail);
      assert.equal(compacted.items[0].obligation_scope, scope);
      assert.deepEqual(
        compacted.items[0].source_event_ids,
        item.source_event_ids,
      );
      const next = countStream({ main: () => textReply("No action.") });
      const restarted = await f.restart(next.stream);
      const { store, host } = restarted;
      const before = store.sequence;
      const payload = store.read<Delta>(receipt.payload_ref!);
      const recover = (d: Delta) =>
        recoveredMemoryDelta(store, host.sessionID, receipt.operation_id, d);
      assert.deepEqual(recover(payload), JSON.parse(success));
      assert.throws(
        () => recover({ ...payload, reopen_progress: "PARTIAL" }),
        /MEMORY_OPERATION_CONFLICT/,
      );
      assert.equal(store.sequence, before);
      const header = canonicalHeader(memory(restarted), store);
      assert(Buffer.byteLength(header) <= MEMORY_LIMITS.headerBytes);
      assert(header.includes(tail));
      host.accept("What is still pending?");
      await host.drain();
      assert(
        next.calls
          .find((c) => c.role === "main")!
          .messages.some((m) => (m as { content: string }).content === header),
      );
      assert.deepEqual(memory(restarted).items, compacted.items);
    },
    { model: { ...fixtureModel, contextWindow: 200_000 } },
  );
});

test("a scoped reopen needs one new quoted Master source and cannot consume a stale cancellation, Task or unrelated event", () =>
  withApp("issue145-reopen-negative-", fixtureStream, async ({ app }) => {
    const { host, store } = app;
    const loopID = id();
    const claim = (input: Input) => {
      store.commit([revise(input, { state: "CLAIMED", loop_id: loopID })]);
      return store.inputAcceptedEventIDs(input.id)[0];
    };
    const accept = (text: string) =>
      claim(store.get<Input>("Input", host.accept(text).id));
    const apply = (d: Delta) =>
      applyMemoryDelta(
        store,
        { sessionID: host.sessionID, loopID, operationID: id() },
        d,
      );
    const orig = accept(scope);
    const { target_id } = apply({
      ...common,
      change: "create",
      target_revision: 0,
      text: scope,
      source_quote: scope,
      source_event_ids: [orig],
    });
    const cancel: Delta = {
      ...common,
      target_id,
      change: "cancel",
      target_revision: 1,
      source_quote: stop,
      source_event_ids: [accept(stop)],
    };
    apply(cancel);
    const quote = "Restore the second draft only.";
    const fresh = accept(quote);
    const unrelated = accept("No change to paper.");
    const task = app.scheduler.propose(
      "Check a separate document",
      id(),
      host.sessionID,
      { acceptance: ["report"] },
    );
    app.scheduler.tick();
    await app.scheduler.idle();
    host.deliverFeedback();
    const report = store
      .all<Feedback>("Feedback")
      .find((r) => r.task_id === task.id && r.kind === "RESULT")!;
    const taskEvent = claim(
      store.all<Input>("Input").find((i) => i.feedback_id === report.id)!,
    );
    const reopen: Delta = {
      ...common,
      target_id,
      target_revision: 2,
      change: "reopen",
      reopen_progress: "PARTIAL",
      source_quote: quote,
      source_event_ids: [fresh],
    };
    const seq = store.sequence;
    const reject = (patch: Partial<Delta>, reason: RegExp) =>
      assert.throws(() => apply({ ...reopen, ...patch }), reason);
    reject({ target_revision: 1 }, /REVISION_CONFLICT/);
    reject({ source_event_ids: [orig], source_quote: scope }, /STALE_SOURCE/);
    reject({ source_event_ids: [id()] }, /SOURCE_OUTSIDE_ACTIVE_BATCH/);
    reject(
      {
        source_event_ids: [taskEvent, unrelated],
        source_quote: report.summary,
      },
      /REOPEN_REQUIRES_NEW_MASTER_SOURCE/,
    );
    reject(
      { source_event_ids: [fresh, unrelated], reopen_progress: undefined },
      /REOPEN_REQUIRES_NEW_MASTER_SOURCE/,
    );
    reject({ source_event_ids: [orig, fresh] }, /REOPEN_SCOPE/);
    reject({ change: "waiting", residual_scope: quote }, /INVALID_DELTA/);
    reject(
      { change: "waiting", reopen_progress: undefined, residual_scope: quote },
      /TERMINAL_TARGET/,
    );
    reject({ source_quote: "Restore both" }, /QUOTE_NOT_IN_SOURCE/);
    reject({ residual_scope: "Start immediately" }, /REOPEN_SCOPE/);
    reject({ source_quote: "x".repeat(4001) }, /INVALID_DELTA/);
    assert.equal(store.sequence, seq);
    const result = apply({ ...reopen, residual_scope: quote });
    assert.equal(result.post_state.progress, "PARTIAL");
    assert.equal(result.post_state.residual_scope, quote);
    reject({ target_revision: 3 }, /STALE_SOURCE/);
    apply({ ...cancel, target_revision: 3, source_event_ids: [accept(stop)] });
    const again = "Resume both reviews.";
    const legacy = apply({
      ...common,
      target_id,
      target_revision: 4,
      change: "reopen",
      source_quote: again,
      source_event_ids: [accept(again)],
    });
    assert.equal(legacy.post_state.progress, "NONE");
    assert.equal(legacy.post_state.residual_scope, "");
  }));
