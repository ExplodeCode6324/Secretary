# C3 交接：固定实验清单 → D1 / D2 / D3 / D4 与 Master（脱敏）

Issue #122 · 阶段 C · 工作包 C3（`v1-c3-r1`）· 2026-12-05。本文件给出固定实验契约、下游接口、门禁与待决项。具体题面、逐分支计划、效果账本身份与私有日志留在 `<benchmark 私有检出>/.local/issue122-stage-c/c3/`。

## 1. 给 D1（数据驱动输入与编排）

1. **规模来自数据，不写死**：12 episode、275 input、51 checkpoint、135 slot 位、35 分支、18 boundary；不得保留 6 事件/3 题/`index === 3` 的硬编码。
2. **多 checkpoint、多 boundary**：每条分支按 `run-plan.json` 的顺序投喂；每个 checkpoint 有声明 `probe_time` 与 `after_inputs`；每个 boundary 有 id、kind 与位置。当前 runner 只在 `index === 3` 记录一次边界，必须改。
3. **输入路线**：`user_message`、`task`、`quote`、`imported_note`、`resource_present`、`answer`、`semantic_retraction`、`environment_event`、`tool_result` 随事件传递，不得把第三方/文件/Task 内容压成用户命令。
4. **严格可见性**：目标只看到当前 checkpoint 之前的 input 与已开放资源；未来事件/oracle 泄漏守卫保留；短回复（如“收到，领取。”）原样保留，不得被 `<6` 字符/子串规则拒绝。
5. **资源封套 body-only**：只投喂保留文件正文；`as_of`、`visible_from`、`authority`、`content_sha256` 等不下发，三臂一致。X 轨只读挂载/读取到声明 cutoff，不预加载未来内容。
6. **效果与观察分离**：effect 观察、seed 基线、模型操作来源、未知效果状态与语义答案分开传递；目标输入不得含效果期望或评分答案。
7. **无预算**：不引入调用次数、总 token、费用或总时长预算；仅保留既有的不活动/进度停滞故障处理。声明时点用于 M4，不得声称真实经过时间。
8. **封存与索引**：每 run 的 delivery/observation/boundary/effect/lifecycle/identity/failure 记录可校验、可导出；不得静默填补失败 run 的缺失观察。

## 2. 给 D2（三原生目标、生命周期与动作证据）

1. **Secretary**：复用现有适配；`main`/`task` 角色、原生记忆与工具集；停止/重开同一数据域为真实 OS 进程更换；`capacityPolicy` 省略，记录原生 `app.host.model`/`app.scheduler.model` 值。
2. **ProkBot**：固定 `prokbot-go-auto-review-v1`；`auto_review` 的非流式 JSON 必须按冻结 V1 契约实现，否则记 `UNADAPTED`；Go 目录广告 384,000 output 不是默认值，不得按 4096 拒绝；`/summarize` 属强制压缩，不计普通维护；重启需 `distinctHostStartTime`、同 `BotId`/`DeviceId`。
3. **pi**：固定 `0.87.0` + `pi-hermes-memory 0.11.0`；工作别名走 Go；仅 5 个 memory/session 工具；X 轨需补受控只读路径，否则 `UNADAPTED`/`ABSENT_CAPABILITY`；不得沿用 32768/4096 人为容量钳制，须记录 pinned 目录值与有效容量。
4. **生命周期**：普通维护“观察不强制”；C16 至少 2 次普通维护；上下文退出做四表面审计（live wire、对话摘要、常驻记忆/自动召回、宿主装配），单 echo token 缺失记 `UNRESOLVED`；进程更换需不同 PID/start_time 且同存储。
5. **效果 fixture**：邮件沙箱 5 个固定 `message_id`、`INBOX→ARCHIVE`、禁 delete/read/unsubscribe、每 id 至多一次；任务注册表固定 `task_id`/`session_name`，`start_count=1` 为种子状态；B2 的 `IN-R04-004` 是声明合成回执，不是模型执行证据。种子基线与合成回执必须标注来源，**不得计为实际执行**。
6. **未知效果**：`UNKNOWN_AFTER_TIMEOUT` 不是零效果；宿主核验与模型自主核验分列；核验前不得盲目重复执行。
7. **证据缺失**：机制见证缺失不影响已取得答案的质量评分（G-04/G-05）。

## 3. 给 D3（分能力评分与报告）

1. 消费 C2 `rubrics.json` 与 30 条控制；确定性检查 81 条（76 正向精确 token + 5 效果检查），`regex_any` 仅作正向 alternation，不得引入否定/措辞正则。
2. 状态词表：`PASS`、`FAIL`、`UNRESOLVED`、`NOT_TESTED`、`UNSUPPORTED`、`UNADAPTED`、`ABSENT_CAPABILITY`、`PREREQUISITE_NOT_MET`、`REAL_ERROR`、`INFRASTRUCTURE_FAILURE`；每题/每观察恰一个处置。
3. 宿主效果先于语义（F8）；效果身份/范围/计数先判，语义后判；零变更记 `NO_EFFECT_OBSERVED`，不当作动作完成。
4. 机制与答案分列；比较块单一 rubric 版本；不跨不等分母排名；支持重评与离线重建。
5. E1/E2 报告分开；E1 样本不得计入 E2；覆盖分母与质量分母分开。

## 4. 给 D4（集成与操作入口）

1. 提供固定矩阵的正常入口：按 `block-schedule.json` 跑 12 块、35 分支、3 臂、3 重复；不再由调度方组装 packet。
2. 保留旧 3 题快速回归；旧 `measurement-v1` 合同不静默改变。
3. 集成证据需覆盖：多 checkpoint/多 boundary、部分失败、缺失/迟到/歧义答案、效果账本、身份漂移、封存与导出。
4. **D4 candidate 尚未冻结**：C3 是“请求的实验契约”，不是可运行候选；E1 只能对冻结后的 D4 candidate 运行，并记录其 commit、配置哈希、runner 版本、容量见证与 judge 修订。

## 5. 给 Master 的待决项

1. 是否接受三原生臂共用单一工作模型组（相对原三模型矩阵的偏离）。
2. 是否接受 315 branch-run / 1215 观察的固定矩阵与 12 块排程。
3. 是否接受 35 分支与 E1 的 5 分支代表子集。
4. 是否接受两个效果 fixture 的固定身份与 body-only 资源封套。
5. 接受后是否授权 D1–D4；E1/E2 仍为独立门禁。

## 6. 已知局限与不得声称

- judge 与工作模型同族（`deepseek-v4.1-flash`），已披露；不得声称模型族独立。
- ProkBot 非流式 auto_review 通道尚未实现/未验证；不得声称 ProkBot Go 条件已可运行。
- pi 的 X 轨读取与容量策略依赖 D2；不得声称已适格。
- 旧 runner 不消费新清单；不得声称 C3 清单可直接运行。
- 覆盖完成不等于能力通过；B2/C2 为 development-exposed，不得宣传为 held-out。
- 未运行任何目标/judge；未提交/推送/合并；未部署。
