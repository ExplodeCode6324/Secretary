# #125 × benchmark #8 · P8 C8b 父执行与工具回读 / Parent settlement and tool replay

2026-12-15 HKT · `codex/benchmark8-p8-operations` → `main` · [计划及 R2](../../fix_20261215_issue125_integration.md) · [Plan and R2](../../fix_20261215_issue125_integration.en.md) · [C8a](p8-c8a.md)

**FIXTURE_ONLY** · 基线 / base `098c667db33686eb2f7613d3f430d241543e03f5` · 初版实现与测试 / initial code and tests `279b3b84b278239c43609f920b0fba3aea220a45` · `git diff --binary` SHA-256 `7f9e2b85b2829d5e301e5273351329e000d5cd93214ac4d5d86f81a5144a727f`。

复核后实现与测试 / revised code and tests `5c212770bf28c8ea4af2b0b1cc11dcdd98b11e4b` · 相对基线 / diff from base SHA-256 `b637d7141ad2c7faaba04f4f645d238864cc95c1d0013da98f5f075ca5053c2f`。

## 收尾与回读 / Settlement and replay

[只读判据](../../../../src/pi_secretary/src/scopes.ts)按 execution_id 取操作。下表适用于[执行端](../../../../src/pi_secretary/src/execution-runner.ts)完成、取消、审批恢复和[中断恢复](../../../../src/pi_secretary/src/execution-recovery.ts)结算。正常在途执行由原 worker 持有，周期检查和恢复不改它。终态不重开。旧等待状态如没有直接进入 RESULT_UNKNOWN 的合法边，原地保留阻断，正常恢复取得执行后再检查。无新增状态或迁移。

The indexed predicate reads one execution's operations. The checks apply to completion, cancellation, approval resumption and recovery. Periodic and restart reconciliation leave active workers alone. Historical terminal states stay closed. A legacy wait without a direct edge to RESULT_UNKNOWN stays blocked in place and is checked again at ordinary acquisition. There are no new states or migrations.

| 现场 / Observation | 父执行 / Parent | 未决 ID 与占用 / Pending IDs and occupancy |
| --- | --- | --- |
| DISPATCHED 或 RESULT_UNKNOWN，进程已停 / Process stopped | RESULT_UNKNOWN，不重派 / no redispatch | 逐项列入，停机后仍沿用跨执行占用规则 / List each ID, retain existing cross-execution rules |
| FAILED/NOT_APPLIED，进程 UNCONFIRMED | RESULT_UNKNOWN，保留停机通知 / retain stop notice | 不列已知效果，继续占用目录 / Exclude known effect, hold directory |
| 仍有一笔未决或未停 / Any unresolved effect or unconfirmed stop remains | 保留阻断及取消意图 / retain block and cancellation | 人工裁定仅移除对应 ID / manual resolution removes only that ID |
| 全部收尾且已停 / All effects settled and stopped | 中断执行按既有规则 FAILED 或 CANCELLED / interrupted execution settles FAILED or CANCELLED | 单份结果反馈 / one result feedback |

Shell 写入回执失败或修订竞争时，外层 catch 不调用通用 finish 补签，周期检查不覆盖 DISPATCHED。可写时父执行即刻阻断，重开沿用既有丢失保护。审批消费、人工裁定、文件核验、提交及[失败证据拒绝](../../../../src/pi_secretary/src/task-evidence.ts)规则保留。

On shell receipt failure or revision conflict the outer catch cannot sign a replacement result. Periodic recovery does not revise the DISPATCHED operation. A writable parent blocks immediately. Reopening uses the existing lost-dispatch protection. Grant consumption, manual resolution, file verification, submission policy and failed-evidence rejection are preserved.

