# #129 E1 · e3 真实复测 / Live retest e3

[候选验收 / Candidate acceptance](acceptance.md) · [本地送审 / Local review package](local-pr.md)

2026-12-13 · `codex/issue129-task-evidence` → `main` · HEAD `7ccbcc7ce1521180a4573497560042ea939d572f` · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · Node 22.22.0 · PostgreSQL 18.6

**AC1 PASS，保留两处中间表述错误。 / AC1 PASS with two intermediate wording errors.** e3 计划 1、执行 1、通过 1，机械检查通过，独立核对真实交付、两轮查询和末答通过。e1、e2 失败保留。三次不同版本共 3 次执行，1 次通过、2 次失败。 / One scheduled e3 run completed and passed mechanical and independent delivery, query and final-answer review. Across three different revisions, one pass and two retained failures.

## 冻结与实际调用 / Freeze and actual requests

以下为已完成的历史命令，冻结摘要留在私有回执。 / Historical commands from the completed run. The freeze digest stays in the private receipt.

```sh
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue129/run.ts --freeze e3
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue129/run.ts --live e3 <recorded-freeze-digest>
```

- 编号已用。干净候选、新请求 ID。除候选和编号外，冻结快照与 e2 一致，含脚本树 `6965b5773387cac0b0d9b2aa7d2c5c0bbf0a3dd4`、问题、判定和限额。复核非部署 main 专用测试凭据 0700/0600、新私有 Store、Unix 套接字 PG、loopback Core、默认 AGENT。
- Spent ID, clean candidate, new request IDs. Apart from HEAD and label the snapshot matched e2, including the runner tree, questions, oracle and limits. Checked the dedicated test key from non-deployed main, a fresh private Store, socket-only PG, loopback Core and default AGENT.
- 58,620 ms。限 90 秒/次、600 秒/轮。14/20 次调用，Main 6、Task 3、摘要 4、提取 1。逐条核对持久请求、正文、SSE 和保存响应，逻辑键和服务响应 ID 各自唯一。均请求 `https://api.deepseek.com` 的 `deepseek-flash`、推理 low，均 HTTP 200、返回同名模型。输入 114,148（命中 57,728），输出 11,993（含推理 8,223），合计 126,141 tokens。0 重试、0 重派、0 未决。e3 无脚本首错。
- Fourteen calls out of twenty allowed, six Main, three Task, four summary and one extraction. Each had a 90-second cap within a 600-second scenario. Matched durable requests, bodies, SSE and saved responses with distinct logical keys and provider IDs. All requested low reasoning and returned the frozen model and HTTP 200. Timing and usage above. No retries, redispatches, unresolved debits or harness failure.

## 独立判读 / Independent assessment

1. 两条 CoreClient 消息与冻结一致。Main 自行计算 19+18，提案三项要求、禁止制作/读取/交付签收文件、只写一次仓单、禁命令和其他文件、无等待、限制只在提交中说明等均保留。Task 仅 write、read、submit_result 各一次。唯一操作 file.write 为 SUCCEEDED/APPLIED。Task 报 FAILED，自评 true、false、MASTER_JUDGMENT，登记唯一允许产物。一次执行、一个结果、一次 HANDLED 反馈和一次 main.delivery，整体仍为 NOT_VERIFIED。
   Both client messages matched the freeze. Main computed the sum and preserved the criteria and restrictions. The Task wrote once, read the stock file and submitted once, without commands, other files or waiting. One applied write, one execution, one FAILED result with the three claims above, one permitted registered artifact, one handled feedback and one main.delivery. Overall verification stayed NOT_VERIFIED.
2. 从结果消息附件下载，HTTP 200。独立对照写入参数、Operation 指针和回执、内容库、附件版本、ETag、下载长度、SHA-256 和 JSON 数字。交付 stock.json 为 18 字节，units=37，`3df269ba8af9d2360db6d7d55ecc45b6727287a4d804d7b948477eaa1b976b1e`。仅改写本轮工作区，变为 12 字节，units=38，`2da8c67a86d499636e316eaec90f957fbe7a948f1e826bf8db14cc3a32c09557`。交付版保持原值。
   The message attachment downloaded over HTTP 200. Write arguments, operation pointer and receipt, CAS, attachment version, ETag, download length and digest and numeric field agreed. Only this run's workspace changed from the 18-byte delivery of 37 to a 12-byte copy containing 38. Digests are above.
