# 实施独立复核 / Independent implementation review

## R1：需修订 / CHANGES_REQUIRED

本机 Claude Code（独立于调度和实现）复核 `e91ac219ba14b0d8bd29393606f9393911da2686`，确认新版工作流未回退。三项阻塞：当前 Master 自然纠正与新事项约束被过严逐字规则拒绝或丢弃；World 查询仅排序首个来源页；发布前来源变更后旧候选重试可能永久阻塞维护。分别交执行包修复并补针对性测试，随后回审。

真实语义结果：A 有限通过（接受同答案评分修正，仅 Task 计冷回读）；B/C1/C3 通过；C2 记忆行为通过但格式指令失败；D/E 有限通过，保留来源不可得/部分搜索的措辞缺陷。E 保存响应复用、台账及退出证据通过。以上不是完整 benchmark 或普遍模型能力结论。F4/F5 性能与触发局限为非阻塞项，保留后续跟踪。

以下为 reviewer 原始英文结论；私有逐源材料仍保留在私有证据包。当前未合并。

Master, verdict: **CHANGES_REQUIRED**

- **Reviewed HEAD:** `e91ac219ba14b0d8bd29393606f9393911da2686` (branch `codex/issue144-world-log-recall`)
- **Base:** main `14c8b8d6934c2e8e50de2d69e3694812c827868c`; 108 files changed, +16120 / −630.
- **Workflows:** `workflows/` and `AGENTS.md` are identical to `8be8e4d`.

Three high-severity defects block merge. Your merge authorization doesn't apply until they are fixed and re-reviewed.

## Sources inspected

- **Full diff against base**, with the complete original code paths for:
  - `memory-sources.ts`, `world-recall.ts`, `store.ts` (`recordsAt` / `journalDigestAt`);
  - `memory-search.ts` and `memory_search.sql`;
  - `main-memory.ts`, `main-system.ts`, `main-tools.ts`, `instructions.ts`, `activity.ts`;
  - `summary.ts`, `summary-authority.ts`, `memory-summary.ts`, `memory-state.ts`, `maintenance-supplements.ts`, `maintenance-repair.ts`;
  - `model-retry.ts`, `settings-memory.ts` (supplement paths), `application-service.ts`, `world-memory.ts`.
- **Tests:** `test_case/offline/issue144/*` (mainly `maintenance.test.ts`), the rewritten #124 test (`issue124/review-regressions.test.ts`) and `test_case/online/issue144/workload.ts`.
- **Docs:**
  - every file under `docs/fix/evidence/issue144-world-log-recall/` (I read `live-verification.md` and `online-preparation.md` in full);
  - the fix record in CN and EN;
  - the list of changed CN/EN docs. Every changed Chinese doc has an English copy in `docs/en/`, but I didn't read them line by line.
- **Private evidence:**
  - the final index, plus every case's answer and its adjudication or review file (A, B, C1, C2, C3, D, E-final);
  - all 15 file hashes listed in the index match (checked with read-only Python).

## Findings

### F1 — High: Master's natural-language corrections no longer reach working memory

Files: `summary-authority.ts:168-241`, `summary.ts:630-680`, `memory-state.ts` (merge filter).

1. **Retraction.** Before this branch, a retraction only needed its quote to appear in the current source. Now a retraction from a raw Master message must pass `retracts(quote) && quote.includes(constraint)` (`summary-authority.ts:221,232`). In practice Master has to restate the old constraint word for word.
   - The #124 regression test was rewritten to fit: "Correct budget from 300 to 450" became "Replace budget <= 300 with budget <= 450", and an explicit `constraint_additions` entry was added.
   - A natural correction now throws `SUMMARY_INVALID_CONSTRAINT_RETRACTION` and the attempt fails.
   - The approved plan required the legitimate `main.message` correction path to keep working.
2. **Addition.** An addition now needs `source_quote.indexOf(constraint) >= 0` (line 201). The constraint text itself must appear inside the quote. Before, only the quote had to come from the source.
3. **New topics.** At `summary.ts:647-678`, constraints on new topics are filtered with `source_quote = constraint`. Any paraphrased constraint, which is the normal output of a summary, is silently dropped. Master's rule disappears from working memory with no visible proposal or error. Before this branch, new topics had no such filter.
4. **Test coverage.** Every #144 retraction test uses verbatim "Replace X with Y" phrasing. No test, offline or live, covers a natural correction or a paraphrased constraint on a new topic.

**Required:**
- Restore the pre-branch authority for the current raw Master delta. Keep the strict rules for supplemental World, Settings and Task context.
- New-topic constraints that aren't verbatim must survive, or become visible blocking proposals; they must not vanish.
- Restore the original natural-phrasing #124 test, and add tests for a natural correction and for a paraphrased constraint on a new topic.

### F2 — High: World `memory_search` only ranks the first page

File: `main-memory.ts:94-166`.

- It calls `listSources(..., limit: options.limit ?? 10)`, which returns facts in ID order. Scoring and the `score > 0` filter then run only on that one page.
- A relevant fact beyond the first page is never returned while any earlier fact scores above zero.
- If none of the first page matches, the result is `partial`. If the store is small enough to have no next page, an empty result is `no_hit`.
- The ranking is therefore wrong, and the model can mistake an incomplete search for a complete one.

