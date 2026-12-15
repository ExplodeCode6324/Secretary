# D9-S · 一次退出和继续工作 / One exit and continued work

2026-12-15 HKT · [中文 R2](../../fix_20261215_issue8_exit_r2.md) · [English R2](../../fix_20261215_issue8_exit_r2.en.md) · [原窗口记录 / Initial window](d9-s.md)

## 决定与首次失败 / Decision and first failure

Master 保留 200000 窗口，要求一次自然退出后能继续处理独立新输入。重复退出降为观察指标。仅调整停域工具和验收，产品、Pi、脚本、题目和评分不变。Core 在 `codex/benchmark8-p9-window` 增量实施，目标 main，远端基线仍为 `6b12f72597a1ca78cfd7f071fb059225f49cfe5e`。实发、合并和部署另计。

Master kept the 200000 window and requested evidence of independent new work after one natural exit. Report repeated exits separately. Scope covers stopped readers and acceptance tooling. Product, Pi, script, questions and scoring remain unchanged. Continue on the branch above targeting main. Live execution, merge and deployment are separate.

- 旧头 / Previous head `82e1eaa8013c8f6b2c736ed65b91878970ac6af3` · 本机 Claude Code 静态复核 / static review **PASS_PENDING_CI**，回执 / receipt `04fbe64fa29fc4015b4ea636375a8ac40790fb52bbffea470cc6c990141e6ef0`。类型、文档、格式、15 项 CLI 拒绝、114/114 离线与 36/36 驱动通过。三套独立 PG18 已验停。 / Type, documentation, formatting, 15 CLI rejection checks, 114 offline tests and 36 driver tests passed. Verified three isolated PG18 shutdowns.
- 旧模拟控制器以 0 退出，原门 **FAIL · W_CORE_CAPACITY**。三个输入退出只对应一个来源上界。原版摘要与数字见 R2。22 笔均有 pressure.requests，后继与请求均使用 call.id，无真实阻断可供核验。停域双禁两次一致，原门独立重建退出 2。保留旧头、原件和判定，禁止按新策略追认。 / The original simulation exited 0. Three removed inputs shared one upper bound and failed admission. See R2 for the original hashes. All 22 requests have pressure rows. Request and successor IDs use call.id. No actual block occurred. Both disabled reports matched. Independent reconstruction of the old gate exited 2. Preserve that verdict under its own reader.
- 旧头的已退出首册目标在对齐请求再次出现，第三册未退出。脚本未回答剩余义务，严格候选为 0/4。原 #189、P3 冻结器按 Git 核验无 v2 campaign，旧封存原件未重放。 / Alignment exposed previously removed first-volume targets and the third volume stayed resident. The scripted answer omitted remaining obligations. Strict candidates remain 0/4. Historical #189 and P3 writers had no v2 campaign. Original archives were not replayed.

## 复核处置 / Review disposition

本机 Claude Code 复核两仓所供计划及源码摘录，未运行代码，未通读全部关联实现。下表为送审原件的 SHA-256，R2 正文后另附记录链接。 / Local Claude Code reviewed the two plans and selected source excerpts without executing code or reading all implementations. Hashes below identify the submitted drafts before appending the evidence links to R2.

| 轮次 / Round | 中文 / Chinese | English | 复核 / Review |
| --- | --- | --- | --- |
| [R1](../../fix_20261215_issue8_exit.md) · CHANGES_REQUIRED | `233b6b56cb97da41377e4b2ec037907292617f780c7c86fa3c746833abf92355` | `e9f264cdec9628abc2bcf3f73d10bb11127dbdc9ea8c87d7707ecf773ab68aa9` | `c5b33f772b5ce6c7d4a5b1d477407ff9db9c371a69c555d2ff358e9239c30848` |
| R2 · PASS_PENDING_CI | `022f037458555285bef0ab4ced612b1a8b6f322833518dba381f1b41264c83b8` | `cc0c0afefbcc8b532b79f3d6cc483829737b3ba05f2a4feac6d84a39db8ef5ce` | `1ee7024a0c9054073adf3337a15b13d0c28efc05823eeb9d86c0238c5e290827` |

