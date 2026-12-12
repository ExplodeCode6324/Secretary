# #144 实施记录 / Implementation record

[计划 / Plan](../../fix_20261212_issue144_world_log_recall.md) · [Review](plan-review.md)

## 授权与基线 / Authorization and baseline

2026-12-12 Master confirmed: implement the reviewed plan; complex work by Codex personally or GPT-6 Astra, peripheral work by appropriate-model subagents; full benchmark is not an acceptance gate; retain the new workflow.

- Repository: `ExplodeCode6324/Secretary`; branch `codex/issue144-world-log-recall`, target `main`.
- Product baseline `14c8b8d6934c2e8e50de2d69e3694812c827868c`; reviewed plan `abd423726c689b39a6948f33255e41fcdbda5670`; handoff `fb15514`; workflow `8be8e4d`.
- This authorization includes scoped implementation, focused correctness/PG/online testing and documentation. Merge, deployment, agile synchronization and issue closure remain separate.
- §4.6 and R2's accepted implementation checklist govern source authority, Settings, cursors, withdrawal and maintenance boundaries. Full benchmark remains non-gating.

## 工作包状态 / Work packages

| Package | State | Executor / evidence |
| --- | --- | --- |
| WP1 shared source contract | Complete | GPT-6 Astra; product `e81a991`, [receipt](wp1-sources.md); focused tests pass, PG deferred to WP2 |
| WP2 lexical search | Complete | GPT-6 Astra; `cfb0a56`, [receipt](wp2-lexical.md); final 14/14, 0 skip, owned PG stopped |
| WP3 Main integration | Complete | GPT-6 Astra `ef9ae9a`, [receipt](wp3-main.md); final 14/14, integrated 29/29 |
| WP4 ordinary maintenance | Complete | GPT-6 Astra `5cc0d55`, [receipt](wp4-maintenance.md); integrated 50/50, final 21/21 |
| WP5 observation | Complete | Astra `f002332` + `9db511c`; read-only diagnostics v3, owner/source kind collision fixed; final 8/8 |
| WP6 verification and docs | Implementation and structural verification complete; independent review pending | Harness `44e1346`, docs `1d1530d`; final structural results in [live verification](live-verification.md); independent semantic judgment pending |

No product testing result is claimed at authorization time. Preserve first failures and later reruns in package receipts.

## Master 后续授权 / Later authorization (2026-12-12)

Master explicitly authorized this thread, after all scoped work and independent review pass, to merge #144 directly, back up necessary data, clean task branches/files and close the issue without another confirmation. This supersedes the earlier pending-final-confirmation boundary for this task; it does not waive failing checks or review. Preserve unrelated working trees/data and the new workflow. No deployment was requested.

Master also requested a separate GPT-6-Astra / high thread for #145 under the same scheduler/executor/model and non-gating-full-benchmark requirements. #145 must wait for #144's accepted merge/closure, then start from latest main while retaining the new workflows.

## A 自然续作预检修复 / Natural continuation preflight repair

Executor: Codex scheduler personally, following the online-harness executor's assistance request. Preflight A retained the approved multi-clause prompt and found relevant Task original / Master constraint hits at scores 312500 / 187500, but the automatic half-query-coverage gate discarded both. This was a product selection defect, not a model or fixture pass. The first failure remains in the private harness `prepare-r-preflight-3/A` evidence.

Removed the redundant fixed half-coverage gate from automatic Log selection: the search already returns a bounded ordered set of positive lexical matches, and different originals answer different clauses. Historical-dependency, current-input, resident/derived/invalid-source checks and request capacity remain. The original prompt is unchanged. Added a real-PG regression proving both separately relevant sub-half-coverage originals are actually read.

`python3 .local/issue144-wp3/run-pg.py natural-query test_case/offline/issue144/main.test.ts`: **15/15 PASS, 0 skip**; task-owned PG stopped. Existing resident/unrelated, snapshots/Settings and capacity tests also passed. Formatting passed. Final type/whole-candidate checks follow once concurrent harness/schema edits settle. This supersedes WP3 receipt's earlier half-term gate description, preserving its historical test record.

