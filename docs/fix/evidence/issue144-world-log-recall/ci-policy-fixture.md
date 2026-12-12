# CI 旧摘要策略测试夹具 / CI legacy summary policy fixture

## 失败与修正 / Failure and correction

2026-12-12，`ExplodeCode6324/Secretary`，issue #144 / PR #184，`codex/issue144-world-log-recall` → `main`。CI 在 head `d1c32b564d523ffe144c9ba3ff330b22eba72529` 的测试合并提交 `aeaffcd2a7a339542734185472428c153bb97548` 上运行。Linux 第 1420 项与 macOS 第 831 项均在 `issue93/summary-budget.test.ts` 的旧 `bounded-summary-v2` 恢复用例中失败，本机定向复现一致。原测试用虚构的 `old` 事件 ID，来源读取返回 `missing_event`，因此 `assertSummaryAuthorityPolicy` 在版本分支前报 `SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE`。断言在此失败，后续的零模型调用和零 checkpoint 断言未执行。 [Linux 运行日志](https://github.com/ExplodeCode6324/Secretary/actions/runs/48915917644/job/150442739480) · [macOS 运行日志](https://github.com/ExplodeCode6324/Secretary/actions/runs/48915917644/job/150442739863)

The same v2 recovery test failed on Linux and macOS and reproduced locally on `d1c32b5`. The synthetic source ID `old` had no corresponding journal event. `assertSummaryAuthorityPolicy` checks source availability before classifying an old policy, so the test stopped at `SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE`. The assertion failure prevented the zero-dispatch and zero-checkpoint assertions from running. [Legacy authority recovery contract](legacy-authority.md)

修正后的测试通过正常 `Host.accept` 保存 Master 输入，使用 `inputMessage` 生成投影并提交 `main.message`，随后通过正式来源读取确认状态 `ready`、正文和 `MASTER` 来源。冻结计划使用该 journal 事件 ID 和实际 CAS 引用，仅把版本改为 v2，继续断言 `SUMMARY_POLICY_RECOVERY_MISMATCH`、零模型调用和零 checkpoint。改动限于这一项测试的数据构造。

The revised test accepts a Master input through `Host.accept`, commits its `inputMessage` projection as `main.message`, and verifies readable Master provenance through the source reader. The plan uses the journaled event ID and its CAS payload ref. Setting only the frozen plan version to v2 now reaches `SUMMARY_POLICY_RECOVERY_MISMATCH` and exercises both zero-dispatch and zero-checkpoint assertions.

## 验证 / Validation

| 测试 / Check | 结果 / Result |
| --- | --- |
| 原始用例定向复现 / Original test reproduction | 0 passed, 1 failed, 0 skipped. Expected `SUMMARY_POLICY_RECOVERY_MISMATCH`, observed `SUMMARY_CONSTRAINT_AUTHORITY_UNAVAILABLE`. |
| `test_case/offline/issue93/summary-budget.test.ts` | 8 passed, 0 failed, 0 skipped. Includes the revised v2 test. |
| `issue84/summary-contract.test.ts`, `issue144/authority-natural.test.ts`, `issue144/legacy-authority-recovery.test.ts` | 25 passed, 0 failed, 0 skipped. Includes v4 retirement, missing/corrupt/unavailable originals, Settings explicit retry and current v5 authority. |
| `npm run check`, `npm run docs:check`, `git diff --check` | Passed. |

原始 TAP、定向复测日志和设施回执保存在 `.local/issue144-wp4/ci-policy-fixture/`。兼容测试使用独占 PostgreSQL 集群和私有 Unix socket，禁用 TCP，结束后已停止设施并保留台账。本回执覆盖本地离线回归。本次 CI 中另外七项 macOS `WAIT_TIMEOUT` 仍由独立排查接续。

Private evidence includes the original TAP, focused reruns and facility receipts under `.local/issue144-wp4/ci-policy-fixture/`. The compatibility tests used a dedicated PostgreSQL cluster over a private Unix socket with TCP disabled. The cluster is stopped and retained for the aggregate receipt. This receipt covers local offline regression tests. The seven separate macOS `WAIT_TIMEOUT` cases remain under investigation.
