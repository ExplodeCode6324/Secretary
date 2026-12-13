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

## 首次修订定向验证 / Targeted verification of the first fix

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
- 离线 E1 的 65,536 窗口探针在压缩后占用 64.21%，高于普通维护阈值 60%。固定开销与必须保留的 12 条输入继续占用空间。#125/#126 应用真实 tokenizer 单独测量真实模型的压缩后占用和长期维护频率。 / At the 65,536 window, the offline E1 probe retained 64.21% occupancy after compaction, above the 60% normal-maintenance threshold. Fixed overhead and the 12 retained inputs continue to consume capacity. For #125/#126, measure post-compaction occupancy and long-run maintenance frequency independently with the live model’s tokenizer.
- S2 和 E5 的 65,536 窗口合成样本固定从填充中扣除 4,679 字节，用于抵消本轮 Main 提示增量。后续 Main 提示继续增长并用尽剩余输入预算时，这两个夹具会在派发前再次出现 `CAPACITY_BLOCKED`。保留该失败信号，按测得的开销重新定标填充并复核原行为断言。 / The S2 and E5 fixtures pin 65,536 and subtract a fixed 4,679 bytes of padding to offset this round’s Main prompt growth. Further prompt growth that exhausts their input headroom will trigger `CAPACITY_BLOCKED` again before dispatch. Preserve that failure signal, recalibrate the padding against measured overhead and recheck the original behavior assertions.

## 首轮 Linux 补查 / First Linux run and follow-up

