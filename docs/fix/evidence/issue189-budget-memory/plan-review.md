# #189 计划复核 / Plan review

[中文计划](../../fix_20261214_issue189_budget_memory.md) · [English plan](../../fix_20261214_issue189_budget_memory.en.md) · [索引 / Index](../../README.md) · [Issue](https://github.com/ExplodeCode6324/Secretary/issues/189)

## R1 · CHANGES_REQUIRED

2026-12-14 HKT · 独立本机 Claude Code / Independent local Claude Code · `ExplodeCode6324/Secretary` · `codex/issue189-budget-memory` → `main`

| 回执 / Receipt | 值 / Value |
| --- | --- |
| 基线 / Base | `2741799b6f9c2ea190dddd10bec0603bb1d92f8b` |
| R1 送审计划 / Reviewed plan | `49f9a831ea4d97b9a95143a7b4b2204587ca23e8` |
| 私有原结论 SHA-256 / Private review digest | `41b3ccf2dbb25ecc4a947fabc0cf0c898689d9d9a55ace21a1c3b73b59596248` |
| 私有送审文本 SHA-256 / Private review input digest | `e69dde620e6b51acadb9b557ac448dd06bec812ec9f851bbc506f60473ddaeea` |

**实际审阅 / Actual scope.** R1 阅读完整英文计划，抽查中文四处术语及索引，按九项验收审阅。核查 Core `budget`、`model`、`transport`、`provider-usage`、`context-projection`、`context-assembly`，抽查 `main-loop`、`settings`、`settings-memory`、`alignment-judgment`、`request-evidence`、`input-projection`，搜索预算、恢复身份、输出量和 4096 的调用点。核 Pi 的 OpenAI completions 与 simple options、#125 计划/发送/报告和角色表、#145/#144/#127 环境配置、离线头部断言、诊断合同、文档及翻译文件存在性、package、Verify 与复核流程。两项必须修订，涉及验收 2、7、9。其余设计无阻塞，验收 8 仍待读取器验证。

R1 read the English plan, spot-checked four Chinese terms and the index, and assessed all nine criteria. The reviewer read or sampled the Core files listed above, searched for budget, recovery key, output and 4096 call sites, and checked Pi completions and simple options, the #125 plan, wire, report and role table, environment settings for #145/#144/#127, offline header assertions, diagnostics, presence of current docs and translations, package scripts, Verify and review workflow. Two required changes affect criteria 2, 7 and 9. Other design items had no blocker. Criterion 8 still needs a consumer check.

R1 只读，不参与调度或编码。未运行命令、测试或 CI，未访问网络、外部产品说明和 benchmark 仓库，未独立核实完整提交及 Pi 版本。修订者另用 Git 核对送审 HEAD 与基线的 `src` 树均为 `5cbb513afb10b84e15912ca1f088fc7ba3e312a3`、Pi 子模块为 `16787ad5b2dc748047f314ca1bfe7708f30f54f3`。私有原件清单六项 SHA-256 复核通过，未公开原始会话。

The read-only reviewer neither coordinated nor coded. No shell, tests, CI, network, external product documentation or benchmark repository inspection. Full commit and Pi identity were outside that review. The revising author separately checked both source trees and the Pi submodule via Git at the hashes above and verified all six private manifest entries. Raw sessions remain private.

### 意见与处置 / Findings and dispositions

| 项 | 修订及理由 | Revision and rationale |
| --- | --- | --- |
| M1 | 采纳。A 明确未传 `maxTokens` 时按实际角色取首轮请求。I 用通用、Main、Task 三个不同额度，逐处对照预检、压力、裁剪、续读、退出、概览与最终值，防止继续按 4096 预估。 | Accepted. A resolves defaults by role. I checks distinct generic, Main and Task amounts across preflight, pressure, crop, tool continuation, exit, overview and send to expose stale 4096 estimates. |
| M2 | 采纳。首轮记忆头影响定向范围外的断言。I 在 K 冻结及付费探针前通过一次隔离 `npm run verify`。失败先定向修复。未将建议的提前托管 PR CI 设为前置，现行流程先独立复核本地实现再提交 PR。 | Accepted. Header changes reach other fixtures. One isolated full verify must pass before freeze or paid probes. Focus repairs first. Early hosted PR CI stays optional under the local implementation review sequence. |
| O1 | 采纳。逐变量列明上限继承与请求回退，提醒 Main 上限影响未覆盖的辅助角色。 | Accepted. Separate inherited ceilings and request fallbacks, including the effect of Main's ceiling on other roles. |
| O2 | 采纳。区分应用升级拒绝、空闲升级、非 Main 旧键和 K 同版恢复。无布局标识的旧轮重放限单元级，避免绕过 Settings。 | Accepted. Distinguish refused and idle upgrades, old non-Main slots and K replay. Keep missing-marker legacy replay at unit level to preserve Settings safeguards. |
| O3 | 采纳。Pi 可在 DeepSeek 分支之后追加预算字段。核对 low 实际映射，拒绝全部已知硬限字段及别名。 | Accepted. Pi may append a budget after its DeepSeek branch. Verify the low mapping and reject all known hard-limit names. |
| O4 | 采纳。分六类解释首差，跨轮移除旧头可以先于新记忆位置改变前缀。 | Accepted. Six comparison types distinguish cross-turn removal at the old boundary from a memory-only change. |
| O5 | 采纳。摘要按重试额度装箱，对齐行上限与额度关联，记录分段差异。 | Accepted. Account for summary packing at retry size and alignment row limits. |
| O6 | 采纳。两条 Log 工具路径均作确定性验证，线上只记实际发生的路径。 | Accepted. Exercise both Log tools deterministically and credit actual live observations separately. |
| O7 | 采纳实测预留差异的建议。不能仅凭省略 tools 断言少留 4096。`budget.ts` 的 `effectiveTools` 回读 Pi `getCurrentTools`，系统消息的增删声明也生效。I 按实际工具集核值，不另改预留策略。 | Accepted measurement of reserve differences. Omitting tools alone cannot prove a missing 4096 reserve. Pi replays tool deltas from system messages. I compares actual resolved tool sets without changing reserve policy. |

本轮仅修订计划并送回独立复核。无产品实施、功能验证、付费派发、CI 或终审结论。 / Plan revision for independent re-review only. No product implementation, functional verification, paid dispatch, CI or final acceptance verdict.

## R2 · PASS

2026-12-14 HKT · 独立本机 Claude Code / Independent local Claude Code · `codex/issue189-budget-memory` → `main` · 复审提交 / Reviewed commit `61b8bf23eb46eb0e33246cd7a4d0cc6e21d1e72e` · 前轮 / R1 `49f9a831ea4d97b9a95143a7b4b2204587ca23e8`

**结论 / Verdict.** M1、M2 已解决，O1–O7 处置充分，计划阶段无遗留阻塞。R2 复算 Main 与 Task 离线样例的可用输入为 82,712、84,760，确认工具预留差异需按真实工具集衡量。维持同一 K 交接 #125 的顺序。本次只通过计划，预算一致性实测、K 放行、五角色载荷、读取器兼容、自然退出及重启回源仍待执行验证。

Both mandatory findings were resolved and all seven optional items adequately addressed. No plan blockers remain. R2 recalculated usable input at 82,712 for Main and 84,760 for Task in the offline example and confirmed that reserve differences depend on the actual tools. The same K goes to #125. This verdict covers planning only. Budget parity, K admission, five-role payloads, reader compatibility, natural exit and post-restart retrieval still require evidence.

**实际范围 / Actual scope.** R2 阅读完整英文计划和 R1 至 R2 的差异，含中文改动、索引和本记录。复查 `budget.ts`、`transport.ts`、`model.ts`、`maintenance-repair.ts`、`alignment-judgment.ts` 的相关片段、package 脚本、预算调用点及 Pi 的思考预算和档位映射。仅用只读检索，未通读中文全文、核实生成目录中的 low 值或访问 benchmark、外部文档、私有材料。未用 Git、运行测试或 CI，未参与调度和实施。

R2 read the full English plan and the revision diff, including Chinese changes, the index and R1 record. Targeted checks covered the files above, package scripts, budget call sites and Pi thinking controls and level mappings. Read-only review excluded the full Chinese text, generated low mapping value, benchmark repository, external docs, private materials, Git, tests and CI. The reviewer had no coordination or implementation role.

| 非阻塞意见 | 处置 | Disposition |
| --- | --- | --- |
| N1 | 采纳。若放行失败，分组修复和定向复测后，最终替换候选 K 同样须在隔离环境完整通过 `npm run verify`，再冻结并开始任何付费派发，含探针。 | Accepted. After grouped repairs and focused retests, the final replacement K must also pass the full isolated `npm run verify` before freezing or any paid dispatch, including probes. |
| N2 | 采纳。I 在读取器回执中逐角色列明概览 `configured_budget` 与 `secretary/budget.ts` 所比对的空输入预算深比较结果。若拒读或误读，按计划交 X 最小适配并复验。 | Accepted. I records the per-role deep comparison between overview `configured_budget` and the empty-input budget checked by `secretary/budget.ts`. Rejection or misinterpretation triggers focused X adaptation and revalidation. |
| N3 | 中文句号后多余空格不影响语义或执行。保留已审计划原样。 | Extra spaces after Chinese punctuation have no semantic or execution impact. Keep the reviewed plan unchanged. |

记录者另用 Git 核对复审提交及父提交，并回读核验私有清单 6/6。R2 原结论 SHA-256 `944782e6fc14f263892b6c6b38a56f65b7887ecb46aadcb08f32c8d34925f111`，送审文本 SHA-256 `7437533d938750216b75b8125ea31498dfb223e1466fcf15cf4e9f30bec80f16`。 / The recorder separately verified the reviewed commit and parent through Git and checked all six private manifest entries. The digests above identify the review and its input respectively.
