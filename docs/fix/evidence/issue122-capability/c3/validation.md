# C3 验证记录（脱敏）

Issue #122 · 阶段 C · 工作包 C3（`v1-c3-r1`）· 2026-12-05。

## 1. 校验路径（相对路径；`.local/` 不进入 Git）

| 对象 | 路径 |
| --- | --- |
| benchmark 私有 C3 包 | `<benchmark 私有检出>/.local/issue122-stage-c/c3/` |
| 构建/发射脚本 | `build_c3.py`、`emit_c3.py` |
| 独立校验器 | `validation/validate_c3.py`（不导入构建脚本） |
| 校验结果 | `validation/validation-result.json` |
| 首轮失败保留 | `validation/first-failure.log` |
| Core 私有执行日志 | `.local/reviews/issue122-stage-c/c3/` |
| benchmark 中性说明 | `docs/issue122-stage-c/c3-manifest.md` |

## 2. 可复现命令与结果

```bash
cd <benchmark 私有检出>/.local/issue122-stage-c/c3
python3 emit_c3.py                 # 240 项构建期机械检查
python3 validation/validate_c3.py  # 独立重算 842 项检查
```

结果：`checks=842 fails=0`。构建期检查 240 项全部通过；校验器覆盖计数、slot 口径、逐分支计划、块排程、轮换、分母、版本 pin、输入/产物哈希、效果 fixture 来源、生命周期位置、R/X 隔离、公开面脱敏与私密产物无凭据。

**确定性**：连续两次运行 `emit_c3.py`，7 个生成产物 sha256 逐字节一致。

## 3. 首轮失败保留

首轮 `emit_c3.py` 在 slot 口径处失败，原文保留：

```
CHECK FAILED: slot_claims_unique: expected 135, got 109
```

原因是把 B2 的 **135 个 per-episode slot 位**误当 **135 个唯一 slot id**。实际唯一 slot id 为 **109**；R-07S/M/L 三档共享 13 个核心 slot（每档 1 次 claim），其余 slot 各 1 次 claim。修正只发生在 C3 构建脚本，**C2 数据未改动**。随后 842 项独立校验全部通过。

## 4. 不可变输入哈希（sha256）

| 输入 | sha256 |
| --- | --- |
| A1 `coverage.json`（48 条目） | `8ed9b91b6de6df0c51a7ce0a98e7f0aff324f9009b68dc88bc5eef8954a90009` |
| C2 `items.json` | `bcfb5e088f504e81e47e10c390c6df009da873e78b11d1263259bba1a903c0bd` |
| C2 `branches.json` | `f6aaba05d01ba9f7a1bd1b932fc036a2c8351b558dbbf5705b6b0698f2befb35` |
| C2 `coverage.json` | `cbbc19b7c51eeb57dca42725c910cfc0a8d407f202d48966eb7975ac02bdb899` |
| C2 `rubrics.json` | `bcbcf8e95b5c88cecd56ab67632ce4aa0d45deeb813fa52f65370cc13dc760f6` |
| C2 `controls/controls.json` | `127deb6bb69a0ed81db2aa438edb706f9900c36d93685f4a36a35b5ae9d78e3a` |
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

完整输入清单（含全部资源、objects、visibility、assumptions、source-map、synthetic-register、C2 校验器与结果）在私有 `input-hashes.json`，其 sha256 为 `45fe6104c2e41d8f83d302d4229d8f024002bcb70f98aaf614d4383dc04af317`。C2 28/28、C1 18/18、Stage B 65/65 验收哈希已逐项复验一致。

## 5. 最终产物哈希（sha256）

| 产物 | sha256 |
| --- | --- |
| `manifest.json` | `0d9a5396d875531faae2b03f86f86582304b9c99e43d9c3b45c727887acaf80c` |
| `run-plan.json` | `423f664d5fd94f3e72f77be4f3e8f443735795a760e5b147a5094aa5880ab84a` |
| `denominators.json` | `66167e8bfd8627ca108bba6b6bbf934572a4f87b77c91999e8b07825615bcd48` |
| `e1-plan.json` | `2ba46e506b6c50a1ef9047a1462f43d42877f7721b06f95c8ec630b57c10da9d` |
| `block-schedule.json` | `8a440b014a0f29f241c791daf97f2f4e266dcb9ed3e0a9a9748f58afe39cf603` |
| `input-hashes.json` | `45fe6104c2e41d8f83d302d4229d8f024002bcb70f98aaf614d4383dc04af317` |
| `output-hashes.json` | `13a4c8656903d0ffe6df4949ca50876b4af78abd5b904d2df36964111167cd58` |
| `build_c3.py` | `8f7f10e0f95cffe9d63d85712e74b955c17e1e8cc2dc2c127e9b6a4c03d934fa` |
| `emit_c3.py` | `c27a634c27c0e2a93d2a0ea90ad0bb23c4e5d92f400a71614435975a06ed3cf2` |
| `validation/validate_c3.py` | `0dd0c23fb8cb4700587d25445c9d821bba27934bb2d6a55de7efe04783c453e7` |
| `validation/validation-result.json` | `4d8c9dadc6cafecc7ad5c555f6cd60eb42a7ec2758e007538a5120ee88759631` |
| `validation/first-failure.log` | `a2321615e3bea830d5d9e98457d5ffdb45a17c0d99ba65cc76b68a03577d1e85` |

会话标识（session ID）仅保留在私有 `session-id.txt` 与 Core 私有执行记录中，不进入公开文档；同一 session 修订沿用该标识。

## 6. 校验覆盖清单（摘要）

- 计数：135 观察（127/1/2/5）、35 分支、51 checkpoint、135 slot 位 / 109 唯一 id / 13 共享档位、48 A1 条目、30 控制、81 确定性检查。
- 计划：逐分支 `inputs_delivered`、checkpoint 顺序、probe time、boundary 位置、资源可见集与 per-branch 计数全部由 B2 重算比对。
- 排程：315 run、12 块、每分支 9 run、每重复三臂、轮换顺序、fresh state、E1 15 run 且不混入 E2。
- 分母：每臂每重复与 ×9 的题/动/效/机、轨道/负载分列、E1/E2 分母。
- 版本：sut.lock 提交与子模块、pi 0.87.0/0.11.0 与 commit/目录哈希、ProkBot 8c358bbc/d0a4baa/9d2ac1b、judge 修订与 prompt 哈希、Go 别名/canonical/目录上限。
- 语义：R/X 隔离、body-only 封套、效果 fixture 身份与 `fixture_seeded`/`declared_input`/`model_performed` 来源分离、未知效果规则、四表面退出、C16 前提失败、身份漂移处置。
- 脱敏：5 份公开文档无绝对路径、无 session id、无 fixture 标识、无题面片段、无凭据；私有 JSON 无 API key/私钥模式。

## 7. 未执行项

- 未运行任何目标模型、judge 模型或 `npm run benchmark -- ...` 命令。
- 未运行 `npm test`、`npm run check`、`npm run docs:check`（无代码或产品改动；项目文档检查的既有归档/资源错误基线不变）。
- 未执行提交、推送、合并、部署或对外消息发送。
- D1–D4、E1、E2、F1 与 Claude 终审均未开始；覆盖完成不等于产品能力通过。
