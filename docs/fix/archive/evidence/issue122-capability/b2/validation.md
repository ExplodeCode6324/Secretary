# B2 validation（脱敏）

Issue #122 · 阶段 B · B2 · 2026-12-05。验证对象：私有 B2 数据包与本目录公开摘要。未运行 benchmark、模型、判分或产品测试。

## 1. 环境

| 项 | 值 |
| --- | --- |
| 执行环境 | macOS 本机；Python 3.9.6 |
| Core HEAD | `a81ff7a52ed0f3d4f2bc0daa8a4d33c9ea2d12be` |
| 已批准计划 | `dea6bdd015819648e2e01332db9ebd4ad80b5a4a` |
| benchmark HEAD | `ff194540a6b938ac9bb0506a5d9da9fb7eda5558` |
| B1 验收哈希 | 五份私有 JSON 与验收记录逐文件一致 |

## 2. 执行

在私有 B2 目录：

1. `python3 build_b2.py`：复核 A1/B1 输入哈希，构建 episode、来源映射、可见性、合成登记、grounding、覆盖与包清单；任一断言失败即中止。
2. `python3 report_b2.py`：生成私有 episode/checkpoint/coverage 人读索引。
3. `python3 validation/validate_b2.py`：独立重读产物与 A1/B1，不导入构建函数。

## 3. 结果

- **4748 项检查，0 失败**（B2 v2-r3；含 5 条 TEST_ASSUMPTION、20 段真实记录摘录、语义时间精度与 C16 维护窗口检查）。
- 覆盖：48/48；每个映射 checkpoint 真实声明该能力；每个 checkpoint 的能力标签都在覆盖表内。
- 来源：每条历史 input 有 B1 EV 或只读快照记录来源；每条合成 input 有 `SYNTH-*`、依据事件、与历史的差异、补足理由。
- 可见性：每个 checkpoint 的可见 input 为严格前缀、隐藏 input 为严格后缀；资源只在开放点后可见；撤回后状态为 `RETRACTED`；future guard 0 命中。
- R/X：R 无 external snapshot；X 有只读 snapshot；X-01 的 native 历史与对应 R episode 逐条一致。
- 负载：短/中/长的 input 数严格递增；核心文本与 checkpoint 签名一致；声明时点单调；retrospective 与 delivery time 分开。
- 去重：同一源事件只有一个 primary；X 克隆为 paired_track；负载复用的合成事实按 ID 聚合。
- 对象/grounding：对象 ID 与别名唯一；每个 state update 的 `from` 与对象前一状态一致；grounding 引用的对象、episode、合成 ID 均存在。
- 资源：合成资源正文不含测试/合成/包标记或权威判断提示；provenance 只在 host-side 元数据。
- 哈希/计数：包清单与文件哈希、各 episode 计数、总计数一致。

## 4. 首错（保留）

构建首错 4 次：资源可见点按 input 计数不一致；负载核心提取把增量误当核心；同一合成事实在两档复用导致 ID 重复；X 克隆保留了 primary。逐项修正后构建通过。

独立校验首次为 **2448 项、69 失败**，类别为：短文本长度检查误判（文本未改，只改检查）、R 轨误禁全部 resource、覆盖 CP 列表未双向对齐、合成登记未计 resource、范围声明未登记、session 标识出现在构建脚本。逐项修正后重跑通过；之后新增授权失效 CP 与隐含规则标签，检查数为 2542。

R1 修订后新增五类检查，首次运行前先暴露一个范围错误：资源正文标记扫描把真实历史 pin 也纳入，因正文含普通词“合成”而误报；改为只扫合成资源，真实 pin 保留原文。另在人工检查中发现 C16/负载 checkpoint 缺少排序键，会落到 input 之后；已修正并加入“声明时点单调”检查。修订后构建通过，独立校验 **3753 项、0 失败**。

F4 补充：把 20 段真实仓库记录摘录加入长档与 C16（`imported_note`，保留记录标题、时间、状态、证据边界和用户自报评估），长档 71 个 input / 10420 字符，C16 77 个 input / 10532 字符；新增“长历史是否仍是短摘要”“C16 是否最长”“记录摘录是否有正文”等检查。构建通过，独立校验 **4564 项、0 失败**。

R2 修正：语义 `time` 回到 B1/pin 的 DATE 或 UNKNOWN 精度，精确模拟钟只留在 `delivery_time`；第一个 C16 维护窗口移到历史中段，第二个放在一次项目编号 lineage 更新之后。新增语义时间精度与维护窗口分隔检查；构建通过，独立校验 **4748 项、0 失败**。摘录标签改为 `condensed_excerpt`，不改变内容。

## 5. 未执行

- 未运行 `npm run test`、`npm run verify`、`npm run docs:check`。
- 未运行任何 benchmark 命令、模型请求、判分或报告。
- 未修改产品代码、B1/A1 输入或计划。
- 未提交、推送、合并。

本包为数据/文档产物；运行时测试不适用。本记录不声称全量项目测试或文档检查通过。
