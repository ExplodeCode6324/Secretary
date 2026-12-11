# Issue #147 独立实施复核 / Independent implementation review

[中文计划](../../fix_20261211_issue147_maintenance_cycle.md) · [English plan](../../fix_20261211_issue147_maintenance_cycle.en.md) · [实施记录 / Implementation](implementation.md) · [真实模型验证 / Live verification](live-verification.md)

## R1 · CHANGES_REQUIRED

本机 Claude Code 独立只读复核了干净检出的 `18b00db6de111f8f24a74bb4243e92e89020dee6`。基线为 `6b26b4c9a97e101fd5085357649ac771eba8a128`，目标分支 `main`。复核覆盖实际实现、批准的计划、回归用例、CI 配置及已记录的定向真实验证回执。复核者未执行测试、未发送模型请求。

Local Claude Code independently reviewed the clean checkout at `18b00db6de111f8f24a74bb4243e92e89020dee6`, against baseline `6b26b4c9a97e101fd5085357649ac771eba8a128` and targeting `main`. The read-only review covered implementation, the approved plan, regression cases, CI configuration and the recorded focused live evidence. The reviewer ran no tests or model requests.

| 发现 / Finding | 处置 / Disposition |
| --- | --- |
| **M1 · 阻塞 / Required**。`input-projection.ts` 每次投影重新遍历 v2 前序回执链，普通裁剪会重复调用。单条覆盖缓存超过 256 条后，遍历可能反复淘汰下一次所需的旧项。退出结果仍正确，长期运行时验证开销持续增长，未达到计划 R1 B2。Projection repeatedly traverses v2 receipt ancestry. Beyond 256 entries, the individual coverage cache can repeatedly evict entries needed by the next traversal. Exit decisions stay correct while verification cost grows over a long-lived domain. | **采纳，已有定向复测 / Accepted, focused retest recorded**。Codex 缓存最多八个回执头的已认证累计退出集合，冷启动恢复一次完整链，新回执沿用父回执集合并验证自身覆盖。缓存仅保留回执头的集合。新增超过 256 条回执的确定性回归。Codex caches up to eight authenticated cumulative exit sets for receipt heads. A cold read rebuilds ancestry once, and a new head inherits the authenticated parent set and verifies its own coverage. The cache stores head sets only. A new deterministic regression covers ancestry beyond 256 receipts. |
| **m1 · 建议修正 / Should fix**。`memory-summary.ts` 在摘要 job 已记为 `SUMMARIZING` 后、进入失败处理前冻结来源。冻结失败可能使任务重复报错，首错与退避未落盘。Source freezing can throw after a summary enters `SUMMARIZING` and before its failure handling, allowing the same job to fail repeatedly without a durable first error or retry decision. | **采纳，已有定向复测 / Accepted, focused retest recorded**。Sol 将来源冻结纳入摘要异常处理；冻结失败会持久记录首错和来源完整性阻塞，等待核验恢复。新增两条定向故障用例，复测 2/2。Sol moved source freezing under summary exception handling, recording the first failure and source-integrity blocker pending verified restoration. Both new focused fault tests passed. |
| **m2 · 建议修正 / Should fix**。`maintenance-diagnostics.ts` 的注释低估查询成本。处理边界会核验已完成周期的证明，返回的周期还会核验对应来源。The maintenance diagnostics comment understated query cost. Processing-boundary construction verifies completed proofs, and returned cycles also verify their sources. | **采纳，已更新注释 / Accepted, comment corrected**。Codex 明确区分增量 journal 投影与查询时 CAS 完整性核验。Codex clarified the incremental journal projection and per-query CAS integrity verification. |

复核者还给出三项非阻塞优化建议，分别是将短消息合并打包、通过序号直接访问 journal 帧，以及减少 Settings 中的保守保留。Reviewer suggestions on packing short messages, sequence-indexed journal frame lookup and less conservative Settings retention were optional.

## 复测范围与流程 / Retest scope and gates

