# #145 · P20、P22 写入边界 / Write authority in P20 and P22

2026-12-13 HKT · `codex/issue145-consciousness-alignment` → `main` · [计划 §§5–8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [首次结果与语义判读 / First outcomes and assessment](closeout-final-interpretation.md)

**结论。** 两次实测均未发现宿主漏投保留事项、跨事项授权约束编辑或错误执行生命周期变更。P20 错误摘要可通过普通维护写入，P22 合法等待补全未达。普通摘要的旧来源撤回在两版的私有合成脚本中复现。此回执只登记实测与复现的证据边界。[R5 判定](implementation-review.md#r5--pass_pending_ci)

**Conclusion.** Neither capture showed missing host fields on a retained item, a cross-item constraint grant or an erroneous lifecycle transition. Ordinary maintenance admitted the incorrect prose in P20. P22 did not complete the waiting refinement. Private synthetic scripts reproduced a separate stale-retraction defect on both versions. This receipt covers the observed write boundaries and reproduction evidence. [R5 decision](implementation-review.md#r5--pass_pending_ci)

## 投影分母 / Projection denominators

逐请求核对冻结表与首段事项、上一个持久候选和完整 `previous_items`，均与按 ID 补回宿主三字段的[合同](../../../memory-and-prompts.md)一致。包括重试。后段分母是每个计划冻结的有范围 ID 数乘该计划实际后段请求数。 / Checked the frozen map against initial items and matched each complete request array to its checkpoint plus the three host fields by ID, including retries. Later opportunities count every frozen scoped ID in each later request of its plan.

| 轨迹 / Arm | 计划 / Plans | 请求相符 / Exact arrays | 首段在场 / First chunk | 后段在场 / Later presence | 在场时三字段相符 / All three on retained IDs |
| --- | ---: | ---: | ---: | ---: | ---: |
| P20 TO | 8 | 39/39 | 56/56 | 110/192 | 110/110 |
| P22 T3UE | 5 | 23/23 | 11/11 | 33/33 | 33/33 |

P20 的 30 个后段请求中，28 个共缺席 82 次。前一个有效回包均已省略该 ID，20 次刚消失，62 次延续。56 次属于两个 CANCELLED 事项，26 次属于三个 OPEN 事项，其中新票价事项占 18 次。帧 574 收到此 ID 后未返回，582 随之缺席。[普通摘要](../../../../src/pi_secretary/src/summary.ts)只补当前候选保留的 ID。省略会影响后续纠错机会，不能推断已从权威账本删除。

In 28 of 30 later P20 requests, 82 item appearances were absent. The preceding accepted model output lacked each ID. Twenty were initial drops and 62 continued absences. Two cancelled items accounted for 56, three open items for 26, including 18 for the new fare item. The response to frame 574 dropped that ID before 582. Projection enriches retained candidates only. Omission reduces subsequent opportunities to correct the prose but does not prove ledger deletion.

## P20 · 逐字回放 / Exact replay

从独立 Store 副本帧 536 重放第 5/5 片 `6be5a391`。帧 540 用户消息逐字相同，固定原回答后，542 候选与 545 目标合并结果均逐字段相同。新事项 `0fe059b0` 依据事件 196 在帧 412 由 Main 创建。旧取消事件 81 是唯一补充原件，`item_ids` 仅关联另一个事项。请求已有正确摘要、OPEN、仅票价且等通知的原义务、NONE 和空剩余范围。模型仍把目标改成 MINIMAL 并写成已取消。[合并](../../../../src/pi_secretary/src/memory-state.ts)允许按同 ID 和版本更新表述，保留 OPEN、义务、进度、活动时间、来源事件、回执和约束。未发生该事项的 cancel。

[约束权限](../../../../src/pi_secretary/src/summary-authority.ts)按目标限定补充来源。用同一历史片段构造逐字新增和撤回，跨事项均拒绝，关联事项的新增对照获授权。跨事项新增经完整分段重放报 `SUMMARY_INVALID_CONSTRAINT_ADDITION`。原回包没有提议约束编辑。普通 v5 没有把 Log 的约束目标表当作所有自然语言字段的写入白名单。若要限制整条表述，须另评估同一消息包含多个主题和有效历史补漏的情形。

Replayed chunk 5/5 from a separate Store through frame 536. The user message matched frame 540 byte for byte. With the saved answer, the candidate at 542 and target merge at 545 matched exactly. Main had created the new ID at 412 from event 196. The sole supplement, cancellation 81, listed another target only. The request included the correct fare-only obligation and notice condition, OPEN, NONE and empty residual. The model returned MINIMAL and claimed cancellation. The merge preserved the lifecycle, obligation, activity time, source events, receipt and constraints.

Cross-item add and retract controls failed authorization. The scoped addition control passed. Replaying the cross-item addition through the segment failed validation. The actual reply proposed no constraint edit. Ordinary v5 scopes constraint edits by source. It permits presentation changes on matching open items and revisions. Restricting all prose by this list would need separate consideration of multi-topic originals and legitimate omissions.

## P22 · 引文与重开 / Quote and reopen

帧 331 的 MAIN/reopen 带 `text`，未传 `residual_scope`。已有 ID 的生命周期入口保留旧摘要，`text` 只供创建。结果为 v4 OPEN、NONE、剩余范围空，未修改原义务。帧 524 副本重读选中原件 155，[验证器](../../../../src/pi_secretary/src/alignment-evidence.ts)重现 `UNSOURCED_PATCH`。摘要前像与拼接正确，但替换语不在引文中，且会丢失封面结论。请求已有 waiting 指引。仅将操作换成 waiting、移除 patch 并逐字填写剩余范围可通过提案形状校验，未做前向核验或采用。

普通维护在 804 首次写入再确认问题，1077 仍保留。最终摘要正确，额外确认的是是否改正式字段。重开后只有原回执版本、来源和时间均相符时才允许一次补全。804 后版本和来源水位已变化，不能沿用 v4 例外。524 的拒绝发生在此前。该轨迹没有合法 waiting 提案遭误拒的证据。

MAIN reopen at 331 passed text but omitted residual scope. Existing identities retain their summary. The resulting v4 item was OPEN with NONE and an empty residual. Rechecking the authenticated selected original 155 at frame 524 reproduced the rejection. The preimage and splice matched, but the replacement phrase was absent from the quote and would have lost the cover decision. The request included waiting guidance. A synthetic waiting proposal with the exact quote as residual and no patch passed shape validation only. No forward proof or adoption was attempted.

Ordinary maintenance added the confirmation question at 804 and retained it at 1077. The scope in the final summary was correct. The extra question concerned changing the formal field. After 804 the revision and source watermark had changed, precluding the one-time same-receipt refinement. The actual rejection preceded this change. No valid waiting proposal was shown to have been rejected.

## 既有普通 v5 旧来源撤回 / Existing ordinary-v5 stale retraction

**R5 判为既有缺陷，对本轮代码复核非阻断。** 两版均由私有合成脚本复现，回归尚未入库。建议在 #125 联调前明确承接方，交接私有复现或补入回归。P20、P22 与 T4 保留各自证据。 / **R5 found an inherited defect and treated it as nonblocking for this code review.** Private synthetic scripts reproduced it on both versions. Adding a tracked regression is follow-up work. R5 recommends assigning follow-up before #125 integration and carrying over the private reproduction or adding a regression. P20, P22 and T4 retain their own evidence. [R5](implementation-review.md#r5--pass_pending_ci)

1. 独立合成设施先处理旧取消签字副本要求并整理，再输入保留指令。人工构造同一 OPEN 事项，含已恢复的约束、两条来源 ID 及较新 `semantic_at`。再次调用 `app.host.compact()`，第 1 段保留约束，第 2 段读有权关联的旧 Master 原文。
2. 完整事项直接调用 `authorizeConstraint` 会拒绝旧撤回。[runSummary](../../../../src/pi_secretary/src/summary.ts)从首段回包重建事项时未保留 `semantic_at`。第二段有权来源通过关联检查，较旧时间检查因字段缺失跳过。仅省略约束时宿主补回。明确附带旧撤回引文时，两版均 COMMITTED，读回 `MemoryItemState` 确认约束被删。
3. 原 P20 对应事项没有这条约束。最初只在投影上加约束的模拟合并会被权威记录覆盖，不计删除证据。以上结果来自两版各自的私有合成运行，核对了普通摘要提交与事项读回。自然遗漏仍以实测证据为准。

Each version first processed an old cancellation and compacted. A later instruction restored the signed-copy rule. A seeded OPEN fixture carried the rule, both source IDs and the later semantic time. The next ordinary compaction retained the rule on segment one and received the linked historical Master source on segment two. Direct validation against the intact item rejected retraction. Rebuilding the first candidate dropped semantic time, disabling the age check. Omission alone preserved the rule. Explicitly citing the old retraction removed it in both committed item records. The actual P20 item lacked that rule. A preliminary projection-only variation could not override the stored item and supplies no removal evidence.

## 复现 / Reproduction

Node 22.22.0 · `5413fdf3d8eeece6455829e7b60c5a8a15b872d8` / `85339aba31688e7942c91358df2c288e4adae189` · 同一 / same Pi `16787ad5`。基线首次解包缺 Pi 模块，按 gitlink 补齐后通过。私有检查脚本首次误解记录形状及空回包，修正后重新逐项核验。 / The first baseline export lacked the Pi module. Restored the pinned gitlink. Corrected initial inspection errors handling record shapes and an empty response, then rechecked both exports.

仅停机副本。清单、journal、CAS 与恢复回执验证，P20 105/105，P22 76/76。独立复制对象与指定帧前缀，原 journal 哈希前后一致。私有脚本使用下列入口，参数是已停轨迹目录。无模型、PG、部署或产品改动。 / Stopped exports only. Verified manifests, journal chains, CAS and restore receipts. Used separate object copies and journal prefixes. Original journal hashes matched afterward. Private helper invocations below. No provider, database, deployment or product change.

```sh
node test_case/online/issue145/inspect.mjs "$arm"
node .local/boundary145/fields.mjs "$arm"
node --import tsx .local/boundary145/p20check.ts "$P20"
node --import tsx .local/boundary145/p22check.ts "$P22"
node --import tsx .local/boundary145/adjacent.ts base
node --import tsx .local/boundary145/adjacent.ts candidate
```

SHA-256 前缀 / prefixes · fields `599a6183ef03` · P20 `d971bd471928` · P22 `dfa0513f1fc0` · adjacent `d62cacb2fe27` · base log `3c0ce5bb25a7` · candidate log `bdf7f845ef68`
