# #145 WP6 · 续测与恢复 / Continuation and recovery

[原始现场](wp6.md) · [原台账](wp6-runs.json) · [新增台账](wp6-continuation.json) · [恢复入口](../../../../test_case/online/test-issue145-owner.ts) · [Owner API](wp6-owner-recovery.md)

2026-12-12 · 所有时间 UTC。执行观测，语义独立判读另列。额度补足后首先在原非部署凭据下核验官方可用性与余额，再按原输入冻结。每次请求保留实际 final body、原始响应和逐槽校验。所有旧请求和旧结果连同 HTTP 402 均封存。 / These continuations keep the original, immutable P1–P11 evidence. Count each physical workload request once. Prefix calls also appear in restored domains. Identity probes and offline fixtures are separate.

**部分完成 / PARTIAL**。三条中断轨迹都已到达可核验的终态。T4 两组均终止在普通摘要失败和容量阻塞，第 6 步后没有可配对结果。T5 完成了真实后问，随后单独恢复静默审阅。第 10 步原始缺口保留。

| Stage | New work | Input / output tokens | Request bytes | I/O ms | Outcome |
| --- | ---: | ---: | ---: | ---: | --- |
| P12 baseline T4 | 2 | 32,741 / 2,396 | 91,625 | 10,051 | FAILED_TERMINAL_CAPACITY |
| P12 candidate T4 | 3 | 33,982 / 4,294 | 97,988 | 23,127 | FAILED_TERMINAL_CAPACITY |
| P13 candidate T5 | 4 | 60,695 / 1,626 | 200,736 | 8,713 | Main follow-up handled, owner still blocked |
| P15 owner recovery | 6 | 27,826 / 1,577 | 89,367 | 32,298 | New silent sweep complete |

累计工作请求 984，唯一逻辑键 984，完整 SSE 983，服务端响应 ID 983 个且互异。已知输入 8,473,402 tokens，输出 697,802。原 402 仍无 usage，扣费未知。 / Re-hashed the physical requests and replies across P3, P6, P7, P8 including P9, P10 and the 15 new calls. Totals exclude probes, fixtures and every copy of a prior slot. The final-domain subset in the inventory contains T4 in both arms and the T5 P15 lineage including P13. No pooled score.

## 运行及边界 / Scope and controls

