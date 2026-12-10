# Issue #146 计划复核记录

## R1 复核（2026-12-10）

- **复核者**：本机 Claude Code CLI（独立复核，未参与本轮调度或编写）
- **复核范围**：`run/issue146-core`（分支 `codex/issue146-task-mode-world-admission`，基线 `origin/main` `def17d72`）；审查 `docs/fix/fix_20261210_issue146_task_mode_world_admission.md` 与 `.en.md`，对照 `gh issue view 146`、`AGENTS.md`、`workflows/{development,review}.md`、`docs/fix/{README.md,archive/README.md,archive/index.md}`、`docs/migration-map.json`、`docs/invariants.md` 及相关脚本/源码/schema。
- **结论**：`CHANGES_REQUIRED`（6 项阻塞项 + 11 项非阻塞建议）。

### R1 阻塞项与修订处置

| 编号 | 复核发现 | R2 修订处置 |
| --- | --- | --- |
| B1 | §4.2 声称新字段可选、丢弃分支即可回退，忽略了 `store.ts:49-56` 的 `additionalProperties: false` 与 `world-invariants.ts:226` 导致的新旧数据回放不对称 | 采纳：在 §4.2 写明“新代码可读旧日志、旧代码不可回放含 `#146` 新字段/自动准入帧的日志”的不对称性；规定首次接触任何持久数据域（含后续敏捷升级）前必须先留存快照备份，回退需恢复升级前快照或向前修复，并区分本轮临时开发数据域与持久域回退路径。 |
| B2 | WP A Linux 沙箱表述前后矛盾（Landlock v4+ 才阻断端口又写无法落实就拒绝），且未区分必选边界、纵深防御与生产等价平台 | 采纳：在 §1.1 WP A 补齐最小威胁模型与平台能力矩阵：明确 macOS 为生产等价边界（强制 `sandbox-exec` 文件拒绝 + 隔离 `HOME`/`TMPDIR` + Core HTTP/PG 端口及 PG Unix socket 拒绝，缺失则 fail-closed `TASK_SANDBOX_UNAVAILABLE`）；Linux CI 强制 Landlock 文件系统规则集 + 隔离 `HOME`/`TMPDIR`（保护 `core-endpoint.json` Bearer token 及全部 Store/凭据文件，缺失则 fail-closed），Landlock v4+ TCP 端口阻断列为可选纵深防御，并如实注明 Linux Landlock 不拦截路径型 Unix socket 的 CI 限制。 |
| B3 | 计划将“否定”一律归入待审，偏离 Issue B1（Master 明确否定偏好/约束如“我不喝咖啡”应保留极性后自动提交），且未写明临时状态与范围限制落地字段 | 采纳：在 §1.1 WP B 明确区分“Master 明确否定陈述/约束（保留否定极性与适用范围后可自动提交）”与“推断/假设/转述/歧义或将否定误抽为肯定事实（必须进入待审或拒绝自动提交）”；写明临时状态使用 `WorldAssertion.fresh_until`，范围限制落入 `subject_id`/`topic`/作用域限定值。 |
| B4 | 记忆基准豁免依据不足（WP B 修改了 World 准入与 `world-recall.ts`，与 `development.md:15` 要求冲突） | 采纳：在 §1.2、§1.3 与 §4.1 明确纳入全量离线记忆与 benchmark 套件（`test_case/offline/benchmark/*.test.ts`、`issue112/*`、`runtime/memory*.test.ts`、`issue81/*`）以及非部署检出上的隔离程序 fixture benchmark 核验；同时引用 `#146` 原文“#125 和 benchmark #8 后续复用证据”及 `#119` 队列说明真实多模型评测矩阵后置至 `#125`/`benchmark #8`，若 Master 要求本轮追加真实模型记忆基准跑批则在 §1.3 留出确认口。 |
| B5 | 调度角色覆盖 `AGENTS.md` 当前登记缺少可追溯回执，且措辞称为“旧的” | 采纳：新建 [master-authorization.md](master-authorization.md) 留存脱敏 Master 2026-12-10 指示回执，移除“旧的”措辞，并在 WP0 明确承诺修订 `AGENTS.md` 仅增补文档语言与归档规则、不改动现有调度/执行/复核登记。 |
| B6 | WP0 归档候选缺少逐项“已结束”的依据 | 采纳：通过 `gh issue list` 与 `gh pr list` 逐项核实 `#10`、`#27`、`#58`–`#63`、`#79`–`#84`、`#91`–`#94`、`#103`–`#106`、`#111`–`#114`、`#120`–`#122` 及 PR `#149` 的 `CLOSED` 状态与合并提交 SHA，并在 §1.1 WP0 逐项列出依据及保留在原位项目的外部链接理由。 |

### R1 非阻塞建议与采纳情况

