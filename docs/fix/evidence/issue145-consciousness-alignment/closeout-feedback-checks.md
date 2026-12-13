# #145 普通摘要重试反馈后的定向复验 / Targeted checks after ordinary summary retry feedback

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [复验范围 §5.2、§8.1](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md)

## 版本与执行 / Revision and execution

独立离线测试固定在 `d38fdb3dc38c77853290cf785ce4a6ebd6c2dae1`，Git 根树 `4af419eddc8cc36e4e40c42a069bba55d9dfb1f5`，Pi 子模块 `16787ad5b2dc748047f314ca1bfe7708f30f54f3`。与 [`85339ab` 的复验](closeout-final-checks.md) 比较，产品差异仅为 `summary.ts`，测试差异仅为新增反馈夹具。

The independent offline run used exact commit `d38fdb3dc38c77853290cf785ce4a6ebd6c2dae1`, root tree `4af419eddc8cc36e4e40c42a069bba55d9dfb1f5` and Pi gitlink `16787ad5b2dc748047f314ca1bfe7708f30f54f3`. Compared with `85339ab`, the product delta is `summary.ts` and the test delta is the new feedback fixture. [Earlier checks](closeout-final-checks.md)

干净副本按锁文件离线安装，使用 macOS arm64、Node 22.22.0、npm 10.9.4 与 PostgreSQL 18.6。每组使用仅 Unix socket 的独立私有 PG。启动和停止前核对 PID、UID、数据目录、socket、端口与 SQL 角色，SQL 和进程检查均确认无 TCP 监听。三组运行结束时的 `pg_ctl status` 均为 3，测试数据库为零，PID 文件、socket 与锁均已消失。

The clean checkout installed the lockfile dependencies offline on macOS arm64 with Node 22.22.0, npm 10.9.4 and PostgreSQL 18.6. Each group used a separate Unix-socket-only cluster. Process and SQL checks verified the PID, UID, data directory, socket, port, role and absence of TCP listeners before testing and shutdown. All three test clusters ended with stopped status 3, zero scenario databases and no PID file, socket or socket lock.

## 首轮程序正确性 / Initial correctness

| 实跑范围 / Executed scope | 文件 / Files | PASS / Total | 首轮 TAP SHA-256 / First test TAP SHA-256 |
| --- | ---: | ---: | --- |
| #145 全部专项 / All #145 offline fixtures | 21 | 175/176 | `b0d747c4c671a1afb18043199fefa8ef3e89ffa02e9f6f4ef6925a3c8ab79766` |
| 普通摘要调用方 / Ordinary-summary regressions | 14 | 92/92 | `8560369f47ad2fe95f73a17d393f2d3b604706648f2477f49adfa98c67b72394` |
| 去重合计 / Distinct total | **35** | **267/268** | — |

两组以各自的 `SECRETARY_TEST_DATABASE_URL` 和 `CI=true` 执行 `./node_modules/.bin/tsx --test --test-concurrency=1`。分母取 Node TAP。跳过、取消及 TODO 均为零。

Both groups ran `./node_modules/.bin/tsx --test --test-concurrency=1` with `CI=true` and their own `SECRETARY_TEST_DATABASE_URL`. Denominators come from Node TAP and the file lists are disjoint. There were zero skips, cancellations or TODOs.

- 反馈夹具 2/2。普通维护重启后发送该分片的定长提示。伪造引文使分片失败并清除提示，两次失败都未推进覆盖或授予退出证明。合法修正经 Master 原文授权后提交。另验冻结提示摘要的防篡改、旧计划兼容及 Settings 计划形状。 / Both new feedback cases passed. The bounded segment hint survived restart. A forged quote failed and cleared it, and both failed attempts left coverage and exit proof pending. The valid correction committed with Master-original authority. The fixture also checks the frozen hash, legacy plan compatibility and the Settings plan shape. [反馈夹具 / Fixture](../../../../test_case/offline/issue145/closeout-feedback.test.ts)
- #124 的 32,000 输入预算、多分片身份和中断续跑通过。v3 和 v4 旧计划失败封闭与证据恢复、v5 来源及引文授权、压力场景、Settings 及普通候选恢复均在定向范围。 / The 32,000-input-budget multi-segment identity and interruption cases passed. Targeted coverage includes v3 and v4 fail-closed plans and evidence recovery, v5 source and quote authorization, pressure, Settings and ordinary candidate recovery. [#124](../../../../test_case/offline/issue124/summary-identity.test.ts) · [#144 旧计划 / Legacy plans](../../../../test_case/offline/issue144/legacy-authority-recovery.test.ts) · [#147 恢复 / Recovery](../../../../test_case/offline/issue147/regression-recovery.test.ts)

