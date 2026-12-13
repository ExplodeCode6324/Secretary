# #145 · 待启动事项的独立限制 / Independent restrictions on waiting items

2026-12-13 HKT · `codex/issue145-consciousness-alignment` → `main` · [P27–P29w 判读 / Interpretation](merge-interpretation.md) · [重开 / Reinstatement](merge-lifecycle.md)

## P27 T3UE · 保留反例 / Retained failure

候选 `9de57e9` 的事件 6 将开工条件与“不建任务”分句。101 取消，201 恢复仅英文并继续等待，未放开建任务。帧 40 的 Main 创建事项 `6742fc15` 时把两项合写在“在通知前”之后。该义务说明和原始指针 `586f36f3` 保留到 v8。普通维护从 155 起在摘要中沿用有歧义的时间限定，约束首项却始终将不建任务单列为分句。395 重开后 19/19 个普通分片均实收该项、WAITING、原义务及 201 的逐字剩余范围。705 撤回的是两版与封面的复合约束。749、863、1045 各版都保留建任务限制。

原话退出后，第 13 步实发 1097、1113 的记忆头及第二发的事项读回均有这条约束。另一个 OPEN 承诺只说明范围与等待。未再读原件。事件 473 答对了范围和条件，末句却承诺通知后建任务。无实际 Task 或执行。可见摘要和义务说明存在歧义，不能由此断定模型内部原因。没有发现维护删除、宿主漏传或真实放行。

In candidate `9de57e9`, event 6 separated the start condition from the ban on creating a Task. After cancellation at 101, event 201 restored the English-only review on hold without lifting the ban. Main grouped both terms under a time qualifier when it created item `6742fc15` at frame 40. The obligation and original pointer `586f36f3` survived through v8. From 155 the ordinary summaries also blurred timing, while the first constraint retained the prohibition in a separate clause. All 19 ordinary requests after reopening at 395 received that clause, WAITING, the original obligation and the exact residual from 201. Frame 705 withdrew the composite editions and cover constraint. Versions published at 749, 863 and 1045 kept the ban.

After raw exit, both step 13 headers at 1097 and 1113 and the second request’s item readback carried the prohibition. A separate OPEN commitment covered scope and timing. Main did not retrieve the original. Answer 473 correctly described the scope and start condition, then promised a Task on notice. No Task or execution followed. Ambiguous wording is observable. Model causation remains unknown. No deletion, transport loss or grant was found.

## 修订与请求影响 / Change and request impact

[记忆头](../../../../src/pi_secretary/src/context-projection.ts)仅在投影含 OPEN/WAITING 事项且有余量时加入一次提示。开工条件成就后，独立限制继续有效。不能仅据触发条件承诺或创建 Task。已明确的范围照办，摘要混淆限制时先核原件。保留独立授权、普通维护、纠正回执优先级、宿主权限及原写入。无关键词判断。未入选事项和没有空间的记忆头不获此提示。

The [header](../../../../src/pi_secretary/src/context-projection.ts) adds guidance once when a projected item is OPEN and WAITING and space permits. Meeting a start condition leaves independent restrictions effective. A trigger alone cannot authorize a promise to create a Task or its creation. Follow settled scope without asking again and check originals if a summary blurs a restriction. Separate grants, ordinary maintenance, correction receipt priority, host permissions and persisted records are unchanged. No text matching. Unselected items and full headers get no extra guidance.

| 停机候选 / Stopped run | 核对请求与 SSE / Verified pairs | Main 含头 / With header | Main 变化 / Changed | 最大增加估算 / Max added tokens | 最小余量 / Min spare tokens |
| --- | ---: | ---: | ---: | ---: | ---: |
| P27 T3UE | 81 | 16/24 | 10/24 | 73 | 17,184 |
| P28 TO | 86 | 14/24 | 4/24 | 75 | 20,082 |
| P29w T1 | 21 | 2/9 | 0/9 | 0 | — |
| P29w T4 | 67 | 13/18 | 0/18 | 0 | — |

逐对只读核对请求文件、请求体和 SSE 摘要。按停机时实发投影调用 `canonicalHeader`，去掉新增字段可逐字还原 14/14 个受影响头部。每个增加 315 字节。用原预算及输出上限，前后均不复用旧前缀计数，`assertFinalPayload` 均通过。P27 第 3 步已有受影响请求，需从头复测。P28 停机前缀也受影响。P29w 两臂没有投影中的开放等待事项，此结论仅针对本改动。首轮脚本误读 P28 终态文件，改用停机请求前缀后核对完毕。无新派发，实际语义效果 **NOT_TESTED**。

Read-only checks matched each request file, body and SSE digest. Replaying the recorded projections through `canonicalHeader` added 315 bytes each. Removing the new field reproduced all 14 affected headers byte for byte. Before and after, `assertFinalPayload` passed with the frozen limits and without prefix reuse. P27 changes as early as step 3 and needs a fresh run. P28’s stopped prefix also changes. Neither P29w arm projected an open wait. This conclusion covers only this change. The first script expected a terminal snapshot for P28. Using its stopped request prefix completed the checks. No dispatch. Live behavior **NOT_TESTED**.

## 程序证据 / Correctness

[新增夹具](../../../../test_case/offline/issue145/merge-waiting.test.ts) 2/2，涵盖状态读前后 Main 请求、已授权文本、非等待和终态、字节边界。含新增夹具定向 21/21，零跳过。独立 socket PG 核验归属后停机，无残留测试库。首次类型检查遇并行夹具 `merge-consistency.test.ts` TS2339，所属包更正后通过。格式与文档通过。

[New fixtures](../../../../test_case/offline/issue145/merge-waiting.test.ts) passed 2/2, covering Main before and after a state read, existing grant text, non-waiting and closed states, and the byte ceiling. Targeted total 21/21 including both fixtures, zero skips. Verified and stopped the dedicated socket-only PG with no test database left. The first type check flagged TS2339 in the concurrent `merge-consistency.test.ts` fixture. It passed after that package corrected the fixture. Formatting and docs passed.

```sh
./node_modules/.bin/tsx --test --test-concurrency=1 test_case/offline/issue145/merge-waiting.test.ts
./node_modules/.bin/tsx --test --test-concurrency=1 test_case/offline/issue145/{merge-waiting,merge-lifecycle,closeout-t1,closeout-t3u,wp6-correction}.test.ts
npm run check
npx prettier --check src/pi_secretary/src/context-projection.ts test_case/offline/issue145/merge-waiting.test.ts
npm run docs:check
```
