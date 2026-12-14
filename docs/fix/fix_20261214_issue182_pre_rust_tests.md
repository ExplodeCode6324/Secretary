# #182 相关工作 R2 · Rust 迁移前的测试清理

[English](fix_20261214_issue182_pre_rust_tests.en.md) · [修复索引](README.md) · [#182](https://github.com/ExplodeCode6324/Secretary/issues/182) · [#190](https://github.com/ExplodeCode6324/Secretary/pull/190)

Master 要求移除过时样例。本轮仅改 Secretary Core 离线测试和本轮双语记录。保留产品、配置、数据、CI 选择与时限、benchmark 工具、部署及恢复保护。#182 保持开放，macOS 启动时延仍需独立诊断。

## 开工和合并条件

- 复核基线为 #190 的 `e9e2c6c202d6bd755b1bf97bb5ad9014f174760d`。须待 #190 合入 main，调度者核实最新 main 与基线相比，下列测试和辅助文件、引用的运行时与 benchmark 源码、`package.json` 和 `.github/workflows/verify.yml` 未变，确认新辅助文件无冲突，并完成 R2 计划独立复核后才开始编辑。若有差异，先复核影响并更新计划。新 `codex/` 工作树从最新 main 建立，PR 指向 main。
- A 和 B 可并行编辑，合成后冻结提交并串行验证。合并前须对最终候选重新进行独立实施复核，要求 Core (Linux)、Core (macOS) 和汇总 verify 全绿，补交的差异须回审。由 Master 对准确提交作最终合并决定。

## A · 合并重复的测试启动

1. 在 `test_case/offline/benchmark/recovery.test.ts:314–414,501–535`，用默认配置的 `BENCHMARK_INTERRUPTED_WRITE` 替换 counted local push 的首个 alpha 写入。删除独立的无故障写入用例，不增加第二次写入。合并后的名称保留 `counted local push` 和 `ordinary uncertain-content writes cannot activate the opt-in crash barrier` 两段。
2. 等待 `inputs === 1` 且 `executions[0].state === "SUCCEEDED"`，核对 `executions[0].workspace_binding.root_path/continuity.txt` 内容为 `uncertain`、证据目录无 `write-barrier.jsonl`、`worker-configuration.json` 未设 `fault_injection`，再发通知。保留 [#127 时序修订](evidence/issue127-task-research/ci.md)、首推 DISPATCHED、到期前停机、错过 AT 后暂停且未执行、就绪后 AT 成功、恢复前的每笔派发恰好一次、原 90 秒上限和清理。
3. `test_case/online/benchmark/worker.ts:133–158,239–245,298–303` 由目标选择写入内容，故障须另行启用。保留 `recovery.test.ts:253–313` 的写后停机、RESULT_UNKNOWN 和原件对账，以及 `guards.test.ts:258–282` 经 `test_case/online/benchmark/self-check.ts:96–117,236–275` 验证的 alpha → beta。
4. `recovery.test.ts:149–251` 只在 before-retire 保留注入前的损坏 dump 拒绝，并还原原字节。`test_case/online/benchmark/domain.ts:589–605` 在分配新域前拒绝。另两个阶段省去相同前置步骤。三处 rename 中断、各自伪造导入拒绝、重启、身份、清理中断与幂等恢复全部保留。注明 after-retire、after-promote 耗时不再与旧值直接可比。

每平台预计该文件从 10 项减为 9 项，少一次建库和一次 worker 启动，包含六格离线预测。原独立用例在 #190 首轮 [Linux](https://github.com/ExplodeCode6324/Secretary/actions/runs/49249432368/job/151515492664) 用时 22.4 秒、[macOS](https://github.com/ExplodeCode6324/Secretary/actions/runs/49249432368/job/151515492212) 用时 25.6 秒。自 #144 启动修订至 #190 的 16 次首轮中位数约 22.2 秒与 27.5 秒。实际节时按平台分别复测。

## B · 限定 #145 的阶段等待

以下路径相对 `test_case/offline/issue145/`。B 只进入 Linux 全套 CI。现行 macOS 作业不选这三个文件。首次 [#129 Linux](https://github.com/ExplodeCode6324/Secretary/actions/runs/49063800148/job/150921300006) 在第 675 项后静默约 35 分钟，具体卡点未证实。

- 在 `helpers/` 增加小型等待函数。每个入口等待最多 15 秒，超时报告阶段和必要状态，退出时清除计时器。WP1 保留 `release()`，WP4 保留 `open()`。仅对确有在途操作的阶段监听提前成功或拒绝。`src/pi_secretary/src/app.ts:138–161` 的 pump 启动后台工作后即返回，不能拿其返回当成回调完成。保持调度次序、阈值和 pump 次数。
- 三处首次 pump 前都先核对调度已启用、`next_due_ms` 非空且测试时钟 `retryNow(store)` 已到期，使用与 `memory-alignment-schedule.ts:75–81` 相同的毫秒语义。不得提前注册到期或改变时钟。
- **R1** 在 `r1-b1.test.ts:101–110` 第 108 行前核对到期，再有界等 ready。保留真实关闭取消、负责人对账和新槽恢复，失败也经现有清理关闭服务。
- **WP1** 在 `wp1-schedule.test.ts:516–601` 第 551 行前还须核对本会话没有待处理的普通摘要或提取任务。保留 73,728 窗口，不套用 77,662 的 `assertBelowMaintenance`。仅在预演证明后才增加首轮预算断言。后续必须仍跨过普通压力线并提交一次工作记忆摘要和一次裁剪。先等 entered，释放对齐后等 summaryEntered，同时观察已发起的 compact。立即为 compact 的成功和拒绝都安装处理，保留原 promise 供等待并传播错误。仅成功时置 `done = true`，保留摘要暂停时 `done === false`、完成并空闲后 `done === true` 两个断言。
- **WP4** 在 `wp4-maintenance.test.ts:250–306` 的 `at(app)` 后、第 282 行前同时核到期和 `assertBelowMaintenance(app)`（`helpers/wp4.ts:159–168`，77,662 窗口）。有界等 entered。第一次 compact 须按原预期失败，第二次排他重试时有界等 refresh，并观察第二个 compact。保留重试、挂起发现及后续对齐断言。
- WP1 和 WP4 的外层 try/finally 覆盖两个入口和全部断言。任何错误都先释放全部人工暂停，再观察在途任务并关闭应用。保留首错，另记清理失败。避免悬空的拒绝和持久轮询。

## 验证和恢复

扫描 331 个已跟踪的离线测试文件，常规 test 未见完全相同的独立回调体。`issue81/input.test.ts:189–230` 的两组同名项覆盖部分输出与纯空格，`issue189/a/config.test.ts:75–83` 的三个退役变量验证拒绝。均保留。保持整项自检、两种 self-check-cleanup 故障、启动身份、旧索引、已确认副作用、归档、200 轮压力和全部操作时限。

在非部署检出用 Node 22、PG18 工具和独立临时目录运行。另在一次性测试副本中分别模拟入口缺失与在途操作提前拒绝，核对有界退出、首错、无悬挂或未处理拒绝。正常冻结候选运行以下命令。

```sh
npx tsx --test --test-concurrency=1 test_case/offline/benchmark/recovery.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/issue145/{r1-b1,wp1-schedule,wp4-maintenance}.test.ts
npm run check
npm run docs:check
git diff --check
```

在 `docs/fix/evidence/issue182-pre-rust-tests/` 记录准确 SHA、命令、TAP 数、分段用时、可比性、首错、复测及复核结论，回链两版计划并更新索引。核验本轮 worker 和 PG 身份、停止及残留。出错只停止本轮自有资源，保留证据，回退本轮测试补丁即可恢复。不运行外部模型、完整记忆 benchmark 或部署。
