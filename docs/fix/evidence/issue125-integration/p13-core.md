# #8 P13 · Core 局部验收 / Focused Core checks

2026-12-16 HKT · `codex/benchmark8-p13-hard-cap` → `main` · 基线 / Base `9977559226c5fee14f333d43dfecaa9ca1491d9b` · **集成复核待补 / Integrated review pending**

[现行超窗规则](../../fix_20261216_issue8_overflow.md) · [Current overflow rules](../../fix_20261216_issue8_overflow.en.md) · [共同窗口](../../fix_20261216_issue8_window.md) · [Shared window](../../fix_20261216_issue8_window.en.md)

## 当前规则与证据 / Current rules and evidence

Master 的 R3 指令取代原 35% 专有拒发与恢复规则。agy 对计划 `66ca62a` 作静态复核，PASS_PENDING_CI。保留普通整理与 60%/80% 触发。按可用输入计算，普通整理后不超过 30% 正常继续，超过 30% 至 35% 记录第一项超额，超过 35% 记录两项。历史预览不追加裁剪。只有待发 Main 完整请求仍超出可用预算时，先安全裁剪，仍高于 35% 时从最旧历史开始强裁。若裁后能放入预算，即使超过 35% 也继续。原 73728 小窗必须阻断的推论撤销。裁后仍超窗和完整性故障仍阻断。

Master’s R3 directive supersedes the original 35% refusal and related recovery rules. The agy static plan review of `66ca62a` returned PASS_PENDING_CI. Preserve ordinary compaction and 60%/80% triggers. After ordinary work, continue through 30% of usable input, record one excess above 30% through 35%, and both above 35%. A history preview never adds a cut. Only a full pending Main request that still exceeds usable input invokes recall-safe trimming, followed by forced removal of the oldest history if still above 35%. A request that fits proceeds even above 35%. This withdraws the earlier mandatory stop inference for the 73728 example. Remaining overflow and integrity errors still block dispatch.

强裁不要求逐条可召回。保留原件、权限、未决提案、失败与完整当轮，历史工具调用与结果整组处理。新 Main 提示要求按需自主查有权读取的 Log，承认部分原件可能不可读。S 在 `test_case/online/issue125/hard-exits.ts` 复核帧、超额和净裁剪量。去重前排除安全与强裁移出的输入，归属不明时自该帧起扣留同会话受影响的自然退出证明。B 读端与冻结由独立仓库记录。

Forced trimming does not require individual retrieval. Preserve originals, permissions, pending proposals, failures and the current turn. Treat historical tool calls and results as whole groups. New Main guidance directs autonomous retrieval from authorized Log sources when needed and acknowledges possible unavailability. S verifies frames, excesses and net savings in `test_case/online/issue125/hard-exits.ts`. Before deduplication, exclude both kinds of removals. An unattributed removal withholds affected ordinary exit credit in that session from its frame onward. The separate B repository tracks its own readers and freeze.

双方固定 `issue8-fixed-300000-v1`，不自动扩窗。只在现行模拟 cold 每册原 220 行后追加 110 无关行，保留原偏移、答案和正式投递。S 可用 272712，触发线 163628 与 218170。新提示转义后比 P12 增 190，静态示例 80711 + 190 = 80901，距 30% 的 81813 余 912，距 35% 的 95449 余 14548。取代计划中按 209 的估算。未回放旧题，不证明实服容量或实际触发。

Both arms use `issue8-fixed-300000-v1` without expansion. Only the current simulated cold case appends 110 unrelated rows after each original 220, preserving offsets, answers and formal deliveries. S has 272712 usable and triggers at 163628 and 218170. The new escaped prompt adds 190 over P12, superseding the original estimate of 209. The static example 80711 + 190 = 80901 leaves 912 to 81813 at 30% and 14548 to 95449 at 35%. No old question was replayed. Actual triggering and service capacity remain unverified.

### R3 局部合成验证 / R3 focused synthetic checks

`node --import tsx --test --test-concurrency=1 --test-name-pattern` 仅选定向用例，隔离环境禁网，索引水位用替身。分批验证，未在最终提交重跑行为测试。各包有重叠，禁止相加。 / Named selections ran offline in isolation with index doubles. Batches were separate, with no behavioral rerun on the final commit. Counts overlap across packages. Do not add them.