M1 首次定向复测由调度者运行 [projection-chain.test.ts](../../../../test_case/offline/issue147/projection-chain.test.ts)，单项通过，用时 11.75 秒。320 条已发布回执的首次投影读取 320 份覆盖快照，随后五次热投影每次只读取一条回执头、零份覆盖快照。第 321 条回执读取两条回执和一份覆盖快照。重启后首次读取 321 份覆盖快照，再次投影为零份。即使后续每个保留窗口都包含最早已退出 Input，历史退出仍生效。与退出和诊断用例合跑 13/13 通过，用时 30.84 秒。

The coordinator's first focused [projection-chain test](../../../../test_case/offline/issue147/projection-chain.test.ts) passed in 11.75 seconds. The cold projection read 320 coverage snapshots for 320 published receipts. Each of five warm projections read one head receipt and zero coverage snapshots. The 321st head required two receipt reads and one coverage snapshot. After reopening, the first read processed 321 coverage snapshots and the next read processed none. The earliest exit remained effective even though every subsequent retention window included that Input. The combined projection-chain, exit and diagnostics run passed 13/13 in 30.84 seconds.

复核确认此前证据涵盖完整周期与退出资格、最终同帧提交、来源空洞、重启复用、来源撤回与修复、约束上限、兼容性及只读诊断。补丁须完成定向正确性复测并提交新的准确 SHA 供独立回审。本轮修订无需重新派发模型请求。此前四场景真实模型证据仍绑定 `c8571a3649ac2cf1d4da537efc157347280f7e49`，使用 42/96 次调用。修订后的摘要冻结、普通周期、重试、来源撤回及恢复回归 31/31 通过（41.59 秒），TypeScript 检查通过；独立回审、PR 与准确 HEAD CI 待完成。完整 benchmark 为 `NOT_RUN_BY_MASTER_SCOPE`。

The reviewer confirmed existing evidence for per-source completion and exits, atomic proof publication, earlier source holes, restart reuse, withdrawal and repair, authority caps, compatibility and read-only diagnostics. The correction requires focused correctness retesting and independent re-review on its exact SHA. This round requires no additional provider dispatch. The prior four-scenario live evidence remains tied to `c8571a3649ac2cf1d4da537efc157347280f7e49` and used 42/96 calls. The corrected summary-freeze, ordinary-cycle, retry, withdrawal and recovery suite passed 31/31 in 41.59 seconds, and TypeScript checks passed. Independent re-review, PR creation and exact-HEAD CI remain pending. Full benchmark status is `NOT_RUN_BY_MASTER_SCOPE`.

## R2 · PASS_PENDING_CI

本机 Claude Code 只读回审产品提交 `a659925a2be4e6fad262b79b733bacaab6a9a0af`，相对 `18b00db` 的差异仅含 `input-projection.ts`、`memory-summary.ts`、`maintenance-diagnostics.ts`、两条新增用例及文档。复核者未执行测试、未发送模型请求。

Local Claude Code re-reviewed product commit `a659925a2be4e6fad262b79b733bacaab6a9a0af` read-only. Relative to `18b00db`, the delta touches only `input-projection.ts`, `memory-summary.ts`, `maintenance-diagnostics.ts`, two new tests and documentation. The reviewer ran no tests or model requests.

