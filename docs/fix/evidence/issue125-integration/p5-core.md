# #125 P5 · 普通摘要验证与候选准备 / Ordinary summaries and candidate preparation

[中文计划](../../fix_20261214_issue125_integration.md) · [English plan](../../fix_20261214_issue125_integration.en.md) · [P4 入口 / P4 commands](p4-core.md) · [输出合同 / Output](../../../../src/pi_secretary/src/summary-output.ts) · [维护 / Maintenance](../../../../src/pi_secretary/src/memory-summary.ts)

## 实施范围 / Implementation

2026-12-15 HKT，`codex/benchmark8-p5-summary` → `main`。C1 `fcc6c32584279e7d12c11d60ec7dc43fb9e8c0a9` 在新普通计划冻结 `ordinary-summary-output-v1`，投影前验原始结构和写权限，发布前按原段重验。C2 增加正常入口、压力、重启及传输回归，#125 驱动只准新分支，旧 P3、P4 分支均有拒绝断言。同步[现行说明](../../../memory-and-prompts.md)和[英文副本](../../../en/memory-and-prompts.md)。不改变终态写权限、人工裁决、窗口、预算、重试时钟或测试材料。

C1 binds the new ordinary parser and feedback before packing. Old v5 plans and Settings retain their original semantics. C2 covers normal entry, pressure, restarts and unknown transport outcomes. The driver admits only the P5 branch. The first assignment of an item's scope, one-turn interpretation, a model's choice of topic and possible omission of a lasting correction remain semantic risks. Scripted replies verify observable behavior only.

## W03 · 原件独立对照 / Independent comparison

先在干净 C1 上禁目标和裁判，只读核验原工具清单 6/6、基线逐字节一致、封存与 611 笔事务链、请求与响应、旧提示、当段来源和进度。每行都取当时冻结输入，不把新判定传给下一行。原比较器首错 `CHECK_BINDING`，原因是旧假设要求追加提示。另存适配器，改为核对旧说明精确替换成固化的新说明后全文相等，其他判据和原件不动。C1 逐笔结果 SHA-256 `c774e5b4d28bdeec5ae15c6499664f534c634011638b4ab3b6ebcedf95422f91`。调度已逐例验收。封存前在候选头重验。

Read-only, target and judge disabled. Matched original requests, responses and checkpoints against their own historical segments. The adapter checks exact prompt substitution after preserving the first failed append-only assertion. Classification came from the original artifacts before importing C1. No business replay. All 27 verified, zero disputed or unknown. Old 26 accepted, new 25 accepted, zero legitimate rejections introduced. “Accepted” concerns mechanical segment validation only.

A = 接受 / accepted · I = `SUMMARY_INVALID_ITEM_ID` · P+T = `SUMMARY_CONSTRAINT_PLACEMENT` + `SUMMARY_TERMINAL_CONSTRAINT`。前缀 0→125 为 #13–27，125→363 为 #47–58。轮次从 0 起，分段从 1 起。 / Rounds are zero-based, segments one-based.

