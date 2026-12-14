# #189 S · 存储与诊断接口 / Store and diagnostics handoff

[中文计划](../../fix_20261214_issue189_budget_memory.md) · [English plan](../../fix_20261214_issue189_budget_memory.en.md) · [R2](plan-review.md) · [#189](https://github.com/ExplodeCode6324/Secretary/issues/189) · [测试 / Fixtures](../../../../test_case/offline/issue189/s/contracts.test.ts)

2026-12-14 HKT · `codex/issue189-budget-memory` → `main` · R2 `61b8bf2` · 实施父提交 / Parent `c137b71006fd19c1ae8f8bb5aba87887c73965ec`

## A · 预算和调用 / Budget and call

[Store types](../../../../src/pi_secretary/src/contracts.ts) · [API types](../../../../src/pi_secretary/src/api/contracts.ts)

- `RequestBudget` 在 A 中补 `generation_policy?: GenerationPolicy`。沿用 `Context.request_budget`、`DiagnosticsBudget`，API 类型名 `DiagnosticsGenerationPolicy`，结构相同。存在策略时外层必须有 `role`、两个 `catalog_*` 正上限、SHA-256 `policy_id`。保留 `requested_output_tokens` 为选中档的原请求，`effective_output_tokens` 为收窄后值。概览同结构，首档空输入试算。
- Add the optional field above to A's local type. The outer budget retains role, both catalog capacities, a policy digest, the selected raw request and the effective allowance. Overview uses the initial tier with empty input.
- 策略 / Policy `version=1`, `tier=initial|retry`, `initial_request_output_tokens`, `retry_request_output_tokens`（仅 summary、alignment 为正整数，其他为 null / positive for summary and alignment only, otherwise null）, `deployment_context_window`, `input_limit_tokens`, `role_output_limit_tokens`, `business_output_limit_tokens`（后四项无限制为 null / null when unconfigured）. `requested_reasoning` → `adapter_reasoning`（不可表达为 null / null when unavailable）, `reasoning_fallback`（见类型，正常为 null / null for exact mapping）, `reasoning_token_limit="unsupported"`, `reduction_reasons`（依实际收窄顺序去重 / ordered unique reductions）. `memory_layout_version?: 2` 仅 Main / Main only. 枚举不代表当前模型支持，A 校验精确映射和跨字段数值关系。 / A checks model support and cross-field arithmetic.
- `ModelCall.request_slot_id?: Digest` 为私有业务槽位摘要，须带原字段 `logical_key`。先沿 loop 查 Context 和对应调用，再核对槽位、存档请求和包含策略的具体键。旧记录无新增字段，按旧算法核对，不回填。 / Use the private slot digest to identify the business request independently of policy. Verify the stored request and policy-bound logical key. Reproduce legacy keys without backfilling.
- v4/4 保持。终发从关联 `model.payload` 取 `DiagnosticsCall.wire_generation?`，有证据时含 `output_field`、`output_tokens`、`thinking_type`、`reasoning_effort`。响应给 `stop_reason?`（Pi），`usage.output_tokens` 为总生成，`usage.reasoning_tokens?` 为其中推理。缺证据为 null，保留明确零。 / Keep v4/4. Project final parameters from the linked payload, Pi stop reason from the response and reasoning as a subset of total output. Preserve observed zeros and use null for unknowns. No CAS paths or request bodies.

## B · 冻结 / Freeze

- 新轮领取时 `MainPromptSnapshot.id=loopID`，`session_id` 匹配，`memory_layout_version: 2`、`memory_snapshot_ref`、`memory_message_ref` 三者同存。前者引用原 Consciousness，后者引用渲染后的完整宿主消息。实际 checkpoint 的 `Context` 同用两引用。旧 checkpoint 可只含原 `memory_snapshot_ref`。沿用 `requestBudget()`、`durableStream()` 和 `requestEvidence()` 调用。分段仍可用 v1，无法判定时 `kind` 可记 unknown。
- At claim bind the new layout and both CAS references to the loop's prompt snapshot. Keep the original Consciousness shape and a separate rendered message. Persist the effective pair on the checkpoint before sending. A reads the same session/loop snapshot. B checks contents, hashes, ownership and position. A missing layout preserves legacy placement even during reconstruction. Existing evidence v1 supports unknown block kinds.

## 定向验证 / Focused verification

Node 22.22.0 · npm 10.9.4 · `npm run types:generate` 和 / and `npm run api:generate` 各两次，两个 TS 和 OpenAPI 的 SHA-256 重复一致。OpenAPI 仍外引 schema，无文件差异。两套策略定义与依赖条件深比较一致，移除本次可选扩展后两份 schema 与父提交深比较一致。 / Both generators ran twice with stable hashes. OpenAPI retains its external references. Policy definitions and conditions matched, and removing only the extensions reproduced the parent schemas.

`node --import tsx --test --test-concurrency=1 test_case/offline/issue189/s/contracts.test.ts` 首次 1/2，Store 拒绝缺 Session 的样例 `MISSING_SESSION`。补 Session 与 Consciousness 后及最终扩充后均 2/2，跳过 0。覆盖日志重开、CAS、五角色两种档次的适用范围和越界、未知字段、v4 概览/列表/详情、v3 版本门。 / First run 1/2, missing fixture session. After adding both domain records and again after expanding coverage, 2/2 passed with no skips. Journal reopen, CAS, role and tier constraints, malformed values, v4 DTOs and v3 version gate only.

`npm run check`、TS Prettier、`git diff --check` 通过。行为与恢复验证、当前双语数据文档生成和消费者兼容由后续包执行。 / Type check, TS formatting and whitespace checks passed. Runtime behavior, actual recovery, bilingual data docs and consumers remain with later packages. No PG, model calls, deployment or full suite.
