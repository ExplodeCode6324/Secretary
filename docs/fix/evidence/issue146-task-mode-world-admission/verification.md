# Issue #146 构建、首错与验证回执（2026-12-10）

- **关联计划**：[中文计划](../../fix_20261210_issue146_task_mode_world_admission.md) · [English Plan](../../fix_20261210_issue146_task_mode_world_admission.en.md)
- **分支与基线**：`codex/issue146-task-mode-world-admission`，基于 `origin/main` `def17d7294e3cfe26f6fda56069279183487e173`（独立非部署工作树 `run/issue146-core`）
- **阶段提交链**：
  1. `e8aaa8997410b3f0b2faad235d803950358c986b` — R2 计划与本机 Claude Code 计划复核 `PASS` 回执
  2. `62e3b808b49ee324e259b2fee652dbc32868ed9f` — WP0：文档语言范围收敛、本地化脚本与首轮归档
  3. `4098d1198293c3e39f1d12ed6b3ac725e2627d5c` — WP A：`task_mode`（`default | strict`）、持久化继承与 OS 级 World 隔离
  4. `532d25bbb02703fd84b5386f8d479286024c5c48` — WP B：Main 有来源 World 准入、不变量 14 双路径、跨会话待审去重与版本安全撤销
  5. `e6f7f83685e63d09716b5eff6c38931756ce47c1` — WP C：等待分类、`CANCEL_REQUESTED` 修复、`Execution.external_session`、提示词、TUI、双语文档与联调验证

---

## 1. 首次失败留存记录（先复现后修复）

### 1.1 WP B：`world-recall.ts` 漏滤带撤回附件标签的 `main.message`

- **复现命令**（修改 `world-recall.ts` 之前）：`npx tsx --test test_case/offline/issue146/world-undo.test.ts`
- **首次失败摘要**：
  - `✖ worldSnapshot excludes facts backed by main.message carrying a withdrawn attachment tag across live/profiles/recall/browse`
  - `AssertionError [ERR_ASSERTION]: main.message carrying withdrawn attachment tag must be marked EVIDENCE_WITHDRAWN`
  - `+ actual: 'ACTIVE'` / `- expected: 'EVIDENCE_WITHDRAWN'`
- **修复与复测**：在 `world-recall.ts`（`worldSnapshot()`）补齐对 `main.message` 附件标签撤回的检查，并在 `world.ts`（`browse()`）非历史模式下过滤 `EVIDENCE_WITHDRAWN`；复测通过。

### 1.2 WP C：`execution-recovery.ts` 重启时将 `CANCEL_REQUESTED` 误收束为 `FAILED`

- **复现命令**（修改 `execution-recovery.ts` 之前）：`npx tsx --test test_case/offline/issue146/recovery-handoff.test.ts`
- **首次失败摘要**：
  - `✖ CANCEL_REQUESTED with zero unknown operations and stopped processes settles as CANCELLED on restart`
  - `AssertionError [ERR_ASSERTION]: Expected values to be strictly equal: + actual 'FAILED' / - expected 'CANCELLED'`
- **修复与复测**：修复 `execution-recovery.ts` 对 `CANCEL_REQUESTED` 在无未知操作且进程确认停止时的重启收束路径为 `CANCELLED`（若存在未知操作或进程未停仍保持 `RESULT_UNKNOWN`）；复测通过。

### 1.3 实施过程其他首错记录

- **WP B API 路由顺序首错**：初次回归 `issue8/api.test.ts` 时检测到 `tasks/:id/mode` 与 `world/batches/:id/undo` 在路由/OpenAPI 清单顺序不一致（1 fail）；修正顺序并重跑 `npm run api:generate` 后 `issue8` + `issue146` 全部通过。
- **WP C `test-issue146-live.ts` 初次类型错误与模型解析错误**：首次 `tsc --noEmit` 报 `decide()` 传参形式与 `FactView`/`WorldAssertion` 状态字段名不匹配（4 errors），以及 `openai/gpt-6.1-sol` 未在 `pi-ai` 内置注册表中；修正为 `ApprovalCommand` 对象、`status === "LIVE"` 及复用 `test_case/online/benchmark/live-model.ts` 的 `descriptor()` 后通过。
- **隔离 benchmark `self-check` 初次路径校验拒绝**：首次传入 `/tmp/...` 触发 `SYMLINK_PATH`，二次传入 `/private/tmp/...` 触发 `OUTSIDE_BENCHMARK_ROOT`；按 `workflows/development.md` 规范改用非部署工作树内 `.local/benchmark/issue146-selfcheck` 后通过，随后清理该临时目录。
- **PR #177 首次 CI（run `48564032543`，`237d4422`）**：`Core (macOS)` 通过（9m43s）；`Core (Linux)` 1,381 项中 1,377 通过、2 项失败（Linux Landlock 与 `issue146` 全部通过）：
  1. `test_case/offline/issue81/history.test.ts:204`（`ATTACHMENT_SOURCE_WITHDRAWN`）：`World.findActivePendingByFingerprint` 去重复用了来源附件已撤回的旧待审批次；已在 `world.ts` 增加 `pendingBatchActive()` 过滤撤回/失效待审并在 `world-admission.test.ts` 补齐离线回归测试。
  2. `test_case/offline/issue21/read.test.ts:97`：`36ca72e2` 扩写 `memory_undo_change` 描述使 Main 工具 schema 超出该用例预算边界；已在 `main-tools.ts` 收紧工具描述字节数后通过。

