# #125 × benchmark #8 · P8 启动失败与操作收尾

2026-12-15 HKT · [English plan](fix_20261215_issue125_integration.en.md) · [本轮记录](#本轮记录) · [P7](fix_20261214_issue125_integration.md) · [#125](https://github.com/ExplodeCode6324/Secretary/issues/125) · [benchmark #8](https://github.com/ExplodeCode6324/secretary-benchmark/issues/8)

**R2 计划回审 PASS_PENDING_CI，C8a–C8c 已在本地实施。** Core `codex/benchmark8-p8-operations` 从 [#192](https://github.com/ExplodeCode6324/Secretary/pull/192) 合入的 `main@3306c2a0a30ec0a22c46a2353962d8a61b7fa8b3` 建树。配套仓 `codex/issue8-p8-isolation` 基于 `main@5ca723860017802483b57527144f6172caa5b7ca`，见其 `docs/fix/fix_20261215_issue8_formal{,.en}.md`。两仓均以 main 为目标。两棵基线树与 W07 执行头 Core `6bdadd114f67d3af1aee37414e048da6bf2cb7a1`、benchmark `d3f45a7a2b078fa4307cc7356d78d142e645e083` 分别相同。保留原执行身份。

## 证据和边界

以下数值来自合并后独立复验摘要。本轮仅核源码，未读取运行域。W07 第 18 动作 UNKNOWN，完成 17/34，四次 shell 在 Tx1098、1121、1279、1392 报 `PROCESS_NOT_READY`。Tx1400、1401、1402、1406 最后修订为进程 STOPPED、操作 DISPATCHED、效果 NOT_STARTED，缺回执及裁定。Tx1407 父执行 FAILED。Tx1611 与 H2 #1011、#1017 仍对应四个未决 ID。Tx1141 的一笔文件写入和 124 次 HTTP 200 均不能证明 shell 的效果。包装器提前退出的原因和每次指令交付情况未知。W01–07 原判封停，W07 仍为 INCOMPLETE、不可续、隔离不安全，修订 P 未发。无选窗，正式执行和评分每臂各 0/108，可判各 0/405。

源码相对 [src/pi_secretary/src](../../src/pi_secretary/src/)，行号按基线。

1. [executor-tools.ts](../../src/pi_secretary/src/executor-tools.ts) 270–313 按执行和 tool call 建 bash 意图。审批恢复另走 `execution-runner.ts` 233–262。[effects.ts](../../src/pi_secretary/src/effects.ts) 74–131 在资源和沙箱检查后调用 `auth.dispatch`。[authorization.ts](../../src/pi_secretary/src/authorization.ts) 774–881 同事务消费实际授权并登记派发，结果另以 receipt 和 `operation.result` 落盘。派发时尚未向包装器交付命令。
2. [process-control.ts](../../src/pi_secretary/src/process-control.ts) 71–195 先记 STARTING。fd 4 就绪后记 RUNNING 才返回启动句柄，`effects.ts` 150–186 才可能经 fd 3 发启动帧。[process-runner.py](../../src/pi_secretary/src/process-runner.py) 163–187、225–286 就绪前读取进程和主机身份，收到有效启动帧后才进入命令创建。现就绪前关闭丢掉包装器退出码，异常只清沙箱并上抛，未进入正常 `auth.finish`。`process-control.ts` 13–65 行的进程检查把 STARTING 当作 STOPPED，`persistStop` 只改进程。不能据此推断外效。
3. [execution-runner.ts](../../src/pi_secretary/src/execution-runner.ts) 155–193 的外层异常已有保守处理，但 Pi 能将工具错误作为消息保留，执行末尾 552–579 主要检查进程。提交工具 133–141 已拦未决操作。[execution-recovery.ts](../../src/pi_secretary/src/execution-recovery.ts) 42–77、180–222、268–345 只将 RESULT_UNKNOWN 列入未知 ID，[scopes.ts](../../src/pi_secretary/src/scopes.ts) 55–65 有进程时只看进程状态。启动时 `app.ts` 75–77 先走 `authorization.ts` 971–990 的 DISPATCHED 丢失保护，再恢复调度。不能依赖重启弥补本次进程内的漏记。

## C8a · 现场判据与回执

交付 `process-control.ts`、`effects.ts` 和 `authorization.ts` 的局部修复及同包测试。仅在区分包装器身份读取失败等阶段确有必要时改 `process-runner.py` 的结构化诊断。保持原 fd、沙箱、身份先落盘、单次启动、取消、指导取代与授权协议。按当前 [Operation-05 至 11](../../src/state_machine/catalog.json) 和对象存储实现，不增公共状态或迁移。逐笔核当前 DISPATCHED、owner epoch、任务、执行、attempt、意图、动作和参数摘要、修订及本次启动 token。令启动门只能从就绪成功单向打开一次，写帧调用**前**即标记已尝试，拒绝后的门永久关闭，超时、迟到 ready、重复或冲突帧不得再改状态或开门。

**效果和停机分别判定。** `process-control.ts` 67–70 的 STOP 不携带启动命令。仅 193 行的 start 能写命令，调用方仅在 launchProcess 成功返回后持有它。对本次现场须证明命令写端唯一、从未尝试写启动帧、门已永久封闭、无相反证据。门与尝试标记限本次进程内，结论随私有回执落盘。[Operation.process 模式](../../src/contracts/contracts.schema.json) 4149–4186 禁止附加字段，沿用已有 token 和状态等字段。重启后不能从缺失的内存标记推断未交付。

| 本次派发的现场证据 | 操作结果 | 进程与后续 |
| --- | --- | --- |
| 可证 spawn 未创建子进程，门未打开 | FAILED/NOT_APPLIED，保留首错和未启动依据 | STOPPED，注明未创建组。不能仅凭异步 error 推断无子进程。 |
| 就绪前观察到本次包装器退出，缺 ready 身份，但上述写端证明完整 | FAILED/NOT_APPLIED，记录未尝试启动和包装器退出。工具仍返回错误。 | 默认 UNCONFIRMED。仅下述独立组消失证明成立才记 STOPPED。缺证时父执行和隔离仍阻断。 |
| 超时且未确认退出，启动帧可能已写（含部分写、管道断开），或上述证明及原生结果不完整或矛盾 | RESULT_UNKNOWN/UNKNOWN，保留人工核验。唯一例外为同一受控包装器完整无冲突的既有明确 `not_started` 回执，仍按 FAILED/NOT_APPLIED。 | 独立核停，核不清记 UNCONFIRMED。写返回值、退出码、超时、空输出或目标未变均不足以证明未启动。 |
| 可能已生效而缺少耐久结果，或提交时崩溃、失主或修订冲突 | 存储可用的当前派发者收于 RESULT_UNKNOWN/UNKNOWN。无法安全提交时保留最后耐久状态、首错以及已有启动丢失保护。 | 停止推进。不重试写入、不补签、不覆盖已有结果。已核实的正常原生结果保持原语义。 |

**独立停机证据。** 已知完整身份沿用 `process-runner.py` 190–209 的组探测。无 ready 身份时，仅可在同一宿主的本次 detached 启动中，核实直接从成功 spawn 持有的子进程 PID 大于 1，平台保证其为新组组长，确认该子进程已退出，再限时对该组做零信号存在性探测。只有明确组不存在（ESRCH）才可确认停止。保留当次探测来源和结果，不根据历史 PID 寻址。无可靠组号、平台不支持、组仍存在、权限不足、超时、身份冲突或探测异常均保持 UNCONFIRMED。绝不向身份不明的组发送终止信号。包装器退出、管道关闭及 STARTING 的旧投影均不证明组已停。

**受保护的结果提交。** 在 `authorization.ts` 862–883 局部复用现有结果组装、对象存储和事件逻辑，给现场 shell 新增受限收尾入口。通用 finish 仍可处理非 RFC 的 RESULT_UNKNOWN，故现场不走无条件入口。以 dispatch 返回的本次身份和后续合法启动修订为基准，在最后一次异步操作之后同步复核当前记录仍为本次 DISPATCHED、当前 owner、execution/attempt、意图、参数、token 和预期修订一致。用该修订一次提交进程状态、效果、回执引用与唯一 operation.result。核验到 [Store.commit](../../src/pi_secretary/src/store.ts) 564–644 之间无异步空隙，依赖同一 owner 与 revision 条件，不先单独提交停止。争用者只读已提交的胜者，旧回调或身份冲突不得改写、重试或绕过保护。除存储或所有权丢失等无法提交的情形，当前派发者在进程内对每次启动失败必须收于 FAILED/NOT_APPLIED 或 RESULT_UNKNOWN/UNKNOWN，不得遗留 DISPATCHED。持久化异常在恢复前持续阻断。

新失败回执使用有版本的私有对象，绑定上述身份、派发与进程修订、阶段、门是否曾尝试发送、停止依据、`not_started`、原始错误类别、包装器退出码与信号（缺项为 null）。命令结果码与包装器退出码分列。只有可证事实可填，错误分类限固定枚举，无法归因保留未知。另存后续清理错误，禁止输出原始环境、路径、参数、stderr、token 或身份原值到共享材料。对账以 Store 修订和事件为准。结果只由本次派发者提交一次，迟到回调不得调用允许处理旧未知的通用 `finish` 覆盖未知或人工裁定。保留 `authorization.ts` 884–914、1016–1023 的人工和重试边界。共享启动器的 `program.run`（`effects.ts` 418 起）不扩展新业务语义。

**独立竞态验收。** 先触发超时或关闭，再交付迟到 ready、重复 ready 和结果。断言零次迟到 RUNNING 修订、零启动、无第二份结果。并发通知、裁定和修订竞争中，只允许匹配本次身份的提交成功一次，已有 UNKNOWN 和人工裁定保持原字节。无 ready 身份的就绪前退出分别覆盖能证组消失、无可信 PID、仍有成员和 EPERM，核验上表两列。

**验收。** 用独立进程和无害标记文件对照真实包装器与受控注入，覆盖同步及异步 spawn 失败、就绪前退出、超时后迟到、身份或 token 不符、启动前取消、指导取代、发送中断、明确拒启、执行后丢结果、退出与清理双错、提交前后崩溃及重启。核每个 ID、事件顺序、回执摘要、实际启动次数和标记次数。无证时保持阻断，未启动为零次，正常仅一次。无生产故障开关。保留 #18 的身份前崩溃和 #34 的既有恢复回归，历史 STARTING 的进程投影不得作为新回执依据。新失败若无停机证明，应在现场明确记录 UNCONFIRMED。不得凭猜测向进程组发信号。

## C8b · 父执行与工具一致性

C8a 验收后另会话串行处理 `execution-runner.ts`、`execution-recovery.ts`、`executor-tools.ts`，必要时在 `scopes.ts` 旁共用只读判据。进程停止与操作收尾分别核验。即使操作 FAILED/NOT_APPLIED，只要进程 UNCONFIRMED，父执行仍保持 RESULT_UNKNOWN、占用与停机通知，禁止自动再派，不能将该已知效果伪列为未知操作。在执行完成、取消、审批恢复、周期及启动收尾时，任何本执行仍在 DISPATCHED 或 RESULT_UNKNOWN 的受控操作均阻断终结和自动再派。保留正常在途、既有未知 ID 和通知语义，不能扫描改判全部操作。已知失败重读须返回同一操作与错误，检查工具缓存路径 294–298，避免有回执即显示成功。保留 `task-evidence.ts` 404–469 对失败证据的拒绝，保留既有人工 resolve、文件 verify-write、跨执行占用与授权规则。不自动消解 UNKNOWN，不重开历史终态。

**验收。** 从 App → Scheduler → Task 的正常工具与审批恢复两路验证。四个独立失败意图分别对账，混入一笔正常写入、重复工具读回、仍未决的单项、进程未停及人工部分裁定。检查执行终态、未知 ID、结果、通知和再次打开后的一致性。逐笔故障不能被后续成功遮蔽。实测脚本第 20 次与第 21 次本地拒绝边界（`transport.ts` 296），首错与后续清理错都保留。禁止调整调用上限、改变提交判据或借用父失败收口子操作。

## C8c → I8 · 验证与交接

- 每包独立会话，调度逐包验收。C8a → C8b → C8c 共享进程合同和同一候选，串行。benchmark B8a 可与 C8a 并行。B8b 在 B8a 和 C8a 回执约定就绪后用夹具验证，可与 C8b 并行。独立 PG、进程故障实验、控制器和跨仓 I8 串行独占。C8c 更新 `test_case/online/issue125/plan.ts` 336 与 `integration.test.ts` 的分支断言，仅认本轮准确候选。同步 [invariants](../invariants.md) 7–8 和 [英文](../en/invariants.md) 等受影响现行文档、索引和双语回执。
- 这是程序正确性修复。无凭据、非部署、独立 PG18 和临时工作区，`npm run check`、`npm run docs:check`，`node --import tsx --test --test-concurrency=1` 展开 `test_case/offline/` 下新增用例及 `issue16/{dispatch,verify-write}`、`issue17/{authorization,shell-process}`、`issue18/*.test.ts`、`issue34/recovery`、`issue103/guidance`、`issue129/b/operations`、`issue146/recovery-handoff`、`runtime/{shell,process-lifecycle}` 对应测试，以及 #125 驱动分支用例。Linux 与 macOS 分列，缺项记 NOT_TESTED。记录命令、版本、清单、分母、首错、复测、停域和缺口。
- C8c 在干净准确 S 核递归 Pi、依赖和七档，按 [P4 入口](evidence/issue125-integration/p4-core.md) 用 `test_case/online/issue125/run.ts` 作 matrix 和新标签 `simulate … cold 128000`，双禁 report 复核 closed、配置、报告摘要、重启与停域。仅 FIXTURE_ONLY。I8 在配套仓独占更新 v3 锁和同头实测断言。禁网双禁只读的历史副本回放归 I8，不触及原件。任何执行头变化重新冻结并复验相关路径。不得借用 P7 准入。
- 不改记忆、摘要、预算、Core 隔离策略、人工权限、部署或 CI 超时，不做重构或性能调优。配套仓 B8b 默认仅只读核验文件写入，APPLIED 文件仍阻断。第 4 项首次创建的隔离准入必须另获 Master 明确批准，未批准不实施。新的真实 W、业务规则与实测另由 Master 决定。无自动后继。需改变规则、扩大权限或迁移时停止对应包并报 Master。

## 本轮记录

[C8a 实施与验证](evidence/issue125-integration/p8-c8a.md) · [C8b 实施与验证](evidence/issue125-integration/p8-c8b.md) · [C8c 验证与交接](evidence/issue125-integration/p8-c8c.md) · I8 及独立实施复核另计。

**R1 · CHANGES_REQUIRED。** 本机 Claude Code 复核 Core `9e9ff8f2e88bdbc674e66b019da3995b32e56410` 和 benchmark `634b3e40445692004682de3df72b2ca6381fe492` 的双语方案、所附差异与片段，私有原文 SHA-256 `c0d6967570d5c5001711ff0696ff52d2dbd249b92c3f07353893235390c76c1c`。未看完整包装器、状态表、Store 提交冲突语义及资格与恢复源码，未运行测试。

**R2 · PASS_PENDING_CI，仅计划回审。** 本机 Claude Code 核对 Core `36e40d8a4a566588e1ba12830fb6407d3e28f5c3` 与 benchmark `b5a3f43488b802d1b6c34b88328740222fcd9e6f` 相对 R1 的修订。私有回执原文 SHA-256 `8c3d340d99357c39c54ec28168e33cc3c8f0b680bfded4c829258119c6f409d2`。仅查阅所附双语计划、差异和源码片段，核对命令写端、状态枚举与模式、同步提交条件、决策门和分包依赖。未见 `catalog.json`、`opportunity.ts`、`recovery.ts` 全文及 `inspectProcess`、`persistStop` 实现。未运行测试或读取运行域。

R1 三项阻塞已在计划层解决，未发现新增阻塞。

1. 准备就绪前包装器退出，经唯一写端证明未尝试交付才可认定 FAILED/NOT_APPLIED。无 ready 身份时组停默认 UNCONFIRMED，已创建的本次 detached 组只有独立探测明确不存在（ESRCH）才可记 STOPPED。
2. 受保护收尾纳入 `authorization.ts`。最后一次异步后同步核验预期修订并整笔提交。不得先单独提交停止，正常存储下不得遗留 DISPATCHED。
3. B8b 第 4 项单独等候 Master 决定。尚未获准，默认只读核对，APPLIED 文件继续阻断，不实现放行分支或开关。Tx1141 及 W01–07 原判不变，不重派、不开新真实 W、无自动后继。

**采纳的非阻塞实施建议。** 缺 ready 身份时，pid/pgid 仅记私有回执，禁止向 `Operation.process` 填入不完整身份。以可证未创建子进程的同步 spawn 失败，或无 child.pid 且有明确创建失败证据（如 ENOENT）等可核情形固定测试，单有 error 或无 PID 均不够。以包装器 exit 为退出观察，管道尚未 close 不得误记启动超时。两者均不能单独证明组停。

**R2 时待验证项目（后续证据见上方各包）。** 迟到或重复 ready 无新增 RUNNING 或重复结果，ESRCH、EPERM、组仍存活和无可信 PID，同修订争用与提交前后崩溃，C8b 父执行阻断、B8a 逐项变异、未批准时 B8b 的 EFFECTS 阻断、Linux 与 macOS 分列结果及 I8 历史只读回放。实施独立复核与 CI 尚未进行。

按 Master 授权进入实施。后续在 `evidence/issue125-integration/` 追加双语复核处置和构建证据并互链。保全首错、私有原件和各次摘要，仅发布脱敏回执。调度整体验收后按两仓准确 HEAD 送独立实施复核。现行 Verify 的 Core Linux、macOS、PR CI、Master 终审与合并授权、合入后 CI、关闭 issue 分列。发现误收口、重复效果、证据损坏或身份漂移即撤销候选资格，停隔离设施并保留域。回滚只撤本轮代码及锁改动，成对恢复上一已验版本，保留未知和人工处置，不改数据、不重派。
