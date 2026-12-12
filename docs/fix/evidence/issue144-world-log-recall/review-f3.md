# F3 发布失效恢复 / Publication-stale recovery

## 范围与处理 / Scope and disposition

独立实施复核 F3 指出：补充来源或约束授权在最终候选保存后失效，旧任务进入 FAILED 并不断复用同一候选，最终耗尽重试后阻塞普通维护。此包修复正常维护及受影响的 Settings 发布/显式重试路径；无新权威写入者、外部模型请求、部署或完整 benchmark。

Independent review F3 found that a supplemental source or constraint authority becoming stale after final-candidate persistence left the same candidate retrying until a terminal FAILED owner blocked ordinary maintenance. This package fixes ordinary maintenance and the affected Settings publication/explicit-retry paths. It introduces no new authority writer, provider requests, deployment, or full benchmark.

- 普通维护仅对已确认的 `SUPPLEMENT_PUBLICATION_STALE` / `SUMMARY_CONSTRAINT_AUTHORITY_STALE` 结束为 STALE，同时更新原 MaintenanceCycle。候选、分段计划、补充选择及首错均保留。原周期无退出证明；后续正常维护重新冻结当前来源，完成同一原始来源义务后才将旧周期 SUPERSEDED。既有无进展冷却限制故障重试，不限制正常进展的总次数。
- Ordinary maintenance ends a proven publication-stale owner as STALE and updates its MaintenanceCycle atomically. Saved candidates, segment plans, selections and first errors remain intact. The old cycle has no exit proof; later maintenance freezes current sources, and only a completed replacement covering the same raw identities supersedes it. The existing no-progress cooldown throttles failures without imposing a total normal-progress retry cap.
- 旧版已耗尽重试但保存了最终候选的 stale FAILED 任务，经正常 due/resume 入口重新校验。此只读候选校验不增加已达上限的 retry_round，也不重派已成功摘要；确认失效后释放旧 owner。
- A pre-fix FAILED stale owner with a saved final candidate is revalidated through the normal due/resume path, including exhausted retries. This saved-candidate check does not increment an exhausted retry round or redispatch a successful summary; proven staleness releases that owner.
- 来源缺失、损坏或临时读取失败不是失效证明。补充读取使用 `SUPPLEMENT_REQUIRED_UNAVAILABLE` 并保留 FAILED 恢复路径；F1 包对应区分 `SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE`。修复原件后复用已保存候选。
- Missing/corrupt/transiently unavailable originals are not proof of stale authority. Supplemental reads report `SUPPLEMENT_REQUIRED_UNAVAILABLE` and retain FAILED recovery; the coordinated F1 package distinguishes `SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE`. Restored originals resume the saved candidate.
- Settings 在异步上下文准备后、原子 APPLIED 提交前再次校验来源、约束权威和当前记忆/上下文基线。已确认失效或基线冲突进入 FAILED，而非反复保留旧候选的 BLOCKED；已有显式重试同时重建 source/candidate 及对应 supplement 选择。旧 CAS 与 journal 证据保留，审批和已成功提取的恢复语义不变。
- After asynchronous context preparation, Settings revalidates sources, constraint authority and the current memory/context baseline immediately before atomic APPLIED publication. Proven staleness/base conflict becomes FAILED rather than a BLOCKED replay of the old candidate. The existing explicit retry rebuilds source/candidate and their supplemental selection together. Prior CAS/journal evidence, approval boundaries and successful-extraction recovery semantics remain intact.

## 正常入口证据 / Normal-entry evidence

新增 `test_case/offline/issue144/stale-publication.test.ts`，7 个离线 fixture 用例全部通过：

The new `test_case/offline/issue144/stale-publication.test.ts` passes seven offline fixture cases:

1. 候选保存后 World 更正；拒绝旧发布，跨重启处理旧版终止 FAILED，冷却后新周期完成并以相同原始身份产生退出证明。
2. 候选保存后 World 撤回；旧候选、选择和周期保留，新选择排除撤回事实，完成后才替代旧周期。
3. 必要原件 missing_cas；保持 FAILED，修复后不重派摘要，原候选恢复完成。
4. 必要原件临时 EIO；相同保留/恢复行为，不伪装为 STALE。
5. Settings 等待上下文准备时 World 更正；旧指令与活动上下文不变，显式重试重新选择并 APPLIED。
6. Settings 等待期间当前记忆基线改变；同样拒绝旧发布，显式重试恢复。
7. 未选择 World 补充的当前 Master 约束，在候选保存后变为已被替代的 World 证据；实际 `SUMMARY_CONSTRAINT_AUTHORITY_STALE` 路径不写当前约束或退出证明。

1. World correction after candidate persistence rejects the old publication; restart handles a pre-fix terminal FAILED owner; a fresh cycle completes after cooldown and proves the same raw identities.
2. World retraction preserves the old candidate/selection/cycle, excludes the withdrawn fact from the new effective selection and supersedes only after completion.
3. A missing original stays FAILED; restoration completes using the saved candidate with no repeated summary call.
4. Transient original-read EIO has the same recovery and is not mislabeled STALE.
5. World correction during awaited Settings context preparation leaves instructions/active context unchanged; explicit retry reselects and reaches APPLIED.
6. A current-memory baseline change during the Settings await rejects stale publication and recovers on explicit retry.
7. A current-Master constraint with no selected World supplement becomes superseded World evidence after candidate persistence; the actual constraint-authority STALE path publishes neither that constraint nor an exit proof.

## 首错与局限 / First failures and limits

- 修复前新增前两个测试均失败：实际 FAILED，期望 STALE，错误为 `SUPPLEMENT_PUBLICATION_STALE`。保留 `.local/issue144-wp4/review-f3/first-failure.log`。
- Before the fix, both initial job-level tests failed with actual FAILED versus expected STALE and `SUPPLEMENT_PUBLICATION_STALE`. The original log is retained privately.
- 扩展旧版终止恢复测试首先暴露 retry_round 从 3 增至 4 的合同错误；保留 `legacy-resume-first.log`，随后以只读候选复核不递增重试轮次修复。另一个新测试最初缺少 fixture WorkItem.source_refs，补齐真实已接收来源后通过；未放宽产品断言。
- The expanded legacy terminal-resume test first exposed a retry_round increment from 3 to 4 violating the existing contract (`legacy-resume-first.log` retained); saved-candidate revalidation now preserves the retry round. A separate new fixture initially lacked required WorkItem.source_refs; it was supplied with the real accepted source, without relaxing product assertions.
- 所有用例使用离线 fixture stream；没有真实模型、完整 benchmark、通用记忆能力或生产环境验收结论。源原件本身的主动撤回仍由既有 #147 原件/提取恢复合同处理；本包覆盖 World 事实撤回及授权失效。
- All cases use offline fixture streams. They establish no live-model, full-benchmark, general memory-capability or production acceptance claim. Withdrawal of the primary raw source itself retains the existing #147 raw/extraction recovery contract; this package covers World retraction and authority invalidation.

## 验证命令 / Validation commands

`npm run check`：通过 / PASS。上述相关离线回归 45/45 通过 / Related offline regressions: 45/45 PASS.

```sh
npx tsx --test --test-concurrency=1 \
  test_case/offline/issue144/maintenance.test.ts \
  test_case/offline/issue144/summary-bounds.test.ts \
  test_case/offline/issue144/stale-publication.test.ts \
  test_case/offline/issue147/regression-cycle.test.ts \
  test_case/offline/issue147/regression-recovery.test.ts \
  test_case/offline/issue147/regression-settings.test.ts \
  test_case/offline/issue147/regression-exit.test.ts \
  test_case/offline/issue147/cycle-authority.test.ts
```

日志位于私有 `.local/issue144-wp4/review-f3/`。精确交付提交由调度汇总及回审记录绑定；现行中英维护文档由调度统一同步。

Logs reside in private `.local/issue144-wp4/review-f3/`. The scheduler handoff and re-review bind the exact delivered commit; the scheduler batches current CN/EN maintenance-document updates.
