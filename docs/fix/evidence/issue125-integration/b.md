# #125 B · 受控集成 / Controlled integration

[中文计划](../../fix_20261213_issue125_integration.md) · [English plan](../../fix_20261213_issue125_integration.en.md) · [用例 / Tests](../../../../test_case/offline/issue125/)

2026-12-13 HKT · Core `ecea5c2` + R2 plan `b76f7de` · `codex/issue125-integration` → `main`. 本包仅增加离线验证与回执。A/C 在同检出并行，需 D 用最终 S 再跑。/ B adds only offline tests and this receipt. A and C worked concurrently in this checkout. D must rerun against frozen S.

## 复现 / Reproduction

macOS arm64, Node 22.22.0, PG 18.6. 独占、只监听私有 Unix socket 的临时集群。将 `SECRETARY_TEST_DATABASE_URL` 指向专用测试管理库，`testPostgres` 每例建删一个随机库，案例另建临时 Core 目录。全程 fixture 传输，无敏捷数据、模型网络或付费请求。/ A disposable cluster listened only on its private Unix socket. Point the test URL at an isolated admin database. Each PG case creates and drops its own database and temporary Core directory. All model transport is scripted. No deployment access or provider calls.

```sh
npm run check
node --import tsx --test --test-concurrency=1 test_case/offline/issue125/{recovery,events,churn}.test.ts
node --import tsx --test --test-concurrency=1 \
  test_case/offline/issue146/{task-mode,world-isolation,world-admission,world-undo,recovery-handoff}.test.ts \
  test_case/offline/issue124/{conditions,main-delta,task-semantics,memory-state,candidate-race}.test.ts \
  test_case/offline/issue145/{wp1-schedule,wp4-product,wp4-maintenance,wp4-watermarks-pg,closeout-n4,merge-lifecycle,merge-waiting,merge-omission,closeout-t3u,closeout-to-scope}.test.ts \
  test_case/offline/issue129/b/{artifacts,operations}.test.ts \
  test_case/offline/issue127/b/execution.test.ts \
  test_case/offline/issue23/{wakeups,crash}.test.ts
```

## 新测 / New checks

API v1 使用 `serveCore`、`CoreClient`。关闭自动定时器，在指定边界单次调用 `App.pump`、`Scheduler.tick(at)` 或 `Host.drain`。主机墙钟不动。时点分别来自业务 timer 时钟、Scheduler 参数、按 Store 注入的重试/对齐时钟和 World 查询时间。普通周期用 Host 主动 compact。/ API v1 runs with the background timer disabled. Each opportunity explicitly runs a pump, scheduler tick or Host drain. The OS clock stays unchanged. Wakeups, scheduler, retry/alignment and World use separate test times. Host compaction explicitly requests ordinary cycles.

三条恢复链分别等待原 Core 子进程正常退出。新 Core 启动前独立 SQL 连接核对 checkpoint 的来源、序号和摘要，并查索引文档事件唯一性、重算所有正文散列。新 PID、instance、epoch，同域和会话，同一 journal 前缀。/ Three clean child exits, each followed by an independent SQL check while Core was down. Checkpoint source, sequence, digest, unique document events and every indexed body hash were checked. The next Core had a different PID, instance and epoch, with the original domain, session and journal prefix.

