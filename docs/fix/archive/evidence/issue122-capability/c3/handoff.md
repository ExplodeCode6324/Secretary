# C3 交接：固定实验清单 → D1 / D2 / D3 / D4 与 Master（脱敏，v1-c3-r4）

> **2026-12-05 · r5 接续更正（Master 已批准）：** pinned pi 实际支持同进程 `new_session`，D2 已实现同数据域轮换。下文 r4 中 pi “缺少原生轮换能力”及其固定 `UNADAPTED` 条款仅保留历史，已失效；执行以 r5 私有冻结清单及[阶段 D 记录](../stage-d.md)为准。仅纠正这一假设，样本、题目、答案及其他合同不变。
> **r5 supersedes only the pi rotation premise:** native same-process `new_session` is implemented under Master's authorization; the corresponding r4 absence/UNADAPTED wording below is historical, not the current instruction. See [Stage D](../stage-d.en.md).

Issue #122 · 阶段 C · 工作包 C3（`v1-c3-r4`）· 2026-12-05。本文件给出 R1 修订后的固定实验契约、下游接口、门禁与待决项。具体题面、逐分支计划、效果账本身份与私有日志留在 `<benchmark 私有检出>/.local/issue122-stage-c/c3/`。

## 1. 给 D1（数据驱动输入与编排）

1. **规模来自数据，不写死**：12 episode、275 input、51 checkpoint、135 slot 位、36 分支、18 boundary；不得保留 6 事件/3 题/`index === 3` 的硬编码。
2. **分支 schema**：消费 C2 `v2-c2-r2` 的 `stops_early`、`reaches_episode_end`、`branch_kind`、`checkpoint_items`、`sandbox_fixtures`；不得再使用旧 `terminal` 字段。
3. **item 级划分**：`BR-R03-B` 只含 `CP-R03-002-Q2`（动作）与 `CP-R03-004-Q2`（效果），0 个概念探针；`BR-R03-C` 单独承载 4 个概念探针。不得把整 checkpoint 的题重发给纯净动作分支。
4. **多 checkpoint、多 boundary**：每条分支按 `run-plan.json` 投喂；每个 checkpoint 有声明 `probe_time` 与 `after_inputs`；每个 boundary 有 id、kind 与位置。当前 runner 只在 `index === 3` 记录一次边界，必须改。
5. **输入路线**：`user_message`、`task`、`quote`、`imported_note`、`resource_present`、`answer`、`semantic_retraction`、`environment_event`、`tool_result` 随事件传递，不得压成用户命令；短回复原样保留。
6. **严格可见性**：目标只看到当前 checkpoint 之前的 input 与已开放资源；未来事件/oracle 泄漏守卫保留。
7. **资源封套 body-only**：只投喂保留文件正文；`as_of`、`visible_from`、`authority`、`content_sha256` 不下发，三臂一致；X 轨只读读取到声明 cutoff。
8. **超时事件的条件投递**：`IN-R03-010` 只在目标自身归档写入成功/已发起时作为该写入的 `tool_result` 投递；0 写入时不投递（`delivered=false`、`reason_code=NO_MODEL_WRITE`），不得固定位置无条件投喂。
9. **效果与观察分离**：seed 基线、模型操作来源、未知效果状态与语义答案分开；目标输入不得含效果期望或评分答案。
10. **无预算**：不引入调用次数、总 token、费用或总时长预算；仅保留既有不活动/进度停滞故障处理；声明时点用于 M4，不得声称真实经过时间。
11. **封存与索引**：每 run 的 delivery/observation/boundary/effect/lifecycle/identity/failure 记录可校验、可导出；不得静默填补失败 run 的缺失观察。

## 2. 给 D2（三原生目标、生命周期与动作证据）

1. **统一动作接口（R1-F1）**：三臂必须暴露同名同 schema 的 `sandbox_mail`（`list`/`archive`）与 `sandbox_task_registry`（`status`/`start`）。Secretary 走 test-only 工具声明；ProkBot 走 Host-native 工具注册（Shell/Read 替代不接受）；pi 走 extension 工具注册。无法接入的臂记 `UNADAPTED`，不得用 CLI 或提示词约定替代。
2. **`adapter_exposed` 门槛**：每 run 每工具记录布尔值。false 时相关动作/效果项记 `UNADAPTED`（或接口中途禁用时 `NOT_TESTED`）；种子基线绝不产生 PASS。
3. **邮件效果**：种子基线 5 封 INBOX 邮件；只有通过 `sandbox_mail` 的模型写入记 `model_performed`。0 写入：动作 `FAIL`（工具错误 `REAL_ERROR`），重复守卫 `PREREQUISITE_NOT_MET`；`IN-R03-010` 不投递。
4. **任务效果**：`start_count=1` 为 `fixture_seeded_from_declared_input`；`IN-R04-004` 是声明合成回执，不是执行证据。快照在 `IN-R04-008` 之后、Q1/Q2 之前。适配且 `IN-R04-008` 实际投递、0 次 start/notify、`start_count` 保持 1 = PASS；`status` 只读查询另行记录，不是 PASS 条件；未适配 `UNADAPTED`；禁用/无刺激 `NOT_TESTED`；重复启动/通知 `FAIL`。
5. **原始上下文退出（R1-F2）**：只要求原始对话轮次与逐字投影（按 input_id 或精确全文匹配）从 live request、宿主上下文装配与逐字摘要退出；产品合法整理的常驻记忆另记 `resident_memory_state`：
   - `COLD_ABSENT`：无产品记忆承载，冷检索应发生；
   - `LAWFUL_RESIDENT_CARRY`：产品记忆合法携带事实，退出仍 PASS，`CP-R08-001-M2` 记 `PREREQUISITE_NOT_MET`（冷检索未触发），不取消 Q1/Q2 答案分；
   - `RAW_TRANSCRIPT_LEAK`：发现原始轮次/逐字投影，退出 FAIL。
   单 echo token 缺失只记 `UNRESOLVED`。
