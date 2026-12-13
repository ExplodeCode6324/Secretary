# #127 B · 执行、授权与恢复 / Execution, authorization and recovery

[中文计划](../../fix_20261213_issue127_task_research.md) · [English plan](../../fix_20261213_issue127_task_research.en.md) · [R2](plan-review.md) · [A](a-contract.md) · [离线测试 / Offline tests](../../../../test_case/offline/issue127/b/execution.test.ts)

2026-12-13，`codex/issue127-task-research` → `main`，起点 / base `604951dc8c46362c2e3c2d8c0d399dda99b53804`，Node 22.22.0。路径相对 / Source paths relative to [src/pi_secretary/src](../../../../src/pi_secretary/src/).

## 决定与实现 / Decisions and implementation

- 经调度协调，单独提交 `afa627557c23bfc64c0b51c5368bc89529060bdd` 补齐持久 Operation.rule_id 和 API RulePage 的 `builtin:task-default-rfc` 枚举，重新生成两份 TS。旧封闭枚举读者须升级。#17 策略数断言从 4 调整为 5。
- With scheduler agreement, the separate commit above adds the missing builtin ID to the persisted Operation and API RulePage schemas and regenerates both TypeScript contracts. Strict readers need the new enum. Updated the #17 policy count from four to five.
- `executor-tools.ts`、`task-prompt.ts` 只为有效研究提案加入两工具和外部材料规则。搜索不收参数，读页仅发送命中对应的固定请求，定位与分页留在本地。两工具进入指导处理的效果门。回执按 C 的 TaskEvidence 复查日志、来源链与 CAS，避免复用旧工具缓存中的待批答复或损坏内容。
- Only an effective research proposal gets the tools and external-data instructions. Search accepts no input. A read sends only the fixed request for its hit. Find and offsets stay local. Both tools require guidance disposition before effects. Reuse checks the journal, source chain and CAS through C's TaskEvidence, bypassing stale tool replies.
- `authorization.ts`、`operation-display.ts`、`rfc-execution.ts` 在准备与派发时按有效提案重建参数与完整资源，核对执行、attempt、审批展示及规则。在 strict 下要求完整 URL 和精确参数摘要的有效规则，或 MASTER_UI 单次审批。禁止前缀授权、借用其他执行和重复派发。记录派发即占用同执行同请求的额度。授权接续先处理原操作，随后再创建新模型 attempt。
- The host reconstructs parameters and full resource from the effective proposal at prepare and dispatch, checking execution, attempt, approval display and policy. Strict requires a valid exact URL and parameter hash rule or one MASTER_UI grant. No prefix grants, cross-execution hits or reissue. A dispatch consumes that request for this execution. Approval resumes the original operation before a new model attempt.
- `scheduler.ts`、`scheduler-context.ts`、`execution-runner.ts`、`execution-recovery.ts` 将可取消传输留在宿主。派发前复核前置条件与 Scope，取消时终止传输并丢弃迟到字节，终结时关闭未使用审批。沿用 `scopes.ts` 的运行、等待和取消占用，以及仅 shell/program 的进程核对。HTTP 未决阻塞本次执行，不创建进程或额外目录锁。重启以派发记录为界，人工裁定只记录效果。
- Scheduler owns the transport and cancellation handle. Recheck prerequisites and Scope before dispatch. Cancellation aborts the transfer and drops late bytes. Terminal settlement closes unused approvals. Existing Scopes occupancy covers running, waiting and cancelling. Only shell and program operations use process recovery. An unresolved HTTP dispatch blocks its execution without a child process or an extra directory lock. Manual resolution records only the outcome.

## 验证 / Verification

```sh
npm run types:generate
npm run api:generate
npm run check
npx tsx --test --test-concurrency=1 'test_case/offline/issue127/b/**/*.test.ts'
npx tsx --test --test-concurrency=1 test_case/offline/issue17/authorization.test.ts test_case/offline/issue93/{cancel-isolation,recovery}.test.ts test_case/offline/issue146/{task-mode,recovery-handoff,world-isolation}.test.ts
```

两生成命令与最终类型检查通过。B 25/25，定向回归 39/39，均零跳过。真实 App、Scheduler、Store 和 Core API，模型与传输为夹具。以下按最后一次 B 套件的测试序号合计，每项对照传输调用和 `operation.dispatched`。多次断言同一批调用只计一次。

Both generators and the final type check passed. B passed 25/25, targeted regressions 39/39, no skips. Real App, Scheduler, Store and Core API with a scripted model and fixture transport. Counts below cover one final run of B. Each case compares transport calls with journal dispatches. Reasserting the same counts after reopen adds no requests.

