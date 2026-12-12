# CI 摘要契约修复 / CI summary contract repair

## 范围与合同 / Scope and contract

PR #184 / issue #144，分支 `codex/issue144-world-log-recall`，目标 `main`；本包起点 `2519300`。Master 已授权定向修复与测试，完整 benchmark 非 gate。已检查批准方案 F1 与分批条款：摘要策略升为 v5；64 段是持久化进度边界，不再是累计工作配额。产品基线 `14c8b8d` 的 `summary.ts` 使用 v4 并在超过 64 段时抛出 `SUMMARY_SEGMENT_LIMIT`。本包目前只修改两个 issue84 测试文件与本回执，不修改产品、模型 prompt、AGENTS、workflow 或 CI 配置。

This package aligns the affected issue84 fixtures with the explicitly approved v5 authority policy and resumable segmentation contract. It preserves actual request-capacity limits and failure scheduling. Its scope is deterministic correctness, not model capability or a full benchmark gate. No live/provider requests, push, merge, deployment or issue closure were performed.

## 首次 CI 失败 / First CI failures

原始 Linux job `150414769536` 日志保留于 `.local/issue144-implementation-review/ci-r1-linux-job-150414769536.log`，未改写。三个失败均发生于旧断言：

| UTC on 2026-12-12 | Fixture | Exact observation / 准确现象 |
| --- | --- | --- |
| 01:10:21.546 | `memory-recovery.test.ts:547` | `SUMMARY_SEGMENT_LIMIT` error-membership assertion was false; the old fixture relied on a removed aggregate limit. |
| 01:10:31.477 | `summary-contract.test.ts:47` | Actual `bounded-summary-v5`, expected `bounded-summary-v4`. |
| 01:10:32.020 | `summary-contract.test.ts:174` | `Missing expected exception.` for over-64 fragments. |

## 修改与保护 / Changes and protections

- v5 provenance fixture 使用实际 `Input`、`main.message` 和共享 `summaryAuthorities`；保留空结果/无效 tier 拒绝，并断言失败未推进候选。成功后保留合法常驻约束。
- The legacy fixture now uses an actual v4 plan shape without supplemental/authority fields. It checks unchanged frozen system/plan bytes, recovered authentic raw authority and rejection of a tampered system hash before another request. Its literal-constraint success does **not** establish general v4 compatibility; see the separate blocker below.
- 原始 1,100,000 字符来源超过 64 段后，在第 65 次请求前中断；plan/candidate 存入 CAS 并读回续跑。断言每次实际请求符合容量、批号/总数正确、已完成片段不重复、Unicode code-point 偏移连续、末尾内容与完整原文逐字重建一致。只有全部片段处理后候选才完成。
- Indivisible fixed extra and source metadata still throw their respective capacity errors. The existing protected-input capacity test remains in the selected regression.
- 旧累计配额失败重试 fixture 改为真正无效的 `BACKGROUND` tier 响应；同一个失败 job 按持久化时间运行三次既有重试，冷却期不调用模型，耗尽后不另建 job/重新调用、不推进覆盖、不发布候选，也不转成 context compaction。这没有新增调用配额。

## 验证 / Validation

```sh
python3 .local/issue144-wp2/run-pg.py ci-summary-final \
  test_case/offline/issue84/summary-contract.test.ts \
  test_case/offline/issue84/memory-recovery.test.ts \
  test_case/offline/issue144/maintenance.test.ts \
  test_case/offline/issue144/summary-bounds.test.ts \
  test_case/offline/issue144/authority-natural.test.ts
npm run check
git diff --check
```

上述五个文件 **51 passed / 0 failed / 0 skipped**，TypeScript 与 diff 检查通过。独立 PostgreSQL 集群仅使用私有 Unix socket、禁用 TCP；每个 PG fixture 使用自己的数据库。结束后已停止本轮集群并核实 `postmaster.pid` 不存在，停止的数据与日志保留。

The first local focused run is retained: 3 passed / 2 failed. The two new fixture mistakes were an expected CompactionJob state of `TERMINAL_FAILED` (the actual exhausted job remains `FAILED` with null `next_attempt_at`) and an unauthenticated synthetic legacy constraint. The latter was corrected with a real authenticated raw input, then separately investigated for nonliteral v4 compatibility rather than treating the literal success as sufficient.

## 独立发现：v4 自然转述兼容性 / Separate finding: v4 paraphrase compatibility

**仍待处理；上述 51 项通过不能消除此缺口。** 基线 v4 新主题约束允许转述，不要求 `constraint_sources`。当前恢复 v4 plan 虽会重建真实 raw authority，但新主题校验仍把缺失的 `source_quote` 回退为约束文本，导致合法非逐字转述被拒绝。冻结旧 prompt 并未要求新字段。最小复现以真实认证原文 `Always retain the amber condition.` 返回旧合同合法的 `Keep the amber requirement in force.`，得到 `SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT`；1 failed / 0 passed。复现源和日志留在 `.local/issue144-wp4/ci-summary/legacy-paraphrase.repro.test.ts` 与 `legacy-paraphrase-repro.log`。

The scheduler was notified before any product edit. The approved plan requires either retaining the frozen legacy contract or explicitly rebuilding an unfinished selection stage while preserving owner/cycle identity; silently requiring v5-only output from the frozen v4 prompt is not acceptance. Completed/frozen candidate replay and remaining new responses must be distinguished. Current raw-source authentication must remain intact. This finding needs a scoped product decision and regression before overall acceptance.

## 证据摘要 / Evidence hashes

| Private relative evidence | SHA-256 |
| --- | --- |
| `.local/issue144-implementation-review/ci-r1-linux-job-150414769536.log` | `56789b63500f77140ea7af804f093c695a080e2adcac14c572216d30b85eb45e` |
| `.local/issue144-wp4/ci-summary/focused-r1.log` | `1691d35ca4a63806c9dc989781b8a9958c09547fa8b7867a1d05990fea620bcc` |
| `.local/issue144-wp2/ci-summary-final/tests.log` | `989f515b90c121fa15f275aaa3d60dd24a10f2f54db3f40033a4db6208e8b589` |
| `.local/issue144-wp2/ci-summary-final/cleanup.json` | `e3f4c53eb3d415bcff2dfc48b9f0bd1a0aa588824f5d805c5f49713d18ca3635` |
| `.local/issue144-wp4/ci-summary/typecheck-final.log` | `edb0084172bd41fd84c2d83ca5d108aa78e5933be1a4eb8d5cac58300583a5fb` |
| `.local/issue144-wp4/ci-summary/legacy-paraphrase-repro.log` | `a8e18de05ab73185bff233323061942f4408f0ed5bcf68f92eba60acbd864655` |
