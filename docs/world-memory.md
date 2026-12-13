# World 记忆

`WorldEntity`、`WorldAssertion` 与 `WorldGenesis` 持久化在 Core 的本地 journal 与 CAS 中，重放后的 `Store` 是 World 事实的唯一权威来源。PostgreSQL 的 `mem` schema 仅作为可重建的对话日志检索索引；旧 `wm` 表仅保留用于一次性只读导入与审计。

## 写入、分层准入与便捷撤销

主会话通过 `memory_propose_change` 提交单个 `changes` 数组（1–20 条变更），支持 `CREATE_ENTITY`、`EDIT_ENTITY`、`RETIRE_ENTITY`、`ASSERT`、`CORRECT`、`RETRACT`，并可声明 `claim_kind`（`DIRECT_STATEMENT`、`EXPLICIT_CORRECTION`、`EXPLICIT_RETRACTION`、`INFERENCE`、`THIRD_PARTY_REPORT`、`AUTHORIZED_THIRD_PARTY`）、`expected_target_revision` 与 `authorized_grant_id`。同一批次可用 `local_ref`（如 `"$alice"`）先建实体再为该实体断言事实。模型提交的证据须指向当前会话的真实未撤回事件，审批与准入均不会将模型推断或第三方转述升级为 Master 证据。

[world-admission](../src/pi_secretary/src/world-admission.ts) 执行分层有来源准入政策（`world-admission-v1`）：

- **自动提交（`AUTO_POLICY`）**：经宿主验证为真实未撤回 `MASTER` 文本来源的明确陈述（含完整保留否定极性与适用范围的否定偏好/约束，例如“我不喝咖啡”“周五不要排会”）、明确 `CORRECT`/`RETRACT`（目标为唯一未冲突 `LIVE` 事实且满足 `expected_target_revision`）、必要且无歧义的实体建立/编辑，以及持有有效 Master 授权记录的 `AUTHORIZED_THIRD_PARTY`（写入时保留真实非 `MASTER` 来源，绝不冒充 `MASTER`），通过 `rule_id="builtin:world-auto-v1"`（`authorization_id=null`）在单帧内原子提交（`AUTHORIZED → SUCCEEDED`），不伪造 `MASTER_UI` 批准。
- **有来源待审候选（`PENDING`）**：推断（`INFERENCE`）、假设/条件表述、未授权第三方转述（`THIRD_PARTY_REPORT`）或任务回传、存在未解冲突组/目标歧义的变更，以及 `RETIRE_ENTITY` 进入 24 小时一次性精确审批队列。同一批次若混合可自动提交与需待审条目，整批原子转入 `PENDING` 并在回执返回 `auto_eligible_indices` 供 Main 按需拆分。
- **跨会话去重与非阻塞**：宿主对全部活动未过期待审 `world.change` 候选按规范化 `semantic_fingerprint` 去重，重复提案直接复用既有 `batch_id`/`authorization_id`（`deduplicated=true`）。待审候选通过 `memory_read source=world_pending` 与 `GET /api/v1/world/pending` 可查，绝不进入 `worldSnapshot.live()`、`profiles()` 或 `recall()`，也不阻塞 Main 对无关请求的回复或普通摘要/提取维护。
- **版本安全补偿撤销**：自动提交立即生效并附带默认 15 分钟 `undo_window_until` 便捷窗口（过期后仍可随时用 `CORRECT`/`RETRACT` 纠正）。通过 [world-undo](../src/pi_secretary/src/world-undo.ts) 撤销批次时，`MAIN` 工具 `memory_undo_change` 仅可撤销**同会话已提交的 `AUTO_POLICY` 批次**且必须携带真实未撤回的 `MASTER_UI` 文本证据（默认自动取当前轮次 Master 文本输入，非 Master 轮次拒绝）；`MASTER_UI` owner 入口（TUI `/undo-world <batch_id>` 或 `POST /api/v1/world/batches/{id}/undo`）可撤销任意无冲突批次。两条路径均受不变量 14 与版本/后继安全校验约束：若 `A → B` 后已有新值 `C`，撤销 `A → B` 返回结构化 `CONFLICT` 与当前有效事实而不覆盖 `C`；无冲突时追加补偿性记录并保留不可变 journal 历史与 Master 撤销来源。

- 临时状态有效期写入 `WorldAssertion.fresh_until`，适用范围通过 `subject_id`、`topic` 与限定表述落盘。
- `ASSERT` 保留已有事实；`CORRECT` 显式指定目标 `LIVE` 事实并生成替代项，同时将旧事实标为 `SUPERSEDED`；`RETRACT` 保留旧断言正文并标为撤回。
- 名称修改校验 `from`/`to` 基线，别名变更使用增删集合按持久化审批顺序生效。角色锚点实体（`role:master`、`role:secretary`）不可退役或修改类型、角色与外部键；Secretary 显示名同步自 `AssistantProfile`。
- Owner 客户端可直接调用 `POST /api/v1/world/changes` 提交变更（使用已认证请求事件作为 Master 证据，不生成审批 `Operation`），并通过 `GET /api/v1/world/batches` 查看近期提交与撤销状态。
- Settings 拒绝任何非空旧 World 编辑。World 写入的成功、拒绝、撤销、过期或失败均不唤醒主会话，也不触发 Consciousness 重建。主会话须确认真实 `COMMITTED` 回执（或通过 `memory_read source=world_batch` 核实）后再宣告已记录。

## 读取、角色画像与自动召回

实体选择器支持实体 ID、名称、别名、`role:master` 与 `role:secretary`，重名时返回候选列表（最多 20 项）。`memory_read source=world` 支持按 `subject`、`predicate`、`topic`、`fact_id`、`history`、`catalog` 查询。`memory_list source=world` 与事实搜索支持冻结范围续页。`person.height` 与 `person.display_name` 已停止接受新断言，历史记录仍可读或撤回。

