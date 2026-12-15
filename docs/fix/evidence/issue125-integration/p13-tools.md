# #8 P13 · 历史检索结果回读 / Historical search result recall

2026-12-16 HKT · [中文方案](../../fix_20261215_issue8_hard_tools.md) · [English plan](../../fix_20261215_issue8_hard_tools.en.md)

## 版本与复核 / Versions and review

计划 `e9b23bf`，首次实现 `e3cbc96352e0619db518d91ed70ae975fa1c725e`。本机 Claude Code 对 `aa2e9e2..e3cbc96` 工具代码静态复核给出 PASS_PENDING_CI，仅覆盖辅助函数和读取路径。后续落实恢复路径 `7d496df`、回执兼容和验证 `080cb2a126dc4c5e8cb1fc34e88d0a7f154be631`，需按最终候选另行复核。工具包只写 main-tools.ts、hard-tool-result.ts、hard-tool-search.ts 及下述新测试。P 负责 main-loop.ts，A 负责投影。

Plan `e9b23bf`. Local Claude Code reviewed only the tool helpers and read path in `aa2e9e2..e3cbc96` and returned PASS_PENDING_CI. P added the recovery hook in `7d496df`. The revised tool package and focused tests at `080cb2a126dc4c5e8cb1fc34e88d0a7f154be631` require a separate final review. A owns projection. Tool changes are confined to main-tools.ts, hard-tool-result.ts, hard-tool-search.ts and the new test below.

1. 继承与身份。A 在 `af294fa` 以已应用的历史为输入，普通移出仅用 `originalHardTool` 比对内部证据，输出继续取历史数组。签过同键不重复签发。额外回执、跨轮同调用 ID 错位、伪造来源和提交失败均有反例。 / A at `af294fa` starts from the applied view. Its ordinary cut uses `originalHardTool` only for internal identity checks and emits history entries. Reuse inherited pointers. Reject duplicate issuance, displaced same-ID calls, forged sources and failed commits.
2. 权限。新回执读取、缓存页、缺响应恢复均在返回前核验。合成 World 事实撤回后，三路均拒绝，工具日志没有新增响应，重启后原映射仍可核验。 / Reauthorize fresh reads, cached pages and missing-result recovery. After a synthetic World retraction, all three deny access. No additional tool result was logged. Immutable mapping validation survives restart.
3. 旧回执。核对 `ef9ae9a`、`c1d0557`、`45da90c`、`546f17e` 的签发代码，旧回执均为 MAIN 独立单事件帧。保留 sources 或 execution_id 两类及各自附带 external_event_id 的分支。四组合验证路由，额外六例验证原分页和容量处理。未单独运行 Task 或 EXTERNAL 实验。 / Those four historical writers use standalone MAIN events. Preserve either sources or execution_id with optional external_event_id. Tested routing for all four combinations plus six pagination and capacity regressions. No separate Task or EXTERNAL run.
4. 资格。真实 Host 工具入口使用本地脚本流和模拟 Log 检索输出，World 走本地真实契约。两条同组检索均可裁，覆盖双分支、零命中、index_lag、Log 命中、World 与 Log 同时命中。按 memory-search.ts，若存在 skipped 则本实现保留原文。正文命中按原偏移逐码点核对至多 200 字，摘要匹配、未知形状、分页未完、歧义或参数变形均保留原件。 / Real Host tool dispatch used scripted streams, a Log search double and local World search. Both calls in a parallel group qualified. Cases cover empty hits, index_lag, Log hits and combined World and Log hits. Skip pages with skipped rows. Compare up to 200 code points at the original offset. Keep summary matches, ambiguous or unknown shapes, unfinished pages and transformed arguments.
5. 事件 ID。Store.event 生成独立初值，commit 使用传入的 event_id 并按帧分配 sequence。提交前替换为已选 ID，通过重启和精确正文散列复读。 / Store.event allocates an initial ID. Commit uses the provided ID and assigns sequence in frame order. The selected ID survived restart and exact JSON digest checks.
6. 出处。工具回读逐页核原事件、同帧映射和权限，历史身份辅助函数不提供读取入口。 / The historical identity helper is isolated from rendering. Each tool read verifies the issuing frame, original events and current authorization.

## 局部验证 / Focused checks

首红为无签发帧的混合版本被旧入口放行，`Missing expected rejection`，0/1。中途 A 包 `crop-boundary.ts` 发生 TS2352，已反馈并修复。以下命令均在空 HOME/TMPDIR、禁网、目标和评分器禁用、无数据库的隔离进程运行。准确候选 `080cb2a` 通过 13/13，无跳过，类型与格式通过。

First red 0/1 with `Missing expected rejection` for a mixed version without publication proof. An interim dependency check reported TS2352 in crop-boundary.ts. A fixed it before retesting. The following ran with empty HOME and TMPDIR, networking denied, target and judge disabled and no database. At `080cb2a` all 13 passed with zero skips. Focused type and formatting checks passed.

```sh
S=src/pi_secretary/src
T=test_case/offline/issue125/hard-tool-result.test.ts
node --import tsx --test --test-concurrency=1 --test-name-pattern='^P13 tool receipt|^nested capacity results|^capacity continuation revalidates|^zero room keeps|^S2: actual Host source reads' "$T" test_case/offline/issue144/main.test.ts test_case/offline/issue125/tools.test.ts test_case/offline/issue21/read.test.ts
node_modules/.bin/tsc --noEmit --strict --allowImportingTsExtensions --target ES2023 --module NodeNext --moduleResolution NodeNext --skipLibCheck --esModuleInterop --resolveJsonModule "$S/main-tools.ts" "$T"
node_modules/.bin/prettier --check "$S"/{hard-tool-*,main-tools}.ts "$T"
```

本包使用单独构造的工具签发帧，验证工具来源、重启、回读和权限。完整裁剪策略及其调度由 A/P 另验。数据库、真实模型、历史样本资格、35% 实际达标、完整测试、CI 和真实预检均为 NOT_TESTED。保留原判。

The fixture constructs a tool publication frame to test origin, restart, reads and permissions independently. A/P cover policy and scheduling separately. Database behavior, live models, eligibility of prior samples, real 35% attainment, full tests, CI and live preflight remain NOT_TESTED. Prior outcomes stand.