**Required:**
- Score the full frozen membership, or scan within a scan limit and return a stable ranked continuation.
- The status must reflect real coverage.
- Add a test where irrelevant facts sort ahead of the relevant one.

### F3 — High: a stale publication permanently blocks session maintenance

Files: `memory-summary.ts:317-397, 482-498, 618-628, 79`, `maintenance-supplements.ts:526-540`, `summary-authority.ts:243-251`.

1. The new checks run after `final_candidate_ref` and `supplement_ref` are saved:
   - `revalidateSupplements` throws `SUPPLEMENT_PUBLICATION_STALE` when a required World entry is superseded or no longer effective, or when a required body changes or becomes unavailable;
   - `revalidateConstraintChanges` throws `SUMMARY_CONSTRAINT_AUTHORITY_STALE`;
   - both also run before the existing STALE branch, so that branch never gets a chance.
2. The error handler marks the job FAILED and schedules a retry (`maintenanceRetryAt`).
3. `pendingSummary` then picks up the same job, and the retry reuses the same `final_candidate_ref` and `supplement_ref` (lines 220-223, 317-318). It throws again every time, through the 5m/30m/2h rounds, until `next_attempt_at` is null.
4. From then on, `pending && !summaryDue(pending)` returns early forever (line 79). Working memory for that session never advances, which also blocks the final raw exit.
5. Nothing resets these refs: `maintenance-repair.ts` only handles extraction jobs.

The trigger is realistic: Master edits a World fact while maintenance is running. Tests only cover the unit-level throws (`maintenance.test.ts:600-672`).

**Required:** when a publication-stale error occurs, either mark the job STALE, or clear the supplements and candidate and recompute them under a bounded retry policy. Add a job-level offline test that changes a World fact between saving the candidate and publishing.

### F4 — Medium, not blocking: performance and capacity

- `worldSnapshot` is rebuilt on every call.
- `worldSnapshotAt` rebuilds from CAS for each new watermark, with a cache of only 4.
- `eventRef` uses a linear `projectionFrames.find`.
- Listing the Log filters the whole `store.logs` on every page.
- Han-character bigram `ILIKE` may not use the trigram GIN index effectively.
- Lag almost always marks search results `partial`.

None of these is wrong today; they are worth tracking.

### F5 — Low

- A World ref's `journal_sequence` changes on every read.
- The current question usually comes back as the top Log hit.
- Automatic Log recall only fires when the message matches a keyword pattern, so implicit questions about the past get no recall.
- The genesis revision is part of every ref's identity.

## Per-case semantic results (no private content reproduced)

| Case | Result | Notes |
|---|---|---|
| A | **Qualified pass** | I accept the scoring correction. Credit only for the cold Task source. The original FAILED receipt is kept. |
| B | Pass | |
| C1 | Pass | |
| C2 | **Memory pass** | It also broke a formatting instruction (an extra, internally muddled paragraph). That is a separate issue unrelated to memory. |
| C3 | Pass | I accept the scoring correction. The enumeration is complete and the answer stays within scope. |
| D | **Qualified pass** | The opening overstates. It says the source was unavailable rather than absent, but never mentions `not_configured`. |
| E | **Qualified pass** | All four values and the Task attribution are correct. The "searched, no hit" claim about Master statements contradicts the `partial` Log status. That is the model ignoring an instruction the product already gives ("partial is not absence"). The offer to record into World is only a question. A later owner omitting Task detail is acceptable. |

**E continuation checks:**
- **Product equality:** confirmed with git. `src` is identical from 9c68b86 through 4ae1c9f to HEAD, and only docs changed after that.
- **Ledger:** 142 reservations, 0 unresolved; the final ledger hash matches the docs.
- **Saved-response reuse:** response 129 was reused; the continuation prefix is at journal 579, with new requests 130–142.
- **Final raw exit:** the six completion boundaries match the docs, and the cold item is absent in the first follow-up.

## Acceptance coverage and limits

- **Covered, with live receipts:**
  - source identity, time, frozen range and cursors;
  - typed body originals with no unsafe raw fallback;
  - Task isolation;
  - withdrawn and retired sources blocked;
  - Main tool access and capacity continuation;
  - read-only diagnostics (schema v3);
  - CN/EN docs.
- **Limits:**
  - the live evidence is a bounded synthetic set of 7 cases and 142 requests, not broad behaviour;
  - natural-phrasing corrections (F1), World ranking beyond the first page (F2) and stale publication (F3) are not exercised offline or live;
  - the full benchmark is not a gate, and I don't require it.

## Still required

1. Fix F1–F3, each with focused offline tests, and rerun the affected #124 and #147 regressions.
2. Run one targeted natural-correction case, offline or live. Keep the existing answers and first failures.
3. CI on the new HEAD. I didn't observe any CI result.
4. Independent re-review of the fix commit. After that comes the backup/archive check and then merge under your standing authorization.

I made no edits, commits or remote model calls.