[工具](../../../../src/pi_secretary/src/executor-tools.ts)重核 bash 意图和操作，避免通用缓存把旧等待或失败回执返回为成功。已知启动失败首回及重读均为 Pi 工具错误，含相同 operation_id、state 和 error。错误进入 agent.message，未生成成功的 executor.tool.result。[投影](../../../../src/pi_secretary/src/task-prompt.ts)仅选取允许的 shell 字段，覆盖恢复提示、[后续材料](../../../../src/pi_secretary/src/task-planning.ts)、工具回读与中断结算。私有启动引用和进程身份留在证据侧。

Bash revalidates the intent and operation instead of trusting a stale tool result. Fresh and replayed launch failures are Pi errors with matching operation_id, state and error. They are recorded in agent.message with no successful executor.tool.result. A shared shell field allowlist covers resumed prompts, follow-up materials, cached reads and interrupted settlement. Private launch references and process identities stay in the evidence store.

## C8a 复核处置 / C8a review dispositions

本机 Claude Code 对 C8a `707018200051f6300db19429ee55498b1d946b61` 的差异及摘录给出 **PASS_PENDING_CI**，未运行测试。私有回执 SHA-256 `989074432645d62aa07896a744c23298d3ad7805174421aa6ab2d0fca1e26d11`。 / Local Claude Code reviewed only the C8a diff and excerpts, with no tests. This verdict covers C8a only.

1. [授权入口](../../../../src/pi_secretary/src/authorization.ts)在消费 shell 批准前检查父 owner、执行与任务。正常调度会更新 owner，额外注入失配验证零消费、零派发。启动前最后一次身份检查失败立即封门，不能在结果提交时重试检查。 / Preflight checks parent owner, execution and task before spending the grant. Normal acquisition refreshes the owner. Injected mismatches consume and dispatch nothing. A failure of the last identity check seals the gate and precludes retry at settlement.
2. [启动后检查](../../../../src/pi_secretary/src/effects.ts)的指导及执行读取异常分别标为 SHELL_GUIDANCE_ERROR 和 SHELL_EXECUTION_READ_ERROR。[启动器](../../../../src/pi_secretary/src/process-control.ts)保留类别，清理异常另记。 / Exceptions during post-ready guidance and execution reads retain distinct failure categories. Cleanup failures are separate.
3. 原 partial 用例丢弃 fd 4 结果。保留原用例，未拦截 fd 4 的 partial 及独立 program.run 适配回归交 C8c。运行中超时、截断和取消已分别实测，同时触发周期检查及恢复，无在途改写，各仅一次结果。 / The original partial-write test discards the fd 4 reply. C8c owns the additional unfiltered reply and targeted program.run adapter checks. Runtime timeout, truncation and cancellation were each exercised with overlapping periodic checks and recovery. No live revision changed before the single result.

## C8b 复核处置 / C8b review dispositions

独立复核仅对初版 `279b3b8` 的差异和摘录给出 **PASS_PENDING_CI**。未运行测试或读取历史域。私有回执 SHA-256 `8d8492243c40948004a7cb6cb91ebda4275014d043ffc725d9b10f67d4d0f865`。修订提交另行复核。 / Independent review covered only the initial diff and excerpts, with no tests or historical access. The revised commit requires its own review.

