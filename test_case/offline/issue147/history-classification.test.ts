/**
 * Issue #147 work package A — offline fixtures for archived maintenance traces.
 *
 * Every fixture below is synthetic and structural: opaque job references, state
 * names, sequence boundaries, counters, retry scheduling and normalised error
 * classes. No message body, summary text, quote, prompt, credential or private
 * archive path enters this file. Population fixtures reproduce the *counts* that
 * were read out of the archived job records (see
 * docs/fix/evidence/issue147-maintenance-cycle/history-analysis.md), not their
 * content.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeTrace,
  classifyErrorCode,
  mixedJobObservationCount,
  opaqueRef,
  type JobFact,
  type ObservationTrace,
} from "./helpers/history-classification.ts";

const artifact = {
  archive_id: "stage-e-artifacts-and-exports",
  export_id: "run-set-a",
  run: 1,
  member: "export/run-set-a/runs/1/secretary-target/core/journal.jsonl",
  sha256: "0".repeat(64),
};

function trace(jobs: JobFact[], overrides: Partial<ObservationTrace["observation"]> = {}) {
  return {
    artifact,
    observation: { window_complete: true, window_end_sequence: 500, ...overrides },
    events: [],
    jobs,
  } satisfies ObservationTrace;
}

function summary(overrides: Partial<JobFact> = {}): JobFact {
  return {
    job_ref: "sum-1",
    object_type: "CompactionJob",
    mode: "WORKING_MEMORY",
    source_start_sequence: 0,
    source_end_sequence: 42,
    attempt: 1,
    retry_round: 0,
    revisions: [
      { revision: 1, state: "SUMMARIZING" },
      { revision: 2, state: "SUMMARIZING" },
      { revision: 3, state: "COMMITTED" },
    ],
    ...overrides,
  };
}

function extraction(overrides: Partial<JobFact> = {}): JobFact {
  return {
    job_ref: "ext-1",
    object_type: "MemoryExtractionJob",
    owner_ref: "sum-1",
    source_end_sequence: 42,
    merged: true,
    generation: 0,
    revisions: [
      { revision: 1, state: "QUEUED" },
      { revision: 2, state: "RUNNING" },
      { revision: 3, state: "SUCCEEDED" },
    ],
    ...overrides,
  };
}

function failedSummary(nextAttempt: string | null, overrides: Partial<JobFact> = {}): JobFact {
  return summary({
    revisions: [
      { revision: 1, state: "SUMMARIZING" },
      { revision: 2, state: "FAILED", next_attempt_at: nextAttempt },
    ],
    ...overrides,
  });
}

function proof(
  keys: { source_key: string; job_ref?: string | null; not_required?: boolean; verified?: boolean }[],
  overrides: Partial<NonNullable<JobFact["required_stages"]>> = {},
) {
  return {
    verified: true,
    provenance: "cycle.required_keys",
    keys,
    unresolved_disposition: "NONE" as const,
    ...overrides,
  };
}

test("a committed summary is stage evidence and never cycle completion", () => {
  const analysis = analyzeTrace(
    trace([
      summary(),
      extraction({ merged: false, revisions: [{ revision: 3, state: "SUCCEEDED" }] }),
    ]),
  );
  const [summaryJob, extractionJob] = analysis.jobs;

  assert.equal(summaryJob.observation, "SUMMARY_COMMITTED_STAGE_ONLY");
  assert.equal(summaryJob.grants_stage_completion, true);
  assert.equal(summaryJob.grants_cycle_completion, false);
  assert.deepEqual(summaryJob.blockers, ["EXTRACTION_MERGE_NOT_PROVEN"]);

  assert.equal(extractionJob.observation, "EXTRACTION_MERGE_PENDING");
  assert.equal(extractionJob.grants_stage_completion, false);
  assert.ok(extractionJob.evidence_limits.includes("UNFINISHED_AT_OBSERVATION"));

  assert.equal(analysis.cycles.length, 1);
  assert.equal(analysis.cycles[0].complete, false);
  assert.equal(analysis.cycles[0].prerequisites, "MISSING");
  assert.ok(analysis.cycles[0].blockers.includes("REQUIRED_STAGE_PROOF_MISSING"));
  assert.ok(analysis.cycles[0].blockers.includes("EXTRACTION_PENDING"));
  assert.deepEqual(analysis.cycles[0].pending_extraction_refs, ["ext-1"]);
});

test("a cycle completes only with a verified required-key proof and merged jobs", () => {
  const owner = summary({
    required_stages: proof([{ source_key: "src-1", job_ref: "ext-1", verified: true }]),
  });
  const complete = analyzeTrace(trace([owner, extraction({ job_ref: "ext-1" })]));
  assert.equal(complete.cycles[0].prerequisites, "VERIFIED");
  assert.equal(complete.cycles[0].complete, true);
  assert.deepEqual(complete.cycles[0].blockers, []);
  assert.deepEqual(complete.cycles[0].merged_extraction_refs, ["ext-1"]);
  assert.equal(complete.cycles[0].required_keys[0].satisfied, true);

  // Observed jobs alone never certify a cycle: no proof, no completion.
  const noProof = analyzeTrace(trace([summary(), extraction({ job_ref: "ext-1" })]));
  assert.equal(noProof.cycles[0].complete, false);
  assert.equal(noProof.cycles[0].prerequisites, "MISSING");
  assert.ok(noProof.cycles[0].blockers.includes("REQUIRED_STAGE_PROOF_MISSING"));

  // Zero observed jobs is not "nothing was required".
  const zeroObserved = analyzeTrace(trace([summary()]));
  assert.equal(zeroObserved.cycles[0].complete, false);
  assert.ok(zeroObserved.cycles[0].blockers.includes("REQUIRED_STAGE_PROOF_MISSING"));

  // Unverified proof and unverified empty-stage are their own blockers.
  const unverified = analyzeTrace(
    trace([summary({ required_stages: proof([], { verified: false }) })]),
  );
  assert.equal(unverified.cycles[0].prerequisites, "UNVERIFIED");
  assert.ok(unverified.cycles[0].blockers.includes("REQUIRED_STAGE_PROOF_UNVERIFIED"));

  const emptyUnproven = analyzeTrace(trace([summary({ required_stages: proof([]) })]));
  assert.equal(emptyUnproven.cycles[0].complete, false);
  assert.ok(emptyUnproven.cycles[0].blockers.includes("REQUIRED_KEYS_UNVERIFIED_EMPTY"));

  const emptyVerified = analyzeTrace(
    trace([summary({ required_stages: proof([], { empty_source_verified: true }) })]),
  );
  assert.equal(emptyVerified.cycles[0].prerequisites, "VERIFIED");
  assert.equal(emptyVerified.cycles[0].complete, true);
});

test("merged extraction with an undecided lineage proposal still blocks the cycle", () => {
  const analysis = analyzeTrace(
    trace([
      summary({
        required_stages: proof([{ source_key: "src-1", job_ref: "ext-1", verified: true }]),
      }),
      extraction({ lineage_review_required: true }),
    ]),
  );
  assert.equal(analysis.jobs[1].observation, "EXTRACTION_MERGED");
  assert.ok(analysis.jobs[1].blockers.includes("UNRESOLVED_LINEAGE_PENDING"));
  assert.equal(analysis.cycles[0].complete, false);
  assert.ok(analysis.cycles[0].blockers.includes("UNRESOLVED_LINEAGE_PENDING"));
});

test("FAILED is unfinished while a retry is scheduled and terminal only without one", () => {
  const retry = analyzeTrace(trace([failedSummary("2026-12-08T00:05:00.000Z")]));
  assert.equal(retry.jobs[0].observation, "SUMMARY_RETRY_PENDING");
  assert.ok(retry.jobs[0].blockers.includes("SUMMARY_RETRY_SCHEDULED"));
  assert.ok(retry.jobs[0].evidence_limits.includes("UNFINISHED_AT_OBSERVATION"));
  assert.equal(retry.jobs[0].next_attempt_at, "2026-12-08T00:05:00.000Z");

  const terminal = analyzeTrace(trace([failedSummary(null)]));
  assert.equal(terminal.jobs[0].observation, "SUMMARY_TERMINAL_FAILED");
  assert.equal(terminal.jobs[0].next_attempt_at, null);
  assert.ok(!terminal.jobs[0].evidence_limits.includes("UNFINISHED_AT_OBSERVATION"));

  const extractionRetry = analyzeTrace(
    trace([
      summary(),
      extraction({
        merged: false,
        revisions: [
          { revision: 1, state: "RUNNING" },
          { revision: 2, state: "FAILED", next_attempt_at: "2026-12-08T00:05:00.000Z" },
        ],
      }),
    ]),
  );
  assert.equal(extractionRetry.jobs[1].observation, "EXTRACTION_RETRY_PENDING");
  assert.equal(extractionRetry.cycles[0].complete, false);
  assert.deepEqual(extractionRetry.cycles[0].failed_extraction_refs, ["ext-1"]);

  const extractionTerminal = analyzeTrace(
    trace([
      summary(),
      extraction({
        merged: false,
        revisions: [{ revision: 1, state: "FAILED", next_attempt_at: null }],
      }),
    ]),
  );
  assert.equal(extractionTerminal.jobs[1].observation, "EXTRACTION_TERMINAL_FAILED");
});

test("SUCCEEDED, merged and terminal extraction observations stay separate", () => {
  const analysis = analyzeTrace(
    trace([
      summary(),
      extraction({ job_ref: "ext-merged", merged: true }),
      extraction({ job_ref: "ext-pending", merged: false }),
      extraction({
        job_ref: "ext-terminated",
        merged: false,
        revisions: [{ revision: 1, state: "FAILED", next_attempt_at: null }],
      }),
      extraction({
        job_ref: "ext-queued",
        merged: false,
        revisions: [{ revision: 1, state: "QUEUED" }],
      }),
    ]),
  );
  const byRef = new Map(analysis.jobs.map((job) => [job.job_ref, job]));
  assert.equal(byRef.get("ext-merged")?.observation, "EXTRACTION_MERGED");
  assert.equal(byRef.get("ext-pending")?.observation, "EXTRACTION_MERGE_PENDING");
  assert.equal(byRef.get("ext-terminated")?.observation, "EXTRACTION_TERMINAL_FAILED");
  assert.equal(byRef.get("ext-queued")?.observation, "EXTRACTION_UNFINISHED");
  assert.equal(analysis.counts.EXTRACTION_MERGED, 1);
  assert.equal(analysis.counts.EXTRACTION_MERGE_PENDING, 1);
  assert.equal(analysis.counts.EXTRACTION_TERMINAL_FAILED, 1);
  assert.equal(analysis.counts.EXTRACTION_UNFINISHED, 1);
});

test("context compaction is never an ordinary maintenance cycle", () => {
  const reached = analyzeTrace(
    trace([
      summary({
        job_ref: "crop-1",
        mode: "CONTEXT_COMPACTION",
        target_reached: true,
        revisions: [{ revision: 1, state: "COMMITTED" }],
      }),
    ]),
  );
  assert.equal(reached.jobs[0].stage, "context_crop");
  assert.equal(reached.jobs[0].observation, "CROP_TARGET_REACHED");
  assert.equal(reached.jobs[0].counts_as_ordinary_cycle, false);
  assert.equal(reached.jobs[0].grants_stage_completion, true);
  assert.equal(reached.cycles.length, 0);

  const shortOfTarget = analyzeTrace(
    trace([
      summary({
        job_ref: "crop-2",
        mode: "CONTEXT_COMPACTION",
        target_reached: false,
        revisions: [{ revision: 1, state: "COMMITTED" }],
      }),
    ]),
  );
  assert.equal(shortOfTarget.jobs[0].observation, "CROP_UNFINISHED");
  assert.ok(shortOfTarget.jobs[0].blockers.includes("CROP_TARGET_NOT_REACHED"));

  const cropRetry = analyzeTrace(
    trace([
      summary({
        job_ref: "crop-3",
        mode: "CONTEXT_COMPACTION",
        revisions: [{ revision: 1, state: "FAILED", next_attempt_at: "2026-12-08T00:05:00.000Z" }],
      }),
    ]),
  );
  assert.equal(cropRetry.jobs[0].observation, "CROP_RETRY_PENDING");
  assert.equal(cropRetry.jobs[0].counts_as_ordinary_cycle, false);

  const cropTerminal = analyzeTrace(
    trace([
      summary({
        job_ref: "crop-4",
        mode: "CONTEXT_COMPACTION",
        revisions: [{ revision: 1, state: "FAILED", next_attempt_at: null }],
      }),
    ]),
  );
  assert.equal(cropTerminal.jobs[0].observation, "CROP_TERMINAL_FAILED");
});

test("a stale summary has a successor only when a replacement link is recorded", () => {
  const unlinked = analyzeTrace(
    trace([summary({ revisions: [{ revision: 1, state: "STALE" }] })]),
  );
  assert.equal(unlinked.jobs[0].observation, "SUMMARY_STALE");
  assert.equal(unlinked.jobs[0].successor, "UNLINKED");
  assert.ok(unlinked.jobs[0].blockers.includes("STALE_WITHOUT_RECORDED_SUCCESSOR"));

  const linked = analyzeTrace(
    trace([
      summary({
        replaced_job_ref: "sum-2",
        revisions: [{ revision: 1, state: "STALE" }],
      }),
    ]),
  );
  assert.equal(linked.jobs[0].successor, "LINKED");
  assert.ok(linked.jobs[0].blockers.includes("STALE_LINKED_REPLACEMENT"));
  assert.equal(linked.jobs[0].grants_stage_completion, false);
});

test("SUMMARIZING without a closed window is indeterminate, not a failure", () => {
  const openWindow = analyzeTrace({
    artifact,
    observation: { window_complete: false, window_end_sequence: 120 },
    events: [],
    jobs: [summary({ revisions: [{ revision: 1, state: "SUMMARIZING" }] })],
  });
  assert.equal(openWindow.jobs[0].observation, "INDETERMINATE");
  assert.ok(openWindow.jobs[0].blockers.includes("SUMMARY_STATE_UNCLOSED_WINDOW_OPEN"));
  assert.ok(openWindow.jobs[0].evidence_limits.includes("WINDOW_INCOMPLETE"));

  const closed = analyzeTrace({
    artifact,
    observation: { window_complete: false, window_end_sequence: 120 },
    events: [{ event_type: "consciousness.failed", sequence: 118, job_ref: "sum-1" }],
    jobs: [summary({ revisions: [{ revision: 1, state: "SUMMARIZING" }] })],
  });
  assert.equal(closed.jobs[0].observation, "SUMMARY_UNFINISHED");
});

test("an older compiled shape without mode is unclassified, never ordinary", () => {
  const analysis = analyzeTrace(
    trace([
      summary({
        job_ref: "legacy-1",
        mode: null,
        revisions: [{ revision: 1, state: "COMMITTED" }],
      }),
    ]),
  );
  assert.equal(analysis.jobs[0].stage, "unclassified");
  assert.equal(analysis.jobs[0].observation, "INDETERMINATE");
  assert.equal(analysis.jobs[0].counts_as_ordinary_cycle, false);
  assert.ok(analysis.jobs[0].evidence_limits.includes("LEGACY_SHAPE"));
  assert.equal(analysis.cycles.length, 0);
  assert.equal(analysis.unclassified_jobs, 1);
  assert.ok(analysis.notes.some((note) => note.startsWith("unclassified_mode:")));
});

test("counters, revision and source boundary survive classification", () => {
  const analysis = analyzeTrace(
    trace([
      summary({ attempt: 2, retry_round: 1 }),
      extraction({ generation: 3 }),
    ]),
  );
  assert.equal(analysis.jobs[0].attempt, 2);
  assert.equal(analysis.jobs[0].retry_round, 1);
  assert.equal(analysis.jobs[0].generation, null);
  assert.equal(analysis.jobs[0].latest_revision, 3);
  assert.equal(analysis.jobs[0].source_start_sequence, 0);
  assert.equal(analysis.jobs[0].source_end_sequence, 42);
  assert.equal(analysis.jobs[1].generation, 3);
  assert.equal(analysis.jobs[1].latest_revision, 3);
});

test("archived error codes map to distinct offline classes", () => {
  assert.equal(
    classifyErrorCode(
      "Error: SUMMARY_AGGREGATE_LIMIT: items_bytes=9441, candidate_byte_limit=8192; shorten items",
    ),
    "candidate_byte_limit",
  );
  assert.equal(
    classifyErrorCode(
      "Error: COMMITMENT_EXTRACTION_FAILED: COMMITMENT_EXTRACTION_INCOMPLETE: length:",
    ),
    "model_or_transport",
  );
  assert.equal(classifyErrorCode("COMMITMENT_EXTRACTION_SEGMENT_LIMIT"), "segment_limit");
  assert.equal(classifyErrorCode("COMMITMENT_COMPLETE_SOURCE_CAPACITY_BLOCKED"), "source_capacity");
  assert.equal(classifyErrorCode("EXTRACTION_SOURCE_MISSING"), "source_missing");
  assert.equal(classifyErrorCode("COMMITMENT_EXTRACTION_LEGACY_IDENTITY_AMBIGUOUS"), "identity_ambiguous");
  assert.equal(classifyErrorCode("Error: INVALID_WorkItem: missing decisions"), "schema_rejection");
  assert.equal(classifyErrorCode("PROCESS_INTERRUPTED"), "interrupted");
  assert.equal(classifyErrorCode("MEMORY_FIELD_LIMIT"), "candidate_byte_limit");
  assert.equal(classifyErrorCode(null), "none");
});

test("the collector ratio is a mixed job-record count, not a cycle or arm rate", () => {
  const jobs: JobFact[] = [];
  for (let index = 0; index < 208; index += 1) {
    const committed = index < 160;
    jobs.push(
      summary({
        job_ref: `sum-${index}`,
        revisions: committed
          ? [{ revision: 1, state: "SUMMARIZING" }, { revision: 2, state: "COMMITTED" }]
          : [
              { revision: 1, state: "SUMMARIZING" },
              { revision: 2, state: "FAILED", next_attempt_at: "2026-12-08T00:05:00.000Z" },
            ],
      }),
    );
  }
  for (let index = 0; index < 160; index += 1) {
    const merged = index < 103;
    jobs.push(
      extraction({
        job_ref: `ext-${index}`,
        merged,
        revisions: merged
          ? [{ revision: 1, state: "SUCCEEDED" }]
          : [{ revision: 1, state: "FAILED", next_attempt_at: "2026-12-08T00:05:00.000Z" }],
      }),
    );
  }
  const counted = mixedJobObservationCount([trace(jobs)]);
  assert.deepEqual(counted, {
    compaction_jobs: 208,
    extraction_jobs: 160,
    mixed_total: 368,
    compaction_completed: 160,
    extraction_completed: 103,
    mixed_completed: 263,
    interpreted_as: "mixed_job_records",
  });
});

test("classification output stays structural and carries no free text", () => {
  const analysis = analyzeTrace(
    trace([
      summary({ error_code: "SUMMARY_AGGREGATE_LIMIT" }),
      extraction({ merged: false, error_code: "COMMITMENT_EXTRACTION_INCOMPLETE" }),
    ]),
  );
  const serialised = JSON.stringify(analysis);
  assert.ok(!/prompt|transcript|quote|credential/i.test(serialised));
  assert.equal(analysis.jobs[0].error_class, "candidate_byte_limit");
  assert.equal(analysis.jobs[1].error_class, "model_or_transport");
  assert.equal(opaqueRef("job-1"), opaqueRef("job-1"));
  assert.notEqual(opaqueRef("job-1"), opaqueRef("job-2"));
});

test("a required key whose job is absent stays incomplete with unknown availability", () => {
  const analysis = analyzeTrace(
    trace([
      summary({
        required_stages: proof([{ source_key: "src-1", job_ref: "ext-absent", verified: true }]),
      }),
    ]),
  );
  const cycle = analysis.cycles[0];
  assert.equal(cycle.complete, false);
  assert.ok(cycle.blockers.includes("REQUIRED_JOB_UNSTATEABLE"));
  assert.equal(cycle.required_keys[0].availability, "UNKNOWN");
  assert.equal(cycle.required_keys[0].satisfied, false);
});

test("a required key pointing at an unrecognised job state stays incomplete", () => {
  const analysis = analyzeTrace(
    trace([
      summary({
        required_stages: proof([{ source_key: "src-1", job_ref: "ext-weird", verified: true }]),
      }),
      extraction({ job_ref: "ext-weird", merged: null, revisions: [{ revision: 1, state: "MYSTERY" }] }),
    ]),
  );
  assert.equal(analysis.cycles[0].complete, false);
  assert.ok(analysis.cycles[0].blockers.includes("REQUIRED_JOB_STATE_UNKNOWN"));
  assert.equal(analysis.cycles[0].required_keys[0].satisfied, false);
});

test("a key shared with another owner's job needs explicit verification", () => {
  const sharedJob = extraction({ job_ref: "ext-shared", owner_ref: "sum-2" });
  const unverified = analyzeTrace(
    trace([
      summary({ required_stages: proof([{ source_key: "src-9", job_ref: "ext-shared" }]) }),
      sharedJob,
    ]),
  );
  assert.equal(unverified.cycles[0].complete, false);
  assert.ok(unverified.cycles[0].blockers.includes("SHARED_JOB_UNVERIFIED"));
  assert.equal(unverified.cycles[0].required_keys[0].shared, true);
  assert.equal(unverified.cycles[0].required_keys[0].availability, "OBSERVED");

  const verified = analyzeTrace(
    trace([
      summary({
        required_stages: proof([{ source_key: "src-9", job_ref: "ext-shared", verified: true }]),
      }),
      sharedJob,
    ]),
  );
  assert.equal(verified.cycles[0].complete, true);
  assert.equal(verified.cycles[0].required_keys[0].satisfied, true);
});

test("an explicitly verified NOT_REQUIRED key needs no job", () => {
  const notRequired = analyzeTrace(
    trace([
      summary({
        required_stages: proof([{ source_key: "src-empty", not_required: true, verified: true }]),
      }),
    ]),
  );
  const key = notRequired.cycles[0].required_keys[0];
  assert.equal(notRequired.cycles[0].complete, true);
  assert.equal(key.not_required, true);
  assert.equal(key.availability, "NOT_REQUIRED");
  assert.equal(key.satisfied, true);

  const unverified = analyzeTrace(
    trace([
      summary({
        required_stages: proof([{ source_key: "src-empty", not_required: true }]),
      }),
    ]),
  );
  assert.equal(unverified.cycles[0].complete, false);
  assert.ok(unverified.cycles[0].blockers.includes("REQUIRED_KEY_UNVERIFIED"));
});

test("an unresolved candidate disposition keeps the cycle incomplete", () => {
  const keys = [{ source_key: "src-1", job_ref: "ext-1", verified: true }];
  const pending = analyzeTrace(
    trace([
      summary({ required_stages: proof(keys, { unresolved_disposition: "PENDING" }) }),
      extraction({ job_ref: "ext-1" }),
    ]),
  );
  assert.equal(pending.cycles[0].complete, false);
  assert.equal(pending.cycles[0].unresolved_disposition, "PENDING");
  assert.ok(pending.cycles[0].blockers.includes("UNRESOLVED_DISPOSITION_PENDING"));

  const unknown = analyzeTrace(
    trace([
      summary({
        required_stages: { verified: true, keys, provenance: "cycle.required_keys" },
      }),
      extraction({ job_ref: "ext-1" }),
    ]),
  );
  assert.equal(unknown.cycles[0].complete, false);
  assert.equal(unknown.cycles[0].unresolved_disposition, "UNKNOWN");
  assert.ok(unknown.cycles[0].blockers.includes("UNRESOLVED_DISPOSITION_UNKNOWN"));
});

test("duplicate aliases of one job satisfy every key once and are noted", () => {
  const duplicated = analyzeTrace(
    trace([
      summary({
        required_stages: proof([
          { source_key: "src-a", job_ref: "ext-1", verified: true },
          { source_key: "src-b", job_ref: "ext-1", verified: true },
        ]),
      }),
      extraction({ job_ref: "ext-1" }),
      extraction({ job_ref: "ext-1" }),
    ]),
  );
  assert.equal(duplicated.cycles[0].complete, true);
  assert.equal(duplicated.cycles[0].required_keys.length, 2);
  assert.deepEqual(
    duplicated.cycles[0].required_keys.map((key) => key.satisfied),
    [true, true],
  );
  assert.ok(duplicated.notes.includes("duplicate_job_refs"));
});

test("a missing next_attempt_at field cannot prove terminal", () => {
  const summaryMissing = analyzeTrace(
    trace([summary({ revisions: [{ revision: 1, state: "FAILED" }] })]),
  );
  assert.equal(summaryMissing.jobs[0].observation, "INDETERMINATE");
  assert.equal(summaryMissing.jobs[0].next_attempt_availability, "UNKNOWN");
  assert.ok(summaryMissing.jobs[0].blockers.includes("NEXT_ATTEMPT_AVAILABILITY_UNKNOWN"));
  assert.ok(summaryMissing.jobs[0].evidence_limits.includes("NEXT_ATTEMPT_UNKNOWN"));

  const extractionMissing = analyzeTrace(
    trace([
      summary(),
      extraction({ merged: false, revisions: [{ revision: 1, state: "FAILED" }] }),
    ]),
  );
  assert.equal(extractionMissing.jobs[1].observation, "INDETERMINATE");
  assert.equal(extractionMissing.jobs[1].next_attempt_availability, "UNKNOWN");

  const cropMissing = analyzeTrace(
    trace([
      summary({
        job_ref: "crop-9",
        mode: "CONTEXT_COMPACTION",
        revisions: [{ revision: 1, state: "FAILED" }],
      }),
    ]),
  );
  assert.equal(cropMissing.jobs[0].observation, "INDETERMINATE");
  assert.equal(cropMissing.jobs[0].next_attempt_availability, "UNKNOWN");

  const explicitNull = analyzeTrace(
    trace([summary({ revisions: [{ revision: 1, state: "FAILED", next_attempt_at: null }] })]),
  );
  assert.equal(explicitNull.jobs[0].observation, "SUMMARY_TERMINAL_FAILED");
  assert.equal(explicitNull.jobs[0].next_attempt_availability, "OBSERVED");
});

test("only an event naming this job closes its observation", () => {
  const unrelated = analyzeTrace({
    artifact,
    observation: { window_complete: false, window_end_sequence: 120 },
    events: [{ event_type: "consciousness.committed", sequence: 118, job_ref: "sum-9" }],
    jobs: [summary({ revisions: [{ revision: 1, state: "SUMMARIZING" }] })],
  });
  assert.equal(unrelated.jobs[0].observation, "INDETERMINATE");
  assert.ok(unrelated.jobs[0].blockers.includes("SUMMARY_STATE_UNCLOSED_WINDOW_OPEN"));

  const own = analyzeTrace({
    artifact,
    observation: { window_complete: false, window_end_sequence: 120 },
    events: [{ event_type: "consciousness.committed", sequence: 118, job_ref: "sum-1" }],
    jobs: [summary({ revisions: [{ revision: 1, state: "SUMMARIZING" }] })],
  });
  assert.equal(own.jobs[0].observation, "SUMMARY_UNFINISHED");
});

test("a shared required extraction with unresolved lineage blocks this cycle too", () => {
  // Scheduler counterexample: merged=true on a job enqueued by another owner, with
  // an undecided lineage proposal, while this cycle's own disposition is NONE.
  const analysis = analyzeTrace(
    trace([
      summary({
        required_stages: proof([{ source_key: "src-shared", job_ref: "ext-shared", verified: true }]),
      }),
      extraction({
        job_ref: "ext-shared",
        owner_ref: "sum-2",
        lineage_review_required: true,
      }),
    ]),
  );
  const cycle = analysis.cycles[0];
  assert.equal(cycle.complete, false);
  assert.ok(cycle.blockers.includes("UNRESOLVED_LINEAGE_PENDING"));
  assert.equal(cycle.required_keys[0].satisfied, false);
  assert.deepEqual(cycle.merged_extraction_refs, ["ext-shared"]);
  assert.ok(cycle.required_extraction_refs.includes("ext-shared"));
});

test("a shared required extraction without unresolved work still completes", () => {
  const analysis = analyzeTrace(
    trace([
      summary({
        required_stages: proof([{ source_key: "src-shared", job_ref: "ext-shared", verified: true }]),
      }),
      extraction({ job_ref: "ext-shared", owner_ref: "sum-2" }),
    ]),
  );
  assert.equal(analysis.cycles[0].complete, true);
  assert.deepEqual(analysis.cycles[0].merged_extraction_refs, ["ext-shared"]);
  assert.deepEqual(analysis.cycles[0].required_keys.map((key) => key.satisfied), [true]);
});

test("an explicitly unverified key cannot default to verified on owner match", () => {
  const analysis = analyzeTrace(
    trace([
      summary({
        required_stages: proof([{ source_key: "src-1", job_ref: "ext-1", verified: false }]),
      }),
      extraction({ job_ref: "ext-1" }),
    ]),
  );
  assert.equal(analysis.cycles[0].complete, false);
  assert.ok(analysis.cycles[0].blockers.includes("REQUIRED_KEY_UNVERIFIED"));
  assert.equal(analysis.cycles[0].required_keys[0].satisfied, false);
});

test("duplicate source keys with conflicting associations are rejected", () => {
  const analysis = analyzeTrace(
    trace([
      summary({
        required_stages: proof([
          { source_key: "src-dup", job_ref: "ext-1", verified: true },
          { source_key: "src-dup", job_ref: "ext-2", verified: true },
        ]),
      }),
      extraction({ job_ref: "ext-1" }),
      extraction({ job_ref: "ext-2" }),
    ]),
  );
  assert.equal(analysis.cycles[0].complete, false);
  assert.ok(analysis.cycles[0].blockers.includes("REQUIRED_KEY_CONFLICT"));
  assert.deepEqual(
    analysis.cycles[0].required_keys.map((key) => key.satisfied),
    [false, false],
  );
});
