# #129 D · 逐项查询与汇报 / Criterion queries and reporting

[中文计划](../../fix_20261213_issue129_task_evidence.md) · [English plan](../../fix_20261213_issue129_task_evidence.en.md) · [复核条件 1、3、4、6 / Review conditions](plan-review.md) · [A](a-contracts.md) · [B](b-verification.md) · [C](c-harness.md) · [投影 / Projection](../../../../src/pi_secretary/src/task-result-view.ts) · [测试 / Tests](../../../../test_case/offline/issue129/d/queries.test.ts)

2026-12-13 · `ExplodeCode6324/Secretary` · `codex/issue129-task-evidence` → `main` · D 起点 / base `7bb028134caf432b91083bf6afedb6a69c7ba906` · 实现 / implementation `c1d0557df197d5473ff6da5b2e9219ca9c6585e4` · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · Node 22.22.0

## 交付与 #127 读取合同 / Delivery and #127 read contract

- 两种 Main 查询和 REST 的 `tasks/{id}`、`executions/{id}`、`tasks/{id}/executions` 共用 `observeResult`。调用者先核对会话，投影校验 Task、Execution、Scope、提案与结果绑定。Main 的 `result` 和嵌套 `details.result` 复用同一次观察。退役后不返回结果或失败详情。旧结果按原要求显示 `LEGACY_NO_EVIDENCE`、空声明及空历史判定和检查时间。等待授权或未知效果时保留 `result=null`、`waiting_kind` 和可用的 `verification_blockers`，只列操作 ID、状态及原因。查询无重派、授权、续期或交付副作用。
- Both Main selectors and the three REST routes above share an observation after session and identity checks. Nested and top-level task results agree exactly. Retired executions return no delivery or failure detail. Legacy rows report no verified history, claim or check time. Pending authorization and unknown effects keep a null result and expose scoped operation blockers where available. Observation cannot grant authority, replay work, renew retention or generate a delivery.
- 读取 `result.criterion_results[]` 时分别使用 `delivery_status/checked_at` 与 `status/observed_at`。每条 `checks[].predicate` 配对交付版本的检查和证据。工作区改写会使当前内容结论降为 `NOT_VERIFIED`，独立缺项仍成立。原摘要和工作区状态不可替代行判定。来源例见 D3。按提案版本、M 编号、`content_version` 和 UTF-8 半开字节区间定位。命中文本不证明可信度。命令例见 D11。精确命令和输出回执只证明该次观察。主观判断仍留给 Master。对照 `coverage`、`uncovered`、`reason` 和原始要求核对缺口。
- Read the two time/status pairs separately. Predicates and receipts describe the identified delivery. Workspace changes invalidate current content comparisons while independent failures still count. D3 shows a versioned M-number source with a half-open UTF-8 byte interval. A text match cannot establish credibility. D11 binds only the specified command and observed output. Leave judgment to Master. Compare the rows, coverage and gaps to the full original request.
- 每次查询（含整页）为 B 的证据重读和当前工作区散列分别分配 32 MiB 和 16 MiB。仅对已绑定登记产物使用冻结根、`currentArtifactPath`、Task 隔离、单链接普通文件、禁止跟随链接的有界读取和 SHA-256 比对。同一结果中重复引用只散列一次。超限、拒读、缺失或范围冲突时给出原因。逐项视图不增加原始 Store 定位符、主机根目录或命令回执正文。原有本机工作区显示合同保留。
- Each request shares a 32 MiB B evidence budget and a separate 16 MiB current-file budget across its page. Registered artifacts use the frozen binding and the existing path and isolation checks. Hash bounded reads of single-link regular files once per result, with identity checks around the read. Report limits, conflicts, denied or missing files. Criterion rows add no raw Store locator, host root or receipt body. Existing local workspace display fields are preserved.
- REST 对含包装的 256 KiB 响应仅按整行省略，见 `criterion_results_omitted` 和 `criterion_results_unavailable_reason=RESPONSE_BYTE_LIMIT`。列表沿原游标，必要时缩短执行页。单项基础元数据仍超限则返回 `RESPONSE_TOO_LARGE`。Main 容量不足时沿 `memory_read(source=tool_result)` 续读完整 JSON，保留会话与执行约束，退役后连嵌套续读都拒绝。提示把反馈、缓存与记忆标为历史，当前问题重新查询。文件和工具限制写入 constraints，显式审批要求沿原模式处理。
- REST omits only whole rows under the 256 KiB envelope budget and signals omissions with the fields above. Continue execution pages by cursor. One oversized base record can still exceed capacity. Main can retrieve the complete captured JSON through the existing tool-result continuation. Session and execution checks apply to nested continuations, including retirement. Instructions require fresh queries for current answers and distinguish assignment restrictions from explicit approval requirements.

