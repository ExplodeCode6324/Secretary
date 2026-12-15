# Benchmark #8 × Core #125 · P15 局部验收 / Focused Core checks

2026-12-16 HKT · `codex/benchmark8-p15-edits` → `main` · 基线 / Base `8180b373f6b97aa16352b26e55290ccdda711b61` · **最终提交独立复核待补 / Final commit review pending**

[中文计划](../../fix_20261216_issue8_edits.md) · [English plan](../../fix_20261216_issue8_edits.en.md) · [P14](p14-core.md) · [普通摘要](../../../memory-and-prompts.md) · [Ordinary summaries](../../../en/memory-and-prompts.md)

## W14 证据与边界 / W14 evidence and limits

保留 W01–14 原件与原判。以下依据已停域的脱敏核验与调度方补证。S 清单 1193/1193 核对通过。P 的 34 条采集事件与 S 的 34 个动作分开计数。

Preserve all W01–14 originals and verdicts. This account uses de-identified checks from stopped runs and the coordinator’s supplemental evidence. All 1193 S manifest members verified. P’s 34 capture events are separate from S’s 34 actions.

| 核对项 / Check | 观察与限制 / Observation and limits |
| --- | --- |
| S | 34/34 个动作完成，54 笔请求闭合。两切的完整周期覆盖分别为 **0/12、0/12**。Tx535 超窗补裁把估值 279459 降至 53731。Tx697 两个目标均见 140/140 字符。补裁与后续全文均不能证明自然退出。 / All 34 S actions completed and 54 requests closed. Completed cycles covered **0/12 at each cutoff**. Overflow trimming at Tx535 lowered the estimate from 279459 to 53731. Tx697 showed all 140/140 characters of each target. Neither trimming nor subsequent full text establishes natural exit. |
| 摘要首片 / First segment | 请求 9 产生 3 个候选事项，2 个新项引证逐字绑定。按 18 个来源重建的 3 个 ID 与后两次请求全部一致。首片承接，周期未提交。 / Request 9 produced three provisional items and two correctly bound citations. All three IDs reconstructed from 18 sources matched the next two requests. The first segment carried forward without a cycle commit. |
| 第 2/5 片 / Segment 2 of 5 | 请求 10 与 44 分别为 2844/4096、2339/3276 字节，均返回三个正确的旧项 ID。Tx147 撤回缺引文，新增为裸字符串。Tx617 重试补齐撤回引证，新增仍是字符串。虽与原文和事项约束相符，仍缺目标和引证对象，保留 `SUMMARY_INVALID_ITEM_ID` 与 `SUMMARY_INVALID_CONSTRAINT_ADDITION`。 / Requests 10 and 44 used 2844/4096 and 2339/3276 bytes and returned all three existing IDs. Tx147 lacked a retraction quote and used a bare string for the addition. At Tx617 the retry corrected the retraction but repeated the string. Matching the source and item text supplied neither a target nor a citation object. Both errors stand. |
| 任务 / Task | Tx414 为 `SUCCEEDED`。两项均为 `NOT_VERIFIED/PARTIAL_COVERAGE`。独立核对文件的排序与集合通过。Tx297 在执行创建前已答，Tx440 在反馈后重复。两条均持久化，UI 显示未核。 / Tx414 recorded `SUCCEEDED`. Both checks remained `NOT_VERIFIED/PARTIAL_COVERAGE`. Independent comparison confirmed the file’s order and membership. Main answered before execution creation at Tx297 and repeated the reply after feedback at Tx440. Both persisted. UI display was unverified. |
| 包装器 / Wrapper | 四次辅助命令均未启动，`FAILED/NOT_APPLIED`。两次退出码 82 与进程身份读取异常相符，另两次为 1。具体原因未明，未改环境与权限。 / None of the four auxiliary commands started. All remain `FAILED/NOT_APPLIED`. Two wrapper exits with 82 were consistent with process identity lookup errors. Two exited with 1. Causes remain unproven. No environment or permission changes. |
| P | 完成 1/34。第 2 笔自动审批在目标侧响应流提前关闭后仍为 `UNKNOWN`。上游是否收到、生成或计费均不明。保留 `INCOMPLETE` 和六项隔离阻断，未据此调整时限或重发。 / P completed 1/34. Request 2, an automatic review, remains `UNKNOWN` after early closure of the target-facing response stream. Upstream receipt, generation and billing are unknown. Preserve `INCOMPLETE` and all six isolation blockers. No deadline change or redispatch. |

## 实施与复核 / Implementation and review

