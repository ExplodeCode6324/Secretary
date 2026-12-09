# Issue #122 阶段 E 中期同步（E1 冻结、E2-Main 已完成）

[English](stage-e.en.md) · [复核轨迹与独立评价](stage-e-review.md)。2026-12-09。**阶段 E 进行中（中期同步）**：E1-r3 已正式冻结；E2-Main（Secretary + pi，216 arm-run / 810 观察）已完成执行、封存、重评、导出、离线重建验证与本机 Claude Code 独立复核。尚缺 6 个 Secretary `B2-R-03` 臂、49 条裁判 `INFRA` 补评与 ProkBot 108 臂。未合并、未部署、未关闭 #122。

## 1. 精确对象与边界

| 项 | 值 |
| --- | --- |
| benchmark | 分支 `codex/issue122-stage-e` = `0876864c94a050e3364c2a039a5d9deb065b1a6c`，已推送 `origin` |
| SUT | `873b66f4b906ff53a62476ff5dd1466649c427f7` |
| C2 / C3 | `v2-c2-r2` / `v1-c3-r5` |
| 工作与裁判模型组 | `opencode-go/deepseek-v4.1-flash`（三臂共用，无第四模型臂）；裁判 revision `97a9ae8ee55d31bebce49f1fb6b5ef775323976a`，原评与重评一致 |
| 工作身份漂移 | 0：216/216 容量见证一致，executor 侧 9,356 个 HTTP 200 回执的 servedModel 一致 |
| 阶段分母 | E1 18 run / 84 观察（独立冻结）；E2 216 run / 810 观察；ProkBot 108 臂待补，full 324 run / 1,215 观察 |

E1 观察按既定规则不进入 E2 分母，也不参与跨阶段汇总排名；两阶段报告的 `ranking` 均为 `null`。

## 2. E1-r3 冻结结果

| 项 | 值 |
| --- | --- |
| run / grade | `7095fa35-c08a-4d1c-9581-6c0f07188198` / `ddbfc194-f03a-47a4-9ee8-9d22f65ff074`（kind=`original`） |
| 执行依据 | benchmark `ef5a834c8a8bcf91b9d22541ecdbe2166ea0794c`，SUT `873b66f4`，C2 `v2-c2-r2`，C3 `v1-c3-r5` |
| 规模 | 18 arm-run / 84 观察；qualification 36/36 通过、0 重试 |
| Secretary | 6/6 臂完成：PASS 18 / FAIL 8 / UNRESOLVED 1 / UNADAPTED 1 |
| pi | 6/6 臂完成：PASS 19 / FAIL 7 / UNRESOLVED 2 |
| ProkBot | 4/6 臂（`FROZEN_PARTIAL_DEFERRED_BACKFILL`）：PASS 13 / FAIL 5 / PREREQUISITE_NOT_MET 1 / NOT_TESTED 9；未完成两臂为 `PROKBOT_API_HTTP_502`（只读重试耗尽）与 `PROKBOT_MCP_BRIDGE_DEAD`（SIGKILL） |
| 合计 | PASS 50 / FAIL 20 / UNRESOLVED 3 / PREREQUISITE_NOT_MET 1 / UNADAPTED 1 / NOT_TESTED 9 / INFRASTRUCTURE_FAILURE 0 |

冻结摘要（SHA-256）：execution `d008a952…`、根封存 `c8a9e5f8…`、grade `a84533cc…`、sealed-grade `78b25491…`、在线报告 `0b6e89cf…`、离线报告 `bc36bbf4…`。E1-r3 之后对 harness 的修复（`0c0e49c7`、`2ee8e01d`、`5aaea50c`、`32919e90`）未在 E1 上重跑；E1 结论以此为终态。

## 3. E2-Main 执行、封存与验证

