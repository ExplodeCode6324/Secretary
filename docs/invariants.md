# 系统不变量

以下约束由 Core 宿主代码强制执行，每条均列出实现入口与回归测试。

1. **单数据目录单 writer。** 持锁 helper 串行执行 journal 追加；已关闭或失去锁所有权的 Store 拒绝任何提交。
   实现：[Store.commit](../src/pi_secretary/src/store.ts)、[store-lock](../src/pi_secretary/src/store-lock.ts)。测试：[store-ownership](../test_case/offline/issue19/store-ownership.test.ts)（`live owner excludes another opener`）。

2. **持久确认后才安装事务状态。** 记录、事件和回执整笔校验，收到匹配请求 ID、sequence、digest 的 fsync ACK 后才写入内存状态；ACK 丢失时重新打开并按 journal 对账。
   实现：[Store.commit / stage](../src/pi_secretary/src/store.ts)、[store-channel](../src/pi_secretary/src/store-channel.mjs)。测试：[transport](../test_case/offline/issue24/transport.test.ts)（`invalid ... ACK never installs, but reopen recovers fsynced transaction`）。

3. **CAS 引用绑定不可变字节。** 提交与重放校验对象路径、普通文件类型与字节长度，mutation 快照校验哈希；正文读取时验证完整 SHA-256。
   实现：[Store.read / stage](../src/pi_secretary/src/store.ts)。测试：[store](../test_case/offline/issue24/store.test.ts)（`reference metadata rejects missing, truncated and symlink objects; reads reject same-length corruption`）。

4. **成功模型响应先持久化再执行工具。** 主会话和任务的 `durableStream` 均在完整响应落盘后才交给 Agent 执行工具，重启恢复复用已保存响应。
   实现：[durableStream](../src/pi_secretary/src/transport.ts)。测试：[crash](../test_case/offline/issue19/crash.test.ts)（`real SIGKILL at ... durable boundary preserves model work and attempt count`）、[任务恢复](../test_case/offline/issue18/model-crash.test.ts)。

5. **模型重试按逻辑调用累计。** 单次逻辑调用最多发送 3 次；重启继承已用次数，暂时传输故障按退避重试，取消、认证和本地容量错误直接终止。
   实现：[durableStream](../src/pi_secretary/src/transport.ts)、[transportFailure](../src/pi_secretary/src/model-retry.ts)。测试：[retry](../test_case/offline/issue19/retry.test.ts)（`saved failure diagnostics permit exactly three sends and success replay`）。

6. **审批绑定展示内容与版本。** `decide` 校验 `expected_revision` 与 `display_hash`；“批准并记住”原子提交授权与限定范围规则，派发前重新校验规则及目标资源。
   实现：[Authorization.decide / dispatch / remember](../src/pi_secretary/src/authorization.ts)。测试：[API](../test_case/offline/issue8/api.test.ts)（`approval exact display/CAS`）、[authorization](../test_case/offline/issue17/authorization.test.ts)（`REM-04 commit failure publishes neither approval nor remembered rule`、`REM-01/03/04: approve and remember is atomic, replayable, prefix constrained and disables at dispatch`）。

7. **未决操作禁止自动重放。** 本次执行的操作仍处于 `DISPATCHED` 或 `RESULT_UNKNOWN` 时，父执行不得终结或自动重派。未知效果可由 owner 按证据裁定（`APPLIED`、`NOT_APPLIED`、`PARTIAL`、`UNVERIFIED`），文件写入支持 `verify-write`。shell 或登记程序的进程还须确认停止。即使已知 `FAILED/NOT_APPLIED`，进程 `UNCONFIRMED` 仍维持阻断、目录占用和停机通知，已知效果不计入未知操作 ID。
   实现见 [executionEffects](../src/pi_secretary/src/scopes.ts)、[Authorization.resolve](../src/pi_secretary/src/authorization.ts) 和 [settleUnknownExecution](../src/pi_secretary/src/execution-recovery.ts)。测试见 [shell-parent](../test_case/offline/issue125/shell-parent.test.ts)、[resolution](../test_case/offline/issue18/resolution.test.ts) 和 [shell](../test_case/offline/runtime/shell.test.ts)。

