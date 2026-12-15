# 架构

Secretary Core 是运行在本机的持续个人助理服务。主会话负责记忆管理、任务委派与面向 Master 的沟通；Scheduler 负责任务调度与执行生命周期；宿主代码负责权限检查、状态持久化与崩溃恢复。本机原生 TUI 和其他客户端统一通过 [Core API v1](api/v1/README.md) 访问业务状态。

```mermaid
flowchart TD
  Client[TUI / Core CLI / 客户端] --> API[API v1 / ApplicationService]
  API --> App[App]
  App --> Host[Host / 主会话]
  App --> Scheduler[Scheduler / 任务调度]
  App --> Settings[Settings]
  App --> ScopeImports[ScopeImports]
  App --> Push[推送服务]
  Host --> Scheduler
  Host --> World[World / 事实与召回]
  Scheduler --> Executor[Agent / 登记程序]
  Executor --> Auth[Authorization]
  Host --> Store[(journal + CAS)]
  Scheduler --> Store
  Auth --> Store
  Settings --> Store
  ScopeImports --> Store
  Push --> Store
  World --> Store
  World --> Search[Log Search]
  Search --> PG[(PostgreSQL mem)]
```

## 模块与依赖

源码位于 `src/pi_secretary/src`，组合与推进入口为 [App.open / pump](../src/pi_secretary/src/app.ts)。

| 模块 | 职责 |
| --- | --- |
| [core-cli](../src/pi_secretary/src/core-cli.ts)、[core-client](../src/pi_secretary/src/core-client.ts)、[backend](../src/pi_secretary/src/backend.ts) | 后台 Core 的启动、端点发现、连接与停止 |
| [api-v1](../src/pi_secretary/src/api-v1.ts)、[application-service](../src/pi_secretary/src/application-service.ts) | HTTP 认证、命令幂等受理与公开 DTO 投影；`api/` 保存合同与投影逻辑 |
| [host](../src/pi_secretary/src/host.ts)、[main-loop](../src/pi_secretary/src/main-loop.ts)、[main-tools](../src/pi_secretary/src/main-tools.ts)、[main-system](../src/pi_secretary/src/main-system.ts) | 主会话输入批次、系统提示组装、14 个主会话工具及会话恢复 |
| [memory-maintenance](../src/pi_secretary/src/memory-maintenance.ts)、[memory-summary](../src/pi_secretary/src/memory-summary.ts)、[memory-extraction](../src/pi_secretary/src/memory-extraction.ts)、[input-projection](../src/pi_secretary/src/input-projection.ts)、[budget](../src/pi_secretary/src/budget.ts) | 工作记忆摘要、承诺提取合并、旧原文退出与上下文容量估算 |
| [world](../src/pi_secretary/src/world.ts)、[world-admission](../src/pi_secretary/src/world-admission.ts)、[world-undo](../src/pi_secretary/src/world-undo.ts)、[world-recall](../src/pi_secretary/src/world-recall.ts)、[world-memory](../src/pi_secretary/src/world-memory.ts)、[world-accept](../src/pi_secretary/src/world-accept.ts)、[world-import](../src/pi_secretary/src/world-import.ts)、[memory-search](../src/pi_secretary/src/memory-search.ts) | journal+CAS World 事实管理、分层有来源准入与版本安全撤销、角色画像与自动召回、历史 SQL 导入、PostgreSQL 日志检索 |
| [memory-sources](../src/pi_secretary/src/memory-sources.ts)、[main-memory](../src/pi_secretary/src/main-memory.ts)、[maintenance-supplements](../src/pi_secretary/src/maintenance-supplements.ts) | 共享 World 与原始 Log 读取及冻结范围、Main 主动和自动召回、普通维护补充来源与续读 |
| [memory-alignment-schedule](../src/pi_secretary/src/memory-alignment-schedule.ts)、[alignment-review](../src/pi_secretary/src/alignment-review.ts)、[alignment-authority](../src/pi_secretary/src/alignment-authority.ts) | 固定周期、双源审阅与前向核验、有来源历史修复 |
| [scheduler](../src/pi_secretary/src/scheduler.ts)、[task-planning](../src/pi_secretary/src/task-planning.ts)、[task-mode](../src/pi_secretary/src/task-mode.ts)、[task-triggers](../src/pi_secretary/src/task-triggers.ts)、[task-identity](../src/pi_secretary/src/task-identity.ts)、[task-browser](../src/pi_secretary/src/task-browser.ts) | 任务提案、模式治理（`default\|strict`）、接续、定时触发、前置条件检查、不可变任务标题与任务浏览查询 |
| [execution-runner](../src/pi_secretary/src/execution-runner.ts)、[executor-tools](../src/pi_secretary/src/executor-tools.ts)、[task-sandbox](../src/pi_secretary/src/task-sandbox.ts)、[effects](../src/pi_secretary/src/effects.ts)、[execution-recovery](../src/pi_secretary/src/execution-recovery.ts)、[guidance](../src/pi_secretary/src/guidance.ts)、[retention](../src/pi_secretary/src/retention.ts) | 执行器工具、OS 沙箱 World 隔离、外部会话交接（`external_session`）、执行中指导、崩溃恢复与归档退役 |
| [rfc-request](../src/pi_secretary/src/rfc-request.ts)、[rfc-execution](../src/pi_secretary/src/rfc-execution.ts)、[rfc-evidence](../src/pi_secretary/src/rfc-evidence.ts) | 有效 AGENT 提案的 IETF 请求、授权派发、同执行证据复查与本地续读 |
| [authorization](../src/pi_secretary/src/authorization.ts)、[scopes](../src/pi_secretary/src/scopes.ts)、[scope-import](../src/pi_secretary/src/scope-import.ts) | 操作审批、持久授权规则、未知效果裁定、工作目录绑定与 Scope 导入事务 |
| [settings](../src/pi_secretary/src/settings.ts)、[attachments](../src/pi_secretary/src/attachments.ts)、[master-attention](../src/pi_secretary/src/master-attention.ts) | 设置生效、本地图片附件导入/撤回、Master 待办事项与失败处置聚合 |
| [sync-service](../src/pi_secretary/src/sync-service.ts)、[notification-service](../src/pi_secretary/src/notification-service.ts)、[push-service](../src/pi_secretary/src/push-service.ts)、[wakeups](../src/pi_secretary/src/wakeups.ts) | 增量同步游标与 SSE、展示/已读状态、独立推送通道与定时唤醒 |
| [transport](../src/pi_secretary/src/transport.ts)、[store](../src/pi_secretary/src/store.ts) | 模型流式调用持久化、重放保护、CAS 与哈希链 journal 提交 |
| [tui-cli](../src/pi_secretary/src/tui-cli.ts)、`tui/` | 基于 `@earendil-works/pi-tui` 的原生 macOS 终端客户端 |

