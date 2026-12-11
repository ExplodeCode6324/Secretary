# 记忆与提示词

## 请求组成

主会话请求由 [main-system](../src/pi_secretary/src/main-system.ts) 组装以下材料：前四项保留在静态 system，第五、六项与当前来源 ID 放入受保护尾部的宿主轮次载体。

1. [基础说明](../src/pi_secretary/src/instructions.ts)（身份、Scope、任务委派、记忆、反馈与沟通规则）。
2. 有效 `UserInstructions`（默认简体中文；Settings 接受最多 2000 Unicode 字符，空内容停用自定义部分）。
3. 派生角色画像 `<derived-world-profile>`（`SECRETARY_WORLD_PROFILE=on|off`，默认 `on`）。
4. 可用 Scope 列表（最多 64 项、8 KiB；共享笔记以最多 8 KiB 作为任务材料传递）。
5. 可选失败处置说明 `FAILURE_SYSTEM`（处理 `FAILED`/`CANCELLED` 反馈批次时注入）。
6. 自动 World 召回 `<world-recall-data>`（`SECRETARY_WORLD_RECALL=off|shadow|on`，默认 `shadow`；`shadow` 仅记录召回诊断而不注入正文）。

Host 领取输入批次时保存 `MainPromptSnapshot`，冻结本轮系统文本、召回诊断、工具声明与 Scope 快照；续跑与恢复沿用该快照。

[主会话工具](../src/pi_secretary/src/main-tools.ts)共 15 项。

- **Scope**：`scope_import`、`scope_query`
- **任务**：`task_propose`、`task_query`、`task_control`
- **记忆**：`memory_state`、`memory_update`、`memory_candidate_resolve`、`memory_search`、`memory_read`、`memory_propose_change`、`memory_undo_change`
- **唤醒**：`schedule_wakeup`、`cancel_wakeup`
- **沟通**：`MasterInteract`

[执行提示词](../src/pi_secretary/src/task-prompt.ts) 使用 `secretary.agent-task.v1` 结构，包含本轮目标、约束、验收项、`task_mode`（`default` / `strict`）、OS 沙箱隔离声明（`isolation.world_access=false`）、任务材料、Scope 与恢复回执；角色画像和 World 召回不会复制到 Task 提示包中，Task 如需额外背景材料由 Main 通过自身读取后显式传入。执行器工具包含 `guidance_receipt`、`submit_result`、`read`、`write`、`bash`、`request_decision`（支持 `kind` 分类）。摘要与 Settings 复用 [summary](../src/pi_secretary/src/summary.ts) 和 [settings-memory](../src/pi_secretary/src/settings-memory.ts) 的固定来源整理流程。

## 工作记忆与维护

`Consciousness` 保存当前工作记忆条目（`WorkItem`）、承诺账本与覆盖引用；`MemoryExtractionJob` 保存冻结来源、事件身份、分段进度与重试时间。`CHECKPOINT` 保存恢复上下文，`MODEL_REQUEST` 保存预算投影后的请求。

[普通维护](../src/pi_secretary/src/memory-maintenance.ts) 在满足以下任一条件且宿主空闲（`IDLE` 或 `CAPACITY_BLOCKED`）时触发：
- 累计 8 个已完成轮次，或首个未覆盖轮次已等待 60 秒（默认最小间隔 120 秒）；
- 存在未覆盖的 `feedback.delivered`（可不受最小间隔限制提前触发）；
- 当前上下文占用达到可用输入的 60%（强制阈值 80%，整理目标 30%）；
- 存在待运行或已到重试时间的 `MemoryExtractionJob`。

普通整理先恢复未完成的旧前缀，再推进至开始时捕获的已完成边界。期间新输入继续排队。摘要结果先保存再提交，提取按冻结来源独立推进，成功响应跨重启复用。摘要提交后，相关原文仍按完整周期及投影规则保留。`RECOVERY_BLOCKED` 状态拒绝显式 `compact`。

[MemoryCommitment](../src/pi_secretary/src/memory.ts) 保存稳定 ID、原文、状态、来源批次与处理凭证。当前代码中，自动关闭仅覆盖带有匹配 `TaskResult` 及同会话 `notification.presented` 证据的结果汇报类承诺；一般承诺需通过 `POST /api/v1/memory/commitments/{id}/resolve` 手动解决，或由主会话在当前轮用有来源增量关闭。

## 有来源的当前轮更新

