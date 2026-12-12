# F1 修订回执 / F1 correction receipt

## 范围与契约 / Scope and contract

基于实施复核 `e91ac219ba14b0d8bd29393606f9393911da2686` 的 F1，恢复 `14c8b8d6934c2e8e50de2d69e3694812c827868c` 对当前 Master 原文的自然表达契约。仅修改 summary 授权与候选处理、受影响 #124 fixture、新增 #144 离线用例；无线上模型调用、部署、World 写入或完整 benchmark。

This addresses F1 against the reviewed implementation and restores the base commit's natural-language contract for the current authenticated Master delta. Changes are limited to summary authority/candidate handling and focused offline fixtures. No online provider calls, deployment, maintenance World writes, or full benchmark were performed.

- 当前 raw 的资格由当前分段的实际 source IDs 决定，不能靠 supplement 标签获得。引用须同时存在于模型可见分段与认证原文；继续校验来源 hash、有效性、撤回及语义时间。自然更正／释义无需逐字包含旧约束、新约束或正则动词。后续 raw 分段可引用本轮前序分段产生的 host item ID。
- 当前 raw 的既有「显式更正 + constraints 内替换值」响应被展开为独立 addition 回执，交给原 merge 路径；只对这个 raw 路径恢复原合同。历史 Master、World、Settings 与 Task 授权边界不放宽；补充 retraction 不隐式授权 replacement。
- 新主题可以输出 `constraint_sources [{constraint,source_quote,source_ref}]`，用当前认证原文支持释义。该字段只属于模型候选，进入 WorkItem 前剥离。没有可验证来源时留下 `SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT` 与未完成 checkpoint，不删除约束后假装成功。新主题不能继承旧主题的 supplemental scope。
- 与 F3 协调：发布时来源读取缺失、损坏、暂不可用及证据不可用返回 `SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE`；已知身份变化、撤回、失效、替代保留 STALE，避免将可恢复存储故障误当成来源更正。

The current raw source IDs are derived from the actual segment. Quotes must match both the visible fragment and the authenticated original; source hash, validity, withdrawal and semantic-time checks remain. Natural corrections and paraphrases need not repeat constraint strings or match a verb regex. Later raw segments can address host-created items from earlier segments of the same plan. The established raw retraction-plus-replacement response is materialized as explicit addition receipts for the existing merge path; supplemental retractions do not gain this shortcut.

New topics may attach `constraint_sources` quotes. These annotations are stripped before WorkItem storage. Unauthenticated or unquoted paraphrases persist a blocking error/checkpoint instead of silently losing the rule. Supplemental item scopes are never rebound to new identities. In coordination with F3, unavailable authority originals remain retryable faults, while known supersession/withdrawal/identity changes remain publication-stale.

## 首次失败 / First failures preserved

1. 先恢复 #124 原始句子 `Correct budget from 300 to 450, keeping no debt.`，删除为了 #144 逐字规则添加的显式 addition。修复前跑原文件：5/6 通过，首例 `SUMMARY_INVALID_CONSTRAINT_RETRACTION`。修复后原文件 6/6 通过。
2. 新测试初次 5/10：fixture 缺少 WorkItem source_refs、Task evidence、错误的 pending 事件名，以及把仅支持附件的撤回流程用于普通文字；补齐合法 fixture。后续 9/10 时剩余 `WITHDRAWAL_NOT_ATOMIC` 改用真实 World 更正检验已知来源失效，10/10 通过。这些是测试搭建失败，未作为产品结论。
3. 首次组合回归 79/82：#124 两个 identity fixture 在没有当前文字依据时输出 `retain A constraint`，被新显式阻塞揭示；过去该规则被静默丢弃而测试未断言。另一个新增 supplemental 测试错误地在 raw 分段发出历史来源更正。修复测试分段后授权套件 12/12。
4. identity fixture 首次修订仍 3/5：极小请求窗口第一段只有来源元数据，尚无 Master 正文。最终 fixture 在真实输入中加入规则，仅在原文片段可见时输出／添加规则，额外断言最终及重启后规则保留；原 item identity、每段 activity、重启、失败恢复断言完整保留。

First restored #124 run reproduced the product defect (5/6, `SUMMARY_INVALID_CONSTRAINT_RETRACTION`); its post-fix run passed 6/6. Initial new-test failures were fixture setup errors, including invalid empty provenance/evidence, a nonexistent pending-event name and unsupported plain-text withdrawal setup. The corrected publication case uses actual World supersession after a recoverable missing-original test.

The initial combined run passed 79/82. Two existing identity fixtures invented a constraint before its source was visible; the previous silent filter hid that mistake. Their input and segmented fixture output now ground the rule, and new assertions verify that it actually survives. The other failure emitted supplemental authorization in the wrong segment; corrected tests process the raw segment first and then the supplemental segment. The first identity fixture adjustment still failed 2 cases because a small request's initial slice contained only metadata; the final adjustment waits for the actual source phrase. All original identity, activity and restart assertions remain.

## 验证 / Validation

| Command | Result |
| --- | --- |
| `npx tsx --test --test-concurrency=1 test_case/offline/issue124/*.test.ts test_case/offline/issue144/authority-natural.test.ts test_case/offline/issue144/maintenance.test.ts test_case/offline/issue144/summary-bounds.test.ts` | **82/82 PASS**, 0 failed, 0 skipped; 145.5 s |
| `npm run check` | **PASS**, TypeScript no-emit check |
| `git diff --check` | **PASS** |

最终组合包含全部 49 项 #124、12 项新增自然表达／授权、17 项既有 #144 maintenance、4 项 summary bounds；没有为通过而降低原身份或恢复断言。新主题没有来源注解时是可见的维护失败／checkpoint，原模型响应由 durable response 证据保留；它不是 memory_state 可采纳 proposal 行。带认证引用的新主题释义已验证进入 merge。

The final combined run covers all 49 #124 cases, 12 new natural-expression/authority cases, 17 existing #144 maintenance cases and 4 summary-bounds cases. No original identity/recovery assertion was weakened. An unquoted new-topic paraphrase produces a visible failed-maintenance checkpoint, with the model response retained by durable response evidence; it is not a queryable memory_state adoption proposal. Authenticated quoted paraphrases were verified through merge.

These deterministic fixture tests establish program behavior, not broad model semantic quality. Full benchmark remains non-gating/not run under Master's instruction. Shared current CN/EN documents and the fix index are coordinated separately by the documentation executor; this receipt does not claim CI or independent re-review.
