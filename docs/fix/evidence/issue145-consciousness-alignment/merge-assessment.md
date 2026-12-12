# #145 · 多源对齐判断 / Multi-source alignment judgments

2026-12-13 HKT · `codex/issue145-consciousness-alignment` → `main` · [原判读 / Prior evidence](merge-interpretation.md) · [实发 / Live calls](merge-live.md)

## 首错与修订 / Failure and change

P25 T3UE 同一到期、同一 history 分片，17 条读取中 12 条为派生记录，5 条可判，另列 24 个可请求引用。帧 883 请求只收到示例里的 s1 一条判断，帧 886 报 `ASSESSMENT`。帧 895 重试只强调逐条判断，还列了前向专用判词。回复覆盖 5/5，却漏掉必填数组 `proposals`，且两项用了 `superseded`。帧 899 先报 `JSON`。两次均正常 stop，输出 80/4096、284/8192。此前帧 420、466、562 也只评 1/5。保留两败停机及第 12 步未投影、第 13 步未测。

On the same P25 due and frozen history segment, 17 reads included 12 derived entries and five visible originals. Another 24 IDs were context offers. Call 883 assessed only s1, matching the single-row example. Frame 886 rejected it. Retry 895 emphasized coverage and also mentioned the forward-only verdict. All five IDs came back, two marked superseded, but the proposals array was absent. Frame 899 failed the JSON gate first. Both stopped normally, using 80/4096 and 284/8192 output tokens. Three earlier failures at 420, 466 and 562 also returned just one of five. Step 12 remained unprojected and step 13 untested.

[多源发现](../../../../src/pi_secretary/src/alignment-judgment.ts)用实际可读短键清单和数量取代单行示例。单源和前向首发保留原提示。[重试](../../../../src/pi_secretary/src/alignment-review.ts)在 ASSESSMENT、JSON 失败后按冻结读取和通道重申整包合同，逐键给出判词及理由，必须提交提案数组。无原回复回显、代填或校验放宽。初选按实际提示测容量，重试提示放不下则保留原包。既有 call 继续使用保存的请求及预算。重试上限、旧响应兼容、前向门槛及写权限不变。

Multi-source discovery now enumerates the exact visible keys and count in place of the single-row example. Single-source and forward first requests are unchanged. ASSESSMENT and JSON retries derive the complete response instructions from the frozen reads and lane. They require a reason and verdict per key and a proposals array. No model text is echoed or judgments supplied. Selection budgets the actual prompt. If extra guidance cannot fit, the frozen transcript remains intact. Existing calls retain their stored request and budget. Retry bounds, response compatibility, validation, forward checks and write authority are unchanged.

## 离线回放与影响 / Offline replay and impact

核对四组停机候选的请求、SSE 摘要及选择、依赖、读取和请求 CAS。对每条实发按原冻结包执行 `classify`，修前后均 52 条可解析、7 条仅评 s1 拒绝、1 条漏提案数组拒绝。保留用户载荷和原分片，按新提示及重试函数投影实发体，复算 `requestBudget` 和 `assertFinalPayload`。60/60 容量通过，输出上限未变。P25 帧 883、895 估算输入分别从 8345、8380 变为 8421、8569。旧冻结包单独重建重试提示也列全五键。

Checked request and SSE digests plus selection, dependency, read and request objects for all four stopped candidates. Before and after, replay through `classify` parsed 52 responses, rejected seven s1-only replies and rejected one missing proposals array. Projecting the revised instructions and retries onto the frozen wire bodies kept user packets and segmentation fixed. Both budget checks passed on all 60 with the same output limits. Estimated inputs at 883 and 895 changed from 8345 and 8380 to 8421 and 8569. Retrying the old frozen packet separately also listed all five keys.

| 轨迹 / Run | 多源首发 / Multi | 重试 / Retry | 不变单源 + 前向 / Unchanged single + forward | 变化 / Changed | 最大估算增量 / Max added tokens | 最小余量 / Min spare tokens |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| P25 T3UE | 15 | 4 | 2 + 2 | 19/23 | 189 | 38068 |
| P24 TO | 15 | 2 | 2 + 0 | 17/19 | 180 | 32945 |
| P26w T1 | 6 | 1 | 0 + 1 | 7/8 | 172 | 49266 |
| P26w T4 | 10 | 0 | 0 + 0 | 10/10 | 98 | 5799 |

共 53/60 条提示变化，含 T1 帧 206 和 T4 帧 420。分片边界在其他负载下可能变化。四组均需新冻结才能归因于新版本。零新派发，真实效果 **NOT_TESTED**。

53/60 prompts would change, including T1 frame 206 and T4 frame 420. Other loads may shift segment boundaries. All four arms require fresh freezes for claims about this version. No dispatch. Live behavior **NOT_TESTED**.

## 程序证据 / Correctness

[新增夹具](../../../../test_case/offline/issue145/merge-assessment.test.ts)覆盖两次拒绝和重启后同包恢复、重复及别名、未知键、无效判词、空理由、旧包提示及容量回退。新增 3/3，定向 33/33。末次措辞精简后直接复跑 9/9，去重 36 项。类型、格式及文档检查通过。

