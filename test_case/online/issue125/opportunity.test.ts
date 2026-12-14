import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { contentText, type ToolCall } from "@earendil-works/pi-ai";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import type {
  AuthorizationRequest,
  CompactionJob,
  Execution,
  Input,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  countStream,
  memory,
  summaryReply,
  textReply,
  workingCycles,
} from "../../offline/issue147/helpers/regression-harness.ts";
import { capacityOpportunity, dispositionGap } from "./opportunity.ts";
import { strictGoal } from "./plan.ts";
import { strictTool } from "./wire.ts";

async function isolated(
  stream: StreamFn,
  run: (app: App, service: ApplicationService) => Promise<void>,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "i125-opportunity-"));
  const app = await App.open(dir, { model: fixtureModel, stream });
  const service = new ApplicationService(app);
  try {
    await run(app, service);
  } finally {
    await service.close();
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

for (const outcome of [
  "fits",
  "retry fails",
  "still too large",
  "unknown",
  "no owner",
  "no progress",
  "owner drift",
  "late start",
  "slow success",
]) {
  test("one scheduled capacity opportunity: " + outcome, async () => {
    let now = Date.now(),
      attempts = 0;
    const stream: StreamFn = (model, c, opts) => {
      if (
        c.messages.some(
          (m) =>
            m.role === "system" &&
            contentText(m.content).includes("CONSCIOUSNESS:"),
        )
      ) {
        attempts++;
        if (attempts === 1 || outcome === "retry fails")
          return replyStream([{ type: "text", text: "bad JSON" }], model);
      }
      // A long previous answer creates real pre-dispatch pressure. The
      // fixture model and input window stay unchanged through the retry.
      if (!attempts)
        return replyStream([{ type: "text", text: "Z".repeat(28000) }], model);
      return fixtureStream(model, c, opts);
    };
    await isolated(stream, async (app, service) => {
      const { host, store } = app;
      retryRuntime.set(store, { now: () => now });
      host.accept("first");
      await host.drain();
      const saved = process.env.SECRETARY_MEMORY_UPDATE_TURNS;
      try {
        process.env.SECRETARY_MEMORY_UPDATE_TURNS = "1";
        await app.pump();
        await host.settingsIdle();
      } finally {
        if (saved === undefined)
          delete process.env.SECRETARY_MEMORY_UPDATE_TURNS;
        else process.env.SECRETARY_MEMORY_UPDATE_TURNS = saved;
      }
      const job = store.all<CompactionJob>("CompactionJob")[0];
      assert.equal(job.state, "FAILED");
      const due = Date.parse(job.next_attempt_at!);
      assert.equal(due, now + 300_000);
      const request_id = id();
      const text = outcome === "still too large" ? "Z".repeat(90000) : "follow";
      service.command(service.principal, "messages", { request_id, text });
      await host.drain();
      const original = store
        .all<Input>("Input")
        .find((i) => i.dedupe_key === request_id)!;
      assert.equal(original.state, "CLAIMED");
      assert.equal(store.events("model.capacity_blocked").length, 1);
      assert.equal(host.session.state, "CAPACITY_BLOCKED");
      if (outcome === "no owner")
        store.commit([revise(job, { next_attempt_at: null })]);
      const snapshots: string[] = [];
      const settle = async () => {
        if (outcome === "unknown") throw Error("UNKNOWN_DEBIT_NO_RESUME");
        if (outcome !== "no progress") {
          await app.pump();
          await host.drain();
          await host.settingsIdle();
          if (outcome === "slow success") now = due + 208000;
        }
        if (now < due) assert.equal(attempts, 1);
      };
      const result = capacityOpportunity(
        app,
        "test",
        settle,
        (name) => snapshots.push(name),
        async () => {
          if (outcome === "owner drift")
            store.commit([revise(job, { retry_generation: 2 })]);
          if (outcome === "late start") {
            now = due + 5001;
            return;
          }
          now = now < due - 1 ? due - 1 : now < due ? due : due + 5001;
        },
      );
      const success = ["fits", "slow success"].includes(outcome);
      if (success) await result;
      else
        await assert.rejects(
          result,
          {
            "retry fails": /SUMMARY_RETRY_UNRESOLVED/,
            "still too large": /STILL_BLOCKED_AFTER_RETRY/,
            unknown: /UNKNOWN_DEBIT_NO_RESUME/,
            "no owner": /NO_SCHEDULED_SUMMARY/,
            "no progress": /NO_PROGRESS_SUMMARY_RETRY/,
            "late start": /NO_PROGRESS_SUMMARY_RETRY/,
            "owner drift": /CAPACITY_OWNER_CHANGED/,
          }[outcome]!,
        );
      const inputs = store
        .all<Input>("Input")
        .filter((i) => i.dedupe_key === request_id);
      assert.equal(inputs.length, 1);
      assert.equal(inputs[0].id, original.id);
      assert.equal(inputs[0].loop_id, original.loop_id);
      assert.equal(inputs[0].state === "HANDLED", success);
      // A new prefix after handling the input gets its own ordinary job.
      const retried = store.get<CompactionJob>("CompactionJob", job.id);
      const expectedRound = [
        "fits",
        "slow success",
        "retry fails",
        "still too large",
      ].includes(outcome)
        ? 1
        : 0;
      assert.equal(retried.retry_round, expectedRound);
      assert.equal(retried.source_end_sequence, job.source_end_sequence);
      if (outcome === "fits") assert.equal(retried.state, "COMMITTED");
      if (outcome === "retry fails") {
        assert.equal(attempts, 2);
        assert.equal(Date.parse(retried.next_attempt_at!), due + 1800000);
      }
      assert.equal(snapshots[0], "capacity-test-first");
      if (outcome !== "no owner")
        assert.equal(snapshots[1], "capacity-test-after");
    });
  });
}

test("strict Task may read only its own exact, successfully approved creation", async () => {
  let app: App,
    phase = 0;
  const tool = (name: string, args: ToolCall["arguments"]) => {
    const eid = app.store.all<Execution>("Execution")[0].id;
    strictTool(name, args, app, eid);
    return replyStream([{ type: "toolCall", id: id(), name, arguments: args }]);
  };
  const read = { path: "strict.txt" };
  const write = { ...read, content: "STRICT_APPROVED_OK" };
  const stream: StreamFn = (m, c, o) => {
    if (
      !c.messages.some(
        (v) =>
          v.role === "system" &&
          contentText(v.content).includes("TASK_EXECUTOR"),
      )
    )
      return fixtureStream(m, c, o);
    if (++phase === 1) return tool("write", write);
    if (phase === 2) return tool("read", read);
    const reply = c.messages.findLast(
      (v) => v.role === "toolResult" && v.toolName === "read",
    );
    assert(reply && contentText(reply.content).includes(write.content));
    return tool("submit_result", {
      outcome: "SUCCEEDED",
      summary: "Created strict.txt",
      criteria: [{ id: "C1", met: true, evidence: "strict.txt" }],
      artifacts: ["strict.txt"],
      artifact_descriptions: [{ path: read.path, description: "fixture" }],
      limitations: ["fixture"],
    });
  };
  await isolated(stream, async (opened, service) => {
    app = opened;
    const { store } = app;
    service.command(service.principal, "task-requests", {
      request_id: id(),
      ...strictGoal,
    });
    await app.settle();
    const [execution] = store.all<Execution>("Execution");
    assert.equal(execution.state, "WAIT_AUTH");
    assert.throws(() => tool("read", read));
    const [grant] = store.all<AuthorizationRequest>("AuthorizationRequest");
    service.command(
      service.principal,
      "authorizations/" + grant.id + "/decision",
      {
        request_id: id(),
        expected_revision: String(grant.revision),
        display_hash: grant.display_hash,
        decision: "APPROVE",
      },
    );
    await app.settle();
    assert.equal(phase, 3);
    assert.equal(
      store.get<Execution>("Execution", execution.id).state,
      "SUCCEEDED",
    );
    assert.equal(store.all("AuthorizationRequest").length, 1);
    assert.equal(store.all("Operation").length, 1);
    assert.throws(() => tool("write", write));
    assert.throws(() => tool("read", { path: "./strict.txt" }));
    assert.throws(() => tool("read", { ...read, offset: 0 }));
    assert.throws(() => tool("bash", { command: "cat strict.txt" }));
    assert.throws(() => strictTool("read", read, app, id()));
  });
});

test("proposal-only retention gap keeps its original upper pending across unrelated work", async () => {
  const script = countStream({ main: () => textReply("ok") });
  await isolated(script.stream, async (app) => {
    const { host, store } = app;
    const turn = async (text: string, constraints: string[]) => {
      const item_id = memory(app).items[0]?.item_id;
      script.script.summary = () =>
        summaryReply([
          {
            ...(item_id ? { item_id } : {}),
            tier: "ACTIVE",
            summary: "Constraint topic",
            constraints,
            goals: [],
            decisions: [],
            open_questions: [],
            unfulfilled_commitments: [],
            task_refs: [],
            pending_owner: "MAIN",
          },
        ]);
      host.accept(text);
      await host.drain();
      await app.pump();
      await host.settingsIdle();
      return store.events("input.handled").at(-1)!.sequence;
    };
    const saved = { ...process.env };
    try {
      process.env.SECRETARY_MEMORY_UPDATE_TURNS = "1";
      process.env.SECRETARY_MEMORY_MIN_INTERVAL_SECONDS = "0";
      const original = ["budget <= 300"];
      const first = await turn("seed budget <= 300", original);
      assert.equal(dispositionGap(app, "T3", first, 1), undefined);
      const target = await turn(
        "explicit budget <= 300 replaced by budget <= 450",
        [...original, "budget <= 450"],
      );
      const [complete, pending] = workingCycles(app);
      assert.equal(complete.state, "COMPLETE");
      assert.equal(pending.reason, "PROPOSAL_DISPOSITION_REQUIRED");
      const before = store.sequence;
      const gap = dispositionGap(app, "T3", target, 1)!;
      assert.equal(gap.reason, pending.reason);
      assert.deepEqual(gap.completed, [first]);
      assert.equal(gap.completedCount, 1);
      assert.equal(gap.pending[0].cycle, pending.id);
      assert.equal(dispositionGap(app, "T3", target + 1, 1), undefined);
      assert.equal(dispositionGap(app, "T3", target, 3), undefined);
      for (const other of [
        "T4",
        "T5",
        "cold",
        "control",
        "settings",
        "unrelated",
      ] as const)
        assert.equal(dispositionGap(app, other, target, 1), undefined);
      assert.equal(store.sequence, before);
      const last = await turn("unrelated greeting", original);
      assert.deepEqual(dispositionGap(app, "T3", last, 3)?.completed, [
        first,
        last,
      ]);
      assert.equal(dispositionGap(app, "T3", last, 2), undefined);
      assert.equal(workingCycles(app)[1].state, "PENDING");
      assert.equal(workingCycles(app)[1].proof_ref, null);
      assert.deepEqual(memory(app).items[0].constraints, original);
      host.accept("new pending input");
      assert.equal(dispositionGap(app, "T3", last, 3), undefined);
      script.script.extraction = () => textReply("bad JSON");
      const later = await turn("new material for extraction", original);
      assert.equal(workingCycles(app).at(-1)?.reason, "EXTRACTION_PENDING");
      assert.equal(dispositionGap(app, "T3", later, 4), undefined);
    } finally {
      process.env = saved;
    }
  });
});
