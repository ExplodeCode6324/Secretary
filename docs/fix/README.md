# 修复计划

本目录维护当前活跃修复计划与敏捷专题入口；已结束且无外部断链风险的成组记录保存在[历史归档](archive/index.md)（[English Archive Index](archive/index.en.md)），保留原文件名、原语言、原始成绩与证据正文。当前系统行为以[现行手册](../README.md)为准。

## 当前活跃队列（`#119` 串行修复线）

- `#122` E2 技术验证范围已收口关闭（[PR #148](https://github.com/ExplodeCode6324/Secretary/pull/148)，`519a5d7c`），其全部计划与证据及 PR `#149`（`def17d72`）主线文档重写记录已归档至 [archive/index.md](archive/index.md)。
- 总跟踪 [#119](https://github.com/ExplodeCode6324/Secretary/issues/119) 唯一串行排期自 `#146` 起推进：`#146 → #123 → #124 → #147 → #144 → #145 → #129 → #127 → benchmark #7 → #125 → benchmark #8 → #126`。

| Issue | 计划与证据 | 当前状态 |
| --- | --- | --- |
| [#127](https://github.com/ExplodeCode6324/Secretary/issues/127) | [中文计划](fix_20261213_issue127_task_research.md) · [English plan](fix_20261213_issue127_task_research.en.md) · [计划复核 / Plan review](evidence/issue127-task-research/plan-review.md) | **R2 计划复核通过 / PLAN REVIEW PASS**（`35b3eaa`）。基于已合入的 [PR #186](https://github.com/ExplodeCode6324/Secretary/pull/186)（`b3d8996`）实施。IETF 只读探测已通过，真实 Task 研究与追问待测。 / Implementation builds on merged PR #186. IETF read-only probes succeeded. Live Task research and follow-up remain untested. |
| [#129](https://github.com/ExplodeCode6324/Secretary/issues/129) | [中文计划](fix_20261213_issue129_task_evidence.md) · [English plan](fix_20261213_issue129_task_evidence.en.md) · [验收矩阵 / Acceptance](evidence/issue129-task-evidence/acceptance.md) · [本地 PR / Local PR](evidence/issue129-task-evidence/local-pr.md) · [实施复核 / Review](evidence/issue129-task-evidence/implementation-review.md) · [归档回执 / Archive](evidence/issue129-task-evidence/archive.md) · [CI 首错与修复 / CI fix](evidence/issue129-task-evidence/ci.md) | **CLOSED (COMPLETED)**（2026-12-13）。PR #186 已合入 main（`b3d8996`），#127 在此基础上实施。 / PR #186 merged into main as the base for #127. 以下保留第二轮 CI 本地修订与 R7 复核记录 / Historical second CI fix and R7 review. 首轮 Linux 报告 8 项失败后取消，补测 50/50。第二轮 `cfcbd9e` 的 macOS 916/916，Linux 1,893/1,899（4 失败、2 跳过）。四个文件在干净的 `cfcbd9e` 首跑 15/19，采用与 `bb49993` 内容一致的本地修改后复跑 19/19。R7 审阅 `ea382c1`，结论为 `PASS_PENDING_CI`，无阻塞发现。真实 e3 仍绑定 `7ccbcc7`。准确候选提交、托管 CI 与 Master 决定见 [PR #186](https://github.com/ExplodeCode6324/Secretary/pull/186)。 / The first Linux job was cancelled after eight failures. Follow-up checks passed 50/50. At `cfcbd9e`, macOS passed 916/916 and Linux 1,893/1,899 (four failures, two skips). The four local files first passed 15/19 on clean `cfcbd9e` and then 19/19 with local edits matching `bb49993`. R7 reviewed `ea382c1` and returned `PASS_PENDING_CI` with no blocking findings. Live e3 remains on `7ccbcc7`. See [PR #186](https://github.com/ExplodeCode6324/Secretary/pull/186) for the exact candidate, hosted CI and Master’s decision. |
| [#145](https://github.com/ExplodeCode6324/Secretary/issues/145) | [中文 §8.4 合并前验收](fix_20261212_issue145_consciousness_alignment.md#84-合并前修订与验收) · [English §8.4 pre-merge acceptance](fix_20261212_issue145_consciousness_alignment.en.md#84-pre-merge-changes-and-acceptance) · [本地送审 / Local package](evidence/issue145-consciousness-alignment/local-pr.md#合并前送审--pre-merge-review) · [独立复核 / Independent review](evidence/issue145-consciousness-alignment/implementation-review.md#合并前候选--pre-merge-candidate) · [实测判读 / Live assessment](evidence/issue145-consciousness-alignment/merge-interpretation.md) | **已合并并关闭 / MERGED AND CLOSED**。[PR #185](https://github.com/ExplodeCode6324/Secretary/pull/185) 已合入 `main`（`b4fd38d`），[合并后 CI / Post-merge CI](https://github.com/ExplodeCode6324/Secretary/actions/runs/49055865630) 通过。P23 非终态、P30 缺封面、P32 多余追问和双字段实测前提未达见原证据。 / PR #185 merged into `main` at `b4fd38d` and post-merge CI passed. Original evidence retains P23’s stop, P30’s missing cover, P32’s extra question and the unmet two-field prerequisite. |
| [#144](https://github.com/ExplodeCode6324/Secretary/issues/144) | [中文计划](fix_20261212_issue144_world_log_recall.md) · [English](fix_20261212_issue144_world_log_recall.en.md) · [实现盘点](evidence/issue144-world-log-recall/inventory.md) · [实施记录](evidence/issue144-world-log-recall/implementation.md) · [独立复核](evidence/issue144-world-log-recall/implementation-review.md) · [CI 修复与文档](evidence/issue144-world-log-recall/ci-docs.md) | 实现与独立复核已交付：R1–R7 复核结论见[独立复核](evidence/issue144-world-log-recall/implementation-review.md)，R5、R6、R7 的复核源头分别为 `80a9fb81`、`f3432837`、`af3706b4`（各回执提交均仅改文档）。最终 CI、合并及关闭以 [PR #184](https://github.com/ExplodeCode6324/Secretary/pull/184) 与 [issue #144](https://github.com/ExplodeCode6324/Secretary/issues/144) 为准，Master 已授权在复核与 CI 通过后合并、备份清理并关闭 issue。首轮 CI 失败（macOS 905/907，Linux 10 项）及修复见 [CI 修复与文档](evidence/issue144-world-log-recall/ci-docs.md)；第二轮 macOS 907/909 的 PostgreSQL 测试分组问题见 [CI 测试分组](evidence/issue144-world-log-recall/ci-pg-layout.md)；第三轮（Linux 1642/1645，macOS 900/908）的 #93 fixture 修正见 [旧策略夹具](evidence/issue144-world-log-recall/ci-policy-fixture.md)，worker 启动超时与清理修正见 [启动进度](evidence/issue144-world-log-recall/ci-readiness.md)，以最终 CI 为准。已知局限：原 142 次真实请求绑定原冻结版本，C2 存在格式偏差，D/E 对来源不可得的表述有局限；新契约另有 2 次真实摘要请求（[摘要真实验证](evidence/issue144-world-log-recall/authority-live.md)）；非阻塞后续项为 R2-2–R2-4、R5-1 与性能 F4/F5。完整 benchmark 依 Master 决定不作为门槛。 |
| [#146](https://github.com/ExplodeCode6324/Secretary/issues/146) | [中文计划](fix_20261210_issue146_task_mode_world_admission.md) · [English](fix_20261210_issue146_task_mode_world_admission.en.md) · [验证回执](evidence/issue146-task-mode-world-admission/verification.md) · [复核记录](evidence/issue146-task-mode-world-admission/implementation-review.md) | 本机 Claude Code R2 实现复核 `PASS_PENDING_CI`（`36ca72e2`），待 PR CI 与 Master 终审 |
| [#123](https://github.com/ExplodeCode6324/Secretary/issues/123) | [中文计划](fix_20261211_issue123_capacity_request_diagnostics.md) · [English](fix_20261211_issue123_capacity_request_diagnostics.en.md) | [草稿 PR #178](https://github.com/ExplodeCode6324/Secretary/pull/178)；实现与专项验证完成；代码候选独立复核 PASS、双平台 CI 通过；最终回执及当前提交检查见 PR；待 Master 终审；未合并/部署 |
| [#124](https://github.com/ExplodeCode6324/Secretary/issues/124) | [中文计划](fix_20261211_issue124_event_state.md) · [English](fix_20261211_issue124_event_state.en.md) · [计划复核](evidence/issue124-event-state/plan-review.md) · [实施记录](evidence/issue124-event-state/implementation.md) · [条件回执](evidence/issue124-event-state/conditions.md) · [文档与测试回执](evidence/issue124-event-state/documentation.md) | **CLOSED**（2026-12-12）：PR #179 已合并，九项验收经独立复核通过并按 Master 授权关闭；真实调用 92/96，M3/M6 仅离线，未测项保留。首错及后续 CI 通过均保留，非阻塞后续归 #130 / #182。[结项审计](evidence/issue124-147-closeout/acceptance.md) |

## #147 已验收关闭

[#147 完整维护周期、原文退出与恢复可靠性](fix_20261211_issue147_maintenance_cycle.md)（[English](fix_20261211_issue147_maintenance_cycle.en.md)）实现已合并：[PR #180](https://github.com/ExplodeCode6324/Secretary/pull/180)，合并提交 `c565dd73a98c4ff00c075cbc017bce0a25278ba4`。Master 已确认准确终审提交 `6ba5e90`；独立复核 `PASS_READY_FOR_MASTER`，[终审 CI](https://github.com/ExplodeCode6324/Secretary/actions/runs/48842681892) 全部通过（Linux 1531 通过、2 项既有跳过；macOS 907 通过）。[合并后 CI](https://github.com/ExplodeCode6324/Secretary/actions/runs/48852635532) 全部通过（Linux、macOS、verify）。真实模型证据仍绑定 `c8571a3`（42/96 次），完整 benchmark 为 `NOT_RUN_BY_MASTER_SCOPE`，原生/手动 UI 为 `NOT_TESTED`。本任务功能分支和临时交接已清理；未部署；2026-12-12 九项验收经独立复核通过，已按 Master 授权关闭。[结项审计](evidence/issue124-147-closeout/acceptance.md)，CI 后续归 #182。[收尾记录](evidence/issue147-maintenance-cycle/closeout.md) · [macOS 修复与复核](evidence/issue147-maintenance-cycle/macos-ci.md) · [实施复核](evidence/issue147-maintenance-cycle/implementation-review.md) · [真实验证](evidence/issue147-maintenance-cycle/live-verification.md) · [文档验证](evidence/issue147-maintenance-cycle/documentation.md)

## 唯一持久敏捷实例专题

自 2026-11-08 起，敏捷迭代计划与验证记录保留在 `docs/fix/fix_20261108start_敏捷迭代专题/`（被 [workflows/agile.md](../../workflows/agile.md) 与 [docs/agile-attention/README.md](../agile-attention/README.md) 引用）。

| 专题编号 | 文档入口 | 状态 |
| --- | --- | --- |
| 000–004 | [实例部署与保留约定](fix_20261108start_敏捷迭代专题/000-实例部署与保留约定.md) · [001 文档收敛与敏捷基线](fix_20261108start_敏捷迭代专题/001-文档收敛与敏捷基线.md) · [001 English](fix_20261108start_敏捷迭代专题/001-document-consolidation-and-agile-baseline.en.md) · [002 持续运行与预算](fix_20261108start_敏捷迭代专题/002-持续运行与无实例请求预算.md) · [004 TUI 审美优化](fix_20261108start_敏捷迭代专题/004-TUI审美优化计划.md) | 已完成并合入 `agile` |
| 005 | [实施计划](fix_20261108start_敏捷迭代专题/005-实施计划.md) · [English](fix_20261108start_敏捷迭代专题/005-implementation-plan.en.md) · [操作与验证](fix_20261108start_敏捷迭代专题/005-操作与验证.md) · [提示词盘点](fix_20261108start_敏捷迭代专题/005-提示词盘点.md) | 已合并（[PR #131](https://github.com/ExplodeCode6324/Secretary/pull/131) / [PR #132](https://github.com/ExplodeCode6324/Secretary/pull/132)） |

## 已结束历史引用（因既有外部链接暂留原位）

以下记录对应的 Issue 均已 `CLOSED (COMPLETED)`，仅因既有 TUI 文档、运行手册或 benchmark 脚本/文档仍直接引用其原路径而暂留本目录，不代表活动工作；保留原记录与证据正文不改写。

| 组别 | 暂留原因 | 关联文件 |
| --- | --- | --- |
| `#79`–`#84`、`#91`–`#94`、`#106` | 已结束历史引用（PR `#85`–`#102`、`#110` 已合并；因既有 [docs/tui/](../tui/run-and-test.md) 与 [docs/operations.md](../operations.md) 链接暂留原位） | [issue79](fix_20261023_issue79_Tauri退役.md) · [issue80](fix_20261023_issue80_回复终态与推理预览.md) · [issue81](fix_20261023_issue81_附件闭环.md) · [issue82](fix_20261030_issue82_terminal.md) · [issue83](fix_20261031_issue83_task_browser.md) · [issue84](fix_20261105_issue84_combined.md) · [issue91](fix_20261030_issue91_main_history.md) · [issue92](fix_20261102_issue92_attention.md) · [issue93](fix_20261102_issue93_failure_handling.md) · [issue94](fix_20261105_issue94_delivery.md) · [issue106](fix_20261107_issue106_guide.md)（及对应 `.en.md` 与 `evidence/`） |
| `#121` | 已结束历史引用（PR `#134` 已合并；因既有 [benchmark 脚本](../../test_case/online/benchmark/grading-migration.ts) 与 [benchmark README](../../test_case/online/benchmark/README.md) 直接引用 `issue121-*.json` 与迁移计划而暂留原位） | [memory_benchmark](fix_20261114_issue121_memory_benchmark.md) · [judge_migration](fix_20261116_issue121_judge_migration.md) · [opus_delivery](fix_20261117_issue121_opus_delivery.md) · [questionnaire](issue121_private_scenarios_questionnaire.md)（及对应 `.en.md` 与 `evidence/issue121-*.json`） |

## 持续文档语言、双语记录与归档规则

1. **语言边界**：项目首页 `README*.md` 保留 4 语入口（`README.zh-CN.md` 生成 `README.md`、`README.ja.md`、`README.fr.md`，其中日/法文技术文档链接指向 `docs/en/...`）；其余持续维护的技术、运行、API、数据模型与子目录文档统一为中英文双语（中文源文档 + `docs/en/**` 英文生成副本），不再维护 `docs/ja/` 与 `docs/fr/`。每次文档变更均须通过 `npm run docs:check`。
2. **命名与双语记录**：常规计划沿用 `fix_YYYYMMDD_issue编号_主题.md`，英文版同名加 `.en.md`；配套材料放 `evidence/issue编号-主题/`；同一议题有多轮时沿用主题并标明日期或轮次。敏捷计划及其材料沿用敏捷专题目录和三位编号。中文方案链接英文版及本轮记录，记录链接回方案。
3. **收尾更新与周期归档**：每个 issue 收尾须同步更新受影响的现行中英文文档与本页状态，禁止遗留过时“当前入口”或“待实施”。已确认结束且无外部源码/手册断链风险的成组记录定期使用 `git mv` 迁入 `docs/fix/archive/` 与 `docs/fix/archive/evidence/`，保留原文件名、原语言、原始成绩、首次失败与证据正文不改写，并同步更新 `docs/migration-map.json`、`docs/fix/archive/index.md` 与 `docs/fix/archive/index.en.md`；本批 `#119` 串行队列结束时由 `#126` 统一汇总核对与归档。

| 每轮材料 | 至少写清 |
| --- | --- |
| 方案及验收标准 | 目标、范围、基线、正常入口、可观察的通过条件、实施授权 |
| 构建记录 | 实际修改、关键决策、偏差、实现版本与 PR |
| 测试证据 | 版本、环境、命令、预期与实际、首次失败、复测、未测项、CI 或归档回执 |
| 复核结论 | 轮次、审查人和范围、意见与处置、准确 HEAD、Master 决定及合并后 CI |

可按规模写成同一文件的具名小节，或分为关联文件。仅交方案的轮次注明构建和测试尚未执行。原始私有材料按既有规则留存，在这里放脱敏结果与可追溯的版本或回执。历史文件保留原名。
