# Issue #147 WP A — archived maintenance trace analysis

Work package A (Hermes local CLI, `opencode-go` / `deepseek-v4.1-flash`; private session identity retained with the orchestration logs).
Baseline `6b26b4c9a97e101fd5085357649ac771eba8a128`; branch `codex/issue147-maintenance-cycle`.
[Plan](../../fix_20261211_issue147_maintenance_cycle.en.md) · [中文计划](../../fix_20261211_issue147_maintenance_cycle.md) · [Planning evidence](planning-evidence.md).

Scope: read-only archaeology of individual archived maintenance job records, plus an
offline classifier and fixtures. No archive was expanded, no NAS/archive/deployed
instance/credential was modified, no product or provider call was made, no full test
suite, benchmark, commit, push or PR. Private artifact identities, paths and raw
error strings stay under `.local/issue147/`; this file carries structure and counts only.

## 1 Artifacts and integrity

Source package: `issue122-stage-e-artifacts-and-exports` as recorded in
`.local/archives/issue122-stage-e-closeout-receipt.json` — archive 2,365,679,497 bytes,
424,891 members, receipt `archiveSHA256 f30476f9d3f171a880cdedb669054085a1508f4a797e7e5d5d7718d748db811d`,
`manifestSHA256 f843fe43ebeb9e60294da91a6f8bd0b363b38ef0a8561f9476143acf5844f3a8`.
The mounted copy's archive size and member count match the receipt, and the member
listing count matches the recorded 424,891.

What was actually verified, and what was not:

- **Manifest identity (done).** The package manifest itself was hashed read-only:
  127,397,157 bytes, `sha256 f843fe43ebeb9e60294da91a6f8bd0b363b38ef0a8561f9476143acf5844f3a8`,
  equal to the receipt's `manifestSHA256`. Its 234 journal rows were selected into a
  small private index (`.local/issue147/archive-scratch/journal-manifest.json`) and are
  reused without re-reading the archive.
- **Member-level verification (done).** Four journal members were extracted to scratch
  and matched their manifest entry exactly on bytes and sha256 (see §2). 5,870 CAS
  object members were read and every one matched its content address
  (`sha256(content) == member name`, which is also the digest the manifest records):
  4,593 in the job-resolution pass and 1,277 in the failure/decision-detail pass, zero
  mismatches, zero unresolved job revisions.
- **Whole-archive digest (NOT verified this session).** `shasum -a 256` over the 2.4 GB
  member was attempted and hit the 600 s foreground limit with an empty log. No
  whole-archive hash claim is made here; the receipt's value is quoted, not re-proved.
  Integrity for this analysis rests on the per-member checks above.

## 2 Selected members and exports

The archive holds five run exports. `export-dc884116-70bb0017` and
`export-dc884116-3bd0ac89` are two exports of the same 108-run set: **the manifest's
journal sha256 is identical for all 108 same-numbered runs** (108/108, zero
differences), so one export was skipped to avoid double counting. The earlier weaker
check (equal frame/mutation/event/object counts) is superseded by this digest equality:
seven run numbers also appear in the smaller exports, which is why the comparison is
keyed on the full member path rather than on the run number alone.

| Export | Runs | Journal members |
| --- | --- | --- |
| `export-dc884116-3bd0ac89` (run set A) | 108 | 108 |
| `export-cf51f63b-7c76bffe` | 6 | 6 |
| `export-7095fa35-…` | 6 | 6 |
| `export-ea3c4f72-…` | 6 | 6 |
| `export-dc884116-70bb0017` (duplicate) | 108 | skipped |

Deduplicated population actually classified: **126 journals, 73,984 journal frames,
50,146 maintenance-relevant log events, 4,593 job-record revisions.**
(Counting both duplicate exports the census reads 234 journals / 137,637 frames.)

Extracted sample, all manifest-verified: run-set A run 1 (`a9660818…`), run-set A run 172
(`230c0b8a…`), backfill run 1 (`bbb56975…`), `e1-r3` run 10 (`6866056a…`).

## 3 The 368 denominator

| Quantity | Value |
| --- | --- |
| Job records in run set A | 368 = 208 `CompactionJob` + 160 `MemoryExtractionJob` |
| Records complete on the collector criterion | 263 = 160 committed summaries + 103 merged extractions |
| Records incomplete | 105 = 48 failed summaries + 57 failed extractions |

