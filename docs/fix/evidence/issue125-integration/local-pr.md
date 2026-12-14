# #125 G · 本地送审与验收 / Local review and acceptance

2026-12-14 HKT · [索引 / Index](../../README.md) · [中文计划](../../fix_20261213_issue125_integration.md) · [English plan](../../fix_20261213_issue125_integration.en.md) · [计划复核 / Plan review](plan-review.md) · [九项要求 / Issue](https://github.com/ExplodeCode6324/Secretary/issues/125) · [实测 / Live evidence](f.md) · [实施复核 / Implementation review](implementation-review.md) · [归档与增量 / Archives](archive.md)

**可交付单工作域工程证据。持续使用未放行。** 当前证明了来源保护、容量拒绝、普通周期恢复、同域冷用和受控审批。原题自动研究未完成双核验，首次无关更新在一次合法重试后仍阻塞，[同链后继](f13-recovery.md)在第二个作业到期后恢复原输入。主组已完成输入最慢 390.980 秒。保留未决、语义失败和部署差异。本次不能据此保证自主完整交付、交互时限或所有积压均可恢复。

**Single-domain engineering evidence is available. Continuous use remains unapproved.** Source protection, capacity refusal, ordinary recovery, cold use across restart and controlled approval were observed. The original research task missed full verification. One input remained blocked at the planned stop. The same-lineage successor recovered it after the second job became due. The slowest completed primary input took 390.980 seconds. Autonomous delivery, response-time guarantees and recovery of every backlog remain unproven.

## 变更与版本 / Changes and builds

`ExplodeCode6324/Secretary` · `codex/issue125-integration` from `ecea5c2df5606db218452c4815b251ae09a31b8a` → `main`. 仅两组产品变化。其余为测试、证据和文档。首轮计划 R1 要求修改，R2 在 `b76f7de` 通过计划。实施 R1 在 `5e1011c` 给出 PASS_PENDING_CI。追加变更需另审。

- [A](a.md) `25d17fb` 核验普通 HOST 文本资格，按当时已发布的完整周期证据退出并能查回，v3 覆盖快照保持来源和既有权限。保留历史退出，旧版回退须用升级前整套快照。[现行合同](../../../memory-and-prompts.md#原文退出与历史找回) · [English](../../../en/memory-and-prompts.md) · [数据模型](../../../data/InputCoverageSnapshot.md) · [Schema](../../../en/data/InputCoverageSnapshot.md)。
- [工具修正](tools.md) `546f17e` 在已核准用量和相同投影前缀上估算 Main 工具结果，保留最终门禁与所有预留。已存切片按实际交付推进，放不下时保留原游标，避免递归指针。没有修改生产模型、调度或权限。
- The two product changes authenticate eligible HOST text for projection and retrieval, then align Main tool sizing with verified usage and retain saved cursors. Existing authority, final budget checks and production model choices remain intact. Restore the complete pre-upgrade snapshot with an older reader. Other changes concern tests, documentation and evidence. Implementation R1 at `5e1011c` returned PASS_PENDING_CI. Review later changes separately.

| Core | 完整提交 / Commit | 用途 / Scope |
| --- | --- | --- |
| S | `6256e38329ea2eb474a1c5d2fa7a278972928f53` | D 集成，早期 E、X、V 依赖 / D and early calibration pin |
| S2 | `a0c0bb3886e178d2ad51d3972355ec537acaa987` | 工具修正与关闭屏障，H2 固定 / Tool fix and shutdown barrier, pinned by H2 |
| S3 | `c2a970fd5bb573a8bb965f93a855d95afa2415b6` | 仅对齐切换推理，World / Alignment-only thinking change, World |
| S4 | `16adad0ef4303126d25a1a9ef9f86e7736557960` | 一次重试和写后核验，11 个主场景及单列 full / One retry and limited readback, eleven primary cases plus full control |
| S5 | `93f40c75baac5adbbe471e0669fe715f7be59eda` | 仅待审观测，T3、Settings 和另列无关更新 / Pending observation, T3, Settings and separate unrelated control |

`git rev-parse <commit>:src` 在 S2–S5 均为 `5cbb513afb10b84e15912ca1f088fc7ba3e312a3`，S 为 `e62ed727e9178cde39d6dadfb421511718fc4e00`。S5 的 `test_case/online` 为 `51576069c9e8a3194d1bdccccee4648432a46fae`。S2 后只改专题验证和文档。各场景按[实测表](workloads.csv)分层。未把早期 S、不同提问或不同版本步骤接成一条成功轨迹。

S2–S5 share the product tree above. Their validation code differs. The workload table identifies each build. No result combines steps from different versions, earlier S or strengthened prompts.

## 九项验收 / Nine acceptance criteria

| # | 本轮判断 | Evidence and limits |
| --- | --- | --- |
| 1 | **明确**。一位 Master 串行跟进公开技术资料，期间更正、提醒、长材料和接续。[计划](../../fix_20261213_issue125_integration.md)列目标与机器，[F](f.md)列真实模型与负载，[B](b.md)为受控业务时钟。 | Scope and goals documented. Separate semantic dates, controlled clock boundaries and real elapsed time. Deployment identity and model equivalence remain untested. |
| 2 | **有界验证**。B 覆盖准点、取消、漏期、条件、截止、有效期左闭右开、活动及重复恢复。F 的停机提醒一次，静默跨两轮、交互让出和重启续接；未见重叠发布。 | Fixed 120-second alignment under live load. B separately verified contention and priority. Real backoff remained in effect. Six live sweeps were unfinished. |
| 3 | **容量保护与同链恢复有证，保留时延风险**。100k 守住门禁。两次长等待后恢复。f13 在 [F 截止点](f.md)仍阻塞，后继完成上界 148 后解除。 | At the primary cutoff one claimed input, five not-yet-due cycles and one index gap remained. Recovery after downtime does not establish continuously running latency or universal recovery. |
| 4 | **权限路径有证，原题交付失败**。B 核创建、派发、适配、恢复、允许/拒绝与失联对账，复用 #146 双模式 Seatbelt 和间接诊断拒绝。F 的 strict 写入准确，C1 仅 CLAIMED。 | Default executed without manual release. Two original checks stayed partial. Only the separate full control verified both and answered the follow-up. No Task World access or bypass grant. |
| 5 | **权威路径有证，语义部分失败**。B 核 `world-admission-v1`、待审去重、定向撤回、摘要前部分完成和迟到回传。F 的纠正撤回有效，T3 原身份保持，另有矛盾副本、限定遗漏和错误口述。 | Current state resisted stale cancellation. Live answers sometimes misreported persisted facts or obligations. Keep these case failures distinct from authority and persistence. |
| 6 | **同域实证**。f05 一条链七个普通周期、两处独立退出、换进程及 Log 冷用 4/4。T4 仅保留。B 的提取失败重启只补缺段，保留来源、Settings、新事件，合并一次。 | Separate completed boundaries, merged extraction, exit evidence and later wire slices agree. Cold use stands independently. T4 resident answers receive no cold credit. |
| 7 | **可核，有限缺测**。schema `"4"`，capability `4`。B 核七端点、翻页和重启水位、静止无写。F 同水位 38 对与[角色分段](roles.csv)。 | Read-only coverage and role totals are traceable. T5 content changed. Identical-content stability is controlled evidence only. Missing K diagnostics and truncated recall remain explicit. |
| 8 | **已复用**。沿计划清单复用 #122 E2 语义与反例、#145 原条件和 #7 首错；同版校准与长材料补证另计。 | No historical score changes. First failures, negative controls, skipped conditions and new trials remain separate. |
| 9 | **本地证据已交，平台与验收另核**。journal/CAS、PG 逻辑备份和原请求关联保留。一次历史 UNKNOWN 不重发。下列 Mac、PG、线上和恢复证据有明确版本。 | No hosted CI, Linux candidate result or deployed acceptance is inferred from these checks. #126 receives the scoped decision below. |

### #145 · 专项交接 / Focused handoff

原 T4 第 6 步阻断与 T5 第 10 步拒绝留在[历史回执](../issue145-consciousness-alignment/wp6-continuation.md)。本次 T4 四批退出，严格冷用独立见 f05。T5 原定重试后接续，静默工作记忆因普通维护改变。T1 修复一次但答复加义；T2、T3U 无自然遗漏机会，T3 保留冲突，TO 部分遗漏修复 0/1。N1 [受控 5 秒](b.md) 不变、World、Settings 采用步 14/18/16，后两组各重读 3 片 59 B。实测是 current-work，未触发同一前查点。N2 实际配对核查 6、6、28、21 次，按轮保留重复字节。结构性开销交 #168/#175。

Preserve the historical T4 and T5 failures. The cold-use case and resident T4 case differ. T5 resumed after scheduled retry with changed memory. T1 corrected a value but added unsupported meaning. T2 and T3U offered no natural omission opportunity. T3 retained a contradiction. TO repaired zero of one partial omission. The controlled forward-check replay and live current-work observations cover different contention points. F reports repeated bytes by sweep.

## 测试分母与首错 / Test inventory and first failures

- [D](d.md) 的 S 候选按文件去重，独立 PG 五组 host 15、reuse 195、extras 187、new 7、prior123 11，驱动另 4，合计 **419/419**，0 跳过。冻结清单 SHA-256 `f4ad854362db9b5936674f27cba42e64e9e0c77dfe7f63d4d43b01756780f21f`，组清单 `7d0c397d622211a3fc6cc213dcd98d32cf35e8b2fa29a978b9ac405614e71abd`。D 前磁盘可用 15,836,508 KiB。三个 socket 异常均先核身份无记录，再同 ID 各重试一次，未重复生效。全局格式检查在基线同样的 10 个未改文件告警，变更的 29 个 TS 通过。类型、合同再生、文档和差异检查通过。D 模拟 18 域，2 个预定中断、16 完成，398 次请求。[C](c.md) 先前的 35 域不并入。
- S2 工具候选 [109/109](tools.md)，集成复验 53/53 有重叠。首个隔离 PG 在测试前报多线程启动错误，新集群显式 `LC_ALL=C` 通过。7 个模拟封存含 2 中断与唯一后继，5 完成、64 次请求，防重复生效。S3 定向 19/19，[S4](opportunity.md) 26/26，S5 专项 16/16、集成定向 27/27 有重叠。三版均通过类型检查。S 的 419 未在 S5 整组重跑。
- S passed 419 distinct scoped tests. Three socket errors were reconciled before same-ID retry. The repository-wide format check reproduced ten existing warnings on the base. Changed files passed. D's simulations are separate from C. On S2, a fresh cluster fixed a pre-test startup failure. Rehearsals included interrupted predecessors and unique successors. The later targeted counts overlap and do not constitute another complete S run.

## 窗口、归档及后续 / Window, archive and handoff

[benchmark 送审](https://github.com/ExplodeCode6324/secretary-benchmark/blob/0680062cf065aa0694ef313f9d6ff07f402ac8ab/docs/fix/evidence/issue125-calibration/local-pr.md) · [K 配置](https://github.com/ExplodeCode6324/secretary-benchmark/blob/0680062cf065aa0694ef313f9d6ff07f402ac8ab/docs/fix/evidence/issue125-calibration/K.json)（依赖仓库发布前在本地 `docs/fix/evidence/issue125-calibration/` 查阅 / use that repository's local files until published）。

- **K**。H2 `af8a32880e876e97a17b12c03e6224f70c68c01c` 固定 S2。4 批 6 样本、85/85、216 脚本请求。#7 dev 原 21/46，本次 45 条 HOST 加问题 46/46，重启另 1/1。10 周期，提问已退出 36 条，末次 42 条。脚本提示检索，切片 512，未测自主回答。配对 100k 的两次机会各 1 步、158/258 ms，9 周期、4/4 EXITED。default/strict 各 7/7。E 历史更正为 8 COMPLETE、3 INCOMPLETE、1 INTERRUPTED。X1–X3 的 R3 计划复核止于 U，连续 V 单列。
- **K** used the S2 pin. The hinted dev read covered a slice only. Paired pressure, restart, two opportunities and separate mode samples are reported above. Historical E counts include one interruption. U and V retain separate trajectories.
- **[#8](https://github.com/ExplodeCode6324/secretary-benchmark/issues/8)**。只在脚本配对轨迹支持 Secretary、pi、ProkBot 预算修订版 100k 交集。原版缺 55/55 上限。两版 U 第二批超窗，V 各 9 次压缩并采用，原版 V 仍缺 45/45。保留配对第二份事实未呈现。正式批自行决定系统、许可与具体问题，复核实际模型、角色上限、权限、诊断和处理机会，独立冻结题包及评分。K 安全/工具为 1,024/512，摘要首轮 2,048，未观察对齐，不能套用 D 条件。先保留并验证 S2 远端可取，再发布依赖它的候选。
- **#8** must choose and license the formal arms, check actual model and role limits, permissions, diagnostics and processing opportunities, then independently freeze questions and grading. The scripted common window requires revised ProkBot. Retain stock missing caps, U overflow, paired visibility gap and separate V results. K reserves differ from D. Verify S2 availability before dependent publication.
- **[#126](https://github.com/ExplodeCode6324/Secretary/issues/126)**。G0–G4 按所选同域验证生产支持的 provider、主机隔离、窗口及对齐设置。OpenCode 仅测试注入。自主研究须重验原题完整核验、追问、重启；严格模式分别核授权、效果和验收等级。重看长等待、连续运行时的容量重试及积压追平、冲突副本和口述准确性，再由 Master 决定用途。f13 后继已证实原输入可恢复，但未计入原主组，也未执行后续干预。若当前负载仍有持续阻塞，需最小修复和同链复测。**[#130](https://github.com/ExplodeCode6324/Secretary/issues/130)** 仅接长期增长、其他规模和矩阵。
- **#126** should verify a supported production provider, host isolation, effective window and alignment configuration in the selected domain through G0–G4. Check the original research chain, approval versus criterion status, delays and pending recovery, contradictory copies and answer accuracy before Master decides. The f13 successor recovered the blocked interaction. It did not run the remaining intervention. Verify delays in continuous service. Any sustained failure at this load requires a scoped fix and rerun. **#130** owns other scales and longitudinal work.

### G · 文档检查 / Documentation checks

`npm run docs:generate` 更新现行双语工具续读合同。纳入新增文件后 `npm run docs:check` 核 800 份 Markdown、6,355 个本地链接、156 份源文档、158 份本地化页面、1,007 条翻译。另核索引与双语计划到 G/F 的双向链接、`git diff --check`、角色与场景表主组及对照的响应数和缓存分量一致。基包和独立增量均完成 NAS 回读与隔离复算。

Generated the updated English tool-continuation contract. Documentation and localization checks passed with the counts above after staging the new files. Also checked two-way navigation, whitespace and agreement between role and workload totals for both groups. NAS readback and isolated replay completed for the base and the separate supplement.