1. **复用已有 builtin**：采纳，复用 `builtin:workspace-write` 与 `builtin:readonly-shell`，仅新增 `builtin:task-default-shell` 与 `builtin:task-default-program`。
2. **环境变量表述收窄**：采纳，注明 `SECRETARY_*`/`PG*` 已由 `shell-policy.ts` 与 `effects.ts` 剥离，本轮新增聚焦于替换独立 `HOME`/`TMPDIR`。
3. **适配器自声明标志定位**：采纳，明确仓内 `PROGRAM` 隔离由 Core 沙箱直接强制执行，`supports_world_isolation`/`supports_task_mode_strict` 作为未来外部适配器的合同校验保留。
4. **`external_session` 范围收敛**：采纳，先仅加在 `Execution` 与查询 DTO 上，不提前加到 `Dispatch` 和 `TaskResult`。
5. **待审去重范围**：采纳，改为在全部活动未过期 `PENDING` 候选中按 `semantic_fingerprint` 去重，避免跨会话重复建项。
6. **不变量 14 自动路径重演清单**：采纳，写明重演时强制核验 `policy_version`、`rule_id`、`authorization_id === null`、真实来源事件 actor 与未撤回状态、允许的变更类型、目标唯一性与 revision；`claim_kind` 仅作为 Main 声明记录，不视作宿主证明。
7. **混合批次辅助拆分**：采纳，整批转 `PENDING` 时在回执中列出 `auto_eligible_indices` 方便 Main 拆分独立批次。
8. **WP0 catalog 与生成规则**：采纳，明确首页 `README.zh-CN.md` 保留 `('en', 'ja', 'fr')` 与三元组条目，非首页源仅生成 `('en',)` 且仅要求 `[en]`（与首页共用的 key 保持三元组）。
9. **归档同步 `migration-map.json` 与 `index.en.md` 新建**：采纳，在 WP0 明确同步更新 `docs/migration-map.json`、更新既有 `docs/fix/archive/index.md` 并新建 `docs/fix/archive/index.en.md`。
10. **证据目录提前创建**：采纳，已创建 `evidence/issue146-task-mode-world-admission/` 并写入本文件与 `master-authorization.md`。
11. **保留首次失败证据**：采纳，WP B（`world-recall.ts` 撤回缺口）与 WP C（`CANCEL_REQUESTED` 重启误收束为 `FAILED`）均先编写复现失败测试并记录首错，再实施修复。

---

## R2 复核（2026-12-10）

- **复核者**：本机 Claude Code CLI（独立复核，未修改任何文件）
- **查阅范围**：
  - 计划与证据：`docs/fix/fix_20261210_issue146_task_mode_world_admission{,.en}.md`、`evidence/issue146-task-mode-world-admission/{master-authorization,plan-review}.md`
  - 流程与源码：`workflows/{review,development}.md`、`store.ts:45-60`、`world-invariants.ts:218-236`、`api-v1.ts:55-66`、`backend.ts:12-22`、`shell-policy.ts:60-72`、`effects.ts:346-354`、`execution-recovery.ts:248-305`、`world-recall.ts`、`authorization.ts`、`check-docs.py:12-18`、`contracts.schema.json`、`.github/workflows/verify.yml`、`package.json`、`docs/operations.md:124`、`test_case/online/benchmark/*`、`test_case/offline/{benchmark,issue112,issue81,runtime}`
  - 核对命令：`gh issue list --state all`、`gh pr list --state all`、`gh pr view 149`、`find docs/ja docs/fr -type f | wc -l`（254）、`grep -c additionalProperties:false`（106）
- **结论**：**`PASS`**（计划阶段；B1–B6 全部验证通过，R1 全部 11 项建议已落盘，中英文一致，无新阻塞项，可进入 WP0 实施）。

### R2 非阻塞建议与采纳处置

| 编号 | 非阻塞建议 | 处置 |
| --- | --- | --- |
| N1 | `#121` 引用方仅包含 `README.md` 与 `grading-migration.ts`，不含 `assessment-report.ts` | 已在计划表修正 |
| N2 | `shell-policy.ts` / `effects.ts` 是环境变量白名单构造而非显式剥离逻辑 | 已修正计划措辞 |
| N3 | 确认 GitHub `ubuntu-latest` CI 内核 Landlock 支持情况，如不可用记录首次结果并报 Master | 纳入 WP A 实施与 CI 验证检查项 |
| N4 | Linux 无 v4 网络规则时显式跳过 Core HTTP/PG 端口拒绝测试并写明原因，由 macOS 生产实测覆盖 | 已写入计划矩阵与 WP A 测试范围 |
| N5 | macOS Seatbelt 增加 `deny process-info*`（target others）防 `ps eww` 读取其他进程环境变量并补测试 | 已写入计划矩阵并纳入 WP A 沙箱实现与测试 |
| N6 | 程序 fixture benchmark 核验明确使用 `npm run benchmark -- ...` 入口，与真实模型测量分列报告 | 已更新计划 §4.1 |
| N7 | 首笔计划提交纳入四份受审文档并记录提交 SHA | 随本轮首笔提交固定计划版本 |
