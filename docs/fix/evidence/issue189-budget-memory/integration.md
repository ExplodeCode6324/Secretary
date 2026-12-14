# #189 I3 · 跨角色集成回归 / Cross-role integration

[中文计划](../../fix_20261214_issue189_budget_memory.md) · [English plan](../../fix_20261214_issue189_budget_memory.en.md) · [决定 / Decision](decision.md) · [R2](plan-review.md) · [A](a.md) · [B](b.md) · [#189](https://github.com/ExplodeCode6324/Secretary/issues/189) · [新增用例 / Tests](../../../../test_case/offline/issue189/integration/)

2026-12-14 HKT · `codex/issue189-budget-memory` → `main` · 起点 / Base `f2f1da3` · `src` tree `e8ec6ad4e707419f13da1913914e5d9894bb2349` · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · `package-lock.json` Git blob `84e2d30159561c91e03b3a309545e8392fe4e59a` · Node 22.22.0 · npm 10.9.4 · PostgreSQL 18.6

本包只改离线测试与本回执。只认新配置及可证明的活动调用身份，保留原始记录。旧变量与混用拒绝见 A。真实模型、完整 verify、#7 reader、#125 cold 和 CI 不在本回执内。

This package changes offline tests and this receipt. Only the new settings and verifiable active identities can proceed. A covers retired and mixed variables. Live models, full verification, the #7 reader, #125 cold and CI have separate owners.

## 接手项 / Earlier failures

| 文件组 / Group                           | 实际断言 / Checks                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B · #2 × 7                               | 历史末端或活动尾部前恰有一个经证明的记忆头。保留同文输入和未认证文本，核原始对象、版本、所有权与精确前缀。活动边界拆开工具组即拒绝。 / Exactly one attested header follows history or precedes the protected turn. Same-text inputs and unproven text survive. Assertions cover object identity, provenance, exact prefixes and rejection of a split active tool group.                                                           |
| B · #81 × 1, #123 × 1, #124 × 2          | 存根和记忆共存。无布局旧轮阻断且零派发。两种工具日志前崩溃用真实冻结和 checkpoint 分界重建活动投影，各恢复一次。 / The stub and memory coexist. Old unmarked work blocks before dispatch. Both tool-log interruptions replay once using frozen memory and the saved boundary.                                                                                                                                                     |
| A · #80, #145                            | 子进程在离线传输 IN_FLIGHT 退出，Host 按原活动 checkpoint、同一请求及键重试一次，历史仍为中断。保持 73728 窗，限定手工摘要和裁剪各提交一次。 / A fixture exits in flight. Host retries once using the same active checkpoint, request and key while retaining the interrupted attempt. The original 73728 window commits one manual summary and one crop.                                                                         |
| #125 projection, #144, #145, runtime, #2 | 外会话事件、工具交错和跨界组分别拒绝，合法活动尾部和空闲时未处理组完整保留。按模式或 ID 定位摘要，继续核重试、反馈与失败。已存回复保留未知 raw usage，交付层不泄漏。 / Foreign ownership and invalid tool boundaries block advancement. Valid protected turns and pending groups survive. Select summary jobs by mode or ID to check retry, feedback and failure independently of crops. Unknown raw usage stays in storage only. |

## M1 · 调用方与最终请求 / Callers and final requests

[withRoleEvidence](../../../../test_case/offline/issue189/integration/roles.ts) 驱动 App、Host、Settings、维护任务和 Scheduler。取 Pi 的最终 fetch body，在内存回 SSE。按 model.payload 顺序逐个深比较 CAS，按 Context 的 call_id 核预检、诊断请求、实发、用量和策略。概览深比较空输入，诊断查询不推进水位。外部复用可传 `{env, model}` 并读取 `{app, bodies, wire, overview, calls, pressure}`，无需外仓依赖。

The helper runs the actual callers with Pi's final fetch body and synthetic SSE. It pairs serialized payloads with CAS and joins preflight and diagnostics by call ID. The empty-input overview is checked separately and reads preserve the watermark. Another offline profile can pass its own environment and catalog model, then inspect raw bodies, usage and the served model. Pressure assertions apply to the M1 profile below.

| 角色 / Role | 实发次数 / Sends | 工具数 / Tools | 输出 / Output | 可用输入 / Usable | 空概览 / Empty | 推理 / Reasoning |
| ----------- | ---------------: | -------------: | ------------: | ----------------: | -------------: | ---------------- |
| Main        |                9 |             16 |          8192 |             82712 |          86808 | low              |
| Task        |                1 |              6 |          6144 |             84760 |          88856 | low              |
| Summary     |                9 |              0 |          8192 |             86808 |          86808 | low              |
| Extraction  |                8 |              0 |          4096 |             90904 |          90904 | low              |
| Alignment   |                1 |              0 |          4096 |             90904 |          90904 | off              |

`opencode-go/deepseek-v4.1-flash` 离线目录模型，测试 off 映射为 none。窗 100000，安全 5000，有工具预留 4096。Task 6144 只用于本项。摘要重试装箱为 16384 / 78616，对齐重试配置为 8192。实际重试发参另见 A。脚本各回 prompt 18500、cached 52、completion 40，其中推理 3，对齐 0。两次同轮工具续调绑定上一调用的可信基线，其余 Main 请求含重启后首次均保守重算。

The fixture explicitly maps off to none. The 100000 window reserves 5000 for safety and 4096 with tools. Task uses a distinct offline value. Summary packs for retry at 16384, leaving 78616. Alignment has an 8192 retry setting. A covers retry sends. All counts are scripted. Only the two same-loop tool continuations use a verified prior call as their usage baseline.

- 五轮 ENVIRONMENT 后，NORMAL 63125，FORCED 78095、78282、78283，三次裁剪。第一条原文的 ID 和标志词均退出末次 Main 请求。重开并追平 Log 索引，经 `memory_search` 核事件、正文 hash、片段与偏移，经 `memory_read` 核 Unicode 字符 3 至 43（不含），分别验证下一次 Pi 请求中的工具结果。随后才手工压缩、应用 Settings、触发对齐与 Task。
- Five synthetic turns yielded the pressure decisions above and three crops. The first input ID and marker both left the last Main payload. After reopen and index catch-up the next Pi request after each lookup contained the correct event snippet or exact code-point slice and hash. Manual compaction, Settings, alignment and Task followed these checks.

私有 trace3/4 通过加载器在 `requestBudget` 返回前记录调用栈、有效工具与预算，不改返回值。只列 100000 窗口。最终常规回归不加载探针。 / A private loader observed call stacks, tools and returned budgets in the 100000-window cases. The ordinary final run used no loader.

| 路径 / Sites (`src/pi_secretary/src/*.ts`)                                                     | 观察 / Observations                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main-loop` 769, 1028, 1070 · `main-tools` 1130 · `transport` 322                              | 召回准入、压力、完整图像、工具续调与发送均 8192 / 82712。图像单独准入 150 无工具，8192 / 86808。 / Recall gating, pressure, protected image, tool follow-up and send agree. Standalone image admission excludes tools.                                                                                                                   |
| `input-projection` 623, 653 · `context-projection` 597, 642, 669 · `context-assembly` 128, 129 | 退出必留与候选、裁剪搜索与前后均 8192 / 82712。仅消息携带一个工具时仍然预留。24814 超目标一个 token，显式 4096 对照可容纳，正确结果继续裁剪。 / Mandatory records, exit candidates and crop estimates agree. A transcript-only tool still reserves capacity. One extra token forces a further cut, while the explicit 4096 control fits. |
| `memory-maintenance` 152, 318, 351 · `settings` 544 · `diagnostics` 371                        | 维护与 Settings 保留上下文 8192 / 82712。额外私有样例输入 61000 个 x，自动处理及 `compact(false)` 重检仍 CAPACITY_BLOCKED，零调用。概览见上表。 / Maintenance and retained Settings context match. A separate private oversized input remained blocked through revalidation, with no call. Overview values appear above.                 |
| `transport` 322 · Task                                                                         | Scheduler 经 durableStream，6 个工具，6144 / 84760，与最终 body 和诊断一致。 / Scheduler through durableStream agrees with final wire and diagnostics.                                                                                                                                                                                   |

## 重启与升级 / Recovery

- Task 子进程在 PREPARED、RESPONSE_SAVED 和合成旧 PREPARED 退出。原键和请求字节不变，恢复后分别派发 1、0、0 次。旧任务返回 FAILED，旧调用原样保留。另建无策略的旧摘要、提取和对齐记录，重开后通过业务键或显式 resumeCallID 验证拒绝，零派发、水位不变。
- Task subprocesses leave prepared, saved and synthetic legacy calls. The three restarts send once, zero and zero times with identical recorded request bytes and keys. Legacy Task fails with its call untouched. Synthetic legacy maintenance records exercise durableStream directly after reopen, including explicit alignment resume, with no new send or write.
- 真实 pre-123 历史域保留旧头和旧预算。空闲升级只入队一次，重开后新 MODEL_REQUEST 对应冻结版本 2。活动轮及无活动轮但已领取输入均拒绝启动。Settings 摘要 checkpoint 处 SIGKILL，单改 Alignment 请求量为 701 即拒绝，恢复原运行配置后完成。
- An actual pre-123 domain retains its history, queues one idle upgrade and uses a frozen v2 header for the new request. Active loops and orphaned claims block upgrades. A Settings checkpoint survives SIGKILL. Changing only the alignment amount blocks recovery until the original configuration is restored.

## 运行记录 / Runs

隔离 HOME、TMPDIR、LC_ALL=C 和仅 Unix socket 的私有 PG，测试 DSN 仅传给本包进程。`node --import tsx --test --test-concurrency=1`，路径根 `test_case/offline`，下列组省略 `.test.ts`。各次独立计数。 / Isolated home, temporary directory and socket-only PostgreSQL. Runs below are counted separately. The initial run overlapped edits to #2, #80 and #81.

| 组 / Group                                                                                                                                                                                                                                                                                                     | 结果与首错 / Result and first failure                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| target1 · 计划 I 指定集，加 #80 review、#124 main-delta/recovery、#145 wp1-schedule、runtime memory/settings（32 文件，编辑中） / Planned I subset with those additions during edits                                                                                                                           | 196/205。#123 旧轮与升级、#124 两种冻结、#125 identity/replay、#145 手工维护、runtime 两项摘要。 / Old loop and upgrade, two frozen projections, two ownership and replay cases, manual maintenance and two summary cases.               |
| repair1 → repair2                                                                                                                                                                                                                                                                                              | 77/79 → 9/9。把已有合法调用误算为新增，且空闲未处理组已占用可选保留空间。按前后差核调用，分开测活动分界和空闲保留。 / Count sends relative to the valid seed. Test active boundaries independently from an oversized pending idle group. |
| expanded1 · issue2/{context-memory,host-safety}, issue144/{diagnostics,legacy-authority-recovery}, issue145/{merge-summary,merge-omission,wp4-maintenance,closeout-feedback}, issue103/guidance, issue147/{projection-chain,regression-settings}, runtime/{memory,memory-source,memory-extraction-integration} | 101/106。#144、#145 两项和 runtime/memory-source 错认裁剪为摘要，#2 原回复缺未知用量字段。repair3 30/30，memory-source 另入 trace3。 / Four jobs selected the crop as a summary, one stored response omitted the unknown usage field.    |
| recover1 / recover2 · Task、旧业务键、pre-123 与 Settings checkpoint                                                                                                                                                                                                                                           | 4/4 + 4/4。另有 M1 开发轮 roles1、trace1、trace2 各 1/1，trace3 4/4，trace4 1/1。 / Recovery and M1 development runs passed.                                                                                                             |
| final1 · 以下命令 / command below                                                                                                                                                                                                                                                                              | **137/137**，零跳过，22 个测试与 helper 源文件 SHA-256 前后一致。 / No skips. All 22 test and helper file hashes matched before and after.                                                                                               |

```sh
node --import tsx --test --test-concurrency=1 \
  test_case/offline/issue{2/projection,2/context-memory,80/review,81/input,123/request-stability,123/upgrade,124/recovery,125-projection/identity,125-projection/replay,144/diagnostics,145/closeout-feedback,145/wp1-schedule,145/wp4-maintenance,189/integration/roles,189/integration/recovery}.test.ts test_case/offline/runtime/{memory,memory-source,settings}.test.ts
```

首启 PG 因 locale 失败，指定 C 后成功。初次追踪同步钩子取不到源，换异步加载器。`npm run check` 首次 TS7022，显式标注诊断条目后通过。本包格式及差异检查通过。PG 结束时无其他客户端，只留 postgres 用户数据库，已停机并确认 socket 消失。

PostgreSQL started after fixing the locale. The first trace setup had no source in its synchronous hook. The asynchronous loader worked. An explicit diagnostic item type resolved the initial TS7022. Type, formatting and whitespace checks passed. No test databases or other clients remained before shutdown. The socket disappeared.

私有 TAP SHA-256 / Private TAP SHA-256

- target1 `30fced76d57af5e22ebfc2e97839073aa8a35af2f3e380aa884e2acc4b312eca`
- expanded1 `f6972f114fa0955a5934559abfa12f9ba0a2a82f952ff041846ef8d23df2c04a`
- final1 `7bdde055e8bd317f5a20b0b576e72df39c4541b8342f27e1d2da92e07844632c`
