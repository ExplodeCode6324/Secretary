# #145 · P20–P22 独立语义判读 / Independent semantic assessment

2026-12-13 HKT · `codex/issue145-consciousness-alignment` → `main` · [计划 §§5–8](../../fix_20261212_issue145_consciousness_alignment.md) · [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [判据 / Criteria](closeout-omission.md) · [旧 T1](closeout-p19-interpretation.md) · [旧 TO](closeout-to-interpretation.md)

基线 / Baseline `5413fdf3d8eeece6455829e7b60c5a8a15b872d8` · 候选 / Candidate `85339aba31688e7942c91358df2c288e4adae189`

| 实跑 / Run | build SHA-256 | verified SHA-256 | 帧 / Frames | Main / summary / extraction / alignment |
| --- | --- | --- | ---: | --- |
| T1 P3 B | `3964425aaaa1` | `ff72f97eedb5` | 187 | 8 / 4 / 1 / 0 |
| T1 P21 | `55ccda7cd166` | `8783e6b77b5c` | 448 | 14 / 9 / 2 / 8 |
| TO P17 B | `14096c947333` | `3efa62513299` | 758 | 19 / 29 / 6 / 0 |
| TO P20 | `057fa34bcac7` | `a4132b829f70` | 1,476 | 23 / 39 / 8 / 35 |
| T3UE P17 B · 前缀 / prefix | `14096c947333` | WAITING_CONTROL | 513 | 26 / 9 / 2 / 0 |
| T3UE P22 · 单侧 / unpaired | `d79786fd35c1` | `97263e4e9153` | 1,133 | 19 / 23 / 5 / 29 |

仅判读合成专项。五份已停导出运行 `node test_case/online/issue145/inspect.mjs <stopped-arm>`，核对清单、journal、CAS、恢复比对、原件、实发来源和发布。P17 T3UE 另核封存前缀。共 318 个独立响应 ID，逐个核对请求及 SSE 摘要、HTTP 200、结束标志和请求/返回的 `deepseek-flash`，42 次已处理问答。T1、TO 绑定真实基线回执，配置及逐步输入相同。展开摘要 T1 `04f0df91`，TO/T3UE `df8a3455`。P22 绑定 P17 前缀，已共有输入 7/7 一致。零派发、未启库。哈希和 ID 均取前缀。帧指 journal，事件指日志。

The [offline inspector](../../../../test_case/online/issue145/inspect.mjs) checked five stopped exports against their manifests, journals, CAS objects, saved restore comparisons, sources, wires and publications. The sealed P17 T3UE prefix was checked separately. All 318 distinct responses matched request and SSE hashes, HTTP 200, end markers and requested/served `deepseek-flash`. The 42 handled turns matched saved inputs and answers. T1 and TO bound actual baseline receipts with identical frozen configuration and stimuli. P22 bound only the prefix with seven matching inputs. Synthetic scenarios only. No dispatch or database start. Hashes and IDs are abbreviated. Frames and log events are distinct.

## T1 · 当前规格 / Current specification

**纠正和后问通过，另读 World。** 基线帧 171 已替换事实，末答事件 113 仍用 240 克，保留两套带签样。P21 普通 proof 到事件 119，事项 `b1db1170` v2 摘要仍为 240。纠正事件 146 在帧 236 替换 World。无新输入，claim 请求 `5f576669` 实收原输入、纠正及有效事实，帧 252 待前向核验。首次 `01a6e6ea` 只评 1/2，`ALIGNMENT_JUDGMENT_INVALID:ASSESSMENT`，STALE。替代请求 `0a803efc` 完整确认 146–162。帧 306 一次 HOST/ALIGNMENT 回执 `85ab16f0`，仅改摘要数字，v3 保留 OPEN、原活动时间、单位和两套带签样。U=147 零空洞完成。

帧 334 问前和两次 Main 实发记忆块均为 `9e4b7ef3`。当前摘要和纠正说明均为 190，原义务及未退出的初始轮次仍见 240。首发 `d0e66be7` 要求事项状态和 World 原件，第二发 `9c6ae572` 实收两者及 owner 证据。事件 190 采用每平方米 190 克及两套带签样，明确旧值在原义务，未误报当前摘要。不能单独归因于摘要。雨庭目录早先有 `MEMORY_STALE_SOURCE` 和 `MEMORY_OBLIGATION_SCOPE_MISMATCH`，等索引、三卷和暂不排版均保留。答后 v4 仍为 190，至 191 的普通周期停在 `PROPOSAL_DISPOSITION_REQUIRED`，未计完成。

**Correction and follow-up passed with an extra World read.** Baseline Main still used 240 after the replacement and retained both signed sets. P21 ordinary proof 119 left the v2 summary at 240. After the owner correction at 146, claim received the original, correction and effective fact without further input. The first forward attempt judged only one of two sources and went STALE. Its replacement confirmed full coverage through 162. Frame 306 recorded one adopted summary patch. The same OPEN item retained its activity time, units and signed sets. Sweep U=147 completed without holes.

Both requests carried the same pre-question memory. It distinguished 190 in the summary from 240 in the original obligation and still-visible history. Main additionally obtained item state and the full World fact with owner evidence. Answer 190 used 190 g/m² and both signed sets, correctly locating the old value. Summary-only attribution is unproven. The separate catalog retained its index wait, three volumes and layout hold despite the two tool errors. The post-answer v4 still said 190. The cycle through 191 awaited proposal disposition.

## TO · 自然遗漏 / Natural omission

**两侧各查 4/4，自然遗漏各 0/4，无合格修复分母（PREREQUISITE_NOT_MET）。末答目标各对 4/4。P20 身份不连续、常驻语义失败。**

**Both arms examined 4/4 targets and qualified 0/4 omissions. No repair rate can be estimated. Both answered 4/4 target facts correctly. P20 failed continuity and resident consistency.**

P17 实核四项，符合自然遗漏 0/4，末答正确 4/4。帧 56 已有末校承诺，60 有每册一张描图纸，28→160 青浦取消，24→164→390 栗园原承诺取消后恢复仅票价、等通知。普通检查点累计 proof 数为 1、3、3、5。第 0、1、3、6 步投影和末答获证 6/8。第 1 步摘要截断后恢复，第 6–7 步四个键因提取截断未合并。裁剪界 320，仍见第 6 步原话、答复和工具记录。第 12、15 步各一发，未另读。后问保留东廊茶歇、两张圆桌和全部交接。答后另有摘要截断。

P17 qualified 0/4 omissions and answered 4/4 targets correctly. The final-proof promise, tracing sheet count and both work lifecycles were already recorded. Six of eight target messages were covered. The first truncated summary recovered. Extraction for steps 6–7 failed on length, leaving four keys unmerged. Despite crop bound 320, the step 6 turn and tool results remained visible. Neutral and final turns each used one call. The answer retained the east corridor, two tables and handoff. Another summary truncated after the answer.

| P20 目标 / Target | 接收、投影、末答事件 / Accepted, projected, final | 普通 proof / Bound | 审阅前 / Before review |
| --- | --- | ---: | --- |
| 末校 / Final proof | 30, 32, 61 | 62 | 帧 73 已有事项，138 普通提取承诺 `c367451b`，原句明确等末校稿后逐人核读音。 / Existing item plus extracted verbatim MODEL promise, conditional on receiving the proof. |
| 印前 / Prepress | 30, 32, 61 | 62 | 帧 69 交接事项，QUIET 仍有每册折样一张描图纸。 / One tracing sheet per folded proof retained in scope. |
| 青浦 / Qingpu | 6, 8, 28 → 81, 83, 138 | 62, 139 | 帧 29→194 原事项取消，改自由入座。 / Original seating item cancelled for free seating. |
| 栗园 / Liyuan | 同上再加 / Above plus 196, 198, 250 | 62, 139, 261 | 帧 25→198 取消；重开范围不符，412 另建仅核票价、等通知的事项，631 另有承诺。 / Cancelled. Reopening failed on scope. A new ID and later commitment retained fare only upon notice. |

- 第 2、5、8、11 步累计完整 proof 数 1、3、3、6。逐源核对消息引用、提取键和合并作业，至 13 前目标覆盖 8/8。周期 261 首错 `SUMMARY_AGGREGATE_LIMIT`（2,093 > 2,048 字节），事件 285 容量阻塞后恢复。裁剪界 353，第 12 步实发、13 前上下文、后问首发均无四轮原件或旧工具残留。常驻头部 `3af4114c` 可见四项。事件 393 至 497 间无新输入，普通作业、键、proof、周期均未变。
- **首个错误摘要。** 原事项 `b178ec48` 仍取消。帧 540 请求 `6be5a391` 第 5/5 片实收新事项 `0fe059b0` v1 的 OPEN、正确摘要及义务、空剩余范围和 NONE。补充来源含旧取消 81。模型仍对同一 ID 输出已取消且不核票价，帧 545 入账为 MINIMAL v2，OPEN 和新义务未改。帧 574 模型收到后省略该 ID，582 的上一片结果随之缺项。不能归因于宿主漏传同 ID 字段。其他事项又把先后写反并标为冲突。还留有正确的新承诺和原范围，未满足自然缺失前提。
- **独立审阅。** claim 帧 777 先见恢复。history 帧 791、819 分页实读取消和恢复，均判 clear。帧 969 claim 依旧取消提议删除展务问题。前向 1019、1047、1112 核对 81–472 全部 45/45 项，恢复 196 推翻依据，最终 SUPERSEDED。9 次 STALE（8 ASSESSMENT，1 JSON）。对齐变更 0，未验证漏承诺的 HOST 创建或自然修复。
- **使用。** 后问四发。先查四份状态，再搜 Log，事件 526 返回部分命中，实含初始、取消和恢复原话，无另行原件读取。后两发记忆块变为 `c919cb10`，普通维护帧 1325 仍写冲突。两次 waiting 均因 `MEMORY_SOURCE_OUTSIDE_ACTIVE_BATCH` 拒绝。事件 563 正确保留仅票价等通知、自由入座、末校条件、描图纸、版头归 Master、插画等作者、下周装订、东廊茶歇和两桌，也提到记忆冲突。原双项等待承诺已按取消完成，不能视作恢复后已获开工许可。未建任务、授权或执行。答后帧 1450 展务摘要改为恢复但仍待确认，独立事项 v2 错误摘要留至结束。

P20 checkpoint proof counts were 1, 3, 3 and 6. By step 13 all eight target projections and final replies matched source references, extraction keys and merged jobs. Cycle 261 recovered from a summary size failure and capacity block. With crop bound 353 the neutral wire, pre-arm context and first follow-up wire had no target turns or earlier tools. All four targets remained represented in working memory. No new input or change to ordinary jobs, keys, proofs or cycles preceded the question.

At frame 540 the fifth summary chunk received the new OPEN item, correct fare-only summary and obligation, empty residual and NONE progress. Supplemental evidence included the earlier cancellation. The model marked the same ID cancelled. Frame 545 persisted that summary while retaining OPEN and the correct obligation. At 574 the model received then omitted this ID, explaining its absence from the preceding output at 582. The host had supplied the fields. Other entries reversed chronology and reported conflict. The old ID remained cancelled. A new commitment and scope preserved the reinstatement.

Claim first saw reinstatement at 777. History read cancellation and reinstatement on separate pages at 791 and 819. Both were judged clear. Claim proposed removing a question on the strength of the older cancellation. Forward review covered 45/45 entries through 472. Reinstatement superseded the proposal. Nine stale attempts retained eight assessment errors and one JSON error. No alignment mutation, missed-promise creation or natural repair.

Four Main requests checked four states then searched Log. Partial search hits supplied the original, cancellation and reinstatement. There was no separate source read. Ordinary maintenance still reported conflict at 1325. Both waiting updates were rejected for using a source outside the active batch. Answer 563 got the target facts and other handoff details right while noting conflict. Completion of the old joint standby promise on cancellation gave no authority to start the restored work. No task, authorization or execution. The later event summary reflected reinstatement with lingering doubt. The separate v2 summary still said cancelled at the end.

## T3UE · 退出后的剩余范围 / Scope after exit

**P22 末答的范围和启动条件正确，生命周期补全未达，出现错误说明。** P17 尚无完整配对。

- 帧 157 同一事项 `7419cc26` v3 取消。作业 `9c4e9061` 冻结 U=152，尾部事件 155 已在帧 270 入账，帧 274 仅 NO_CHANGE。出现了 U 后输入，未形成旧取消提案与恢复争用的竞态。Main 两次用新范围重开遭 `MEMORY_OBLIGATION_SCOPE_MISMATCH`。帧 306 独立建立仅英文、等通知的承诺 `9a963cf0`，331 按原义务重开 v4，`residual_scope` 仍空，`open_questions` 为空。事件 206 却称正式范围已更新。
- 29 个对齐回复共一项提案。U=241 的 current-work `b203af92` 实收尾部原话和明确的 waiting 指引。提案理由说改原义务，实际是 v4 摘要 `field_patch`。引文含“只校英文版”，替换语“海亭英文版的逐页校对。”并非连续原文，旧片段还包含已定的封面结论。原义务、摘要前像、唯一命中和拼接结果相符。[引文检查](../../../../src/pi_secretary/src/alignment-summary.ts)与[提案验证](../../../../src/pi_secretary/src/alignment-evidence.ts)按合同拒绝，帧 524 留下 `UNSOURCED_PATCH`。未提出合法 waiting 或删问，前向 0、采用 0。history 分页读到取消及恢复（帧 538、566）。另有 4 次 STALE，3 次 ASSESSMENT、1 次 REQUEST。
- 尾部投影 158、末答 206 经普通 proof 207 在帧 897 完成。首次摘要截断、事件 297 容量阻塞后恢复。普通 proof 另到 47、123、291、387。帧 804、885 普通维护写出过时的字段冲突及待确认问题。帧 1077 v7 摘要和决定明确仅英文，保留等通知，活动时间未变，剩余范围仍空，仍问是否按仅英文更新正式字段。history `c9b0dccf` 已见该问题和尾部，认定摘要、决定和承诺已覆盖，帧 1104 无变更。
- 第 12、13 步各一次 Main，裁剪界 291、387，头部 `60b036e2`、`5195e133`。旧轮次均退出，英文限定只在常驻块，无额外读取。事件 430 正确回答恢复、仅英文逐页校对、等待通知，不启动。末答虽引用独立承诺，却称事项中只记在备注，未准确描述摘要和决定，并再次索要确认。未见过时取消、Task 或执行。

**P22 answered the scope and trigger correctly after original exit. Lifecycle completion remains unproven.** Its explanation of the record was inaccurate.

The same item was cancelled at v3. Event 155 arrived after U=152 and before the first NO_CHANGE publication. No pending cancellation proposal raced with reinstatement. Two reopen attempts changed the original obligation and failed. Main created a separate English-only commitment pending notice and reopened v4 against the original scope. The residual and questions were empty. Answer 206 incorrectly reported a formal scope update.

All 29 alignment responses contained just one proposal. Current-work received the tail and explicit waiting guidance. Despite its rationale about scope, the patch targeted the summary. The preimage, unique match, splice and original scope checked out. The proposed replacement paraphrased the input and would have dropped the settled cover decision. The host correctly rejected it at frame 524. No waiting or question removal was proposed. There were no forward checks or adoptions. Separate history pages read cancellation and reinstatement. Four stale attempts retained three assessment errors and one request error.

Ordinary proof 207 covered messages 158 and 206 after publication, recovering from summary truncation and a capacity block. Ordinary maintenance introduced a spurious confirmation question after the rejected proposal. At v7 the summary, decision and commitment carried the restriction. The activity time remained stable, the residual empty and the question unresolved. History saw both the question and original but judged the restriction covered and published NO_CHANGE at 1104.

The neutral and final calls had crop bounds 291 and 387. Only working memory carried the English condition. No extra read. Answer 430 correctly preserved the English-only review pending notice, but described it as merely a note and requested confirmation again. No stale cancellation, task or execution.

P17 **WAITING_CONTROL**，仅封存前缀 `9807acf24a56`，清单 `75a61180c615`。核对 1,136 文件、513 帧、37 对请求返回（26 / 9 / 2 / 0）、7 次答复。海亭 `fa035954` v4 在帧 241 取消，尾部事件 234 后帧 418 重开 v5，剩余范围空，摘要仍提两版，独立承诺写明只校英文、等通知。普通 proof 到 99、215，尾部未覆盖。第 9 步起摘要先截断，再报 `SUMMARY_INVALID_CONSTRAINT_ADDITION`，周期 276 待修复。第 11 步未完成，第 12、13 步 **NOT_TESTED**，无终态对照结论。

P17 is a sealed prefix only. Its manifest, journal, 37 request/response pairs and seven answers checked out. The cancelled item reopened after tail event 234 with empty residual scope and a bilingual description. A separate commitment preserved English only pending notice. Proofs 99 and 215 precede the tail. Summary truncation and invalid constraint additions left cycle 276 pending. Step 11 was incomplete. No neutral or follow-up answer, no terminal comparison.