| 文件 / File | 验证与观察 / Checks and observations |
| --- | --- |
| `time.ts` | 到期前 1 ms 不触发，准时 1 次，跨退出迟 1,000 ms 1 次，取消重放无触发。条件 NOT_MET 与 UNKNOWN 同一执行稳定等待，修复后仅派一次。截止前 1 ms 等待，恰到 EXPIRED。跨过两周期加 1 ms 只上报一次，下一合法周期只跑一次。/ No early fire. One on time, one 1,000 ms late, no cancelled fire. Predicate false and unverifiable remain stable across recovery until repaired. Exact deadline expiry. One REPORT_ONLY miss after two intervals plus 1 ms, then a single next occurrence. |
| `modes.ts` | 两条 strict 等待写入，default 同期依内建规则完成。对照计划、执行、派发的模式、来源和修订，读取实际 adapter 请求的模式与 World 隔离。重启后通过测试 owner API 批准一条、拒绝一条，均在持久化后、响应前注入客户端超时。先以原 ID 查回执，核对文件、CAS 和结果，再以同 ID 验幂等。/ Two strict writes wait while the default write finishes under the built-in rule. Plan, Execution and Dispatch metadata agree with actual adapter mode and isolation. Simulated owner approval and rejection both lose the HTTP response after acceptance. Check the original receipt, filesystem and CAS, then replay the identical ID without new writes. |
| `stages.ts` | Main 工具依政策提交明确事实、纠正及撤回，前值 SUPERSEDED、后值 RETRACTED。推断待审不入事实。以 2031-01-01 UTC 起 1 秒作语义区间，检查 −1/0/999/1,000/1,001 ms。摘要提交、提取报错，诊断 PENDING/COMMITTED/RETRY，Settings 仍生效。重启后较重试早 1 ms 零请求，恰到只补提取。候选、来源和新事件保留，一次合并、两条不同上界的完整周期证明。/ Main tools auto-admit an explicit fact, correction and retraction with policy version and historical lineage. An inference remains pending. Check both edges of a one-second semantic interval. Failed extraction leaves a committed summary visible with retry pending. Applied Settings survive. No early request or repeated summary. The due retry completes one merge. A later input enters a second, separately proven cycle. |
| `events.test.ts` | 摘要前实际 Main 工具在同 ID 上创建、部分完成、完成。剩余范围保留。迟到提醒分别拟关闭和复开，均拒绝 `MEMORY_SOURCE_NOT_AUTHORITATIVE`，活动时间不变。/ Three Main updates bind the same commitment before any summary. Partial completion retains residual scope. Two late TIMER attempts to close or reopen are rejected without changing activity. |
| `fixture.ts` | 模式与阶段两链在退出前及恢复工作后先等索引追平。重复读 overview、calls、memory、memory-receipts、maintenance、alignment、recall，验 DTO、v4、统一水位，比较两次完整返回和索引进度。calls 逐页对齐全部 ModelCall，换进程仅验旧游标续读位置与新水位，变更过滤条件拒绝，整组重新取样。/ Two chains sample all seven owner endpoints twice at quiescence before exit and after resumed work. Check DTOs, version 4, identical watermarks, unchanged responses and index. Page through every call ID against the store. Resume the old position at the new watermark, reject filter drift and refresh snapshots independently. |

## N1 / N2 · 同材料对照 / Matched replay

`churn.test.ts` 使用同一组 5 个输入，两事项、三条已提交 World 事实。首个模型回复承诺盘点，脚本化摘要与空提取均遗漏。第 4 个业务到期点已留下部分前向核对记录，分为不变、用第四条已有材料补一个无关 World 事实、通过 API 更新单位说明。测试窗 100,000，fixture 按 UTF-8 字节估算。对齐周期 5 秒，输出限 960 令每段最多 4 行。每次到期只给一次 pump，直到首轮完成、唯一发布且下一代重新核对历史。/ Same five inputs in each arm. The scripted summary retains two items but omits the first assistant promise, and extraction returns no quotes. Three World facts are already committed. After due step 4, leave the first forward page undisturbed, add a fourth unrelated fact from existing material, or change unit instructions via Settings. The fixture estimates UTF-8 bytes at a 100,000 window. A 5-second period and 960 output ceiling force up to four rows per segment. One pump per due point through a completed sweep, one adoption and the next history pass.

步骤均从第一次到期记作 1。实耗为本机单调时钟从首步开始到采用，含同机负载竞争。头部 SHA-256 仅列本次组内前后相等的前 12 位，各域 ID 不同。/ Steps start at the first due opportunity. Monotonic time from step one through adoption includes concurrent host load. Header hashes are 12-digit SHA-256 prefixes for within-arm comparison. Domains have distinct IDs.

