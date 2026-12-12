# #145 T4 · 普通维护与第 6 步容量 / Ordinary maintenance and step 6 capacity

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [P12](wp6-continuation.md) · [判读 / Assessment](wp6-interpretation.md)

起点 / Starting tree `96a178c50ccd8ea100494d711b21a8a63b26196a` · 代码与夹具 / Code and fixtures `cb4ecb8c6fd660f1755528148b450b6402a1873d` · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`

**离线阻塞修复通过。真实 T4 仍部分验收。** 两侧隔离副本均推进至第 6 步。第 6 步请求里仍有流水码。未新增真实请求，未恢复或释放历史槽。 / **Offline fix passed. Live T4 remains partial.** Step 6 reached the local Main stream in both copies with the serial still visible. No provider dispatch or historical slot change.

## 首错与处置 / First failure and disposition

P12 的第一轮普通维护分成 5 个分片。两边前 4 片成功，第 5 片都提议把 A3 直接写成已有事项的约束，4 次尝试均报 `SUMMARY_INVALID_CONSTRAINT_ADDITION`。[登记入口](../../../../test_case/online/issue145/worker.ts) 把这条有效事实写在通用 `role:master/entity.note` 下。它来自独立 owner 事件，未命中事项来源、任务或实体关联。[补充读取](../../../../src/pi_secretary/src/maintenance-supplements.ts) 得到 `MASTER_WORLD.item_ids=[]` 合理。过去提示只说明来源有效，未说空目标集只读。只凭同一场对话或文本相似性扩大权限会把无关事项也纳入。

The first four segments succeeded on both P12 arms. All four attempts at segment five cited a genuine A3 fact, but the independent owner event had no item, task or entity link to the target. Discovery through the generic Master role conferred no item scope. Selection and the empty target list are unchanged.

[普通维护](../../../../src/pi_secretary/src/memory-summary.ts) 新计划明确只读范围。[摘要](../../../../src/pi_secretary/src/summary.ts) 只在无 raw 输入、单个有效 World 补充分片、宿主与分片目标集均为空时隔离这类新增。仍要求来源 ID、可见引文、字面限定、极性和[当前真实性](../../../../src/pi_secretary/src/summary-authority.ts)。该项保留上个分片的完整前像，防止经 summary 或 decisions 带入。候选的 `rejected_world_additions` 按分片和目标留存来源与 `NO_ITEM_SCOPE`，原始响应仍在原回执中。其余事项继续。伪造引文、混合未授权限定仍报错，原有未决提案仍需处置。Settings、v5 授权、发布重验、提取及退出条件不放宽。

New ordinary prompts explain the writable target list. Only an isolated, raw-free World supplement with both target lists empty can take this path. A genuine, visible, literal addition with an explicit reference and valid polarity still fails authorization. The host records the source, segment and target with `NO_ITEM_SCOPE` and restores the entire prior item, including any pending raw proposal. Other items can advance. Mixed unsupported edits and forged quotes still fail. Settings, v5 authority, publication validation, extraction and exit gates remain in force.

## P12 回放 / Offline replay

按[归档回执](wp6-archive.md)在私有副本运行 [inspect.mjs](../../../../test_case/online/issue145/inspect.mjs)，两侧输出与封存 reconcile 逐字节相同。复制 journal/CAS 至临时 Store，用旧计划、已完成 4 片的候选、各次 previous_error 和轮次，经 runSummary 将最后一条用户消息与保留请求逐字节核对，再由本地流返回该次原 SSE 解析文本。另取两侧 `model.capacity_blocked.request_ref`，以原模型目录配置和 [WP0 环境](wp0-cases.json) 重算完整预算与例外，均与未发送记录一致。

The stopped-arm inspector matched both archived receipts byte for byte. On scratch Stores, each saved fifth-segment user body matched the replay. The local stream returned its own recorded response text. Recomputing the blocked Main payloads with requestBudget and assertRequestBudget matched both full budget objects and errors.

| 证据 / Evidence | 基线来源 / Baseline prefix | 候选来源 / Candidate prefix |
| --- | --- | --- |
| 原始终态 / Original terminal outcome | TERMINAL_FAILED, CLAIMED | TERMINAL_FAILED, CLAIMED |
| 原始容量 / Original input vs usable | event 114 · 59,740 > 54,067 | event 110 · 59,109 > 54,067 |
| 原错复现 / Reproduced errors | 4/4 | 4/4 |
| 新处理，拒写并保留前像 / Rejected additions with prior item intact | 4/4 | 4/4 |
| 独立导出诊断起始帧数 / Prefix frames before first ordinary job | 57 | 54 |
| 第一周期 / First cycle | COMPLETE, attempt 1, proof 7/7 | COMPLETE, attempt 1, proof 6/6 |
| 第 6 步离线 Main / Local Main at step 6 | 1 call, HANDLED, 28,342 ≤ 54,067 | 1 call, HANDLED, 27,847 ≤ 54,067 |

表下三行用同一个修订版导出，在两份新副本上分别从首次 `consciousness.started` 前经 App.pump 运行。每侧独立数据库，原 65,536 窗口、输出预留 4,096、原压力输入。普通维护首轮按序喂入原 5 个摘要响应。新系统提示不同，前 4 个用户正文相同，第 5 个引用的 journal_sequence 随新读取变化。第 3、5 步用历史答复文本，其余摘要延用前项，提取返回空引文，第 6 步使用本地确认。两侧第 6 步均已见两个 COMPLETE。估算受时间和维护轮次影响，前两次隔离 PG 诊断为 28,348 / 42,375 和 28,341 / 27,847。3 个专属 socket-only PG 均已停止并复查 status 3。

The last three rows use the same revised code on two distinct journal prefixes, with isolated databases, the original pressure inputs, a 65,536 window and 4,096 output reserve. The first five summary replies were replayed in order. The new system prompt differs. The first four user bodies matched, while the fifth referenced a fresh journal watermark. Steps 3 and 5 reused historical answer text. Further summaries echoed prior items, extraction supplied empty quotes and step 6 used a local acknowledgement. Both copies showed two COMPLETE cycles by step 6. Timing and cycle placement affect estimates. All three dedicated socket-only clusters were verified stopped.

## 局部测试与复核入口 / Regression and verification

[双事项夹具](../../../../test_case/offline/issue145/closeout-t4.test.ts) 从 Main 工具创建事项。共享原始事件的有效 World 可提交。无关联时当前事项不变，无关事项可以更新，重开仍一致。原有未决限定保留 `PROPOSAL_DISPOSITION_REQUIRED` 且无 proof。伪造引文和夹带另一条未授权新增也无 proof。

The two-item fixture checks a shared original, a read-only fact, an unresolved raw proposal, a forged quote and a mixed edit. It verifies independent progress and reopens the Store for both successful paths.

```sh
npm run check
npx tsx --test --test-concurrency=1 test_case/offline/issue145/closeout-t4.test.ts test_case/offline/issue144/{authority-natural,maintenance,stale-publication,legacy-authority-recovery}.test.ts test_case/offline/issue147/{regression-exit,regression-proposals,summary-freeze}.test.ts test_case/offline/issue84/summary-contract.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/issue145/closeout-t4.test.ts
npx prettier --check src/pi_secretary/src/{memory-summary,summary,summary-authority}.ts test_case/offline/issue145/closeout-t4.test.ts
npm run docs:check
```

首错保留。回放脚本首次取错消息位置，改取尾条正文。无 PG 的基线副本在第 6 步按 `INPUT_EXIT_DISABLED` 拦截。单事项夹具 5/5，初次类型检查 TS2339，收窄 user 角色后通过。增加第二个 Main 工具事务后，65,536 的本地 fixture 触发提前维护，读到错误作业，合跑 59/64。仅双事项单周期夹具改用 120,000 窗口，复测 5/5，原压力诊断窗口不变。导出初缺 API schema，加入同提交 docs/api 后独立复验 5/5。原有回归 59/59，合计去重 **64/64**，零跳过。共享工作树局部测试和独立导出分列，最终集成仍需另验。

Initial harness failures were retained. The replay first read the wrong message position. Without PG the baseline copy correctly blocked exit. A test needed user-role narrowing for TS2339. After a second tool transaction caused early compaction in the local fixture, the combined run passed 59/64. Only the single-cycle unit fixture moved to a 120,000 window. Its 5/5 retest and the 59 existing passes cover 64 distinct tests, no skips. Adding the omitted API schema to the isolated export allowed another 5/5 and the pressure replay. No combined exact-head CI claim.

私有复核文件位于检出相对目录 `.local/t4-closeout/`，脚本仅操作副本并使用本地流。 / Private scripts and logs are under the ignored checkout-relative directory above. On verified scratch copies, run `node --import tsx .local/t4-closeout/replay.ts --after`, `node --import tsx .local/t4-closeout/budget.ts` and `bash .local/t4-closeout/pg.sh node --import tsx .local/t4-closeout/pressure.ts`. No historical service or key is used.

| 私有记录 / Private log | SHA-256 |
| --- | --- |
| regression1.log | `ab98dc4526c4d4bdae2cdd8b882366ebcd7f7902d3b0b3540840df9ac915aa4f` |
| export-test.log | `f47751d8a228e6e5691caa1dfdb13e7eeb1db5a7a345329a29b1df5eb5a0c253` |
| export-replay2.log | `1359f9b7d6c156914fbbe2e252f579469cf18bf26be12dd49f09b44b88247cbf` |
| export-budget.log | `4f59d637915fb9e0d4533c3f682d9d92dd31afa253a84698bc214b9d3e661ae8` |
| export-pressure.log | `9093ffa9ee0f5009df1f0b8a42e6d205b4a1eb878da50b7c2395e4685109c3d5` |

**NOT_TESTED** · 新冻结真实第 6 步、同血缘两轮普通维护后实际退出、指定进程更换、due/游标恢复、冷读及 Main 使用。 / Fresh live step 6, proven raw exit after two ordinary cycles, planned process replacement, due/cursor recovery, cold access and final Main use remain unverified.
