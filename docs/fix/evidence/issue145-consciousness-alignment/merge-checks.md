# #145 合并前离线集成 / Pre-merge offline integration

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §§5–8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan §§5–8](../../fix_20261212_issue145_consciousness_alignment.en.md)

**合并阻塞 / Merge blocker** · 专项首轮 181/182。既有 World 纠正的旧值回退夹具在准确候选复现失败，同一夹具在直接父提交通过。 / The first focused run passed 181/182. The existing stale-value reversal fixture reproduces on the candidate and passes on its direct parent.

## 测试版本与设施 / Tested revision and isolation

独立干净检出运行 `2980856fc8e594c3b142d9acb8ef27f533c56f0e`，以 `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`（#144）为差异基线。macOS arm64、Node 22.22.0、npm 10.9.4、PostgreSQL 18.6。依赖按锁文件从私有缓存以 `npm ci --offline` 安装。

A clean independent checkout ran exact commit `2980856fc8e594c3b142d9acb8ef27f533c56f0e`, with `5413fdf3d8eeece6455829e7b60c5a8a15b872d8` (#144) as the diff base. The macOS arm64 run used Node 22.22.0, npm 10.9.4 and PostgreSQL 18.6. A private cache supplied a fresh lockfile installation using `npm ci --offline`.

| Git 对象 / Git object | SHA-1 |
| --- | --- |
| 完整树 / Root tree | `a7379732ff051bfc0579b5916b9e7e388c4b7aa8` |
| 源码 / Source `src` | `8d13e57aa59df57b55907b6fb5e075c710a763d3` |
| 离线测试 / Offline tests `test_case/offline` | `c24cd846a9898a796996e0944638be9ce2db12e4` |
| #145 专项 / Focused `test_case/offline/issue145` | `b10aaed57a7ef4be0e6b8c786c90443b65c3886d` |
| 文档 / Docs `docs` | `044ae48b40f60301c88571b7a63682eb6aca7f9b` |
| 锁文件 / Lockfile `package-lock.json` | `9161d5290213b19eb791442ff173a26598c066ab` |
| Pi 子模块 / Pi submodule `src/pi_resource` | `16787ad5b2dc748047f314ca1bfe7708f30f54f3` |

每组单独建 Unix socket PG，使用最小环境、独立临时目录和测试 DSN，组内串行。启动后及停机前核对 PID、UID、数据目录、socket、端口、SQL 角色和无 TCP 监听。两组完整运行及两组单文件对照的停机状态均为 3，测试数据库为零，PID 文件、socket 和 socket 锁均已消失。

Each suite ran serially in its own minimal environment with a separate temporary directory, test DSN and Unix-socket-only PostgreSQL cluster. Before tests and shutdown, process and SQL checks verified the PID, UID, data directory, socket, port, role and absence of TCP listeners. The two full runs and two single-file comparisons finished with stopped status 3, zero scenario databases and no PID file, socket or socket lock.

## 程序正确性 / Correctness

| 实跑范围 / Executed scope | 文件 / Files | PASS / Total | 首轮 TAP SHA-256 / First-run TAP SHA-256 |
| --- | ---: | ---: | --- |
| #145 专项 / All #145 offline fixtures | 23 | 181/182 | `1ed3cd80c159efd06c83d214032bba5770c994c34b9ac7577c3fe3f2259bed54` |
| 定向回归 / Targeted regressions | 46 | 275/275 | `f7368591e6df76600bca0f574bf44d1dd1a584773e153ca0e3a1d4aeee03eaf4` |
| 去重合计 / Distinct total | **69** | **456/457** | — |

两组完整运行的文件互斥，分母取 Node TAP，跳过、取消和 TODO 均为零。单文件对照不另计入分母。定向组包含[上轮 43 个文件](closeout-integration.md)，另加 `summary-settings`、`summary-budget` 和 `summary-bounds`，覆盖普通维护新计划的 Settings 形状、装包预算和候选上限。

Node TAP supplies the denominators for the disjoint file lists. Skips, cancellations and TODOs were zero. The single-file comparisons are outside these totals. The targeted suite includes the previous 43 files and adds `summary-settings`, `summary-budget` and `summary-bounds` to cover Settings plan shape, packing budgets and candidate limits.

- Main 同 ID 重开、WAITING/PARTIAL、逐字正式剩余范围、旧来源拒绝、回执冲突和幂等重放经过专项夹具。普通维护后重开数据域仍可在后续 Main 请求看到范围。 / Focused fixtures cover same-ID reopen, WAITING/PARTIAL, verbatim residual scope, stale-source rejection, receipt conflicts and idempotent replay. After ordinary maintenance and restart, the scope is present in a subsequent Main request. [生命周期 / Lifecycle](merge-lifecycle.md)
- 普通 v5 多分片保留同 ID 的宿主字段和有据表述，拒绝过旧改写、撤回及无据新增问题。定向用例覆盖旧计划、32,000 输入预算的分片及中断接续、压力、退出和恢复。 / Ordinary v5 fixtures preserve scoped host fields and supported presentation across segments and exercise rejection of stale rewrites and retractions and unsupported questions. Targeted regressions cover legacy plans, segmented resume at the 32,000-input budget, pressure, raw exit and recovery. [普通摘要 / Ordinary summaries](merge-summary.md) · [反馈后的既有证据 / Earlier feedback checks](closeout-feedback-checks.md)
- 独立 schema 检查从正常 Main 请求的夹具 transcript 取实际 `memory_update` 声明。AJV 接受原有 7 个 `change` 值和两种重开进度，拒绝 5 个非法值或字段形状。 / A separate check took the actual `memory_update` declaration from a normal Main request’s fixture transcript. AJV accepted the seven existing changes and both reopen progress values, and rejected five invalid values or shapes. This check is outside the TAP count.

每组以 `CI=true` 和各自的 `SECRETARY_TEST_DATABASE_URL` 执行 `./node_modules/.bin/tsx --test --test-concurrency=1`。 / Both suites ran the same runner with `CI=true` and their own `SECRETARY_TEST_DATABASE_URL`.

- 专项 / Focused · `test_case/offline/issue145/*.test.ts` 中所有 23 个跟踪文件 / All 23 tracked files matched by the glob.
- 定向 / Targeted · 按专题缩写列出，均为 `test_case/offline/<专题>/<名称>.test.ts` / Paths take the form `test_case/offline/<group>/<name>.test.ts`.

```text
issue123/{capacity,diagnostics,replay,request-stability}
issue124/{candidate-race,diagnostics,main-delta,memory-state,policy-recovery,recovery,settings-catchup,source-admission,summary-identity,task-semantics}
issue144/{authority-natural,diagnostics,legacy-authority-recovery,main,maintenance,sources,stale-publication,summary-bounds}
issue146/{recovery-handoff,task-mode,world-admission,world-isolation}
issue147/{cycle-authority,cycle-core,diagnostics,regression-cycle,regression-exit,regression-pressure,regression-proposals,regression-recovery,regression-repair,regression-settings,regression-source,summary-freeze}
issue19/retry
issue2/{projection,summary-settings}
issue24/pump
issue84/summary-contract
issue93/{deadline,summary-budget}
runtime/settings
```

## 首个产品失败 / First product failure

专项用例 155 在 [`wp6-correction.test.ts:210`](../../../../test_case/offline/issue145/wp6-correction.test.ts#L210) 失败。先有据纠正 World 事项，再让旧原件以反向提案恢复旧值。夹具要求以 `MEMORY_SUPERSEDED_FIELD` 拒绝，实际先返回 `MEMORY_REVISION_CONFLICT`，该次执行未到达旧字段隔离和后续恢复断言。直接父提交的同一夹具通过，文件对象均为 `43f944246d69d2802b79842dbc48a3cd6f94b51e`。

Focused case 155 failed while checking an attempt to restore the old value after a sourced World correction. The fixture expects `MEMORY_SUPERSEDED_FIELD` and received `MEMORY_REVISION_CONFLICT`. The test stopped before its superseded-field guard and subsequent recovery assertions. The direct parent passed with the identical fixture blob.

| 独立单文件对照 / Independent single-file comparison | PASS / Total | TAP SHA-256 |
| --- | ---: | --- |
| 候选 / Candidate `2980856fc8e594c3b142d9acb8ef27f533c56f0e` | 2/3 | `344c93a40c809311102af6b308f7532b0894202c041d175f146d82e880a54435` |
| 直接父提交 / Direct parent `93060fa6c05d80235132f4d6e5942cc6dfb84691` | 3/3 | `a46fe8165a250ba3dc29fac835a924cf5bd1572bae57e971c20cfee5e7ad65c0` |

候选单文件第一次以相同错误复现。首轮 TAP 和对照 TAP 均保留。修复与修后复验交后续工作包。 / The first single-file candidate run reproduced the same failure. Both the initial and comparison TAP are retained. Repair and retest are tracked in the next work package.

## 检查脚本首错、构建与生成物 / Probe failure, build and generated files

首个 schema 检查脚本从 `context.tools` 读取，因 Pi 在夹具流收到的 system transcript 中附带工具声明，脚本断言 `0 !== 1`。首错 SHA-256 为 `c01daf7d606536a80cb3f48f2560ad153f91532ec7a7a92b2acc77055f1529a9`。改为读 system 声明后通过，复跑日志 SHA-256 为 `27fdd291120ad7fd7d203745b925a589336b131c1e6686f05bd22ac40bd1f0aa`。两组产品夹具的首轮 TAP 见结果表。此前产品容量首错和修复复验按其各自提交保留。[历史首错 / Earlier first failures](closeout-integration.md) · [定向复验 / Targeted checks](closeout-final-checks.md)

The first schema probe read `context.tools` and failed with `0 !== 1`. The fixture stream receives Pi’s tool declarations in system messages. Reading the declaration there made the same probe pass. The original and corrected logs are retained with the SHA-256 digests above. The table records each product fixture suite’s first TAP. The earlier product capacity failure and its retest remain attached to their own commits.

- `npm run check`、相对 #144 基线的 96 个变更 TypeScript 文件的 Prettier、`git diff --check` 及 Swift API v1 示例解码通过。 / TypeScript, Prettier on all 96 changed TypeScript files since #144, the whitespace check and Swift API v1 example decoding passed.
- 第二份准确检出重建 types、API、docs，工作树干净。准确候选的 `npm run docs:check` 校验 733 份 Markdown、5,613 个本地链接、零错误，148 个源文档、150 个本地化页面和 953 条翻译单元为当前版本。 / Rebuilding types, API and docs in a second exact checkout left the worktree clean. Docs validation on the exact candidate passed for 733 Markdown files and 5,613 local links, with 148 sources, 150 localized pages and 953 current translation units.
- 文档提交 `042e0169f129e77408c186617ffc2d1a556f8674` 的代码、测试和锁文件与实测候选相同。其独立文档检查覆盖 733 份 Markdown 和 5,615 个链接，956 条翻译单元为当前版本。第一次用短 SHA 在本地 fetch 返回 `couldn't find remote ref`，以完整 SHA 重跑通过。 / The follow-up documentation commit has the same source, tests and lockfile as the tested candidate. Its docs check passed for 733 Markdown files and 5,615 links with 956 current translation units. The first local fetch by short SHA failed. The full SHA worked.
- 本回执在 `042e016` 的独立副本暂存后检查 734 份 Markdown、5,625 个链接，零错误。 / Staging this receipt in the independent copy of `042e016` passed validation for 734 Markdown files and 5,625 links.

本轮为离线宿主和协议验证。修后新模型语义、T2/T3 自然遗漏、T4 严格冷读、生产周期、部署和托管 CI 均为 `NOT_TESTED`。P20/P22 的历史语义失败及 P17 配对未完成仍按原判读保留。完整 benchmark 为 `NOT_REQUIRED_BY_MASTER_SCOPE`。 / This run validates offline host and protocol behavior. Fresh model semantics, natural T2/T3 omissions, strict T4 cold retrieval, production cadence, deployment and hosted CI remain `NOT_TESTED`. The P20/P22 live semantic failures and incomplete P17 pairing retain their prior disposition. The full benchmark remains `NOT_REQUIRED_BY_MASTER_SCOPE`. [历史判读 / Historical interpretation](closeout-final-interpretation.md)

## 修复后独立复验 / Independent post-fix retest

2026-12-13 HKT · 实测 / Tested `9de57e98669a16aa3db92d3564b0a430a176cf07`，包含普通发布修复 / Includes ordinary publication fix `9a8496aed76f455360a373646028b028bda721c9`。

| Git 对象 / Git object | SHA-1 |
| --- | --- |
| 完整树 / Root tree | `40795c4b65c2d399e5fc1c5a66f3ab94603465aa` |
| 源码 / Source `src` | `86af91b175d302532c5262c9f9b67f0e28acb38f` |
| 离线测试 / Offline tests `test_case/offline` | `6442920eb438368b537a774a03cc8e20ce96cb75` |
| #145 专项 / Focused `test_case/offline/issue145` | `3a96536ed6feb28f96c9adfe5ab9470972725ee0` |
| 文档 / Docs `docs` | `2bc06a310e98d35e15c4dfe77c655699254b8e53` |

仍使用 macOS arm64、Node 22.22.0、npm 10.9.4、PostgreSQL 18.6 及上表锁文件和 Pi 对象。在新的干净检出离线重新安装。每组用最小环境、独立 Unix socket PG 与临时数据域，组内以 `CI=true` 和各自 `SECRETARY_TEST_DATABASE_URL` 串行运行 `./node_modules/.bin/tsx --test --test-concurrency=1`。四组均在测试前及停机前核验 PID、UID、数据、socket、角色、端口及无 TCP 监听。停机状态均为 3，零遗留库及 PID、socket、socket 锁。

A new clean checkout installed the same lockfile offline and used the Pi pin and tool versions recorded above. Each group ran serially in a minimal environment with a dedicated temporary data domain and socket-only PG. Process and SQL checks verified the cluster identity and absence of TCP listeners before tests and shutdown. All four clusters reached stopped status 3 with zero leftover scenario databases and no PID file, socket or socket lock.

| 实跑组 / Executed group | 文件 / Files | PASS / Total | 首轮 TAP SHA-256 / First-run TAP SHA-256 |
| --- | ---: | ---: | --- |
| #145 专项 A / Focused A | 9 | 24/24 | `56fbed80787b87e8c20b4eee315814869d9ad0e08ddb40d6fe6de8ee30bed7dd` |
| #145 专项 B / Focused B | 16 | 162/162 | `782502ea52089786d0f4e6c2956b9d2264bb42695925b9a8fa1fce5ea6dad496` |
| 定向 A / Targeted A | 18 | 133/133 | `17502e2694ed27db14a0c2dabe39b4a61f988a70ea2dbb3f71dee4fa5b4dc23d` |
| 定向 B / Targeted B | 17 | 85/85 | `8b347f080d7bd259cafe17033674b0733bfc91c9e2a281d61f89ba426c9dd8e3` |
| 此候选去重实跑 / Distinct tests on this candidate | **60** | **404/404** | — |

专项 **186/186**，含原 182 项和新增 4 项。定向 **218/218**。四组零失败、跳过、取消和 TODO。原 `wp6-correction` 夹具内容未变，3/3 通过。旧值回退经原前向核验以 `MEMORY_SUPERSEDED_FIELD` 拒绝，后续回读和重启断言通过。新增夹具确认省略事项在落盘后重启保持原版本和来源水位，且另一个事项的更改仍能发布。多源夹具验证从两次不完整回包恢复时仍复用冻结包并要求完整判断与提案数组。

All **186/186** focused cases passed, including the original 182 and four new tests. All **218/218** targeted cases passed. The four groups had zero failures, skips, cancellations or TODOs. The unchanged correction fixture passed all three cases. The attempted reversal reached the forward check and then returned `MEMORY_SUPERSEDED_FIELD`, and the readback and restart assertions passed. The new publication fixture preserves the omitted item’s revision and watermark after restart and publishes another item’s supported update. The multi-source fixture verifies recovery after two incomplete replies, reusing the frozen packet and requiring all assessments and the proposals array.

两组专项覆盖全部 25 个 `test_case/offline/issue145/*.test.ts` 跟踪文件。A 组为 `{closeout-feedback,closeout-to-scope,merge-assessment,merge-lifecycle,merge-omission,merge-summary,wp6-correction,wp6-summary,wp6-world-range}.test.ts`，B 组为其余 16 个。两组定向覆盖受影响的普通发布、前向/历史来源、装包压力、Settings 与恢复。以下相对路径均位于 `test_case/offline/` 并以 `.test.ts` 结尾。

The focused groups cover all 25 tracked #145 files. Group A uses the nine files listed above, and group B runs the remaining 16. The targeted groups cover affected ordinary publication, forward and historical sources, packing pressure, Settings and recovery. The paths below are relative to `test_case/offline/` and end in `.test.ts`.

```text
定向 A / Targeted A
issue19/retry
issue124/{candidate-race,diagnostics,policy-recovery,recovery,settings-catchup,summary-identity}
issue144/{authority-natural,diagnostics,legacy-authority-recovery,main,maintenance,stale-publication,summary-bounds}
issue146/world-admission
issue147/{cycle-authority,cycle-core,diagnostics}

定向 B / Targeted B
issue2/{projection,summary-settings}
issue24/pump
issue84/summary-contract
issue93/summary-budget
issue147/{regression-cycle,regression-exit,regression-pressure,regression-proposals,regression-recovery,regression-repair,regression-settings,regression-source,summary-freeze}
runtime/settings
issue124/{main-delta,task-semantics}

复用上轮 / Earlier run reused
issue123/{capacity,diagnostics,replay,request-stability}
issue124/{memory-state,source-admission}
issue144/sources
issue146/{recovery-handoff,task-mode,world-isolation}
issue93/deadline
```

原 46 文件中，其余 11 个的既有证据沿用，范围为 Main 请求与容量原语、来源读/准入、Task 入口/隔离及传输截止期限。文件内容未变。两轮定向 TAP 的标题多重集合核对得到旧轮剩余 57/57。去重证据总计 **461/461**，其中本候选实跑 **404/404**，前次版本复用 **57/57**。首轮 **456/457** 仍保留在上文。

Eleven unchanged targeted files reuse earlier evidence on Main requests and capacity primitives, source reads and admission, Task entry and isolation, and transport deadlines. Comparing the TAP test titles with their multiplicities leaves 57/57 passing cases from the earlier run. The distinct evidence covers **461/461**, with **404/404** executed on this candidate and **57/57** carried forward. The original **456/457** first run remains recorded above.

修后准确候选的 TypeScript、基线以来 98 个变更 TS 文件的 Prettier、差异空白及 API v1 Swift 解码通过。Main 夹具 transcript 的 `memory_update` schema 复跑，接受 9 个合法形状、拒绝 5 个非法形状，另计。独立副本重建 types、API、docs，工作树无差异。准确候选文档检查 738 份 Markdown、5,655 个链接、零错误，148 个源文档、150 个本地化页面与 956 条翻译单元为当前版本。

TypeScript, Prettier across all 98 changed TS files since #144, the baseline whitespace check and API v1 Swift decoding passed. A separate Main fixture transcript check accepted nine valid schema shapes and rejected five invalid ones. Rebuilding types, API and docs in an independent worktree left it clean. Docs validation passed with 738 Markdown files, 5,655 links and zero errors. All 148 sources, 150 localized pages and 956 translation units were current.

首次安装在检出完成前启动，报 `EUSAGE` 缺锁文件，SHA-256 `2ffea30f5bb6add252252bd7f81be2d94c7835e020110fa8bd2131d68dc9c276`。完成 SHA、子模块和锁文件核验后离线重跑通过。首错发生在启动任何 PG 或产品用例前。

The initial install ran before checkout completed and returned `EUSAGE` for a missing lockfile. The first log digest is recorded above. An offline rerun passed after verifying the commit, submodule and lockfile. No database or product fixture had started.

本轮为离线复验。修后真实语义、生产周期、部署和托管 CI 为 `NOT_TESTED`，历史语义结果仍按所用候选计。 / This run provides offline evidence. Fresh live semantics, production cadence, deployment and hosted CI remain `NOT_TESTED`. Prior live outcomes retain their tested revisions. [普通发布修复 / Publication fix](merge-omission.md) · [多源对齐修订 / Multi-source alignment change](merge-assessment.md)

## 最终增量离线复验 / Final incremental offline retest

2026-12-13 HKT · 实测 / Tested `d752495638b5fbfa480346815b9c4865a3a02e5f`，对比 / Compared with `9de57e98669a16aa3db92d3564b0a430a176cf07`。

| Git 对象 / Git object | SHA-1 |
| --- | --- |
| 完整树 / Root tree | `7971a3542bfa582b8bd39dc1491a7a036fb6c775` |
| 源码 / Source `src` | `4b30cd735afc4f724f4ea03329789b5c339fafa4` |
| 离线测试 / Offline tests `test_case/offline` | `dc98f77cb61ae4ea92713b592aac7401299f4bca` |
| #145 专项 / Focused `test_case/offline/issue145` | `74f5a2372a5703b2f046485b876369df7e50ae17` |
| 文档 / Docs `docs` | `27718f6cd1ea0cbe8c33ec281fa3f692c156f5e3` |

新干净检出使用相同锁文件、Pi 对象和工具版本，从上一轮的私有离线缓存重新安装依赖。五组各用独立临时数据域、最小环境和专用 Unix socket PG。组内以 `CI=true`、专用 `SECRETARY_TEST_DATABASE_URL` 执行 `./node_modules/.bin/tsx --test --test-concurrency=1`。测试和停机前核对 PID、UID、数据路径、socket、端口、SQL 角色及无 TCP 监听。五组均已结束，`pg_ctl status` 为 3，零遗留测试库，PID 文件、socket 及锁均已清除。

The new clean checkout installed the same lockfile offline from the prior private cache and used the same Pi pin and tool versions. Each group ran serially with its own temporary domain, minimal environment and socket-only PostgreSQL cluster. Process and SQL checks verified identity and absence of TCP listeners before tests and shutdown. All five clusters finished with stopped status 3, no scenario databases and no PID file, socket or socket lock.

| 实跑组 / Executed group | 文件 / Files | PASS / Total | 首轮 TAP SHA-256 / First-run TAP SHA-256 |
| --- | ---: | ---: | --- |
| #145 专项 A / Focused A | 11 | 28/28 | `954da316d0ddb65624738002e7bf51c106c1c66009a1855daaf66af6a0834058` |
| #145 专项 B / Focused B | 9 | 115/115 | `4d9886d72ea1fd1da7cecde08683fa03bed5523af2dd138571c88b9439e0b556` |
| #145 专项 C / Focused C | 8 | 50/50 | `71111c62740572cfec7271211acb2e96582296d68d053999b6695b71ce4b6031` |
| 定向 A / Targeted A | 12 | 95/95 | `a59c904c35ddc417f9447529abb74caf0df8aa8def2d671f36a848251e248160` |
| 定向 B / Targeted B | 12 | 62/62 | `b8433052360952ef8f61a07da7d1ef5a7bbf4a258a4a8e7c8f3aed526b6ece50` |
| 本候选去重实跑 / Distinct tests on this candidate | **52** | **350/350** | — |

专项 **193/193**，含上轮 186 项及新增 7 项。受影响定向 **157/157**，五组零失败、跳过、取消和 TODO。前向夹具确认缺第二数组、无效判词和重启后的完整反转证据；WAITING 夹具核对状态读前后的 Main 投影、独立限制和字节上限；跨字段更正夹具核对精确替换、两种写入顺序的独立证明和回执、冲突阻止写入。原 `wp6-correction` 的旧值反转守卫与回读仍通过。

The focused groups passed **193/193**, including all 186 prior cases and seven new cases. Affected targeted tests passed **157/157**. All five groups had zero failures, skips, cancellations and TODOs. Forward fixtures covered the missing second array, invalid verdict and complete reversal evidence after restart. WAITING fixtures covered Main projection before and after a state read, independent restrictions and the byte ceiling. Cross-field fixtures covered exact replacement, separate proofs and receipts in both write orders, and refusal to write after a conflicting source. The earlier stale-value reversal and readback also passed.

专项覆盖全部 28 个 `test_case/offline/issue145/*.test.ts` 跟踪文件。定向 A 取前向、原件、World 权威及撤回，定向 B 取 Main 投影、头部/容量、退出与恢复。以下文件相对 `test_case/offline/`，后缀 `.test.ts`。

Focused groups cover all 28 tracked #145 files. Targeted A covers forward checks, originals and World authority and retraction. Targeted B covers Main projection, header capacity, raw exit and recovery. The paths below are relative to `test_case/offline/` and end in `.test.ts`.

```text
专项 A / Focused A
issue145/{closeout-feedback,closeout-to-scope,merge-assessment,merge-consistency,merge-forward-assessment,merge-lifecycle,merge-omission,merge-summary,merge-waiting,wp6-correction,wp6-world-range}

专项 B / Focused B
issue145/{closeout-n4,closeout-p16-t1,closeout-t1,closeout-t3u,closeout-t4,r1-b1,wp1-schedule,wp2-review,wp3-authority}

专项 C / Focused C
issue145/{wp4-maintenance,wp4-product,wp4-watermarks-pg,wp5-diagnostics,wp6-owner-recovery,wp6-response,wp6-summary,wp6-transport}

定向 A / Targeted A
issue124/{candidate-race,summary-identity}
issue144/{authority-natural,diagnostics,legacy-authority-recovery,main,maintenance,sources,stale-publication,summary-bounds}
issue147/{cycle-authority,regression-source}

定向 B / Targeted B
issue2/projection
issue123/{request-stability,upgrade}
issue124/{main-delta,memory-state,task-semantics}
issue147/{cycle-core,regression-exit,regression-pressure,regression-recovery,summary-freeze}
runtime/memory
```

原首轮 **456/457**、修后轮 **404/404** 及其前次证据 **57/57** 仍按各自版本记录；本轮分母仅为 `d752495` 的实跑。 / The original 456/457, the post-fix 404/404 and the 57/57 carried into that post-fix assessment retain their original revision scope. The denominator above covers the tests executed directly on `d752495`.

`npm run check`、相对 #144 基线 101 个变更 TypeScript 文件的 Prettier、差异空白和 Swift API v1 示例解码均通过。Main 夹具 transcript 的 schema 检查接受 9 个合法形状、拒绝 5 个非法形状，未计入 TAP。独立副本重建 types、API、docs，工作树干净。候选的 `npm run docs:check` 校验 740 份 Markdown、5,678 个本地链接、零错误，148 个源文档、150 个本地化页面和 956 条翻译单元为当前版本。

TypeScript, Prettier on all 101 changed TypeScript files since #144, the whitespace check and API v1 Swift decoding passed. The separate Main fixture transcript probe accepted nine valid schema shapes and rejected five invalid ones. Regenerating types, API and docs in another clean worktree left no differences. The candidate passed docs validation for 740 Markdown files and 5,678 local links, with zero errors and all 148 sources, 150 localized pages and 956 translation units current.

本轮安装、隔离设施、测试与构建首跑通过。后续手册提交 `9f5ee492abb902ba365dec7b72092796017381e9` 的源码、测试和配置与实测候选相同，其文档重建无差异，740 份 Markdown、5,680 个链接、960 条翻译单元检查通过。

Setup, offline fixtures and build checks passed on their first run. The companion manual commit has identical source, tests and configuration. Regenerating its docs produced no differences, and validation passed for 740 Markdown files, 5,680 links and 960 translation units.

新提示下的真实模型语义、生产周期、部署和托管 CI 为 `NOT_TESTED`。历史实跑和首错按各自候选保留。 / Fresh live semantics under the revised prompts, production cadence, deployment and hosted CI remain `NOT_TESTED`. Earlier live runs and first failures retain their tested revisions. [前向复核 / Forward checks](merge-assessment.md) · [WAITING](merge-waiting.md) · [跨字段更正 / Cross-field correction](merge-consistency.md)
