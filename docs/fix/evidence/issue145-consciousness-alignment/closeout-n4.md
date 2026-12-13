# #145 N4 · 到期登记故障隔离 / Isolating due-registration faults

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [R3](implementation-review.md#r3--pass_pending_ci)

起点 / Base `96a178c50ccd8ea100494d711b21a8a63b26196a` · 代码与测试 / Code and tests `a3b50ce450437d6d96e32e60c9fe50ff471a8a3e`

## 故障与恢复 / Failure and recovery

[App.pump](../../../../src/pi_secretary/src/app.ts) 首句同步登记到期，抛错时其余工作均被跳过，服务定时器会吞掉该次拒绝。现仅在登记处隔离可写 Store 的异常。每个 App 连续失败期间，首错以 HOST 的 SYSTEM 事件 `alignment.due_registration_failed` 持久保留，可按事件类型、时间和 `schedule_id` 查找，`error_digest` 为错误消息的 SHA-256。异常原文不写入事件。若连事件也写不成，向 stderr 输出同一脱敏信息一次。Store 已不可写或写事件时失去写权仍向上传错。下次成功登记解除故障标记，之后再失败可重新留证。

[Host](../../../../src/pi_secretary/src/host.ts) 在 Main drain 完成时接收最新登记结果，多个 tick 可共享该 drain。[维护仲裁](../../../../src/pi_secretary/src/memory-maintenance.ts) 先照常处理普通维护，登记失败期间跳过对齐的再次读表及取权。无补偿写入、额外时钟或手工派发。[原登记逻辑](../../../../src/pi_secretary/src/memory-alignment-schedule.ts) 在下一次 pump 重读持久锚点、下一边界与 pending。提交前失败保留原边界，提交后丢确认保留已推进的边界和 pending。存储和 API schema 均未变。

An exception at the start of the pump used to skip all following work. The timer discarded the rejection. The pump now records the first fault per continuous outage per App as a SYSTEM event with the schedule ID and a digest. If the event itself fails, stderr receives the same redacted evidence once. Loss of Store writability still propagates. Main, Settings and ordinary maintenance retain their turns. Only alignment waits for successful registration. The latest result gates shared drain callbacks. Retry uses the persisted cadence and pending identity, including when the original commit succeeded but its acknowledgement was lost.

## 首错与验证 / First failures and verification

[故障注入用例](../../../../test_case/offline/issue145/closeout-n4.test.ts) 使用隔离 Store、脚本流、10 秒配置与每 Store 的测试时钟。下表列本地 TAP 的 SHA-256。 / The tests use isolated Stores, scripted streams, a 10-second period and a per-Store clock. Hashes identify the private TAP files.

| 阶段 / Stage | 结果 / Passed | 观察 / Observation | SHA-256 |
| --- | --- | --- | --- |
| 初试 / Initial | 0/5 | 3 次登记异常。另 2 例的维护提前到期、不可写测试未推进时钟。 / Three registration failures and two fixture precondition errors. | `c0f33ef8c4b3b3bf9e35bff4d86d972a61b47ba30eb178bb220955cbc4d1a763` |
| 修正夹具，原代码 / Baseline | 1/5 | 可写时 4 例都因登记失败拒绝 pump，不可写停止通过。 / All four writable cases rejected the pump. | `6bd9dce7721057674d89651102eb5920a0c1f7fbcd3fc8a2f1c897729a9e8671` |
| 仅隔离抛错 / Catch only | 4/5 | 丢确认后当轮已创建 1 个对齐 job。 / A lost acknowledgement still led to an immediate claim. | `474ff63d914459d1acbc21dc8d6ca05f9ea904d391f946d92dc023c7222cca68` |
| 追加读故障 / Read fault | 0/1 | 同一轮读表 2 次。 / The same pump read the failing schedule twice. | `83db732ff840539fcbc48d6ec5da1706bab885b4d6f5ac7bf0af5e1a50bbb422` |
| 延后取权 / Defer alignment | 6/6 | 首轮复测通过。 / First retest passed. | `6ea1b9196237cdef7c9bb00185d966372cc6176c31a77f77d01a8c5c16a04b9d` |
| 定向回归 / Regression | 40/40 | 上述 6 例及日程、维护、空闲 pump 的 34 例。 / Six new and 34 existing cases. | `eb107efa5ac3b1c8b2e95e22842bb41016b513aae8bfe49cadaa06e03f1bd757` |
| 最终专项 / Final N4 | 7/7 | 加入共享 drain、旧 pending 合并与再次故障。 / Added shared-drain, pending coalescence and recurrence coverage. | `091ba5463300c893fca22ab8c6197908668b315d6f26e9fddeb8f75005d60769` |

Main 输入到 HANDLED，阻止 Settings 请求主动 tick 后只由 pump 启动并达到 APPLIED，普通维护 COMPLETE 且提取已合并。两次登记失败后跨三个到期边界保留原触发 ID，合并计数 2。丢确认后重开 App 消费原 pending。两条恢复路径均只有 1 个 NO_CHANGE job、1 次脚本化对齐调用。最终专项及回归零跳过，去重共 **41/41**。下列合并命令在回归时只有 6 个 N4 用例，最终版本包含 7 个。

Main reached HANDLED. With eager application deferred, the pump alone started Settings and reached APPLIED. Ordinary maintenance completed and merged extraction. Catch-up across three boundaries preserved the first due ID and coalesced two more periods. Reopening after lost acknowledgement consumed the saved pending trigger. Each recovery produced one NO_CHANGE job and one scripted alignment call. The regression command ran before the seventh N4 test was added. The two passing runs cover **41 distinct tests** with no skips.

```sh
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/closeout-n4.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 --test-name-pattern='schedule read fault' test_case/offline/issue145/closeout-n4.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/{closeout-n4,wp1-schedule,wp4-maintenance}.test.ts test_case/offline/issue24/pump.test.ts
npm run check
npx prettier --check src/pi_secretary/src/{app,host,memory-maintenance}.ts test_case/offline/issue145/closeout-n4.test.ts
git diff --cached --check -- src/pi_secretary/src/{app,host,memory-maintenance}.ts test_case/offline/issue145/closeout-n4.test.ts
npm run docs:check
```

类型、格式、暂存空白与文档检查通过。共享开发树另有并行修改，最终候选仍需集成复验。仅限程序正确性。真实模型、实际磁盘或所有权丢失、生产周期、托管 CI 及部署均为 NOT_TESTED。

Type, formatting, staged whitespace and documentation checks passed. These correctness runs used a shared development tree with concurrent edits. Final integration remains separate. Live models, physical storage or ownership loss, production cadence, hosted CI and deployment are NOT_TESTED.
