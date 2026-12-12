# CI 修复后的文档同步 / Documentation after CI repairs

2026-12-12 · Issue #144 · [PR #184](https://github.com/ExplodeCode6324/Secretary/pull/184) · `codex/issue144-world-log-recall` → `main`

## 现行合同 / Current contracts

[记忆与提示词](../../../memory-and-prompts.md)及其[英文镜像](../../../en/memory-and-prompts.md)同步了 Main 预检、空闲维护、原件检索和旧摘要恢复。`RECOVERY_BLOCKED` 将 Main 快照组装时的历史证据故障持久化，原输入保持 `ACCEPTED`。恢复精确原件后，正常 `resume` 恰好处理一次。摘要冷却期通过每个会话的最新 `WORKING_MEMORY` 作业索引读取。提交与 journal 重放维护该索引。未检查的附件以 `inspected=false` 返回定位元数据，文件名只用于定位。撤回后原件读取只返回身份与状态。

[Memory and prompts](../../../en/memory-and-prompts.md) now covers Main preflight, idle maintenance, original reads and legacy summary recovery. `RECOVERY_BLOCKED` persists a history integrity fault found while assembling the Main snapshot and leaves the input `ACCEPTED`. Normal `resume` processes it exactly once after the exact original is restored. Summary cooldown uses the latest `WORKING_MEMORY` job index per session, maintained during commits and journal replay. Uninspected attachments return `inspected=false` locator metadata. Their filenames serve only as locators. Original reads after withdrawal expose identity and status.

未发布的 v4 冻结计划或最终候选经完整性核验后，以 `SUMMARY_AUTHORITY_POLICY_REPLAN_REQUIRED` 结束。旧计划、系统提示词及已保存响应 CAS 保留供审计。旧请求不再派发。普通作业与周期转为 `STALE`，新 v5 周期达到 `COMPLETE` 且满足同一批原文的处理义务后才取代旧周期。尚无冻结计划和最终候选的普通旧作业可在同一 owner 下建立 v5 计划。Settings 在发布前进入 `FAILED`，等待 owner 显式重试。重试按 v5 重建来源、候选及补充选择，发布仍遵循现有校验。

After checking evidence integrity, recovery retires unpublished v4 plans and final candidates with `SUMMARY_AUTHORITY_POLICY_REPLAN_REQUIRED`. The frozen plan, system prompt and saved response CAS remain available for audit. The old provider request is never resent. Ordinary maintenance marks the job and cycle `STALE`, and the replacement v5 cycle supersedes it once it reaches `COMPLETE` and fulfills the obligations for the same originals. A legacy ordinary job with neither a frozen plan nor a final candidate can freeze a v5 plan under the same owner. An unpublished Settings application enters `FAILED` and waits for the owner to explicitly retry. The retry rebuilds v5 sources, candidate, and supplemental selection and must pass existing publication checks.

策略恢复的代码与回执在 `977612eb00298982fa75b20f59e012bb94c6939c`。三个定向执行入口分别记录 9/9、19/19 和 68/68 通过，0 跳过。回执核对了原 v4 CAS 和请求证据，以及 v5 `SUMMARY_SYSTEM` 与 `44ebc30` 逐字节一致。[旧版摘要恢复](legacy-authority.md)

The recovery implementation and receipt are at `977612eb00298982fa75b20f59e012bb94c6939c`. The three focused invocations record 9/9, 19/19 and 68/68 passes, with zero skips. The receipt verifies the original v4 CAS and request evidence and the byte-identical v5 `SUMMARY_SYSTEM` from `44ebc30`. [Legacy summary recovery](legacy-authority.md)

## 修复与验收来源 / Repair and acceptance evidence

[首轮 Linux Verify](https://github.com/ExplodeCode6324/Secretary/actions/runs/48907696143/job/150414769536) 在 `e91ac219ba14b0d8bd29393606f9393911da2686` 记录 10 项失败，随后卡在活动用例。两项组件适配器回归已有独立 R3 复核及 42 项定向通过。其余八项分别由 World 与 DTO 示例（2）、摘要合同（3）、运行时与图像历史（3）的回执覆盖。活动用例一直等待旧 mock 的门闩，修复后的定向用例约 1.3 秒完成，沿用原 CI 工作流和时限。历史失败的时间、复现和定向结果均保留在对应回执里。[适配器](ci-adapter.md) · [World 与 DTO](ci-edge-contracts.md) · [摘要分批](ci-summary.md) · [运行时](ci-runtime.md)

[First Linux Verify](https://github.com/ExplodeCode6324/Secretary/actions/runs/48907696143/job/150414769536) reported ten failures at `e91ac219ba14b0d8bd29393606f9393911da2686`, then stalled in an activity test. Independent review R3 and 42 focused passes cover the two component-adapter regressions. The other eight failures are covered by the World and public example receipt (2), the summary contract receipt (3), and the runtime and image-history receipt (3). The activity test was waiting on a gate in an obsolete mock. The corrected test completed in about 1.3 seconds locally and uses the existing CI workflow and time limits. The receipts preserve first failures, reproductions, and focused results. [Adapter](ci-adapter.md) · [World and DTOs](ci-edge-contracts.md) · [Summary batching](ci-summary.md) · [Runtime](ci-runtime.md)

[原真实实验](live-verification.md)的 142 次请求仍归各自冻结版本。另有 2 次真实摘要请求搭配本地 SSE 的 Main 和提取 fixture，独立 R4 复核接受同一份已保存响应的判定，原自动验收的金额措辞误报继续保留。原实验 C2 仍有格式偏差，D/E 保留对不可得或不完整来源的表述局限。完整 benchmark 依 Master 决定不作为门槛。当前 CI 修复和旧策略恢复增量待独立复核及最新候选 CI。[摘要真实验证](authority-live.md) · [实施复核](implementation-review.md)

The 142 requests from the [original live campaign](live-verification.md) remain tied to their frozen revisions. Two additional real summary requests used local SSE fixtures for Main and extraction. Independent R4 review accepted the adjudication of the same saved responses, and the original automated false failure on amount wording remains on record. The original C2 formatting deviation and D/E wording limits about unavailable or partial sources remain on record. The full benchmark is outside the gate under Master's decision. The current CI and legacy recovery delta awaits independent review and CI on the updated candidate. [Summary live verification](authority-live.md) · [Implementation review](implementation-review.md)

## 文档校验 / Documentation verification

`npm run docs:generate` 更新英文镜像和本地化清单，包含 140 个源、142 个生成页面及 875 个翻译单元。`npm run docs:check` 验证 Markdown 链接、英文镜像和翻译清单，`git diff --check` 验证差异格式，三项均通过。

`npm run docs:generate` updated the English mirror and localization manifest for 140 sources, 142 generated pages, and 875 translation units. `npm run docs:check` verified Markdown links, the English mirror and the localization manifest. `git diff --check` verified whitespace. All three commands passed.
