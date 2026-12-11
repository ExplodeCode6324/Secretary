# #144 计划复核 / Plan review

[中文计划](../../fix_20261212_issue144_world_log_recall.md) · [English plan](../../fix_20261212_issue144_world_log_recall.en.md)

## R1 — CHANGES_REQUIRED

- 2026-12-12; independent local Claude Code 2.1.336, served model `claude-opus-5-5`; session `07b765f5-1e16-4825-9a06-0d11eac72e5e`.
- Reviewed HEAD `f81806bca2c5ac7ec717f0047bf59402b0905428`, product base `14c8b8d`, workflow `8be8e4d`.
- Read-only tools (Read/Glob/Grep); no implementation, product tests, online workload, merge or deployment.
- Reviewer received the full English plan and issue snapshot; inspected actual sources listed below. Chinese/English equivalence was not independently checked in R1.
- 调度处置 / Disposition: F1–F4 全部采纳，双语计划新增 §4.6；8 项非阻塞意见也纳入合同/验收（历史材料限制已存在）。All four blockers accepted and resolved in bilingual §4.6; nonblocking implementation decisions are also recorded. Re-review pending.
- 文档首错 / First docs check: missing two existing links into uninitialized `src/pi_resource`; initialized locally at the exact pinned `16787ad5b2dc748047f314ca1bfe7708f30f54f3`. Retest passed: 634 Markdown files, 4467 links; 140 sources / 142 localized pages / 815 translation units current. No tracked product files changed.

### Reviewer result (verbatim public conclusion)

**Conclusion: `CHANGES_REQUIRED`.** This is a plan review only. The plan's overall direction is sound, but four parts need tightening before Master is asked to approve implementation. Each fix is a small change to the plan text plus a few added tests, not a redesign.

## What I reviewed

- **HEAD:** `f81806bca2c5ac7ec717f0047bf59402b0905428` on `codex/issue144-world-log-recall`, clean at session start. I only had read-only tools, so I couldn't run `git rev-parse` myself; this matches the session's git snapshot. Product baseline is `14c8b8d`, workflow commit is `8be8e4d`.
- **Workflow:** `AGENTS.md`, `workflows/review.md`, `development.md`, `agent-registry.md`.
- **Plan and evidence:** the full English plan and issue snapshot you supplied, and `docs/fix/evidence/issue144-world-log-recall/inventory.md`. I confirmed both the Chinese and English plan files exist but didn't compare them line by line.
- **Source:** `memory-search.ts`, `store.ts`, `world-recall.ts`, `world.ts` (pending/browse/keyset), `main-tools.ts`, `main-system.ts`, `main-loop.ts`, `context-assembly.ts`, `memory-summary.ts`, `summary.ts`, `maintenance-cycle.ts`, `maintenance-recovery.ts`, `memory-maintenance.ts`, `memory-extraction.ts`, `attachment-form.ts`, `retention.ts`, `activity.ts`, `diagnostics.ts`, and the contract fields in `contracts.ts`.
- **Tests:** every offline test file the plan names exists.
- **Not run:** no product, PG, online or docs tests, as instructed.

## Blocking findings

### F1 (High): The plan doesn't say where maintenance's extra World/Log material goes in the summary request, and the obvious place lets it authorize constraint changes

- **Source:**
  - `summary.ts:61-65` copies `plan.extra` into every segment's request.
  - `summary.ts:370-377` and `:401-408` accept a constraint retraction or addition if its `source_quote` appears in the segment text **or anywhere in `plan.extra`**.
  - `memory-summary.ts:225-251` already puts runtime Task summaries and notifications in `extra`.
  - `summary.ts:153-163` counts `extra` as fixed input that is never split, and `:216` caps a job at 64 segments.
- **Problem:** Section 4.4 promises to keep three things apart: raw-message coverage, read-only supplemental context, and legitimate support for state changes. The cheapest implementation (adding World facts and old Log text to `extra`) would let:
  - superseded old text, model-inferred facts, pending candidates or Task summaries authorize retracting or adding standing constraints;
  - a large supplement fail the whole job with `SUMMARY_FIXED_INPUT_CAPACITY_BLOCKED`.

  Putting supplements into `sources` instead would mix them into covered sources and into `sourceTime` (`summary.ts:412-422`).
- **Required plan change:**
  - Name a separate, labelled carrier for supplements that can be paged or segmented. It must stay out of `sources`, `source_hash`, covered IDs and activity time.
  - Add a table of which supplemental sources may authorize a constraint change. The core use case "World corrected, old summary stale" needs some allowed path, for example a current committed MASTER-source fact with active evidence, or its authenticated original event. Name what must never authorize: MODEL_INFERENCE, TASK_REPORT, pending, superseded/withdrawn, and Task summaries. Record the authorizing reference.
  - Say what happens when supplements exceed capacity, given the 64-segment cap: page/segment, or a truthful unfinished state. Optional supplements must never block the job.
  - Bump the policy version.
  - Add focused tests that confirm each allowed source works and each forbidden one is rejected.

### F2 (Medium): It's unclear whether ordinary maintenance will write to World

- **Source:** Ordinary maintenance has no World code today. Summary produces Consciousness items and constraints only. Extraction produces verbatim commitment quotes only (`memory-extraction.ts:135`, `:479-549`).
- **Problem:** Section 4.4 says "Needed changes use the existing #146/#124 admission/delta path". This could mean maintenance starts proposing World changes, which would be a new caller of #146 admission and a risk of a second writer.
- **Required plan change:** State plainly that maintenance treats World as read-only input and writes only through the existing Consciousness/commitment merge. Any World correction it notices stays a deferred proposal for Main or Master. If maintenance proposals to World are actually intended, that is new scope and needs its own design.

