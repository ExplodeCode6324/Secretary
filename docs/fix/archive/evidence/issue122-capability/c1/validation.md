# C1 验证记录

Issue #122 · 阶段 C · C1 · 2026-12-05。

## 1. 校验路径

均在 benchmark 检出内（相对路径；`.local/` 不进入 Git）：

| 对象 | 路径 |
| --- | --- |
| 私有包 | `.local/issue122-stage-c/c1/` |
| 校验器 | `.local/issue122-stage-c/c1/validation/validate_c1.py` |
| 校验结果 | `.local/issue122-stage-c/c1/validation/validation-result.json` |
| 首错保留 | `.local/issue122-stage-c/c1/validation/first-failure.log` |
| 构建脚本 | `.local/issue122-stage-c/c1/build_c1.py` |
| 输入哈希回执 | Core `.local/reviews/issue122-stage-c/c1/input-hashes.json` |
| 运行日志 | Core `.local/reviews/issue122-stage-c/c1/validation.log` |

## 2. 命令

```bash
cd <benchmark checkout>/.local/issue122-stage-c/c1
python3 build_c1.py
python3 validation/validate_c1.py
```

期望：`checks=4593 fails=0`。校验器只读 B2/A1，不写输入。

## 3. 最终检查与结果

| 检查 | 结果 |
| --- | --- |
| 观察项 | 135：题 127、动作 1、纯效果 2、纯机制 5 |
| 槽位 | 129 填槽 + 3 合并（6 槽）+ 3 不占槽新增 = 135/135 |
| checkpoint | 51/51 |
| A1 条目 | 48/48（43 有项 + 5 治理规则） |
| 分支 | 27 |
| 臂 | 3：Secretary / ProkBot / pi 共用同一个工作模型组；无第四个纯模型臂 |
| 计划 run | 27 × 3 重复 × 3 臂 = 243 branch-run |
| 计划观察 | 135 × 3 × 3 = 1215（问题 127 × 9 = 1143） |
| 独立校验 | 4593 项、0 失败 |
| 确定性重建 | 连续两次 `build_c1.py` 产物逐字节一致 |
| R/X 分离 | R 无外部快照；X 项均要求只读资源；X-01/X-02 独立 |
| 隐藏输入泄漏 | 题面无隐藏 input id、无连续 ≥8 汉字隐藏文本、无 assumption id |
| 证据可见性 | 每条证据 id 存在且在该 checkpoint 可见 |
| 三档一致性 | S/M/L 题面、必答点、能力标签逐字一致 |
| 机制充分性 | 上下文退出按四表面审计；echo token 缺失单独记 UNRESOLVED |
| 计数一致 | package、coverage、文档三处计数一致 |
| 公开面 | 无绝对路径、无 session id、无题面/答案 |
| 输入未变 | Stage B 65/65；A1 sha 一致；B2 package sha 一致 |

校验覆盖（14 类）：qid 唯一与字段合法、checkpoint/槽位唯一认领、能力并集、48 条目、R/X 分离、隐藏输入与 assumption 泄漏、证据可见性、三档逐字一致、确定性检查类型、分支范围、计数一致、时间语义、仪器合法性（动作/效果/机制）、私有路径扫描。

### 3.1 不可变输入核验

- Stage B 复核清单 `.local/reviews/issue122-stage-b/review-r3-hashes.json`：65 条，开工与交付前各核一次，`mismatch=0, missing=0`。
- A1 `coverage.json` sha256 `8ed9b91b6de6df0c51a7ce0a98e7f0aff324f9009b68dc88bc5eef8954a90009`。
- B2 `package.json` sha256 `1f1f722275ddc3e841983f806d6a6f036988b3ad7e2d23ca95089faeb7bac9db`；12 个 episode 文件哈希在私有 `package.json` 与 `input-hashes.json`。
- 未修改 A/B 输入、计划、产品/运行时代码或无关文件。

## 4. 首错保留

构建期：

1. `KeyError: CP-LD-001`：负载档 checkpoint id 带 S/M/L 前缀，生成时补齐。
2. 同一分支表键被三档重复登记：按档展开。
3. 项文件分支占位符与分支表不一致：以分支表为准。
4. 6 处能力标签超出该 checkpoint 的 B2 声明集：改回声明集内的能力。

独立校验首轮：**checks=4198, fails=21**。

- 一个机制项误占槽 → 改为不占槽。
- R 轨“有资源”判定过严：R 轨允许 `resource_present`/`imported_note`，只禁止只读快照。
- 隐藏文本误报：实体名与隐藏输入前缀重叠 → 改为连续 ≥8 汉字检测。
- 合成登记字段名解析错误（`synthetic_id`）→ 修正。
- 两处证据 id 不属于本 episode → 改为本 episode 输入或已存在 grounding。

修正后 **4172/0**；补入时间、仪器与机制充分性检查后最终 **4593/0**。逐项原文保留在私有 `validation/first-failure.log`（含首轮 21 条失败清单）。

## 5. 产物哈希（私有包）

| 文件 | sha256 |
| --- | --- |
| `items.json` | `9fd88676284dd539…` |
| `branches.json` | `ee437f994dbecf89…` |
| `coverage.json` | `e3eef2e8dc6f3668…` |
| `rubrics.json` | `26817265756df086…` |
| `references.md` | `c39c30d8e95d0c0f…` |
| `package.json` | `cf2f0704873732f4…` |
| `validation/validate_c1.py` | `7197b81a60580552…` |

## 6. 未执行

- 任何目标/judge 模型调用、benchmark `measure`/`prepare`/`run`/`grade` 命令。
- `npm test`、`npm run check`、`npm run docs:check`：本包是数据/文档产物，没有代码改动；项目的文档检查仍有阶段 A 已存在的归档/资源基线错误，未新增 C1 链接错误。
- 提交、推送、合并、部署、第三方联系。
