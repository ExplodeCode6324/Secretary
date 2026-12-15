# #8 P13 · Core 局部验收 / Focused Core checks

2026-12-16 HKT · `codex/benchmark8-p13-hard-cap` → `main` · 基线 / Base `9977559226c5fee14f333d43dfecaa9ca1491d9b` · **集成复核待补 / Integrated review pending**

[硬上限](../../fix_20261215_issue8_hard_cap.md) · [Cap](../../fix_20261215_issue8_hard_cap.en.md) · [退出取证](../../fix_20261215_issue8_hard_proof.md) · [Evidence](../../fix_20261215_issue8_hard_proof.en.md) · [工具](../../fix_20261215_issue8_hard_tools.md) · [Tools](../../fix_20261215_issue8_hard_tools.en.md) · [现行窗口](../../fix_20261216_issue8_window.md) · [Current window](../../fix_20261216_issue8_window.en.md)

## 决定与限制 / Decisions and limits

W01–12 原判不变。W12 严格预检 INCOMPLETE，S 18/34，P 未发。保留约束校验失败与估值 201247 超过可用 177712 的本地拒发。硬裁仅移出可召回的活跃历史。摘要失败、未决提案、权限与原始证据继续保留。仅有硬裁或事后补证明均不能取得自然退出资格。

W01–12 verdicts stand. Strict W12 was INCOMPLETE at S 18/34, with P unsent. Preserve the constraint failures and local refusal at 201247 estimated against 177712 usable. Hard trimming removes retrievable history from the active view only. Summary failures, pending proposals, permissions and originals persist. Neither a hard removal nor later completion proof earns ordinary exit credit.

双方固定 `issue8-fixed-300000-v1`，取代 200000，禁止自动扩窗。S 带工具时可用 272712，普通与强制线 163628、218170，普通目标 81813，触发后硬上限 95449。仅现行模拟 cold 每册末加 110 无关行，保留原 220 行、偏移、答案和正式投递。静态估计不保证触发或证明实服支持。另一合成小窗 73728 下，单次启动估 36487，未达 60% 触发线却已超过 21647 硬限。若触发后必留内容仍超限，须保持阻断。

Both arms use `issue8-fixed-300000-v1` in place of 200000 with no automatic expansion. With tools, S has 272712 usable, triggers at 163628 and 218170, targets 81813 and enforces 95449 after triggering. Only the current simulated cold case appends 110 unrelated rows per volume. Original rows, offsets, answers and formal deliveries stay unchanged. Static estimates cannot establish triggering or live support. A separate 73728 fixture startup estimated 36487, below the 60% trigger but above the 21647 cap. Excess protected content after triggering must keep dispatch blocked.

## 复核与局部检查 / Review and focused checks

Claude Code 计划复核经硬上限 R1–R4、取证 R1–R3、工具 R1–R2 修订，分别以 PASS_PENDING_CI 结束。Claude 实施复核触及五小时限额后，Master 批准改用 agy。工具 R3 未收到材料，R4 补审通过。agy 窗口计划 R1 为 PASS_PENDING_CI。以下按包计数，样例有重叠，禁止相加。

Claude Code reviewed cap plans R1–R4, evidence R1–R3 and tools R1–R2 through PASS_PENDING_CI. Master approved switching to agy after Claude reached its five-hour limit during implementation review. Tool R3 lacked review materials. R4 completed the review. The agy window plan verdict was PASS_PENDING_CI in R1. Counts below overlap across packages.

| 范围 / Scope | 证据与首错 / Evidence and first failures |
| --- | --- |
| A `af294fa` → `787276e` → `4de2ea0` | 首测 1/3，预测与提交时间不同，改复用同一版本。R1 要求统一发布与重放读取、拒绝无主变更，修正后 7/7，R2 PASS_PENDING_CI。 / First 1/3 due to differing revision times. Reused one revision. R1 required one publication and replay reader and rejection of unbound changes. Then 7/7 and R2 PASS_PENDING_CI. |
| Host `19472c3` | 主循环 3/3，摘要失败 4/4，回归 3/3，静态预算 2/2。修正循环返回类型与提示转义估值 208→209。R1 PASS_PENDING_CI。 / Main 3/3, failed summaries 4/4, regressions 3/3, static budgets 2/2. Corrected recursive return inference and escaped prompt estimate 208→209. R1 PASS_PENDING_CI. |
| [工具 / Tools](p13-tools.md) `e3cbc96` → `7d496df` → `080cb2a` | 首测 0/1，混合版本漏拒。恢复与缓存均重验授权，13/13，R4 PASS_PENDING_CI。 / First 0/1 for an accepted mixed version. Reauthorize recovery and cached pages. 13/13, R4 PASS_PENDING_CI. |
| T `6e2ce0b` → `bcde78a` → `bc94f4e` | 旧比较 0/5→4/5→5/5，补发布身份与头部位置。定向 22/22，合成归档跨版 4/4。R1 要求增加前缀失效、完整性阻断及双重容量恢复，首测误比引用与正文，修正后 7/7。T2 R1、T1/T3 R2 PASS_PENDING_CI。 / Legacy checks 0/5→4/5→5/5 after fixing publication identity and header position. Focused 22/22, synthetic cross-version 4/4. R1 requested prefix invalidation, integrity stops and recovery across both limits. Corrected a reference vs body assertion, then 7/7. T2 R1 and T1/T3 R2 PASS_PENDING_CI. |
| E `e5f48e7` → `cbad46b` · W `e5b90f8` | 合成取证 2/2，纯准入与续作 6/6，首次格式检查漏换行。E R1/R2 和窗口 R1 要求复查漏审计、Settings 清图帧混入硬裁及续作窗口绑定。 / Synthetic evidence 2/2, pure admission and continuation 6/6. First format check missed a line wrap. E R1/R2 and window R1 require follow-up on missing audit, hard events during Settings reset and continuation window binding. |

`node --import tsx --test --test-concurrency=1 --test-name-pattern` 仅选局部合成用例，索引使用替身。文档版 `cef66a6837dd449f1d65bf9ce05ec7ac09c3c005` 独立快照中，43 个变更 TS 文件通过严格 `tsc --noEmit`、`prettier --check` 和 `git diff --check`。首次快照漏 #145 JSON，补回同版文档后通过。`npm run docs:check` 首次遗漏生成清单，同步后通过。`npm --offline ls --depth=0` 返回 0，18 项直接依赖匹配锁，两项额外安装也与锁同版。递归 Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` 干净且未变。

The named test command above selected synthetic cases with index doubles. At `cef66a6` an isolated snapshot passed strict TypeScript, Prettier and diff checks across 43 changed TS files after restoring the missing #145 JSON from the same revision. Documentation checks passed after adding the generated manifest. Offline dependency inspection returned 0. All 18 direct dependencies and both extraneous installations matched the lock. Recursive Pi was clean and unchanged.

**NOT_TESTED** · 本修复侧未跑全测、CI、回环、真实检索、实发、预检或暂停的实验。仅来源会话 1215 在新 S 准确冻结后执行一次隔离 `simulate <new-label> cold 300000`，停域后双禁两读，验证 `checkCapacity`、`checkColdExit`、重启后不重驻和独立续作。缺证即停，旧封存不得移植。

The repair team ran no full suite, CI, loopback, real search, live dispatch, preflight or paused experiments. Only dispatch session 1215 may run one isolated cold fixture after the new S freeze. Require two matching reads after shutdown with target and judge disabled, capacity and ordinary exit checks, no reinstatement after restart and independent continuation. Withhold on missing proof. Never transplant prior seals.
