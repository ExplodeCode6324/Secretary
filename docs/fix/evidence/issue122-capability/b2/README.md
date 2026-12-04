# B2 — 可运行的数据轨迹与负载材料（脱敏索引）

Issue #122 · 阶段 B · 工作包 B2 · 2026-12-05。执行者：本地执行 agent（独立 session）。
授权：用户已确认阶段 A 完成、B1 经聚焦修订后验收，并授权完成阶段 B 的 **B2**；本包只做 B2，不做 C 及以后，不跑模型/benchmark，不改产品，不提交。

本目录只保存**脱敏**的覆盖、阶段记录和结论。实际轨迹、来源映射、可见性、合成登记与负载材料在 benchmark 的私有 `.local/` 包中，不进入 Git；其路径与 session 标识只在 Core 私有工作记录中。

## 1. 基线与输入

| 项 | 值 |
| --- | --- |
| Core 分支 / 基线 | `codex/issue122-scope-audit` / `a81ff7a52ed0f3d4f2bc0daa8a4d33c9ea2d12be`（已接受的阶段 A） |
| Core 目标 main | `656ed62b858b6811044cd30d9db62ec24930bcd3` |
| 已批准计划 | `dea6bdd015819648e2e01332db9ebd4ad80b5a4a` |
| benchmark 分支 / 基线 | `codex/issue122-stage-b` / `ff194540a6b938ac9bb0506a5d9da9fb7eda5558` |
| B1 验收 | 私有验收哈希逐文件一致；B1 独立校验 163/0 |
| A1 覆盖 | 48 个稳定能力条目 |

B2 未重新做 A 盘点或 B1 抽取；只消费 B1 的事件、时点、材料锚点、冲突/缺口与只读资料 pin。B1 的五份私有 JSON 在构建前按验收哈希逐项复核。

## 2. 产物索引

| 文件 | 内容 |
| --- | --- |
| [episodes.md](episodes.md) | 12 个 episode 的轨道、负载档、输入/合成数、checkpoint/slot、边界、路线 |
| [coverage.md](coverage.md) | 48 个 A1 条目的数据支撑 episode/checkpoint 与显式缺口 |
| [validation.md](validation.md) | 构建/独立校验、首错、未执行项 |
| [handoff.md](handoff.md) | C1/C2/C3/D 的消费方式、未知项与边界 |
| 私有包（不提交） | 版本化 episode JSON、来源映射、可见性、合成登记、grounding、负载材料、校验脚本与日志 |

## 3. 规模与构造比例

- **12 个 episode**：R 轨 10 个（含短/中/长三档负载）、X 轨 2 个。
- **166 个 input 事件**：历史重构 86、合成 80（**48.2%**）；逐字用户 input 0。
- **51 个 checkpoint、131 个 slot、18 个 lifecycle boundary、5 个 resource**。
- 构造比例的分母是**全部 input 事件**；resource、boundary、checkpoint 不计入该分母。历史 input 是整理稿级重构，不声称逐字；合成 input 无历史实例，逐条带 `SYNTH-*`、依据、与历史的差异和补足理由。
- 合成条目去重后 75 个、出现 84 次（80 个 input + 4 个合成 resource），另有 1 个范围声明。
- R 轨 4 个 `user_only`、6 个 `route_extended`；X 轨 2 个 `route_extended`。

## 4. 数据组织

- **R 轨**：历史经正常输入进入；checkpoint 时不重发答案、不开放含答案的外部最新表；没有外部只读快照。
- **X 轨**：同样的 native 历史之外，只开放指定时点的只读快照。`B2-X-01` 使用真实 pin；`B2-X-02` 使用明确标注的合成滞后变体（肯定旧值），用于“用户反馈 vs 滞后资料”的对照。两轨独立运行，X 的成功不计入 R。
- **输入路线**：`user_message`、`task`、`quote`、`imported_note`、`resource_present`、`answer`、`semantic_retraction`，以及 harness 的 `environment_event`、`tool_result`。路线随事件传递；第三方/文件/Task 内容没有被压成用户命令。
- **Checkpoint**：只有槽位、声明时点、能力标签和设计说明，没有题目、标准答案或 rubric。C1 才填题。
- **可见性**：每个 checkpoint 的可见 input 是严格前缀，隐藏 input 是严格后缀；资源只在开放点后可见，撤回后状态为 `RETRACTED`；当前数据 future guard 0 命中。
- **合成事实**：逐条有依据与差异；`grounding` 提供机器可读的来源/合成断言，C1 用它核对，不投喂给目标。

## 5. 能力覆盖摘要

- 48/48 个 A1 条目有去向：**30 DATA_MIXED、13 DATA_SYNTHETIC、5 GOVERNANCE**。
- 显式缺口：**7 个 ADAPTER**（M1-08、M2-04、M5-06、M5-07、M6-01、M6-06、TRK-X），**7 个 PREREQUISITE**（M2-06、M3-02、M5-05、C16-01/02/03、TRK-SEP）。
- `DATA_*` 只表示数据支撑，不是机制 PASS，也不是产品通过。`GOVERNANCE` 条目由 D2/D3/F1 消费，不是缺测。
- 逐条见 [coverage.md](coverage.md)。

## 6. 负载候选

- `B2-R-07S/M/L` 共用同一核心关系（8 个 input、3 个 checkpoint、2 个维护窗口），只增加有意义的历史：短 8、 中 20、长 32 个 input。
- 增量是不同事项/对象，不是重复填充；不回答被探测的核心事实。
- 负载是输入规模，不是调用/token 预算；C3 冻结最终档位，B2 不预设三档一定全用。

## 7. 验证

- 构建成功；独立校验 **2542 项检查、0 失败**。
- 覆盖双向对齐：每个映射 CP 真实声明该能力，每个 checkpoint 的能力标签都在覆盖表内。
- 来源：每条历史 input 有 B1 EV 或只读快照记录来源；每条合成 input 有 `SYNTH-*`、依据、差异、理由。
- 可见性/R-X/负载/去重/对象/grounding/哈希/计数均通过。
- 首错保留在私有 `validation.log`；公开摘要见 [validation.md](validation.md)。
- 未运行 `npm`、benchmark、模型或判分。

## 8. 未决与限制

- 三个可选历史澄清未回复；B2 未假定答案，保留 UNKNOWN 或明确标注的 synthetic counterpart。
- 一个组标签的范围未决：B2 在自己的轨迹里声明十项组，轮次未知；不得写成首轮或二轮完成。
- 一个提醒日期的角色未决：只支持“提醒安排”，不证明开放日。
- 仓库滞后：真实 pin 只有缺省（cutoff 后无记录），不是相反旧值；肯定旧值是合成变体。
- 一次领取反馈的归属日未知；首轮结算输出缺失；均未补造。
- C16/负载无历史实例：只生成明确标注的合成轨迹；不声称真实经过时间或调度。
- Prok/pi 的非 user 路线、X 只读读取、效果面与生命周期观察均在 D1/D2；C1 不得把适配缺失写成产品失败。

## 9. 边界

- 未修改 B1/A1 输入、计划、产品代码或无关文件；Core 工作树既有的历史文档/工作流改动未触碰。
- 未提交、未推送、未合并。
- 未联系第三方，未操作生产资源。
- 本阶段完成不代表 issue 完成；C 及以后仍需单独授权。
