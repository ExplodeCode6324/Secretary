# Linux CI 运行时回归 / Linux CI runtime regressions

2026-12-12；Issue #144，PR #184，`codex/issue144-world-log-recall` → `main`。范围为首次 Linux CI 中 #24 空闲泵、#5 损坏历史证据、#81 图像历史及 `runtime/activity` 停滞。此记录为中英双语回执，不替代独立就绪复核或 Linux CI。

2026-12-12; Issue #144, PR #184, branch `codex/issue144-world-log-recall`, target `main`. This package addresses the first Linux CI failures in #24 idle pumping, #5 damaged history, #81 image history, and the `runtime/activity` stall. This bilingual receipt does not replace independent readiness review or Linux CI.

## 产品修复 / Product fixes

- `summaryCoolingDown` 通过 Store 的会话最新 WORKING_MEMORY owner 索引读取当前任务，不再每次枚举历史 CompactionJob。索引在提交及 journal 重放中按原始记录顺序维护；更新旧任务不会越过新任务。无持久字段或迁移。测试加入 256 个已完成历史任务、较旧任务修订、后来的 CONTEXT_COMPACTION、冷重放和独立 Store 隔离；冷却读取同时禁止 `all` 和 CompactionJob 状态索引历史查询。
- `summaryCoolingDown` now reads the latest WORKING_MEMORY owner through a Store index instead of scanning historical CompactionJobs. Commit/replay maintain original record order, so an old owner's revision cannot replace a newer owner. No persisted field or migration is added. Tests cover 256 completed jobs, an older revision, a later CONTEXT_COMPACTION, cold replay and separate Store isolation; cooldown reads forbid both `all` and historical CompactionJob state-index queries.
- `World.ready` 从受单实例约束的 WorldGenesis 索引读取。空闲泵 guard 记录尝试扫描，防止 `App.pump` 捕获异常后用例仍假通过；不改变 World 当前事实或权限。
- `World.ready` uses the singleton-constrained WorldGenesis index. Idle guards record attempted scans so an exception caught by `App.pump` cannot silently pass the test. World facts and authority are unchanged.
- Main 现有 RECOVERY_BLOCKED 边界扩大到快照/召回组装。损坏的历史证据仍拒绝使用，错误持久化，且不写新快照、不认领输入、不调用模型。恢复原始冻结证据后，普通 resume 恰好处理一次该 ACCEPTED 输入。
- Main's existing RECOVERY_BLOCKED boundary now includes snapshot/recall assembly. Damaged history remains rejected, its error is persisted, and no new snapshot, input claim or model dispatch occurs. After restoring the exact frozen evidence, normal resume handles the accepted input exactly once.

## 合同与停滞 / Contract and stall

#81 首次定位曾怀疑图像驻留，精确行号及重跑证实 50 次驻留断言全部通过，真正失败是旧文件名检索预期。批准方案 F4 明确未展开二进制附件仅提供定位元数据，不能成为内容命中；因此没有修改来源/检索产品代码或 SEARCH_POLICY。修订用例验证文字可检索、原件返回 `inspected=false` 附件定位信息、文件名不命中、纯图片空文字仍可读但不进入内容索引，以及撤回立即隐藏原文和元数据、后续移除 SQL 投影。

The initial #81 hypothesis concerned image residency; exact line inspection and reproduction showed all 50 residency assertions passed. The obsolete filename-search expectation caused the failure. Approved plan F4 permits locator metadata for unexpanded binary attachments, not content hits. Source/search product code and SEARCH_POLICY are unchanged. The revised test verifies searchable typed prose, readable originals with `inspected=false` locators, no filename content hit, readable empty-text image inputs without content-index rows, immediate withdrawal suppression of body/metadata, and later SQL removal.

