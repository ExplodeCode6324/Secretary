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
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { applyMemoryDelta, type Delta } from "../../../src/pi_secretary/src/memory-state.ts";
import { emptySettings } from "../../../src/pi_secretary/src/settings-payload.ts";
import { getInstructions } from "../../../src/pi_secretary/src/instructions.ts";
import type {
  Consciousness,
  Feedback,
  Input,
  MemoryDeltaReceipt,
  SettingsApplication,
} from "../../../src/pi_secretary/src/contracts.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";

const model = { ...fixtureModel, contextWindow: 120_000, maxTokens: 8192 };
function control() {
  let armed = false;
  let signal!: () => void;
  let release!: () => void;
  const entered = new Promise<void>((resolve) => (signal = resolve));
  const released = new Promise<void>((resolve) => (release = resolve));
  return {
    arm: () => (armed = true),
    entered,
    release,
    async hold() {
      signal();
      await released;
    },
    get armed() {
      return armed;
    },
  };
}
async function fixture(
  run: (f: {
    app: App;
    dir: string;
    reopen: () => Promise<App>;
    createCommitment: (taskID: string) => string;
    memory: () => Consciousness;
  }) => Promise<void>,
  controlGate: ReturnType<typeof control>,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue124-settings-"));
  const stream: StreamFn = async (m, c, o) => {
    const system = contentText(c.messages[0].content);
    if (system.includes("CONSCIOUSNESS:")) {
      if (controlGate.armed) await controlGate.hold();
      return fixtureStream(m, c, o);
    }
    return fixtureStream(m, c, o);
  };
  let app = await App.open(dir, { model, stream });
  const memory = () =>
    app.store.get<Consciousness>(
      "Consciousness",
      app.host.session.consciousness_id,
    );
  const createCommitment = (taskID: string) => {
    app.host.accept("prepare both parts as a delegated obligation");
    const input = app.store
      .indexed<Input>("Input", "session_id", [app.host.sessionID])
      .at(-1)!;
    const loopID = id();
    app.store.commit([revise(input, { state: "CLAIMED", loop_id: loopID })]);
    const delta: Delta = {
      target_kind: "commitment",
      target_revision: 0,
      change: "create",
      source_event_ids: [app.store.inputAcceptedEventIDs(input.id)[0]],
      source_quote: "prepare both parts as a delegated obligation",
      interpretation: "explicit delegated obligation",
      obligation_scope: "two parts",
      text: "prepare both parts as a delegated obligation",
      task_refs: [taskID],
    };
    const result = applyMemoryDelta(
      app.store,
      { sessionID: app.host.sessionID, loopID, operationID: id() },
      delta,
    );
    app.store.commit([
      revise(app.store.get<Input>("Input", input.id), { state: "HANDLED" }),
    ]);
    return result.target_id;
  };
  try {
    await run({
      app,
      dir,
      createCommitment,
      memory,
      reopen: async () => {
        await app.close();
        app = await App.open(dir, { model, stream });
        return app;
      },
    });
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
function proposeTask(app: App, sessionID: string) {
  return app.scheduler.propose(
    "Synthetic delegated delivery",
    id(),
    sessionID,
    { acceptance: ["both parts"] },
  );
}
async function finishTask(app: App, taskID: string) {
  app.scheduler.tick();
  await app.scheduler.idle();
  return app.store
    .all<Feedback>("Feedback")
    .find((f) => f.task_id === taskID && f.kind === "RESULT")!;
}
const saveSettings = (app: App, content: string) => {
  const before = getInstructions(app.store).revision;
  app.settings.save(
    {
      ...emptySettings(),
      instructions: { content, expected_revision: before },
    },
    app.settings.draft().revision,
  );
  return app.settings.request(
    app.settings.draft().revision,
    id(),
  ) as SettingsApplication;
};

test("Settings exclusive gate defers Task receipts and idempotently catches them up after restart", async () => {
  const gate = control();
  await fixture(async ({ app, createCommitment, reopen, memory }) => {
    const task = proposeTask(app, app.host.sessionID);
    const target = createCommitment(task.id);
    app.host.accept("Settings needs a current source message.");
    await app.host.drain();
    const feedback = await finishTask(app, task.id);
    const before = memory().commitments!.find((c) => c.id === target)!;
    const beforeRevision = before.revision ?? 1;
    gate.arm();
    const application = saveSettings(app, "Always answer in synthetic English.");
    const tick = app.settings.tick();
    await gate.entered;
    assert.equal(app.settings.blocked, true);
    assert.equal(app.host.settingsBlocked(), true);
    // No fabricated Master update during the gate: a normal accepted input and
    // a manual maintenance attempt stay outside the blocked transition.
    app.host.accept("This must wait until Settings finishes.");
    await app.host.drain();
    assert.equal(
      app.store
        .indexed<Input>("Input", "state", ["ACCEPTED"])
        .some((i) => i.session_id === app.host.sessionID),
      true,
    );
    await assert.rejects(
      app.host.compact(),
      /SETTINGS_APPLICATION_IN_PROGRESS/,
    );
    // The durable Task receipt is delivered while host projection is deferred.
    app.host.deliverFeedback();
    const projected = memory().commitments!.find((c) => c.id === target)!;
    assert.equal(projected.revision, before.revision);
    gate.release();
    await tick;
    assert.equal(
      app.store.get<SettingsApplication>("SettingsApplication", application.id)
        .state,
      "APPLIED",
    );
    assert.equal(
      memory().commitments!.find((c) => c.id === target)!.revision,
      before.revision,
      "Main has not resumed yet, so host projection is still deferred",
    );
    // Crash after the atomic Settings commit, before Main catch-up.
    const restarted = await reopen();
    assert.equal(restarted.settings.blocked, false);
    assert.equal(restarted.host.session.state, "IDLE", restarted.host.session.state);
    await restarted.host.drain();
    const after = memory().commitments!.find((c) => c.id === target)!;
    assert.equal(
      after.revision,
      beforeRevision + 1,
      JSON.stringify({
        target: after,
        feedback,
        inputs: restarted.store
          .all("Input")
          .filter((i: any) => i.feedback_id)
          .map((i: any) => [i.id, i.state, i.feedback_id]),
        receipts: restarted.store.all("MemoryDeltaReceipt").length,
      }),
    );
    assert.equal(after.last_activity_at, feedback.created_at);
    const receipts = restarted.store
      .all<MemoryDeltaReceipt>("MemoryDeltaReceipt")
      .filter(
        (r) =>
          r.target_id === target &&
          r.operation_id.startsWith("task-progress:"),
      );
    assert.equal(receipts.length, 1);
    await restarted.host.drain();
    const again = await reopen();
    await again.host.drain();
    assert.equal(
      again.store
        .all<MemoryDeltaReceipt>("MemoryDeltaReceipt")
        .filter(
          (r) =>
            r.target_id === target &&
            r.operation_id.startsWith("task-progress:"),
        ).length,
      1,
      "catch-up is idempotent across a second restart",
    );
  }, gate);
});

test("Settings commit failure leaves a blocked application whose explicit retry preserves deferred Task catch-up", async () => {
  const gate = control();
  await fixture(async ({ app, createCommitment, reopen, memory }) => {
    const task = proposeTask(app, app.host.sessionID);
    const target = createCommitment(task.id);
    const instructions = getInstructions(app.store).content;
    app.host.accept("Settings needs a current source message.");
    await app.host.drain();
    const feedback = await finishTask(app, task.id);
    const before = memory().commitments!.find((c) => c.id === target)!;
    const beforeRevision = before.revision ?? 1;
    gate.arm();
    const application = saveSettings(app, "Synthetic instructions after retry");
    const tick = app.settings.tick();
    await gate.entered;
    app.host.deliverFeedback();
    const commit = app.store.commit.bind(app.store);
    let injected = false;
    app.store.commit = ((records: any[], ...args: any[]) => {
      if (
        !injected &&
        records.some(
          (r: any) =>
            r.record_type === "SettingsApplication" && r.state === "APPLIED",
        )
      ) {
        injected = true;
        throw Error("SYNTHETIC_SETTINGS_COMMIT_CRASH");
      }
      return (commit as any)(records, ...args);
    }) as typeof app.store.commit;
    gate.release();
    await tick;
    app.store.commit = commit;
    assert(injected);
    const blocked = app.store.get<SettingsApplication>(
      "SettingsApplication",
      application.id,
    );
    assert.equal(blocked.state, "BLOCKED", blocked.error ?? "");
    assert(
      blocked.error?.includes("SYNTHETIC_SETTINGS_COMMIT_CRASH"),
      blocked.error ?? "",
    );
    assert.equal(app.settings.blocked, true);
    assert.equal(getInstructions(app.store).content, instructions);
    assert.equal(
      memory().commitments!.find((c) => c.id === target)!.revision,
      beforeRevision,
    );
    // Restart with the original code path, then use the explicit retry route.
    const restarted = await reopen();
    assert.equal(restarted.settings.blocked, true);
    restarted.settings.retry(application.id);
    await restarted.settings.tick();
    assert.equal(
      restarted.store.get<SettingsApplication>(
        "SettingsApplication",
        application.id,
      ).state,
      "APPLIED",
    );
    assert.equal(
      getInstructions(restarted.store).content,
      "Synthetic instructions after retry",
    );
    assert.equal(memory().commitments!.find((c) => c.id === target)!.revision, beforeRevision);
    await restarted.host.drain();
    const after = memory().commitments!.find((c) => c.id === target)!;
    assert.equal(
      after.revision,
      beforeRevision + 1,
      JSON.stringify({
        target: after,
        feedback,
        inputs: restarted.store
          .all("Input")
          .filter((i: any) => i.feedback_id)
          .map((i: any) => [i.id, i.state, i.feedback_id]),
        receipts: restarted.store.all("MemoryDeltaReceipt").length,
      }),
    );
    assert.equal(after.last_activity_at, feedback.created_at);
    assert.equal(
      restarted.store
        .all<MemoryDeltaReceipt>("MemoryDeltaReceipt")
        .filter(
          (r) =>
            r.target_id === target &&
            r.operation_id.startsWith("task-progress:"),
        ).length,
      1,
    );
  }, gate);
});