So 263/368 is a **mixed job-record count over two different record types**, not a cycle
success rate, not a summary-only rate and not an arm count. The 28% gap is not a single
pipeline defect; it splits into summary-stage and extraction-stage failures. Jobs per run
in run set A: 0→7 runs, 1→6, 2→31, 3→33, 4→18, 5→13, 6→9, 7→4, 8→3, 9→2.

## 4 Observed categories (deduplicated population)

| Record type | Latest state | Count |
| --- | --- | --- |
| `CompactionJob` | `COMMITTED` | 185 |
| `CompactionJob` | `FAILED` | 58 |
| `MemoryExtractionJob` | `SUCCEEDED` and `merged=true` | 121 |
| `MemoryExtractionJob` | `FAILED` | 64 |

- Every `CompactionJob` observed is `mode=WORKING_MEMORY`. **No `CONTEXT_COMPACTION`
  job record exists** in the archive.
- **No `STALE`** state, **no `SettingsApplication`** record, and **no terminal failure**
  (no `FAILED` with `next_attempt_at = null`) was observed.
- Every observed `FAILED` record carried a scheduled `next_attempt_at`: at the end of
  each run window these were unfinished, not terminal.

## 5 Failure classes (distinct failed records: 122 = 58 + 64)

| Stage | Class | Count | Product signal |
| --- | --- | --- | --- |
| Summary | candidate byte limit | 53 | `SUMMARY_AGGREGATE_LIMIT` (e.g. 9,441 > 8,192 bytes) |
| Summary | schema rejection | 3 | `INVALID_WorkItem` (missing `decisions`) |
| Summary | schema rejection | 1 | truncated/garbled JSON (`SyntaxError: Unexpected token`) |
| Summary | candidate byte limit | 1 | `MEMORY_FIELD_LIMIT` |
| Extraction | model output incomplete | 64 | `COMMITMENT_EXTRACTION_FAILED: COMMITMENT_EXTRACTION_INCOMPLETE` |

Not observed at all: `COMMITMENT_COMPLETE_SOURCE_CAPACITY_BLOCKED`,
`COMMITMENT_EXTRACTION_SEGMENT_LIMIT`, `EXTRACTION_SOURCE_MISSING`,
`COMMITMENT_EXTRACTION_LEGACY_IDENTITY_AMBIGUOUS`, `PROCESS_INTERRUPTED`,
`ATTACHMENT_SOURCE_WITHDRAWN`, invalid-quote rejections, lineage-review requirements.

Two consequences, stated as record facts rather than causes:

1. The dominant extraction failure is **incomplete model output**, not source capacity.
2. The dominant summary failure is a **deterministic candidate-size overflow**
   (`SUMMARY_AGGREGATE_LIMIT`, `MEMORY_FIELD_LIMIT`). The archived v3 retry path
   re-queued those records: the frozen model **source** was reused, while the retried
   call went through the v3 reduced candidate/validation prompt path (`consciousness.retry`
   records `previous_error` plus a `segment` index), not demonstrably through a
   byte-identical prompt. The product's non-retryable regex does not match either code,
   which is why a `next_attempt_at` was still written.
   This is evidence about the archived v3 build only. Current main is v4; nothing here
   shows that the current policy, a #147 retry change, or R2's source-capacity replan
   would cure a candidate-aggregate overflow — the summary candidate cap is a different
   limit from source-capacity and segment-limit, and R2's replan targets the latter two.
   R2's bounded replan stays required by construction, without an incidence claim.

## 6 Retry, attempt and no-progress observations

- Summary failures in run set A: `attempt=1` on 43 records, `attempt=2` on 5;
  `retry_round` 0 on 43, 1 on 5. Extraction: `round` 0 on 156 and 1 on 29 records
  (deduplicated population), `generation` always 0.
- Event stream (deduplicated): `consciousness.failed` 73 — all 73 map to
  `CompactionJob` records; `consciousness.retry` 33, all `attempt=2`, with `segment`
  indices 0–5, i.e. retries happen inside one summary job per segment;
  `consciousness.maintenance_stalled` 4, each recording `covered_event_sequence` below
  `target` (e.g. 477 → 542), i.e. a real no-progress signal already exists.
- **No extraction failure event exists**: extraction failures are visible only in the
  job record. Any diagnostic that relies on the event stream alone cannot see them.
- Within-observation recovery among records that had at least one `FAILED` revision:
  summaries 9/67 reached `COMMITTED`, extractions 12/76 reached `SUCCEEDED`; two
  failure episodes appeared on 6 summary and 17 extraction records.

## 7 Merge, crop and Settings distinctions

- `merged` is a separate flag from `SUCCEEDED`. No `SUCCEEDED`-but-unmerged record was
  observed, so "model finished, merge never recorded" is **NOT_TESTED** in the archive
  (it is fixture-covered in §9).
