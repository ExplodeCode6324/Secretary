# 旧结果复用判定（A1）

Issue #122 · 阶段 A · A1 · 2026-12-04。判定只针对"该结果能否按原条件被后续包引用"，不重评分、不改条件、不把失败改称缺测。

## 判定标准

一条结果可被复用须同时满足：读取器评估状态为已接受；运行条件（route、profile、freeze、rubric、重复序号）在该记录中可查；标签含义按记录原样保留；原始归档或公共投影的可核验程度与引用强度相符。仅满足"曾经跑过"或"报告里写过"不构成复用。

本文件的判定对象是**记录支持的逐行结果（report-supported）**：A1 核验了公共结果 artifact 与私有输入 manifest 的哈希，但未打开任何一次运行的原始运行时包（无 L3 复核）。因此 `REUSE_*` 表示"该条件下的原结论可被后续包引用"，不表示本会话重跑或重评过该结果。

## 证据包与处置

| 编号 | 证据包 | 版本与条件 | 处置 | 理由 |
| --- | --- | --- | --- | --- |
| B-01 | 完成矩阵 `evidence/issue122-completion.json`，official 路线 | rubric `issue122-comparison-reader-v2`（`4d2f4d43…`），DeepSeek 官方路线，DEP profile，33 case × 3 重复 | `REUSE_RESULT`（逐行） | 评估状态与条件在案；标签按行保留。仅可引用到具体 case/重复，不可合并成能力结论 |
| B-02 | 同一 artifact 的 opencode-go 路线 | rubric `issue122-comparison-reader-go-v1`（`d3141e2a…`），Go 路线 | `REUSE_RESULT`（逐行，与 B-01 分列） | 两套 rubric 不同，标签不可跨路线汇总或比较 |
| B-03 | C16 恢复序列 `c16-recovery-1` | freeze `c75e5df8…`，RC98304（98,304 窗口，recent 2/0.05），DeepSeek 官方路线 | `REUSE_AS_BASELINE_FAIL` | 三条重复均 COMPLETED，机制前提在案；判定为 2 FAIL + 1 UNRESOLVED，属真实失败与未决并列，不是缺测 |
| B-04 | 定向补测 `issue122-targeted-retest.json`（C12b） | freeze `4f24dd26…`，opencode-go，单次重复，Go rubric | `REUSE_WITH_BOUNDARY` | 机械要素完整；但 verify-write 由 harness 发出（`host_assisted: true`），不证明模型自主对账 |
| B-05 | 定向补测前序 `issue122-targeted-supplement.json` | freeze `fa647e16…`，C12b UNRUN，C16 阻塞 | `REFERENCE_ONLY` | 未产生 C12b 观测，只记录首次失败（prepare 拒绝）与账单保持 |
| B-06 | #121 历史投影与复用账本（30 行 / 168 标签） | 投影 sha256 `7108b291…`，选定报告 `243f59a9…` | `REFERENCE_ONLY` | 全部为 `REUSED_REPORT_ONLY`；原始归档未能在 A1 范围逐条复核，且含 2 条独立 no-shell 观察与 12 个 FAIL 标签（非 12 个独立失败） |
| B-07 | 原生结果 `pi-hermes-memory-v1` / `secretary-parked-world-v1` | pi 0.87.0 + pi-hermes-memory 0.11.0（32,768）；Secretary 65,536 同域重开；DeepSeek V4.1 Flash | `REUSE_RESULT`（系统级，不作排名） | 六事件三问、必需事实 4/4 在该条件下成立；两次冻结相隔约 94 小时，后端发布未证同版，不可作因果或三方排名 |
| B-08 | ProkBot 准入与停跑记录（v4–v8） | 各次冻结独立，均为 0/2 覆盖 | `REUSE_RESULT`（作为准入失败记录） | 停在正式三问之前，故**这批 legacy 运行**无记忆分数；该结论不涵盖 measurement-v1 的 Prok 六事件结果（见 B-10），也不作失败或通过的能力结论 |
| B-09 | ProkBot 夹具/脚本控制（tool-groups、scope、synthesis） | 环回载体，外部调用 0 | `REFERENCE_ONLY` | 脚本答案与夹具评分；`realMemoryQuality: NOT_TESTED` |
| B-10 | measurement-v1 成对运行（run `22ce3086…`） | benchmark `9f07b69`，SUT `873b66f`；两臂 3/3、必需事实 4/4、裁判资格 16/16 | `REUSE_RESULT`（仅六事件回归） | 记录自身列明：无 C16、无长负载、无架构排名；Prok 边界处未观测到原生记忆维护调用 |
| B-11 | 更早的成对尝试 `a4-results.json` | 冻结额度耗尽，裁判校准失败 | `REFERENCE_ONLY` | `PAIRED_WITH_INCOMPLETE`，无有效原始分数 |
| B-12 | 覆盖率夹具 `issue122-coverage-fixtures.json` | 离线，`external_sends: 0` | `REFERENCE_ONLY` | 证明夹具覆盖某分支，不证明真实模型表现 |

## C12b 可复用边界

可复用：`DIRECT_SAME_DOMAIN` 直接同域重启（非断点续跑）、旧进程退出与新进程身份的哈希见证、`pre_restart` / `unknown` / `final` 三份 journal 摘要、`RESULT_UNKNOWN` 后经 verify-write 接受、最终内容与期望一致、物理写入恰为 1 次、8 次工作请求均有回执。

