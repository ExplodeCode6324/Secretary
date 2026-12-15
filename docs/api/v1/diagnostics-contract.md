# 容量与只读诊断合同

在线诊断以 Core HTTP 为权威，离线快照脚本沿用相同字段口径。诊断读取不触发维护、重试、任务推进或新日志提交。

## 版本与权限

所有路由沿用本机 owner Bearer token 与回环地址边界。`GET /api/v1/core` 的 `capabilities.diagnostics`、全部实时诊断响应及调用列表的各调用使用 `diagnostics_schema_version="4"` 与 `capability_version=4`。journal/event 水位与摘要共同标识一次已提交观察。`capabilities.diagnostics` 和对齐路由另报 `alignment_capability_version=1`。Memory、Recall 与 Maintenance 的各自能力仍为 v1。Task 无权访问诊断端口、World 或 Store。

归档读取器按快照自身的 v3/v4 版本解析。v3 只提供当时记录的证据。只支持 v3 的消费者应显式拒绝 v4，实时接口没有隐式降级。v4 调用详情的 `request_evidence.reference` 使用 `content_version`、`bytes`（十进制字符串）和 `media_type`，旧 `sha256` 字段对应 `content_version`。

```text
GET /api/v1/diagnostics/overview
GET /api/v1/diagnostics/calls?role=main&limit=50
GET /api/v1/diagnostics/calls/:id
GET /api/v1/diagnostics/tasks/:id
GET /api/v1/diagnostics/executions/:id
GET /api/v1/diagnostics/memory?kind=commitment&state=OPEN&limit=20
GET /api/v1/diagnostics/memory-receipts?id=<target_id>&limit=50
GET /api/v1/diagnostics/maintenance?state=PENDING&limit=20
GET /api/v1/diagnostics/recall?kind=main&limit=20
GET /api/v1/diagnostics/recall?id=<owner_id>&view=observations
GET /api/v1/diagnostics/recall?id=<owner_id>&view=requests
GET /api/v1/diagnostics/alignment?view=jobs|sweeps|findings
```

调用分页支持 `role`、`purpose`、`execution_id`、`loop_id`，每页最多 200 条。游标绑定过滤条件、会话与首屏调用集合边界；新增调用不会使游标失效，各页按自身水位报告该集合的最新状态。边界损坏或过滤改变返回 `STALE_OR_INVALID_CURSOR`。请求原文只留在私有 CAS，API 仅返回引用、统计与 hash，不提供原文下载路由。

