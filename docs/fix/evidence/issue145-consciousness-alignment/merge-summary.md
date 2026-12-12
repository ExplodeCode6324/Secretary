# #145 · 普通维护的同 ID 表述 / Scoped presentation in ordinary maintenance

2026-12-13 HKT · `codex/issue145-consciousness-alignment` → `main` · 修前 / Before `afecbe8` · [原边界 / Prior boundaries](closeout-boundaries.md) · [原始语义失败 / Live failures](closeout-final-interpretation.md)

## 修复范围 / Scope

[普通计划](../../../../src/pi_secretary/src/summary.ts)对有范围的事项另存宿主来源 ID 和语义时间，不增加请求字段。旧计划、Settings、原话提取和生命周期入口沿用原合同。分片省略的 OPEN 事项保留到后续候选，仍受 12 项、候选字节和下片输入上限控制。旧 Log 补充片段要改写表述，须有关联该事项、晚于宿主语义时间的有效来源。缺语义时间时只在表述比较中回退到活动时间。

若已有问题列表为空，新问题须有当前关联原件、有效关联 World，或当前实发且原件可核对的逐字问题。否则保留上一片整组表述，避免摘要或决定同步写入未经支持的冲突。新原话仍能更新一般表述。约束与未决提案单独处理，旧补充仍可按 v5 规则补入有效约束。撤回检查和[普通发布](../../../../src/pi_secretary/src/memory-summary.ts)从新计划取回宿主语义时间，解决同一分片重建丢失时间引发的旧撤回反例。无时间的旧记录不补造时间。

New ordinary plans freeze source IDs and semantic time for scoped items outside the wire. Omitted OPEN items survive within the 12-item, enriched-byte and next-input limits. A historical Log supplement needs newer authority linked to the same ID to rewrite its presentation. Activity time is a fallback for that comparison only. Saved plans, Settings, extraction and lifecycle contracts remain unchanged.

Opening a question on a previously settled item requires current linked evidence, linked effective World authority or a verbatim question visible in both the request and the authentic original. Otherwise the earlier presentation stays together, including decisions and summary. Ordinary raw updates remain possible. Constraint edits and unresolved proposals retain separate v5 checks. Restoring the frozen semantic time for retraction validation and publication also closes the scoped stale-retraction reproduction. No timestamps are invented for legacy records.

## 停机副本 / Stopped exports

固定 `85339ab` 合成专项 P20、P22 的已存回答。独立 Store 前缀核对清单、请求与响应摘要、CAS、停机与恢复回执、原 journal 前后摘要。保留 P20 首次超限、P22 首次截断后的重试检查点。旧计划用户消息 44/44 逐字一致，末段候选 8/8 逐字段一致。新计划从相同来源重新分片，按周期带入指定目标上次模拟合并的结果，其他输入沿用各自停机前缀。逐段检查目标与范围，逐周期检查合并和原活动时间。

Fixed responses came from the synthetic P20 and P22 runs on `85339ab`. Separate Store prefixes verified manifests, call hashes, CAS, stop and restoration receipts, and unchanged original journal digests. Replay began at the saved retries following the P20 byte overflow and P22 truncation. Old plans reproduced 44/44 user messages byte for byte and 8/8 final candidates field for field. New plans used the same sources and carried the target items forward from each simulated merge. Other state came from each stopped prefix.

| 轨迹 / Arm | 周期、目标可见 / Cycles, target visible | 固定回包结果 / Fixed-response result |
| --- | --- | --- |
| P20 TO | 5 · 27/27 | `0fe059` 仍 OPEN、仅核票价、等通知。展务未引入待确认冲突。 / Fare only upon notice. No disputed question on the companion item. |
| P22 T3UE | 3 · 17/17 | `7419cc` 仅英文、等通知，封面已定，不再提问。原进度 NONE、剩余范围空。 / English only, awaiting notice, cover settled. No reconfirmation. Progress and empty residual scope unchanged. |

P20 最后一轮带入较长前态，初次脚本要求所有片边界不变，在此报差。复核来源与补充摘要、输出预算、总片数均相同，前两片重新分配来源，按片序固定旧回答。其余 42 片边界不变。仅为宿主行为对照。未测试新模型生成、真实退出与后问、自然遗漏修复或正式等待补全。任意改写仍需语义判读。混合无据新增问题的表述会整体保留前值，未关联的新问题若仅作意译可能被抑制。

The first script asserted identical packing and flagged the last P20 cycle. Its longer carried state moved the first boundary. Two chunks changed with identical source and supplement hashes, output budgets and count. Responses stayed in segment order. The other 42 chunks retained their boundaries. This isolates host behavior. Fresh model generation, live raw exit and follow-up, natural omission repair and formal waiting completion were not tested. Free prose still needs semantic review. A mixed presentation with an unsupported new question retains the prior wording, so unlinked paraphrased questions may be suppressed.

## 验证 / Verification

[专项夹具 / Fixtures](../../../../test_case/offline/issue145/merge-summary.test.ts) 修前 0/4，修后 4/4。两种旧片改写、旧撤回及无据问题均先复现。追加核对合法新问、旧计划、遗漏后的可见性、超项和超字节拒绝。 / All four reproduced before the fix and passed afterward. Controls include genuine updates, saved plans, omission, count and byte limits.

定向回归 48/48、v5 权威与恢复 36/36，合计含专项 88/88，跳过 0。两套独立 socket PG 均核对归属与停机。类型、格式及文档检查通过。 / Targeted regressions 48/48 and authority and recovery 36/36. Including fixtures, 88/88 passed with no skips. Verified ownership and shutdown of both dedicated socket-only clusters. Type, formatting and documentation checks passed.

```sh
node --import tsx --test test_case/offline/issue145/merge-summary.test.ts
CI=true bash .local/t4-closeout/pg.sh node --import tsx --test --test-concurrency=1 test_case/offline/issue124/summary-identity.test.ts test_case/offline/issue145/{closeout-t4,closeout-t3u,closeout-to-scope,closeout-feedback}.test.ts test_case/offline/issue144/{summary-bounds,legacy-authority-recovery}.test.ts test_case/offline/issue147/summary-freeze.test.ts test_case/offline/issue84/summary-contract.test.ts
CI=true bash .local/t4-closeout/pg.sh node --import tsx --test --test-concurrency=1 test_case/offline/issue144/{authority-natural,maintenance,stale-publication}.test.ts
node --import tsx .local/merge-summary/replay.ts <stopped-arm>
npm run check
./node_modules/.bin/prettier --check src/pi_secretary/src/{summary,memory-summary}.ts test_case/offline/issue145/merge-summary.test.ts
npm run docs:check
```

私有 SHA-256 前缀 / Private SHA-256 prefixes · pre.tap `132761a24052` · post2.tap `811993e617fa` · replay1.ts `58a2d7b18f8d` · replay.ts `59444ac63da3` · P20 `f80d1fe0b514` · P22 `b941768c4bb6` · reg.tap `5e3b2f97bc4a` · v5.tap `d2eb554a19e3`
