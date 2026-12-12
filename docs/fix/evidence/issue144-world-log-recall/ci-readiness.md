# macOS worker 启动进度与失败清理 / macOS worker startup progress and failure cleanup

2026-12-12；Issue #144，PR #184，`codex/issue144-world-log-recall` → `main`。基线 `d1c32b564d523ffe144c9ba3ff330b22eba72529`。范围仅为 benchmark 生命周期与 fixture，不改变 Core 产品代码、模型提示、模型请求或 CI 工作流期限。

2026-12-12; Issue #144, PR #184, branch `codex/issue144-world-log-recall`, target `main`. Baseline `d1c32b564d523ffe144c9ba3ff330b22eba72529`. Scope is benchmark lifecycle and fixtures; Core product code, model prompts/requests and CI job deadlines are unchanged.

## 首次失败与定位 / First failure and diagnosis

最终 CI run `48915917644` 的 macOS job `150442739863` 为 900/908：7 项 `Domains.start` 等待就绪超时，另 1 项 #93 策略 fixture 由独立工作包处理。self-check 的首个成功启动等待 24,540 ms，后续 restore-continue 在 30,017 ms 超时。保留原始 CI 日志及回执；它们没有 worker 阶段日志，不能单凭这些日志把每次失败都判为同一内部阶段。

Final CI run `48915917644`, macOS job `150442739863`, was 900/908: seven `Domains.start` readiness timeouts plus one #93 policy fixture handled separately. The self-check's first successful readiness wait took 24,540 ms; later restore-continue timed out at 30,017 ms. Original CI logs/receipt are retained. They did not record worker phases, so those logs alone cannot prove the exact internal phase of every failure.

本地 Darwin、Node 22.22.0、`CI=true`、移除环境数据库 URL 的真实 before-retire 恢复用例在未修改基线上通过（39,139 ms，两次启动）。实际 worker 采样显示高 CPU，配置已经写入，尚未发布就绪。独立同路径容量预测的 CPU profile 显示 `App.open` 224.9 ms、`capacityForecast` 15,495.4 ms；其中 `js-tiktoken.bytePairMerge` 自身约 11,006 ms。预测在 `serveCore` / ready 文件之前同步执行，两种 profile、三个模型、每组 24 × 2048-byte 合成来源全部重算。新增阶段观测也显示首个预测格完成于约 12.2 秒，全部预测约 16.2 秒，Core 打开约 967 ms。故固定“整个启动 30 秒”把有限且持续推进的离线 CPU 工作误当作无响应；不是 socket 路径或数据库就绪条件的证据。

The unmodified local Darwin/Node 22.22.0 baseline, with `CI=true` and the ambient database URL removed, passed the actual before-retire recovery fixture in 39,139 ms across two starts. Sampling found a CPU-busy worker after configuration publication but before readiness. A separate same-path CPU profile measured `App.open` at 224.9 ms and `capacityForecast` at 15,495.4 ms, including about 11,006 ms of self CPU in `js-tiktoken.bytePairMerge`. Before `serveCore`/ready publication, startup synchronously recomputes both profiles, all three models and 24 × 2048-byte synthetic sources per cell. Added phase observations put the first completed forecast cell at about 12.2 seconds, all forecasts at 16.2 seconds and Core opening at 967 ms. Thus the fixed 30-second whole-start deadline can classify finite progressing offline CPU work as unresponsiveness; the evidence does not indicate a socket-path or database-readiness failure.

另外确认真实清理缺口：`Domains.start` 等待就绪失败仅停止 worker，没有停止其自建 PG；recovery fixture 跳过 INCOMPLETE，archive fixture 到 start 返回后才记 run ID。失败可以留下后台 PG，随后测试持续累积资源。此缺口与具体超时阶段无关，需单独修复。

A separate cleanup defect is confirmed: failed readiness in `Domains.start` stopped its worker but left its owned PG running; recovery fixtures skip INCOMPLETE runs, and the archive fixture recorded its run ID only after start returned. Failed starts could therefore accumulate background PG resources. This defect is independent of the precise timeout phase and is fixed separately.

## 处理合同 / Revised contract

