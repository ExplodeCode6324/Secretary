# C2 验证记录（脱敏）

Issue #122 · 阶段 C · 工作包 C2（`v2-c2-r2`）· 2026-12-05。

## 1. 校验路径（相对路径；`.local/` 不进入 Git）

| 对象 | 路径 |
| --- | --- |
| benchmark 私有 C2 包 | `.local/issue122-stage-c/c2/` |
| 构建脚本 | `.local/issue122-stage-c/c2/build_c2.py` |
| 独立校验器 | `.local/issue122-stage-c/c2/validation/validate_c2.py` |
| 校验结果 JSON | `.local/issue122-stage-c/c2/validation/validation-result.json` |
| 首轮记录保留（未覆写） | `.local/issue122-stage-c/c2/validation/first-failure.log` |
| Core 私有 R1 前快照 | `.local/reviews/issue122-stage-c/pre-review-r1-c2-c3.tar.gz` |
| Core 私有输入哈希回执 | `.local/reviews/issue122-stage-c/c2/input-hashes.json` |
| Core 私有输出哈希清单 | `.local/reviews/issue122-stage-c/c2/c2-output-hashes.json` |
| Core 私有运行日志 | `.local/reviews/issue122-stage-c/c2/validation.log` |

## 2. 可复现校验命令

```bash
cd <benchmark checkout>/.local/issue122-stage-c/c2
python3 build_c2.py
python3 validation/validate_c2.py
```

校验器对 A1、B1、B2 与 C1 均为只读，同时扫描 Core `docs/fix/evidence/issue122-capability/c2/` 与 benchmark `docs/issue122-stage-c/c2-verification.md` 公开面脱敏约束。

## 3. 检查项与结果（`v2-c2-r2`）

| 检查类别 | 结果 |
| --- | --- |
| 不可变输入核验 | Stage B 清单 65/65 一致；C1 验收清单 18/18 一致；A1 `coverage.json` sha256 一致 |
| 观察项与槽位 | 135 观察项（题 127、动 1、效 2、机 5）；51/51 checkpoint；135/135 B2 slot |
| A1 条目覆盖 | 48/48 完整映射（无静默降级）；假设标注项精确为 9 |
| 严格证据可见性 | 100% 通过（禁止绕过与跨 episode 引用 `GA-*`） |
| 跨轨迹污染回归守卫 | 0 残留（R-06、R-07S/M/L、X-02 元信息、R-08 虚构重复、R-03 越界及宿主字段名） |
| 三档逐字一致性 | S/M/L 12 个核心项的题面、必答点、能力标签、确定性检查与不确定度逐字一致 |
| R1-F4 Guard A（替代一致性） | 全部列出的合法替代答案 100% 通过本项非效果确定性检查（`ALT_FAIL=0`） |
| R1-F4 Guard B（防题面自通过） | 全部 72 条确定性检查均不可由题面直接满足（`PROMPT_SELF_PASS=0`） |
| R1-F4 Guard C（弱源保护） | `CP-R01-004-Q1` 确定性词面检查数为 0，保护无字面 token 守约与 `M1-02 UNRESOLVED` |
| R1-F5 Guard E（36 分支与无预热隔离） | 36/36 分支精确划分全部 133 checkpoint 项；`BR-R03-B` 仅含 2 动作/效果项（0 概念探针）；`BR-R03-C` 仅含 4 概念探针；`stops_early`/`reaches_episode_end` 全部一致且移除 `terminal`；`sandbox_fixtures` 全挂齐 |
| R1-F1/F7 Guard D 与契约守卫 F1–F3 | 35/35 覆盖 F1–F10（含 5 条 R1 硬边界对照）；对齐 C3 沙箱契约、0 旧占位符、0 泄漏入 `items.json`；**守卫 F1**：`rubrics.json` / `coverage.json` G-03 / 公开文档三处严格对齐权威 10 类状态词表（末项 `INFRASTRUCTURE_FAILURE`）；**守卫 F2**：`B2-R-06` 单维护边界（`≥1`、`required_for_item=false`）与 `B2-R-08` C16（`≥2`、`required_for_item=true`）严格区分；**守卫 F3**：全部 35 条控制 `expected_outcome` 均为原子状态，复合场景（含 `CTL-F8-ZERO-MUT`、`CTL-F9-RES-CARRY`、`CTL-F9-UNK-VAL`）均以机读 `expected_item_outcomes` 与 `control_verdict_kind` 显式区分运行态状态 |
| 135 项追溯与 R1 处置 | 135/135 完整原→新追溯；`r1-dispositions.json` 覆盖 Findings 1–8、Minor 及 pre-R2 契约对齐项 `R1-C3-SYNC` |
| 隐藏输入与假设泄漏 | 题面 0 隐藏输入 ID、0 连续 ≥8 汉字隐藏文本、0 assumption ID |
| R/X 分离 | R 轨无外部只读快照；X 轨显式要求只读资源读取 |
| 确定性重建 | 连续两次运行 `build_c2.py`，全部 11 个生成产物 sha256 逐字节一致 |
| 公开面脱敏扫描 | Core `c2/*.md` 与 benchmark `c2-verification.md` 0 绝对路径、0 session ID、0 私有实体/fixture ID/答案泄漏 |

## 4. 版本演进与首轮记录保留

- **首轮 `v2-c2-r1` 保留记录**：首轮校验原始日志保留于私有 `validation/first-failure.log`（`checks=7536, fails=0`）；`v2-c2-r1` 终版校验为 `checks=7576, fails=0`，对应完整包快照已保存在 Core 私有 `pre-review-r1-c2-c3.tar.gz`。
- **R1 审查后 `v2-c2-r2` 校验**：升级校验器加入 R1 Guards A–E 后初版为 `checks=7985, fails=0`；随后完成 pre-R2 C2–C3 契约一致性修复（新增契约守卫 F1–F3）并两次确定性重建，最终校验结果为 **`checks=8242, fails=0`**（历次完整日志留存于 Core 私有 `validation.log`）。

## 5. C2 核心产物哈希（benchmark 私有包 `v2-c2-r2`）

| 文件 | sha256（前缀） |
| --- | --- |
| `items.json` | `cd1f94d4b29fd7da…` |
| `branches.json` | `a6e6c58cb636286a…` |
| `coverage.json` | `0fc8c744c54f4dbc…` |
| `rubrics.json` | `1af7cfd42b94d6e3…` |
| `item-dispositions.json` | `30c0f7161618f5bf…` |
| `r1-dispositions.json` | `fdcbd67b663b7042…` |
| `controls/controls.json` | `caf5c4470b6683f3…` |
| `references.md` | `d722ce082ff8d4b8…` |
| `item-trace.md` | `b69fc944e52f54ff…` |
| `findings.md` | `06000d3fdd5c3d32…` |
| `controls/controls.md` | `9db84fd0ceb29b4d…` |

完整 SHA-256 清单（含校验器、构建脚本与公开文档）见 Core 私有 `.local/reviews/issue122-stage-c/c2/c2-output-hashes.json`。

## 6. 未执行项

- 未运行任何目标模型、judge 模型或 `npm run benchmark -- ...` 命令。
- 未直接修改 C3 清单；C3 将在原 Hermes 会话中消费本修订包。
- 未运行 `npm test`、`npm run check`、`npm run docs:check`（无代码或产品改动）。
- 未执行提交、推送、合并、部署或对外消息发送。