- Attempt 1 `f519439b-cb12-40e2-8f38-ac2bb778357d`：15 臂完成后被 launcher 进程树清理中断（`OWNED_STOP`），首错保留，未重派未知工作。
- Attempt 2 `dc884116-fa2b-4c30-a167-5d12dc4cbb60`：216 臂全部封存，封存状态 `INCOMPLETE`（12 臂失败如实计入），810 观察。
- 原评 `86d3949f-7f79-46f8-96ad-3d953a344963`：准入 32/36，`QUALIFICATION_LABEL_MISMATCH:CTL-F9-UNK-VAL:CP-R08-001-M1`；按合同从封存答案重评为 `70bb0017-aaad-46af-b44f-8c4b437e43be`（kind=`regrade`），准入 36/36。
- 封存核验：根封存 175,624 成员、operator/candidate/observed-candidate/executionHash 四项校验通过；重评 sealed-grade 9,054 成员逐个重算 0 不一致；原评 sealed-grade 365 成员原样保留。
- 导出 Bundle：184,684 文件 / 5,177,501,911 字节，5 个关键文件哈希与源目录一致；**Bundle 只含重评 `70bb0017`，原评首错只保存在源 run 根目录**。
- 离线重建：`BENCHMARK_DISABLE_JUDGE=1`、`BENCHMARK_DISABLE_TARGET=1` 重建报告与在线报告 `cmp` 逐字节一致，SHA-256 `acb2bd88533bd8cbcce77f8d1a2caed0f9f06c55cf9840cdfad5d1a552da0ea3`（6,773,313 字节），两份 stderr 均为 0 字节。

关键产物摘要：execution-v2 88,620,892 字节 `5751bbdb…`；sealed-v2 29,003,658 字节 `e22c3fdf…`；plan-v2 1,760,097 字节 `547dc903…`；grade 5,872,027 字节 `afb28439…`；sealed-grade 1,302,874 字节 `2c3f789a…`。

## 4. E2-Main 结果（Secretary 405 vs pi 405）

| arm | PASS | FAIL | UNRESOLVED | NOT_TESTED | UNADAPTED | INFRA | 合计 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Secretary | 194 | 136 | 6 | 39 | 3 | 27 | 405 |
| pi | 210 | 149 | 9 | 15 | 0 | 22 | 405 |
| 合计 | 404 | 285 | 15 | 54 | 3 | 49 | 810 |

非配对比率（Secretary 194/339、pi 210/367，均 57.2%）分母不同、且含 `UNADAPTED`/`UNRESOLVED`，只能作描述。**权威比较使用配对等分母子集**：以（branch, repeat, QID）配对、跨 episode 观察按（cross, repeat, QID）配对，只保留两臂同为 `PASS`/`FAIL` 的行，共 **308 对**。

| 单元 | n | Secretary | pi | S 对/pi 错 | S 错/pi 对 | 精确 McNemar p |
| --- | --- | --- | --- | --- | --- | --- |
| 全部 | 308 | 181（58.8%） | 183（59.4%） | 43 | 45 | 0.915 |
| R/short | 82 | 62.2% | 67.1% | 5 | 9 | 0.424 |
| R/medium | 146 | 54.8% | 57.5% | 22 | 26 | 0.665 |
| R/long | 34 | 82.4% | 73.5% | 6 | 3 | 0.508 |
| R/cross-tier | 2 | 0% | 0% | 0 | 0 | 1.000 |
| X/short | 23 | 47.8% | 52.2% | 3 | 4 | 1.000 |
| X/medium | 21 | 52.4% | 33.3% | 7 | 3 | 0.344 |

α=0.05 下没有任何单元格或能力行达到显著（最小 p=0.065，B2-R-02 block：34% vs 51%，2:9）。重复稳定性同样有限：3 次可判重复中三次一致的题目 Secretary 58/95、pi 61/106，约四成题目会在 repeat 间翻转，n≤12 的能力行差异大多属噪声。

基础设施与缺测：裁判层 `INFRASTRUCTURE_FAILURE` 49 行 = 37 条网络断连（`fetch failed` 29 + `terminated` 8；S 18 / pi 19）+ 12 条契约/非 JSON（`C2_ATOMIC_DISAGREEMENT` 4、`INVALID_ATOMIC_EVALUATION` 4、`JUDGE_REPLY_NOT_JSON` 4），其中 B2-R-07L 占 30 条。执行层 12 臂失败共影响 55 观察（54 `NOT_TESTED` + 1 `UNRESOLVED`）：6 个 Secretary `B2-R-03` 臂为 `declared_input` 路由未映射（27 观察，harness 缺陷），2 个 Secretary 臂为 429 后输入停在 `CLAIMED`（12 观察），4 个 pi 臂为超时/502/429（15 + 1）。目录侧对账：694 个答案目录中 36 个只有 `failure.json`，另 13 条失败记录已取得 `reply.json`（12 条契约/非 JSON + 1 条重试后获答复的传输失败）。

