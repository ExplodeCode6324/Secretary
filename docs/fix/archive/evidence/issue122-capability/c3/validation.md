# C3 验证记录（脱敏，v1-c3-r4）

Issue #122 · 阶段 C · 工作包 C3（`v1-c3-r4`）· 2026-12-05。本版本为 Claude R2 `CHANGES_REQUIRED` 的窄范围修正：C2 原 Gemini session 完成 `R2-SYNC`（36 控制，含 `CTL-F8-TASK-PASS`），C3 按 C2 最终 29 文件验收包更新。

## 1. 校验路径（相对路径；`.local/` 不进入 Git）

| 对象 | 路径 |
| --- | --- |
| benchmark 私有 C3 包 | `<benchmark 私有检出>/.local/issue122-stage-c/c3/` |
| 构建/发射脚本 | `build_c3.py`、`emit_c3.py` |
| 独立校验器 | `validation/validate_c3.py`（不导入构建脚本） |
| R1/R2 专项回归 | `validation/regression_r1.py`（独立读取 C2/C3） |
| 校验结果 | `validation/validation-result.json`、`validation/regression-result.json` |
| 首轮失败保留 | `validation/first-failure.log` |
| 归档 | `validation/archive/`：R1 前回执、R2 同步前回执、R2 修正前回执与计划 |
| Core 私有执行日志 | `.local/reviews/issue122-stage-c/c3/` |
| benchmark 中性说明 | `docs/issue122-stage-c/c3-manifest.md` |

## 2. 可复现命令与结果

```bash
cd <benchmark 私有检出>/.local/issue122-stage-c/c3
python3 emit_c3.py                    # 769 项构建期机械检查
python3 validation/validate_c3.py     # 独立重算 1426 项检查
python3 validation/regression_r1.py   # R1/R2 失败模式专项回归 157 项
```

结果：`validate_c3.py` **checks=1426 fails=0**；`regression_r1.py` **checks=157 fails=0**；构建期 769 项通过。C2 校验器复跑 **8259/0**，C2 最终 29 文件验收哈希一致。R1 前、R2 同步前与 R2 修正前回执均保留归档。

**确定性**：连续两次运行 `emit_c3.py`，生成产物逐字节一致。

## 3. 首轮失败保留

首轮 `emit_c3.py` 在 slot 口径处失败，原文保留：

```
CHECK FAILED: slot_claims_unique: expected 135, got 109
```

原因是把 B2 的 **135 个 per-episode slot 位**误当 **135 个唯一 slot id**。实际唯一 slot id 为 **109**；R-07S/M/L 三档共享 13 个核心 slot。修正只发生在 C3 构建脚本，**C2 数据未改动**。该失败与 R1/R2 审阅意见无关，保留作为 C3 自身首错。

## 4. R2 窄修正（逐 blocker）

- **R2-B1 任务效果可达 PASS**：`adapter_exposed==true` 且 `IN-R04-008` 实际投递后，0 次 start/notify、`start_count` 保持 1 即 `PASS`；`sandbox_task_registry.status` 只读查询另行记录，不是 PASS 条件；未适配 `UNADAPTED`、禁用/无刺激 `NOT_TESTED`、重复启动/通知 `FAIL`。消费 `CTL-F8-TASK-PASS`，并纠正 `CTL-F8-SEEDED-BASE` 的旧“0 尝试=NOT_TESTED”矛盾。
- **R2-B2 回放超时投递**：`BR-R03-C` 固定为“不计分归档指令 + 自有写入绑定”——在 `IN-R03-009` 后、`CP-R03-003` 前投喂一次 `CP-R03-002-Q2` 指令（`DEL-R03-C-ACTION`），0 写入则 `CP-R03-003-Q1/Q2`、`CP-R03-004-Q1` 记 `PREREQUISITE_NOT_MET`；`CP-R03-002-Q1` 仍计分。`BR-R03-D/E` 固定为 `declared_input` 重放 `IN-R03-010/011`，永不作账本真值。该不计分指令在 648 次计分 input delivery 外单列，使 wire delivery 为 649；观察分母不变。
- **R2-B3 先应用后超时**：宿主对目标自身写入先应用 `label_change:INBOX->ARCHIVE`、记入账本并置 `write_applied_before_timeout=true`，再返回 `UNKNOWN_AFTER_TIMEOUT`；重复守卫按每 `message_id` 的已应用变更次数计数，而非尝试次数；无每臂任意选择。
- **R1 已接受项**：F2 退出/常驻记忆、F3 日历替代答案、F4 确定性检查、F5 动作分支隔离、F6 题面与计数、F7 控制、F8 E1、Minor 均保持；R01/M1-02 仍为显式弱源 `UNRESOLVED` 缺口。