首次 Linux 日志在 01:14:07 完成第 1455 项后至 01:22:28 超时没有输出。下一项 `real Host tool boundary...` 等待旧 `world.browse` mock 的门闩，但无 selector 的 `memory_read` 已走共同来源层，永远不会进入该 mock。用例改为明确的 World predicates catalog 读取及 `catalogPage` mock；真实 Host 工具边界、运行中的活动状态、日志去重和隐私断言不变。增加 15 秒单用例上限，并在 Host 提前完成而未进入门闩时立即失败。修复后该项约 1.3 秒完成，未修改 CI 工作流或提高超时。

The first Linux log stopped after test 1455 at 01:14:07, with no output until cancellation at 01:22:28. The next `real Host tool boundary...` test awaited a gate in an obsolete `world.browse` mock; selector-free `memory_read` now uses shared sources and never enters that mock. The fixture now requests the World predicates catalog and gates `catalogPage`, preserving the actual Host tool boundary, in-flight activity state, history deduplication and privacy assertions. A 15-second test timeout and early Host-completion failure bound this gate. The repaired test completed in about 1.3 seconds. CI workflows/timeouts are unchanged.

## 验证与首错 / Verification and first failures

私有完整日志、命令/退出码及 owned-PG 停止回执保留于 `.local/issue144-wp4/ci-runtime/`。所有 PostgreSQL 均为既有 owned runner 创建的隔离 Unix socket 临时实例；未使用线上 provider。

Full logs, command/exit-code receipts and owned-PG stop receipts are retained privately under `.local/issue144-wp4/ci-runtime/`. Every PostgreSQL instance uses the existing owned runner with an isolated temporary Unix socket; no live provider was used.

- `first`: 4/7，通过原样复现三项 CI 失败。 / 4/7, reproducing all three original CI failures.
- `diagnostic`: 15/16；仅旧 #81 文件名断言失败，包含活动文件末项正常结束。 / 15/16; only the obsolete #81 filename assertion failed; the activity file finished.
- `focused`: 53/54；来源/词法检索/Main、7 项发布失效恢复、图像历史和活动回归全部通过。唯一失败为新增索引 fixture 省略另一个 Session；后续尝试又正确遭到单 Main Session 与跨 Store CAS 校验拒绝，首错均保留（`guard-recovery`、`guard-final`）。最终 fixture 使用独立 Store 的正常 Host 维护任务。 / 53/54; source/lexical/Main, seven publication-stale recovery cases, image history and activity passed. The sole failure was the new index fixture omitting another Session; subsequent attempts were correctly rejected by single-Main-Session and cross-Store CAS checks. All first errors remain in `guard-recovery` and `guard-final`. The final fixture creates its own normal Host maintenance job in a separate Store.

最终针对性结果见后续同文件更新。`npm run check` 与 `git diff --check` 已通过；一次中间类型检查发现新增测试漏导入 Input，已修正。未执行完整 benchmark、外部模型、部署、推送、合并或清理。

Final focused results are recorded below. `npm run check` and `git diff --check` passed; an intermediate type check caught a missing Input import in the new test, which was corrected. No full benchmark, external model call, deployment, push, merge or cleanup was performed.

最终 `guard-verified` **7/7 通过，0 跳过**，覆盖新增 256 历史记录索引、真正空闲泵 guard、损坏证据阻塞及恢复后恰好一次派发。`guard-candidate` 还保留一次新 fixture 将首次异步附件恢复误当作 warmed idle 的失败；最终先等待该服务 settle，再安装空闲 guard。扩大回归 53 项通过 + 最终修正的该项均有实际证据，未声称重新执行整套 54 项。最终类型、文档及 diff 检查通过。

Final `guard-verified`: **7/7 passed, zero skipped**, including the 256-job index, honest idle guards, damaged-evidence blocking and exactly-once resumed dispatch. `guard-candidate` also preserves a fixture failure caused by guarding before one-time asynchronous attachment recovery finished; the final fixture awaits that service's settle before installing the warmed-idle guard. The broader run's 53 passes plus the corrected new test have actual evidence; this is not a claim that the complete 54-test set was rerun. Final types, documentation and diff checks passed.