## 测试与首错 / Tests and first failures

```sh
npm run check
npx tsx --test --test-concurrency=1 test_case/offline/issue129/d/*.test.ts test_case/offline/runtime/memory-extraction*.test.ts test_case/offline/{issue144/sources,issue145/wp2-review,runtime/instructions,runtime/task-reuse,issue94/delivery-api,issue8/api}.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/issue129/d/*.test.ts test_case/offline/issue144/main.test.ts
# 使用本次新建的隔离 PG / With this run's isolated test PG
SECRETARY_TEST_DATABASE_URL="$PRIVATE_DSN" node --import tsx --test --test-concurrency=1 test_case/offline/issue144/main.test.ts
node_modules/.bin/prettier --check src/pi_secretary/src/{application-service,instructions,main-loop,main-tools,task-result-view,task-planning,retention}.ts test_case/offline/issue129/d/*.ts
git diff --cached --check
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/offline/issue129/c/rehearse.ts d2
```

- 首次类型检查报 TS2554、TS2341、TS2339。保留 Host 原签名、复用会话归属校验、收窄退役分支后通过。D 首跑 7/9。D4 修改不可变结果触发 `IMMUTABLE_RECORD`，改为独立旧记录。D8 从 WAIT_PRECONDITION 直接进入 SUCCEEDED 和复试 FAILED 都触发非法迁移，改走正常 AGENT 提交后通过。扩展至 D11（D6 两种状态）后 12/12。
- Initial type errors involved the Host signature, private access and the retired union. Preserving the wrapper, using the matter ownership check and narrowing the union resolved them. The first D run passed 7/9. D4 attempted to revise an immutable result. A separate legacy record fixed the fixture. D8 attempted two invalid terminal transitions from WAIT_PRECONDITION. Normal AGENT submission fixed the fixture. The expanded D suite passed 12/12.
- 中间组合 110/110，无跳过，含当时 D 的 11 项和记忆提取 25 项。此后补 D11、收紧退役失败信息及嵌套续读。最终代码的 D 与 #144 Main 首跑 18/27，缺 PG 跳过 9 项。使用 #145 的 `pg.ts` 新建仅 Unix 套接字的测试库，全部 #144 Main 重跑 15/15，已验停。最终代码对应 D 12/12 和 #144 Main 15/15，类型、格式和空白检查均通过。完整候选回归交 E。
- The interim combined run passed 110/110, including eleven D tests and 25 memory extraction cases. D11 and the last retirement protections followed. Final D and #144 Main ran 18/27 with nine missing-DSN skips. All 15 Main tests passed on a new Unix-socket-only cluster from the #145 helper. Shutdown was verified. Final code passed D 12/12, Main 15/15, type, format and whitespace checks. E owns the complete candidate rerun.

## 演练与交接 / Rehearsal and handoff

