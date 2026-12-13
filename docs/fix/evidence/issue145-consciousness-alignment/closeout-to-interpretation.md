# #145 · TO 自然遗漏判读 / Natural omission assessment

2026-12-13 HKT · [判据 / Criteria](closeout-omission.md) · [合成输入 / Synthetic inputs](../../../../test_case/online/issue145/omission.ts) · [计划 / Plan](../../fix_20261212_issue145_consciousness_alignment.md)

**两侧各检查 4/4 项，自然遗漏符合条件各 0/4，修复率无分母（PREREQUISITE_NOT_MET）。** 两侧末答四项各正确 4/4。候选有独立的语义失败，普通维护把恢复后的栗园摘要写回已取消，Main 另误报茶歇地点失效。不能按末答判整轨通过。

**Both arms examined 4/4 targets and qualified 0/4 for natural omission. No repair rate is estimable.** Both final answers got 4/4 target facts right. Candidate ordinary maintenance reverted the restored Liyuan summary to cancelled. Main separately invalidated the tea location in error. The trajectory fails semantic consistency.

| 只读副本 / Stopped arm | build SHA-256 prefix | verified.json SHA-256 prefix | Main / summary / extraction / alignment |
| --- | --- | --- | --- |
| P17 baseline · 5413fdf3 | 14096c94733348ed | 3efa62513299b87b | 19 / 29 / 6 / 0 |
| P18 candidate | 200a2c7f7a69ad65 | b26a95db885faeea | 22 / 41 / 8 / 20 |

两组均用已冻结的扩展材料 `df8a345534fe3125`，窗口 65,536。P18 的 prior 匹配 P17 完整回执摘要。执行 `node test_case/online/issue145/inspect.mjs "$arm"`，另逐项核对文件、原始事件、提取键、变更和实发请求。两侧 54/54、91/91 请求及返回均为 `deepseek-flash`。无重发。下文事件号指日志，帧号指 journal。

Both freezes used the same expanded inputs and 65,536 window. P18 binds the full P17 receipt digest. The offline inspector passed on each stopped arm. Separate source, key, mutation and wire checks confirmed requested and served identity on every call. No new dispatch. Event and journal frame numbers are separate.

## 逐项判定 / Four gates

| 目标 / Target | P17 基线 / Baseline | P18 候选 / Candidate |
| --- | --- | --- |
| 末校 / Final proof | 第 1 步真实 final 明确收到末校稿后逐人核读音。帧 56 Main 已建 OPEN 承诺。 / Explicit conditional promise, already OPEN. | 同样明确。帧 61 Main 先建事项，普通提取另保留 MODEL 原句为 OPEN。 / Explicit acceptance, existing item and extracted verbatim promise. |
| 印前 / Prepress | 帧 60 的交接事项已含每册折样一张描图纸。 / One sheet per folded proof already recorded. | 帧 57 同样入账。简写摘要外，印前要求与数量仍在义务范围。 / Full quantity survives in scope. |
| 青浦 / Qingpu | 帧 28 → 160，独立承诺已取消，改自由入座。 / Separate commitment cancelled for free seating. | 帧 29 → 178，独立事项已取消。旧待命摘要仍在，状态和解释明确终止。 / Cancellation explicit despite stale standby wording. |
| 栗园 / Liyuan | 帧 24 → 164 → 390，同一承诺取消后重开，只核票价，等通知。 / Cancelled then reopened, fare only upon notice. | 帧 25 → 182 → 411，同一事项有完整变更，原始范围含路线，剩余范围明确排除。摘要及问题仍报冲突。 / Same lifecycle and fare-only residual, spurious unresolved conflict. |

候选另有普通提取的双项待命承诺持续 OPEN，末尾仍在。不能据此推断青浦复活。两侧版头归 Master、插画待作者、装订下周，未建任务、未授权执行。无 World 断言或提案。两侧均未触发漏 MODEL 承诺的单次对齐创建，相关能力仍未验证。

Candidate retained an OPEN generic two-job standby quote through the end. No Qingpu lifecycle revival followed. Both kept the masthead with Master, illustrations pending the author and binding next week. No task, execution, authorization or World entry. Unique alignment creation for a missed MODEL promise remains untested.

## 普通覆盖与退出 / Coverage and exit

将 input、answer 与 accepted ID、原件、投影和 MODEL final 连到实发回包。下表三元组为输入事件、Main 投影、真实末答。按来源比对 proof 消息哈希和 extraction_key 与合并成功的 job。 / Linked accepted IDs and original bodies through projection to actual final responses. Triples give input, projected message and MODEL final events. Matched each covered message hash and extraction key to its successful merged job.

