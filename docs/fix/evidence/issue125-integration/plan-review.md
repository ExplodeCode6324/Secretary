# #125 · 计划复核 / Plan review

[中文计划](../../fix_20261213_issue125_integration.md) · [English plan](../../fix_20261213_issue125_integration.en.md) · [索引 / Index](../../README.md)

## R1 · CHANGES_REQUIRED

2026-12-13 HKT · 独立本机 Claude Code / independent local Claude Code · Core `56579bda8b69ad8ed80b475fd33a21ca38885ec3` on `codex/issue125-integration` from `ecea5c2` → `main` · benchmark `8e2acce`. R2 已复核修订稿。 / R2 reviewed the revision.

**实际范围 / Material reviewed.** R1 阅读两版计划全文、索引中 #125 条目和 benchmark 的 [#7 组合记录](https://github.com/ExplodeCode6324/secretary-benchmark/blob/8e2acce86a8a8f69f33aa685336dab30d91c3a92/docs/fix/evidence/issue7-measurement/integration.md)全文。核对 #122、#123、#124/#147、#144、#145、#146、#129、#127 回执和 `test_case/online/issue127/oracle.ts` 存在。检查 Core `model.ts:204–249`、`app.ts:49–77`、`memory-alignment-schedule.ts`、`input-projection.ts:81–133`、`api/contracts.ts` 诊断 v4、ENVIRONMENT 生产者和调用方。仅只读跟踪文件，无私有材料、无测试或修改。

R1 read both plans, the #125 index row and the full #7 integration record. The reviewer confirmed the presence of the listed historical receipts and oracle and checked the indicated code, including ENVIRONMENT producers and consumers. Only tracked files were read. No private inspection, test execution or edits. R1 did not rerun the documentation check.