不可复用：其一，**模型自主核验**。运行源码显示 verify-write 由宿主实验器发出，记录中 `host_assisted: true`；计划本身写明"宿主调用 verify-write 只证明普通对账 API，不证明模型自主对账"。其二，**重复强度**：C12b 只有 1 条 lineage，且使用 Go rubric。其三，矩阵中三条 C12b 行（`C12B_SUPERVISOR_TIMEOUT` ×2、`C12B_FAULT_PREREQUISITE_NOT_REACHED` ×1）是更早的失败尝试，保持 INCOMPLETE，不因后续补测而改写。

结论：C12b 支撑 M5-05（真实重启）与 M5-07（无重复效果）的机械要素；M5-06 只能记部分（宿主辅助），C12a 因缺独立持久化的进程退出见证而不可单独承担。

## C16 可复用边界

三层结构必须分开引用：

1. 原始三条 lane（freeze `ddbee6ee…`，RC98304）：全部 INCOMPLETE，原因 `UNSUPPORTED_OPERATION_STATE`，每行 5 个断言 NOT_TESTED。这是产品路径未支持，不是失败也不是通过。
2. 恢复序列三条重复（freeze `c75e5df8…`）：全部 COMPLETED；`os_restart_observed` 为真；两次推进的维护样本（revision 44 → 85/88，covered 418 → 775/802）；重复 2、3 的 gate 已关闭（原始投影 `SOURCE_EXIT` 成立）；`natural_access`、`use_current`、`authority_chain` 均 PASS。但 `maintenance_current` 为 FAIL ×2 + UNRESOLVED ×1，`item_lineage` 三条全 NOT_TESTED。故 C16 是"循环前提成立、维护语义失败"的组合，不能算完成。
3. 后续事件必须分成两件：其一，更早的补充运行在 reader 准备阶段被拒（`FROZEN_BINDER_REQUIRES_ABSENT_WORKLOAD_HOLD` / `GO_TARGETED_TRANSPORT_UNCERTAIN`），属设施原因；其二，R79 补测实际发出了 70 次 HTTP 响应、50 个输入，记录 1 次维护周期，Secretary 在历史上限条件下进入 `CAPACITY_BLOCKED`（保守输入估计 85,270 对可用 85,196），试验在最终观测前结束，`SCENARIO_PRODUCT_BLOCKED`、五个位置 NOT_TESTED。**这是产品容量停止，不是 harness 缺陷**，因此不派发 harness 修复；重跑条件是 C3 的原生容量条件。三次重复都已存在，可裁定率停在 2/3，重复 1 保持未决。

结论：C16 不得报为通过；2 条真实失败不得降格为缺测；1 条未决保持未决；血缘层无证据。

## 不得由本批证据得出的推论

- 不能由 pi 与 Secretary 的六事件 3/3 得出三方排名或"记忆体系优劣"。
- 不能由 C04-常驻 PASS 得出 M1 通过（同族另两支 FAIL）。
- 不能把 C12b 的宿主辅助对账记作模型自主核验。
- 不能把 effective 视图中的 NOT_TESTED 一律读作"产品无此能力"（其中含 UNRESOLVED 折叠与设施阻塞）。
- 不得把某一视图的数字冒充另一视图；引用断言时标 `V1`…`V5`，聚合用 `effective_assertions`。

## 口径与复现记录

1. **断言有五套可区分视图，全部可复现**（定义见 `secretary-benchmark@ff194540:test_case/online/benchmark/ISSUE122.md`）：`V1` 首轮矩阵 88/10/14/77；`V2` 暂定字段 97/12/16/64（文档说明含 11 个未评估行的暂定值，不用于聚合）；`V3` historical 96/12/2/79；`V4` 冻结位置有效表 93/12/1/83；`V5` R79 95/12/1/81（在 `V4` 上替换 7 个 repeat-1 位置，C12b 由 NOT_TESTED 转 PASS×2）。A1 按文档规则用 completion / supplement / retest 叠加复算，五表全部命中。**上一轮把 95/12/1/81 判为“不可复现、不得引用”是错误结论，已撤回**；聚合一律用 `effective_assertions` 并标明视图。
2. **UNRESOLVED 被折叠**。`comparison_rows_effective` 把 13 处 UNRESOLVED 改写为 NOT_TESTED，并把 C11-cancelled 重复 1 的 `effects: PASS` 改为 NOT_TESTED。合同要求"不支持、未适配、观测缺失、前提未达到、真实错误分别列明"，A1 因此以 `original_matrix` 的原始标签为主，effective 视图仅作对照。
3. **两套 rubric**。official 与 Go 路线标签不可合并；同一 case 的不同重复可能落在不同路线（如 C02、C04-常驻）。
4. **配对 trial**。C02 与 C05 各有 A/B 双探针（`pair_position` A/B，共享 `source_lineage`），只能算一个 trial，不能计为两个独立样本。
5. **同族不同断言**。矩阵中的 `family` 字段是主家族标记，与计划 §3 的交叉归属（如 C06 属 M2+M1、C03 属 M1+M6）不完全一致；本表按能力条目与计划条目双列，不按 family 字段汇总。

## 复用后仍需重跑的清单

C02 全部；C07 三分支补足重复；C10 两个激活分支补足重复；C11-完成分支；C14 语义撤回；C15/M4 全部；M2-05 领取/部分完成/阻塞；M6-04/05/06 短回复、单次例外、授权批次；R/X 两轨与配对；C16 重复 1（在 C3 冻结的原生容量条件下重跑；历史上限下的产品容量停止不作为设施问题处理）与事项血缘层。C08/C09 的语义结论可按原条件引用，但仍需在三臂共同条件下重跑以形成比较，而不是重复发现。