主会话通过 `memory_state` 与 `memory_update` 两个正常工具读写事项和承诺权威。`memory_state` 按 ID、种类或状态有界读取权威（每页最多 20 项、16 KiB，游标绑定 revision，过期要求重读），不写记录、不刷新活动。`memory_update` 提交目标种类、目标 ID、预期 `target_revision`、变更类型（`create`、`progress`、`waiting`、`partial`、`complete`、`cancel`、`reopen`）、来源事件 ID、原文引文、解释、义务范围与剩余范围；宿主从持久工具操作派生操作身份，只接受本轮已领取输入的真实接受事件及其时间，Master 文本保持 `MASTER_UI` 来源，主会话回执记 `MAIN`，宿主任务投影记 `HOST`，不伪造 UI 来源。

工具结果返回已提交的权威状态、目标 revision、剩余范围与回执 ID；本轮冻结头部不改写，下一轮按已提交投影重建。头部最多渲染 12 个事项槽与 12 个承诺槽并共享 32 KiB，省略的目标用 `memory_state` 查询；`memory_projection` 记录总数、OPEN、已选与省略计数，`commitment_projection` 是有界投影而 `cs.commitments` 仍是完整权威。

摘要、提取与 Settings 统一经 [mergeMemoryCandidate](../src/pi_secretary/src/memory-state.ts) 合并当前权威：候选只能提出语义表述，不能覆盖冻结基线之后的终态、进展与活动；无法证明来源沿袭的候选保留为未决提案（提取记 `TARGET_LINEAGE_REQUIRES_MAIN_REVIEW`），不新建 OPEN 权威。[summary](../src/pi_secretary/src/summary.ts) 现为 `bounded-summary-v4`：已有主题必须沿用 `previous_items` 中的 `item_id`，新主题由宿主分配稳定 ID，来源时间取真实来源事件时间，无法证明时 `last_activity_at` 为 `null`。

请求上下文另存不可变记忆快照 `memory_snapshot_ref` 并记录 `current_authority_revision`；增量已提交而工具结果尚未落盘时，恢复重放已保存的结果并按快照重建请求，不重复提交回执。Settings 独占门禁期间延迟宿主投影，任务回执照常持久化，门禁解除后按回执幂等追赶。

复核修订：显式约束纠正使用 `constraint_retractions`（原约束、目标 ID、当前来源或 Settings 变更中的原文引文）；宿主校验引用并只移除明确撤回项，遗漏仍保留其他有效约束。无关终态不会阻止新主题或新承诺。摘要按来源顺序和 tier 排序，遗漏的无义务、无约束背景降为 MINIMAL，权威仍可查。达到准入容量时保留候选而不使整理失败；`memory_state view=proposals` 按页读取未决候选及来源引用（不是权威或当前指令），游标绑定候选内容。Task 来源接受事件保留用于校验，会话只显示一次可读反馈。

约束改写仅改变措辞时保留现有权威。新增约束使用带原文依据的 `constraint_additions`，纠正使用 `constraint_retractions`。未核实改写或达到条目限额的候选保留在 proposals 中，等待处置期间仍可重放和处理其他来源。宿主用 journal 序号识别晚于摘要或提取来源的终态更新，过期的新身份保持未决。之后的新来源仍可正常准入。

## 完整维护周期与有限修复

`MaintenanceCycle` 绑定摘要或 Settings owner，冻结来源身份、范围和基线权威。摘要覆盖用于调度摘要，完整处理证明用于判定新退出。Settings `APPLIED` 发布新指令与限制，同时在 `Context.raw_context` 保留未合格原文及其顺序和工具协议组。必要驻留内容超出预算时，Main 进入 `CAPACITY_BLOCKED`，仍可使用 owner 控制。