- 已复现指导取代后重开，同一调用从控制响应变为工具错误。仅对已核实的 FAILED/NOT_APPLIED、not_started、GUIDANCE_DEFERRED 和取代证明共同成立的情况，首回和重读给出相同的脱敏控制响应，仍无命令交付。 / A deferred command replayed as a tool error on reopen. The original and replay now match only with FAILED/NOT_APPLIED, not_started, GUIDANCE_DEFERRED and validated supersession. No command is delivered.
- 已复现旧等待重复检查导致执行修订从 13 变 14。状态、owner、ID 和补丁都未变化时不再写执行，仍能补发缺少的通知。原进程探测修订沿用 #34 规则。 / Rechecking a legacy hold advanced the execution revision from 13 to 14. Unchanged execution state, owner, IDs and patches now skip the write while missing notices remain recoverable. Process probes retain #34 semantics.
- 已复现旧等待答复后，目录缺失让 READY 先进入 WAIT_PRECONDITION。现在先核未决项，按合法的 READY → DISPATCHING → RESULT_UNKNOWN 阻断，没有新 Dispatch、attempt 或模型调用。按 ID 取父记录后的冗余 ID 比较已删除，保留所有权、任务和 attempt 检查。 / A missing directory masked the block after a decision. Pending work now takes precedence through the existing READY → DISPATCHING → RESULT_UNKNOWN transitions without a new Dispatch, attempt or model call. Removed the redundant parent-ID comparison after lookup, retaining owner, task and attempt checks.
- [调度触发器](../../../../src/pi_secretary/src/task-triggers.ts)异步发起 worker，日志写入失效时，实测 idle 收到原错后还有一个未处理的拒绝。触发器现在为后台启动和进程回收记录错误摘要。等待 worker 的调用方仍收到原错，原 DISPATCHED 与父执行继续阻断。 / Injected journal loss produced an unhandled rejection despite idle observing the original failure. Detached startup and recovery now log only a digest. Awaiters still observe the original error. The durable dispatch and parent remain blocked.

## 实测与首错 / Runs and first failures

