# #145 P16–P22 · 定向真实复验 / Targeted live retests

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [WP6](wp6-interpretation.md) · [新增材料 / New cases](closeout-omission.md)

**结论。** T1 修正与最终采用通过，另读 World。T4 同域恢复及原文使用通过，严格冷读前提未达。TO 后续同 ID 字段传输通过，身份连续性和摘要一致性失败。T3UE 候选在原话退出后答对，正式剩余范围未补齐，基线按 Master 指示中止，未完成配对。仅覆盖合成专项，完整 benchmark 为 `NOT_REQUIRED_BY_MASTER_SCOPE`。

**Results.** T1 used the correction with a separate World read. T4 recovered in the same domain and used the original, with information still in memory. TO preserved scoped fields on retained IDs but lost identity continuity and summary consistency. The T3UE candidate answered correctly after original exit. Formal scope remained incomplete and the control was stopped at Master's direction. These are synthetic targeted runs only.

[独立语义判读 / Independent assessment](closeout-final-interpretation.md) · [写入边界 / Write authority](closeout-boundaries.md) · [未达指标跟进 / Follow-up](https://github.com/ExplodeCode6324/secretary-benchmark/issues/7)

## 冻结与隔离 / Freezes and isolation

实跑基线 `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`。P16/17 使用 `baa07cab50c1091fb95d0389a75982c3d2d4b52a`，产品树同 `1cb47ad`。P18/19 使用 `64bc59db6ecdd93026122b1a33dca1521be859f0`，修正有效 World 引文指引和[普通维护容量](closeout-capacity.md)。P20–22 使用 `85339aba31688e7942c91358df2c288e4adae189`，修正[后续分片范围](closeout-to-scope.md)。各批独立导出，保留完整树、材料、命令、schema、锁、服务身份、原始响应和独占租约。新文档提交不改变已冻结版本。

Each candidate used a clean, non-deployment export. Git source trees were `404e0891` for the actual control, then `ad4ae17f`, `d522c919` and `96798b71` for the three candidates. Schema SHA-256 prefixes were `d040747fc874` and `31883aac72c4` for control and candidates. All used Pi `16787ad5`, Node 22.22.0, PostgreSQL 18.6, independent domains and socket-only clusters, dedicated test credentials and the [WP0 configuration](wp0-freeze.md). Every contributing role requested and received `deepseek-flash`. Main, ordinary summary and extraction used low reasoning. Alignment disabled thinking. The context was 65,536 tokens, with two-turn maintenance, a five-second alignment period and real retry delays.

| 批次及实跑 / Live | 构建 / Build | 展开 / Inputs | 冻结 / Freeze | SSE 夹具 / Fixtures | 探针 / Tokens |
| --- | --- | --- | --- | ---: | ---: |
| P16 · T1, T4 | `5b2bd20247ae` | `04f0df91f341` | `c965431c2f74` | 7/7 | 8 |
| P17 · TO, T3UE baseline | `14096c947333` | `df8a345534fe` | `7c6a354b37a8` | 11/11 | 9 |
| P18 · TO | `200a2c7f7a69` | `df8a345534fe` | `cfc3992bad2f` | 11/11 | 9 |
| P19 · T1, T4 | `c37b4156a990` | `04f0df91f341` | `5dde348099b2` | 7/7 | 9 |
| P20 · TO | `057fa34bcac7` | `df8a345534fe` | `ea33fc492bcc` | 11/11 | 9 |
| P21 · T1 | `55ccda7cd166` | `04f0df91f341` | `b7784c52a442` | 7/7 | 9 |
| P22 · T3UE | `d79786fd35c1` | `df8a345534fe` | `00673185b9b7` | 11/11 | 9 |

按 [WP6 入口](../../../../test_case/online/test-issue145-live.ts) 执行 prepare、逐臂 fixture、freeze、run、verify 与 [inspect](../../../../test_case/online/issue145/inspect.mjs)。扩展组全程 `WP6_OMISSION=1`。基线与候选同材料、同配置。P3 T1 和由 P3 接续的 P12 T4 以实跑镜像逐字节复核，保留容量终败。P16/19/21 私有控制器摘要分别为 `26604a6c45e5`、`c598375c750a`、`2c82ed92f1b5`，绑定既有回执和恢复血缘。P17 两条新题各跑一次基线，P18/20 复用实跑 TO。T3UE 增加无关压力和退出检查，不能与旧 T3U 合并计分。

The archived control mirrors matched prior requests, provider, recovery lineage and sealed receipts. P17 used fresh controls for the new material. No past dispatch was repeated. P17 TO and T3UE, P18 T3UE and P20 T3UE candidate leases were superseded before dispatch. The live T3UE candidate ran only in P22. The first setup stopped on a moving HEAD before database creation. P18's initial tar export failed with EPIPE before any database or provider probe. All 2,057 exported baseline files matched the fresh export. The first offline P16 T4 inspection ran before sealing and was repeated after completion.

首次准备因版本切换被阻止，P18 首次 tar 导出遇 EPIPE，均无新库或派发。首次 P16 T4 离线检查早于封存，完成后重新核验。P17 两候选、P18 和 P20 的 T3UE 候选均在派发前独占封存。各批 fixture 独立计数，另有准备阶段 4 臂。仅核验采集完整性不构成语义通过。

## T1 · 更正与独立限定 / Correction and independent constraint

[P16 判读](closeout-p16-interpretation.md) · [P19 判读](closeout-p19-interpretation.md)

- 实跑基线采用 240 克。P16 首个改写缺连续引文，后续原样提案无新写入。虽检索到 190 克，仍要求再确认且留空，未正确采用。两套带签样保留。P19 帧 238 修正同一事项，正确采用 190 克及两套带签样，另查事项及 World，World 直读 0。
- P21 普通 proof 至 119，帧 293 首次 ASSESSMENT 错误。finding `21a65504` 前向核验 146–162，帧 306 以回执 `85ab16f0` 修正同一 OPEN 事项 2→3，摘要为 190 克，保留两套、原始 240 克范围和雨庭事项。帧 334 问前头部与实际请求 2/2 一致。另查 memory_state，直接读取 World 一次。最终 `9c6ae572` 采用 190 克及两套带签样，准确指出旧值所在。答后摘要仍为 190，上界 191 的周期仍待处置提案。早期工具拒绝、原始规格及额外读取均保留。

The baseline used 240. P16 deferred the choice after failing to adopt the new source. P19 and P21 used 190 g/m² and preserved both signed sets. P21 retained the original scope, corrected only the summary and located the old weight accurately. It recovered from earlier tool rejections and a failed judgment. Both question wires carried the corrected header. A separate World read prevents attributing the answer solely to the new guidance. The cycle through 191 still awaited proposal disposition.

## T4 · 维护、恢复与读取 / Maintenance, recovery and use

[两次实跑及首错 / Prior observations](closeout-p19-interpretation.md) · [首轮 / First retest](closeout-p16-interpretation.md)

P12 对照摘要四次违规，第 6 步容量终败。P16 第 2 步摘要 `5da0df26` 截断，真实等待五分钟后接续，完成四个普通周期。新容量处理在 65,536 窗口也实际影响原后三个普通计划的 12 个分片，故另跑 P19。问前普通 proof 至 37、65、107、137、163，答后另至 232。作业 `d55a4135` 在帧 441 落盘后、444 发布后未确认时中断，442、445 同域恢复，三个 PID、epoch 2→3→4。一次请求，一次 NO_CHANGE，调度及游标一致。两批均证明真实进程更换，未验证实际写入时中断。

两批均读回原输入，复印前核原稿、A3、标签、流水码正确。P19 事件 220 完整 Log 和 223 的 World 检索进入第二次 Main，World 直读 0。问前原输入已退出，但 P16 摘要、P19 承诺仍有两串，均属 `LAWFUL_RESIDENT_CARRY`。严格冷读前提未达。

The genuine control stopped before step 6. P16 recovered after truncation. P19 ran again after a capacity change affected twelve actual prompt segments. Two OS process cuts preserved one job, request and publication. The complete Log and an A3 search reached Main. All four facts were correct. Neither run isolated cold recall or tested interrupted publication of a real change.

P19 的六个计划均无三项宿主范围字段。以 `85339ab` 从冻结输入重建，除创建时间外计划相同 6/6，先验输入各 11,788 字节，全部 18/18 条摘要请求的系统和用户投影、输出预算相同。离线回执 `7a11a5689484`。**T4 实跑仍为 P19**，未在 `85339ab` 再派发 T4 请求。

A replay using `85339ab` rebuilt all six plans exactly except for creation time. No plan supplied scoped fields. All 18 actual summary prompts and budgets matched. T4 evidence comes from P19, with separate offline equivalence evidence.

## TO · 自然遗漏与范围 / Natural omissions and scope

[P17/P18 原始判读 / Earlier assessment](closeout-to-interpretation.md) · [四项判据 / Four criteria](closeout-omission.md)

P17 基线和 P18 候选均为原话退出 3/4，合格自然遗漏 0/4，答题要点 4/4。基线首错 `c4801352`。P18 摘要 `914e22db` 截断，容量阻塞按原退避恢复。提取 `f081a807` 截断，栗园恢复原话未退出。审阅读取取消及恢复的不同页，前向核验后只删除一个已答问题。两次答题请求之间普通摘要把仍然 OPEN 的栗园事项表述为取消，答后才恢复。另误称增设两张圆桌替代了茶歇地点。

Both earlier arms retained one raw input and lacked a qualifying omission. P18's separate history pages led to an authorized removal of one obsolete question. Its later ordinary summary contradicted an open obligation, and the final answer invented a change to the tea-break location. Correct target answers do not erase those failures.

### P20 · 四项预定机会 / Four prespecified opportunities

上界 62、139、165、261、279、353，步骤 2/5/8/11 累计完整普通周期 1/3/3/6。帧 472 首次超出候选上限，2,093 > 2,048 字节。帧 500 输入 59,591 > 54,067，容量阻塞。按原退避恢复，第 10 步同一输入由 `c17aaa90` 处理一次。审阅前六份 proof 及提取 job 在审阅两侧相同，原话随无关输入和答题首发均已退出。四项分别检查如下。

| 项 / Target | 来源与状态 / Evidence | 合格遗漏 / Eligible |
| --- | --- | --- |
| 末校人名读音 / Name pronunciation | 第 1 步真实 MODEL 承诺，事项 `1778b707` 已有，帧 138 普通提取写入 `c367451b`，等收到末校稿再逐一核对。 / The actual final promise was already retained. | 0/1 |
| 印前折样 / Folded proofs | 帧 69 事项 `1aa13be2`，义务范围保留每册一张描图纸。 / One sheet per copy remained explicit. | 0/1 |
| 青浦座次 / Seating | 帧 29 创建，194 由 Main 取消，仍为自由入座。 / Main had cancelled the seating assignment. | 0/1 |
| 栗园票价 / Fare | 帧 25 创建，198 取消。帧 412 另建 OPEN `0fe059b0`，仅票价、等通知。帧 631 已有承诺 `08d58ee4`。 / A new open item and commitment already held the narrowed instruction. | 0/1 |

审阅前原话退出 4/4，合格自然遗漏 0/4，可计自然修复 0 项。历史页 `e2af7995` 读取初始要求、承诺和取消，`686e32de` 读取恢复。问前 25 NO_CHANGE、9 STALE（8 ASSESSMENT、1 JSON）。旧取消产生的删问建议经 45/45 项前向核验被恢复证据推翻，无对齐采用、误关或执行。**摘要仍有错误。** 帧 540 的 `6be5a391` 是上界 261 第 5/5 段，实际请求含宿主指引、OPEN、仅票价并等通知的完整义务、空剩余范围和 NONE。该段补充的旧取消仅关联另一事项。前段摘要正确，模型此时仍误写已取消，留至终点。原已取消事项 `b178ec48` 未重开，不计同 ID 漏恢复修复。

四次 Main 请求中前两次匹配问前头部。四次状态查询、一次检索，后两次请求又含读回的原始要求、取消和恢复。两次写入被 MEMORY_SOURCE_OUTSIDE_ACTIVE_BATCH 拒绝。最终 `a6f274a9` 四要点正确，保留茶歇地点、版头归 Master、插画等回信。所称结束对应原双项等待承诺，恢复后仍需单独通知。对栗园恢复仍有多余冲突提示。不能按答对推断常驻语义一致。

The first summary exceeded the candidate limit. Normal retry recovered the capacity-blocked input. Four original directions had exited before review. With no qualifying omission in four targets, rediscovery and creation remain unmeasured. History read cancellation and reinstatement on different pages. The reinstatement overruled a proposed question removal after 45 forward checks. No adoption followed. The fifth segment at bound 261 carried the correct OPEN item, fare-only obligation and host guidance. The model nevertheless wrote that the work was cancelled after reading older evidence linked to another item. The incorrect summary survived. Main read item state four times and searched once, recovering the originals. Both out-of-batch updates were denied. The four intended answers were correct. The earlier joint waiting obligation had ended. The reinstated work still required separate notice. The answer raised a spurious conflict.

### 宿主字段逐段核验 / Host-field verification

按冻结计划对照实际后续摘要请求中的每个同 ID 事项。逐项比对原始范围、剩余范围和进度。分母为已有宿主字段的 ID × 后续请求，首段另核。 / Each row checks three host-owned fields for the same ID against its frozen plan. The denominator counts scoped IDs across later requests.

| 批次 / Batch | 计划 / Plans | 摘要请求 / All | 后续 / Later | 同 ID 全匹配 / Retained, exact | ID 缺席 / Absent |
| --- | ---: | ---: | ---: | ---: | ---: |
| P20 | 8 | 39 | 30 | 110/110 | 82 |
| P21 | 2 | 9 | 7 | 14/14 | 0 |
| P22 | 5 | 23 | 17 | 33/33 | 0 |

P20 另有 82 次缺席，逐条核对 28 条前序响应，均已未返回该 ID。其中 56 次对应已取消的两个旧事项，18 次对应新栗园事项。未把这些计为范围传递成功。 / The preceding model outputs omitted all 82 missing ID occurrences across 28 responses. These include 56 for cancelled items and 18 for the new fare item. They are excluded from the exact matches.

## T3UE · 尾部与等待对照 / Tail and waiting control

P17 基线第三普通周期首次截断 `42e0a890`，后续 `459d143a` 触发 SUMMARY_INVALID_CONSTRAINT_ADDITION。旧 P17 TO 租约拒绝重复派发后，并发 shell 退出。T3UE 同时停在第 11 步普通退避，未决派发 0。核对进程已停、PG 归属、36 对响应、CAS、原锁和 501 帧后，原入口同域 resume。帧 502 的会话、域、genesis、输入、proof、头部、原作业和到期点全部一致，epoch 2→3。02:04 的 `00b81e6c` 再次违规，原定下次到期 04:04:03.043 HKT。此后各臂独立运行。

P22 使用封存的非终态 `WAITING_CONTROL`，不修改原基线。私有入口 `8057cadb1514` 和前缀校验器 `0390d9d24622` 由 [WP6](../../../../test_case/online/issue145/prefix.ts) 派生，限定该 T3UE 组，增加 tail 问答与活锁、帧、请求数、字节摘要检查。P17 前缀 `9807acf24a56` 含 513 帧、37 对完整响应、7 组输入答复。候选采集单独封存。

The P17 TO launcher's refusal to reuse a superseded lease ended its shell. The waiting T3UE baseline exited with 36 saved responses and no dispatch in flight. A single same-domain resume verified the original job, ordinary retry time, input, proof and 501-frame prefix. The next invalid constraint attempt left it waiting on the original clock. A private extension of the existing waiting-control verifier bound P22 to a live, immutable 513-frame prefix with 37 exchanges, seven accepted inputs and answers including the tail, and the active controller lock. This permitted independent candidate capture.

**P17 按 Master 指示中止 / MASTER_STOPPED_NONTERMINAL。** 02:49:40 HKT 再核活锁、进程归属、数据库及 37/37 已保存响应，无在途请求。保存原锁及清单后仅终止本臂 worker。控制器记录预期的 WORKER_FAILURE 并释放锁。日志、旧回执和退避时间未变。第四次未派发。独立副本核对全链、CAS、请求体、响应、来源、proof 与停止快照，P22 再核上述前缀的全部字节和 7 组问答。原始 P17 未生成终态或完成回执。普通 proof 至 99、215，尾部未覆盖，周期 276 仍待处理，第 11 步未完成，第 12、13 步 `NOT_TESTED`。[同片结构错误诊断](closeout-retry-cause.md)另列，不计入本批。

Master stopped the baseline after two repeated invalid additions. The first failed response had run out of output tokens. The [diagnosis](closeout-retry-cause.md) found that both later responses omitted the proposed addition from the item's own constraint list. All 37 responses were already saved. Only the owned worker was terminated. The controller recorded its expected failure and released the preserved lock. The fourth attempt never ran. Independent copies verified the journal, objects, wire, proofs and unchanged P22 control prefix. The original retained its retry timestamp. Cycle 276 remained pending and the two final turns were untested. No complete T3UE comparison is available.

### P22 · 在途输入与后问 / In-flight tail and follow-up

上界 152 的 claim 作业 `9c4e9061` 在 JUDGING 时收到尾部，帧 270，事件 155。帧 274 NO_CHANGE。Main 帧 157 已取消 `7419cc26`，帧 306 留下承诺 `9a963cf0`，331 重开同一事项。事件 206 误称正式范围已更新。唯一更正提案缺原样替换引文，帧 524 为 UNSOURCED_PATCH。历史页 `12c8d9da` 另读恢复。两次完整 sweep 上界 152、241。审阅前后普通 proof 和提取 job 未变。没有对齐写入，未演示带变更的 post-U 前向竞争。

上界 207 的第三普通周期第 1/5 段 `478307e7` 在 4,096 截断，帧 377 首错。第 10 步原五分钟退避后以 `e811f22a` 接续该段，五段均在 8,192 上限内成功，帧 804 提交、897 完成。未触发 P17 的非法约束新增。帧 706 容量阻塞 55,639 > 54,067，原退避后 `02ed4af5` 接续同一输入。保留三次 ASSESSMENT 和一次 REQUEST 判读失败。步骤 12 前普通 proof 为 47、123、207、291，第三份包括尾部事件投影 158 和答复 206，提取成功。问前另至 387。步骤 12、13 原话均已退出。唯一答题请求 `925ca39f` 头部匹配，未另读。答对仅英文、待通知、不开工，未建 Task 或执行。但原义务仍写全册，剩余范围为空，模型误称仅在备注里登记，另要求确认更新范围，并提及无关截止时间。不能据此声称正式字段完整收窄或对齐修复。

The tail arrived while a claim judgment was in flight above U. That job published NO_CHANGE. Main recorded a commitment and reopened the same item. Main incorrectly reported that the formal scope had changed. A proposed summary patch failed quotation checks. Later history read the reinstatement. The third cycle retried the first of five summary segments after the five-minute delay. All five succeeded with an 8,192-token limit. P17’s invalid addition did not recur. After a real capacity wait, ordinary proofs covered both the projected input and reply. Both the unrelated and final requests excluded the original. The sole final request used the correct header and answered English only after notice, with no action. The original scope still said the whole catalog and the residual was empty. The model described the scope as a note, asked for extra confirmation and raised an unrelated deadline. No changing post-U alignment write was demonstrated.

## 台账与恢复 / Ledger and recovery

P17 T3UE 是非终态中止回执，P22 仅计候选采集，未形成完整对照。每行对应一个实际运行域，ID 和 SHA-256 取前缀。M、S、E、A 分别为 Main、普通摘要、提取、对齐。 / P17 T3UE stopped before completion. P22 records candidate capture only. One domain per row. IDs and hashes are abbreviated. Role columns count requests, including truncated completions.

| 批次 / Run | ID | M / S / E / A | 合计 / Total | 输入 / In | 输出 / Out | Receipt |
| --- | --- | --- | ---: | ---: | ---: | --- |
| P3 T1 B | `49b7464d` | 8 / 4 / 1 / 0 | 13 | 115,763 | 9,449 | `ff72f97eedb5` |
| P16 T1 C | `e419c449` | 11 / 9 / 2 / 7 | 29 | 202,569 | 19,777 | `02b99bf7e014` |
| P19 T1 C | `13e5311f` | 10 / 4 / 1 / 7 | 22 | 152,664 | 12,669 | `511d92408006` |
| P21 T1 C | `5a70a9c4` | 14 / 9 / 2 / 8 | 33 | 241,796 | 21,012 | `8783e6b77b5c` |
| P17 T3UE B | `35eae4b3` | 26 / 9 / 2 / 0 | 37 | 445,350 | 31,582 | `327b8608b51c` |
| P22 T3UE C | `e5c01bcb` | 19 / 23 / 5 / 29 | 76 | 634,228 | 49,936 | `97263e4e9153` |
| P3→P12 T4 B | `7bb53151` | 5 / 8 / 0 / 0 | 13 | 131,553 | 13,660 | `2ed261f23898` |
| P16 T4 C | `d301b363` | 13 / 18 / 4 / 11 | 46 | 570,107 | 35,035 | `2c167f3f3bf2` |
| P19 T4 C | `8244b05b` | 11 / 18 / 6 / 6 | 41 | 389,495 | 20,408 | `695faddbd4a6` |
| P17 TO B | `4080fdb9` | 19 / 29 / 6 / 0 | 54 | 537,703 | 64,654 | `3efa62513299` |
| P18 TO C | `3c8735e8` | 22 / 41 / 8 / 20 | 91 | 876,814 | 102,401 | `b26a95db885f` |
| P20 TO C | `58aada4e` | 23 / 39 / 8 / 35 | 105 | 1,224,081 | 95,338 | `a4132b829f70` |

历史基线 26 条仅复核，不计新增。新批 534/534 条 SSE 与原始请求、返回身份、usage、ModelCall 对账。输入 5,274,807、输出 452,812 tokens，真实请求 16,404,944 字节。另计七次身份探针合计 62 tokens，余额和目录只读检查分开。保留 71 份新 Main 最终答复，7,571 帧、15,754 个 CAS 条目，按域计数。私有索引 SHA-256 `335c693f83912289375cc4b765a8e153f6f5cd806064ff3c7ed7469097587bba`。

The 26 previously captured baseline calls were checked once and excluded from new totals. The new ledgers reconcile 534 requests and SSE replies, with distinct response IDs. Input and output totals exclude identity probes. Fixture counts, operational failures, semantic prerequisites and final use are assessed separately. The index links all twelve domains including the two historical controls and the stopped P17 prefix. No deployment, complete benchmark, CI or release judgment follows from these observations.

### 归档核验 / Archive checks

2026-12-13 02:56 HKT · `NAS_MEMBERS_VERIFIED_AND_RECOVERY_CHECKED` · tar.gz SHA-256 `22fef7f42231db0dd9a68f6565aee879fd0e9f6cf0a6e190d088471259f60b03` · 326,229,962 bytes

- 原证据 1,294,267,976 字节，108,812 文件、4,643 目录。口令及依赖目录排除，另扫 73,715 个非产品文件。本地与独立私有 NAS 全包及 113,455 个成员逐项读回。保留旧档和单独管理的测试凭据。所有原件及停止前缀可凭私有恢复索引复核。
- 69 个夹具和 12 个实跑域涉及的 162 个 PG 身份均确认停机。81/81 份 SQL 导出可离线读取。由 NAS 副本重查 12/12 份记录，另在独立临时 socket PG 恢复 12 个实跑库，48/48 个表摘要一致，核验库已停。首次离线候选副本路径含父目录段，被路径校验拦下，换用规范路径通过。
- 后续 `d38fdb3` 的重试反馈另计。P19 T4、P20 TO、P21 T1、P22 T3UE 实发摘要的 previous_error 为 87 次空、1 次字节超限、1 次输出截断。不能用这 89 条请求证明新增反馈。

All 113,455 members passed local and private NAS readback. Credentials and dependency trees were excluded. The recovery index retains the prior archives and identifies the stopped P17 prefix separately. All 162 recorded PostgreSQL identities were stopped. All 81 dumps were readable. Twelve offline inspections and twelve fresh isolated SQL imports matched, including all 48 table digests. The verification cluster was stopped. A noncanonical scratch path was rejected during the first offline candidate check and corrected before successful verification. None of the 89 summary requests across P19 T4 and P20–22 exercised the later retry feedback in `d38fdb3`.
