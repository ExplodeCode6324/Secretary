# Rust 迁移前测试清理本地验证 · Local verification of pre-Rust test cleanup

[中文 R2](../../fix_20261214_issue182_pre_rust_tests.md) · [English R2](../../fix_20261214_issue182_pre_rust_tests.en.md) · [计划复核 / Plan review](plan-review.md) · [#182](https://github.com/ExplodeCode6324/Secretary/issues/182)

## 中文

**首轮冻结版本** 为 `0cfa18f6162b68186d6b2c56f2a4adc5c0840d7e`，**修订候选**为 `5334708cf6d001b2fd1f985a7aa0a6ed13519aac`（树 `2f74fa29bffac06d313584aa0604fd615cb769e8`）。从已合并 #190 的 main `9e58f198370ea27f27c024fb2d0e0054e7ddcb7c` 建立。两轮运行前后工作树均干净，范围为五个离线测试文件。本证据随后以文档提交附加。

- A（`7fa2a863b4ecccf8c564eb9fee9dbde3e41fe2e3`）修改 `test_case/offline/benchmark/recovery.test.ts`。将一次不触发屏障的写入并入通知恢复用例，在计时派发前核对原件内容、屏障证据和默认配置，保留三个 rename 故障阶段及写后故障对账。损坏 dump 拒绝保留在 before-retire，并在 `finally` 写回原字节。
- B（`0cfa18f6162b68186d6b2c56f2a4adc5c0840d7e`）修改 `test_case/offline/issue145/{r1-b1,wp1-schedule,wp4-maintenance}.test.ts`，新增同目录下 `helpers/stages.ts`。首次 pump 前核对已启用和已到期。WP1 读取会话维护状态及持久化提取队列，检查 `NOT_NEEDED` 和待提取数 0。WP1 预演为 73,728 窗口、占用率 58.6056%、普通压力阈值 60%，据此加上首轮预算断言。WP4 延用 77,662 窗口断言。等待 15 秒内返回或报告阶段和状态。WP1/WP4 用外层 `finally` 释放暂停后观察 compact，用 `t.after` 单独关闭应用并记录关闭失败。

**本机环境** 为 macOS 15.8.2（arm64）、Node 22.22.0、npm 10.9.4 和 PostgreSQL 18.6。Pi gitlink `16787ad5b2dc748047f314ca1bfe7708f30f54f3` 从主非部署检出的本地 Git 对象恢复，子模块 origin 使用官方 HTTPS URL。`npm ci` 成功。每条验证命令使用独立 TMPDIR，排除继承的 Secretary、benchmark 和 PG 配置。A 自行创建环回 PostgreSQL 集群，B 使用脚本应答与各自临时 Store。

## English

**First frozen commit** `0cfa18f6162b68186d6b2c56f2a4adc5c0840d7e` and **revised candidate** `5334708cf6d001b2fd1f985a7aa0a6ed13519aac` (tree `2f74fa29bffac06d313584aa0604fd615cb769e8`) start from main at the #190 merge `9e58f198370ea27f27c024fb2d0e0054e7ddcb7c`. The checkout was clean before and after both runs. The code delta contains five offline test files. This record is attached in a subsequent documentation commit.

- A (`7fa2a863b4ecccf8c564eb9fee9dbde3e41fe2e3`) changes `test_case/offline/benchmark/recovery.test.ts`. It uses the default-config uncertain write as the existing notification recovery case's first input and checks the written file, barrier evidence and configuration before the timed dispatches. It keeps each of the three rename faults and the crash-after-write reconciliation. The corrupt dump is refused in before-retire and its original bytes are restored in `finally`.
- B (`0cfa18f6162b68186d6b2c56f2a4adc5c0840d7e`) changes `test_case/offline/issue145/{r1-b1,wp1-schedule,wp4-maintenance}.test.ts` and adds `helpers/stages.ts` in that directory. Each first pump checks the enabled and due schedule. WP1 reads the session maintenance state and persisted extraction queue for `NOT_NEEDED` and zero pending extractions. The WP1 rehearsal confirmed the 73,728 window and 58.6056% occupancy against a 60% ordinary pressure threshold, supporting the initial budget assertion. WP4 keeps the 77,662-window assertion. The 15-second waits report the stage and state on timeout. WP1 and WP4 release pauses in the outer `finally` before observing compact. A separate `t.after` hook closes the app and reports close errors.

**Local environment** ran macOS 15.8.2 (arm64), Node 22.22.0, npm 10.9.4 and PostgreSQL 18.6. Pi gitlink `16787ad5b2dc748047f314ca1bfe7708f30f54f3` was restored using Git objects from the primary non-deployment checkout, then the submodule origin was set to its official HTTPS URL. `npm ci` succeeded. Each verification command had a separate TMPDIR and excluded inherited Secretary, benchmark and PG settings. A created its own loopback PostgreSQL clusters. B used scripted responses and temporary Stores.

## 命令与结果 · Commands and results

A 使用首轮冻结提交。B 及其后的命令使用修订候选。 / A ran on the first frozen commit. B and the following commands ran on the revised candidate.

```sh
npx tsx --test --test-concurrency=1 test_case/offline/benchmark/recovery.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/issue145/{r1-b1,wp1-schedule,wp4-maintenance}.test.ts
npm run check
npm run docs:check
git diff --check
```

| 串行步骤 / Serial step | 结果 / Result | TAP 用时（秒） / TAP duration (s) | 进程用时（秒） / Command elapsed (s) |
| --- | --- | ---: | ---: |
| A · recovery | 9/9；0 失败、取消或跳过 / 0 failed, cancelled or skipped | 312.923 | 314.340 |
| B · issue145 | 48/48；0 失败、取消或跳过 / 0 failed, cancelled or skipped | 62.084 | 62.753 |
| `npm run check` | 通过 / Passed | — | 9.242 |
| `npm run docs:check` | 通过 / Passed | — | 1.288 |
| `git diff --check` | 通过 / Passed | — | 0.261 |

### A 阶段计时 · A stage timings

单位为秒。旧列来自 Core #190 同一个 HEAD 的 CI 首轮逐项 TAP。该 Linux 任务通过，macOS 作业在其他自检超时，但下表旧用例均通过。 / Times are in seconds. Historical columns use the per-case TAP timings from the first CI attempt at the same Core #190 HEAD. Linux passed. The macOS job timed out in a separate self-check after the listed cases passed. [Linux job](https://github.com/ExplodeCode6324/Secretary/actions/runs/49249432368/job/151515492664) · [macOS job](https://github.com/ExplodeCode6324/Secretary/actions/runs/49249432368/job/151515492212)

| 场景 / Case | 本机 macOS / Local macOS | #190 Linux | #190 macOS |
| --- | ---: | ---: | ---: |
| 外部能力与副作用前置拒绝 / Restore preflight | 0.114 | — | — |
| Before-retire | 41.246 | 44.437 | 70.646 |
| After-retire | 39.773 | 43.937 | 63.867 |
| After-promote | 39.953 | 43.651 | 72.135 |
| 写后故障与原件对账 / Crash after write and original-resource reconciliation | 42.566 | — | — |
| 计数推送、AT 与默认写入 / Counted push, missed and post-ready AT, default write | 51.861 | 55.780 | 73.396 |
| 派生 PG 索引重建 / Rebuild stale derived PG index | 36.550 | — | — |
| 已确认副作用 / Acknowledged sink effects | 39.782 | — | — |
| Campaign 停止保护 / Campaign shutdown guard | 20.386 | — | — |
| 原独立不确定写入 / Removed standalone uncertain write | — | 22.430 | 25.647 |

A 从 10 项降为 9 项，省去一次建库和一次 worker 启动，其中含六格离线预测。被移除用例在 16 次历史首轮中位数约为 Linux 22.2 秒、macOS 27.5 秒。合并后的通知恢复用例覆盖两项旧合同。after-retire 和 after-promote 的路径省掉前置检查，旧耗时不可直接比较。现有数据跨机器和作业条件，只支持记录结构变化及历史成本。实际 CI 节时须在两平台分别复测。

A has nine cases where the baseline had ten. It removes one database setup and one worker start, including six offline forecast cells. The median historical cost of the removed case over 16 first attempts was about 22.2 seconds on Linux and 27.5 on macOS. The merged notification recovery case covers both prior contracts. The after-retire and after-promote paths omit the duplicate preflight, changing the measured scope. These timings come from different machines and job conditions. Actual CI savings remain to be measured separately on each platform.

### B 阶段计时及一次性故障验证 · B stage timings and disposable fault validation

| 阶段用例 / Stage case | 本机 TAP 用时（秒） / Local TAP duration (s) |
| --- | ---: |
| R1 关闭取消、对账和新槽恢复 / R1 cancellation, reconciliation and fresh-slot recovery | 1.809 |
| WP1 对齐与普通裁剪 / WP1 alignment and ordinary compaction | 1.336 |
| WP4 对齐、失败与排他重试 / WP4 alignment, failure and exclusive retry | 1.982 |

一次性测试副本按用例运行 `node --import tsx --test --test-concurrency=1 --test-reporter=tap --test-name-pattern=<pattern> <file>`，启用 `NODE_OPTIONS=--unhandled-rejections=strict`。11 项均按预期单项失败，退出码 1，无取消或未处理拒绝。5 项缺回调（R1 judgment、WP1 alignment/summary、WP4 alignment/refresh）命中 15 秒上限，进程 16.42–17.92 秒。其余六项覆盖 WP1 和 WP4 的 compact 提前拒绝、WP4 提前成功、WP1 和 WP4 的早期断言及 WP4 同时出现主失败和关闭失败，进程 1.44–2.15 秒。保留主失败和单独的关闭错误，无 fixture 或残留进程。

The disposable copy ran each fault with `node --import tsx --test --test-concurrency=1 --test-reporter=tap --test-name-pattern=<pattern> <file>` and `NODE_OPTIONS=--unhandled-rejections=strict`. All 11 exited 1 with the intended single TAP failure, zero cancellations and no unhandled rejections. Five missing callbacks (R1 judgment, WP1 alignment/summary and WP4 alignment/refresh) reached the 15-second cap and exited in 16.42–17.92 seconds. The other six covered early WP1 and WP4 compact rejection, early WP4 success, early WP1 and WP4 assertions, and simultaneous WP4 assertion and close failures, with process times of 1.44–2.15 seconds. The primary failure and separately reported close error were preserved. No fixture or child process remained.

## 首错与停止核对 · First failure and shutdown verification

首轮 A 9/9、B 48/48。随后 `npm run check` 退出 2，在 `test_case/offline/issue145/helpers/stages.ts:69` 报 TS2345。数组推断为 `Promise<void> | Promise<false>` 的元素联合，拒绝竞争分支的 `Promise<void | false>`。修订仅给数组加 `Promise<void | false>[]` 类型声明。两版助手经 TypeScript 转译所得 JavaScript 逐字节相同，A 的测试和运行时文件在修订中均无差异。沿用首轮 A 结果，修订候选重跑 B、类型、文档及差异检查。

正常候选测试的 TAP 无意外失败。首次停止核对脚本将 PG 数据库子目录的 `PG_VERSION` 当成集群根，导致 `pg_controldata` 失败。保留原输出，再以 `global/pg_control` 识别真实集群根并复核。A 原始 TAP 保持不变，复核后继续 B。运行中采样在本检出的 8 个自有 fixture 根下观察到 15 个 worker 身份、17 个 PostgreSQL 主进程身份和 9 个锁持有进程身份。退出后无匹配进程，剩余 13 个集群均为 `pg_ctl status` 返回 3 且无 `postmaster.pid`，其中 13 个系统标识与运行登记一致。停止的 A 测试夹具及回执留存私有目录。B 两次运行各留下 8 个空的 `secretary-owner-*` 通道目录，核实本轮归属及目录为空后用 `rmdir` 移除。B 临时目录仅余编译缓存。未见本轮 Store、持锁或 worker 进程。

The first run passed A 9/9 and B 48/48. `npm run check` then exited 2 with TS2345 at `test_case/offline/issue145/helpers/stages.ts:69`. The inferred array element union `Promise<void> | Promise<false>` rejected a race entry of type `Promise<void | false>`. The revised commit adds a `Promise<void | false>[]` type annotation. TypeScript transpiled both helper versions to byte-identical JavaScript, and the revision leaves A's test and runtime files identical. The A result carries forward from the first frozen commit. B, the type check, the documentation check and the diff check ran on the revision.

The normal candidate TAP had no unexpected failures. The first shutdown audit treated a database subdirectory's `PG_VERSION` as a cluster root, which made `pg_controldata` fail. The original output was retained. The corrected audit identified actual roots by `global/pg_control` and checked them before continuing with B. A's original TAP remains the test result. Process sampling saw 15 worker, 17 PostgreSQL postmaster and 9 lease process identities across 8 owned fixture roots. No matching processes remained after exit. All 13 remaining clusters returned 3 from `pg_ctl status` and had no `postmaster.pid`. 13 system identities matched the run registry. Stopped A fixtures and receipts remain private. Both B runs left eight empty `secretary-owner-*` channel directories each. The audit verified ownership and removed the empty directories with `rmdir`. The B temporary roots now contain only compiler caches. No Store, lock-holding helper or worker process remained.

原始 TAP、用时、首错、进程与集群身份保存在本地私有证据中。上传候选前核对从 main 起的差异、Pi 固定版本、两个 R2 文件按分隔线拼回的 SHA-256 和文档增量的 `npm run docs:check` 及 `git diff --check`。

Raw TAP, timings, first-failure output, process identities and cluster identities are retained in private local evidence. The candidate check includes the delta from main, the pinned Pi commit, the SHA-256 of both R2 files recombined at the original separator, and the documentation delta's `npm run docs:check` and `git diff --check`.

## 待验收 · Remaining acceptance

独立实施复核、托管 Core (Linux)、Core (macOS) 与汇总 verify、Master 对准确候选的最终决定待办。#182 的 macOS worker 启动时延仍待诊断。完整套件、完整记忆 benchmark、真实模型及部署未运行。

Independent implementation review, hosted Core (Linux), Core (macOS) and aggregate verify, and Master's final decision on the exact candidate are pending. #182 remains open for macOS worker startup latency investigation. The full suite, full memory benchmark, external models and deployment were outside this run.
