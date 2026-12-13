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
