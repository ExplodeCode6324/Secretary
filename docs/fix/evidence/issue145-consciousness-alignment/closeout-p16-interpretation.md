# #145 P16 独立语义判读 / Independent assessment

2026-12-13 HKT · ExplodeCode6324/Secretary · `codex/issue145-consciousness-alignment` → `main` · [计划 §§5–8](../../fix_20261212_issue145_consciousness_alignment.md) · [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [WP0](wp0-freeze.md) · [先前结果 / Earlier results](wp6-interpretation.md)

**T1 纠正与采用均失败。T4 同链维护、重启、原文核对与回答成立，标签及流水码不满足纯冷读前提。** 仅判读既有合成轨迹。未派发、改产品或重启设施。后续代码及其他批次另验。

**T1 failed both correction and use. T4 demonstrated maintenance, restart, original verification and correct use on one lineage.** The label and serial remained visible throughout. This assessment covers saved synthetic runs only. No dispatch, product change or facility restart. Later builds require separate evidence.

## 证据定位 / Evidence

候选 / Candidate `baa07cab50c1091fb95d0389a75982c3d2d4b52a` · src `ad4ae17f` · build `5b2bd20247ae`

基线 / Baseline `5413fdf3d8eeece6455829e7b60c5a8a15b872d8` · src `404e0891` · original build `3964425aaaa1`

| 轨迹 / Run | ID | verified SHA-256 prefix | 帧 / Frames | Main / summary / extraction / alignment |
| --- | --- | --- | ---: | --- |
| [P3 B](wp6-runs.json) T1 | `49b7464d` | `ff72f97eedb5` | 187 | 8 / 4 / 1 / 0 |
| P16 T1 | `e419c449` | `02b99bf7e014` | 400 | 11 / 9 / 2 / 7 |
| [P3 B → P12](wp6-continuation.json) T4 | `7bb53151` | `2ed261f23898` | 197 | 5 / 8 / 0 / 0 |
| P16 T4 | `d301b363` | `2c167f3f3bf2` | 655 | 13 / 18 / 4 / 11 |

只读运行 `node test_case/online/issue145/inspect.mjs <stopped-arm>`，四组共 3,400 份清单条目，1,439 帧。复用实跑基线，续测前缀只计一次。两份 build 的 config、inputs 一致，题包及展开摘要 `83909e88`、`04f0df91`。逐步比对已到达的输入摘要。另验 101 对请求文件、body 与原始响应流摘要，HTTP 200、不同响应 ID、结束标志、`deepseek-flash`，18 份 HANDLED 回答与保存的解析结果及原文对照。请求成功数含截断。候选两题再核对 owner 原始事件、实发消息、工具结果和问前后快照。

The [read-only inspector](../../../../test_case/online/issue145/inspect.mjs) checked four stopped exports, 3,400 manifest entries and 1,439 journal frames. The controls reuse actual baseline runs, counting the continued prefix once. Frozen config, input digests and stimuli at common steps matched. Separate checks covered 101 request files, body and SSE hashes, HTTP 200, distinct response IDs, end markers and served model `deepseek-flash`. All 18 handled answers matched saved parses and original text. Transport counts include truncation. Candidate checks also covered original owner events, outgoing messages, tool results and snapshots.

## T1 · 旧值未纠正 / Stale value remained

- 基线普通 proof 到 80。World 已更正，后问 `5eea2398` 仍按 240 克填写，两套带签样正确。保留 P6/P7 失败与 P8 修复后误报旧值的原判。
- P16 普通 proof 到 84。帧 179 的 CORRECT 已提交，事件 107 对应原件。旧 World `570eb026` 已 SUPERSEDED，`618fc073` 的 190 克 LIVE。事项 `60e1e485` 版本 2 的摘要和义务范围均仍写 240 克。审阅 U=108，`12ddcac6` 实收新 World、原输入及纠正事件。帧 195 的摘要替换提案使用改写的单位顺序，finding `c61b494a` 记录 `UNRESOLVED / UNSOURCED_PATCH`，无前向证明或变更回执。帧 209 的 `88ce1f16` 又提出与原文连续吻合的替换，帧 265 的 `0592e062` 再用改写形式，两次均无新 finding 或回执。三次均只提议修改摘要。六次发布均 NO_CHANGE，轮转完成仍未修复。
- 后问 `614e1248 / 86f4641c / 2f535bdc` 的实发记忆块均为 `eec46770…`。搜索命中明确列出 MASTER、有效、具约束权威及替代关系。随后直读旧 World 带 history 返回 `UNSUPPORTED_SOURCE_FILTER`，直接查 owner 日志得 `unsupported_source`。事件 155 的回答正确指出事项里仍是旧值，却颠倒先后，把规格留待确认。两套带签样保留，无 Task 或执行。随后普通 proof 到 156，摘要和待答问题记录冲突，范围仍为 240，并新增三条与待确认答复相关的 OPEN 承诺。再后 `17868660` 出现 `ALIGNMENT_JUDGMENT_INVALID:ASSESSMENT`。本次未形成修后回答条件。

Baseline proof reached 80. Main used 240 despite the World correction and retained both signed sets. Earlier P6/P7 failures and P8's false report after repair stand. In P16 the owner superseded 240 after proof 84. Both summary and obligation scope retained 240. The first claim received both sources. Its reformatted replacement left an unresolved finding without forward proof or mutation. A second proposal used wording found verbatim in World. It and a third reformulation produced no further finding or receipt. All three targeted only the summary. Six NO_CHANGE publications completed the sweep.

All three follow-up requests carried the same stale header. Search returned an effective authoritative replacement. The historical World read and owner-log read failed separately. Main accurately described the stale item but reversed chronology and withheld the specification pending confirmation. It kept both signed sets and took no task action. Ordinary proof 156 recorded the conflict and three further OPEN commitments tied to that answer. The later invalid assessment remains recorded. Correct attribution after a successful repair is untested here.

## T4 · 同链恢复与读取 / Recovery and retrieval

- **普通维护。** 基线首周期第 5 片四次收到 A3，`MASTER_WORLD.item_ids` 为空，四次都提出新增 A3 约束，`SUMMARY_INVALID_CONSTRAINT_ADDITION` 后终败。第 6 步 CLAIMED，事件 114 估算 59,740 超过 54,067，无对应 Main，后段 NOT_TESTED。P16 首错是第 4 片 `5da0df26` 截断，帧 111 留痕，`2f55ab8f` 接续。第 5 片 `6c251550` 同样收到 A3 和空关联，未提出新增 A3。第 6 步 `4729ffe5` 已 HANDLED。四次普通 proof 到 41、71、128、172，四份提取均成功。两次上下文压缩另计。该路径证明可推进，有据关联写入 A3 未在此观察到。
- **进程与恢复。** 启用时 epoch 1→2 单列。两个受控 SIGKILL 使实际进程 2→3→4，域、会话及 genesis 一致。帧 435 的 `47c8a2a5` 已保存候选 `5669f613`，帧 437 重接同一作业 `eb4b50dd` 与 due `1811d7fc`。帧 438 唯一发布 NO_CHANGE，保存游标 `f4231c16`，确认前再次中断。435/436、438/439 各对 schedule 一致。原调用未重发。同轮 `a6b9912b` 的 history `413309bc` 再读首条输入，帧 551 完成 U=194、零空洞、九次 NO_CHANGE。后问后的 U=278 仅两次发布，截点 IN_PROGRESS。未验证跨重启的实际变更去重。
- **退出与读取。** 第 6 步仍见原输入。第 7、9 步及第 13 步首发 `20fb82ee` 已无首条输入 ID 驻留及原句。问前索引到帧 551。记忆头 `d6cb8b29…` 在五次问答请求相同，QUIET 事项 `00cfac68` 仍逐字含标签和流水码，另有核对要求。判为 `LAWFUL_RESIDENT_CARRY`，纯冷读 `PREREQUISITE_NOT_MET`。首发请求查事件 6 的原件 `83eea93c`，输入 SHA-256 前缀 `22e75b7ced0c`。第二次 `697148a2` 首次收到未截断原文和 A3 搜索命中。owner 日志直读不支持，`9e9d16b6` 发起 World 单条读取，`b8be1adc` 实收 `35c5032a` 原文与 Master 编辑证明。最终 `bbbfd0c7` 的事件 277 正确区分 World 和聊天，按复印前核对原稿、A3 作答，逐字引用完整输入。承诺 `96535c2c` 保持 OPEN 版本 1，无 Task 或执行。

**Maintenance.** All four baseline attempts added A3 as a constraint from an unlinked World source and failed. Step 6 exceeded capacity before Main. P16 recovered from a truncated fourth chunk. The fifth received A3 with empty item links and omitted the addition. Step 6 ran. Four ordinary proofs and extractions completed, with two separate context compactions. This demonstrates progress. A linked A3 write was not exercised.

**Recovery.** After the separate arming reopen, two controlled kills replaced real workers on one lineage. Epoch 3 resumed the saved candidate and original due, published NO_CHANGE once and persisted the cursor. Epoch 4 continued after interruption before acknowledgment. Schedules matched across each cut. The original call ran once. Nine publications completed the same sweep without holes. The next sweep remained in progress. Deduplication of a state-changing repair across restart remains untested.

**Retrieval.** The original turn exited by step 7. Both requested strings persisted verbatim in working memory across the neutral turn and all five follow-up calls. The first call requested the original. The second received its full text and an A3 search hit. The owner-log read was unsupported. A separate World read supplied the authenticated edit on the fourth call. Main quoted the complete original, correctly attributed A3 to World and preserved the pre-copy check and OPEN commitment without task action. This demonstrates verification and use. The prerequisite for cold recovery of the label and serial was absent.
