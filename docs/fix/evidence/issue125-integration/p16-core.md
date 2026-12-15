# Benchmark #8 × Core #125 · P16 局部验收 / Focused Core checks

2026-12-16 HKT · `codex/benchmark8-p16-feedback` → `main` · 基线 / Base `51566d89e4ecd41c38c1716cca8a59412cf30684` · **最终提交独立复核待补 / Final commit review pending**

[中文计划](../../fix_20261216_issue8_feedback.md) · [English plan](../../fix_20261216_issue8_feedback.en.md) · [P15](p15-core.md) · [普通摘要](../../../memory-and-prompts.md) · [Ordinary summaries](../../../en/memory-and-prompts.md)

## W15 证据与边界 / W15 evidence and limits

保留 W01–15 原件与原判。依据停域后的脱敏核验与调度方补证，S 的 1093 项清单、609 帧、590 笔事务和 1404 个不同的 CAS 对象已核。失败进度正文不在该封存集合中，不能据此还原检查点。

Preserve all W01–15 originals and verdicts. De-identified checks from stopped runs and the coordinator’s evidence cover the 1093 S manifest members, 609 frames, 590 transactions and 1404 distinct CAS objects. Failure progress bodies were outside this seal. It cannot establish their checkpoint contents.

| 核对项 / Check | 观察与限制 / Observation and limits |
| --- | --- |
| S | 34/34 动作完成，45 笔请求闭合。两切的完整周期覆盖均为 **0/12**。Tx401 超窗补裁令估值 287993→70025，安全裁剪 19，强裁 7。两种裁剪均不计自然退出。 / All 34 actions completed and 45 requests closed. Completed cycles covered **0/12 at each cutoff**. At Tx401 overflow trimming lowered the estimate from 287993 to 70025. Neither the 19 safety trims nor the seven forced trims count as natural exits. |
| 同一作业 / Same job | 21 个事件，第 1/4 片，`previous_items` 为空。请求 10、40 均 HTTP 200 正常结束，系统提示相同。重试在到期后 6925 ms 启动，用户 JSON 仅反馈与字节上限改变。 / Both requests covered the first of four segments for the same 21 events with no prior items. Both returned HTTP 200 and stopped normally. The retry started 6925 ms after eligibility with the same system prompt. Only feedback and the byte limit changed in user JSON. |
| 请求 10 / Request 10 | `items` 为 1068/4096 字节。三条新约束均能逐字定位，但根级新增指定了不存在的旧目标。Tx132 保留 `SUMMARY_INVALID_ITEM_ID` 与 `SUMMARY_INVALID_CONSTRAINT_ADDITION`。逐字匹配不能证明提交。 / All three new constraints matched literal text, but a root addition targeted a nonexistent prior item. Tx132 rejected the ID and addition. The 1068/4096 bytes and literal matches do not establish a commit. |
| 请求 40 / Request 40 | 根级编辑已清空，`items` 为 2705/3276 字节。`items[0].constraints[1]` 无完整授权原文匹配，也未绑定同项引证。Tx533 拒绝 `SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT`，至 Tx590 未见该作业提交或完成证明。未见长度超限，语义真伪和模型动机未知。 / The retry cleared root edits and used 2705/3276 bytes. The second constraint on the first item had neither a complete authorized literal match nor a same-item citation. Tx533 rejected it. No job commit or completion proof appeared through Tx590. Neither reply exceeded the limits. Semantic validity and model intent remain unknown. |
| P | 完成 3/34，动作 4 未决。10 笔预留中 9 笔完成。第 9 笔自动审批在目标侧响应流提前关闭后仍为 `UNKNOWN`。上游收件、返回和计费均未证。保留 `INCOMPLETE` 与七项隔离阻断。 / P completed 3/34. Action 4 remained unresolved. Nine of ten reservations completed. Automatic review request 9 remains `UNKNOWN` after early closure of the target-facing response stream. Upstream receipt, response and billing are unverified. Preserve `INCOMPLETE` and all seven isolation blockers. |