### F3 (Medium): The World paging mechanism the plan relies on doesn't exist

- **Source:** `world.ts:909-1004`. Pages are ordered by ID; the cursor holds only the filter JSON and the last ID, with no watermark or time anchor. Each page re-checks "is this fact current" using a fresh `now()`. `worldSnapshot` (`world-recall.ts:22-77`) is an in-memory cache, not something a cursor can point back to.
- **Problem:** Section 4.1 says to "use an existing snapshot/fact revision" for deterministic paging. Under the current mechanism, facts crossing a `valid_to` boundary between pages, or created mid-paging with a smaller ID, are skipped or duplicated. That breaks resumable enumeration for maintenance and #145.
- **Required plan change:** Define what the World cursor contains:
  - contract version, filter digest, and a journal-sequence watermark that decides membership (`Store.firstSequence` or projection frames already support this);
  - a frozen `as_of` time for time-based membership, and an ID tie-break;
  - per-row current status at read time, without changing membership;
  - facts created after the watermark are excluded, and the reported upper bound lets the caller start a new range;
  - cursors are rejected after a World policy or genesis change.

  Add tests for: a `valid_to` boundary between pages, a correction and a retraction during paging, and a restart.

### F4 (Medium): The current Log read leaks withdrawn content, and the plan doesn't name the cases or the searchable text

- **Source:** When `searchDocument` returns null, `memory-search.ts:144-147` falls back to the raw payload bytes. As a result:
  - a user-role `main.message` tied to an attachment whose input was withdrawn returns its full content (`withdrawnSource`, `attachment-form.ts:456`);
  - a withdrawn `input.accepted` returns the Input record's metadata;
  - host turn-context messages, which carry earlier injected recall text, come back looking like originals.

  Separately, `memory-search.ts:79-81` indexes only Task summaries, so a detail that exists only in a Task's full `detail_ref` output can't be found by search.
- **Required plan change:**
  - The shared source layer must check withdrawal for both `input.accepted` and attachment-tagged `main.message` (via `assertActiveSourceEvents`/`withdrawnSource`), return a status with no body, and mark host turn-context or other derived messages as derived rather than original.
  - Decide which original texts go into the search index: Task `detail_ref` text, attachments, notifications. Note the `SEARCH_POLICY` bump and index rebuild that follow.
  - Add these cases to the "Dual-source reads" row of the test matrix.

## Non-blocking (fine to settle under an approved plan; record the decisions)

1. **Tool result capacity.** `memoryToolResult` (`main-tools.ts:909-969`) replaces a combined `{facts, logs}` result entirely with `tool_result_capacity`, and drops search hits without giving a way to continue. Test combined results, a single oversized fact, and World pages.
2. **New `memory_list` tool.** If added, it must go on the failure-action and environment read-only allowlists (`main-tools.ts:124-147`) and get an activity label.
3. **Automatic Log recall.** It adds an async PG query to the synchronous turn assembly (`main-system.ts`, `main-loop.ts:596`).
   - Freeze the recall result into the prompt snapshot before commit.
   - Replay and reassembly must reuse `recall_ref`, not query again.
   - Decide the behaviour for the Settings assembly paths (`context-assembly.ts:180`, `:217`).
4. **Pre-#144 jobs and cycle identity.**
   - **States to test:** in-flight jobs with a saved `progress_ref` (the old plan is reused), without one (recomputed), with `final_candidate_ref`, with extraction pending, `TERMINAL_FAILED`, and legacy owners from `restoreMaintenanceCycles`.
   - **Selection timing:** freeze the supplement selection before the summary plan is built. Today's runtime Task list is read live until the first checkpoint (`memory-summary.ts:178-198`).
   - **Cycle identity:** keep supplements out of the version-1 cycle manifest. The cycle ID is a hash of that manifest, which is rebuilt on every attempt (`maintenance-cycle.ts:104`, `:192-214`), so changing it would create a new cycle for the same job.
5. **Settings refresh path.** `fullMemoryRefresh` (`settings.ts:110`) should be declared either in or out of scope, and regression-tested either way.
6. **Time filters.** `occurred_at` isn't guaranteed to rise with event sequence. Scan by sequence and filter by time; don't binary-search on time (overlaps #125).
7. **Retired Task executions** (`retention.ts:34-41`) should get their own status, separate from "missing CAS".
8. **#122 traces.** Private-trace checking before blaming a cause, and the C16 `RAW_TRANSCRIPT_LEAK` caveat, are correctly carried forward. Keep them.

## Already adequate

- Reads and enumeration work without PG; the Log cursor freezes the event-sequence upper bound and journal watermark, and skips empty matching pages.
- The six result states are kept separate.
- Retrieval keeps exact search alongside the new lexical mode.
- Recall modes off/shadow/on: off no longer computes anything.
- The fixed prompt prefix stays apart from dynamic data.
- Revalidation happens before publication.
- Diagnostics stay read-only.
- Task default/strict isolation is preserved.
- The work packages state their ordering and which ones can't run in parallel.
- Testing is focused, has no cumulative caps, and treats the full benchmark as non-gating as Master directed.
- Master's executor override for this round and the version-controlled workflow files are recorded and respected.

Once F1–F4 are written into both plan files, I'll re-review. A pass then would approve only the plan for Master's decision; implementation CI, PG, online evidence and implementation review remain future gates.