macOS 15.8.2 arm64 · Node v22.22.0 · npm 10.9.4 · 测试进程 / test Python 3.14.2 · PostgreSQL 18.6 · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`。无凭据，双禁，独立 PG18 Unix socket，无 TCP 监听。仅显式 PG 用例使用独立临时库。 / Credentials absent, both provider lanes disabled, dedicated PG18 Unix socket, TCP disabled. Only explicit PG cases use temporary databases.

[新增用例](../../../../test_case/offline/issue125/shell-parent.test.ts)从 App、Scheduler、Task 与真实审批入口执行。PG 用例四个独立意图均在 ready 前退出，零启动。首笔同时注入清理失败，原错误 PROCESS_NOT_READY 与 PIPE_CLEANUP_FAILED 分列。同一工具 ID 重读一次，独立写入一笔，随后读文件至第 20 次请求。第 21 次在本地被 MODEL_CALL_LIMIT 拒绝，保存 20 个 ModelCall，执行 FAILED。另测同批后继阻断、旧缓存、人工部分裁定、冲突、重开、未停通知和目录占用。

The new App → Scheduler → Task tests exercise ordinary tools and approval resumption. The PG case observed four distinct pre-ready failures with zero starts. The first preserved PROCESS_NOT_READY alongside PIPE_CLEANUP_FAILED. One tool ID was reread, one file was written and reads continued through call 20. MODEL_CALL_LIMIT refused call 21 locally with 20 stored ModelCalls and a FAILED execution. Other cases cover blocked batch successors, stale cache, partial manual resolution, conflicting commits, reopening, stop notices and directory occupancy.

首轮误将临时工作区放在受保护的 .local，两个指导、一个调度、一个文件核验、一个授权用例失败。只迁移临时目录，保留生产隔离。各组重叠，不相加。 / The initial test workspace was inside protected .local. Two guidance tests and one each for dispatch, file verification and authorization failed. Only the test temporary directory moved. Production isolation was unchanged. Runs overlap.

| 组 / Run | 通过 / Passed | 私有日志 / Log SHA-256 |
| --- | --- | --- |
| 初测 / Initial regressions | 84/89 | `8c2bb7796356cd04614b69ff9364d1fe1ff89f7fd2f3e1b61ba27353f734e2bd` |
| 受影响组复验 / Affected groups | 49/49 | `d1a0902e75f98e4d6af9d83a20359ff43fa2f85a0dffcc843b69bc5fd61174fb` |
| 新增 / New | 2/2 | `ae4249da43d749d95148f10c4f5f3bf61af48a08413e08e8c3a1ad6e052c985e` |
| 追加审批和故障 / Approval and faults | 9/9 | `a0d813dc191778aa325b4fcedc032410798b8473aacc2dc161d6439571d08422` |
| 追加运行中回收及首错 / Live recovery and first errors | 14/14 | `889aa9e12a44dbd017840c9742bedcb68a33f2d179d21885689556203e7e37b0` |
| 初版串行回归 / Initial serial regression | 171/171 | `429fadf7e37b93f4b6487aae8d22e643819da85bbbb2fdf16e30ab080db914f3` |
| 复核复现 / Review reproductions | 0/3 | `3f761faeb6fc60695fffa0550169ef432f2a7d4f19d315c6abcefb64e2888b3a` |
| 仍有 READY 被遮蔽 / READY still masked | 2/3 | `24e67c7b744ac58007cdb211c1561c35674c3cd11b96c631976383eb4c5a2696` |
| 修订定向复验 / Revised targeted rerun | 3/3 | `33abb16ee19b1e843ed6cacd2058e72dea37386cbdc98bd88d48068e022bb75b` |
| **修订串行回归 / Revised serial regression** | **174/174** | `ad7d18bb8eb67e371e0be0afa335f087759a6e4e7b60fb1c5ec6930e3bf3ac34` |

零跳过，C8b 新增 17 例，既有 157 例（含 C8a 40 例）。 / Zero skips. The revised run includes 17 new C8b cases and 157 existing cases including 40 C8a cases.

两次串行回归均用 `node --import tsx --test --test-concurrency=1`，追加以下顺序展开的 19 个路径。以 `test_case/offline/` 为前缀，`.test.ts` 为后缀，通配按文件名排序。清单每行一个相对路径，末行含 LF。复核定向用例另加 `--test-name-pattern=Review`。 / Both serial runs used the same 19-file manifest under `test_case/offline/` with `.test.ts` appended. Expand the entries in order and sort wildcard matches by filename. Use one relative path per line including the final LF. Targeted review runs also applied the Review name filter.

- `issue125/{shell-launch,shell-parent}`, `issue16/{dispatch,verify-write}`, `issue17/{authorization,shell-process}`, `issue18/*`, `issue34/recovery`, `issue103/guidance`, `issue129/b/operations`, `issue146/recovery-handoff`, `runtime/{shell,process-lifecycle}`
- 清单 / manifest SHA-256 `e706ffb6dde0f4a94d0160c70b9ad35f5a018213233142b07194532b812067de`。初版运行时记录基线及差异摘要，提交后逐字核对。修订版从代码提交直接运行，证据文档单独提交。 / The initial run recorded the base and diff hash, verified against the committed bytes. The revised run used the code commit directly. Evidence is committed separately.

## 交接 / Handoff

- `npm run check`、改动文件 Prettier、`git diff --check` 通过。 / Type checking, formatting of changed files and whitespace checks passed.
- `npm run docs:check` 通过，839 份 Markdown、6,972 条链接、翻译同步。 / Documentation checks passed with 839 Markdown files, 6,972 links and current translations.
- 两次停机前均为零测试库、零其他连接，私有摘要 `eb8a3c8d86b3d6880e79478c40c9e19d8c921ceabf2c9d42bd2de3314b8fe00a`。两次正常停止，状态码 3，原 PID、socket 和检出相关 worker 均已消失。停机回执 SHA-256 `e09f20d6fb0e44c59aeb62cacc30b99a629b172a14f5beac33387be81c084673`。 / Both shutdowns had zero test databases and zero other clients. PG18 stopped cleanly each time with status 3 and no original process, socket or checkout workers remaining.
- **NOT_TESTED** · Linux 实机、真实模型、W07 历史域、跨仓隔离、正式工作负载和评分。仅 token、无完整身份的 UNCONFIRMED 仍阻断，不扩展人工权限。#125 驱动分支、整体模拟、现行文档与索引归 C8c。未推送、合并、部署或关闭 issue。 / No native Linux, live models, W07 historical domain, cross-repository isolation, formal workload or scoring. A token alone cannot clear an unconfirmed stop. No new operator authority. C8c owns driver branch checks, integration simulation, current documentation and the index. No push, merge, deployment or issue closure.