- 仍是 30 秒**无进展**期限，用单调时钟；不是提高单个无响应阶段的期限，也不是给普通实验增加总时间/请求/来源数上限。
- The bound remains 30 seconds **without progress**, measured monotonically. No stalled phase receives a larger allowance, and no overall experiment/time/request/source cap is introduced.
- 父进程冻结有限且有序的 9 个阶段：permit 验证、Core 打开、RC/DEP 各三个模型预测完成、预测文件写完。只有来自该 child IPC 且 id/nonce 匹配的下一个准确阶段续期；重复、越序、未知、身份错误、阶段序列耗尽后的消息均无效。无 heartbeat 续期。child 退出立即失败，原 ready PID/nonce 与 Core endpoint/domain 身份检查保留。
- The parent defines nine finite ordered stages: permit validation, Core opening, each of three completed model forecasts for RC and DEP, and forecast-file publication. Only the next exact stage on that child's IPC channel with matching id/nonce renews the deadline. Replay, out-of-order, unknown, wrong-identity and exhausted-sequence messages do not renew it; there is no heartbeat renewal. Child exit fails promptly; existing ready PID/nonce and Core endpoint/domain identity checks remain.
- 预测算法、全部模型/profile、合成来源及输出未减少。成功/失败保存仅含阶段、耗时、退出状态的私有回执；失败也向 CI 输出同样的无凭据元数据。原 worker log、journal、请求及配置不上传。
- Forecast algorithms, all model/profile cells, synthetic sources and outputs remain unchanged. Success/failure receipts contain only stages, timings and exit status; failures print the same credential-free metadata to CI. Raw worker logs, journals, requests and configurations are not uploaded.
- 就绪失败首先保存原错误和证据，核验身份后停止该 worker 与其 owned PG；清理错误另存，不覆盖首错。保留原 Core/worker 数据。archive fixture 在 create 返回时即记住 ID。
- Readiness failure preserves the original error/evidence, stops the identity-verified worker and its owned PG, and records cleanup errors separately without replacing the first failure. Original Core/worker data remain. The archive fixture records its ID immediately after create.

## 验证 / Validation

私有证据位于 `.local/issue144-wp2/macos-readiness/`：原基线恢复日志、worker sample、CPU profile、阶段回执、测试日志及本包 owned PG 清单。无真实 provider 调用，无 NAS 复制。首次 typecheck 发现两处新增测试 TypeScript 类型错误，修正后通过。初次 startup 回归 5/5：有进展超过单期限后 ready、无进展及重复/错误消息有界失败、序列耗尽不能延长等待、child 退出立即失败、真实 Core/PG ready 身份损坏后的完整停止与首错/预测/原始状态保留。

Private evidence under `.local/issue144-wp2/macos-readiness/` includes the baseline recovery log, worker sample, CPU profile, phase receipts, test logs and package-owned PG manifest. No live provider calls or NAS copy occurred. Initial typecheck caught two typing errors in the added tests; both were corrected and typecheck passed. The initial startup regression passed 5/5: progressing readiness beyond one interval, bounded stalled/replayed/invalid progress, no renewal after the finite sequence ends, prompt child-exit failure, and actual Core/PG malformed-ready cleanup preserving the first failure, forecasts and original state.

完整定向 archive/guards/recovery/startup 链为 24/25（425.7 秒）。唯一失败为 self-check 的 `FROZEN_SOURCE_CHANGED`：并行的 #93 fixture 提交在本用例两次启动之间改变了 HEAD，冻结保护正确拒绝继续；这不是就绪失败。保留首错后，在稳定 `36aecf9` + 本包工作区修订上仅重跑受影响自检，通过 1/1（86.1 秒），内部六项全部 PASS。因此 25 项定向覆盖均已通过，未重跑已通过项。最终 typecheck、docs:check、diff 检查通过。归属清单核验 15 个本包保留设施、24 个 run：全部 worker STOPPED，24 个 PG system ID 匹配且均无 postmaster，原数据保留、未复制 NAS。清单与证据待纳入本轮私有聚合备份。本地通过不替代准确候选的独立复核或托管 CI，也不是完整 benchmark 验收。

The full targeted archive/guards/recovery/startup chain was 24/25 (425.7 seconds). The sole failure was self-check `FROZEN_SOURCE_CHANGED`: the parallel #93 fixture commit changed HEAD between starts, and the freeze guard correctly refused continuation; this was not a readiness failure. After retaining that first failure, only the affected self-check was rerun on stable `36aecf9` plus this package's working changes: 1/1 passed (86.1 seconds), with all six internal cases PASS. All 25 targeted cases therefore have passing evidence without repeating the already-passing cases. Final typecheck, docs:check and diff checks passed. Ownership verification covers 15 retained package facilities and 24 runs: every worker is STOPPED, all 24 PG system IDs match, no postmaster remains, and original data are retained without NAS copying. The manifest/evidence await this turn's private aggregate backup. Local success does not replace independent review or hosted CI for the exact candidate, and is not full benchmark acceptance.

复现实验入口 / Reproduction commands:

```sh
env -u SECRETARY_TEST_DATABASE_URL CI=true node --import tsx --test --test-concurrency=1 \
  test_case/offline/benchmark/archive.test.ts test_case/offline/benchmark/guards.test.ts \
  test_case/offline/benchmark/recovery.test.ts test_case/offline/benchmark/startup.test.ts
env -u SECRETARY_TEST_DATABASE_URL CI=true node --import tsx --test --test-concurrency=1 \
  --test-name-pattern='actual Core/PG isolation' test_case/offline/benchmark/guards.test.ts
npm run check
npm run docs:check
git diff --check
```