agy 对 `64424cb` 摘要指引与分支绑定的两项 R1 计划静态复核均为 `PASS_PENDING_CI`。采纳数组具名、仅允许对象、区分授权来源与目标身份、保留显式更正与补充来源限制的建议。旧响应的格式缺陷可复核，模型为何选择该格式仍未知。

The agy R1 static plan reviews for prompt guidance and branch binding at `64424cb` both returned `PASS_PENDING_CI`. The plan names both arrays, requires objects, distinguishes source and item identity and preserves explicit correction and supplemental source restrictions. The invalid structure is observable. The model’s reason for producing it remains unknown.

- `c2e9041633b1533ab53a8195f2963409d82da6ac` 在 `summary.ts` 的 `withOrdinaryOutputContract` 中明确 `constraint_additions` 和 `constraint_retractions` 使用对象数组。只调整新普通摘要提示，保留 v4 标记、来源授权、旧计划、Settings、纠错、重试、长度与裁剪。 / Names both top-level edit arrays and shows their shared object layout in new ordinary summary prompts. Preserves the v4 marker, authority checks, prior plans, Settings, feedback, retries, length limits and trimming.
- `888c3adaf66f0a2c460c4516d3a41ea5053f2fef` 更新 `test_case/online/issue125/plan.ts` 的候选分支。分支与矩阵 3/3，P13、P14 均被 `W_BRANCH` 拒绝。`matrix(300000)` 保持 `fddf14d50b0faa0fa85537ff969686889c0d8d5962209dccbed99d717f4e1337`。 / Binds the P15 branch. All three focused checks passed. Both previous branches triggered `W_BRANCH`. The 300000 matrix digest remains unchanged.

`64424cb` 上根级编辑对象格式断言首次失败，退出码 1，修改后同项为 0。普通和 World 提示字节数分别为 5503→5500、5726→5723。小窗测试余量分别为 6875→6878、6651→6654。独立重建 P13、P14 的旧 v4 提示及检查点，保留 v1–3 的恢复检查。`node --import tsx --test --test-concurrency=1 --test-name-pattern` 选取摘要 17/17，无跳过。合成用例重现首答三错、重试两错，确认未提交且未提前重试。合法对象和授权原文更正均可通过。

The first layout assertion at `64424cb` failed with exit 1. The identical check passed with exit 0 after the change. Prompt sizes fell from 5503 to 5500 bytes for ordinary and 5726 to 5723 for World. Small-window fixture reserves rose from 6875 to 6878 and 6651 to 6654 respectively. Checks independently reconstructed the P13 and P14 v4 prompts and retry checkpoints and retained v1–3 recovery coverage. Named summary cases passed 17/17 with no skips. Synthetic replies reproduced the three initial errors and two retry errors without publication or early retry. Valid structured edits and authorized current-source corrections passed.

禁网、禁用目标与裁判的独立环境中，私有命令与结果清单 19/19 相符。实现头 `888c3ad` 的 8 个变更 TS 文件通过严格 `tsc --noEmit`、`prettier --check` 和基线 `git diff --check`。依赖锁与递归 Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` 未变。

With network, target and judge disabled, all 19 private command and result files verified. The eight changed TypeScript files at `888c3ad` passed strict type, format and baseline diff checks. The dependency lock and recursive Pi pin were unchanged.

agy 对实现头 `888c3ad` 的 R1 静态复核为 `PASS_PENDING_CI`，覆盖根编辑格式、授权与旧版重放边界、字节差异、定向用例及分支绑定。复核仅据脱敏材料，未独立运行测试或 CI。按意见补齐本页与索引。

The agy R1 implementation review of `888c3ad` returned `PASS_PENDING_CI` for edit structure, authority, prior replay compatibility, byte changes, focused cases and branch binding. The reviewer examined de-identified material without rerunning tests or CI. This page and the index address the outstanding documentation request.

**NOT_TESTED** · 本修复侧未跑全量、CI、回环、模拟、预检或实发。实际模型遵循率、完整周期覆盖与自然退出待验。仅来源会话在新 S 独立复核与冻结后用新标签执行一次隔离 `cold 300000`，停域后双禁两读一致再交 B 绑定。旧封存不得移植。

The repair team ran no full suite, CI, loopback, simulation, preflight or live dispatch. Model adherence, completed-cycle coverage and natural exits remain unverified. Only the dispatch session may run one isolated `cold 300000` with a new label after independent review and freeze of S. Require matching reads twice after shutdown with target and judge disabled before B binds the receipt. Prior seals are ineligible.
