// Approved issue147 semantics: source-bounded ordinary cycles through the normal Host entry.
import test from "node:test";
import assert from "node:assert/strict";
import { cycleManifest } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import {
  advanceRetryClock,
  countStream,
  cycles,
  jobs,
  memory,
  textReply,
  withApp,
  workingCycles,
} from "./helpers/regression-harness.ts";

test("two distinct completed source cycles publish one proof each and replay without model work", async () => {
  const first = countStream({ main: () => textReply("noted") });
  await withApp("issue147-cycle-", first.stream, async (f) => {
    f.app.host.accept("first ordinary source batch");
    await f.app.host.drain();
    await f.app.host.compact();
    f.app.host.accept("second different ordinary source batch");
    await f.app.host.drain();
    await f.app.host.compact();

    const list = workingCycles(f.app);
    assert.equal(list.length, 2, "each distinct source boundary is one cycle");
    assert.equal(new Set(list.map((c) => c.source_end_sequence)).size, 2, "distinct boundaries");
    assert.notEqual(list[0].source_manifest_ref.sha256, list[1].source_manifest_ref.sha256);
    for (const cycle of list) {
      assert.equal(cycle.state, "COMPLETE", cycle.reason ?? "cycle must complete");
      assert(cycle.proof_ref, "completion publishes a proof");
      assert(cycle.completion_journal_sequence, "proof is frame-bound");
      const manifest = cycleManifest(f.app.store, cycle);
      // One summary plus every frozen extraction source key, counted once.
      assert.equal(
        cycle.required_source_keys.length,
        manifest.extraction_messages.length,
        "summary plus its own extraction messages is exactly one cycle",
      );
      const cycleJobs = jobs(f.app).filter((j) => cycle.extraction_job_ids.includes(j.id));
      assert.equal(cycleJobs.length, cycle.extraction_job_ids.length);
      for (const job of cycleJobs) {
        assert.equal(job.state, "SUCCEEDED", job.error ?? "");
        assert.equal(job.merged, true, "cycle completion requires merged extraction");
      }
      const frame = f.app.store.projectionFrames.find(
        (entry) => entry.sequence === cycle.completion_journal_sequence,
      );
      assert(frame, "completion frame exists");
      assert(
        frame!.mutations.some((m) => m.object_type === "MaintenanceCycle" && m.object_id === cycle.id),
        "cycle mutation is in its own completion frame",
      );
      assert(
        frame!.mutations.some((m) => {
          if (m.object_type !== "MemoryExtractionJob") return false;
          return f.app.store.read<{ merged?: boolean }>(m.snapshot).merged === true;
        }),
        "the last required merge is atomic with completion",
      );
    }

    const before = f.app.store.sequence;
    await f.restart(countStream().stream);
    assert.equal(f.app.host.session.state, "IDLE", "restart recovers to IDLE");
    assert.equal(cycles(f.app).length, 2, "no cycle is re-created on reopen");
    const recoveryWrites = f.app.store.projectionFrames
      .filter((frame) => frame.sequence > before)
      .flatMap((frame) => frame.mutations.map((m) => m.object_type));
    assert(
      !recoveryWrites.some((type) =>
        ["MaintenanceCycle", "MemoryExtractionJob", "CompactionJob"].includes(type),
      ),
      `reopen performs no maintenance rewrite (${recoveryWrites.join(",")})`,
    );
  });
});

test("reopened Host serves the next source without redoing completed cycles", async () => {
  const first = countStream({ main: () => textReply("noted") });
  await withApp("issue147-cycle2-", first.stream, async (f) => {
    f.app.host.accept("alpha source");
    await f.app.host.drain();
    await f.app.host.compact();
    const completed = cycles(f.app).map((c) => c.id);
    const reopened = countStream();
    await f.restart(reopened.stream);
    assert.deepEqual(
      cycles(f.app).map((c) => c.id),
      completed,
      "reopen does not mint a new cycle for an unchanged prefix",
    );
    f.app.host.accept("beta source");
    await f.app.host.drain();
    await f.app.host.compact();
    assert.equal(workingCycles(f.app).length, 2, "a later distinct source gets its own cycle");
    assert.equal(reopened.counts.summary, 1, "one summary for the new source only");
    assert.deepEqual(
      cycles(f.app).slice(0, 1).map((c) => c.id),
      completed,
      "earlier completed cycle identity is stable",
    );
  });
});

test("repeated compact over the same prefix is a no-op and keeps latest-context residency", async () => {
  const stream = countStream({ main: () => textReply("ok") });
  await withApp("issue147-noop-", stream.stream, async (f) => {
    f.app.host.accept("no-op prefix source");
    await f.app.host.drain();
    await f.app.host.compact();
    const settled = f.app.store.sequence;
    const digest = f.app.store.digest;
    const ids = cycles(f.app).map((c) => c.id);
    const pending = memory(f.app).pending_raw_refs.map((ref) => ref.sha256);
    const summaryJobs = f.app.store.all("CompactionJob").length;
    await advanceRetryClock(f.app, 600);
    await f.app.host.compact();
    assert.equal(f.app.store.sequence, settled, "second compact over the same prefix is a no-op");
    assert.equal(f.app.store.digest, digest, "no-op does not change the journal digest");
    assert.deepEqual(cycles(f.app).map((c) => c.id), ids, "no duplicate cycle for one source boundary");
    assert.equal(f.app.store.all("CompactionJob").length, summaryJobs, "no extra summary job");
    assert.deepEqual(
      memory(f.app).pending_raw_refs.map((ref) => ref.sha256),
      pending,
      "pending_raw_refs keeps the latest-context role unchanged (R2 §5)",
    );
  });
});
