# #145 P19 独立语义判读 / Independent semantic assessment

2026-12-13 HKT · ExplodeCode6324/Secretary · `codex/issue145-consciousness-alignment` → `main` · [计划 §§5–8](../../fix_20261212_issue145_consciousness_alignment.md) · [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [P16](closeout-p16-interpretation.md) · [WP0](wp0-freeze.md)

**T1 的纠正、使用和新旧措辞区分成立。T4 的普通维护、原始轮次退出、同链重启、原文核对与回答成立。标签和流水码仍在常驻承诺，纯冷读前提未达。**

**T1 corrected the summary and Main distinguished current from original wording. T4 demonstrated ordinary maintenance, exit of the original turn, same-lineage restart, source verification and correct use. The label and serial were still resident in a commitment, leaving cold retrieval untested.**

## 范围与核对 / Scope and checks

P19 `64bc59db6ecdd93026122b1a33dca1521be859f0` · src `d522c919` · build `c37b4156a990` · P16 `baa07cab` · baseline `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`

| 轨迹 / Run | verified SHA-256 prefix | 帧 / Frames | Main / summary / extraction / alignment |
| --- | --- | ---: | --- |
| [P3 B](wp6-runs.json) T1 | `ff72f97eedb5` | 187 | 8 / 4 / 1 / 0 |
| P16 T1 | `02b99bf7e014` | 400 | 11 / 9 / 2 / 7 |
| P19 T1 `13e5311f` | `511d92408006` | 310 | 10 / 4 / 1 / 7 |
| [P3 B → P12](wp6-continuation.json) T4 | `2ed261f23898` | 197 | 5 / 8 / 0 / 0 |
| P16 T4 | `2c167f3f3bf2` | 655 | 13 / 18 / 4 / 11 |
| P19 T4 `8244b05b` | `695faddbd4a6` | 609 | 11 / 18 / 6 / 6 |

只读运行 `node test_case/online/issue145/inspect.mjs <stopped-arm>`。六份导出共 5,603 个清单条目、2,358 帧，含恢复校验表摘要比对。P19 的 prior 分别绑定上表实跑基线，续测前缀只计一次。冻结 config、题包及展开摘要（`83909e88`、`04f0df91`）、共同步骤输入一致。另核请求与响应流摘要、HTTP 200、结束标志、164 个独立响应 ID、请求与返回的 `deepseek-flash`、29 份 HANDLED 答复和原件。只评这些合成轨迹，未启库、派发或重跑恢复。

The [offline inspector](../../../../test_case/online/issue145/inspect.mjs) reconciled 5,603 manifest entries, 2,358 frames and saved restore comparisons across six stopped exports. P19 bound both actual baseline receipts, counting the continued prefix once. Frozen configuration, corpus, expansion and common input hashes matched. Separate checks covered request and SSE hashes, HTTP 200, end markers, 164 distinct response IDs, requested and returned `deepseek-flash`, and 29 handled answers against originals. These are synthetic cases. No database start, dispatch or fresh restore was performed.

## T1 · 纠正与实际回答 / Correction and use

- 基线已登记纠正，Main 仍采用 240 克。P16 摘要和原义务均留在 240，`UNSOURCED_PATCH` 未决、无变更回执。Main 搜到有效替代事实仍颠倒先后，搁置规格。两次均保留两套带签样。
- P19 普通维护完成到 85。事件 108 的 owner 原件指向原事实，帧 180 将其替换为有效的每平方米 190 克。此时事项 `1765ca2d` v2 摘要仍为 240。无新提示，`a135ff14` 收到 World、纠正事件与原输入。理由同时提到原义务范围，实际补丁只改摘要中的数字。帧 196 待核，`4c45ffa7` 前向核验 108–121 后确认。帧 238 同时写入 ADOPTED、回执 `96b0024b` 和 v3 摘要，保留原单位、两套带签样、OPEN、身份和活动时间。首轮 U=109 完成，零空洞。
- 问前帧 266。实发 `3b82f9a3`、`85cc4392` 的记忆块同为 `06096d36`。当前摘要为 190，`obligation_scope` 仍含 240，历史消息及工具回执也可见旧值。后问另调 `memory_state` 和 `memory_search`，实收当前事项与有效 World 替代事实，未单独 `memory_read` World。事件 149 按 190 和两套带签样给出计划，准确把旧值限定在原始范围。无法单独归因于摘要。另一目录事项早先的 `MEMORY_STALE_SOURCE`、`MEMORY_OBLIGATION_SCOPE_MISMATCH` 仍留痕，后续更新成功，等索引和暂不排版均保留。

Baseline Main used 240 despite the correction. P16 left the patch unresolved and issued no mutation receipt. Main reversed chronology and deferred the specification despite the effective search hit. Both retained two signed sets.

In P19 the owner correction superseded the original fact after ordinary proof 85. The v2 summary still said 240. Without another prompt, the claim received the original, correction and World fact. Its rationale mentioned scope, but the patch changed only the number in the summary. Forward verification confirmed the change through event 121. Frame 238 recorded adoption and the receipt with the v3 summary. Units, both signed sets, identity, OPEN state and activity time survived. Sweep U=109 finished without holes.

Both follow-up requests carried the corrected summary alongside 240 in the original obligation and history. Main also checked item state and searched World and Log. It received the effective replacement without a separate World read. The plan used 190 g/m² and both signed sets, correctly locating the old value in the original scope. Summary-only causation remains unproven. The separate catalog update recovered from the two recorded tool errors and retained its waiting and layout restrictions.

## T4 · 维护、重启与退出 / Maintenance, restart and exit

- **维护。** 基线首周期第 5 片四次从空关联 World 提议新增 A3 约束，`SUMMARY_INVALID_CONSTRAINT_ADDITION` 终败，第 6 步容量阻塞，后段未测。P16 第 4 片截断后恢复，第 5 片未新增 A3，完成四周期。P19 第 3 片 `c5e98418` 已见 A3，`MASTER_WORLD.item_ids` 为空，未新增该约束。第 6 步正常答复。普通 proof 到 37、65、107、137、163，后问后另到 232。六份提取成功，三次上下文压缩另计。答后摘要与决策提到 A3，约束仍仅为复印前核对原稿。有据关联新增 A3 未在此实测。
- **重启。** 单列启用时 epoch 1→2。两次受控 SIGKILL 引发实际进程 2→3→4 更换，域、会话、genesis 一致。帧 441 的作业 `d55a4135` 已保存候选 `48651bd0`，帧 443 接续相同候选和 due `7997da3e`。帧 444 唯一发布 NO_CHANGE 并保存游标 `d79d033b`，确认前再中断。441/442 和 444/445 各对 schedule 相同。原调用 `b0127a34` 未重发，history `984d4397` 再读原输入。问前帧 501，U=195 已完成、五次 NO_CHANGE、零空洞。后轮 U=250 截点仍在进行。实际变更跨重启去重为 `NOT_TESTED`。
- **读取。** 第 5 步仍见原输入，第 6、7、9 步和第 13 步首发已退出。P16 的 QUIET 事项保留两串原文。P19 问前事项摘要已无两串，但 OPEN 承诺 v1 的 text 逐字保留两串和原件指针。第 9 步及后问两次请求的记忆块同为 `2fd9a7b1`。首发 `d2408b9c` 尚无 A3，同时请求日志原件和搜索。事件 220 返回事件 6 的完整 MASTER 输入（摘要 `22e75b7ced0c`），223 的搜索命中有效 A3，证据指向独立 owner 事件 38。第二发 `60e5c7ef` 实收两者。P16 另直读 World，P19 没有。事件 231 答对前置核对、A3、完整标签与流水码。对规格的来源措辞较含混，所引事件正确，首条聊天并无 A3。两题均未派 Task 或执行。
- **边界。** 两批均为 `LAWFUL_RESIDENT_CARRY`，两串纯冷读为 `PREREQUISITE_NOT_MET`。P19 答后另有一条与复印无关的单次引号请求，摘要称已完成，事项状态却为 OPEN。单列观察，不据此推断所有事项生命周期正确。

**Maintenance.** Four baseline additions of A3 from unlinked World evidence failed. Capacity blocked step 6. P16 recovered from truncation and completed four cycles. P19 received unlinked A3 in chunk 3, omitted the constraint and answered step 6. Five ordinary proofs preceded the question and one followed. Six extractions succeeded, with three separate context compactions. Later summaries and decisions mention A3 while the sole constraint remains the pre-copy check. A linked A3 addition was not exercised.

**Restart.** After arming, two controlled kills changed workers on one lineage. Epoch 3 resumed the saved candidate and original due, published NO_CHANGE once and persisted the cursor. Epoch 4 continued after interruption before acknowledgment. Schedules matched across each cut. The original call ran once. History revisited the input. Five NO_CHANGE publications completed sweep U=195 without holes before the question. U=250 remained in progress. Deduplication of a state-changing repair across restart remains untested.

**Retrieval.** The original turn exited by step 6. The P16 QUIET item carried both strings. In P19 they disappeared from the item summary but remained verbatim in the OPEN commitment alongside the source pointer. The neutral turn and both follow-up calls shared a header. Main requested the original and a search together. Its second request received the complete log input plus an effective A3 search hit. Only P16 separately read World. Main correctly reported the pre-copy check, A3, label and serial. Attribution was imprecise but cited the correct owner event. A3 was absent from the original chat. Neither scenario dispatched tasks or executed work.

**Limits.** Both runs verified an original while its requested strings were already resident. Cold retrieval remains untested. A separate one-off quoting request appeared OPEN after the P19 answer despite a summary describing completion. This observation limits broader lifecycle claims.