**#145 专项 / Focused fixtures**

```text
test_case/offline/issue145/closeout-feedback.test.ts
test_case/offline/issue145/closeout-n4.test.ts
test_case/offline/issue145/closeout-p16-t1.test.ts
test_case/offline/issue145/closeout-t1.test.ts
test_case/offline/issue145/closeout-t3u.test.ts
test_case/offline/issue145/closeout-t4.test.ts
test_case/offline/issue145/closeout-to-scope.test.ts
test_case/offline/issue145/r1-b1.test.ts
test_case/offline/issue145/wp1-schedule.test.ts
test_case/offline/issue145/wp2-review.test.ts
test_case/offline/issue145/wp3-authority.test.ts
test_case/offline/issue145/wp4-maintenance.test.ts
test_case/offline/issue145/wp4-product.test.ts
test_case/offline/issue145/wp4-watermarks-pg.test.ts
test_case/offline/issue145/wp5-diagnostics.test.ts
test_case/offline/issue145/wp6-correction.test.ts
test_case/offline/issue145/wp6-owner-recovery.test.ts
test_case/offline/issue145/wp6-response.test.ts
test_case/offline/issue145/wp6-summary.test.ts
test_case/offline/issue145/wp6-transport.test.ts
test_case/offline/issue145/wp6-world-range.test.ts
```

**普通摘要定向回归 / Ordinary-summary regressions**

```text
test_case/offline/issue2/summary-settings.test.ts
test_case/offline/issue84/summary-contract.test.ts
test_case/offline/issue93/summary-budget.test.ts
test_case/offline/issue124/policy-recovery.test.ts
test_case/offline/issue124/summary-identity.test.ts
test_case/offline/issue144/authority-natural.test.ts
test_case/offline/issue144/legacy-authority-recovery.test.ts
test_case/offline/issue144/maintenance.test.ts
test_case/offline/issue144/stale-publication.test.ts
test_case/offline/issue144/summary-bounds.test.ts
test_case/offline/issue147/cycle-authority.test.ts
test_case/offline/issue147/regression-pressure.test.ts
test_case/offline/issue147/regression-recovery.test.ts
test_case/offline/issue147/regression-settings.test.ts
```

## 夹具修正后的复验 / Fixture correction and retest

首轮专项第 32 项 `ERR_ASSERTION` 出在 [范围夹具](../../../../test_case/offline/issue145/closeout-to-scope.test.ts) 的完整计划比较。旧断言要求两个计划全等，实际新普通计划按合同多出 `addition_feedback_hash`。修正提交 `202932233f88673aa765cee733d00ae7dd142462` 在原完整比较中显式核对该字段，并要求非普通计划缺少它。与 `d38fdb3` 相比，产品、锁文件、测试配置与其余测试 Git 内容一致。

在修正提交的独立干净副本与第三个私有 PG，执行 `closeout-feedback.test.ts`、`closeout-to-scope.test.ts`，**4/4**，零失败、跳过、取消及 TODO。TAP SHA-256 为 `94a6028b4dfa50359893c4d8f0881448944897c2dbee00ae8ffb7ec73f5c584e`。复用相同产品代码与相同夹具的 172 项专项和 92 项定向结果，加上本次 4 项重跑后，修正候选有 268 项去重通过证据。

Initial focused case 32 failed with `ERR_ASSERTION` in the scope fixture’s whole-plan comparison. The whole-plan comparison failed on `addition_feedback_hash`, a required field in the new ordinary plan. Commit `202932233f88673aa765cee733d00ae7dd142462` checks that field explicitly in the full comparison and verifies its absence on the nonordinary path. Git confirms identical product source, lockfile, test configuration and other fixtures relative to `d38fdb3`. [Scope fixture](../../../../test_case/offline/issue145/closeout-to-scope.test.ts)

A separate clean checkout of the correction and a third private PostgreSQL cluster ran `closeout-feedback.test.ts` and `closeout-to-scope.test.ts` and passed **4/4**, with zero failures, skips, cancellations and TODOs. TAP SHA-256 is `94a6028b4dfa50359893c4d8f0881448944897c2dbee00ae8ffb7ec73f5c584e`. The correction has passing evidence for 268 distinct cases. Four ran on the correction, and 172 focused and 92 targeted cases reuse results with identical product code and fixture contents.

