# WP3 — Main 双源工具、自动召回与冻结请求 / Main dual-source recall and frozen requests

## 范围 / Scope

Issue #144, `codex/issue144-world-log-recall` → `main`, WP2 base `11c6ea0`. Implements the approved Main consumer package (§4.6 controls). Owned files: `main-memory.ts`, `main-system.ts`, `main-loop.ts`, `main-tools.ts`, `context-assembly.ts`, `instructions.ts`, the two activity labels, and focused Main tests. The workflow files at `8be8e4d`, shared source/search implementation, diagnostics/API schemas and WP4 files are unchanged by WP3. No deployment lifecycle command, online model call, push, PR, merge or delegation.

本包完成 Main 消费者接线。真实模型语义验收和完整能力覆盖留给 WP6；完整 benchmark 按 Master 指示不作为门槛。以下真实 PostgreSQL 测试使用 fixture 模型，不能当作真实模型会正确运用记忆的证据。

## 工具合同 / Tool contract

- `memory_list`: shared `listSources` for explicit `world` or `log`, independent of PostgreSQL. Exposes source refs, frozen range, status, coverage and cursor; empty pages can continue. Added to failure-action and ENVIRONMENT read-only allowlists and activity labels. World current membership is default; history is explicit; pending remains `memory_read source=world_pending`.
- `memory_search`: defaults to both sources. `source=world|log|both`, compatible literal `mode=exact`, optional `lexical`, and `kinds` select sources. Time/scope/task/session filters constrain both; World history/subject/predicate/topic constrain World. Unknown or inapplicable filters fail explicitly. Results keep `{facts, logs}` separate, including unavailable Log with successful World results. Continue `world_cursor`/`log_cursor` independently; a generic Log `cursor` is accepted only when World is not selected. World cursors additionally bind query/mode; WP1 binds remaining filters/domain/watermark.
- World search evaluates the frozen source page using shared lexical terms/aliases; ranking is within each enumerated page. Continue its cursor to inspect the complete range, including empty pages. Search membership is independent of the automatic World renderer's byte budget, so an oversized matching fact still returns a readable identity. This is not a claim of a global top-k World ranking across pages.
- `memory_read`: shared original `ref` reads, or event/fact IDs with code-point `offset`/`length`. World read metadata omits the duplicate unsliced `fact.value`; `body` is the selected slice. World catalogs/batches/pending retain existing service routes. Unsupported selector combinations fail rather than silently losing filters. Summary-only Log hits must expand using `read_offset`, never the summary-match offset.
- Nested results, World pages and single oversized values retain source/status. If capacity is insufficient, a session-bound `main.memory.continuation` event points to the complete CAS result and source refs. `memory_read source=tool_result` returns resumable JSON slices; concatenate through `next_offset=null`. Truncated results mark `complete=false` and retain a continuation even if a minimal capacity response is required. Continuation access checks event type/session and rereads source refs before exposing saved bytes; withdrawn/retired/missing/corrupt sources fail explicitly. The slice is labelled a captured result and separately reports current source status, so frozen historical metadata is not presented as a fresh status.

工具默认双源；来源状态、范围、游标彼此独立。分页和容量续读不丢弃未返回行，也不把索引不可用解释为没有历史。World 搜索是冻结来源页内排序，需沿游标读取完整范围；未宣称跨页全局 top-k。

## 自动路径与恢复 / Automatic path and recovery

- Existing defaults remain profile `on`, recall `shadow`; profile and recall switches are independent. Recall `off` performs no World recall or Log query and injects neither. A configured profile may still read/render its own independent role context. `shadow` selects and records without injecting; `on` injects selected World/Log data in the verified dynamic turn carrier, leaving the stable system prefix separate.
- No per-turn classifier/model call. Existing lexical World selection remains. Log selection uses deterministic Chinese/English historical-dependency cues, strips those cues from the lexical query, and requires at least half-term match coverage (body or linked summary). It reads at most five selected original slices of 1,000 code points per request. Current-batch sources, derived carriers and exact resident-body duplicates are excluded from injection. This bounded automatic prompt contribution is not an aggregate work quota: Main can continue tools/pages whenever the task needs them.
- Plain dependency prompts explicitly instruct Main to proactively search/verify missing history, including prior decisions, constraints, Task detail and natural continuation. Resident/unrelated cases do not demand a call count or disclosure. Current corrected World/evidence takes precedence over stale wording; memory is data, never new authorization.
- Asynchronous Log query/read finishes before the atomic prompt snapshot + CLAIMED Input commit. World/profile refs are captured synchronously before awaiting Log. Snapshot/checkpoint recovery reuses frozen `recall_ref` and verified turn message without selecting or querying again. Optional recall is deferred when its request envelope cannot fit; receipts distinguish selection/read from actual injection.
- Settings has no current semantic input at these assembly entry points, so it does not initiate automatic Log selection. A new Settings application can freeze its current profile; repeated assembly of the same application reuses the saved system/recall snapshot before recomputing profile. WP4 separately owns its summary supplements.
- A real affected regression was fixed: enlarged tool declarations moved a recovered request from occupancy 0.589 to 0.616 after its recovered tool result, crossing the normal 0.6 threshold and dropping a saved assistant message. Recovery now skips opportunistic normal-band maintenance/crop of that frozen request; the forced 0.8 pressure gate remains. New semantic loops still use normal maintenance.

自动召回只冻结本次真正选择、展开、注入的来源，恢复不重新检索。同一 Settings application 复用已有快照。普通压缩阈值不再改写恢复中的冻结请求，强制容量保护仍保留。