| # | Tx 请求、响应、检查点 / request, reply, checkpoint | 轮 / round | 段 / segment | 旧 / old | 新 / new | 核验 / evidence |
|---|---|---|---|---|---|---|
| 13 | 159–161 | 0 | 1/14 | A | A | 沿用原判 / unchanged |
| 14 | 167–169 | 0 | 2/14 | A | A | 沿用原判 / unchanged |
| 15 | 175–177 | 0 | 3/14 | A | A | 新项引证有效 / valid new citation |
| 16 | 183–185 | 0 | 4/14 | A | A | 沿用原判 / unchanged |
| 17 | 191–193 | 0 | 5/14 | I | I | 请求中无此 ID / unknown ID |
| 18 | 213–215 | 1 | 5/14 | A | A | 原段重试 / same segment |
| 19 | 221–223 | 1 | 6/14 | A | A | 沿用原判 / unchanged |
| 20 | 229–231 | 1 | 7/14 | A | A | 沿用原判 / unchanged |
| 21 | 237–239 | 1 | 8/14 | A | A | 沿用原判 / unchanged |
| 22 | 245–247 | 1 | 9/14 | A | A | 沿用原判 / unchanged |
| 23 | 253–255 | 1 | 10/14 | A | A | 沿用原判 / unchanged |
| 24 | 261–263 | 1 | 11/14 | A | A | 沿用原判 / unchanged |
| 25 | 269–271 | 1 | 12/14 | A | A | 沿用原判 / unchanged |
| 26 | 277–279 | 1 | 13/14 | A | A | 沿用原判 / unchanged |
| 27 | 285–287 | 1 | 14/14 | A | A | 沿用原判 / unchanged |
| 47 | 496–498 | 0 | 1/12 | A | P+T | 项内撤回且改终态 / nested retraction and terminal edit |
| 48 | 504–506 | 0 | 2/12 | A | A | 终态两值不变 / both values retained |
| 49 | 512–514 | 0 | 3/12 | A | A | 终态两值不变 / both values retained |
| 50 | 520–522 | 0 | 4/12 | A | A | 终态两值不变 / both values retained |
| 51 | 528–530 | 0 | 5/12 | A | A | 终态两值不变 / both values retained |
| 52 | 536–538 | 0 | 6/12 | A | A | 留一省一 / one kept, one omitted |
| 53 | 544–546 | 0 | 7/12 | A | A | 终态两值不变 / both values retained |
| 54 | 552–554 | 0 | 8/12 | A | A | 终态两值不变 / both values retained |
| 55 | 560–562 | 0 | 9/12 | A | A | 终态两值不变 / both values retained |
| 56 | 568–570 | 0 | 10/12 | A | A | 终态两值不变 / both values retained |
| 57 | 576–578 | 0 | 11/12 | A | A | 终态两值不变 / both values retained |
| 58 | 584–586 | 0 | 12/12 | A | A | 终态两值不变 / both values retained |

#17 未推进，第 5 段由 #18 恢复。唯一变化 #47，Tx455 已完成，Tx496 提供 COMPLETED r2。Tx497 的当前 Master 逐字引文和旧值都能核实，撤回却放在事项内，且该终态事项给出不同新值。旧投影在 Tx498 补回旧值，新合同两项都拒绝。#52 的遗漏没有新增写入。

Only #47 changed. The authenticated quote did not grant write permission on an already completed item. The original projection dropped the nested operation and retained both values. Later rows use their own original inputs, including the two historical values. No historical owner was retried or adjudicated.

## 时效复核与修正 / Semantic time review and correction

本机 Claude Code 对照 `53728d80579f63e5348e24127ebbb1961f822e90` 与首候选 `014a05d797a359db93c3b06a83d2f8b5ff8f11d0`，仅复核调度提供的 20 个文件差异、摘要相关源码及合并片段，结论 `PASS_PENDING_CI`。未执行测试或核验原件、封存与 CI。复核者提出的时效风险经 C1 复现。未设置范围的事项可由 Task 反馈获得 `semantic_at`。旧撤回在后段解析时通过，发布时才因过期失败，导致复用已保存的最终候选，无法同段纠错。首候选 142 份测试 806+14+33=853 全过、无跳过，仍被此缺口阻断，未封存。

C1 `315cd29f9749aba279d220628895d19108c3c4f7` 将新普通合同升级为 `ordinary-summary-output-v2`，在宿主端按冻结事项绑定语义时间。保持 v1 及更早恢复路径，不为无范围事项赋予范围。[新增时效回归](../../../../test_case/offline/issue125/summary-time.test.ts)核旧撤回在原段拒绝、重启后同段纠正及发布。对照适配器从各作业的原始 `base_authority_ref` 读取初始事项，与该作业第一个检查点交叉验证，逐段核 v2 绑定。保留原始历史分类与首错。W04 另观察空 ID、空引用或错层空数组等格式失败，补回省略事项后的容量压力及字节超限反馈未给出具体用量的影响。

A limited local Claude Code review of the supplied diff and selected sources identified a stale retraction that could pass a later segment and fail only after the final candidate had been saved. C1 reproduced it. The initial 142 files passed (806+14+33=853) but that candidate was withheld. The revised v2 contract binds the original item times without adding scope. Recheck every historical segment against the job's original base. The remaining observations for W04 are strict null or empty fields, capacity after carrying omitted items, and generic limit feedback without exact byte counts. The review did not cover execution, seals or CI.

