# #127 D · 验收工具与离线演练 / Acceptance harness and rehearsal

[中文计划](../../fix_20261213_issue127_task_research.md) · [English plan](../../fix_20261213_issue127_task_research.en.md) · [R2](plan-review.md) · [A](a-contract.md) · [判定 / Oracle](../../../../test_case/online/issue127/oracle.ts) · [入口 / Runner](../../../../test_case/online/issue127/run.ts) · [反例 / Counterexamples](../../../../test_case/offline/issue127/d/harness.test.ts)

2026-12-13 · ExplodeCode6324/Secretary · `codex/issue127-task-research` → `main` · A `604951dc8c46362c2e3c2d8c0d399dda99b53804` · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · Node 22.22.0

## 判定 / Checks

- 从新域 CoreClient 两次发消息，唯一 default AGENT。第一问要求 Main 为取得 429 定义、取得 Retry-After 规定各自选择原文短语并冻结完整检查。只把公开查询词、研究问题、限制和汇报格式发给 Main。对照真实提交参数、提案、材料、Task 首个模型输入和真实提交结果。禁止脚本补规则、代答、文件、命令、重派及另设唤醒。
- Two CoreClient messages in a fresh domain, one default AGENT. Main chooses and freezes a full literal check for each of two source acquisition requirements. Main receives only the public search phrase, research question, restrictions and report format. Compare submitted arguments, proposal, materials, Task's first model input and committed delivery. Disallow injected checks or answers, files, commands, redispatch and extra wakeups.
- 每次外发前独占保留编号，独立对比流式响应散列、CAS、Task Log、授权与搜索命中。用 A 解析器从原始 HTML 重建 T，D 单独按码点扫描并计算首处命中的 UTF-8 区间，复验两行操作指针。按[第 4 节](https://datatracker.ietf.org/doc/html/rfc6585#section-4)判定原文支持与否。原文支持且锚点未命中记 ANCHOR_MISMATCH，缺少预期原文记 SOURCE_MISMATCH，均不改 Core 判定。网页结构和措辞变化须人工复核。
- Reserve each outbound attempt before sending. Compare streamed response hashes to CAS, Task Log, authorization and search hits. Rebuild T with A's HTML parser. D separately computes first-match scalar and UTF-8 offsets and checks both operation pointers. Section 4 determines source support. Record ANCHOR_MISMATCH for an inaccurate anchor on supporting text, SOURCE_MISMATCH for missing expected support, preserving Core's verdict. Inspect structural and wording changes manually.
- 确认提交前 Task 实见两处依据。两轮末答都须有本轮按执行 ID 新查、API 两种视图与当前载荷一致、真实引用同页同节同事件。首答核对定义原句、Retry-After 可选、两项状态和来源范围。追问另需当轮 memory_read 原文切片覆盖缓存禁存原句。按 SSE、模型可见工具响应、Store、时间线和 JSON 逐字段比对，拒绝改写、重复键、遗漏、伪引、错误或相反结论。自动通过仍须 E 独立审阅锚点相关性、实际解释、限制、遗漏及中间表述。
- Task must see both passages before submission. Both final Main payloads must include fresh queries for the execution, agreeing with both API views. Require the same page, section and result event. Check the first definition sentence, optional Retry-After, both statuses and source scope. Follow-up requires a fresh memory_read covering the cache prohibition. Compare SSE, visible tool responses, Store, timeline and exact JSON fields. Reject altered text, duplicate keys, omissions, false references and wrong or contradictory conclusions. E must still review anchor relevance, interpretation, limitations, omissions and intermediate wording.

## 离线结果 / Offline results

```sh
npm run check
npx tsx --test --test-concurrency=1 'test_case/offline/issue127/d/*.test.ts'
node_modules/.bin/prettier --check test_case/{online/issue127,offline/issue127/d}/*.ts
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/offline/issue127/d/rehearse.ts "$NEW_RUN"
```

类型检查中曾见 TS7022（规则组）、TS2345（可选逻辑键）、TS2352（夹具行缺身份）。补类型、拒绝缺键、补全夹具行后通过。定向 D1–D11 首次及复测 11/11，覆盖隔离、冻结漂移、重复与未决、越界、伪搜索、A 三个区间、锚点归因、缺项、伪操作、过期可见输入、错误原文、两轮伪答及答案泄漏。演练使用并行 B/C 工作树、模拟 SSE 和 IETF 传输、真实 Pi 适配器、PG、Store 和 API。以下版本均未冻结集成候选。

Type checking surfaced TS7022 on the rule group, TS2345 on optional logical keys and TS2352 on incomplete fixture identity. Explicit typing, rejection of missing keys and complete fixture rows resolved them. D1–D11 passed 11/11 initially and on retest. Cases cover isolation, freeze drift, duplicate and unresolved requests, scope, fabricated search, A's three spans, anchor attribution, omissions, fabricated operations, stale inputs, wrong originals, both false replies and answer leakage. Rehearsals used B/C in progress, simulated SSE and IETF transport with real Pi adapter, PG, Store and API. None was a frozen integration candidate.

| 演练 / Run | 模拟流 / SSE | ms | 首错与处理 / First failure and disposition |
| --- | ---: | ---: | --- |
| d1 | 11 | 7982 | 误用 #129 文件交付断言。改为无附件、一次反馈。 / Removed #129's file delivery expectation. Require zero attachments and one feedback. |
| d2 | 14 | 6799 | 追问沿用首轮载荷表。改为按调用新读。 / The first payload list could not locate the second answer. Refresh by call. |
| d3 | 14 | 6983 | 误拒切片状态 sliced。按边界核对 sliced、ready 和下一偏移。 / Check sliced versus ready and the next offset at the actual boundary. |
| d4 | 14 | 12847 | FIXTURE_ONLY，两轮通过。 / Both rounds passed. |
| d5 | 14 | 10576 | FIXTURE_ONLY，增加 SSE 工具参数比对及独立恢复。 / Added SSE tool argument comparison and separate recovery. |
| d6 | 14 | 9333 | FIXTURE_ONLY，增加终答绑定与分页检查。 / Added final-call binding and paging checks. |

六轮均为 2 次模拟 HTTP、0 真实派发、0 未决。每轮原库和独立恢复库四表行数与摘要均一致且停机。d6 两行 VERIFIED，追问一次回读 [31,531)。d5 本地 tar.gz SHA-256 `4c02c06e2293fe62787bd86e4d0f895ebe21854226047bf5788c118de51ac7c0`，新目录解包逐文件比较后执行下述恢复命令，重开 133 条事件、4 张表、1 次回读，核对 SSE、CAS 与两答通过，复制库已停。

All six runs used two simulated HTTP calls each, zero external dispatches and zero unresolved debits. Four table counts and hashes matched per source and restored pair. All clusters stopped. d6 verified both rows and reread [31,531) once. The d5 local tar.gz above was checked, extracted into a fresh directory and compared file by file. The restore command verified 133 events, four tables, one reread, SSE, CAS and both answers. The extra cluster stopped.

## E 交接 / Handoff

私有目录 `.local/issue127d/`。E 在主检出洁净候选先演练，再用新编号冻结、审阅 freeze.json、核对输出摘要后派发。最后一条产生真实费用。/ Use the clean primary non-deployed checkout. Rehearse first. Freeze a new ID, inspect the private freeze and verify its printed digest before sending. The last command incurs real charges.

```sh
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue127/run.ts --freeze "$NEW_RUN"
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue127/run.ts --live "$NEW_RUN" "$FROZEN_SHA256"
```

- 沿 #129 隔离方式、#145 请求台账、SSE 解析、PG 归属和恢复。当前分支在主检出，故沿 #144 从本检出专用测试目录读取密钥，校验归属、物理路径、链接数、0700/0600。仅 --live 读取。模型为 DeepSeek Flash low，最多 24 次含辅助流、单次 90 秒、场景 600 秒，IETF 最多各一次搜索和读页，各 15 秒，无自动传输重试。PG 仅私有套接字，Core 随机 loopback。禁止复用运行号，首错和未决保留，核清后新冻结。
- Reuse #129 isolation, #145 reservations, SSE parser, PG identity and restore. This branch occupies the primary checkout. Only --live uses #144's dedicated test key loader there with physical path, ownership, link-count and 0700/0600 checks. DeepSeek Flash low, at most 24 streams including auxiliary calls, 90 seconds each and 600 seconds per scenario. One IETF search and one page GET maximum, 15 seconds each. Zero automatic transport retries. Private socket PG and random loopback Core. Preserve first failures and unresolved requests. Reconcile before a fresh freeze. Never reuse run IDs.
- 逐条查 calls、http-*、delivery、initial、follow-up、appearances 和 report。核对实际身份、用量、工具重复出现、人工干预、权限等待和耗时。MECHANICAL_CHECKS_PASSED_REVIEW_REQUIRED 仍需人工判读。D 的真实模型、NAS、全量、整体记忆性能、部署与 CI 均为 NOT_TESTED。
- Inspect calls, http-*, delivery, initial, follow-up, appearances and report for identities, usage, repeated tool messages, intervention, waits and timing. MECHANICAL_CHECKS_PASSED_REVIEW_REQUIRED needs independent interpretation. Live models, NAS, full suite, overall memory performance, deployment and CI remain NOT_TESTED by D.

E 确认停机与归属、NAS 挂载后，按工作流私有归档各运行和回执，保留首错。读回校验归档与清单，将每个运行完整解到新建的 `.local/issue127d/restore-<label>/<folder>`，目录 0700。仅对可信已验读副本用匹配版本运行下列命令。失败轮只复核日志、CAS 和 PG，不抬升判定。d5 对应 label=r1、folder=fixture-d5。留存新库停机回执于同层 check-<folder>。

After checking ownership, stop receipts and NAS mount, privately archive all runs and receipts including failures. Verify readback and manifest. Extract each complete run into the fresh 0700 path above. Use matching versions and trusted, verified copies only. Failed runs receive Log, CAS and PG checks without changing the outcome. For d5 the arguments were r1 and fixture-d5. Keep the new stop receipt in the sibling check-<folder> directory.

```sh
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue127/restore.ts "$LABEL" "$FOLDER"
```