| 变化 / Change | 采用步 / Adoption | 首轮完成、回绕步 / Sweep, wrap | 实耗 / ms | 前向总读、不同、重复 / Forward total, unique, repeated | 前向总量、重复 / B | 首轮正文总量、重复 / B | 头部 / B, SHA-256 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 无 / None | 14 | 18, 20 | 11436 | 12, 12, 0 | 194, 0 | 933, 706 | 3458 `b136c7574571` |
| World | 18 | 20, 22 | 16855 | 16, 13, 3 | 272, 59 | 1011, 765 | 3458 `0b1b2d9d7183` |
| Settings | 16 | 19, 21 | 18625 | 15, 12, 3 | 253, 59 | 992, 765 | 4966 `b5b373df614c` |

读数取已保存 `read_ref` 与实际请求同时出现的可读原文，按来源、ID、负载散列、偏移、正文散列去重。派生行无正文，未计入。统计范围是请求中完整原文切片，不含内部枚举、额外 CAS 校验和提示开销。每组首轮 claim 的 World 核查为 2 × 3 = 6 次，3 个不同来源 58 B，重复 3 次 58 B。含关联 Log 的 claim 共 26 次，13 个不同来源，重复 13 次 227 B。两种变化都让第一段的三条可读原文重新核对一次。/ Count readable original slices corroborated by both durable read plans and actual adapter requests, keyed by source, ID, payload hash, offset and body hash. Exclude derived rows without a body, internal enumeration, other CAS verification and prompt overhead. Each first sweep checks 2 × 3 World pairs, three distinct bodies of 58 B and three repeats of 58 B. Including linked Log originals, claim checks total 26 with 13 distinct slices and 13 repeats of 227 B. Both dependency changes repeat the first three readable forward slices once.

每组采用后在下一次静默到期前后各发一条追问，只比实际请求中的记忆头，逐字节相同且含该承诺。三条可观测的注入遗漏均发布一次。自然遗漏机会、语义采用正确率与实际缓存均未测。/ Each arm compares only the memory header in two real assembled fixture requests around one silent due point. It remains byte-identical and contains the promise. Three induced omissions, each published exactly once. Natural omissions, answer semantics and live caching remain unmeasured.

## 失败、复用与边界 / Failures, reuse and limits

- 模式链首错误判旧 calls 游标必失效。实现绑定会话、过滤条件和原上界，续页带新水位。后续修正一次性授权已消费、需读最新续跑指令两个预期。索引异步从 439 追到 440 时两次读取不同，改为取样前等待索引追平。/ The first modes failure assumed restart invalidated call cursors. Calls bind the session, filter and original upper boundary. Updated the one-shot grant expectation to CONSUMED and used the latest resume packet. A background index advance from 439 to 440 exposed a non-quiescent sample. Wait for catch-up before measuring.
- 阶段链默认 73,728 窗产生 4 条普通周期，其中第二条提取待补。固定 100,000 以隔离一条失败，另纠正输入接收事件与后续消息来源的区别。/ The initial 73,728 window triggered four ordinary cycles with a second pending extraction. Use 100,000 to isolate a single failure. Check the sourced message following acceptance rather than equating the two events.
- 对照首错把无正文派生行计为已送原文。之后 Settings 末问曾报 `fetch failed`，全组初跑 6/7 的失败是本机 API 读 `ECONNRESET`。新增测试准入对账，保留原 HTTP 入口。仅连接复位或 socket 断开时，已受理取原回执，身份冲突停止，查无身份才以同 ID 重试一次。注入的审批超时单独核对。/ The first comparison counted derived metadata as delivered text. A later Settings follow-up failed to fetch, then a local API read reset left 6/7 in the first combined run. For these fixture admissions, reconcile a socket reset against durable identity before any one-time same-ID retry. Injected approval timeouts remain separate.
- 首次类型检查含并行 C 目录 TS7022，后续 B 的共享 DTO 类型收窄触发 TS2339，按路由验证并修正。/ The initial type check included TS7022 in concurrent C work. A later B check caught TS2339 in the common diagnostic type. Narrow after route-specific validation.