`memory_list source=world` 的游标绑定数据域、genesis、策略、过滤条件、journal 水位和 `as_of`。成员从该水位重建，按事实 ID 分页。每行另报读取时的有效状态、revision、来源与双向替代关系。后续纠正、撤回或到期时，旧行仍可作为历史阅读。游标无效或该水位无法重建时分别返回 `INVALID_SOURCE_CURSOR` 或 `SOURCE_SNAPSHOT_UNAVAILABLE`，应开启新范围。

`entity.guideline` 仅允许用于带有真实 Master 证据的角色锚点，作为行为指导项；其余事实作为描述性数据。主会话组装系统提示时，派生 Master 画像上限为 40 条 / 3 KiB，Secretary 画像上限为 20 条 / 1.5 KiB；联系人与自由备注不常驻。画像与召回结果不会复制到 Task 提示包。

自动召回（[world-recall](../src/pi_secretary/src/world-recall.ts)）对查询（截断至 4096 字符）执行 NFKC 规范化、拉丁词与中文双字切分、双语谓词标签及关键词匹配，综合来源权威与新鲜度打分，并沿隶属/依赖关系最多展开 20 个一跳邻接实体。召回与 `worldSnapshot` 统一排除退役、被替代、撤回、超出有效期及来源事件（含 `input.accepted` 与带附件标签的 `main.message`）已全部撤回的事实；冲突事实组整体呈现或省略并附带读取指针。自动注入上限为 12 条 / 1.5 KiB，单实体最多 5 条。

- `SECRETARY_WORLD_PROFILE=on|off` 默认 `on`。
- `SECRETARY_WORLD_RECALL=off|shadow|on` 同时控制自动 World 和 Log 召回，默认 `shadow`。`off` 跳过自动查询，`shadow` 查询并记录但不注入，`on` 将选中的材料加入动态请求载体。
- 这两个开关及事实变更均不改变 Settings 运行配置指纹。
- `POST /api/v1/world/preview` 接受 `{text}`，返回只读 World 预览。

`memory_search` 的 `kinds` 仅含 `fact` 时可单独搜索 World，支持字面与词法模式。搜索扫描整个冻结范围，按匹配得分排序，同分按事实 ID 排序，再返回指定数量的结果。用 `world_cursor` 续读。`world-search-ranked-v2` 游标绑定查询、模式、冻结范围、排名位置和排序摘要。较早的搜索游标会返回 `MEMORY_CURSOR_MISMATCH`，需要开启新查询。

每页都从同一冻结范围重建排名，包括进程重启后的续读。当前有效状态单独复核，因此新事实、纠正或撤回不会移动已冻结的搜索排名。有效状态发生改变的旧行仍可作为历史证据阅读。已就绪的范围如有匹配未返回或有来源不可用，报告 `partial`。`coverage.selection_complete` 标记来源选择是否完整，`matched` 和 `remaining` 报告匹配总数和尚未返回的数目。来源选择完整且结果已读完时才返回 `complete=true`。只有完整搜索没有匹配时才返回 `no_hit`。

普通维护只读有效 World 和关联原件。维护可引用具备当前 Master 证据的已提交事实来校验 Consciousness 约束。pending、失效事实和非 Master 回报仅供背景或历史阅读。World 可疑不一致保留有来源的待核查事项。

## 固定周期对齐中的 World

配置周期的对齐可将当前有效 World 和关联原始 Log 与现有记忆核对，也可用独立枚举检测遗漏。过期、撤回、冲突或不可读的材料保留处置或缺口。有效修改先完成限定范围的前向校验，包含冻结后新增的相关原件。读取结果不授予写权限。

对齐只把 `ASSERT`、`CORRECT` 和 `RETRACT` 提案提交给既有 #146 准入。纠正或撤回须提供已核验的目标及版本。真实 Master 原话与推断、第三方、竞争候选各自保留来源和审批规则。宿主按稳定操作身份重绑既有回执，重复发现不会重新创建审批。World 提交有单独回执。若该提交改变记忆修复依赖，记忆发布前重新核验。

## 升级导入与恢复

旧版 SQL World 域升级前，须在旧二进制上结清所有待处理 World 命令、Settings 应用与未导出 outbox，并完整备份数据目录与数据库。新版启动时先做预检，再在单个 `REPEATABLE READ` 只读事务中读取旧 `wm` 表并将原表归档至 CAS 清单，校验通过后在单笔 journal 帧中提交角色锚点、保留原 ID 与历史状态的实体/断言及 `WorldGenesis`。全新数据域或无旧 World 历史的数据域直接执行空初始化。

一旦 `WorldGenesis` 落盘，World 事实读写完全依赖本地 Store，PostgreSQL 故障仅影响日志检索而不影响 World 事实。写入首条新版 World 记录或提示词快照后，旧二进制无法重放新版 journal，后续仅做向前修复。

## 后续关联工作

`#112`（journal+CAS World 存储）、`#113`（Scope 导入原子事务）、`#114`（Shared 工作区投影）与 `#146`（Task `default|strict` 模式、OS 沙箱 World 隔离、分层有来源 World 准入与版本安全撤销）均已交付。与 World 相关的后续改进跟踪在：
- [#144](https://github.com/ExplodeCode6324/Secretary/issues/144) 的共享来源合同已接入 Main 与普通维护。模式、原件展开与维护权限见[记忆与提示词](memory-and-prompts.md)。
- [#145](https://github.com/ExplodeCode6324/Secretary/issues/145) 已接入固定周期双向对齐。测试及验收状态见[活动索引](fix/README.md)。
