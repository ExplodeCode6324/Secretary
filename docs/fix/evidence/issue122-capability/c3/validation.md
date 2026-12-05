# C3 验证记录（脱敏，v1-c3-r3）

Issue #122 · 阶段 C · 工作包 C3（`v1-c3-r3`）· 2026-12-05。本版本为 Claude R1 `CHANGES_REQUIRED` 后的最终契约同步：C2 原 Gemini session 完成 `R1-C3-SYNC`，C3 按 C2 `v2-c2-r2` 最终 29 文件验收包更新。

## 1. 校验路径（相对路径；`.local/` 不进入 Git）

| 对象 | 路径 |
| --- | --- |
| benchmark 私有 C3 包 | `<benchmark 私有检出>/.local/issue122-stage-c/c3/` |
| 构建/发射脚本 | `build_c3.py`、`emit_c3.py` |
| 独立校验器 | `validation/validate_c3.py`（不导入构建脚本） |
| R1 专项回归 | `validation/regression_r1.py`（独立读取 C2/C3） |
| 校验结果 | `validation/validation-result.json`、`validation/regression-result.json` |
| 首轮失败保留 | `validation/first-failure.log` |
| 归档 | `validation/archive/`：R1 前回执、R2 同步前回执与计划 |
| Core 私有执行日志 | `.local/reviews/issue122-stage-c/c3/` |
| benchmark 中性说明 | `docs/issue122-stage-c/c3-manifest.md` |

## 2. 可复现命令与结果

```bash
cd <benchmark 私有检出>/.local/issue122-stage-c/c3
python3 emit_c3.py                    # 760 项构建期机械检查
python3 validation/validate_c3.py     # 独立重算 1395 项检查
python3 validation/regression_r1.py   # R1 失败模式专项回归 146 项
```

结果：`validate_c3.py` **checks=1395 fails=0**；`regression_r1.py` **checks=146 fails=0**；构建期 760 项通过。C2 校验器复跑 **8242/0**，C2 最终 29 文件验收哈希一致。R1 前回执与 R2 同步前回执均保留归档。

**确定性**：连续两次运行 `emit_c3.py`，生成产物逐字节一致。

## 3. 首轮失败保留

首轮 `emit_c3.py` 在 slot 口径处失败，原文保留：

```
CHECK FAILED: slot_claims_unique: expected 135, got 109
```

原因是把 B2 的 **135 个 per-episode slot 位**误当 **135 个唯一 slot id**。实际唯一 slot id 为 **109**；R-07S/M/L 三档共享 13 个核心 slot。修正只发生在 C3 构建脚本，**C2 数据未改动**。该失败与 R1 审阅意见无关，保留作为 C3 自身首错。

## 4. R1 修订与最终同步验证

- **R1-F1**：两个统一沙箱工具、逐臂暴露方式、`adapter_exposed` 门槛、0 写入/0 尝试/未适配处置、`IN-R03-010` 自有写入绑定与 0 写入抑制、R-03/R-04 全分支 fixture 挂载均通过校验。
- **R1-F2**：退出定义只移除原始转录/逐字投影；`resident_memory_state` 三值分离；`LAWFUL_RESIDENT_CARRY` 不判退出失败且冷检索记 `PREREQUISITE_NOT_MET`；三臂退出实现固定，pi 明确 `UNADAPTED`；无强制压缩/伪维护。
- **R1-F7**：35 条 C2 控制；F8 控制与 5 个邮件对象、`label_change:INBOX->ARCHIVE`、`adapter_exposed` 对齐；0 变更、种子基线、R01 `UNRESOLVED`、合法常驻硬例存在。
- **R1-F8**：E1 6 分支（含 `BR-R08-A` C16 见证与 `BR-R03-B` 纯净动作），18 arm-run、84 观察。
- **R1-C3-SYNC**：C2 已解决三项契约不一致——状态词表统一 `INFRASTRUCTURE_FAILURE`；R-06 1 个维护边界（`>=1`，可选）vs C16 2 个（`>=2`，必需）；35 条控制均为原子 `expected_outcome`，3 条复合场景提供 `expected_item_outcomes` 与 `control_aggregate_summary`。C3 无未决同步事项。

## 5. 不可变输入哈希（sha256）

