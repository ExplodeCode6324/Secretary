# #144 E 索引隔离修正 / E index-isolation correction

2026-12-12 · `codex/issue144-world-log-recall` → `main` · Product lineage fix: `d67c2946b1218449bc8aa5da797b528e091be7bc` (separate executor). [Harness](harness.md) · [Preserved live failures](live-verification.md).

## 原因与边界 / Cause and scope

先前 E 调用 `memorySearch.unavailable()` 只修改进程内状态；正常 admission 的异步 `advance()` 可以恢复索引，`search()` 也会直接读取保留的 PG pool/checkpoint。真实 `r-live-3` 中旧 Master/Task canary 经 Main 搜索结果进入目标摘要的 `source_chunk`，而未进入 `supplemental_context`。该轨迹仍为失败，不能作为独立普通维护原文读取证据。

Previously E only changed the in-memory state with `memorySearch.unavailable()`. Normal admissions could advance the index, and search directly queried the retained pool/checkpoint. In `r-live-3`, old Master/Task canaries reached the owning summary through derived Main search snippets in `source_chunk`, not supplemental original reads. That failure remains preserved and is not independent maintenance acceptance.

本包只修改测试设施、断言与证据；未修改产品、问题文本、原始规则、Task 原文或标准答案。没有真实 provider 请求，没有部署、共享数据库、凭据或网络配置改动。完整 prepare/live 冻结由调度者在合并候选提交后重新执行。

This package changes only the harness, assertions and evidence. Product code, question text, original rules, Task bodies and expected answers are unchanged. No remote provider request, deployment, shared database, credential or network configuration was used. The scheduler must regenerate full preparation/live freezes from the combined committed candidate.

## 实现 / Implementation

- 在独占临时 PG 集群且名称符合 `secretary_test_<32 hex>` 的用例数据库中，用独立连接对 `mem.checkpoint` 持有事务级 `ACCESS EXCLUSIVE` 锁；校验 owned socket/OWNER 标记后才连接。E 的 App 连接使用 PostgreSQL `lock_timeout=100ms`，实际搜索和投影因 SQL lock timeout 返回 `unavailable`。没有替换产品读取器或伪造 readiness。
- A dedicated connection holds a transaction-level `ACCESS EXCLUSIVE` lock on `mem.checkpoint` in the case-owned temporary PG database. The facility verifies its owned socket/OWNER marker and test database name before connecting. E App connections use PostgreSQL `lock_timeout=100ms`; actual search and projection fail unavailable. No product reader is replaced and readiness is not fabricated.
- E 在停用索引前复用 A 已有的非提示性 ACK 原文，通过正常 Main 入口应用已完成维护的原始上下文裁剪。之后核验旧原文标记不在 assembled context，再插入仅 typed detail 持有型号的合成 Task；不直接修改 Consciousness、不强制 compaction。
- E reuses A's existing non-priming ACK verbatim before the outage so normal Main applies qualified raw exit with a ready index. It verifies old original markers are absent, then inserts the synthetic Task whose summary omits its typed detail. It neither seeds Consciousness nor forces compaction.
- 锁横跨 current delta 入库、Main 请求、后续普通维护选择与目标 supplement/summary plan 冻结。记录锁授予、真实查询状态、投影错误、journal 继续前进、owner、冻结引用及输入计划 hash。自动 recall 可以诚实记录 `not_triggered`；独立真实 SQL 探针仍须 `unavailable` 且无 hits，不将未触发伪称失败查询。
- The lock spans current-delta admission/Main, ordinary maintenance selection and target supplement/summary-plan freeze. Receipts record granted locks, real query status, projector error, advancing journal, owner, frozen references and input-plan hash. Automatic recall may truthfully remain `not_triggered`; actual SQL probes must still be unavailable with no hits.
- 在首个目标 summary 的 **pre-dispatch** 检查中，三个来源须已独立完成读取；在锁仍持有时再次验证真实查询和投影失败，然后释放并真实 `catchUp()`。必须得到 `ready` 且 checkpoint ≥ journal 才允许摘要发送，保留正常 raw exit 条件。失败路径释放锁并关闭 App；进程退出会释放数据库连接锁。
- Before the first target summary dispatch, all three source entries must have completed independent reads. While still locked, the harness verifies failed SQL search/projection again, then releases and genuinely catches up to `ready` with checkpoint ≥ journal before dispatch. Cleanup releases the lock and closes App; process termination also releases connection-owned locks.
- 每个 owning CompactionJob→Context→ModelCall 的摘要 payload 都与实际 wire 精确 hash join。旧 Master/Task canary 不得出现于 `source_chunk`、`previous_items` 或其余非 supplemental 字段；两者分别必须被实际 `supplemental_context` 请求消费。跨恢复比较不变的 `.plan`，不错误地要求携带正常演进 candidate 的整个 `progress_ref` 不变；原有 restart 边界引用比较继续保留。
- Every owning CompactionJob→Context→ModelCall summary payload is hash-joined to its actual wire request. Both old original canaries must be absent from raw source, previous items and other non-supplemental fields, and actually consumed through supplemental context. The immutable `.plan` is compared across execution, while its candidate can legitimately advance; existing restart-boundary reference checks remain.

