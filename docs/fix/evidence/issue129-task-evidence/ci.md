# #129 PR CI 首错与定向修复 / First CI failures and targeted fix

[中文计划](../../fix_20261213_issue129_task_evidence.md) · [English plan](../../fix_20261213_issue129_task_evidence.en.md) · [索引 / Index](../../README.md) · [验收 / Acceptance](acceptance.md) · [实施复核 / Review](implementation-review.md) · [PR #186](https://github.com/ExplodeCode6324/Secretary/pull/186)

2026-12-13 · `codex/issue129-task-evidence` → `main` · 基线 / Base `b4fd38db282083342447684fb3cd4a6f6569607d` · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`

## 首次失败 / Initial failures

`1ee4894995e9bc2337c34d8513d27c94acc91931` · [macOS 912/915](https://github.com/ExplodeCode6324/Secretary/actions/runs/49063800148/job/150921299777)。本地三个文件复现 7/10。 / The same three files reproduced all failures locally, 7/10 passed.

| 文件 / File under `test_case/offline/` | 首错 / First failure |
| --- | --- |
| `issue112/api.test.ts:174` | 预览期间序列 29 → 78 / Store sequence advanced during preview |
| `issue123/diagnostics.test.ts:32` | 第二页的游标非空，冻结上界为 4 / Second cursor non-null, snapshot contained four calls |
| `issue123/request-stability.test.ts:40` | 两次输入产生三次调用 / Three calls for two inputs |

离线模型按 UTF-8 字节保守计数。首轮诊断输入的投影估算为 33,344，第二轮 34,067，均超过普通维护线 54,067 × 60%。第二轮出现摘要和提取调用，实际顺序为 Main、摘要、Main、提取。稳定性测试的自定义流只多一次摘要。HTTP 定时器每 300 ms 启动一次 pump，可在 Main 排空后追加维护写入。隔离探针在无预览请求时也观察到序列 25 → 56。只读与分页断言均保留。

The offline model uses the UTF-8 byte fallback. Diagnostics projected 33,344 and 34,067 units, above the normal maintenance threshold of 60% of 54,067. The calls were Main, summary, Main and extraction. The custom stability stream added only a summary. The HTTP server's 300 ms pump can commit maintenance after Main drains. A separate probe observed sequence 25 → 56 without issuing a preview. All original read-only and pagination assertions remain.

本地扩查 #145 时，WP1 恢复后第一次 tick 找不到对齐作业（`NOT_FOUND`），WP4 的压力、提取重试与合并重试未按预期进入对齐。两个文件的手动维护用例都在等待对齐，已分别停止卡住的测试子进程。临时增加低压力前提断言后 WP1 为 18/22，两项未满足前提，另有 Settings 后未恢复及刷新后对齐数 0/1。短时试验单独放宽 #123 测试窗口、关闭 #112 计时器后 11/11，未保留这些局部改动。

Local #145 checks exposed WP1 missing its first alignment job on resume (`NOT_FOUND`) and WP4 missing alignment after pressure, extraction retry and merge retry. Each file then stalled waiting for alignment in a manual maintenance test. The two stalled workers were stopped individually. Temporary low-pressure preconditions allowed WP1 to finish at 18/22. Two preconditions failed, Settings did not resume alignment and refresh yielded zero of one expected alignment. An exploratory 11/11 run with larger per-test #123 windows and the #112 timer disabled was reverted.

## 修复 / Fix

代码与测试 / Code and tests `594089e8a199b676253ea5d95b099f022a20eba5`.

- 用同一份离线 Main 历史逐项换回基线声明，新增 4,679 字节来自系统指令 1,428、检查 schema 2,314（含属性名）、提案说明 694 和查询说明 243。仅将 `fixtureModel` 的目录窗口从 65,536 改至 73,728。保留安全余量、输出与工具预留后，普通维护线从 32,440.2 移到 37,109.4，补回 4,669.2。真实模型和容量策略不变。新增 #123 用例在原窗口实际触发维护，逐页核对原始调用 ID、角色、末页空游标及后续新增调用隔离。
- Substituting baseline declarations into the same offline Main history measured 4,679 extra bytes. Instructions added 1,428, the check schema including its property name 2,314, and the proposal and query descriptions 694 and 243. Only the fixture catalog window moves from 65,536 to 73,728. With existing safety, output and tool reserves, the normal threshold moves from 32,440.2 to 37,109.4, restoring 4,669.2 units. Live models and budget policy are unchanged. A new #123 test triggers maintenance at the old window and checks each frozen call ID, the roles, final null cursor and exclusion of later appends.
- #147 独立 PostgreSQL 初次启动因缺少有效 locale 退出，设 `LC_ALL=C` 后首测 0/1，第 5 批出现 `CAPACITY_BLOCKED`（58,381 > 54,067）。第 2、8 批合成填充各减少 105 次重复（4,830 字节），仍要求两次提取失败、第 8 批在派发前拦截及授权重排。首次修订 1/1，再增加逐次核对 Main 65,536 和提取 16,384 有效窗口的断言，仍为 1/1。20 批中 19 完成，1 待定，最终驻留第 4、20 批，压缩 18 次。
- The first isolated PostgreSQL start lacked a valid locale. With `LC_ALL=C`, #147 initially failed 0/1 at batch 5, `CAPACITY_BLOCKED` (58,381 > 54,067). Batches 2 and 8 each shed 105 repetitions of synthetic padding (4,830 bytes). Both extraction failures, batch 8 pre-dispatch rejection and authorized repacking remain mandatory. The first retest passed 1/1. Adding per-request assertions for the original effective windows of 65,536 Main and 16,384 extraction passed 1/1 again. Of 20 batches, 19 completed, one remained pending and batches 4 and 20 stayed resident after 18 compactions.

## 最终定向验证 / Final targeted verification

macOS · Node 22.22.0 · `npx tsx --test --test-concurrency=1` · 每行文件相对 `test_case/offline/`，后缀 `.test.ts`。共 23 个文件、182/182 通过，0 失败、取消、跳过或 TODO。 / Paths relative to `test_case/offline/` with suffix `.test.ts`. All 182 tests in 23 files passed with zero failures, cancellations, skips or TODOs.

| 文件 / Files | 通过 / Passed |
| --- | ---: |
| `issue112/api`, `issue123/{diagnostics,request-stability}`, `issue145/{wp1-schedule,wp4-maintenance,wp5-diagnostics}` | 44/44 |
| `issue2/{budget,host-safety}`, `issue129/{a/contracts,b/artifacts,b/operations,c/harness,d/queries}`, `issue123/{capacity,hotspots,replay,upgrade}`, `issue145/wp4-product` | 97/97 |
| `runtime/{runtime,memory,review,activity-history}` | 40/40 |
| `issue147/regression-pressure` · PostgreSQL 18.6 | 1/1 |

静态检查通过 `npm run check`、三份改动源码的 `npx prettier --check`、`git diff --check` 及 `npm run docs:check`。压力测试用新建私有 Unix 套接字集群，验证无 TCP 监听、测试数据库已清理、服务已停止。e3 经 `issue145/wire.ts` 使用 `issue144/workload.ts` 的 `getModel`，固定 65,536，实测仍绑定 [7ccbcc7](live-e3.md)。本次未派发真实请求。完整 benchmark 与本地全套测试为 `NOT_TESTED`。另在 `95b7a86` 单独复跑 `issue5/regressions.test.ts`，9/9 通过，含历史超出收紧窗口后在 Main 派发前拦截的用例。R4 与 R5 已完成独立复核，均无阻塞发现。后续准确候选提交、托管 CI 与 Master 决定以 [PR #186](https://github.com/ExplodeCode6324/Secretary/pull/186) 为准。

Static checks passed with `npm run check`, `npx prettier --check` on the three changed TypeScript files, `git diff --check` and `npm run docs:check`. The pressure test used a fresh private Unix socket cluster. No TCP listener, test database cleanup and shutdown were verified. The e3 driver uses `getModel` from `issue144/workload.ts` via `issue145/wire.ts` at a fixed 65,536. That live evidence remains on [7ccbcc7](live-e3.md). No live dispatch here. Full benchmark and full local suite are `NOT_TESTED`. A separate rerun of `issue5/regressions.test.ts` at `95b7a86` passed 9/9, including the pre-dispatch block when retained history exceeds a tightened window. Independent R4 and R5 reviews found no blockers. See [PR #186](https://github.com/ExplodeCode6324/Secretary/pull/186) for the exact candidate revision, hosted CI and Master’s decision.

## #125/#126 容量与测量交接 / Capacity and measurement handoff

- 在相同 Main 历史替换基线声明测得 #129 带来 4,679 个 UTF-8 请求字节，包含系统指令、检查 schema、提案和查询说明。真实 65,536 窗口仍承担这项输入开销。#125/#126 应在实际请求体上登记字节增量与 provider token 用量，保留有效窗口、角色和请求类型。 / Swapping in the baseline declarations with identical Main history isolated 4,679 additional UTF-8 request bytes from #129’s instructions, check schema, proposal and query descriptions. Live requests at the 65,536 window retain that input overhead. For #125/#126, record request-byte growth and provider token usage from actual payloads, together with effective window, role and request type.
- 300 ms HTTP pump 可在预览期间推进后台维护并追加写入。修复后离线普通维护线为 37,109.4，诊断投影的两次样本 33,344、34,067 分别约余 3,765、3,042 个估算单位。后续 Main 提示增长会消耗这项余量。留意 #112 API 与 #123 request-stability 的维护触发，压力用例显式固定有效窗口。 / The 300 ms HTTP pump can run background maintenance and append writes during a preview. After the fixture fix, the offline maintenance threshold is 37,109.4. The two observed diagnostics projections of 33,344 and 34,067 leave about 3,765 and 3,042 estimated units respectively. Future Main prompt growth consumes that headroom. Track the trigger in the #112 API and #123 request-stability cases, and pin effective windows in pressure fixtures.
- `benchmark/worker.ts` 的脚本 fixture 使用共享目录窗口。本次调整可能改变离线压缩频率和上下文保留，跨版本对照须固定或标注 65,536/73,728 口径。真实 provider 路径继续使用各自冻结模型与窗口；完整 benchmark 本轮未运行。 / The scripted fixture in `benchmark/worker.ts` inherits the shared catalog window. The adjustment can change offline compaction and context retention. Pin or label the 65,536 and 73,728 configurations in comparisons across revisions. Live provider runs retain their own frozen model and window. The full benchmark was outside this round.