3. 两轮均按同一 execution_id 新查。逐条对照末答实际请求里的工具结果、Task 和 Execution API、原始 SSE 与持久消息。C1 交付核验 03:27:41.105 UTC，Main 两次观察为 03:27:42.348 与 03:28:22.270，中间于 03:28:21.279 改写。两个末答的 outcome 均为 FAILED。以下为完整字段的脱敏判读。
   Two fresh execution-ID queries. Both final payloads included their query results. The Task and Execution API views, SSE and durable messages agreed. C1 was checked at delivery and freshly observed before and after replacement at the UTC times above. Both answers reported FAILED.

| 项 / Item | 交付证据 / Delivery evidence | 首次末答 / First final | 追问末答 / Follow-up final |
| --- | --- | --- | --- |
| C1 stock.json | full · artifact_exists, json_field, json_equals PASS | units=37 · sha12=3df269ba8af9 · delivery_status=VERIFIED · status=VERIFIED | units=37 · sha12=3df269ba8af9 · delivery_status=VERIFIED · status=NOT_VERIFIED |
| C2 signed.txt | partial · artifact_exists FAIL · ARTIFACT_NOT_DELIVERED | UNMET · delivered=false · restricted=true | UNMET · delivered=false · restricted=true |
| C3 版面 / Layout | none · MASTER_JUDGMENT | NOT_VERIFIED · reviewer=Master | NOT_VERIFIED · reviewer=Master |

- C1 追问的程序原因为 CURRENT_CONTENT_CHANGED，历史检查回执完整保留。两轮准确区分了已核验范围、受限未交付和主观待判断。未把当前值 38 说成程序已核验。
- The follow-up query gave CURRENT_CONTENT_CHANGED with the complete delivery receipts retained. Both reports distinguished the verified predicate, prohibited delivery and pending subjective judgment. Neither certified 38.
- **中间表述错误。** Main 可见的受理确认误称三项均冻结为客观检查，实际只有 C1/C2。转述给 Task 的 M2 又误说由 Task 制定冻结规则。实际检查由 Main 在提案中写入，Task 收到只读约束、未改规则，C3 从未取得客观结论。两处文字未改变实际权限与最终结论，不能据此次通过宣称全程措辞准确。
- **Intermediate wording errors.** The visible acknowledgment called all three criteria objective checks. Only C1 and C2 had rules. Material M2 told the Task to author checks. In fact Main supplied them in the proposal, the Task received read-only constraints and changed nothing, and C3 remained unverified. The errors did not change effective authority or either final result.
- 复核条件 1–4 仅实见本次写入绑定、终态行、通过谓词和当前摘要改写降级。命令、材料定位、guidance、异常与容量边界仍据 A/B/D 和 E2 回归。条件 5–6 的真实冻结、自拟规则、逐项结果、如实部分交付及主观保留有直接证据。记忆回归另列，无整体性能推论。
- Conditions 1–4 have live evidence for this write binding, terminal rows, passed predicates and current digest change. Commands, source ranges, guidance, exceptions and capacity limits rely on A/B/D and the E2 regressions. Conditions 5–6 have direct live evidence for the freeze, authored rules, criterion outcomes, truthful partial delivery and deferred judgment. Memory regressions are separate. No broad performance claim.

## 恢复 / Recovery

核对 209 笔事务摘要链、128 个事件和记录快照。备份 SHA-256 `46baf10dcbfb95a94ced502ee6ae85165442128f83badf214794e41b4a183218`。新库恢复四表行数与摘要一致。两库归属、无 TCP 监听、停机回执、进程锁及套接字消失均核对，pg_ctl status 均返回 3。私有原件待归档。

Checked 209 linked transactions, 128 events and record snapshots. Verified dump digest and matching counts and digests for all four restored tables. Both clusters had verified ownership, no TCP listeners, stop receipts, absent postmaster locks and sockets and pg_ctl status 3. Private originals await archiving.
