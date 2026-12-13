# #125 F · 容量处理机会与 strict 回读 / Capacity and strict readback

基线 S3 `c2a970fd5bb573a8bb965f93a855d95afa2415b6`。本包只改专项驱动和断言。原运行不改判。新版本需按 [C 的入口](c.md)重新冻结，核对 Core、Pi、H、探针和账本，使用新标签。禁止从旧任务断点续发。产品窗口、输出预算和重试时点不变。

Base S3 as above. Keep the original failures. Use the [C procedure](c.md) with a fresh build, checked Pi and H, probe, ledger and labels. No old task continuation. Product windows, output limits and retry timing are unchanged.

## 诊断 / Diagnosis

- f01c 的限定只读核验覆盖 354 帧、223 个事件及对应快照，23 对请求与结果。首问最终消息 #209，#210 处理完成。普通摘要的 92–126 前缀在 #141 耗尽 4,096 输出，#142 失败。追问 #215 已收，#220 估算 102,950、可用 86,808。#223 时输入为 CLAIMED。旧驱动 387 ms 就取时间线，随后 `MISSING_FINAL_MESSAGE`，中断时距原定重试仍有 265,646 ms。只核给定子集，完整封存与扣费核销由 F 负责。
- `App.pump` 在 Main 暂停时仍能进入 `maintainIfNeeded`。到期后普通维护会重试旧前缀、按条件接续捕获的尾部，再做提取、索引及完整预算复核。符合预算才可能释放阻塞。新轮没有上轮工具校准，不能借旧基线。容量阻塞不适用 `/resume`。f02b 的回读截断来自 F 交接。生产内部 read 经 Task 的路径和文件检查，无需驱动追加授权。

The f01c journal showed 354 frames and 223 events. There were 23 request/result pairs. Event 210 closed the original answer. Summary output hit 4,096 at 141 and failed at 142. The follow-up was accepted at 215 and blocked at 220 with 102,950 estimated against 86,808 usable. The timeline was read after 387 ms. Interruption preceded the scheduled retry by 265,646 ms. This subset review leaves full sealing and accounting to F. Normal Host maintenance can run while blocked and recheck fit after the scheduled retry. A fresh loop has no prior tool calibration. The f02b strict readback failure was reported by F. Normal Task read checks still apply.

## 实现与验证 / Implementation and checks

- #127 的时间线检查前新增可选回调，只有 #125 传入。研究两问和通用等待遇容量阻塞时核销账本，保留 `capacity-*-first.json`，绑定本会话当前前缀唯一失败摘要和其下次到期。仅用正常 pump，等待该轮和随附维护结束。未启动沿用 5 秒无进展检查，重试失败、容量仍不足、无合法机会或 UNKNOWN 均停。只再给原批一次正常机会，核同一输入、已认领轮次、唯一接收及 HANDLED。保留 `capacity-*-after.json` 和失败中断快照。完整运行由 report 的 checkpoints 查看，INCOMPLETE 仍从原始封存查。无再次 POST、手动压缩或恢复。
- strict 只准一次精确创建。限同一执行、唯一授权已消费、效果为 APPLIED 且回执内容精确时，允许内部 `read({"path":"strict.txt"})` 核验。无额外参数、路径、命令或新授权。仍需提交结果和重启后的文件检查。
- 离线用真实 App、模拟传输、独立临时域和测试时钟。初次类型检查遇 TS7022，给读取的作业显式类型，后续 TS2322 改用 ToolCall 参数类型。首轮 6/7，误把新前缀的首次摘要算作旧前缀重试，改按原作业计。中间模拟传输故障被原逻辑键拦住，注入裁剪点未命中。最终用 28,000 字符旧回复在固定 fixture 窗自然触发真实预算拒绝。到期前 1 ms 不重试，到期后原轮次处理完成。另测重试失败保留 30 分钟下次机会、90,000 字符当前输入仍阻塞、UNKNOWN、无到期和无进展。strict 覆盖实际审批、内部回读、提交，以及未批准、重复写、额外参数、路径、命令、错执行拒绝。未使用 PG、真实供应商或外部网络。