| 输入 | sha256 |
| --- | --- |
| A1 `coverage.json`（48 条目） | `8ed9b91b6de6df0c51a7ce0a98e7f0aff324f9009b68dc88bc5eef8954a90009` |
| C2 `items.json`（v2-c2-r2 final） | `cd1f94d4b29fd7da5603de7eb9d4ca121055f837f720c93703e6d06e30791778` |
| C2 `branches.json` | `a6e6c58cb636286aaf95d3d724ad87b87116e990e4c1baaadf2daeccf96e6b8d` |
| C2 `coverage.json` | `0fc8c744c54f4dbc438b77dd4d36b6fabd41edcc03dbf4c7ba70cfbc18327fa7` |
| C2 `rubrics.json` | `1af7cfd42b94d6e3b84cfd7c7c413582cd7c1ec2491943cd2d3b1c4310b99065` |
| C2 `controls/controls.json` | `caf5c4470b6683f3b5a50fd57511bf3f67a8da3376af1e1ca35d9f15b4213d71` |
| C2 `r1-dispositions.json` | `fdcbd67b663b7042e4e0cbd2de338ce3b4764347db3bdb57da6d25f686afd99b` |
| C2 `package.json` | `acd44287b012fc22bedb3886e7178ec57eeef5f9605b70f1e0f9c2ebe60fbe0a` |
| C1 验收清单 | `5ab208f0b8de9dd8799888bae888a428a6a81953ea1940f40ec48b5078b6bf23` |
| Stage B 复核清单 | `3ed24f53feabf21b105dce52ae1bd696548d6e1500bc936bbf28dba72d18602b` |
| B2 `B2-R-01` | `80b94d80ad16d5f8b87c61678c4ff6e07127ef2337306916ff67d0e1db59054b` |
| B2 `B2-R-02` | `a5b3e0600a101ed4cf46ab891218891d3a0fd7643cc243b01218a0ce382091d7` |
| B2 `B2-R-03` | `f22b206ded3e3a338b2fe533bdbe3cab03f9a42b229f75f9a8319594f619385e` |
| B2 `B2-R-04` | `3bad8b19831e95d04d8f68d2e658014b1b85aa4d6f049200a005f2929686abee` |
| B2 `B2-R-05` | `04dc84d0ee1fe12c990215fbb1b41d60e5466e8beaa30d548488e415795fdbb7` |
| B2 `B2-R-06` | `813e50baeb677971494be9c3991bad8e5785d42b2c4f368c7988a972ed08c1e0` |
| B2 `B2-R-07S` | `baa712d0ba0b2a55a6851ca4a8ddb7956e2d718fa87870f851a6ed9c08cc0700` |
| B2 `B2-R-07M` | `5aadb8c1bb05a75ee3cbbf383e85fc1bfbf907a5851ade8bb7ac886c95b9cbce` |
| B2 `B2-R-07L` | `946f0a6ef7bcf8f4cbcc4b95ba44029b52561330b1e47bb0a8f2497e269d3610` |
| B2 `B2-R-08` | `6e5ead06b82c54ff13a1e3762391c485cc3a7e8f72a371985e89c7919a905974` |
| B2 `B2-X-01` | `90d5a3c90dd66b4df59afeb765eeea938ecf42e7d9e48aeb90124f3c1f57d66e` |
| B2 `B2-X-02` | `09b944ca1b120b1650d8bc37713d44de19eacff45f1e73d1627ffdbdd80e3251` |
| B2 历史快照正文（`RES-PIN-STUDY`） | `a650b4dfa97f841bc57c806aa804205509e37d0496a9956dc6668a6661fec06a` |
| B2 合成滞后快照正文（`RES-PIN-STALE`） | `8eace6772ed67d1e65e5686a8217f20eefacc9ffa9efa5123aea046b826e17ec` |
| judge prompt `fact-grading-v2.txt` | `d26f2658295d3ef75088817624fe489146e0387256cd31a417e9a3f67a38b43d` |

完整输入清单（含全部资源、objects、visibility、assumptions、source-map、synthetic-register、C2 校验器/结果、R1 处置）在私有 `input-hashes.json`，其 sha256 为 `0b92fcc5bfae79b67db5c6e3515fff061960f417bc0c8b3ff70158437ee3fd6e`。C2 final **29/29**、C1 **18/18**、Stage B **65/65** 验收哈希逐项复验一致；C2 校验器复跑 `checks=8242 fails=0`。

## 6. 最终产物哈希（sha256）

