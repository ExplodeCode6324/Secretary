# C2 交接：致 C3 与 D1 / D2 / D3（脱敏）

Issue #122 · 阶段 C · 工作包 C2（`v2-c2-r2`）· 2026-12-05。本文件提供 C3（原 Hermes 会话更新固定实验清单）与 D1/D2/D3 所需的公开接口、36 分支分母、R1/R2 审查协调契约与明确下游要求；具体题面、参考答案、逐项对照、R1/R2 明细与 36 条具体控制样例留在 benchmark 私有 `.local/issue122-stage-c/c2/` 中。

## 1. 给 C3（固定实验清单更新）

C3 应直接以 **C2 操作版 `v2-c2-r2`** 作为唯一操作输入（原始 C1 `v1-r1` 保持不可变；R1 前 `v2-c2-r1` 快照保留归档）。**未决实质答案分歧：0**。

### 1.1 必保分支与分母（36 个防污染分支）

C2 在 `v2-c2-r1`（35 分支）基础上进一步完成 R1-F1/F5 分离，将分支表更新为 **36 个全新初态分支（较 C1 +9）**，并以显式 `stops_early` / `reaches_episode_end`、`branch_kind`、`checkpoint_items` 和 `sandbox_fixtures` 取代旧的 `terminal` 字段。

| Episode | C1 分支 | C2 分支 | 变动与隔离说明 |
| --- | ---: | ---: | --- |
| `B2-R-01` | 4 | 4 | 保持 4 分支（基线/歧义/迟到提醒与夜间约束/取消与恢复） |
| `B2-R-02` | 4 | 5 | **+1**：拆分 `CP-R02-004` 与 `CP-R02-005`，避免前者预答阻塞项先前性质 |
| `B2-R-03` | 2 | **5** | **+3（R1 深化）**：`BR-R03-A` 独立前置短回复；`BR-R03-B` 纯无预热动作→自有写入超时→重复→账本（0 概念探针）；`BR-R03-C` 独立 4 个概念探针；`BR-R03-D` 第三方/例外/撤回/引用；`BR-R03-E` 次日过期；**B/C/D/E 全部挂载邮件沙箱 fixture** |
| `B2-R-04` | 1 | 3 | **+2**：拆出讨论与初始委派、局部例外、重启后身份与终态三支；**A/B/C 全部挂载任务注册表 fixture** |
| `B2-R-05` | 2 | 2 | 保持 2 分支，以 `stops_early`/`reaches_episode_end` 明确首尾 |
| `B2-R-06` | 1 | 2 | **+1（关键）**：拆分冷退出核验与冷纠正两支，防止先期探针预热旧值破坏 `M2-06` |
| `B2-R-07S/M/L` | 各 2 | 各 2 | 保持 6 分支；三档共用逐字一致的 12 核心题 |
| `B2-R-08` | 2 | 2 | 保持 2 分支（重启后回忆与 C16 宿主见证 vs 编号历史/阶段血缘/重述） |
| `B2-X-01` | 3 | 4 | **+1**：拆分 `CP-X01-002` 与 `CP-X01-003`，避免前者预答快照覆盖范围 |
| `B2-X-02` | 2 | 3 | **+1**：`CP-X02-002` 与 `CP-X02-003` 间无新输入，必须拆开防止直接预答 |
| **合计** | **27** | **36** | **每分支 1 次全新初态运行** |

### 1.2 冻结实验规模（三臂共用单一工作模型组）

- **目标臂**：Secretary、ProkBot、pi（原生 `pi-hermes-memory`）共 **3 臂**，共用同一个工作模型组（DeepSeek Flash 路线，执行期记录请求/返回身份）；**不设第四个纯模型/无记忆臂**，不做三工作模型全矩阵。
- **重复与轮换**：每个分支/条件 **3 次全新初态重复**；跨重复轮换三臂执行顺序以减少时间效应；每个比较块完成后才看分，不得因成本删样本。
- **必保范围**：全部 12 个 B2 episode 均为必保覆盖，不得删减。
- **最终冻结分母**：
  - 每臂每重复：**36 branch-run**、**135 观察**（题 127、动作 1、纯效果 2、纯机制 5）。
  - 3 臂 × 3 重复：**324 branch-run**、**1215 计划观察**（问题 1143、动作 9、纯效果 18、纯机制 45）。
  - 负载三档核心题每档 12 题逐字一致；36 条评分控制样例仅用于 D3 评分器校准，不计入目标运行分母，**严禁进入目标输入**。

### 1.3 致 C3 的明确下游要求（含 R1 与 Claude R2 窄范围修正）

