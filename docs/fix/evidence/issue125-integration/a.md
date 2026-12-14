# A · 同域 HOST 纯文本退出与找回 / HOST text projection and retrieval

2026-12-13 HKT · [主计划](../../fix_20261213_issue125_integration.md) · [English plan](../../fix_20261213_issue125_integration.en.md) · [A 专项 / Tests](../../../../test_case/offline/issue125-projection/)

Core `codex/issue125-integration` → `main` · 基线 / Base `ecea5c2` · 复现 / Reproduction `b76f7de` · A `25d17fb4e7a6a78cf83dc4ada75ebcf6e29f3b12`

本机非部署 Mac，Node 22.22.0、npm 10.9.4、PG 18.6。私有 Unix socket 和独立临时库，实际 Host、journal、CAS 及 PG 检索，生成使用脚本传输。A 仅验证计划第 2、4 项涉及的 Core 合同和相邻保护。B/C 同时准备各自材料，以下版本还未冻结为 S。

Local non-deployment Mac, Node 22.22.0, npm 10.9.4, PG 18.6. Private Unix socket and disposable databases, real Host, journal, CAS and PG search, scripted model transport. A covers Core behavior relevant to plan sections 2 and 4 and adjacent safeguards. B/C worked concurrently. These versions precede S.

## 首错与复测 / First failures and retests

- **100,000 窗。** 通过 `host.accept` 依次投入 10 条计划内合成 ENVIRONMENT 文本，每条 12,010 字节。首次仅交付 3 条，第 3 请求仍含前 3 条。第 4 条前虽已完成 3 个周期、3 次决策、2 次裁剪，仍报 `CAPACITY_BLOCKED`，估算 88,497、可用 86,808、输出预留 4,096。旧识别器只给 MASTER 退出资格。修复后相同材料与窗口 10/10 HANDLED，9/9 完整周期、9 次决策、8 次裁剪，10 个实际 Main 请求驻留原件数为 `1,2,2,2,2,2,2,2,2,2`。每条当轮可见，保留的正文完整、唯一且顺序不变。首错日志 SHA-256 `43c527209c93f54f1e2654222ae524b08a54b4b6f5a7b8bf46144102ce1570bf`。
- **原件。** 另一次原域重开，HANDLED、CAS 存在、索引水位 55/55。旧 `input.accepted` 与 `main.message` 均为 derived，无检索文档，读取无正文。后续调用推进日志，搜索另报 index_lag、零命中。按调度确认的范围补同域只读原件。复测 PG 按原次序收录 10/10，逐条校验事件 ID 与正文哈希。原域重开后命中首条原件，分片重建一致。首个追问的消息无目标标记，脚本持已检索到的引用让 Main 发出 `memory_read`，下一请求带原文前 100 字符、全文哈希、ENVIRONMENT 和后续偏移。自动召回同样保留来源。旧读路径日志 SHA-256 `eb250a893f7f27faea70c51ce043e2307f2152ecd3681d3c0226450e2fc448c7`。
- **两项边界。** 与历史 Master 包装完全同文的带标签原件，在首次 Settings 的证明发布前丢失。CLAIMED 的当轮请求另有驻留漏报。修复后包装必须核对来源，带输入标签的正文不充当包装。CLAIMED 可记录驻留，冷读和退出仍等 HANDLED。首错日志 SHA-256 依次为 `032ecd0a5122e1ff17724c9a310bbdbf6ab877bbc574787a42543f4a6017a557`、`de6777003678eeffdaa23d48f6ae6f37814d8dcc682eb24578f98da0f206bedc`。

The 100,000-window reproduction used ten ordered synthetic ENVIRONMENT texts of 12,010 bytes each via `host.accept`. Three reached Main. Request three still held all three. Input four hit `CAPACITY_BLOCKED` at 88,497 estimated, 86,808 usable and 4,096 reserved for output despite three complete cycles, three decisions and two crops. Only MASTER could exit. With unchanged inputs and window, A reached 10/10 HANDLED, 9/9 complete cycles, nine decisions and eight crops. Actual Main requests held one original and then two on each of nine subsequent turns. Every current input appeared in full. Retained inputs stayed unique and ordered.

A separate reopen showed a handled CAS original and PG at 55/55, yet both acceptance and message read as derived with no body or search document. Later activity advanced the journal and search separately returned index_lag with zero hits. The scheduler confirmed same-domain read-only recovery of already delivered originals. All ten PG rows now match original IDs, order and hashes. After reopen, the first original was found and reconstructed by slices. The first follow-up messages lacked its marker. The script supplied the search reference to a Main `memory_read` call. The next request carried the first 100 characters, full hash, ENVIRONMENT provenance and next offset. Automatic recall also preserved provenance. A Settings wrapper collision previously dropped tagged text before proof publication. The active request also underreported CLAIMED residency. Both were reproduced and corrected. CLAIMED still cannot grant reads or exits. Private first-failure log digests appear above.

