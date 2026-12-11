// Approved issue147 recovery semantics: preserved successful stages survive crash/ACK boundaries.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import { maintenanceControl } from "../../../src/pi_secretary/src/maintenance-control.ts";
import type {
  CompactionJob,
  CoreIdentity,
  MemoryExtractionJob,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  countStream,
  cycles,
  fixtureDir,
  jobs,
  memory,
  openApp,
  textReply,
  withApp,
} from "./helpers/regression-harness.ts";

const runCrash = (dir: string, mode: string) =>
  spawnSync(
    process.execPath,
    ["--import", "tsx", "test_case/offline/issue147/helpers/regression-crash.ts", dir, mode],
    { encoding: "utf8" },
  );

const lastSummary = (app: App) =>
  app.store.all<CompactionJob>("CompactionJob").at(-1)!;

/** The worker owns the store, so it must run before this process opens it. */
async function afterCrash(
  prefix: string,
  mode: string,
  code: number,
  run: (app: App, reopened: ReturnType<typeof countStream>) => Promise<void>,
) {
  const dir = await fixtureDir(prefix);
  try {
    const child = runCrash(dir, mode);
    assert.equal(child.status, code, child.stderr);
    const reopened = countStream();
    const app = await openApp(dir, reopened.stream);
    try {
      await run(app, reopened);
    } finally {
      await app.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("saved final summary candidate is reused after a crash before extraction", async () => {
  await afterCrash("issue147-crash-summary-", "summary-saved", 41, async (app, reopened) => {
    const job = lastSummary(app);
    assert(job.final_candidate_ref, "durable candidate is present");
    assert.equal(job.state, "SUMMARIZING", "stage was not advanced before the crash");
    await app.host.compact();
    assert.equal(reopened.counts.summary, 0, "the saved summary result is not recomputed");
    assert.equal(reopened.counts.extraction, 1, "extraction still runs for the frozen source");
    assert.equal(cycles(app)[0].state, "COMPLETE", cycles(app)[0].reason ?? "");
  });
});

test("committed summary with queued extraction completes without a second summary call", async () => {
  await afterCrash("issue147-crash-committed-", "summary-committed", 42, async (app, reopened) => {
    const cycle = cycles(app)[0];
    assert.equal(cycle.summary_state, "COMMITTED");
    assert.equal(cycle.state, "PENDING");
    await app.host.extractPending();
    assert.equal(reopened.counts.summary, 0, "committed summary is not recomputed");
    assert.equal(reopened.counts.extraction, 1);
    assert.equal(cycles(app)[0].state, "COMPLETE", cycles(app)[0].reason ?? "");
  });
});

test("extraction success before merge is preserved and merged once after restart", async () => {
  await afterCrash("issue147-crash-extract-", "extract-succeeded", 43, async (app, reopened) => {
    const job = jobs(app).at(-1)!;
    assert.equal(job.state, "SUCCEEDED", "the successful model result is durable");
    assert.equal(job.merged, false, "merge had not happened at the crash");
    await app.host.extractPending();
    assert.equal(reopened.counts.extraction, 0, "successful extraction is not re-called");
    const merged = jobs(app).find((j) => j.id === job.id)!;
    assert.equal(merged.merged, true);
    assert.equal(cycles(app)[0].state, "COMPLETE", cycles(app)[0].reason ?? "");
  });
});

test("merge ACK boundary keeps one completion proof and no duplicate work", async () => {
  await afterCrash("issue147-crash-merged-", "merged", 44, async (app, reopened) => {
    const before = cycles(app)[0];
    assert.equal(before.state, "COMPLETE", before.reason ?? "");
    assert(before.proof_ref);
    await app.host.extractPending();
    assert.equal(reopened.counts.summary + reopened.counts.extraction, 0, "ACK replay runs no model work");
    const after = cycles(app).find((c) => c.id === before.id)!;
    assert.equal(after.state, "COMPLETE");
    assert.equal(after.proof_ref?.sha256, before.proof_ref?.sha256, "same immutable proof");
    assert.equal(jobs(app).filter((j) => j.merged).length, 1, "exactly one merge");
  });
});

test("blocked local merge is persisted and retried through the owner control without model work", async () => {
  await withApp(
    "issue147-merge-retry-",
    countStream({ main: () => textReply("ok") }).stream,
    async (f) => {
      f.app.host.accept("merge retry source");
      await f.app.host.drain();
      // Fail exactly one authority commit carrying the extraction merge.
      const commit = f.app.store.commit.bind(f.app.store);
      let armed = true;
      f.app.store.commit = ((
        records: { record_type?: string; merged?: boolean }[],
        events?: unknown[],
      ) => {
        if (armed && records.some((r) => r.record_type === "MemoryExtractionJob" && r.merged)) {
          armed = false;
          throw Error("SYNTHETIC_MERGE_COMMIT_FAILURE");
        }
        return commit(records as never, events as never);
      }) as typeof f.app.store.commit;
      await f.app.host.compact();
      const failedMerge = jobs(f.app).find((j) => j.state === "SUCCEEDED" && !j.merged)!;
      assert(failedMerge, "successful model result is kept");
      assert.match(failedMerge.merge_error ?? "", /SYNTHETIC_MERGE_COMMIT_FAILURE/);
      assert(failedMerge.merge_next_attempt_at, "a durable next action is recorded");
      const cycle = cycles(f.app)[0];
      assert.notEqual(cycle.state, "COMPLETE");

      const identity = f.app.store.all<CoreIdentity>("CoreIdentity")[0];
      const control = maintenanceControl(
        f.app.store,
        f.app.host.model,
        f.app.host.sessionID,
        { kind: "local-owner", owner_id: identity.owner_id },
        "retry-merge-1",
        {
          cycle_id: cycle.id,
          expected_cycle_revision: cycle.revision,
          expected_memory_revision: memory(f.app).revision,
          action: "retry_merge",
          extraction_job_id: failedMerge.id,
          expected_job_revision: failedMerge.revision,
          source_quote: "owner retry",
          note: "owner retry of a persisted merge failure",
        },
      ) as { action: string };
      assert.equal(control.action, "retry_merge");
      await f.app.host.extractPending();
      const mergedJob = f.app.store.get<MemoryExtractionJob>(
        "MemoryExtractionJob",
        failedMerge.id,
      );
      assert.equal(mergedJob.merged, true, "the retry merged the preserved result");
      assert.equal(mergedJob.merge_error, null);
      const done = cycles(f.app).find((c) => c.id === cycle.id)!;
      assert.equal(done.state, "COMPLETE", done.reason ?? "");
    },
  );
});