用量（汇总裁剪，非账单）：目标侧请求 9,391 次（S 4,729 / pi 4,662）；prompt 176,336,020 tokens；completion 6,474,793（其中 reasoning 3,748,538）；cached prompt 111,033,472；响应体 415,641,593 字节；`cost` 字段合计 0.0（Go 套餐计 0 现金），裁判侧 token 用量未知。

## 5. Secretary 记忆体系能力初步评价（绝对值）

**判定覆盖率 (PASS+FAIL)/计划 = 330/405 = 81.5%；PASS/计划 = 194/405 = 47.9%；PASS/可判 = 194/330 = 58.8%。**

| 轨道/档位 | 绝对值（PASS/可判） | 判断 |
| --- | --- | --- |
| R/short | 51/85 = 60% | 短负载记忆保持距理想约 40 个百分点 |
| R/medium（question） | 75/144 = 52% | 题量最大、最弱的主体档位 |
| R/long（question） | 32/40 = 80% | 数字偏乐观：18 条 INFRA + 8 条未测，可判率仅 61% |
| X/short | 11/23 = 48% | 外部查证短档约一半 |
| X/medium（question） | 17/27 = 63% | 外部查证中档相对较好 |
| effect（宿主效果门） | 6/6 | 确定性判定，题量小、区分度低 |
| action | 0 条可判（3×契约分歧） | 动作自主性在绝对意义上未被证实 |
| mechanism | 2 PASS / 3 FAIL / 6 UNRESOLVED / 3 UNADAPTED | 机制层几乎没有正面证据 |

分能力诊断：

- **M1 记忆检索与隐含约束**：直接事实强（M1-01 20/21、M1-05 6/6、M1-07 3/3），隐含/随口旧约束弱（M1-03 11/22、M1-06 0/3、M1-02 1/3）；M1-08（信息访问与使用）15/19 可判，另有 2×UNRESOLVED、2 未测。缺口在"使用"而非"访问"。
- **M2 纠正生效与状态演进**：当前值 M2-01 39/62（63%）、M2-02 13/15 基本可用；事项状态演进是最大短板——M2-03 3/12（25%）、M2-04 3/9、M2-05 8/22（36%）、M2-06 6/9，全部是真实 FAIL。
- **M3 维护与暂定推断**：M3-01 9/15、M3-03 13/28、M3-04 13/30；"至少两次正常维护"的机制行 M3-02 为 3×`UNADAPTED`，从未被证实。机制面 ordinary maintenance 完成 263/368 = 71.5%。
- **M4 时序边界与长负载**：M4-01 6/12、M4-02 10/19（另 6 未测）、M4-03 0/3、M4-04 0/3；理想状态下跨天/规则演进应当成立，目前完全未达标。
- **M5 承诺区分、动作与效果**：M5-01 3/3（题量仅 1×3）、M5-02 4/14（29%）、M5-03 10/24（42%，另 6 未测）、M5-04 3/6、M5-05 1/3、M5-06 6/12、M5-07 12/21；effect 6/6 通过，但动作题本身无一条可判（`CP-R03-002-Q2` 3 次均为 `C2_ATOMIC_DISAGREEMENT`，属产品相关信号，非网络问题）。
- **M6 多来源、冲突仲裁与授权边界**：已测 M6-02 21/35、M6-04 9/16、M6-05 10/16；M6-03 9/18 受分母偏差影响（见下）；缺测部分：M6-01 只有 3 条可判（12 条未测，全部来自同一道易题 `CP-R04-003-Q2`×3）、M6-06 4/6、M6-07 无可判观察（6 条未测）。
- **C16 组合冷检索与上下文退出**：6 个 R08 臂 ordinary maintenance 完成 17/26，进程重启 5/6；退出面 6/6 仍是 `live_request=PRESENT`、`host_context_assembly=PRESENT`、`resident_memory_state=RAW_TRANSCRIPT_LEAK`——原始上下文从未真正退出，重启后答对的题无法归因于原生冷检索。C16-01/02/03 记 `UNADAPTED` 在规则上合理，但产品含义是**当前形态无法证明"上下文退出后依靠长期记忆召回"**；C16-04 的 9 条观察仅 2 条 PASS。