Only #125 installs the optional pre-timeline hook. The driver records the original backlog, follows one due retry of the exact summary owner through its maintenance pass and checks the same accepted input and claimed loop once more. No-progress detection applies to a missing start. Missing opportunity, unknown outcome, failed retry and persistent capacity failure stay unresolved. Successful reports include both checkpoints. Inspect sealed snapshots for incomplete runs. Strict allows only an exact internal read after one consumed grant, applied write and matching receipt in the same execution. Submission and post-restart checks remain required.

The first type checks exposed TS7022 and TS2322. The initial 6/7 fixture run counted a new prefix as a retry. Later fault injections hit durable transport replay or missed the crop point. The final fixed-window case used a 28,000-character prior answer to trigger a genuine pre-dispatch block. A simulated clock verified no early retry and same-loop completion. Negative cases cover repeated failure, oversized current input, unknown outcome, missing schedule, stalled processing and invalid read or write requests. No PG, live provider, deployment or external network evidence is claimed.

```sh
npm run check
env -i PATH="$PATH" node --import tsx --test --test-concurrency=1 \
  test_case/online/issue125/{opportunity,run}.test.ts \
  test_case/offline/issue127/d/harness.test.ts
npm run docs:check
```

本地定向测试 26/26，无跳过。类型与文档检查通过，797 份 Markdown、6,309 条本地链接，翻译同步。候选全链、真实计时和独立复核待集成。

Local checks passed with 26/26 targeted tests, no skips, clean type checks, 797 Markdown files, 6,309 links and current translations. Integrated live timing and independent review remain pending.

## S4 后续 · 待处置提案 / Pending proposals

`16adad0` 和 `ed77328` 的 Git tree 相同。f09 原封存仍为 INCOMPLETE。与独立回执核对关闭摘要及冻结摘要，逐件核验目标、首错、中断快照和摘要候选的清单哈希。T3 第 2 步目标上界 151。上界 49 完成。49–151 首次摘要超过候选限制（2,125 / 2,048 字节），原定重试后摘要提交，提取合并。白露事项仍有一份未处置的候选约束，另有独立待批的 World 请求，无已写入的 World 事实。两个输入均已处理。没有下一次自动修复机会时，旧驱动仍一直等到 `NO_PROGRESS_ORDINARY`。

仅 T1、T2、T3、T3U 和 TO 的普通保留观测适用。Host 空闲、全部输入已处理、目标摘要已覆盖且提取已合并，所有未完成周期仅因 `PROPOSAL_DISPOSITION_REQUIRED` 待审，且无其他普通阶段可重试时，在 `gap-<step>.json` 记录目标、所需数量、实际完成数与上界、待审周期及首错。后续目标已完成但早期待审造成数量不足时，同样单列。仍按原计划逐步执行。无需审批的后续输入可继续，待审保留原保护，不能折算完成、退出或修复。T4、cold、T5 和竞争用例的必需条件不变。T3 实测需新冻结、新域。

The S4 tree matched the local delivery. The original f09 seal stays incomplete. The summary for 49–151 initially exceeded the candidate limit, then committed on retry. Extraction merged. An unresolved constraint held this cycle pending independently of World authorization. Only boundary 49 was complete. Waiting for automatic disposition led to the original no-progress failure.

The five retention scenarios above may record a proposal-only gap at an idle, fully summarized and merged boundary. A later completed target can still have a count shortfall due to an earlier pending boundary. The gap preserves both actual and required counts, source boundaries, pending owners and first errors. Continue the original steps without approval, release of protected material or completion credit. Cold use, two-cycle evidence, silence and contention prerequisites remain unchanged. Re-freeze T3 in a new domain.

已用上文两个 #125 测试文件验证。新增用例在独立 App 中缩短普通维护间隔，重现提案待审、无关输入继续和后续提取失败，核对无权威变化、无提前证明。私有只读回放按 f09 中断快照模拟 Host 空闲，快照未提供 Operation 行，另测 UNKNOWN。命中上界 151 的缺口，16 个扰动反例均未放行。未恢复原域。

The isolated fixture shortens ordinary timing. It checks pending proposals, later independent work and a subsequent extraction failure. A read-only snapshot test assumed an idle Host and omitted unavailable Operation rows. It identified the 151 gap and rejected 16 negative controls including UNKNOWN. No original domain was resumed.

本次 #125 定向测试 16/16，无跳过。类型与文档检查通过。Targeted #125 tests passed 16/16 with no skips. Type and documentation checks passed.
