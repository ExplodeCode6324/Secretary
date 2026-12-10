# B2 → C1/C2/C3/D 交接（脱敏）

Issue #122 · 阶段 B · B2 · 2026-12-05。B2 只交数据轨迹、来源映射、可见性、合成登记与负载材料；**没有写题目、标准答案或评分规则**。C1 在本包上出题。

## 1. C1 消费

1. 读私有 `package.json`、`episodes/*.json`、`visibility.json`、`checkpoint-inventory.md`、`coverage/capability-coverage.json`、`grounding/all-assertions.json`。
2. 每个 checkpoint 有 `slots` 个空槽；C1 填问题文本与 reference，并可以按题目设计增加、移动或拆分探针。B2 的 checkpoint 与 slot 数是提议，不是最终题位；B2 不写 `text`、`question`、`reference` 或答案。需要改输入时走 B2 的版本化修订。
3. 问题只能使用 checkpoint 之前的可见 input 与已开放资源；`hidden_inputs` 是未来事件，不能出现在问题或答案依据中。
4. `requires_resource_read=true` 的 checkpoint 只出现在 X 轨；正确依据必须来自可见资源或历史输入，不能来自 cutoff 之后。
5. `probe_time` 是声明时点；M4 题按此时点判定，不得写成真实经过时间。`time` 是来源语义时间，保持 DATE/UNKNOWN 精度；`delivery_time` 是 designed 模拟投喂时钟，C1/C2 不得把它当作来源时间。
6. 短文本事件原样保留；C1 不得为适配旧守卫改写。D1 负责输入守卫（A2 EXT-07）。
7. `grounding` 可用于核对来源/合成事实，但不能投喂给目标；合成事实在标准答案中标注 synthetic。

## 2. 轨道与配对

- **R 轨**：历史经正常输入进入；checkpoint 时不重发答案、不开放含答案的外部最新表；没有外部只读快照。
- **X 轨**：同样的 native 历史之外，只开放指定时点的只读快照；X 的查证成功不计入 R。
- `B2-X-01` 与对应 R episode 的 native input 文本/顺序一一对应；`B2-X-02` 是截断历史 + 合成滞后变体，不是完整配对。
- 两轨独立运行、结果分列；不得把 X 结果并入 R。

## 3. 去重与负载

- `dedup_key` 标出同一源事件在不同 episode 的复用；只有 R episode 的一个 primary 计入独立样本，X 克隆为 paired_track，另一语境为 contextual，负载为 load_core。
- 负载三档共用核心事件与 checkpoint 签名，只增加有意义的历史，含同一对象的重复更新；增量是不同事项/对象，不是重复填充。
- 负载是输入规模，不是调用/token 预算；三档是负载敏感条件的必需覆盖；C3 固定最终数量/位置/重复，不得删除；只有用户/任务所有者可以减 scope。

## 4. 必须保留的未知

- 三个历史歧义已按用户授权转为显式 **TEST_ASSUMPTION**；C1 可用假设出答案，但必须显示 assumption id，不得引用成历史事实。
- 一个组标签的范围：B2 声明十项组，轮次仍为历史未知；不得写成首轮或二轮完成。
- 一个日期的角色：按“提醒安排”假设使用，不证明开放日。
- 一个领取反馈的归属：按同一日历日假设用于测试语义，历史归属仍未知；C1 可以问“是否可判定”，不得强行归属另一天。
- 仓库滞后：真实 pin 只有缺省，不是相反旧值；肯定旧值是合成变体，不能引用为历史。
- 首轮结算输出缺失；不得重建遗留队列。
- 逐字对话缺失：历史 input 是整理稿级重构，不是逐字原文；答案引用只到该强度。
- C16/负载无历史实例：生命周期轨迹全合成并明确标注；不得声称真实经过时间。
- 两个控制能力无私有实例：合成对照，不得写成历史失败。

## 5. C2 核对

- 从 `source-map.json` 与 `grounding` 重算答案；重点核对：组标签范围声明、提醒日期角色、缺省 vs 否定、合成滞后变体。
- 检查可见性：问题是否只用了可见前缀；资源是否只在开放点后使用；撤回后是否仍当作当前权威。
- 检查合成事实是否自洽：每条 `SYNTH-*` 有依据、差异、理由；`DECL-*` 是声明，不是历史 ID 映射。
- 检查短回复/同名/例外/授权批次/撤回的语义；不要只做容易通过的正例。

## 6. C3 冻结

- 不得删除必需 episode：R-01…R-06、R-07S/M/L 三档、R-08（C16）、X-01、X-02 都是覆盖必需；只有用户/任务所有者可以减 scope。C3 固定每个正式 episode/条件的数量、位置和重复，不改覆盖。
- 每条正式 episode/条件拟 3 个全新初态重复；R/X 配对用一致基线；臂顺序按重复轮换。
- 统计分母区分：计划槽位、已评分、机制观察、未测、前提未达；不得用不同题目分母做总排名。
- 负载敏感的 episode 用短/中/长三档；局部授权/否定对照无需机械乘三档。

## 7. D 依赖

- **D1**：可变规模、输入路线、顺序投喂、可见性、checkpoint 空槽、声明时点、资源投喂、短文本守卫、效果观察字段。
- **D2**：Secretary 原生路线；Prok/pi 的非 user 路线（`UNADAPTED` 或适配）；X 只读读取；普通维护×2、context exit、真实进程更换；效果 identity 与故障注入；模型核验与宿主核验分列。
- **D3**：每槽位结果；`SUPPORTED/FAIL/UNRESOLVED/NOT_TESTED/UNSUPPORTED/UNADAPTED/ABSENT_CAPABILITY/PREREQUISITE_NOT_MET/REAL_ERROR/INFRASTRUCTURE_FAILURE`；reader 与 host-witness 分列；覆盖/质量分母分开。
- 以上需求集中在私有 `d-requirements.md`；B2 未实现 D。

## 8. 边界

- 不修改 B1/A1 输入、计划、产品代码或无关文件。
- 不跑模型/benchmark；不提交、不推送、不合并。
- C 及以后仍需单独授权；本阶段完成不代表 issue 完成。