| 范围 / Scope | 证据与首错 / Evidence and first failures |
| --- | --- |
| A `973108c` → `c0606de` → `9eb6cf4` | 初缺 `basis`。3/7、3/4，修正恢复为空闲及误将两个轮次当作同轮的夹具，9/9。格式修正后单项 1/1。 / Missing `basis`, then 3/7 and 3/4. Corrected idle recovery and distinct turns in fixtures. Passed 9/9 and one affected case after formatting. |
| Host/S `d0e839a`、`c8fbbe1` | 首次 TS7022 与夹具目录 ENOENT 已修正。冒烟 5/5，回归 3/3，读证 3/3。无索引且摘要失败时 175130→68467，净裁 106663，仍高于 59642 但在 170408 内，模拟发送。仅当轮即 256467/143808 时零发。 / Corrected TS7022 and fixture path ENOENT. Smoke 5/5, regressions 3/3, reader 3/3. Without search and with a failed summary, 175130 fell by 106663 to 68467. It exceeded 59642 but fit 170408 and sent to the fixture. Current turn alone at 256467/143808 sent nothing. |
| T `d0e839a..feac951` | 8 个测试文件静态复核 R1 PASS_PENDING_CI。T 的 6 文件分批 30 项通过，Host 14、连续性 7、完整性与计量 3、取证 4、普通 2。两次首败均 3/4，纠正误认发布帧与重启时更换配置的假设，复验 1/1、2/2。 / R1 static review of eight test files PASS_PENDING_CI. The six-file T selection passed 30 distinct cases in batches covering Host 14, continuity 7, integrity and measurement 3, evidence 4 and ordinary paths 2. Two initial 3/4 batches misidentified the publication frame and assumed configuration changes on active restart. Focused reruns passed 1/1 and 2/2. |

P R3 复核 R1 怀疑滞后索引可进入安全裁剪。R2 结合 `selectHardCap` 的独立水位校验及逐帧零裁验证撤销该疑点，PASS_PENDING_CI。A R1 发现 `HANDLED` 的 `TIMER` 和 `failure_action` 轮次被误跳过，导致多裁答复。无索引和就绪索引各 0/2，`da1b4fe` 保留两类合法用户起点，修正只读数组夹具后 6/6。A R2 又复现含工具组时的过裁与保留轮次之后的答复失配。`cf548a3` 在选择和重放时保留原位置，逐段验证，达标后只处理未闭合的边界，避免继续消耗后续轮次。两项 0/2→2/2，含重复出现、伪造映射及重启的定向选择 9/9。A R3 静态复核确认两项均已解决，PASS_PENDING_CI。若前方已有孤立工具组，后续纯文本答复可能记入强裁组，输入归属不变。

The first Host review of R3 raised a stale-index concern. R2 withdrew it after verifying the independent watermark check in `selectHardCap` and frame validation of unchanged outcomes. Verdict PASS_PENDING_CI. A R1 found that skipping handled `TIMER` and `failure_action` turns caused excess reply removal. Initial tests failed 0/2 each with unavailable and ready search. `da1b4fe` preserves both valid turn starts. After correcting a readonly fixture array the selection passed 6/6. A R2 then reproduced both excessive removal before a tool group and a detached reply after a pinned turn. At `cf548a3` the selector and replay retain original positions, verify each surviving segment and close any open gap without consuming later turns after reaching the target. The two checks went from 0/2 to 2/2. The focused selection passed 9/9 including repeated occurrences, forged mappings and restart. A R3 closed both findings with PASS_PENDING_CI. An earlier orphaned tool group may cause a later plain reply to be recorded as forced, without changing input attribution.

检查范围限于候选配置。读端按 30% 判断普通目标。附件及 Settings 包装的强裁归属、无法归属用户项的完整端到端扣权未单独实证。 / Checks cover the candidate configuration. The reader assumes a 30% ordinary target. Forced attribution for attachments and Settings wrappers, and full end-to-end denial for unattributed users, lack dedicated evidence.

`cf548a31d48705ebbddbb8029d6925633c098881` 独立快照相对基线的 43 个变更 TS 文件通过严格 `tsc --noEmit` 和 `prettier --check`。`git diff --check`、`npm run docs:check`、`npm --offline ls --depth=0` 均通过。18 个直接依赖和两项标为 extraneous 的已安装包均匹配锁定版本。后续文档与完整 HEAD 独立复核另计。

At `cf548a31d48705ebbddbb8029d6925633c098881` all 43 changed TS files passed strict TypeScript and Prettier checks on an isolated snapshot. Diff, documentation and offline dependency checks passed. All 18 direct dependencies and two installations reported as extraneous matched their locked versions. Later documentation and independent review of the complete HEAD remain separate.

## 前版记录 / Previous revisions

[初版硬上限](../../fix_20261215_issue8_hard_cap.md) · [Original cap](../../fix_20261215_issue8_hard_cap.en.md) · [退出取证](../../fix_20261215_issue8_hard_proof.md) · [Evidence](../../fix_20261215_issue8_hard_proof.en.md) · [工具](../../fix_20261215_issue8_hard_tools.md) · [Tools](../../fix_20261215_issue8_hard_tools.en.md)

W01–12 原判不变。W12 严格预检 INCOMPLETE，S 18/34，P 未发。保留约束失败与 201247 超过 177712 的本地拒发。以下初版验证不代表 R3。 / W01–12 verdicts stand. Strict W12 was INCOMPLETE at S 18/34 with P unsent. Preserve the constraint failures and local refusal at 201247 against 177712. These earlier checks do not establish R3 behavior.

