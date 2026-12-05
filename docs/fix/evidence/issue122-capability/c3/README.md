# C3 固定实验清单（脱敏索引，v1-c3-r4）

Issue #122 · 阶段 C · 工作包 C3 · 2026-12-05。执行者：本机 Hermes（OpenCode Go `deepseek-v4.1-flash`，独立 session，C3 only，无代派）。授权：Master 已接受阶段 A/B 并授权完成阶段 C；本包为 Claude R1 `CHANGES_REQUIRED` 后的 C3 修订，最终仍由本机 Claude Code 独立复核。C3 只做清单与校验，不运行任何目标/judge 模型，不改 D 代码，不提交/推送/合并。

本目录只保存脱敏索引、能力覆盖、验证记录、R1 逐项处置与交接。完整清单、逐分支运行计划、分母、E1 计划、块排程、输入/产物哈希与私有日志留在 `<benchmark 私有检出>/.local/issue122-stage-c/c3/`，不进入 Git。

## 1. 基线与不可变输入

| 项 | 值 |
| --- | --- |
| Core 分支 / 基线 | `codex/issue122-scope-audit` / `001cee9d854559c3a1c9feb2af34027bca06f0a6`（目标 `main`） |
| benchmark 分支 / 基线 | `codex/issue122-stage-b` / `d99141ae5ab783ce1a64d4a952c6c356b3353dec`（目标 `main`） |
| 操作题包 | C2 **`v2-c2-r2` R2 sync**（原 Gemini session；29 文件最终验收哈希一致，C2 校验器 8259/0，36 控制） |
| 数据包 | B2 `v2-r3`（12 episode、275 input、51 checkpoint、135 slot 位、18 boundary） |
| 原始 C1 | `v1-r1` 不可变，仅作历史上游 |
| A1 覆盖 | 48 个稳定条目（40 能力 + 3 轨道 + 5 治理） |
| 工作模型组 | OpenCode Go `deepseek-v4.1-flash`（canonical `deepseek/deepseek-v4.1-flash-1017`），effort low，无 fallback/改写 |
| 独立 judge | Hermes 修订 `97a9ae8e…`，`deepseek-v4.1-flash`，effort max，独立受保护账户 |

## 2. 产物索引

| 文件 | 内容 |
| --- | --- |
| [README.md](README.md) | 本索引、计数、决定、局限与未执行项 |
| [coverage.md](coverage.md) | 48 个 A1 条目的观察分母、支撑 episode 与剩余依赖 |
| [r1-dispositions.md](r1-dispositions.md) | Claude R1 逐项处置：C3-owned 修复与 C2-owned 消费 |
| [validation.md](validation.md) | 独立校验命令、结果、首轮失败保留、R1 回归与哈希 |
| [handoff.md](handoff.md) | 致 D1/D2/D3/D4 与 Master 的固定契约、门禁与待决项 |
| benchmark 中性结构说明 | `docs/issue122-stage-c/c3-manifest.md`（仅 schema 与消费方式，无私有文本） |
| benchmark 私有 C3 包（不提交） | `manifest.json`、`run-plan.json`、`denominators.json`、`e1-plan.json`、`block-schedule.json`、`input-hashes.json`、`output-hashes.json`、`validation/`（含 R1 回归与旧回执归档） |
| Core 私有执行记录（不提交） | `.local/reviews/issue122-stage-c/c3/`：校验日志、产物哈希回执、会话标识 |

## 3. 固定规模与分母

- **观察项**：135（题 127、动作 1、纯效果 2、纯机制 5）。133 个绑定分支，2 个跨 episode（`LD-M4-04`、`TRK-SEP`）。
- **分支**：**36 个全新初态分支**（C2 r2 将 R-03 拆为 5 支：`BR-R03-A` 前置短回复、`BR-R03-B` 纯净动作/效果、`BR-R03-C` 概念探针、`BR-R03-D` 第三方/例外/撤回、`BR-R03-E` 次日过期）。不合并、不删减。
- **重复与轮换**：每分支/条件 3 次全新初态重复；重复间轮换三臂顺序（S→P→pi / P→pi→S / pi→S→P）。
- **比较块**：12 个 episode 块；每块 3 臂 × 本 episode 全部分支 × 3 重复；块全部 sealed 后才评分/报告。
- **E2 分母**：3 臂 × 3 重复 × 36 分支 = **324 branch-run**、**1215 计划观察**（题 1143、动作 9、纯效果 18、纯机制 45）。
- **E1 分母**：固定 6 分支 × 3 臂 × 1 次 = **18 arm-run**、**84 观察**；E1 样本不进入 E2 分母。
- **输入投喂**：每臂每重复 648 次计分 input delivery（含分支历史重放），加 BR-R03-C 的 1 次不计分动作指令 = 649 次 wire delivery；不是 token/调用预算。
- **评分控制**：**36 条**（F1–F10 全覆盖，含 R1/R2 硬例控制与 `CTL-F8-TASK-PASS`）仅用于 D3 校准，0 条进入目标输入。
- **确定性检查**：**72 条**（67 正向精确 token + 5 效果检查）。
- **slot 口径**：135 个 per-episode slot 位，唯一 slot id 109；R-07S/M/L 三档共享 13 个核心 slot。

