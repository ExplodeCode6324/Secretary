# #129 本地送审 / Local review package

[候选验收矩阵 / Candidate acceptance matrix](acceptance.md) · [中文计划](../../fix_20261213_issue129_task_evidence.md) · [English plan](../../fix_20261213_issue129_task_evidence.en.md) · [Issue #129](https://github.com/ExplodeCode6324/Secretary/issues/129)

## 本地 PR / Local PR

**Bind Task acceptance results to delivered artifacts and evidence**

`ExplodeCode6324/Secretary` · `codex/issue129-task-evidence` → `main` · 目标基线 / Base `b4fd38db282083342447684fb3cd4a6f6569607d`

e3 冻结和 E 全组定向回归对应 `7ccbcc7ce1521180a4573497560042ea939d572f`。此后仅追加双语文档和证据至 `894fabb`，R1 在该版本给出 `PASS_PENDING_CI`。按意见在 `00bdb9b694b4a91800abe9e2038af5703b700e8f` 修订分页，`48ec6ff` 记录验证。准确 R2 HEAD、复核范围和结论以独立回执为准，托管 CI 以 PR 的同版本运行记录为准。

The e3 freeze and full targeted E suite used `7ccbcc7ce1521180a4573497560042ea939d572f`. Bilingual docs and evidence followed at `894fabb`, where R1 returned `PASS_PENDING_CI`. The paging revision is `00bdb9b694b4a91800abe9e2038af5703b700e8f`, with verification recorded in `48ec6ff`. Use the independent R2 receipt for its exact reviewed HEAD, scope and verdict and the PR’s hosted runs for CI on that revision.

## 变更与复核入口 / Changes and review entry points

- A 冻结 Main/REST 提案的可选检查与指针，纳入幂等和 REDO 匹配。B 读取真正的 CAS、材料和命令回执，按指导处理后的终态逐项提交。 / A freezes optional checks and pointers in Main and REST proposals, idempotency and REDO. B checks CAS bytes, formal materials and operation receipts and commits criterion rows after guidance. [A](a-contracts.md) · [B](b-verification.md)
- C 验证现有 Core Main、AGENT、结果反馈、字节下载以及当前文件已变的追问。D 统一 Main/API 只读投影，覆盖版本失效、查询容量、历史记录和未决操作。 / C exercises the existing Core Main, AGENT, feedback, byte download and follow-up after a workspace change. D shares the Main/API observation and covers freshness, query budget, legacy results and pending operations. [C](c-harness.md) · [D](d-queries.md)
- E 同步架构、数据流、记忆与提示词、运行手册、数据模型、API 源与英文生成副本。数据生成输出含 134 个定义；新增的 8 个合同页各有中文源及英文副本。API 使用现有路线和增补的 v1 Schema；#127 可复用带版本和范围的来源视图。 / E updates architecture, data flow, prompts, operations, data model, API and generated English pages. Generation covers 134 internal definitions, including eight new data references in each language. Existing API routes use the augmented v1 schema. #127 can reuse the versioned, scoped source view. [API 与 #127 / API and #127](../../../api/v1/README.md#逐项结果与证据) · [数据合同 / Data model](../../../data-model.md#task-逐项证据)
- 旧记录可读且不会取得新的通过。旧版严格读取器可能拒绝出现新字段的数据或 DTO。回退旧代码时使用升级前完整快照并保留新日志。 / Legacy records remain readable with no retroactive pass. Older strict readers may reject data or DTOs with new fields. To roll back to older code, restore the complete pre-upgrade snapshot and preserve new logs. [运行手册 / Operations](../../../operations.md#备份与升级)

## 验证入口 / Verification

```sh
npm run docs:generate
npm run docs:check
git diff --check b4fd38d...HEAD
```

`npm run docs:generate` 生成 134 个内部合同定义和数据库参考，156 个文档源生成 158 个本地化页面。重新生成与候选暂存内容逐字节一致。`npm run docs:check` 校验本轮新增文件、链接及本地化，Git 空白检查通过。 / `npm run docs:generate` rendered 134 internal definitions and the database reference, with 156 documentation sources generating 158 localized pages. Regeneration matched the staged content byte for byte. `npm run docs:check` verified the new files, links and localization, and the Git whitespace checks passed.

[最终定向回归 / Final targeted regression](regress-final.md) 在 `7ccbcc7` 通过 215/215。首次预检在启动数据库前因输出目录层级停止，已修正。[定向回归 / Earlier regression](regress.md) 记录较早 `ed87c1f` 的 213/213 和一次无外调演练。[提示修订回执 / Prompt retest](a-contracts.md#e2-后提示修订--prompt-revision-after-e2) 记录 `7e80426` 的 39/39，[C](c-harness.md) 记录更新脚本的 8/8。[e1](live-e1.md) 与 [e2](live-e2.md) 均为真实失败，[e3](live-e3.md) 在 `7ccbcc7` 通过一个真实任务场景，保留两处中间措辞错误。完整分母、首错、恢复和未测范围请见矩阵。

[Final targeted regression](regress-final.md) passed 215/215 at `7ccbcc7`. Its first preflight stopped before database setup due to the copied output-directory assumption, which was corrected. [Earlier regression](regress.md) records `ed87c1f`'s 213/213 and an offline rehearsal. The [prompt retest](a-contracts.md#e2-后提示修订--prompt-revision-after-e2) records `7e80426`'s 39/39, and [C](c-harness.md) records 8/8 on its revised harness. Live [e1](live-e1.md) and [e2](live-e2.md) failed. [e3](live-e3.md) passed one live case on `7ccbcc7` with two intermediate wording errors. The matrix covers denominators, first failures, recovery and untested scope.

[R1 实施复核](implementation-review.md)覆盖原候选。分页修订后 D8b 从 0/1 到 1/1，定向回归 29/29，无跳过。交付时已确认的缺项读取 `delivery_status`。 `json_equals` 通过证明交付值匹配 Main 的预期。独立推导或语义仍需另有证据。[分页复测](d-queries.md#r1--缩页保留逐项证据--retain-evidence-when-shortening-a-page)

[另记的归档回执](archive.md)覆盖历史包与最终回归包的 NAS 验读、恢复及首错。R2、托管 CI、Master 终审、合并及结项使用各自回执。

[R1 implementation review](implementation-review.md) covered the original candidate. The paging fix moved D8b from 0/1 to 1/1 and passed the 29/29 targeted group with zero skips. Use `delivery_status` for gaps confirmed at delivery. A passing `json_equals` shows that delivery matched Main’s expected value. Independent derivation and meaning require their own evidence. [Paging regression](d-queries.md#r1--缩页保留逐项证据--retain-evidence-when-shortening-a-page)

The [archive receipt](archive.md) records NAS readback, restore and the first failure for the historical and final regression packages. R2, hosted CI, Master’s decision, merge and closure have separate records.