1. 首次仍在 window 的 ID 在旧路径不会占位，排除后未证实的观察则可能占位。保留旧指标为观察值。新路径逐次核裁剪帧、作业与投影回执，分列保留、副本残留和缺证，只对已证退出按 ID 去重。 / Initial window retention never reserves an exit. An unproven removal can occupy the old first row. Preserve those observations. Reconstruct each crop by frame, job and receipt, distinguish retention, remaining copies and gaps, and deduplicate proven exits only.
2. B 侧的 P 分别核两个来源绑定与合格来源退出。另一来源仍在场不能否决合格见证。 / B checks P bindings on both sources separately from the absence of the qualifying source. A resident second source has no veto.
3. B 两臂用一致的首笔 exit 与 restart 观察点。维护覆盖保留两个周期。S 模拟、实测用同一纯判据。 / B applies the same first exit and restart observations to both arms. Two-cycle maintenance coverage stands. Both S readers share the exit predicate.

## 构建与验收范围 / Build and acceptance scope

- `2c228544` 先记录方案及复核处置。`bdb82e61fee7e8f18a2de943e0b738c3fe24b0b1` 实施。配置 `SHA256(JSON.stringify(matrix(200000)))` 为 `052827124c6b1f40edf58e7cad803be4606f22b34d6b47c9700120ec04c88721`。沿用 v1 全部预算和模型，唯一策略为 `issue8-fixed-200000-v2`。 / The first commit records the reviewed plans. The second implements them. The matrix hash covers the new window policy. All budgets and model fields retain v1 values.
- `report.ts` 对当前 cold 从同一批已核帧、作业、覆盖、Main 请求与停机回执生成 `coldContinuation`。报告逐次记录保留、未绑定、邻居缺失、副本残留、仍驻留、有效退出等情况，保留输入与事件数、全部去重上界、重复次数。依生效调用和原始脚本顺序选证。重启前首次退出，至既定收尾逐笔核原 ID，检索可带回内容。复用原始 `projection.exits`、`actualBoundaries` 和 `coldEvidence` 评分路径。 / The current cold reader adds observations for each crop, including retained input, missing links, missing neighbors, remaining copies, residency and exit. It reports distinct inputs, events, uppers and repetitions. The earliest effective Main and script order break ties. Check the original identity through the scheduled restart and final turn. Retrieval may return content. The historical scoring path remains intact.
- 续作按冻结脚本、请求键、输入 ID、接受与处理事件、步骤、批次、调用、持久消息和线上结束状态核验。仅需一笔独立新输入成功，可为重启后的检索答复。两端调用 `selection.ts` 的 `checkColdExit(v)`，核对证据、周期、相邻请求、去重上界和唯一见证，缺证为 `W_COLD_EXIT`。启动、余量、缺口、恢复、模拟和实发身份等仍各自独立。 / Bind work to the frozen script, request key, input ID, acceptance and completion, step, batch, calls, persisted message and wire termination. One independent completed response suffices, including a post-restart answer with verified tool receipts. Both readers call the same pure predicate. Preserve separate startup, margin, gap, recovery and fixture or live identity checks.
- 首轮类型检查发现活动统计误插冷测字段。移除后通过。首轮新增用例 4/5，同裁剪夹具更改覆盖帧后仍缓存旧周期表。改为按同一数据生成后集成测试 20/20，后续增加对复入和副本区分，复测仍 20/20。 / The first type check found a misplaced cold field in activity statistics. Removing it restored the check. The first five added cases passed four. A same-crop fixture cached its cycle table before editing the coverage frame. Derive both from the same data. All twenty integration tests passed before and after distinguishing reentry and copies.
- 准确执行提交由私有回执绑定。核查离线用例、产品、Pi、依赖的相同范围，明确复用 v1 证据的范围。复测直接引用本次改动的离线文件、全部驱动、类型与文档、旧策略拒绝、七档预算、新域无凭据 cold、停机和双禁复算。脚本回复不能证明真实能力，模拟不能选窗。 / Private receipts bind the clean execution head. Compare offline tests, product, Pi and dependencies before reusing unchanged v1 evidence. Rerun directly affected offline files, all drivers, type and documentation checks, policy rejection, seven tiers, new-domain credential-free cold, shutdown and repeated target- and judge-disabled reconstruction. Fixture replies cannot establish live capability or select a window.
