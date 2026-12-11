# Issue #147 独立实施复核 / Independent implementation review

[中文计划](../../fix_20261211_issue147_maintenance_cycle.md) · [English plan](../../fix_20261211_issue147_maintenance_cycle.en.md) · [实施记录 / Implementation](implementation.md) · [真实模型验证 / Live verification](live-verification.md)

## R1 · CHANGES_REQUIRED

本机 Claude Code 独立只读复核了干净检出的 `18b00db6de111f8f24a74bb4243e92e89020dee6`。基线为 `6b26b4c9a97e101fd5085357649ac771eba8a128`，目标分支 `main`。复核覆盖实际实现、批准的计划、回归用例、CI 配置及已记录的定向真实验证回执。复核者未执行测试、未发送模型请求。

Local Claude Code independently reviewed the clean checkout at `18b00db6de111f8f24a74bb4243e92e89020dee6`, against baseline `6b26b4c9a97e101fd5085357649ac771eba8a128` and targeting `main`. The read-only review covered implementation, the approved plan, regression cases, CI configuration and the recorded focused live evidence. The reviewer ran no tests or model requests.

| 发现 / Finding | 处置 / Disposition |
| --- | --- |
| **M1 · 阻塞 / Required**。`input-projection.ts` 每次投影重新遍历 v2 前序回执链，普通裁剪会重复调用。单条覆盖缓存超过 256 条后，遍历可能反复淘汰下一次所需的旧项。退出结果仍正确，长期运行时验证开销持续增长，未达到计划 R1 B2。Projection repeatedly traverses v2 receipt ancestry. Beyond 256 entries, the individual coverage cache can repeatedly evict entries needed by the next traversal. Exit decisions stay correct while verification cost grows over a long-lived domain. | **采纳，已有定向复测 / Accepted, focused retest recorded**。Codex 缓存最多八个回执头的已认证累计退出集合，冷启动恢复一次完整链，新回执沿用父回执集合并验证自身覆盖。缓存仅保留回执头的集合。新增超过 256 条回执的确定性回归。Codex caches up to eight authenticated cumulative exit sets for receipt heads. A cold read rebuilds ancestry once, and a new head inherits the authenticated parent set and verifies its own coverage. The cache stores head sets only. A new deterministic regression covers ancestry beyond 256 receipts. |
| **m1 · 建议修正 / Should fix**。`memory-summary.ts` 在摘要 job 已记为 `SUMMARIZING` 后、进入失败处理前冻结来源。冻结失败可能使任务重复报错，首错与退避未落盘。Source freezing can throw after a summary enters `SUMMARIZING` and before its failure handling, allowing the same job to fail repeatedly without a durable first error or retry decision. | **采纳，已有定向复测 / Accepted, focused retest recorded**。Sol 将来源冻结纳入摘要异常处理；冻结失败会持久记录首错和来源完整性阻塞，等待核验恢复。新增两条定向故障用例，复测 2/2。Sol moved source freezing under summary exception handling, recording the first failure and source-integrity blocker pending verified restoration. Both new focused fault tests passed. |
| **m2 · 建议修正 / Should fix**。`maintenance-diagnostics.ts` 的注释低估查询成本。处理边界会核验已完成周期的证明，返回的周期还会核验对应来源。The maintenance diagnostics comment understated query cost. Processing-boundary construction verifies completed proofs, and returned cycles also verify their sources. | **采纳，已更新注释 / Accepted, comment corrected**。Codex 明确区分增量 journal 投影与查询时 CAS 完整性核验。Codex clarified the incremental journal projection and per-query CAS integrity verification. |

复核者还给出三项非阻塞优化建议，分别是将短消息合并打包、通过序号直接访问 journal 帧，以及减少 Settings 中的保守保留。Reviewer suggestions on packing short messages, sequence-indexed journal frame lookup and less conservative Settings retention were optional.

## 复测范围与流程 / Retest scope and gates

M1 首次定向复测由调度者运行 [projection-chain.test.ts](../../../../test_case/offline/issue147/projection-chain.test.ts)，单项通过，用时 11.75 秒。320 条已发布回执的首次投影读取 320 份覆盖快照，随后五次热投影每次只读取一条回执头、零份覆盖快照。第 321 条回执读取两条回执和一份覆盖快照。重启后首次读取 321 份覆盖快照，再次投影为零份。即使后续每个保留窗口都包含最早已退出 Input，历史退出仍生效。与退出和诊断用例合跑 13/13 通过，用时 30.84 秒。

The coordinator's first focused [projection-chain test](../../../../test_case/offline/issue147/projection-chain.test.ts) passed in 11.75 seconds. The cold projection read 320 coverage snapshots for 320 published receipts. Each of five warm projections read one head receipt and zero coverage snapshots. The 321st head required two receipt reads and one coverage snapshot. After reopening, the first read processed 321 coverage snapshots and the next read processed none. The earliest exit remained effective even though every subsequent retention window included that Input. The combined projection-chain, exit and diagnostics run passed 13/13 in 30.84 seconds.

复核确认此前证据涵盖完整周期与退出资格、最终同帧提交、来源空洞、重启复用、来源撤回与修复、约束上限、兼容性及只读诊断。补丁须完成定向正确性复测并提交新的准确 SHA 供独立回审。本轮修订无需重新派发模型请求。此前四场景真实模型证据仍绑定 `c8571a3649ac2cf1d4da537efc157347280f7e49`，使用 42/96 次调用。修订后的摘要冻结、普通周期、重试、来源撤回及恢复回归 31/31 通过（41.59 秒），TypeScript 检查通过；独立回审、PR 与准确 HEAD CI 待完成。完整 benchmark 为 `NOT_RUN_BY_MASTER_SCOPE`。

The reviewer confirmed existing evidence for per-source completion and exits, atomic proof publication, earlier source holes, restart reuse, withdrawal and repair, authority caps, compatibility and read-only diagnostics. The correction requires focused correctness retesting and independent re-review on its exact SHA. This round requires no additional provider dispatch. The prior four-scenario live evidence remains tied to `c8571a3649ac2cf1d4da537efc157347280f7e49` and used 42/96 calls. The corrected summary-freeze, ordinary-cycle, retry, withdrawal and recovery suite passed 31/31 in 41.59 seconds, and TypeScript checks passed. Independent re-review, PR creation and exact-HEAD CI remain pending. Full benchmark status is `NOT_RUN_BY_MASTER_SCOPE`.
