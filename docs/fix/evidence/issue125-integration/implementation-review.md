# #125 · 实施复核 / Implementation review

[索引 / Index](../../README.md) · [本地送审 / Local package](local-pr.md) · [实测 / Live cases](f.md) · [计划复核 / Plan review](plan-review.md)

## R1 · PASS_PENDING_CI

2026-12-14 HKT · 独立本机 Claude Code / Independent Claude Code · `5e1011cd81ec96cc2a48a3a1df98e0a0abce63a2` vs `ecea5c2` · `codex/issue125-integration` → `main`。

复核范围包括 review 工作流，HOST 身份与投影、索引和历史原件、工具预算、Main/Host 与传输差异、文档生成、#125 在线驱动、#127 相关改动、投影测试清单、G/F/工具证据和索引。证据隐私检索未见泄露。未执行 Git、测试或私有数据复算。S2–S5 源树及 H2 固定关系来自送审材料，非 reviewer 独立复算。未发现代码或隔离合并阻断。必需 CI 和增量复核待办，关闭条件单列。

The reviewer inspected workflow, source authentication, projection, indexing and readback, tool sizing, Main, Host and transport changes, documentation generation, online drivers, projection test inventory and public records. The privacy scan found no exposed private data. No Git commands, tests or private evidence replay by the reviewer. Tree and pin equivalence relied on the package. No code or isolation merge blockers found. Required CI and review of subsequent changes remain separate from issue closure. See the PR for subsequent exact commits and decisions.

### 五项建议 / Five recommendations

以下 N1–N5 是实施复核编号。负载测量的 N1/N2 另见 [F](f.md)。 / Numbers below refer to review findings. The workload measurements use separate N1/N2 labels.

| # | 处置 | Disposition |
| --- | --- | --- |
| N1 | [来源核验](../../../../src/pi_secretary/src/input-origin.ts)遇到同会话消息后第一个 HOST 处理帧不匹配即保守退出。若将来允许交错，需补乱序负例。当前不放宽。区分 [索引](../../../../src/pi_secretary/src/memory-search.ts)读取 CAS 缺失时报错与资格核验失败跳过。 | Keep the conservative first-frame rule. If interleaving becomes possible, test out-of-order handling first. Missing CAS can stop indexing, whereas ineligible evidence is skipped. The comment should make this distinction explicit when revisited. |
| N2 | [Settings 来源](../../../../src/pi_secretary/src/input-projection.ts)接受出现键的格式，同时核带完整标签的消息 CAS 和处理事实。保留将来绑定具体出现记录的建议。 | The key shape alone does not grant access. Exact message and handling evidence are still required. Consider binding the individual occurrence explicitly. |
| N3 | reviewer 提醒并行兄弟工具结果可能互不可见。回查 [Main](../../../../src/pi_secretary/src/main-loop.ts) 当前指定 `toolExecution: "sequential"`，工具估算纳入先前结果，发送前仍整体验算。 | The potential parallel-results risk applies if sequential execution changes. Retain the final gate and require joint budget checks before allowing parallel tools. |
| N4 | [专题驱动](../../../../test_case/online/issue125/control.ts) 固定分支和 Pi 版本。仅可还原原冻结；#8/#126 复用前重新绑定获准检出与依赖。 | Branch and Pi guards belong to this validation run. Revalidate and refreeze any new checkout. Do not assume direct replay on main. |
| N5 | 检索策略 2→3 使旧策略的 PG 投影重建。#126 G0 记录目标域规模、重建时长、不可用窗口和追平水位。 | Measure actual rebuild time, unavailability and catch-up on the intended domain. Preserve the [rollback boundary](a.md). |

### 验收边界 / Acceptance boundaries

- **第 3 项**。接受 reviewer 关于关单前补证的意见。f13 首次达到预定一次机会仍阻塞，已按意见在[同链隔离后继](f13-recovery.md)验证第二个作业的到期机会。f13a 是独立干预对照。R1 将多次长等待归于同类超限，核对原始回执后分列。f13 两次和 f13a 末次均为 items 序列化超限，f03a 分别为无依据新增约束与摘要输出截断，f06 第 10 步和末次均为输出截断。不同原因不能合并计数。
- **Item 3.** Accept the request for evidence before closure. The isolated successor verified the next opportunity on the original lineage. The separate intervention control cannot establish recovery. Correct the review's grouping of causes. Serialized item overflow occurred in f13 and f13a. World had an invalid constraint then truncated output. T5 had two truncated outputs.
- **第 4、5 项**。保留原题两项 partial、strict 的 CLAIMED、T1 加义、T3 冲突副本、TO 限定未修复及多余建项、两次已生效笔记口述错误。原题追问和重启交 #126 按拟用条件重验，不改变 #125 原分母或权限要求。#8 负责独立正式题、对照选择和评分。T4 保留与独立冷用分别判别。S2 可取性、benchmark 复核与 CI 各自登记。
- **Items 4 and 5.** Preserve the original partial checks, claimed-only criterion, unsupported meaning, contradictory duplicate, missing qualifier, extra items and inaccurate descriptions of live notes. #126 should recheck original delivery, follow-up and restart under selected conditions. #8 owns formal questions, arm choice and grading. No denominator or authority change. Keep T4 retention separate from cold use. Pin availability, benchmark review and CI require independent evidence.

