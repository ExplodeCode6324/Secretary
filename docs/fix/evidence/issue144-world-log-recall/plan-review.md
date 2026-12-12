# #144 计划复核 / Plan review

[中文计划](../../fix_20261212_issue144_world_log_recall.md) · [English plan](../../fix_20261212_issue144_world_log_recall.en.md)

## R1 — CHANGES_REQUIRED

- 2026-12-12; independent local Claude Code 2.1.336, served model `claude-opus-5-5`; session `07b765f5-1e16-4825-9a06-0d11eac72e5e`.
- Reviewed HEAD `f81806bca2c5ac7ec717f0047bf59402b0905428`, product base `14c8b8d`, workflow `8be8e4d`.
- Read-only tools (Read/Glob/Grep); no implementation, product tests, online workload, merge or deployment.
- Reviewer received the full English plan and issue snapshot; inspected actual sources listed below. Chinese/English equivalence was not independently checked in R1.
- 调度处置 / Disposition: F1–F4 全部采纳，双语计划新增 §4.6；8 项非阻塞意见也纳入合同/验收（历史材料限制已存在）。All four blockers accepted and resolved in bilingual §4.6; nonblocking implementation decisions are also recorded. R2 below resolves all plan blockers.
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

## R2 — PASS_PENDING_CI (plan accepted for Master)

- Reviewed HEAD: `abd423726c689b39a6948f33255e41fcdbda5670`; same independent local Claude Code reviewer/session, served `claude-opus-5-5`.
- 计划无剩余阻塞；Master 实施确认仍未收到。此结论不代表产品测试或 CI 已通过。
- No plan blockers remain. Master's implementation approval has not been received. Product implementation, CI, PostgreSQL, online evidence and independent implementation review are future gates; full benchmark remains non-gating.
- R2 confirmed Chinese/English §4.6 parity. Rechecked the summary/Settings source paths. Reviewer performed no tests, edits or network writes.

### Accepted implementation checklist / 已采纳的实施检查点

1. 保留认证 Settings changes 的合法约束权限；禁止普通 extra 引文授权不等于禁止 Settings 指令。Preserve authenticated settings_changes as a distinct existing authority, not generic quote authority.
2. 明确运行 Settings 专项：`test_case/offline/issue147/regression-settings.test.ts` 和 `test_case/offline/issue124/settings-catchup.test.ts`，使用计划中的 `npm exec -- tsx --test --test-concurrency=1`。Add these exact impacted regressions to WP6's run list.
3. World 疑点只记观察/诊断，不写为会卡住周期的 proposal，不新增 PROPOSAL_DISPOSITION_REQUIRED gate。Deferred World findings are observations, not cycle-blocking proposals.
4. 撤回附件时删除相应新索引文本并按实际事件状态复核读结果；测试既有 projector 只处理 input.accepted 的缺口。Delete newly indexed attachment-derived text on withdrawal and verify it cannot leak from stale index rows.
5. §4.6 明确覆盖 §4.1 中“既有快照”的概述；实施以 watermark/frozen as_of 历史成员合同为准。The explicit §4.6 contract supersedes the earlier snapshot shorthand.
6. World 历史页性能用相关数据核对；必要缓存/派生索引可复用且不改变冻结成员及当前状态合同。Measure relevant history paging cost and reuse minimal caching/indexing if needed.

### Reviewer result (verbatim public conclusion)

**Conclusion: `PASS_PENDING_CI`.** The plan is approved for Master's decision. Implementation, CI, PG tests, online evidence and the independent implementation review are all still future gates. No plan blockers remain.

## What I reviewed

- **HEAD:** `abd423726c689b39a6948f33255e41fcdbda5670`. I read it directly from the worktree's branch ref (`.git/worktrees/secretary-core/HEAD` points to `refs/heads/codex/issue144-world-log-recall`).
- **Plan:** §4.6 of both committed files, `fix_20261212_issue144_world_log_recall.en.md:69-97` and `fix_20261212_issue144_world_log_recall.md:67-95`, plus the full updated English plan you supplied.
- **Parity:** The Chinese and English §4.6 match point for point: F1 including its authority table, the 64-segment rule, F2, F3, F4, and the four non-blocking items. Both headings say §4.6 overrides the earlier overview text.
- **Source re-checked:** `summary.ts` (where `plan.extra` is copied in, the quote checks, the segment limit), `settings-memory.ts:150-159`, and how `createSummaryPlan` is called. I didn't diff the code. The lines I re-checked still match R1, which is consistent with your statement that source is unchanged.
- **Not run:** no tests, edits or network writes.

## R1 blockers

