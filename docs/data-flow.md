# 数据流

## 输入到回复

```mermaid
sequenceDiagram
  participant C as 客户端
  participant A as API / ApplicationService
  participant S as Store
  participant H as Host
  participant M as 模型
  C->>A: messages + request_id
  A->>S: 同事务提交 ApiCommand、Input、事件
  A-->>C: 202 + 回执
  H->>S: CLAIMED 批次与 MainPromptSnapshot
  H->>M: 预算检查后的请求
  M-->>H: 成功响应
  H->>S: 保存 ModelCall 响应
  H->>H: 执行工具并保存回执
  H->>S: 回复、通知、交付引用及 HANDLED
  C->>A: 查询或同步变更
```

[ApplicationService](../src/pi_secretary/src/application-service.ts) 将命令受理与首次领域变更绑定在同笔事务。[主循环](../src/pi_secretary/src/main-loop.ts) 领取输入批次时保存布局 2 的 `MainPromptSnapshot`，冻结指令、World 画像和召回、工具、Scope、工作记忆及宿主轮次载体。工作记忆投影在已完成历史和本轮载体之间。模型调用经 [durableStream](../src/pi_secretary/src/transport.ts) 保存完整响应后，才交给 Agent 执行工具。恢复校验调用槽与冻结配置后复用已保存响应和工具回执。流式预览通过 `call_id` 关联最终消息。

主会话支持三类特殊输入流：
- **Master 待办失败处置（`failure_action`）**：客户端通过 `POST /api/v1/messages` 提交 `REDO` 或 `DISMISS`，原子更新 `FailureHandling` 并进入主会话。`FAILED`/`CANCELLED` 的任务结果反馈独占主循环批次，不允许自行发起新任务提案。
- **产物交付引用（`main.delivery`）**：当主回复关联本轮领取的 `RESULT` 反馈时，与 `main.message` 同事务写入产物 ID 列表，供客户端展示当前路径与说明。
- **定时唤醒（`TIMER`）与 Scope 导入结果（`ENVIRONMENT`）**：保留各自来源身份，不升级为 Master 委托或承诺。

## 任务从提案到结果

```mermaid
flowchart LR
  Proposal[task_propose] --> Plan[TaskPlan / 排队请求]
  Plan --> Due[到期与前置条件]
  Due --> Execution[Execution / 冻结提案和工作根]
  Execution --> Slot[取得执行槽]
  Slot --> Tool[Agent 工具 / 登记程序]
  Tool --> Auth[准备 Operation / 匹配规则或审批]
  Auth --> Effect[派发与保存效果]
  Effect --> Result[submit_result / TaskResult / CAS 产物]
  Effect --> Unknown[RESULT_UNKNOWN / 核验或裁定]
  Unknown --> Result
  Result --> Feedback[Feedback / 主会话输入]
```

[task-planning](../src/pi_secretary/src/task-planning.ts) 保存完整目标、约束、验收项与材料，并为每个新任务分配全局唯一的不可变标题与递增执行轮次（`execution_round`）。[task-triggers](../src/pi_secretary/src/task-triggers.ts) 支持 `IMMEDIATE`、`AT`、`INTERVAL` 三种触发方式与前置条件检查；条件由 [task-conditions](../src/pi_secretary/src/task-conditions.ts) 以真实 lookup/stat 评估，区分 `MET`、`NOT_MET`、`UNKNOWN` 与可选 `reason_code`、`error_fingerprint`，稳定结果不重复落盘。

AGENT 的基础工具（[executor-tools](../src/pi_secretary/src/executor-tools.ts)）为 `guidance_receipt`、`submit_result`、`read`、`write`、`bash` 和 `request_decision`。World 与 Store 保持宿主隔离。

