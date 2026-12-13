# #129 独立实施复核 / Independent implementation review

[验收矩阵 / Acceptance](acceptance.md) · [本地送审 / Local review package](local-pr.md) · [计划复核 / Plan review](plan-review.md) · [私有归档回执 / Private archive receipt](archive.md)

## R1 · PASS_PENDING_CI

2026-12-13 · 本机 Claude Code · `codex/issue129-task-evidence` → `main`

- 复核提交为 `894fabb4bf0d073001005fa2ec954fe7a8bf0efe`，目标基线为 `b4fd38db282083342447684fb3cd4a6f6569607d`。Claude Code 使用会话 Git 快照确认该版本，未获 shell。记录编写时另行以 Git 核对 `7ccbcc7..894fabb` 仅改文档。原独立回执保留在私有位置。
- Claude Code reviewed `894fabb4bf0d073001005fa2ec954fe7a8bf0efe` against `b4fd38db282083342447684fb3cd4a6f6569607d`, relying on the session’s Git snapshot because shell access was unavailable. The recording pass separately verified with Git that `7ccbcc7..894fabb` changed documentation only. The original independent receipt stays private.
- R1 在既有证据边界内确认 issue 六项验收和计划复核六项实施条件，未列阻塞；托管 CI 尚待记录。归档为 R1 提出的合并前事项，现已有验读及恢复回执。此裁定对应上述复核提交。 / R1 accepted the six issue criteria and six plan-review conditions within the documented evidence limits, with no blocking finding and hosted CI pending. The pre-merge archive prerequisite now has a separate readback and restore receipt. The verdict applies to the reviewed SHA above.

## 实际覆盖 / Material reviewed

- 通读 `AGENTS.md`、开发及复核工作流、英文计划、中文计划 §5，以及计划复核、验收矩阵、e3、本地 PR 和最终回归回执。 / Read AGENTS, the development and review workflows, the English plan, §5 of the Chinese plan, plan review, acceptance matrix, e3, local PR package and final regression receipt.
- 阅读全文或相关段落，覆盖 `task-verification.ts`、`task-evidence.ts`、`task-result-view.ts`、`acceptance-checks.ts`、执行终态、提交工具和执行提示词、提案、接续、查询与 REDO、REST 结果投影和容量、退役详情、Main 提案/查询、反馈提示及新增内部 Schema 定义。 / Read source in full or in relevant sections, covering the verifier, evidence readers, result view, acceptance checks, terminal commit, submission and Task prompt, proposal and continuation, Main and REST query paths, REDO, response fitting, archived detail, the Main feedback note and new internal schema definitions.
- 只看测试标题与 D8 正文。未查 A/B/C 测试正文、在线脚本内部、公开 API 类型和 Schema、生成产物、数据与本地化文档，也未读 A/B/C/D、e1/e2 和较早回归的逐包记录。复核者未运行测试。215/215、真实模型与文档结果引用既有回执。 / Reviewed test titles and the D8 body only. A/B/C test bodies, online harness internals, public API types and schema, generated files, data and localization docs, and the A/B/C/D, e1/e2 and earlier regression records were outside the review. The reviewer ran no tests and cited the existing 215/215, live and documentation receipts.

## 意见及处置 / Findings and dispositions

| 项 / Finding | 实施处置 / Disposition |
| --- | --- |
| 1 · 低 / Low · 超限多执行缩页复用已清空的行 / Oversized execution history retries reused truncated rows | 采纳，产品修订 `00bdb9b694b4a91800abe9e2038af5703b700e8f`，记录 `48ec6ff`。缩页从原观察复用，裁剪只修改尝试中的容器。D8b 原实现 0/1，实得 0 行而 1 行可装入；修订后 1/1，定向 29/29，无跳过。 / Adopted in `00bdb9b`, documented in `48ec6ff`. Each sizing attempt can trim its own containers while the next attempt reuses the original observations. D8b first ran 0/1 with zero rows where one would fit, then 1/1. Targeted rerun 29/29 without skips. [Paging evidence](d-queries.md) |
| 2 · 低 / Low · 当前改写可使历史内容不符对应的当前状态降级 / A later edit can downgrade current status for a confirmed historical mismatch | 采用既有 D10 行为。报告交付时已确认的缺项用 `delivery_status` 与 `checked_at`。报告当前结论用 `status`、`reason` 与 `observed_at`。 / Retain D10 behavior. Use `delivery_status` and `checked_at` for gaps confirmed at delivery, and `status`, `reason` and `observed_at` for the current observation. |
| 3 · 观察 / Observation · Task 可见预期值 / Task sees the expected value | `json_equals` 的通过范围是交付产物与 Main 指定值一致。独立推导、来源可信度、主张含义及主观质量仍需按用途另有证据。 / A passing `json_equals` establishes that the delivered artifact matches Main’s specified value. Independent derivation, source credibility, claim meaning and subjective quality require their own evidence. |

AC1 的样本为三次不同冻结的一次通过。e3 保留中间受理确认和 M2 的措辞错误。strict 模式、命令回执、超时及 UNKNOWN 的真实模型表现仍为 `NOT_TESTED`。分页修正影响超限多执行列表，e3 的单次执行读取证据仍绑定 `7ccbcc7`。

