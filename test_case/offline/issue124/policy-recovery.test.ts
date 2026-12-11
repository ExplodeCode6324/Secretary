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
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import type {
  CompactionJob,
  Consciousness,
} from "../../../src/pi_secretary/src/contracts.ts";
import type {
  SummaryCandidate,
  SummaryPlan,
} from "../../../src/pi_secretary/src/summary.ts";
import { revise } from "../../../src/pi_secretary/src/store.ts";

const model = { ...fixtureModel, contextWindow: 120_000, maxTokens: 8192 };
const memory = (app: App) =>
  app.store.get<Consciousness>(
    "Consciousness",
    app.host.session.consciousness_id,
  );
const latest = (app: App) =>
  app.store
    .all<CompactionJob>("CompactionJob")
    .filter((j) => j.mode === "WORKING_MEMORY")
    .at(-1)!;

test("an old bounded-summary-v3 job fails closed and preserves its frozen evidence across restart", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue124-policy-"));
  let summaryCalls = 0;
  let failFirst = true;
  const stream: StreamFn = (m, c, o) => {
    const system = contentText(c.messages[0].content);
    if (system.includes("CONSCIOUSNESS:")) {
      summaryCalls++;
      if (failFirst) {
        failFirst = false;
        throw Error("SYNTHETIC_INITIAL_SUMMARY_FAILURE");
      }
      return fixtureStream(m, c, o);
    }
    return fixtureStream(m, c, o);
  };
  let app = await App.open(dir, { model, stream });
  try {
    app.host.accept("Create the frozen legacy summary source.");
    await app.host.drain();
    await app.host.compact();
    const failed = latest(app);
    assert.equal(failed.state, "FAILED");
    assert(
      failed.validation_errors.some((e) =>
        e.includes("SYNTHETIC_INITIAL_SUMMARY_FAILURE"),
      ),
      failed.validation_errors.join("\n"),
    );
    const frozen = app.store.read<{
      plan: SummaryPlan;
      candidate: SummaryCandidate;
    }>(failed.progress_ref!);
    assert.equal(frozen.plan.version, "bounded-summary-v4");
    // Simulate an in-flight job created by the older policy version.
    const legacy = {
      ...frozen,
      plan: { ...frozen.plan, version: "bounded-summary-v3" as never },
    };
    app.store.commit([
      revise(failed, {
        policy_id: "bounded-summary-v3",
        progress_ref: app.store.put(legacy),
      }),
    ]);
    const beforeCs = memory(app);
    const beforeCalls = summaryCalls;
    await app.host.compact();
    const closed = latest(app);
    assert.equal(closed.state, "FAILED");
    assert(
      closed.validation_errors.some((e) =>
        e.includes("SUMMARY_POLICY_RECOVERY_MISMATCH"),
      ),
      closed.validation_errors.join("\n"),
    );
    assert.equal(
      summaryCalls,
      beforeCalls,
      "no model call is dispatched for an old policy",
    );
    const saved = app.store.read<{ plan: SummaryPlan }>(closed.progress_ref!);
    assert.equal(saved.plan.version, "bounded-summary-v3");
    assert.equal(memory(app).covered_event_sequence ?? 0, 0);
    assert.deepEqual(
      memory(app).pending_raw_refs.map((r) => r.sha256),
      beforeCs.pending_raw_refs.map((r) => r.sha256),
      "a failed mismatch never exits the source",
    );

    await app.close();
    app = await App.open(dir, { model, stream: fixtureStream });
    const reopened = latest(app);
    assert.equal(reopened.state, "FAILED");
    assert(
      reopened.validation_errors.some((e) =>
        e.includes("SUMMARY_POLICY_RECOVERY_MISMATCH"),
      ),
      reopened.validation_errors.join("\n"),
    );
    await app.host.compact();
    const after = latest(app);
    assert.equal(after.state, "FAILED");
    assert(
      after.validation_errors.some((e) =>
        e.includes("SUMMARY_POLICY_RECOVERY_MISMATCH"),
      ),
    );
    assert.equal(memory(app).covered_event_sequence ?? 0, 0);
    assert(
      memory(app).pending_raw_refs.length > 0,
      "restart keeps the unsummarized source",
    );
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