[Linux 150921300006](https://github.com/ExplodeCode6324/Secretary/actions/runs/49063800148/job/150921300006) 在 `1ee4894` 的 PR 合并测试提交 `6725522` 上运行。55 分钟后取消，已报告 675 项中有 667 个 `ok`、8 个 `not ok`，全套未完成。404、407 对应前述 #123 两项。末次输出为通过的第 675 项，之后约 35 分钟无测试输出。串行文件顺序指向 `issue145/r1-b1` 首项，单次 pump 后等待对齐回调。普通维护优先时该等待可能无法结束。日志没有直接标明超时用例。

The first Linux job tested PR merge ref `6725522` for `1ee4894`. The job was cancelled at 55 minutes. Of 675 reported cases, 667 passed and eight failed, including the two #123 cases at 404 and 407. The last completed test was 675, followed by about 35 minutes of silence. In serial order, the first case of `issue145/r1-b1` waits for alignment after one pump. Higher-priority maintenance could prevent that callback. The log does not identify the stalled test directly.

| Linux 序号 / Number | 其余首错 / Other first failures under `test_case/offline/` |
| --- | --- |
| 610, 611 | `issue144/stale-publication.test.ts:189` 读取新作业的补充引用时缺少对象 / Undefined supplement reference for superseded and withdrawn candidates |
| 629 | `issue145/closeout-n4.test.ts:65` Main 后多出摘要与提取 / Unexpected summary and extraction after Main |
| 638 | `issue145/closeout-t3u.test.ts:166` 已有两次维护，预期零次 / Two maintenance cycles instead of zero |
| 659, 666 | `issue145/merge-assessment.test.ts:58`, `issue145/merge-forward-assessment.test.ts:69` 尚无预期的对齐作业可读 `first_error` / Expected alignment jobs missing when reading `first_error` |

在 `cfcbd9efd509d93b5c9ba1125b5c3c94d96bded9` 上用下述串行入口补跑上表五个完整文件，31/31 通过，再跑 `issue145/r1-b1.test.ts`，19/19 通过。共 50/50，六个文件与首轮一致，未重复统计此前的 182 项。 / On that revision, the five full files in the table passed 31/31 and `issue145/r1-b1.test.ts` passed 19/19 through the serial command below. All six files were unchanged from the first run. These 50/50 checks are separate from the earlier 182.

## 第二轮 CI / Second CI run

`cfcbd9e` · PR 合并测试提交 / Test merge `a687910` · [macOS 916/916](https://github.com/ExplodeCode6324/Secretary/actions/runs/49067228889/job/150932290468) · [Linux 1,893/1,899](https://github.com/ExplodeCode6324/Secretary/actions/runs/49067228889/job/150932290679)。Linux 失败 4 项，原套件跳过 2 项（解释器参数边界与剪贴板竞争）。 / Linux recorded four failures and two existing skips for interpreter arguments and a clipboard race.

修订 `bb49993bb0eab30cfa9e6876ab73da4a674f06ac` 只改动四个测试文件。以下输入估算均采用离线模型的保守 UTF-8 字节计数。 / Revision `bb49993` changed only four test files. The input estimates below use the offline model's conservative UTF-8 byte count.

- **723 · `issue145/wp2-review`**。长 Unicode 首段未超过 4,000 个码点。固定输入上限 38,400 时，窗口 73,728 对应安全余量 3,687，可用 34,713，首读 4,000。仅为该用例固定对齐窗口 65,536，余量 3,277，可用 35,123，首读 8,000。保留跨页、重启、完整原文与末段撤销判定，结束后还原环境。 / The first Unicode read failed the >4,000 code point check. With a 38,400 input cap, a 73,728 window reserved 3,687, left 34,713 and yielded 4,000 code points. Pinning this case's alignment window to 65,536 reserved 3,277, left 35,123 and yielded 8,000. The test retains paging, restart, complete reconstruction and final reversal checks, and restores its environment.
- **1161 · `issue21/read` S2, 1252 · `issue28/extraction` E5**。两次首请求均为 57,358 > 54,067，派发前按容量拦截。保留原 65,536 窗口，仅从各 24,000 个 ASCII 填充字符中扣减 #129 新增的 4,679 字节。S2 增查首发占用 >90%，继续检查两次请求、缩页及完整 Unicode 续读。E5 现在核对整条原始输入，保留手动重排前后五次提取及合并断言。 / Both first requests correctly stopped before dispatch at 57,358 > 54,067. Both keep 65,536 and offset the extra 4,679 bytes against 24,000 ASCII padding characters. S2 additionally requires >90% occupancy on the first send and still checks two calls, slicing and full Unicode continuation. E5 now checks the entire original input and retains five extraction attempts including manual requeue and merge.
- **1253 · `issue28/host` E1**。原窗口下最后压缩后的占用不在 30% 至 60% 之间。独立 16 轮探针在 65,536 和 73,728 均从 40,649 压到 34,718，保留相同体量的必要内容。原窗口压缩后仍为 64.21%，新窗口从 65.72% 到 56.13%。本例显式固定 73,728，保留 200 轮、每轮输入、每次发送上限、12 项原文窗口上限、未达到 30% 的原因及压缩后区间，新增压缩前至少 60% 及有效窗口断言。 / Final occupancy missed the 30%–60% band. Separate 16-round probes reduced the same estimate from 40,649 to 34,718 at both windows. The 65,536 case ended at 64.21%. At 73,728 it fell from 65.72% to 56.13%. E1 pins 73,728 and retains all 200 rounds, original input sizes, per-send ceiling, 12-input bound, reason for missing 30% and final occupancy band. It adds assertions for the effective window and at least 60% before compaction.

### 第二轮本地核验 / Local verification for the second run

macOS · Node 22.22.0 · PostgreSQL 18.6 · `CI=true`

```sh
npx tsx --test --test-concurrency=1 test_case/offline/{issue145/wp2-review,issue21/read,issue28/extraction,issue28/host}.test.ts
```

- 在干净的 `cfcbd9e` 上启动首测，15/19 通过，完整复现上列四项。E1 已加载原测试后开始改动测试源码。原进程报错栈为 `host.test.ts:51:9`，Node 此时从磁盘读取的行片段为修订版的 `last.reason`。已核对原提交第 51 行和托管日志，均为压缩后占用区间断言。保留首错及此显示偏差。
- The initial run started on clean `cfcbd9e` and passed 15/19, reproducing all four failures. Edits began after E1 had loaded its original test. The original process reported `host.test.ts:51:9`, but Node fetched the revised line snippet `last.reason` from disk. Both the original revision at line 51 and the hosted log identify the post-compaction occupancy assertion. The original failure and display discrepancy are retained.
- 复测在 `cfcbd9e` 加四个文件的本地改动上启动，已核对其内容与 `bb49993` 一致。19/19 通过（14 + 3 + 1 + 1），无取消、跳过或 TODO。E1 完成 200 轮，末次压缩在 61,849 可用单位中从 40,654 降至 34,721（65.73% → 56.14%）。首测、探针与复测使用各自独立的私有 Unix 套接字集群，均核对数据目录、无 TCP 监听、测试库清理、停机及 PID 文件和套接字消失。两个 16 轮窗口及另一个 81,920 对照探针不计入 19 项。
- The retest started with four local edits on `cfcbd9e`, verified against `bb49993`. All 19/19 passed (14 + 3 + 1 + 1), with zero cancellations, skips or TODOs. E1 ran 200 rounds. Its last compaction reduced the estimate from 40,654 to 34,721 of 61,849 usable units (65.73% → 56.14%). The original run, probes and retest used separate private Unix socket clusters. Each verified its data directory, disabled TCP listening, test database cleanup, shutdown and removal of the PID file and socket. The 16-round probes at three windows, including an additional 81,920 comparison, are excluded from the 19.
- `npm run check`、四个测试文件的 `npx prettier --check`、`git diff --check` 和 `npm run docs:check` 通过。未改动共享夹具、生产逻辑、容量策略或 CI 范围。此次观察符合容量控制预期。真实模型的开销与长期维护频率仍需单独测量，未重新派发或运行完整 benchmark。
- `npm run check`, `npx prettier --check` on the four files, `git diff --check` and `npm run docs:check` passed. Shared fixtures, production logic, capacity policy and CI scope were unchanged. Observations match the capacity controls. Live overhead and long-run maintenance frequency require separate measurement. No new live runs or full benchmark were performed.

## R7 独立复核 / R7 independent review

本机 Claude Code 在 `ea382c1312833fe8deb7b075fcb569444a6372da`（目标 `main` `b4fd38d`）审阅 `cfcbd9e..ea382c1` 的四个测试文件、CI 回执和 #129 索引，并参读预算与组装路径的窗口、占用和原因码逻辑、复核工作流、英文计划 §4 末尾及 §5 与 R1–R4 记录。结论 `PASS_PENDING_CI`，无阻塞发现。R7 确认压力前提和原行为断言保留，提出 C1/C2，已纳入 #125/#126 交接。复核未运行测试，使用本地核验和现有 CI 回执。中文计划、英文镜像、A–D 证据及 PR 上的 R5/R6 回执未列入该轮；该版本全套测试和完整 benchmark 为 `NOT_TESTED`。

Local Claude Code reviewed `ea382c1312833fe8deb7b075fcb569444a6372da` against `main` at `b4fd38d`. It covered the four test files, CI receipt and #129 index in `cfcbd9e..ea382c1`, and checked role windows, occupancy and reason codes in the budget and assembly paths. It also read the review workflow, the end of §4 and §5 of the English plan, and the R1–R4 records. R7 returned `PASS_PENDING_CI` with no blocking findings, confirmed preservation of the pressure preconditions and original behavior assertions, and identified C1/C2 for #125/#126. The reviewer ran no tests and relied on the local checks and CI receipts. The Chinese plan, English mirrors, A–D evidence and PR-only R5/R6 receipts were outside this review. The full suite on this SHA and the full benchmark were `NOT_TESTED`.

准确候选提交、R8 独立回执、完整托管 CI 与 Master 终审以 [PR #186](https://github.com/ExplodeCode6324/Secretary/pull/186) 为准。 / See [PR #186](https://github.com/ExplodeCode6324/Secretary/pull/186) for the exact candidate revision, independent R8 receipt, full hosted CI and Master’s sign-off.
