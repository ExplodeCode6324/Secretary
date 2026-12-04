# C2 验证记录（脱敏）

Issue #122 · 阶段 C · 工作包 C2（`v2-c2-r1`）· 2026-12-05。

## 1. 校验路径（相对路径；`.local/` 不进入 Git）

| 对象 | 路径 |
| --- | --- |
| benchmark 私有 C2 包 | `.local/issue122-stage-c/c2/` |
| 构建脚本 | `.local/issue122-stage-c/c2/build_c2.py` |
| 独立校验器 | `.local/issue122-stage-c/c2/validation/validate_c2.py` |
| 校验结果 JSON | `.local/issue122-stage-c/c2/validation/validation-result.json` |
| 首轮记录保留 | `.local/issue122-stage-c/c2/validation/first-failure.log` |
| Core 私有输入哈希回执 | `.local/reviews/issue122-stage-c/c2/input-hashes.json` |
| Core 私有输出哈希清单 | `.local/reviews/issue122-stage-c/c2/c2-output-hashes.json` |
| Core 私有运行日志 | `.local/reviews/issue122-stage-c/c2/validation.log` |

## 2. 可复现校验命令

```bash
cd <benchmark checkout>/.local/issue122-stage-c/c2
python3 build_c2.py
python3 validation/validate_c2.py
```

校验器对 A1、B1、B2 与 C1 均为只读，同时扫描 Core `docs/fix/evidence/issue122-capability/c2/` 公开面脱敏约束。

## 3. 检查项与结果

| 检查类别 | 结果 |
| --- | --- |
| 不可变输入核验 | Stage B 清单 65/65 一致；C1 验收清单 18/18 一致；A1 `coverage.json` sha256 一致 |
| 观察项与槽位 | 135 观察项（题 127、动 1、效 2、机 5）；51/51 checkpoint；135/135 B2 slot |
| A1 条目覆盖 | 48/48 完整映射（无静默降级） |
| 严格证据可见性 | 100% 通过（移除 C1 校验器中对 `IN-X01`/`IN-X02` 的绕过，且禁止跨 episode 引用 `GA-*`） |
| 跨轨迹污染回归守卫 | 0 残留（覆盖 R-06、R-07S/M/L、X-02 元信息、R-08 虚构重复、R-03 未出现学习任务及宿主字段名） |
| 三档逐字一致性 | S/M/L 12 个核心项的题面、必答点、能力标签、确定性检查与不确定度逐字一致 |
| 确定性检查去耦合 | 81/81 严格为精确正 token/日期/时刻/数量或宿主效果检查；0 条语义否定正则 |
| 分支与终止标记 | 35/35 分支覆盖全部 51 checkpoint，每条 `terminal` 标记与最终 checkpoint 严格一致 |
| 135 项原→新追溯 | 135/135 具备处置、依据核验状态、保留要素与理由；128/128 题/动项完成实质去特征化改写 |
| 评分控制样例 | 30/30 覆盖 F1–F10，隔离于 `controls/controls.json` 且不泄漏入 `items.json`；全部文本控制样例通过确定性检查器实测 |
| 隐藏输入与假设泄漏 | 题面 0 隐藏输入 ID、0 连续 ≥8 汉字隐藏文本、0 assumption ID |
| R/X 分离 | R 轨无外部只读快照；X 轨显式要求只读资源读取 |
| 确定性重建 | 连续两次运行 `build_c2.py`，全部 10 个生成产物 sha256 逐字节一致 |
| 公开面脱敏扫描 | Core `c2/*.md` 0 绝对路径、0 session ID、0 私有实体或答案泄漏 |

## 4. 首轮记录与修订保留

- 本轮 C2 首次构建即通过 schema 组装；首轮独立校验运行结果保留在私有 `validation/first-failure.log`（`checks=7536, fails=0`）。
- 随后按去特征化量化检测结果（进一步压低残余 `吗？` 尾句与 >0.70 相似度题面）完成了第二轮题面微调与计数字段细化，最终全量校验含 Core 公开面脱敏扫描后为 **`checks=7576, fails=0`**（完整日志记录于 Core 私有 `validation.log`）。

## 5. C2 核心产物哈希（benchmark 私有包 `v2-c2-r1`）

| 文件 | sha256（前缀） |
| --- | --- |
| `items.json` | `bcfb5e088f504e81…` |
| `branches.json` | `f6aaba05d01ba9f7…` |
| `coverage.json` | `cbbc19b7c51eeb57…` |
| `rubrics.json` | `bcbcf8e95b5c88ce…` |
| `item-dispositions.json` | `8efb69f53dc03bae…` |
| `controls/controls.json` | `127deb6bb69a0ed8…` |
| `references.md` | `55a658ebf11b7ed4…` |
| `item-trace.md` | `e06464deedcd8398…` |
| `findings.md` | `90cd0a2a24c3e007…` |
| `controls/controls.md` | `bd240cd5fa02b939…` |

完整 SHA-256 清单（含校验器、构建脚本与公开文档）见 Core 私有 `.local/reviews/issue122-stage-c/c2/c2-output-hashes.json`。

## 6. 未执行项

- 未运行任何目标模型、judge 模型或 `npm run benchmark -- ...` 命令。
- 未运行 `npm test`、`npm run check`、`npm run docs:check`（无代码或产品改动；项目文档检查基线仍保留阶段 A 已记录的既有归档/资源错误）。
- 未执行提交、推送、合并、部署或对外消息发送。
