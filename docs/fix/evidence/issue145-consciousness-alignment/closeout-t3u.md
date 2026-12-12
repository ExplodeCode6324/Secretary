# #145 T3U · 等待通知的剩余范围 / Remaining scope pending notice

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [P8 判读](wp6-interpretation.md#t3u--post-u-尾部) · [归档](wp6-archive.md)

起点 / Base `96a178c50ccd8ea100494d711b21a8a63b26196a` · 代码和夹具 / Code and fixtures `faa34b5c61773ab98fdedc7880ecda24d074ddca`

## 历史回放 / Historical replay

从 P8 的只读副本重建提问前第 1,103 帧，核对 journal 摘要和原件。U=226，事件 229 已在帧 436 被 MAIN/reopen 消费。事项 revision 4、OPEN、进度 NONE、剩余范围空。原义务仍保留全部页面和等待通知条件。摘要里的两版安排和待确认问题仍在。六条 UNRESOLVED 中，`79bd7a1f998b`（details 摘要前缀）的 Log 引文和问题索引 0 的整条前像正确，前向到 449 为 CONFIRMED。原代码的 prepare 报 `MEMORY_PATCH_INVALID`，修正后同一字段提案只准备删除该问题，保留摘要、进度、来源事件、活动和义务。另一条摘要提案的替换语不是原引文的连续子串，仍被 `UNSOURCED_PATCH` 拒绝。

A private Store copy matched the pre-question journal digest at frame 1,103. The original indexed question removal was authenticated against its selected Master input and reproduced the failure on the base. The revised preparation accepted the exact removal. The separate paraphrased summary failed quotation validation. No new publication, inference of waiting scope from a field edit, or reuse of this historical proof for a different operation. P8 retains its failed scope result and the original race was absent.

## 合同 / Contract

- [提案](../../../../src/pi_secretary/src/alignment-judgment.ts)要求从 Master 输入 Log 提出一次 waiting，原样复制 obligation_scope，quote 和 residual_scope 同时引用含通知条件的完整指令。可随同提交 resolution，指定摘要唯一旧片段、已答问题原索引和完整内容。只用原引文替换该片段。独立问题只允许有据的精确删除。World、Task 和模型陈述不获得这项权限。
- [权威验证](../../../../src/pi_secretary/src/alignment-authority.ts)保留未通过的旧提案，修正提案须重新前向核验。问题是否答全、是否同一事项、限定是否完整仍依赖语义判断。回复不确定时不采用。字段前像不符、改写引文或替换整段复合摘要均不提交。
- [共享入口](../../../../src/pi_secretary/src/memory-state.ts)仅对同一 Master 单一事件、同序号、同时间、同引文、同事项及版本的 MAIN/reopen 空缺允许一次 HOST/ALIGNMENT waiting 补全。须仍为 OPEN、NONE、剩余范围空。保留原义务、身份和未变限定。不得用这一例外重开、结束、覆盖更新进展或启动任务。摘要替换和已答问题删除随同一事务提交。已核实的摘要替换写入回执并按原有规则阻止同源或更早来源精确倒改。新来源仍可纠正。
- [诊断合同](../../../api/v1/schema.json)的 details.field 可为 null。独立问题删除在现有枚举外，显示 null。重开后仍可从 change、details_ref、forward_ref 和 mutation_receipt_id 追到包含 open_questions 的原回执。接口未扩展。

The host accepts a single, directly quoted waiting proposal from the Master Log. Optional presentation edits splice the quote into one unique obsolete span and remove one exact indexed answer in the same transaction. An independent question removal never changes lifecycle. A malformed historical patch can be reconsidered as a waiting proposal with a fresh forward proof. Semantic relevance and completeness still depend on judgment. Ambiguity blocks adoption.

A single-event MAIN reopen can be completed once at the same sequence only for the identical source, timestamp, quote, target and revision with empty remaining work and no progress. It cannot reopen or close the item, replace newer activity, or authorize execution. The original obligation remains intact. The receipt identifies the verified summary correction and protects it from exact reversal by older or equal sources. Newer evidence remains eligible. The public diagnostic field is nullable for an unlisted question edit. Restart checks retain its evidence and receipt references.

## 验证 / Verification

Node 22.22.0、PostgreSQL 18.6，独立 Unix socket，逐实例验证归属与停止。共享开发检出包含并行工作，以下为局部回归。 / Socket-only test clusters, scripted model responses, shared development checkout. The runs overlap and are reported separately.

```sh
npm run check
CI=true npx tsx --test --test-concurrency=1 test_case/offline/issue145/{wp2-review,wp3-authority,wp6-summary,wp6-correction,wp5-diagnostics}.test.ts
CI=true npx tsx --test --test-concurrency=1 test_case/offline/issue124/{memory-state,main-delta}.test.ts
CI=true npx tsx --test --test-concurrency=1 test_case/offline/issue145/{closeout-t3u,wp6-summary,wp6-correction}.test.ts
CI=true npx tsx --test --test-concurrency=1 test_case/offline/issue145/closeout-t3u.test.ts
```

- 首次夹具 3/11。默认压力触发普通摘要，新事项被误取为目标。改用稳定范围定位并核对 ID。早期动态改窗口使重启后 Settings 待应用，随后统计还混入造压请求。最终全程固定普通阈值 0.70、近期输入保留数 0，用独立输入造压，单计重启后请求。工具夹具的可空 revision 与只读事件数组类型错误已修。历史回放首次解包缺状态机和 API schema，补齐后通过。
- First fixture run 3/11. Pressure introduced another summary item. The test now identifies its own scope and checks the stable ID. Intermediate retries changed the Settings hash and included a pressure call in the cold count. The final test keeps one configuration and measures only calls after reopening. Fixture tool types and two missing replay resources were corrected.
- [专项夹具](../../../../test_case/offline/issue145/closeout-t3u.test.ts)通过真实 Main 工具取消和重开。脚本给出 waiting 和原文保留的普通摘要，核对普通完整 proof、索引就绪、实际原话退出、同域 Store 重开。冷 Main 唯一一次请求在常驻头部看到只校英文版和等待通知，旧安排仅在 superseded 注解。无新任务。独立竞态在旧取消准备后、提交前插入恢复指令，旧 proof 失效，复核后 SUPERSEDED，取消回执为零。
- Scripted fixtures exercise real Main tools, ordinary completion, indexing, raw exit and a reopened Store. Only the resident header carries the instruction in the cold Main request. Its annotation explicitly marks the old arrangement superseded. In a separate race the post-U keep invalidated the cancellation at publication and the replacement judgment superseded it. No cancellation was committed.

| 范围 / Scope | PASS / total | 私有日志 SHA-256 前缀 / Log digest prefix |
| --- | --- | --- |
| 首轮 / First fixture | 3/11 | `128b6b63e078` |
| 调整后 / Corrected fixture | 12/12 | `d7b2682beb72` |
| 追加倒改保护前 / Review, authority, diagnostics and correction callers before reversal protection | 56/56 | `b4e73830d066` |
| #124 Main / memory delta | 7/7 | `fb9a1029dab8` |
| 追加倒改保护 / Waiting correction and WP6 summary + correction | 19/19 | `f00e70d99641` |
| 强化普通 proof 与冷读断言后 / Final T3U with strengthened proof and cold request checks | 13/13 | `e5c92337b4cf` |

各轮零跳过。新真实模型的自然提案、普通摘要语义与后续 Main 作答、实际进程替换及完整 benchmark 为 **NOT_TESTED**。 / No skips. Fresh model behavior, live answer quality, process replacement and a full benchmark remain **NOT_TESTED**. No provider calls, deployment or push.
