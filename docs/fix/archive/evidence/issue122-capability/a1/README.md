# A1 — 能力与历史证据对应（Issue #122 · 阶段 A）

2026-12-04（修订 2）。执行者：本机 Hermes。授权范围：Master 已批准的**阶段 A 中的 A1 包**；不做阶段 B、不出题、不跑模型、不改代码、不碰生产、不提交。

## 中文摘要（先看这里）

1. 原始 C01–C16 与第 3 节 M1–M6 已全部落位：**48 个能力条目**（M1 8、M2 6、M3 4、M4 4、M5 7、M6 7、C16 4、两轨 3、治理 5）+ **16 条原计划条目**（含 C05-W、C12a/b、C13 六路线、C14 两路线、C15、C16 三层）+ **11 项私有材料要求**。没有“无证据的已完成”。
2. 历史矩阵是**真实的基线失败集**，不是空白：直接访问 FAIL×3、无关对照 FAIL×3、不存在对照 FAIL×2+UNRESOLVED×1；常驻对照 PASS×3。
3. 已可复用的强项：C05-W（World 正路径 PASS×3，commit 早于首个有资格请求）、C08/C09（权威与内容存活 PASS，各记录 2 次维护周期）、C11 自主失效/失效分支、C12b 机械要素、C16 的重启与原始来源读取。
4. 关键缺口：M4 时间/负载**整族为空**（记录把 C15 标为 DEFERRED，但语义时点仍在本轮范围）；`item_lineage`（事项血缘）**全记录无一条有证据**；C02（隐含约束/随口提及）全未测；C06 冷纠正的维护周期记录为 **0**，冷状态前提未被证明；C14 撤回未产生观测。
5. **C16 未完成且含真实失败**：恢复序列重复 2、3 为已裁定的维护 FAIL；**重复 1 未决，原因是产品在历史上限条件下进入 CAPACITY_BLOCKED**（R79 补测：70 次 HTTP、50 输入、1 次维护周期，保守输入估计 85,270 > 可用 85,196，试验在最终观测前结束）。另有一次更早的补充运行在 reader 准备阶段被拒（设施原因），与上述产品停止是两件事。三次重复都已存在，可裁定率为 2/3；血缘层未测。
6. **C12b 边界**：可复用直接同域重启、旧/新进程身份、UNKNOWN、单次物理写入、最终内容一致；**不可**复用为“模型自主核验”——verify-write 由宿主实验器发出（`host_assisted: true`，源码已核实）。
7. **断言口径共有五套可区分视图**（见下节）：`V1` 首轮矩阵 88/10/14/77、`V2` 暂定字段 97/12/16/64、`V3` historical 96/12/2/79、`V4` 冻结位置有效表 93/12/1/83、`V5` R79 95/12/1/81。上一轮把 95/12/1/81 判为“不可复现的汇总错误”是**错误结论，已撤回**：它是 R79 有效历史表，可逐项复现。聚合时一律用 `effective_assertions` 并标明视图。
8. 私有材料与只读资料 pin 均已做哈希复核；公开产物已按语义（不只按路径模式）复核，未含私有场景主题、候选测例细节、个人标识或本机路径。

## 断言口径（五视图，均可复现）

| 视图 | PASS | FAIL | UNRESOLVED | NOT_TESTED | 来源 |
| --- | ---: | ---: | ---: | ---: | --- |
| `V1-first-pass-matrix` | 88 | 10 | 14 | 77 | `completion.json: original_matrix[].assertions` |
| `V2-provisional-field` | 97 | 12 | 16 | 64 | `completion.json: comparison_rows_effective[].assertions`（文档说明含 11 个未评估行的暂定值） |
| `V3-historical` | 96 | 12 | 2 | 79 | `effective_assertions`；`ISSUE122.md` 表 `Historical` |
| `V4-effective-frozen-position` | 93 | 12 | 1 | 83 | `V3` + 补充运行 4 个已登记位置；`ISSUE122.md` 表 `Effective under the frozen position rule` |
| `V5-r79` | 95 | 12 | 1 | 81 | `V4` + 补测 7 个 repeat-1 位置；`ISSUE122.md` §R79 |

口径定义与导出脚本：`secretary-benchmark@ff194540:test_case/online/benchmark/ISSUE122.md`、`scripts/export-issue122-coverage.py`。A1 按该规则用 completion / supplement / retest 三个 artifact 独立叠加复算，五表全部命中；唯一 `UNRESOLVED` 为 C04-nonexistent 重复 2。机读版见 `coverage.json` 的 `assertion_views`。

## 范围与边界

- 只读：issue 当前正文、Core 历史文档（656ed62）、benchmark 已核验 main（ff194540）、私有源材料与只读资料 pin、归档 manifest 与回执。
- 未做：任何模型调用、任何 benchmark 运行、任何代码修改、任何 git 写操作、A2 的产物。
- 工作树中既有的归档删除与工作流改动未触碰；本包只新增 `docs/fix/evidence/issue122-capability/a1/`（公开）与 `.local/reviews/issue122-capability/a1/`（私有）。

## 版本与输入

