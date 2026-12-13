# #127 Linux CI · #145 WP6 对齐 / Alignment

[PR #187](https://github.com/ExplodeCode6324/Secretary/pull/187) · [Linux job](https://github.com/ExplodeCode6324/Secretary/actions/runs/49087031343/job/150994775962) · [本地送审 / Local review](local-pr.md) · [#129 先例 / Precedent](../issue129-task-evidence/ci.md)

## 首错与复现 / First failures and reproduction

2026-12-13 · `6aa2590` → `main` `b3d8996` · PR merge `f2646fb` · Linux Node 22.23.5.

| 用例 / Case | 首错 / First failure | 本机触发普通维护的 Main 请求 / Local Main request triggering maintenance |
| --- | --- | --- |
| 874 · [wp6-correction:383](https://github.com/ExplodeCode6324/Secretary/blob/6aa2590/test_case/offline/issue145/wp6-correction.test.ts#L383) | `memory_updated_at` 晚于进展 333 ms / 333 ms later than progress | 第四轮 / Turn 4 · 37,779 |
| 889 · [wp6-summary:202](https://github.com/ExplodeCode6324/Secretary/blob/6aa2590/test_case/offline/issue145/wp6-summary.test.ts#L202) | Log 补丁被拒后多两条普通摘要 / Two extra ordinary summaries after rejection of the Log patch | 第三轮 / Turn 3 · 37,156 |

本机 macOS、Node 22.22.0，`d9d2ffb` 原样首测 **4/6**，同两处失败。额外探针记录 `context.maintenance_decision` 和模型调用顺序。两例均越过普通维护线 61,849 × 60% = 37,109.4，先摘要再完成该轮 Main 和提取。植入单条测试记忆后，下一次 pump 又运行摘要和提取。在第一次对齐响应前，两例均已有三条记忆，874 的更新时间已等于最终失败值。符合 [Main](../../../../src/pi_secretary/src/main-loop.ts) 和[维护优先级](../../../../src/pi_secretary/src/memory-maintenance.ts) 的既有逻辑。

On macOS with Node 22.22.0, the unchanged pair at `d9d2ffb` passed **4/6** with the same failures. Separate probes captured the maintenance decisions and call order. Both estimates crossed the 60% threshold of 37,109.4. A summary preceded Main and extraction followed. After seeding the single test item, the next pump ran summary and extraction again. Before the first alignment reply both cases already had three items and case 874 already had the timestamp seen at failure. This matches the existing Main and maintenance priorities.

## 定标与复测 / Calibration and retest

对同一 Main 历史换回基线声明，离线 UTF-8 估算减少 2,242 字节。系统指令占 1,250，提案、查询和读取说明分别占 470、99 和 125，检查 schema 占 298。上述两例采用 [5f1e2ae 的局部夹具](../../../../test_case/offline/issue145/helpers/wp4.ts)，窗口从 73,728 调至 77,662。保留 5% 安全余量及输出、工具各 4,096，普通维护线升至 39,351.6，补回 2,242.2。探针在植入后分别测得 37,748 和 37,116。新增有效窗口和低压前提断言，保留全部原断言、World 对照、默认夹具和产品预算。

Replacing declarations with the baseline on identical Main histories reduced the offline estimate by 2,242 UTF-8 bytes. Instructions account for 1,250, proposal, query and read descriptions for 470, 99 and 125, and the check schema for 298. Only these two cases in this pair use the local 77,662 window from `5f1e2ae` in place of 73,728. The 5% safety margin and 4,096 each for output and tool growth remain. The threshold increases by 2,242.2 to 39,351.6. Post-seed probes measured 37,748 and 37,116. New assertions check effective capacity and low pressure. All original assertions, the World control, default fixture and production budgets remain intact.

```sh
node_modules/.bin/tsx --test --test-concurrency=1 test_case/offline/issue145/wp6-{correction,summary}.test.ts
node_modules/.bin/prettier --check test_case/offline/issue145/wp6-{correction,summary}.test.ts
npm run check
```

本地修订复测 **6/6**，零跳过、取消或 TODO。探针单列，不计入六项。格式和类型检查通过。独立临时 Store，未配置 PostgreSQL。此包的托管复测、真实模型和记忆性能为 `NOT_TESTED`。

The revised local pair passed **6/6** with zero skips, cancellations or TODOs, excluding probes. Formatting and type checks passed. These tests used isolated temporary Stores with no PostgreSQL connection. Hosted retest, live models and memory performance were `NOT_TESTED` in this package.
