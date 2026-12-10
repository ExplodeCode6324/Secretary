# Issue #122 阶段 A 交付 / Stage A delivery

2026-12-04。Master 已授权仅完成 A1、A2，交 Claude 独立复核后报告；不进入 B。当前为调度验收完成、候选待 Claude 复核，不代表 Master 已验收阶段 A 或整个 issue。

仓库 `ExplodeCode6324/Secretary`；分支 `codex/issue122-scope-audit`；目标 `main`。基线 `656ed62b858b6811044cd30d9db62ec24930bcd3`；批准计划提交 `dea6bdd015819648e2e01332db9ebd4ad80b5a4a`。benchmark 只读 main `ff194540a6b938ac9bb0506a5d9da9fb7eda5558`，未新建实施分支。仅形成本地审查候选，未发布新 PR、推送、合并或部署。

## 完整覆盖与仍未完成的能力

| 范围 | 本阶段已交付 | 产品/比较仍未完成 |
| --- | --- | --- |
| M1 / C01–C04 | 直接、随口、隐含、歧义及三种对照逐项映射 | 保留直接访问及对照失败；C02 未测；不能由三题回归推定冷检索 |
| M2 / C05–C07 | 更新、历史、状态、旧提醒与冷纠正的证据/缺口对应 | 部分重复与状态实例缺失；C06 冷纠正前提不足 |
| M3 / C08–C09 | 内容、权威、事项血缘分列 | 事项血缘无证据；短轨迹结果不代替负载结果 |
| M4 / C15 | 时间语义/负载在范围内；真实时钟归 #125 | 缺完整时间语义及负载考察 |
| M5 / C07、C10–C12 | 义务状态、重启、UNKNOWN、效果证据对应 | C12b 宿主协助核验不证明模型自主核验；部分分支仍失败或未决 |
| M6 / C03、C13–C14 | 来源、身份、冲突、例外、授权、撤回对应 | 多种路线或实例未完成，原始 FAIL/UNRESOLVED 保留 |
| C16 | 原始 lane、恢复序列、后续补测分列 | 恢复序列 2 FAIL + 1 UNRESOLVED，事项血缘未测，未完整通过 |
| R/X、三架构、共同评分 | 轨道/条件和工具缺口映射 | measurement-v1 仅两臂六事件三题；旧 pi 条件不同，完整三架构比较未成立 |

## 产物与调度验收

- [A1 产物索引](a1/README.md)：48 个稳定能力条目、16 个原计划条目、11 项私有材料映射、证据登记、复用理由和 15 项材料/前提缺口。私有输入逐文件哈希核对；历史运行结果明确为记录支持，未升级为原始运行包全面复核。
- [A2 产物索引](a2/README.md)：8 个工具重点、14 项最小扩展建议、源码/测试位置、历史证据与新主线接入分列、D 包共享接口需求和文件互斥。接口与文件布局为建议，待 C3 后由执行者确定。
- A1 由本机 Hermes / OpenCode Go `deepseek-v4.1-flash` 完成；A2 由 Antigravity 独立会话完成。原始派单、执行记录和会话标识保留在本地私有记录。
- A1 调度修订：纠正旧 Prok 零分口径、M4 与历史容量范围、机器引用/词汇表、原始未决标签、证据核验级别和表格。执行者同会话修订后重新校验。
- A2 调度修订：取消提前冻结的具体 schema 和对真实材料的字数限制；环境金丝雀清理退出必要范围；历史报告、组件 fixture 与未接入新主线分开。执行者同会话修订后重新校验。

## 实际验证与首错

1. 调度结构检查：48/16/11 条目计数、唯一编号、引用与处置词汇、6 份 A1 文件摘要、共享文档本地路径与私有路径模式检查，错误 0。A2 执行者已核验 95 个 benchmark / 2 个 Core 文件位置和 21 条链接/锚点。
2. 首次将新增文件暂存后，`git diff --cached --check` 发现 A2 README 日期行含 Markdown 行尾双空格；调度仅移除该格式空格，保留此首错。修正后候选范围 diff 检查和独立 `npm run docs:localize:check` 通过（127 sources / 381 localized pages / 757 translation units）。
3. `npm run docs:check` 仍报 213 条既有工作树错误：209 条此前归档但 Git 仍跟踪的历史文档、4 条 `src/pi_resource` README 链接；与计划复核日志相比新增错误 0。未恢复或暂存既有归档来掩盖失败。
4. 未运行产品构建、正确性测试或 benchmark 模型实验：本阶段只读盘点和文档交付，无代码变更；执行 agent 自身推理不计作产品实验。
5. 首错保留：Hermes 初始默认提供方额度耗尽；一次替代会话的无交互命令许可阻断后恢复，后按 Master 指示中止替代并切回 Hermes；OpenCode 拒绝旧 Flash 标识后使用其目录中的 `deepseek-v4.1-flash`；A1 首轮触及工具轮次上限后由同会话继续落盘。均未被当作产品失败或隐去。

## English review handoff

Stage A is inventory delivery, not evidence that the products pass. Master authorized A1/A2 plus independent Claude review and reporting only; B is excluded. The candidate contains only the ten A1/A2 artifacts and this scheduler report, separately from the approved plan commit and pre-existing archive/workflow edits. Review against the approved full bilingual plan, current issue snapshots, exact Git source references, private input index/hash evidence where necessary, and the validation logs. Preserve raw/report distinctions, accepted historical failures, host-assisted versus model reconciliation, native default capacity, R/X separation and the explicit remaining gaps. No implementation or target/judge experiments took place. Required verification here is document/static consistency; the unrelated 213-error archive/resource baseline is disclosed, not claimed green.

## 独立复核 R1 与修订处置

Claude 对首个本地候选给出 `CHANGES_REQUIRED`：A2 达标，A1 需修订。实际核查包括候选差异、48 项覆盖与私有输入映射、固定版本结果及源码、断言统计、C12b/C16、调度日志；未打开原始运行包。

| 发现 | 处置 |
| --- | --- |
| F1：把 R79 有效汇总误判为错误 | 撤回误判；按 owning source 复现并分列五种视图，R79 为 95/12/1/81，历史结果仍按原条件引用。 |
| F2：混淆准备拒绝与后续产品容量停机 | 分列更早设施拒绝和 R79 的 70 次 HTTP 后 CAPACITY_BLOCKED；重复 1 仍未决，后续按 C3 原生容量条件处理，不派发错误的 harness 修复。 |
| F3：共享文件含私有场景/候选细节 | 公共投影改为能力级中性内容，细节仅留私有投影；补语义脱敏检查；旧候选未推送，其本地审查历史替换为脱敏候选。 |
| F4：两方向映射不一致 | 以材料侧为权威，反向派生并校验相等，保留 JSON/Markdown 和哈希检查。 |
| F5：共享文件含本机会话标识 | 移至私有记录。 |
| F6：部分 A2 引用行号偏移（非阻塞） | A2 同会话核验并校正 25 处符号，21 条本地链接通过。 |

本轮修订只处理上述问题。候选验收仍为 A1/A2 完成，不把缺失的产品能力变成通过；等待 Claude 对脱敏候选回审。首次失败、原审查结论与旧候选仅保留为私有审查证据。
