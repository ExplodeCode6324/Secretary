# 数据模型

存储与提交机制见[架构：数据与提交](architecture.md#数据与提交)和[系统不变量](invariants.md)，World 事实模型见[World 记忆](world-memory.md)，PostgreSQL 检索与历史表定义见[数据库参考](database.md)。逐字段结构定义见[内部字段索引](data/README.md)，客户端公开合同见 [Core API v1](api/v1/README.md)。

图片附件的导入账本、预算与撤回合同见[本地图片附件](api/v1/attachments.md)。

容量、稳定请求、只读诊断与升级约束见[诊断合同](api/v1/diagnostics-contract.md)。

## Task 逐项证据

[TaskProposal](data/TaskProposal.md) 可冻结每项的 [AcceptanceChecks](data/AcceptanceChecks.md)。执行器的 [CriterionAssessment](data/CriterionAssessment.md) 保留在结果详情。`pointers` 指向产物相对路径、正式材料范围或 Operation ID。宿主独立核对后在 [TaskResult](data/TaskResult.md) 保存 [CriterionResult](data/CriterionResult.md)，绑定 Task、Execution、结果 ID、有效提案与结果详情 SHA-256。每条 [CheckReceipt](data/CheckReceipt.md) 保存实际谓词、结果、原因及可用的 [CheckEvidence](data/CheckEvidence.md)。产物和材料证据绑定内容摘要和十进制字节数字符串。操作证据绑定参数摘要、状态及可用的回执版本。

持久行记录交付时判定与 `checked_at`。只读 `CriterionView` 通过 `delivery_status` 保留该判定，通过 `status` 和 `observed_at` 表示本次观察。重读发现证据失效时降级受影响行。工作区副本的改写使当前文件判定失效，仍可报告可读交付版的历史判定。详见[逐项结果与证据 API](api/v1/README.md#逐项结果与证据)。

RFC 回执沿用 [Operation](data/Operation.md) 的 `receipt` 引用和 `operation.result` 事件。回执以 `EXTERNAL` 来源绑定 provider、规范查询、URL、起止时间、状态及搜索命中链。`raw_ref` 指向保留的响应字节，成功读页另有 `text_ref`，指向按 `rfc-pre-v1` 提取的正文。两者为独立 CAS 对象。已知失败保留状态与受限原始字节供对账。

`rfc_page` 核验证据绑定搜索与读取操作、网页结果事件、提取版本和正文摘要。正文按文档顺序解码并以 LF 连接各 pre 块。比对时忽略结构可识别的页眉页脚并折叠 Unicode 空白，按区分大小写的字面值取第一处命中。`start/end` 是 UTF-8 半开字节区间，`offset/end_offset` 是 Unicode 码点半开区间，均指向保存的同版正文。核验与回读重查原始响应、正文和链路，缺失或退役状态按当前留存返回。见[字段定义](data/CheckEvidence.md)和[回读方式](memory-and-prompts.md#原文退出与历史找回)。

## 有来源的事项与承诺状态

普通事项的权威状态保存在新增的 `MemoryItemState` 记录中（按稳定 `item_id` 记录会话、生命周期与完整 `item`），每次有来源增量同时写入一条 `MemoryDeltaReceipt`（`operation_id`、`payload_hash`、目标、预期与实际 revision、来源事件、`semantic_at`、执行者与变更类型）。两者都是既有 Store/journal 合同内的附加记录，不做外部存储迁移，旧记录无需回填即可继续读取。

`Consciousness.items` 与新增可选的 `commitment_projection`、`memory_projection` 是提交时确定性选取的有界投影，`Consciousness.commitments` 仍是承诺的唯一权威账本。投影省略不删除权威，完整集合按稳定 ID 通过主会话只读工具与 owner 诊断读取。

`WorkItem` 与 `MemoryCommitment` 新增可选 `revision`（旧记录视为 1）、`progress`、`obligation_scope`、`residual_scope`、`source_event_ids`、`last_source_sequence`、`last_operation_id`、`last_receipt_id`、`semantic_at` 与 `interpretation`。`last_activity_at` 允许 `null`：无法证明历史来源时间时保持未知，摘要整理、检查与改写都不制造活动。

逐字段定义见 [MemoryItemState](data/MemoryItemState.md)、[MemoryDeltaReceipt](data/MemoryDeltaReceipt.md)、[WorkItem](data/WorkItem.md) 与 [MemoryCommitment](data/MemoryCommitment.md)，行为约束见[系统不变量](invariants.md)与[记忆与提示词](memory-and-prompts.md)。

旧版嵌入事项首次收缩投影时，完整数组保存在不可变的 `legacy_items_ref` 中；单项权威记录覆盖该快照，避免丢失被省略的事项，也不批量回填数千条记录。已超过 512 KiB 的旧承诺账本仍可关闭或有界更新已有义务，单次增长最多 16 KiB；新建增长继续受准入限制。

## 冻结来源与读取回执

`SourceRef` 绑定数据域、World genesis、合同版本、来源种类、事件或事实 ID、revision、journal 水位与 payload hash。读取另报原件的 `body_hash`、Unicode 码点偏移、续读位置、来源关系及当前状态。事件序号用于 Log 枚举，journal 序号用于历史快照、索引水位和版本关联。

`MainPromptSnapshot.recall_ref` 保存自动召回的查询、选取、原件读取与注入元数据。`CompactionJob.supplement_ref` 以及 `SettingsApplication.supplement_ref` 指向独立 CAS 回执，记录冻结的范围、分页、原件散列、已读切片和未读位置。补充回执不扩展完整周期清单的原文覆盖。旧记录可缺少这些字段，恢复按其已冻结的计划解释。

## Main 布局与调用身份

[MainPromptSnapshot](data/MainPromptSnapshot.md) 以 loop ID 为记录 ID，绑定会话与布局 2。`memory_snapshot_ref` 指向冻结的 Consciousness 源，`memory_message_ref` 指向独立的渲染消息。`CHECKPOINT` [Context](data/Context.md) 保存当前有效的同一对引用及保护边界。`MODEL_REQUEST` 保存同轮发前投影、来源检查点和 `request_budget.generation_policy`（见 [GenerationPolicy](data/GenerationPolicy.md)）。最终参数、分段与驻留证据关联至 `model.payload`，再由 `call_id` 关联响应。

[ModelCall](data/ModelCall.md) 的 `request_slot_id` 是私有的业务槽位摘要，涵盖 Scope、loop、用途、代次和转录身份或显式业务请求键。`logical_key` 再绑定转录摘要、预算策略和有效生成量。恢复先在同 loop 查槽，再校验存档请求、角色、策略与 Main 布局；旧记录可缺这些新字段，归档读取保留其时点。活动请求缺少新身份时拒绝发送。

工作记忆宿主 marker 校验会话、属主、版本和内容摘要。历史无标记头还需同会话 Main Context 中的首个非 system 消息及修订证据。真实同文 Input 或身份存疑的内容留在投影中。原始记录、快照与旧诊断按原样保留。

## 完整周期与退出回执

[MaintenanceCycle](data/MaintenanceCycle.md) 记录在既有 Store/journal 中，支持按会话、owner 和状态查询。不可变清单保存来源身份、原文引用、提取键与范围，`base_authority_ref` 冻结语义依赖。完成证明绑定提交序号、owner、必要提取的快照与提案处置证据。历史 v1 [覆盖快照](data/InputCoverageSnapshot.md) 和[退出回执](data/InputProjectionReceipt.md) 保持原有解释。新 v2 快照引用周期证明，v2 回执引用会话内已发布的前序回执，沿用已验证的历史退出。写入新记录或 v2 结构后，回退须恢复升级前完整快照。

有普通 HOST 文本候选时，v2 回执引用 v3 覆盖快照。`environment_input_ids` 只列当次投影中唯一出现的已处理原件。候选还须匹配当时已发布的完整周期证明，且对应来源无需提取。退出仍按每份快照的合格来源减去该次保留集合，沿已发布的回执链累计。v1 和 v2 覆盖快照不推断 HOST 退出。无需迁移历史记录。旧版无法解释 v3 快照，回退需恢复升级前完整快照。

## 独立对齐记录

[AlignmentSchedule](data/AlignmentSchedule.md) 绑定会话、数据域、genesis、策略、配置版本和时间锚点，引用在办作业、最近作业和已发布轮转。[AlignmentJob](data/AlignmentJob.md) 保存当前段的冻结引用、调用、保存的响应、候选、首错、恢复、替代及发布引用。[AlignmentSweep](data/AlignmentSweep.md) 保存发现代次、冻结 journal/event 边界、游标和覆盖计数。[AlignmentFinding](data/AlignmentFinding.md) 以来源血缘与规范语义识别跨轮发现，分列前向核验、处置与修复回执。

选取、读回、判断、前向检查及发布证据使用独立 CAS 引用。[AlignmentPublication](data/AlignmentPublication.md) 绑定发布事务和同帧 finding 与 delta receipt；修复需通过同帧前序 journal 边界校验。历史 `MemoryDeltaReceipt` 可缺少新增字段，对齐回执保留 `origin=ALIGNMENT`、`alignment_finding_id` 与 `payload_ref` 以核验发现和共享 v2 增量。World 通过独立准入保留自己的操作和回执。

Alignment 记录独立于 `MaintenanceCycle` 与 PostgreSQL `mem`。新增原文退出仍需普通摘要覆盖、原文完整处理证明与已追平的检索水位，并通过 `HANDLED`、近期保留和工具组守卫。独立审阅水位参见[对齐诊断](api/v1/diagnostics-contract.md#固定周期对齐观察)。
