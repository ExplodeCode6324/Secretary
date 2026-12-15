# #125 × benchmark #8 · P8 启动失败与操作收尾

2026-12-15 HKT · [English plan](fix_20261215_issue125_integration.en.md) · [本轮记录](#本轮记录) · [P7](fix_20261214_issue125_integration.md) · [#125](https://github.com/ExplodeCode6324/Secretary/issues/125) · [benchmark #8](https://github.com/ExplodeCode6324/secretary-benchmark/issues/8)

**送审方案，未实施。** Core `codex/benchmark8-p8-operations` 从 [#192](https://github.com/ExplodeCode6324/Secretary/pull/192) 合入的 `main@3306c2a0a30ec0a22c46a2353962d8a61b7fa8b3` 建树。配套仓 `codex/issue8-p8-isolation` 基于 `main@5ca723860017802483b57527144f6172caa5b7ca`，见其 `docs/fix/fix_20261215_issue8_formal{,.en}.md`。两仓均以 main 为目标。两棵基线树与 W07 执行头 Core `6bdadd114f67d3af1aee37414e048da6bf2cb7a1`、benchmark `d3f45a7a2b078fa4307cc7356d78d142e645e083` 分别相同。保留原执行身份。

## 证据和边界

以下数值来自合并后独立复验摘要。本轮仅核源码，未读取运行域。W07 第 18 动作 UNKNOWN，完成 17/34，四次 shell 在 Tx1098、1121、1279、1392 报 `PROCESS_NOT_READY`。Tx1400、1401、1402、1406 最后修订为进程 STOPPED、操作 DISPATCHED、效果 NOT_STARTED，缺回执及裁定。Tx1407 父执行 FAILED。Tx1611 与 H2 #1011、#1017 仍对应四个未决 ID。Tx1141 的一笔文件写入和 124 次 HTTP 200 均不能证明 shell 的效果。包装器提前退出的原因和每次指令交付情况未知。W01–07 原判封停，W07 仍为 INCOMPLETE、不可续、隔离不安全，修订 P 未发。无选窗，正式执行和评分每臂各 0/108，可判各 0/405。

源码相对 [src/pi_secretary/src](../../src/pi_secretary/src/)，行号按基线。

1. [executor-tools.ts](../../src/pi_secretary/src/executor-tools.ts) 270–313 按执行和 tool call 建 bash 意图。审批恢复另走 `execution-runner.ts` 233–262。[effects.ts](../../src/pi_secretary/src/effects.ts) 74–131 在资源和沙箱检查后调用 `auth.dispatch`。[authorization.ts](../../src/pi_secretary/src/authorization.ts) 774–881 同事务消费实际授权并登记派发，结果另以 receipt 和 `operation.result` 落盘。派发时尚未向包装器交付命令。
2. [process-control.ts](../../src/pi_secretary/src/process-control.ts) 71–195 先记 STARTING。fd 4 就绪后记 RUNNING 才返回启动句柄，`effects.ts` 150–186 才可能经 fd 3 发启动帧。[process-runner.py](../../src/pi_secretary/src/process-runner.py) 163–187、225–286 就绪前读取进程和主机身份，收到有效启动帧后才进入命令创建。现就绪前关闭丢掉包装器退出码，异常只清沙箱并上抛，未进入正常 `auth.finish`。13–65 行的进程检查把 STARTING 当作 STOPPED，`persistStop` 只改进程。不能据此推断外效。
3. [execution-runner.ts](../../src/pi_secretary/src/execution-runner.ts) 155–193 的外层异常已有保守处理，但 Pi 能将工具错误作为消息保留，执行末尾 552–579 主要检查进程。提交工具 133–141 已拦未决操作。[execution-recovery.ts](../../src/pi_secretary/src/execution-recovery.ts) 42–77、180–222、268–345 只将 RESULT_UNKNOWN 列入未知 ID，[scopes.ts](../../src/pi_secretary/src/scopes.ts) 55–65 有进程时只看进程状态。启动时 `app.ts` 75–77 先走 `authorization.ts` 971–990 的 DISPATCHED 丢失保护，再恢复调度。不能依赖重启弥补本次进程内的漏记。

## C8a · 现场判据与回执

交付 `process-control.ts` 和 `effects.ts` 的局部修复及同包测试。仅在区分包装器身份读取失败等阶段确有必要时改 `process-runner.py` 的结构化诊断。保持原 fd、沙箱、身份先落盘、单次启动、取消、指导取代与授权协议。按当前 [Operation-05 至 11](../../src/state_machine/catalog.json) 和对象存储实现，不增公共状态或迁移。逐笔核当前 DISPATCHED、owner epoch、任务、执行、attempt、意图、动作和参数摘要、修订及本次启动 token。令启动门只能从就绪成功单向打开一次，写帧调用**前**即标记已尝试，拒绝后的门永久关闭，超时、迟到 ready、重复或冲突帧不得再改状态或开门。

| 现场证据 | 允许结果与验收 |
| --- | --- |
| 能证实未创建子进程，或同一次启动由唯一写端证明从未尝试写启动帧、门已封闭且包装器退出和受控组停止已核实 | 仅此现场及既有可信 `not_started` 协议可报未启动。保留首错并走一次 `auth.finish(..., "NOT_APPLIED")`，得到 FAILED、NOT_APPLIED、有回执、进程已确认停止。失败工具仍报错。停止和结果分笔持久化时，任一中断按缺证处理。 |
| 启动帧可能已写，含部分写、管道断开、结果帧损坏或缺失，或门、身份、停止证据冲突 | 写返回值、进程退出码、错误字符串、超时、空输出以及发现目标未变均不能证明未启动。仅同一受控包装器完整且无冲突的明确未启动结果可沿用既有未启动路径。其余保留未知和人工核验，进程停机不明记 UNCONFIRMED，禁止重发。 |
| 命令可能已经生效，结果未持久化，或落盘时失去 owner、修订冲突、进程崩溃 | 有效的原生正常结果保持现行语义。缺证时维持 RESULT_UNKNOWN/UNKNOWN 保护。存储不可用则保留最后耐久状态与首错，停止推进，启动恢复仍按已有丢失路径处理。不得重试写入、补签结果或从历史 STARTING 推导未启动。 |

新失败回执使用有版本的私有对象，绑定上述身份、派发与进程修订、阶段、门是否曾尝试发送、停止依据、`not_started`、原始错误类别、包装器退出码与信号（缺项为 null）。命令结果码与包装器退出码分列。只有可证事实可填，错误分类限固定枚举，无法归因保留未知。另存后续清理错误，禁止输出原始环境、路径、参数、stderr、token 或身份原值到共享材料。对账以 Store 修订和事件为准。结果只由本次派发者提交一次，迟到回调不得调用允许处理旧未知的通用 `finish` 覆盖未知或人工裁定。保留 `authorization.ts` 884–914、1016–1023 的人工和重试边界。共享启动器的 `program.run`（`effects.ts` 418 起）不扩展新业务语义。

**验收。** 用独立进程和无害标记文件对照真实包装器与受控注入，覆盖同步及异步 spawn 失败、就绪前退出、超时后迟到、身份或 token 不符、启动前取消、指导取代、发送中断、明确拒启、执行后丢结果、退出与清理双错、提交前后崩溃及重启。核每个 ID、事件顺序、回执摘要、实际启动次数和标记次数。无证时保持阻断，未启动为零次，正常仅一次。无生产故障开关。保留 #18 的身份前崩溃和 #34 的既有恢复回归，历史 STARTING 的进程投影不得作为新回执依据。新失败若无停机证明，应在现场明确记录 UNCONFIRMED。不得凭猜测向进程组发信号。

## C8b · 父执行与工具一致性

C8a 验收后另会话串行处理 `execution-runner.ts`、`execution-recovery.ts`、`executor-tools.ts`，必要时在 `scopes.ts` 旁共用只读判据。进程停止与操作收尾分别核验。在执行完成、取消、审批恢复、周期及启动收尾时，任何本执行仍在 DISPATCHED 或 RESULT_UNKNOWN 的受控操作均阻断终结和自动再派。保留正常在途、既有未知 ID 和通知语义，不能扫描改判全部操作。已知失败重读须返回同一操作与错误，检查工具缓存路径 294–298，避免有回执即显示成功。保留 `task-evidence.ts` 404–469 对失败证据的拒绝，保留既有人工 resolve、文件 verify-write、跨执行占用与授权规则。不自动消解 UNKNOWN，不重开历史终态。

**验收。** 从 App → Scheduler → Task 的正常工具与审批恢复两路验证。四个独立失败意图分别对账，混入一笔正常写入、重复工具读回、仍未决的单项、进程未停及人工部分裁定。检查执行终态、未知 ID、结果、通知和再次打开后的一致性。逐笔故障不能被后续成功遮蔽。实测脚本第 20 次与第 21 次本地拒绝边界（`transport.ts` 296），首错与后续清理错都保留。禁止调整调用上限、改变提交判据或借用父失败收口子操作。

## C8c → I8 · 验证与交接

- 每包独立会话，调度逐包验收。C8a → C8b → C8c 共享进程合同和同一候选，串行。benchmark B8a 可与 C8a 并行。B8b 在 B8a 和 C8a 回执约定就绪后用夹具验证，可与 C8b 并行。独立 PG、进程故障实验、控制器和跨仓 I8 串行独占。C8c 更新 `test_case/online/issue125/plan.ts` 336 与 `integration.test.ts` 的分支断言，仅认本轮准确候选。同步 [invariants](../invariants.md) 7–8 和 [英文](../en/invariants.md) 等受影响现行文档、索引和双语回执。
- 这是程序正确性修复。无凭据、非部署、独立 PG18 和临时工作区，`npm run check`、`npm run docs:check`，`node --import tsx --test --test-concurrency=1` 展开 `test_case/offline/` 下新增用例及 `issue16/{dispatch,verify-write}`、`issue17/{authorization,shell-process}`、`issue18/*.test.ts`、`issue34/recovery`、`issue103/guidance`、`issue129/b/operations`、`issue146/recovery-handoff`、`runtime/{shell,process-lifecycle}` 对应测试，以及 #125 驱动分支用例。Linux 与 macOS 分列，缺项记 NOT_TESTED。记录命令、版本、清单、分母、首错、复测、停域和缺口。
- C8c 在干净准确 S 核递归 Pi、依赖和七档，按 [P4 入口](evidence/issue125-integration/p4-core.md) 用 `test_case/online/issue125/run.ts` 作 matrix 和新标签 `simulate … cold 128000`，双禁 report 复核 closed、配置、报告摘要、重启与停域。仅 FIXTURE_ONLY。I8 在配套仓独占更新 v3 锁和同头实测断言。禁网双禁只读的历史副本回放归 I8，不触及原件。任何执行头变化重新冻结并复验相关路径。不得借用 P7 准入。
- 不改记忆、摘要、预算、隔离策略、人工权限、部署或 CI 超时，不做重构或性能调优。新的真实 W、业务规则与实测另由 Master 决定。无自动后继。需改变规则、扩大权限或迁移时停止对应包并报 Master。

## 本轮记录

计划待本机 Claude Code 独立复核，按 Master 授权进入实施。后续在 `evidence/issue125-integration/` 追加双语复核处置和构建证据并互链。保全首错、私有原件和各次摘要，仅发布脱敏回执。调度整体验收后按两仓准确 HEAD 送独立实施复核。现行 Verify 的 Core Linux、macOS、PR CI、Master 终审与合并授权、合入后 CI、关闭 issue 分列。发现误收口、重复效果、证据损坏或身份漂移即撤销候选资格，停隔离设施并保留域。回滚只撤本轮代码及锁改动，成对恢复上一已验版本，保留未知和人工处置，不改数据、不重派。