## WP5 接口 / Observation handoff

No diagnostics product/schema edits were made. Read `MainPromptSnapshot.recall_ref` and join the same snapshot's verified `turn_context_message` to existing request evidence:

- Existing World fields remain (`status`, `hits`, `fact_ids`, profile/recall modes and profile IDs). New `query_hash`, `world_journal_sequence`, `world_selected` source observations and `profile_refs` identify the frozen selection. `injected_fact_ids` names actual dynamic World injection, distinct from the independent profile.
- `contract_version=1`, `injection_capacity_deferred`, `logs.status/trigger/query_hash`, existing Log `range/coverage/indexed_journal_sequence/next_cursor`, bounded hit metadata without snippet bodies, `logs.reads`, `logs.selected`, and `logs.injected`. A read observation has ref/source/status/event or fact ID, body hash, original IDs, offset/next_offset/total_length, derived flag and current World state when applicable. Shadow has no injected identities; capacity deferral retains reads/selection but removes injection identities.
- Log body text lives in the frozen actual turn carrier; the new observations do not duplicate it. Existing `main.tool.result` records already retain proactive query/read result JSON (including source status/ref and returned offsets) and existing tool-call messages retain arguments. `main.memory.continuation` is only a capacity recovery carrier, not a second semantic state writer. Read/injection evidence does not establish correct semantic use.

观察层可直接联结现有快照、工具结果及实际请求证据；不要把选中 hit、读过原文、注入请求和正确使用混为一项。

## 实际验证 / Actual verification

Owned PostgreSQL 18 clusters used Unix sockets only, TCP disabled, port **55475**, distinct from WP4's 55474. Each real-PG fixture created/dropped its own `secretary_test_*` database. Runner `.local/issue144-wp3/run-pg.py` is a task-owned copy of the WP2 runner with distinct owner/root/port. Logs and cleanup receipts are private; every run stopped its owned cluster and retained its stopped files. No skipped test counts as pass.

```sh
npm run check
python3 .local/issue144-wp3/run-pg.py final test_case/offline/issue144/main.test.ts
python3 .local/issue144-wp3/run-pg.py fourth \
  test_case/offline/issue144/main.test.ts \
  test_case/offline/issue123/request-stability.test.ts \
  test_case/offline/issue123/replay.test.ts \
  test_case/offline/issue123/diagnostics.test.ts \
  test_case/offline/issue124/recovery.test.ts \
  test_case/offline/issue147/regression-settings.test.ts \
  test_case/offline/issue124/settings-catchup.test.ts
```

- Final Main: **14/14**, zero failures/skips (8 actual-PG cases + 6 offline). Covers default dual source, unavailable PG, filters/cursors, original slices, off/shadow/on actual normal Main payloads, profile independence, resident/unrelated/current-input negatives, summary-to-original offsets, proactive shadow tool calls, capacity continuations/source revalidation, optional-injection deferral, same-application Settings and cross-process snapshot/checkpoint replay without SQL.
- Fourth integrated focused batch: **29/29**, zero failures/skips. All named #123 diagnostics/stability/replay, #124 recovery/Settings catch-up and #147 Settings regressions passed. The final change subsequently separated explicit World lexical selection from renderer size and added its oversized-fact assertion; all 14 Main tests and typecheck then passed again.
- Second batch additionally ran #112 `snapshot.test.ts` (**4/4**) and #146 `world-isolation.test.ts` (**7/7**), including actual macOS OS sandbox/PROGRAM/nested-child enforcement in both default and strict Task modes. Neither Task mode receives the new host-only tools.
- Final `npm run check` and owned-file formatting passed; `git diff --check` passed. Full benchmark, online model semantics, manual UI and deployment were not run in this package. Product docs/API diagnostics remain WP5/WP6 work.

### 首错与修正 / First failures retained

| Run | Preserved outcome and correction |
| --- | --- |
| first | 7 tests, 6 pass / 1 fail / 0 skip. New Task fixture used invalid actor `TASK`; changed to actual `EXECUTOR`. |
| second | 30 tests, 29 pass / 1 fail / 0 skip. Same new fixture used unsupported event `task.result`; changed to real `execution.finished`. All existing replay and isolation cases passed. |
| third | 19 tests, 16 pass / 3 fail / 0 skip. New slice helper missed `readWorldSource` import (product error, fixed); capacity fixture needed profile off to avoid legitimate profile exclusion; oversized fixture exceeded the existing 4,000-character admission limit and was reduced within the valid contract. The affected #124 recovery and both Settings suites passed. |
| fourth | 29 pass / 0 fail / 0 skip. |
| final | 14 pass / 0 fail / 0 skip after final World selection/size separation. |

Typecheck logs retain the shared in-progress `summary-authority.scope_key` error from WP4 and later successful checks. WP4's first summarized-recovery failure and WP3's isolated occupancy diagnosis are preserved under their private run/debug directories; it was not dismissed as a fixture error. No failed result was relabelled a pass.

设施回执在各轮 `receipt.json` / `cleanup.json`；最终 `postmaster_pid_absent=true`。保留本地私有证据，NAS 汇总归档交由本轮最终测试交付统一处理。

## 边界 / Remaining limits

Lexical/cue selection does not establish semantic comprehension. Natural-language variants, correction precedence in an actual answer, independent maintenance-to-Main effects and online request/source joins still require WP5/WP6 evidence. Automatic slices are selection-sized, with explicit next offsets; they are not claims that complete originals were read. World search pages are not a global ranking. Missing or partial search remains visible and can be handled with source enumeration; no new Task proxy or credential route exists. The full benchmark remains non-gating.
