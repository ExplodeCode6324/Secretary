# #145 P29w T1 · 同一纠正在两个现行字段的采用 / One correction in two current fields

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §§3、5–8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [P29w](merge-interpretation.md) · [P16](closeout-p16-t1.md)

## 首错与重放 / Failure and replay

只读 P29w T1 停机导出。私有临时副本重放 305 帧（末摘要 `1cd84e751763`），按已保存选源、实读和候选复核五条原提案。World 事件 96 的完整更正与被替代原件只有 240→190 这一处差异。原有义务范围是历史身份，现行约束中仍有旧值才是本次缺陷。

A private copy of the stopped export replayed all 305 journal frames. The five saved proposals were checked against their original selections and reads. The authenticated World pair differed by one number. The original obligation retains historical wording for identity. A current constraint still carried the obsolete weight.

| 请求 / Request | 发布 / Publication | 原结果与复验 / Original outcome and replay |
| --- | --- | --- |
| 173 | 177 | 约束值虽为引文子串，却夹带 World 操作，仍为 `INVALID_MEMORY_CHANGE`。同组摘要另删了“为”，旧键已占用，单独验为 `UNSOURCED_PATCH`。 / A literal constraint replacement included a forbidden World operation. The second proposal shared the key and also deleted an undeclared character. Both fail validation independently. |
| 187 | 191 → 219 | 同一 finding 转待决，前向确认，仅摘要改数，事项 v3。 / Same finding, confirmed forward check, summary only. |
| 287、301 | 292、305 | 原版无新增写入。两次均显式指定当前约束第 0 项，值含引文没有的“为”，但仅替换单个数字。新版来源、完整前像、版本、范围及原键比对均通过。 / Neither wrote. Both preserved a character absent from the quote and changed only the number. Both now pass source validation and match the v3 element, scope and original key. |

回放没有发布、补判前向或改写历史。实模问前仍只采用摘要。 / The replay performed no publication or retrospective forward judgment. The live pre-question result remains summary-only.

## 修正边界 / Change boundary

- [来源](../../../../src/pi_secretary/src/alignment-evidence.ts)与[替换校验](../../../../src/pi_secretary/src/alignment-summary.ts)将既有摘要的单词校验用于指定索引的约束。此路径须有完整有效 Master World 引文、同主体同谓词同主题的被替代原件及唯一单词变化。逐字保留其余字符。显式替换范围与原件推导结果必须一致。无跨字段搜索替换，未扩大 decisions、普通 v5 或 World 写权限。
- [身份与发布](../../../../src/pi_secretary/src/alignment-authority.ts)保留首个 finding 的原键。只有原更正已采用且有回执、同目标同范围、同一完整引文及同一认证变化，另一字段才使用由原键和字段派生的独立身份。校验当前版本及前像，经新一轮完整前向后沿原 v2 写入。重启重验两个身份。重复提案、相同字段换索引和改写理由不会获得新键。各回执独立保护已替代前像。
- [发现提示](../../../../src/pi_secretary/src/alignment-judgment.ts)仅在有事项且读到完整有权替代事实时，明确事项不带 World 操作、优先约束、取得新版后再修摘要。同一响应两条旧版提案不会自动重基。只有一条有效提案时，另一处仍需后续发现。合并前新实模结果在本包为 `NOT_TESTED`。

The linked substitution check now covers an explicitly indexed constraint. It requires the complete authoritative quote, a matching superseded Master fact and one unique changed word. All other bytes must survive, including when the model names a span. No automatic search across fields. Decisions, ordinary v5 and World admission retain their existing permissions.

The first finding retains its original key. Only after adoption with a receipt can the same verified substitution on the same target, scope and full quote receive a key for the other field. It needs a current revision, exact preimage and separate complete forward proof before the shared v2 write. The receipts protect both fields. Changing an index or reason alone confers no additional identity.

Guidance is limited to discovery with items and a complete authoritative replacement. It prioritizes constraints and asks for a fresh revision before a summary repair. Two proposals on the same old revision cannot be automatically rebased. A missing second proposal still requires rediscovery. Fresh live behavior remains `NOT_TESTED` in this package.

## 离线回归 / Offline checks

[夹具 / Fixture](../../../../test_case/offline/issue145/merge-consistency.test.ts) · 新建隔离域，模拟判断，真实 owner 更正、宿主轮转、重启、前向、回执与头部。 / Isolated domains with scripted judgments, real owner edits, host rotation, restart, forward checks, receipts and header rows.

| 范围 / Scope | 通过 / Total | SHA-256 前缀 / Prefix |
| --- | ---: | --- |
| 旧版首跑，夹具漏做 NFKC / Original first run, missing NFKC in test | 0/3 | `891fe118de64` |
| 修正夹具后旧版 / Corrected fixture against original `b8d1268` | 0/3 | `567274056cbc` |
| 原提案验证回放 / Replay, expected dispositions | 5/5 | `375faef14643` |
| 初版定向 / Initial targeted run | 42/42 | `9f21d1f85c4a` |
| 最终定向 / Final targeted run | 59/59 | `7fbd3c3ec8fc` |

两种采用顺序、越权、重复、目标重定向、过期版本、额外文本、冲突否决及旧值逆转守卫分别检查。类型检查首轮发现夹具未区分头部截断形式，已补类型收窄。最终零跳过。各组有重叠，未启动旧库或派发模型。 / Covered both field orders, mixed authority, duplicates, redirection, stale versions, collateral edits, forward supersession and reversal guards. The test now narrows the truncated header variant after an initial type error. Zero skips in the final run. Runs overlap. No old database start or model dispatch.

```sh
node --import tsx .local/merge-consistency/replay.mjs
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=2 \
  test_case/offline/issue145/{merge-consistency,closeout-t1,closeout-p16-t1,wp6-response,wp6-summary,wp6-correction,wp3-authority}.test.ts \
  test_case/offline/issue144/authority-natural.test.ts
npm run check
npx prettier --check src/pi_secretary/src/alignment-{summary,evidence,authority,judgment}.ts test_case/offline/issue145/merge-consistency.test.ts
npm run docs:check
git diff --cached --check
```