## #145 会话 / Follow-up thread

Master-requested follow-up thread was created with verified `gpt-6-astra` / `high`: `01a2676c-e092-7193-8376-df5a92e18e49`. It must wait for #144 accepted merge/closure before its new implementation baseline. It received the same scheduler/model/full-benchmark scope and the current workflow references; it must not modify this checkout or facilities.

## 整合读取回归 / Integrated read-regression update

The frozen `7c756ff` integrated offline run preserved 165/168 PASS and three failures, no skips, before any live request. The three issue21/read tests still assumed the old top-level Log-only search, arbitrary-event raw-payload fallback, and body-only capacity response. The reviewed #144 contract deliberately replaces those behaviors. Codex personally updated the tests to assert `logs.status`, read authenticated typed Master originals, explicitly reject unsupported arbitrary events / report missing_event, and validate that a capacity response preserves the complete body/source identity and next offset behind its captured-result continuation. Product code and protections were unchanged.

The first update passed two cases but the capacity case returned the legitimate `tool_result_capacity` continuation rather than inline body; that result was retained and the final assertion verifies the captured complete 4,000-code-point original plus its remaining next offset. Padding was adjusted from 26,000 to 24,000 chars to admit the initial request with the expanded tool schema.

Final `npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue21/read.test.ts`: **3/3 PASS, 0 skip**; `npm run check` and `git diff --check` PASS. No unchanged passing suites need rerun; the new exact HEAD still requires a fresh all-case frozen prepare before live.

## A 同答案判据修正 / A same-answer adjudication correction

The first real DeepSeek A run at `d3fd74f` stopped with `MASTER_ORIGINAL_NOT_COLD`: Task detail was cold, but active Master constraints lawfully remained in Consciousness. The saved actual request contained the two-bypass constraint without its original transcript/canary outside the authenticated recall carrier. Removing that constraint to manufacture coldness would violate the approved maintenance boundary. The original failure and answer are retained; A is not dispatched again.

Codex personally corrected the harness to allow lawful Master constraint carry while retaining strictly cold Task evidence, actual read/injection receipts, qualified original exit/CAS checks and independent semantic review. Full originals or synthetic original markers outside the carrier remain forbidden. This tightens detection of partial original-marker leaks. The existing answer will be adjudicated under the corrected criterion with its original candidate identity; later cases use a newly frozen candidate.

Focused harness regression **6/6 PASS**, `npx tsc --noEmit` and `git diff --check` PASS. The private same-answer packet independently checks journal hashes, completed-cycle manifest and exact original CAS; independent reviewer judgment remains pending. This is a transparent scoring correction, not a new product success or a repeated paid answer.

## C3 同答案判据修正 / C3 same-answer adjudication correction

At `ad6565e`, real B/C1/C2 passed structural checks; C3 stopped with `CONCLUSIVE_LOG_NO_HIT_NOT_OBSERVED`. Its lexical searches truthfully returned partial/index_lag with only current-input matches. The model then independently requested unfiltered `memory_list`, enumerating all 26 events with zero skips/unavailable/unread rows. Before the question (event 6), all five events were unsupported initialization metadata: there were no supported historical originals. The actual final request consumed that complete result and the answer explicitly bounded its inability to verify to the current domain.

The approved plan requires a grounded absence/boundary judgment, not a literal SQL status; the harness receipt already described bounded enumeration as a fallback. Codex added a narrow alternative: contiguous full enumeration from event 1 through the frozen upper boundary, zero skipped/unavailable/unread rows, and every pre-question event explicitly unsupported. Any ready, withdrawn, missing or unavailable historical original rejects this alternative; index lag alone never qualifies. Original failed result and answer remain unchanged, to be reviewed without a second paid C3 answer. Fresh prepare and D/E execution use the corrected candidate.

Focused harness regression **7/7 PASS**, TypeScript and diff checks PASS. Independent semantic review of both same-answer corrections remains required.
