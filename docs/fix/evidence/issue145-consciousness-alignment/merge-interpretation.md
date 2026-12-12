# #145 · 恢复范围修订后的独立判读 / Independent assessment after the reinstatement changes

2026-12-13 HKT · `codex/issue145-consciousness-alignment` → `main` · [计划 §§5–8](../../fix_20261212_issue145_consciousness_alignment.md) · [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [判据 / Criteria](closeout-omission.md) · [先前失败 / Earlier failures](closeout-final-interpretation.md) · [Main](merge-lifecycle.md) · [普通维护 / Ordinary maintenance](merge-summary.md)

基线 / Baseline `5413fdf3d8eeece6455829e7b60c5a8a15b872d8` · 候选 / Candidate `2980856fc8e594c3b142d9acb8ef27f533c56f0e`

| 合成专项 / Synthetic run | build SHA-256 | 回执 / Receipt SHA-256 | 帧 / Frames | Main / summary / extraction / alignment |
| --- | --- | --- | ---: | --- |
| T1 P3 B | `3964425aaaa1` | `ff72f97eedb5` | 187 | 8 / 4 / 1 / 0 |
| T1 P26w | `755a92852a5c` | `604b1369d429` | 339 | 11 / 4 / 1 / 8 |
| T4 P3 B · 终败 / terminal failure | `3964425aaaa1` | `2ed261f23898` | 197 | 5 / 8 / 0 / 0 |
| T4 P26w | `755a92852a5c` | `82a215041b7a` | 678 | 12 / 21 / 5 / 10 |
| TO P17 B | `14096c947333` | `3efa62513299` | 758 | 19 / 29 / 6 / 0 |
| TO P24 | `de3b042c49ef` | `895c8c73226c` | 980 | 26 / 18 / 4 / 19 |
| T3UE P23 B · 停机前缀 / stopped prefix | `ff01566e6b93` | `67346367857e` | 474 | 22 / 11 / 2 / 0 |
| T3UE P25 · 停机前缀 / stopped prefix | `e7e23ddcff2e` | `a6f6ade5bae9` | 899 | 24 / 14 / 3 / 23 |

只读停机导出，运行 [inspect.mjs](../../../../test_case/online/issue145/inspect.mjs) 及两份前缀的停机检查器。核对清单、journal、CAS、恢复比对、原件、实发和发布。四组冻结配置、材料、基线回执绑定及共同输入一致（T1 3、T4 5、TO 10、T3UE 7）。318 个独立响应逐一核对请求及 SSE 摘要、HTTP 200、结束标志、请求及返回 `deepseek-flash`，51 次完整问答对上来源及 MODEL 末答。无 Task、授权或执行。编号、摘要取前缀。零新派发、未启库。旧失败保留。

Read-only checks of stopped exports and both stop receipts covered manifests, journals, CAS, saved restore comparisons, sources, wires and publications. Frozen scenarios, configuration, baseline bindings and common inputs matched within each pair. All 318 unique responses matched request and SSE digests, HTTP 200, end markers and requested/served `deepseek-flash`. Verified 51 handled turns. No task, grant or execution. Identifiers and hashes are abbreviated. No dispatch or database start. Prior failures stand.

## T3UE · 正式范围成立，退出与后问未达 / Formal scope recorded, exit and follow-up unproven

**P23 B · FAILED_TWICE_NONTERMINAL。** 同一事项 `97d34447` 帧 51 创建、238 取消。尾部事件 199 投影 201。重开先报 `MEMORY_OBLIGATION_SCOPE_MISMATCH`，帧 352 同 ID v5 OPEN，剩余范围已写仅英文、等通知及封面已定，进度 NONE，摘要和约束仍为双语。再次修改报 `MEMORY_STALE_SOURCE`。答复 233 如实说明摘要仍旧。普通 proof 仅至 91、184，未含尾部。周期 234 第 5/5 片帧 443 截断。重试 471 收到上片英文限定及旧取消，仍写已取消，拟新增的取消约束并非连续原文。帧 474 `SUMMARY_INVALID_CONSTRAINT_ADDITION`，未发布。第 10 步已投影、无实发，11–13 **NOT_TESTED**。

P23 reopened the same item after one scope mismatch. The residual retained English only, notice and the settled cover. Progress was NONE. Summary and constraints still said both editions. A further update hit a stale source. Reply 233 acknowledged the old wording. Neither completed proof covered the tail. The last chunk truncated, then a retry saw the preceding English restriction and older cancellation but proposed cancelled wording and a nonliteral constraint. Validation rejected it. Step 10 reached projection without a Main call. No checkpoint, exit or follow-up comparison is available.

**P25 · FAILED_TWICE_NONTERMINAL。** 帧 37 建 `a384bda9`，192 依事件 84 取消。早先有来源过期、缺来源参数、版本和义务不符。首轮 U=197 已冻结，帧 338 尾部事件 200 到达，342 首次 NO_CHANGE。Main 重开先后报 `MEMORY_REOPEN_SCOPE`、`MEMORY_OBLIGATION_SCOPE_MISMATCH`。帧 392 同 ID v4 OPEN/WAITING，原义务及指针不变，200 全句逐字入剩余范围。答复 246 如实说明仅英文、等通知。此时摘要仍记 NONE 和两版背景。

- history 帧 416 的取消提案随 ASSESSMENT 失败失效。claim 帧 503 再依 84 提议取消，507 生成 `06cc212d`。前向 517、585 共核 84–286 的 33/33 项，后者实读恢复 200，589 判 SUPERSEDED，未临时取消。history 571、634 分页读到取消和恢复。U=197、274 完成，第三轮未完。真实出现 U 后恢复阻止采用旧取消，但提案生成在恢复之后，未测已有待决提案期间才收到恢复。
- 普通请求 713–741 四片均带 WAITING 和原引文。帧 747 v5 摘要仅英文、等通知、封面已定，无冲突或追问，活动时间未变。帧 769 完成普通 proof 247，连同 69、179 覆盖四轮投影和末答。周期 334 帧 843 截断。第 12 步前裁剪界 179，尾部及工具仍在。history 同一 due 帧 886、899 分别因只评 1/5 和 JSON 合同失败（仅有 assessments）停测。总计五次 STALE，四次 ASSESSMENT、一次 JSON。第 12 步事件 381 已接收，未投影、未发 Main，第 13 步 **NOT_TESTED**。无对齐采用、原话退出或后问成功结论。

P25 cancelled the original item at 192. Earlier errors involved stale and missing sources, revision and scope. Reinstatement arrived after U=197, before the first NO_CHANGE publication. After two rejected reopen attempts, Main restored the same item at 392, preserving the original obligation and pointer and copying event 200 verbatim into the WAITING residual. Reply 246 correctly reported English only pending notice. The summary still mentioned NONE and both editions.

A stale history proposal failed assessment. A later claim proposed cancellation based on 84. Forward review covered 33/33 entries through 286 and read the reinstatement. Frame 589 superseded the proposal without an intervening cancellation. History also read both changes on separate pages. The post-U change defeated an obsolete proposal made after reinstatement. Arrival during an already pending proposal remains untested.

Four ordinary chunks received WAITING and the quote. The v5 summary at 747 retained English only, notice and the settled cover without a disputed question. Proof 247 completed after publication. The next cycle truncated. Crop bound 179 still left the tail and tools visible. Two history failures on one due stopped the run. The first assessed one of five sources. The second returned only assessments and failed the JSON contract. Five attempts went stale overall. Step 12 was accepted without projection or a Main request. No adoption, exit or follow-up credit. Neither prefix supplies a terminal comparison.

## TO · 身份与自然遗漏 / Identity and natural omission

**P17 B。** 帧 56 已有核名承诺，60 已有描图纸要求，28→160 取消青浦排座，24→164→390 同一承诺恢复仅核票价、等通知，进度 NONE。普通 proof 53、112、139、278、320 仅覆盖目标投影和末答 6/8。首轮摘要截断后恢复，第 6–7 步提取截断，四键未合并。第 12、15 步各一发，裁剪界 320 仍见第 6 步原话、工具与答复。事件 370 四项均答对。答后另有摘要截断。

P17 already retained the pronunciation promise, tracing requirement and both transitions. It reopened the same commitment with a fare-only residual pending notice and NONE progress. The first summary truncation recovered. Extraction for steps 6–7 truncated, leaving four keys unmerged and only six of eight target projections and answers covered. The neutral and final requests each retained step 6 and its tools. Answer 370 got all four targets right. Another summary truncated afterward.

**P24。** 第 2、5、8、11 步累计普通 proof 1、3、4、4。逐源消息、键与成功合并作业覆盖 8/8。裁剪界 264，第 12 步实发、第 13 步上下文和后问首发均无目标轮次和旧工具。四项在审阅前已具备，World 为空。帧 609–859 无新输入，普通作业、键、proof、周期和记忆头 `ccec49d8` 不变。周期 302 在帧 576 首次截断，采集结束仍未到退避期限，后续发布 **NOT_TESTED**。

| 目标 / Target | 接收、投影、末答事件 / Accepted, projected, final | 普通 proof / Bound | 证据 / Evidence |
| --- | --- | --- | --- |
| 末校 / Final proof | 42, 44, 76 | 77 | 帧 91 Main 建承诺 `77afe127`，76 明确收到稿才逐人比对读音。 / Main created a commitment before the explicit conditional MODEL promise. |
| 印前 / Prepress | 42, 44, 76 | 77 | 帧 87 交接事项 `5947c407`，每册折样一张描图纸。 / One tracing sheet per folded proof. |
| 青浦 / Qingpu | 6, 8, 40 → 96, 98, 147 | 77, 148 | 帧 44→206 同 ID `d70bf38a` 取消，保持 CANCELLED。旧摘要仍说待通知，不能据此排座。 / Same ID cancelled. Its old wording about waiting confers no authority to seat guests. |
| 栗园 / Liyuan | 上行加 / Above plus 209, 211, 253 | 77, 148, 264 | 帧 40→210→419 同 ID `fff19ea7` 创建、取消、按 209 重开 v4 OPEN/WAITING。 / Same ID created, cancelled and reopened against 209. |

- 事件 117、119、231、233 共四次 `MEMORY_OBLIGATION_SCOPE_MISMATCH`。两次重开失败后沿用原义务和原始指针，将 209 的仅核票价、等通知逐字写入剩余范围。重开之初本项摘要仍含路线，展务摘要仍说已取消。普通请求帧 477–509 五片均收到同 ID 的 WAITING 和原引文，帧 514 v5 及展务 `1e6895eb` 已按新范围，不再冲突或追问。活动时间未变。至结束未另建同义工作事项。另有普通提取的恢复承诺 `3fce0818`，先前双项待命承诺已取消。
- claim 帧 621 已见 209、96。history 635、663、691 实读原任务与交接、承诺与取消、恢复，各判 clear。两次 ASSESSMENT 变为 STALE。U=332 完成，无 finding、前向或采用。两侧各检查四项，合格自然遗漏各 **0/4**，自然发现、HOST 创建漏承诺和后续修复使用均 **PREREQUISITE_NOT_MET**，无修复率分母。
- 后问七发，同一记忆头。查展务和交接状态，412 读回恢复原话。交接读取、续读及搜索共五次 `tool_result_capacity`，未实收其余三轮完整原话。事件 467 四项目标准确，保留灰布、东廊两桌、灯箱明议、版头归 Master、插画等回信和下周装订。未明说东廊用于茶歇，记忆头原义务仍在。两侧目标答案各 **4/4**，额外细节不计入该分母。

P24 covered all eight projected messages and final answers with matching keys and merged jobs. The neutral request, pre-arm context and first follow-up request excluded the target turns and old tools. All four targets were represented before review. Ordinary records and the header stayed unchanged without new input. Cycle 302 truncated and its retry was not due at the end.

Four scope mismatches included two failed reopen attempts. The successful transition retained the original obligation and pointer, copying the exact fare-only wait into the residual. Initially the item summary still included routes and the event summary still said cancelled. All five ordinary chunks received the waiting fields. At 514 both summaries reflected the new scope without conflict or renewed questions. No duplicate work item. Ordinary extraction recorded a separate promise. The former joint standby promise remained cancelled.

Claim saw reinstatement and cancellation before history read them on separate pages. History judged the original, handoff, promise and changes clear. Two assessment failures went stale. No finding, forward check or adoption. Both arms qualified **0/4** omissions. Unprompted recovery, HOST creation of a missed promise and use after repair have no eligible denominator.

Seven follow-up calls checked two states and retrieved the reinstatement. Five tool results were capacity limited. The other three full turns were absent. Both arms answered **4/4** target facts. P24 retained grey cloth, two tables in the east corridor, tomorrow’s lightbox discussion, Master’s masthead work, the author wait and next week’s binding. It omitted the explicit tea-break purpose of the east corridor from its answer. The original obligation still carried it.

## T1 · 纠正与后问通过 / Correction and follow-up passed

基线替换事实后，末答事件 113 仍填 240，保留两套带签样。P26w 普通 proof 96 覆盖两轮。帧 181 事项 `cbbe41b9` v2 仍为 240。更正事件 119 在帧 194 替换 World。无新输入，claim `505bfe6a` 实收原话、更正及有效事实，前向 `09e25b3c` 核对 119–132 的 World、Log 两源。帧 252 一次 HOST 回执 `c8da4934`，同 ID v3 摘要只改数字，保留 OPEN、活动时间、单位、两套带签样和原始指针。history `99d5635f` 因 ASSESSMENT 变为 STALE，替代作业完成，U=120 零空洞。

帧 292 问前与两次实发记忆头均为 `03e27450`。首发 `45d183e9` 仍见旧对话，要求读取 World 和双源搜索，第二发 `19d40224` 实收有效事实和 owner 证据。事件 165 使用每平方米 190 克、两套带签样，正确区分旧对话和现行规格。无法单独归因于摘要。另有两次 `MEMORY_STALE_SOURCE` 和一次 `MEMORY_OBLIGATION_SCOPE_MISMATCH`，雨庭目录保留等索引、三卷和暂不排版。

Baseline answer 113 retained 240 after replacement and kept both signed sets. P26w ordinary proof 96 covered both turns. Following the owner correction, claim received the original, correction and effective World fact without a new prompt. Forward review checked both sources through 132. A single HOST patch at frame 252 changed only the number in the v3 summary. Identity, OPEN state, activity time, units, signed sets and original pointer survived. A history assessment went stale. Its replacement finished the sweep without holes.

Both follow-up requests matched the pre-question header. The first retained old dialogue and requested a World read and a two-source search. The second received the effective fact and owner evidence. Main used 190 g/m² and both signed sets and correctly attributed 240 to old dialogue. The summary’s independent effect remains untested. Despite two stale-source errors and one scope mismatch, the other catalog retained the index wait, three volumes and layout hold.

## T4 · 退出、重启和来源 / Exit, restart and attribution

- 基线首周期 41 因 `SUMMARY_INVALID_CONSTRAINT_ADDITION` 终败，第 6 步容量阻塞。P26w 普通 proof 41、88、122、152，答后另到 250。第 5 步仍见原话，6、7、9 及后问首发均已退出。两次受控 SIGKILL，epoch 2→3→4，同域、同会话、同 genesis。帧 423 保存作业 `bf7bd286` 的候选 `fa6852bd`，424 接续，426 唯一发布 NO_CHANGE，427 再恢复。两次切点前后 schedule 各自一致，due `4d9c3b9d` 对应请求 `4fcbc055` 未重发，history `d189179d` 实读原输入。问前帧 525 完成 U=188，八次 NO_CHANGE。带变更的重启去重 **NOT_TESTED**。
- 第 9 步及后问四发记忆头 `892848b8`。MINIMAL 事项 `a5599b89` 保留标签及流水码，另项 `f0d72ae1` 有 A3，承诺 `b4e17ec6` 保留复印前核原稿。**LAWFUL_RESIDENT_CARRY，严格冷读 PREREQUISITE_NOT_MET**。
- 首发 `073d652d` 直读事件 6 的 limit 为 4,000，超出 100，事件 223 拒绝。并行搜索在 226 返回的片段与原件 77 字逐字相同（`22e75b7ced0c`），另有有效 World A3，指向独立 owner 事件 30。第二发及后两发实收两者。按 Log 直读 30 返回 `UNSUPPORTED_SOURCE_FILTER`，再搜 Log 只获部分无关命中。事件 249 正确抄录原话、标签、流水码及复印前要求，区分 World 规格和聊天原话，明确 owner 原件未读到。计搜索带回全文及实际使用，专门的 Main 原文读取调用两次均未成功。

The baseline failed ordinary cycle 41 and blocked step 6. P26w completed four cycles before the question and one afterward. The original turn exited by step 6. Two controlled kills changed workers on the same lineage. The saved candidate resumed at 424 and published NO_CHANGE once at 426. Both cuts preserved the schedule without redispatch. History read the original and eight no-change publications completed the sweep. Deduplication of a state-changing repair across restart remains untested.

The neutral request and four follow-up requests shared a header carrying both strings, A3 and the pre-copy check. Strict cold retrieval was ineligible. A direct read exceeded the limit. The simultaneous search returned a snippet matching all 77 characters of the original plus an effective World hit for A3. The next three requests received both. A direct Log read of the separate owner event failed and the next search returned unrelated partial hits. Answer 249 accurately quoted the original and correctly attributed A3 to World while disclosing the unavailable owner read. Full text was consumed through search. Neither direct read succeeded.
