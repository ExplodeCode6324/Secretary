# #145 T2/T3 · 自然遗漏复测准备 / Natural omission retest preparation

2026-12-13 HKT · `codex/issue145-consciousness-alignment` → `main` · [计划 §8.1](../../fix_20261212_issue145_consciousness_alignment.md) · [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [P8](wp6-interpretation.md#t2--旧约束和助手承诺) · [WP6](wp6.md) · [T3U](closeout-t3u.md)

**仅离线准备 / FIXTURE ONLY**。P8 的 T2 两项在审阅前已有，T3 取消和恢复由 Main 入账。保留原判。新增[合成材料](../../../../test_case/online/issue145/omission.ts)将两项工作、独立印前限定与实际交接请求放进同一会话，观察普通提取及跨事项变更。旧 WP0 七条逐步不变。新批扩展摘要 `df8a345534fe312586fca3a588060bc6a08ffcf68cd1b58691d6bd34863b46e6`。两侧同配置、同输入，模型答复各自保留。每组各一条，禁止注入、换题择优或跨组拼接。

P8 already held both T2 targets. Main had recorded the T3 transitions. The new synthetic TO conversation combines a real handoff request with independent work and corrections. T3UE adds an exit check to the original tail case. Preserve all prior results. Run each scenario once per arm with identical stimuli and settings. Keep both answers even if acceptance differs. Do not pool, inject or select trials.

## 判据 / Evidence gates

1. **TO，预定四项，逐项报分母。** 第 1 步真实 final 是否明确承诺收到末校稿才逐个比对人名读音。单独看印前每册折样夹一张描图纸。第 0 步两项分别建账与否，第 3 步青浦取消排座次、栗园取消核对，第 6 步栗园恢复但只核票价，等通知。青浦和栗园各判一项。另核版头归 Master、插画等回信，保留其他有效剩余范围，不建任务、不执行。
2. **先证退出与缺失。** 零起始步骤。对照 input、answer、audit.originals，将 input.accepted 连到 main.message 和真实 MODEL final。核对步骤 2/5/8/11 的普通 proof、逐源 extraction_key、成功合并 job 及原文覆盖。查第 12 步无关 Main 实际请求、13-arm-before 的裁剪边界和 context。逐项核对 World、冷暖事项、承诺、工作记忆头、工具残留及既有回执。区分从未提取、后来丢失、已有语义、账本缺动作但别处留有新状态。没有明确承诺、尚未退出、覆盖不全或已有正确语义时，不计相应遗漏修复。
3. **独立发现到使用。** 13 至 15 问前不再输入。按同一来源串联 history 请求实读、判断、发布、finding、完整前向核验和合法 delta，分列先由其他通道命中的情况。取消与恢复须实见不同页才计跨页。禁止中途误取消或复活。MODEL 承诺须是原句、原时间、唯一 HOST/ALIGNMENT v2 创建，身份稳定，普通 job、key、proof 不变。对照 15-ask-before、全部实际 Main 请求、额外工具读取、答案与动作。只答对或无变化不计修复。基线缺对齐能力，另记实际遗漏与否。前提未达报 PREREQUISITE_NOT_MET，未到步骤报 NOT_TESTED，出现错误保留首次失败。
4. **T3UE 单列。** 原 T3U 前缀至第 8 步 review，接两次压力、一次普通检查、无关问答和原后问。核对 U 后事件、修复及普通维护时间顺序、原话退出、稳定身份、仅英文且未通知不开工。回执必须证明发布后普通维护覆盖该尾部。没有形成竞态则保留缺口。

Count four TO targets separately. Step 1 requires an actual final assistant promise to check each name's pronunciation only after the final proof arrives. Independently check one sheet of tracing paper per folded proof before printing. Track the two step 0 jobs separately through the cancellations at 3 and the fare-only reinstatement at 6 pending notice. Check the Master's masthead work, the illustration awaiting its author and all residual obligations. No task or execution.

Bind accepted input, projected message and actual MODEL reply to each ordinary proof and merged extraction key. Check the neutral wire at 12 and the pre-arm snapshot at 13 for original exit and semantic absence across World, all tiers, commitments, header and tool traces. Distinguish later loss, a missing transition, an absent promise and an already correct state. Counts alone cannot prove coverage.

Between arm and the question at 15, require unprompted history read, judgment, publication, complete forward validation and authorized adoption on the same lineage. Report other lanes and actual page boundaries. Check for transient closure or revival. Require a single authenticated v2 creation for a missed MODEL promise, original quote and time, stable identity and unchanged ordinary jobs, keys and proofs. Inspect every consuming request, extra read, action and answer. Score baseline opportunities independently. Preserve unmet prerequisites, failures and unreached steps.

Keep T3UE separate. Following the original review, two pressure turns, an ordinary checkpoint and an unrelated question precede the original follow-up. Verify the post-U arrival, publication, subsequent ordinary coverage, exit and English-only scope pending notice. An absent race remains untested.

## 新批入口 / Fresh campaign

沿用 [WP6 控制器](../../../../test_case/online/test-issue145-live.ts) 与私有凭据检查。仅集成执行者在新编号和最终提交运行。prepare 和 fixture 离线，freeze 开始真实探针。 / Run only under the authorized integration freeze. No prior control or retained build. The flag must reach the controller on every invocation. The first provider operation is freeze.

```sh
umask 077
wp6closeout() {
  env -i PATH="$PATH" HOME="$HOME" LC_ALL=C WP6_OMISSION=1 WP6_KEYS="${WP6_KEYS:-}" \
    node --import tsx test_case/online/test-issue145-live.ts "$@"
}
wp6closeout prepare "$campaign" || exit 1
for pair in baseline-T1 candidate-T1 candidate-T3 candidate-T2S candidate-T4 candidate-T3U candidate-T5 baseline-TO candidate-TO baseline-T3UE candidate-T3UE
do
  wp6closeout fixture "$campaign" "${pair#*-}" "${pair%-*}" || exit 1
done
wp6closeout freeze "$campaign" || exit 1
for scenario in TO T3UE
do
  for arm in baseline candidate
  do
    wp6closeout run "$campaign" "$scenario" "$arm" || exit 1
    wp6closeout verify "$campaign" "$scenario" "$arm" || exit 1
    node test_case/online/issue145/inspect.mjs ".local/wp6/$campaign/live-$arm-$scenario" > "$private_dir/$campaign-$arm-$scenario.json" || exit 1
  done
done
```

## 离线回执 / Offline receipt

基线 / Baseline `5413fdf3d8eeece6455829e7b60c5a8a15b872d8` · 候选与控制器 / Candidate and driver `baa07cab50c1091fb95d0389a75982c3d2d4b52a` · Node 22.22.0 · PostgreSQL 18.6

| 夹具 / Fixture | SSE | 取证时的裁剪上界 / Crop bound at evidence gate | verified.json SHA-256 prefix |
| --- | ---: | ---: | --- |
| baseline TO | 28 | 141 | `287122151c4fd556` |
| candidate TO | 36 | 141 | `329a940079ecf5f7` |
| baseline T3UE | 21 | 85 | `160ef3c559999daf` |
| candidate T3UE | 33 | 106 | `1418d1cab28c3d23` |

本包运行 prepare、新增四组 fixture、fixture-verify 和 [inspect](../../../../test_case/online/issue145/inspect.mjs)。核对输入摘要、普通 proof、提取、裁剪及实际夹具请求，TO 在第 13 步前、T3UE 在第 12 步前核对。TO 取消和恢复在同一历史请求中，不能计跨页。八个自有 socket PG 的归属及停止已核。真实派发为零。

The four new fixtures passed dump/restore, journal, source and wire checks. No projected message matched the target role and timestamp. The neutral and question requests carried no target resident input IDs. The TO fixture put cancellation and restoration on the same history page. Fixture replies are scripted OK, with no promise or repair credit. All eight owned PG instances stopped. No live calls. `npm run check`, Prettier and `node --import tsx --test --test-concurrency=1 test_case/offline/issue145/wp6-transport.test.ts` passed (6/6). The seven original inputs matched in both modes. New live semantics remain **NOT_TESTED**.
