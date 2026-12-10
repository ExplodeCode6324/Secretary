# World 记忆

`WorldEntity`、`WorldAssertion` 与 `WorldGenesis` 持久化在 Core 的本地 journal 与 CAS 中，重放后的 `Store` 是 World 事实的唯一权威来源。PostgreSQL 的 `mem` schema 仅作为可重建的对话日志检索索引；旧 `wm` 表仅保留用于一次性只读导入与审计。

## 写入与审批

主会话通过 `memory_propose_change` 提交单个 `changes` 数组（1–20 条变更），支持 `CREATE_ENTITY`、`EDIT_ENTITY`、`RETIRE_ENTITY`、`ASSERT`、`CORRECT`、`RETRACT`。同一批次可用 `local_ref`（如 `"$alice"`）先建实体再为该实体断言事实。模型提交的证据须指向当前会话的真实事件，审批不会将模型推断升级为 Master 证据。

每个模型批次都需要独立的一次性精确参数授权，24 小时过期；记忆规则与通配符对 World 不生效。审批详情展示证据原文、当前别名、现有 `LIVE` 事实、冲突影响与预览时间。提交前在单帧内同步复核全部成员、来源、目标实体与 owner epoch，任何成员不合法整批拒绝；校验通过后在单笔 journal 事务内原子消费授权并写入 World 记录、`Operation`（`AUTHORIZED → SUCCEEDED`）与回执，不进入外部 `DISPATCHED`/`RESULT_UNKNOWN` 状态。

- `ASSERT` 保留已有事实；`CORRECT` 显式指定目标 `LIVE` 事实并生成替代项，同时将旧事实标为 `SUPERSEDED`；`RETRACT` 保留旧断言正文并标为撤回。
- 名称修改校验 `from`/`to` 基线，别名变更使用增删集合按持久化审批顺序生效。角色锚点实体（`role:master`、`role:secretary`）不可退役或修改类型、角色与外部键；Secretary 显示名同步自 `AssistantProfile`。
- Owner 客户端可直接调用 `POST /api/v1/world/changes` 提交变更（使用已认证请求事件作为 Master 证据，不生成审批 `Operation`）。
- Settings 拒绝任何非空旧 World 编辑。World 写入的成功、拒绝、撤销、过期或失败均不唤醒主会话，也不触发 Consciousness 重建。主会话须通过 `memory_read source=world_batch` 确认状态为 `COMMITTED` 后再宣告已记录。

## 读取、角色画像与自动召回

实体选择器支持实体 ID、名称、别名、`role:master` 与 `role:secretary`，重名时返回候选列表（最多 20 项）。`memory_read source=world` 支持按 `subject`、`predicate`、`topic`、`fact_id`、`history` 和 `catalog`（`entities`/`roles`/`predicates`）查询并按 keyset cursor 翻页。`person.height` 与 `person.display_name` 已停止接受新断言，历史记录仍可读或撤回。

`entity.guideline` 仅允许用于带有真实 Master 证据的角色锚点，作为行为指导项；其余事实作为描述性数据。主会话组装系统提示时，派生 Master 画像上限为 40 条 / 3 KiB，Secretary 画像上限为 20 条 / 1.5 KiB；联系人与自由备注不常驻。画像与召回结果不会复制到 Task 提示包。

自动召回（[world-recall](../src/pi_secretary/src/world-recall.ts)）对查询（截断至 4096 字符）执行 NFKC 规范化、拉丁词与中文双字切分、双语谓词标签及关键词匹配，综合来源权威与新鲜度打分，并沿隶属/依赖关系最多展开 20 个一跳邻接实体。召回自动排除退役、被替代、撤回、超出有效期及证据已全部撤回的事实；冲突事实组整体呈现或省略并附带读取指针。自动注入上限为 12 条 / 1.5 KiB，单实体最多 5 条。

- `SECRETARY_WORLD_PROFILE=on|off` 默认 `on`。
- `SECRETARY_WORLD_RECALL=off|shadow|on` 默认 `shadow`（仅记录召回诊断，不注入正文）。
- 这两个开关及事实变更均不改变 Settings 运行配置指纹。
- `POST /api/v1/world/preview` 接受 `{text}` 返回只读召回预览，不写 journal 也不调用模型；`memory_search kinds:["fact"]` 用于事实搜索。

## 升级导入与恢复

旧版 SQL World 域升级前，须在旧二进制上结清所有待处理 World 命令、Settings 应用与未导出 outbox，并完整备份数据目录与数据库。新版启动时先做预检，再在单个 `REPEATABLE READ` 只读事务中读取旧 `wm` 表并将原表归档至 CAS 清单，校验通过后在单笔 journal 帧中提交角色锚点、保留原 ID 与历史状态的实体/断言及 `WorldGenesis`。全新数据域或无旧 World 历史的数据域直接执行空初始化。

一旦 `WorldGenesis` 落盘，World 事实读写完全依赖本地 Store，PostgreSQL 故障仅影响日志检索而不影响 World 事实。写入首条新版 World 记录或提示词快照后，旧二进制无法重放新版 journal，后续仅做向前修复。

## 后续关联工作

`#112`（journal+CAS World 存储）、`#113`（Scope 导入原子事务）与 `#114`（Shared 工作区投影）均已完成并合入主线。与 World 相关的后续改进跟踪在：
- [#146](https://github.com/ExplodeCode6324/Secretary/issues/146)：在 `default`/`strict` 两种 Task 模式下落实生产级运行时隔离，防止 Task 子进程旁路访问 World 数据与凭据。
- [#144](https://github.com/ExplodeCode6324/Secretary/issues/144)：统一 World 与原始日志的召回体验，并将 World/日志读取接入普通 Consciousness 维护。
- [#145](https://github.com/ExplodeCode6324/Secretary/issues/145)：固定周期双向对齐 Consciousness、World 与原始日志。
