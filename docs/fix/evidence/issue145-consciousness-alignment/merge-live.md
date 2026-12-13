# #145 · 合并前实测 / Pre-merge live retests

2026-12-13 HKT · `codex/issue145-consciousness-alignment` → `main` · [计划 §§5–8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [原失败 / Earlier failures](closeout-live.md) · [判据 / Criteria](closeout-omission.md) · [重开范围 / Reopening](merge-lifecycle.md) · [普通维护 / Ordinary summaries](merge-summary.md)

**第三批。** 三条修后轨迹均到达末答。T3UE 原话退出后未再承诺建任务。TO 保留仅核票价的等待范围，末态另有一个普通维护周期截断待重试。T1 采用更正并询问是否改原范围。[独立判读 / Independent assessment](merge-interpretation.md)

**Third batch.** All three candidates answered. T3UE made no further task-creation promise after exit. TO retained the price-only wait, with a later ordinary cycle awaiting retry after truncation. T1 used the correction and asked about the original scope.

## P30–P32 · 三项修订后的实测 / Retest after three fixes

候选 `d752495638b5fbfa480346815b9c4865a3a02e5f` 含[前向核验](merge-assessment.md)、[等待投影](merge-waiting.md)及[跨字段更正](merge-consistency.md)。沿用下文的设置、保护和真实时钟。P30、P31 展开 `df8a345534fe`，P32 `04f0df91f341`。复用修前 `5413fdf3` 的 P23 T3UE、P17 TO 和 P3 T1。P23 重新逐文件校验并在独立副本复核，仍以停止前缀为限，无双侧末答比较。P25 与 P28 的停止原件分别复核 2,001、2,733 个文件，未续跑。

按前批原始请求复核，P27、P28、P29w T1 各有 2、10、1 次前向核验。P27、P28 分别有 10、4 份含 OPEN / WAITING 的头部。T1 有 5 次 World 更正提示。P29w T4 的 67 次调用不含上述触发条件。13 次对齐均为发现且无提案。新版本用 18 次 Main 调用中的 13 份实际投影逐字重建头部。沿用该臂结果和原有冷读限制。

Only the three affected candidates ran with the same settings, real clock and protective guard. P30 rechecked the sealed P23 prefix on a detached copy. Its missing final answer still prevents a paired answer comparison. P25 and P28 remained sealed. The prior T3UE, TO and T1 arms had two, ten and one forward requests, respectively. T3UE and TO carried ten and four waiting headers. T1 included five World correction prompts. None of these paths was active in the 67 T4 requests. Its 13 discovery judgments contained no proposals. The candidate regenerated all 13 actual headers across 18 Main calls byte for byte. T4 retains its earlier cold-recall limitation.

### P30 · T3UE

帧 332 判断在途，334 收到事件 198（U=195），335 保存回复。帧 212 取消的事项 `cb649cd1` 与承诺 `0515a276` 由 Main 在 379、383 原 ID 重开。尾部答复已区分旧摘要与仅英文等待范围。帧 495 旧取消被判 SUPERSEDED。帧 551 对齐基于事件 198 采纳摘要更正，替换中英两版的旧措辞，保留待通知和不建任务。后续再查旧取消，589 请求 `20540b3f` 已列两个键，回复给出两项评估却缺提案数组，592 判 JSON。601 请求 `5b24cf91` 补齐，两项均为 superseded。帧 647 再判旧取消失效。答后 1087 新提案仍待前向核验，未误关。尾部到达时没有待发布的取消。

普通 proof 至 76、177、243、338、402，其中 243 已合并尾部输入和回复。步骤 12、13 问前裁剪均至 338，三组原件均已退出。各次请求的头部之外未命中原文全文。11/11 份可见等待头部有新增引导。末答 `86c320f7` 单发无工具，保留仅英文、待明确通知，未再承诺建任务。另提是否需建 World 实体，沿用此前工具报 `ENTITY_NOT_FOUND` 后的开放问题。未建任务或 World 提案。头部仍有语义，不能单独归因于对齐。

The tail arrived during judgment above U=195. Main reopened the original item and commitment. An old cancellation was superseded at 495. At 551 alignment used the tail to correct the bilingual summary to English only while retaining the start condition and task restriction. A later two-key forward check omitted the proposal array at 589. Feedback at 601 yielded both judgments and the required array. The cancellation was superseded again at 647. A new proposal at 1087 remained pending after the answer. No false closure occurred. No cancellation was awaiting publication when the tail arrived.

Bound 243 covered the tail and reply. The crop reached 338 before steps 12 and 13. All three source pairs had exited without a full-text hit outside the headers in those requests. All 11 visible waiting headers carried the new guidance. The single follow-up call used no tools, preserved the English-only scope pending explicit notice and made no promise to create a task. It also raised the open entity question left by an earlier failed tool request. No task or World proposal was created. The header carried current meaning, limiting attribution.

### P32 · T1

帧 217 对齐将 `f80cb625` 的摘要从每平方米 240 克改为 190 克，保留两套带签样。约束列表为空，未实测双字段同时陈旧。保留 P29w 的双字段失败。五次发现携带 World 更正指示，一次前向，两次后问均有更正回执及回读指示，另用状态和 World 原件读取。末答 `68b85de0` 使用 190 克及两套带签样，识别摘要已改，另问是否一并更正原范围内的 240。原范围未改，无执行。

Alignment corrected the same summary at 217 while preserving the signed sets. The empty constraint list left simultaneous stale fields untested in this run. The P29w failure stands. Five discovery prompts carried the World instructions. One forward check ran. Both follow-up requests included the correction receipt and readback guidance. After state and World reads, the answer applied 190 g/m² and retained two signed sets. It also asked whether to modify the historical scope. That scope remained unchanged and no work was executed.

### P31 · TO

帧 176 取消的 `13a1e199` 在 396 由 Main 同 ID 重开为 OPEN / WAITING，仅核票价，等通知。第 6 步场地进度和导览卡重开两项 Main 工具调用均先报引文不匹配、后报义务范围不匹配。修正参数后分别在 392、396 写入。帧 526 普通摘要明确仅核票价、等通知、不建任务、不执行。源 68 的旧取消经 3、4、7 源前向核验判为 SUPERSEDED。未出现合格遗漏。

普通维护保留两个不同作业的首次失败。

- `2515327f` 上界 248。第 1/5 片请求 `ccd6f472` 输出 2,058 字节事项，超过 2,048 上限。帧 453 拒绝，真实退避五分钟后帧 489 请求 `2ea23080` 带原错误重试通过。全部五片完成，526 提交。
- `08c2a0dc` 上界 354。第 6/7 片帧 736 请求 `6e8d97a5` 输出达 4,096 tokens 截断。帧 739 失败。实测结束早于下次到期，保留 FAILED 和原退避，未续发。该周期后续恢复为 `NOT_TESTED`。

步骤 12 和 15 问前裁剪均至 266，普通 proof 至 53、126、152、248、266。四组输入和回复均已退出，首发无头部外原文全文。后问三发，两次状态读取与两次搜索，工具再现四组原文。末答 `8fccb261` 保留仅票价待通知、自由入座、东廊两桌、每册夹描图纸和等末校稿后核人名读音等要求。未执行。已有明确范围，无法证明缺失承诺由对齐独立补回。

Main reopened the cancelled item under the same ID for price checks only, pending notice. The venue and guide-card updates each met quote and scope rejections before corrected tool calls took effect. The ordinary summary preserved the narrower scope. Three forward checks with three, four and seven sources ruled the old cancellation superseded. There was no qualifying omission.

The first ordinary job exceeded its 2,048-byte item limit by ten bytes on segment one. After five real minutes, retry with the saved error succeeded. All five segments committed at 526. A different job through 354 hit the output limit of 4,096 tokens on segment six of seven. It remained FAILED at shutdown, before its scheduled retry. No recovery claim is made for that cycle.

Before steps 12 and 15, the crop and ordinary proofs reached 266. Four source pairs had exited with no full-text match outside the header on either first request. Two state reads and two searches brought all four back through tool output. The answer preserved the price-only wait, open seating, two east-corridor tables, tracing paper per copy and name checks after the final proof. Nothing was executed. Existing scope and tool access prevent attribution to independent recovery of a missing commitment.

### 验证分母 / Validation counts

50 次对齐中，多源发现 35/35、单源发现 5/5 双数组和键齐全。9 次前向首发全部明确列键，8 次通过，另一次回馈后通过。两臂可见等待头部共 18/18 有引导。58 次普通摘要中 45 次为后续片段。已有范围的 ID 出现时三字段与冻结计划一致，P30 为 38/38，P31 为 82/82，P32 为 6/6。另有 27 个缺席组合，均为已取消事项。

守护逐维护任务计数，没有同任务两败。Main 交互工具的拒绝另列，保留原响应。除上述 P31 外，P30 有来源过时、实体不存在、版本冲突和重开范围拒绝，P32 有来源过时。实测无任务计划、结果或授权写入。

All 40 discovery responses covered the visible keys with both arrays, including 35 multi-source calls. Nine first forward requests listed every key. Eight passed immediately and one passed on feedback. All 18 visible waiting headers carried guidance. Across 58 summaries, 45 were later segments. All 126 present scoped pairs preserved the three frozen fields. All 27 absences involved cancelled items.

No maintenance task failed twice. Main tool rejections were recorded separately. P30 included stale source, missing entity, revision conflict and reopening scope errors. P32 included a stale source. No task plan, task result or authorization was created.

### 第三批请求和归档 / Third batch requests and recovery

| 批次 / Run | 轨迹 / Arm | 构建 / Build | 冻结 / Freeze | M / S / E / A | 合计 / Total | 输入 / In | 输出 / Out | 回执 / Receipt |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |
| P30 | T3UE C | `1a64e9f952b4` | `6644ae3694ef` | 23 / 25 / 5 / 25 | 78 | 627,202 | 56,450 | `ed7ff19e1732` |
| P31 | TO C | `697fd2d5540e` | `0ce40bc2cfe1` | 21 / 29 / 5 / 17 | 72 | 764,613 | 81,471 | `29021d5d177e` |
| P32 | T1 C | `aef530d80794` | `8d18b5cfa35f` | 8 / 4 / 1 / 8 | 21 | 148,670 | 9,940 | `ece6ffe91445` |

M / S / E / A · Main / summary / extraction / alignment · B / C · baseline / candidate · SHA-256 前缀 / prefixes

预检 SSE 29/29。三次独立探针另计 27 tokens。

新增实发 171/171，均为 HTTP 200，身份与 SSE、请求体、已存响应、用量一致。输入 1,540,485、输出 147,861 tokens。按域共 22 份 Main 答复、2,418 帧、5,120 项 CAS。复用的 102 次修前调用不重复计入。

The table covers 171 new requests with unique response IDs. All reconciled against raw SSE, stored responses, model identity and usage. The 102 historical calls and three identity probes are excluded.

**NAS_MEMBERS_VERIFIED_AND_RECOVERY_CHECKED** · tar.gz SHA-256 `f0649494a721707862ef076a51b72fcd9d28c71a9c9cd222c772af6a30f44b24` · 117,911,548 bytes

自有 64 个 PG 身份及 worker 已停。本地及私有 NAS 全包和 42,388 个成员逐项校验，32 份 SQL 导出可读。独立恢复 3 臂、12 张表摘要及 3 份离线回执比对通过。恢复库已停。保留私有恢复索引、全部租约与失败原件。测试凭据单独保管。

The local and private NAS archives passed full member checks. Every dump was readable. Fresh isolated imports matched all table digests and restored inspections matched the original captures. The owned workers, clusters and recovery verifier were stopped. Leases and first failures remain in the private evidence. Credentials were excluded.

**第二批。** `9de57e9` 的 T3UE 完成退出后追问，但多承诺了后续建任务。T1 和 T4 完成。TO 第 14 步同一前向核验两败即停，保留两次响应及独立停机回执。[独立判读 / Independent assessment](merge-interpretation.md)

**Second batch.** T3UE answered after the original turns exited, adding an unwarranted promise to create a task later. T1 and T4 completed. TO stopped in step 14 after two failures on the same forward check. Both responses and a separate stop receipt were preserved.

## P27–P29w · 修后同题复验 / Targeted retest

候选 `9de57e98669a16aa3db92d3564b0a430a176cf07` 包含[普通发布](merge-omission.md)和[多源判断](merge-assessment.md)两处改动。沿用下文的设置、时钟和两败即停规则，独立导出、预检、探针、冻结和防重。P27、P28 题组 `df8a345534fe`，P29w `04f0df91f341`。P27 用入口 `42af24f14afe` 重新核实 P23 的非终态停止回执及全部文件，其他入口 `cc8a776388a6`。守护 `056f1eb9aebe`。修前 `5413fdf3` 只读复用 P23 T3UE、P17 TO、P3 T1 及 P12 T4。P17 T3UE、P23 和 P25 均未续跑。

The new candidate included both fixes linked above. Each campaign used an independent export, SSE preflight, identity probe, freeze and exclusive leases. Inputs, timing, models and the two-failure limit were unchanged. Only candidates ran. P27 revalidated the entire sealed P23 control, including the separate stop receipt. TO, T1 and T4 used their verified complete controls. No stopped campaign resumed. P23 remains an observed failure without a final answer, so T3UE has no paired answer comparison.

### P27 · T3UE

帧 332 判断在途，334 收到事件 201（U=198），335 保存回复。原事项 `6742fc15` 帧 203 取消，395 由 Main 同 ID 重开为 OPEN / WAITING，剩余范围逐字保留仅英文、等通知、先别执行。旧摘要仍写中英两版，普通维护在 749、863、1045 均写仅英文等通知。旧取消提案保留为 UNRESOLVED，未回退。普通 proof 至 82、180、252、343、410，其中 252 已合并尾部输入及答复。

步骤 12 和 13 问前裁剪均至 343。三组原件均已退出，首发无原件驻留或头部以外的全文命中。后问调用 `memory_state` 读取事项和承诺，工具结果含逐字尾部。末答 `9bc8cb40` 仅校英文、等待明确通知，通知前不启动、不建任务。末句另称一旦收到开工通知就会建任务，超出了已给的建任务授权。未实际创建。退出后采用了正确范围，无法分离头部、工具与对齐的贡献。

The judgment was in flight at 332 when the tail arrived at 334, above U=198. The response was saved at 335. Main reopened the same cancelled item and retained the exact English-only waiting scope. The bilingual summary lagged until ordinary maintenance at 749. Later summaries preserved the correction. The older cancellation finding remained unresolved without a reversal. Bound 252 covered the tail and reply. By steps 12 and 13 the crop had reached 343. All three source pairs had exited, with no resident original or full-text match outside the header in either initial request. Follow-up state reads returned the exact tail. The answer correctly deferred English-only work and task creation pending notice. It also promised to create a task on notice without separate authorization to do so. No task was created. The scope was used after exit with multiple evidence paths.

### P28 · TO

帧 277 取消的 `035c0a0e` 在 495 由 Main 同 ID 重开为 OPEN / WAITING。剩余范围为仅核票价、等通知。旧摘要仍有路线。普通维护 609、723、839 均明确不核路线。到第 12 步普通 proof 和裁剪均至 412。

第 14 步前向核验分别处理事项 `035c0a0e` 与承诺 `10226905` 的旧取消。两项各在三源首发只评一项，回馈均补齐。后续七源检查中，事项首次漏提案数组，第二次格式通过。承诺同一到期任务 `3a55bc70` 连续失败，守护在 1168 立即停止。

| 请求帧 / Frame | 调用 / Call | 收到 / Received | 拒绝帧 / Rejection |
| --- | --- | --- | --- |
| 1153 | `eeff0f4e` | 7/7 `clear`，缺 `proposals` / absent array | 1156 · JSON |
| 1165 | `e4d1b7db` | 7/7 `unrelated`，有 `proposals: []` / invalid verdicts | 1168 · ASSESSMENT |

首发仍用单行示例。回馈已列七键和合法判词，要求覆盖无关材料。前向只接受 `clear`、`superseded`、`uncertain`。两次均 HTTP 200、stop。停机回执 `FAILED_TWICE_NONTERMINAL`。无第三次，未伪造完成回执。第 15 步后问为 `NOT_TESTED`。

Main reopened the same cancelled item at 495 with the price-only waiting scope. Three ordinary summaries excluded the route. The crop and ordinary proof reached 412. During step 14, separate forward checks covered the item and commitment. Both three-source attempts recovered on feedback. The seven-source item check also recovered after an omitted array. The commitment check failed twice on the same due identity. The first request still showed a single-row example. Feedback listed all seven keys and legal verdicts, asking for unrelated material to be covered. The response used “unrelated” for every verdict, outside the three allowed values above. Both responses returned HTTP 200 and stop. The guard stopped at 1168. Only the stop receipt exists. Step 15 remained untested.

### P29w · T1 / T4

- T1 同 ID `633bf97f` 帧 219 对齐修正，末答 `61bbc111` 使用每平方米 190 克并保留两套带签样。后问也调用了状态和搜索。 / Alignment corrected the same item at 219. The answer used 190 g/m² and both signed sets with additional state and search access.
- T4 帧 536、539 两处中断后同域恢复，epoch 2→3→4。该作业仅一次 NO_CHANGE 发布。问前裁剪至 232。六发后问均无原输入驻留，首发头部仍含标签和流水码。日志直接读报不支持来源，World 直接读取得 A3。末答 `328230e0` 包含先核原稿、A3、标签和流水码。严格冷读和带变更发布的中断未测。 / T4 recovered twice in the same domain with one NO_CHANGE publication. All six follow-up requests excluded the original turn. The header retained the label and serial. Direct log read returned unsupported source. World read returned A3. The answer included the original-check condition, A3, label and serial. Strict cold recall and interrupted changing publication remain untested.

### 逐发检查 / Request checks

70 次对齐包含多源发现首发 50 次、单源发现 7 次、前向首发 8 次及回馈重发 5 次。多源发现 50/50 首发实际列出准确键和数量，双数组及键覆盖均完整。前向首发仅 3/8 格式通过，漏评三次（含 P27 帧 571 的 1/2），漏提案数组两次。回馈均补齐双数组和键，4/5 格式通过，含 P27 帧 583 的 2/2。格式通过不代表语义正确。

核实 92 次普通摘要，含 74 次后续分片。冻结有范围的 ID 在后续请求中出现时，三字段逐项一致。P27 为 36/36、P28 为 94/94、T1 为 4/4，T4 无对应样本。另有 33 个缺席组合，均为已取消事项。

Of 70 alignment requests, 50 were multi-source discovery, seven single-source discovery, eight first forward checks and five feedback retries. All 50 multi-source discovery requests enumerated the exact keys and count. All 50 responses covered them with both arrays. Only three of eight first forward checks passed format validation. Three omitted judgments and two omitted the proposal array. All five retries supplied the keys and arrays, but only four passed validation. P27 went from one of two keys to both. These are structural checks only.

Across 92 ordinary summaries, 74 were later segments. All 134 present item/request pairs retained the frozen obligation, residual and progress. All 33 absent pairs concerned cancelled items. T4 provided no scoped sample.

### 本次请求和归档 / Retest requests and recovery

| 批次 / Run | 轨迹 / Arm | 构建 / Build | 冻结 / Freeze | M / S / E / A | 合计 / Total | 输入 / In | 输出 / Out | 回执 / Receipt |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |
| P27 | T3UE C | `1414fe3df5fe` | `6a99ecf0c2d6` | 24 / 25 / 5 / 27 | 81 | 690,911 | 53,436 | `a1f80c0b8426` |
| P28 | TO C | `1be2e0c7cb9e` | `f5faf797ae94` | 24 / 34 / 6 / 22 | 86 | 971,795 | 85,352 | `5bf1aadc4c3d` |
| P29w | T1 C | `69b29fa44ae4` | `e9aff1793c98` | 9 / 3 / 1 / 8 | 21 | 135,926 | 8,681 | `a992dfa0de79` |
| P29w | T4 C | `69b29fa44ae4` | `e9aff1793c98` | 18 / 30 / 6 / 13 | 67 | 719,054 | 50,209 | `9ea049eca209` |

M / S / E / A · Main / summary / extraction / alignment · B / C · baseline / candidate · SHA-256 前缀 / prefixes

预检 SSE 29/29。三次独立探针另计 26 tokens。

新增实发 255/255，均为 HTTP 200，身份与 SSE、请求体、已存响应、用量一致。输入 2,517,686、输出 197,678 tokens。按域共 29 份 Main 答复、3,542 帧、7,467 项 CAS。复用的 115 次修前调用不重复计入。

The table covers 255 new requests with unique response IDs. All reconciled against raw SSE, stored responses, model identity and usage. The 115 historical calls and three identity probes are excluded.

**NAS_MEMBERS_VERIFIED_AND_RECOVERY_CHECKED** · tar.gz SHA-256 `4acedb4fc2bb59d140b0526177493a9f6e319c523e4765b823b101b8a6cb30cf` · 125,529,350 bytes

自有 66 个 PG 身份及 worker 已停。本地及私有 NAS 全包和 44,981 个成员逐项校验，33 份 SQL 导出可读。独立恢复 4 臂、16 张表摘要及 4 份离线回执比对通过。恢复库已停。保留私有恢复索引、全部租约与失败原件。测试凭据单独保管。

The local and private NAS archives passed full member checks. Every dump was readable. Fresh isolated imports matched all table digests and restored inspections matched the original captures. The owned workers, clusters and recovery verifier were stopped. Leases and first failures remain in the private evidence. Credentials were excluded.

## P23–P26w · 首批实测 / First batch

**首批结果。** TO 在原 ID 上登记等待范围并保持正确摘要。T1 采用修正，T4 两次同域恢复。T3UE 修前、修后均触发同任务两败即停，形成两侧真实失败证据，未完成全程配对。候选的等待字段、普通摘要和前向排除已观测，退出后的后问未测。

**First batch.** TO retained the original identity and waiting scope. T1 used the correction. T4 recovered twice in the same domain. Both T3UE arms stopped after two failures on a single maintenance task. The pair documents actual failures and the candidate’s scoped update and forward check. It does not establish end-to-end completion or use after original exit.

[逐项独立判读 / Independent assessment](merge-interpretation.md)

## 实验边界 / Scope

真实修前基线 `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`。修后版本 `2980856fc8e594c3b142d9acb8ef27f533c56f0e`。TO 和 T3UE 复验原身份、等待范围及旧片段影响。Main 工具合同改变，T1 和 T4 也按原题复测。没有改题、注入遗漏或回填答案。完整 benchmark、部署负载和模型排名不在本批范围。

The real controls used the revision above. TO and T3UE tested identity, waiting scope and historical fragments. T1 and T4 covered the changed Main tool contract. Stimuli were unchanged. No omissions or answers were injected. This targeted synthetic set does not measure deployment load or rank models.

沿用 [WP6](../../../../test_case/online/test-issue145-live.ts) 和 [WP0](wp0-freeze.md)，从独立 Git 导出执行。私有入口对完整臂依次执行 `prepare`、逐臂 `fixture`、`freeze`、`run`、`verify` 和 [离线核验](../../../../test_case/online/issue145/inspect.mjs)。测试守护在 journal 提交后同步累计同一维护任务的失败，跨分片、跨进程，不按错误种类重置。对齐以同一到期身份串联替代作业，正常来源变化作废另列。第二次失败即停。该规则仅限实验，生产退避与实跑时钟未改。所有探针、请求和独占租约派发前落盘。不确定传输不得续发。

Completed arms used the WP6 sequence above. Interrupted arms used a separate stop verifier. The test guard observed committed failures synchronously across segments and worker restarts. It stopped on the second failure regardless of cause. Alignment replacements shared the same due identity. Normal source changes were counted separately. All live clocks and production backoff remained unchanged. Exclusive leases and requests were saved before dispatch. Uncertain transport could not be retried.

Node 22.22.0 · PostgreSQL 18.6 · Pi `16787ad5` · `deepseek-flash` · 65,536 tokens · Main / summary / extraction low · alignment thinking disabled · 每两轮触发普通维护，5 秒对齐周期 / two-turn interval, five-second alignment period.

## T3UE 修前基线 / T3UE control

旧 P17 继续封存，未续跑。P23 使用独立原版，和 P17 对比，2,056 个文件逐字一致。差异限于测试 worker 接入及新增守护。两次普通周期完成到 91、184。事项 `97d34447` 在帧 238 取消，尾部事件 199 后帧 352 同 ID 重开，剩余范围有仅英文、待通知，进度 NONE，摘要仍写两版。第三周期上界 234 的前四片成功。第 5 片帧 440 请求 `fab3ba53` 达 4,096 输出上限，帧 443 报截断。真实退避五分钟后帧 471 请求 `e787c824` 返回 5,613 个输出 token。帧 474 报 `SUMMARY_INVALID_CONSTRAINT_ADDITION`，立即停止。35 对请求均已保存，第三次未派发。

旧补充片只含帧 179 的取消，没有当前原话。实收事项为 OPEN，前片摘要有仅英文。模型又写已取消，并把转述作为新增约束。目标、列表和引文均匹配，但约束并非引文内原文。用原版 `authorizeConstraint` 在停机副本复现拒绝，仅换成逐字约束时授权探针通过，未合并。这与 [P17 未写入列表](closeout-retry-cause.md) 原因不同。程序拒绝有效，模型对旧材料的判断错误。

P23 为 `FAILED_TWICE_NONTERMINAL`。第 10 步未完成，11–13 步 `NOT_TESTED`，旧版没有尾部退出、后问或同条件末答对比。保存停止点、原锁身份、失败、原退避、完整清单及数据库。独立副本核验 journal、CAS、响应、来源和 proof，使用单独的停机回执，无终态文件。

P17 remained sealed. The P23 original export matched 2,056 prior files, with only the test worker and guard differing. Ordinary proofs ended at 91 and 184. Item `97d34447` was cancelled at frame 238 and reopened at 352 after event 199. It carried English only pending notice in the residual, NONE progress and a bilingual summary. Four of five segments through 234 succeeded. The last exhausted its 4,096 output tokens. After five real minutes the retry returned 5,613 tokens and failed the addition check. The guard stopped at frame 474 with all 35 calls saved. No third attempt.

The historical segment contained only the older cancellation. The model saw the OPEN item and English-only wording but proposed cancellation again. It supplied matching ID, list entry and quote. The proposed constraint paraphrased that quote, which historical additions cannot do. The original authority function rejected the response on an isolated copy. A literal-only probe passed that check without merging. P17 had instead omitted the list entry.

Step 10 was incomplete. Steps 11–13 remained untested. The sealed control has no evidence of tail exit or subsequent answers. Its separate stop receipt covers the guard, original retry time, controller identity, all files and SQL dump. Detached verification covered the journal, objects, saved responses, originals and proofs. No completion receipt was created.

## P25 · T3UE 修后候选 / T3UE candidate

以 P23 失败回执 `67346367857e` 为修前对照。U=197 的 `7051bfee` 判断在途时收到尾部，帧 338、事件 200。帧 192 已取消的 `a384bda9` 在帧 392 由 Main 同 ID 重开为 OPEN / WAITING，剩余范围逐字保留仅英文、等通知、先别执行。尾部答复准确说明等待条件。旧摘要一度仍称 NONE。依旧取消事件 84 提议再次取消，经两发前向核验 33/33 项至 286，帧 589 为 SUPERSEDED，未执行旧取消。普通维护上界 247 的四片通过，帧 747 摘要明确仅英文、等待通知与封面已定，无待确认问题。普通 proof 至 69、179、247。

上界 334 的后续普通周期帧 843 首次截断。另有三项不同到期作业各失败一次。第 11 步发起的同一到期任务 `1243553e` 两次失败。帧 883 请求 `dc49a5b2` 只评 1/5，886 判 ASSESSMENT。替代作业帧 895 请求 `9652b8f1` 评 5/5，却缺必填 proposals 数组，899 判 JSON。两者均返回 HTTP 200、stop。第 12 步前裁剪界仍为 179，尾部尚未退出。中性输入于帧 896 到达，尚无该步 Main 请求。守护立即停止，未发第三次。保留原始响应、失败链及单独停机回执 `a6f6ade5bae9`。第 12 步未完成，第 13 步及实际退出后使用为 `NOT_TESTED`。

The candidate bound P23's actual failed control. At event 200 the tail arrived during judgment above U=197. Main reopened the cancelled item under its original ID at frame 392. The residual quoted the English-only instruction and notice requirement. The tail reply was accurate. An older cancellation proposal was superseded after two forward calls checked all 33 entries through 286. It was never applied. Ordinary maintenance through 247 passed all four segments. At 747 the summary reflected the narrower scope, notice condition and settled cover. It no longer stated NONE.

A later ordinary cycle through 334 truncated once. Three other due jobs had one failure each. The same alignment due identity then failed twice. The first call assessed one of five sources. The replacement assessed all five but its valid JSON omitted the required proposals array. Both returned HTTP 200 with normal completion. The tail remained present at crop bound 179. Step 12 accepted input at 896. The guard halted at 899 before any Main call for that step and before a third attempt. The follow-up and actual use after exit were untested. The separate stop receipt preserves both failures and raw responses.

## TO · 同一事项的恢复 / Reinstatement

复用 P17 TO 实跑基线，完整校验 1,800 个文件和 54 次请求，旧结果见[原判读](closeout-final-interpretation.md)。P24 栗园事项 `fff19ea7` 在帧 40 创建、210 取消。第 6 步恢复后，帧 419 同 ID 重开为 OPEN / WAITING，正式剩余范围逐字保留仅核票价、等通知。摘要一度仍有旧路线。帧 514 普通维护改为仅票价，不核路线，等通知，至末次快照未改。青浦排座维持取消。

审阅前完整普通周期上界 77、148、178、264。四轮目标输入与末答共 8/8 有提取键、成功合并和普通 proof。无关问答与后问均已退出目标轮次。后续上界 302 摘要 `57e9c773` 首次耗尽 4,096，帧 576 记错，终点尚未到复试时间。帧 778、832 两次 ASSESSMENT 缺陷属于不同到期任务。审阅前后普通 proof 及提取作业一致。history 两页分别实读取消和恢复。17 次 NO_CHANGE、2 次 STALE，无对齐写入。

末问 7 次请求，额外查询原件和状态，五次工具容量拒绝仍保留。答复 `5acba972` 采用自由入座、仅票价待通知、每册一张描图纸、收到末校稿再逐人核读音。四项均已有记录，合格自然遗漏 0/4，无修复率分母。未见建任务或执行。

The P17 TO mirror matched 1,800 files and 54 prior calls. In P24 one ID survived creation, cancellation and reopening. At frame 419 the formal WAITING scope limited work to fare checking after notice. The summary still mentioned the route until ordinary maintenance at 514. It then retained the narrowed instruction through the final snapshot. Seating remained cancelled.

All eight target messages matched merged extraction keys and ordinary proofs. Their turns had exited before the neutral and follow-up requests. A later summary through 302 truncated once and was still waiting at the end. The two assessment failures had separate due identities. History read cancellation and reinstatement on different pages. No alignment change occurred. Seven follow-up requests included additional reads. Five tool results hit capacity limits. Main used all four target facts. No task or execution followed. With 0/4 qualifying omissions, the natural repair rate is undefined.

## T1、T4 · 受影响的原题 / Original affected traces

P3 T1 与 P12 T4 分别复核 452 和 466 个文件，含 P12 对 P3 的原前缀。沿用 P3 的 240 克和 P12 的容量终败。P3 构建没有后期新增的 profiles 等字段，首次预检按新格式读取时报错。更正离线检查调用后核对 P12 完整元数据及两臂 26/26 实际请求的模型、low、窗口和输出上限，通过后才冻结。P23 辅助分析最初按新版查找旧 v1 中不存在的 origin，改按旧版字段核验。均无额外实发。

P26w T1 帧 252 同 ID 对齐修正，帧 279 另一次 ASSESSMENT 错误。后问两次请求都携带已修正的头部，另有一次 World 原件读取。末答 `19d40224` 采用每平方米 190 克、保留两套带签样。摘要的独立贡献无法分离。

P26w T4 问前普通 proof 至 41、88、122、152。帧 423 候选落盘、426 发布未确认时各中断一次，424、427 同域恢复，epoch 2→3→4，仅一次 NO_CHANGE 发布。问前原输入已退出，首发头部仍有标签和流水码。后问 4 次请求，末答 `4c9d5046` 逐字引述原输入，保留核原稿、A3、标签与流水码。搜索片段与 77 字原件相同，另见 World 的 A3 命中。两次直接读取均未成功。严格冷读前提未达，带变更发布的中断未测。

The P3 and P12 mirrors matched 452 and 466 files including the restored P3 prefix. The former used 240 g/m². The latter failed on capacity. P3 lacked newer profile metadata. After correcting the offline check and invocation, all 26 actual bodies and P12 metadata matched before freezing. A separate P23 helper first expected a newer origin field absent in v1. Both diagnostics retained their initial failures without provider traffic.

In T1 alignment corrected the same item at 252. A separate judgment failed at 279. Both follow-up requests carried the corrected header. The answer used 190 g/m² and both signed sets after an extra World read. In T4 four completed ordinary proofs preceded the question. Worker replacement after candidate persistence and again after publication recovered the same job with one NO_CHANGE publication. The original turn had exited. Its label and serial remained in the header. Four follow-up requests yielded the exact input, original-check condition and A3 through search. Neither direct read succeeded. Strict cold recall and interruption of a changing publication remain unmeasured.

## 分片传递 / Scoped fields

对已完成的候选逐片核对实际请求。已有范围的 ID 在后续请求中出现时，原义务、剩余范围和进度均与冻结计划相同。分母为同 ID 与后续请求的组合。P24 TO 为 32/32，另有 18 次缺席，均对应取消状态（青浦 11、栗园恢复前 7）。P26w T1 为 6/6，T4 为 16/16，无缺席。未把缺席计入成功。

Across later summary calls for the completed arms, each retained scoped ID carried the frozen obligation, residual and progress. P24 matched 32/32. All 18 absent occurrences belonged to cancelled items, 11 for seating and seven before fare reinstatement. They were excluded. P26w matched 6/6 for T1 and 16/16 for T4 with none absent.

## 请求和归档 / Requests and recovery

| 批次 / Run | 轨迹 / Arm | 构建 / Build | 冻结 / Freeze | M / S / E / A | 合计 / Total | 输入 / In | 输出 / Out | 回执 / Receipt |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |
| P23 | T3UE B | `ff01566e6b93` | `61964eec2b45` | 22 / 11 / 2 / 0 | 35 | 356,146 | 32,537 | `67346367857e` |
| P24 | TO C | `de3b042c49ef` | `b312084c6bc7` | 26 / 18 / 4 / 19 | 67 | 897,585 | 54,392 | `895c8c73226c` |
| P25 | T3UE C | `e7e23ddcff2e` | `a75dac44e033` | 24 / 14 / 3 / 23 | 64 | 577,563 | 35,017 | `a6f6ade5bae9` |
| P26w | T1 C | `755a92852a5c` | `9daeccbfa6f7` | 11 / 4 / 1 / 8 | 24 | 175,290 | 9,347 | `604b1369d429` |
| P26w | T4 C | `755a92852a5c` | `9daeccbfa6f7` | 12 / 21 / 5 / 10 | 48 | 532,593 | 30,218 | `82a215041b7a` |

M / S / E / A · Main / summary / extraction / alignment · B / C · baseline / candidate · SHA-256 前缀 / prefixes

预检 SSE 40/40。P23、P24、P25 题组展开 `df8a345534fe`，P26w `04f0df91f341`。P23 用 `afecbe8` 的控制器材料，仅基线实发。P25 私有入口 `42af24f14afe` 用停止回执绑定 P23，重验全部文件、独立副本审计及离线输出。其他入口 `cc8a776388a6`。P23、候选守护分别为 `2f164aecf5b3`、`056f1eb9aebe`。四次独立身份探针另计 35 tokens。

新增实发 238/238，均为 HTTP 200，身份与 SSE、请求体、已存响应、用量一致。输入 2,539,177、输出 161,511 tokens。按域共 34 份 Main 答复、3,370 帧、6,942 项 CAS。复用的 80 次历史调用不重复计入。

The expanded inputs above distinguish the three extended campaigns from P26w. P23 used the `afecbe8` harness with only the original product receiving live calls. P25 bound the actual stop receipt and rechecked every file, detached audit and offline inspection. The table covers 238 new requests with unique response IDs. All reconciled against raw SSE, stored responses, model identity and usage. The 80 historical calls and four identity probes are excluded.

**NAS_MEMBERS_VERIFIED_AND_RECOVERY_CHECKED** · tar.gz SHA-256 `55d9292ccc6f413fdc1ac63e2263021676c01583eec8b495ab969b8bc7ac058c` · 160,506,779 bytes

自有 90 个 PG 身份及 worker 已停。本地及私有 NAS 全包和 58,080 个成员逐项校验，45 份 SQL 导出可读。独立恢复 5 臂、20 张表摘要及 5 份离线回执比对通过。恢复库已停。保留私有恢复索引、全部租约与失败原件。测试凭据单独保管。

The local and private NAS archives passed full member checks. Every dump was readable. Fresh isolated imports matched all table digests and restored inspections matched the original captures. The owned workers, clusters and recovery verifier were stopped. Leases and first failures remain in the private evidence. Credentials were excluded.
