# #189 I2 · 限定派发与原文核验 / Restricted dispatch and Log verification

2026-12-14 HKT · `ExplodeCode6324/Secretary` · `codex/issue189-budget-memory` → `main` · I2 `95507c86026bd24787ba578df8c8c10f5664d9e5`

[计划](../../fix_20261214_issue189_budget_memory.md) · [English plan](../../fix_20261214_issue189_budget_memory.en.md) · [决定 / Decision](decision.md) · [R2](plan-review.md) · [#125 原入口 / Original procedure](../issue125-integration/c.md) · [#189](https://github.com/ExplodeCode6324/Secretary/issues/189)

## 范围 / Scope

[驱动](../../../../test_case/online/issue125/run.ts)沿用 #125 入口，派发仅接受本分支、本次独立目录和 `issue189-budget-memory-v1`。不得加载或重派 #125 的冻结或未决槽位。旧版报告仅按原有规则解释，不能用于本轮准入。生产入口与旧证据均未修改。

[The driver](../../../../test_case/online/issue125/run.ts) accepts only the current branch, private #189 root and new profile for dispatch. Never import, resume or resend #125 reservations. Historical reports keep their original interpretation. Deployment paths and historical receipts are unchanged.

- [配置与原件 / Configuration and originals](../../../../test_case/online/issue125/plan.ts) 使用 #125 四册 880 条、纠正、两次普通等待、短问、重启和首次旧签问题。五角色窗口 100,000，无单独输入上限，工具预留 4096，安全 5%，压缩 0.30/0.60/0.80，World on/shadow，普通 8 轮或 60 秒、最短 120 秒，对齐周期 120 秒。无 quick、强制清空、模拟时钟或闲置软重置。 / Original inventory, correction, two waits and first question after process replacement. All windows are 100,000 with no extra input cap. Tool reserve 4096, safety 5%, pressure thresholds 0.30/0.60/0.80. World on/shadow. Ordinary 8 turns or 60s, minimum 120s. Alignment 120s. No accelerated clock, forced clearing or idle reset.
- [实际发参 / Wire checks](../../../../test_case/online/issue125/generation.ts) 按实际角色校验两档、上限、推理、工具链、输出字段和物理余量。下表按工作负载请求列，非产品默认或 #8 配置。 / Check the selected role, tier, ceiling, reasoning, tool chain, unique output field and window. These are workload settings only.

| 角色 / Role | 首轮 → 重试 / Request | 角色上限 / Ceiling | 推理 / Reasoning | 可用输入 / Usable input |
| ----------- | --------------------- | ------------------ | ---------------- | ----------------------- |
| Main        | 8192                  | 8192               | low              | 82712                   |
| Task        | 4096                  | 4096               | low              | 86808                   |
| summary     | 8192 → 16384          | 16384              | low              | 86808 → 78616           |
| extraction  | 4096                  | 4096               | low              | 90904                   |
| alignment   | 4096 → 8192           | 8192               | off              | 90904 → 86808           |

[控制](../../../../test_case/online/issue125/control.ts)冻结独立预期、完整输入、请求 ID、HEAD、源码树、Pi、依赖、运行环境及五角色概览。[发送](../../../../test_case/online/issue125/wire.ts)保留发前与终发两套计量，核唯一载荷、session、业务槽、逻辑键和响应身份。发前独占，SDK 重试 0、无重定向。原始流按每帧核验，推理是总生成的子集，独立思考硬限 unsupported，缺测、矛盾或超界保持未知。计费字段与原始 prompt 分列。保存的响应及 v4 同水位概览、分页、逐条详情与原始流分别核对。

[Control](../../../../test_case/online/issue125/control.ts) freezes inputs, separate expectations, request IDs, revision, Pi, dependencies, environment and all five overview budgets. [Transport](../../../../test_case/online/issue125/wire.ts) retains preflight and final measurements, binds the session, unique payload, business slot, logical key and response IDs, and reserves before dispatch. No redirects or SDK retries. Check each frame. Reasoning is a subset of generation. No independent hard budget. Missing, conflicting and invalid counters remain unknown. Keep billing, stream, saved response and v4 overview, paginated list and details separate.

[只读复算](../../../../test_case/online/issue125/report.ts)校验封存摘要、journal/CAS、进程替换和 PG 停机及恢复。Main 按[检查点与消息位置](../../../../test_case/online/issue125/layout.ts)核唯一头、turn、真实批次和保护尾部，同文不按前缀认领。对照 `projection.crops`、`cycles`、`exits` 中的实际压力、裁剪原因、提交、提取、合并、证明、水位、窗口与相邻 Main，核对原件字节、身份和分片。逐项检查 [coldEvidence](../../../../test_case/online/issue125/cold.ts) 的 `trace` 和 `reads`。只有换进程后首问，经有效 Log 指针、事件、原件 hash、Unicode 范围、工具 ID 及下一实际请求验证的原片才可计入。保留与退出、取回与采用分别报告。机械候选须另审所有载荷中的释义、合法常驻、回显与其他角色，以及纸张 B4、页码已核、原稿仍等通知和无重复效果。

[Offline audit](../../../../test_case/online/issue125/report.ts) verifies the seal, journal/CAS, process replacement and stopped/restored PG. [Layout](../../../../test_case/online/issue125/layout.ts) binds one memory header, turn and input batch to the protected checkpoint by position, even for identical text. Inspect actual crop pressure, reasons, committed summary, extraction merges, proof, watermark, window and neighboring Main requests. [Cold evidence](../../../../test_case/online/issue125/cold.ts) requires the first question after restart, an authentic Log event, original hash, Unicode slice, tool ID and exact result in the next request. Report exit, retrieval and adoption separately. Independently review paraphrases and exposure across all roles, retained facts, B4, finished page check, the outstanding original check after notice and absence of duplicate effects.

## I2 验证与首错 / Verification and first failures

同树并行，I2 独立 Unix socket PG 18.6、Node 22.22.0、npm 10.9.4，`umask 077`。私有目录启动 `issue145/pg.ts` 的 create/stop，空环境中保留 PATH、设 LC_ALL=C，子测试只传 PATH 和该库的 SECRETARY_TEST_DATABASE_URL。唯一启动首错为未设 LC_ALL 时 macOS postmaster 多线程启动失败，日志确认已关闭。 / Concurrent development, private socket-only PG. The isolated harness used create/stop with PATH and LC_ALL=C, passing only PATH and the private test DSN to test children. Omitting LC_ALL caused the initial macOS multithreaded startup failure. Shutdown was confirmed.

```sh
node --import tsx --test --test-concurrency=1 \
  test_case/offline/issue189/driver/driver.test.ts \
  test_case/online/issue125/run.test.ts test_case/online/issue125/opportunity.test.ts
npm run check
node_modules/.bin/prettier --check test_case/online/issue125/*.ts test_case/offline/issue189/driver/*.test.ts
git -c core.fsmonitor=false diff --check -- test_case/online/issue125 test_case/offline/issue189/driver
```

- 首次类型检查发现报告两个隐式 any 及并行组的详情类型，修后通过。合组初跑 21/22，旧 F2 适配测试手动标记受管流却缺最终校验 hook，0 次发出。补真实校验、摘要和 stop 校验后该文件 8/8。新增压力用例初跑 6/7，误期最后一条才退出。两册局部样例在第一册即过普通压力线，实为步骤 2→3，现逐 ID 核相邻请求及后续仍无原件。两次合组均 23/23，零跳过；终组 TAP SHA-256 `33c1fae4eda3b3ca8f0ffb791ae47ae50f12d0f4003fa4f13147bd9f30299433`。TS、Prettier 和路径差异检查通过。
- The first type check found two implicit report callback types and a concurrent detail type error. First combined run 21/22. The previous managed-stream test lacked the final hook and reached zero sends. After adding final payload validation, digest and stop checks, that file passed 8/8. The additional pressure run started at 6/7. In this focused script volume one already triggered pressure, so the correct adjacent Main IDs were steps 2→3. The regression also checks subsequent absence. Both combined reruns passed 23/23 without skips. The digest above is the last TAP. Type, formatting and scoped diff checks passed.
- [确定性测试 / Fixtures](../../../../test_case/offline/issue189/driver/driver.test.ts) 核五角色七档、推理用尽及计量异常。两种原片经实际 Core 工具、PG、Pi 和模拟 SSE 可见，常驻样例不计冷读。另核同文、非原件、错事件/域、未实际退出、索引落后、头/World/早期工具已含答案、工具结果缺失和码点错位。 / Seven role/tier combinations, reasoning exhaustion and usage anomalies. Real Core tools, PG and Pi with scripted SSE verified both Log paths and rejected resident answers. Additional counterexamples cover identical text, derived data, wrong event/domain, missing exit, index lag, prior leaks, missing results and Unicode offsets.
- 首个 Task 模拟随 Main 反馈和维护多出四次生成，改为正常 Scheduler 的一次 tick 并等 idle，验证无 Operation、授权或工作区文件。仅测一次 Task 输出，未派发后续反馈。并行期间的 cut 演练通过，属早期快照。I2 提交上执行下列受控中断和 Task 模拟，同树其他包未完成，非 K 放行。 / First Task rehearsal also issued four automatic feedback/maintenance generations. The supplement now uses one Scheduler tick and idle, checks no operations, grants or files, and leaves feedback unpumped. An earlier cut rehearsal passed. The following checkpoint and Task simulations used the I2 commit while other changes were in progress. They do not admit K.

```sh
umask 077
D=test_case/online/issue125
ROOT="$PWD/.local/issue189-driver"
issue189driver() { env -i PATH="$PATH" node --import tsx "$D/run.ts" "$@"; }
issue189report() { env -i PATH="$PATH" node --import tsx "$D/report.ts" "$ROOT/$1" "$2"; }
# Actual I2 labels. Never reuse them. Save private output outside the sealed trees.
issue189driver simulate i2p2 checkpoint
# Intentional SIGKILL. The controller returns 1. CLOSED is its final field.
issue189report i2p2 "$CLOSED"
issue189driver resume i2r2 i2p2 "$CLOSED"
issue189report i2r2 "$SUCCESSOR_CLOSED"
issue189driver resume i2dup2 i2p2 "$CLOSED"
issue189driver simulate i2t4 task
issue189report i2t4 "$TASK_CLOSED"
```

| 编号 / Run | 关闭摘要 / Sealed SHA-256                                          | 结果 / Result                                                                          |
| ---------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| i2p2       | `6785895d940b579592fa0539a88b45f0c6d6e85c859230b8c0cf4960926a1a37` | INCOMPLETE，第一轮完成后停 / stopped after first input                                 |
| i2r2       | `230f4ba4d0265058e0833f5001cf8c942622cb026d67fcf5dfecec61cbe6143f` | FIXTURE_ONLY，同域两个进程、两步各一次 / same domain, two processes, one call per step |
| i2dup2     | 无 / none                                                          | SUCCESSOR_ALREADY_RESERVED，未建目录 / no directory created                            |
| i2t4       | `63f2b985f8c5c0426af95e105be6780d17e90d6534ea1a074d083e8f4cc09ad5` | FIXTURE_ONLY，单 Task、结果 41 / one Task, result 41                                   |

本包 9 个模拟运行均核对 PG 和恢复副本的停机回执及 `pg_ctl status` 返回 3。未读凭据或发真实请求，未跑完整 cold、verify、#8、CI 或部署。 / All nine rehearsal bundles had PG and restore stop receipts and status 3. No credential access, provider requests, full cold, full verify, #8, CI or deployment.

## 后续操作 / Next operators

集成者在干净 HEAD 用上文函数和全新编号执行下列模拟及停机复算。取原控制器最后一行第 4 项为 CLOSED，日志和报告保存于封存目录之外的私有位置。模拟不证明服务能力。真实派发前必须按计划在最终 K 上通过完整隔离 verify。

On a clean candidate, run the simulation below with fresh labels and the functions above. Use field four of the controller's original last line as CLOSED. Store logs and reports outside the sealed directory in private storage. Simulation establishes no provider behavior. Final K must pass the full isolated verify before any paid call.

```sh
issue189driver simulate "$SIM" cold
issue189report "$SIM" "$CLOSED" > "$PRIVATE_REPORT"
```

仅 C 执行真实段。核实 K、Pi、H（benchmark 读取器提交）、远端服务目录、原 Hermes Go 工作区、账户和可用资金。按 [#125 账单字段](../issue125-integration/c.md)逐次记录 0600 无链接 JSON，另要求布尔 `fundsConfirmed=true`，时间带时区。未知额度栏写 UNKNOWN 和 reason。身份、模型、路由或可用资金不可确认即停。专用凭据文件 `issue189-go.key` 沿用该文要求的独立私有测试凭据目录，严禁归档。下列步骤分别执行，逐步核对，探针独立计费。

Only C may use the following live steps. Verify K, Pi, H (benchmark reader commit), service catalog, same Hermes Go workspace, account and funding. Each billing observation uses the [#125 fields](../issue125-integration/c.md), a timezone-aware timestamp and boolean `fundsConfirmed=true`, private 0600 regular files without links. Give a reason for unknown counters. Stop on unknown identity, model, route or available funds. Keep `issue189-go.key` in the prescribed separate test credential directory and outside archives. Verify each step before proceeding. The probe is separately billable.

```sh
TOKEN=$(issue189driver freeze "$P" probe "$PROBE_BEFORE" "$H")
issue189driver probe "$P" "$TOKEN"
issue189driver record-probe "$P" "$TOKEN" "$PROBE_AFTER"
FROZEN=$(issue189driver freeze "$LABEL" cold "$NOW" "$H" "$P" "$TOKEN")
issue189driver live "$LABEL" "$FROZEN"
issue189report "$LABEL" "$CLOSED" > "$PRIVATE_REPORT"
issue189driver record-run "$LABEL" "$CLOSED" "$AFTER"
# Only if the sealed cold run completed with zero Task calls.
SUPPLEMENT=$(issue189driver freeze "$T" task "$TASK_BEFORE" "$H" "$P" "$TOKEN" "$LABEL" "$CLOSED")
issue189driver live "$T" "$SUPPLEMENT"
issue189report "$T" "$TASK_CLOSED" > "$PRIVATE_TASK_REPORT"
issue189driver record-run "$T" "$TASK_CLOSED" "$TASK_AFTER"
```

按 [#125 恢复规则](../issue125-integration/c.md)使用 `issue189driver pause "$LABEL" "$FROZEN"`。仅已完整封存的 cold 安全边界可由 `issue189driver resume "$NEW_LABEL" "$LABEL" "$CLOSED" "$NEW_BILL"` 唯一接续。需重验旧进程退出、journal、槽位、PG 及账单，保留各目录、相邻隐藏后继台账和 `.post.json`。任何未决派发、拒绝、身份漂移或未知效果先停发对账。不得手动调用 worker 或用新编号重复未决请求。未观测角色或工具路径如实列未测。

Use the [#125 recovery protocol](../issue125-integration/c.md) with the two commands above. Only a fully sealed safe cold boundary permits a single live successor. Revalidate process exit, journal, ledger, PG and billing. Preserve bundles, sibling hidden successor claims and post-run receipts. Stop and reconcile uncertain dispatches, rejections, identity drift or unknown effects. Do not invoke the worker manually or repeat an unresolved request under a new label. Report uncovered roles and tool paths explicitly.
