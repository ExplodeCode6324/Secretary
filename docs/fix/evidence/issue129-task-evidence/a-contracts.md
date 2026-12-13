# #129 A · 提案和证据合同 / Proposal and evidence contracts

[中文计划](../../fix_20261213_issue129_task_evidence.md) · [English plan](../../fix_20261213_issue129_task_evidence.en.md) · [复核条件 / Review](plan-review.md) · [共享样例 / Samples](../../../../test_case/offline/issue129/a/samples.ts) · [测试 / Tests](../../../../test_case/offline/issue129/a/contracts.test.ts)

2026-12-13 · `codex/issue129-task-evidence` → `main` · 基线 / base `b4fd38db282083342447684fb3cd4a6f6569607d` · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · A 实现 / implementation `7d5b1ab4881e354bc31dc644dcd4ce1ac7863fbe`.

## 交接 / Handoff

- Main 的 `task_propose.acceptance_criteria`、REST `TaskCommand.acceptance` 和 Scheduler `acceptance` 保持原名。三者都可增加 `acceptance_checks`。每 C 编号至多一组，1–100 组、每组 1–8 条、总计最多 32768 个 UTF-8 JSON 字节。默认 `partial`。拒绝仅有 `artifact_exists` 或 `json_field` 的 `full`，拒绝重复组、组内重复谓词和同一字段或命令的矛盾预期。新规则参与请求和失败要求摘要。REDO 保留原提案要求。续作仅在没替换验收数组时继承省略的检查。
- Main, REST and Scheduler retain their respective criteria keys listed above. The optional checks use the same key on all three surfaces. Each group addresses one C number. Bounds are 1–100 groups, 1–8 required predicates per group and 32768 UTF-8 JSON bytes in total. Partial is the default. File or field presence alone cannot get full coverage. Duplicate groups, repeated predicates and conflicting expectations are rejected. Checks affect both request identity and failure requirements. REDO preserves requirements. Replacing criteria clears omitted checks.
- `AcceptanceCheck` 对登记的规范相对路径支持存在、UTF-8 文本包含、JSON 对象、自有顶层字段和类型严格的标量相等。材料只取有效提案 `materialSource(proposal, "M1")` 等正式引用，按 1 起算的位置、原文版本及 UTF-8 字节半开区间 `[start,end)` 标识。续作保留已有来源位置，新材料按摘要去重追加。旧提案沿已有 `sourceRefs` 过滤 checkpoint 和结果详情，不能直接作为有正式材料证据的结果读取。
- File predicates target registered canonical paths and check existence, UTF-8 text inclusion, JSON object structure, own top-level fields or typed scalar equality. Material evidence uses the effective proposal’s formal reference at a one-based position, version and half-open UTF-8 byte span. Continuations keep existing positions and append unique new content. Legacy parents use existing source normalization to exclude checkpoints and result details. Old answers acquire no verification status.
- Main 或直接提案的 Master 冻结 `operation_stdout` 的精确 `command`、`stdout` 和 `timeout`（秒，省略为 120），包括空白和换行。仅 Task 按持久模式走原 `bash`、授权、沙箱路径执行。工具返回 `operation_id`，原持久回执保持不变。B 只读交叉核实本次操作、参数、权限、效果、状态及回执。拒绝按成功筛选歧义操作。要求成功应用、退出 0、无信号、未超时或截断且输出匹配。该谓词仅说明命令和可观测输出，不能据此认定产物内容。
- Main or the requesting Master freezes the exact command, stdout including whitespace and timeout in seconds (default 120). Only the ordinary authorized Task bash path runs commands. Bash now returns the Operation ID alongside its unchanged receipt. The verifier never executes a command. B must check the same Execution, parameters, authority, applied effect, state and receipt. Ambiguous operations cannot be selected by success. Require zero exit, no signal, timeout or truncation, and exact stdout. This covers only the command and observed output.
- `submit_result.criteria[]` 的 `CriterionAssessment` 仍允许布尔 `met`，新增 `"MASTER_JUDGMENT"` 给主观项，不能作肯定声明或独立通过。`false` 仍不允许 SUCCEEDED。可选 `pointers` 只提供线索。B 从 `detail_ref` 读取声明，按有效提案写 `TaskResult.criterion_results`。参见 `CriterionResult`、`CheckReceipt` 和 `CheckEvidence`。版本是 SHA-256，字节数为十进制字符串，原因码用大写英文和下划线。D 在两种查询与 API 复用 `CriterionView`，公开实际谓词，分开 `delivery_status/checked_at` 和当前 `status/observed_at`，无历史依据用 null。容量缺项可报告 `criterion_results_omitted` 和 `criterion_results_unavailable_reason`。待决操作可用 `verification_blockers`。旧严格读取器无法读取有新字段的记录。
- Assessments retain boolean met and add pending Master judgment for subjective rows. This value supplies no affirmative claim or verification. A false assessment still blocks SUCCEEDED. Pointers only provide leads. B binds rows to the effective proposal and the structured assessment in the result detail. SHA-256 identifies versions, byte counts use decimal strings and reason codes use uppercase tokens. D uses the shared view to expose checked predicates, distinguishing delivery status and time from current status and observation. Null marks missing historical evidence. Public result omission and pending operation fields are listed above. Older strict readers reject records containing new fields.

## 构建与测试 / Build and tests

```sh
npm run types:generate
npm run api:generate
npm run check
npx tsx --test --test-concurrency=1 test_case/offline/{issue129/a/contracts,runtime/task-reuse,issue93/failures,runtime/shell,issue146/task-mode,issue94/artifacts}.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/issue129/a/*.test.ts
git diff --cached --check
```

