import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { CompactionJob } from "../../../src/pi_secretary/src/contracts.ts";
import type { CycleManifest } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import {
  advanceRetryClock,
  countStream,
  cycles,
  textReply,
  withApp,
} from "./helpers/regression-harness.ts";

for (const fault of [
  "corrupt source message",
  "missing owner evidence",
] as const) {
  test(`summary freeze durably blocks ${fault} until exact source restoration`, async (t) => {
    const stream = countStream({
      main: () => textReply("Recorded the source."),
    });
    await withApp(
      "issue147-summary-freeze-",
      stream.stream,
      async ({ app }) => {
        const { store, host } = app;
        host.accept("Original source for summary freeze recovery.");
        await host.drain();

        const workingJobs = () =>
          store
            .all<CompactionJob>("CompactionJob")
            .filter((record) => record.mode === "WORKING_MEMORY");
        let injected: { file: string; bytes: Buffer } | undefined;
        const commit = store.commit.bind(store);
        const put = store.put.bind(store);
        if (fault === "corrupt source message") {
          t.mock.method(
            store,
            "put",
            (...args: Parameters<typeof store.put>) => {
              const ref = put(...args);
              const value = args[0] as Partial<CycleManifest> | null;
              if (
                !injected &&
                value?.owner_type === "CompactionJob" &&
                value.sources?.length
              ) {
                assert.equal(workingJobs()[0]?.state, "SUMMARIZING");
                const file = path.join(
                  store.dir,
                  value.sources[0].message_ref.path,
                );
                injected = { file, bytes: fs.readFileSync(file) };
                fs.writeFileSync(
                  file,
                  Buffer.alloc(injected.bytes.length, 0x20),
                );
              }
              return ref;
            },
          );
        } else {
          t.mock.method(
            store,
            "commit",
            (...args: Parameters<typeof store.commit>) => {
              const result = commit(...args);
              const owner = args[0].find(
                (record): record is CompactionJob =>
                  record.record_type === "CompactionJob" &&
                  record.state === "SUMMARIZING",
              );
              if (!injected && owner) {
                const file = path.join(store.dir, owner.source_refs[1].path);
                injected = { file, bytes: fs.readFileSync(file) };
                fs.unlinkSync(file);
              }
              return result;
            },
          );
        }

        const assertNoAutomaticRetry = async (job: CompactionJob) => {
          const attempts = store.events("consciousness.started").length;
          await advanceRetryClock(app, 48 * 60 * 60);
          host.maintainIfNeeded();
          await host.drain();
          assert.equal(workingJobs()[0].revision, job.revision);
          assert.equal(store.events("consciousness.started").length, attempts);
          assert.equal(stream.counts.summary, 0);
          assert.equal(stream.counts.extraction, 0);
        };
        try {
          if (fault === "corrupt source message") {
            // The source also belongs to the context, so the outer crop still
            // rejects that unreadable context after the summary records failure.
            await assert.rejects(host.compact(), /CORRUPT_OBJECT/);
          } else {
            await host.compact();
          }
          assert(injected, "fault begins after the SUMMARIZING job is durable");
          const [job] = workingJobs();
          assert(job);
          if (fault === "corrupt source message") {
            assert.equal(job.state, "FAILED");
            assert.equal(job.next_attempt_at, null);
            assert.match(
              job.validation_errors[0],
              /SUMMARY_SOURCE_INTEGRITY_BLOCKED.*CORRUPT_OBJECT/,
            );
            const failure = store.events("consciousness.failed")[0];
            assert(failure);
            assert.equal(
              store.read<{ job_id: string }>(failure.payload).job_id,
              job.id,
            );
          } else {
            // A new job revision would reference an absent object and be rejected
            // by Store. Keep the frozen identity and journal the blocker instead.
            const blocked = store.events(
              "memory.maintenance.integrity_blocked",
            )[0];
            assert(blocked);
            const evidence = store.read<{
              owner_id: string;
              job_revision: number;
              reason: string;
            }>(blocked.payload);
            assert.equal(evidence.owner_id, job.id);
            assert.equal(evidence.job_revision, job.revision);
            assert.match(
              evidence.reason,
              /SUMMARY_SOURCE_INTEGRITY_BLOCKED.*ENOENT/,
            );
          }
          assert.equal(cycles(app).length, 0);
          assert.equal(stream.counts.summary, 0);
          assert.equal(stream.counts.extraction, 0);
          if (fault === "missing owner evidence") {
            await assertNoAutomaticRetry(job);
            fs.writeFileSync(
              injected.file,
              Buffer.alloc(injected.bytes.length, 0x20),
            );
            await assertNoAutomaticRetry(job);
          } else {
            await assert.rejects(host.compact(), /CORRUPT_OBJECT/);
            const afterRetry = workingJobs()[0];
            assert.equal(afterRetry.state, "FAILED");
            assert.equal(afterRetry.next_attempt_at, null);
            assert.equal(
              afterRetry.validation_errors[0],
              job.validation_errors[0],
            );
          }
        } finally {
          if (injected) fs.writeFileSync(injected.file, injected.bytes);
        }

        const [blocked] = workingJobs();
        if (fault === "corrupt source message")
          await assertNoAutomaticRetry(blocked);
        await host.compact();
        const [committed] = workingJobs();
        assert.equal(workingJobs().length, 1);
        assert.equal(committed.id, blocked.id);
        assert.equal(committed.state, "COMMITTED");
        assert.deepEqual(committed.source_refs, blocked.source_refs);
        assert.deepEqual(committed.source_event_ids, blocked.source_event_ids);
        assert.deepEqual(
          committed.validation_errors,
          blocked.validation_errors,
        );
        assert.equal(cycles(app)[0].state, "COMPLETE");
        assert(cycles(app)[0].proof_ref);
        assert.equal(stream.counts.summary, 1);
        assert.equal(stream.counts.extraction, 1);
      },
    );
  });
}