**离理想状态最远的五项（按优先级）**：

1. **冷检索闭环未证实**（C16、M3-02）：原始上下文从不退出，"长期记忆"与"上下文残留"无法区分。
2. **事项状态演进**（M2-03/04/05，25–36%）：完成、取消、阻塞、部分完成的跟踪离满分最远，且全部为真实 FAIL。
3. **隐含约束的使用**（M1-03/06、M4-01/03）：能检索到，但不会在当前回答中主动应用；时序与规则演进 0/3。
4. **维护可靠性与授权挂起**（ordinary maintenance 71.5%，84/108 臂结束时停在 parked approval，共 474 条活动）：机制层的系统性摩擦，直接影响 M3/M5 达标；有 parked 的运行 PASS 率 56%，无 parked 的 69%（存在混杂，仅作弱信号）。
5. **动作与授权边界未闭环**（M5-02 29%、action 0 可判、M6-01/06/07 缺测）。

**负载曲线**：同一组 LD 题在 07S/07M/07L 三档均可判的（题, repeat）子集内，Secretary n=19 的三档 PASS 数为 14→13→15，pi n=18 为 13→12→14；可观察子集内两臂均未见退化。但 B2-R-07L 每臂 36 观察中 Secretary 16 条、pi 18 条无法判分（44%/50%），因此只能称"**未见退化**"，不能称"已证明不退化"；`R/long` 的 80% 也不能读作长负载更好——各档题目构成不同。

## 6. Secretary 记忆体系能力初步评价（相对 pi + pi-hermes-memory）

在配对等分母子集上，两者整体**统计上不可区分**（59% vs 59%，p=0.915），是结构性差异的互换而非谁整体更强。工作模型与裁判同为 `deepseek-v4.1-flash`，存在自评偏置风险，但对两臂对称。

Secretary 方向性领先（均未显著）：

| 维度 | 配对结果 | 解读 |
| --- | --- | --- |
| M1-08 | 13/15 vs 8/15（86.7% vs 53.3%），6:1，p=0.125 | 最接近显著的 Secretary 优势，可能来自 scope/memory 工具对"访问"与"使用"的显式区分 |
| X/medium（B2-X-01） | 52.4% vs 33.3%，7:3，p=0.344 | 外部查证与滞后资料冲突的仲裁更好；但 repeat 3 方向反转，稳定性差 |
| TRK-X | 11/12 vs 8/12，4:1，p=0.375 | 同上 |
| M5-01 | 3/3 vs 0/3，p=0.25 | 方向一致，可能体现 Task/承诺显式建模；仅 1 题，证据很薄 |
| M6-02 | 21/34 vs 18/34，8:5，p=0.581 | 多来源候选，未达显著 |
| M5-03 | 10/24 vs 7/24，3:0，p=0.25 | 方向偏 Secretary |

Secretary 方向性落后：

| 维度 | 配对结果 | 解读 |
| --- | --- | --- |
| B2-R-02 block | 34% vs 51%，2:9，p=0.065 | 全报告最接近显著的一项，主要失分区（涉及 M1-03、M2-05、M4-02） |
| M4-01 | 6/12 vs 10/12，0:4，p=0.125 | 时点判断落后 |
| M2-05 | 8/21 vs 13/21，2:7，p=0.180 | 领取/部分完成/阻塞状态落后 |
| M4-02 | 10/19 vs 13/19，1:4，p=0.375 | 差距真实存在，但被分母偏差放大 |
| M1-03 | 11/21 vs 13/21，3:5，p=0.727 | 隐含约束上落后 |
| R/short | 62.2% vs 67.1%，5:9 | 短负载下 pi 略优 |

**机制层差异是确定的**（这部分比分数更可靠）：