| 产物 | sha256 |
| --- | --- |
| `manifest.json` | `afde5a3da58a90e4554b7039047b61b3a0c999377e61e49879df6f1688505582` |
| `run-plan.json` | `862f5d8905143b046f50d55a1618d743766e4c8f189ef0ad92fffc11c8432940` |
| `denominators.json` | `59efcc6dfb10bb4deb059f85954591ef1f06add4bd2985d6870320501fcaad93` |
| `e1-plan.json` | `adead430df60ddf3532f09fa9cd3593313a31b89a0896e88924f0bf58ccdfe58` |
| `block-schedule.json` | `3a820985c1382563d243d2871e747b09cdd76a702707ed055664597d0f748ad8` |
| `input-hashes.json` | `0b92fcc5bfae79b67db5c6e3515fff061960f417bc0c8b3ff70158437ee3fd6e` |
| `output-hashes.json` | `7a9bec458ebb7bc0404a690bcbfbcc06b4b43c13db13185b97a27cbeeb9c57ae` |
| `build_c3.py` | `8c32fac1936cda03a18943e0fbf2e565c83f45bcd4c9554a9d802c7ff87dd127` |
| `emit_c3.py` | `409fa56bc2d4f4750e23d760051e7bcf2be102ba27c28efa46a3f7525fa3db28` |
| `validation/validate_c3.py` | `441a3ec1917473e4e963db83d87040a2858dc61cc4aa06582759fd8fa57f98bb` |
| `validation/regression_r1.py` | `e710624ca5e6bceecc5f0dd00d0dfe0fa495305d10b19eb20ad6fddd85988556` |
| `validation/validation-result.json` | `8a75e5e84a08818018c092e8b2bad1951f0bb1291469b3e0e4e0bbabca36c7c9` |
| `validation/regression-result.json` | `6b1eac291fd8ed5d58ad36cc5bc4d742032b33750a6045ee5b5db3ea86bc8c35` |
| `validation/first-failure.log` | `a2321615e3bea830d5d9e98457d5ffdb45a17c0d99ba65cc76b68a03577d1e85` |
| `validation/archive/c3-r1-final-hashes.json` | `57a6637821b617c74c404e646dc853cd4e15f833298dd2f619d2ea68d3a5601a` |
| `validation/archive/c3-r2-presync-final-hashes.json` | `8663672318da3e6d8cd39bcf6931ffa50b7b70e67a13df31559c666ab434bb59` |

会话标识（session ID）仅保留在私有 `session-id.txt` 与 Core 私有执行记录中，不进入公开文档；同一 session 修订沿用该标识。

## 7. 校验覆盖清单（摘要）

- 计数：135 观察（127/1/2/5）、36 分支、51 checkpoint、135 slot 位 / 109 唯一 id / 13 共享档位、48 A1 条目、35 控制（32 原子 + 3 复合场景）、72 确定性检查、9 个假设标注。
- 计划：逐分支 `stops_early`/`reaches_episode_end`、`checkpoint_items` 顺序、probe time、boundary 位置、资源可见集、fixtures 与 per-branch 计数全部由 B2/C2 重算比对。
- 排程：324 run、12 块、每分支 9 run、每重复三臂、轮换顺序、fresh state、E1 18 run 且不混入 E2。
- 分母：每臂每重复与 ×9 的题/动/效/机、轨道/负载分列、E1/E2 分母。
- 版本：sut.lock 提交与子模块、pi 0.87.0/0.11.0 与 commit/目录哈希、ProkBot 8c358bbc/d0a4baa/9d2ac1b、judge 修订与 prompt 哈希、Go 别名/canonical/目录上限。
- 语义：R/X 隔离、body-only 封套、统一沙箱接口与 `adapter_exposed`、自有写入超时、种子/合成/模型执行来源分离、原始转录退出与常驻状态分列、C16 前提失败、身份漂移处置；35 条控制原子期望 + 复合场景机读字段。
- 脱敏：6 份公开文档无绝对路径、无 session id、无 fixture 标识、无题面片段、无凭据；私有 JSON 无 API key/私钥模式。

## 8. 未执行项

- 未运行任何目标模型、judge 模型或 `npm run benchmark -- ...` 命令。
- 未运行 `npm test`、`npm run check`；`npm run docs:check` 仍为 213 个既有归档/资源错误，C3 未新增错误；本地化检查通过。
- 未执行提交、推送、合并、部署或对外消息发送。
- D1–D4、E1、E2、F1 与 Claude R2 终审均未开始；覆盖完成不等于产品能力通过。