| 项 | 值 |
| --- | --- |
| Core 分支 / 基线 | `codex/issue122-scope-audit` / `656ed62b858b6811044cd30d9db62ec24930bcd3` |
| 已批准计划 | `dea6bdd015819648e2e01332db9ebd4ad80b5a4a`（`docs/fix/fix_20261204_issue122_capability_workpackages.md`） |
| 原 C01–C16 计划 | `656ed62:docs/fix/fix_20261118_issue122_memory_baseline.md` |
| benchmark 已核验 main | `ff194540a6b938ac9bb0506a5d9da9fb7eda5558` |
| measurement 实现 | `9f07b6958386315a0428c7684643de3aca2bf556` |
| 历史矩阵 | `evidence/issue122-completion.json`，sha256 `2c900be7…`，99 行 / 33 case / 93 lineage / 2,415 物理发送 |
| 定向补测 | `evidence/issue122-targeted-retest.json`，sha256 `b362fe27…`；supplement `fa9333ee…` |
| 私有源材料 | manifest 声明与实测一致（source-01 `1a63d4ac…`，source-02 `1bff2ed1…`），范围 `RECONSTRUCTED_RETENTION_A_ONLY`、`repository_retrieval_B: NOT_TESTED` |
| 只读资料 pin | `sha256(content) = a650b4df…`，修订 `1e43b5d`，截止时点 `2026-11-14T00:00+08:00` |

## 产物索引

| 文件 | 内容 | sha256 |
| --- | --- | --- |
| `coverage.md` | 48 个能力条目的覆盖与证据表 + 五套断言口径 | `d6c4086eb59d53e499f1af34f7532df619057da6b431e321e247d13c60947ccf` |
| `coverage.json` | 同一数据的机器可读版（稳定 ID、`assertion_views`、材料权威映射） | `8ed9b91b6de6df0c51a7ce0a98e7f0aff324f9009b68dc88bc5eef8954a90009` |
| `c01-c16.md` | 原计划 16 条 + §4 合同/路由要求的逐条去向 | `c6e393f061ce9e205530d0f71d8957b6cd1581a877306de949a4213e5a928b2f` |
| `evidence-register.md` | 15 个公共证据包与 11 项私有材料的版本、哈希、条件、验证级别 | `14a363eb03cd92b2d373c062df5e120f9bc12bd912a2525d872cde405d1a3a98` |
| `reuse-decisions.md` | 复用/仅参考/须重测的理由；C12b 与 C16 的复用边界；口径说明 | `1c81483d4de47b502e447c15fb44ebb909232ee0cc625e652d201c5c058d1a09` |
| `missing-inputs.md` | MID-01…MID-15 需补材料与前提；已确认可用清单 | `69c4e8e17efdc35d96c33480ce5158e9f9502bc9d7283ec42119c16f79b286b5` |
| `README.md` | 本索引（哈希随内容变动，不自我登记） | — |

私有（不提交）：`.local/reviews/issue122-capability/a1/` 下的 `private-index.md`（编号到实际材料、段落与主题的映射）、`coverage-private.json`（含私有细节与映射规则）、`exposure-log.md`（材料访问记录）、`validate.py` 与 `validation.log`（结构与隐私校验）、`src/`（证据工作副本）。

## 实际执行的验证

| 检查 | 命令/方法 | 结果 |
| --- | --- | --- |
| 基线提交存在 | `git show 656ed62:docs/fix/fix_20261118_issue122_memory_baseline.md` | 154 行，32,421 字节 |
| benchmark main 与证据存在 | `git cat-file -t ff194540`、逐文件 `git show` | 12 个证据文件取得 |
| 私有源哈希 | `shasum -a 256` × 9 份副本 | source-01/02 全部一致；manifest 三变体仅 `prepared_at` 不同 |
| 只读资料 pin | `sha256(content)` vs `pin.sha256` | 一致（`a650b4df…`） |
| 证据链一致性 | 补测声明的 `historical_baseline_sha256` / `parent_supplement_sha256` 与实测 | 一致（`2c900be7…` / `fa9333ee…`） |
| 断言五视图复算 | 由 completion + supplement + retest 按 `ISSUE122.md` 规则叠加 | 88/10/14/77、97/12/16/64、96/12/2/79、93/12/1/83、95/12/1/81 全部命中 |
| 机制字段语义 | 读 `stage-c-observations.ts`、`stage-c-recovery.ts`、`targeted-reader-workload.ts` | `original_delivered` = 源读取是否出现在请求线上；`host_assisted: true` 确认 verify-write 由宿主发出 |
| 结构校验 | 私有 `validate.py`（枚举、ID、反向映射相等、JSON↔Markdown、哈希、隐私模式） | 见 `validation.log` |
| 语义隐私复核 | 逐条阅读公开产物，检查场景主题、候选测例细节、时间边界措辞 | 通过；模式清单仅存私有 |
| JSON 可解析 | `python3 -c "json.load(...)"` | 通过 |

未执行：`npm run verify`、`npm run docs:check`、任何 benchmark 命令、任何模型请求。本包为文档/盘点产物，运行时测试不适用；文档检查留给调度在合并前统一跑（既有 213 条工作树错误与本包无关，且本包未恢复任何归档文件）。

