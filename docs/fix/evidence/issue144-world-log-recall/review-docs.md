# #144 复核修订后的文档 / Documentation after review repairs

2026-12-12. Secretary Core, `codex/issue144-world-log-recall` → `main`, [draft PR #184](https://github.com/ExplodeCode6324/Secretary/pull/184). [Approved plan](../../fix_20261212_issue144_world_log_recall.en.md) · [Independent implementation review](implementation-review.md).

文档对应的实现提交 / Implementation commits covered: F1 `0fa894cdfb1c689e992015c6996126bb289c9e0d`, F2 `d82e108d73cd5cdabdf075f7e8687eded444791b`, F3 `2268778b4d201eb6057bbf41bd62d1759329be14`.

## 文档同步 / Documentation sync

- [记忆与提示词](../../../memory-and-prompts.md)及其[英文版](../../../en/memory-and-prompts.md)说明了当前认证原文如何支持自然纠正及释义，缺少可核验引文的新事项约束如何留下失败检查点，以及普通维护如何分别处理已证实的来源失效和可恢复的原件读取失败。Settings 在原子提交前复核；确认失效或基线冲突后的显式重试重新选择补充资料。[F1 回执](review-f1.md) · [F3 回执](review-f3.md)
- [World 记忆](../../../world-memory.md)及其[英文版](../../../en/world-memory.md)说明了跨整个冻结范围排序、排名续页、覆盖计数与较早游标的拒绝。当前有效状态单独复核，原有排名稳定。[F2 回执](review-f2.md)
- [修复索引](../../README.md)记录 F1–F3 修订完成，待独立回审与新候选 CI。

The current Chinese guides and generated English mirrors document natural corrections supported by authenticated current Master input, visible failures for ungrounded new-topic constraints, recovery after proven publication staleness or unavailable originals, and Settings revalidation and explicit retry. They also document whole-range World search ranking, stable continuation, and current validity checks. The fix index records independent re-review and candidate CI as pending.

## 校验 / Verification

- `npm run docs:generate` 完成数据库参考与 118 项合同定义的生成，并调用 `docs:localize` 从 140 个源、873 个翻译单元生成 142 页。生成的差异仅涉及两份英文镜像和本地化清单。 / Generated the database reference and 118 contract definitions, then localized 142 pages from 140 sources and 873 translation units. Generated differences are limited to both English mirrors and the localization manifest.
- `npm run docs:check` 核验 657 份 Markdown 的 4,638 个本地链接与生成版本，全部通过。`git diff --check` 及相对 `8be8e4d` 的工作流文件比较也通过。 / The tracked Markdown scan passed for 4,638 local links across 657 files, and the generated pages are current. Whitespace and workflow comparisons against `8be8e4d` passed.
- 最初的本地编辑辅助脚本在写入一份中文源后因插入位置计算错误提前停止。补齐两个中文源与相应词条后，第一次正式生成通过。 / The first local editing helper stopped after writing one Chinese source due to an insertion bookkeeping error. The first standard generation passed after both guides and their catalog entries were synchronized.

## 证据边界 / Evidence limits

F1 的自然语言纠正和新事项释义验证来自定向离线用例。F2/F3 的修复验证也来自各自离线回执。先前 142 次真实请求的结果继续绑定原冻结版本，E 的最终接续使用 `9c68b86` 的产品树。C2 的记忆行为通过，格式指令未完全遵守；D 和 E 保留对来源不可得或搜索结果不完整的表述局限，E 的保存响应复用、请求台账与原文退出证据通过复核。完整 benchmark 依 Master 决定不作为门槛，未运行。

The targeted correction and paraphrase outcomes are offline evidence. The F2 and F3 receipts record their own offline cases. The prior 142 provider requests remain tied to their original frozen revisions. E's final continuation used the product tree from `9c68b86`. C2 passed memory behavior and deviated from the requested format. D and E retain answer limitations around unavailable sources or incomplete searches. E's saved response reuse, request ledger, and raw-input exit evidence passed review. The full benchmark remains unrun and non-gating under Master's decision. [Live evidence](live-verification.md) · [R1 semantic review](implementation-review.md).