---

## 2. 程序正确性与离线全量验证

运行环境：macOS (`darwin`)，Node.js v22.22.0，非部署独立工作树 `run/issue146-core`。

| 检查项 | 命令 | 结果 |
| --- | --- | --- |
| TypeScript 类型检查 | `npm run check`（`tsc --noEmit`） | **PASS**（0 错误） |
| 文档与双语本地化检查 | `npm run docs:check` | **PASS**（587 Markdown、4126 本地链接、0 错误；135 sources / 137 localized pages / 719 translation units current；确认 `docs/ja/` 与 `docs/fr/` 不存在） |
| Issue #146 专项全套 | `npx tsx --test --test-concurrency=1 "test_case/offline/issue146/*.test.ts"` | **34/34 PASS**（0 fail，0 skip；覆盖 WP A `task_mode` 与 macOS Seatbelt / Linux Landlock `/proc/self` 隔离、WP B 分层准入/不变量 14/去重/撤销与 `MAIN` 撤销权限定边界/撤回、WP C 恢复/等待分类/`external_session`/提示词/TUI） |
| 全量离线测试与验证（`e6f7f836`） | `npm run verify` | **PASS**（1,379 tests：**1,352 pass**、**0 fail**、27 skip 均为本机未设 `SECRETARY_TEST_DATABASE_URL` 的 PG admin 门控测试；含全量 `test_case/offline/benchmark/*.test.ts`） |
| R2 修复后定向回归（`36ca72e2`） | `npx tsx --test --test-concurrency=1 "test_case/offline/issue146/*.test.ts" "test_case/offline/issue112/world.test.ts" "test_case/offline/issue113/import.test.ts" "test_case/offline/issue20/docs-check.test.ts"` | **PASS**（**62/62 pass**、0 fail、0 skip；含 `issue146` **34/34 pass**，由本机 Claude Code 独立复跑核实） |
| 差异格式检查 | `git diff --check` | **PASS**（0 问题） |

---

## 3. 隔离程序 Fixture Benchmark 核验（与真实模型测量分列）

- **命令**：`npm run benchmark -- self-check --root <worktree>/.local/benchmark/issue146-selfcheck`（非部署检出，运行后已清理临时设施目录，零触碰敏捷实例）
- **结论**：**6/6 适用项 PASS**，`first_failure: null`
  - `fresh-domain`: `PASS`
  - `same-run-restart`: `PASS`
  - `restore-continue`: `PASS`
  - `tool-boundary`: `PASS`
  - `checkpoint-integrity`: `PASS`
  - `evidence-preserving-clean`: `PASS`
  - `memory-workload`: `NOT_APPLICABLE`（具体记忆评测题库归属 `#121`/`benchmark #8`）

---

## 4. 有界真实 Online 验证与未测限制（如实留存首错）

使用独立脚本 `test_case/online/test-issue146-live.ts`、全新临时数据目录与私有测试凭据目录 `.local/test-credentials/`（严格遵守 `AGENTS.md`，**未借用敏捷实例凭据、Scope、数据库或服务**）：

| 尝试轮次 | Provider / Model | 日期 (UTC) | 模型调用 / Token | 结果与脱敏首错 |
| --- | --- | --- | --- | --- |
| 1 | `deepseek` / `deepseek-flash` | `2026-12-10T07:40:54Z` | 4 calls / 0 tokens | **受阻（余额不足）**：HTTP `402` `insufficient_balance_error`（`request_id: e47ff055-f749-4e41-aacb-89d1c72224c0`） |
| 2 | `openai` / `gpt-6.1-sol` | `2026-12-10T13:08:09Z` | 3 calls / 0 tokens | **受阻（余额不足）**：`You have no credits remaining.` |

### 覆盖缺口与限制说明

1. **真实模型 Online 链路未完成实测**：因私有 `.local/test-credentials/` 下 DeepSeek 与 OpenAI 两个测试账户均余额耗尽，且严禁借用敏捷实例凭据，脚本 `test_case/online/test-issue146-live.ts` 的 3 项真实模型场景（`default` 多步 `pi` Task + 沙箱、`strict` `WAIT_AUTH` 审批恢复、Main 自动 World 提交/非阻塞待审/版本安全撤销）尚未产生真实模型通过回执。待 Master 决定是否在补充测试凭据余额后复测，或基于当前全量离线 + OS 沙箱 + 程序 fixture 验证推进。
2. **Linux CI Landlock 与 PG admin 测试**：本地环境为 macOS（验证了生产等价 Seatbelt 文件/端口/Unix socket/`process-info*` 隔离）；Linux 内核 Landlock 实际运行及 27 项需 `SECRETARY_TEST_DATABASE_URL` 的 PG admin 测试待 GitHub Actions `core`（Linux）CI 实跑确认。
3. **单向数据回放不对称**：已按计划 §4.2 在 `docs/operations.md` 注明，旧代码不可回放已写入 `#146` 新字段或自动准入帧的数据域；未来升级持久敏捷实例前须先完成完整备份快照。