New fixtures cover two rejections across restarts on the same packet, duplicate and aliased IDs, unknown keys, invalid ratings, empty reasons, legacy retries and capacity fallback. New tests passed 3/3 and targeted regressions 33/33. After the final wording edit, 9/9 passed again. The distinct total is 36. Type, format and documentation checks passed.

```sh
npx tsx --test --test-concurrency=1 test_case/offline/issue145/merge-assessment.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/issue145/{wp2-review,wp6-response,wp6-correction,wp6-owner-recovery,wp6-world-range}.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/issue145/{merge-assessment,wp6-correction,wp6-response}.test.ts
npm run check
npx prettier --check src/pi_secretary/src/{alignment-judgment,alignment-review}.ts test_case/offline/issue145/merge-assessment.test.ts
npm run docs:check
```

## P27–P29w · 前向复核 / Forward checks

**首错保留。** 上一版 `9de57e9` 保留前向首发的 s1 单行示例。P27 帧 571 只评 1/2，P28 帧 935、989 各评 1/3，1113 和 1153 都漏 `proposals`。P28 同一到期的最后两次请求各有 11 条选中、7 条可见，用户包和读取、选择、依赖引用相同。1153 `eeff0f4e` 返回七个 clear，漏第二数组，1156 报 JSON。1165 `e4d1b7db` 补上空数组，七个判词却全为 unrelated，1168 报 ASSESSMENT。两次正常 stop，分别用 236/4096、218/8192。重试含 “Include unrelated sources.”，可能混淆判词和依据，无法从输出确定原因。

**First failures retained.** The earlier change kept the one-row forward example. P27 at 571 returned one of two assessments. P28 at 935 and 989 returned one of three each. Calls 1113 and 1153 omitted proposals. The final pair shared a due, user packet and read, selection and dependency references. Seven of 11 selected entries were visible. At 1153 all seven were clear, but the second array was missing. Frame 1156 rejected the object. At 1165 the retry restored the empty array but supplied seven invalid unrelated verdicts. Frame 1168 rejected them. Both stopped normally at 236/4096 and 218/8192. The wording “Include unrelated sources.” may have blurred the distinction between a verdict and its explanation. Causation is unproven.

多源前向首发及 JSON、ASSESSMENT 回馈共用可见短键清单、严格三种判词及必填空数组。无关或兼容的旁证用 clear，理由解释无影响。有效反转用 superseded，歧义或原件依据不足用 uncertain。宿主不转换无效判词。发现提示、单源首发、写权限、校验、预算及恢复机制不变。[新增夹具](../../../../test_case/offline/issue145/merge-forward-assessment.test.ts)跨两次重启重现两败，确认无发布，后续完整回答识别反转，无 delta。

Multi-source forward requests and JSON or ASSESSMENT feedback now share the visible ID list, the three verdicts and the mandatory empty proposals array. Compatible or irrelevant collateral evidence uses clear with a specific reason. Effective reversal uses superseded. Ambiguity or insufficient support from the claimed original uses uncertain. The host never translates invalid verdicts. Discovery, single-source first requests, permissions, validation, budgets and recovery are unchanged. The new fixture reproduces both failures across two restarts without publication. A complete response then recognizes reversal without a delta.

| 停机候选 / Stopped arm | 受影响前向首发 + 重试 / Affected first + retry | 原响应结构通过 / Valid forward responses | 最大估算增量 / Max added tokens | 最小余量 / Min spare tokens |
| --- | ---: | ---: | ---: | ---: |
| P27 T3UE | 1 + 1 / 27 | 1/2 | 218 | 47614 |
| P28 TO | 6 + 4 / 22 | 5/10 | 235 | 15808 |
| P29w T1 | 1 + 0 / 8 | 1/1 | 140 | 54310 |
| P29w T4 | 0 + 0 / 13 | — | — | — |

只读核对 70 份请求及 SSE 摘要。按 13 份前向实发的可见来源重建输入，`classify` 仍拒绝六次失败，原首发通过 3/8、重试 4/5。按旧分片和新提示运行容量投影，`requestBudget` 与 `assertFinalPayload` 均通过 13/13，输出上限不变。影响 13/70，含 T1 帧 215。未派发，新版真实效果 **NOT_TESTED**。局部 10/10，类型、格式与文档检查通过。

Read-only request and SSE digest checks covered 70 calls. Reconstructing the visible inputs of the 13 forward calls and running `classify` preserved all six failures. Three of eight first responses and four of five retries passed structural checks. The new instructions projected onto these same segments passed both capacity checks 13/13 with unchanged output limits. This change affects 13/70 including T1 frame 215. No dispatch. Live effectiveness **NOT_TESTED**. Targeted tests passed 10/10 along with type, format and documentation checks.

```sh
npx tsx --test --test-concurrency=1 test_case/offline/issue145/{merge-assessment,wp6-correction,wp6-response}.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/issue145/merge-forward-assessment.test.ts
npm run check
npx prettier --check src/pi_secretary/src/alignment-judgment.ts test_case/offline/issue145/merge-forward-assessment.test.ts
npm run docs:check
```