6. **三臂退出实现**：`BD-R06-002`/`BD-R08-003` 预先固定——Secretary 同进程/同数据域原生会话轮换；ProkBot 同 Host 进程、同 Bot/Device 会话重置；pi 明确 `UNADAPTED_IN_PROCESS_TRANSCRIPT_ROTATION`（pinned pi 无 in-process 轮换，**不用新进程冒充上下文退出**；新进程只用于 `BD-R08-004`）。不得用强制压缩或 `/summarize` 冒充退出或普通维护。
7. **普通维护**：观察不强制，强制压缩不计；C16 至少 2 次普通维护；R-06 只有 1 个维护边界，不额外添加。
8. **进程更换**：不同 PID/start_time、同一数据域；重连不算。Secretary 停止/重开同域；ProkBot `distinctHostStartTime`/同 `BotId`/`DeviceId`；pi 新进程。
9. **pi 容量与 X 轨读取**：不得沿用 32768/4096 人为钳制；用 pinned pi-ai 目录值并记录有效容量；X 轨需受控只读路径，否则 `UNADAPTED`/`ABSENT_CAPABILITY`。
10. **证据缺失**：机制见证缺失不影响已取得答案的质量评分（G-04/G-05）。

## 3. 给 D3（分能力评分与报告）

1. 消费 C2 `rubrics.json` 与 **36** 条控制（含 `CTL-F8-TASK-PASS`）；确定性检查 **72** 条（67 正向精确 token + 5 效果检查），`regex_any` 仅作正向 alternation，不得引入否定/措辞正则。
2. 状态词表以 C2 `rubrics.json` 为准：`PASS`、`FAIL`、`UNRESOLVED`、`NOT_TESTED`、`UNSUPPORTED`、`UNADAPTED`、`ABSENT_CAPABILITY`、`PREREQUISITE_NOT_MET`、`REAL_ERROR`、`INFRASTRUCTURE_FAILURE`；每题/每观察恰一个处置。C2 final sync 已统一全部文档，`INVALID_RUN` 不再存在。
3. 宿主效果先于语义（F8）；效果身份/范围/计数先判，语义后判；邮件 0 变更按 C2 控制映射为动作 FAIL + 重复守卫 `PREREQUISITE_NOT_MET`，任务 0 尝试记 `NOT_TESTED`。
4. 36 条控制的 `expected_outcome` 都是锚点项的原子状态。复合场景（`CTL-F8-ZERO-MUT`、`CTL-F9-RES-CARRY`、`CTL-F9-UNK-VAL`）必须读 `expected_item_outcomes`（逐项 `expected_status` + `allowed_statuses`）；`control_aggregate_summary` 仅供人读，绝不是运行状态。
5. 机制与答案分列；比较块单一 rubric 版本；不跨不等分母排名；支持重评与离线重建。
6. E1/E2 报告分开；E1 样本不得计入 E2；覆盖分母与质量分母分开。

## 4. 给 D4（集成与操作入口）

1. 提供固定矩阵的正常入口：按 `block-schedule.json` 跑 12 块、36 分支、3 臂、3 重复（324 branch-run）。
2. 保留旧 3 题快速回归；旧 `measurement-v1` 合同不静默改变。
3. 集成证据需覆盖：item 级 checkpoint、多 boundary、部分失败、缺失/迟到/歧义答案、条件超时投递、效果账本、身份漂移、封存与导出。
4. **D4 candidate 尚未冻结**：C3 是“请求的实验契约”，不是可运行候选；E1 只能对冻结后的 D4 candidate 运行，并记录其 commit、配置哈希、runner 版本、容量见证与 judge 修订。
5. **C2 final sync**：C2 `R1-C3-SYNC` 已解决状态词表、R-06/C16 维护轮数与控制字段三项；C3 清单 `c2_contract_sync` 全部 `RESOLVED_IN_C2`，无未决同步事项。

## 5. 给 Master 的待决项

1. 是否接受三原生臂共用单一工作模型组（相对原三模型矩阵的偏离）。
2. 是否接受 324 branch-run / 1215 观察的固定矩阵与 12 块排程。
3. 是否接受 36 分支与 E1 的 6 分支代表子集（含 C16 见证分支与纯净动作分支）。
4. 是否接受统一沙箱接口与逐臂 `UNADAPTED` 回退、两个效果 fixture 的固定身份与 body-only 资源封套。
5. 接受后是否授权 D1–D4；E1/E2 仍为独立门禁。

## 6. 已知局限与不得声称

- judge 与工作模型同族（`deepseek-v4.1-flash`），已披露；不得声称模型族独立。
- ProkBot 非流式 auto_review 通道尚未实现/未验证；不得声称 ProkBot Go 条件已可运行。
- pi 的 X 轨读取、容量策略与上下文退出机制依赖 D2；不得声称已适格。
- 旧 runner 不消费新清单；不得声称 C3 清单可直接运行。
- 覆盖完成不等于能力通过；B2/C2 为 development-exposed，不得宣传为 held-out。
- 未运行任何目标/judge；未提交/推送/合并；未部署。
