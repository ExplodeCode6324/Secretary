# Issue #146 计划：文档首轮整理、Task 模式与 World 隔离、Main 有来源记忆准入及恢复

- **关联 Issue**：[#146](https://github.com/ExplodeCode6324/Secretary/issues/146)（总跟踪 [#119](https://github.com/ExplodeCode6324/Secretary/issues/119)）
- **英文计划**：[English Plan](fix_20261210_issue146_task_mode_world_admission.en.md)
- **本轮证据目录**：[evidence/issue146-task-mode-world-admission/](evidence/issue146-task-mode-world-admission/)（含 [Master 授权回执](evidence/issue146-task-mode-world-admission/master-authorization.md)、[计划复核记录](evidence/issue146-task-mode-world-admission/plan-review.md) 及后续构建/验证/实施复核回执）
- **仓库与分支**：`ExplodeCode6324/Secretary`；独立开发工作树 `run/issue146-core`，分支 `codex/issue146-task-mode-world-admission`，基于 `origin/main` `def17d7294e3cfe26f6fda56069279183487e173`（PR #149 合入后），目标分支 `main`。不触碰主检出既有未提交修改及唯一持久敏捷实例。
- **角色与授权**：`AGENTS.md` 当前登记 Codex 为调度 agent；本轮依据 Master 于 2026-12-10 的单轮显式指示（脱敏回执见 [master-authorization.md](evidence/issue146-task-mode-world-admission/master-authorization.md)），由 Antigravity 担任调度 agent，并以调度模式开启独立子 agent 会话担任各工作包编码 agent；本机 Claude Code CLI 担任独立复核 agent，负责计划复核与最终实现复核。**WP0 修订 `AGENTS.md` 仅增补文档语言与归档规则，不改动现有调度/执行/复核 agent 职责登记。** 合并与推远端仍须经独立复核通过及 Master 终审确认。
- **当前状态**：WP0、WP A、WP B、WP C 全部完成；本机 Claude Code R2 独立实现复核 **`PASS_PENDING_CI`**（准确代码提交 `36ca72e2`，详见 [implementation-review.md](evidence/issue146-task-mode-world-admission/implementation-review.md)），待 PR CI 验证与 Master 终审决定。

---

## 1. 目标、范围与边界

### 1.1 本轮交付目标

按 `#119` 唯一串行排期与 `#146` 原文验收条件，分四个工作包依次交付：

1. **WP0（文档语言规则与首轮整理，优先交付）**：
   - **多语言与双语范围**：将多语言维护限定于项目首页 `README*.md`（保留 `README.md`、`README.zh-CN.md`、`README.ja.md`、`README.fr.md` 现有 4 语入口）；其余持续维护的技术、运行、API、数据模型与子目录 README 统一为中英文双语（`zh-CN` 源文档 + `docs/en/**` 英文生成副本）。
   - **翻译生成与校验机制调整**：
     - 更新 `src/pi_secretary/scripts/localize-docs.py`：首页源文件 `README.zh-CN.md` 保持 `('en', 'ja', 'fr')` 生成 `README.md`、`README.ja.md`、`README.fr.md`；其余全部 `SOURCES` 仅生成 `('en',)` 到 `docs/en/**`。
     - `docs/i18n/translations.json` 目录结构：被 `README.zh-CN.md` 使用的翻译单元继续严格校验 3 元组 `[en, ja, fr]`；仅被非首页源使用的单元允许并收敛为单元素 `[en]`（不再要求维护 `ja`/`fr` 译文），校验脚本按源文件所需语言集严格检查。
     - `README.ja.md` 与 `README.fr.md` 中指向非首页技术文档的链接自动改写至 `docs/en/...`；非首页 `docs/en/**` 页面顶部导航栏收敛为中英双语（English 与中文双入口），首页 4 语 `README*.md` 保持 4 语导航栏。
     - 删除全部 254 个不再维护的 `docs/ja/**` 与 `docs/fr/**` 副本，同步更新 `docs/i18n/manifest.json`；在 `check-docs.py` 与 `localize-docs.py --check` 中断言 `docs/ja/` 与 `docs/fr/` 不存在且运行检查不会将其重新生成。
   - **活动索引清理与首轮有界归档**：
     - 清理 `docs/fix/README.md` 中的过时“当前入口”“待实施”与冲突 `#122` 状态，明确 `#122` 已按 E2 技术验证范围关闭及 `#119` 串行后继队列（`#146 → #123 → #124 → #147 → #144 → #145 → #129 → #127 → benchmark #7 → #125 → benchmark #8 → #126`）。
     - 复用仓库内 `docs/fix/archive/` 与 `docs/fix/archive/evidence/` 迁移**逐项已核实结束**且无外部源码/手册断链风险的成组记录，**同步更新 `docs/migration-map.json`**（满足 `check-docs.py:16` 校验），更新既有 `docs/fix/archive/index.md` 并**新建** `docs/fix/archive/index.en.md`，保留历史文件身份、原语言、原始成绩、首次失败与证据正文不改写：

       | 候选组 | 已结束核实依据（`gh issue/pr list`） | 首轮处置 |
       | --- | --- | --- |
       | `#10` | Issue `#10` `CLOSED (NOT_PLANNED)`；PR `#56`（`069b734c`）删除废弃 SwiftUI | 归档至 `archive/` + `archive/evidence/` |
       | `#27` | Issue `#27` `CLOSED (COMPLETED)`；PR `#55`（`468a9c37`）已合入 | 归档至 `archive/` + `archive/evidence/` |
       | `#58`–`#61` | Issues `#58`–`#61` `CLOSED (COMPLETED)`（PR `#68`/`#69`/`#75`/`#76`），Tauri 桌面线已由 `#79`（PR `#85`，`0bbb1108`）退役 | 归档至 `archive/` + `archive/evidence/` |
       | `#62`–`#63` | Issues `#62`–`#63` `CLOSED (NOT_PLANNED)`，Tauri/PhaseUI 已由 `#79`（PR `#85`，`0bbb1108`）退役 | 归档至 `archive/` + `archive/evidence/` |
       | `#103`–`#105` | Issues `#103`–`#105` `CLOSED (COMPLETED)`；PR `#107`（`9a8049a4`）、`#108`（`5aa5753a`）、`#109`（`cfc3ca6e`）已合入 | 归档至 `archive/` + `archive/evidence/` |
       | `#111`–`#114` | Issues `#111`–`#114` `CLOSED (COMPLETED)`；PR `#115`（`301d8a59`）、`#116`（`1efcc9f9`）、`#117`（`c94daf29`）已合入，`#111` 由 Master 在 `#119` 审计评论确认完成 | 归档至 `archive/` + `archive/evidence/` |
       | `#120` | Issue `#120` `CLOSED (COMPLETED)`；PR `#133`（`6f3cd063`）已合入 | 归档至 `archive/` + `archive/evidence/` |
       | `#122` | Issue `#122` `CLOSED (COMPLETED)`（E2 技术验证收口）；PR `#135`/`#137`–`#140`/`#142`/`#143`/`#148`（`519a5d7c`）已合入 | 归档至 `archive/` + `archive/evidence/` |
       | `docs_rewrite` (2026-12-10) | PR `#149`（`def17d72`）已合入 `main` | 归档至 `archive/` + `archive/evidence/` |
       | `#79`–`#84`、`#91`–`#94`、`#106` | Issues 均 `CLOSED (COMPLETED)`（PR `#85`–`#102`、`#110`），但仍被 `docs/tui/*.md` 与 `docs/operations.md:124` 直接引用 | 暂留原位；在 `docs/fix/README.md` 标明“已结束历史引用（因既有 TUI/手册链接暂留）” |
       | `#121` | Issue `#121` `CLOSED (COMPLETED)`（PR `#134`，`873b66f4`），但 `docs/fix/evidence/issue121-*.json` 与 `fix_20261116_issue121_judge_migration.md` 被 `test_case/online/benchmark/{grading-migration.ts,README.md}` 直接引用 | 暂留原位；在 `docs/fix/README.md` 标明“已结束历史引用（因既有 benchmark 脚本/文档引用暂留）” |
       | `fix_20261108start_敏捷迭代专题/` | 活跃敏捷实例专题，被 `workflows/agile.md` 与 `docs/agile-attention/README.md` 引用 | 保留原位，更新 `docs/fix/README.md` 中 `005` 已合并状态（PR `#131`/`#132`） |

   - **持续规则落盘**：写入 `AGENTS.md`（**仅补文档语言与归档边界，不改动 agent 职责登记**）、`workflows/development.md`、`workflows/review.md`、`docs/README.md` 与 `docs/fix/README.md`：各 issue 收尾同步受影响的现行中英文文档与记录，本批结束由 `#126` 汇总核对及归档。

2. **WP A（Task 模式 `default | strict`、持久化继承与生产等价 World 隔离）**：
   - **模式、权限与继承**：
     - 引入唯一二值持久字段 `task_mode: "default" | "strict"` 及来源/版本元数据（`task_mode_source`、`task_mode_revision`、`task_mode_updated_at`、`task_mode_updated_by`），持久化于 `TaskProposal`、`TaskPlan`、`Execution`、`Dispatch` 并暴露于查询/任务浏览器 DTO。
     - 未指定的新建 Task 由 Core 规范化为 `default`（`DEFAULT_NORMALIZED`）；显式传入仅接受 `"default"` 或 `"strict"`，任何非法值或无法验证的模式抛出显式错误 `INVALID_TASK_MODE`，绝不静默降级为 `default`。
     - 复用既有内置策略 `builtin:workspace-write` 与 `builtin:readonly-shell`，并按 `task_mode` 扩展：`default` 模式在既有 Task 能力与隔离工作区边界内放行常规 `read`、工作区 `file.write`（复用 `builtin:workspace-write`，受 Master 显式 `default_write: "ask"` 限制时除外）、隔离沙箱内 `shell.run`（新增 `builtin:task-default-shell`）及已启用 `program.run`（新增 `builtin:task-default-program`）；`strict` 模式关闭 `default` 放行，受控操作（`file.write`、`shell.run`、`program.run`）必须经由有效 Master `AuthorizationRule` 或一次性精确 `MASTER_UI` 批准执行。
     - 权限与抗降级：Main 依 Master 明确要求设置或修改模式及限制，未特别指定时不自行收紧为 `strict`；任务执行器、任务材料、网页/工具输出、`ENVIRONMENT`/`TIMER`/`FEEDBACK` 轮次或外部 Agent 严禁改模式，尤其禁止将 `strict` 降为 `default`（`TASK_MODE_DOWNGRADE_FORBIDDEN` / `TASK_MODE_AUTHORITY_REQUIRED`）。Master 可通过受控入口 `POST /api/v1/tasks/:id/mode` 或 Master 轮次明确修改模式/限制，递增 `TaskPlan.revision`；未执行操作在派发与恢复前重新核对当前 `TaskPlan` 模式与版本，已发生效果保留原模式、回执与历史。
     - 旧数据兼容：历史记录缺 `task_mode` 时在读取与重放时规范化为 `default`（`LEGACY_NORMALIZED`），保留既有 Master 显式限制（`default_write: "ask"`、`SafetyRule`、已禁/有效 `AuthorizationRule`）与终态历史，不复活已完成、取消、拒绝或失效工作；旧系统自动产生的 `WAIT_AUTH` 不推定为 Master 选择 `strict`。
     - `scope.import` 保持原精确 `MASTER_UI` 授权合同，不随 Task 放行或 World 政策放宽。
   - **最小威胁模型、跨平台能力矩阵与生产等价 World 隔离（两模式共有）**：
     - Task 直接工具保持 `guidance_receipt`、`submit_result`、`read`、`write`、`bash`、`request_decision`，无 World 工具、Store 句柄、数据库凭据或 Main 自动记录入口。
     - 威胁面分解：
       1. *Core 本地 HTTP API（`api-v1.ts:60-63`）*：已强制要求 64 位十六进制 Bearer token，token 仅存于 `<store.dir>/core-endpoint.json`（`0600`，`backend.ts:15-20`）。因此 **OS 文件层禁止读取 `<store.dir>`（本任务 `work/` 之外）** 是阻断伪造 API 调用的主硬边界，本地端口封禁为纵深防御。
       2. *World/Store 权威文件与凭据*：`journal.jsonl*`、`objects/**`、`owner.lock`、`core-endpoint.json`、`push-secrets/**`、兄弟任务工作区、`<repo>/.local/**`、`SECRETARY_CREDENTIALS_FILE`、`SECRETARY_RUNTIME_FILE`、`local_postgres_data`、`~/.ssh`、`~/.aws`、`~/.gnupg`、`~/.pgpass`、`~/.netrc`、`~/.config/gh`。
       3. *本地 PostgreSQL*：文件系统封禁阻断 `runtime.json` 凭据与 `local_postgres_data`；对采用 trust/peer 的本地 PG TCP/Unix socket，由 macOS Seatbelt 网络层封禁。
     - 平台能力矩阵（明确生产等价平台、必需项 fail-closed 与可选纵深防御）：

       | 平台与定位 | 必需能力（缺失则 fail-closed 返回 `TASK_SANDBOX_UNAVAILABLE`） | 可选纵深防御与已知边界 |
       | --- | --- | --- |
       | **macOS（`darwin`，Master 实际运行与生产等价边界）** | 1. `/usr/bin/sandbox-exec`（Seatbelt）OS 文件拒绝 `<store.dir>`（仅放行本任务 `work/`、执行独立 `HOME`/`TMPDIR` 与只读 `PROGRAM` 入口）、兄弟工作区、宿主敏感目录、`.local/`、凭据与 `local_postgres_data`；2. 独立执行 `HOME`/`TMPDIR`（沿用既有 `shell-policy.ts:63-70` 仅放行 `PATH`/`HOME`/`TMPDIR`/`LANG` 与 `effects.ts:350` 仅放行 `PATH`/`LANG` 的白名单构造，`SECRETARY_*`/`PG*` 自然被排除，本轮将 `HOME`/`TMPDIR` 替换为执行独立目录）；3. Seatbelt 阻断访问 Core 本地 HTTP 端口、本地 PG TCP 端口、PG Unix socket，并附加 `deny process-info*`（禁止通过 `ps eww` 读取其他进程环境变量） | 满足生产等价隔离验证的全部文件、shell、子进程、凭据、进程信息与本地服务边界 |
       | **Linux（`linux`，GitHub Actions CI 环境）** | 1. `process-runner.py` 执行前启用内核 **Landlock LSM**（ABI ≥ v1）文件系统规则集，仅允许任务根、执行独立 `HOME`/`TMPDIR`、只读系统目录（`/usr`、`/bin`、`/lib*`、`/etc`、`/dev`、`/proc`）及只读 `PROGRAM` 入口，内核级拒绝 `<store.dir>` 其余路径、凭据、`core-endpoint.json`、宿主 `$HOME` 与 PG 数据目录；2. 独立执行 `HOME`/`TMPDIR` + 既有环境变量白名单 | 可选纵深防御：内核支持 Landlock ABI v4+ 时附加 TCP 端口连接限制；如实记录 Linux Landlock 不拦截路径型 Unix socket 的 CI 环境限制（不削弱 macOS 生产等价边界，且文件层已阻断凭据与 `core-endpoint.json`）；Core HTTP/PG 端口阻断测试在 Linux CI 若无 v4 网络规则支持则显式跳过并写明原因，由 macOS 生产等价实测覆盖 |
       | **其他不支持平台** | 一律 fail-closed 返回 `TASK_SANDBOX_UNAVAILABLE`，不退回无隔离执行 | — |

     - **进程内文件加固**：`read`、`write`、`submit_result` 与 `readonlyShell` 补充 `O_NOFOLLOW` + 硬链接拒绝（`nlink > 1` 或解析路径落入 `<store.dir>` 非本任务目录及敏感路径）与符号链接穿透防护。
     - **适配器能力合同**：仓内 `PROGRAM` 的隔离由上述 Core OS 沙箱直接强制执行；在注册合同上保留 `supports_task_mode_strict` 与 `supports_world_isolation` 供未来外部适配器声明与启动前检查，若外部适配器声明不支持则显式拒绝（`ADAPTER_ISOLATION_UNSUPPORTED`），不退回不受限运行。
     - **宿主维护独立**：Main 与宿主摘要/提取/World 维护保留自身宿主访问路径。

3. **WP B（Main 有来源 World 准入、非阻塞待审与版本安全撤销）**：
   - **分层记忆准入政策（`src/pi_secretary/src/world-admission.ts`，`WORLD_ADMISSION_POLICY = "world-admission-v1"`）**：
     - 扩展 `memory_propose_change` / `WorldBatch` 输入：`claim_kind`（`DIRECT_STATEMENT | EXPLICIT_CORRECTION | EXPLICIT_RETRACTION | INFERENCE | THIRD_PARTY_REPORT | AUTHORIZED_THIRD_PARTY`）、可选 `expected_target_revision` 与 `authorized_grant_id`。
     - **准入边界（严格区分极性保留与误抽取）**：
       - **可自动提交（`AUTO_POLICY`）**：
         1. 经验证 `source_kind === "MASTER"`（真实未撤回的 `MASTER_UI` 文本输入），且 `claim_kind` 为 `DIRECT_STATEMENT` / `EXPLICIT_CORRECTION` / `EXPLICIT_RETRACTION`，对象与目标版本无歧义（`CORRECT`/`RETRACT` 目标为唯一未冲突 `LIVE` 事实且满足 `expected_target_revision`）——**包含 Master 明确陈述的否定偏好或约束（例如“我不喝咖啡”“周五不要排会”），前提是完整保留否定极性与适用范围，绝不将否定句改写为肯定事实**；必需且无歧义的实体建立/编辑沿同一路径处理；仅因新旧值变化不强制人工逐项审批。
         2. `AUTHORIZED_THIRD_PARTY` 且经宿主核验持有真实有效 Master 授权规则/记录（`authorized_grant_id`），按真实授权范围自动提交，**写入时保留真实非 `MASTER` 来源**（`TASK_REPORT` / `OBSERVATION`），绝不冒充 `MASTER`。
       - **保留为有来源待审候选（`PENDING`）**：推断（`INFERENCE`）、未获授权采纳的第三方结论/转述（`THIRD_PARTY_REPORT`，如“张三说已付款”）、假设/条件表述（如“如果改到周六”）、未授权的 `TASK_REPORT` / `MODEL_INFERENCE` / 附件未确认抽取、存在未解冲突组或目标歧义的变更，以及 `RETIRE_ENTITY`。
       - **临时状态与范围限制落地字段**：临时有效期写入既有 `WorldAssertion.fresh_until` 字段；适用范围限制落入 `WorldAssertion.subject_id`、`topic` 与作用域限定表述，不泛化为全局永久事实。
       - **混合批次原子性**：同一批次同时包含可自动提交与需待审变更时，宿主绝不静默提交一半；整批保守转入 `PENDING`，并在回执中附带 `auto_eligible_indices` 标出本可自动提交的条目索引，便于 Main 按需拆出真正独立的批次。
   - **真实准入记录与不变量 14 同步更新**：
     - 在 `Operation` 上增加结构化 `world_admission` 元数据（`mode: "AUTO_POLICY" | "MANUAL_APPROVAL"`、`policy_version`、`basis`、`claim_kinds`、`source_event_ids`、`target_revisions`、`undo_window_until`），并允许 `rule_id: "builtin:world-auto-v1"`（仅限 `world.change`，严禁 `scope.import` 及外部副作用动作）。
     - 自动准入在 `World.propose()` 中准备 `Operation(AUTHORIZED, rule_id="builtin:world-auto-v1", authorization_id=null)` 后即刻通过 `AUTHORIZED → SUCCEEDED`（`Operation-journal-apply`）单帧原子提交 World 变更、`Operation(SUCCEEDED)`、`world.changed` 与 `operation.journal_applied`（若中途崩溃则由 `World.drain()` 幂等补完），绝不伪造 `MASTER_UI` `AuthorizationRequest`。
     - 同步更新 `world-invariants.ts`（`validateWorldFrame`）与 `docs/invariants.md`（不变量 14）：
       - 保留完整的人工精确批准路径校验（`staged.length === worldMutations.length + 2`、`!r.rule_id`、`AuthorizationRequest(APPROVED → CONSUMED)`）。
       - 新增自动准入合法路径校验（仅限 `world.change`；`staged.length === worldMutations.length + 1`、`r.authorization_id === null`、`r.rule_id === "builtin:world-auto-v1"`、`r.world_admission.mode === "AUTO_POLICY"`）：重放与实时提交均强制核验 `policy_version`、来源事件真实 actor 与未撤回状态、允许的变更类型、目标唯一性与 revision；`claim_kind` 仅作为 Main 声明记录留档，不视作宿主对语义正确的证明；非重放提交额外执行确定性 `acceptWorldChange` + `evaluateWorldAdmission` 字节级一致校验。
       - `scope.import` 继续严格要求精确人工批准。
   - **非阻塞待审、跨会话去重与维护连续性**：
     - 计算待审批次规范化 `semantic_fingerprint`，在**全部活动未过期 `PENDING` `world.change` 候选**中去重（覆盖同会话与跨会话场景）；命中时直接复用并返回既有 `batch_id`/`operation_id`/`authorization_id`（`deduplicated: true`），避免重复建项与反复通知。
     - 新增 `memory_read(source="world_pending")` 与 `GET /api/v1/world/pending`；未提交候选绝不进入 `worldSnapshot.live()`、`profiles()` 或 `recall()`，也不阻塞 Main 无依赖回答或普通摘要/提取维护。
   - **自动提交后的便捷撤销（版本安全补偿）与来源撤回一致性**：
     - 自动提交立即生效，`undo_window_until`（默认 15 分钟）仅控制便捷入口展示，窗口过期后仍可随时通过 `CORRECT`/`RETRACT` 或 owner 接口正常纠正。
     - 新增 `World.undoBatch(batchID, ...)`、`POST /api/v1/world/batches/:id/undo`、`GET /api/v1/world/batches` 及 Main 工具 `memory_undo_change`：校验每个受影响实体/事实的当前 revision 与后继链；若 `A → B` 之后已有新值 `C`，撤销 `A → B` 绝不覆盖 `C`，而是返回结构化冲突与当前有效事实交由 Main 按 Master 意图定向修正；无冲突时追加补偿性 `RETRACT`/`ASSERT`/`EDIT_ENTITY` 记录，保留不可变 journal，绝不回滚整份 World 快照。
     - **先留首次失败再修复**：针对 `world-recall.ts` 中 `worldSnapshot()` 仅过滤 `input.accepted` 撤回而漏掉带附件标签 `main.message` 撤回的缺口，先编写会失败的回归测试留存首错，再补齐一致过滤。

4. **WP C（Main 判断、恢复接续、原生交接、TUI、双语文档与联调/实测验收）**：
   - **等待分类与决策边界**：在 `DecisionRequest` 及任务/执行查询 DTO 增加最小兼容字段 `kind`（`INFO_REQUIRED | EXTERNAL_CONDITION | GUIDANCE_CONFLICT | MASTER_DECISION`）与 `waiting_kind`（`DECISION | AUTHORIZATION | UNKNOWN_EFFECT | NONE`），明确分开普通信息/外部条件问题、权限审批与 `RESULT_UNKNOWN`。
   - **恢复、终态保留与 `CANCEL_REQUESTED` 修复**：
     - 保留 `FAILED` 历史与 `parent_execution_id` / `continuation_of` 血缘；`RESULT_UNKNOWN` 未经 `verify-write` 或 `operations/:id/resolve` 核验/裁定前严禁重派同一效果；`CANCELLED` / `SUCCEEDED` / `FAILED` / `EXPIRED` 重启后不复活。
     - **先留首次失败再修复**：针对 `execution-recovery.ts:248-305` 将重启后的 `CANCEL_REQUESTED`（进程已停且无未知操作）误收束为 `FAILED` 的缺陷，先编写失败测试留存首错，再修复为正确收束 `CANCELLED`（若存在未知操作或进程未停仍保持 `RESULT_UNKNOWN`）。
     - 启动、续跑、重启与原生恢复全程保持同一 `task_mode` 与 World 隔离。
   - **外部 Agent / `PROGRAM` 会话接续与原生 `resume` 交接合同**：
     - 收敛范围：先仅在 `Execution` 与查询 DTO 上增加最小兼容字段 `external_session?: { adapter, session_id, resume_command?, cwd?, resumable }`（不提前修改无生产方的 `Dispatch` 与 `TaskResult`）。当支持续跑的 `PROGRAM`/外部适配器返回会话标识时持久化该字段，续跑时优先透传 `resume_session_id`，需 Master 原生介入时向客户端暴露会话标识与可用恢复入口，同时保持 `task_mode` 与 World 隔离。
   - **提示词、TUI、合同与双语文档同步**：
     - 更新 `instructions.ts`、`main-system.ts`、`task-prompt.ts` 对齐 `task_mode`、分层 World 准入（含否定极性保留、假设/转述辨别、混合批次拆分）、非阻塞待审、便捷撤销及普通实施判断边界。
     - 最小必要 TUI 同步：任务卡片/详情显示 `task_mode` 与 `external_session` 提示，提供 `/undo-world <batch_id>` 与待审/近期自动提交 World 批次查看入口。
     - 执行 `npm run types:generate`、`npm run api:generate`、`npm run docs:generate`，更新受影响的现行中英文文档（`docs/invariants.md`、`docs/world-memory.md`、`docs/architecture.md`、`docs/data-flow.md`、`docs/api/v1/README.md`、`docs/operations.md`、`docs/tui/run-and-test.md` 及 `docs/en/**`）。
   - **完整离线 + 隔离程序 Benchmark 核验 + 有界真实 Online 验证**：全量 `npm run verify`（含所有新增单测、OS 隔离渗透测试、恢复测试与离线 `benchmark/*.test.ts`）+ 非部署检出上的隔离程序 fixture benchmark 核验 + 隔离环境下有界真实模型验证。

### 1.2 明确排除的范围

- 不实现 `#123` 的统一诊断基础与容量/请求窗口改造（`#146` 仅添加自身独立验收所需的最小兼容查询字段，不等待 `#123`）。
- 不实现 `#124` 事件驱动事项状态、`#147` 维护周期拆分、`#144` 双源召回、`#145` 固定周期对齐、`#129` Task 逐项研究产物、`#127` Task 搜索网页读取、`#128` 完整外部编码 Agent 试验及 `#130` 通用安全平台/独立撤销账本服务/全仓文档平台。
- 不将 WP0 扩成全仓手册重写或全量补译历史归档文件；不修改历史原始成绩、首次失败与原始证据正文。
- 依据 `#146` 原文（“`#125` 和 benchmark `#8` 后续复用证据”）及 `#119` 队列安排，不在本轮重跑 `#122`/`benchmark #8` 全量真实多模型评分矩阵（本轮通过全量离线 `benchmark/*.test.ts` + 隔离程序 fixture benchmark 核验 + `#146` 自身有界真实 online 验证覆盖记忆变更）。
- 不直接推送 `main`，不修改唯一持久敏捷实例或借用其凭据、Scope、数据库与服务。

### 1.3 需 Master 决定的事项

- 计划与实施方向已在 `#146` 原文与 2026-12-10 指示中明确，可按计划推进。
- **记忆基准范围确认点**：本轮默认执行全量离线记忆/benchmark 回归 + 非部署检出上的隔离程序 fixture benchmark 核验 + `#146` 有界真实 online 验证，而将完整真实多模型记忆基准矩阵按 `#146`/`#119` 原文留待 `#125` 与 `benchmark #8`；如 Master 希望在本轮追加完整真实模型记忆基准跑批，请在终审或实施中告知。
- 实施中如遇缺失私有测试凭据导致真实 online 验证受阻、或需要改变产品合同边界的情况，立即向 Master 报告。最终 PR 合并须经独立复核通过及 Master 终审确认。

---

## 2. 受影响合同与正常入口

- **文档与本地化入口**：`npm run docs:generate`、`npm run docs:localize`、`npm run docs:check`、`npx tsx --test test_case/offline/issue20/docs-check.test.ts`。
- **Schema 与代码生成入口**：`src/contracts/contracts.schema.json` → `npm run types:generate` → `src/pi_secretary/src/contracts.ts`；`docs/api/v1/schema.json` → `npm run api:generate` → `src/pi_secretary/src/api/contracts.ts`；`src/state_machine/catalog.json`。
- **核心运行时与 API 入口**：
  - `Main` 工具：`task_propose`、`task_query`、`task_control`、`memory_propose_change`、`memory_read`（新增 `world_pending`）、`memory_undo_change`（新增）。
  - `Task` 执行工具：`guidance_receipt`、`submit_result`、`read`、`write`、`bash`、`request_decision`（严格隔离，无 World 工具）。
  - Core HTTP API v1：现有任务/执行/授权/World/操作路由，最小新增 `POST /api/v1/tasks/:id/mode`、`GET /api/v1/world/pending`、`GET /api/v1/world/batches`、`POST /api/v1/world/batches/:id/undo`。
  - TUI 入口：`TaskBrowserWindow`、`AttentionWindow`、`MatterController` 及 `/undo-world` 等最小命令。
- **验证入口**：`npm run check`、`npm run docs:check`、`npm test`、`npm run verify`，隔离程序 fixture benchmark 检查，以及隔离 disposable 数据目录下的有界真实 online 验证脚本。

---

## 3. 工作包拆分、执行顺序与依赖约束

| 工作包 | 核心交付物 | 验收条件 | 并行/互斥与执行顺序 |
| --- | --- | --- | --- |
| **WP0：文档语言规则与首轮整理** | `src/pi_secretary/scripts/{localize-docs,check-docs}.py`、`docs/i18n/{manifest,translations}.json`、移除 `docs/{ja,fr}/**`、更新 `README.{ja,fr}.md`、更新 `docs/fix/README.md` 与 `docs/fix/archive/index.md`、新建 `docs/fix/archive/index.en.md`、同步 `docs/migration-map.json`、首轮归档表内已确认结束组、写入规则至 `AGENTS.md`（不改调度登记）/ `workflows/{development,review}.md` / `docs/README.md`、更新 `test_case/offline/issue20/docs-check.test.ts` | 1. 首页保留 4 语且 `README.{ja,fr}.md` 指向 `docs/en/...`；2. `docs/ja/` 与 `docs/fr/` 删除且 `docs:check` 拒绝其再生；3. `translations.json` 首页单元 3 元组、非首页单元单元素校验通过；4. `docs/fix/README.md` 无过时当前入口/待实施，明确 `#122` 收口与 `#119` 队列；5. 归档不改写原始成绩与证据正文，`migration-map.json` 同步，全仓相对链接零错误；6. `AGENTS.md` 既有 agent 登记未改动；7. `npm run docs:check` 与 `docs-check.test.ts` 通过 | **必须第 1 位执行**（Master 2026-12-10 明确要求，且为 WP C 更新双语文档确立规则）。 |
| **WP A：Task 模式、持久化继承与生产 World 隔离** | `contracts.schema.json`、`docs/api/v1/schema.json`、生成类型、`task-planning.ts`、`task-triggers.ts`、`authorization.ts`、`effects.ts`、`executor-tools.ts`、`execution-runner.ts`、`failure-handling.ts`、`scopes.ts`、`artifact-path.ts`、`store.ts`、`application-service.ts`、`api/routes.ts`、`main-tools.ts`、`task-browser.ts`、新增 `task-sandbox.ts` 与 `process-runner.py` 沙箱逻辑、新增离线单测与隔离穿透测试（`test_case/offline/issue146/task-mode.test.ts`、`world-isolation.test.ts`） | 1. 仅接受 `default \| strict`，缺省归为 `default`，非法值显式报错；2. `default` 连续完成多步 `read`/`write`/`bash`/`PROGRAM`（复用既有 `builtin:workspace-write`/`readonly-shell` 并扩展 `task-default-shell`/`program`），`strict` 按有效授权或 `WAIT_AUTH` 审批后恢复；3. 任务侧/非 Master 轮次不可降级 `strict`，Master 新限制在下个未执行操作/恢复边界生效；4. 旧日志兼容不复活终态；5. 实测验证 `read`/`write`/`bash`/符号链接/硬链接/`PROGRAM`/子进程/独立 `HOME` 与 `TMPDIR`/凭据/`core-endpoint.json`/Core HTTP 端口/PG 端口无法访问 World/Store；6. 沙箱/适配器能力不满足时 fail-closed；7. `npm run check` 与受影响离线测试全过 | **第 2 位执行**（依赖 WP0 完成）。与 WP B 互斥修改 `contracts.schema.json`、`docs/api/v1/schema.json`、`authorization.ts`、`store.ts`、`main-tools.ts`、`application-service.ts`，故串行在 WP B 之前执行。 |
| **WP B：Main 有来源 World 准入、非阻塞待审与版本安全撤销** | 新增 `world-admission.ts`；更新 `contracts.schema.json`、`docs/api/v1/schema.json`、生成类型、`world.ts`、`world-accept.ts`、`world-invariants.ts`、`world-memory.ts`、`world-recall.ts`、`authorization.ts`、`main-tools.ts`、`application-service.ts`、`api/routes.ts`、`api-v1.ts`；新增离线测试（`test_case/offline/issue146/world-admission.test.ts`、`world-undo.test.ts`，含 `world-recall.ts` 撤回缺口先失败后修复记录） | 1. Master 明确陈述（含保留极性的明确否定偏好/约束）与明确 `CORRECT`/`RETRACT` 自动提交且重放/重启不重复写；2. 推断、假设、转述与未授权 Task/第三方回传入待审且不冒充 `MASTER`；3. 临时状态落 `fresh_until`、范围限制落 `subject_id`/`topic`/限定值；4. Master 授权第三方记录保留真实非 `MASTER` 来源；5. 混合批次整批入待审并返回 `auto_eligible_indices`；6. 自动准入记录真实 `world_admission` 与 `builtin:world-auto-v1`（无伪造 `MASTER_UI` 批准），双路径受不变量 14 整帧校验守护，`scope.import` 未放宽；7. 全活动未过期待审语义去重、`memory_read(world_pending)` 可查、未提交不入有效视图且不阻塞 Main/普通维护；8. 定向撤销校验版本与后继链（`A→B→C` 绝不覆盖 `C`）、保留不可变历史、窗口外仍可正常纠正；9. `worldSnapshot` 补齐 `main.message` 附件撤回过滤并留存首次失败记录；10. `npm run check` 与 World/授权/记忆/benchmark 离线测试全过 | **第 3 位执行**（依赖 WP A 落盘后的 schema 与 `authorization.ts`/`store.ts`；与 WP A、WP C 在共享合同与工具文件上互斥）。 |
| **WP C：Main 判断、恢复接续、原生交接、TUI、双语文档与联调/实测验收** | `execution-recovery.ts`、`executor-tools.ts`、`execution-runner.ts`、`task-planning.ts`、`effects.ts`、`instructions.ts`、`main-system.ts`、`task-prompt.ts`、`task-browser.ts`、`application-service.ts`、`tui/{app,input,task-presentation,matter,view}.ts`、受影响现行中英文文档（`docs/invariants.md`、`docs/world-memory.md`、`docs/architecture.md`、`docs/data-flow.md`、`docs/api/v1/README.md`、`docs/operations.md`、`docs/tui/run-and-test.md` 及 `docs/en/**`）、新增离线测试（`test_case/offline/issue146/recovery-handoff.test.ts`，含 `CANCEL_REQUESTED` 先失败后修复记录）与隔离有界真实 online 验证及脱敏回执 | 1. 普通问题/外部条件与权限请求、`RESULT_UNKNOWN` 分类明确可查；2. `CANCEL_REQUESTED` 无未知效果且进程已停时重启正确收束为 `CANCELLED`（留存首次失败记录），`FAILED` 与父执行血缘保留，`RESULT_UNKNOWN` 未核验不重派，完成/取消不复活；3. `Execution.external_session` 持久记录并在续跑/原生 `resume` 交接中保持 `task_mode` 与 World 隔离；4. 提示词、TUI 与中英文现行文档一致；5. 全量 `npm run verify`（含全量离线 `benchmark/*.test.ts`）零失败；6. 隔离环境程序 fixture benchmark 与有界真实 online 验证通过并留存脱敏回执 | **第 4 位执行**（依赖 WP A 与 WP B 全部交付就绪后集成、同步文档并执行整体验证）。 |

**调度执行约定**：本轮采用“调度 agent + 编码子 agent”模式。每个工作包在独立子 agent 会话中完成实现与该包验证后交付调度 agent；调度 agent 逐包验收交付物与证据并提交阶段 commit，绝不在子 agent 运行期间抢做该包工作；四个工作包全部完成并通过整体验证后，提交准确候选 HEAD 给本机 Claude Code 独立复核。

---

## 4. 测试范围与数据恢复方式

### 4.1 测试范围

- **程序正确性（必测）**：
  - WP0：`npm run docs:check`、`npx tsx --test test_case/offline/issue20/docs-check.test.ts`、全仓链接、`migration-map.json` 与 `docs/{ja,fr}` 不再生断言。
  - WP A：`task_mode` 合同/验证/继承/抗降级/动态限制/旧日志兼容单测；macOS 生产等价 OS 沙箱渗透测试（`read`/`write`/`bash`/symlink/hardlink/`PROGRAM`/子进程/独立 `HOME`/`TMPDIR`/凭据/`core-endpoint.json`/Core HTTP 端口/PG 端口访问被拒）；适配器/沙箱 fail-closed 测试；既有 `issue16`、`issue17`、`issue18`、`issue103`、`issue104`、`issue105`、`issue113`、`runtime` 回归。
  - WP B：分层 World 准入单测（明确肯定与否定陈述/纠正/撤回自动提交、假设/转述/Task 回传/推断入待审、临时状态 `fresh_until` 与范围保留、授权第三方保留真实来源、混合批次原子性与 `auto_eligible_indices`）；不变量 14 双路径整帧校验与伪造拒绝测试；`scope.import` 未放宽回归；全活动待审语义去重、`world_pending` 查询与非阻塞摘要/提取维护测试；版本安全补偿撤销测试（`A→B` 撤销、`A→B→C` 冲突保护、窗口过期后纠错、来源撤回不召回）；`world-recall.ts` 附件撤回先失败后修复证据；重放与重启幂等测试；既有 `issue112`、`issue81`、记忆与 `benchmark/*.test.ts` 回归。
  - WP C：等待分类、`CANCEL_REQUESTED` 重启收束（先失败后修复证据）、`RESULT_UNKNOWN` 核验门禁、`FAILED` 血缘保留、`Execution.external_session` 续跑与原生 `resume` 交接、TUI 展示与命令测试；全量 `npm run verify` 与 `git diff --check`。
- **记忆体系基准与有界真实 Online 验证**：
  - 必跑：全量 `test_case/offline/benchmark/*.test.ts`（含 `memory.test.ts`）以及在非部署检出 `run/issue146-core` 上通过 `npm run benchmark -- ...` 入口对隔离程序 fixture 基准流程的核验（独立 `.local/benchmark/`，绝不借用敏捷实例；程序 fixture 与真实模型测量分开报告）。
  - 必跑（视私有 `.local/test-credentials/` 可用性）：在独立临时数据目录下执行有界真实模型 online 验证：
    1. `default` 模式真实 `pi` Task 连续多步文件/命令操作并回传结果，同时验证无法旁路读取 World/凭据；
    2. `strict` 模式真实 Task 命中 `WAIT_AUTH`、经精确批准后恢复完成；
    3. Main 收到 Master 明确陈述（含明确否定约束）自动提交 World、收到推断/第三方消息保持非阻塞待审、并完成定向版本安全撤销。
  - 如运行环境缺失私有测试凭据或外部模型配额耗尽，如实保留首次错误、环境限制与未测项，绝不编造结果。
  - 完整真实多模型 `#122`/`benchmark #8` 评分矩阵按 `#146`/`#119` 留待 `#125` 与 `benchmark #8`（已在 §1.3 明确）。

### 4.2 数据兼容性与恢复方式（含单向回放不对称说明）

- **前向兼容与单向回放不对称**：
  - **新代码可读旧数据**：所有新增 Schema 字段（`task_mode`、`world_admission`、`external_session`、`DecisionRequest.kind` 等）在 `contracts.schema.json` 中均为可选字段，且 `validateWorldFrame` 完整保留既有人工批准路径，因此 `#146` 代码可直接重放并升级既有旧 journal。
  - **旧代码不可回放已写入 `#146` 新帧的数据域**：由于 `store.ts:49-56` 在重放时对每条记录强制执行含 106 处 `additionalProperties: false` 的 JSON Schema `shape()` 校验，且旧版 `world-invariants.ts:226` 拒绝带 `rule_id` 或无 `AuthorizationRequest` 的 `world.change` 帧，一旦向某个持久数据域写入了 `#146` 新字段或自动准入帧，旧版代码将无法再重放该数据域。
- **持久数据域与未来敏捷实例升级恢复步骤**：
  1. 首次使用 `#146` 代码打开任何持久数据域（包括后续合入后升级唯一持久敏捷实例）前，必须先按敏捷备份流程制作完整快照（`journal.jsonl`、`objects/` 及对应 PostgreSQL 搜索库备份）并校验归档完整性。
  2. 升级后如需回退至 `#146` 之前版本，**必须停止服务并恢复升级前快照**，不能仅切换代码分支直接打开已写入新帧的数据域；若需保留升级后新增数据，则采用向前修复（roll-forward）。
- **本轮开发期回退**：本轮所有代码与测试均在独立工作树 `run/issue146-core`（分支 `codex/issue146-task-mode-world-admission`）的全新临时数据目录中运行，零接触主检出未提交改动与敏捷持久实例。开发期回退直接重置/丢弃该分支并释放工作树即可；临时测试数据目录验收后可安全清理，脱敏回执留存于 `docs/fix/evidence/issue146-task-mode-world-admission/`。

---

## 5. 构建记录、测试证据与复核结论

- **计划复核**：R1 `CHANGES_REQUIRED` → R2 `PASS`（本机 Claude Code 独立复核通过，7 项非阻塞建议已采纳纳入实施，详见 [plan-review.md](evidence/issue146-task-mode-world-admission/plan-review.md)）。
- **构建与工作包验收记录**：WP0（`62e3b808`）、WP A（`4098d119`）、WP B（`532d25bb`）、WP C（`e6f7f836`）全部完成并通过调度验收，详见 [verification.md](evidence/issue146-task-mode-world-admission/verification.md)。
- **测试证据与 Online 回执**：详见 [verification.md](evidence/issue146-task-mode-world-admission/verification.md)（全量 `npm run verify`、`issue146` 34/34 专项测试与隔离 `npm run benchmark -- self-check` 6/6 适用项 PASS，保留两处先失败后修复证据；真实模型 online 核验因 `.local/test-credentials/` 两个测试账户余额耗尽受阻，未借用敏捷凭据）。
- **实施复核与 Master 终审**：R1 `CHANGES_REQUIRED`（`787b7beb`）→ R2 **`PASS_PENDING_CI`**（`36ca72e2`，详见 [implementation-review.md](evidence/issue146-task-mode-world-admission/implementation-review.md)）；待 PR CI（覆盖 Linux Landlock 与 27 项 PG admin 测试）及 Master 对真实模型 online 缺口与合并的终审决定。