8. **进程身份落盘后才允许启动。** shell 和登记程序只允许写一次启动帧。shell 启动失败时，须证明确未创建子进程、就绪前退出且唯一写端封闭并从未尝试交付，或收到本次包装器完整无冲突的 `not_started` 回执，才记未生效。可能交付且结果缺失时保留未知。进程停机独立核验，旧 `STARTING` 记录无法证明未交付。失主、修订冲突或提交失败时保留最后耐久状态，重启按丢失派发处理。
   实现见 [launchProcess](../src/pi_secretary/src/process-control.ts)、[process-runner](../src/pi_secretary/src/process-runner.py) 和 [applyShell](../src/pi_secretary/src/effects.ts)。测试见 [shell-launch](../test_case/offline/issue125/shell-launch.test.ts) 和 [process-protocol](../test_case/offline/issue18/process-protocol.test.ts)。

9. **Execution 工作根创建后固定。** Scope 修改仅影响后续执行；已绑定根和占槽旧根持续参与冲突检测，同一 `DIRECTORY` Scope 的占槽执行串行推进。
   实现：[Scopes / occupies](../src/pi_secretary/src/scopes.ts)、[execution-runner](../src/pi_secretary/src/execution-runner.ts)。测试：[scopes](../test_case/offline/issue16/scopes.test.ts)（`Execution freezes root`）、[dispatch](../test_case/offline/issue16/dispatch.test.ts)（`run acquires synchronously`）。

10. **文件工具与 Task OS 沙箱隔离 World/Store。** `read`、`write` 和 `submit_result` 产物通过 `safePath`/`relativePath` 与 `O_NOFOLLOW`/硬链接检查拒绝绝对路径、越界路径、符号链接与硬链接；`bash` 与登记 `PROGRAM` 在 `default` 与 `strict` 两种模式下均运行于宿主强制的 OS 沙箱（macOS Seatbelt / Linux Landlock LSM + 独立 `HOME`/`TMPDIR`），阻断访问 `<store.dir>`（本任务 `work/` 之外）、兄弟工作区、宿主凭据及本机 Core/PostgreSQL 服务；沙箱或适配器能力不满足时 fail-closed 返回 `TASK_SANDBOX_UNAVAILABLE` 或 `ADAPTER_ISOLATION_UNSUPPORTED`。
    实现：[task-sandbox](../src/pi_secretary/src/task-sandbox.ts)、[process-runner](../src/pi_secretary/src/process-runner.py)、[executor-tools](../src/pi_secretary/src/executor-tools.ts)、[safePath](../src/pi_secretary/src/effects.ts)、[relativePath](../src/pi_secretary/src/scopes.ts)。测试：[world-isolation](../test_case/offline/issue146/world-isolation.test.ts)、[workspace](../test_case/offline/issue16/workspace.test.ts)、[scopes](../test_case/offline/issue16/scopes.test.ts)。

11. **命令 ID 绑定原始意图。** owner、路径与规范化 body 一致的 `request_id` 幂等返回原回执，载荷冲突返回 409；短命令受理与首次领域变更同事务，长命令中断后保留 `UNKNOWN` 对账状态。
    实现：[ApplicationService](../src/pi_secretary/src/application-service.ts)。测试：[API](../test_case/offline/issue8/api.test.ts)（`two clients: concurrent dedup, cross-command conflict`）、[admission-boundary](../test_case/offline/issue8/admission-boundary.test.ts)。

12. **阶段成功独立持久化，完整周期提供普通退出证明。** 摘要先保存成功响应，提取失败时已提交摘要仍有效。冻结来源、分段进度和已成功响应可跨重启复用。周期须等摘要、必要合并与提案处置全部完成。使最后一个条件成立的事务同时发布 `MaintenanceCycle.COMPLETE` 证明，先前所有条件已满足时可由 finalizer 单独发布。
    实现：[memory-summary](../src/pi_secretary/src/memory-summary.ts)、[memory-extraction](../src/pi_secretary/src/memory-extraction.ts)、[maintenance-cycle](../src/pi_secretary/src/maintenance-cycle.ts)。测试：[cycle-core](../test_case/offline/issue147/cycle-core.test.ts)、[regression-recovery](../test_case/offline/issue147/regression-recovery.test.ts)。