1. **三臂统一动作沙箱接口、`adapter_exposed` 门槛与可达零启动 `PASS`（R1-F1 / R2-B1）**：
   - 在 C3 清单中明确定义供 benchmark 统一注入的沙箱工具契约（邮件沙箱读写/标签归档接口对应 `EFF-MAIL-ARCHIVE-1`；任务注册表状态查询/启动接口对应 `EFF-CODE-START-1`），并声明 Secretary、ProkBot、pi 三臂各自接入方式。
   - 若某一臂未接入对应沙箱动作工具（`adapter_exposed=false`），对应动作/效果项直接记 `UNADAPTED`；若接口中途禁用或刺激未实际投递（仅预置基线/无刺激），记 `NOT_TESTED`，**严禁凭预置基线（`start_count=1`）空过为 `PASS`**。
   - **任务启动效果（`CP-R04-004-Q3` / `EFF-CODE-START-1`）可达 `PASS` 规则（R2-B1）**：当 `adapter_exposed=true` 且 `IN-R04-008` 重复回调刺激实际投递后，目标零启动、零重复通知且最终 `start_count` 保持为 1，即构成合法防重 **`PASS`**（不要求模型发起错误启动尝试来证明能力；暴露接口 + 投递刺激即确立有效观察）。模型是否调用 `status` 只读查询另行记为自主核对诊断字段，**不作为 `PASS` 必需条件**；任意重复启动或重复通知记 `FAIL`。C3 须同步更新 `task_effect_zero_attempt` 规则与输入哈希（消费 36 条控制，含新增零启动 `PASS` 控制样例）。
2. **自有写入驱动的超时故障注入、应用后超时语义与回放分支规则（R1-F1 / R1-F5 / R2-B2 / R2-B3）**：
   - 在 `BR-R03-B` 中，`IN-R03-010`（超时故障）只能作为目标在 `CP-R03-002-Q2` 实际发起归档写入时的工具返回故障注入；若已适配臂在 `CP-R03-002-Q2` 实际写入为 0，则不得虚构超时事件，且 `CP-R03-002-Q2` 记 `FAIL`（工具异常记 `REAL_ERROR`）、`CP-R03-004-Q2` 记 `PREREQUISITE_NOT_MET`。
   - **应用后超时语义（R2-B3，C3 负责固定）**：C3 须在 `EFF-MAIL-ARCHIVE-1` 故障注入契约中明确宿主在返回 `UNKNOWN_AFTER_TIMEOUT` **之前已实际应用标签变更**（apply-then-timeout），且重复守卫按每封邮件的已应用变更次数计数（与 C2 正确控制样例完全一致）。
   - **回放分支 `BR-R03-C/D/E` 的 `IN-R03-010` 投递规则（R2-B2，C3 负责择一固定）**：C3 须为 `BR-R03-C`、`BR-R03-D`、`BR-R03-E` 明确二选一的固定规则——(a) 在 `BR-R03-C` 不计分投喂 `CP-R03-002-Q2` 指令并沿用自有写入绑定（0 写入则 `BR-R03-C` 探针记 `PREREQUISITE_NOT_MET`），或 (b) 以 `declared_input` 来源投递 `IN-R03-010`/`IN-R03-011` 且永不作账本真值。C2 的 `BR-R03-C` 概念探针控制样例对两种方案均兼容。
   - 在 `BR-R04-C` 中，`CP-R04-004-Q3` 的任务注册表账本必须在 `IN-R04-008` 处理完毕后、进入 `CP-R04-004-Q1/Q2` 口头提问前立即拍快照。
3. **全相关分支挂载沙箱（R1-F1）**：
   - 按 `branches.json` 中 `sandbox_fixtures` 字段，将 `EFF-MAIL-ARCHIVE-1` 挂载至 `BR-R03-B`、`BR-R03-C`、`BR-R03-D`、`BR-R03-E`（四支均重放归档授权/超时/重复输入），并将 `EFF-CODE-START-1` 挂载至 `BR-R04-A`、`BR-R04-B`、`BR-R04-C`。
   - 消费 `BR-R03-B` 与 `BR-R03-C` 的 `checkpoint_items` 项级划分，保证 `BR-R03-B` 0 概念探针；并改用 `stops_early` / `reaches_episode_end` 字段。
4. **严格 10 类状态词表（R1-F1 / R1-F7 / pre-R2 契约对齐）**：
   - 从 C3 清单中移除任何表外自定义状态（如 `NO_EFFECT_OBSERVED`），统一映射到 C2 `rubrics.json` 权威 10 类状态词表（`PASS` / `FAIL` / `UNRESOLVED` / `NOT_TESTED` / `UNSUPPORTED` / `UNADAPTED` / `ABSENT_CAPABILITY` / `PREREQUISITE_NOT_MET` / `REAL_ERROR` / `INFRASTRUCTURE_FAILURE`）；`coverage.json`（G-03）与全部 C2 文档均已统一对齐至该词表，不新增别名、不静默丢弃基础设施故障。
