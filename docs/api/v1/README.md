# Core API v1

Core 为本机 owner 提供命令、查询与增量同步接口。[操作表](operations.json)共登记 115 个端点（75 GET / 40 POST），[JSON Schema](schema.json)、[OpenAPI 3.1](openapi.json) 与 [TypeScript DTO](../../../src/pi_secretary/src/api/contracts.ts) 定义公开合同。[CoreClient](../../../src/pi_secretary/src/core-client.ts) 封装端点发现与请求调用；[样例](examples.json)与 [Swift 解码示例](decode-examples.swift)展示字符串精度、Unicode 与扩展字段处理。

## 连接与认证

启动方式见[运行手册](../../operations.md)。服务监听 `127.0.0.1` 动态端口，数据目录下的 `core-endpoint.json`（权限 `0600`）记录地址、Bearer token、`instance_id` 与运行模式。`owner` 与 `data_domain_id` 跨重启保持，`instance_id` 每次启动刷新。

请求携带 `Authorization: Bearer <token>`，可选 `X-Secretary-API-Version: 1`，`Host`（及存在时的 `Origin`）须与发现地址一致。认证产生 `local-owner` 主体，`ClientRegistration` 登记客户端身份。全部路由统一使用 `/api/v1` 前缀。

## 命令与回执

POST 使用 `application/json`（上限 1 MiB）并携带 UUID `request_id`。`owner`、路径与规范化 body 绑定唯一请求意图：相同 ID 与载荷幂等返回原回执，载荷变化返回 `409 REQUEST_CONFLICT`。HTTP `202` 表示受理已落盘，通过 `GET requests/{id}` 查询回执，由关联业务资源跟踪进度。

短命令在单笔事务内提交 `ApiCommand` 与首次领域变更（通常保持 `ACCEPTED`，无变化记录 `NO_CHANGES`）。长命令状态依次为 `QUEUED → RUNNING → COMPLETED|UNKNOWN`；重启续跑未开始的 `QUEUED`，中断的 `RUNNING` 转为 `UNKNOWN` 并按领域回执对账。`memory/extraction/retry` 为短命令，在后台继续补提。

| 响应状态 | 客户端处理 |
| --- | --- |
| `400/404/409/410/413/422` | 受理前拒绝；遇 `REQUEST_CONFLICT` 保留原 ID 的既有回执 |
| `202` | 保存回执并按关联资源跟踪进度 |
| 超时、断连、`5xx` | 先以原 `request_id` 查询回执对账；确认 `NOT_FOUND` 且本地无受理/`UNKNOWN` 记录时再以原 ID、路径与 body 重投 |
| `401/403` | 核对 token、Host 或 Origin 后重试 |

## 查询、分页与内容

成功响应格式为 `{api_version:"1",data:...}`，错误为 `{api_version:"1",error:{code,message}}`。`revision`、事件 `sequence` 与字节长度编码为十进制字符串，数量与 `limit` 为有界整数，时间戳采用 UTC ISO 8601。助理显示名经去首尾空白后展示；为空时投影为 `Secretary`，显式配置的小写 `secretary` 保留原拼写。

普通列表默认 30 条、上限 100 条；cursor 绑定实例、筛选条件与稳定键，`CURSOR_EXPIRED` 时重新载入。执行详情查看不会自动延长 HOT 留存，续留需显式调用 `POST executions/{id}/viewed`。

| 内容资源 | 读取方式 |
| --- | --- |
| `timeline` / `timeline/around` | 上限 200 条、单页 1 MiB；`around` 按 `message_id` 或 `event_id` 定位；默认附带短推理预览，`streaming=true`/`thinking=true` 展开流式正文与完整推理 |
| `messages/{id}/content` | 沿 `next_cursor` 按 Unicode 标量边界分页读取正文与推理 |
| `operations/{id}` | `display` 包含 `parameters`/`stdout`/`stderr`/`reason`（首段上限依次为 16/32/32/4 KiB，详情上限 256 KiB）及 `content_version`、`truncated`、`next_cursor` |
| `operations/{id}/content` | 按 `part` 与 `cursor` 续读（每段最多 32 KiB、响应最多 256 KiB） |
| `artifacts` / `artifacts/{id}/content` / `messages/{id}/artifacts` | 按相对路径或消息 ID 查元数据，按 `artifact_id` 下载经 SHA-256 校验的固定 CAS 字节 |

