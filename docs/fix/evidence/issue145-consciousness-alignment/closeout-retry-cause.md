# #145 P17 · 普通维护重试根因 / Ordinary maintenance retry diagnosis

2026-12-13 HKT · T3UE · [计划 §8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan §8](../../fix_20261212_issue145_consciousness_alignment.en.md) · [T4](closeout-t4.md)

**结论。** 首次耗尽输出额度。后两次的语义和引文有依据，模型把新增写在顶层，却让同一事项的约束列表保持为空。两版均在鉴权前因结构不一致拒绝。建议修正输出说明和重试反馈，保留校验。不建议靠缩短间隔、增加次数来修复。

**Finding.** The first response exhausted the output budget. Both subsequent responses proposed a grounded addition but left the target item's constraint list empty. Both versions rejected this inconsistency before authorization. Clarify the output contract and retry feedback while retaining the checks. More or faster attempts alone do not address the repeated error.

## 基线真实请求 / Live baseline requests

只读封存前缀 P17 T3UE baseline `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`。逐项核验清单 1,136 个文件、513 帧摘要链及 37 对请求和响应（请求体、绑定、原始 SSE、结束标记、用量和已保存状态）。三次均为 `deepseek-flash`、HTTP 200。第 11 步等的是第 9 步已首发的作业。帧 513 仍是 `FAILED` 等待重试，计划退避依次为 5、30、120 分钟。此处不推断第 4 次或终态。

Read-only control prefix at the baseline above. All 1,136 manifest entries, the 513-frame digest chain and 37 request/response pairs were checked, including body and request binding, raw SSE, completion markers, usage and saved state. All three calls returned HTTP 200 from `deepseek-flash`. Step 11 waited on work first dispatched in step 9. At frame 513 the job was still `FAILED` with retry scheduled. Backoffs were 5, 30 and 120 minutes. Attempt four and the terminal outcome are outside this prefix.

| 帧 / Frame | 步 / Step | 输入 / Prompt tokens | 输出 / Completion (推理 / reasoning) | 上限 / Cap | 前错 / Previous error | 结束与判定 / Finish and validation |
| --- | --- | ---: | ---: | ---: | --- | --- |
| 463 | 9 | 11,027 | 4,096 (4,096) | 4,096 | — | length · 空正文 / no text · `SUMMARY_OUTPUT_TRUNCATED` |
| 498 | 11 | 11,034 | 4,782 (4,306) | 8,192 | 之前截断 / truncation | stop · `SUMMARY_INVALID_CONSTRAINT_ADDITION` |
| 510 | 11 | 11,037 | 5,488 (5,084) | 8,192 | `SUMMARY_INVALID_CONSTRAINT_ADDITION` | stop · `SUMMARY_INVALID_CONSTRAINT_ADDITION` |

同一 `CompactionJob`、重试代 0、首分片（共 5 片）、9 个来源事件、计划、前像和承诺。宿主基修订为 20→22→22，冻结前像仍是修订 20。实际请求体仅 `max_tokens`、`candidate_byte_limit`（2,048→1,638→1,638）与 `previous_error` 有别。输入估算最多 16,496，最小可用为 54,067。两份完整 JSON 只有摘要、决策与另一事项的未决问题不同。唯一新增的目标、值和引文完全相同，均省略了 `source_ref`。

Same job, generation 0, segment 1 of 5, nine source events, plan, prior items and commitments. The host base revision changed from 20 to 22 and stayed there. The frozen preimage remained revision 20. Only `max_tokens`, `candidate_byte_limit` (2,048 then 1,638 twice) and `previous_error` differed across wire bodies. Estimated input peaked at 16,496 against at least 54,067 usable tokens. The complete JSON replies varied only in summaries, decisions and the other item's open questions. Both omitted `source_ref` and supplied the same sole addition, target and quote.

目标是重新打开的校对事项（修订 5、OPEN、progress NONE）。原约束为空，已有解释记录了仅英文、待通知、暂不执行。当前分片中唯一 `MASTER_ORIGINAL` 的 `item_ids` 包含目标，原事件与事项来源吻合。引文等于完整用户原话，新增值是其中连续原文。两次返回的目标 `constraints` 仍为空。[结构检查](../../../../src/pi_secretary/src/summary.ts)要求顶层每条新增在对应事项中逐字出现。此次没有进入 [T4 的只读 World 分支](../../../../src/pi_secretary/src/summary-authority.ts)。

