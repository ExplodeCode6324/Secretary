import { conversation } from "../../../src/pi_secretary/src/conversation.ts";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type AgentMessage,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import {
  applyMemoryDelta,
  type Delta,
} from "../../../src/pi_secretary/src/memory-state.ts";
import { canonicalHeader } from "../../../src/pi_secretary/src/context-projection.ts";
import type {
  Consciousness,
  Execution,
  Feedback,
  Input,
  TaskPlan,
} from "../../../src/pi_secretary/src/contracts.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import { interrupted } from "../issue18/helpers.ts";

const model = { ...fixtureModel, contextWindow: 120_000, maxTokens: 8192 };
async function fixture(
  run: (f: {
    app: App;
    accept: (text: string) => {
      loopID: string;
      inputID: string;
      eventID: string;
    };
    memory: () => Consciousness;
    runTask: (
      goal: string,
    ) => Promise<{ task: TaskPlan; execution: Execution; feedback: Feedback }>;
    claimFeedback: (feedback: Feedback) => { loopID: string; eventID: string };
  }) => Promise<void>,
  mainStream?: (app: () => App) => StreamFn,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue124-task-"));
  let app!: App;
  const stream: StreamFn = (m, c, o) => {
    const system = contentText(c.messages[0].content);
    if (system.includes("TASK_EXECUTOR")) return fixtureStream(m, c, o);
    if (
      system.includes("CONSCIOUSNESS:") ||
      system.includes("COMMITMENT_EXTRACTION:")
    )
      return fixtureStream(m, c, o);
    return (mainStream?.(() => app) ?? fixtureStream)(m, c, o);
  };
  app = await App.open(dir, { model, stream });
  const memory = () =>
    app.store.get<Consciousness>(
      "Consciousness",
      app.host.session.consciousness_id,
    );
  const accept = (text: string) => {
    app.host.accept(text);
    const input = app.store
      .indexed<Input>("Input", "session_id", [app.host.sessionID])
      .at(-1)!;
    const loopID = id();
    app.store.commit([revise(input, { state: "CLAIMED", loop_id: loopID })]);
    return {
      loopID,
      inputID: input.id,
      eventID: app.store.inputAcceptedEventIDs(input.id)[0],
    };
  };
  const runTask = async (goal: string) => {
    const task = app.scheduler.propose(goal, id(), app.host.sessionID, {
      acceptance: ["report evidence"],
    });
    app.scheduler.tick();
    await app.scheduler.idle();
    const execution = app.store
      .indexed<Execution>("Execution", "task_id", [task.id])
      .at(-1)!;
    assert.equal(execution.state, "SUCCEEDED");
    app.host.deliverFeedback();
    const feedback = app.store
      .indexed<Feedback>("Feedback", "execution_id", [execution.id])
      .find((f) => f.kind === "RESULT")!;
    assert(feedback, "task result feedback exists");
    const messages = conversation(app);
    assert.equal(
      messages.filter(
        (m) =>
          m.text.includes(`任务反馈 · ${feedback.summary}`) &&
          m.text.includes(execution.id),
      ).length,
      1,
    );
    assert(
      !messages.some((m) => m.text.includes('"feedback_kind"')),
      "internal input anchor is not a second conversation message",
    );
    return { task, execution, feedback };
  };
  const claimFeedback = (feedback: Feedback) => {
    const input = app.store
      .all<Input>("Input")
      .find((i) => i.feedback_id === feedback.id)!;
    assert(input);
    const loopID = id();
    app.store.commit([revise(input, { state: "CLAIMED", loop_id: loopID })]);
    return {
      loopID,
      eventID: app.store.inputAcceptedEventIDs(input.id)[0],
    };
  };
  try {
    await run({ app, accept, memory, runTask, claimFeedback });
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const baseDelta = (
  source: { eventID: string },
  text: string,
  kind: "item" | "commitment" = "commitment",
  extra: Partial<Delta> = {},
): Delta => ({
  target_kind: kind,
  target_revision: 0,
  change: "create",
  source_event_ids: [source.eventID],
  source_quote: text,
  interpretation: "explicit Master scope",
  obligation_scope: "two parts",
  text,
  ...extra,
});
const apply = (app: App, source: { loopID: string }, delta: Delta) =>
  applyMemoryDelta(
    app.store,
    { sessionID: app.host.sessionID, loopID: source.loopID, operationID: id() },
    delta,
  );

test("waiting and partial progress preserve a residual obligation; only explicit scope completion closes it", async () => {
  await fixture(async ({ app, accept, memory }) => {
    const created = accept("prepare both parts and wait for material");
    const a = apply(app, created, baseDelta(created, "prepare both parts"));
    assert.equal(a.state, "OPEN");
    const waiting = accept(
      "waiting for the missing material; first part not started",
    );
    const b = apply(app, waiting, {
      ...baseDelta(
        waiting,
        "waiting for the missing material; first part not started",
      ),
      target_id: a.target_id,
      target_revision: 1,
      change: "waiting",
      residual_scope: "both parts",
    });
    assert.equal(b.state, "OPEN");
    assert.equal(b.post_state.progress, "WAITING");
    const partial = accept("first part delivered; second still remains");
    const c = apply(app, partial, {
      ...baseDelta(partial, "first part delivered; second still remains"),
      target_id: a.target_id,
      target_revision: 2,
      change: "partial",
      residual_scope: "second part",
    });
    assert.equal(c.state, "OPEN");
    assert.equal(c.post_state.progress, "PARTIAL");
    assert.equal(c.post_state.residual_scope, "second part");
    const closeAttempt = accept("close it while a part remains");
    assert.throws(
      () =>
        apply(app, closeAttempt, {
          ...baseDelta(closeAttempt, "close it while a part remains"),
          target_id: a.target_id,
          target_revision: 3,
          change: "complete",
          residual_scope: "second part",
        }),
      /RESIDUAL_OBLIGATION_OPEN/,
    );
    const missingResidual = accept("partial without residual");
    assert.throws(
      () =>
        apply(app, missingResidual, {
          ...baseDelta(missingResidual, "partial without residual"),
          target_id: a.target_id,
          target_revision: 3,
          change: "partial",
        }),
      /RESIDUAL_SCOPE_REQUIRED/,
    );
    const final = accept("both parts are complete");
    const done = apply(app, final, {
      ...baseDelta(final, "both parts are complete"),
      target_id: a.target_id,
      target_revision: 3,
      change: "complete",
    });
    assert.equal(done.state, "COMPLETED");
    assert.equal(
      memory().commitments!.find((x) => x.id === a.target_id)!.state,
      "COMPLETED",
    );
    // An explicit new Master source can genuinely reopen the terminal target.
    const reopen = accept(
      "reopen the obligation: a third part is now required",
    );
    const reopened = apply(app, reopen, {
      ...baseDelta(
        reopen,
        "reopen the obligation: a third part is now required",
      ),
      target_id: a.target_id,
      target_revision: 4,
      change: "reopen",
    });
    assert.equal(reopened.state, "OPEN");
    assert.equal(reopened.post_state.revision, 5);
  });
});

test("one Task success needs a Main residual interpretation and never projects terminal state itself", async () => {
  await fixture(async ({ app, accept, memory, runTask, claimFeedback }) => {
    const first = app.scheduler.propose(
      "Synthetic compound task",
      id(),
      app.host.sessionID,
      {
        acceptance: ["part one"],
      },
    );
    const created = accept("prepare both parts; the first is delegated");
    const a = apply(
      app,
      created,
      baseDelta(
        created,
        "prepare both parts; the first is delegated",
        "commitment",
        {
          task_refs: [first.id],
        },
      ),
    );
    app.scheduler.tick();
    await app.scheduler.idle();
    app.host.deliverFeedback();
    const feedback = app.store
      .all<Feedback>("Feedback")
      .find((f) => f.task_id === first.id && f.kind === "RESULT")!;
    const source = claimFeedback(feedback);
    // Host projection of the Task receipt does not complete the ledger entry.
    assert.equal(
      memory().commitments!.find((c) => c.id === a.target_id)!.state,
      "OPEN",
    );
    // Main interpreting a task source cannot also declare an open residual; a
    // single success must therefore be recorded as partial progress.
    assert.throws(
      () =>
        apply(app, source, {
          ...baseDelta(source, feedback.summary),
          target_id: a.target_id,
          target_revision: 1,
          change: "complete",
          residual_scope: "second part",
        }),
      /TASK_CANNOT_DISCHARGE_SCOPE/,
    );
    const partial = apply(app, source, {
      ...baseDelta(source, feedback.summary),
      target_id: a.target_id,
      target_revision: 1,
      change: "partial",
      residual_scope: "second part",
    });
    assert.equal(partial.state, "OPEN");
    assert.equal(partial.post_state.progress, "PARTIAL");
    const finish = accept("both parts are now complete");
    const done = apply(app, finish, {
      ...baseDelta(finish, "both parts are now complete"),
      target_id: a.target_id,
      target_revision: 2,
      change: "complete",
    });
    assert.equal(done.state, "COMPLETED");
  });
});

test("Task target/scope mismatch and unknown external effects cannot be discharged", async () => {
  await fixture(async ({ app, accept, runTask, claimFeedback }) => {
    const other = app.scheduler.propose(
      "Unrelated task",
      id(),
      app.host.sessionID,
      {
        acceptance: ["unrelated"],
      },
    );
    app.scheduler.tick();
    await app.scheduler.idle();
    const created = accept("prepare both parts under another task");
    const a = apply(
      app,
      created,
      baseDelta(
        created,
        "prepare both parts under another task",
        "commitment",
        {
          task_refs: [other.id],
        },
      ),
    );
    const { task: foreignTask, feedback } = await runTask(
      "Synthetic unrelated task that must not close it",
    );
    assert.notEqual(foreignTask.id, other.id);
    const source = claimFeedback(feedback);
    assert.throws(
      () =>
        apply(app, source, {
          ...baseDelta(source, feedback.summary),
          target_id: a.target_id,
          target_revision: 1,
          change: "complete",
        }),
      /TASK_TARGET_MISMATCH/,
    );
    // A well-formed unknown external effect keeps the obligation unresolved.
    const unknown = interrupted(app);
    const unknownCreated = accept(
      "prepare both parts around an unknown effect",
    );
    const b = apply(
      app,
      unknownCreated,
      baseDelta(
        unknownCreated,
        "prepare both parts around an unknown effect",
        "commitment",
        { task_refs: [unknown.e.task_id] },
      ),
    );
    const unknownClose = accept("the external effect is done; close it");
    assert.throws(
      () =>
        apply(app, unknownClose, {
          ...baseDelta(unknownClose, "the external effect is done; close it"),
          target_id: b.target_id,
          target_revision: 1,
          change: "complete",
        }),
      /MEMORY_UNKNOWN_EFFECT_REQUIRES_RECONCILIATION/,
    );
    assert.equal(
      app.store
        .get<Consciousness>("Consciousness", app.host.session.consciousness_id)
        .commitments!.find((c) => c.id === b.target_id)!.state,
      "OPEN",
    );
  });
});

test("ordinary item create and complete are visible to the same Main loop before any summary", async () => {
  let stage = 0;
  const main: StreamFn = (m, c, o) => {
    const last = c.messages.at(-1)!;
    if (last.role === "toolResult") {
      const body = contentText(last.content);
      assert(body.includes(stage <= 1 ? '"OPEN"' : '"COMPLETED"'), body);
      stage++;
      return replyStream([{ type: "text", text: "Recorded." }], m);
    }
    const app = current!();
    const input = app.store
      .indexed<Input>("Input", "session_id", [app.host.sessionID])
      .findLast((i) => i.state === "CLAIMED")!;
    const text = contentText(last.content);
    const target = app.store.get<Consciousness>(
      "Consciousness",
      app.host.session.consciousness_id,
    ).items[0];
    stage++;
    return replyStream(
      [
        {
          type: "toolCall",
          id: id(),
          name: "memory_update",
          arguments: target
            ? {
                target_kind: "item",
                target_id: target.item_id,
                target_revision: target.revision ?? 1,
                change: "complete",
                source_event_ids: app.store.inputAcceptedEventIDs(input.id),
                source_quote: text.slice(0, 80),
                interpretation: "explicit completion of the ordinary item",
                obligation_scope:
                  target.obligation_scope ?? "same-turn ordinary item",
              }
            : {
                target_kind: "item",
                target_revision: 0,
                change: "create",
                source_event_ids: app.store.inputAcceptedEventIDs(input.id),
                source_quote: text.slice(0, 80),
                interpretation: "explicit ordinary item request",
                obligation_scope: "same-turn ordinary item",
                text: "same-turn ordinary item",
              },
        },
      ],
      m,
    );
  };
  let current: (() => App) | undefined;
  await fixture(
    async ({ app, memory }) => {
      current = () => app;
      app.host.accept("Create the same-turn ordinary item.");
      await app.host.drain();
      assert.equal(memory().items.length, 1);
      assert.equal(memory().items[0].summary, "same-turn ordinary item");
      assert.equal(memory().items[0].state, "OPEN");
      assert(canonicalHeader(memory()).includes("OPEN"));
      app.host.accept("Complete the same-turn ordinary item now.");
      await app.host.drain();
      assert.equal(memory().items[0].state, "COMPLETED");
      assert(canonicalHeader(memory()).includes("COMPLETED"));
      assert.equal(app.store.all("CompactionJob").length, 0);
    },
    () => main,
  );
});

test("normal Main loop consumes a Task feedback Input and commits its scoped completion", async () => {
  let app!: App;
  let targetID = "";
  let summariesBeforeDelta = -1;
  const observed: string[] = [];
  const main: StreamFn = (m, c) => {
    const last = c.messages.at(-1)!;
    if (last.role === "toolResult") {
      observed.push(contentText(last.content));
      assert.equal(
        app.store
          .get<Consciousness>(
            "Consciousness",
            app.host.session.consciousness_id,
          )
          .commitments!.find((x) => x.id === targetID)!.state,
        "COMPLETED",
        "authority is complete before the dependent Main response",
      );
      assert.equal(
        app.store.all("CompactionJob").length,
        summariesBeforeDelta,
        "the tool result needs no intervening summary",
      );
      return replyStream([{ type: "text", text: "Task result recorded." }], m);
    }
    summariesBeforeDelta = app.store.all("CompactionJob").length;
    const input = app.store
      .indexed<Input>("Input", "session_id", [app.host.sessionID])
      .findLast((i) => i.state === "CLAIMED")!;
    const current = app.store
      .get<Consciousness>("Consciousness", app.host.session.consciousness_id)
      .commitments!.find((c) => c.id === targetID)!;
    const feedback = input.feedback_id
      ? app.store.get<Feedback>("Feedback", input.feedback_id)
      : undefined;
    assert(feedback, "the Main loop must see the Task feedback input");
    return replyStream(
      [
        {
          type: "toolCall",
          id: id(),
          name: "memory_update",
          arguments: {
            target_kind: "commitment",
            target_id: targetID,
            target_revision: current.revision ?? 1,
            change: "complete",
            source_event_ids: app.store.inputAcceptedEventIDs(input.id),
            source_quote: feedback.summary,
            interpretation: "the delegated obligation was fully delivered",
            obligation_scope: "two parts",
          },
        },
      ],
      m,
    );
  };
  await fixture(
    async (f) => {
      app = f.app;
      const task = app.scheduler.propose(
        "Synthetic full delivery",
        id(),
        app.host.sessionID,
        {
          acceptance: ["both parts"],
        },
      );
      const created = f.accept(
        "prepare both parts as one delegated obligation",
      );
      const a = apply(
        app,
        created,
        baseDelta(
          created,
          "prepare both parts as one delegated obligation",
          "commitment",
          {
            task_refs: [task.id],
          },
        ),
      );
      targetID = a.target_id;
      app.store.commit([
        revise(app.store.get<Input>("Input", created.inputID), {
          state: "HANDLED",
        }),
      ]);
      app.scheduler.tick();
      await app.scheduler.idle();
      app.host.deliverFeedback();
      await app.host.drain();
      const feedback = app.store
        .all<Feedback>("Feedback")
        .find((fb) => fb.task_id === task.id && fb.kind === "RESULT")!;
      const cs = f.memory();
      const target = cs.commitments!.find((c) => c.id === targetID)!;
      assert.equal(
        target.state,
        "COMPLETED",
        JSON.stringify({
          observed,
          target,
          feedback,
          session: app.host.session.state,
          recovery: app.host.session.recovery_error,
          receipts: app.store.all("MemoryDeltaReceipt").length,
        }),
      );
      assert.equal(target.last_activity_at, feedback.created_at);
      // Ordinary post-turn maintenance may run after the already-authoritative reply.
      assert(observed.some((text) => text.includes('"COMPLETED"')));
    },
    () => main,
  );
});