Claude Code 计划复核经硬上限 R1–R4、取证 R1–R3、工具 R1–R2 修订，分别以 PASS_PENDING_CI 结束。Claude 实施复核触及五小时限额后，Master 批准改用 agy。工具 R3 未收到材料，R4 补审通过。agy 窗口计划 R1 为 PASS_PENDING_CI。以下按包计数，样例有重叠，禁止相加。

Claude Code reviewed cap plans R1–R4, evidence R1–R3 and tools R1–R2 through PASS_PENDING_CI. Master approved switching to agy after Claude reached its five-hour limit during implementation review. Tool R3 lacked review materials. R4 completed the review. The agy window plan verdict was PASS_PENDING_CI in R1. Counts below overlap across packages. Do not add them.

| 范围 / Scope | 证据与首错 / Evidence and first failures |
| --- | --- |
| A `af294fa` → `787276e` → `4de2ea0` | 首测 1/3，预测与提交时间不同，改复用同一版本。R1 要求统一发布与重放读取、拒绝无主变更，修正后 7/7，R2 PASS_PENDING_CI。 / First 1/3 due to differing revision times. Reused one revision. R1 required one publication and replay reader and rejection of unbound changes. Then 7/7 and R2 PASS_PENDING_CI. |
| Host `7d496df`、`19472c3` | 主循环 3/3，摘要失败 4/4，回归 3/3，静态预算 2/2。修正循环返回类型与提示转义估值 208→209。R1 PASS_PENDING_CI。 / Main 3/3, failed summaries 4/4, regressions 3/3, static budgets 2/2. Corrected recursive return inference and escaped prompt estimate 208→209. R1 PASS_PENDING_CI. |
| [工具 / Tools](p13-tools.md) `e3cbc96` → `7d496df` → `080cb2a` | 首测 0/1，混合版本漏拒。恢复与缓存均重验授权，13/13，R4 PASS_PENDING_CI。 / First 0/1 for an accepted mixed version. Reauthorize recovery and cached pages. 13/13, R4 PASS_PENDING_CI. |
| T2 `787276e..bde24af` | 旧比较 0/5→4/5→5/5，补发布身份与头部位置。合成归档跨版 4/4。R1 PASS_PENDING_CI。 / Legacy checks 0/5→4/5→5/5 after fixing publication identity and header position. Synthetic cross-version 4/4. R1 PASS_PENDING_CI. |
| T1/T3 `8d90744`、`bcde78a`、`bc94f4e` | 原定向 22/22 含旧比较 5 项。R1 要求补前缀失效、完整性及双门槛恢复。纠正引用与正文比较后 7/7，R2 PASS_PENDING_CI。 / Initial 22/22 includes five legacy comparisons. R1 requested prefix invalidation, integrity and recovery across both limits. Corrected a reference vs body assertion, then 7/7. R2 PASS_PENDING_CI. |
| T4/E `e5f48e7` → `cbad46b` · W `e5b90f8` | 初版取证 2/2，准入与续作 6/6，格式首错为漏换行。窗口首轮 13/14 后 14/14。 / Synthetic evidence 2/2, admission and continuation 6/6. First format check missed a line wrap. Window 13/14 then 14/14. |
| E/W `aa3221b`、`f505302`、`feedc21` | SW R2 关闭 E R1 第二项漏审计及 SW R1 续作窗口绑定。E R2 收窄至 Settings 清图帧夹带裁剪，R3 关闭。两次 PASS_PENDING_CI。合并局部 18/18，见[记录](../../fix_20261216_issue8_window.md)。 / SW R2 closed E R1 item 2 on missing audits and SW R1 on continuation window binding. E R2 narrowed item 1 to a forged outcome during Settings reset. E R3 closed it. Both PASS_PENDING_CI. [Combined subset](../../fix_20261216_issue8_window.en.md) 18/18. |

文档 `cef66a6` 与初版证据 `e78710e` 静态复核 PASS_PENDING_CI。首次类型检查快照漏 #145 JSON，首次文档检查漏生成清单，补齐后通过。`063d580` 已同步 R3 召回提示与超窗规则，撤销旧版 Settings 解锁建议。Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` 未变。 / Static review of `cef66a6` and `e78710e` returned PASS_PENDING_CI. Initial static checks omitted #145 JSON from the snapshot and the generated documentation manifest. Both passed after restoration. `063d580` updates R3 recall and overflow guidance, superseding the earlier Settings recovery suggestion. Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` remains unchanged.

**NOT_TESTED** · 本修复侧未跑全测、CI、回环、真实检索、实发、预检或暂停的实验。仅来源会话 1215 在新 S 准确冻结后执行一次隔离 `simulate <new-label> cold 300000`，停域后双禁两读，验证 `checkCapacity`、`checkColdExit`、重启后不重驻和独立续作。缺证即停，旧封存不得移植。

The repair team ran no full suite, CI, loopback, real search, live dispatch, preflight or paused experiments. Only dispatch session 1215 may run one isolated cold fixture after the new S freeze. Require two matching reads after shutdown with target and judge disabled, capacity and ordinary exit checks, no reinstatement after restart and independent continuation. Withhold on missing proof. Never transplant prior seals.