`memory_state view=proposals` 提供稳定提案与周期 ID。Main 的 `memory_candidate_resolve` 要求当前 `CLAIMED` Master Input 明确命名提案、动作和适用的目标及约束值。认证 owner 可通过[维护控制](api/v1/README.md#owner-维护控制)显式选择 `link_current`、`reject`、`defer` 或 `adopt_into_authority`。宿主记录决定并独立查验冻结原文、版本与幂等键。`defer` 使提案保持未决。

约束 `replace_constraint` 在一次操作中删除指定旧值、加入有原文依据的新值并记录撤回，全部修改共享同一预期目标 revision。提交后的条数上限按操作前计算为 `max(16, 操作前条数)`。因此，已有 16 或 20 条的目标可在各自上限内原子替换。独立撤回后再次新增按当时条数重算上限。例如从 20 条减到 19 条后，独立新增的上限是 19 条。终态事项和权威总量限制仍受既有准入守卫约束。

普通提取方案最多 64 组。确定性 `COMPLETE_SOURCE_CAPACITY_BLOCKED` 或 `EXTRACTION_SEGMENT_LIMIT` 需要 owner 显式 `replan`，按原始 CAS 构建最多 4096 组的范围清单。每次调度最多处理 16 组，超长文本按原始 UTF-16 偏移切分并保留 1200 单元重叠。仅在来源、冻结依赖与成功前缀范围一致时复用已完成结果。边界含糊的引文保持待处置。`retry_merge` 重试已成功提取的本地合并，`repair_source` 按已核实的原始证据修复历史来源关联。

## 原文退出与历史找回

[selectInputProjection](../src/pi_secretary/src/input-projection.ts) 统一处理普通整理、Settings 与重启后的输入投影。新增退出要求可唯一识别的 `HANDLED` Input、覆盖该来源的完整周期证明、已追平的 PostgreSQL 检索水位，并遵守当前轮次、近期尾部与整个工具协议组的保护。近期原文保留窗口默认最多 12 条，还受可用预算 15% 与剩余整理目标约束。

已退出原文仍可通过 journal/CAS 找回。v2 回执绑定冻结的周期证明、保留窗口与已发布的前序回执。检索不可用时沿用已验证的历史退出并暂停新增退出。普通裁剪仍要求摘要覆盖就绪。完整处理按来源独立判定，较早未完成的来源可以与较晚已退出的来源同时存在。

| 工具 | 当前读取方式 |
| --- | --- |
| `memory_state` | 按 ID、种类或状态有界读取事项与承诺权威（每页最多 20 项、16 KiB，游标绑定 revision，过期要求重读），返回 revision、义务范围与来源关联；不写记录、不刷新活动 |
| `memory_update` | 提交有来源的创建、进展、等待、部分完成、完成、取消或重启，返回已提交状态、目标 revision 与回执；不改变 World 与任务执行状态 |
| `memory_search` | 查日志时使用 [PostgreSQL 字面子串检索](../src/pi_secretary/src/memory-search.ts)（`pg_trgm` + 单串 `ILIKE`），覆盖 Master 输入、最终回复、任务摘要与通知正文，按事件时间倒序返回最多 20 条（默认 10）；传入 `kinds:["fact"]` 时检索 World 事实 |
| `memory_read source=log` | 按 `event_id` 分片读取 journal/CAS 原文（Unicode 码点偏移，默认 2000、最多 4000，带 `next_offset` 与 `body_hash`）；不传 `event_id` 返回最近 20 条事件摘要 |
| `memory_read source=consciousness` | 读取当前工作记忆 |
| `memory_read source=world` | 按 `subject`（ID、名称、别名、`role:master`/`role:secretary`）、`predicate`、`topic`、`fact_id`、`history` 或 `catalog` 查询 World 事实，默认 20、最多 100，支持游标翻页 |
| `memory_read source=world_batch` | 按 `batch_id` 查询模型提案 World 批次的准入模式、审批、提交与撤销窗口状态 |
| `memory_read source=world_pending` | 列出全部活动未过期的待审 World 候选批次（供 Main 去重与核查，不进入有效视图） |
| `memory_propose_change` | 提交 1–20 条实体/事实变更、显式 `claim_kind` 及当前会话证据；按 `world-admission-v1` 分层自动提交或转入非阻塞待审，见[World 记忆](world-memory.md) |
| `memory_undo_change` | 凭真实有效 Master 文本证据对同会话已提交的 `AUTO_POLICY` World 批次执行版本安全补偿撤销（不撤销人工审批或 owner 直写批次）；遇后继新事实时返回结构化 `CONFLICT` 而不覆盖新事实 |

检索响应明确区分 `not_configured`、未迁移、重建中、故障与超时，水位落后时标记 `partial`。工具输出受本轮剩余预算约束，截断时返回 `truncated` 与续读偏移。

## 模型与维护重试

[durableStream](../src/pi_secretary/src/transport.ts) 对单次逻辑模型调用最多发送 3 次，默认退避 2 秒、10 秒（服务端 `Retry-After` 更长时优先）。网络故障、超时、408/409/429/5xx 与过载错误触发重试；认证、参数、容量和取消直接终止。

[维护退避](../src/pi_secretary/src/model-retry.ts) 在首次摘要或提取失败后，按 5 分钟、30 分钟、2 小时最多自动补试 3 轮；认证、容量与来源错误停止自动补试。可通过 `POST /api/v1/session/compact` 重排摘要、`POST /api/v1/memory/extraction/retry` 重排失败提取集合，或通过 `GET /api/v1/memory`、`memory/summary`、`memory/commitments` 查询进度与内容。

## 容量与配置


| 环境变量 | 默认值或用途 |
| --- | --- |
| `SECRETARY_MAIN_CONTEXT_WINDOW` / `SECRETARY_MAIN_INPUT_TOKENS` / `SECRETARY_MAIN_OUTPUT_TOKENS` | 主模型容量上限覆写 |
| `SECRETARY_TASK_CONTEXT_WINDOW` / `SECRETARY_TASK_INPUT_TOKENS` / `SECRETARY_TASK_OUTPUT_TOKENS` | 任务模型容量上限覆写 |
| `SECRETARY_MAX_OUTPUT_TOKENS` | `4096`，普通回复输出目标 |
| `SECRETARY_COMPACTION_OUTPUT_TOKENS` / `SECRETARY_COMPACTION_RETRY_OUTPUT_TOKENS` | `16384` / `32768`，首轮与重跑摘要输出目标 |
| `SECRETARY_TOOL_GROWTH_RESERVE` | `4096`，工具结果增长预留 |
| `SECRETARY_CONTEXT_SAFETY_TOKENS` / `SECRETARY_CONTEXT_SAFETY_RATIO` | `max(2048, 5% × C)` |
| `SECRETARY_COMPACTION_TARGET` / `SECRETARY_COMPACTION_THRESHOLD` / `SECRETARY_COMPACTION_FORCED_THRESHOLD` | `0.30` / `0.60` / `0.80` |
| `SECRETARY_RECENT_INPUT_MAX_COUNT` / `SECRETARY_RECENT_INPUT_BUDGET_RATIO` | `12` / `0.15`（合法范围 `0–100` / `0–0.25`） |
| `SECRETARY_MEMORY_UPDATE_TURNS` / `SECRETARY_MEMORY_UPDATE_SECONDS` / `SECRETARY_MEMORY_MIN_INTERVAL_SECONDS` | `8` / `60` / `120` |
| `SECRETARY_WORLD_PROFILE` / `SECRETARY_WORLD_RECALL` | `on`（`on\|off`） / `shadow`（`off\|shadow\|on`）；不改变 Settings 指纹 |

上述预算与维护参数（除 World 开关外）计入 [Settings 运行配置指纹](../src/pi_secretary/src/settings.ts)，变更时通过 Settings 重建切换生效。

## 唤醒输入

[schedule_wakeup](../src/pi_secretary/src/wakeups.ts) 接受带显式时区的未来时间及最多 4 KiB 说明，最多 100 个 `PENDING`。到期提交 `producer=TIMER` 的 Input，正文含原定时间、实际时间、`late_by_ms` 与说明。`TIMER` 在队列、重放、摘要和承诺提取中保持非 Master 来源身份。

## 当前已知缺陷与修复计划

以下条目对应 [#119](https://github.com/ExplodeCode6324/Secretary/issues/119) 串行修复队列中的已知缺陷与处理状态：

- **有效容量计量失真（[#123](https://github.com/ExplodeCode6324/Secretary/issues/123) 修复）**：当前仅用 UTF-8 字节上界估算输入，未结合真实 provider token usage 修正预算，也未在全链路观测中清晰区分模型目录窗口与按角色生效窗口。
- **事项身份漂移、活动时间失真与一般承诺难关闭（[#124](https://github.com/ExplodeCode6324/Secretary/issues/124) 修复）**：本轮已实现有来源的事项与承诺权威、稳定身份、真实活动时间与只读观察，见上文“有来源的当前轮更新”；在线证据与验收仍属后续工作包，未合并、未部署。
- **普通维护与原文退出（[#147](https://github.com/ExplodeCode6324/Secretary/issues/147)）**。候选实现提供逐来源完整周期证明、分阶段恢复与显式 owner 修复。实施复核与真实模型验收状态见[本轮修复记录](fix/fix_20261211_issue147_maintenance_cycle.md)。
- **日志召回单一且普通维护未接入双源（[#144](https://github.com/ExplodeCode6324/Secretary/issues/144) 修复）**：`memory_search` 日志查询目前仅做单串 `ILIKE` 时间倒序匹配，缺少多词词汇排序、来源展开与按范围确定性分页枚举；World recall 默认 `shadow`；普通 Consciousness 维护尚未读取 World 与原始 Log。
- **缺少固定周期双向回源对齐（[#145](https://github.com/ExplodeCode6324/Secretary/issues/145) 修复）**：当前仅在有新输入、反馈或容量压力时增量维护，尚无固定时间周期的双向对齐机制在无新输入时核验旧状态并从 World/原始日志中查漏。
- **其他边界**：无 PostgreSQL 或索引未追平时暂停新增原文退出；容量校验适配 `openai-completions` 与 `openai-responses`；`FIRED`/`CANCELLED` 唤醒历史尚未清理；向量检索与更广历史治理登记在 [#130](https://github.com/ExplodeCode6324/Secretary/issues/130)。

容量、稳定请求、只读诊断与升级约束见[诊断合同](api/v1/diagnostics-contract.md)。