- 第二次合跑仍有 6/7。Settings 消息一次连接异常，核对无身份后同 ID 恢复。模式链在取样前索引停在 90/267，未捕获底层错误码，不能归因于 PG 超时。显式等待 pump 已派发的异步 advance 结束，再以静止上界执行一次有限 catchUp，断言 ready 和序号。/ Second combined run 6/7. One Settings message recovered using the original ID after checking absence. A pre-sample index was at 90/267. The underlying error was not captured, so a PG timeout is unconfirmed. Wait for the pump's outstanding projection, then run one finite catch-up and require readiness and sequence equality.

- 第三次合跑 6/7，审批后的 GET 报 `fetch failed`。改为超时后先取原回执，再 pump 和查效果。只读查询遇同类 socket 错误至多重读一次。/ Third combined run 6/7. An approval receipt GET failed to fetch. Query the original receipt immediately after timeout, then pump and verify the effect. The fixture allows one read-only retry on the same socket error classes.

第四次合跑在 Settings 消息和模式链任务提交各记录一次 socket 异常。两次均查无身份，以原 ID 单次重试成功。没有生产网络故障归因或识别实际 Keep-Alive 根因。收尾已核对专用 PG 仅剩三个系统库、零其他客户端，停机并回收。/ Final combined run recorded one socket exception each for a Settings-arm message and a task admission. Both recovered on a single same-ID retry after a negative identity check. The socket root cause remains unconfirmed. Verified three stock databases, no other clients and shutdown before removing the disposable cluster.

**B 验证 / Verification** · `npm run check`、Prettier、7/7 新测，195/195 复用，均零跳过。/ Type and formatting checks passed. All seven new cases and all 195 reused tests passed with zero skips. Reused tests comprised #124 27, #127 25, #129 19, #145 74, #146 35, #23 15.

| 恢复链 / Recovery | Epoch | 最终 SQL 与 journal 序号 / Final sequence | 事件数 / Events | ModelCall |
| --- | --- | ---: | ---: | ---: |
| time | 1 → 2 | 276 | 129 | 16 |
| modes | 1 → 2 | 431 | 200 | 27 |
| stages | 1 → 2 | 279 | 148 | 18 |

新测和复用 TAP 原始日志 SHA-256 依次为 `944d207188eb5c025bc66ca305028169094b73a62a4dcefa1f0a6b0d025d42ac`、`e5f42da7d03ee342890e1b5fc0b9a0545752429d5b117ed2a3dc94617c8e40cf`。复核时按私有原件校验。新测前后产品顶层 TS、合同 schema 和本包 TS 清单摘要前 12 位均为 `1dd09d1a535f`，与 A `25d17fb` 及本包文件一致。/ Private TAP SHA-256 values above cover new and reused tests in order. The combined manifest of top-level product TypeScript files, the contract schema and B TypeScript files was unchanged before and after this run, matching A `25d17fb` plus B. Earlier runs overlapped product edits. These results qualify the test harness only. D owns the frozen candidate rerun.

复用范围含 #23 事务前后崩溃，#124 当前轮、任务回传与旧摘要竞态，#145 优先级、登记异常隔离、漏记、游标、纠正及范围，#146 两模式 Seatbelt、World 审核去重、定向撤销、决策与 UNKNOWN，#129 逐项材料及 #127 执行。沙箱通过拒绝 Core 端口和 endpoint 文件阻断诊断入口。/ Reused tests cover #23 crash transactions, #124 current turns, feedback and candidate races, #145 priority, registration failure, omission, cursors and scope, #146 both Seatbelt modes, pending deduplication, targeted undo, decisions and UNKNOWN, #129 evidence and #127 execution. The sandbox denies the Core port and endpoint file, including access to diagnostics.

本包未证明真实时延、严格冷读、连续频繁变更下的无饥饿、Linux、生产启动或使用放行。隔离库与测试数据按 fixture 生命周期回收，私有日志由调度归档，公开仅留摘要。/ Live latency, strict cold use, starvation under sustained churn, Linux, production startup and release are NOT_TESTED here. Fixture data is disposable. The coordinator receives private logs for archiving. Only summaries are public.