| 发现 / Finding | R2 结论 / R2 conclusion |
| --- | --- |
| M1 | **已解决 / Resolved**。累计退出集合按回执内容哈希缓存，最多八个回执头；遍历在命中已缓存祖先时合并并停止。回执自身形状、会话与序号校验先于缓存查询，父回执发布先于子回执的校验在使用父集合前完成，新头不能继承未认证的父集合。`projection-chain.test.ts` 的 320 条回执计数断言对准修正本身。Cumulative exits are cached per receipt content hash for at most eight heads; traversal merges a cached ancestor and stops. Each receipt's own shape/session/sequence checks precede the cache lookup, and the parent-published-before-child check runs before a parent set is used, so a new head cannot inherit an unauthenticated parent. The 320-receipt counting assertions target the fix itself. |
| m1 | **已解决 / Resolved**。来源冻结位于摘要失败处理内：完整性失败持久记为 `FAILED`、`SUMMARY_SOURCE_INTEGRITY_BLOCKED`、不自动重试；若 Store 无法写入引用缺失对象的新修订，则按当前修订记录 `memory.maintenance.integrity_blocked`，`summaryDue` 在对象可读前不再调度。精确字节恢复后同一任务续跑。Source freezing is inside summary failure handling: integrity failures durably become `FAILED` with `SUMMARY_SOURCE_INTEGRITY_BLOCKED` and no automatic retry; if the Store cannot write a revision referencing a missing object, an `integrity_blocked` event is bound to the current revision and `summaryDue` withholds scheduling until the objects are readable. Exact-byte restoration resumes the same job. |
| m2 | **已解决 / Resolved**。注释如实说明每次诊断查询会核验已完成周期的 CAS 证明与来源。The comment now states the per-query CAS proof/source verification cost. |

未发现回归：摘要改写在忽略空白的差异中仅改变失败路径与 `summaryDue`。No regressions found: ignoring whitespace, the summary rewrite changes only the failure path and `summaryDue`.

非阻塞备注：全新任务（尚无待处理任务）在首次提交前读取来源失败时仍直接抛错、不落盘；此时没有遗留待处理状态，下一轮从头重建，与修正前一致。Optional note: for a brand-new job (no pending job yet), a source-read failure before its first commit still throws without a durable record; nothing is left pending and the next pass rebuilds from scratch, unchanged from before.

复核依据的调度者证据：定向复测 13/13（回执链、退出、诊断）与 31/31（摘要冻结、普通周期、重试、来源撤回、恢复），TypeScript、`docs:check` 与 diff 检查通过。四场景真实验证仍绑定 `c8571a3`（42/96 次调用），本差异不影响其覆盖路径，无需新增真实调用。完整 benchmark 为 `NOT_RUN_BY_MASTER_SCOPE`。

Scheduler evidence relied on: focused 13/13 (chain, exit, diagnostics) and 31/31 (summary freeze, ordinary cycle, retry, withdrawal, recovery); TypeScript, `docs:check` and diff checks passed. The four-scenario live evidence stays tied to `c8571a3` (42/96 calls); this delta does not affect its exercised paths, so no new live calls are required. Full benchmark: `NOT_RUN_BY_MASTER_SCOPE`.

**结论 / Verdict: `PASS_PENDING_CI`**，审定产品 SHA `a659925a2be4e6fad262b79b733bacaab6a9a0af`。之后仅追加本复核记录类文档；最终准确 HEAD 与仅文档差异的核对记录在 PR 描述中。CI 状态以 PR 检查为准，仍需 Master 终审；未合并、未部署、未关闭 issue。Reviewed product SHA `a659925a2be4e6fad262b79b733bacaab6a9a0af`. Only review/status documentation follows; the final exact HEAD and docs-only delta check are recorded in the PR description. CI status is reported in PR checks; Master final review is still required. No merge, deployment or issue closure.

## 首轮准确 HEAD CI / First exact-HEAD CI

