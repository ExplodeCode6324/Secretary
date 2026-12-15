# #125 × benchmark #8 · P8 C8c 候选验证 / Candidate verification

2026-12-15 HKT · `codex/benchmark8-p8-operations` → `main` · [计划](../../fix_20261215_issue125_integration.md) · [Plan](../../fix_20261215_issue125_integration.en.md) · [C8a](p8-c8a.md) · [C8b](p8-c8b.md)

**FIXTURE_ONLY** · 基线 / base `b3aa090487e580b37ce797020b56cd644ec04160` · 用例与驱动 / tests and driver `b71a21e8f9a08de257bac0ba402aa3a8c2a44f6d` · `git diff --binary` SHA-256 `587185a992ceeece5e5d6e3d5edf71b27f8cd7abf1ea0afa34c2d2fba9c3db4a`。

## 复核处置 / Review dispositions

本机 Claude Code 对 C8b 跟进提交 `5c212770bf28c8ea4af2b0b1cc11dcdd98b11e4b` 相对 `279b3b84b278239c43609f920b0fba3aea220a45` 的差异和摘录给出 **PASS_PENDING_CI**。仅静态复核，未运行测试或查阅运行域。私有回执 SHA-256 `ddd8d723014fb7ca636e2903a200893863287cff8cf641f4802e545160599789`。指导回放、保持态去重、READY 守卫、后台错误处置和冗余条件的五项修订均获核对。C8c 增补以下验证，未再改生产代码。

Local Claude Code reviewed the C8b follow-up diff and excerpts only. The five revisions concerning guidance replay, stable holds, READY gating, worker rejections and a redundant check passed static review. No tests or run domains were inspected. C8c adds the following checks without further product changes.

- [启动用例](../../../../test_case/offline/issue125/shell-launch.test.ts)向真实包装器写四字节后报错，两组都保留 PROCESS_WRITE_FAILED、一次尝试、零标记和停机证明。丢弃 fd 4 结果时保留 RESULT_UNKNOWN/UNKNOWN。保留原通道时，收到完整 not_started 且包装器正常退出，才记 FAILED/NOT_APPLIED。 / Two four-byte partial writes retain the write error, one attempt, zero markers and confirmed shutdown. Discarding the reply keeps the effect unknown. With fd 4 intact, only the complete native refusal and clean wrapper exit establish non-application.
- 通过严格审批走 `program.run`。发送完整帧后写端返回 false，正常结果仍生效一次。半帧获拒维持取消，丢失结果和执行中 STOP 保留未知。各有唯一派发与结果，不产生 shell 私有引用。 / Strict approval exercises the registered program adapter. A false write return after a delivered frame permits one verified success. The partial-frame refusal retains cancellation semantics. Lost results and a running STOP retain uncertainty. Each has one dispatch, one result and no shell launch reference.
- [父级用例](../../../../test_case/offline/issue125/shell-parent.test.ts)在 RUNNING 且有 DISPATCHED shell 时重入，执行、操作和 journal 序号不变。审批恢复的 DISPATCHING 也不被重入改写。[独立进程](../../../../test_case/offline/issue125/shell-parent-crash.ts)在已阻断 READY 进入 DISPATCHING 的提交后立即 SIGKILL。两次重开仍为 RESULT_UNKNOWN，原 attempt、Dispatch、操作、回执、两次模型调用、一份反馈与一份通知均保持，无新增未知 ID。 / Reentry leaves the active Task, shell and journal sequence unchanged, including the parent revision during approval resumption. The worker kills itself immediately after the blocked READY transition commits. Two reopens retain the block, prior attempt, Dispatch, operation and receipt with two model calls, one unknown feedback and one stop notice. No new unknown IDs.
- [不变量](../../../invariants.md)、[架构](../../../architecture.md)和[运维](../../../operations.md)已同步。失败效果与进程停机独立判定，现场 shell 同事务结算。失主或修订冲突令原派发者失去安全提交条件时，可遗留最后耐久 DISPATCHED，父执行持续阻断，重启按派发丢失处理。只有 token 的 UNCONFIRMED 没有人工放行入口。 / See [invariants](../../../en/invariants.md), [architecture](../../../en/architecture.md) and [operations](../../../en/operations.md). Shell outcome and process status are assessed independently and committed together. Ownership loss or a revision conflict can prevent safe settlement and leave the durable dispatch intact. The parent blocks and startup handles lost dispatch. A token alone cannot release an unconfirmed process. No new operator authority.

## 定向验证 / Focused checks

macOS 15.8.2 arm64 · Node v22.22.0 · npm 10.9.4 · Python 3.9.6 · `npm run check`、Prettier、`git diff --check` 通过。以下各组使用 `node --import tsx --test --test-concurrency=1`，无凭据、无实发，均首次通过、零跳过。前两组为开发中定向验证，第三组在用例提交运行。 / Type, formatting and whitespace checks passed. All credential-free groups passed on the first attempt without skips. The first two were development runs and the third ran on the test commit.

| 组 / Group | 通过 / Passed | TAP SHA-256 |
| --- | --- | --- |
| shell-launch · `--test-name-pattern='partial\|program.run'` | 6/6 | `4f8f7119c932446e6004f380c7d818303c295b171827628c862fd604cad6d7b8` |
| shell-parent · `--test-name-pattern='Reentering\|SIGKILL\|legacy wait\|leaves live'` | 6/6 | `35f1da9622768933ace74e5e069017d9bfe400a07376e414be453db69ba8a52f` |
| [驱动 / Driver](../../../../test_case/online/issue125/) · `*.test.ts` | 33/33 | `f9691a3a17a7b1a79f0d633d37a862dcff5444d8087baefcd551dae2b4bba6f1` |

