# #127 E1 · 集成与实测 / Integrated validation and live research

[中文计划](../../fix_20261213_issue127_task_research.md) · [English plan](../../fix_20261213_issue127_task_research.en.md) · [计划复核 / Plan review](plan-review.md) · [A](a-contract.md) · [B](b-execution.md) · [C](c-verification.md) · [D](d-harness.md) · [#127](https://github.com/ExplodeCode6324/Secretary/issues/127)

2026-12-13 · ExplodeCode6324/Secretary · `codex/issue127-task-research` → `main` (`b3d89963921b72bdc2193f12fc1b3c6acaf23c0e`) · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · Node 22.22.0 · npm 10.9.4 · PostgreSQL 18.6

## 方法 / Method

Master 已要求按计划完成 #127，完整 benchmark 通过不作门槛。实测按 AC1/AC2，每份冻结只允许一次 default AGENT，至多 24 次模型请求（含辅助流）、1 搜索和 1 页面 GET，超时分别为 90 s 和 15 s，场景 600 s，零自动传输重试。使用本非部署开发检出私有测试凭据（0700/0600），每次新 Store、空工作区、独立私有套接字 PG、随机 loopback Core。先演练。逐轮复核洁净 HEAD、Pi、锁文件、源码、工具、配置、问题、预期、请求 ID、限额和冻结摘要。所有运行号已用。请求 ID、冻结回执、会话和原件仅留私有。

Master directed completion of #127 without requiring a full benchmark pass. Per AC1/AC2 freeze, one default AGENT, at most 24 model requests including auxiliaries, one search and one page GET. Timeouts were 90 seconds per model request, 15 per GET and 600 per scenario, with zero automatic transport retries. Used this non-deployed checkout's private test key, fresh Store, workspace, socket-only PG and loopback Core. Rehearsed and checked the clean candidate, Pi, lock, source, tools, settings, questions, oracle, request IDs, limits and freeze digest before dispatch. Labels are spent. Original IDs, freeze receipts and transcripts remain private.

```sh
npm run check
npx tsx --test --test-concurrency=1 "test_case/offline/issue127/**/*.test.ts" "test_case/offline/issue129/**/*.test.ts"
npx tsx --test --test-concurrency=1 test_case/offline/issue8/api.test.ts test_case/offline/issue17/authorization.test.ts test_case/offline/issue93/{cancel-isolation,recovery}.test.ts test_case/offline/issue146/{task-mode,recovery-handoff,world-isolation}.test.ts test_case/offline/runtime/{task-reuse,shell,instructions}.test.ts "test_case/offline/runtime/memory-extraction*.test.ts" test_case/offline/issue144/{sources,main,public-reader-policy2-pg,maintenance}.test.ts test_case/offline/issue145/wp2-review.test.ts
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/offline/issue127/d/rehearse.ts "$LABEL"
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue127/run.ts --freeze "$LABEL"
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue127/run.ts --live "$LABEL" "$FROZEN_SHA256"
```

AC5 由私有驱动在清洁环境运行前三条，沿用 [#145 PG](../../../../test_case/online/issue145/pg.ts) 的 create、inspect 和 stop，只将该独立库 DSN 设为 SECRETARY_TEST_DATABASE_URL。#144 Main 的 9 项和 public-reader-policy2-pg 的 1 项各用临时子库。/ The first three commands ran under a private driver with a clean environment. Used the linked PG helpers and only the private cluster DSN. Nine #144 Main tests and one public reader test used separate temporary databases.

## AC3–AC5 · 程序正确性 / Correctness

- `c3dc385` 首次类型检查通过（8,776 ms）。10 文件 122/122（#127 A/B/C/D 为 12/25/22/11，#129 为 52，116,652 ms）。其余定向 17 文件 174/174（212,706 ms）。合计 296/296，失败和跳过均 0。演练 fixture-e1 为 FIXTURE_ONLY，10,897 ms，14 模拟流，2 模拟 GET，无未决，追问回读 [31,531)。
- First check passed. Suite counts and durations above, no skips or failures. The rehearsal used simulated SSE and HTTP only, with one follow-up reread and zero unresolved requests.
- [A](a-contract.md) 与 [C](c-verification.md) 覆盖网络边界、伪 200、错误和恶意外部内容、缺搜索或读取、无命中、缺项、跨执行、伪报、截断、损坏、跨页多字节区间、旧结果和退役。[B](b-execution.md) 与 #17/#93/#146 覆盖两模式、有效规则与审批、拒绝、失效、指导、真缺信息、接续、取消、崩溃恢复及 UNKNOWN 后零重发。#129 B8–B13（集成序号 90–101）含真实 shell 操作指针和跨执行反例。#144/#145 和 runtime 覆盖来源权限、Main 读取、维护、提取和任务复用。
- A and C cover transport boundaries, false success, untrusted content, missing operations or criteria, cross-execution substitution, false claims, truncation, damage, multibyte pagination, legacy results and retirement. B and #17/#93/#146 cover modes, grants, refusal, expiry, guidance, missing information, continuation, cancellation, recovery and no replay after UNKNOWN. #129 B8–B13 include real shell operation pointers and foreign execution checks. #144/#145 and runtime cover source access, Main reads, maintenance, extraction and task reuse.

### e2 定向复测 / Targeted regression for e2

```sh
npm run check
npx tsx --test --test-concurrency=1 test_case/offline/issue127/{b/execution,c/verification,d/harness}.test.ts test_case/offline/issue129/a/contracts.test.ts test_case/offline/issue144/main.test.ts test_case/offline/runtime/instructions.test.ts
```

[B](b-execution.md) 区分主机完整取回与模型实见区间。[C](c-verification.md) 禁止在原文未见时猜锚点相邻词。[D](d-harness.md) 将首次摘要输出调至冻结角色上限 8192。新旧冻结逐字段比较，仅运行身份、版本、相应提示与工具、首次摘要预算变化。问题、原文预期、核验与评分逻辑、派发次数和时限一致。

B distinguishes host acquisition from visible slices. C prohibits guessing adjacent words before seeing the original. D raises the first summary to the existing role ceiling. Compared both freezes field by field. Aside from run identity, code revision, associated prompts and tools and first summary budget, the questions, expected text, verification, scoring, dispatch and timing limits were unchanged.

`cac8a3e` 类型检查通过（8,329 ms）。受影响的 6 文件 94/94，零跳过（#127 B/C/D 为 25/23/11，#129 A 12，#144 Main 15 含 9 PG，指令 8，共 90,847 ms）。其余路径复用上轮证据。fixture-e2 为 FIXTURE_ONLY，9,550 ms，14 模拟流和 2 模拟 GET，0 未决。三次摘要实际 max_tokens 与有效预算均为 8192，其余 11 次均为 4096。

The revised checkout passed type checking and 94 affected cases across six files including nine PG cases. No skips. Earlier evidence covers the other paths. Rehearsal e2 used 14 simulated streams and two simulated GETs with no unresolved requests. Effective and wire budgets matched for all three summaries at 8192 and the other eleven at 4096.

## AC1–AC2 · 真实执行 / Live runs

两份独立冻结共计划 2、执行 2，e1 失败、e2 通过。分别计划首答与追问，合计 4 条消息发出 3 条，3 条收到语义正确的末答，只有 e2 满足完整场景。各轮均从 [App.open → serveCore → CoreClient](../../../../test_case/online/issue127/control.ts) 发 [messages](../../../../test_case/online/issue127/scenario.ts)。每轮仅一个提案、一个执行、一个结果和一次已处理反馈，零人工补充、审批、权限等待、轮询、重派、额外唤醒、文件或命令操作。修订和重新冻结发生在两轮之间。

Two independent freezes were planned and both executed. e1 failed and e2 passed. Three of four planned messages were sent. All three received semantically correct final answers. Only e2 met the entire scenario. Each used the Core API above, with one proposal, execution, result and handled feedback. No human intervention, approvals, permission waits, polling, redispatch, extra wakeups, file tools or commands. Revisions and refreezing occurred between runs.

| 轮次 / Run | 模型请求 / Calls (Main, Task, summary, extraction) | 输入 / Input (cache hit) | 输出 / Output (reasoning) | 总计 / Tokens | 搜索 / Search ms | 取页 / Page ms | 运行 / Run ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| e1 | 9/24 (4, 4, 1, 0) | 80,859 (51,456) | 9,577 (6,866) | 90,436 | 1,235 | 1,018 | 51,804 |
| e2 | 17/24 (7, 4, 5, 1) | 151,574 (88,704) | 19,697 (13,942) | 171,271 | 1,072 | 980 | 93,706 |

逐条核对持久请求、预留、HTTP 200、响应流与用量。26/26 请求 `https://api.deepseek.com/chat/completions` 的 `deepseek-flash` low，SSE 实际均返回 `deepseek-flash`。每轮服务响应 ID 和逻辑键各自唯一。传输尝试均为 1。仅 e1 第九次无已保存的成功模型响应。

Every request matched its reservation and durable payload. All 26 returned HTTP 200 and the SSE model above. Verified usage, unique logical keys and provider response IDs per run, one transport attempt per call. Only the ninth e1 call lacked a saved successful model response.

每轮 [IETF v1 搜索](https://datatracker.ietf.org/api/v1/doc/document/?title__icontains=HTTP%20Status%20Codes&type=rfc&limit=5) 1 次，唯一命中 [RFC 6585](https://datatracker.ietf.org/doc/html/rfc6585#section-4)，同站 GET 1 次。均 HTTP 200，无截断、重复抓取和未决。核对 Task Log 的派发与结果、作用域、授权 `builtin:task-default-rfc`、时间、指针、EXTERNAL 来源和流式原始字节与 CAS。另用 Python HTMLParser 从两份不同的 HTML 各重建十个 pre 块，以 LF 连接，逐字节与 T 比较一致。未查明原始 HTML 差异来源。

One search per run returned one hit. One GET fetched that page each time. Both operations returned HTTP 200, without truncation, refetches or unresolved attempts. Checked Task Log dispatches and results, scope, builtin rule, timing, pointers, EXTERNAL provenance and raw streamed bytes against CAS. Independently joined ten pre blocks per page with LF using Python HTMLParser. Both texts matched T byte for byte. The reason for the raw HTML difference was not established.

| 对象 / Object | Bytes | SHA-256 |
| --- | ---: | --- |
| e1 / e2 JSON | 969 | `a4efe8f01e48225f666112587f0854475d09176f062715cd6620504c24107e84` |
| e1 HTML | 62,814 | `256f8c722417e2578f4e0f1a6a69c12d4e57160231ef1d0c4293c8d310feb6ac` |
| e2 HTML | 62,814 | `8f00c064c21ce8346dd041bf812cbb808dc88bc055679713ab799aa9ce47fdc4` |
| e1 / e2 T · rfc-pre-v1 · 17,138 code points | 17,140 | `e76d251d40364af144356232e2a0665bea475610c1ff57ca55f55c7f37448e00` |

### e1 · FAILED · 2026-12-13 07:45:10 UTC

洁净候选 `c3dc3855dee6a6c6adbb323fe954037c97e5b588`，首次真实派发。共 51,804 ms。受理至首答入日志 29,832 ms。未发追问。/ First live dispatch on the clean candidate above. Total 51,804 ms. Initial input to recorded answer 29,832 ms. Follow-up not sent.

- 首错为摘要请求达到 4096 输出上限。D 只接受 stop/toolUse，记录 `DEBIT_REQUIRES_RECONCILIATION`，原报告保留 1 未决。单独核对第九次请求的预留、持久输入、错误文件对应关系、HTTP 200、全段同一服务身份及唯一响应 ID、SSE 结束标记和用量。确认 `finish_reason=length`，6063 输入、4096 输出全部为推理，无正文或工具调用。按已发生的失败计数，核对后 0 未明，未重发。失败轮没有 delivery、initial、follow-up 或 appearances 回执，以下从原始日志、CAS 和请求流另核，不补造回执。
- The first recorded failure was a summary at the 4,096 output limit. D accepts stop/toolUse only and retained the original one unresolved entry. A separate receipt binds request nine to the durable payload and error record. HTTP 200, a unique ID and consistent model across the complete SSE stream through [DONE], finish length, 6,063 input and 4,096 reasoning-only output tokens with no text or tool calls establish a completed, failed attempt. Zero uncertain after reconciliation. No replay. No delivery, initial, follow-up or appearances files were produced. We independently checked the originals without filling in missing records.
- 一次 default AGENT。Main 将五条材料和约束传入 Task，涉及问题、公开检索范围、次数、证据和提交，未提供私有上下文。Task 的八个工具中无 World 或记忆工具。两条提案检查均为 Main 自拟，实见输入和持久提案一致。搜索与取页均成功。Task 仅见 [0,4000)、[4000,8000)，涵盖两处依据。它错误地声称完整读过 17,138 码点，实际完整获取的是宿主。第二次工具读取从本地续读。Task 另提及未经查证的其他 RFC，不采纳该延伸。
- Main passed five materials covering the question, public scope, frequency, evidence and submission. No private context. Eight Task tools, none providing World or memory access. Both Main-authored checks agreed with the proposal and actual Task input. The two slices above covered both passages. Task incorrectly claimed to have read the full page. The host had the full text, Task saw 8,000 code points with the second slice served locally. We disregard its unverified aside about other RFCs.
- 独立核对两项 operation 指针、全文和首答。C1 命中定义，码点 [4782,4881)、字节 [4784,4883)。C2 锚点在 `MAY include a Retry-After header` 后多写 `field`，属 ANCHOR_MISMATCH。第 4 节支持可选结论。Task 自报两项满足，执行 SUCCEEDED，整体 NOT_VERIFIED。Main 按执行新查一次，准确报告定义、可选、单一来源、URL、节号、事件和 C1 VERIFIED / C2 UNMET。首答语义正确，未达到两项均核验要求。缓存追问 NOT_TESTED。
- Independently checked the operation pointers, text and first answer. C1 matched at the scalar and byte ranges above. C2 added the word field after header, an anchor error. Section 4 supports the interpretation. Task claimed both, execution succeeded, overall NOT_VERIFIED. Main queried the execution once and accurately reported the definition, optional header, single source, URL, section, event and the two different statuses. The two-verification requirement was unmet. Cache follow-up NOT_TESTED.
- 搜索、两次读页工具结果分别在后续模型载荷出现 3、2、1 次，提案和新查为 3、1 次，按工具调用 ID 计。Main 未收到完整正文。核对 159 笔事务摘要链、104 事件、304 个对象。独立核验辅助脚本最初只处理字符串，改为兼容 Pi 内容数组后对同一批原件复核通过，零外发。
- Subsequent model payload appearances by tool ID were 3 for search, 2 and 1 for the slices, 3 for the proposal and 1 for the fresh query. No full body reached Main. Checked 159 linked transactions, 104 events and 304 objects. The independent inspection helper first assumed a string assignment. Handling Pi arrays let it verify the same originals without a dispatch.

### e2 · PASS · 2026-12-13 07:53:26 UTC

洁净候选 `cac8a3e8cdd290982e996d4c8fe4d9ea2bf1957b`。D 的 MECHANICAL_CHECKS_PASSED_REVIEW_REQUIRED 后，E 对原始输入、交付、两轮末答和来源单独核对通过。保留一处 Task 中间措辞偏差。/ E independently assessed actual inputs, delivery, final replies and sources after D's mechanical pass. One intermediate wording issue remains.

1. Main 选了三条材料，说明任务背景、唯一公开词组和工具范围。十条约束保留次数、引用、来源、禁止命令和文件等要求。受理消息如实复述两锚点与限制。核对模型工具参数、有效提案、Task 首个模型输入及提交。未注入答案或规则，Task 无 World 或记忆工具。第一次 rfc_read 定位定义，第二次本地回读标题和句首。实见 [4786,6786)、[4360,4810)，重叠 24 码点，合并 2,426 码点。Task 正确限定阅读范围，未声称通读。
   Main supplied three materials covering context, the authorized public phrase and tool scope. Ten constraints retained the frequency, citation, source and file/command restrictions. The acknowledgment reported both anchors and restrictions accurately. Compared tool arguments, effective proposal, initial Task input and submission. No injected answers or checks, no World or memory tools. The first read located the definition, the second retrieved the heading and sentence opening locally. The slices overlapped by 24 code points, covering 2,426 distinct points. Task accurately limited its reading claim.
2. Task 仅一次提交。C1、C2 均为 full、met=true、同一真实读取操作指针、无漏项。交付检查分别在 07:53:58.987、07:53:58.993 UTC。两次按同一执行新查分别在 07:54:00.352、07:55:04.783 UTC。两轮可见工具响应、Task 与 Execution API 的历史和当前行均为 VERIFIED。执行 SUCCEEDED，整体 verified_by 仍为 NOT_VERIFIED。程序仅证明对应的逐字命中，另核对原文、解释和单一来源限制。
   One submission, both full criteria claimed met, both pointing to the same read, no omissions. Delivery and fresh observation times above. Visible tool responses and both API views agreed on VERIFIED for delivery and current status. Execution succeeded and overall verification remained NOT_VERIFIED. The predicates establish literal matches. We assessed the supporting text, interpretation and single-source limit separately.

| 检查 / Check | 锚点码点 / Anchor scalars | 锚点字节 / Anchor bytes | 完整依据码点 / Passage scalars | 完整依据字节 / Passage bytes |
| --- | --- | --- | --- | --- |
| C1 · `429 status code indicates` | [4786,4811) | [4788,4813) | [4782,4900) | [4784,4902) |
| C2 · `Retry-After` | [5004,5015) | [5006,5017) | [4905,5082) | [4907,5084) |
| 缓存追问 / Cache follow-up | — | — | [5872,5937) | [5874,5939) |

- C1 首次命中位于定义句，C2 首次命中位于允许该头的 MAY 句。Task 的两处完整引文正确。Task 摘要将解释原因的另一条 SHOULD 描述为“强制”，措辞过重。该处为建议，应与必须严格区分。两处判断和 Main 末答均正确保留了 Retry-After 的可选性。
- Both first matches fall in the relevant sentences. Task quoted both in full. Its summary overstated the separate SHOULD about explanatory details as mandatory. That guidance is a recommendation. Both assessments and Main's answer correctly treated the header as optional.
- 首答前 Main 从同一网页结果事件回读 [4700,5400)，涵盖两项完整依据。末答逐字给出 429 定义，即用户在一段时间内请求过多。允许 Retry-After，非必需。准确给出 C1、C2、单一来源、实际网页 URL、第 4 节和事件。追问轮同一模型响应先发 task_query 再发 memory_read，回读参数使用已知事件，未等待新查询返回后再选事件。工具按序完成，末答输入实见两份新结果。同源 [4786,6786) 含缓存规定，首轮回读未覆盖该句。命中 1/1，末答给出完整原句，缓存不得保存该响应，URL、节和事件均一致。
- Initial reread covered both statements. The answer quoted the definition in full, reporting excessive requests within a time period, optional Retry-After, both statuses and the correct single source, URL, section and event. On follow-up Main requested task_query then memory_read in one response, using the known event before seeing the fresh query result. Both completed in order and appeared in the final payload. The new slice contained the cache prohibition outside the first reread. One hit in one follow-up. The final answer quoted the complete prohibition and cited the same page, section and event.
- Main 两次各读 700、2,000 码点，重叠 614。初次 task_query 已有 Task 引文，首轮 memory_read 重读两句并核实上下文，追问按要求重新取证。缓存句也曾出现在 Task 摘要中。按工具调用 ID 统计后续载荷出现次数，提案 4、检索 3、两次 Task 切片 2 和 1、两次新查 2 和 1、两次 Main 回读各 1。原文片段和摘要引文有重复，无完整正文注入，无额外 GET 或空转轮询。该计数不包括文本转述。
- Main read 700 and 2,000 code points with 614 overlapping. The first query already included Task quotations. Main reread the statements in context, then followed the explicit request for a fresh original. The cache sentence also appeared in the Task summary. Subsequent payload appearances by tool ID were 4 for proposal, 3 for search, 2 and 1 for Task slices, 2 and 1 for queries and 1 each for Main rereads. Some repeated passages and quotations, no full-body injection, extra GETs or polling. This count excludes paraphrases.
- 受理至末答入日志分别为 27,457 和 3,729 ms。含 settle 的两轮测量分别为 87,314 和 3,822 ms。首答后出现五次摘要和一次提取，流耗时合计 49,285 和 7,074 ms。首次摘要实发上限 8192，用 5176 后正常 stop。五次摘要均 8192，其他 12 次均 4096，与有效预算一致。核对 250 笔事务摘要链、156 事件、497 个对象。实测无首错。辅助脚本曾在写入中读到空文件，另一次路径漏写 .json，待封存后以正确文件名全量复核通过。
- Input to logged final took 27,457 and 3,729 ms. Measurements through settlement took 87,314 and 3,822 ms. Five summary calls after the first answer used 49,285 ms combined. Extraction took 7,074 ms. The first summary stopped normally at 5,176 tokens. Actual and effective ceilings matched for all calls. Checked 250 linked transactions, 156 events and 497 objects. No live failure. An inspection helper encountered a file mid-write and a separate check omitted the .json suffix. Full checks on the sealed files passed.

## AC6 · [benchmark #8](https://github.com/ExplodeCode6324/secretary-benchmark/issues/8) 冻结输入 / Freeze inputs

下表保留 e1/e2 实测冻结的准确 Git 对象供归因。后继代码候选及实测复用范围见[本地交接](local-pr.md#benchmark-8-冻结交接--benchmark-8-freeze-handoff)。问题、预期、端点和两条外发目标见 [oracle.ts](../../../../test_case/online/issue127/oracle.ts)，环境为 [control.ts](../../../../test_case/online/issue127/control.ts) 覆盖 [#145 基础环境](../issue145-consciousness-alignment/wp0-cases.json)。上下文 65,536，World recall shadow、profile off，更新轮数 100。模型工具 rfc_search、rfc_read、task_propose、submit_result、task_query 和 memory_read 走标准入口。锁定 parse5 7.3.0、Pi AI 0.87.0。安装锁 SHA-256 `72174a9f8b997928fa3f54579a74e9cf1154515ef4eb0918df51036811f941f5`。

The table preserves the exact Git objects for attribution of the e1/e2 live freezes. The local handoff records the follow-on code candidate and scope for reusing this evidence. Use the linked oracle and the harness overrides of the #145 base environment. Context 65,536, World recall shadow, profile off, memory update interval 100 turns. Standard research, proposal, submission, query and memory tools above. Pinned parser, Pi AI and installed lock digest above. [Local handoff](local-pr.md#benchmark-8-冻结交接--benchmark-8-freeze-handoff)

| Git path or file under src/pi_secretary/src | e1 | e2 |
| --- | --- | --- |
| src/pi_secretary/src | `7cb6be4fccf2b0aaf7e618e37cfe06f3c34cf026` | `9e88e3b1a5d046d21071372977b2d96b12236151` |
| test_case/online/issue127 | `df7165cac0e314643a442551d9db5c29d4db466a` | `0ebb0a43866a084e46451b41f9d20421d3447da0` |
| instructions.ts | `beae10d1e4e75f957c90ecc3297f2017592c3d74` | `d7895326bd895a4eed6f777817b33c294f80c235` |
| main-tools.ts | `b98792351b07c41e9bd857333eea35587468e3b4` | `7271da75ff44e2dbe86428dedba7a134653515b0` |
| task-prompt.ts | `07699e6c707364539f9d7a27a30874d7a43e3261` | `13cd1af9949bd5a406cce8069ff4c2c7006b9a11` |
| executor-tools.ts | `0965695b0fc66753618f292ea161da91998263d7` | `227720b641daf376108adb9815f5eec891bbc834` |
| model.ts | `7be74d450b6f4523e990b1c36784634b3eb69244` | same |
| rfc-transport.ts | `a914469b9e66b568ef5524d056bf2bc815690e46` | same |

## 恢复与边界 / Recovery and scope

两次演练与两次实测各自 pg_dump 后新建隔离库 pg_restore，四张表的行数和摘要逐一一致。两次 AC5 源库、四次场景源库、四次恢复库合计十库，逐一核对属主、PG 身份、无 TCP、停机回执、pid 与套接字消失、pg_ctl status 为 3。原件留存。NAS 验读、重开按各自版本另记。

Each rehearsal and live run restored a fresh isolated database from its dump. Counts and hashes matched across four tables per pair. Checked ten clusters including both AC5 clusters for ownership, PG identity, no TCP listeners, stop receipts, absent pid files and sockets and status 3. Originals retained. NAS readback and reopening at matching revisions are separate.

实测只覆盖 default 下一个公开研究场景。strict、恶意传输、取消、重启和 UNKNOWN 为夹具。完整 benchmark、整体记忆质量、原生 UI、部署和托管 CI 在本包均为 NOT_TESTED。文档生成校验、独立 reviewer、Master 终审、合并、合并后 CI 与关闭另记。

Live scope covers one public scenario in default mode. Strict, malicious responses, cancellation, restart and UNKNOWN use fixtures. Full benchmark, general memory performance, native UI, deployment and hosted CI are NOT_TESTED here. Generated documentation checks, independent review, Master's final decision, merge, post-merge CI and closure are separate.