## 合同与反例 / Contract and negative controls

- [身份](../../../../src/pi_secretary/src/input-origin.ts)与[投影](../../../../src/pi_secretary/src/input-projection.ts)复核同域、唯一 HOST 事件、首帧 Input 和同帧命令摘要与结果、负载、时间、原始完整消息及处理事务。旧指纹可略去标签，故另核完整消息 CAS。仅当原件在本次投影唯一出现、已处理、当时已发布的完整周期逐条证明且该来源无需提取，索引已追平并解除当前轮、近期尾部、输入窗及工具组保护，才可新退出。普通周期的事件 ID 与 Settings 的已核验出现序号均覆盖。[历史包装](../../../../src/pi_secretary/src/historical-inputs.ts)继续识别旧式合法包装。
- [覆盖快照](../../../data/InputCoverageSnapshot.md)只在有上述候选时写 v3，在同水位 v2 回执中冻结唯一候选 ID。逐份计算已证明覆盖减去该次保留集合，沿已发布链累计。v1/v2 快照沿用 MASTER 规则。混链、重开、未发布父回执、伪造证明、跨水位、提取失败至补合并、两次 Settings 均验证。无权威数据迁移，旧程序回退应配整套升级前快照。
- [Log](../../../../src/pi_secretary/src/memory-sources.ts) 只放出上述同域已交付的接收原件，消息副本仍为派生。[PG 策略 3](../../../../src/pi_secretary/src/memory-search.ts)按处理事务水位补原接收事件，旧索引由 journal/CAS 重建。验证接收后先追平、处理后再追平、旧策略重建、缺件拒绝推进及恢复、索引实际滞后。[Main](../../../../src/pi_secretary/src/main-memory.ts) 保留 ENVIRONMENT。摘要继续标 HOST，承诺提取排除正文，Master 引文、World、写操作、审批与自动工作无授权。另验跨域、同文不同源、缺标签、伪造/损坏、重复、来源不唯一、定时器、调度反馈、附件、失败动作、撤回及 Scope 成功和拒绝。Scope 操作通知仅一次，原件和退出资格均不扩大。

[Identity and projection](../../../en/memory-and-prompts.md) check the session, unique HOST event, initial Input, atomic command digest and result, payload, time, exact tagged message CAS and handling transaction. Legacy fingerprints can omit tags. A single handled occurrence still requires a published, complete source proof, no extraction requirement for that source, current PG and release of turn, tail, input window and tool protections. Ordinary event IDs and verified Settings occurrence keys both work. Historical Master wrappers retain original ownership.

[Coverage v3](../../../en/data/InputCoverageSnapshot.md) freezes eligible candidate IDs in a v2 receipt at the same watermark. Each published view contributes proven coverage minus its residents. Old v1/v2 snapshots keep their MASTER semantics. Tests cover mixed ancestry, reopen, unpublished parents or proofs, mismatched bounds, failed extraction followed by merge and two Settings applications. No authoritative migration. Roll back with the full pre-upgrade snapshot.

Only the same-session handled acceptance is readable. Its Main copy stays derived. [Search policy 3](../../../en/database.md) indexes the original at the handling watermark and rebuilds the disposable projection from journal/CAS. Tests cover interim catch-up, policy rebuild, missing originals and recovery, and real PG lag. Summary labels and recall preserve HOST origin. Commitment extraction excludes the text. No Master quotes, World authority, write access, approvals or autonomous work follow. Negative tests exercise other domains, equal text, missing tags, corrupt, forged, duplicate or ambiguous identities, timer and scheduler inputs, attachments, failure actions and withdrawal. Approved and rejected Scope imports retain a single ineligible operational notice.

## 执行与范围 / Runs and limits

从仓库根使用私有 `SECRETARY_TEST_DATABASE_URL`。以下每行是一组独立命令的测试参数，共用前缀 `node --import tsx --test --test-concurrency=1`。A1、A2 在上述 A 提交后执行。R1–R3 为开发期间回归，版本间与命令间有重叠，分母分列。

Run from the repository root with a private `SECRETARY_TEST_DATABASE_URL`. Each row lists the arguments for a separate `node --import tsx --test --test-concurrency=1` invocation. A1 and A2 ran after the A commit. R1–R3 are development runs. Overlapping cases are counted separately.