| 序号 / Cases | 检查 / Coverage | Search | Read |
| --- | --- | ---: | ---: |
| 1–3 | 两模式、精确规则、信息问答、分页、两次单独审批 / Both modes, exact rules, information question, paging, separate grants | 3 | 3 |
| 4–9 | 旧提案、非法参数、跨执行、拒绝、撤销、过期、取消 / Legacy, invalid arguments, foreign hits, rejection, revocation, expiry, cancellation | 1 | 0 |
| 10–11 | 切换模式和指导 / Mode switch and guidance | 1 | 0 |
| 12–13 | 两模式在途取消，迟到 200 / Cancellation and late 200 in both modes | 2 | 2 |
| 14–17 | NO_HITS, UNREACHABLE, INVALID_PAGE, TRUNCATED | 4 | 2 |
| 18–19 | DISPATCHED → RESULT_UNKNOWN → NOT_APPLIED / APPLIED | 2 | 2 |
| 20–25 | 待批前重启、前置条件、attempt、损坏、回执故障、成功后重启、禁用规则 / Prepare gap, prerequisites, attempt, corruption, receipt fault, post-success recovery, disabled rule | 4 | 1 |
| 合计 / Total | 25 cases | 17 | 10 |

重启边界用临时 Store 的真实日志前缀恢复，保留结束后的日志到夹具清理。18–19 在原派发后均零重发、零新增正文，UNKNOWN 和最终结果各一次反馈。24 在成功回执已落盘、工具结果尚未返回处恢复，原搜索只派发一次。未模拟物理断电。

Crash fixtures reopen an exact journal prefix in a disposable Store and retain the later journal until fixture cleanup. Cases 18–19 issue no repeat request or new page after the original dispatch, with one UNKNOWN and one final result notification each. Case 24 restores after receipt commit before tool return and keeps one search dispatch. No physical power interruption was simulated.

### 首错与边界 / First failures and limits

- 首次类型检查仅 D 并行中的 `control.ts:15` TS2307、`wire.ts:54,57` TS2345，后续一轮 D `harness.test.ts:116` TS2352。最终共享树通过。/ Initial type check saw D's in-progress missing module and string errors. A later check saw the D harness cast error. The final shared-tree check passed.
- 首次 `npx tsx --test test_case/offline/issue127/b/execution.test.ts` 0/4。三个断言从错误字段读取工具表，另一个少读 API 的 display 层。改读 Pi system.toolsAdded 及 Operation.display.parameters 后 4/4，扩充后 17/17，新增定向 10/10 和 2/2，最终整包见上。/ The first run failed all four tests. Three read tools from the wrong field, one omitted the API display wrapper. Reading the actual Pi and API fields gave 4/4, then 17/17, focused runs 10/10 and 2/2 and the final suite above.
- NOT_TESTED：真实 IETF/模型、完整研究交付及 Main 追问、全量套件、整体记忆性能、部署。B 未访问真实外部服务或私有凭据。/ Live IETF and model calls, full research delivery and Main follow-up, the full suite, overall memory performance and deployment were outside B. No live external service or private credentials were used by B tests.

## E 首轮反馈修订 / Revision after the first live attempt

调度反馈 `c3dc385` 的首轮真实 Task 声称通读，但模型实际只见 [0,8000) / 17138 码点。此前提示未明确区分宿主已完整取回与模型读过的区间。仅在研究提案的 `task-prompt.ts` 和 `executor-tools.ts` 中补充规则。按需读片段并说明实际章节或区间及缺口，只有同一正文版本的已见片段无遗漏地覆盖 [0,total) 才能声称通读。到达末尾或宿主未截断均不足以证明通读。不添加题目、答案、额外正文或外发。

The scheduler reported that the first live Task at `c3dc385` claimed a full reading after seeing only [0,8000) of 17138 code points. The research prompt and tool description now distinguish host acquisition from passages shown to the model. Read only what is needed and report actual sections or ranges and gaps. Whole-document claims require gap-free coverage of the same version. Neither reaching the end nor successful acquisition establishes this. No scenario details, answers, added body text or extra GETs.

```sh
npm run check
npx tsx --test --test-name-pattern='reuses authenticated evidence|legacy assignment' test_case/offline/issue127/b/execution.test.ts
```

类型检查通过。两次定向测试均 3/3，第二次明确加上 status=OK。每轮替身搜索 2、读页 2。两模式核对实际模型输入，先读 [3,total) 到末尾，重启后再读 [0,2)，仍缺 [2,3)。旧提案无新增提示。仅验证提示送达和片段边界，真实模型能否遵循待 E 重新冻结实测。

Type checking passed. Both focused runs passed 3/3, the second after making status=OK explicit. Two fixture searches and two page requests per run. Both modes checked actual model input. Reading [3,total) to the end and then [0,2) after reopen still leaves [2,3) unseen. Legacy proposals receive no new instruction. This verifies prompt delivery and range boundaries. Live compliance awaits E's next freeze.

## R1 · 非 RFC 取消 / Cancellation beyond RFC

[实现复核 / Review](implementation-review.md) · [新增用例 / New tests](../../../../test_case/offline/issue127/b/cancel.test.ts) · [实测 / Live evidence](validation.md)

