# #189 A · 角色预算、传输与用量 / Role budgets, transport and usage

[中文计划](../../fix_20261214_issue189_budget_memory.md) · [English plan](../../fix_20261214_issue189_budget_memory.en.md) · [S](s.md) · [R2](plan-review.md) · [#189](https://github.com/ExplodeCode6324/Secretary/issues/189) · [定向测试 / Tests](../../../../test_case/offline/issue189/a/)

2026-12-14 HKT · `codex/issue189-budget-memory` → `main` · 起点 / Base `1b99247` · Node 22.22.0 · npm 10.9.4 · PostgreSQL 18.6

## 最终口径 / Configuration

Master 在实施中明确要求只用新配置，覆盖 R2 的旧配置回退和旧键重建。角色前缀为 `SECRETARY_<ROLE>_`。设置 `SECRETARY_MAX_OUTPUT_TOKENS`、`SECRETARY_COMPACTION_OUTPUT_TOKENS` 或 `SECRETARY_COMPACTION_RETRY_OUTPUT_TOKENS` 任何一项均以 `BUDGET_CONFIG_RETIRED` 拒绝，包括新旧混用。原始证据及历史诊断保留，恢复需满足新策略、槽位和当前 Main 布局。旧调用不猜键、不重派。旧脚本与断言迁移由集成阶段处理。

Master superseded R2's old-variable fallback and key reconstruction. Each retired variable above fails even alongside new settings. Historical evidence stays readable. Restoring a request requires the new policy, business slot and, for active Main work, layout 2. No speculative redispatch. Integration owns remaining fixture and caller updates.

| 角色 / Role | 产品请求与推理默认 / Defaults | A 离线七组 / A simulated sends |
| --- | --- | --- |
| MAIN | 4096 low | 8192 low |
| TASK | 4096 low | 6144 low |
| SUMMARY | 16384 → 32768 low | 8192 → 16384 low |
| EXTRACTION | 4096 low | 4096 low |
| ALIGNMENT | 16384 → 32768 off，不能关闭时记录回落 / recorded fallback if unavailable | 4096 → 8192 off |

- `budget.ts`、`settings.ts`、`summary.ts`、`maintenance-repair.ts`、`memory-extraction.ts`、`alignment-judgment.ts`、`memory-alignment.ts` 使用 `request-local-tokenizer-v3`。独立 `REQUEST_OUTPUT_TOKENS`，摘要及对齐另有 `RETRY_REQUEST_OUTPUT_TOKENS`。上限按计划继承。装箱按重试额度，实际按档次保留原请求及收窄顺序。空输入试算取首档。100000 窗、5000 安全、4096 工具预留时 Main 与 Task 可用输入分别 82712 与 84760。6144 仅用于区别 Task。带输入上限、无工具、单 token 两侧、半窗、Pi 夹限及 Responses 最小值另测。
- The files above share the same per-role tier selection. Only summary and alignment accept a retry setting. Ceilings inherit independently. Summary packs at retry size. The overview uses the initial request with empty input. The two measured tool-enabled allowances distinguish Task in the offline example. Tests also cover independent input limits, no tools, a one-token boundary, the half-window cap, Pi narrowing and rejection below the Responses minimum.
- `model.ts`、`transport.ts`、`execution-runner.ts` 按受管角色发出，验证模型与最终有效上限、思考开关、强度、互斥字段及附件，阻断四种思考预算字段。策略绑定模型、端点、适配配置、映射、角色、档位和布局。先查本 loop 的业务槽位再核对存档和策略键。已保存只重放，外部未决在途或无法证实的瞬断停发，明确瞬态拒绝沿已有退避。离线 fixture 无外发，可模拟跨进程中断重试。
- Managed streams use the actual role. The Pi hook checks the final body including attachments and rejects unsupported independent thinking budgets. Identity covers endpoint, model, compatibility, level map, role, tier and layout. Loop-scoped lookup checks the stored request before resuming. Saved responses replay once per read with no new send. External uncertainty blocks redispatch. Witnessed transient refusals retain the existing retry rules. Offline fixtures can simulate interruption recovery without external effects.
- `provider-usage.ts`、`request-fingerprint.ts`、`diagnostics.ts` 在现有 SSE 副本上限单行 1 Mi 字符、总计 16 MiB，响应保存不等流关闭。发前 Context 与终发计量分开。明确零保留，缺失、迟到、畸形或矛盾字段记空，推理属于总生成。仅同链、同策略、可信完整前缀及已核实 prompt 可校准。模拟 #127 e1 的空正文、length、4096 全为推理，受限重试原请求 18000 实发 8192。另测坏 JSON、空回复、402 和成功。对齐 300 选一行，重启后同一片按 2400 请求受限为 1800。
- The bounded SSE observer handles injected fetch wrappers. Missing or contradictory evidence stays unknown. Observed zero is preserved. Reasoning is part of total generation. Calibration requires a checked prompt and the same live chain, configuration and complete prefix. The simulated exhaustion, malformed JSON, empty reply, rejection, retry and single-row alignment cases above are deterministic witnesses only.

## 验证与首错 / Tests and first failures

专用 0700 临时根、私有 PG Unix socket，空环境仅注入工具路径、隔离 HOME/TMPDIR 及专用测试 DSN。下列文件组相对于 `test_case/offline`，每组用 `node --import tsx --test --test-concurrency=1`。同树并行开发，数字按运行分列，不累计。 / Private directories and socket-only PostgreSQL. File groups below are relative to the offline root. Runs overlapped other packages in this tree. Counts are separate snapshots.

| 组 / Group | 结果与处置 / Result and disposition |
| --- | --- |
| `issue123/{capacity,replay,diagnostics}`, `issue91/live-budget`, `issue145/wp6-response`, `issue93/summary-budget`, `issue103/guidance` · `.test.ts` | 首轮 40/47。两项授权在仓库内临时根为 WAIT_PRECONDITION，另五文件在用量接口切换时导入失败。临时根移出仓库，恢复 #123 调用入口后 58/58。此轮在 Master 新要求生效前。 / Two scope failures and five module-load failures. The rerun passed after isolating the temp root and restoring the prompt-only callback. This predates the final configuration change. |
| `issue189/a/config`, `issue189/a/recovery`, `issue189/a/wire` · `.test.ts` | 配置首次 4/5，变更端点样例误用原值。恢复首次 2/3，尝试修改不可变 Context 被拒，改为创建独立旧记录。wire 4/4，补对齐后 5/5。 / Corrected a duplicate endpoint fixture and seeded an old record separately after IMMUTABLE_RECORD. All included in the final group. |
| `issue145/{wp1-schedule,r1-b1,wp6-owner-recovery}`, `issue103/guidance`, `issue81/provider`, `issue80/review` · `.test.ts` | **90/92**。交集成处理两项。wp1-schedule:578 手工维护后 73728 窗有 WORKING_MEMORY、CONTEXT_COMPACTION 各一次，单独复算 77662 窗仅前者。review:196 将已结束 Main 改为 IN_FLIGHT 后无活动 checkpoint，拒绝派发。 / Two earlier assertions need integration updates. Manual compaction produced two committed job types at 73728, one at 77662. The old replay test tried to resume an already finished Main loop without its active checkpoint. |
| `issue123/{capacity,replay,diagnostics}`, `issue91/live-budget`, `issue93/summary-budget`, `issue145/wp4-watermarks-pg`, `issue189/a/*.test.ts`, `issue81/provider` · 其余均为 / other suffix `.test.ts` | 局部首次 25/26，空环境未传 PG 用户，补专用 DSN 用户后单测 1/1。扩展 37/37，再补 503 与不明网络结果防重，最终 **38/38**，跳过 0。 / Missing PG username in the isolated environment fixed in the test DSN. Final run includes the witnessed refusal and uncertain network tests. No skips. |

`npm run check` 首次发现调用恢复参数空值及 #91 角色类型，随后发现 #123 回调缺失。B 并行期间一次 Main 类型缺失。最终通过，A 文件 Prettier 与 `git diff --check` 通过。 / Initial type errors involved nullable resume input, #91 roles, then #123's callback and a concurrent Main edit. Final type check and A formatting/whitespace checks passed.

终组私有 TAP SHA-256 / Final private TAP SHA-256 `112a124b279003309c810b2fba6560fda6746db1bb8c501c90f621c6d6358273` · 90/92 组 / expanded run `3c7823cc964f0cac1e241afd43ec69bcf9325df9622d1e1597f05d41c88be6f6`。

核对私有 PG 数据目录、无其他客户端及测试库残留后执行 `pg_ctl -w stop -m fast`，状态确认无服务、PID 文件和套接字。私有回执留待归档。未跑全量、真实模型、CI 或部署。 / Verified cluster ownership, no other clients and no residual test databases. Shutdown confirmed by status, PID and socket absence. Private receipts retained for archival. No full suite, live model, CI or deployment.