- **Every** observed extraction record belongs to a summary that had already
  `COMMITTED` (121 merged + 64 failed). 64/185 extraction records were still `FAILED`
  at observation end while their owning summary had advanced coverage. This is the
  concrete trace behind design decisions 1 and 6: a committed summary is not cycle
  evidence, and per-source processing proof cannot be derived from summary coverage.
- Ambiguous lineage (`merged` plus an undecided proposal) has **no archive sample**;
  it must not be inferred from `merged=true`.
- 39 `context.maintenance_decision` events were recorded (band `NORMAL`, occupancy
  ≈0.62–0.63 of a 1,000,000-token window, output reserve 4,096). They are per-request
  usage-band decisions; **no crop job was written**, so "decision recorded" must not be
  read as "crop executed".
- Settings-owned cycles have no archive sample; the Settings path stays NOT_TESTED here.
- **No required-key proof exists in these traces.** The archive keeps job records and
  journal events, not the cycle's required-key/job manifest or an unresolved-candidate
  disposition. Under the classifier's rules (§9) that means every archived cycle is
  reported as `prerequisites: MISSING` and **no archived cycle is ever claimed
  complete**; only per-job stage observations are reported. Observed job counts and
  owner references are not a substitute for an exhaustive requirement set.
- `RAW_TRANSCRIPT_LEAK` from the earlier Stage E summary is an exit-surface outcome. It
  is neither confirmed nor refuted by these records and is not used as a cause.

## 8 Trace-to-fix evidence for package B

1. Cycle identity must join summary + required extraction per source key; a committed
   summary alone grants nothing (64 counter-examples observed).
2. Terminal means `FAILED` **and** `next_attempt_at == null`. The archive contains zero
   such records; classification must therefore keep "unfinished at observation"
   separate from "terminal" by construction (fixtures 4, 5, 6).
3. Deterministic candidate-size failures were re-queued by the archived v3 path (54
   records: frozen source reused, reduced candidate/validation retry prompt, segment
   index recorded). That is a repeating-limit shape, so B needs a bounded repair entry;
   it is not evidence that current v4 or a #147 retry change already fixes the
   candidate-aggregate cap, and it is not the source-capacity case R2's replan targets.
4. Extraction incompleteness (64/64) with occasional retry success (12/76) argues for
   bounded retry plus a preserved first error, not silent pending.
4b. Cycle completion must be decided from a durable required-key/job proof (including
   explicit verified NOT_REQUIRED keys and an unresolved-disposition state). The archive
   has none, so no archived cycle can be called complete — which is itself the strongest
   available argument that summary coverage is not processing proof.
5. Per-attempt counters (`attempt`, `retry_round`, `round`, `generation`) and segment
   indices are real, distinct fields; they must be persisted and reported, never
   recomputed from revision counts.
6. `consciousness.maintenance_stalled` already supplies a diagnostic no-progress
   signal; a maintenance cycle should surface it, not convert it into a failure.
7. Extraction state must be read from job records; the event stream alone cannot show
   extraction failure or merge state.

## 9 Offline classifier and fixtures

Added (the only files added by WP A):

- `test_case/offline/issue147/helpers/history-classification.ts` — deterministic
  classifier over reduced, sanitised traces. Enforces: summary commit = stage evidence
  only; crop is never an ordinary cycle; `FAILED` with a scheduled `next_attempt_at` is
  unfinished and only an **explicit null** is terminal (a missing field leaves
  `next_attempt_availability: UNKNOWN` and the record `INDETERMINATE`); `SUCCEEDED`
  without `merged` is merge-pending; `merged` with an undecided lineage proposal still
  blocks; `STALE` successor only with a recorded link; unrecognised/legacy shapes are
  `INDETERMINATE`.
  Cycle completion now requires an optional durable `required_stages` proof on the
  summary owner: `verified: true`, a validated `keys[]` association set (each key
  resolved to a merged extraction job, or explicitly `not_required` **and** verified), a
  shared job associated by another owner only when that key is explicitly verified, and
  `unresolved_disposition: "NONE"`. A cycle whose proof is absent is `MISSING`, whose
  proof is unvalidated is `UNVERIFIED`, and whose empty key set was not explicitly
  verified is `REQUIRED_KEYS_UNVERIFIED_EMPTY` — all incomplete. Zero observed jobs,
  owner matching, and duplicate aliases never imply `NOT_REQUIRED`. Closing events must
  name the record (`TraceEvent.job_ref`); an event from another owner never closes this
  observation.
  Required-key jobs are now evaluated as jobs in their own right: **any unresolved
  blocker on a referenced job blocks this cycle**, including `UNRESOLVED_LINEAGE_PENDING`
  on an extraction that another owner enqueued, so `merged=true` plus an undecided
  proposal can never certify completion through a shared job. The cycle's required /
  merged / pending / failed reference lists include those shared required jobs, not only
  owner-matched ones. An explicit `verified: false` is final and is never upgraded just
  because the job's owner matches, and two entries for one source key that disagree about
  their association are rejected as `REQUIRED_KEY_CONFLICT` instead of being collapsed.
  The population helper returns `interpreted_as: "mixed_job_records"`.