AC1 has one pass across three distinct freezes. The e3 acknowledgment and M2 wording errors remain recorded. Strict mode, command receipts, timeout and UNKNOWN remain `NOT_TESTED` with a real model. The paging fix affects oversized multi-execution lists, and e3’s single-execution evidence remains tied to `7ccbcc7`.

后续 R2 以独立回执中的实际检查 HEAD、覆盖范围与结论为准。托管 CI 用 PR 上同一候选版本的运行记录，Master 终审及合并另记。 / Use the independent R2 receipt for its reviewed HEAD, scope and verdict. Use the PR’s hosted runs for CI on the candidate revision. Record Master’s sign-off and merge separately.

## R2 · PASS_PENDING_CI

2026-12-13 · 本机 Claude Code · `codex/issue129-task-evidence` → `main`

- 复核提交 `6bbf1a4c27f04efdec347f9c228c2825e26d6d39`，目标基线 `b4fd38db282083342447684fb3cd4a6f6569607d`。复核者依会话 Git 快照确认干净 HEAD，仅用读取、搜索和文件匹配工具。R1 的分页意见已解决，R2 无阻塞，可以进入托管 PR CI。
- Claude Code reviewed `6bbf1a4c27f04efdec347f9c228c2825e26d6d39` against `b4fd38db282083342447684fb3cd4a6f6569607d`. It relied on the session’s clean Git snapshot and used only read, grep and glob tools. R2 found the R1 paging issue resolved and cleared the candidate for hosted PR CI.

### 实际覆盖 / Material reviewed

- 阅读 `application-service.ts` 中的 `fitResults`、三个调用点及结果投影方法，`task-result-view.ts` 中的 `observeResult`，以及 D8b 测试正文。文档查阅含英文计划全文、中文计划更新段、复核工作流、实施复核、本地 PR、验收矩阵、归档记录和 D 的 R1 章节。 / Reviewed `fitResults`, its three call sites and the result projections in `application-service.ts`, `observeResult` in `task-result-view.ts`, and the D8b test body. Documentation covered the full English plan, the updated Chinese plan paragraphs, the review workflow, implementation review, local PR, acceptance matrix, archive receipt and D’s R1 section.
- 核对超限多执行页裁剪之前复制结果容器和行数组，缩页沿用原观察，终态和已存证据保持稳定。D8b 以四次执行、每条摘要 138,000 UTF-8 字节触发 4→2→1 缩页，按游标查完四页，核对 256 KiB 上限、执行身份与顺序、完整 `VERIFIED` 行与谓词、省略标记、末页空游标和 Store 序列。原实现 0/1，`00bdb9b` 修订后 1/1，定向 29/29，含 D 13 项、#8 API 15 项和 #94 交付 API 1 项。D8b 的排序断言依赖 Store 枚举顺序与 API 顺序一致，R2 作为信息项记录。
- Verified that oversized multi-execution page fitting copies result containers and row arrays before trimming, so each shorter page reuses the original observation while preserving terminal state and stored evidence. D8b uses four executions with 138,000 UTF-8 bytes per summary and forces the page from four to two to one. It follows all four pages and checks the 256 KiB limit, execution identity and order, complete `VERIFIED` rows and predicates, omission flags, the last null cursor and the Store sequence. The original implementation ran 0/1, revision `00bdb9b` ran 1/1, and the targeted group passed 29/29, comprising 13 D cases, 15 #8 API cases and one #94 delivery API case. R2 noted the fixture’s assumption that Store enumeration order matches API order. [分页验证 / Paging evidence](d-queries.md)

### 证据范围与交接 / Evidence boundaries and handoff

- E 的 215/215 与 e3 仍绑定 `7ccbcc7`。e3 查询 Task 和单次执行详情。超限多执行历史列表由新增 D8b 和定向 29/29 覆盖。R2 认可用 `delivery_status` 与 `checked_at` 引用交付时结论，并将 `json_equals` 限定于交付值与 Main 指定值的匹配。 / E’s 215/215 suite and e3 remain tied to `7ccbcc7`. e3 read Task and single-execution details. D8b and the 29/29 targeted suite cover oversized multi-execution history. R2 accepted using `delivery_status` and `checked_at` for the delivery verdict and limiting `json_equals` to a match against Main’s expected value.
- R2 未执行命令、编辑、测试或外部操作。未复读 A/B/C 测试、在线脚本内部、公开 Schema、生成文件和 `docs/en`。文档校验沿用已有回执，归档只读回执。strict、命令回执、超时与 UNKNOWN 的真实模型行为仍为 `NOT_TESTED`。记录本节时另用 Git 核实 `00bdb9b..6bbf1a4` 只有 `docs/fix/` 文件。 / R2 ran no shell commands or tests, made no edits and took no external actions. A/B/C tests, online harness internals, public schema, generated files and `docs/en` were outside its scope. It relied on previous documentation evidence and read the archive receipt. Real-model behavior for strict mode, command receipts, timeouts and UNKNOWN remains `NOT_TESTED`. A separate Git check while recording this section confirmed that `00bdb9b..6bbf1a4` contains only `docs/fix/` changes.
- 合并前须在 R2 所审提交或其纯文档后继提交上通过托管 PR CI，并取得 Master 终审。后续产品代码变化须复核。仅追加本节的版本由 R3 独立核对，外部回执随 PR 留存。 / Before merge, hosted PR CI must pass on the R2 SHA or a documentation-only descendant, and Master must sign off. Later code changes require re-review. Keep the independent R3 receipt for this documentation addition on the PR.