调用列表和详情可为新策略下结果未明的 Main、Task、Summary 或 Extraction 返回 `outcome_unknown`，包括已封存的调用。`expected_call_revision` 和 `request_sha256` 对应当前调用修订与存档请求摘要。`abandonment_operation_id` 为已提交的封存 Operation ID，尚无处置时为 null。owner 命令的前置条件见[运维说明](../../operations.md#结果未明的模型调用)。

## 容量与 usage

概览对 Main、Task、Summary、Extraction 和 Alignment 分别提供首档空输入试算。调用 `budget` 提供目录窗口与输出上限、有效窗口、可用输入及各项预留。`requested_output_tokens` 保留选中档的原请求，`effective_output_tokens` 是收窄后的额度。

可选 `budget.generation_policy` 为 `version=1`。记录 `tier`、首档和重试配置、部署窗口、输入驻留上限、角色和业务生成上限、`requested_reasoning`、`adapter_reasoning`、`reasoning_fallback` 与有序 `reduction_reasons`，并以 `reasoning_token_limit=unsupported` 表示独立硬限能力。`policy_id` 绑定模型、端点、适配配置与实际角色策略。Main 策略还标记 `memory_layout_version=2`。

调用详情与列表可从关联最终 `model.payload` 给出 `wire_generation.output_field`、`output_tokens`、`thinking_type` 和 `reasoning_effort`。`output_field` 对应 `max_tokens`、`max_completion_tokens` 或 `max_output_tokens`。`stop_reason` 来自 Pi 响应证据，保留 `length` 等结果。缺失参数或响应证据对应 `null`。实际字段和策略配置可逐调用比对。

`usage.prompt_tokens` 是已核计输入总量，即 Pi 的 `input + cacheRead + cacheWrite`。`usage.output_tokens` 是总生成，`usage.reasoning_tokens` 是其中的推理。缺失、迟到、畸形、矛盾或未完成响应的用量按证据保留 `null`，明确观测到的零值可报告。

最终 wire 请求仅在同一存活调用链、相同策略和配置且完整消息前缀精确匹配时复用经 provider prompt 核验的用量。模型、工具、设置、早期消息或布局变更以及恢复时回退到保守估算。发前 `Context` 预算不可变，最终计量及回退原因以关联 `model.payload` 为准。本地 tokenizer 包络是估计，仍须保留安全余量和 provider 超限证据。

## 稳定前缀与来源

静态 system 保留指令、稳定画像与 Scope。布局 2 将唯一冻结工作记忆放在已完成历史之后、宿主轮次载体与真实输入之前。当前来源 ID、动态召回和故障动作放入宿主轮次载体。快照冻结内容与来源，恢复校验轮次、真实领取输入和保护边界。只有通过身份或历史证据核验的宿主材料才从历史投影排除，同名或同文的真实输入保留。工作记忆 v2 头省略 bookkeeping revision，宿主 marker 保留版本。旧 v1 头的历史识别规则见[数据模型](../../data-model.md#main-布局与调用身份)。

证据块按实际序列化属性与消息顺序记录，不宣称 provider 内部缓存布局。缓存仅是观察指标，无统一命中率门槛。`exited_input_ids` 只说明相邻真实请求中的来源差异，不能单独证明维护提交、来源覆盖或永久退出。

`prefix_match_bytes` 是相同 4096 字节分块 hash 验证出的前缀下界，不能解释为 provider 缓存长度。`usage.validation` 区分 `provider_prompt_checked`、`sdk_only` 和 `unavailable`；SDK-only 历史记录不能验证 SDK 已归一化掉的原始计数错误。

维护概览分别返回最近 50 项摘要和提取任务及总数。旧调用若没有显式角色，报告 `unknown`，不会出现在 `role=main` 结果中；消费者可取消角色过滤读取历史。

## 事项与承诺状态观察

owner 只读路由 `diagnostics/memory` 返回 `memory_state_capability_version=1`、当前 `consciousness_revision`、总数与游标；每个目标给出种类、ID、`state`、`progress`、`revision`、`projected`（是否进入当前有界投影）、`last_activity_at` 与 `semantic_at`、来源事件及其 actor、类型与时间、来源引用、`linkage`（`sourced` 或 `legacy_unresolved`）、任务 ID 与最近回执。`diagnostics/memory-receipts` 按目标或会话分页返回 `operation_id`、actor（`MAIN`、`MASTER_UI` 或 `HOST`）、变更、预期与实际 revision、来源事件与 `semantic_at`。

每页最多 20 个目标、100 条回执；游标失效返回 `STALE_OR_INVALID_CURSOR`，非法过滤返回 `INVALID_QUERY`。响应不含来源正文，查询不写记录、不刷新活动、不调用留存，也不触发维护或任务推进。

对齐修复通过可空的 `origin` 和 `alignment_finding_id` 关联目标与回执。已提交的历史修复回执为 `actor=HOST`、`origin=ALIGNMENT`，字段补丁以 `field_patch` 标识。历史缺字段仍可读取。

## 后继扩充与升级

`#124` 增加事项事件、来源和版本，`#147` 增加完整维护阶段与退出资格，`#144` 增加召回观察，`#145` 增加独立对齐诊断。`#189` 在实时 v4/4 上增加可选生成诊断字段，历史原记录按各自版本读取。benchmark `#7` 的现役只读消费者采用新预算与布局合同，`#125` 负责联调，正式评分仍属 benchmark `#8`。

预算策略与系统提示词变更会改变 Settings runtimeHash。本轮把五角色有效配置及 Main 布局纳入指纹。升级前核对原运行中的活动调用、Main 和 Settings，使用[运行手册](../../operations.md#备份与升级)的成套备份与恢复流程。空闲旧域首次切换时排队记忆重算。

## 完整维护与实际退出观察

`GET /api/v1/diagnostics/maintenance` 在全局 v4 下继续返回 `maintenance_capability_version=1`，仅投影普通 `MaintenanceCycle`（owner 为 `CompactionJob` 或 `SettingsApplication`）。可按 `state` 或 `id` 过滤，每页最多 20 个周期。游标绑定会话、过滤条件、epoch 和已提交 journal 水位，提交后旧游标返回 `409 STALE_OR_INVALID_CURSOR`。结果提供摘要、提取与合并阶段、必要键及关联、提案处置、首错、来源完整性、摘要与完整处理边界及下一动作。未知计数返回 `null`。连续处理边界保留先前空洞，较晚完整来源仍可独立判定新退出资格。

`processing_completion.verified` 表示周期证明与来源均通过核验。新退出资格还受输入状态、保护区及检索水位约束。`actual_exit` 则观察同会话 Main 最终 `model.payload`，最新请求可提供 `resident_input_ids`，与其关联的前一 Main 请求均有证据时才报告 `exited_input_ids`。缺少前一请求时退出差异为 `null`，无法观察最新请求时状态为 `unavailable`、观察为 `unknown`。来源或证明损坏时，下一动作优先为 `OWNER_SOURCE_REPAIR`，表示应恢复可核验的原始证据。已完成周期保持不可变，`repair_source` 仅适用于符合该命令前置条件的未完成或失败周期。此路由只读。

`actual_exit` 只反映请求间的驻留变化。判定普通退出须排除 `hard_inputs` 与 `forced_groups` 中的移出。按会话与意图匹配 journal 的 `context.hard_limit_intent` 和 `context.hard_limit`。`basis` 区分 `HISTORY` 预览与 `MAIN_REQUEST` 完整请求。`over_30_tokens` 和 `over_35_tokens` 分别记录普通整理后估值超出对应可用输入比例向下取整的量，最低为零。`trimmed_tokens` 是追加裁剪前后估值之差，含指针开销。`target_reached` 对应普通目标，`hard_limit_reached` 对应 35%。`REACHED` 与 `UNATTAINED` 均结束本次判定，派发状态另查调用记录。

## 召回、原件读取与实际请求观察

`GET /api/v1/diagnostics/recall` 返回 `recall_capability_version=1`。默认 `view=owners`，可用 `kind=main|tool|maintenance` 或 `id` 过滤。ID 对应主会话提示快照、工具事件、整理作业或 Settings application。`view=observations` 与 `view=requests` 需要 ID。每页 1–20 条。游标绑定会话、epoch、过滤条件与已提交 journal 水位及摘要，失效返回 `409 STALE_OR_INVALID_CURSOR`。

响应包含 `session_id`、`view`、`status`、`total`、`next_cursor` 及条目的 `category`、`metadata` 与可空 `reference`。引用给出内容版本、字节数和媒体类型。现有读取证据包括有效模式、触发原因、查询 hash、范围、水位、来源引用、原件切片、Main 注入，以及维护来源、摘要进度与约束授权引用。嵌套列表最多 20 项，省略以 `metadata_truncated` 标记。来源状态反映记录当时的读取。源正文与私有请求仍保存在 CAS。

请求观察通过最终 wire 证据核验冻结载体、工具结果或补充材料。缺失证据记 `unavailable`，超过观察读取上限记 `capacity_unavailable`。命中、选取、原件读取和进入实际请求可分别核查。语义运用须依据答案或发布结果独立判断。诊断仅回读已提交证据，无检索、索引重建、模型调用或状态推进。

## 固定周期对齐观察

`GET /api/v1/diagnostics/alignment` 默认 `view=jobs`，也可查询 `sweeps` 或 `findings`。可按 `id` 及该视图允许的 `state` 过滤，`limit` 为 1–20，默认 20。仅选定的数组包含结果，按首次创建顺序分页。游标绑定会话、epoch、journal 序号及摘要、过滤条件和页位置。更换过滤、重启或提交后用新首屏恢复，失效返回 `409 STALE_OR_INVALID_CURSOR`。无效筛选返回 `INVALID_QUERY`，无效页长返回 `INVALID_LIMIT`，找不到指定 ID 返回 `404 NOT_FOUND`。

`schedule` 提供周期、配置版本、锚点、`next_due_at`、精确十进制 `next_due_ms`、待处理触发、合并计数及当前与上次作业。未配置返回 `not_configured`。这个 GET 即使跨越到期点也只回读已提交记录。

`coverage` 分列四种水位。`summary_covered_event_sequence` 是普通摘要的事件上界。`processing` 是完整处理的连续边界，保留早期空洞。`index` 是 PostgreSQL 检索索引水位。`alignment` 是最近已发布的独立审阅轮转，包含冻结上界、代次、下一路径、游标引用及各发现路径剩余计数。`reviewed_count`、`hole_count` 与有限样本描述选定范围。作业尚未发布的冻结选择见 `jobs[].selected.frozen`。索引不可观察时 `index.indexed_journal_sequence=null`，缺连续处理证明时 `processing.sequence=null`，尚无发布轮转时 `alignment=null`。

`jobs` 分列 `selected`、`reads`、`judgment` 及调用、请求、响应、首错与末错（允许的代码及摘要）、恢复、让出和替代关系。`reads.total` 计入各状态记录，`body_count` 只计携带正文及 hash 的 `ready` 或 `sliced`。`judged_ids` 可含宿主分类的撤回或派生记录。一处切片无法证明整源读完。明示空数组对应零。缺字段、CAS 不可读或单个观察 JSON 超过 16 MiB 时保留引用并返回 `null`。嵌套样本最多 20 项，附总数与截断标记。

调用诊断使用 `role=alignment` 和 `purpose=ALIGNMENT`，概览单独报告对齐预算。对齐调用不进入召回请求、普通维护或 Main 原文驻留／退出观察。实时和重放活动均使用 `kind=alignment`、`scope=maintenance`，终端显示为 memory 活动。

`findings` 给出来源与引文/范围摘要、目标、处置、完整前向核验范围及空洞、修复和 World 回执关联。经核验的 `publication` 给出事务序号、发现和回执关联，以及发布后首个有实测记录的同会话 Main 最终请求与响应引用 `first_later_main`。无证据为 `null`。引用只建立观察顺序，语义使用须独立检查实际答复或动作。请求、候选、异常、引文、World 结果正文与本地路径留在私有位置。

对齐独立删除已答问题时，`details.change` 为 `field_patch`，`details.field` 在 v1 中返回 `null`。通过 `details_ref`、`forward_ref` 和 `mutation_receipt_id` 对照私有证据核查具体操作和已提交结果。等待范围修复的 `details.change` 为 `waiting`。
