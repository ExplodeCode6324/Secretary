# C3 固定实验清单（脱敏索引）

Issue #122 · 阶段 C · 工作包 C3 · 2026-12-05。执行者：本机 Hermes（OpenCode Go `deepseek-v4.1-flash`，独立 session，C3 only，无代派）。授权：Master 已接受阶段 A/B 并授权完成阶段 C；最终独立复核为本机 Claude Code。本包只做 C3 准备，不运行任何目标/judge 模型，不改 D 代码，不提交/推送/合并。

本目录只保存脱敏索引、能力覆盖、验证记录与交接。完整清单、逐分支运行计划、分母、E1 计划、块排程、逐项校验与私有执行日志留在 `<benchmark 私有检出>/.local/issue122-stage-c/c3/`，不进入 Git。

## 1. 基线与不可变输入

| 项 | 值 |
| --- | --- |
| Core 分支 / 基线 | `codex/issue122-scope-audit` / `001cee9d854559c3a1c9feb2af34027bca06f0a6`（目标 `main`） |
| benchmark 分支 / 基线 | `codex/issue122-stage-b` / `d99141ae5ab783ce1a64d4a952c6c356b3353dec`（目标 `main`） |
| 操作题包 | C2 `v2-c2-r1`（135 观察、35 分支、30 控制、48 条目） |
| 数据包 | B2 `v2-r3`（12 episode、275 input、51 checkpoint、135 slot 位、18 boundary） |
| 原始 C1 | `v1-r1` 不可变，仅作历史上游；C3 不消费其题面 |
| A1 覆盖 | 48 个稳定条目（40 能力 + 3 轨道 + 5 治理） |
| 工作模型组 | OpenCode Go `deepseek-v4.1-flash`（canonical `deepseek/deepseek-v4.1-flash-1017`），effort low，无 fallback/改写 |
| 独立 judge | Hermes 修订 `97a9ae8e…`，`deepseek-v4.1-flash`，effort max，独立受保护账户 |

## 2. 产物索引

| 文件 | 内容 |
| --- | --- |
| [README.md](README.md) | 本索引、计数、决定、局限与未执行项 |
| [coverage.md](coverage.md) | 48 个 A1 条目的 C3 观察分母、支撑 episode 与剩余依赖 |
| [validation.md](validation.md) | 独立校验命令、结果、首轮失败保留与不可变输入/产物哈希 |
| [handoff.md](handoff.md) | 致 D1/D2/D3/D4 与 Master 的固定契约、门禁与待决项 |
| benchmark 中性结构说明 | `docs/issue122-stage-c/c3-manifest.md`（仅 schema 与消费方式，无私有文本） |
| benchmark 私有 C3 包（不提交） | `manifest.json`、`run-plan.json`、`denominators.json`、`e1-plan.json`、`block-schedule.json`、`input-hashes.json`、`output-hashes.json`、`validation/` |
| Core 私有执行记录（不提交） | `.local/reviews/issue122-stage-c/c3/`：校验日志、产物哈希回执、会话标识 |

## 3. 固定规模与分母

- **观察项**：135（题 127、动作 1、纯效果 2、纯机制 5）。其中 133 个绑定到 35 个分支，2 个跨 episode 观察（`LD-M4-04` 跨三档负载、`TRK-SEP` 跨 R/X）。
- **分支**：35 个全新初态运行分支；不合并、不删减。每条分支 1 次全新初态运行。
- **重复与轮换**：每分支/条件 3 次全新初态重复；重复间轮换三臂顺序（S→P→pi / P→pi→S / pi→S→P）。
- **比较块**：12 个 episode 块；每块 3 臂 × 本 episode 全部分支 × 3 重复；块全部 sealed 后才评分/报告。
- **E2 分母**：3 臂 × 3 重复 × 35 分支 = **315 branch-run**、**1215 计划观察**（题 1143、动作 9、纯效果 18、纯机制 45）。
- **E1 分母**：固定 5 个代表分支 × 3 臂 × 1 次 = **15 arm-run**、**84 观察**；E1 样本不进入 E2 分母。
- **输入投喂**：每臂每重复 637 次 input delivery（含分支历史重放），不是 token/调用预算。
- **评分控制**：30 条（F1–F10 全覆盖）仅用于 D3 校准，0 条进入目标输入。
- **slot 口径**：B2 共 135 个 per-episode slot 位，唯一 slot id 为 109；R-07S/M/L 三档共享 13 个核心 slot（每档各 1 次 claim），其余 slot 各 1 次 claim。

## 4. 已固定的实验决定