- Node 22.22.0。生成两遍，类型和 OpenAPI 摘要一致。TypeScript 通过。组合回归 70/70（含当时 A 的 9 项），补上真实沙箱操作 ID 与两份 schema 一致性后 A 单跑 11/11。相同产品实现去重共 72/72，无跳过。沙箱 `printf OK` 由合成模型走实际工具路径，单一操作 ID 与声明相符。
- Generated twice with matching hashes for both type outputs and OpenAPI. TypeScript passed. The combined run passed 70/70 including the first nine A cases. The complete A run passed 11/11 after adding the real sandbox ID and schema parity cases. The same implementation passed 72 distinct tests with zero skips. A fixture model used the actual sandbox tool to run `printf OK` once and submit the resulting Operation ID.
- 首错按发生顺序保留。首次回归 4 个文件因 Pi 子仓库本地工作区链接指向未构建的 `pi-ai/dist` 而未加载，另外 2 项通过。将该子仓库本检出的未跟踪依赖目录移到私有忽略目录保留，使用与 CI 相同的根锁定依赖。重跑 60/61，旧来源 REDO 未解除提醒。恢复旧来源规范化并保留正式引用位置后修复。新测试初次编译有两处 TS2322，Pi 要求 JSON 入参，已按实际序列化边界传入。
- First failures were retained locally. Four suites initially failed to load because local Pi workspace links shadowed the pinned package with a missing build. Two tests passed. The ignored nested dependency directory was moved aside locally, leaving the CI-style root dependencies. The rerun passed 60/61. Legacy REDO retained a reminder because inherited sources had been discarded. Restoring legacy normalization while preserving formal source positions fixed it. Initial compilation of new fixtures also produced two TS2322 errors. Passing JSON-serialized tool arguments at the wire boundary fixed them.
- A 仅覆盖合同、提案与声明提交。B 的客观核验和持久化、D 的有效性投影及记忆回归、真实模型、PG、完整 benchmark、CI、部署均为本包 `NOT_TESTED`。 / A covers contracts, proposals and submission. Verification and persistence, freshness projections and memory regressions, live models, PostgreSQL, full benchmark, CI and deployment remain outside this package’s evidence.

## e2 后提示修订 / Prompt revision after e2

2026-12-13 · e2 `40f0a5fb8b3c30a5fd2f078bf35524782412455d` → `7e804260e73c483626af2ba92a549452941a6094`.

- **e2 仍为 FAILED。** Main 漏掉受限交付的登记检查。Task 首次提交含 `met=false` 却报 SUCCEEDED，Core 拒绝并返回 `UNMET_ACCEPTANCE_CRITERION`。第二次请求被单次提交保护挡下，未执行。工作区写入没有形成登记交付。
- **e2 remains FAILED.** Main omitted the registration check for a restricted delivery. Core rejected the first SUCCEEDED submission containing a false assessment. The single-submission guard prevented a second invocation. Workspace writes alone produced no registered delivery.
- 本次仅调整 Main 和 Task 的工具说明与系统提示，并新增 A12 回归。逐项保留客观检查，包括受限交付。`artifact_exists` 仅核对本执行登记产物，不授予访问权。任何 `met=false` 都要求 FAILED，仍登记允许且已完成的产物。无专用题目或标准答案。合同、执行授权、判定器、单次保护和预算不变。系统提示参与运行时摘要，后续验收须用新冻结。
- The two tool descriptions and system prompts now retain checks for every objectively checkable criterion, including blocked deliveries. Registration checks address only this execution's registered artifacts and confer no access. A false assessment requires FAILED even for an expected restriction. Permitted completed work still ships. No scenario answers, contract changes, authorization changes, oracle changes, guard or budget changes. Prompt hashes change, so the next live trial needs a new freeze.

```sh
npm run check
npx prettier --check src/pi_secretary/src/{instructions,main-tools,task-prompt,executor-tools}.ts test_case/offline/issue129/a/contracts.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/{issue129/a/contracts,issue129/b/artifacts,issue129/d/queries,runtime/instructions}.test.ts
npx tsx --test --test-name-pattern=A12 test_case/offline/issue129/a/contracts.test.ts
npx tsx --test --test-name-pattern='SIGKILL after draft save' test_case/offline/runtime/instructions.test.ts
```

首次组合 37/39。A12 正则误将 `C1..Cn` 的点视作句末，已修正。组合测试运行中对 Main 提示的编辑造成父子进程运行时摘要不一致，崩溃恢复触发 `SETTINGS_UPGRADE_REQUIRES_IDLE_MAIN`。固定源码后两个单项分别 1/1，组合重跑 39/39，无跳过。编译和格式通过。A12 核对实际工具说明与系统提示，并用合成自评和允许的文件验证首次 FAILED 提交仍分别得到 VERIFIED、UNMET 和 NOT_VERIFIED。未外调，真实模型是否采纳仍为 `NOT_TESTED`。

The initial group passed 37/39. A12 misread the dots in the criterion range as a sentence boundary. Its assertion was corrected. Editing the Main prompt during the run produced different parent and child runtime hashes in crash recovery, correctly blocking the upgrade. With unchanged sources each isolated retest passed 1/1, and the full group passed 39/39 without skips. Type and formatting checks passed. A12 checks both tools and prompts, then submits synthetic assessments once with a permitted fixture file and confirms the three distinct delivery statuses above. Live model adherence remains untested in this revision. No provider requests were sent.