Pi Agent 与模型适配固定为上游指定版本，见 [UPSTREAM.json](../src/UPSTREAM.json)。公开 API Schema 与内部持久化 Schema 分别维护。

## 进程与并发

每个数据目录由单一持锁 Core writer 进程管理，维护唯一主会话。Host 串行处理主会话输入批次；Scheduler 默认允许最多 2 个并发执行槽，可通过 `SECRETARY_MAX_WORKERS` 调整。同一 `DIRECTORY` Scope 的执行串行占用绑定根目录；虚拟 `Shared` 与命名 `NONE` 任务使用各自独立的 `<data/core>/workspaces/<task_id>/work` 目录。

`App.open` 启动顺序如下：

1. 校验 World 上下文环境变量模式（`worldContextModes`），打开 `Store`（获取排他锁并重放 journal）。
2. 执行 `worldStartupPreflight` 与 `ensureTaskIdentities`（单向任务身份迁移）。
3. 初始化或读取 `coreIdentity` 与 `assistantProfile`。
4. 构造 `Authorization` 与 `World`，调用 `world.initialize()` 完成 World genesis 或一次性只读历史 SQL 导入，随后恢复 `Authorization` 与 `Scheduler`。
5. 构造 `Host`、`App`（含 `ScopeImports`、`Pushes`、`Settings.draft()`），立即推进 `scopeImports.drain()`。
6. 已配置 PostgreSQL 时初始化 `mem` 日志索引。查询不可用时，World 与 Log 的确定性列举和原件读取仍直接使用 Store。最后预热只读显示索引（`activityHistoryFor`、`taskMessagesFor`）。