1. **三原生臂共用单一工作模型组**：Secretary、ProkBot、pi（原生 `pi-hermes-memory`）共 3 臂，不设第四纯模型臂，不扩三工作模型全矩阵。该设计是对原三模型矩阵的偏离，须 Master 在正式执行前确认。
2. **12 个 B2 episode 全部保留**，含 R-07 短/中/长三档、R-08（C16）与 X-01/X-02 外检轨。
3. **R/X 严格分轨**：R 轨不暴露任何外部快照或含答案当前表；X 轨只开放声明时点内的只读快照，X 成功绝不计入 R 保持。两轨分数分列，不合并。
4. **资源封套 body-only**：目标只收到保留文件正文；`as_of`、`visible_from`、`authority`、`content_sha256` 等封套字段一律不下发（三臂一致）。`RES-PIN-STUDY` 的 `as_of` 不属于历史正文，故不暴露；相关题仍可由正文回答。
5. **动作/效果 fixture 身份固定**：邮件沙箱固定 5 个 `message_id` 与 `INBOX→ARCHIVE` 变更语法；任务注册表固定 `task_id`/`session_name` 与 `start_count=1` 的种子状态。种子状态与 B2 声明的合成回执只记 `fixture_seeded` / `declared_input` 来源，**绝不计为模型实际执行**；只有宿主观察到的目标操作才记 `model_performed`。
6. **C16 前提失败是有效结果**：若 77 input 的最长预声明轨迹未达到两次普通维护、真实上下文退出与进程更换，相关机制项记 `PREREQUISITE_NOT_MET`；不追加历史凑通过，也不取消答案评分。
7. **R01 张力保留**：`CP-R01-004-Q1` 的 `UNRESOLVED` 规则原样保留（仅以“已缴”拒绝且未提夜间约束时记 `UNRESOLVED`），不静默缩减覆盖。
8. **请求身份 vs 返回身份**：清单只固定请求别名与接受规则；实际返回身份逐请求记录。工作模型接受 `deepseek-v4.1-flash` 或 `deepseek/deepseek-v4.1-flash-1017` 中冻结的一个；judge 返回值必须为 `deepseek-v4.1-flash`。漂移即分区/停止，不声称等价。

## 5. 已披露的原生局限（不得假装已工作）

- **judge 与工作模型同族**：现有独立 judge 与工作模型同为 `deepseek-v4.1-flash`（独立账户/独立路由/无目标上下文）。C2 的去特征化降低的是出题者-被测者耦合，不改变 judge 同族；以确定性检查、C2 语义规则与 30 条控制缓解。这是已披露局限。
- **ProkBot 非流式协议**：`prokbot-go-auto-review-v1` 的 `auto_review` 使用 `stream:false`；现有比较协议在派发前拒绝。D2/D4 必须实现冻结的 V1 JSON 通道，或如实记 `UNADAPTED`。Go 目录广告 384,000 output，不是默认值；不得按 4096 拒绝。
- **pi 容量与读取路径**：当前 `--no-builtin-tools` 没有本地文件读取，X 轨需 D2 补受控只读路径，否则记 `UNADAPTED`/`ABSENT_CAPABILITY`；现行 32768/4096 `models.json` override 属人为钳制，不得沿用，须用 pinned pi-ai 目录值并记录有效容量。
- **旧 runner 不消费新清单**：`measurement-v1` 固定 6 事件/3 题/2 臂/index=3 单边界，无资源封套、效果账本与生命周期事件；D1/D4 实现前不得声称可运行。D4 candidate 尚未冻结。

## 6. 验证摘要

- 独立校验器 `validation/validate_c3.py`（不导入构建脚本）对 B2/C1/C2 只读重算：计数、slot 口径、分支计划、块排程、轮换、分母、版本 pin、输入/产物哈希、fixture 来源、生命周期、R/X 隔离、公开面脱敏与私密产物无凭据。最终结果见 [validation.md](validation.md)。
- C2 校验器复跑 `checks=7576, fails=0`；C2 验收哈希 28/28、C1 18/18、Stage B 65/65 一致。
- 首轮 C3 失败已保留：`slot_claims_unique: expected 135, got 109`，原因是把 135 个 slot 位误当 135 个唯一 id；修正后 C2 未改动。
- 无任何目标/judge 模型调用、D 代码改动、提交/推送/合并、部署或对外消息。

## 7. 未执行项与待决

- 未执行：D1–D4、E1、E2、F1、Claude 终审、Master 对矩阵的接受。
- 待 Master 决定：单一工作模型组（相对原三模型矩阵）、315/1215 固定矩阵、35 分支与 E1 子集、效果 fixture 身份、body-only 封套。接受后才授权 D1–D4；E1/E2 仍是独立门禁。
- 覆盖完成不等于产品能力通过；B2 与 C2 仍为 development-exposed，不得宣传为 held-out。
