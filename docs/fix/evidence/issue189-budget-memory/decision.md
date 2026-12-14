# #189 新配置切换决定与 I1 交接 / Configuration cutover decision and I1 handoff

2026-12-14 HKT · `ExplodeCode6324/Secretary` · `codex/issue189-budget-memory` → `main`

[中文计划](../../fix_20261214_issue189_budget_memory.md) · [English plan](../../fix_20261214_issue189_budget_memory.en.md) · [#189](https://github.com/ExplodeCode6324/Secretary/issues/189) · [R2](plan-review.md) · [S](s.md) · [A](a.md) · [B](b.md)

## Master 决定

Master 在实施中明确「不做兼容处理，本次修完之后以新的配置为准」。该决定覆盖 #189 原要求及独立 R2 所审 `61b8bf2` 中有关旧变量继承、旧逻辑键重建、旧活动布局重放和现役读取器双轨的条款。[计划与复核记录](plan-review.md)保留当时的正文与结论。其他验收项和实测前放行条件继续适用。

- 五角色的新变量和本角色默认值是生成请求配置的唯一入口。所有 `SECRETARY_MAX_OUTPUT_TOKENS`、`SECRETARY_COMPACTION_OUTPUT_TOKENS`、`SECRETARY_COMPACTION_RETRY_OUTPUT_TOKENS` 均须移除，空值及新旧混设同样以 `BUDGET_CONFIG_RETIRED` 拒绝。角色窗口、输入及输出上限仍按现行角色继承解析。参见[配置](../../../memory-and-prompts.md#容量与配置)和 [A](a.md)。
- 在途请求必须满足新策略、业务槽位和请求存档一致性。活动 Main 还须通过布局 2、领取和检查点校验。缺少新绑定或结果未明时保留原槽和证据，禁止猜键、换槽、改写冻结请求或重发。已保存且通过核验的同策略响应从本地恢复。升级前先在已备份数据域用原代码和实际模型、数据库配置完成或对账，保持 `SETTINGS_UPGRADE_REQUIRES_IDLE_MAIN`、`SETTINGS_RECOVERY_REQUIRES_ORIGINAL_RUNTIME` 的门禁。回退时使用升级前成套快照与对应运行环境。参见 [B](b.md) 和[运行手册](../../../operations.md#备份与升级)。
- 已完成的旧数据、原始 journal/CAS、私有在途记录、历史脚本结果与已封存材料保持原样。旧 v1/v2 工作记忆头只在完成历史的投影阶段按属主、版本、散列或经核验的历史证据识别。同文真实 Input 保留。历史 v3/v4 诊断按当时记录和版本读取。此读取规则只供历史解释，活动请求须走新配置与布局。
- [benchmark #7](https://github.com/ExplodeCode6324/secretary-benchmark/issues/7) 现役 reader 单轨读取新策略，包含五角色预算和 Main 布局 2。旧冻结证据保留原读取版本。X 本地代码为 `03b1db26815c5ba5aea878db1d0b593b1d458e02`，交接为 `7e6737556f5c3acc8e263b663ec6fe9ca9147474`。旧 pin 的对照为 15/16，唯一失败 `S_POLICY_VERSION`。对冻结 Core K 的验证和 pin 更新待后续集成。[benchmark PR #13](https://github.com/ExplodeCode6324/secretary-benchmark/pull/13) 与 pin 交接单独办理。

## I1 配置迁移与首次失败

I1 为 `f2f1da37366ee516321683a12c4736d6c5362d3f`。将现行定向测试和线上驱动切到角色变量，包括 #84、#91、#124、#127、#144、#145、#147 的受影响入口和 API v1 工作负载。在共享的 #127 运行条件中，只抬高 Summary 首档。对齐诊断允许列出的配置和恢复错误码公开出现，私有异常细节不进入诊断。

首个 #94 分类审计 0/1，原错误为 `Unclassified admission code BUDGET_CONFIG_RETIRED`。修正 [TUI 准入拒绝名单](../../../../src/pi_secretary/src/tui/delivery.ts)，加入该错误与三项推理配置拒绝，并扩展 [#94 审计](../../../../test_case/offline/issue94/admission-audit.test.ts) 的预算函数扫描。直接拒绝保留未发送图像和文本材料。修复后的审计计入 58/58，专门交付集覆盖拒绝分类与不确定发送。

| 离线分组                                                                 | 结果                             |
| ------------------------------------------------------------------------ | -------------------------------- |
| Core 受影响回归，含 #94 审计和独立 PostgreSQL 场景                       | 58/58                            |
| 角色预算、Pi 请求及 Settings 定向回归                                    | 12/12                            |
| TUI 图像交付与拒绝分类                                                   | 7/7                              |
| #127 工作负载档位、对齐诊断与 #84 适配器                                 | 20/20                            |
| `test-api-v1-live.ts`、`test-api-v1-artifacts-live.ts` 的 `--self-check` | 2/2，通过且各 0 次 provider 派发 |

TAP 四组使用 `node --import tsx --test --test-concurrency=1`，无跳过。I4 在空环境中复查两个自检，均通过。文件和用例部分重叠，分组数字不可相加。原 TAP、首错与隔离复测日志留在私有 I1 记录。本决策与 I1 记录未包含阶段 C 实测。完整 `npm run verify`、冻结 K、现役 reader 同 K 的核验、真实自然退出与重启回源均由后续阶段记录。

I4 同步现行双语配置、请求布局、诊断/API、数据模型与运维说明。`npm run docs:check` 通过（812 个 Markdown 文件，6520 个本地链接），两次 `npm run docs:generate` 重跑的 297 个生成文件 SHA-256 均一致。决策记录 Prettier 和文档 `git diff --check` 均通过。

## Master's decision

During implementation Master directed the cutover to the new configuration without a compatibility path. This supersedes the provisions in #189 and R2's reviewed `61b8bf2` for retired-variable fallback, legacy key reconstruction, old active layout replay, and dual policies in the active reader. The [review record](plan-review.md) preserves the plan and verdict as they stood at R2. All other acceptance and live-test admission conditions continue to apply.

- New variables and defaults for each of the five roles are the only sources for generation request settings. Remove `SECRETARY_MAX_OUTPUT_TOKENS`, `SECRETARY_COMPACTION_OUTPUT_TOKENS`, and `SECRETARY_COMPACTION_RETRY_OUTPUT_TOKENS`. Presence, including empty values or mixed new and old settings, produces `BUDGET_CONFIG_RETIRED`. Existing role limit inheritance still applies to context, input, and output ceilings. See [configuration](../../../en/memory-and-prompts.md#capacity-and-configuration) and [A](a.md).
- In-flight recovery requires the new policy, business slot, and stored request to agree. Active Main also requires layout 2, a verified claim, and a matching checkpoint. Preserve the original slot and evidence when bindings are missing or the outcome is unknown. The gate prevents speculative key reconstruction, slot replacement, request rewriting, and redispatch. Verified responses saved under the same policy replay locally. Before upgrading, use the original code and exact model and database configuration with the backed-up data domain to finish or reconcile in-flight work. The `SETTINGS_UPGRADE_REQUIRES_IDLE_MAIN` and `SETTINGS_RECOVERY_REQUIRES_ORIGINAL_RUNTIME` gates remain in effect. Roll back with the complete pre-upgrade snapshot and its runtime. See [B](b.md) and the [operations guide](../../../en/operations.md#backup-and-upgrades).
- Completed historical data, original journal/CAS, private in-flight records, historical script results, and sealed materials retain their original contents. Historical v1/v2 Working Memory headers are recognized during projection of completed history using verified ownership, version, digest, or matching historical evidence. Genuine same-text Inputs remain. Historical v3/v4 diagnostics use the records and versions that originally produced them. Active requests use the new configuration and layout.
- The active [benchmark #7](https://github.com/ExplodeCode6324/secretary-benchmark/issues/7) reader follows the new policy only, covering all five role budgets and Main layout 2. Frozen historical evidence retains its original reader. X's local reader code is `03b1db26815c5ba5aea878db1d0b593b1d458e02`, with handoff `7e6737556f5c3acc8e263b663ec6fe9ca9147474`. The old-pin check passed 15/16, with `S_POLICY_VERSION` as its sole failure. Checking the frozen Core K and updating the pin remain integration work. [Benchmark PR #13](https://github.com/ExplodeCode6324/secretary-benchmark/pull/13) and the pin follow a separate handoff.

## I1 migration and first failure

I1 is `f2f1da37366ee516321683a12c4736d6c5362d3f`. It migrates affected focused tests and online drivers to role variables, including #84, #91, #124, #127, #144, #145, #147, and API v1 workloads. The shared #127 workload raises only the initial Summary request. Alignment diagnostics expose allowlisted configuration and recovery codes and withhold private exception details.

The first #94 classification audit passed 0/1 and reported `Unclassified admission code BUDGET_CONFIG_RETIRED`. I1 extends the [TUI admission refusal list](../../../../src/pi_secretary/src/tui/delivery.ts) with that error and three reasoning configuration refusals, and broadens the budget-function scan in the [#94 audit](../../../../test_case/offline/issue94/admission-audit.test.ts). A definitive refusal preserves unsent images and text. The corrected audit is included in the 58/58 group. The delivery group covers both classified refusals and indeterminate sends.

| Offline group                                                                   | Result                                  |
| ------------------------------------------------------------------------------- | --------------------------------------- |
| Affected Core regression, including the #94 audit and isolated PostgreSQL cases | 58/58                                   |
| Role budgets, Pi requests, and focused Settings regression                      | 12/12                                   |
| TUI image delivery and refusal classification                                   | 7/7                                     |
| #127 workload tiers, Alignment diagnostics, and #84 adapters                    | 20/20                                   |
| `test-api-v1-live.ts` and `test-api-v1-artifacts-live.ts` with `--self-check`   | 2/2 passed, zero provider sends in each |

The four TAP groups used `node --import tsx --test --test-concurrency=1` and had no skips. They overlap in files and cases. I4 reran both self-checks in a clean environment and both passed. Keep their counts separate. Original TAP, first failure, and isolated rerun logs are in the private I1 records. This decision and I1 carry no stage C live measurement. Later stages record the full `npm run verify`, frozen K, active reader verification against K, natural source exit, and retrieval after restart.

I4 synchronizes the current bilingual configuration, request layout, diagnostics and API, data model, and operations guides. `npm run docs:check` passed for 812 Markdown files and 6520 local links. Two repeats of `npm run docs:generate` kept the same SHA-256 for all 297 generated files. Prettier passed for this decision record, and `git diff --check` passed for the documentation changes.