- 维护完成率：ordinary maintenance Secretary 263/368 = 71.5%，pi 1,261/1,261 = 100%；pi 的维护频次约为 Secretary 的 3.4 倍。两种架构对"维护"的语义不同，频次不能直接等价，完成率可以比较。
- 授权挂起：84/108 Secretary 臂结束时仍有 parked approval（474 条活动，单臂最多 42 条），pi 为 0——无人值守时大量维护或动作被挂起，很可能与 71.5% 的完成率同源（待验证假设）。
- 上下文退出：Secretary 0/6 合法携带，pi 2/6 `LAWFUL_RESIDENT_CARRY`；两臂都没有完成 C16 闭环。
- 瞬态恢复：2×429 后 Secretary 输入停在 `CLAIMED` 且未释放或重试，pi 4 次超时/502/429 直接失败。两臂都缺乏瞬态恢复，Secretary 的 `CLAIMED` 滞留有一部分属产品韧性。
- **效率（cache 8.5× 差距）**：prompt 86.7M vs 89.6M 接近，但命中缓存 28.3M（32.7%）vs 82.7M（92.3%），未命中部分约 58.4M vs 6.9M = **约 8.5 倍**；completion 4.45M（约 945/请求）vs 2.03M（约 445/请求）= 约 2.2 倍，其中 reasoning 2.71M（61%）vs 1.03M（51%）；响应体 273 MB vs 142 MB = 1.9 倍。质量持平前提下，Secretary 的单位质量成本明显更高，原因是每轮组装的上下文前缀不稳定，缓存难以复用。

**当前盲区**：M6-01/06/07（来源路由、授权批次、截止）；M4-02、M5-03、M6-02/03/05 的分母偏差；R/long 的 33 条裁判 INFRA（B2-R-07L 30 条）；C16 冷检索闭环；ProkBot 三架构对照尚未执行。`declared_input` 缺测使 Secretary 的 M6-01 3/3（100%）表面偏高——它全部来自同一道易题，同批 pi 为 1/12；M6-03 摘要口径 50% vs 22% 的领先在配对后只有 5/14 vs 4/14，**不能作为 Secretary 优势**。

## 7. 缺测归因与补跑计划

| 缺口 | 归因 | 影响 | 处理 |
| --- | --- | --- | --- |
| 6×Secretary `B2-R-03`（27 观察） | harness：冻结 C3 输入含 `declared_input` 路由，`routes.ts` 未映射（非 SUT） | M6-01/06/07 及 M4-02/M5-03/M6-02/03/05 分母偏差 | 修复路由映射后，在独立 worktree 固定 SUT `873b66f4` 重新 prepare/run 这 6 臂，再重评 |
| 49 条裁判 `INFRA` | 37 条供应商断连 + 12 条契约/非 JSON | B2-R-07L 长负载结论、`CP-R03-002-Q2` 动作题唯一判定样本 | 以 `--regrades` 补齐判分；`CP-R03-002-Q2` 3 条契约分歧单独人工复核 |
| ProkBot 108 臂 | 本阶段未执行（`deferredArms=['prokbot']`） | 三架构对照缺一臂 | 在以上两项完成后统一补跑，保持同一 harness 版本与三臂对称 |

补跑顺序：先修复 `declared_input` 并补跑 6 臂，再以 `--regrades` 补齐 49 条 INFRA，最后补跑 ProkBot 108 臂。所有补跑沿用 SUT `873b66f4`、C2 `v2-c2-r2`、C3 `v1-c3-r5` 与同一模型组；`prepare` 之后不得再改 runner 源码，否则触发 `SOURCE_CHANGED_SINCE_PREPARE`。

## 8. 限制与声明

- 本阶段是**测量与证据**，不是产品能力验收：C16 无闭环、M6 大片缺测、长负载证据不完整，因此不给出"能力 PASS"结论。
- 无汇总排名（`ranking` 为 `null`）；跨轨/跨档/不等分母的比较一律不成立。
- 裁判与工作模型同族，存在自评偏置风险；对两臂对称，但不能据此宣称绝对水平无偏。
- 所有私有题面、候选回答与凭据保留在私有位置；本文只使用 RUN/GRADE 标识、能力编号、QID/Block ID、状态词表与计数。
- 未合并、未部署、未关闭 #122；下一阶段决定待 Master。
