# #129 B · 核验和落盘 / Verification and persistence

[中文计划](../../fix_20261213_issue129_task_evidence.md) · [English plan](../../fix_20261213_issue129_task_evidence.en.md) · [复核条件 / Review](plan-review.md) · [A 合同 / Contracts](a-contracts.md) · [离线测试 / Tests](../../../../test_case/offline/issue129/b/)

2026-12-13 · `codex/issue129-task-evidence` → `main` · A `a7301ce` · B 实现 / implementation `8bed6ceb27df49f78bf04501a8519f3c135eafdb` · Node 22.22.0

## 行为 / Behavior

- 在 guidance 决定终态后，以当轮提案原文及 `detail_ref` 中正式自评逐项生成结果。与 TaskResult、Execution 终态、反馈和 `execution.finished` 同一次提交。失败终态可有局部通过，自报成功也可有缺项。未提交、PROGRAM 和待 Master 判断的自评不会单独产生通过。核验异常只降级相关项，保留整体 `verified_by=NOT_VERIFIED`。
- After guidance settles, rows bind the effective proposal and accepted detail to the existing atomic result, execution, feedback and event commit. A failed execution may deliver a verified item and a successful one may have gaps. Missing submissions, program output and pending judgment grant no pass. Verifier exceptions degrade affected items and the overall result remains NOT_VERIFIED.
- 只读登记产物和正式材料的 CAS，核对 SHA-256、长度和普通文件。精确 JSON 检查按 Node JSON.parse 的对象、自有顶层字段和严格标量相等语义。材料记录 UTF-8 字节半开区间。相同路径多次写入，只有唯一匹配交付摘要的成功写入回执能关联来源。部分覆盖及仅检查存在均不能完整通过。
- Read only registered artifacts and formal sources, validating regular CAS files, SHA-256 and lengths. JSON uses Node JSON.parse semantics, own top-level keys and strict scalar equality. Quotes use half-open UTF-8 byte ranges. Only a unique successful write matching the delivered digest gets producer attribution. Partial or presence-only checks cannot verify the whole criterion.
- 命令检查按当前执行、工作根、精确命令与超时定位唯一操作，再核对授权、派发和结果快照、效果、进程停止及完整回执。审批以消费时点为准，历史规则沿实际派发决定。只证明该次 stdout。多个匹配、非零退出、无授权、截断、超时或未知均不能通过。人工确认效果不补发命令成功。
- Resolve a unique operation by execution, root, exact command and timeout before inspecting output. Check authority at dispatch, consumed approval where applicable, dispatch and result snapshots, effect, stopped process and complete receipt. Only the observed stdout is covered. Ambiguity, nonzero exit, absent authority, truncation, timeout and unknown effects cannot pass. Manual effect resolution cannot certify command success.

## 交接 D / Handoff to D

- `task-verification.ts` 的 `recheckCriteria(store, execution, result, budget?)` 返回 `CriterionView[] | undefined`。旧结果无行返回 undefined，跨对象绑定抛 `RESULT_BINDING_MISMATCH`。调用者先验证可见性，单次请求可共用 `verificationBudget(bytes?)`。默认 32 MiB，单对象 16 MiB，产物 JSON 解析 4 MiB。超限降级。每次重读只验证交付版本，保留 `delivery_status/checked_at`，另列 `status/observed_at`。详情丢失时移除声明并降级，保留仍可核对的谓词结果。
- The read-only helper above returns undefined for historical results without rows and throws on identity mismatch. Enforce visibility first and share a CAS budget across the query. Defaults are 32 MiB total, 16 MiB per object and 4 MiB for artifact JSON parsing. Overruns degrade the check. Rechecks cover the delivered version only. Preserve delivery status and time alongside the new observation. Missing detail removes claims and degrades verdicts while retaining independently readable predicate results.
- D 仍须处理两种 Main 查询与 API、旧结果、会话和 Scope、RETIRED、响应容量、未决操作及当前文件的安全限额散列。可用 `new TaskEvidence(store, execution, budget).check(predicate, proposal, {artifacts: []}, null)` 对未决命令读取原因，禁止生成假终态。 / D owns Main and API projections, legacy handling, visibility, retirement, response limits, pending blockers and bounded current-file checks. The TaskEvidence call above can read a pending command reason without creating a result.

## 实测 / Evidence

```sh
npm run check
npx tsx --test --test-concurrency=1 test_case/offline/issue129/{a,b}/*.test.ts test_case/offline/{issue94/artifacts,runtime/shell,issue146/world-isolation}.test.ts
npx prettier --check src/pi_secretary/src/{task-evidence,task-verification,execution-runner}.ts test_case/offline/issue129/b/*.ts
git diff --cached --check
```

- 组合 43/43，无跳过。B 19 项，A 11 项，相关回归 13 项。合成模型走真实工具、Store、授权和沙箱。覆盖 AC2–4 的缺失、伪报、内容和类型错误、部分范围、多次写入、CAS 同长度替换与丢失、链接、缺材料、跨执行指针、指导失败及强制异常。两模式隔离、显式限制、strict 等待/批准/规则/拒绝/过期/取消、非零退出、超时、截断及信号中断均有断言。三种未知效果分别重开，核对只有一次派发和一次标记写入。类型、格式、空白检查通过。
- Combined 43/43 with zero skips, comprising B 19, A 11 and related regressions 13. A fixture model exercised real tools, Store, authorization and sandbox. Assertions cover AC2–4 gaps, false claims, content/type errors, partial coverage, multiple writes, same-size CAS replacement and loss, links, missing sources, foreign pointers, guidance failure and forced exceptions. Tested both isolation modes, explicit restrictions, strict wait, approval, rule, denial, expiry and cancellation, nonzero exit, timeout, truncation and signal interruption. Reopened each unknown-effect case with one dispatch and one marker write. Types, formatting and whitespace passed.
- 首错保留。首次类型检查仅并行 C 的 oracle.ts 报 TS7022 和 TS7006，后续通过。B 产物首跑 7/7。操作首跑 11/12，B10 精确规则夹具的参数键顺序与实际序列化不同，按预期停在 WAIT_AUTH。调整为 command、timeout、cwd，B10 单跑 1/1 后组合通过。两次只读 git status 停滞，终止本包查询，改用命令级 `git -c core.fsmonitor=false`，未改配置。
- First failures retained. Initial typecheck reported only TS7022 and TS7006 in C’s concurrent oracle.ts and subsequently passed. Artifact tests passed 7/7 initially. Operations passed 11/12 initially. B10 stopped at WAIT_AUTH because the exact-rule fixture serialized parameter keys in a different order. Matching command, timeout, cwd fixed the fixture. B10 passed 1/1 and the combined run passed. Two stalled status reads were stopped and retried with a command-local fsmonitor override. No configuration changed.
- 本包未测 / NOT_TESTED in B — 当前工作区变更投影、Main/API 端到端、记忆回归、真实模型、PG、完整 benchmark、CI、部署 / current-workspace projection, end-to-end Main/API, memory regressions, live providers, PostgreSQL, full benchmark, CI and deployment.
