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
