# 结构化数据字段索引

由 `npm run docs:generate` 从运行时 JSON Schema 生成。逐字段说明包括继承字段；required 表示必须出现，nullable 是否允许 null 由类型/组合约束决定。完整条件约束见各页引用的 Schema。

这里是内部持久化/领域合同，客户端 DTO 另见 [API v1](../api/v1/README.md)。Schema 是结构校验来源，TypeScript contracts.ts 是生成类型。使用方式见 [数据模型](../data-model.md) 和 [状态与调度](../state-machines.md)。

所有持久化记录由 Store.shape 校验，普通请求与嵌套定义由调用点 shape/shapeDefinition 或宿主逻辑校验。`record_type + id` 定位记录，revision 用于版本检查，ObjectRef 用 SHA-256 引用不可变原件。

运行源码：[contracts.schema.json](../../src/contracts/contracts.schema.json)、[contracts.ts](../../src/pi_secretary/src/contracts.ts)、[Store](../../src/pi_secretary/src/store.ts)。

| 定义 | 字段数 | 说明 |
| --- | ---: | --- |
| [ID](ID.md) | 0 | 宿主产生的 UUID；模型不可冒充宿主或 Master 身份。 |
| [Time](Time.md) | 0 | UTC RFC3339；时区意图在 Trigger.timezone 另存。 |
| [Digest](Digest.md) | 0 | 已保存原始字节 SHA-256 小写十六进制。 |
| [RelativePath](RelativePath.md) | 0 | 相对 data_root 或 workspace_root；运行时拒绝绝对路径、..、符号链接越界。 |
| [HostState](HostState.md) | 0 | Host 状态由领域模块推进，见 docs/state-machines.md |
| [InputState](InputState.md) | 0 | 状态枚举对应 src/state_machine/catalog.json 的 Input |
| [CallState](CallState.md) | 0 | Call 状态由领域模块推进，见 docs/state-machines.md |
| [CompactionState](CompactionState.md) | 0 | Compaction 状态由领域模块推进，见 docs/state-machines.md |
| [PlanState](PlanState.md) | 0 | Plan 状态由领域模块推进，见 docs/state-machines.md |
| [ExecutionState](ExecutionState.md) | 0 | 状态枚举对应 src/state_machine/catalog.json 的 Execution |
| [RetentionState](RetentionState.md) | 0 | Retention 状态由领域模块推进，见 docs/state-machines.md |
| [OperationState](OperationState.md) | 0 | 状态枚举对应 src/state_machine/catalog.json 的 Operation |
| [AuthorizationState](AuthorizationState.md) | 0 | 状态枚举对应 src/state_machine/catalog.json 的 Authorization |
| [DecisionState](DecisionState.md) | 0 | Decision 状态由领域模块推进，见 docs/state-machines.md |
| [FeedbackState](FeedbackState.md) | 0 | Feedback 状态由领域模块推进，见 docs/state-machines.md |
| [NotificationState](NotificationState.md) | 0 | Notification 状态由领域模块推进，见 docs/state-machines.md |
| [WorldCommandState](WorldCommandState.md) | 0 | WorldCommand 状态由领域模块推进，见 docs/state-machines.md |
| [ProgramState](ProgramState.md) | 0 | Program 状态由领域模块推进，见 docs/state-machines.md |
| [TaskMode](TaskMode.md) | 0 | Task 执行模式：仅支持 default 或 strict。 |
| [TaskModeSource](TaskModeSource.md) | 0 | Task 执行模式的来源。 |
| [DecisionKind](DecisionKind.md) | 0 | 决策请求分类：普通信息缺失、外部条件确认、引导冲突或需 Master 决定。 |
| [WaitingKind](WaitingKind.md) | 0 | 执行当前等待分类，明确区分普通决策、权限授权与未知效果。 |
| [ExternalSession](ExternalSession.md) | 5 | 外部 Agent 或支持续跑的 PROGRAM 会话交接句柄，仅用于 Execution 续跑与原生 resume 交接。 |
| [WorldClaimKind](WorldClaimKind.md) | 0 | Main 声明的 World 变更来源分类；宿主独立核验真实来源事件与授权边界。 |
| [WorldAdmission](WorldAdmission.md) | 10 | World 变更准入结构化审计记录。 |
| [ObjectRef](ObjectRef.md) | 4 | 不可变对象引用；必须校验内容散列。 |
| [Scope](Scope.md) | 3 | 日志定位：main 至少 session；task 必须 task 与 execution；跨域见语义校验。 |
| [Message](Message.md) | 5 | 逻辑消息；provider 扩展块由原始 context 对象保留。 |
| [EvidenceRef](EvidenceRef.md) | 2 | World Model 证据引用；同时定位原始事件与字节。 |
| [Provenance](Provenance.md) | 7 |  |
| [Precondition](Precondition.md) | 4 | 运行前提只引用已登记检查器，禁止运行模型提交的表达式。 |
| [ConditionResult](ConditionResult.md) | 7 |  |
| [Trigger](Trigger.md) | 9 |  |
| [FeedbackPolicy](FeedbackPolicy.md) | 5 |  |
| [ExecutorSpec](ExecutorSpec.md) | 5 |  |
| [Session](Session.md) | 16 | 逻辑主会话；状态变化由宿主单写，进程停止仍保留。 |
| [Input](Input.md) | 18 | 外部输入；工具返回不创建此对象。 |
| [Context](Context.md) | 35 | 不可变完整 CHECKPOINT 用于恢复；MODEL_REQUEST 使用完整归一化请求预算通过容量检查后才允许发送。 |
| [ModelCall](ModelCall.md) | 22 | 模型传输生命周期；完整响应保存后才解析工具请求。 |
| [WorkItem](WorkItem.md) | 23 | 事项不等于任务；未履行且无人承接的事项不退出。 |
| [Consciousness](Consciousness.md) | 22 | 当前工作记忆；全部摘要提交与原文承接集合一次保存。 |
| [CompactionJob](CompactionJob.md) | 26 | 固定范围摘要任务；新增输入不纳入覆盖集合。 |
| [TaskProposal](TaskProposal.md) | 27 | 主会话只提出任务；不接受 authorized、grant 等模型声明。 |
| [TaskPlan](TaskPlan.md) | 29 | id 即 task_id；先保存计划再建幂等目录，agent 在可执行时由 dispatch 拉起。 |
| [Execution](Execution.md) | 35 | 执行生命周期与短期留存是独立维度；终结历史不可回到 RUNNING。 |
| [Dispatch](Dispatch.md) | 20 | Scheduler -> worker 固定分派；重复 attempt_id 返回既有回执，不重新起进程。 |
| [WorkerReceipt](WorkerReceipt.md) | 15 | PID 仅线索；核对 worker_instance/attempt，不能凭 PID 判断同一进程。 |
| [Checkpoint](Checkpoint.md) | 18 | 宿主保存原 context + 接续说明；恢复不执行历史工具。 |
| [Artifact](Artifact.md) | 6 |  |
| [TaskResult](TaskResult.md) | 18 | 完整结果先可查询，再反馈简要结论；PARTIAL/UNKNOWN 不意味着执行已结束。 |
| [Feedback](Feedback.md) | 19 | 短结论与执行引用；主会话读到时详情已保存。 |
| [DecisionRequest](DecisionRequest.md) | 19 | 普通决定通过 TaskControl；授权走独立接口。 |
| [ActionScope](ActionScope.md) | 6 |  |
| [Operation](Operation.md) | 21 | 最终 gate 的单位；权限、取消、对象版本在此核验。 |
| [AuthorizationRequest](AuthorizationRequest.md) | 17 | host/scheduler 私有记录，模型不可提交批准状态。 |
| [ApprovalCommand](ApprovalCommand.md) | 8 | 仅已认证 Master UI 可调用；身份取服务端 session，不能从 body 信任。 |
| [AuthorizationRule](AuthorizationRule.md) | 13 | 手工确认的持续规则，主会话无写入口；每次操作匹配当前 revision。 |
| [SafetyRule](SafetyRule.md) | 11 | 只能收紧执行条件；不能生成授权或改变未知停止要求。 |
| [ProgramRegistration](ProgramRegistration.md) | 19 | 人工登记；dispatch 固定 revision+code digest，更新不改历史。 |
| [Notification](Notification.md) | 13 | 主会话普通通知；独立于授权 UI 展示。 |
| [OperationLogRecord](OperationLogRecord.md) | 14 | 逻辑原始日志；MAIN/TASK 并列，不替代任务查询状态。 |
| [ArchiveManifest](ArchiveManifest.md) | 11 | 退出 Scheduler 前完整性检查；归档不删除长期历史。 |
| [WorldChange](WorldChange.md) | 21 | 主会话或登记来源提案；SQL 内不保存授权范围。 |
| [WorldCatalogChange](WorldCatalogChange.md) | 17 | 实体登记、名称修订、无有效状态引用时停用，以及不可变来源登记。模型提案经过授权后进入统一设置生效流程；谓词目录由迁移维护。 |
| [WorldCommand](WorldCommand.md) | 10 | 跨 JSON journal / PG 的桥接状态；PG commit receipt 才证明已写。 |
| [WorldQuery](WorldQuery.md) | 9 | memory_read 的 World Model 查询分支；游标绑定筛选与快照。 |
| [WorldFact](WorldFact.md) | 13 |  |
| [WorldReadResult](WorldReadResult.md) | 8 | 空结果不自动解释为事实不存在；CONTESTED 全部候选可查询。 |
| [CommandReceipt](CommandReceipt.md) | 8 | 入口幂等回执；同 request_id 不同 hash 返回冲突。 |
| [RuntimeConfig](RuntimeConfig.md) | 12 | 复核默认值见 demo_design/DECISIONS.md，参数不等于 BrainStorm 最终结论。 |
| [TaskQuery](TaskQuery.md) | 8 | DETAIL 成功且 execution 仍 HOT 时刷新留存；LIST 不刷新。 |
| [TaskControlCommand](TaskControlCommand.md) | 8 | 普通任务控制；无 APPROVE 授权操作。 |
| [MemoryReadRequest](MemoryReadRequest.md) | 10 | MemoryUtil 统一读入口；WORLD 需 world_query，其余分支必须为空。 |
| [MemoryReadResult](MemoryReadResult.md) | 10 | 读取只读，不更改 authority 或引发异步新输入。 |
| [TaskQueryResult](TaskQueryResult.md) | 10 | RETIRED 不复活旧执行，返回历史引用。 |
| [ProgramInvocation](ProgramInvocation.md) | 10 | 程序 stdin JSON 协议；stdout 输出结果，stderr 过程日志；超大内容写文件并由宿主收录。 |
| [ProgramResult](ProgramResult.md) | 11 | 必须校验登记 result_schema；退出码 0 不足以证明业务成功。 |
| [Mutation](Mutation.md) | 5 | 服务端加载 snapshot 后按 object_type 校验并执行状态 guards；revision 必须 +1。 |
| [JournalTransaction](JournalTransaction.md) | 10 | 单写事务，frame 原始 payload 字节 checksum 外包；同帧全生效或全不生效。 |
| [MemoryCommitment](MemoryCommitment.md) | 18 |  |
| [UserInstructions](UserInstructions.md) | 7 | 当前有效的 Master 说明；UI 先保存草稿，完整摘要并重建 context 后与应用状态一次提交。 |
| [MainPromptSnapshot](MainPromptSnapshot.md) | 17 |  |
| [SettingsDraft](SettingsDraft.md) | 6 | Master 待应用修改；payload 为 SettingsPayload，不是有效设置。 |
| [SettingsApplication](SettingsApplication.md) | 18 | 固定批次的设置应用；数据库提交后必须完成重建才可继续主会话。 |
| [WorldEdit](WorldEdit.md) | 20 |  |
| [SettingsPayload](SettingsPayload.md) | 3 |  |
| [CommitmentSourceBatch](CommitmentSourceBatch.md) | 4 | 宿主绑定的新承诺来源批次；必须与指定持久化 owner 的事件集合和边界完全一致。 |
| [ExtractionRecovery](ExtractionRecovery.md) | 20 | 历史提取恢复记录，仅保留读取旧 journal；生产路径不再创建。 |
| [RecoveryBinding](RecoveryBinding.md) | 13 |  |
| [RecoveryRequest](RecoveryRequest.md) | 14 |  |
| [CoreIdentity](CoreIdentity.md) | 6 |  |
| [AssistantProfile](AssistantProfile.md) | 6 |  |
| [ClientRegistration](ClientRegistration.md) | 7 |  |
| [ApiCommand](ApiCommand.md) | 13 |  |
| [MemoryExtractionJob](MemoryExtractionJob.md) | 32 | 冻结的承诺提取来源与有界维护重试；独立于摘要覆盖水位。 |
| [WorkScope](WorkScope.md) | 12 |  |
| [InputCoverageSnapshot](InputCoverageSnapshot.md) | 0 |  |
| [InputProjectionReceipt](InputProjectionReceipt.md) | 0 |  |
| [WakeTimer](WakeTimer.md) | 13 | 主会话持久定时唤醒；FIRED 与唯一 TIMER Input 同事务提交。 |
| [PushTarget](PushTarget.md) | 12 |  |
| [PushDispatch](PushDispatch.md) | 15 |  |
| [AttachmentBinding](AttachmentBinding.md) | 6 |  |
| [Attachment](Attachment.md) | 10 |  |
| [AttachmentImport](AttachmentImport.md) | 12 |  |
| [FailureAction](FailureAction.md) | 3 |  |
| [FailureHandling](FailureHandling.md) | 20 |  |
| [Guidance](Guidance.md) | 21 | Durable exact-execution guidance; independent sent, received and adopted milestones. |
| [GuidanceInjection](GuidanceInjection.md) | 13 | Host-only injection provenance. A queued message is not reception or model consumption. |
| [GuidanceReceipt](GuidanceReceipt.md) | 15 | Append-only validated disposition from the actual durable model request and response. |
| [WorldEntity](WorldEntity.md) | 11 |  |
| [WorldAssertion](WorldAssertion.md) | 21 |  |
| [WorldGenesis](WorldGenesis.md) | 10 |  |
| [ScopeImportProposal](ScopeImportProposal.md) | 6 |  |
| [ScopeImportParameters](ScopeImportParameters.md) | 5 |  |
| [MemoryItemState](MemoryItemState.md) | 8 |  |
| [MemoryDeltaReceipt](MemoryDeltaReceipt.md) | 20 |  |
| [MaintenanceCycle](MaintenanceCycle.md) | 26 |  |
| [MaintenanceControlArguments](MaintenanceControlArguments.md) | 16 |  |
| [AlignmentDue](AlignmentDue.md) | 5 |  |
| [AlignmentLane](AlignmentLane.md) | 0 |  |
| [AlignmentSourceRef](AlignmentSourceRef.md) | 8 |  |
| [AlignmentSchedule](AlignmentSchedule.md) | 21 |  |
| [AlignmentSweep](AlignmentSweep.md) | 23 |  |
| [AlignmentJob](AlignmentJob.md) | 34 |  |
| [AlignmentFinding](AlignmentFinding.md) | 28 |  |
| [AlignmentPublication](AlignmentPublication.md) | 17 |  |
| [AcceptanceCheck](AcceptanceCheck.md) | 0 |  |
| [CriterionChecks](CriterionChecks.md) | 3 |  |
| [AcceptanceChecks](AcceptanceChecks.md) | 0 |  |
| [EvidencePointer](EvidencePointer.md) | 0 |  |
| [CriterionAssessment](CriterionAssessment.md) | 4 |  |
| [CheckEvidence](CheckEvidence.md) | 0 |  |
| [CheckReceipt](CheckReceipt.md) | 4 |  |
| [CriterionResult](CriterionResult.md) | 14 |  |
| [GenerationPolicy](GenerationPolicy.md) | 14 |  |