- C 的 d1（开发中）和 d2（实现提交）均为 `FIXTURE_ONLY`，分别 6621、6496 毫秒。各 12 次流入口，0 外调、0 未决。13 字节下载 SHA-256 `2b3c414f5feb09e88fe73624bd51685d63d0614c3d6f57a64deb3ea1a13620a8`。两次末答、查询及 API 均通过 C 的机械判定。工作区改为 38 后，交付版仍为 37，当前 C1 降级，C2/C3 仍为未满足与待判断。两个原库和两个恢复库均已停止，四表逐表行数与摘要相符，另核对下载与备份摘要。
- C runs d1 (work in progress) and d2 (implementation commit) each used 12 fixture streams, zero external calls and no unresolved outcomes. Durations and download hash are above. Both turns passed the mechanical checks. Workspace 38 could not inherit the verified delivery of 37. The other gaps remained visible. All four clusters stopped. Counts and digests matched across four tables per restore. Download and dump hashes were checked separately.
- E 按 [C 交接](c-harness.md) 另行冻结真实请求，核对实际模型和语义。私有 `.local/issue129c/fixture-d{1,2}`、`.local/issue129d/` 及其已停机归属回执随 E 归档。D 的真实模型、整体记忆性能、完整 benchmark、CI、合并与部署均为 `NOT_TESTED`。
- E must freeze live requests separately, inspect model identity and judge meaning under C's procedure. Include the private rehearsal and test receipts above in E's archive. D makes no live-model, broad memory-performance, full benchmark, CI, merge or deployment claim.

## R1 · 缩页保留逐项证据 / Retain evidence when shortening a page

2026-12-13 · R1 第 1 项 / finding 1 · `894fabb4bf0d073001005fa2ec954fe7a8bf0efe` → `00bdb9b694b4a91800abe9e2038af5703b700e8f`

- D8b 用一次周期 Task 的四次实际执行和合成模型提交，每条摘要为 138,000 个 UTF-8 字节。仅两条摘要便超过 256 KiB。请求 `GET tasks/{id}/executions?limit=4`，首页须从 4 条减至 2 条再减至 1 条。先在原实现跑 0/1，首个返回结果应有一条核验行，实得零条。原先 `fitResults` 在大页尝试时已清空缩页重用的数组。
- D8b uses four real executions of a periodic Task with fixture submissions. Any two summaries of 138,000 UTF-8 bytes exceed 256 KiB. The first request above must reduce four executions to two and then one. The original implementation failed 0/1. Its first result had zero rows where one fit. An earlier attempt had emptied the array reused by the shorter page.
- 仅多条执行且已超限时，浅复制会被裁剪的容器，沿用原始逐项对象。缩页仍从原观察生成，无重复核验。相同 D8b 复测 1/1。沿游标读完四页，逐页核对包装大小、执行顺序与身份、完整 VERIFIED 行及谓词、无误报省略、末页空游标及 Store 序列不变。定向 29/29（D 13、#8 API 15、#94 交付 API 1），零跳过，类型、格式和差异检查通过。
- Only an oversized multi-execution page gets shallow copies of the containers subject to trimming. Each retry reuses the observed rows without rechecking evidence. D8b then passed 1/1. All four pages respected the envelope size, execution identity and order, retained the verified predicate and had no spurious omission flags. The last cursor was null and the Store sequence stayed unchanged. Targeted tests passed 29/29 with no skips. Type, format and whitespace checks passed.
- [e3](live-e3.md) 使用 `7ccbcc7`，与 R1 起点的产品和测试代码相同。[验收脚本](../../../../test_case/online/issue129/scenario.ts) 核对的是单个 Task 与单次 Execution 详情。新分支只处理超限的多执行列表。e3 原版本和判定保留，未新增真实派发或新版本真实模型结论。
- The live e3 record retains its original revision and verdict. Its product and test code matched the R1 starting point. The scenario used task and execution details for one execution. This change only affects oversized multi-execution history pages. No live request or new live-model verdict was made.

```sh
# 修改前后各一次 / Once before and once after the fix
npx tsx --test --test-concurrency=1 --test-name-pattern=D8b test_case/offline/issue129/d/queries.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/issue129/d/*.test.ts test_case/offline/{issue8/api,issue94/delivery-api}.test.ts
npm run check
node_modules/.bin/prettier --check src/pi_secretary/src/application-service.ts test_case/offline/issue129/d/queries.test.ts
git diff --cached --check
```