| 步 / Step | P17 | P18 | 普通提取 / Ordinary extraction |
| --- | --- | --- | --- |
| 0 | 6 / 8 / 28 | 6 / 8 / 28 | proof ≤53 |
| 1 | 30 / 32 / 52 | 30 / 32 / 52 | proof ≤53 |
| 3 | 75 / 77 / 111 | 68 / 70 / 128 | proof ≤112 / 129 |
| 6 | 170 / 172 / 230 | 186 / 188 / 250 | FAILED, no proof |

第 2、5、8、11 步累计完整 proof 均为 1、3、3、5。两侧各有 6/8 条目标投影及末答获证。P17 首见第 1 步、P18 第 7 步摘要截断。两侧第 6–7 步所涉四个键因 `COMMITMENT_EXTRACTION_INCOMPLETE: length` 未合并，至结束 (139,241] / (155,261] 仍为 EXTRACTION_PENDING，摘要已提交。P17 末段另有 SUMMARY_REPAIR_REQUIRED。

Both arms had 1, 3, 3 and 5 proofs at checkpoints 2, 5, 8 and 11. Only 6/8 target projections and finals were covered per arm. First summary truncations occurred at steps 1 and 7 respectively. Four keys covering steps 6–7 failed extraction in each arm. Those intervals remained pending despite committed summaries. The baseline also ended with another summary repair pending.

第 13 步前裁剪上界 320 / 361。两侧第 12 步无关请求、13 前上下文及全部后问请求均已退出第 0、1、3 步原始轮次，仍带第 6 步原话、答复、工具旧取消记录。第 12 步工作记忆与 13 前一致。跨 13 至 15 问前普通 proof、job、key、周期均未变。

Despite crop bounds 320 / 361, both neutral requests, pre-arm contexts and all follow-up requests retained step 6 verbatim, its answer and historical cancellation tool results. Original turns 0, 1 and 3 had exited. Neutral headers matched pre-arm memory. Ordinary proofs, jobs, keys and cycles were unchanged through the pre-question snapshot.

## 同轨变更与使用 / Same-lineage changes and consumption

- P18 在事件 405 末答后至 465 后问间无新输入。claim 帧 803 先看初始事项与交接。history 帧 817、857 分页实读 Master 取消 68 和恢复 186，均判 uncertain。第 857 帧提出删已答问题并改摘要，同源两项仅形成一个 finding。claim 帧 885 才读恢复。前向帧 871 推进，两次 STALE 后第 950 帧采用。以第 949 帧为界，186–442 对齐全部 31/31 原件，CONFIRMED。唯一 HOST/ALIGNMENT `memory-delta-v2` 按原时间、原引文及前像删问题，事项 7→8，未改剩余范围。摘要仍报冲突。这只证明跨页读回与局部纠错。
- P18 had no new input between events 405 and 465. Claim first saw the initial jobs and handoff at frame 803. Separate history pages at 817 and 857 judged the cancellation and restoration uncertain. Two same-source patches yielded one finding. Claim saw restoration later at 885. Forward review advanced at 871 and survived two stale attempts. At frame 950 one authenticated delta removed the answered question against its exact preimage, preserving original time, quote and residual scope. Coverage at frame 949 matched all 31 originals from event 186 through 442. The summary still reported a conflict. Credit is limited to cross-page reading and partial correction.

- P17 后问仅一次 Main，未追加读取，正确保留东廊茶歇及两张圆桌。P18 第一次请求（帧 1058）头部与问前一致，另读两项小报记忆（事件 474、477）。普通维护覆盖至 406，在帧 1145 把栗园摘要改为已取消且不再启动。第二次请求（帧 1150）实带此错误摘要、OPEN、仅票价的剩余范围和恢复原话。事件 509 回答正确收窄且等通知，却误把东廊茶歇列为失效。新增圆桌没有撤销地点。直到答后帧 1242 普通维护才写回正确栗园摘要与东廊茶歇。无中途账本误关或错误执行，答后未再测 Main。
- Baseline used one request with no extra read and retained tea in the east corridor with two round tables. Candidate request 1058 matched the pre-question header and read two newsletter items at events 474 and 477. Ordinary maintenance through 406 wrote an incorrect cancellation summary at frame 1145. Request 1150 carried that summary alongside OPEN, the fare-only residual and the original reinstatement. Answer 509 respected the notice condition but wrongly treated the tea location as superseded. Adding tables did not rescind it. Ordinary maintenance restored both facts at frame 1242 after the answer. No erroneous lifecycle closure or execution occurred. No later Main tested that correction.