- **F1: resolved.**
  - Supplements get their own labelled carrier, which is paged and segmented separately. It stays out of `plan.extra`, `sources`, `source_hash`, covered IDs, `sourceTime` and activity time.
  - The quote-only check is replaced by checking each source's reference and authority. The table allows only a current MASTER-source World fact (with revision and evidence re-checked at publication) and an authenticated original Master event. Inference, Task reports, Task summaries, pending, superseded, withdrawn and unavailable-evidence material are explicitly forbidden.
  - `SUMMARY_POLICY` is bumped, and supplements are persisted so a retry doesn't pick new material.
  - The 64-segment limit becomes a resumable batch boundary inside the same job/cycle. Exit is withheld until every required batch is done, a required unit that can't fit is reported as unfinished, and optional material is deferred with a label.
  - Each allowed and forbidden class gets its own fixture.
- **F2: resolved.** Maintenance only reads World. It gets no World proposal or commit caller, and the earlier #146/#124 wording is explicitly narrowed.
- **F3: resolved.**
  - The plan now says outright that resumable World snapshots don't exist yet.
  - The cursor holds: versions, domain/genesis identity, filter digest, journal watermark, frozen `as_of`, and last ID.
  - Which facts are in the set is rebuilt from projection frames at the watermark. "Creation sequence plus today's state" is rejected as a substitute.
  - Each row separately reports its current status and revision.
  - Facts created after the watermark are excluded and an upper bound is returned for the next range. Old cursors are rejected when they can't be rebuilt.
  - Tests cover a `valid_to` boundary between pages, a new fact with a smaller ID, a correction, a retraction and a restart. Log is scanned by sequence and then filtered by time.
- **F4: resolved.**
  - Withdrawal is checked through `assertActiveSourceEvents`/`withdrawnSource` for both input types, and reads return status without a body. The raw-payload fallback is removed.
  - Host turn-context messages, tool projections and summaries are labelled derived. Retired Task output is reported separately from missing CAS.
  - The list of indexed text is explicit: Task `detail_ref` text is indexed, the Task summary becomes a separate linked field, and binary attachments contribute only locator metadata.
  - `SEARCH_POLICY` is bumped, with a rebuild and a truthful "not caught up" status in the meantime. The matching tests are named.

The in-scope items you listed are all present in §4.6: Settings `fullMemoryRefresh`, snapshot replay through `recall_ref`, pre-#144 cycle identity (supplements kept out of the version-1 manifest, with each legacy state tested), and nested tool-result capacity. The full benchmark stays non-gating as Master directed. I'm not expanding scope beyond the issue.

## Safe implementation follow-ups (non-blocking; record how each is handled in the implementation record)

1. **Keep `settings_changes` as a valid authority.** The Settings path passes its changes through `extra` (`settings-memory.ts:159`), and the current check accepts quotes from it (`summary.ts:376`, `:407`). §4.6 keeps only "the existing main.message path" explicitly and says plan.extra content can't authorize constraint changes. The new check must still accept `settings_changes`, or the Settings regressions will fail.
2. **Add the Settings regression tests to the run list.** `test_case/offline/issue147/regression-settings.test.ts` and `issue124/settings-catchup.test.ts` aren't in the focused command list, even though `fullMemoryRefresh` is now in scope. The plan's "select by actual impact" rule covers this, but they should be named explicitly.
3. **Don't let F2's deferred finding block cycle completion.** If the "sourced deferred finding" is stored as a cycle proposal, it would hold the cycle at `PROPOSAL_DISPOSITION_REQUIRED` until Master acts (`maintenance-cycle.ts:531`). That would silently add a new completion gate. Keep it as an observation or diagnostic unless that gate is chosen deliberately.
4. **Remove withdrawn attachment text from the index.** The current projector only deletes `input.accepted` entries on withdrawal (`memory-search.ts:308-323`). Readable attachment text indexed under F4 must also be deleted. The planned "no leaked withdrawn indexed content" test should cover this path.
5. **Tidy the superseded §4.1 wording.** It still says "use an existing snapshot/fact revision". §4.6 governs, so this is a wording cleanup only. The §6 table could also point to the §4.6 tests.
6. **Watch the cost of rebuilding World history.** Rebuilding membership from projection frames on every page is linear in history length. Cache or index it if needed. This is an implementation detail with no contract impact.

## Final handoff / 最终交付

This receipt and the docs/fix status update only record R2 and its nonblocking implementation checklist; the reviewed plan remains at `abd4237`. No product code/schema/test edits, product tests, PG/live runs, merge or deployment occurred. Only documentation integrity checks ran. Master is asked to approve the reviewed implementation and focused-test scope next.
