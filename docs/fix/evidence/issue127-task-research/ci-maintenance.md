# #127 Linux 维护调度回归 / Linux maintenance regressions

[本地送审 / Local review](local-pr.md) · [PR #187](https://github.com/ExplodeCode6324/Secretary/pull/187) · [Linux job](https://github.com/ExplodeCode6324/Secretary/actions/runs/49087031343/job/150994775962) · [#129 定标 / Prior calibration](../issue129-task-evidence/ci.md)

2026-12-13 · `codex/issue127-task-research` → `main` `b3d8996` · Linux `6aa2590` (merge `f2646fb`) · 本地首测 / First local run `d9d2ffb` · 夹具 / Helper `5f1e2ae` · 用例 / Tests `9805679`

## 首错与复现 / First failures and reproduction

本地首测 29/36，复现本组七项。下表为原夹具独立探针的 Main 估算，普通维护线为 61,849 × 60% = 37,109.4。#144 取压缩后投影，#145 取预期对齐的 tick 之前。 / The first local run passed 29/36 and reproduced all seven failures in this group. Separate probes measured projected Main input after compaction for #144 and just before the expected alignment tick for #145. The original normal threshold was 60% of 61,849, or 37,109.4.

| Linux | 原文件 / Original under `test_case/offline/` | 首错 / First failure | 估算 / Estimate |
| --- | --- | --- | ---: |
| 690, 691 | `issue144/stale-publication.test.ts:189` | 更正、撤销后读取补充引用时报 `undefined.path` / Undefined supplement reference after correction or withdrawal | 37,243 / 37,267 |
| 788 | `issue145/wp1-schedule.test.ts:695` | 刷新后对齐 0/1 / Zero of one expected alignment after refresh | 37,996 |
| 844 | `issue145/wp4-maintenance.test.ts:118` | 恢复限额后对齐 0/1 / Zero of one alignment after restoring the limit | 38,515 |
| 845, 846 | `issue145/wp4-maintenance.test.ts:171` | 提取、合并重试时未触发对齐回调 / Missing alignment callback at extraction or merge retry | 37,234 each |
| 848 | `issue145/wp4-maintenance.test.ts:298` | 排队刷新后未见第二次对齐 / No second alignment after queued refresh | 37,819 |

基线探针先后缺 Pi、状态机目录和 API schema，补齐同版依赖后，以相同 `fixture refresh` 输入对照 `b3d8996` 与 `d9d2ffb`，Main 从 33,286 增至 35,528。系统指令 +1,250，`task_propose` 说明 +470、参数 +298，`task_query` +99，`memory_read` +125。共增加 2,242 个 UTF-8 字节。真实 provider 用量另计。

The baseline probe initially lacked Pi, the state machine catalog and the API schema. With the matching dependencies restored, the same `fixture refresh` input measured 33,286 on `b3d8996` and 35,528 on `d9d2ffb`. Instructions added 1,250 bytes, the `task_propose` description and parameters added 470 and 298, and `task_query` and `memory_read` added 99 and 125. Total growth was 2,242 UTF-8 bytes. Provider usage requires separate measurement.

## 修订与边界 / Fixes and scope

- #144 在两例均记录到旧摘要 STALE、新摘要 COMMITTED、随后上下文压缩 COMMITTED。最后一个作业没有补充引用。保留 73,728 窗口，按 `WORKING_MEMORY` 取最新摘要，明查补充引用存在。保留更正与撤销、旧候选、替代关系及原始输入退出证明检查。 / Both #144 traces showed the stale summary, a committed replacement and then a committed context crop. The crop has no supplement. The test keeps the 73,728 window, selects the latest `WORKING_MEMORY` job, explicitly requires its supplement and retains correction, withdrawal, saved candidate, supersession and raw-exit proof checks.
- #145 在占用达到 60% 时优先普通维护。在原窗口的独立探针中，五例多一次 tick 即完成预期对齐，未见持续阻塞。正式用例保留原 tick 数与顺序。仅对需要低压的用例选用模型副本 77,662，可用 65,586，普通维护线为 39,351.6，补回 2,242.2。对齐前明查有效窗口和低压条件。#844 仍按实际模型投影动态限额，压力为 38,930 / 47,635（81.73%），限额恢复后 38,515 / 65,586（58.72%），顺序为 Main、摘要、提取、对齐。 / In #145, ordinary maintenance takes priority at 60%. In a separate probe at the original window, each of the five cases aligned one tick later. The committed tests retain the original tick counts and ordering. An opt-in model copy at 77,662 gives 65,586 usable units and restores 2,242.2 units at the new 39,351.6 normal threshold. Each affected case checks the effective window and low occupancy before alignment. Case 844 still derives the input cap from the actual model projection. It reached 38,930 / 47,635 (81.73%) and fell to 38,515 / 65,586 (58.72%) on restoration. Main, summary, extraction and alignment ran in order.

## 定向复测 / Targeted retest

macOS · Node 22.22.0 · 独立临时目录，三个文件均未向 App 传入数据库连接。 / Isolated temporary directories. None of these three files passes a database connection to App.

```sh
CI=true env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue{144/stale-publication,145/wp1-schedule,145/wp4-maintenance}.test.ts
```

三个文件 7/7、22/22、7/7，共 **36/36**，无跳过、取消或 TODO，探针单列。`npm run check`、四个文件的 `npx prettier --check` 及 `git diff --check` 通过。产品预算、共享默认模型和 CI 选择不变。此组未运行真实模型、完整 benchmark 或全套测试。 / The three files passed **36/36** (7 + 22 + 7), with zero skips, cancellations or TODOs. Probe runs are excluded. Type checking, Prettier on all four TypeScript files and Git whitespace checks passed. Production budgets, the default fixture model and CI selection are unchanged. Live models, the full benchmark and the full suite were outside this group.