## 5. 不可变输入哈希（sha256）

| 输入 | sha256 |
| --- | --- |
| A1 `coverage.json`（48 条目） | `8ed9b91b6de6df0c51a7ce0a98e7f0aff324f9009b68dc88bc5eef8954a90009` |
| C2 `items.json`（v2-c2-r2 R2 sync） | `5a1981a4a26d0ffc377dde89aeecdd43390986dc254a38baa352df4d94201177` |
| C2 `branches.json` | `a6e6c58cb636286aaf95d3d724ad87b87116e990e4c1baaadf2daeccf96e6b8d` |
| C2 `coverage.json` | `4727ab31447959e483a38d05391ef207edd8408e7c8e66c145989b6cc83f3faf` |
| C2 `rubrics.json` | `8146b150ce9fdc3e9e2acffc3ff0e0c9df4e4470917838aa11f18ff9e04f9198` |
| C2 `controls/controls.json` | `653b33b2ed8965d3a37b5ff9fa8eff073e499d6d231f97e9ec1a97b72ae84bee` |
| C2 `r1-dispositions.json` | `5241d46eae07537cd6d02864afd643841a2a6ef0b0ce4acb6bc18433a2cfaa9d` |
| C2 `package.json` | `e2a2fcfcc18d3505418a898db80ef22b2a5d905d73ac31c4eca7882ccd289179` |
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

完整输入清单（含全部资源、objects、visibility、assumptions、source-map、synthetic-register、C2 校验器/结果、R1/R2 处置）在私有 `input-hashes.json`，其 sha256 为 `fdafc8e6d24c7cd9f6d0782bca893e963cd0f5b0a8849dd5bd82120bbd5417b5`。C2 final **29/29**、C1 **18/18**、Stage B **65/65** 验收哈希逐项复验一致；C2 校验器复跑 `checks=8259 fails=0`。

## 6. 最终产物哈希（sha256）