## 首错与历史证据 / First failures and earlier evidence

两组初次启动均在执行 fixture 前报 `postmaster became multithreaded during startup`，PG 已自行停止。首错 PG 日志的 SHA-256 见下表。指定 `LC_ALL=C` 后在新建私有目录重跑。

Both initial PostgreSQL starts stopped before any fixture ran with `postmaster became multithreaded during startup`. The initial PG log hashes are below. Fresh private clusters started with `LC_ALL=C` for the test run.

| PG 首错 / First PG error | SHA-256 |
| --- | --- |
| #145 专项 / Focused | `547555c8492c5c8d26a2fc925a534f719bbb708c97ee082cdd7bf85b0c496940` |
| 普通摘要定向 / Targeted | `fc42a1b645bab2350ff943d39e60daaf8057d72a0759494bec5c4f2e6126b4a8` |

[`85339ab` 的 248/248](closeout-final-checks.md) 两份 TAP 摘要复核一致。保留[首轮 418/420](closeout-integration.md) 中两项 `SUMMARY_SOURCE_FRAGMENT_CAPACITY_BLOCKED`、[`64bc59d` 的 422/422](closeout-recheck.md) 以及[反馈开发包](closeout-feedback.md)原有的预期负例、实现首错和 33 项保存回包检查。上述证据各自记录适用版本。

Both TAP digests matched the 248/248 receipt for `85339ab`. The two original capacity failures at 418/420, the 422/422 run at `64bc59d`, and the feedback implementation’s expected negative case, first failures and 33 saved-reply checks retain their own versioned results. [Earlier final checks](closeout-final-checks.md) · [First integration](closeout-integration.md) · [Capacity rerun](closeout-recheck.md) · [Feedback implementation](closeout-feedback.md)

## 构建与文档 / Build and documentation

准确候选的 `npm run check`、变更两个 TS 文件的 Prettier 检查及 `git diff --check 85339ab..d38fdb3` 通过。独立副本运行 `npm run types:generate`、`npm run api:generate`、`npm run docs:generate`，工作树干净。`npm run docs:check` 校验 728 份 Markdown、5,489 个本地链接、零错误，148 个源文档、150 个本地化页面、952 条翻译单元为当前版本。

TypeScript, Prettier on both changed TypeScript files and the whitespace check against `85339ab` passed. Regenerating types, API and documentation from the exact candidate left a clean worktree. Docs validation covered 728 Markdown files and 5,489 local links without errors. It verified 148 sources, 150 localized pages and 952 current translation units.

修正提交再跑 TypeScript、三个相关 TS 文件的 Prettier 检查、三套生成及文档检查，全部通过，生成工作树干净。

TypeScript, Prettier on the three affected TypeScript files, all three generators and the docs check also passed on the correction. Regeneration produced a clean worktree.

现行[中文](../../../memory-and-prompts.md)及[英文](../../../en/memory-and-prompts.md)手册补一段普通摘要错误提示。本回执在修正提交的独立副本暂存后通过文档检查，共校验 731 份 Markdown、5,533 个本地链接和 953 条翻译单元，零错误。

The [Chinese](../../../memory-and-prompts.md) and [English](../../../en/memory-and-prompts.md) manuals each gain one paragraph on the ordinary summary error hint. With this receipt staged in the isolated copy of the correction, validation covered 731 Markdown files, 5,533 local links and 953 current translation units with zero errors.

私有记录保存在 `.local/feedback-checks.rvVYM0/`，包含准确文件清单、TAP、隔离检查、首错和生成日志。 / The private run directory contains the exact file lists, TAP, isolation checks, first failures and generation logs.

本轮 `NOT_TESTED` · 修后真实模型答复和完整周期、T2/T3 自然遗漏、T4 纯冷读取用、生产周期、部署和托管 CI。完整 benchmark 为 `NOT_REQUIRED_BY_MASTER_SCOPE`。 / Fresh provider responses and complete cycles after the fix, natural T2/T3 omissions, T4 cold retrieval and use without resident carry, production cadence, deployment and hosted CI remain `NOT_TESTED` in this offline run. The full benchmark was `NOT_REQUIRED_BY_MASTER_SCOPE`.