- **Task 工作模式（`task_mode=default|strict`）与 OS 沙箱隔离**：未指定的新任务由 Core 规范化为 `default`（非法值显式报 `INVALID_TASK_MODE`）。`default` 模式在 OS 沙箱与工作区边界内放行常规 `read`、工作区 `write`（`DIRECTORY` Scope 设 `default_write=ask` 时除外）、沙箱内 `bash`（`builtin:task-default-shell`）与已启用 `PROGRAM`（`builtin:task-default-program`）；`strict` 模式关闭自动放行，所有受控写入/命令/程序必须匹配 Master `AuthorizationRule` 或一次性精确 `MASTER_UI` 批准。非 Master 轮次与任务侧禁止降级或改模式；Master 可经 `POST /api/v1/tasks/{id}/mode` 调整模式并在下个未执行操作/恢复边界生效。两模式均由 [task-sandbox](../src/pi_secretary/src/task-sandbox.ts) 强制 OS 级 World/Store、凭据与本地服务隔离。
- **等待分类、恢复与原生会话交接**：`DecisionRequest.kind`（`INFO_REQUIRED`/`EXTERNAL_CONDITION`/`GUIDANCE_CONFLICT`/`MASTER_DECISION`）与执行视图 `waiting_kind`（`DECISION`/`AUTHORIZATION`/`UNKNOWN_EFFECT`/`NONE`）将普通信息/外部条件问题与权限审批、未知效果明确区分。重启恢复时 `CANCEL_REQUESTED` 在进程已停且无未知操作时正确收束为 `CANCELLED`（有未知效果或进程未停保持 `RESULT_UNKNOWN`，核验/裁定后按取消意图收束），终态不复活。支持续跑的 `PROGRAM` 返回会话句柄时持久化到 `Execution.external_session`，续跑自动透传 `resume_session_id` 并暴露原生 `resume_command`，同时保持 `task_mode` 与 World 隔离。
- **执行中指导（Guidance）**：Master 或 Main（经 `task_control(action=guide)`）可向未结束的 AGENT Execution 提交精确指导。宿主注入后进入下一次模型请求，执行器通过 `guidance_receipt` 返回采纳或冲突结论，未处理即触发 `GUIDANCE_NOT_PROCESSED` 失败。
- **任务接续**：`reuse_task_id + parent_execution_id` 在同一 `TaskPlan` 下创建即时接续，要求父执行为最新、已终结且未归档，保留 `FAILED` 历史与血缘关系并继承 `task_mode`。新 `Execution` 固定本轮提案与当时工作根，保留旧记录。
- **结果与留存。** 执行器调用 `submit_result` 提交逐项自评和带说明的 CAS 产物快照。指导结论确定后，宿主按冻结检查生成逐项结果，与终态、事件和反馈一起提交。整体 `verified_by=NOT_VERIFIED`，逐项结果独立呈现。执行默认 HOT 留存 48 小时，满期且满足条件后由 [retention](../src/pi_secretary/src/retention.ts) 归档。

