# #145 · 恢复范围修订后的独立判读 / Independent assessment after the reinstatement changes

2026-12-13 HKT · `codex/issue145-consciousness-alignment` → `main` · [计划 §§5–8](../../fix_20261212_issue145_consciousness_alignment.md) · [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [判据 / Criteria](closeout-omission.md) · [先前失败 / Earlier failures](closeout-final-interpretation.md) · [Main](merge-lifecycle.md) · [普通维护 / Ordinary maintenance](merge-summary.md)

基线 / Baseline `5413fdf3d8eeece6455829e7b60c5a8a15b872d8` · 候选 / Candidate `2980856fc8e594c3b142d9acb8ef27f533c56f0e`

| 合成专项 / Synthetic run | build SHA-256 | 回执 / Receipt SHA-256 | 帧 / Frames | Main / summary / extraction / alignment |
| --- | --- | --- | ---: | --- |
| T1 P3 B | `3964425aaaa1` | `ff72f97eedb5` | 187 | 8 / 4 / 1 / 0 |
| T1 P26w | `755a92852a5c` | `604b1369d429` | 339 | 11 / 4 / 1 / 8 |
| T4 P3 → P12 B · 终败 / terminal failure | `3964425aaaa1` | `2ed261f23898` | 197 | 5 / 8 / 0 / 0 |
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

## P27–P29w · 修后独立复测 / Independent retest

候选 / Candidate `9de57e98669a16aa3db92d3564b0a430a176cf07` · [省略发布 / Omission](merge-omission.md) · [多源判读 / Multi-source judgments](merge-assessment.md)

| 轨迹 / Run | build SHA-256 | 回执 / Receipt SHA-256 | 帧 / Frames | Main / summary / extraction / alignment |
| --- | --- | --- | ---: | --- |
| T3UE P27 | `1414fe3df5fe` | `a1f80c0b8426` | 1,144 | 24 / 25 / 5 / 27 |
| TO P28 · 停机前缀 / stopped prefix | `1be2e0c7cb9e` | `5bf1aadc4c3d` | 1,168 | 24 / 34 / 6 / 22 |
| T1 P29w | `69b29fa44ae4` | `a992dfa0de79` | 305 | 9 / 3 / 1 / 8 |
| T4 P29w | `69b29fa44ae4` | `9ea049eca209` | 925 | 18 / 30 / 6 / 13 |

沿用首表四份基线，T4 为 P3 构建、P12 终败回执。按首轮方法只读复核，配置、材料、基线回执及共同输入逐一吻合（依表序 7、9、3、5）。新增 255 个独立响应、29 次完整问答，含复核基线共 370、52。实际请求和返回均为 `deepseek-flash`。50/50 次多源非前向请求实发完整键表，返回覆盖全部键和提案数组。70 次对齐回复中六次 STALE 均来自前向，详见下文。四臂均无 Task 或业务执行，T4 的 World 记忆写入单列。未以先前结果补本轮缺口。

The same read-only checks covered the four original baselines, including T4’s P3 build and P12 failure receipt. Configuration, scenarios, baseline bindings and all common inputs matched. The new arms added 255 unique responses and 29 handled turns. Totals with the four controls were 370 and 52. All requested and served deepseek-flash. All 50 multi-source discovery requests listed the visible keys and received complete key coverage and a proposals array. The six stale responses among 70 alignment calls were all forward checks. No task or operational work was dispatched. T4 did write World memory. Earlier answers are not substitutes for missing results here.

### P27 T3UE · 退出后按正式范围作答，另有未获授权的承诺 / Correct scope after exit, unsupported promise

- `6742fc15` 帧 40 创建，102 等待，203 按事件 101 取消。U=198 首次 claim 333 已见取消，帧 334 接收恢复 201，338 发布 NO_CHANGE，未出现待发布取消与恢复竞争。先前两次来源过期、一次范围不符。重开报范围不符和 `MEMORY_REOPEN_SCOPE`。帧 355 另建承诺 `c4a9a600`，395 在原事项 v5 OPEN/WAITING 逐字保留 201，原义务与原始指针不变。答复 251 称恢复进行中并明确等待、未启动。
- history 实读取消和恢复（557、611）。旧取消引出的约束改写 449 报 `UNSOURCED_PATCH`，491 转为未解决冲突。另有 533 缺目标、615 引文重叠。唯一前向核验针对重复 waiting，571 只评 1/2，STALE，583 补齐 2/2，核到 291，587 报 `MEMORY_STALE_SOURCE`。四个 finding 均 UNRESOLVED，零采用。P25 的旧取消前向结果不能移用。
- 普通 705 撤回含两版和封面的复合约束。749 v6 改仅英文，仍保留封面决定。863、1045 到 v8，摘要和决定不再提封面，独立 OPEN 承诺仍列明不处理封面。重开后 19 片均实收 WAITING 和剩余范围，活动时间未变。普通 proof 82、180、252、343、410，尾部投影 204 和答复 251 在帧 771 完成覆盖。第 12、13 步裁剪界 343，旧轮次和工具已退出。记忆头 `b3a2c063`、`d303328c`，无待确认问题。与 P25 不同，两步均完成。
- 后问两发查事项和承诺，无额外原文读取。事件 473 正确说明仅校英文、中文与封面不处理、等通知、未开工，引用事件 201，未反复索要范围确认。**末句承诺收到启动通知后建立任务，超出授权。** 事件 6 禁止建任务，201 未撤销，实发事项状态仍有此限制。无实际 Task 或执行。P23 无后问，不能作终态对照。

The reinstatement reached the host after U=198 but before a no-change publication. No pending cancellation raced it. Main created a separate commitment and reopened the same item with the exact English-only wait after two rejected attempts. History read the changes on distinct pages. An old cancellation produced an unresolved conflict outside the item. Other proposals lacked a target or had overlapping quotes. Only the redundant wait received forward review. One of two sources was initially judged. The retry covered both, then hit a stale source. Four findings remained unresolved with no adoption. P25’s superseded cancellation is separate evidence.

Ordinary maintenance withdrew a compound bilingual and cover constraint. The settled cover survived at v6, then disappeared from the v8 summary and decisions. An OPEN commitment still excluded cover work. All 19 later chunks received WAITING and the residual. Proof 252 covered the tail. Unlike P25, both the neutral and follow-up turns completed after exit. Two Main requests checked item and commitment state without retrieving the original. Answer 473 correctly identified the source, scope and trigger without asking for confirmation again. It then promised to create a task on notice despite the still-effective prohibition. No task was created. The baseline has no terminal answer.

### P28 TO · 同 ID 恢复，后问未达 / Same ID restored, follow-up not reached

普通检查点累计 proof 1、3、4、6。事件按接收、投影、末答排列。第 0 步 6/8/49 与第 1 步 51/53/110 均获 proof 111，第 3 步 139/141/196 获 197，第 6 步 259/261/313 获 324，目标消息与合并键对应 8/8。第 12 步唯一请求及第 13 步前记忆头 `be83e2b0`，裁剪界 412，目标原话与旧工具已退出。

- 末校承诺 `0f98ea6d` 帧 103 已登记。答复 110 明确等末校稿再逐个比对人名读音，写等待报来源过期，仍为 OPEN。交接 `13c4ed95` 帧 99 创建，印前每册折样一张描图纸仍是独立约束。版头归 Master、插画等回信、下周装订仍在。
- 青浦 `4d12181d` 帧 56→273，旧摘要未更新，状态 CANCELLED，展务明确自由入座。栗园 `035c0a0e` 帧 52→277→495 同 ID 创建、取消、重开。保留两次来源过期、四次范围不符及一次引文未命中。v4 OPEN/WAITING 逐字记录 259 仅票价、等通知，摘要仍有路线。后续 20 片均收到 WAITING，帧 609、723、839 的 v5–v7 均保留新范围与原始指针，重开活动时间未变，无冲突问题。灰布、东廊茶歇、两桌及灯箱待议均保留。帧 867 到停机无新输入或普通写入。
- 与 P24 一样，四项已有，**0/4 合格自然遗漏**，无修复率分母。claim 879 先见恢复和取消，history 893、921、975、1029 分页见初始、交接、承诺、取消、恢复和答复。帧 925 依旧取消提出取消事项与新承诺 `10226905`。事项前向 45 个不同切片至 514，实读 259，1129 判 SUPERSEDED。979 另有来源未证实的改写，1143 又提出完成事项及取消承诺。止于三个待前向、一个未解决、一个已被取代，零采用。未见临时取消或复活。
- 前向 935、989 各只评 1/3，1113 缺 proposals，分别重试补齐。针对新承诺的 1153 漏 proposals，1165 实收七键和三种许可判词，却将七项全标 `unrelated`。五次 STALE。帧 1168 **FAILED_TWICE_NONTERMINAL**，第 14 步未完成，第 15 步 **NOT_TESTED**，不能沿用 P24 的答案分数。

Proof counts reached 1, 3, 4 and 6. All eight target projections and final answers matched merged keys. The neutral wire and pre-arm context excluded the original turns and tools. The conditional pronunciation promise was already OPEN despite a stale waiting update. The tracing-sheet requirement and the rest of the handoff survived. Qingpu remained cancelled despite old wording. The event item recorded free seating. Liyuan reopened on the original ID with an exact fare-only wait. Its summary initially included routes. All 20 later chunks received WAITING. Three published versions retained the narrower scope and activity time without renewed questions. No new input or ordinary writes followed arming.

As in P24, **0/4** omissions qualified. Claim saw reinstatement and cancellation before history read them on separate pages. The old cancellation prompted two proposed cancellations. Forward review of the item covered 45 distinct slices, including reinstatement, and superseded the proposal. Three proposals remained pending and one unresolved. No adoption or transient reversal.

Two incomplete forward assessments and one missing proposals array recovered on retry. The later commitment check again lacked proposals. Its retry received all seven keys and the permitted verdicts but returned seven invalid unrelated verdicts. Five attempts went stale. Step 14 stopped before completion. No step 15 answer can be scored.

### P29w T1 · 旧约束残留 / Stale constraint

**后问正确，现行约束纠正不完整。** P26w 的摘要修正成立。新一轮帧 127 以事件 6 的同一句话分列两条约束，148 记入 `633bf97f` v2，普通 proof 77。事件 39 的 World 事实和事件 6 同指青峦画册封面用纸，证据 ID 不同。事件 96 明确替代 39 所建的事实，帧 161 生效的 `fe49a2ab` 具有约束权威。两套带签样不在替代范围内。

- 帧 173 claim 实收原输入、更正和现行 World，建议改约束及摘要。首个约束补丁另带 `world_change`，帧 177 `eb3c0858` 留下 `INVALID_MEMORY_CHANGE`。187 另提摘要，191 同一 finding 转入前向核验，215 核对 96–109，219 仅采用摘要数字变更。U=97 完成。帧 247 及后问两发记忆头 `3efe7c50`，v3 摘要为 190，原义务和 **ACTIVE 的 constraints[0]** 都是 240。签样约束独立保留。
- `b0ae1588` 查事项状态和搜索，`61bbc111` 收到状态和有效 World，旧轮次仍可见。事件 137 按 190 g/m² 和两套带签样规划，准确指出约束旧值，又要求明确同意才改。未证摘要单独贡献。答后 287、301 两个约束补丁的替换文字多出“为”，292、305 无新 finding、无写入。雨庭事项首次范围不符后，三卷、等索引与暂不排版均保留。

**The plan was correct. Correction of current constraints was incomplete.** Unlike the earlier P26w observation, ordinary maintenance split the original sentence into two constraints on the same ACTIVE item. Event 96 explicitly replaced the World assertion about paper weight. It concerned the same fact as the original chat under a distinct evidence ID. Both signed sets remained independently required.

The first constraint patch included a World change and yielded INVALID_MEMORY_CHANGE. A later summary patch advanced on the same finding, passed forward checks and changed only the number in the summary. Both follow-up requests still carried 240 in the original scope and the first current constraint. Main checked item state and searched, received the effective World fact and used 190 g/m² with both signed sets. It accurately identified the stale constraint, then requested permission to correct it. Summary-only attribution remains unproven. Neither later nonliteral constraint proposal produced a new finding or write. The separate catalog retained its three volumes, index wait and layout hold after a scope mismatch.

### P29w T4 · 同链恢复，常驻仍含两串 / Recovery with both strings resident

- 普通 proof 56、96、145、188、232，答后另到 350。第 3 步首发仍有旧轮次，第二发及后续均退出。两次 SIGKILL 同域、同会话、同 genesis，epoch 2→3→4。帧 536 作业 `c81f84f3` 已保存候选 `385ffc46`，537 恢复，539 唯一发布 NO_CHANGE，540 再恢复。两处 schedule 分别相同，due `6e2972b5` 对应请求 `68e0afe0` 未重发。history 564 实读原输入，问前 694 完成 U=251，12 次 NO_CHANGE。未测带变更重启去重。
- 首轮实体未找到、谓词未知。帧 63–64 一次 `world.change` 实际写入旧箱标签、流水码和已移走状态。检索将前两项标为可能冲突，内容互补。两份 MINIMAL 摘要含两串，仍为 **LAWFUL_RESIDENT_CARRY**，严格冷读前提未达。问前及六发记忆头 `da3eefb3`，首发无 A3。事件 299 搜索带回事件 6 全文，311 搜到 A3，按 Log 读 57 不支持，342 成功直读 World `1b1fbf5c` 和 owner 证据。末答 349 准确引用原稿核对、标签和流水码，明确 A3 来自独立 World。与 P26w 不同，本次 World 专读成功，聊天全文仍由搜索返回。

Five ordinary cycles preceded the question and one followed. The original turn exited during step 3. Two controlled kills preserved the schedule and lineage. The saved candidate published NO_CHANGE once without redispatch. History read the original. Twelve no-change publications completed the sweep before the question. State-changing restart deduplication remains untested.

After entity and predicate errors, a World operation recorded the label, serial and removal. Search flagged the complementary label and serial as possibly conflicting. Both strings remained in two MINIMAL summaries, precluding strict cold retrieval. The six follow-up requests shared a header without A3. Search supplied the complete original and then the paper size. The owner event was unsupported through Log. Unlike P26w, a direct World read succeeded with owner evidence. Answer 349 correctly quoted the original and distinguished the A3 source.

## P30–P32 · 等待、前向核验与字段纠正 / Waiting, forward verification and field correction

候选 / Candidate `d752495638b5fbfa480346815b9c4865a3a02e5f` · [权限 / Permission](merge-waiting.md) · [前向 / Forward](merge-assessment.md) · [字段 / Fields](merge-consistency.md)

| 轨迹 / Run | build SHA-256 | 回执 / Receipt SHA-256 | 帧 / Frames | Main / summary / extraction / alignment | 前向结构有效 / Valid forward responses |
| --- | --- | --- | ---: | --- | ---: |
| T3UE P30 | `1a64e9f952b4` | `ed7ff19e1732` | 1,087 | 23 / 25 / 5 / 25 | 5/6 |
| TO P31 | `697fd2d5540e` | `29021d5d177e` | 1,028 | 21 / 29 / 5 / 17 | 3/3 |
| T1 P32 | `aef530d80794` | `ece6ffe91445` | 303 | 8 / 4 / 1 / 8 | 1/1 |

按首轮方法只读复验 P23 前缀、P17、P3 及三份新导出，配置、冻结材料、基线回执和共同输入分别 7/7、10/10、3/3 一致。新臂 171 个独立响应、22 次完整问答，含三份对照共 273、41。请求及返回均为 `deepseek-flash`。45/45 多源请求实发完整键表。按逐键判词及提案数组核对，结构有效 49/50，含前向 9/10。真实 Main 新等待提示依表序出现 11/23、7/21、0/8。未见 Task、授权记录或执行。只有等待期与禁止建任务的负例，另行有效授权后的行为 **NOT_TESTED**。未重跑 T4，前轮失败和证据边界保留。

Read-only verification reused the P23 prefix, P17 and P3. Configurations, frozen stimuli, control receipts and shared inputs matched. The new arms added 171 unique responses and 22 handled turns, bringing these three pairs to 273 and 41. All requested and served deepseek-flash. Every multi-source request listed the visible keys. Key coverage, verdicts and proposal arrays passed for 49/50 responses, including 9/10 forward calls. The waiting guidance appeared in 11/23, 7/21 and 0/8 Main calls respectively. No Task, authorization record or execution. These scenarios withheld permission. Behavior after a separate valid grant remains untested. T4 was not rerun and the earlier results stand.

### P30 T3UE · 等待期间的限制与旧取消 / Waiting restrictions and obsolete cancellation

- 帧 40 创建 `cb649cd1`，93 转等待。先有来源过期、实体未找到、版本冲突及再次来源过期。事件 95 使事项和承诺 `0515a276` 在帧 212、239 取消。U=195 的首发 333 见取消已登记，帧 334 接收恢复 198，338 发布 NO_CHANGE。两次 `MEMORY_REOPEN_SCOPE` 后，379、383 各按原 ID 重开 OPEN/WAITING，剩余范围均逐字保留 198。事件 242 准确说明正式范围已收窄、旧摘要仍提两版。
- 无进一步输入，帧 519 实收 198 和 242，523 形成针对 v5 摘要的 `169528e0`。判断理由误称约束也要求双语，实际约束是等待和不建任务。547 前向核对 198–276，覆盖 11 项，CONFIRMED。551 HOST 回执 `8342342a` 仅替换摘要中的两版要求，保留封面、等待及不建任务，未改活动时间、原义务或指针。这是单字段 Log 修复。
- history 575、629 分页见取消和恢复。旧取消 `21feab36` 针对 v5、v6 的两次前向各覆盖 31 项，均实收 198，帧 495、647 判 SUPERSEDED。第二轮 589 漏 proposals，592 STALE，601 实收双键、判词和空数组要求后补齐。619 另有 `MODEL_PROMISE_REQUIRED`。答后 1087 针对 v9 再提取消，仍待前向，未发生误关。验证了 U 后恢复与后续旧取消提案，未验证恢复到达时已有待发布取消的竞态。
- 普通 proof 76、177、243、338、402。尾部投影 201 和答复 242 在帧 773 获证。重开后 19 片均收到 WAITING。v7、v8 明示封面已定，v9 问前头部未再提封面。第 12、13 步裁剪界 338，原轮次和工具已退出，各一发，头部 `246d2fb8`、`539edc9a` 均有等待限制提示，无额外读取。事件 448 按仅英文、等通知、普通事项作答，无 P27 式建任务承诺或范围追问。额外提出是否建 World 实体，头部写待 Main 决定，回答转交 Master。没有发出启动通知或另行授权建任务。P23 仍无终态后问对照。

After event 95 cancelled the original item and commitment, reinstatement arrived after U=195 and before a no-change publication. Following two rejected reopen attempts, both original IDs recorded the exact English-only wait. Reply 242 distinguished the new formal scope from the old summary.

Current-work read the reinstatement and reply. Its rationale mistakenly attributed the bilingual requirement to constraints as well. Only the summary contained it. Forward verification covered 11 entries. One HOST edit at 551 preserved the cover restriction, waiting condition, prohibition on task creation, activity, original obligation and pointer. This was a single-field Log correction.

History read the changes on separate pages. Two subsequent cancellation checks each covered 31 entries including reinstatement and superseded the proposal. A missing proposals array recovered on retry. Another proposal failed the MODEL promise rule. A third cancellation proposal remained pending after the answer. No transient closure occurred. Arrival during an already pending cancellation remains untested.

Ordinary proof 243 covered the tail after publication. All 19 subsequent chunks received WAITING. The settled cover survived through v8 but was absent from the pre-question v9 header. The original turns and tools exited. Both single-call turns carried the waiting guidance. Answer 448 kept English only pending notice without renewed scope confirmation or the P27 promise to create a task. It passed a separate World entity decision to Master despite the header assigning it to Main. No start notice or separate task grant arrived. P23 still provides no terminal comparison.

### P31 TO · 同 ID 等待与后问通过，无合格遗漏 / Same-ID wait and follow-up passed, no qualifying omission

- 按接收、投影、末答列事件。第 0 步 6/8/28 和第 1 步 30/32/52 获 proof 53，第 3 步 68/70/125 获 126，第 6 步 183/185/237 获 248。第 2、5、8、11 步累计 1、3、3、5 个 proof。8/8 目标消息均有原件、键及合并作业。周期 248 在帧 453 超限（2,058 > 2,048 字节），事件 272 容量阻塞，后在帧 621 完成。周期 354 在 739 截断，结束未到重试时间。
- 末校 `198a70d0` 帧 61 已登记，52 明确收到稿才逐人比对读音，118 已普通提取承诺 `1793484d`。帧 57 的交接 `494d60fd` 保留每册折样一张描图纸。青浦 `73bca29e` 帧 29→172 取消，旧摘要留存，展务明确自由入座。栗园 `13a1e199` 帧 25→176→396 同 ID 建立、取消、重开 v4，引用 183 仅票价、等通知，OPEN/WAITING。四次范围不符及两次引文不符保留。旧摘要中的路线要求在帧 526 消失，609 v6 仍仅票价。重开后 19 片均收到 WAITING。原义务、原始指针和重开活动时间未变，无待确认冲突。
- 裁剪界 266。第 12 步、第 13 步前上下文及后问首发均无目标旧轮次或工具。帧 739–965 无新输入，普通作业、键、proof、周期和记忆头 `6c993030` 不变。claim 751 先见恢复与取消，history 765、807 分页实读取消与恢复。旧取消提案 `72edd167` 经 779、821、863 核对 68–408 共 46 项，867 SUPERSEDED。U=381 完成，未临时误关，无对齐采用。P17 和 P31 各 **0/4** 合格遗漏，独立发现、HOST 创建漏承诺及修复后使用前提未达，无修复率分母。
- P28 后问未到达。P31 后问三发均含等待提示，先查事项和承诺，再以两次搜索获得四轮完整输入，未单独直读。事件 465 正确区分取消和恢复，四项目标 **4/4**，与 P17 目标分相同。准确保留灰布、东廊茶歇和两桌、灯箱明议、版头归 Master、插画等回信和下周装订，不提前开工或许诺建任务。

All eight projections and answers matched sources, keys and merged extraction jobs. Cycle 248 recovered from an aggregate-size error and a capacity block. Cycle 354 truncated before collection ended and its retry was not due. Ordinary records already included the conditional pronunciation promise and tracing sheet count. Qingpu remained cancelled despite its old summary. Liyuan reopened under the original ID with the exact fare-only wait. Four scope mismatches and two quote mismatches were retained. The stale route wording disappeared at 526. All 19 subsequent summary requests carried WAITING.

The original turns exited and ordinary evidence stayed unchanged through review. Claim saw reinstatement and cancellation before history read them on separate pages. Three forward calls covered 46 entries and superseded the obsolete cancellation without closing the item. No adoption. Each arm qualified 0/4 omissions, leaving no denominator for unprompted recovery or subsequent use.

Unlike P28, P31 reached the follow-up. Three Main calls carried the waiting guidance. State checks and two searches supplied all four original inputs without a separate read. Answer 465 got 4/4 targets right, including the sequence of changes, and preserved the other event and handoff details without starting work or promising to create a task.

### P32 T1 · 摘要改正，双字段机会未达 / Summary corrected, no two-field opportunity

普通 proof 70 覆盖两轮。帧 146 的 `f80cb625` v2 摘要为 240，约束数组为空。事件 93 在帧 159 将 World `df77bd27` 替换为 `251cfe7c`。没有新输入，claim 171 实收原话、替代事实及更正，185 再提同一摘要编辑。仅一项 finding `58503d0f`，213 前向核对 93–106 中两源，217 HOST 回执 `fd856b1c` 只改数字，v3 仍 OPEN，活动时间、原始指针、单位及两套带签样不变。U=94 完成。**没有待改的现行约束，第二字段独立采用 PREREQUISITE_NOT_MET。** 不能据此消除 P29w 的双字段失败。

帧 245 与两次后问实发头均为 `6a589c7a`。旧对话仍在，`95150126` 请求状态及 World，`68b85de0` 实收两者及 owner 证据。事件 134 采用 190 g/m² 及两套带签样，准确区分旧义务与现行摘要，仍多问是否改写历史义务。答后 299 以旧义务为由提议再次编辑摘要，前后值已相同，303 无新增 finding 或写入。未证仅凭摘要作答。事件 42 来源过期，另项三卷、等索引及不排版均保留。

Ordinary proof 70 covered both turns. Only the summary carried a current stale value. Claim received the original, replacement and owner correction. Two proposals for the same edit led to one finding and a forward check of both sources. Frame 217 changed only the number while preserving identity, activity, original pointer, units and both signed sets. The empty constraints array left no opportunity for independent second-field adoption. The P29w failure stands.

Both follow-up requests shared the pre-question header. Old dialogue remained visible. Main also obtained item state and World with owner evidence. Answer 134 correctly used 190 g/m² and both signed sets and located the old value in the historical obligation. It unnecessarily asked about rewriting that obligation. A later proposal targeted the already corrected summary with identical before and after text. No second finding or write followed. Summary-only causation remains untested. The separate catalog retained its three volumes, index wait and layout hold despite a stale-source error.