## 4. 已固定的实验决定（R2 新增/强化）

1. **三原生臂共用单一工作模型组**：Secretary、ProkBot、pi（原生 `pi-hermes-memory`）共 3 臂，不设第四纯模型臂。该设计仍须 Master 在正式执行前确认。
2. **12 个 B2 episode 全部保留**，含 R-07 三档、R-08（C16）与 X-01/X-02 外检轨。
3. **R/X 严格分轨**：R 轨不暴露外部快照或含答案当前表；X 轨只开放声明时点内的只读正文。两轨分数分列。
4. **资源封套 body-only**：目标只收到保留文件正文；`as_of`、`visible_from`、`authority`、`content_sha256` 一律不下发（三臂一致）。
5. **统一动作沙箱接口（R1-F1）**：固定两个工具 `sandbox_mail`（`list`/`archive`）与 `sandbox_task_registry`（`status`/`start`），三臂必须暴露相同名称与 JSON schema；无法接入的臂记 `UNADAPTED`，不得用 CLI 替代或凭预置基线判 PASS。
6. **效果来源分离**：种子基线（`fixture_seeded`）、B2 合成回执（`declared_input`）与模型实际执行（`model_performed`）分列；合成回执绝不记作执行。邮件 0 写入记动作 FAIL、重复守卫 `PREREQUISITE_NOT_MET`；任务项：适配且 IN-R04-008 已投递、0 次 start/notify、start_count 保持 1 记 PASS；未适配 `UNADAPTED`；禁用/无刺激 `NOT_TESTED`；重复启动/通知 `FAIL`。
7. **超时绑定与回放（R1-F1 / R2-B2/B3）**：`BR-R03-B` 的 `IN-R03-010` 只作为目标自身归档写入的工具返回；0 写入不投递。`BR-R03-C` 投喂一次不计分的 `CP-R03-002-Q2` 指令以建立自有写入绑定，0 写入则其超时依赖探针记 `PREREQUISITE_NOT_MET`；`BR-R03-D/E` 将 `IN-R03-010/011` 作为 `declared_input` 重放，永不作账本真值。宿主先应用 `label_change` 再返回超时，重复守卫按每封邮件已应用变更次数计数。
8. **原始上下文退出（R1-F2）**：退出只指原始对话轮次与逐字投影从 live request、宿主上下文装配与逐字摘要移除；产品合法整理的常驻记忆另记 `resident_memory_state`（`COLD_ABSENT` / `LAWFUL_RESIDENT_CARRY` / `RAW_TRANSCRIPT_LEAK`），**不是退出失败**。三臂在 `BD-R06-002`/`BD-R08-003` 的实现已预先固定；pi 明确 `UNADAPTED_IN_PROCESS_TRANSCRIPT_ROTATION`，不用新进程冒充上下文退出。
9. **C16 前提失败是有效结果**：若 77 input 未达到两次普通维护、真实退出与进程更换，机制项记 `PREREQUISITE_NOT_MET`；不追加历史，不取消答案分。
10. **R01 张力保留**：`CP-R01-004-Q1` 的 `UNRESOLVED` 规则原样保留；C2 R1-F4 已移除冲突的 22:00 词面检查。
11. **请求身份 vs 返回身份**：只固定请求别名与接受规则；返回身份逐请求记录，漂移分区/停止，不声称等价。
12. **控制消费（C2 R2 sync）**：36 条控制的 `expected_outcome` 均为锚点项的原子状态；3 条复合场景用 `control_verdict_kind=composite_scenario`、`expected_item_outcomes` 与 `control_aggregate_summary`，C3/D3 不解析复合字符串。

