# #127 Linux 容量回归 / Linux capacity regressions

[本地送审 / Local review](local-pr.md) · [PR #187](https://github.com/ExplodeCode6324/Secretary/pull/187) · [Linux job](https://github.com/ExplodeCode6324/Secretary/actions/runs/49087031343/job/150994775962) · [#129 校准记录 / Prior calibration](../issue129-task-evidence/ci.md)

2026-12-13 · `codex/issue127-task-research` → `main` `b3d8996` · CI `6aa2590` (merge `f2646fb`) · 本地起点 / Local base `d9d2ffb`

## 首错 / First failures

Linux 共 1,978 项，通过 1,962，失败 14，跳过 2。本页覆盖其中 5 个 `CAPACITY_BLOCKED`。下表为输入估算 / 可用输入，输出预留均为 4,096。 / Of 1,978 Linux cases, 1,962 passed, 14 failed and two skipped. These five failed with `CAPACITY_BLOCKED`. Values show estimated input / usable input with 4,096 reserved for output.

| Linux | `test_case/offline/` | 首错 / First failure | 本地复现 / Local |
| --- | --- | --- | --- |
| 991 | `issue147/regression-pressure` | 第 5 批 / Batch 5 · 55,792 / 54,067 | 55,765 / 54,067 |
| 1202, 1203 | `issue2/kill-recovery` | 压缩或回执落盘后恢复 / Recovery after durable compaction or receipt · 38,958 / 38,502 | 38,958 / 38,502 |
| 1240, 1331 | `issue21/read` S2, `issue28/extraction` E5 | 首发前 / Before first send · 54,921 / 54,067 | 54,921 / 54,067 |

本地清空环境后首次 2/7，两个 PG 场景缺用户名（`28000`）。仅补入本机测试用户变量，四文件重跑 2/7，复现表中五项。两项恢复和 S2 设计为无 PG，附带 `INPUT_EXIT_DISABLED`。基线探针首次缺 Pi 依赖，补齐同版 Pi、状态机目录和 API schema 后完成。

The first clean-environment attempt passed 2/7. Two database scenarios lacked a username (`28000`). Restoring only the local test username variable reproduced all five failures, 2/7 passed. Both recovery cases and S2 intentionally run without PostgreSQL and also reported `INPUT_EXIT_DISABLED`. The baseline probe initially lacked Pi. Including the pinned Pi source, state machine catalog and API schema resolved the import failures.

## 定位与修订 / Diagnosis and fix

对同一份实际离线 Main 请求逐项换回 `b3d8996` 声明。系统指令增加 1,250 字节，`memory_read` 说明 125，`task_propose` 说明 470、参数 298，`task_query` 说明 99。合计 **2,242 个 UTF-8 字节**。夹具保守估算由 50,437 升至 52,679。额外用短输入和 `deepseek-flash` 目录模型在 65,536 窗口离线运行 `requestBudget`，本地 tokenizer 估算由 14,067 升至 14,638。该样本增加 571，真实 provider 用量待测。

Substituting the baseline declarations in a single captured offline Main request isolated **2,242 additional UTF-8 bytes**. System instructions contributed 1,250, the `memory_read` description 125, the `task_propose` description and parameters 470 and 298, and the `task_query` description 99. The fixture estimate rose from 50,437 to 52,679. A separate offline `requestBudget` comparison with short input and the `deepseek-flash` catalog profile at 65,536 estimated 14,067 → 14,638 locally. The 571 increase is specific to that sample. Provider usage remains unmeasured.

- **991** · Main 65,536，提取 16,384。第 2 批保持 195 条填充记录，独立探针测得 187 条开始超出提取预算。第 5–8 批各减 49 条（2,254 字节）。探针第 5–7 批为 53,511、53,510、53,571。第 8 批 65,123 在派发前阻断，授权修复后为 52,819。两次提取超限均需重排。20 批中完成 19，1 待定，最终驻留第 4、20 批，压缩 18 次。
- Main stays at 65,536 and extraction at 16,384. Batch 2 retains 195 filler records because extraction first overflowed at 187 in an isolated probe. Batches 5–8 each shed 49 records (2,254 bytes). The probe measured 53,511, 53,510 and 53,571 for batches 5–7. Admission stopped batch 8 at 65,123 before dispatch. After authorized repair it fit at 52,819. Both extraction overflows still needed repacking. Of 20 batches, 19 completed and one stayed pending. Batches 4 and 20 remained resident after 18 compactions.
- **1202, 1203** · 历史回复的 26,000 个填充字符在恢复请求中已被裁掉。仅调整该子进程的 Main 窗口 49,152 → 51,512，5% 安全余量增加 118，可用量增加 2,242 至 40,744。摘要和提取仍固定 49,152。两项探针均压缩 64,076 → 37,686，活动请求为 37,686、38,322、38,958。新增压缩前超限、压缩后可发、活动请求有效窗口和占用大于 80% 的断言，保留原始历史、锚点、工具身份与各执行一次的检查。
- The historical reply's 26,000 padding characters were already absent from recovery requests. Only the worker's Main window moves from 49,152 to 51,512. The 5% safety margin grows by 118, restoring 2,242 usable units to 40,744. Summary and extraction stay at 49,152. Both probes compacted 64,076 → 37,686 with active requests at 37,686, 38,322 and 38,958. New assertions check the transition from over budget to fitting, effective window and active occupancy above 80%. Existing checks preserve canonical history, the Master anchor, tool identities and exactly-once execution.
- **1240, 1331** · 保留原窗口 65,536，各减 2,242 个 ASCII 填充字符，首发均为 52,679 / 54,067（97.43%）。S2 二次发送 53,739，仍检查截断与完整 4,000 码点续读。E5 核对首发压力、整条输入驻留及手动重排后共五次提取并完成合并。
- Both retain 65,536 and shed 2,242 ASCII padding characters each. The first requests reached 52,679 / 54,067 (97.43%). S2's second request reached 53,739 and the test still checks truncation and full 4,000-code-point continuation. E5 checks first-request pressure, complete input residency, five extraction attempts including manual requeue, and successful merge.

## 定向核验 / Targeted checks

macOS · Node 22.22.0 · PostgreSQL 18.6

```sh
npx tsx --test --test-concurrency=1 \
  test_case/offline/{issue147/regression-pressure,issue2/kill-recovery,issue21/read,issue28/extraction}.test.ts \
  test_case/offline/issue2/{budget,host-safety,projection}.test.ts
```

初改四个测试文件分组通过 1/1 和 6/6。补入压力断言后诊断副本通过 7/7，以上命令在原路径通过 **37/37**（原四文件 7 项，相邻三文件 30 项），无失败、取消、跳过或 TODO。各组使用新建的私有 Unix 套接字集群，核对数据目录、禁用 TCP、测试库清理、停机、PID 文件和套接字消失。`npm run check`、`npx prettier --check`（五份 TypeScript）、`npm run docs:check` 和 `git diff --check` 通过。

The initial four-file fix passed in groups of 1/1 and 6/6. With added pressure assertions, instrumented copies passed 7/7. The command above passed **37/37** at the original paths (seven affected and 30 adjacent cases), with zero failures, cancellations, skips or TODOs. Each group used a fresh private Unix socket cluster with data directory, disabled TCP, test database cleanup, shutdown, PID file and socket removal verified. Type, formatting, documentation and Git whitespace checks passed.

**#125/#126** · 相邻 E1 在首轮 Linux 第 1332 项通过，200 轮后末次压缩 42,896 → 36,963 / 61,849（59.76%），距离普通维护线仅 146.4。当前证据符合既有容量拦截逻辑，未改共享夹具、产品提示或预算。后续应单独量测真实请求用量及长期维护频率。本包真实派发、完整 benchmark 和修订后全套 CI 均为 `NOT_TESTED`。

Adjacent E1 passed as Linux case 1332 on the first run. The last compaction over 200 turns was 42,896 → 36,963 / 61,849 (59.76%), only 146.4 units below normal maintenance. The observations match existing capacity enforcement. Shared fixtures, production prompts and budgets are unchanged. Measure actual provider usage and long-run maintenance frequency separately. This package did not run live dispatches, the full benchmark or full post-fix CI.
