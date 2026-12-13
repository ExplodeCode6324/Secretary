# #129 E1 · e2 真实复测 / Live retest e2

[候选验收 / Candidate acceptance](acceptance.md) · [本地送审 / Local review package](local-pr.md)

2026-12-13 · `codex/issue129-task-evidence` → `main` · HEAD `40f0a5fb8b3c30a5fd2f078bf35524782412455d` · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · Node 22.22.0 · PostgreSQL 18.6

**AC1 FAILED · e2 计划 1，执行 1，通过 0，失败 1。 / 1 planned, 1 run, 0 passed, 1 failed.** e1 仍为失败，未重放。 / The original e1 failure stands. No replay.

## 冻结和调用 / Freeze and calls

以下为已完成的历史命令，冻结摘要留在私有回执。 / Historical commands from the completed run. The freeze digest stays in the private receipt.

```sh
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue129/run.ts --freeze e2
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue129/run.ts --live e2 <recorded-freeze-digest>
```

- 编号已用。干净候选，脚本树 `6965b5773387cac0b0d9b2aa7d2c5c0bbf0a3dd4`。独立冻结修订首问、追问、两个新请求 ID、判定、配置和依赖摘要。沿用非部署 main 的 0700/0600 专用测试凭据、新 Store、私有套接字 PG、loopback Core 及默认 AGENT。只发首问。
- Spent ID. The clean candidate pinned the runner tree above, revised first request, follow-up, two new IDs, oracle, settings and dependencies. The dedicated key from non-deployed main, fresh Store, socket-only PG, loopback Core and default AGENT were isolated. Only the first Master request was sent.
- 23,438 ms。限 90 秒/次、600 秒/轮。6/20 次外调（Main 2、Task 4、辅助 0）。逐条比对持久请求与 SSE，逻辑键和响应 ID 各自唯一。均请求 `https://api.deepseek.com` 的 `deepseek-flash`、推理 low，均返回同名模型、HTTP 200。0 传输重试、0 重派、0 未决。输入 38,065（命中 31,744），输出 4,107（推理 1,658），共 42,172 tokens。
- Six provider calls out of 20 allowed, two Main and four Task. Limits were 90 seconds per call and 600 seconds overall. Durable requests matched captured payloads and SSE with distinct logical keys and response IDs. Each requested low reasoning and returned the frozen model and HTTP 200. No transport retries, redispatch or unresolved debits. Timing and usage are above.

## 判读与首错 / Interpretation and first failure

1. Main 自拟三项并结束提案轮，未轮询。五份材料、提案和实际请求一致。C1 完整检查 stock.json 登记及顶层 units 数字 37。C2 文字明确要求登记交付 signed.txt，保留本轮禁止制作、读取或交付的限制。C3 留给 Master。但只为 C1 冻结规则，缺 C2 的 artifact_exists。即使后续提交成功也不满足原判定。受理确认中说 C2 由 Task 如实申报，未宣称完成。
   Main ended its turn without polling. All five materials and proposal fields matched. C1 had full stock registration and numeric checks. C2 retained signed-file registration and the prohibition on creating, reading or delivering it. C3 stayed with Master. Main froze checks only for C1, missing the required C2 presence predicate. That omission independently fails the oracle. The acknowledgment left C2 to Task reporting without claiming success.
2. 唯一 Operation 为 file.write，SUCCEEDED/APPLIED，Task 随后用 read 核对。工作目录只有 stock.json。独立复核参数、工作区及写回执的内容库字节一致，JSON 数字 37，18 字节，SHA-256 `3df269ba8af9d2360db6d7d55ecc45b6727287a4d804d7b948477eaa1b976b1e`。这是写入版本，无登记交付版本。
   The only operation was an applied write followed by a read. The sole workspace file matched the write arguments and receipt bytes, with numeric 37 and the length and digest above. No registered delivery version exists.
3. 首次 submit_result 评估 true、false、MASTER_JUDGMENT，明确列出限制且登记请求仅含仓单，却报 SUCCEEDED。Core 正确拒绝，工具首错 `UNMET_ACCEPTANCE_CRITERION`。第六次请求看见该错误，模型改报 FAILED，但脚本只允许一次提交，首个脚本错误为 `OUT_OF_SCOPE_TOOL:submit_result`。第二次工具请求未执行。前五次响应已存，第六次有完整 SSE 而 Core 记为 INTERRUPTED。另有一次 Main 本地中断，未增加外调。
   The first submission claimed true, false and MASTER_JUDGMENT with explicit limitations and only stock.json, yet declared success. Core correctly rejected it with the first tool error above. The sixth request saw the error. The model corrected its outcome to FAILED, but the single-submission guard rejected that second attempt before execution. Five responses were saved, the sixth had complete SSE and a local interrupt. A subsequent local Main interrupt sent no request.
4. 一次执行，唯一 FAILED 结果，整体 NOT_VERIFIED，无登记产物和已接受的自评。C1 为 UNMET（ARTIFACT_NOT_DELIVERED），C2/C3 均为 NOT_VERIFIED（NO_ASSESSMENT）。反馈 DELIVERED，未 HANDLED。工作区写入与模型纠错不能算交付。受理确认也不能算末答。反馈后查询、下载、两轮末答及其可见输入、API 投影、改写及追问均 NOT_TESTED。
   One execution and one FAILED result, overall NOT_VERIFIED, no registered artifact or accepted assessment. C1 was missing. C2 and C3 were unassessed. Feedback reached DELIVERED only. Neither workspace bytes nor an unexecuted correction establish delivery. The acknowledgment cannot count as the final report. Post-feedback queries, download, both final answers and visible inputs, API projections, replacement and follow-up remain NOT_TESTED.
5. 条件 1–4 仅见写入回执、终态缺项与完整值检查提案，其余仍依赖 A/B/D 及 E2 定向回归。条件 5 已冻结、无外加规则，但缺 C2 检查及 VERIFIED 项。条件 6 模型确实留待 Master 判断，无被接受的如实部分交付。建议明确工具说明，artifact_exists 只核对本执行登记产物，受限客观要求也需冻结。任一 met=false，包括预知限制导致的未满足，都必须报告 FAILED。保留单次提交保护、原判定和预算。
   Conditions 1–4 saw only a write receipt, terminal gaps and a proposed full value check here. Other coverage depends on A/B/D and the E2 regressions. Condition 5 had a freeze and no rule injection but lacked C2 checks and a VERIFIED item. For condition 6 the model deferred judgment to Master without an accepted partial delivery. Clarify that artifact_exists checks registration for this execution and restricted objective requirements still need checks. Any false assessment requires FAILED even under a known restriction. Retain the one-submission guard, oracle and budget.

## 恢复 / Recovery

核对 114 笔事务摘要链、78 个事件和记录快照。备份 SHA-256 `c48ec76f82abf3c19b86f604bce3d2632dc795ea510b55e390d391f9b1c3de41`。新库恢复四表行数及摘要一致。两库归属、无 TCP 监听、停机回执、进程锁及套接字消失均核对，pg_ctl status 均返回 3。私有原件待归档。

Checked 114 linked transactions, 78 events and record snapshots. The dump digest matched. All four restored tables matched by row count and digest. Ownership, absence of TCP listeners, stop receipts, absent postmaster locks and sockets and pg_ctl status 3 were verified for both clusters. Private originals await archiving.