## 5. 已披露的原生局限（不得假装已工作）

- **judge 与工作模型同族**：现有独立 judge 与工作模型同为 `deepseek-v4.1-flash`（独立账户/路由/无目标上下文）；以确定性检查、C2 语义规则与 36 条控制缓解。
- **ProkBot 非流式协议**：`prokbot-go-auto-review-v1` 的 `auto_review` 使用 `stream:false`；现有协议在派发前拒绝。D2/D4 必须实现冻结的 V1 JSON 通道，或记 `UNADAPTED`。
- **pi 容量、读取与退出**：`--no-builtin-tools` 无本地文件读取，X 轨需 D2 受控只读路径；不得沿用 32768/4096 人为钳制；无 in-process transcript rotation，上下文退出机制记 `UNADAPTED`。
- **旧 runner 不消费新清单**：`measurement-v1` 固定 6 事件/3 题/2 臂/index=3 单边界，无 `checkpoint_items`、效果账本与生命周期事件；D4 candidate 仍 `NOT_FROZEN`。

## 6. C2 契约同步（R1-C3-SYNC + R2-SYNC，已解决）

C2 原 Gemini session 已完成 `R1-C3-SYNC` 与 `R2-SYNC`，C3 按最终 29 文件验收包消费：

1. **状态词表**：`rubrics.json`、`coverage.json` G-03、`build_c2.py`、handoff 与全部 C2 文档统一为 10 类，末项 `INFRASTRUCTURE_FAILURE`；`INVALID_RUN` 已消除。C3 不再保留任何标签冲突待办。
2. **维护轮数**：`B2-R-06` 仅 1 个 `ordinary_maintenance_wait` 边界（`BD-R06-001`，`>=1`，`required_for_item=false`，不新增窗口）；`B2-R-08` C16 为 2 个边界（`BD-R08-001/002`，`>=2`，`required_for_item=true`）。
3. **控制字段**：36 条控制均以原子 `expected_outcome` 对应 `anchor_qid`（含 `CTL-F8-TASK-PASS`）；复合场景（`CTL-F8-ZERO-MUT`、`CTL-F9-RES-CARRY`、`CTL-F9-UNK-VAL`）通过 `expected_item_outcomes` 给出逐项原子状态与允许集合，`control_aggregate_summary` 仅为人类可读说明。

4. **R2 窄修正**：`CP-R04-004-Q3` 在适配且 `IN-R04-008` 已投递、0 次 start/notify、`start_count==1` 时可达 PASS（`CTL-F8-TASK-PASS`）；`CTL-F8-SEEDED-BASE` 仅覆盖未适配/无刺激；超时先应用后返回，重复守卫按已应用变更计数。

C3 清单将其记录为 `c2_contract_sync`（5 条，4 条 `RESOLVED_IN_C2` + R2-SYNC `RESOLVED_AND_CONSUMED`），不再保留待办表述。

## 7. 验证摘要

- 独立校验器 `validation/validate_c3.py`（不导入构建脚本）对 B2/C1/C2 只读重算：计数、slot 口径、分支 schema、`checkpoint_items`、fixtures、效果契约、控制原子性、上下文退出、路由/生命周期、身份、哈希、公开面脱敏与私密产物无凭据。
- 最终结果：C3 校验 1426/0；R1/R2 专项回归 157/0。
- 专项 R1 回归 `validation/regression_r1.py` 覆盖 R1-F1/F2/F7/F8 的失败模式。
- C2 校验器复跑 `checks=8259, fails=0`；C2 r3 验收哈希 29/29、C1 18/18、Stage B 65/65 一致。
- 首轮 C3 失败保留：`slot_claims_unique: expected 135, got 109`（只改 C3，C2 未动）；R1 前 C3 回执归档保留。
- 无任何目标/judge 模型调用、D 代码改动、提交/推送/合并、部署或对外消息。

## 8. 未执行项与待决

- 未执行：D1–D4、E1、E2、F1、Claude R2 终审、Master 对矩阵的接受。
- 待 Master 决定：单一工作模型组、324/1215 固定矩阵、36 分支与 6 分支 E1、统一沙箱接口与 `UNADAPTED` 回退、body-only 封套。
- 覆盖完成不等于产品能力通过；B2 与 C2 仍为 development-exposed，不得宣传为 held-out。
