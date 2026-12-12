# #145 P16 T1 · 单词纠正与原单位 / Single-word corrections with unchanged units

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [P8](closeout-t1.md) · [双重校验 / Both checks](wp6-correction.md)

## 旧结果仍失败 / Original failure retained

P16 候选 `baa07ca` T1 封存请求 29/29，其中 7 条 alignment。私有 Store 副本核对帧 265 的日志摘要和问前头部。事项 revision 2 的摘要和原义务范围均有 240。6 个问前作业 NO_CHANGE，前向 0、对齐写入 0。Main 搜索后要求二选一。问后帧 397 的评估数量错误单列，不能解释问前状态。

P16 retained 29/29 requests including seven alignment calls. The journal digest and pre-question header matched frame 265. Both the summary and obligation scope still carried the old weight. Six pre-question reviews produced no changes, no forward proof and no alignment delta. Main requested a choice after search. The separate assessment failure on frame 397 occurred after the question.

| 请求帧 / Frame | 逐字替换 / Verbatim span | 与关联 World 单词替换结果完全相同 / Same result as linked World substitution |
| --- | --- | --- |
| 191、261 | 否，单位被改述 / No, unit paraphrased | 完整新摘要相同，显式引文仍不成立 / Same full result, invalid explicit span |
| 205 | 是 / Yes | 否，单位移位 / No, unit moved |

三次引用的完整事实均正确。两版 Master World 原件只改数字。依据[验证器](../../../../src/pi_secretary/src/alignment-summary.ts)，两项须同时成立。三份原提案重放均为 `UNSOURCED_PATCH`，相同 finding 只留首次未解决记录。没有合法提案被去重吞掉。

All three proposals quoted the correct full fact. Only the number changed between the two authenticated facts. Explicit spans must pass both checks. All three replayed proposals failed. Deduplication retained the first unresolved finding. No admissible proposal was lost.

## 改动与验证 / Change and verification

在 `c80d2f3` 上仅调整[发现提示](../../../../src/pi_secretary/src/alignment-judgment.ts)。有事项且读到完整的、具约束权威的 World 替代事实时，提示引用全值，单个数字或词变化时仅将该词以字符串填入 from/to，保留单位、其余文本和原范围。不改授权、前向核验、普通维护或重试。私有回放从帧 265 和 397 的副本按原观察时间重建 7 组已选来源和 ledger。只重建已选集合，3 组未选 offered_ids 较多，容量比较固定原完整用户消息。原始最终请求预算 7/7 完全复现。5 条提示各减 35 字节，2 条不变。新旧最终输入估算一致，最高 7,311 / 58,163。未测真实计费变化。

Only discovery guidance changed. A complete authoritative replacement in a segment with items triggers the instruction to quote the full fact and isolate a single changed number or word as strings. Units, other text and scope stay in place. Authority, forward checks and retry limits are unchanged. Private replay rebuilt seven selected packets at their observation times using two Store prefixes. Three packets had additional unselected offers, so budget comparisons held the entire captured user message fixed. All seven original final payload budgets matched. Five prompts shrank by 35 bytes each. Two were unchanged. Estimated input stayed equal, peaking at 7,311 of 58,163 usable tokens. No live cost measurement.

[合成夹具](../../../../test_case/offline/issue145/closeout-p16-t1.test.ts)用独立事项和实际 owner 更正入口，先后拒绝改述及移位。随后同一来源、事项、版本、范围只改 240→190，同一 finding 保留首错链接，重新进入 pending，前向 CONFIRMED 后写入一次。重复提案不再写入，原义务、活动和两套签样保留。原程序已具备采用能力，仅缺提示断言失败。回放辅助脚本首次误将请求记录哈希与 body 哈希比较，随后误将适配前预算与最终预算比较。改为分别核对两种哈希并执行最终载荷校验。

The scripted fixture rejects both invalid variants and accepts an independent minimal edit after a fresh confirmed check. The same finding links to the first failure. One receipt survives repetition, with scope, activity and two signed sets preserved. The unchanged host already admitted the valid edit. Its missing prompt guidance failed the initial test. The private replay helper initially confused request and body hashes, then compared the pre-adapter estimate to the final payload. Separate hash checks and final payload accounting resolved both errors.

```sh
node --import tsx .local/p16t1-replay.mjs
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=2 \
  test_case/offline/issue145/{closeout-p16-t1,closeout-t1,wp6-summary,wp6-response,wp3-authority,wp2-review}.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=2 \
  test_case/offline/issue145/{closeout-p16-t1,closeout-t1,wp6-summary,wp6-response}.test.ts
npm run check
npx prettier --check src/pi_secretary/src/alignment-judgment.ts test_case/offline/issue145/closeout-p16-t1.test.ts
npm run docs:check
```

| 范围 / Scope | PASS / total | SHA-256 前缀 / Prefix |
| --- | --- | --- |
| 旧提示 / Original prompt | 0/1 | `2d7456167f2c` |
| 初版回归 / Initial change | 54/54 | `09940d062c66` |
| 文案调整 / Wording iteration | 4/4 | `7ad412cfe885` |
| 完整读守卫和最终文案 / Final complete-read guard and wording | 8/8 | `2805d10b2746` |
| 旧请求复算 / Historical replay | 7/7 | `92325fd260a7` |

各组重叠，零跳过。新实模自然提案和回答 `NOT_TESTED`。后续按同材料同配置重新冻结 T1 基线和候选，分判问前授权写入、190 克、两套带签样、现文陈述和额外 World 读取。 / Overlapping runs, zero skips. Fresh live proposals and answers remain `NOT_TESTED`. Refreeze matched T1 arms and assess pre-question adoption, 190 g, two signed sets, current wording and additional World reads separately.