## 实施与复核 / Implementation and review

Claude Code 对摘要计划 R1、R2 及分支计划 R1 给出 `CHANGES_REQUIRED`。`3b5ccd8` 记录摘要 R3 与分支 R2 的 `PLAN_PASS`。修订区分空白 ID 与无匹配目标，按错误类别核算反馈上界，只从标记校验对应错误码，避免根据共用错误码猜测字段。

Claude Code requested changes to summary plan R1 and R2 and branch plan R1. `3b5ccd8` records `PLAN_PASS` for summary R3 and branch R2. The revisions distinguish blank IDs from unmatched targets, budget feedback by error family and check each flag against compatible errors without inferring a field from a shared code.

- `e74a68caa9c20f7913798991337347bdc0f923ab` 只为新普通摘要冻结 `ordinary-summary-output-v5`。宿主按实际旧事项在用户请求末尾选择 `output_contract`。六组字段提示取自实际拒绝点，另记最终操作校验来源。只提供指引并保留宿主拒绝，不增加服务商强制约束。授权、Settings、旧计划、长度与重试规则不变。 / Freezes v5 for new ordinary summaries only. The host appends a layout selected by current prior items. Six field groups come from actual rejection sites. Final operation validation has a separate origin flag. Guidance and host rejection add no provider-side enforcement. Authority, Settings, frozen plans, limits and retries are unchanged.
- `d585426918e2f7a5c3f9b6885ef064d2b9bb982c` 绑定 P16 分支。相同 integration v3 版本的旧停态报告仍须在各自原冻结树和原提交核验。P16 保留 `W_BRANCH` 校验。 / Binds P16 and retains the branch check. Even with the same integration v3 version, verify older stopped reports against their own frozen tree and original commit.

### 首败与补验 / First failures and follow-up

`8c72a227f41dac12dcc625c10a16038f41d155dc` 的定向用例保留三次首败。首轮 9/10，空集下裸行误提示填写对象，改为留空。次轮 20/21，断言误禁条件性引文提示，修正为允许意译指引并禁止虚报缺证。首次类型检查 `TS2339`，按用户角色收窄消息类型后通过。加强用例 3/3，命名用例 34/34。

The work leading to `8c72a22` retained three failures. Initial checks passed 9/10. A bare row with no previous items prompted an object. The fix calls for an empty array. The next 20/21 exposed an assertion that forbade conditional quote guidance. It now permits paraphrase instructions while forbidding an unwarranted missing-citation diagnosis. Narrowing messages by user role resolved the first type error `TS2339`. Refinements passed 3/3 and named cases passed 34/34.

Claude Code 对 `d585426` 初审 `PRELIM_PASS`，对 `8c72a22` 静态复核 R1 为 `PASS_PENDING_CI`。复现其意见后，完整与简短提示各有一次失败，均漏掉引证仅限新项。`b89f708d3f031eda3ac90d102e7106ff7e4ff5a7` 补齐两处并按 UTF-8 字节选用提示。`568cfb4f512b1c795be6eb4f5c21eb5a7cb871fd` 验证旧项错放引证保留两种原生拒因，提示只提一次该字段。单个显式引证未获授权仍拒绝。

Claude Code returned `PRELIM_PASS` on `d585426` and `PASS_PENDING_CI` at R1 on `8c72a22`. Two follow-up checks failed on the earlier product. Both full and brief hints omitted the new-item restriction. `b89f708` restored it and selects feedback by UTF-8 byte length. `568cfb4` verifies both native errors on misplaced existing-item citations, a single mention of the field and rejection of a lone unauthorized citation.

### 局部结果 / Focused results

