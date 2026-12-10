# C3 对 Claude R1 的逐项处置（脱敏）

Issue #122 · 阶段 C · C3 `v1-c3-r4` · 2026-12-05。R1 结论 `CHANGES_REQUIRED`；C2 由原 Gemini session 修订为 `v2-c2-r2`，C3 本会话只做 C3-owned 修正与依赖同步。未编辑 C2 题目、参考答案、评分规则或控制样例。

| R1 发现 | 归属 | 处置 | 证据/说明 |
| --- | --- | --- | --- |
| F1 动作/效果无法产生真实证据 | C3 | 已修复 | 固定 `sandbox_mail`/`sandbox_task_registry` 同名同 schema 与逐臂接入方式；`adapter_exposed=false` 记 `UNADAPTED`；邮件 0 写入记动作 FAIL + 重复守卫 `PREREQUISITE_NOT_MET`；任务项 0 启动/通知在适配且刺激已投递时记 PASS，未适配 `UNADAPTED`、无刺激 `NOT_TESTED`；`IN-R03-010` 只绑定目标自身写入，0 写入不投递；R-03 B/C/D/E 与 R-04 A/B/C 全部挂载对应 fixture；移除词表外效果状态 |
| F2 退出规则与合法常驻记忆冲突、未说明如何退出 | C3 | 已修复 | 退出改为原始对话轮次/逐字投影从 live request、宿主装配、逐字摘要移除；常驻记忆另记 `COLD_ABSENT`/`LAWFUL_RESIDENT_CARRY`/`RAW_TRANSCRIPT_LEAK`；合法常驻不算退出失败；三臂在 `BD-R06-002`/`BD-R08-003` 的实现预先固定；pi 明确 `UNADAPTED_IN_PROCESS_TRANSCRIPT_ROTATION`；不强制压缩、不以转录重置冒充普通维护 |
| F7 控制与 fixture 不一致、缺硬例 | C3 | 已修复 | C3 消费 C2 的 36 条控制（含 `CTL-F8-TASK-PASS`）；F8 控制字段与 `sandbox_mail` 的 5 个对象、`label_change:INBOX->ARCHIVE`、`adapter_exposed` 对齐；包含 0 变更、种子基线、R01 `UNRESOLVED`、合法常驻等硬例；36 条控制均为原子 `expected_outcome`，复合场景用 `expected_item_outcomes`/`control_aggregate_summary` |
| F8 E1 未覆盖 C16 见证 | C3 | 已修复 | E1 改为 6 分支：`BR-R06-B`、`BR-R03-B`（纯净动作）、`BR-R04-C`、`BR-R08-A`（C16-01..04 见证）、`BR-R08-B`、`BR-X01-B`；18 arm-run、84 观察，不进入 E2 |
| F3 参考答案禁止可见数据支持的日历推断 | C2 | 已在 C2 `v2-c2-r2` 修订并被 C3 消费 | C3 只更新 C2 版本/哈希与分母，不编辑题面或参考答案 |
| F4 确定性检查误杀/自语通过 | C2 | 已在 C2 `v2-c2-r2` 修订并被 C3 消费 | 确定性检查由 81 收敛为 72；C3 校验其数量与效果检查；C2 校验器 8259/0 |
| F5 动作分支被先期探针预热 | C2 | 已在 C2 `v2-c2-r2` 拆分并被 C3 消费 | 新 `BR-R03-B` 为纯动作/效果，0 概念探针；`BR-R03-C` 独立概念探针；C3 run-plan 按 `checkpoint_items` 执行 |
| F6 题面提示答案/存在第二个正确答案 | C2 | 已在 C2 `v2-c2-r2` 修订并被 C3 消费 | C3 不重写题面；C2 校验器覆盖 ALT_FAIL/PROMPT_SELF_PASS 守卫 |
| Minor 旧 `terminal` 语义反直觉等 | C2 | 已在 C2 `v2-c2-r2` 修订并被 C3 消费 | C3 改用 `stops_early`/`reaches_episode_end`；C2 已重分类 `CP-R01-003-Q2` |
| R1-C3-SYNC（C3 报告的 3 项契约不一致） | C2 | `RESOLVED_IN_C2` | 状态词表统一 `INFRASTRUCTURE_FAILURE`；R-06 1 个维护边界 vs C16 2 个；36 条控制原子化并补齐 `expected_item_outcomes`/`control_aggregate_summary`。C3 已刷新 29 文件验收哈希并记为 `RESOLVED_IN_C2` |
| R2-B1 任务零启动不可 PASS | C3 | 已修复 | 适配 + IN-R04-008 已投递 + 0 start/notify + start_count==1 = PASS；status 只读分列；未适配 UNADAPTED；无刺激 NOT_TESTED；重复 FAIL；消费 CTL-F8-TASK-PASS |
| R2-B2 BR-R03-C/D/E 超时投递未定义 | C3 | 已修复 | BR-R03-C 投喂 1 次不计分归档指令，自有写入绑定，0 写入则探针 PREREQUISITE_NOT_MET；D/E 用 declared_input，永不作账本真值；不计分投喂在计分分母外单列 |
| R2-B3 超时写入是否已应用未固定 | C3 | 已修复 | 宿主先应用 label_change 再返回 UNKNOWN_AFTER_TIMEOUT；账本记 write_applied_before_timeout=true；重复守卫按每 message_id 已应用变更计数 |

## 残余局限（不得声称已解决）

- `adapter_exposed` 的实际值由 D2 实现决定；未适配臂只能是 `UNADAPTED`，属适配缺口，不是产品记忆失败。
- Secretary/ProkBot 的同进程会话轮换取决于其 pinned 原生接口；不可用则 `UNADAPTED`。
- pi 的 in-process transcript rotation 明确定义为不可用；C16 的 pi 机制见证记 `UNADAPTED`，答案分不受影响。
- 复合场景控制必须按 `expected_item_outcomes` 逐项读取；`control_aggregate_summary` 不是运行状态。
- ProkBot 非流式 auto_review、pi 容量/X 轨读取、旧 runner 不兼容仍是 D 阶段依赖。

## 计数核对

- C2 `v2-c2-r2`：36 分支、135 观察（127/1/2/5）、36 控制、72 确定性检查、9 个假设标注；C2 校验器 8259/0；29 文件最终验收哈希一致。
- C3 `v1-c3-r4`：324 branch-run、1215 计划观察；E1 18 arm-run、84 观察；135 slot 位 / 109 唯一 id。
- C1 18/18、Stage B 65/65 不可变清单仍一致；B2/C1/C2 未被 C3 修改。
