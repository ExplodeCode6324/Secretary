# 旧版摘要权限恢复 / Legacy summary authority recovery

## 范围与决定 / Scope and decision

2026-12-12，issue #144 / PR #184，`codex/issue144-world-log-recall` → `main`，实现接续 `44ebc30`。`ci-summary.md` 已保留旧版自然转述失败：原文 `Always retain the amber condition.` 的 v4 合法响应 `Keep the amber requirement in force.` 没有新字段 `constraint_sources`，当前恢复逻辑却按 v5 拒绝。调度复核接受明确重规划所有未完成 v4 候选；不猜测旧模型意图、不伪造权限、不改写旧 prompt 或重新解释旧响应。

This package explicitly retires **all unfinished frozen v4 plans/final candidates** instead of partially guessing which legacy outputs happen to satisfy v5. The original failure remains in `.local/issue144-wp4/ci-summary/legacy-paraphrase-repro.log`. Existing committed v4 history is unchanged. The current v5 `SUMMARY_SYSTEM` literal is byte-identical to `44ebc30`; earlier real-model receipts remain evidence for their own frozen versions, not live acceptance of this recovery delta. No provider/live run or full benchmark was performed; the latter remains non-gating under Master's instruction.

## 实现合同 / Implementation contract

- `assertSummaryAuthorityPolicy` 在 dispatch 前及所有普通/Settings 最终候选发布入口执行。旧版本先校验可读原件，再报告 `SUMMARY_AUTHORITY_POLICY_REPLAN_REQUIRED`；不向旧 prompt 添加新版要求，也不重派已保存响应。新 v5 仍使用当前真实原件、作用域、引文与权限规则，Task、补充材料和推断不升级为 Master 权限。
- 普通维护复用既有 F3 `STALE` 流程。旧 job、plan、candidate、durable response、cycle manifest 与首错保留；旧周期没有退出证明。正常后续维护冻结新 v5 周期，只有它 COMPLETE 并覆盖相同原始身份后，旧周期才 SUPERSEDED。已耗尽重试的旧 FAILED owner 经正常 due 入口检查一次，不增加 retry_round；现有 validation history 保存一次恢复检查标记，防止原件故障形成忙循环。原件修复后可用既有显式 owner retry。
- Settings 的 SUMMARIZING、COMMITTING、REBUILDING 都须满足版本资格，旧候选进入 FAILED，不能自动 APPLIED。现有显式 retry 清除当前 source/candidate/supplement 引用以重新选择并生成 v5，历史 journal/CAS 原件不变；没有修改审批入口。旧版 snapshot alias 不能代替真实 Input 原件。
- 缺失、损坏、临时读取故障先阻塞恢复，不能用“策略升级”掩盖缺失来源。尚未冻结 plan 或 final candidate 的旧 owner 可在原 owner/cycle 上正常选择并冻结 v5，同时更新 policy_id；已 COMMITTED 的旧历史只接续其提取义务，不重新摘要。没有新增累计调用、分段或正常进展配额。

The guard runs before provider dispatch and before publication, including saved-final shortcuts. Ordinary maintenance retains the stale owner and every immutable artifact, then uses the normal fresh-cycle path; only complete replacement coverage authorizes raw exit. An exhausted old owner receives a single policy-recovery check without spending another retry round. Missing/corrupt/unavailable originals stay repairable failures, with the existing explicit retry after repair. Settings fails at each unfinished stage and rebuilds only through its existing explicit retry. Planless owners can freeze a current plan under their original identity; committed old history is not reinterpreted. Current v5 authority and prompt semantics, approval boundaries and ongoing-work limits are unchanged.

## 验证 / Validation

The new `legacy-authority-recovery.test.ts` freezes the exact v4 system from `14c8b8d` and its request-body contract, saves a genuine offline `ModelCall.RESPONSE_SAVED` through durable transport, and checks its request/response remains immutable. These are deterministic fixture streams, not real-model semantic evaluation.

| Focused run | Result | Coverage |
| --- | --- | --- |
| `recovery-final` | **9 passed / 0 failed / 0 skipped** | Progress-only, saved-final, saved-SUCCEEDED-extraction; normal restart/due retirement; fresh v5 COMMITTED/COMPLETE; authenticated paraphrase plus unrelated cobalt rule; unchanged old response and extraction call; ENOENT/EIO/CORRUPT_OBJECT; three Settings stages and explicit retry |
| `settings-constraints` | **19 passed / 0 failed / 0 skipped** | #124 conditions, natural correction/rewording, unrelated authority retention, admission, policy recovery and Settings Task catch-up |
| `focused-final` | **68 passed / 0 failed / 0 skipped** | #124 identity; #144 current authority negatives, old-owner compatibility, F3 publication recovery; #147 complete-cycle, raw exit, crash/extraction recovery and owner authority; #84 >64-fragment durable progress and capacity |
| `npm run check` | **PASS** | TypeScript no-emit |
| `git diff --check` | **PASS** | Owned diff whitespace |

`focused-final` 的命令误包含不存在的 `issue124/constraint-preservation.test.ts`，runner 未运行该路径；不把它计为覆盖。实际约束回归由独立的 `review-regressions.test.ts` 与已列出的 authority suites 覆盖，精确命令保存于私有 receipt。

The combined command accidentally named a nonexistent `issue124/constraint-preservation.test.ts`; that path produced no test and is not claimed as coverage. The separate actual `review-regressions.test.ts` plus authority suites provide the stated constraint coverage; private receipts preserve exact commands.

## 首错与设施 / First failures and facilities

原始产品缺口未改写。新增 fixture 搭建首错依次为：非 UUID item ID、误从 ModelCall 而非关联 Context 读取 loop_id、把尚未成功的 queued extraction 误当成应保持不变的成功响应、Settings fixture 未冻结旧周期、把内存中 undefined 属性与 JSON CAS 对象作不等价比较。均保留各轮日志，修正 fixture 后保持原发布、来源、退出及无重派断言。Settings 最后一项改为直接比较保存前后的 CAS bytes。

All first fixture failures are retained: invalid item UUID; reading loop identity from ModelCall instead of Context; incorrectly expecting a queued extraction to retain null success evidence; missing seeded Settings cycle; and comparing an in-memory undefined property against JSON CAS. The final tests preserve publication/source/proof/no-redispatch assertions and compare exact stored bytes.

每轮使用本包独占 PostgreSQL 集群、私有 Unix socket、禁用 TCP。结束后停止集群，保留 owned cluster、启动/测试/清理回执；不处理其他数据域，不使用部署凭据。本包保留 `owned-facilities-manifest.json`，逐一核实临时集群 OWNER 与已停止状态；hash 与运行回执位于 `.local/issue144-wp4/legacy-authority/`。按调度决定，合并后统一归档，本包不单独打包或复制。最终提交后的独立回审、CI、Master 合并决定由调度与 reviewer 办理。

Each run uses an owned PostgreSQL cluster over a private Unix socket with TCP disabled. Stopped clusters and logs remain available; no unrelated or deployment data is touched. The private `owned-facilities-manifest.json` verifies each temporary cluster OWNER and stopped status and lists evidence hashes. The scheduler will include them in the single post-merge aggregate backup; this package does not create a separate archive or copy. Independent review of this new code delta, candidate CI and the authorized merge decision remain separate downstream steps.
