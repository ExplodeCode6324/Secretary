# #129 E1 · 真实验收首错 / First live AC1 failure

[候选验收 / Candidate acceptance](acceptance.md) · [本地送审 / Local review package](local-pr.md)

2026-12-13 · `codex/issue129-task-evidence` → `main` · HEAD `ed87c1f88b9207b36ccba82741d19aa72fc827d5` · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · Node 22.22.0 · PostgreSQL 18.6

**AC1 FAILED · 计划 1，执行 1，通过 0，失败 1。 / 1 planned, 1 run, 0 passed, 1 failed.** 两轮末答均未得到。 / Neither final answer was obtained.

## 冻结和账本 / Freeze and ledger

以下为已完成的历史命令，冻结摘要留在私有回执。 / Historical commands from the completed run. The freeze digest stays in the private receipt.

```sh
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue129/run.ts --freeze e1
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue129/run.ts --live e1 <recorded-freeze-digest>
```

- 已消耗的运行号，禁止重放。干净候选，脚本树 `c64671fbff3a3788a46509ef5d23ee0f7d3745dc`，冻结包含两条问题及请求号、判定、环境和依赖摘要。使用同仓非部署 main 的独立测试密钥（0700/0600），新 Store、私有 Unix 套接字 PG、loopback Core、默认模式 AGENT。仅发送首条 Master 消息。
- This ID is spent. The clean freeze pinned both questions and request IDs, oracle, environment, dependencies and runner tree above. The non-deployed main checkout supplied only its dedicated test key. A fresh Store, private socket-only PG, loopback Core and default AGENT received the first Master message only.
- 18,311 ms。每次上限 90 秒，全程 600 秒。4/20 次，全部 Main，Task 0、辅助角色 0。对照 4 个持久请求、请求体及 SSE 摘要、不同逻辑键和不同服务响应 ID。均为 `https://api.deepseek.com`、`deepseek-flash`，请求 `low`，返回同名模型及 HTTP 200。无重试、重派或未决扣费。输入 48,331（缓存命中 34,176），输出 2,807（含推理 1,709），共 51,138 tokens。
- Elapsed time and token counts are above. Limits were 90 seconds per call, 600 seconds overall. All four calls out of 20 allowed were Main calls. Stored payloads, body and SSE digests, distinct logical keys and response IDs matched. All four requested low reasoning and returned the frozen model and HTTP 200. No Task or auxiliary requests, retries, redispatches or unresolved debits.

## 归因与判读 / Cause and interpretation

1. Main 自拟三项要求，C1 用完整 JSON 对象、字段和数字 37 检查，C2 用部分存在性检查，C3 留给 Master。提案与服务返回参数一致，未注入规则。另有两处语义偏差。Main 在目标和约束中擅增交付说明文件，并把 C2 的交付要求写成工作区是否存在。实际没有额外文件写入。
   Main authored all three criteria. C1 covered the JSON object, field and numeric 37. C2 used partial presence and C3 stayed with Master. The stored proposal matched the response without injected rules. Main added an unauthorized notes file and phrased C2 as workspace presence instead of registered delivery. No such file was written.
2. `serveCore` 关闭定时泵，`App.settle()` 等 Main 当前轮结束后才能推进下一次调度。Main 提案后两次按 task_id 轮询，均见执行待调度。第 4 次响应又请求查询和安排唤醒，触发首错 `OUT_OF_SCOPE_TOOL:schedule_wakeup`。整次响应在工具执行前被拒。前 3 次为 RESPONSE_SAVED，第 4 次服务已返回、Core 记为 INTERRUPTED。
   The scenario disabled background pumping. The next scheduler tick in settle awaited the end of the Main turn. Two task-ID polls saw the pending request. The fourth response paired another poll with a wakeup. The guard rejected both before execution with the error above. Core saved the first three responses and marked the fourth interrupted despite complete SSE.
3. 随后的唯一执行因本地 HALTED 中断，故有第 5 条本地 ModelCall，但无第 5 次外调。0 Operation、0 产物。唯一结果 FAILED，整体 NOT_VERIFIED，无自评，C1/C2 均为 UNMET（ARTIFACT_NOT_DELIVERED），C3 为 NOT_VERIFIED（NO_ASSESSMENT）。反馈 DELIVERED，未 HANDLED。未产生可评估的末答。此失败记录不能证明受限部分交付成功。
   The sole execution encountered local HALTED. A fifth local ModelCall made no provider request. Zero operations and artifacts. The one FAILED result had no claims and remained NOT_VERIFIED overall. C1 and C2 were missing, C3 unassessed. Feedback reached DELIVERED only. No assessable final answer or successful partial delivery.
4. 复核条件 1–4 的命令与来源、guidance 与异常降级、通过行谓词和当前摘要上限仍须按 A/B/D 及 E2 回归评定。E1 仅见部分覆盖规则与无提交落盘。条件 5 的冻结与 Main 自拟检查已见，未获 VERIFIED。条件 6 仅提案保留主观判断，真实 Task 自评、实际交付版本和下载、反馈后复核、两轮末答、改写及追问均 NOT_TESTED。
   Review conditions 1–4 still rely on A/B/D and E2 for commands and sources, guidance and exceptions, verified predicates and current-file hashing limits. E1 observed partial coverage and a result without submission. Condition 5 had a freeze and model-authored checks but no VERIFIED row. Condition 6 retained Master judgment only in the proposal. Task assessment, versioned download, post-feedback review, both answers, replacement and follow-up remain NOT_TESTED.
5. 建议新冻结前澄清提案后立即结束当前轮，等待系统自动反馈，禁止轮询和另设唤醒。只允许仓单文件，登记与说明仅经 submit_result，C2 保留交付要求。沿用原判定与预算。
   For a fresh freeze, specify that Main should end its turn after proposing and await automatic feedback without polling or timers. Permit only the stock file, register limitations through submit_result and keep C2 as delivery. Retain the oracle and budget.

## 恢复 / Recovery

独立核验 83 笔事务摘要链、55 个事件及记录快照。手工检查账本初次传相对路径被拒，改用物理绝对路径后只读检查通过。手工比对材料时初用 materials 字段及 JSON 解码失败，改按 source_context_refs 逐个校验长度、摘要和原文，四项均匹配。备份 SHA-256 `d8ba24fd34ce2a58e103917fd1ce8aca6b4b756c87e8c9d58637366a2c31171b`。新库恢复四表行数与摘要逐表一致，复核两库归属、无监听地址、停机回执、无进程锁及套接字，pg_ctl status 均返回 3。私有原件留待归档。

Independent checks covered the 83-transaction hash chain, 55 events and record snapshots. The manual ledger check rejected a relative path and passed read-only with the physical absolute path. Initial manual comparisons assumed an inline materials field and JSON objects. All four source_context_refs matched by byte length, digest and plain text. The dump hash above matched. All four restored tables matched in counts and digests. Both clusters had matching ownership, no TCP listeners, stop receipts, no residual socket or postmaster lock and pg_ctl status 3. Private originals await archiving.
