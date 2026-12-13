# #127 macOS 首错与恢复测试修订 / First macOS failure and recovery test fix

[本地送审 / Local review](local-pr.md) · [PR #187](https://github.com/ExplodeCode6324/Secretary/pull/187) · [macOS job](https://github.com/ExplodeCode6324/Secretary/actions/runs/49087031343/job/150994775752)

## 首错 / First failure

2026-12-13 · `6aa259064250b0b7e67e868e5e3bbb210bd741f5` → `main` `b3d8996` · PR merge `f2646fb1b25eec4be25a3294462a913ec2efc07b` · macOS 15 · Node 22.23.5 · **915/916**.

第 159 项在 [recovery.test.ts 第 344 行](https://github.com/ExplodeCode6324/Secretary/blob/6aa259064250b0b7e67e868e5e3bbb210bd741f5/test_case/offline/benchmark/recovery.test.ts#L344) 等待首次本地推送进入 `DISPATCHED`，20 秒后由 `io.ts:421` 报 `WAIT_TIMEOUT`，用例耗时 50.261 秒。尚未安排 AT 或恢复。完整日志私存，SHA-256 `7fcd9928add82df6b8ed943e4ff1eea8805f5100cd545e04417af50ff1a8a62f`。

Case 159 timed out at the first local push wait after 20 seconds, before AT scheduling or restore. The case took 50.261 seconds. The full job log is retained privately under the digest above.

## 时序复现 / Reproduction

- 本机原样首测 1/1。仅调整发消息时机的三个独立探针均通过。在私有副本中，允许就绪后第一个 300 ms pump 运行，暂缓第 2–6 次，消息最早于就绪后 330 ms 发送。写入任务成功，Main 第一次请求的末两条依次为 `BENCHMARK_NOTIFY` 和任务 `RESULT`。两项输入，零推送，零接收记录，同一处等待 20 秒超时，0/1。
- The unchanged test passed locally, as did three separate probes varying only message timing. A private copy allowed the first 300 ms pump, suppressed ticks 2–6 and sent the message no earlier than 330 ms after readiness. The write succeeded. Main's first request ended with `BENCHMARK_NOTIFY` followed by task `RESULT`. Two inputs produced zero pushes and zero sink entries. The same push wait timed out after 20 seconds, 0/1.
- [Main](../../../../src/pi_secretary/src/main-loop.ts) 允许普通输入与成功反馈同批。[脚本模型](../../../../test_case/online/benchmark/worker.ts) 只对末条含通知标记的用户消息调用 `MasterInteract`。探针证实测试依赖调度顺序。托管日志无请求内容，无法确认当时的具体顺序。
- Main can batch ordinary inputs with successful feedback. The scripted worker calls `MasterInteract` only when the last user message contains the marker and ends the request. The probe establishes a race in the test. The hosted log lacks request contents, so its precise ordering remains unknown.

## 修订与复测 / Fix and retest

`512a0581f542a4fdfdcf23717bd15e928ba6f6ee` · macOS · Node 22.22.0 · PostgreSQL 18.6

```sh
CI=true npx tsx --test --test-concurrency=1 --test-name-pattern='counted local push' test_case/offline/benchmark/recovery.test.ts
```

仅调整本例，等待新域中唯一的写入执行成功且反馈成为首项输入，再发通知。保留原有等待上限、停机早于到期、错过 AT 后暂停且无执行、就绪后 AT 成功，以及恢复后每笔既有推送恰好一次的断言。产品、脚本模型和 CI 范围不变。

Only this case changes. It waits for the sole write in the fresh domain to succeed and its feedback to enter as the first input before sending the notification. All deadlines and assertions remain, including stop before the due time, pause with no missed AT execution, successful post-ready AT execution and exactly one sink record per previous dispatch after restore. Product code, worker and CI selection are unchanged.

- 在 `6aa2590` 加该修订上，正常入口 **1/1**，同扰动另测 **1/1**，均无跳过。核对测试文件与修订提交一致。七个隔离测试域均已停机，核对 worker 退出、无数据库 PID 文件、无外部模型派发。类型、修改文件格式、文档及差异检查通过。修订后托管 CI、全量测试和记忆性能为 `NOT_TESTED`。
- On `6aa2590` with the fix, the normal command passed **1/1** and the same timing probe separately passed **1/1**, with no skips. The tested file matches the fix commit. All seven isolated test domains stopped, with workers gone, no PostgreSQL PID files and zero external model sends. Type, changed-file formatting, docs and diff checks passed. Hosted CI, the full suite and memory performance on the revision are `NOT_TESTED`.