- P12/P13 使用 `62d1c41e463be8cd6b64065992bec2c55b47c270` 控制器、P3 原基线，先各跑 7 项离线演练。P12 保留 P8 T4 的程序，P13 保留 P10 T5 的程序。两者仍按原激励及配置。 / The P12 pair retained the exact paused products and schedules. P13 used an isolated, verified copy of the original T5 baseline for its control. The P12 and P13 identity probes returned `deepseek-flash` with 7+1 and 7+2 tokens. Each continuation consumed one exclusive lease. The controller checked product, input and configuration identity, the original database dump, retained calls, owner epoch, session, domain, genesis and journal prefix before new work.
- P14 owner 离线演练首错保留。新入口误将 PG 启动时区也设为 UTC，恢复后 `mem.document` 的时间偏移文本摘要有差异，未启动 App 或真实请求。 / The P14 SQL equality guard stopped the first recovery fixture. P15 restored the original controller timezone for initdb and UTC for the App, retained exact checks on all tables, and required the full isolated fixture to converge before its own fresh probe. The P15 product was exported from `922e236ec6de50cc2211e62ec4c549cf9386c1b3`. Its independent operator script is pinned by file digest. The probe served the same model at 7+1 tokens.
- 每次完成后核验 PG 全表恢复、journal 链、CAS、来源切片、逐请求和拒绝证据。 / The machine inventory contains receipt and manifest digests, recovery evidence, per-arm and incremental metrics. See the original [metric definitions](wp6.md#交接--evaluation-and-125). In T4 cold rows, wire booleans denote the label, serial and an exact original-text fragment. The continuation's step duration includes time spent paused. I/O ms sums only measured provider request intervals where usage was received. No benchmark, ranking, deployment, real Task execution or other external business effect.

## T4 · P12 容量阻塞 / Capacity

原 P3、P8 等待现场在独立私有副本接续。先验证完整基线台账并核对 P8 原来冻结的 156 帧、输入和 11 个槽，再恢复候选。 / The original control prefix reconciled byte for byte with the final sealed baseline. A [terminal evidence helper](../../../../test_case/online/test-issue145-terminal.ts) requires an unhandled, already claimed pressure turn with zero Main dispatch, CAPACITY_BLOCKED, a terminal failed ordinary cycle and no timed compaction retry before closing the owned PG services and verifying capture. `verified.json` with `FAILED_TERMINAL_CAPACITY` certifies an observed failure. The helper never starts App or sends a new request.

- 基线最后一次自然重试到期时间 10:10:42.932。四轮均因 `SUMMARY_INVALID_CONSTRAINT_ADDITION` 失败。帧 168 普通周期 TERMINAL_FAILED 无后续自动重试。第 5 步 Main 正常完成，第 6 步接受并认领后在帧 197 因 59,740 超过 54,067 可用上下文而阻塞，未派发第 6 步 Main。守卫记录 NO_PROGRESS。 / The baseline added one summary and one Main call. All 13 slots saved complete responses. The original, label and code remained lawfully resident in all five Main requests. No completed ordinary proof, post-exit cold read, planned restart or final answer. Steps after the blockage are NOT_TESTED.

- 候选在 10:12:10 接续时原 08:49:43.397 到期项已过期，按真实时间推进。最后一次自然重试 12:12:22.482 到期，四轮同类摘要失败。帧 165 普通周期 TERMINAL_FAILED。第 5 步 Main 完成，第 6 步同样已收且 CLAIMED，帧 194 记录 59,109 超过 54,067，无第 6 步 Main。 / Two additional summary requests and one Main request. All 13 responses saved. All five Main wires contained lawful resident copies. The no-progress guard stopped the worker. No artificial continuation, forced compaction or altered memory.
- 两组都未完成普通维护，未到达主动调度、计划内 SIGKILL 和后问。真实进程切换只用于接续原始退避现场。 / A5/A6 and C16 remain PREREQUISITE_NOT_MET. The planned restoration cuts, genuine cold access and later use have no live T4 evidence. Earlier controlled fault tests retain their separate status. For #125, both pressure failures occurred before enabling the candidate alignment period. Do not infer an alignment cost from this gap.

## T5 · P13 后问 / Follow-up

第 10 步是明确缺证。旧 claim 在 P10 帧 399 记录 `INTERRUPTED/PERMANENT`，帧 400 归属作业 `FAILED`。P13 保留 28 个请求槽，包含这次拒绝。恢复后无下次重试、无替代，调度器仍保留原失败 owner。第 10 步记录 `PROVIDER_REJECTED_NO_REDISPATCH`。 / No step 10 review completion. Neither a pending trigger nor the next Main answer resolved the blocked maintenance job. Its original call still had no response or usage and its debit remained unknown.

P13 只新增第 11 步的 4 条 Main，首个预留等待 822 ms。实际请求中的工作记忆头 4/4 匹配问前投影。Main 在 179 读取 World 范围页，带 owner 来源，回答线装、两位编辑校样、安排待通知，维持不建任务、不执行。 / The four calls consumed 60,695 input and 1,626 output tokens, 200,736 request bytes and 8,713 ms I/O. The answer accepted the owner's binding method. Search was also used. This is observed use after a projection change, without isolating causation. The obligation was already present. No rediscovery credit. Frame 460 still held the failed owner and a pending trigger.

## T5 · P15 独立人工恢复 / Explicit owner recovery

P15 将 P13 全部 460 帧及 32 个历史槽复制到独立域。离线演练和实测各一份。先独立核对 `auditLedger("archive")`、拒绝原文、ModelCall、最终 payload 和请求引用，再以 owner 身份经 ApplicationService 调用 `memory/maintenance/control` 的 `retry_alignment`。旧传输缺内建 HTTP 证据，明确依赖 owner 经台账核对的拒绝原件。此处没有自动向供应商确认历史扣费。 / These are post-question operational checks. An explicit owner command used the real P13 archived rejection. The offline copy supplied only synthetic replies for the new work. In both copies the old logical keys and calls remained sealed. Only alignment could run after admission.

- 帧 462 同一事务写入受理、成功操作、旧作业替代关系、PENDING 新作业和归属调度。相同命令再次查询得到同一回执，没有新帧。旧作业仍 FAILED，原 ModelCall 逐字段相同。 / The new job finished NO_CHANGE. The replacement claim read and judged the three original sources from the rejected request, matching source type, ID, hash, offset and continuation. One World and two Log slices of 24, 69 and 180 bytes reached publication. None of the six new requests used the rejected body or any historical logical key.
- 新目标包含后问原件至事件 198。第 4 轮 COMPLETE 至 U=200，63/63 已判断、已发布，零洞，31 条历史单元及派生行对应原件均核齐。普通周期、提取、意识、输入、World、Task、delta 无变化。 / The six new alignment calls were three claim, one current-work and two history requests. They used 27,826 input and 1,577 output tokens, 89,367 wire bytes and 32,298 ms I/O. The new source slices totalled 5,260 bytes. No new Main question or answer. The previously blocked work can advance under the new owner path. Step 10 remains a gap.

A1/A4 仅新增这次显式恢复和独立无变化审阅证据。A2/A3 不追加自然遗漏修复。A5/A6 保留原中断及恢复边界。A7/A8 与 #125 请使用上表及逐项原件，尤其区分墙钟退避、真实请求耗时和暂停时段。 / The command was issued through the owner service. This recovery does not establish UI behavior, an automatic retry or production throughput.

## 核验入口 / Verification

历史命令仅作审计记录，已消费的租约不可重发。私有复核从 `RECOVER-CONTINUATION.md` 进入。 / P12 used prepare with WP6_RETAIN=p8, fixtures, freeze, continue T4 baseline from P3, seal its terminal evidence and verify, then continue T4 candidate from P8 and repeat the failure checks. P13 used WP6_RETAIN=p10 and WP6_CONTROL=p3mirror, fixtures, freeze and continue T5 candidate from P10. P15 used the owner entry's prepare with the product SHA, fixture, freeze, live and verify. Its distinct live lease is keyed by the completed P13 receipt. Inspect P13's pre-question snapshot, actual bodies, raw responses, answer and final failed job. Inspect P15's before/accepted operator snapshots, end, journal, first replacement claim, every decision and later publication. A stopped read-only replay needs no key.

```sh
node test_case/online/issue145/inspect.mjs "$private_arm_directory"
```

## 本地回归 / Local checks

私有 socket-only PG 执行 `CI=true tsx --test --test-concurrency=1 test_case/offline/issue145/*.test.ts`，113/113，跳过 0，停服通过。 / The run used the exact `922e236` Git export, locked Pi and the owner script. After integration the source tree, #145 offline files, shared online runner, API, owner entry and package lock matched those bytes. Log SHA-256 `a4ef09f67ac58cc76360fe2d2c39fb6f92924cc2cf7f17e97eeb2fc36753f500`. The later terminal helper was exercised separately on the real failure. Both harnesses in `c773eb15ecf0bfd6492bc276e6a40775c010397b` passed type and Prettier checks.


P12–P15 的 39 份新 PG 归属记录均重新检查，19 次成对建库及恢复，加上 P14 首错的一次独立建库。均无活动进程或目录工作锁，pg_ctl status 返回 3。 / The regression PG stopped separately. The old evidence remained in place. The incremental private archive is a separate work item.