HTTP 服务每 300 ms 触发一次 `app.pump()`，依次推进 Scope 导入结果修复、推送、日志索引追平、World、Settings、Scheduler 调度与归档、反馈投递、定时唤醒和主会话处理。停止时依次中止模型调用，关闭推送、Settings、Host、Scheduler、World 数据库连接与 Store writer。

shell 与登记程序通过 [process-control](../src/pi_secretary/src/process-control.ts) 和 [task-sandbox](../src/pi_secretary/src/task-sandbox.ts) 启动 [Python 包装器](../src/pi_secretary/src/process-runner.py)。Core 持久化包装器身份后才允许发送启动帧。命令使用 macOS Seatbelt 或 Linux Landlock LSM 沙箱及独立 `HOME` 和 `TMPDIR`。shell 独立判定效果和停机，派发者核对身份与修订后在同一事务中提交两项结论、回执和结果事件，详见[系统不变量](invariants.md)。文件 `read`、`write` 与产物登记按绑定目录执行路径、`O_NOFOLLOW` 与硬链接校验。登记程序校验入口 revision、SHA-256 与适配器能力声明，通过 stdin/stdout 交换 `ProgramInvocation`（含支持续跑时的 `resume_session_id`）与 `ProgramResult`（可选持久化 `Execution.external_session`）。执行查询统一暴露 `task_mode`、`waiting_kind`（`NONE`、`DECISION`、`AUTHORIZATION`、`UNKNOWN_EFFECT`）与 `external_session`。