The reopened proofreading item was revision 5, OPEN with progress NONE. It had no prior constraints. Its interpretation already recorded English only, waiting for notice and no execution yet. The segment's sole current `MASTER_ORIGINAL` listed the target and matched its original event. The quote reproduced the entire user text and the proposed constraint was a literal substring. Both replies left the target's `constraints` empty. The structural check requires every declared addition to appear verbatim on its item. The T4 read-only World path was never reached.

## 录制回放与反事实 / Recorded replay and counterfactuals

两份独立 Git 导出，Pi `16787ad5`，每例新建临时 Store，复制对象及第 459、494 或 506 帧为止的 journal。按各自作业进度、轮次和原计划调用 `runSummary`。本地流核对系统提示、用户正文与输出额度后，送回各自完整 SDK 响应。成功即停在第一分片检查点，另做来源重验及 [mergeMemoryCandidate](../../../../src/pi_secretary/src/memory-state.ts) 纯合并探针。无提交、后续分片、退出证明或新模型请求。

Two independent Git exports with Pi `16787ad5`. Each trial used a fresh scratch Store with copied objects and journal through frame 459, 494 or 506. The local stream checked system text, user body and output cap in `runSummary` with the original plan, checkpoint and retry round, then returned the corresponding saved SDK response. Success stopped at the first segment checkpoint. Separate probes exercised authority revalidation and the merge function. No publication, later segments, exit proof or fresh model calls.

| 试验 / Trial | `5413fdf3` | `85339aba31688e7942c91358df2c288e4adae189` |
| --- | --- | --- |
| 原回包复现原错 / Original error reproduced | 3/3 | 3/3 |
| 只把新增原值填入目标列表，分片通过、重验并合并该约束 / Mirror value only, accepted and revalidated, constraint included in merge | 2/2 | 2/2 |
| 仅补正确来源 ID，仍拒绝 / Correct source ID only, rejected | 2/2 | 2/2 |
| 填入目标列表但伪造引文，拒绝 / Mirror with forged quote, rejected | 2/2 | 2/2 |
| 仅列约束，撤掉新增回执，合并时未决且不授予该约束 / List only, receipt removed, unresolved at merge and constraint withheld | 2/2 | 2/2 |

仅补列表使两份 `items` 分别从 1,391→1,450 和 1,096→1,155 UTF-8 字节，均低于 1,638。两版均能对当前原话核验授权。反向缺回执时分片可过，合并时仅暂缓该约束。不能把此反向情形一概改成结构错误，当前原话纠正旧值另有合法替换路径。

Mirroring alone increased UTF-8 item bytes from 1,391 to 1,450 and 1,096 to 1,155, both below 1,638. Both versions authenticated the current original. The reverse mismatch passed segment validation but left the constraint unresolved at merge. Preserve this distinction and the existing current-raw correction exception.

## 建议与边界 / Recommendation and limits

两版基础提示均与实请求逐字相同。提示用 “also emit” 暗示双写，未明确同一 ID 下必须同值。第三次只得到通用错误码。建议对普通维护的新计划明示双处同值，旧冻结计划保持原样。仅在结构缺项时通过既有 `previous_error` 返回有界、无原文的定位和修复说明，区分引文、权限等拒绝。保留伪造引文、错目标、错值、混合越权、未决提案、容量和退出门槛。短退避可用于压缩隔离验证等待时间。提高次数的独立收益未测。应先验证反馈能否在原次数内促成合规修复。

Both base prompts matched the recorded system text. “Also emit” implies a second field without spelling out identical values under the same ID. Attempt three received only the generic validation code. Clarify the same-item, same-value rule in new ordinary plans and preserve frozen plans. Use bounded, content-free guidance in `previous_error` specifically for structural mismatches. Keep quote and authority failures separate. Retain negative coverage for forged evidence, wrong targets and values, mixed unauthorized edits, unresolved proposals, capacity and exit gates. Shortening backoff can reduce isolated test time. The independent benefit of extra attempts is untested. First test recovery with specific feedback under the existing attempt cap.

诊断首错。最初假设宿主基修订相同，实测后改为分别核对宿主和冻结前像。初次最小导出缺状态表、合同和 API schema，补齐同版本依赖后完成。私有回放记录留在本机。 / Diagnostic first failures. The initial equal-host-revision assertion failed. The corrected check separates host and frozen revisions. Minimal exports initially lacked the state catalog, contracts and API schema. Supplying the matching dependencies enabled replay. Private logs remain local.