| 意见 / Finding | 处置与依据 / Disposition and rationale |
| --- | --- |
| B1 · 计费路径和停发条件不清，建议先证实仅扣余额。 / Ambiguous billing and stops. Require proof of balance-only charges before probing. | **部分采纳 / Partially accepted.** §5 固定本机 Hermes 同一 OpenCode 账户、原 Go 官方线路、DeepSeek V4.1 Flash。探针也可能扣费，前后及负载前核对可得用量/余额、独立回包与停发条件。Master 已授权现有余额及恢复后额度。[Go 官方说明](https://opencode.ai/docs/console/go/#usage-beyond-limits)允许原线路按现有配置切至余额。故不附加仅余额、精确扣费证明或禁用恢复额度的限制。不改账户设置或充值。 / Bind the existing account, route and model. Disclose possible probe cost, inspect available billing information before and after the probe and before workload, verify actual identities and stop on blocking conditions. Master authorized both existing funds and restored allowance. Go supports balance use on that route when already enabled. Decline extra balance-only or exact billing gates. No account changes or top-up. |
| B2 · ENVIRONMENT 退出合同及 #113 缺失。 / Missing ENVIRONMENT eligibility and #113 coverage. | **采纳 / Accepted.** A 仅考虑有可验证 Host 命令回执的普通文本，排除 Scope 操作通知、其他生产者、附件和失败动作。保留来源、历史回执、完整证明、检索、保护及恢复条件。合同取舍交 Master。加入 #113 三文件回归。 / Limit A to authenticated plain Host input with command receipts. Exclude Scope notifications, other producers, attachments and failure actions. Preserve authority, historical receipts, complete proofs, index, protection and recovery. Refer policy choices to Master. Add the three #113 suites. |
| B3 · D 与实际部署适用性不清。 / D versus deployment unclear. | **采纳 / Accepted.** 增加主机、隔离、线路、预算和周期对照，未核和差异路径交 #126 为 NOT_TESTED。 / Compare host, isolation, route, budgets and cadence. Hand off unverified and different deployment paths as NOT_TESTED. |

**建议 1–5 均采纳 / All five recommendations accepted.** 核验两份 ModelConfig 的 API、五角色与流归属。单列 Mac Seatbelt 和历史 [#177 Linux CI](https://github.com/ExplodeCode6324/Secretary/actions/runs/48570910200/job/149238356992)。标明 Master 本轮指定执行者。中英文均列五角色和至少一次完整静默检查。D、G 明列 A 变更后 E/F 完整链重新冻结与重测。

Check both adapters and the five roles on their actual streams. Separate Mac Seatbelt and historical Linux CI. Record Master's executor choice. Align the role list and at least one complete silent sweep in both languages. Require a new freeze and full E/F chains after changes to A in D and G.

**修订核对 / Revision checks.** 复核意见到达后，计划执行者另查 `main-loop.ts` 的输入拒绝及回执、`scope-import.ts` 和 `scope-import-invariants.ts` 的通知血缘、`attachment-form.ts`、`input-origin.ts`、`memory-summary.ts`、`maintenance-cycle.ts`、`input-projection.ts`、`memory-maintenance.ts`、`memory-extraction.ts`、`memory-alignment.ts`、`app.ts`、`model.ts`、benchmark v3 的 `secretary/worker.ts`、PR #177 的检查状态及官方说明。此为修订依据，不计入 R1 实际审阅范围。 / The plan executor separately checked these paths, the PR status and the provider documentation after R1. Those checks support the changes and are separate from R1 coverage. No implementation or model dispatch during this revision.

## R2 · PASS_PENDING_CI

2026-12-13 HKT · 独立本机 Claude Code / independent local Claude Code · Core `b76f7deea5795dfdea5ac3ca8d7fd9afd3df1bed` · 计划通过，允许进入实施。未审实施、CI 或发布。 / Plan accepted for implementation. Implementation, CI and release were outside this review.

**材料 / Scope.** 中英文计划全文、R1 处置、本轮索引行及原文退出合同。核对 `model.ts:204–264`、`app.ts:49–51`、`memory-alignment-schedule.ts:9–16`、`input-projection.ts:87–133,147–172,322–347,398–519`、`attachment-form.ts:342–389`、`main-loop.ts:120–198`、`scope-import.ts:113–144` 与 ENVIRONMENT 调用关系。确认所引证据、#113 三组、benchmark 的七组 v3 测试、两份配置样例和双语手册存在。未访问私有材料或修改文件，未运行测试、文档检查、差异检查或核对 CI。

R2 read both plans, the R1 dispositions, the index entry and the raw exit contract. It inspected the listed code and ENVIRONMENT callers. It verified the existence of referenced evidence, the three #113 suites, seven v3 suites, two example configs and both measurement manuals. No private access, edits, tests, documentation or diff checks, or CI verification.

**结论 / Findings.** R1 三项阻断均解除，五项建议已落实，无新增阻断。B1 保留同一路线余额与恢复额度及身份、账单和停发核验。B2 以普通接收回执和 HOST 事件区别 Scope 通知，符合可唯一识别的 HANDLED 合同，保护旧快照。B3 未核部署交 #126。 / All three blockers cleared and five recommendations addressed. No new blocker. B1 retains authorized balance and allowance with identity, billing and stop checks. B2 distinguishes accepted inputs from Scope notices under the uniquely identified HANDLED contract and preserves old snapshots. B3 hands unverified deployment conditions to #126.

| R2 非阻断建议 / Advisory | 采纳与核对 / Disposition |
| --- | --- |
| 1 · 预判 100k 两次退出 / Forecast two exits at 100k | [C](c.md) 预判 T4 第 3→5、7→9 步，模拟证实两处互不重叠的退出。另备四册清册。若真实压力不足，保留首轮并另冻结有意义的补充材料，保持 D 窗口与保护。 / C forecast and simulated two distinct T4 exits and prepared a separate four-volume workload. Preserve the first run and freeze additional meaningful material if needed. Keep the same window and protections. |
| 2 · 英文链接 / English link | D 改为[英文合同](../../../en/memory-and-prompts.md#removing-original-inputs-from-context-and-retrieving-history)。 / D linked the English contract. |
| 3 · 来源冲突 / Identity collisions | [A 用例](../../../../test_case/offline/issue125-projection/identity.test.ts)覆盖完整标签、无标签、摘要前缀、同文异源与破损标签。仅完整身份可参与退出。 / A tests complete, missing and damaged tags, summary prefixes and equal text from distinct sources. Only complete identity qualifies. |
| 4 · 补记复核 / Record review | D 补记本节、索引和双语计划。 / D updated this record, the index and both plans. |