| 运行 / Run | 通过 / Pass | 参数 / Arguments |
| --- | --- | --- |
| A1 | 67/67 | `test_case/offline/issue125-projection/*.test.ts test_case/offline/issue113/{import,flow,recovery}.test.ts test_case/offline/issue147/{projection-chain,regression-exit,regression-recovery,regression-settings}.test.ts test_case/offline/issue144/{sources,lexical}.test.ts test_case/offline/issue28/projection.test.ts` |
| A2 | 56/56 | `test_case/offline/issue123/{capacity,diagnostics}.test.ts test_case/offline/issue145/{wp2-review,wp3-authority,wp4-watermarks-pg}.test.ts` |
| R1 | 127/127 | `test_case/offline/issue113/{import,flow,recovery}.test.ts test_case/offline/issue28/*.test.ts test_case/offline/issue147/{compatibility,projection-chain,regression-exit,regression-pressure,regression-recovery,regression-settings,regression-source}.test.ts test_case/offline/issue144/{sources,main,maintenance,lexical,public-reader-policy2-pg,authority-natural}.test.ts test_case/offline/issue23/{wakeups,crash}.test.ts` |
| R2 | 77/77 | `test_case/offline/issue113/{import,flow,recovery}.test.ts test_case/offline/issue147/{compatibility,projection-chain,regression-exit,regression-pressure,regression-recovery,regression-settings,regression-source}.test.ts test_case/offline/issue144/{sources,main,lexical,public-reader-policy2-pg}.test.ts test_case/offline/issue28/{projection,settings,rollback}.test.ts` |
| R3 | 34/34 | `test_case/offline/issue5/takeover-review.test.ts test_case/offline/issue81/input.test.ts test_case/offline/issue125-projection/replay.test.ts test_case/offline/issue147/{projection-chain,regression-exit,regression-settings}.test.ts` |

五组均为 0 失败、0 跳过、0 取消、0 待办。R1 中 #28 的 200 轮真实 Host 请求通过预算核验，末次裁剪从 42,896 降至 36,963，可用 61,849。所有临时测试库已回收，确认无其他客户端，私有 PG 已停机，专用集群已清理。保留私有日志。

All five runs had zero failures, skips, cancellations or todos. R1 included 200 Host rounds in #28. The final crop reduced the estimate from 42,896 to 36,963 with 61,849 usable. Verified no remaining test databases or other clients, stopped the private PG server and removed its dedicated cluster. Private logs retained.

| 运行 / Run | 私有日志 / Private log SHA-256 |
| --- | --- |
| A1 | `1cffaff69d3bfe8c1a9d58c7a5123cb396548dd093a442de53178c958cfcee70` |
| A2 | `3b59c2bcc39cc4f04d7445b56f85380e6941d70482737c3af8f0082d02efc251` |
| R1 | `7a4fc60456a75fb0f0acdd7ef5f421a8d9ea957c6b3662ede7384c85d325ee34` |
| R2 | `a7d640580fc2c15f759bd1e5f4840f0bde1366c0196f246679054799f4a3d240` |
| R3 | `cc3d661ef88e0db02bd7312ad98a13a708b5db9bab1f59852e4dc7ab1a95e173` |

新增 13 项含身份 3、压力/索引 3、回放/保护 5、Scope 2。夹具初试分别遇非 UUID 命令、无终态 Scope 通知及非法 HANDLED → WITHDRAWN，保留拒绝并改验真实路径。73,728 窗在计数专项前已裁剪，另用 100,000 窗与大工具结果隔离验证。最初 `npm run check` 报并行准备中的 C 诊断代码 TS7022，C 修正后通过。A 的 6 个产品文件及 4 个测试通过 Prettier，`git diff --check` 通过。私有镜像重生成类型与现有文件相同。文档生成和 `localize-docs.py --check` 在私有镜像核验，3 个翻译单元交 D 同步共享清单并跑 `npm run docs:check`。

Of 13 new tests, three cover identity, three pressure and PG, five replay and protections, and two Scope. Early fixtures hit non-UUID, missing Scope terminal and illegal HANDLED → WITHDRAWN guards. Tests now assert those boundaries or use the real flow. A 73,728-window control had cropped too soon. The independent count and tool-group case uses 100,000 with a large tool result. Concurrent C diagnostics initially failed type checking with TS7022. C corrected them. `npm run check`, Prettier for six product and four test files, and `git diff --check` passed. Private regeneration produced identical types and verified documentation and localization. D has three translation units for the shared manifest and integrated docs check.

A 的原件重开为同进程 App 关闭再打开。#113 另含批准、提交、拒绝三个 SIGKILL 后换进程恢复。真实模型严格冷用、#7 的 45+1 和三臂校准、Linux、部署、CI、合并与发布在 A 均为 `NOT_TESTED`。未派发付费请求，未触碰敏捷域或 benchmark。

A reopened the same domain in-process. #113 separately replaced killed processes after approval, commit and rejection. Live cold use, #7 45+1 and three-arm calibration, Linux, deployment, CI, merge and release remain `NOT_TESTED` in A. No paid requests, agile instance access or benchmark changes.