## 准确提交与交接 / Exact commit and handoff

[分支](../../../../test_case/online/issue125/plan.ts)与[断言](../../../../test_case/online/issue125/integration.test.ts)只认 P8。以本记录提交后的干净 HEAD 为 S，重核递归 Pi、两份锁文件、`npm run check`、`npm run docs:check`。使用上述串行命令及 Unix socket 独立 PG18，按 [C8b](p8-c8b.md) 19 份离线清单，另跑 `test_case/online/issue125/{integration,opportunity,run}.test.ts`。合并清单 22 行，相对路径逐行 LF，SHA-256 `828b8630908e08f68c2e93288840ac48fa1003a9b865124be39ac544eea842e7`。定向与整体验证有重叠。

The branch and test assertion require P8. Use the clean commit containing this record as S. Recheck recursive Pi, both lock files, types and documentation. Run the 19-file C8b list with private socket-only PostgreSQL 18, then the three driver files. The combined manifest has 22 LF-terminated paths. Focused runs overlap the full checks.

按 [P4](p4-core.md) 核本地 Pi 七档、`matrix`、全新 `simulate s125-p8-cold cold 128000`、同域重启、源库导出还原、停机及双禁 `report`。将准确提交、实际通过数、配置、关闭与双禁报告摘要、首错及停机证据绑定在私有交接记录中。封存后不改头。变更须重新冻结，禁止从 P7 继承准入。

Follow P4 for all seven locally intercepted Pi request tiers, matrix, a fresh cold simulation, same-domain restart, dump and restore, shutdown and reporting with both lanes disabled. The private handoff binds S to the observed counts, configuration, closure and report digests, first failures and shutdown. Keep the sealed commit fixed. Any new commit requires a fresh freeze. No P7 admission carries over.

**NOT_TESTED** · Linux 实机、真实模型、历史域、跨仓隔离、共同窗、正式执行和评分。W01–07 保留原判，W07 仍为 INCOMPLETE 且不可续。I8、准确提交独立实施复核、CI 和 Master 终审另计。 / Native Linux, live models, historical domains, cross-repository isolation, shared window, formal execution and scoring remain untested. W01–07 retain their verdicts. W07 remains incomplete and non-resumable. I8, independent review of S, CI and Master's decision are separate.

## 首次候选与复测 / First candidate and retest

首候选 `9868b8ce40a8e439a98ba5d7edd477d03909415d` 相对 `5c21277` 的差异和摘录经本机 Claude Code 静态复核 **PASS_PENDING_CI**，回执 SHA-256 `c37728bd3639a376b29fe110b02ef1cdc019c07cf1780553847ed01761cdaeff`。未执行测试，未直接核注入器完整定义、恢复和 executionEffects。类型、依赖、格式、文档和翻译检查通过。开发定向测试的 Python 3.9.6 与 C8b 及本次候选回归的 3.14.2 均符合[运行要求](../../../operations.md)。独立进程核实候选包装器使用 3.14.2。

Local Claude Code reviewed the first candidate diff and excerpts only. The full fault injector, recovery and executionEffects were outside that review. Types, dependencies, formatting, docs and translations passed. Both Python versions satisfy the [runtime requirements](../../../en/operations.md). A process check identified 3.14.2 for the candidate wrapper.

- 独立 PG18 初次未设区域，启动报 `postmaster became multithreaded during startup`，日志 SHA-256 `4b4e68ae709c58a6fdc63454f575582f2349b0643438af7d9bb9435058a48889`。验停后按驱动使用 `LC_ALL=C` 新建隔离域。 / The first PostgreSQL startup failed without a locale. Verified shutdown, then created a fresh domain with the driver's C locale.
- 离线 **179/181**，首错 #94 和 #95，TAP `e04346c9aaffc1516354b78d2c17dd47ca6db5e1d4e46d40480748e84381945d`。测试库与其他客户端均为零，PG 状态 3，原 PID、锁、socket 消失。独立复现 2/2，TAP `06f39f39d415b2927979a06d59486527934d93c75a55c16ac319a3d959892b3b`。整份回执搜索 private 只命中 macOS 规范临时路径的 cwd。两类原始错误均未泄漏。 / The first offline run failed two redaction assertions. No test database, other client, original PID, lock or socket remained. Two isolated reproductions traced the match solely to the legitimate canonical working directory. Neither injected error leaked.
- 新测试逐字校验 cwd，保留其余字段检查，用唯一标识检查整份回执、启动对象及模型材料。重入用例另核写入标记后中断保留未知和取消意图。仅在该测试进程已停、按标记实证通过原接口裁定 PARTIAL 后，父执行才收于 CANCELLED，未知 ID 清空。定向复测 `--test-name-pattern='Reentering|An exception after ready'` **3/3**，TAP `cb190da2e97e05ab58a05c380004f2b8bb5100b93eaf58701576475f8f93cb0e`。 / The revised test binds cwd exactly, retains the other field checks and searches the full receipt, launch object and model materials for a unique marker. Reentry with a marker written before cancellation retains uncertainty and cancellation intent. Only after confirmed shutdown and an explicit PARTIAL resolution of the fixture does the parent reach CANCELLED with no pending IDs.
- 原候选未进入冷读模拟。仅更改测试和本回执，重新冻结 S、整体验证并另行复核。 / The first candidate never entered cold simulation. Only the test and this receipt changed. Refreeze S, repeat all checks and review the new commit separately.
