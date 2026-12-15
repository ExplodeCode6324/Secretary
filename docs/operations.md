# 运行手册

从仓库根目录执行命令，环境需要 Node.js ≥22.19、npm、Python 3 与固定 Pi 子模块。Task 子进程（`bash` 与登记 `PROGRAM`）由 Core 强制启用 OS 沙箱隔离 World/Store、宿主凭据与本机服务：macOS 使用 `/usr/bin/sandbox-exec`（Seatbelt），Linux 使用内核 Landlock LSM（ABI ≥ v1），不支持的平台或沙箱缺失时 fail-closed 返回 `TASK_SANDBOX_UNAVAILABLE`。World 事实持久化在本地 journal 与 CAS，PostgreSQL 用于历史日志检索与旧库一次性导入。

- **本机开发 / 通用实例**：直接调用 `core-cli.ts`、`tui-cli.ts` 与 `start-live.ts`（下文示例）。
- **唯一持久敏捷实例**：根目录 `npm start`、`npm stop`、`npm run core`、`npm run tui` 均路由至 `scripts/agile.mjs`（锁定 `data/core` 敏捷域），操作见[敏捷实例说明](agile-attention/README.md)。
- **隔离基准评测**：见独立仓库 [secretary-benchmark](https://github.com/ExplodeCode6324/secretary-benchmark) 及本仓库内的[旧版 benchmark CLI 说明](../test_case/online/benchmark/README.md)。

## 安装与启停

```sh
git submodule update --init --recursive
npm ci
node --import tsx src/pi_secretary/src/core-cli.ts start
node --import tsx src/pi_secretary/src/core-cli.ts status
node --import tsx src/pi_secretary/src/core-cli.ts attach
node --import tsx src/pi_secretary/src/tui-cli.ts
node --import tsx src/pi_secretary/src/core-cli.ts stop
```

以上命令默认使用 fixture 模型与 `.demo-data` 数据目录。`start` 启动后台 Core 或附着已有实例；`status`/`attach` 在无运行实例时退出码为 1，`stop` 无实例时退出码为 0。退出 TUI 不会停止后台 Core。[core-cli](../src/pi_secretary/src/core-cli.ts) 管理生命周期，业务操作通过 [CoreClient](../src/pi_secretary/src/core-client.ts) 或 [Core API v1](api/v1/README.md) 完成。

通过 `SECRETARY_DATA` 指定数据目录，各管理命令需使用相同的 `SECRETARY_DATA` 与 `SECRETARY_MODE`。数据目录下的 `core-endpoint.json`（监听地址、实例 ID、本机 token）与 `core.log` 权限均为 `0600`。

## 真实模型与数据库

[start-live](../src/pi_secretary/scripts/start-live.ts) 从凭据 JSON 读取独立的 `main`/`task` 密钥，固定使用 `deepseek` provider（默认模型均为 `deepseek-flash`）：

```sh
node --import tsx src/pi_secretary/scripts/start-live.ts
SECRETARY_MODE=live SECRETARY_DATA=.demo-data/interactive-live node --import tsx src/pi_secretary/src/core-cli.ts status
SECRETARY_MODE=live SECRETARY_DATA=.demo-data/interactive-live node --import tsx src/pi_secretary/src/tui-cli.ts
SECRETARY_MODE=live SECRETARY_DATA=.demo-data/interactive-live node --import tsx src/pi_secretary/src/core-cli.ts stop
```

wrapper 默认读取 `.demo-data/deepseek-credentials.json` 与 `.demo-data/interactive-live`。若需使用其他 provider，可直接带角色环境变量调用 `SECRETARY_MODE=live node --import tsx src/pi_secretary/src/core-cli.ts start`。已停用的 `opencode`/`opencode-go` 配置在 live 模式会报 `RETIRED_LIVE_PROVIDER`。

| 环境变量 | 用途 |
| --- | --- |
| `SECRETARY_DATA` / `SECRETARY_MODE` | 数据目录与运行模式（`fixture` / `live`） |
| `SECRETARY_CREDENTIALS_FILE` / `SECRETARY_RUNTIME_FILE` | `start-live.ts` 凭据 JSON / 本地运行配置 JSON |
| `SECRETARY_MAIN_PROVIDER` / `SECRETARY_TASK_PROVIDER` | 直接启动 Core 时的角色 provider |
| `SECRETARY_MAIN_MODEL` / `SECRETARY_TASK_MODEL` | 角色模型名 |
| `SECRETARY_MAIN_API_KEY` / `SECRETARY_TASK_API_KEY` | 角色 API 密钥 |
| `SECRETARY_PROVIDER` / `SECRETARY_MODEL` | 直接启动 Core 时的共享默认值 |
| `SECRETARY_DATABASE_URL` | PostgreSQL 日志检索与旧库迁移 DSN |
| `SECRETARY_MAX_WORKERS` | 并发执行槽上限（默认 `2`） |
| `SECRETARY_ALIGNMENT_PERIOD_SECONDS` | 独立对齐周期（正安全整数秒，默认未配置） |

`start-live.ts` 在默认目录会读取可选的 `.demo-data/live-runtime.json`（支持 `database_url` 与 `local_postgres_data`；环境 `SECRETARY_DATABASE_URL` 优先，未设时若配置了 `local_postgres_data` 则自动用 `pg_ctl` 拉起本地集群）。Core 启动时自动初始化 `mem` 日志检索表结构；`POST /api/v1/admin/world/migrate` 可重试初始化或导入。Core 停止时仅关闭连接，不停止 PostgreSQL。上下文与记忆参数见[记忆与提示词：容量与配置](memory-and-prompts.md#容量与配置)。

## 固定周期对齐的配置与排查

Core 启动时读取 `SECRETARY_ALIGNMENT_PERIOD_SECONDS`。未设置时显示 `not_configured`，已有作业和游标保留。无效值使启动返回 `BUDGET_CONFIG_INVALID`。变更配置后由同一数据域重启生效。#145 冻结的 5 秒周期只用于隔离测试，生产周期未配置，部署取值需另行验证。

用 owner `GET /api/v1/diagnostics/alignment` 核对配置版本、时间锚点、`next_due_ms`、待处理触发和当前作业，再按 `view=sweeps` 或 `view=findings` 查看审阅进度、空洞和待处置证据。查询仅观察已提交状态。返回 `409 STALE_OR_INVALID_CURSOR` 时从首屏重新查询。`STALE` 的替代关系和首错帮助区分正常重新核验与持续缺证。来源损坏时先保留证据并核对原始引用；一般维护的 owner `repair_source` 只处理符合前置条件的普通周期。 对齐路由没有重试写操作。结果不明的请求先对账，不能盲目重发。

排查到期登记异常时，在私有 journal 中查找 HOST 的 SYSTEM 事件 `alignment.due_registration_failed`，按时间和 `schedule_id` 与已提交调度核对。每个 App 连续故障期间记录首错一次，`error_digest` 保存错误的 SHA-256 摘要。事件写入失败时查 Core 的 stderr，那里会输出同一脱敏信息。恢复后用只读诊断核对下一到期边界和待处理触发，正常 pump 会续跑。

恢复时先启用周期，让正常调度核对当前作业和上个进程的请求。只有当前作业为 `FAILED` 且无下次重试时，本机 owner 才能通过[维护控制](api/v1/README.md#owner-维护控制)提交 `retry_alignment`。对照私有日志核对作业、请求、响应和供应商结果。保留未知扣费和原槽，禁止重发原请求。

关停、超时、断网、流中断、进程退出或 HTTP 终局拒绝后，先核对供应商结果、修复配置或等待限流结束。没有成功响应时，可按下述规则用 `reconcile_interruption` 对账。即使供应商拒绝请求，也须明确确认原请求可能已扣费且新判断可能另计费。正在执行的请求和仍排队的自动重试不可替代。

宿主实际 fetch 收到 400–599 且无生成或用量迹象的拒绝可记为 `transport_refused`。适用于 400、401、403、404、重试耗尽的 429 或 5xx，以及正文读取超时、格式不同或非首次的 402。首次余额不足且具有完整可核验证据时，仍使用下文专用路径。拒绝回执不证明余额不足或免扣费。

核对 `ModelCall.alignment_rejection_status` 和 `alignment_rejection_source`。仅 `fetch` 表示宿主收到 HTTP 响应。`reported` 为错误或 SDK 提示，null 表示无拒绝状态。历史记录缺来源且无宿主 402 原件时，单凭状态数字、外部标记或旧重试时间不能证明 HTTP 拒绝。此类请求与部分响应均按结果未知处理，记为 `transport_interrupted`。旧进程悬空请求记为 `process_interrupted`。

确认已处理本地故障后，无调用的阻塞（包括连续四次无进展）可用 `retry_local` 建立替代作业。若作业已关联 `PREPARED` 调用但从未派发，按调用身份对账，两项 payload 字段填 null，宿主核实没有启动、请求体事件或响应后才记为 `not_sent`。已保存成功响应后的本地阻塞只能用 `resume_saved` 沿原作业复核该响应。

余额恢复后，先用私有台账核对判断阶段的唯一请求、最终请求体与 HTTP 402 余额不足原件。仅限 `PERMANENT` 调用。新记录须有宿主实际 fetch 保存的 `ModelCall.alignment_http_402_ref`，正文必须逐字节一致。未保存拒绝时该字段为 null。只有旧版缺此字段、`INTERRUPTED` 且无响应并带 `DEBIT_REQUIRES_RECONCILIATION` 标记的调用，才接受 owner 已独立核验的外部拒绝。回执分别记为 `transport` 与 `owner`。宿主无法独立证明外部台账来源或扣费情况。拒绝正文和供应商请求标识仅留在私有域。

原文退出、失败提取和 Settings 状态分别查询对应的普通维护、索引和应用记录。对齐覆盖不会推进普通处理证明，也不会代替 Settings 发布或解除原文保留。字段见[对齐诊断](api/v1/diagnostics-contract.md#固定周期对齐观察)。

## 常用管理

所有写操作 POST 均需携带 UUID `request_id`，同意图重试保持原 ID、路径与 body；收到 `202` 后可通过 `GET /api/v1/requests/{id}` 对账。

| 类别 | API 路径（前缀 `/api/v1`） |
| --- | --- |
| 对话与恢复 | `POST messages`、`session/resume`、`inputs/{id}/withdraw`、[owner 调用处置](#结果未明的模型调用)与 `GET timeline`、`requests/{id}` |
| 工作范围 | `GET/POST scopes`；`POST scopes/{id}`、`scopes/{id}/archive` |
| 任务与决定 | `POST task-requests`、`tasks/{id}/mode`、`decisions/{id}/answer`；`GET tasks/{id}`、`executions/{id}`、`task-browser` |
| 审批与规则 | `POST authorizations/{id}/decision`；`GET authorization-rules`；`POST admin/authorization-rules/{id}/disable` |
| 设置 | `GET settings`；`POST settings/draft`、`settings/apply`、`settings/applications/{id}/retry`、`restore-draft` |
| 记忆与 World | `POST session/compact`、`memory/extraction/retry`、`memory/commitments/{id}/resolve`、`world/changes`、`world/batches/{id}/undo`、`world/preview`；`GET world/pending`、`world/batches` |
| 未知效果 | `POST operations/{id}/verify-write`、`operations/{id}/resolve` |
| 提醒与推送 | `GET wakeups`；`POST wakeups/{id}/cancel`；推送配置见[服务端推送](api/v1/push.md) |
| 程序与管理 | `POST admin/programs`、`admin/world/migrate`、`core/stop` |

取消 Task 执行可用 `POST executions/{id}/cancel`。随执行进入 `CANCELLED` 而关闭的未用审批会从 Master 待办移除。可用 `GET executions/{id}` 和 `GET authorizations/{id}` 核对状态。已派发且效果未知的操作仍须对账。见[取消后的审批状态](api/v1/README.md#scope导入事务工作区与授权)。

`DIRECTORY` Scope 绑定已有物理根目录，创建与修改时检查重叠与占用冲突；`default_write=ask` 关闭默认根内写入放行。以下示例向运行中的 Core 登记仓库内置合成程序：

```sh
SECRETARY_DATA=.demo-data node --import tsx --input-type=module <<'JS'
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { attachCore } from './src/pi_secretary/src/core-client.ts';
const client = await attachCore(path.resolve(process.env.SECRETARY_DATA));
if (!client) throw Error('Core 未运行');
console.log(await client.command('admin/programs', {
  request_id: randomUUID(), name: 'Synthetic report generator',
  entrypoint: path.resolve('src/pi_secretary/examples/report.mjs'),
}));
console.log(await client.query('admin/programs'));
JS
```

## IETF RFC 研究的授权与排查

使用 [AGENT 研究提案](api/v1/README.md#127-读取来源范围)触发宿主 HTTPS GET。Core 需能直连 `datatracker.ietf.org:443` 并校验 TLS 证书。IETF 接口匿名访问，无需单独配置搜索密钥。搜索固定为 Datatracker v1 的 RFC 标题匹配，最多五条，返回 `more` 时仍只使用该页命中。读取仅访问同站固定 RFC 页面。拒绝重定向，15 秒包含连接与下载，搜索 JSON 上限 128 KiB，页面 HTML 上限 512 KiB。仅接受 HTTP 200、预期 MIME、UTF-8 和 identity 编码（编码头也可省略）。

`default` 使用 `builtin:task-default-rfc` 放行有效提案的规范请求。`strict` 要求匹配完整 URL 和规范参数摘要的有效精确规则，或一次性 `MASTER_UI` 审批。搜索与读取分别授权，派发前重验当前模式、指导、取消与执行归属。待批重启续接原操作。详见[授权规则与操作](api/v1/README.md#scope导入事务工作区与授权)。

核对 Task Log 的 `operation.dispatched`、`operation.result`、HTTP 状态、时间与受限原件。`NO_HITS` 表示成功搜索后无命中，`UNREACHABLE` 或 `TIMEOUT` 指向传输问题，`HTTP_ERROR`、`INVALID_SEARCH`、`INVALID_PAGE` 与 `TRUNCATED` 分别表明 HTTP 错误、搜索格式异常、页面格式异常与超过字节上限或正文长度不符。取消会中止请求并丢弃迟到结果。已派发而未落盘结果的操作重启后进入 `RESULT_UNKNOWN`，先对账。人工裁定只记录效果。同一执行不会为已派发请求重发，需要重试时按原任务接续机制新开执行。

[真实验证](fix/evidence/issue127-task-research/validation.md)覆盖一次 default 研究及同源追问。strict、取消、故障和 UNKNOWN 恢复使用离线夹具。

## 备份与升级

先退出 TUI 并停止 Core，再成套备份 Core 数据目录（含 `journal.jsonl`、`objects/`、`workspaces/`）、配套 PostgreSQL、TUI 状态目录（默认 `~/Library/Application Support/Secretary/tui/v1/<domain>/`，敏捷实例为 `data/tui`）、运行配置与外部 `DIRECTORY` Scope 工作根。停机后可只读校验 CAS 完整性：

```sh
npx tsx src/pi_secretary/scripts/verify-cas.ts DATA_DIRECTORY
```

升级前先在隔离副本验证重放与启动。**单向回放不对称警示**：新代码可直接重放并升级旧 journal，但一旦向持久数据域写入新版 World 记录（含 `#146` 自动准入帧与 `task_mode`/`external_session` 等新字段）、新提示词快照或任务身份迁移事件，旧版二进制将无法再重放该数据域。升级持久数据域（含敏捷实例）前必须先停机并制作经校验的完整快照；若升级后需回退旧版，必须停机并恢复升级前快照，切勿直接用旧版二进制打开已升级数据域或用旧备份覆盖未预期丢弃的新写入。事项与承诺的权威记录（`MemoryItemState`、`MemoryDeltaReceipt`）与可选字段同属附加变更：写入前旧代码仍可重放旧 journal，写入后回退同样只能恢复升级前完整快照；本轮未对任何部署实例执行升级。存储细节见[架构：数据与提交](architecture.md#数据与提交)。

[#129](https://github.com/ExplodeCode6324/Secretary/issues/129) 新增可选提案检查及结果行。新版可读旧记录，历史结果缺证据时仍待核验。写入新提案或结果字段后，旧版严格读取器可能拒绝该数据。回退时停止对应 Core，保留升级后的副本，在独立位置恢复升级前的完整快照并验证启动与重放。API 客户端使用与服务匹配的 [v1 Schema](api/v1/schema.json)。

[#127](https://github.com/ExplodeCode6324/Secretary/issues/127) 在既有 Task Log 与 CAS 保存受限 IETF 原始响应和已提取正文，一并纳入上述备份。读取旧有提案或结果无需回填。旧版严格读者在读取新检查、来源或内建规则枚举前须升级。

[#189](https://github.com/ExplodeCode6324/Secretary/issues/189) 切换前，在完整备份中保留原代码、模型和数据库的有效配置。先在隔离副本使用同一运行环境排空活动 Main、已领取输入、未完成 Settings、仍在执行或等待的 Task、未结算或待重试的摘要与提取、仍持有执行权的对齐作业。核对没有等待处理的旧 `PREPARED` 或 `IN_FLIGHT` 调用。用原环境正常完成或对账，保留原调用槽、已保存响应及私有回执。供应商效果或扣费仍未明时保留未决记录，禁止按新配置重新派发。

当新旧运行配置指纹不同，活动 Main 或已领取输入触发 `SETTINGS_UPGRADE_REQUIRES_IDLE_MAIN`。旧配置的未完成 Settings，以及仍未结算且缺少模型请求标记、新请求策略、槽位 ID 或逻辑键的旧调用，触发 `SETTINGS_RECOVERY_REQUIRES_ORIGINAL_RUNTIME`。调用触发拒绝时，错误会列出 ModelCall ID。门禁在排队记忆重算前检查。调度器和宿主的初始化、恢复先于门禁。拒绝后回原版本和精确原配置处理备份副本。已结算历史可读取，尚无旧模型调用绑定的普通排队工作可通过此项检查。

升级前另查已标为 `FAILED` 且无后续尝试的旧提取作业和失败的 Settings 应用。它们可能通过启动检查，但在新环境手动重试时，旧调用缺少绑定可能触发 `BUDGET_MODEL_RECOVERY_IDENTITY_MISMATCH` 并阻止派发。需要重试时先在原环境核对并处理，保留原始证据。新策略的封存操作无法补齐旧绑定。

用[新角色变量](memory-and-prompts.md#容量与配置)替换旧请求量变量，包括服务管理器和脚本中的环境。带退役变量启动会报 `BUDGET_CONFIG_RETIRED`，空值或新旧混用也会拒绝。空闲旧域首次按新配置启动会排一次重算，并从下一轮使用布局 2。

#189 回退时停止对应 Core，保全升级后的数据，再在隔离位置验证升级前完整快照与原代码、配置。禁止旧运行环境直接打开已经写入新版快照或调用身份的数据域。

## 结果未明的模型调用

Main、Task、Summary 和 Extraction 的直连请求若由宿主证实在连接建立前失败，沿原调用槽和退避规则最多尝试三次，含首次尝试。符合重试条件且由宿主接收的空拒绝也沿原槽处理。连接后中断且无完整响应，以及其他结果未明的故障保留原调用槽与请求证据，避免跨代重发。供应商仍可能已完成并扣费，先核对私有供应商回执、请求与用量。可核验的已保存成功响应沿原槽本地恢复。Alignment 使用[独立对齐对账流程](#固定周期对齐的配置与排查)。

计划重启前，等待 Core 空闲、模型请求结束。即使正常停机，若中断了已开始发送的请求，重启后仍可能需要 owner 核对并封存该调用才能恢复。

若 Main 因结果未明进入 `RECOVERY_BLOCKED`，且只领取了一条带附件的输入，先核对调用和扣费，再决定是否保留该输入。若要封存调用并继续，先封存再恢复。封存产生的 Operation 会阻止撤回附件。若选择撤回且满足撤回条件，撤回会释放原 loop，之后无法再封存该调用。`outcome_unknown` 可能一直没有封存编号。另存私有对账记录，撤回无法取消已发送的请求。

确认原工作已停止后，本机 owner 可用 Bearer token 调用 `POST /api/v1/memory/maintenance/control`，提交 `action=abandon_model_call`。从 `GET /api/v1/core` 取活动 `data_domain_id` 与 `session_id`。从 `GET /api/v1/diagnostics/calls/{id}` 取 `loop_id`、用作 `call_id` 的诊断 `id` 与 `outcome_unknown`。Task 调用的顶层 `session_id` 可以为空，请求仍使用 Core 返回的活动会话。

确认 `outcome_unknown.abandonment_operation_id` 为 null。提交 `data_domain_id`、`session_id`、`loop_id`、`call_id`，从 `outcome_unknown` 复制 `expected_call_revision` 与 `request_sha256`。带上新 UUID `request_id`、`acknowledge_unresolved_debit=true` 和非空 `note`（最多 4000 字符）。

当前进程仍在派发或已经保存成功响应的调用不能封存。旧进程留下的 `IN_FLIGHT` 调用须等当前工作进入下表状态。受理返回 `202`，`resource_ids` 包含 Operation，若有悬空 `IN_FLIGHT` 调用被封存还包含相应 ModelCall。核对 `GET /api/v1/requests/{id}` 与调用诊断中的 `outcome_unknown.abandonment_operation_id`。相同 `request_id` 和请求体可重取同一回执。重复使用新的 UUID 无法再次封存同一调用。

封存操作保留原调用与回执，记录 owner 的处置及未决扣费确认。受理只登记处置，之前的供应商结果与扣费仍待核实。需要继续业务时，使用下表入口。新的业务尝试可能另计费。

| 工作 | 封存所需状态 | 封存后的业务入口 |
| --- | --- | --- |
| Main | 原 loop 已进入 `RECOVERY_BLOCKED` | `POST /api/v1/session/resume` |
| Task | 原 Execution 为 `FAILED`、`CANCELLED` 或 `EXPIRED` | 对账已有操作与效果后，另行发起 Task |
| 普通摘要 | `FAILED` 且无 `next_attempt_at` | `POST /api/v1/session/compact` |
| Settings 摘要 | 原 Settings 应用为 `FAILED` | `POST /api/v1/settings/applications/{id}/retry` |
| 提取 | `FAILED`、无下次尝试且工作关联同一 `call_id` | `POST /api/v1/memory/extraction/retry` |

## 故障排查

排查 `PROCESS_NOT_READY` 时，先核对[启动证据](invariants.md)与包装器版本。只有完整回执为 `BEFORE_READY / CREATED / PRE_READY_EXIT`、无信号且未尝试启动时，才参考 `wrapper_exit_code`。新版包装器以 81–83 提示进程身份读取阶段，以 84–86 提示主机身份读取阶段。每组依次对应 `CalledProcessError`、`OSError`、`ValueError` 或 `RuntimeError` 或 `AttributeError`。解释器也可能返回同值。退出码不能单独证明具体故障、启动结果或停机。旧版本、代码 1、证据缺失或冲突时保留原因未知。

排查 Main 容量时，先核对[超窗裁剪](memory-and-prompts.md#原文退出与历史找回)前后的完整请求估值和可用输入。35% 是超窗后的裁剪目标。若裁后仍高于 35% 但能放入预算，继续发送前校验，无需解锁或切换 Settings。若仍超出可用输入，保留原容量错误和未发回执。重启沿用原请求与已保存响应，完整性错误和未决派发仍按原流程处理。

| 状态 / 错误码 | 处置方式 |
| --- | --- |
| `OWNER_BUSY` | 连接或停止该数据目录已运行的 Core 进程 |
| `CORE_MODE_MISMATCH` / `UNSAFE_ENDPOINT` | 核对 `SECRETARY_DATA`、`SECRETARY_MODE` 与 `core-endpoint.json` 属主及 `0600` 权限 |
| `CAPACITY_BLOCKED` / `INPUT_EXIT_DISABLED` | 检查 `GET /api/v1/memory`、模型预算配置与 PostgreSQL 检索水位，修复索引后重试维护 |
| `BUDGET_CONFIG_RETIRED` / `BUDGET_CONFIG_INVALID` | 清除退役变量，检查五角色请求量、限制和重试档。通过 `GET /api/v1/diagnostics/overview` 核对各角色首档 |
| `BUDGET_REASONING_UNSUPPORTED` / `BUDGET_REASONING_MAPPING_UNSUPPORTED` / `BUDGET_REASONING_TOKEN_LIMIT_UNSUPPORTED` | 核对[模型与适配器的推理映射](memory-and-prompts.md#容量与配置)，移除独立思考 token 上限设置 |
| `BUDGET_MODEL_RECOVERY_IDENTITY_MISMATCH` / `MAIN_MEMORY_LAYOUT_UNSUPPORTED` | 保留原调用和回执，按原运行版本核对冻结配置、调用槽位与 Main 布局 |
| `BUDGET_MODEL_RECOVERY_OUTCOME_UNKNOWN` | 保留原调用并核对供应商证据，使用[当前运行环境的 owner 处置](#结果未明的模型调用) |
| `MAINTENANCE_OWNER_REQUIRED` | 核对本机 owner 身份与 `GET /api/v1/core` 返回的数据域 |
| `MODEL_CALL_CONFLICT` / `MAINTENANCE_REQUEST_CONFLICT` | 重读活动工作状态、调用版本、请求摘要与原处置回执。同意图重试沿用原 `request_id` 与请求体 |
| `RECOVERY_BLOCKED` | 检查 checkpoint、ModelCall 与工具回执。处理结果未明的调用后，再从 `POST /api/v1/session/resume` 恢复 |
| `RESULT_UNKNOWN` | 先逐项核对操作与进程。仅对未知操作按证据执行文件 `verify-write` 或效果 `resolve`。若只有 `UNCONFIRMED`，保留阻断和停机通知。裁定效果无法确认停机，只有 token 的记录没有人工放行入口。 |
| Settings `BLOCKED` | 使用与未完成应用匹配的运行配置重试或恢复草稿 |
| `RESYNC_REQUIRED` | 重新获取 `sync/cursor` 并全量刷新资源，在途命令按原 `request_id` 对账 |
| `SECRET_UNAVAILABLE` / 推送 `FAILED` | 检查 `push-secrets/` 文件权限与格式或环境变量，查看 dispatch 尝试记录 |
| journal/CAS 损坏或追加确认失败 | 保留故障目录副本，定位恢复报错；重开后以 journal 核对已提交状态 |

## 开发验证

```sh
npm run verify
SECRETARY_TEST_DATABASE_URL='<专用测试 DSN>' npm run verify
npm run docs:generate
npm run types:generate
npm run api:generate
```

`npm run verify` 依次执行 TypeScript 类型检查（`npm run check`）、文档链接与多语言同步检查（`npm run docs:check`）和全量离线回归（`test_case/offline/**/*.test.ts`）。PostgreSQL 场景要求测试角色具备 `CREATEDB`，[postgres helper](../test_case/offline/helpers/postgres.ts) 会按场景创建并清理独立的 `secretary_test_` 测试库（未配 `SECRETARY_TEST_DATABASE_URL` 时自动跳过）；`npm run test:db:clean` 列出遗留测试库，追加 `-- --apply` 清理。

[GitHub Actions CI](../.github/workflows/verify.yml) 包含两条流水线。Linux 运行完整 `npm run verify` 与 PostgreSQL 18。macOS 安装 PostgreSQL 18 服务端工具，并运行进程恢复、推送、Store 锁、TUI、World/Scope/Shared、敏捷诊断、事项状态（`issue124/`）、完整维护（`issue147/`）与 benchmark 离线套件。其中需要真实 PostgreSQL 的 issue147 压力用例由 Linux 全量 CI 执行。运行 `npm run docs:check` 前先将新增文档纳入 Git。真实模型测试见[在线测试说明](../test_case/online/README.md)。

## 执行中指导

Core 通过 `POST /api/v1/executions/{execution_id}/guidance` 与 Main 工具 `task_control(action=guide)` 为活动中的 AGENT Execution 提供精确指导，状态机与限制见 [Core API v1：精确执行指导](api/v1/README.md#精确执行指导103)。原生 TUI 中可在 Task 视图输入 `/guide "<精确标题>" <轮次> <正文>` 提交指导，详见[终端运行与验证](tui/run-and-test.md)。历史 `#106` 隔离实测启动脚本与交接记录保留在 [issue106-acceptance.ts](../test_case/online/issue106-acceptance.ts) 与 [handoff.md](fix/evidence/issue106-guide/handoff.md)。

## 当前限制

- 当前正式客户端为原生 macOS TUI 与 Core CLI/API；Tauri/Svelte 与 SwiftUI 客户端均已退役（历史记录见[旧客户端退役记录](frontend/README.md)）。
- 手机端真实推送送达归冻结中的设备线 [#11](https://github.com/ExplodeCode6324/Secretary/issues/11)，系统级通知展示取决于本地权限。
- 容量计量、完整维护、双源召回与定期对齐的当前状态见 [#119 串行队列](https://github.com/ExplodeCode6324/Secretary/issues/119)和[修复计划索引](fix/README.md)。

容量、稳定请求、只读诊断与升级约束见[诊断合同](api/v1/diagnostics-contract.md)。

## 完整维护故障的处理

先读取[维护诊断](api/v1/diagnostics-contract.md#完整维护与实际退出观察)核对具体周期、首错、缺失阶段和下一动作。暂时提取失败按既有退避处理。确定性容量或分段错误使用 owner `replan`，已成功提取的本地合并失败使用 `retry_merge`。来源证据损坏或缺失时，恢复与原 SHA-256 相符的 CAS 对象。已完成周期只恢复原始证据；仍待处置且缺少历史关联的周期可在满足命令前置条件时使用 `repair_source` 核验关联。合法撤回沿用来源认证入口，仅免除该来源的处理义务；完成或取消既有义务仍占用权威总量。

写入 `MaintenanceCycle`、v2 退出回执或硬裁记录后，回退须停止对应设施并恢复升级前[成套备份](#备份与升级)。新版 `AlignmentSchedule` 等记录也要求使用同一完整回退流程，未配置周期时启动仍可能写入调度元数据。完整周期与对齐分别在隔离数据域验证，真实模型场景各自记录。 #147 完整 benchmark 的历史状态为 `NOT_RUN_BY_MASTER_SCOPE`。