Main 提案结束后由原有反馈流程唤醒。Main 读取本轮执行，依据逐项判定、未覆盖部分和 Master 原要求给出结果。追问当前情况时重新查询。读取保持派发、交付和终态稳定。字段与容量见[逐项结果与证据 API](api/v1/README.md#逐项结果与证据)。

**当前已知缺陷与修复计划**：
- 客观检查限于冻结谓词。材料命中只证明指定原文范围，主观质量留给 Master。
- 外部编码 Agent 的 PROGRAM 接入试验见 [#128](https://github.com/ExplodeCode6324/Secretary/issues/128)。

### IETF RFC 研究

1. Main 按当前请求挑选必要材料，并将 Master 明确允许公开的标题词组写入 AGENT 提案的 `rfc_page_contains`。有效提案只允许一个规范化查询。相同入口也接受 owner 的任务请求。见[提案和结果字段](api/v1/README.md#127-读取来源范围)。
2. Task 调用 `rfc_search({})` 获取最多五个命中。仅本执行已核验的搜索命中可传给 `rfc_read({hit_id,find?,offset?,length?})`。宿主重建两个 HTTPS 目标并逐次授权。读取返回至多 4000 Unicode 码点，`find` 和 `next_offset` 用于定位与本地续读。同一执行内同一已派发请求最多发送一次。
3. Task Log 保存 `operation.dispatched` 和 `operation.result`，回执引用 CAS 中的受限响应与正文。Task 用读取操作 ID 提交逐项指针，宿主重建搜索、命中和读取链并检查实际正文。明确缺项或完整正文未命中可判 `UNMET`，损坏、截断或未决的证据保持 `NOT_VERIFIED`。
4. Main 按 Task 和 Execution 用 `task_query` 核对判定、缺口及当前来源。按需用 `memory_read(source=log)` 从网页结果事件回读指定片段，报告所用结论、原件位置和不确定性。追问可回读同一来源，这两种读操作均不派发网络请求。

## 记忆维护与设置

```mermaid
flowchart LR
  Source[固定完整来源] --> Summary[分段摘要 / 成功候选]
  Summary --> Memory[Consciousness / 覆盖水位]
  Source --> Extract[MemoryExtractionJob / 承诺提取]
  Extract --> Ledger[合并当前承诺账本]
  Memory --> Projection[覆盖与检索水位校验 / 输入投影]
  Draft[Settings 草稿] --> Source
  Summary --> Applied[有效说明 + 记忆 + Context + APPLIED]
```

[记忆维护](../src/pi_secretary/src/memory-maintenance.ts) 分别推进工作记忆摘要（`CompactionJob`）与承诺提取（`MemoryExtractionJob`），失败分段按保存的进度与退避策略补试。[Settings](../src/pi_secretary/src/settings.ts) 生效时会固定草稿与来源、暂停主会话与新任务领取（新输入继续排队、运行中任务可自然完成），在校验摘要与预算后原子激活新的 `UserInstructions`、`Consciousness` 与 `Context`。

World 事实变更是独立路径：通过 `memory_propose_change`（按 `world-admission-v1` 分层自动准入或非阻塞待审，并支持 `memory_undo_change` 版本安全补偿撤销）或 `POST world/changes` 在单笔 journal 事务直接提交，**不经过 Settings、不重建 Consciousness、也不唤醒主会话**；Settings 入口会拒绝任何非空的旧 World 编辑请求。逐来源完整维护证明、原文退出规则、容量配置及相关修复状态见[记忆与提示词](memory-and-prompts.md)与[World 记忆](world-memory.md)。

## 同步、提醒与通知

```mermaid
flowchart LR
  Timer[到期 WakeTimer] --> Input[FIRED + 唯一 TIMER Input]
  Input --> Host[主会话]
  Host --> Notice[Notification]
  Notice --> Push[PushDispatch / 渠道接受]
  Notice --> Feed[journal ChangeFeed]
  Feed --> Cache[客户端刷新数据并保存水位]
  Cache --> Presented[presented / 首次展示]
  Cache --> Read[read / 全局已读]
```

[wakeups](../src/pi_secretary/src/wakeups.ts) 在每次 pump 中交付到期定时器，启动后补交停机期间到期项；`TIMER` Input 携带原定时间、实际时间与迟到毫秒数，由主会话决定是否通知 Master。[SyncService](../src/pi_secretary/src/sync-service.ts) 基于 journal 事务提供持久游标与 SSE 推送，结合 `record` 增量更新与 `invalidate` 聚合刷新维护客户端视图。[通知服务](../src/pi_secretary/src/notification-service.ts) 分别记录每客户端首次展示与全局首次已读；[推送 worker](../src/pi_secretary/src/push-service.ts) 独立处理渠道派发、免打扰窗口与有界重试。

## 当前限制

- 定时唤醒依赖 Core 运行，整机睡眠或停机期间的到期项在恢复后补交。
- 推送采用最多 4 次的有界重试（at-least-once），渠道接受与客户端展示分开记录。
- 设备端实时观测、通用 Scheduler `EVENT` 订阅与远程 Touch 工具处于冻结状态（`#6`、`#11`–`#13`）。

容量、稳定请求、只读诊断与升级约束见[诊断合同](api/v1/diagnostics-contract.md)。