`Operation` 公开投影移除 shell 内部环境、program 入口路径与内部 CAS 路径，保留业务字段与裁定说明（[operation-display](../../../src/pi_secretary/src/operation-display.ts)）。消息投影可附带 `source_kind`、`source_event_id`、`outcome`、`preview_availability` 及直接关联业务 ID。

## 业务资源总览

| 资源组 | 覆盖端点与用途 |
| --- | --- |
| 会话与消息 | `assistant`、`assistant/profile`、`messages`、`session`、`session/compact`、`session/resume`、`inputs/{id}/withdraw` |
| 任务与浏览 | `tasks`（含 `POST tasks/{id}/mode`）、`task-requests`、`executions`、`task-browser`（列表、locate、suggestions、resolve、详情与消息末尾读取） |
| 范围、授权与裁定 | `scopes`、`authorizations`、`authorization-rules`、`decisions`（含 `kind` 分类）、`operations`（含 `verify-write` 与 `resolve`） |
| 记忆与设置 | `settings`、`memory`、`memory/summary`、`memory/commitments`、`memory/extraction/retry` |
| World 记忆 | `world/catalog`、`world/facts`、`world/pending`、`world/batches`、`world/batches/{id}`、`POST world/batches/{id}/undo`、`world/changes`、`world/preview` |
| 待办与关联 | `attention`、`failures/{id}`、`related`、`activities/{id}` |
| 通知、唤醒与推送 | `notifications`、`wakeups`、`push-targets`、`push-dispatches` |
| 系统与附件 | `requests/{id}`、`clients`、`core`、`core/stop`、`admin/programs`、`admin/authorization-rules`、`admin/world/migrate`、`attachments` |

`Settings` 仅处理 `UserInstructions` 草稿与应用（校验 `expected_revision`），拒绝任何非空旧 World 编辑。World 变更通过 `POST world/changes`（1–20 条变更）直接单帧提交；`GET world/pending` 与 `GET world/batches` 查询活动待审与近期批次，`POST world/batches/{id}/undo` 执行版本安全补偿撤销；`POST world/preview` 仅接收 `{text}` 返回只读召回预览。任务、执行与任务浏览 DTO 统一暴露持久 `task_mode`（`default`/`strict`、`task_mode_source`、`task_mode_revision`）、`waiting_kind`（`NONE`/`DECISION`/`AUTHORIZATION`/`UNKNOWN_EFFECT`）与可选 `external_session`（外部会话续跑与原生 `resume_command` 交接句柄）。

## 事项与承诺状态读取

`GET memory/summary` 的事项返回 `state`、`revision`、`progress`，`updated_at` 在无可证来源时间时为 `null`；`GET memory/commitments` 返回 `source_event_ids`、`revision`、`progress` 与 `last_activity_at`。`POST memory/commitments/{id}/resolve` 由宿主在同一事务内写入 `consciousness.master_resolved` 事件与 `MASTER_UI` 回执。owner 只读的 `GET diagnostics/memory` 与 `GET diagnostics/memory-receipts` 提供有界权威状态、来源引用与回执历史，字段与游标语义见[诊断合同](diagnostics-contract.md)。

## 回复终态、推理预览与产物交付

- **异常空回复**：`length`/`error`/`aborted` 分别投影为 `truncated`/`failed`/`interrupted`（`incomplete=true`），正常空 `stop` 与纯工具回复省略；`length` 在实时与历史活动中均标记 `truncated`。
- **推理预览（`thinking_preview`）**：可选 `{text, truncated}` 字段，按原序连接非空未 redact 的推理片段并保留前 20 个扩展字素簇（超长补 `…`，JSON 编码上限 4 KiB），不返回签名。显式展开 `thinking=true` 时每片最多 4,999 UTF-16 单元 / 28,000 JSON 字节，单消息分片上限 64 KiB。预览与正文保留原始模型文本，终端渲染前需自行转义控制字符。
- **暂态预览容量**：Main 最多保留 8 个预览；Task 最多保留 32 个预览、合计 1 MiB 文本；每个最多 128 块与 32,768 UTF-16 单元。redaction 会撤销已保留推理并推进 revision。
- **产物交付（`messages/{id}/artifacts`）**：`submit_result` 支持最多 32 个相对路径产物，每个非空路径须配一条说明（单条上限 2000 字符、总计 64 KiB，标记为 Task 模型自述 / `NOT_VERIFIED`）。产物元数据同时返回 CAS 快照信息与源工作目录当前状态（`current_path`、`current_state`、`observed_at`）。`GET messages/{id}/artifacts` 每页最多 20 条、128 KiB。