## R2 · PASS_PENDING_CI

2026-12-14 HKT · 独立本机 Claude Code / Independent Claude Code · `87bd92ab9a1fabde888493c23bb4903aea85be1f` vs R1 `5e1011c` · `codex/issue125-integration` → `main`。

R2 查阅复核流程、索引和本轮 archive、f、f13-recovery、implementation-review、local-pr 五份证据，抽查计划验收与交付条款、实测出处、Main 串行配置及[驱动恢复门禁](../../../../test_case/online/issue125/recovery.ts)。四份证据的隐私检索未命中。仅阅读跟踪文件和所给差异，未独立运行 Git、测试或复算，未访问私有材料。

R2 read the review workflow, index and five evidence files listed above. Spot checks covered plan criteria, live records, Main's sequential configuration and the driver's recovery guard. The privacy scan found no matches in four evidence files. The reviewer relied on tracked files and supplied diffs, without independently running Git, tests or replay or accessing private evidence.

- **第 3 项**。[同链后继](f13-recovery.md)满足 R1 的 f13 关单补证条件。标准驱动不接受旧保存点。独立后继使用原 S4 停机副本，沿正常产品路径在 #339 提交第二个作业，#353 解阻，#393 处理原输入，索引追平。原 f13 仍为 INCOMPLETE，主分母不变。R2 确认[基包与增量](archive.md)有独立回执，保留 c14 当时缺失备份的事实。
- **Item 3.** The successor met R1's pre-closure evidence condition. The driver rejected the outdated checkpoint. The stopped S4 copy recovered through normal product paths and processed the original input. The initial incomplete outcome and denominator stand. R2 checked both archive receipts and the c14 limitation.
- **归因修正**。R2 撤回 N3 对当前并行风险的判断。Main 严格串行，未来若改并行再核联合预算。复核者同意将 f03a 无依据约束和截断、f06 截断与 f13/f13a 的 items 字节超限分列。
- **Corrections.** R2 withdrew the current N3 concern. Main runs sequentially. Joint sizing would need review before parallelism. The reviewer accepted separate causes for the invalid constraint, output truncations and serialized item overflow.
- **第 4、5 项仍有未通过项**。原题 partial、strict 仅 CLAIMED 和上述语义失败保留。复核者判定这些样本结果不阻断 #125 工程交付。#8 接正式题与评分，#126 接拟用条件重验。未改变分母、权限或验收要求。
- **Items 4 and 5 retain failures.** The reviewer found no engineering blocker in the partial research checks, claimed-only strict criterion or recorded semantic failures. #8 owns formal questions and grading. #126 owns selected-use verification. Denominators, permissions and criteria remain unchanged.

### 后续建议 / Follow-up

| # | 处置 | Disposition |
| --- | --- | --- |
| A1 | 后继验证器仅在私有包重建。复用前将所需路径纳入受审驱动。 | Review and integrate the private verifier before reuse. |
| A2 | #126 G0–G4 核连续运行的到期解阻和重复超限。9,173.578 秒含停机。当前负载若复现持续阻塞，最小修复并同链复测。 | Check online timing and repeated overflow. The measured interval includes downtime. Fix and retest sustained blocking at this load. |
| A3 | 后继回答漏述两条有效 World 笔记，与 f13a、f14 同交 #126。 | Recheck inaccurate descriptions of live notes across all three cases. |
| A4 | 增量 8 次响应的官方汇总入账仍 UNKNOWN，归档或 #126 补对账依据，禁止重发。 | Reconcile the eight confirmed responses when posting evidence becomes available. No redispatch. |
| A5 | 沿用 R1 的 N1、N2、N4、N5 处置。 | Retain the four earlier dispositions without code changes. |

### 授权与登记 / Authorization and recording

Master 特批本次 Core PR 在复核通过后直接合并，随后备份、清理，再关闭 #125。该授权限于上述操作，未据此认定 Master 逐项接受失败或豁免第 4、5 项。清理前核实备份可恢复或可由公开提交重建，仅处理本轮已确认归属的非部署检出及隔离设施，保留敏捷实例与数据。R2 时最终必需 CI 尚未出结果。补记提交的准确 SHA、增量复核、CI 与合并结果由 PR 登记，备份清理与关闭结果由 issue 登记。#126 汇总索引。

Master authorized direct merge of this Core PR after successful review, followed by backup and cleanup before closing #125. This records no individual acceptance of failures or waiver of items 4 and 5. Verify recoverability before cleaning only identified non-deployment checkouts and isolated facilities. Preserve agile and its data. Final required CI was pending at R2. Record the follow-up commit, review, CI and merge in the PR, then backup, cleanup and closure in the issue. #126 consolidates the index.
