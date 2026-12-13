# #145 P17 · 普通维护反馈 / Ordinary maintenance feedback

2026-12-13 HKT · [§8](../../fix_20261212_issue145_consciousness_alignment.md) · [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [P17 首错与对照 / First failures and controls](closeout-retry-cause.md)

## 范围 / Scope

[摘要器](../../../../src/pi_secretary/src/summary.ts) 只在新普通维护计划中冻结提示摘要，沿用进度对象的完整性检查，恢复时另核对提示摘要。新增字段和已有事项 ID 先通过原结构检查。若模型结果中该 ID 唯一且其约束数组缺少完全相同的字符串，在该分片的失败检查点记一个标记。下次请求的 `previous_error` 给出定长 250 个 ASCII 字符的说明，保留错误码，不包含事项、原文或模型返回值。后续结果重新判定。旧计划、Settings、正常请求、系统提示、错误事件、512 字符预算、调度与重试上限保持原状。未代填约束或变更授权与退出条件。今后修改提示时须保留对已冻结摘要的处理。

[Summary](../../../../src/pi_secretary/src/summary.ts) freezes a guidance digest only for new ordinary plans. Resume checks that digest alongside the stored progress integrity check. After addition fields and existing IDs pass structural checks, a unique returned item whose array lacks the exact string triggers one checkpoint flag. The next request for that segment receives a fixed 250-character ASCII `previous_error` including the code, without any item data, source text or model values. Each response determines the next flag anew. Old plans, Settings, regular requests, system text, error events, the 512-character reserve and retry schedule remain unchanged. The host supplies no constraint values. Authority and exit conditions are unchanged. Future wording changes must account for frozen digests.

## 回放 / Replay

只读核验 1,136 个文件、513 帧及 37 对请求响应。每例复制对象及截至 459、494、506 的相应日志至独立临时 Store，禁网回放 463、498、510，顺序传递失败检查点。三组各 11 例，共 33/33 符合预期。旧计划在新代码下三次系统文本、用户正文和输出上限逐一吻合。另从冻结材料分别用 `85339aba`（至 `03089453` 产品相同）和本次版本新建计划，除时间、提示摘要外一致。与最初 `5413fdf3` 的范围字段及系统尾注差异已存在。

Read-only validation covered 1,136 files, 513 frames and 37 request/response pairs. Each trial copied objects and the journal through 459, 494 or 506 to a separate temporary Store. Offline replay carried the previous failure checkpoint forward. All 33 checks matched expectations across three groups of 11. Under the new code the old plan reproduced all three system texts, user bodies and output caps. Fresh plans from the frozen material on `85339aba` (product unchanged through `03089453`) and this revision matched except for creation time and the guidance digest. Host scopes and the system suffix already differed from the original `5413fdf3`.

| 新建计划 / Fresh plans | 修复前后流内输入估算 / Stream input estimate before → after | 可用 / Usable | 差异 / Difference |
| --- | --- | --- | --- |
| 463 | 16,540 → 16,540 | 58,163 | 无 / None |
| 498 | 16,547 → 16,547 | 54,067 | 无 / None |
| 510 | 16,549 → 16,603 | 54,067 | 仅 / Only `previous_error` |

三组都重现一次截断、两次拒绝。两份完整回包各做四个对照。只补事项列表通过分片、来源重验与合并探针；只补来源 ID 仍拒绝；补列表但伪造引文仍拒绝；补列表去掉新增回执则合并仍未决。流内估算与历史提供商计数分列。未接触活库，未派发模型。真实新回复及完整周期为 `NOT_TESTED`。

Each group reproduced one truncation and two rejections. For each complete reply, mirroring alone passed segment, authority revalidation and merge probes. Adding only the source ID or mirroring with a forged quote failed. Mirroring without the addition receipt left the merge unresolved. Stream estimates are separate from historical provider counts. No live store or provider access. Fresh live responses and whole-cycle recovery remain `NOT_TESTED` here.

## 程序回归 / Correctness

[新夹具](../../../../test_case/offline/issue145/closeout-feedback.test.ts) 在修改前仅见通用错误码，按预期失败。重启后提示生效，伪造引文仍失败且清除提示，两次失败均无覆盖推进或退出证明，合法修正后才提交。夹具首次将第二次等待误设过短，改到实际到期之后。类型检查首次报 TS2339，补用户消息类型断言。回放初版误比上次与本次尝试计数、旧基线和新计划的范围字段，已按各自入口校验。

The [fixture](../../../../test_case/offline/issue145/closeout-feedback.test.ts) first failed on the original generic error. After restart, the hint appeared. A forged quote still failed and cleared the hint. Neither failure advanced coverage or proved exit. Only a valid correction committed. The first fixture clock advance for the second retry was too short and was corrected to pass the persisted due time. TS2339 was fixed by asserting the user role. Initial replay comparisons conflated pre-dispatch attempt counts and baseline scope fields with fresh plans. Each is now checked at its own entry point.

- `node_modules/.bin/tsx --test --test-concurrency=3 test_case/offline/issue145/closeout-{feedback,t4}.test.ts test_case/offline/issue144/{authority-natural,legacy-authority-recovery}.test.ts test_case/offline/issue93/summary-budget.test.ts` · 38/38
- `node_modules/.bin/tsx --test test_case/offline/issue145/closeout-feedback.test.ts` · 2/2 after the type assertion
- `npm run check` · PASS · Prettier (2 TypeScript files) · PASS