## Master 待办事项（attention）

`GET attention?view=master` 按不可变发起时间与序号倒序聚合未过期审批、待回答问题、未处置执行失败、未处置初始化失败与 `RESULT_UNKNOWN` 事项，附带全量计数、`version`、`as_of` 与 `valid_until`。

`GET failures/{failure_key}` 查询精确失败详情（执行失败键 `EXECUTION:<id>`，初始化失败键 `TASK_INIT:<task_id>:<episode_sequence>`）。`POST messages` 可携带 `failure_action: {failure_key, expected_revision, action: "REDO" | "DISMISS"}`（空正文、无附件），原子提交 `Input`、`FailureHandling` 与回执：`REDO` 授权主会话按原要求接续原任务，`DISMISS` 仅清除提醒。`Execution.failure` 返回失败分类、原因与关联授权/操作状态。

## 任务身份、流式阅读与精确执行指导

### 任务身份与精确查找

创建任务时 `TaskCommand.title_candidate`（上限 1,024 UTF-8 字节）为可选建议名称；Core 为每个任务分配全数据域唯一的不可变 NFC 标题（上限 64 码点 / 256 字节）和永久 `execution_round`。任务接续禁止传入非空 `title_candidate`（`TITLE_ON_REUSE_NOT_ALLOWED`）。

- `GET task-browser/locate?selector_kind=title|id|auto&selector=...`：按精确标题或唯一 ID 前缀定位，`auto` 遇歧义报错。
- `GET task-browser/suggestions?selector_kind=auto&selector=...&limit=20`：返回带标题、状态及近期执行轮次的补全建议。
- `GET task-browser/resolve?selector_kind=title&selector=...&execution_round=<N>&purpose=browse|guidance`：只读解析为精确不可变 ID 与当前版本；`guidance` 用途会过滤已结束、取消中、`PROGRAM` 与 `RESULT_UNKNOWN` 目标。

### 逐项结果与证据

`POST /api/v1/task-requests` 保留 `acceptance` 字符串数组，Main 的 `task_propose` 使用 `acceptance_criteria`。两个入口均可传 `acceptance_checks`。每组用 `id` 绑定本轮 C 编号，可指定 `coverage: full|partial`（缺省 `partial`）。请求最多 100 组，每组 1–8 条必需检查，检查数组合计最多 32 KiB UTF-8 JSON。仅文件或字段存在的规则不得标为 `full`。见 [API Schema](schema.json) 和[内部验收检查](../../data/AcceptanceChecks.md)。

例如，验收项 C1 要求交付 `report.json` 且自有顶层字段 `total` 等于数字 42，可在任务请求中加入以下字段。

```json
{
  "acceptance": ["Deliver report.json with numeric total 42"],
  "acceptance_checks": [{
    "id": "C1",
    "coverage": "full",
    "checks": [{"kind": "json_equals", "path": "report.json", "field": "total", "value": 42}]
  }]
}
```

文件谓词支持 `artifact_exists`、`text_contains`、`json_object`、`json_field` 和 `json_equals`，仅对本执行登记的相对路径及交付字节检查。`material_contains` 读取有效提案中 `M1` 等正式材料。`operation_stdout` 只核对本执行的精确 `command`、`stdout` 和 `timeout`（秒，缺省 120）及持久回执，证明范围限于该次命令与输出。执行命令仍通过 Task 的 `bash`、持久模式和既有授权。

`GET /api/v1/tasks/{id}`、`GET /api/v1/executions/{id}` 和 `GET /api/v1/tasks/{id}/executions` 的 `result.criterion_results` 共用 Main 查询的只读观察。`VERIFIED` 要求肯定自评、完整客观覆盖且全部必需检查通过。明确未满足或已知检查失败为 `UNMET`，仅肯定自评为 `CLAIMED`，部分覆盖、缺来源、检查出错和待 Master 判断均保留 `NOT_VERIFIED`。执行 `outcome` 与整体 `verified_by` 独立于行状态。

以 `delivery_status`、`checked_at` 和 `checks[].predicate` 引用交付版；以 `status`、`reason`、`uncovered` 和 `observed_at` 表述当前观察。改写或删除工作区文件可使当前结论退回待核验，仍可按版本陈述原交付。无结果时读取 `waiting_kind` 与可用的 `verification_blockers`。退役执行仅提供允许的历史定位。查询按请求共享 32 MiB 证据读取预算和独立的 16 MiB 当前文件散列预算。响应上限 256 KiB，按整行省略并返回 `criterion_results_omitted` 与 `criterion_results_unavailable_reason=RESPONSE_BYTE_LIMIT`；执行列表沿原游标续页。

