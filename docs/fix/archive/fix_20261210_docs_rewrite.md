# 按当前代码重写主线文档计划（2026-12-10）

## 范围与背景

- **仓库与基线**：`ExplodeCode6324/Secretary`，基于最新远端 `origin/main`（`519a5d7c`，PR #148 合并后）建立独立开发工作树与分支 `codex/docs-rewrite-20261210`，目标分支 `main`。主开发目录 `secretary-core` 存在 2026-12-05 至 2026-12-06 遗留的未提交本地改动，本轮不触碰该工作树。
- **角色分工**：Master 在本轮明确指定调度 agent 与编码 agent 为当前会话（Antigravity），独立复核 agent 为本机 Claude Code CLI（显式覆盖 `origin/main` 上旧版 `AGENTS.md` 中“调度硬性注册为 Codex”的旧登记）。复核通过后提交 Master 终审 PR，确认后再由复核者按流程合并。
- **计划复核结论**：已获本机 Claude Code 独立复核通过（`PASS_PENDING_CI`，无阻塞项，6 条非阻塞意见 N1–N6 全部采纳），详见[计划复核记录](evidence/docs-rewrite-20261210/plan-review.md)。
- **目标**：在 `#122`（PR #148）收口后，严格对照当前源码重写现行主线文档，使其准确承接 `#119` 串行修复队列（`#146` → `#123` → `#124` → `#147` → `#144` → `#145` → `#129` → `#127` → `#125` → `#126`）及后续阶段规划：
  1. 所有功能描述、入口命令、工具列表、环境变量与限制严格以当前代码为准；已过时的逻辑表述全部更新；open issue 中登记的显著缺陷逐项标注当前行为与对应修复 issue 编号。
  2. 在项目 README 中链接至 [secretary-benchmark](https://github.com/ExplodeCode6324/secretary-benchmark)，并写明后续四阶段规划：完善记忆体系 → 完善外围脚手架（外部 Agent 接入）→ 做 benchmark 基准测试并根据测试结果定向优化（长期任务，前置完成后可与其他任务并行）→ 开始 portable 设备的构建。
  3. 统一语言风格：将混入中文主文档的英文补丁段落重写为自然中文，优化表述，删去过于防御性的套话与重复免责句，保留真实的工程边界与协议约束。

## 已核实的源码与文档偏差

1. **启停入口偏差**：`README.zh-CN.md` 仍写 `npm start` 启动默认 `.demo-data` fixture 实例，但 `package.json` 已将 `start`/`stop`/`core`/`tui` 路由至 `scripts/agile.mjs`（强制清除 `SECRETARY_*` 并锁定 `data/core` 敏捷 live 实例）；`docs/tui/run-and-test.md` 中 `SECRETARY_DATA=... npm run tui` 同样失效，通用本机开发入口应为 `core-cli.ts` 与 `tui-cli.ts`。
2. **工具与模块清单过期**：`docs/memory-and-prompts.md` 漏列 `scope_import`、`scope_query`（Main 现共 11 个工具）；`docs/data-flow.md` 漏列 `guidance_receipt`（Task 现共 6 个工具）；`docs/architecture.md` 存在重复 Mermaid 边（`Settings --> Store`）、遗漏 `ensureTaskIdentities` 与 `scopeImports.drain()` 启动步骤以及 World recall / Scope import / Guidance / Master attention / TUI 模块。
3. **已完成功能仍标为未实现**：`docs/world-memory.md` 末尾仍写 `#113`（`scope.import`）与 `#114`（Shared 工作区）未实现；`README.zh-CN.md`、`docs/README.md` 与 `docs/tui/run-and-test.md` 仍停留在 `#27`/`#7`/`#82`/`#91` 阶段表述；`test_case/offline/README.md` 遗漏 `issue9` 至 `issue114`、`benchmark`、`agile-diagnostics`、`tui-visual` 等套件。
4. **已知缺陷未与后续修复 issue 对齐**：
   - `#146`：当前无 `task_mode=default|strict` 字段；`bash`/`program` 以本机用户权限运行，缺少生产级 Task–World 运行时隔离。
   - `#123`：`budget.ts` 使用 `utf8_bytes_upper_estimate_v1`（按 UTF-8 字节上界估算），未绑定真实 provider token usage 与按角色生效窗口口径，且存在待修历史访问热点。
   - `#124`：`summary.ts` 每次摘要均重新生成 `WorkItem.item_id` 并覆写 `last_activity_at = now()`；`task-triggers.ts` 的 `conditions()` 吞掉异常统一返回 `NOT_MET`，无法区分 `UNKNOWN` 诊断；`memory.ts` 仅支持狭窄的结果汇报承诺自动关闭，一般承诺不能通过普通对话完成/取消或权威任务回执关闭。
   - `#147`：普通维护链（摘要提交、承诺提取合并、覆盖水位、STALE/重试退避 5m/30m/2h 恢复与合格原文退出交接）的可靠性问题。
   - `#144`：`memory-search.ts` 仅做单串 `pg_trgm` + `ILIKE` 按时间倒序匹配，缺少多词词汇排序与确定性范围分页枚举；World recall 默认 `shadow`；普通维护尚未接入 World 与原始 Log 读取。
   - `#145`：尚无固定周期的 Consciousness 双向回源对齐机制（无新输入时不会自动回查 World 与原始 Log 遗漏）。
   - `#129`：`TaskResult` 验收项目前一律为执行器自报的 `verified_by=NOT_VERIFIED`，缺少逐项客观核验基础。
   - `#127`：Task 尚无搜索与网页读取研究闭环；`#125`（有限窗口生命周期与恢复联调）与 `#126`（G0–G4 首版验收）作为第一阶段收口门禁；`#128` 负责按用途领取的外部编码 Agent 试验；`#130` 统一管理未领取的条件扩展项（向量检索、全仓历史访问治理、托管执行器 B2、独立 Watchdog、后续 Rust Core 迁移规划等）；设备线 `#6`/`#11`–`#13` 保持冻结。
5. **中英混杂与防御性措辞**：多份中文主文档（`README.zh-CN.md`、`docs/architecture.md`、`docs/data-flow.md`、`docs/invariants.md`、`docs/memory-and-prompts.md`、`docs/operations.md`、`docs/api/v1/README.md`、`docs/api/v1/attachments.md`、`docs/tui/run-and-test.md`）混入了历次 PR 直接追加的英文段落、`#106` 临时验收节与重复防御性套话。

## 排除范围

- 不修改任何运行时业务 TypeScript 源码、JSON Schema、SQL Schema、状态机目录及 OpenAPI/DTO 生成物（`src/pi_secretary/src/**`、`src/contracts/**`、`src/schema/**`、`src/state_machine/**`、`docs/api/v1/*.json`、`docs/data/*.md`）。
- 不改写历史归档、定稿证据、历史设计与历史报告（`docs/fix/archive/**`、除本轮外的 `docs/fix/**`、`docs/BrainStorm_Baseline_v3.md`、`docs/api/v1/verification.md`、`docs/api/v1/issue9-verification.md`、`docs/tui/implementation-reference.md`、`docs/tui/requirements-and-backend-plan.md`、`docs/tui/acceptance*.md`、`docs/tui/source-map.md`、`docs/tui/color-provenance.md`、`docs/tui/api-coverage.md`、`test_case/reports/**`、`test_case/historical/**`）。
- 不修改 `AGENTS.md` 与 `workflows/**`。

## 受影响合同与正常入口

- **文档生成与检查入口**：`npm run docs:localize`（`src/pi_secretary/scripts/localize-docs.py`）、`npm run docs:check`（`check-docs.py` + `localize-docs.py --check`）、`npm run check`（`tsc --noEmit`）以及 `npx tsx --test test_case/offline/issue20/docs-check.test.ts`。
- **兼容锚点与导航约束**：
  - `check-docs.py` 要求 `README.zh-CN.md` 与 `docs/README.md` 保留 `tui/requirements-and-backend-plan.md` 引用。
  - 保留被历史文档和脚本引用的既有中文章节锚点：`README.md#开发路线`、`docs/operations.md#开发验证`、`docs/operations.md#备份与升级`、`docs/operations.md#故障排查`、`docs/architecture.md#数据与提交`、`docs/data-flow.md#任务从提案到结果`、`docs/data-flow.md#记忆维护与设置`、`docs/memory-and-prompts.md#容量与配置`、`docs/api/v1/README.md#精确执行指导103`。
  - 将 `docs/world-memory.md` 纳入 `src/pi_secretary/scripts/localize-docs.py` 的 `SOURCES`，使中文源文档同步生成 `en`/`ja`/`fr` 三语译本。

## 工作包拆分与执行顺序

| 工作包 | 交付物 | 验收条件 | 并行/顺序约束 |
| --- | --- | --- | --- |
| WP1：总入口与导航 | `README.zh-CN.md`、`docs/README.md`、`docs/frontend/README.md` | 正确区分敏捷 npm 入口与通用 Core/TUI CLI 入口；链接 `secretary-benchmark` 并完整写入四阶段规划；保留 `check-docs.py` 所需导航；无中英混杂与冗余防御措辞 | 可与 WP2–WP4 独立编写，但须在 WP5 本地化前完成 |
| WP2：架构、数据流与不变量 | `docs/architecture.md`、`docs/data-flow.md`、`docs/invariants.md`、`docs/data-model.md`、`docs/state-machines.md` | 模块表、启动顺序、工具列表、Scope import、Shared 工作区、Guidance、Master attention 与当前源码一致；显式标注 `#146`/`#123`/`#124`/`#147`/`#144`/`#145`/`#129`/`#127` 对应缺陷；保留既有锚点 | 与 WP1/WP3/WP4 逻辑互不修改同一文件，可顺序或并行推进，均前置 WP5 |
| WP3：记忆体系、World 与数据库文档 | `docs/memory-and-prompts.md`、`docs/world-memory.md`（全文改写为中文源文档）、`docs/database.md`（同步更新 `src/pi_secretary/scripts/generate-docs.py` 对应段落模板以保持生成幂等） | 准确记录 11 个 Main 工具、World profile/recall 模式、容量估算现状、维护触发与退避、承诺关闭条件及日志搜索实现；移除 `#113`/`#114` 过期未完成表述；明确列出 `#123`/`#124`/`#147`/`#144`/`#145`/`#146`/`#130` 对应待修与后置项 | 同上，前置 WP5 |
| WP4：API、运行手册、终端与测试文档 | `docs/api/v1/README.md`、`docs/api/v1/push.md`、`docs/api/v1/attachments.md`、`docs/operations.md`、`docs/tui/run-and-test.md`、`docs/agile-attention/README.md`（仅作事实核对，保持敏捷入口职责）、`test_case/README.md`、`test_case/offline/README.md`、`test_case/online/README.md`、`test_case/online/benchmark/README.md`（顶部追加新仓库指向） | 全部中文主文档语言统一；修正 `tui-cli.ts` 启动命令；清理 `#106` 临时验收节并保留指向 `issue106-acceptance.ts` 与 `handoff.md` 的一行历史链接；对齐 `.github/workflows/verify.yml` 与全量 `test_case/offline/` 套件；链接 `secretary-benchmark`；保留既有锚点 | 同上，前置 WP5 |
| WP5：多语言生成、校验与复核交付 | `src/pi_secretary/scripts/localize-docs.py`、`docs/i18n/translations.json`、`docs/i18n/manifest.json`、生成的 `README*.md` 与 `docs/{en,ja,fr}/**`、`docs/fix/README.md`、本轮复核回执 | `npm run docs:localize`、`npm run docs:check`、`npm run check`、`docs-check.test.ts`、`git diff --check` 全量通过；无未翻译中文残余；PR 与 CI 通过并获本机 Claude Code 复核 PASS | 依赖 WP1–WP4 全部完成（互斥修改 `translations.json` 与生成页） |

## 测试范围与数据恢复方式

- **测试范围**：纯文档与本地化脚本变更，不涉及运行时逻辑或记忆模型实验，因此不运行真实模型 benchmark；执行项目文档与类型校验：`npm run docs:localize`、`npm run docs:check`、`npm run check`、`npx tsx --test test_case/offline/issue20/docs-check.test.ts`、`git diff --check`，并在 PR 上验证 GitHub Actions `verify`。
- **数据恢复方式**：仅操作新建独立 git worktree（`codex/docs-rewrite-20261210`），不触碰敏捷实例、数据库、凭据目录或主检出未提交修改；如需回退，直接丢弃/重置该分支即可，无数据迁移风险。
