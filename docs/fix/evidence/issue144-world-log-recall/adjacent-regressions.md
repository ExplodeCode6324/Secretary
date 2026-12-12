# #144 相邻回归修复 / Adjacent regression repair

2026-12-12. Repository `ExplodeCode6324/Secretary`, branch `codex/issue144-world-log-recall`, target `main`. Authorized continuation of the [approved plan](../../fix_20261212_issue144_world_log_recall.en.md), after [WP4 lineage repair](wp4-maintenance.md). Product starting point `d67c2946b1218449bc8aa5da797b528e091be7bc`; concurrent harness-only work is outside this package. This receipt belongs to the commit that contains it. No workflow changes, online/model requests, push, merge, deployment or cleanup of earlier evidence.

## 归因与首次失败 / Attribution and first failures

谱系修复后的相邻测试为 48/54 通过；修复前 #144 候选 `ea7a7fc` 独立副本复现同样 6 项失败。此次另用原始 main 基线 `14c8b8d6934c2e8e50de2d69e3694812c827868c` 的独立归档副本运行原版同 6 项测试，全部通过（6/6，0 跳过）。因此这组失败属于 #144 的行为或测试前提变化，不是已证明的上游故障。原始首错与诊断没有覆盖或删除。

The lineage follow-up passed 48/54 tests; an independent archive of pre-lineage #144 candidate `ea7a7fc` reproduced the same six failures. This package additionally ran the unchanged six tests from original main baseline `14c8b8d6934c2e8e50de2d69e3694812c827868c`: **6/6 passed, 0 skipped**. These failures therefore arise from #144 behavior or fixture assumptions, rather than an established upstream defect. Earlier failures and diagnostics remain intact.

- `issue124/main-delta`: all fresh/v3/v2 variants failed after the expanded full Main request crossed normal maintenance pressure. The diagnostic fresh case records estimated input 33811 / usable 54067 = **0.6253537**, above the unchanged **0.6** threshold, and a committed `WORKING_MEMORY` job. Main already adopts a newly published summary in its request-memory snapshot; the test's claim that no summary happens was no longer a low-load premise. No production capacity or pressure behavior is changed here.
- `issue147/cycle-authority`: #144 restored all retained constraints into a small valid model proposal before `boundedItems()`. A retained 16 or 20 plus one proposed replacement hit `MEMORY_FIELD_LIMIT`; the cycle became `SUMMARY_REPAIR_REQUIRED` before it could reach `PROPOSAL_DISPOSITION_REQUIRED` and the existing atomic owner-action guards.

归档准备曾因本机 Python `tarfile.extractall` 不支持 `filter` 参数失败，未派发测试；使用本仓库可信 `git archive` 后完成。归档保留相同依赖与未变的 submodule，使用独立 PostgreSQL 临时 socket/场景数据库，没有使用部署设施。

The first archive preparation hit the local Python version's unsupported `tarfile.extractall(filter=...)` option before test dispatch. Preparation then used the repository's trusted `git archive`. The archive shares the unchanged dependencies/submodule, but runs with a separate owned temporary PostgreSQL socket and scenario databases, never deployment facilities.

## 实现与合同 / Implementation and contract

1. `summary.ts` 先对模型原始条目做结构、条数和字符串长度校验，再进行新事项授权筛除与旧约束补回。模型的 12 事项、每列表 16 条、每字符串 1200 字符及聚合字节限制不变；去重或筛除不能使非法原始输出蒙混过关。宿主保留的旧约束不被再次当作模型输出限额处理。补回后的候选仍须满足冻结的输入字节预算；真实容量不足仍明确失败，绝不截断。提示词说明可省略旧约束，由宿主保留；显式撤回仍必须获权。
2. 发布和 owner 操作沿用既有授权、来源、版本与 `max(16, 原有条数)` 守卫。未获准的新增保留待处置，不能自动升级为权威；16/20 条原子替换及 20→19 后禁止独立新增的合同不变。增加完整保留、无摘要修复误报及重启后继续等待 owner 的断言。
3. `main-delta` 专用 fixture 的窗口设为 200000，并逐个断言最终 Main 请求低于正常压力阈值。保留取消即时可见、轮内冻结头不变、没有新摘要、旧候选不可复活承诺及读取无写入的全部原断言。全局 fixture 与真实产品配置不变。

The raw model response is shape/field/aggregate checked before host filtering and retention. Host-restored legacy constraints may exceed the model's 16-entry output bound without truncation; the enriched candidate remains subject to the frozen input byte budget. The prompt clarifies omission of unchanged legacy constraints and still requires authorized explicit retractions. Publication and owner adoption continue through existing source, authorization, revision, admission and constraint-count guards. The Main delta fixture uses an explicit 200000-token window and asserts every final Main request stays below normal pressure while preserving all original semantic/header/summary/replay assertions.

Current Chinese memory documentation, its English mirror, translation catalog and generation manifest describe this boundary. There is no schema migration or new authority writer. Saved plans continue to use their frozen system/hash; new plans receive the clarified prompt.

## 验证 / Verification

All provider outputs are deterministic fixtures. Commands run from the isolated development checkout; owned PostgreSQL instances are stopped and their postmaster absence is recorded. No model/network dispatch occurs.

| Receipt | Result | Scope |
| --- | --- | --- |
| `upstream-adjacent` | 6/6 passed, 0 skipped | Original main, unchanged Main-delta and cycle-authority tests |
| `adjacent-focused` | 10/10 passed, 0 skipped | Repaired six tests plus 17-entry raw output (existing duplicates/new topic), 1201-character value and retained-candidate byte-bound failures |
| `adjacent-regression` | 54/54 passed, 0 skipped | Main delta/recovery, summary identity, source admission, review, Settings catch-up, policy recovery, WP4 maintenance, raw/enriched bounds and cycle core/authority |
| `adjacent-lifecycle` | 17/17 passed, 0 skipped | Cycle/recovery/Settings/source/proposal regression plus 20 successive batches under real request pressure and authorized repair |

`npm run check` and `git diff --check` passed. The final documentation check passed (140 sources / 142 localized pages current). The final focused suites total **71/71 passed, 0 skipped**; the earlier 10-test run is overlapping evidence and is not added to that total. The broad invocation also listed three unmatched `cycle-recovery`, `cycle-settings` and `cycle-source` paths, which the runner ignored; they are not counted as tested. The follow-up explicitly invokes the actual `regression-recovery`, `regression-settings` and `regression-source` files plus cycle, pressure and proposal cases.

Private evidence is retained under ignored `.local/issue144-wp4/`: each test run has command/return-code, full TAP log and owned-PG stop receipts. Earlier `lineage-regression`, `lineage-baseline-retry` and `lineage-baseline-diagnostic` remain the first-failure evidence. The original baseline archive remains available for comparison.

## 未覆盖与交接 / Limits and handoff

本包只证明确定性程序行为，不证明真实模型语义能力。在线轨迹须由 WP6 在最终产品与 harness 候选上重新冻结并继续；独立复核尚未进行。完整 benchmark 按 Master 范围为非 gate，未运行；部署、敏捷同步、issue 关闭及历史数据迁移均未执行。超过真实冻结字节预算的历史状态仍会明确阻断，需要既有修复流程，不能用截断换取通过。

This package establishes deterministic program behavior, not live-model memory quality. WP6 must freeze the final product/harness candidate before online continuation, and independent implementation review remains outstanding. Full benchmark is non-gating/not run under Master's scope. No deployment, agile synchronization, issue closure or historical migration occurred. Legacy state that exceeds a real frozen byte budget still blocks truthfully through the existing repair path.