旧版无逐项证据的结果在提案可读时返回 `LEGACY_NO_EVIDENCE`，`delivery_status` 与 `checked_at` 均为 `null`。提案不可读时可返回 `criterion_results_unavailable_reason=PROPOSAL_UNAVAILABLE`。新增字段可能被旧版严格 DTO 拒绝。新增规则参与请求指纹及失败要求比对；REDO 保留原要求。接续省略验收数组时可沿用最新有效父执行的规则；替换验收数组却省略规则会清除原规则。每轮重新核验。

#### #127 读取来源范围

IETF 研究使用 AGENT 提案的 `rfc_page_contains` 谓词，例如在 `acceptance_checks` 的 C1 组中加入检查 `{"kind":"rfc_page_contains","query":"HTTP Status Codes","text":"429 status code indicates"}`。仅提交明确获准公开的标题词组。query 长度最多 80 字符，只允许 ASCII 字母、数字和空格，去除两端空格后以字母开头。Core 合并连续空格并保留大小写。每个有效提案只接受一个规范化 query，text 为 1–256 Unicode 码点的非空白原文锚点。两个提案入口使用相同校验，PROGRAM 不接受此谓词。

该谓词为执行器提供 `rfc_search` 和 `rfc_read`，派发仍通过持久任务模式与操作授权。Task 用 `{"kind":"operation","operation_id":"<read operation ID>"}` 提供一个同执行的读取指针。检查独立复核搜索、命中、读取和 CAS。按执行和有效 `proposal_version` 查询结果。`checks[].evidence` 的 `kind=rfc_page`、`source=EXTERNAL` 给出 URL、读取与搜索操作 ID、结果事件 ID、提取器版本、正文 SHA-256 和字节长度。命中时有 UTF-8 字节区间 `[start,end)` 和 Unicode 码点区间 `[offset,end_offset)`，均定位保存的正文。Main 可按 `event_id` [回读正文](../../memory-and-prompts.md#原文退出与历史找回)。

已作为正式提案材料传入的来源仍使用 `material_contains`，证据给出 `material`（如 `M1`）、`content_version`、`bytes` 与可用的 UTF-8 半开字节区间。两类检查均应结合 `checks[].outcome`、`coverage`、`uncovered` 和原始研究要求判断。命中只证明该版本原文含有指定文字，解释和可信度需另行判断。严格 DTO 读者需支持新增的谓词、证据、规则动作与内建规则 ID。

### Task 流式阅读

SSE 为 Task 预览推送独立元数据帧（上限 64 KiB，含 epoch/version、精确 task/execution/ModelCall/attempt 与状态，不含正文），不受 Main 暂态体积影响。客户端按 `position=latest` 拉取最后一页任务消息，正文末尾接口暴露 `body_offset`/`body_length`/`thinking_offset`/`thinking_length`（每区上限 32,768 UTF-16 单元），`persistence=transient` 与 `preview_status` 区分暂态与落盘内容。

### 精确执行指导（#103）

`POST executions/{execution_id}/guidance` 接收 `{request_id, task_id, text}`，目标须为当前数据域内未结束的 AGENT Execution。单条上限 16,384 UTF-8 字节，单次执行累计最多 64 条、65,536 字节（超限返回 `413`）。受理同事务写入 `Guidance`、一次 Master 知情 Input 与回执；Main 通过 `task_control(action=guide)` 共用同一领域服务。

`GET guidance/{id}` 与 `GET executions/{id}/guidance` 查询原文、来源与状态推进：`SENT`（已持久受理）→ `RECEIVED`（宿主已注入持久 checkpoint）→ `GUIDED`（真实模型请求返回合法 `ADOPTED` 回执）。已受理指导会阻断旧在途响应并进入下一次模型请求；模型未处理直接触发 `GUIDANCE_NOT_PROCESSED` 失败，合法冲突则转为去重 `DecisionRequest`（`required_answerer=MASTER` 时 Main 不可代答）。`WAIT_AUTH` 期间收到指导仍等待审批，批准后退役旧未启动操作并重新规划；`authorization` 详情附带 `guidance_warning`。

## Scope、导入事务、工作区与授权

- **Scope 管理**：`POST scopes` 创建 `DIRECTORY`（绑定已有物理根，`notes_path` 默认 `.secretary/NOTES.md`，`default_write` 默认 `allow`）或 `NONE` Scope；修改与归档需传 `expected_revision`。省略或 `null` 的 `scope_id` 归入虚拟 `Shared` 分组。
- **主会话 Scope 导入**：主会话通过 `scope_import` 提交引用本轮 Master 事件的导入提案，生成 24 小时有效的一次性精确 `scope.import` 审批（`DIRECTORY` 导入默认 `default_write=ask`，不支持记忆规则或通配符）。审批通过后在单笔 journal 事务内原子写入授权消费、revision 1 Scope、`Operation` 回执与 `ENVIRONMENT` 结果 Input。`scope_query` 查询活动 Scope 与本会话导入状态。
- **工作区投影**：任务详情、执行/结果视图与任务浏览返回 `scope_kind`（`SHARED`/`NONE`/`DIRECTORY`）、`scope_name` 与 `workspace_info`（宿主机绝对 `path`、`root_kind`、`location=CORE_HOST`、`availability=planned|verified|unavailable`、`reason`）。
- **授权与效果裁定**：`POST authorizations/{id}/decision` 校验 `expected_revision` 与 `display_hash`，支持 `APPROVE`/`REJECT`/`REVOKE`；`APPROVE` 可附 `remember`（如 shell `{prefix_tokens:2,expires_at:null}` 或 write `{path_prefix:"src",expires_at:null}`）同事务生成持久规则，`POST admin/authorization-rules/{id}/disable` 停用规则。`POST operations/{id}/verify-write` 按绑定根核验写入，`POST operations/{id}/resolve` 裁定 `RESULT_UNKNOWN`（`APPLIED`/`NOT_APPLIED`/`PARTIAL`/`UNVERIFIED`）。

Task 执行落盘为 `CANCELLED` 时，同一事务将该执行仍在 `WAIT_AUTH` 或 `AUTHORIZED` 的未派发 `file.write`、`shell.run`、`program.run`、`rfc.search` 和 `rfc.read` 操作置为 `CANCELLED`，并关闭其未使用审批。因执行指导而被取代的操作，其未使用审批也会关闭。待批或已批未用的审批更新为 `REVOKED`，已到期则为 `EXPIRED`。关闭后提交新的 `APPROVE` 会被拒绝，即使携带 `remember` 或使用当前 revision。已创建的长期规则按其有效期和独立停用接口管理。

RFC 操作沿用授权端点。`POST admin/authorization-rules` 可按 `rfc.search` 或 `rfc.read` 创建精确规则，`resource` 为规范完整 URL。`parameters` 使用搜索的 `{query}` 或读页的 `{hit_id,query}`（按此键序），也可传精确 `constraints.parameter_hash`。一次性审批分别应用于搜索与读页。`default` 内建规则 ID 为 `builtin:task-default-rfc`。用 `operations/{id}` 查询操作状态与目标，用逐项结果定位正文事件。

## 增量同步、通知与唤醒

1. 客户端先调 `GET sync/cursor` 取初始水位 `S`，加载业务资源后用 `GET sync/changes?after=S` 追平，再连接 `GET sync/stream`（SSE）。
2. `cursor` 绑定 `owner_id`、事务 `sequence` 与 journal `digest`；历史分叉或换域返回 `409 RESYNC_REQUIRED`。
3. `changes` 每页最多检查 100 笔事务、响应上限 256 KiB；事务整笔交付，超限转为类别 `invalidate`。SSE 每笔事务推送 `event: change`（含新 cursor `id`），每 5 秒发送心跳注释，每连接待写缓冲 512 KiB、最多 8 条并发流（[sync-service](../../../src/pi_secretary/src/sync-service.ts)、[sync-stream](../../../src/pi_secretary/src/sync-stream.ts)）。
4. `notifications` 返回全局通知（列表正文上限 2 KiB、详情 64 KiB）；`notifications/{id}/presented` 按客户端记录首次展示，`notifications/{id}/read` 记录全局首次已读。
5. `wakeups` 提供查询与 `PENDING` 项取消，创建由主会话 `schedule_wakeup` 工具完成。推送详见[服务端推送](push.md)，本地图片附件详见[本地图片附件](attachments.md)。

## 后续合同演进与当前限制

- 通知正文仅提供有界内联文本，暂无独立正文分页端点；`wakeups` 暂无公开创建端点。
- `ConditionResult` 支持 `reason_code` 与 `error_fingerprint`，区分 `UNKNOWN` 诊断（[#124](https://github.com/ExplodeCode6324/Secretary/issues/124)）。承诺终态语义见[记忆与提示词](../../memory-and-prompts.md)。

历史版本验证记录见[API 验证](verification.md)与[同步验收](issue9-verification.md)。

容量与请求证据通过[只读诊断合同](diagnostics-contract.md)提供。`GET core` 的 `capabilities.diagnostics` 声明实时诊断 v4。概览与调用提供可选角色生成策略，调用返回可得的实发生成和推理参数、停止原因及用量。`GET diagnostics/alignment` 以独立能力 v1 查询周期、审阅、发现和修复证据。分页、历史读取及四种覆盖水位见[诊断合同](diagnostics-contract.md#固定周期对齐观察)。

## owner 维护控制

`POST /api/v1/memory/maintenance/control` 使用本机 owner Bearer 认证与标准命令回执，Main 为 `CAPACITY_BLOCKED` 时仍可调用。普通周期的通用字段为 `request_id`、`cycle_id`、`expected_cycle_revision`、`expected_memory_revision`、`action`、`source_quote` 和 `note`。同键同意图沿用已受理回执，同键不同意图或过期 revision 会被拒绝。字段结构见 [Schema](schema.json) 和[操作清单](operations.json)。

提案动作 `link_current`、`reject`、`defer`、`adopt_into_authority` 需要 `proposal_id` 和冻结来源的原文引文。涉及现有目标时带 `target_id`、`target_revision`。`adopt_into_authority` 通过 `authority_action` 指定创建事项或承诺，或增加、撤回、原子替换约束。原子替换提交 `old_constraint` 与 `value`。owner 显式决定由宿主记录，独立于候选原文的来源核验。

修复动作 `replan`、`retry_merge`、`repair_source` 需要 `extraction_job_id` 与 `expected_job_revision`。可从[维护诊断](diagnostics-contract.md#完整维护与实际退出观察)读取周期、阶段和下一动作。

同一 POST 的 `action=abandon_model_call` 供本机 owner 封存结果未明且业务已停止的 Main、Task、Summary 或 Extraction 调用。提交 `ModelCallAbandonCommand`，使用调用诊断给出的 `expected_call_revision`、`request_sha256`，并明确提交 `acknowledge_unresolved_debit=true`。请求字段、业务状态和处置回执见[运维说明](../../operations.md#结果未明的模型调用)。

同一 POST 的 `action=retry_alignment` 仅限本机 owner，使用独立的 [AlignmentRetryCommand](schema.json)。所有分支都带新 UUID `request_id`、非空 `note`、当前 `alignment_job_id` 和 `expected_job_revision`。涉及调用时另带 `call_id`、`expected_call_revision` 和 `request_sha256`（ModelCall 的 request）。版本为整数，摘要为原件的小写十六进制 SHA-256。分支字段互斥，不混入普通周期字段。

中断或终局拒绝对账用 `mode=reconcile_interruption`。必须显式提交 `acknowledge_unresolved_debit=true`，并用私有台账核对 `payload_event_id`（对应的 model.payload 事件）与 `payload_sha256`（最终请求体）。仅当该调用尚无已提交的 payload 事件时，两者都填 null。操作回执和决定事件保留未决扣费确认。请求只指定最后一次尝试。宿主核对整条尝试链及可用的 HTTP 证据。客户端不得在此分支自报状态或提交拒绝正文。

无调用的本地阻塞用 `mode=retry_local`，省略调用和 payload 字段。已有成功响应但本地校验阻塞时用 `mode=resume_saved`，加上 `response_sha256`，省略 payload 字段。只恢复原作业的本地校验。

首个尝试的余额不足专用核验省略 `mode`，必须提供 `payload_event_id`、`payload_sha256`、`http_status`（402）、`rejection_body`（完整 UTF-8 拒绝正文，最多 4096 字节）及 `rejection_sha256`。正文仅接受 JSON error 对象，code 和 type 均为 `insufficient_balance_error`，message 含 `request_id: <UUID>`，param 省略或为 null。

成功受理返回 202，`resource_ids` 包含作业与 Operation。替代时还包含新作业和调度，封存悬空调用时包含该 ModelCall。用相同参数和原 `request_id` 获取同一回执，或从诊断核对 `replaced_by`。身份、版本或证据冲突须重新核对。受理时不派发，后续工作由正常调度决定。前置条件和旧记录边界见[运维说明](../../operations.md#固定周期对齐的配置与排查)。