| 核对项 / Check | 结果 / Result |
| --- | --- |
| `568cfb4` | `node --import tsx --test --test-concurrency=1 --test-name-pattern` 选取 34/34，无跳过。覆盖重启、同槽跨版本隔离、掩码与来源校验，P13–15 分支均触发 `W_BRANCH`。 / All 34 named tests passed without skips, including restart, same-slot version isolation, mask and origin validation and rejection of P13–15 branches. |
| 预算 / Budget | 普通与 World 系统提示 3361、3584 字节。32000 夹具中新项与混合布局余量分别为 8512/8110、8288/7886，边界 256 通过、255 拒绝。World 沿用前缀加后缀，Settings 仍引用 `LEGACY_OPERATIONS`。 / Ordinary and World systems used 3361 and 3584 bytes. New-only and mixed layouts left 8512/8110 and 8288/7886 units respectively in the 32000 fixture. A reserve of 256 passed and 255 failed. World retains the prefix and suffix. Settings still uses `LEGACY_OPERATIONS`. |
| 反馈 / Feedback | 合并错误简短提示有旧项 501、无旧项 499 字节。代表性最长提示转义前 511 字节，双重转义后 517 字节另计。 / Combined short hints used 501 bytes with prior items and 499 without. The longest sampled hint used 511 bytes before escaping and 517 after two escapes, counted separately. |
| B `70ac7b8` | 合成两片、一次重试。三笔已存请求解析和身份匹配 3/3，系统、消息、跳片、重复键四个反例均拒绝。`matrix(300000)` 保持 `fddf14d50b0faa0fa85537ff969686889c0d8d5962209dccbed99d717f4e1337`。 / Two synthetic segments and one retry produced three persisted requests. All three parsed and matched. Changes to system or messages, a skipped segment and a duplicate key were rejected. The 300000 matrix digest is unchanged. |

禁网、禁用目标和裁判的独立环境核验原私有清单 96/96 及补验 13 份分项清单 52/52。`568cfb4` 的 10 个变更 TS 文件通过严格 `tsc --noEmit`、`prettier --check` 与基线 `git diff --check`。依赖锁与递归 Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` 未变。18 个直接依赖与锁一致，npm 标出的两个额外包版本也与锁相符。

Isolated checks with network, target and judge disabled verified 96/96 original manifest entries and 52/52 entries in 13 follow-up manifests. All ten changed TypeScript files passed strict type, formatting and baseline diff checks at `568cfb4`. The lock and recursive Pi pin were unchanged. All 18 direct dependencies and both packages marked extraneous by npm matched their locked versions.

Claude Code 对 `568cfb4` 相对 `8c72a22` 的 R2 静态复核为 `PASS_PENDING_CI`。复核未运行测试、未复核首败日志、B 或本页。首败由文档验收另核。部分合并提示精简了勿编造证据的提醒，系统提示和宿主授权校验仍保留。v5 的反馈常量变化会改变合同摘要。仅采用 `568cfb4` 的实现和配套校验值。中间提交未冻结，禁止移用其检查点。旧计划留在各自原冻结树按原提交复核。

Claude Code returned `PASS_PENDING_CI` on the R2 delta from `8c72a22` to `568cfb4`. The static reviewer ran no tests and did not review first-failure logs, B or this page. Documentation checks verified those logs separately. Some combined hints abbreviate reminders against invented evidence. The system prompt and host authority checks remain in effect. Updated feedback constants change the v5 contract digest. Use only the implementation and expected hashes at `568cfb4`. Intermediate commits were never frozen. Do not reuse their checkpoints. Verify prior plans in their original frozen trees at their original commits.

**NOT_TESTED** · 本修复侧未跑全量、CI、原生回环、模拟、预检或实发。模型实际遵循率、完整周期覆盖和自然退出待验。仅来源会话在新 S 独立复核与冻结后用新标签执行一次隔离 `cold 300000`，停域后禁用目标和裁判两读一致再交 B 绑定。旧封存不得移植。

The repair team ran no full suite, CI, native loopback, simulation, preflight or live dispatch. Real model adherence, completed-cycle coverage and natural exits remain unverified. Only the dispatch session may run one isolated `cold 300000` with a fresh label after independent review and freeze of S. Require matching reads twice after shutdown with target and judge disabled before B binds the receipt. Prior seals are ineligible.