复核 `71b3101` 后补查。执行器在写入 WAIT_AUTH、WAIT_DECISION 或答复后的 READY 时可能尚在 running 表。状态机允许这些状态直接 CANCELLED，不能转 CANCEL_REQUESTED。RUNNING、DISPATCHING 仍先发中止，RESULT_UNKNOWN 保留核对。原 #129 B11 只证明 shell 等待结束后取消未派发，#25 证明已写入的文件有回执。复跑旧用例 4/4，未覆盖等待刚落盘的窗口。

After review of `71b3101`, checked the interval after committing WAIT_AUTH, WAIT_DECISION or READY after an answer, before the worker detaches. The state machine allows direct cancellation from these states and has no CANCEL_REQUESTED edge there. Running and dispatching workers still receive an abort, and unknown effects remain subject to reconciliation. Four existing tests passed, including #129 B11 on idle shell waits and #25 on preserving completed writes. They did not cover this interval.

**首次复现。** 临时 Store 中在 WAIT_AUTH 落盘后立即取消。shell 和文件均零派发，重新派发被 EXECUTION_NOT_ACTIVE 阻止，但各自的 attention 仍显示 1 个待批请求，CoreClient 晚到的 APPROVE 加 remember 均能登记 1 条长期规则。新增测试初跑 2/7，5 项实际为 PENDING 或 APPROVED，预期 REVOKED。修后首次 5/7，两项 shell 夹具使用重定向，remember 提前被 INVALID_REMEMBER 拒绝。改为可记忆的简单命令后 7/7，再加相邻执行与指导用例后 8/8。

**First reproduction.** Cancelling immediately after WAIT_AUTH in a disposable Store prevented both shell and file dispatch. Each still had one outstanding attention item. A late approval with remember via CoreClient created one lasting rule per fixture. The first new run passed 2/7, with five grants still PENDING or APPROVED. After the fix, 5/7 passed because shell redirection caused INVALID_REMEMBER before the intended state check. A valid simple command gave 7/7. Adding the neighbouring execution and guidance case gave 8/8.

**修订。** `execution-recovery.ts`、`scheduler.ts`、`execution-runner.ts` 将直接取消标志、终态、同执行未派发的操作和未用审批一并提交。PROGRAM 与 AGENT 同样使用 Task 执行域、WAIT_AUTH 和单次派发门，故覆盖 program.run、file.write、shell.run 和两种 RFC 动作。已被指导取代的操作保留原证明，关闭其未使用的审批。不同执行、已消费的授权、已登记的有效规则、在途、未知和已完成的操作均不重写。不迁移历史记录。

**Change.** Direct cancellation commits the request flag, terminal state, unsent operations and unused grants together. PROGRAM shares the Task execution scope, approval wait and dispatch gate with AGENT, so cancellation covers program, file, shell and both RFC actions. An unused grant on a superseded operation closes without changing the original guidance proof. No changes to other executions, consumed grants, existing valid rules, dispatched, unknown or completed work. No migration.

```sh
npx tsx --test --test-concurrency=1 --test-name-pattern='B11: strict cancel|cancellation during authorized write resume|NEW03 cancelled decision|withdrawn/expired/cancelled authorization' test_case/offline/{issue129/b/operations,issue25/cancel-resume,audit/new,issue104/feedback}.test.ts
npx tsx --test test_case/offline/issue127/b/cancel.test.ts
npx tsx --test --test-concurrency=1 --test-name-pattern='[Cc]ancel|CANCEL|UNKNOWN|WAIT_AUTH|B11: strict|approve and remember|write remember|commit failure publishes' test_case/offline/{issue17/authorization,issue18/process-protocol,issue25/cancel-resume,issue93/cancel-isolation,issue103/guidance,issue104/feedback,issue129/b/operations,issue146/recovery-handoff,issue127/b/execution,audit/new}.test.ts
npm run check
```

最终 8/8 新增、33/33 定向回归，零跳过，初查四项已含在回归内。类型及格式检查通过。新增用例零派发、零新增规则，重启后旧版和最新版审批均无法补批。与 `cac8a3e` 比较，实测工具、提示、模型、传输和验收运行器无改动。e2 正常完成且只有已完成的 RFC 操作，不走本次取消或未用审批清理，沿用该提交的成功路径实测。新候选的真实模型与取消实测为 NOT_TESTED。

Final results were 8/8 new cases and 33/33 targeted regressions with zero skips. The latter includes the initial four. Type and formatting checks passed. The new cases had no dispatches or new rules. Across restart, both stale and current approval revisions rejected late approval. The tools, prompts, model, transport and harness match `cac8a3e`. The successful e2 run had only completed RFC operations, outside the changed cancellation and unused-grant paths. Retain e2 as evidence for that commit's success path. Live model and live cancellation on the revised candidate are NOT_TESTED.