## 首错保留 / Retained development failures

Private case directories remain under `.local/issue144/live-campaign/`; none were overwritten or regraded.

| Local SSE run | First result and correction / 首次结果及修正 |
| --- | --- |
| `check-scenario-r-e-isolation-1` | New absence guard found old Master raw still resident after maintenance completion, before next-entry crop. Reused the existing non-priming normal-entry checkpoint. 新断言发现完成维护尚未等于下一入口已裁剪；复用正常 ACK 入口。 |
| `check-scenario-r-e-isolation-2` | Automatic recall legitimately returned `not_triggered`. Retained that status and separately required actual unavailable SQL probes instead of inventing an automatic search. 保留未触发状态，真实 SQL 探针独立证明不可用。 |
| `check-scenario-r-e-isolation-3` | End-to-end source/outage/recovery succeeded, then overly broad equality rejected legitimate candidate progress inside `progress_ref`. Compared immutable plan hash instead; frozen supplement and restart checks stay strict. 仅纠正进度容器与不变输入计划的区别。 |
| `check-scenario-r-e-isolation-4` | Passed 28 local SSE requests. 随后补充退出前恢复回执断言及 cleanup 的 finally 保证。 |
| `check-scenario-r-e-isolation-5` | Final source passed 28 local SSE requests after those guards and formatting. 最终源代码本地通过；不代表真实模型语义通过。 |

## 验证 / Validation

`npm run check` and `git diff --check` passed. Clean-environment `node --import tsx --test --test-concurrency=1 test_case/offline/issue144/live-harness.test.ts` passed **9/9**, including actual owned PostgreSQL unavailable search/projection across two normal journal admissions, readable/listable originals during the outage, and actual caught-up checkpoint/search after release. The marker witness separately rejects copies in raw delta, previous items and other fields. No skipped PostgreSQL test.

类型检查与 diff 检查通过；harness 单测 **9/9**，其中真实 PG 锁覆盖两次正常 journal admission，证明锁定期间搜索/投影不可用而原文 list/read 继续可用，释放后 checkpoint 与查询真正恢复。没有跳过 PG 回归。

Final local E command / 最终本地命令:

```sh
env -i HOME="$HOME" PATH="$PATH" LANG=C LC_ALL=C node --import tsx test_case/online/test-issue144-live.ts --check-scenario r-e-isolation-5 E
```

- Development source hash / 开发源摘要: `f78354dbf34c1cd4768f70520eadaaee863aa59756118ae6706031c3544a9fdf` (HEAD `d67c294`, harness working changes; **not a committed live freeze**).
- `E/e-index-isolation.json` SHA-256: `e91041972d2c5479b5e4543ee357f233e1d326c0feeadda867b0ab60e3a2f543`.
- At freeze / 冻结时: journal **314**, prior indexed checkpoint **265**, actual SQL `unavailable`, no hits, projector `canceling statement due to lock timeout`; after release / 恢复后: ready checkpoint **314**, partial false.
- Five owner-matched actual summary wires; old Master canary only in supplemental segment 4, Task canary only in supplemental segment 5. Both absent from every raw source/previous-items/other-field witness. 五个 owner 匹配请求，两标记分别仅在补充段 4、5 中出现。
- Three complete ordinary cycle boundaries **51, 85, 141**. Distinct child PIDs, durable extraction response preserved, merged without redispatch, published memory and readable original CAS assertions passed. 三个普通周期完成，独立子进程恢复未重复派发，发布与原文可读性断言通过。
- Owned clusters stopped and per-case readable PG dumps/log receipts retained by the runner; no remote reservations were made. 独占设施已停止，私有 dump/日志保留；没有远程派发。

Final owned source SHA-256 / 本包源文件摘要:

| File | SHA-256 |
| --- | --- |
| `test_case/online/issue144/scenarios.ts` | `2d3dd38284338cb419f6d2a7527dd0beda2169acce58c2cd29538995cf958645` |
| `test_case/online/issue144/facility.ts` | `937a4890e0e8befb8a11c2d5f72ef32bd8796874e984250857d89f75cd59b879` |
| `test_case/online/issue144/transport.ts` | `8a3c79700a0ae149ac3b5435495577144cf5860ed37f5af62d09eadb9624e1a2` |
| `test_case/offline/issue144/live-harness.test.ts` | `fa50ed9b82c7e9b0c541c633f04d4e91e51ce03e1aee096e0302cbd4ff6d6a7f` |

真实 E 重测、完整最终 prepare、独立语义判断及私有 NAS 归档由调度者接续；先前真实失败未撤销。本包不宣布完整 #144 验收、合并、部署或关闭 issue。

The scheduler continues with full final preparation, affected live E rerun, independent semantic review and private NAS archival. Earlier live failures remain failures. This package does not claim complete #144 acceptance, merge, deployment or issue closure.