## 本地验证 / Local validation

- C1 首轮出现旧提示断言不符和 `SUMMARY_SOURCE_FRAGMENT_CAPACITY_BLOCKED`。改用替换旧操作说明，分别断言旧版与新提示，未扩容。聚焦复测 38/38。 / C1 replaced the old instructions to preserve packing capacity and tested old and new prompts separately. Focused retest passed 38/38.
- [生命周期](../../../../test_case/offline/issue125/summary-lifecycle.test.ts)使用隔离 PG18、`App.open`、128000 矩阵及脚本应答，3/3。单轮灌溉日志核对由 Main 工具完成，周计划仍可写。两条输入单独能放下，合并后受阻。第 4 段错层并修改终态，先保留前三段，再同域重启。纠正后 r2 不变，持续更正有原始引文，摘要提交、提取合并、零待审、4 条来源证明，实际裁剪 127260→79910。两条输入各由同一唯一后继处理一次。另两条路径分别四轮耗尽、提交后仍有可查提案，两者都保留原文和工具组，不发证明或重复后继。人工决定仅用 #147 合成用例。 / Three pressure paths passed with a fixture stream. The corrected path preserved the closed audit, updated the writable schedule and released both inputs once after a verified crop. Exhaustion and pending review kept the original and tool group protected.
- [未明传输](../../../../test_case/offline/issue125/summary-transport.test.ts)四轮分别模拟连接重置，4/4。重启、跨日和显式新 generation 均不重发。仅离线回归使用逐 Store 测试时钟。 / Four isolated resets passed. No resend after restart, the next day or an explicit generation change. Clock injection is confined to unit fixtures.
- 隔离 PG 首次启动因 locale 失败，以 `LC_ALL=C` 启动，仅 Unix socket。生命周期夹具首错 `BUDGET_REASONING_UNSUPPORTED: off`，为本地桩声明 off 能力，矩阵不变。首次类型检查发现可选 revision 与只读数组不满足工具参数，按已核版本和值副本修正。三份驱动预检 33/33，含七档 Pi 请求。 / The PG locale, fixture capability and tool argument types were corrected without changing production settings. Driver prechecks passed 33/33 including all seven intercepted Pi tiers.
- 严格受影响集自 R6 131 份增加 [output](../../../../test_case/offline/issue125/summary-output.test.ts)、[recovery](../../../../test_case/offline/issue125/summary-recovery.test.ts)、上述 lifecycle、transport 和 time 至 136，均为 `issue125/summary-*.test.ts`，无改名或移除。另含 P4 的 `issue125-projection` 4 份及 `online/issue125` 3 份，合计 143。相对路径按字典序每行一条，含末尾换行。 / R6 plus five new tests, no renames or removals. The affected manifest hashes to `ffd6bda636f6d15e847f45a362ed404a0edbc0b29bdab9885349c7d0f8ff4b93` and the complete 143-file list to `a093cf735f46825f5518092408e4506c9cb0f9353ad3338f77683f5991b47ae2` (SHA-256, sorted relative paths with a final LF).

在干净提交上执行 `npm run check`、`npm run docs:check`，用独占测试 PG 和无凭据环境按组串行运行 `node --import tsx --test --test-concurrency=1` 加展开路径。全部通过、无跳过且 27 条对照复核通过后，才按 P4 入口在同一头运行 matrix、新标签 cold、故障、重启及禁目标和裁判的 report。准确提交、展开清单、计数、首错、复测、停域与封存摘要在该提交后的私有交接记录，封存后不改头。

The clean-head gate requires type and documentation checks, the expanded tests without skips and the same 27 independent comparisons. The private handoff records results on that exact commit, including the new matrix, cold rehearsal, fault and restart controls, disabled reports and shutdown. No edits after sealing. **NOT_TESTED** · W04 live behavior, common window, nine live R-Core items, formal execution and scoring, final independent implementation review, candidate CI, publication and deployment.