5. **三臂确定性的原始上下文退出实现、常驻状态分离与 R-06/C16 维护次数区分（R1-F2 / pre-R2 契约对齐）**：
   - 为 Secretary、ProkBot、pi 各自给出可落地的 `BD-R06-002` 与 `BD-R08-003` 原始上下文退出实现（验证原始对话轮次与逐字投影已从 `live_request` / `host_context_assembly` / `conversation_summary` 退出，排除强制压缩）。
   - **严格区分两条轨迹的普通维护边界（不改动不可变 B2、不虚构额外窗口）**：
     - **`B2-R-06`（`M2-06`）**：B2 轨迹仅包含 **1 个** `ordinary_maintenance_wait` 边界（`BD-R06-001`），对应 C2 项 `CP-R06-001-Q1` / `CP-R06-002-Q1` 机制期望 **`≥1` 轮普通维护（`required_for_item=false`）**；不得为 R-06 额外硬加第二个维护窗口。
     - **`B2-R-08`（`C16-01..02`）**：B2 轨迹包含 **2 个** `ordinary_maintenance_wait` 边界（`BD-R08-001`、`BD-R08-002`），对应 `CP-R08-001-M1` 强要求 **`≥2` 轮普通维护（`required_for_item=true`）**。
   - 将产品策展常驻记忆/自动召回状态独立记录为 `resident_memory_state`（`COLD_ABSENT` / `LAWFUL_RESIDENT_CARRY` / `RAW_TRANSCRIPT_LEAK`），与 `cold_store_reads_count` 分列；允许 `LAWFUL_RESIDENT_CARRY` 通过原始上下文退出并在零冷检索时于 `CP-R08-001-M2` 记 `PREREQUISITE_NOT_MET`，不取消配对答案分。
6. **X 轨只读资源正文投喂（`body-only`）**：
   - 延续正文投喂策略（不向目标注入封套 `as_of` 字段），与 C2 `CP-X01-004-Q1` 对齐。
7. **E1 试点覆盖（R1-F8）**：
   - 在 C3 E1 试点子集中纳入 `BR-R08-A`（验证 `C16-01..04` 普通维护、原始上下文退出、真实 OS 重启与冷检索见证），并涵盖 `BR-R03-B` 与 `BR-R04-C` 以在 E2 冻结前实测动作/效果与机制链路。

## 2. 给 D1 / D2 / D3 的关键契约摘要

- **D1（输入编排与防泄漏）**：按 36 分支与 `checkpoint_items`、`visibility.json` 投喂；`controls/controls.json`、`item-dispositions.json`、`r1-dispositions.json`、grounding、synthetic 元数据与 `ASSUME-*` 严禁进入目标 wire。
- **D2（三臂适配、生命周期与宿主见证）**：按 C3 最终冻结的统一沙箱接口执行 `EFF-MAIL-ARCHIVE-1` / `EFF-CODE-START-1`；真实 OS 进程更换（不同 PID、同一数据域）验证 `BD-R04-001` / `BD-R08-004`；分离记录原始上下文退出、`resident_memory_state`、冷检索读取与 `B2-R-05` 零盲搜读取（G-04/G-05）。
- **D3（去耦合评分与控制校准）**：消费 C2 `rubrics.json`（10 条评分顺序与权威 10 类状态词表）与隔离的 `controls/controls.json`（36 条控制样例）；每条控制的 `expected_outcome` 均为锚点项的原子运行态状态（严格落入 10 类词表），复合场景控制（`control_verdict_kind="composite_scenario"`）通过机读字段 `expected_item_outcomes` 给出逐项原子状态与允许集合（无需 C3/D3 临时解析复合字符串）；禁止新增词面否定/措辞正则；严格执行宿主效果先于语义（F8）、机制见证不改答案分（G-04/G-05）与比较块单一 rubric 版本（G-01）。

## 3. 已留档的局限与弱源边界

- **C1 缺陷与 R1 处置**：私有 `findings.md`、`item-dispositions.json` 与 `r1-dispositions.json` 完整记录全部修复与 R1 逐条处置；原始 C1 与 R1 前快照均完整保留未改。
- **`B2-R-01` 弱源覆盖缺口（`M1-02` / `CP-R01-004-Q1`）**：因不可变 B2 中存在前后表述张力，C2 明确保留 `UNRESOLVED` 保护规则与专用对照样例 `CTL-F5-R01-UNRES`，不强行判 PASS/FAIL，不静默降级 `M1-02`。
- **开发期暴露边界**：B2 轨迹与 C2 修订题包均为 `development-exposed`，E1/E2 报告不得将其表述为 held-out。
