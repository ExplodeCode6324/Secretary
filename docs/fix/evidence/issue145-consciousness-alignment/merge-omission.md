# #145 · 省略事项的发布边界 / Publication after omission

2026-12-13 HKT · `codex/issue145-consciousness-alignment` → `main` · [集成首错 / First failure](merge-checks.md#首个产品失败--first-product-failure) · [分片修复 / Segment retention](merge-summary.md) · [原语义判读 / Original assessment](merge-interpretation.md)

## 根因与修订 / Cause and change

`2980856` 为后续分片保留模型省略的有范围 OPEN 事项。原样副本也进入合并，推进来源水位和版本。旧值回退提案因此提前报 `MEMORY_REVISION_CONFLICT`。原集成首轮 456/457 和父提交对照保留。修前在 `86bb971` 再现同一错误，原文件 2/3。

[普通发布](../../../../src/pi_secretary/src/memory-summary.ts)在来源及约束重验后、提取与合并前排除与冻结宿主事项完整相同的原义务副本。仅对带宿主证据的新计划生效。显式约束新增或撤回、有差异的表述或证据继续进入原流程。分片可见性、候选落盘、旧计划、原话退出判据及生命周期开关未改。

On `2980856`, an omitted OPEN item carried for later segments reached merge as an unchanged host copy. Its source watermark and revision advanced, so an attempted reversal failed on revision before the superseded-field check. The original 456/457 integration result and direct-parent comparison stand. The unchanged correction file reproduced the same failure on `86bb971` at 2/3.

After source and constraint revalidation, ordinary publication excludes a carried obligation only when the full item equals the frozen host copy and no explicit constraint edit targets it. This applies to plans with the new host evidence. Prior-segment updates and changed evidence remain eligible. No changes to segment input, checkpoints, older plans, raw exit or lifecycle checks.

## 程序证据 / Correctness

- [既有断言](../../../../test_case/offline/issue145/wp6-correction.test.ts#L210)未改，修后 3/3。原提案经前向核验后按 `MEMORY_SUPERSEDED_FIELD` 拒绝，后续重启与回读通过。 / The original assertion remains intact. All three cases passed, including the expected superseded-field rejection after forward checking and the subsequent restart.
- [新增故障夹具](../../../../test_case/offline/issue145/merge-omission.test.ts)在末候选落盘后报错，重开同域后复用原响应。修前真实记录版本 2→3、来源序号 6→31。修后完整原项不变，后片可见，无额外摘要请求。另一事项首片的有据约束和新摘要在末片省略后仍发布。 / The new fault fixture fails after final candidate persistence and reopens the same store. Before the fix, revision advanced from 2 to 3 and source sequence from 6 to 31. Afterward the item remained identical and visible in the next segment with zero summary redispatch. An earlier supported constraint and summary on another item survived final omission.

## 已停轨迹 / Stopped runs

对 `2980856` 的各臂逐个校验停机清单、journal 链、CAS 及恢复比对。每个已提交工作记忆周期在独立 Store 副本从保存末候选的帧恢复，调用修后 `maintain` 发布，禁止模型派发。逐一核对末候选与发布候选引用、覆盖事件、承诺、投影、全量事项版本与内容，以及两份投影在同一 Store 渲染的记忆头。源 journal 摘要前后相同。

Each stopped export passed manifest, journal, CAS and saved restoration checks. For every committed ordinary cycle a separate Store copy resumed at its final candidate checkpoint. The revised `maintain` published with dispatch disabled. Comparisons covered final and published candidate references, covered events, commitments, projections, all item revisions and contents, and the two headers rendered in the same Store. Original journal hashes remained unchanged.

| 轨迹 / Run | 发布帧 / Publication frames | 等价 / Equal | 私有日志 SHA-256 前缀 / Log prefix |
| --- | --- | --- | --- |
| P24 TO | 144, 280, 363, 514 | 4/4 | `6d6c29ca5b6b` |
| P25 T3UE | 131, 313, 747 | 3/3 | `5affc7abe6e7` |
| P26w T1 | 181 | 1/1 | `57e22a0c6b4c` |
| P26w T4 | 121, 217, 307, 380, 639 | 5/5 | `2d5720a37c45` |

13/13 次发布等价，39 项候选均未触发新过滤，45 项次权威记录一致。上述旧实测判读不变。P24 周期 302、P25 周期 334 在发布前截断，未重试。无新模型生成、线上重启或新增语义验收。

All 13 publications matched. None of 39 candidate appearances triggered the filter. All 45 authoritative item appearances matched. The earlier assessment stands. P24 cycle 302 and P25 cycle 334 truncated before publication and were not retried. No fresh provider generation, live restart or new semantic acceptance.

定向 35/35，含直接复跑 4 项，跳过 0。专用 socket PG 已核验并停机。类型、格式与文档检查通过。 / Targeted tests passed 35/35 including the four direct reruns. Zero skips. Verified and stopped the dedicated socket-only PG cluster. Type, format and docs checks passed.

```sh
node --import tsx --test --test-concurrency=2 test_case/offline/issue145/{merge-omission,wp6-correction}.test.ts
CI=true bash .local/t4-closeout/pg.sh node --import tsx --test --test-concurrency=1 test_case/offline/issue145/{merge-omission,wp6-correction,merge-summary,closeout-to-scope,closeout-t4,closeout-feedback}.test.ts test_case/offline/issue144/{legacy-authority-recovery,stale-publication}.test.ts
node --import tsx .local/summary-revision/pub.ts <stopped-arm>
npm run check
./node_modules/.bin/prettier --check src/pi_secretary/src/memory-summary.ts test_case/offline/issue145/merge-omission.test.ts
npm run docs:check
```

私有 SHA-256 前缀 / Private SHA-256 prefixes · pre.tap `51ce896cce6f` · pre2.tap `34ff448cd59a` · after.tap `05ed9f8b7f07` · pub.ts `52fb0f88727c` · read.mjs `c5d93770dfbb` · copy.ts `f2a1f68134a7` · reg.tap `561f4622ee97`