独立复核者在 R2 后提交仅含五份复核与状态文档的 `49db2e7838b811d07b82d69bebb3a4da4b26163b`，创建 [PR #180](https://github.com/ExplodeCode6324/Secretary/pull/180) 并跟踪 [Verify 48806474305](https://github.com/ExplodeCode6324/Secretary/actions/runs/48806474305)。Linux 全量 1,526 项中 1,514 通过、10 失败、2 跳过。macOS 定向 902 项中 901 通过，1 项因 120 秒超时取消。聚合检查失败。复核者保留三份原始作业日志，并将修复交回调度者。[首错与局部复测](implementation.md#first-exact-head-ci-failure) · [PR 首错回执](https://github.com/ExplodeCode6324/Secretary/pull/180#issuecomment-7624964363)。

After R2, the reviewer added only five review and status documents at `49db2e7838b811d07b82d69bebb3a4da4b26163b`, created PR #180 and tracked its first CI run. Linux reported 1,514 passes, 10 failures and two skips out of 1,526 tests. macOS recorded 901 passes and one 120-second timeout cancellation out of 902 tests. The aggregate gate failed. The reviewer retained all three raw job logs and returned the fixes to the coordinator. R2's `PASS_PENDING_CI` remains tied to product commit `a659925`. The repaired candidate needs fresh independent exact-HEAD review and green PR checks.

## R3 · PASS_PENDING_CI

本机 Claude Code 只读回审修复产品提交 `2d9b7697224bdcf48b92f559082b3b44762d16b3`，相对 `49db2e7` 的差异涉及 Store 派生索引、维护周期查找、旧 Settings 别名、两处全量扫描替换，以及 issue2/3/5/24 回归用例与文档。复核者未执行测试、未发送模型请求。

Local Claude Code re-reviewed repaired product commit `2d9b7697224bdcf48b92f559082b3b44762d16b3` read-only. Relative to `49db2e7`, the delta covers Store-derived indexes, maintenance-cycle lookups, legacy Settings aliases, two full-scan replacements, the issue2/3/5/24 regression tests and documentation. The reviewer ran no tests or model requests.

- **Store 原子性 / Store atomicity.** 完成周期的来源索引仅来自追加前的 `validateMaintenanceFrame`，在 journal 持久追加后由 `install` 写入，不读 CAS；追加失败时不安装。重放走同一 `stage`/`install`，索引可重建。COMPLETE 不可变，索引无需撤除。The completed-source index comes only from `validateMaintenanceFrame` before append and is installed after durable append without CAS reads; nothing is installed if append fails. Replay uses the same stage/install path. COMPLETE is immutable, so entries never need removal.
- **多值索引 / Multi-key index.** `source_keys` 与 `open_session` 支持多值或零值；包含查询按 ID 去重，排除查询剔除任一键命中的记录。现有排除调用者均为单值字段，语义不变。零值记录不进入索引，目前无依赖它们的排除查询。Include queries de-duplicate by ID; exclude drops a record if any key matches. Existing exclude callers use single-valued fields, so their behavior is unchanged. Zero-valued records are not indexed; no current exclude query depends on them.
- **需求查找 / Requirements.** 仅查找所需键及其别名，暂存修订覆盖已存记录。歧义、多重匹配与来源核对与先前全量集合在这些键上等价。全部来源撤回时提前返回，与原循环结果一致。来源优先的身份与撤回检查保留。Lookup is restricted to required keys and their aliases, with staged revisions overriding stored ones. Ambiguity, multiple-match and source checks are equivalent to the previous full set on those keys; the all-withdrawn early return matches the old loop. Source-first identity and withdrawal checks are retained.
- **旧 Settings 别名 / Legacy aliases.** 按应用与会话记录每个 `source_ref` 首次出现的 journal 序号，按边界过滤，等价于先前逐帧扫描。事件须为同会话 `main.message` 且不晚于来源终点。Each `source_ref` is recorded with its first journal sequence per application and session and filtered by boundary, equivalent to the previous frame scan. Events must be same-session `main.message` no later than the source end.
- **替代 / Supersession.** 替代周期须包含原周期全部来源，因此按原首个来源查找完成索引不会遗漏；无来源周期使用空键。Because a replacement must contain every original source, looking up the completed index by the original's first source is complete; source-less owners use the empty key.
- **用例 / Tests.** issue2 改为验证已批准的 R2#6 合同（Settings 生效、保留原文与指令、`CAPACITY_BLOCKED`、零次 Main 发送），不是放宽。issue3 改用持久 Settings 所有者并保持零次重复提取。issue5 显式使用缺少 `retained_ref` 的旧冻结 Settings 来源，保留全部伪造、损坏与丢失断言；合成裁剪输入显式完成处理阶段。issue24 原空闲热路径守卫原样保留，并增加重启后开放周期、排除语义与旧别名边界用例。issue2 now verifies the approved R2#6 contract rather than relaxing it. issue3 uses a durable Settings owner and keeps the zero-repeat assertion. issue5 explicitly exercises a pre-147 frozen Settings source without `retained_ref`, keeping all forgery, corruption and loss assertions; synthetic crop inputs are explicitly completed. The original issue24 idle-path guards are kept verbatim, with added restart, exclusion and legacy-alias cases.

非阻塞观察：issue5 的历史包装断言现只覆盖旧冻结 Settings 来源；新来源的原文保留路径由 issue147 Settings 用例与新 issue2 用例覆盖。Optional observation: issue5 wrapper assertions now cover only the legacy frozen Settings shape; the new raw-retention path is covered by issue147 Settings tests and the new issue2 test.

调度者证据：projection-chain/exit/authority caps/issue5 19/19；issue5 11/11；budget+Settings 12/12；identity 邻近 38/38；空闲/重放/身份/周期核心/恢复/来源/诊断/兼容 36 通过、0 失败、1 项需 PG 的用例本地跳过（Linux CI 覆盖）；TypeScript、`docs:check` 与 diff 检查通过。本差异改变查找方式而非退出资格语义，离线证据足以支持结论；真实模型证据仍绑定 `c8571a3`（42/96 次），无需新增调用。macOS `benchmark/guards.test.ts` 源码与用例自基线未变，在托管 Linux 与本地 macOS 均通过；托管 macOS 的 120 秒超时根因尚未确认，超时阈值与断言未放宽，由新 CI 正常复跑。

Scheduler evidence: 19/19, 11/11, 12/12, 38/38 and 36 pass / 0 fail / 1 PG-only skip covered by Linux CI; TypeScript, `docs:check` and diff checks pass. The delta changes lookups, not exit-eligibility semantics, so offline evidence suffices; live evidence remains at `c8571a3` (42/96) with no new calls. The macOS benchmark guard is unchanged since the base and passed on hosted Linux and local macOS; the hosted-macOS 120-second timeout's root cause is unconfirmed. Its timeout and assertions are not loosened, and new CI reruns it normally.

**结论 / Verdict: `PASS_PENDING_CI`**，审定产品 SHA `2d9b7697224bdcf48b92f559082b3b44762d16b3`。之后仅追加复核与状态文档；最终准确 HEAD 与仅文档差异核对记录在 PR 描述中。CI 状态以 PR 检查为准，仍需 Master 终审；未合并、未部署、未关闭 issue。Reviewed product SHA `2d9b7697224bdcf48b92f559082b3b44762d16b3`; only review/status documentation follows, and the final exact HEAD and docs-only delta are recorded in the PR description. CI status is reported in PR checks; Master final review is still required. No merge, deployment or issue closure.

## macOS 接续 / macOS continuation · 2026-12-12

R3后的macOS阻塞接续、三轮计划审查、诊断候选 `f07221a` 的独立 `PASS_PENDING_CI`、两份完整hosted计时，以及按预先规则选择160秒macOS总预算的依据，见[接续复核与证据](macos-ci.md)。Linux与操作级边界、六项合同均保留；临时诊断工作流与入口从最终候选删除。最终准确SHA的复核与CI以该记录和当前PR为准，尚不据诊断结果宣告合并条件满足。

See the [continuation review and evidence](macos-ci.md) for the post-R3 macOS blocker, three plan-review rounds, independent `PASS_PENDING_CI` on diagnostic candidate `f07221a`, two complete hosted timings, and the predeclared rule supporting a160-second macOS aggregate budget. Linux/operation limits and all six contracts remain; temporary diagnostic workflow/entry are removed from the final candidate. Exact-final-SHA review and CI are authoritative in that record and the current PR; diagnostic success alone does not establish merge readiness.