- `test_case/offline/issue147/history-classification.test.ts` — 13 synthetic,
  text-free fixtures covering the categories above, including the 208/160/263/368
  arithmetic and a structural-only output assertion.

Commands and results (local, this session):

- `npx tsx --test --test-concurrency=1 test_case/offline/issue147/history-classification.test.ts`
  — 25 fixtures (21 before the shared-required-job correction). First run after the
  required-key/availability changes:
  **`not ok 17 - an explicitly verified NOT_REQUIRED key needs no job`** — `# pass 20 /
  # fail 1`; cause: an unverified `not_required` key was accepted because no shared owner
  existed. Fixed by requiring `verified: true` for every `NOT_REQUIRED` disposition;
  retest at that point **21/21 pass, 0 fail** (the suite has since grown to 25). Earlier in
  the same package the pre-required-key suite
  ran 13/13 on first execution (no failing test), and the original helper defects
  (placeholder `retry_round`, missing counter propagation) were found by inspection.
- Negative controls (to prove the fixtures bite). (a) Treating a scheduled retry as
  terminal produced `not ok 4` (`12/13`). (b) After the required-key rework, removing the
  `prerequisites === "VERIFIED"` term did **not** discriminate, because the blocker list
  already prevented completion — recorded as a non-discriminating mutation. (c) Treating
  a missing required-stage proof as verified produced `not ok 1` and `not ok 2`
  (`19/21`). (d) Reproducing the pre-fix owner-only lineage scan (empty required-job
  blocker set plus lineage checked only on owner-matched jobs) produced
  `not ok 22 - a shared required extraction with unresolved lineage blocks this cycle too`
  (`24/25`). Every mutation was reverted and the suite re-ran green.
- Scheduler counterexample preserved. `not ok` here is the scheduler's own reproduction
  (`true !== false`: the cycle was reported complete although a shared required extraction
  carried unresolved lineage). Its exact scenario now lives in fixture 22 and in a private
  recheck script; the recheck prints
  `blockers: ["UNRESOLVED_LINEAGE_PENDING"]`, `satisfied: false`,
  `merged_extraction_refs: ["ext-shared"]` and ends `COUNTEREXAMPLE_RECHECK_PASS`.
- Suite state after this correction: **25 fixtures, 25 pass, 0 fail**
  (`package-a-test-10.log`). First failure of this round was
  `not ok 15 - a required key pointing at an unrecognised job state stays incomplete`
  (`24/25`), caused by propagating the referenced job's own blocker before the
  cycle-level `REQUIRED_JOB_STATE_UNKNOWN`; fixed by reporting the cycle-level reason for
  indeterminate jobs and propagating the job's blockers as well.
- `npx tsc --noEmit` — exit 0.
- `npm run docs:check` — pass (622 Markdown files, 4,352 local links, 0 errors;
  localization 138 sources / 140 pages / 782 units current). No `docs/fix/README.md`
  index row was added; linking this page is left to package E.

Not run, by instruction: full `npm test`, benchmark suites, live/product provider calls.

## 10 Limits

Archive samples are Stage E benchmark runs of one archived code baseline family (the
v3 line these exports were built from). Current main is v4; observed retry and limit
behaviour is not transferred to it. No required-key/job manifest, completion proof or
unresolved-disposition record exists in the archive, so the archive cannot establish
that any cycle completed — it only reports per-job stage states.

Absent from the archive and therefore NOT_TESTED: crop job execution and exit,
Settings-owned cycles, `STALE` handling, terminal failures (no `FAILED` record carried an
explicit null `next_attempt_at`), ambiguous lineage disposition, image-only sources,
capacity-blocked exit, restart/ACK crash boundaries, and v1→v2 receipt behaviour. The
classifier fixtures cover classification semantics only; they are not evidence about
product behaviour. No claim in this file extends beyond the observed records.