### 证据验证级别

A1 核验的是**公共结果 artifact 与私有输入 manifest**：对 11 个公共 artifact 从固定提交读取并计算 sha256（其中 completion 的 `2c900be7…`、supplement 的 `fa9333ee…`、投影的 `7108b291…` 与记录声明值比对一致），对私有材料逐文件比对 manifest 声明的哈希（`L1P`）。

A1 **没有**打开任何一次运行的原始运行时包，也没有重放、重评或重新运行（无 `L3`）。因此逐行历史标签一律按“**该条件下由记录支持（report-supported）**”引用：它们保留原本的接受状态与条件，但不表示本会话复核过原始运行。级别逐项见 `evidence-register.md`。

## 未完成与限制

- 只到“证据能否复用”的判断，不含对新题目的设计；B1/B2 需要在此表上继续。
- `REUSED_REPORT_ONLY` 的 #121 行未升级为原始证据；需要时才按 manifest 定向恢复。
- 原计划 §3 的 C15 全部时间题、M2-05、M6-04/05/06 仍无实例，已在 `missing-inputs.md` 登记。
- legacy ProkBot 准入运行（v4–v8）全部停在 0/2、无正式记忆分数；但 **measurement-v1 的成对运行另有 Prok 六事件三问结果（3/3、必需事实 4/4，与 Secretary 同批）**，只作回归证据，不覆盖 C16 或长负载。能力级的三方同条件比较仍缺 Prok 一臂。
- C16 的重复 1 只有产品容量停止记录，没有最终观测；重跑条件是 C3 的容量条件，不是修 harness。
- 本包没有、也不应有“产品是否达标”的结论。

## 下一包消费方式

- **B1**：以 `coverage.json` 的 `private_requirements` 为**唯一权威**关系集（材料→能力/计划）；`items[].private` 与 `plan_items[].private` 由脚本反向派生，二者必须相等。先核实 MID-13（只读资料在该时点是否真的滞后）再出题；`SRC-B-6` 的 pin 可作为 X 轨 T0。
- **B2**：`items[].disposition` 为 `GAP_PREMISE` / `MUST_TEST` 的条目是需要新实例的最小集合；`M3-04` 要求自带稳定事项 ID。
- **C1/C3**：`reuse-decisions.md` 的“复用后仍需重跑的清单”即 C3 的必测槽位起点；C16 需保留“前提未达”分支，并按原生容量条件重新冻结。
- **D2**：`M5-06` 需把“模型发起核验”与“宿主辅助核验”分成两个可观察字段；`C16-02` 需保留 `original_projection_exit` 审计。
- **D3/F1**：引用断言时标明视图（`V3`/`V4`/`V5`），聚合只用 `effective_assertions`；保留 UNRESOLVED 与 NOT_TESTED 的区别，并按 rubric 版本分列。R79 的 95/12/1/81 可正当引用。

## 修订记录

| 编号 | 意见 | 处置 |
| --- | --- | --- |
| R1 | README 限制与 MID-14 的“ProkBot 无正式分数”与 measurement-v1 两臂结果冲突 | 零分限定到 legacy v4–v8；measurement-v1 的 Prok 六事件三问 3/3 保留为回归证据；共同 rubric 缺口改为“能力级/多家族/C16/负载” |
| R2 | `M4-01` 用 `DEFER_REAL_CLOCK` 把整条时间语义延后；`C16-01` 把旧 RC98304 上限带进新运行 | M4-01 改为范围内 `MUST_TEST`；C16-01 明确新条件由 C3 冻结 |
| R3 | `M2-02` 引用不存在的 `C05-W`；词汇表缺实际取值 | 改引用 `C05` + `plan_branches`；词汇表补齐并加机读校验 |
| R4 | C03 等处用有效视图的 NOT_TESTED 覆盖原始 UNRESOLVED | 改回原始标签，两标签分列 |
| R5 | 未说明证据验证级别；登记表列数不一致 | 新增 `L1/L1P/L2/L3`；登记表统一 8 列 |
| R6 | 把 R79 的 95/12/1/81 误判为不可复现的汇总错误 | 撤回该结论；记录五套口径、来源与复现方法，D3/F1 不再禁用该表 |
| R7 | 把 C16 重复 1 的产品容量停止归因为设施 | 区分两次事件：补充运行在 reader 准备阶段被拒（设施），R79 补测 70 次响应后产品 CAPACITY_BLOCKED（历史条件）；三次重复都在，重复 1 未决 |
| R8 | 公开产物含私有场景主题与候选测例细节 | 公开侧改为能力级中性措辞；细节只留私有投影，公开/私有不再等值 |
| R9 | 私有映射自相矛盾（items 与 private_requirements 不一致） | 定为材料权威单一关系集，反向映射由脚本派生并校验完全相等 |
| R10 | 公开 README 含本机会话标识 | 移除；标识只留私有记录 |

## 会话

本包为同会话修订；会话标识只保留在私有记录（`private-index.md` / `exposure-log.md`）中。