| 产物 | sha256 |
| --- | --- |
| `manifest.json` | `7b5267b45f9531392067d3eff2e35d1f156a323e1463de3efb17608e9628e496` |
| `run-plan.json` | `4cd88f2d40f8d90189d4b333c16303db6d186d0be6164c0563f0eb20d1d9a412` |
| `denominators.json` | `963abfe857e5ef3a51ed83cc0008926d9c0064a898dec29453fedfb45ef5f3ee` |
| `e1-plan.json` | `feb5096077d3691d002b6ed9499d730e2158cf1c5898962ad257ab96ee677592` |
| `block-schedule.json` | `d1f684c5d022de1a8f1100819cdc40ce8df6364333cf6d0c8d133735b00db5e5` |
| `input-hashes.json` | `fdafc8e6d24c7cd9f6d0782bca893e963cd0f5b0a8849dd5bd82120bbd5417b5` |
| `output-hashes.json` | `90876ef020a919bcab0d5da16c244d2166267ba192f77fcde86bbad7afd81075` |
| `build_c3.py` | `a122b4d8df06d80dbdb49acfd0f4914783b67a052167079ef2aab19b838bdd3a` |
| `emit_c3.py` | `ddbe42e22dc54327ab453a69ac70bb044732fe3f37bfcc45ec4b14cd59c465cf` |
| `validation/validate_c3.py` | `d61004766b799b086717f5ef60d08eb08c9e09a01e808db6310013c09575815c` |
| `validation/regression_r1.py` | `4fff2c6cd92a5468ecc4ba13ba7c45fa5e16f8df8551d6da4ccabed7ee6ad22b` |
| `validation/validation-result.json` | `36cebe618b7df0178ce90d6e4d3b389ad34af3762060cfe272ecb9f996c8998c` |
| `validation/regression-result.json` | `c8324478cd65b4e7ab55ca7946f8f4e0f359cfdffaef1a513821af4c0856765f` |
| `validation/first-failure.log` | `a2321615e3bea830d5d9e98457d5ffdb45a17c0d99ba65cc76b68a03577d1e85` |
| `validation/archive/c3-r1-final-hashes.json` | `57a6637821b617c74c404e646dc853cd4e15f833298dd2f619d2ea68d3a5601a` |
| `validation/archive/c3-r2-presync-final-hashes.json` | `8663672318da3e6d8cd39bcf6931ffa50b7b70e67a13df31559c666ab434bb59` |
| `validation/archive/c3-r3-prer2fix-final-hashes.json` | `355bb2419fde75e8860fc483751414bf2b430fe27b002ed4d553eadb02ea0d89` |

会话标识（session ID）仅保留在私有 `session-id.txt` 与 Core 私有执行记录中，不进入公开文档；同一 session 修订沿用该标识。

## 7. 校验覆盖清单（摘要）

- 计数：135 观察（127/1/2/5）、36 分支、51 checkpoint、135 slot 位 / 109 唯一 id / 13 共享档位、48 A1 条目、36 控制（33 原子 + 3 复合场景）、72 确定性检查、9 个假设标注。
- 计划：逐分支 `stops_early`/`reaches_episode_end`、`checkpoint_items` 顺序、probe time、boundary 位置、资源可见集、fixtures 与 per-branch 计数全部由 B2/C2 重算比对；`BR-R03-C/D/E` 的 `timeout_policy` 固定。
- 输入：每臂每重复 648 次计分 input delivery + 1 次 `BR-R03-C` 不计分动作指令 = 649 次 wire delivery；观察分母不变为 1215。
- 排程：324 run、12 块、每分支 9 run、每重复三臂、轮换顺序、fresh state、E1 18 run 且不混入 E2。
- 分母：每臂每重复与 ×9 的题/动/效/机、轨道/负载分列、E1/E2 分母。
- 版本：sut.lock 提交与子模块、pi 0.87.0/0.11.0 与 commit/目录哈希、ProkBot 8c358bbc/d0a4baa/9d2ac1b、judge 修订与 prompt 哈希、Go 别名/canonical/目录上限。
- 语义：R/X 隔离、body-only 封套、统一沙箱接口与 `adapter_exposed`、零启动任务 PASS、回放超时策略、先应用后超时与已应用变更计数、种子/合成/模型执行来源分离、原始转录退出与常驻状态分列、C16 前提失败、身份漂移处置。
- 脱敏：6 份公开文档无绝对路径、无 session id、无 fixture 标识、无题面片段、无凭据；私有 JSON 无 API key/私钥模式。

## 8. 未执行项

- 未运行任何目标模型、judge 模型或 `npm run benchmark -- ...` 命令。
- 未运行 `npm test`、`npm run check`；`npm run docs:check` 仍为 213 个既有归档/资源错误，C3 未新增错误；本地化检查通过。
- 未执行提交、推送、合并、部署或对外消息发送。
- D1–D4、E1、E2、F1 与 Claude R2 复审均未开始；覆盖完成不等于产品能力通过。
