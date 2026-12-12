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

## R2：代码通过，等待 CI / PASS_PENDING_CI

独立 reviewer 接受 F1–F3 修订，准确范围为 `8e3714daeffa385184e308baa3e40053301aa482`。未声明新候选在线通过；原真实轨迹及语义限制仍绑定原冻结版本。补充模型字段的小型真实验证是建议而非完整 benchmark gate。reviewer 本轮 Shell 命令受限，调度方补核 Git 状态及指定文件无变化；适配器后续提交另行复核。

Master, verdict: **PASS_PENDING_CI**

- **Reviewed HEAD:** `8e3714daeffa385184e308baa3e40053301aa482` (branch `codex/issue144-world-log-recall`, draft PR #184), against my R1 head `e91ac219`.
- **Blockers:** F1–F3 are resolved, and I found nothing new that blocks merge.
- **Before merge:** CI on this HEAD must pass, plus the git checks I couldn't run (listed at the end).

## How I reviewed, and what I couldn't check

Shell commands were denied this session, so I read files only:

- I confirmed HEAD from the branch ref.
- I could not run `git diff e91ac219..8e3714d` or `git status`, and I ran no tests. I reviewed the current files, assuming they match HEAD (the tree was clean when this conversation began).
- So I have **not** confirmed myself that the plan, the issue snapshot, `workflows/` and `AGENTS.md` are unchanged. The receipts claim they are.

**Sources read:**
- the four receipts: `review-f1.md`, `review-f2.md`, `review-f3.md`, `review-docs.md`;
- code: `summary-authority.ts` (whole file), `summary.ts` (prompt, `rawSourceIDs` / `visibleText` / `validateChange`, segment validation, the new-topic path), `main-memory.ts` (World search), `memory-sources.ts` (source reads, `sourceRangeCursor`, cursor checks, `listSources`), `memory-summary.ts` (whole publication, failure and due path), `maintenance-supplements.ts` (`publicationStale`, `revalidateSupplements`), `settings.ts` (`retry`, apply path), `settings-memory.ts` (`summarizeSettings`, `validateSettingsSummary`);
- tests: `authority-natural.test.ts` (whole file), `world-search-ranking.test.ts` (outline and assertions), `stale-publication.test.ts` (case 7 in full, outline of the others), the restored #124 test, and the `summary-identity.test.ts` fixture change.

## F1–F3: accepted

**F1 – Master corrections and paraphrases: resolved.**
- **Current Master message:** a quote from the current message is now valid if it appears in both the visible chunk and the authenticated original text (`summary-authority.ts:203-210`). Source hash, validity, withdrawal and time-order checks still apply. A natural correction no longer has to repeat the old constraint or match a keyword pattern.
- **Real path covered:** chunk source IDs are `main.message` IDs, and a Master user message resolves to MASTER/ready, so this works outside fixtures too. The `summary-identity` fixture exercises it end to end through the host.
- **Replacement shortcut:** the old "retraction plus replacement value" shortcut is rebuilt as explicit addition receipts, for the current message only (`summary.ts:579-614`).
- **Supplements stay strict:**
  - supplemental retractions don't authorize a replacement (the replacement becomes an unresolved #147 proposal);
  - historical originals stay strict even next to current text;
  - Task, tool and pending text gets no authority.
- **New topics:** an unauthorized constraint now throws `SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT`. It is checkpointed as `previous_error`, nothing is published, and the rule is not silently dropped (`summary.ts:693-739`). `constraint_sources` is removed before WorkItem storage, and a new topic cannot inherit supplemental scope.
- **Tests:** the original #124 sentence ("Correct budget from 300 to 450…") is restored. The adjusted identity fixture is legitimate: it no longer invents a constraint before its source is visible, and it adds assertions that the rule survives.

**F2 – World search ranking: resolved.**
- `main-memory.ts:139-271` enumerates the whole frozen range, ranks everything and only then slices a page.
- The cursor binds policy, query/mode, the initial frozen range cursor, the offset and a ranking digest; any mismatch is rejected explicitly.
- Refs carry the frozen watermark and revision, so the digest stays stable across appends, corrections and restarts. Current validity is reported separately and does not move the ranking.
- Status is reported truthfully: `partial` when results remain or a source was unavailable, `no_hit` only after a complete search with no match.
- The tests cover 125 facts spanning internal pages, weak early matches, true misses, appends, corrections, retractions, restart, cursor tampering, withdrawal and pending isolation.

**F3 – Stale publication: resolved.**
- **Ordinary jobs:** `publicationStale` uses an anchored match, so integrity-blocked errors don't count. A proven stale error now makes the job **STALE**, with no retry and no failure notification. `pendingSummary` ignores STALE jobs, so the next maintenance pass starts a fresh cycle and the old cycle is superseded only when the new one completes.
- **Old exhausted jobs:** a pre-fix FAILED job with a saved candidate and a stale last error is rechecked once without raising `retry_round` (`memory-summary.ts:118-125, 674-679`).
- **Unavailable sources:** missing, unavailable or unreadable originals stay FAILED and can resume (`maintenance-supplements.ts:543-547`; `SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE`).
- **Settings:**
  - `validateSettingsSummary` re-runs synchronously right before the atomic APPLIED commit (`settings.ts:546-552`), after the awaited context preparation;
  - a stale error or `SETTINGS_BASE_CONFLICT` becomes FAILED, not BLOCKED;
  - explicit retry rebuilds the source and candidate, and clears the supplement selection only for those two errors.

## New findings (none blocking)

| # | Severity | Finding | Action |
|---|---|---|---|
| R2-1 | Medium | The new-topic block depends on the real model following a new output field. F1 changed the prompt: `constraint_sources` is new, and leaving it off now blocks publication. None of the 142 live requests used this contract. If a model keeps leaving it off, or keeps a constraint with no current Master source (Task text, assistant text, a supplement-only segment), the job retries 4 times and then FAILED becomes permanent. Compaction jobs have no manual retry; only a Settings apply clears the session. The failure is visible, `previous_error` lets the model correct itself, and other quote checks already end the same way. | Recommended, not gating: one small live maintenance run on this HEAD (a new topic with a paraphrased Master rule plus a natural correction) under the existing real-model authorization. Optionally make the error text say "or omit if not a current Master rule". |
| R2-2 | Low | `oldWorldEvidence` throws out the whole message. If any World fact citing a raw message is superseded, nothing else in that message can authorize a constraint either. In the fresh cycle after case 7's STALE, the message's other rules can't be authorized, which can feed R2-1. Case 7 stops at STALE and doesn't run the fresh cycle. | Follow-up test or narrowing. |
| R2-3 | Low | Settings is strict for new topics. A paraphrased new-topic constraint drawn from Settings text needs a verbatim substring, otherwise the Settings application FAILs (visible, and Master can retry). | Document, or permit Settings-quoted paraphrases later. |
| R2-4 | Low | `SUPPLEMENT_REQUIRED_UNAVAILABLE` retries for about 2.5h and is then permanent. A restore after that needs a Settings apply. This matches existing #147 behaviour. | Document. |
| F4/F5 | Accepted | They stay recorded as non-blockers. World search now does a full scan for every result page; the receipt says so honestly. | — |

## Is offline evidence enough?

- **F2, F3 and the F1 authority logic:** yes. They are deterministic and the focused offline tests cover them.
- **F1's new model-facing field** is the only part that offline tests can't validate. See R2-1; I recommend a small live check, but it is not a merge gate.
- The existing 7 cases / 142 requests stay tied to their original frozen product. My semantic results and limitations for A–E stand, including C2's formatting deviation and the D/E wording limits.
- The full benchmark is not a gate.

## Still required before merge

1. CI on `8e3714d`. The old head's macOS failure needs its own triage outcome; no pass is claimed yet.
2. The scheduler confirms a clean `git status`, and that `git diff --stat e91ac219 8e3714d -- workflows AGENTS.md docs/fix/fix_20261212_issue144_world_log_recall.en.md docs/fix/evidence/issue144-world-log-recall/issue-snapshot.md` is empty. I couldn't run git this session.
3. Optional: the R2-1 live check.

After 1 and 2, your standing authorization (merge, backup/cleanup, issue closure) applies. I made no edits, commits or remote model calls.

## R3：组件适配器增量通过 / Adapter delta PASS_PENDING_CI

独立 reviewer 复核 `6f69613071436fff7c008f53b5dd68d6c6a838b3`，亲自执行只读 Git/hash 检查，确认工作流、方案和问题快照未变化，适配器不伪造 Core 权威，实际 PG 42/42 证据有效。等待该实现的必需 CI；补充真实摘要材料单独送审，不改写既有轨迹。

Master, verdict: **PASS_PENDING_CI**

I found no defects in the adapter/test change. CI on this exact HEAD is still required before merge.

- **Reviewed HEAD:** `6f69613071436fff7c008f53b5dd68d6c6a838b3`
- **Delta from the R2-accepted head (`8e3714da`):** two commits, `1eb5a019` (adapter and tests) and `6f69613` (docs).

## How I checked (read-only shell)

- **Tree state:** `git status` is clean, and the branch matches `origin/codex/issue144-world-log-recall`.
- **Files that must not change:** `git diff --stat` comes back empty for each of these:
  - `src/`, `workflows/`, `AGENTS.md`, the approved English plan and the issue snapshot, against `8e3714d`;
  - workflows, `AGENTS.md`, plan and snapshot, against `e91ac219`;
  - `workflows/` and `AGENTS.md`, against `8be8e4d`.
- **What changed:** only `public-reader.ts`, the two benchmark test files and three docs files. `grading.ts` and the benchmark data are untouched.
- **Whitespace:** `git diff --check` passes.
- **Read in full:** the `public-reader.ts` diff, the `memory.test.ts` diff, the new `public-reader-policy2.test.ts`, `ci-adapter.md`, the docs changes, and the private CI triage note.
- **Compared against product code:** `searchQuery`, `validate`, `planAt` and the search-hit builder in `memory-search.ts`, and `matchOffsets` in `memory-lexical.ts`.
- **Evidence:** all five hashes listed in `ci-adapter.md` match the private files. `tests.log` shows 42 tests, 42 passed, 0 failed, 0 skipped. The triage attribution matches the code: the old fixtures were stale and the old adapter predated search policy 2.

## What you asked me to verify

- **No fabricated Core authority:**
  - `indexPublicDocuments` writes only `mem.document` / `mem.chunk` rows, under a separate source ID `benchmark-public:<id>`;
  - those rows carry empty `original_event_ids` and `journal_sequence = 0`, and no checkpoint is written;
  - the reader still runs against a per-run disposable database.
  - The PG test checks that the Store's journal and event sequences don't move, that public IDs are absent from the journal, and that `mem.checkpoint` is byte-identical before and after.
- **No public leak of Core data:**
  - hits keep the same eight-field allowlist, with no body, ref or provenance;
  - full text is reachable only through `publicRead`;
  - another public source's text never appears in results.
- **Parity with the product:**
  - exact mode builds the same match plan as the product (`{phrase: query, groups: [[query]]}`);
  - lexical mode uses `lexicalPlan(query)` for both the SQL and the snippet, the same as `searchQuery` when no cursor is passed; the prompt states it has no World aliases;
  - snippets use the shared `matchOffsets` plus code-point slicing, and the offset is relative to the full body.
  - The PG test compares snippet and offset against real product search on long cross-chunk text, emoji, NFKC/combining accents and whitespace, and literal `%`/`\` escapes, then confirms `publicRead` at that offset returns exactly the snippet.
- **Isolation and completeness:**
  - an explicit `source=log` is accepted;
  - World fields, `history`, `kinds:["fact"]` and every cursor type are rejected;
  - unknown keys still hit the product `UNSUPPORTED_SEARCH_FILTER`;
  - the historical time cutoff is kept, and a future `to` is rejected;
  - session, kind, `to` and cross-source isolation each return `no_hit`;
  - two turns with identical bodies stay separate hits;
  - the extra row fetched for policy 2 only sets `partial`, never an extra hit.
- **Benchmark expectations not loosened:**
  - the parity tests now compare the eight public fields, because product hits legitimately gained Core fields;
  - they separately assert authenticated product provenance, `ref.id`, `body_hash` and status;
  - fake stores were replaced by a real App, Store, journal and CAS with typed Master Input and TaskResult;
  - the adapter version is bumped to v3 and the search policy recorded, so past results stay tied to v2.

## Findings

- None blocking.
- One scope note: the public component remains Log-only, with no cursors and no World aliases. It now says so explicitly in the prompt and in its error codes. Any future model run on it needs freshly frozen adapter and system hashes; the receipt already says this.

## Unchanged

- The R1/R2 code verdicts, the A–E semantic limits and the R2 non-blocking items (R2-1 to R2-4, F4/F5).
- The optional live check for the new-topic field and natural corrections isn't part of this verdict. I can review its result later.
- The full benchmark is not a gate.

## Remaining before merge

1. CI passes on `6f69613071436fff7c008f53b5dd68d6c6a838b3`, both macOS and Linux. No pass has been claimed yet.
2. Then your standing authorization applies: merge, backup/cleanup, issue closure.

I made no edits, commits or model calls.

## R4：补充真实摘要语义通过 / Live-summary semantic PASS_PENDING_CI

独立 reviewer 在 `25193004e6eabecf80809f9f935e61074ca68d10` 核对两条真实响应、精确产品提示、认证原件、完整 journal 与提交证明，接受同答案金额/初始化事件判据修正。原自动失败保持原样，未重发；这是小型混合设施样本，不是普遍能力结论。随后 Linux CI 暴露的运行时/调用方/旧冻结恢复增量另行复核。

Master, verdict: **PASS_PENDING_CI**

The docs delta and the targeted live check both hold up. I accept both scoring corrections, and I'm treating R2-1 as covered by a small sample. CI must still pass on the final docs-only commit.

- **Reviewed HEAD:** `25193004e6eabecf80809f9f935e61074ca68d10`. It is one docs commit on top of the R3-accepted `6f69613`, and the branch is 1 ahead of origin (not pushed yet).

## Repository checks (read-only git)

- **Tree:** `git status` is clean.
- **Code and protected files:** `git diff --stat 6f69613 HEAD` is empty for `src`, `test_case`, `workflows/`, `AGENTS.md`, the approved plan and the issue snapshot.
- **What changed:** only `authority-live.md` (new) and `implementation-review.md` (my R3 verdict appended).
- **Whitespace:** `git diff --check` passes.
- **Private data:** I found no machine paths, credentials or private data in the added lines.

## What I checked in the live run myself (not just the receipts)

- **Freeze identities:** the frozen `src` tree `4bc88b74…` and `test_case` tree `41dc0a22…` match `git rev-parse` at `6f69613`. Runner, inputs, adjudication packet, manifest and both proof hashes all match their recorded values.
- **Requests:**
  - both requests used `deepseek-flash`, with only a system message and a user message;
  - the system prompt is byte-identical to `SUMMARY_SYSTEM` at `6f69613`;
  - the user payload contains only the product's normal keys;
  - so nothing told the model to output `constraint_sources`.
- **Ledger:** 2 reservations, 2 results, both HTTP 200 / `RESPONSE_COMPLETE` / `stop`, and no resends.
- **Response 1 (new topic):** I rebuilt the text from the saved stream; its hash matches.
  - The model wrote two paraphrased constraints that are not verbatim text from the input.
  - It added, unprompted, two `constraint_sources` entries. Each quote is an exact phrase from input 1, pointing at `de9fc0ef`, which the request listed as a current-message Master authority.
- **Response 2 (natural correction):**
  - the model kept the same item ID;
  - it retracted the 300 constraint, citing the full second input;
  - it put the replacement into `constraints` with no explicit addition.
  - The saved final candidate shows the product added that addition itself, authorized by the same current Master message (`e314f27d`).
- **Journal replay:**
  - all 104 frames have valid hashes and contiguous sequence numbers, and every snapshot object hash checks;
  - both jobs are COMMITTED with no validation errors;
  - the two cycles are COMPLETE, with proofs `378ede…` at sequence 56 and `0244ad…` at 104.
  - Final working memory has exactly two constraints: no borrowing, and at or below 450. The 300 constraint is gone and `constraint_sources` was not stored.
  - The only World activity is three startup events and two entity records at sequence ≤5, before any input. Maintenance made no World writes.

## Scoring corrections

- **Amount wording: accepted.**
  - The frozen check (`run.ts:100`) accepted `450` or `four hundred and fifty`, and the model wrote "four hundred fifty dollars". That is the same value, so the meaning is preserved.
  - The new-topic stage had already passed its checks, and the failure occurred only on the amount check in the correction stage.
  - The adjudication widens only that pattern, to `four hundred (?:and )?fifty`.
  - The original FAIL result, the frozen script and the first-error checkpoint are all preserved.
- **World events: accepted.** The original "zero World events" check was wrong for a brand-new domain. The corrected check allows exactly the three startup events, which I confirmed occur before any input. Its first failure is preserved too.

## Semantic judgement

The two answers are correct, and the authority chain holds end to end:

- **Paraphrases:** they are faithful.
- **Correction:** it correctly reads "make that four hundred and fifty" as replacing the spending ceiling, and "the other rule still stands" as keeping the borrowing rule.
- **Authority:** every published constraint traces to a current Master message.

This is direct live evidence for the new-topic field and the restored natural-correction path.

## Limits

- **Sample size:** one model, two paid summary calls, and a mixed setup (live summary only). It shows the new field works; it says nothing about how reliably models follow it in general.
- **Not covered here:** real Main or extraction behaviour, pressure-driven exit, crash/restart, Task resistance, and the Settings path. Earlier offline and live evidence covers those separately.
- **Unchanged:**
  - R2-1 is now covered by this small sample;
  - R2-2 to R2-4 and F4/F5 stay recorded as non-blocking;
  - the 7 cases / 142 calls stay tied to their original frozen product, with the C2/D/E semantic limits as before;
  - the full benchmark is not a gate.

## Remaining

1. You append this verdict and the closeout status as the final docs-only commit, and CI runs on that exact commit (macOS and Linux).
2. I do a read-only check of that final docs delta and the CI result. Then merge, backup/cleanup and issue closure proceed under your standing authorization.

I made no edits, commits, model calls or merge.

## R5：最终实现增量通过，等待 CI / Final implementation delta PASS_PENDING_CI

独立 reviewer 复核源头 `80a9fb8158c4d803fcacf28980ccf07f20d77917`，增量基线为 R4 接受的 `25193004e6eabecf80809f9f935e61074ca68d10`（产品基线为 R3 的 `6f69613`）。范围是 `9a0b633`、`344aa32`、`44ebc30`、`977612e`、`d1bd9c7` 和 `80a9fb8`，涵盖 CI 测试对齐、运行时修复、旧 v4 摘要权限重规划及文档。复核以只读 Git 和代码检查为主，另在临时目录本地运行了两个定向测试文件。本回执提交只修改本文件和 `docs/fix/README.md`，不改产品、测试、工作流或方案。未声明 CI 已通过，也未合并。

Independent review of source HEAD `80a9fb8158c4d803fcacf28980ccf07f20d77917`. The delta base is the R4-accepted `25193004e6eabecf80809f9f935e61074ca68d10`; the product base is R3's `6f69613`. The scope is commits `9a0b633`, `344aa32`, `44ebc30`, `977612e`, `d1bd9c7` and `80a9fb8`: CI test alignment, runtime fixes, legacy v4 summary-authority replanning and docs. This receipt commit changes only this file and `docs/fix/README.md`. It claims no CI pass and no merge.

### 检查方式 / How it was checked

- **仓库状态 / Repository state:** `git status` clean before review. `workflows/` and `AGENTS.md` show an empty diff against `8be8e4d`; the CN/EN plan and the issue snapshot show an empty diff against `e91ac219`. `git diff --check 25193004..80a9fb8` passes.
- **代码 / Code:** the full `src` diff (`summary.ts`, `memory-summary.ts`, `maintenance-supplements.ts`, `settings-memory.ts`, `store.ts`, `world.ts`, and `main-loop.ts` read with whitespace ignored), plus `maintenanceRetryAt`, the Main `catch` block and the Settings `retry` path.
- **测试 / Tests:**
  - every changed test diff was checked for removed assertions;
  - the new `legacy-authority-recovery.test.ts` (v4 progress/final/extract retirement, the three integrity faults, the three Settings stages) was read;
  - the plan's line 90 was checked: unexpanded binary attachments give locator metadata only, not content hits;
  - `legacy-authority-recovery.test.ts` and `issue84/summary-contract.test.ts` were run locally: **13/13 pass**, 0 skipped, and the tree was clean afterwards.
- **回执 / Receipts:** `ci-runtime.md`, `ci-summary.md`, `ci-edge-contracts.md`, `legacy-authority.md` and `ci-docs.md` are accurate. Partial runs are reported as partial (for example, 53/54 plus a separately corrected 7/7). The nonexistent test path is not counted as coverage. First failures are preserved.

### 结论 / Findings

- **旧 v4 权限 / Legacy v4 authority:** sound.
  - Every unfinished v4 plan or final candidate first has its originals checked: missing, corrupt or unavailable originals throw `SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE`, and source-ref faults take the integrity-blocked path.
  - The job then throws `SUMMARY_AUTHORITY_POLICY_REPLAN_REQUIRED`, which follows the existing F3 STALE path into a fresh v5 cycle. Saved responses, plans, candidates and cycles are kept.
  - The old cycle is superseded only when the new cycle completes over the same raw identities.
  - The guard runs before any model dispatch and again before publication, so no saved final candidate or completed extraction can bypass it. The old v4 exception that skipped constraint revalidation has been removed.
  - Committed v4 history is untouched. Planless legacy jobs build a v5 plan and record `policy_id`.
  - Settings ends FAILED; the existing explicit retry rebuilds the source, candidate and supplements under v5, with no automatic apply.
- **运行时 / Runtime:**
  - The latest-WORKING_MEMORY-job index keeps first-insertion order, so a revision of an older job cannot displace a newer one, and replay rebuilds it.
  - `WorldGenesis` lookup now goes through the index.
  - Main snapshot and recall preflight now sit inside the existing fail-closed `RECOVERY_BLOCKED` catch: the input stays ACCEPTED and nothing is dispatched.
- **测试含义 / Test meaning:**
  - The removed issue84 oversized-source test depended on the 64-fragment aggregate quota the plan removed. Replacements cover an over-64 resumable run with request-capacity checks, plus invalid-tier failure with scheduled retries.
  - The activity test keeps all its assertions and now waits on the actual `catalogPage` path, with a 15-second limit.
  - The World selector test is stronger (typed rows, original reads, complete empty result).
- **R5-1 — 低，非阻塞 / Low, non-blocking:**
  - Trigger: an unfinished legacy job whose retries are not yet exhausted, and whose original is unavailable while its source refs are still readable.
  - Effect: `authorityRecovery` keeps `retry_round` from incrementing, so `maintenanceRetryAt` keeps rescheduling at the same interval. No model call is made and no data is corrupted, but there is no terminal notification.
  - Tests cover only exhausted (`retry_round: 3`) owners.
  - Follow-up: increment the round on non-policy failures during recovery, or add a test for the non-exhausted case.
- **未变 / Unchanged:**
  - R2-2 to R2-4 and F4/F5 remain non-blocking.
  - The 142 live requests stay tied to their original frozen product, and the 2 R4 summary calls to theirs, with their stated limits.
  - The full benchmark is not a gate.

### 合并前仍需 / Still required before merge

1. CI passes on the exact final HEAD, both macOS and Linux. The 6f CI run is superseded.
2. A final read-only check of the issue, the PR head and that CI result. After that, merge, backup/cleanup and issue closure proceed under Master's standing authorization.

## R6：CI 测试分组增量通过，等待 CI / CI grouping delta PASS_PENDING_CI

独立 reviewer 复核源头 `f3432837647892b9d8662d755c2bad45b0537ab0`，基线为 R5 接受的候选 `ea09fe0dc0d40c4fa0db5fe4d172d80bb47a78d2`。范围仅为 `f343283`：拆分两个测试文件并新增回执 `ci-pg-layout.md`。R5 的产品结论不变。本回执提交只修改本文件和 `docs/fix/README.md`。未声明 CI 已通过，也未合并。

Independent review of source HEAD `f3432837647892b9d8662d755c2bad45b0537ab0`, against the R5-accepted candidate `ea09fe0dc0d40c4fa0db5fe4d172d80bb47a78d2`. The scope is only `f343283`: a split of two test files plus the receipt `ci-pg-layout.md`. The R5 product verdict is unchanged. This receipt commit changes only this file and `docs/fix/README.md`. It claims no CI pass and no merge.

### 检查方式 / How it was checked

- **改动范围 / Scope:** `git status` was clean. The diff against `ea09fe0` is empty for `src`, `workflows/`, `.github/`, `AGENTS.md`, `package.json`, the CN/EN plan and the issue snapshot. `git diff --check` passes.
- **测试正文 / Test bodies:** I compared the base file with the two new files. The pure Log-routing block and the PostgreSQL block are each byte-identical to the base, so no assertion, helper or skip changed; only the imports were split.
- **CI 选择 / CI selection:**
  - macOS `verify.yml:109` selects `test_case/offline/benchmark/*.test.ts` with no DSN, so it now runs only the pure case.
  - Linux `npm run verify` runs `test_case/offline/**/*.test.ts` with `SECRETARY_TEST_DATABASE_URL` set, so it still runs the moved PostgreSQL case under `issue144/`.
  - The `testPostgres` helper still fails rather than skipping when `CI=true` and no DSN is set.
- **证据 / Evidence:**
  - all seven hashes listed in `ci-pg-layout.md` match;
  - the private logs show the pure case at 1/1 and the owned-PG case at 1/1, with 0 failures, skips or cancellations;
  - I reran the pure file myself under `CI=true` with no DSN: 1/1, 0 skipped, and the tree stayed clean.

### 结论与局限 / Findings and limits

- **无阻塞 / No blockers:** the split restores the macOS selection without weakening coverage.
- **保留的环境问题 / Retained environmental issue:**
  - The same macOS job at `6f69613` (907/909) also recorded `archive.test.ts` `WAIT_TIMEOUT` while waiting 30 seconds for worker readiness, before any archive assertion.
  - The archive, worker, wait and workflow files are unchanged, and one local rerun at `80a9fb8` passed 2/2. The root cause is unproven and nothing was changed to address it.
  - It stays an open item pending final CI. It is not counted as passed.
- **未变 / Unchanged:**
  - R2-2 to R2-4, R5-1 and F4/F5 remain non-blocking.
  - The frozen identities of the 142 live calls and the 2 R4 summary calls are unchanged.
  - The full benchmark is not a gate.

### 合并前仍需 / Still required before merge

1. CI passes on the exact final HEAD, both macOS and Linux.
2. A final read-only check of the PR head, the current issue acceptance and that CI result. After that, merge proceeds under Master's standing authorization.

## R7：测试夹具与启动进度增量通过，等待 CI / Fixture and startup-progress delta PASS_PENDING_CI

独立 reviewer 复核源头 `af3706b47b5d1aff4349b028892fa0adeeafef15`，基线为 R6 接受的候选 `d1c32b564d523ffe144c9ba3ff330b22eba72529`。范围是 `36aecf9`（v2 旧策略 fixture 改用真实认证原件）和 `af3706b`（benchmark worker 启动进度与失败清理），以及回执 `ci-policy-fixture.md`、`ci-readiness.md`。本回执提交只修改本文件和 `docs/fix/README.md`。未声明 CI 已通过，也未合并。

Independent review of source HEAD `af3706b47b5d1aff4349b028892fa0adeeafef15`, against the R6-accepted candidate `d1c32b564d523ffe144c9ba3ff330b22eba72529`. The scope is `36aecf9`, where the v2 legacy-policy fixture now uses a real authenticated original, and `af3706b`, which adds benchmark worker startup progress and failure cleanup. It also covers the receipts `ci-policy-fixture.md` and `ci-readiness.md`. This receipt commit changes only this file and `docs/fix/README.md`. It claims no CI pass and no merge.

### 检查方式 / How it was checked

- **改动范围 / Scope:**
  - `git status` was clean.
  - Against `d1c32b5`, the diff is empty for `src`, `.github/`, `package.json`, the CN/EN plan and the issue snapshot.
  - `workflows/` and `AGENTS.md` are byte-identical to `8be8e4d`.
  - `git diff --check` passes.
  - Only benchmark harness and test files plus the two receipts changed; there are no prompt, provider or CI platform-selection changes.
- **启动进度 / Startup progress (`startup.ts`, `domain.ts`, `worker.ts`, `capacity.ts`):**
  - The phase list is finite and ordered, with nine phases: permit, Core opened, the six RC/DEP × `modelIDs` forecasts, forecast written.
  - The forecast phases are derived from the same `modelIDs`, in the same RC-then-DEP order as the `capacityForecast` loop.
  - Only the next exact phase from the same child, with matching run id and nonce, renews the deadline. Replayed, out-of-order, unknown, foreign or post-sequence messages are ignored, and there is no heartbeat renewal.
  - The no-progress bound is 30 seconds on the monotonic `performance.now()` clock.
  - Worker exit is checked on every 30 ms poll.
  - The ready-file nonce/PID and Core endpoint/domain checks are unchanged.
  - Forecast profiles, models, synthetic sources and values are unchanged; only the completion callback was added.
- **失败清理 / Failure cleanup:**
  - On a startup failure, the original error is recorded and the run saved as INCOMPLETE first.
  - Then only this run's identity-verified worker (which must reach STOPPED) and its owned PG are stopped. `stopDatabase` checks ownership through `controlID`.
  - Cleanup errors go to a separate file and never replace the first failure.
  - Diagnostics printed to CI contain only phases, timings and exit status.
  - The archive fixture now records the run ID right after `create`, so its `finally` can always stop the run.
- **测试含义 / Test meaning:**
  - The #93 fixture change only replaces a fictitious event ID with a real `Host.accept` → `main.message` original. It still asserts `SUMMARY_POLICY_RECOVERY_MISMATCH`, zero model calls and zero checkpoints.
  - The archive change only moves when the ID is recorded.
  - No assertion was removed.
- **证据 / Evidence:**
  - The CI receipt matches its log hashes: Linux 1642/1645 (one #93 fixture failure, two darwin-only skips); macOS 900/908 (the same fixture plus seven `WAIT_TIMEOUT`).
  - In the owned-PG manifest, all 24 runs have workers STOPPED and none has a `postmaster.pid`, and no issue144 process is running.
  - The receipts honestly preserve the `FROZEN_SOURCE_CHANGED` first failure and the 24/25 + 1/1 split.
- **本地运行 / Local run:** under `CI=true` with no DSN, `benchmark/startup.test.ts` plus `issue93/summary-budget.test.ts` gave **13/13 pass**, 0 skipped. That includes the real Core/PG ready-identity failure, which leaves the worker STOPPED, PG stopped and the first failure kept. No stray process remained and the tree stayed clean.

### 结论与局限 / Findings and limits

- **无阻塞 / No blockers.**
- **局限 / Limits:**
  - The startup change only reclassifies finite, still-progressing offline CPU work. If hosted macOS is much slower, a single forecast cell could still exceed 30 seconds without progress; locally the first cell takes about 12 seconds.
  - The real cause of the hosted timeouts is shown only by local profiling.
  - **Exact final CI on both platforms remains the gate.**
- **未变 / Unchanged:**
  - The R1–R6 product conclusions.
  - The non-blocking items R2-2 to R2-4, R5-1 and F4/F5.
  - The frozen identities of the 142 + 2 live model calls.
  - The full benchmark is not a gate.

### 合并前仍需 / Still required before merge

1. CI passes on the exact final HEAD, both macOS and Linux.
2. A final read-only check of the PR head, issue acceptance and that CI result. Master has already authorized merge after a successful review and CI, the necessary private backup, cleanup of this task's branch and files, and issue closure, with no further confirmation and no deployment.