13. **普通退出逐来源验证完整处理与检索水位。** 每个普通退出的 Input 均须具有可校验的唯一身份和不可变完整周期证明，状态为 `HANDLED`，检索水位已追平，并处于当前输入、近期尾部与整个工具协议组保护之外。较晚合格来源可退出，较早未处理来源仍驻留。连续处理边界供诊断。检索不可用时沿用已校验的历史退出，暂停新增退出。
    实现：[selectInputProjection](../src/pi_secretary/src/input-projection.ts)、[context-projection](../src/pi_secretary/src/context-projection.ts)。测试：[regression-exit](../test_case/offline/issue147/regression-exit.test.ts)、[regression-settings](../test_case/offline/issue147/regression-settings.test.ts)、[兼容性](../test_case/offline/issue147/compatibility.test.ts)。

    **超窗裁剪单独举证。** [发布校验](../src/pi_secretary/src/crop-publication.ts)将变更绑定到同帧作业、检查点、前序映射和移出记录。只应用一次最新组合映射。安全裁剪与强裁均不推进摘要覆盖或完整周期证明。后补证明不能追认普通退出。历史用户项无法归属时，该会话自该帧起不授予受影响的退出证明。见[退出规则](memory-and-prompts.md#原文退出与历史找回)和[取证测试](../test_case/offline/issue125/hard-exits.test.ts)。

14. **World 变更双路径、补偿撤销权限边界与 Scope 导入单帧原子提交。** `world.change` 与 `scope.import` 均通过受限迁移边 `AUTHORIZED → SUCCEEDED` 在单笔 journal 事务内写入事实/Scope、Operation 与回执，不经过 Settings，外部副作用操作禁止使用该迁移边。其中 `scope.import` 始终严格要求一次性精确 `MASTER_UI` 批准；`world.change` 支持两条受 `validateWorldFrame` 独立校验的合法路径：（1）人工精确批准路径（无 `rule_id`，同帧消费 `AuthorizationRequest`）；（2）有来源自动准入路径（`rule_id="builtin:world-auto-v1"`、`authorization_id=null`、`world_admission.mode="AUTO_POLICY"`，实时与重放均核验政策版本、真实来源事件未撤回状态、允许的变更类型与目标 revision，绝不伪造 `MASTER_UI` 批准）。补偿撤销帧（`world.undo_requested` + `world.undone` + `world.changed`）同样在提交与重放时接受校验：`MAIN`（`memory_undo_change`）仅允许撤销同会话已提交的 `AUTO_POLICY` 批次且必须携带真实有效的 `MASTER_UI` 文本 `input.accepted` 证据（`WORLD_UNDO_AUTO_ONLY` / `WORLD_UNDO_SESSION_MISMATCH` / `WORLD_UNDO_MASTER_EVIDENCE_REQUIRED`），不可直接撤销人工审批或 owner 直写批次；`MASTER_UI` owner 接口（`POST /api/v1/world/batches/{id}/undo`）保留对任意无冲突批次的撤销权，两者均强制执行版本与后继安全校验。
    实现：[world-invariants](../src/pi_secretary/src/world-invariants.ts)、[world-admission](../src/pi_secretary/src/world-admission.ts)、[world-undo](../src/pi_secretary/src/world-undo.ts)、[world-accept](../src/pi_secretary/src/world-accept.ts)、[scope-import-invariants](../src/pi_secretary/src/scope-import-invariants.ts)。测试：[world-admission](../test_case/offline/issue146/world-admission.test.ts)、[world-undo](../test_case/offline/issue146/world-undo.test.ts)、[World](../test_case/offline/issue112/world.test.ts)、[migration](../test_case/offline/issue112/migration.test.ts)、[scope-import](../test_case/offline/issue113/import.test.ts)。

15. **持久同步游标绑定 journal 前缀。** cursor 绑定 owner、sequence 与 digest，正常重启可续传，数据分叉或截短返回 `RESYNC_REQUIRED`；变更按完整事务交付，超大事务降级为类别 `invalidate`。
    实现：[SyncService.position / changes](../src/pi_secretary/src/sync-service.ts)。测试：[cursor](../test_case/offline/issue9/cursor.test.ts)（`same identity restored backup rejects divergent digest`）、[changes](../test_case/offline/issue9/changes.test.ts)（`oversized complete transaction falls back`）。

16. **定时唤醒只入队一次。** `FIRED` 与唯一 `TIMER` Input 同事务提交；仅允许取消 `PENDING` 项，`TIMER` 在后续链路保留非 Master 来源身份。
    实现：[Wakeups.fireDue / cancel](../src/pi_secretary/src/wakeups.ts)。测试：[wakeups](../test_case/offline/issue23/wakeups.test.ts)（`wakeup atomically queues one sourced TIMER input`）、[来源保护](../test_case/offline/issue23/host.test.ts)。

17. **渠道接受、展示与已读独立记录。** 推送最多尝试 4 次，渠道接受后崩溃可能重复发送；`presented` 按通知与客户端去重，`read_at` 全局保留首次时间。
    实现：[Pushes.tick](../src/pi_secretary/src/push-service.ts)、[Notifications](../src/pi_secretary/src/notification-service.ts)。测试：[push](../test_case/offline/issue22/push.test.ts)（`fourth interrupted attempt is terminal`）、[notifications](../test_case/offline/issue9/notifications.test.ts)（`presented event and admission are atomic, read is global and separate`）。

18. **受管理状态迁移受迁移表校验。** `Store` 在提交与重放时强制检查 `Execution`、`Operation`、`Input` 的状态迁移边，非法迁移直接拒绝。
    实现：[validateStateTransition](../src/pi_secretary/src/state-transitions.ts)、[Store.stage](../src/pi_secretary/src/store.ts)。测试：[transitions](../test_case/offline/issue25/transitions.test.ts)（`every state pair`、`replay rejects a correctly hashed journal carrying an illegal transition`）。

19. **已受理执行指导必须闭环。** 提交给活动 AGENT Execution 的 `Guidance` 会阻塞旧在途响应、进入下一次模型请求，并在该轮结束前产生有效处置回执或触发 `GUIDANCE_NOT_PROCESSED` 失败。
    实现：[guidance](../src/pi_secretary/src/guidance.ts)。测试：[guidance](../test_case/offline/issue103/guidance.test.ts)。

20. **事项与承诺终态只由有来源增量决定。** `memory_update` 以持久工具操作（`loopID:messageIndex:callID`）为操作身份，只接受本轮已领取输入的真实 `input.accepted` 事件、来源引用与原文引文，并校验目标 revision、义务范围与剩余范围；目标状态、有界投影、回执与 `memory.delta.committed` 事件同帧提交，相同操作重放返回原结果，载荷变化返回冲突，提交失败不留内存或索引残留。终态目标拒绝过期重放，`reopen` 需要晚于终态的新 Master 来源；任务回执只附加进展引用，不一般性关闭义务，效果未知的目标必须先对账。
    实现：[memory-state](../src/pi_secretary/src/memory-state.ts)、[main-tools](../src/pi_secretary/src/main-tools.ts)、[main-loop](../src/pi_secretary/src/main-loop.ts)。测试：[memory-state](../test_case/offline/issue124/memory-state.test.ts)、[main-delta](../test_case/offline/issue124/main-delta.test.ts)、[recovery](../test_case/offline/issue124/recovery.test.ts)。

21. **投影省略不删除权威，只读查询不产生写入。** 头部最多 12 个事项槽与 12 个承诺槽并共享 32 KiB，提交时确定性选取并记录总数、OPEN 数、已选与省略计数；`memory_state` 与 owner 诊断按稳定 ID 读取完整权威，游标绑定 revision，读取不写记录、不刷新活动、不触发维护。
    实现：[memory-state](../src/pi_secretary/src/memory-state.ts)、[context-projection](../src/pi_secretary/src/context-projection.ts)、[memory-diagnostics](../src/pi_secretary/src/memory-diagnostics.ts)。测试：[memory-state](../test_case/offline/issue124/memory-state.test.ts)、[diagnostics](../test_case/offline/issue124/diagnostics.test.ts)。

22. **条件检查分类且稳定结果不落盘。** 条件评估执行真实 lookup/stat 并区分 `MET`、`NOT_MET`、`UNKNOWN` 与可选 `reason_code`、`error_fingerprint`；`ready()` 与派发前最终复查使用同一权威，只在状态、代码、指纹或证据变化时提交，`checked_at` 记录建立该持久结果的检查，稳定轮询不产生新的 Execution revision、事件或通知。
    实现：[task-conditions](../src/pi_secretary/src/task-conditions.ts)、[task-triggers](../src/pi_secretary/src/task-triggers.ts)、[execution-runner](../src/pi_secretary/src/execution-runner.ts)。测试：[conditions](../test_case/offline/issue124/conditions.test.ts)。

23. **冻结来源范围与读取时状态独立。** Log 枚举按事件序号扫描，World 按固定 journal 水位和时间重建成员。游标绑定数据域、策略与过滤范围，空页仍可续读。原件读取复核来源身份、hash 与撤回状态。撤回内容不能通过索引、分页或已保存工具结果恢复正文。Main 和宿主维护可读取，两种 Task 模式均无该查询权限。
    实现见 [memory-sources](../src/pi_secretary/src/memory-sources.ts)、[memory-search](../src/pi_secretary/src/memory-search.ts)、[main-memory](../src/pi_secretary/src/main-memory.ts)。回归见[来源](../test_case/offline/issue144/sources.test.ts)、[词法](../test_case/offline/issue144/lexical.test.ts)、[Main](../test_case/offline/issue144/main.test.ts)。

24. **补充阅读不产生原文退出证明或 World 写入。** 维护冻结经校验的来源与切片，分段处理后再尝试发布。原文覆盖沿用原始消息与完整周期清单。接受约束更改时记录有权来源，发布前复核证据、事实状态与权威版本。必要来源未读完时周期保持未完成。
    实现见 [maintenance-supplements](../src/pi_secretary/src/maintenance-supplements.ts)、[summary-authority](../src/pi_secretary/src/summary-authority.ts)、[memory-summary](../src/pi_secretary/src/memory-summary.ts)。回归见[维护](../test_case/offline/issue144/maintenance.test.ts)。

25. **独立审阅不授予退出，修复必须绑定已核验的前向证据。** 历史修复及其发布帧同时绑定同会话的前序 journal 序号、摘要和事件上界。普通摘要覆盖、完整处理证明、检索水位和审阅进度各自记录。对齐完成不替代现有失败周期，也不将原件释放出 Main 上下文。
    实现见 [alignment-forward](../src/pi_secretary/src/alignment-forward.ts)、[memory-alignment-frame](../src/pi_secretary/src/memory-alignment-frame.ts)。回归见[发布与恢复](../test_case/offline/issue145/wp4-product.test.ts)、[四水位](../test_case/offline/issue145/wp4-watermarks-pg.test.ts)。

26. **RFC 派发与证据绑定同次执行。** 读取仅接受本执行按有效提案取得的已核验命中。每次网络派发先持久登记，已派发而未结的操作按 `RESULT_UNKNOWN` 对账且同执行不重发。网页核验与显式回读要求同一执行的操作链、版本与 CAS 原件。
    实现见 [rfc-execution](../src/pi_secretary/src/rfc-execution.ts)、[rfc-evidence](../src/pi_secretary/src/rfc-evidence.ts)。回归见[执行与恢复](../test_case/offline/issue127/b/execution.test.ts)和[核验与回读](../test_case/offline/issue127/c/verification.test.ts)。

图片附件的容量预留、不可变 CAS 绑定、K=0 驻留与安全撤回约束见[本地图片附件](api/v1/attachments.md)。

容量、稳定请求、只读诊断与升级约束见[诊断合同](api/v1/diagnostics-contract.md)。
