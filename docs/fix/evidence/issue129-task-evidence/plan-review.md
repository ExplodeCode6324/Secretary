# #129 计划复核 / Plan review

[中文计划](../../fix_20261213_issue129_task_evidence.md) · [English plan](../../fix_20261213_issue129_task_evidence.en.md) · [Issue #129](https://github.com/ExplodeCode6324/Secretary/issues/129)

## R1 · PASS_READY_FOR_MASTER

2026-12-13 · `ExplodeCode6324/Secretary` · `codex/issue129-task-evidence` → `main`

- 审查计划 / Reviewed plan `0549df558d9e06e68847ddac4a90e43a27bbf95a`。目标基线 / Target baseline `b4fd38db282083342447684fb3cd4a6f6569607d`。
- 本机 Claude Code 独立复核，结论为 **PASS_READY_FOR_MASTER**，无计划阻塞，提出六项实施条件。原始回执留在本地私有目录。 / Independent local Claude Code review returned **PASS_READY_FOR_MASTER** with no plan blockers and six implementation conditions. The original receipt remains in the private local directory.
- 计划版本的 `npm run docs:check` 已通过。产品测试、真实 Main/Task 验收、实施复核与 CI 待实施阶段提供证据。 / `npm run docs:check` passed on the reviewed plan. Product tests, live Main/Task acceptance, implementation review and CI are pending implementation-phase evidence.

## 审查覆盖 / Review coverage

- Claude Code 阅读了 `AGENTS.md`、开发与复核流程及完整中英文计划，确认双语内容、`docs/fix/README.md` 条目、issue 的五项交付和六项验收、范围边界及 A → B/C → D → E 顺序。定向查阅 `submit_result` 与工具封装、`finish`、`artifact-path.ts`、`task-prompt.ts`、提案创建与接续，以及 `TaskProposal`、`TaskResult`、`Artifact` schema。核查了验收字段和 `currentArtifactPath` 的调用位置，并确认 AC5 的回归目标、#145 在线 harness 及历史产物下载测试文件存在。 / Claude Code read `AGENTS.md`, the development and review workflows and both full plans. It confirmed bilingual agreement, the fix index entry, coverage of all five deliverables and six acceptance items, scope and the A → B/C → D → E order. It inspected `submit_result` and its wrapper, `finish`, `artifact-path.ts`, `task-prompt.ts`, proposal creation and continuation, and the `TaskProposal`, `TaskResult` and `Artifact` schemas. It searched for acceptance criteria and `currentArtifactPath` callers and confirmed the AC5 targets, #145 live harness and historical artifact-download test exist.
- 对 `application-service.ts`、`retention.ts`、`failure-handling.ts`、`main-tools.ts` 仅搜索。`instructions.ts`、`request-fingerprint.ts` 内部、API v1 文档及历史验证、在线 harness 内部、回归测试正文、Store 读取时的 schema 校验仍待核对。 / `application-service.ts`, `retention.ts`, `failure-handling.ts` and `main-tools.ts` were searched only. `instructions.ts`, request fingerprint internals, API v1 docs and historical verification, live harness internals, regression test bodies and Store read-time schema validation were outside the review coverage.

## 调度处置 / Scheduler disposition

调度采纳全部六项为实施条件。 / The scheduler adopted all six findings as implementation conditions.

| 项 / Item | 实施条件 / Implementation condition |
| --- | --- |
| 1 · A + B + D | A 在 B/C 开始前冻结命令的指定方、精确回执规则及逐项产物路径、材料引用与范围、Operation ID 的提交指针。Main 固定预期命令，Task 通过现有授权路径运行，B 只读核验，D 按证据范围呈现。 / A freezes command ownership, exact receipt rules and per-criterion pointers for artifact paths, material references and ranges, and Operation IDs before B/C start. Main specifies the expected command, Task runs it through the existing authorization path, B verifies receipts read-only, and D presents the scope of the evidence. |
| 2 · B | guidance gate 确定最终状态后建立逐项结果。核验异常应以带原因的 `NOT_VERIFIED` 降级受影响项并完成既有终态提交。加入强制异常的回归。 / Build criterion rows after the guidance gate settles terminal state. A verifier exception downgrades affected rows to `NOT_VERIFIED` with a reason and allows the existing terminal commit to complete. Add a forced-error regression. |
| 3 · A + B + D | A 拒绝仅检查存在却声明完整覆盖的规则，B 执行覆盖边界，D 在 Main 查询与 API 的每个 `VERIFIED` 项旁显示实际核验谓词。 / A rejects full coverage when checks establish presence alone, B enforces the coverage boundary, and D exposes the predicates checked on every `VERIFIED` row in Main queries and the API. |
| 4 · D | 复用 `currentArtifactPath` 执行当前文件摘要比对，设每次查询散列字节上限，超限以带原因的 `NOT_VERIFIED` 呈现。 / Reuse `currentArtifactPath` for current-file digest comparison, cap bytes hashed per query and report over-budget comparisons as `NOT_VERIFIED` with a reason. |
| 5 · C + E | 派发前冻结 AC1 判定条件。真实 Main 自行写出 `acceptance_checks`，至少产生一项 `VERIFIED`、一项 `UNMET` 或 `NOT_VERIFIED`、一项留给 Master 判断。若 Main 漏写，保留首错，不通过 API 补注规则后把该次算作通过。 / Freeze AC1 before dispatch. Real Main authors `acceptance_checks`, yielding at least one `VERIFIED` row, one `UNMET` or `NOT_VERIFIED` row and one criterion reserved for Master. If Main omits the checks, retain the first failure and exclude any API-injected substitute from the passing run. |
| 6 · 主观项 / Subjective criterion | 保留如实 `FAILED` 并记录限制，或采用明确的待 Master 判断评估值并覆盖相应回归。逐项结果进入 Main 上下文或记忆提取时，将 `runtime/memory-extraction*.test.ts` 纳入 AC5。 / Keep truthful `FAILED` and document the limit, or use an explicit pending Master judgment assessment and cover it with the corresponding regression. If criterion rows enter Main context or memory extraction, add `runtime/memory-extraction*.test.ts` to AC5. |

按 Master 本轮指令及项目工作流，在计划复核后继续完成 #129。复杂编码交 6.3 Astra 子代理，边缘工作交其他子代理，调度负责分派与验收。完整 benchmark 不设门槛，真实 Main/Task 验收与定向回归仍适用。实施候选须独立按准确 HEAD 复核后再交 Master 终审。 / Under Master's instruction for this round and the project workflow, proceed with #129 following plan review. Use 6.3 Astra subagents for complex coding and other subagents for ancillary work. The scheduler assigns and accepts work. The full benchmark is outside the gate. Live Main/Task acceptance and targeted regressions still apply. The candidate goes to Master for final sign-off after independent review of its exact HEAD.