IETF RFC 请求由 Scheduler 管理的宿主 HTTPS 客户端派发，复用 Operation、持久 Task 模式与 Scope 占用。HTTP 恢复沿用已派发表记与未知效果裁定。Task 只收到受控检索结果和正文片段，Main 通过任务结果引用回读已保存的原文。详见[IETF RFC 研究数据流](data-flow.md#ietf-rfc-研究)。

## 数据与提交

所有业务记录由 `record_type + id` 定位、`revision` 控制并发版本，`ObjectRef` 以 SHA-256、字节数和媒体类型引用不可变原件。主要持久化类型包括 `Session`/`Input`、`TaskPlan`/`Execution`/`TaskResult`、`Consciousness`/`MemoryExtractionJob`、`WorldEntity`/`WorldAssertion`/`WorldGenesis`、`Operation`、`Guidance` 等，完整字段见[内部字段索引](data/README.md)。

`Store` 提交事务时先写入 CAS 对象，再整笔校验记录、事件与回执并追加到哈希链 journal；经匿名管道收到持锁 Python helper 返回的匹配请求 ID、sequence 和 digest 的 fsync ACK 后，才安装内存状态与索引。读取正文时校验完整 SHA-256。新 `Context` 使用有序消息引用清单，`Store.read` 同时兼容历史消息数组。

[状态目录](../src/state_machine/catalog.json) 定义了 `Execution`、`Operation`、`Input` 与 `Authorization` 的状态机；`Store` 在提交和重放时校验前三者的状态迁移，其余记录由领域模块守卫。World 变更与 Scope 导入都在单笔 journal 事务内原子消费授权并写入记录与回执。日志检索、timeline、任务消息与活动索引均可从 journal/CAS 重建。完整约束见[系统不变量](invariants.md)。

[task-verification](../src/pi_secretary/src/task-verification.ts) 在终态提交时读取自评和绑定证据，写入 `TaskResult.criterion_results`。[task-result-view](../src/pi_secretary/src/task-result-view.ts) 为 Main 与 API 提供只读观察，分列交付版本与当前工作区结论，沿用 Task、Execution、Scope 和 Operation 边界。

## Scope 导入事务与 Shared 工作区

### Scope 导入

主会话通过 `scope_import` 发起的导入与 `world.change` 共用受限迁移边 `AUTHORIZED --journal_apply--> SUCCEEDED`，但使用独立的整帧校验器。单笔提交帧包含已消费授权、新建的 revision 1 `Scope`、`Operation` 回执以及 HOST 生成的 `ENVIRONMENT` 结果 Input。授权拒绝、撤销或过期不会创建 Scope，并在启动与每次 pump 时补齐结果通知。

`ENVIRONMENT` 结果 Input 保持在原输入序列位置，仅允许读/查/汇报类工具，不参与 Master 原话或承诺提取，也不会被索引进 Master 输入搜索。重放历史导入帧时校验存储的原子包、确定性 ID、授权迁移与 HOST 来源，实时提交则通过目录 device/inode 校验路径一致性。

### Shared 与 NONE 工作区

省略或传 `null` 的 `scope_id` 归入内建虚拟 `Shared` 分组，不创建 `Scope` 记录；显式传入无效或已归档的 `scope_id` 直接报错；命名 `NONE` Scope 仍作为独立记录存在。`Shared` 与 `NONE` 的任务均分配各自持久的 `<data/core>/workspaces/<task_id>/work` 目录，任务接续复用原文件，任务完成或归档退役均不删除目录。

任务查询、执行/结果详情与终端详情统一返回 `scope_kind`（`SHARED`/`NONE`/`DIRECTORY`）、`scope_name` 与 `workspace_info`（Core 宿主机绝对 `path`、`root_kind`、`location=CORE_HOST`、`availability=planned|verified|unavailable` 及 `reason`）。未绑定目录前状态为 `planned`，绑定目录通过只读路径检查为 `verified`，目录缺失或不安全为 `unavailable` 且不自动重建空目录。

## 数据保留与归档边界

`Execution` 的 `retention_state=RETIRED` 与业务终态 `state` 分离。[retention](../src/pi_secretary/src/retention.ts) 在执行已终结、无等待请求、无 `RESULT_UNKNOWN` 操作、无待处理接续、关联 `Feedback` 均为 `HANDLED`/`SUPPRESSED`，且距 `max(ended_at, last_activity_at)` 满 `retire_after_seconds`（默认 172800 秒，即 48 小时）后，将事件与结果详情打包为 `ArchiveManifest` 并标记退役，同时保留 journal、CAS 与工作目录。显式调用 `executions/{id}/viewed` 可在退役前续期；退役后执行详情仅返回身份与清单，产物标为 `archived`，且不可作为接续父执行（`PARENT_NOT_RESUMABLE`）。

备份与恢复需成套保留 Core 数据目录、配套 PostgreSQL、TUI 状态目录及外部 `DIRECTORY` Scope 工作根，步骤见[运行手册](operations.md#备份与升级)。

## 当前限制与待修缺陷

以下限制反映当前代码现状，对应修复计划已登记在 [#119](https://github.com/ExplodeCode6324/Secretary/issues/119) 串行队列或 [#130](https://github.com/ExplodeCode6324/Secretary/issues/130) 条件清单：

- **条件诊断与事项/承诺语义（[#124](https://github.com/ExplodeCode6324/Secretary/issues/124) 本轮实现）**：前置条件检查已区分 `MET`、`NOT_MET`、`UNKNOWN` 与 `reason_code`、`error_fingerprint`，摘要保留稳定 `item_id` 与真实来源时间，一般承诺可由当前轮有来源增量完成或取消；在线证据与验收仍属后续工作包，未合并、未部署。
- **普通维护与原文退出（[#147](https://github.com/ExplodeCode6324/Secretary/issues/147)）**。候选实现将摘要覆盖、完整处理证明和实际 Main 请求中的退出观察分别持久化或诊断。实现与验证状态见[本轮修复记录](fix/fix_20261211_issue147_maintenance_cycle.md)。
- **固定周期对齐（[#145](https://github.com/ExplodeCode6324/Secretary/issues/145)）**已接入宿主空闲调度，周期默认未配置。独立对齐记录沿用 [#144](https://github.com/ExplodeCode6324/Secretary/issues/144) 的双源读取合同。候选中的局部回归已记录，真实语义验收待完成。更广的词法、释义和历史检索边界继续跟踪在 [#130](https://github.com/ExplodeCode6324/Secretary/issues/130)。
- **带来源研究（[#127](https://github.com/ExplodeCode6324/Secretary/issues/127)）**覆盖 IETF Datatracker RFC 标题检索与同站 HTML 读取。逐项核验确认所存原文中的指定短语。解释与交付质量仍需依据来源判断。实测和夹具范围见[验证记录](fix/evidence/issue127-task-research/validation.md)。
- **启动重放与存储体积增长（登记在 [#130](https://github.com/ExplodeCode6324/Secretary/issues/130)）**：`Store` 启动时完整重放 journal 且历史帧常驻内存；`Context` 已共享消息对象，但模型请求与供应商 payload 仍保存完整快照。

容量、稳定请求、只读诊断与升级约束见[诊断合同](api/v1/diagnostics-contract.md)。
