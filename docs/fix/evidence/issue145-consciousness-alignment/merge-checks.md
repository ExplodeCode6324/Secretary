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
