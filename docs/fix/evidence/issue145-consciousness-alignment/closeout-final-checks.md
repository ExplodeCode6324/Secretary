# #145 最终候选定向离线复验 / Final candidate targeted offline checks

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §5.2、§8.1](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md)

## 版本与隔离 / Revision and isolation

程序实测 / Product revision `85339aba31688e7942c91358df2c288e4adae189` · 比较基线 / Comparison base `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`。

| Git 对象 / Git object | SHA-1 |
| --- | --- |
| 完整树 / Root tree | `32985fe7507f65f053b31e255b00ab9ee9885357` |
| 源码 / Source `src` | `96798b718269a069e31e4eea302af09f876abbe9` |
| 测试 / Tests `test_case` | `aa1e53d65acf676c34d976c247e66c94d34fe87e` |
| 离线测试 / Offline tests `test_case/offline` | `f174208a8ed96224e0d1192e35cd2a0d47bc5fbe` |
| #145 专项 / Focused `test_case/offline/issue145` | `c6bded2f61dd3f78cb955d10091ccbff57e37b93` |
| 文档 / Docs `docs` | `efd37fcc91ecd543c052491cffd06a2e45e7d743` |
| 锁文件 / Lockfile `package-lock.json` | `9161d5290213b19eb791442ff173a26598c066ab` |
| Pi 子模块 / Pi submodule `src/pi_resource` | `16787ad5b2dc748047f314ca1bfe7708f30f54f3` |

在本地以准确 Git 对象建独立干净副本，锁文件依赖从私有缓存用 `npm ci --offline` 安装。macOS arm64、Node 22.22.0、npm 10.9.4、PostgreSQL 18.6。每组使用最小环境、专用临时目录和仅 Unix socket 的 PG，测试文件组内串行。运行及停服前校验 PID/UID、数据路径、socket、端口、SQL 角色和无 TCP 监听。结束时两组均为停止状态 3、零遗留测试数据库，PID 文件、socket 及 lock 均已消失。

Clean private checkouts used the exact Git and Pi objects. Both lockfile installs used `npm ci --offline` with a private cache. On macOS arm64 the two suites each ran serially with Node 22.22.0, npm 10.9.4, a minimal environment and a separate Unix-socket-only PostgreSQL 18.6 cluster. Process and SQL checks verified owner, data and socket paths, port, role, and absence of TCP listeners before tests and again before shutting down. Both clusters finished with stopped status 3, zero remaining scenario databases, and no PID file, socket or socket lock.

## 程序正确性 / Correctness

| 实跑范围 / Executed scope | 文件 / Files | PASS / Total | 首次测试 TAP SHA-256 / First test TAP SHA-256 |
| --- | ---: | ---: | --- |
| #145 全部专项 / All #145 offline fixtures | 20 | 174/174 | `cc7c388571d0e9e5e56e429349187960bce9ab07660264dc88c7faae39446595` |
| 原 43 文件中受影响子集 / Affected subset of the original 43 | 14 | 74/74 | `6ee7921021fac3cda0d32f696552aef32819359d8655c3cd0c52e8d1729dcfc6` |
| 去重总计 / Distinct total | **34** | **248/248** | — |

两组 Git 路径互斥。分母取 Node TAP，跳过、取消及 TODO 均为零。以各组隔离 DSN 设置 `CI=true SECRETARY_TEST_DATABASE_URL="$isolated_pg_url"`，运行 `./node_modules/.bin/tsx --test --test-concurrency=1` 加以下准确文件清单。

The Git path lists are disjoint. Denominators come from Node TAP, with zero skips, cancellations or TODOs. Each group ran `./node_modules/.bin/tsx --test --test-concurrency=1` against the exact file list below with `CI=true` and its own `SECRETARY_TEST_DATABASE_URL`.

**#145 专项 / Focused fixtures**

```text
test_case/offline/issue145/closeout-n4.test.ts
test_case/offline/issue145/closeout-p16-t1.test.ts
test_case/offline/issue145/closeout-t1.test.ts
test_case/offline/issue145/closeout-t3u.test.ts
test_case/offline/issue145/closeout-t4.test.ts
test_case/offline/issue145/closeout-to-scope.test.ts
test_case/offline/issue145/r1-b1.test.ts
test_case/offline/issue145/wp1-schedule.test.ts
test_case/offline/issue145/wp2-review.test.ts
test_case/offline/issue145/wp3-authority.test.ts
test_case/offline/issue145/wp4-maintenance.test.ts
test_case/offline/issue145/wp4-product.test.ts
test_case/offline/issue145/wp4-watermarks-pg.test.ts
test_case/offline/issue145/wp5-diagnostics.test.ts
test_case/offline/issue145/wp6-correction.test.ts
test_case/offline/issue145/wp6-owner-recovery.test.ts
test_case/offline/issue145/wp6-response.test.ts
test_case/offline/issue145/wp6-summary.test.ts
test_case/offline/issue145/wp6-transport.test.ts
test_case/offline/issue145/wp6-world-range.test.ts
```

**既有定向回归 / Existing targeted regressions**

```text
test_case/offline/issue124/candidate-race.test.ts
test_case/offline/issue124/policy-recovery.test.ts
test_case/offline/issue124/summary-identity.test.ts
test_case/offline/issue144/authority-natural.test.ts
test_case/offline/issue144/maintenance.test.ts
test_case/offline/issue144/stale-publication.test.ts
test_case/offline/issue147/cycle-authority.test.ts
test_case/offline/issue147/cycle-core.test.ts
test_case/offline/issue147/regression-exit.test.ts
test_case/offline/issue147/regression-pressure.test.ts
test_case/offline/issue147/regression-proposals.test.ts
test_case/offline/issue147/regression-recovery.test.ts
test_case/offline/issue147/regression-settings.test.ts
test_case/offline/issue147/regression-source.test.ts
```

定向选择按普通摘要工作链，包括旧策略计划的失败和恢复、已有事项身份与模型分片接续、v5 授权、发布竞态、压力容量、退出与 Settings 接续。新 [TO 夹具](../../../../test_case/offline/issue145/closeout-to-scope.test.ts) **2/2**，确认多个普通分片按 ID 恢复冻结宿主字段，且不会采用模型伪造字段，覆盖旧计划形状、越界和仍可生成错误摘要的负例。原 [#124 身份夹具](../../../../test_case/offline/issue124/summary-identity.test.ts) **5/5**，包含 32,000 预算多分片以及脚本中断后接续。此二项已在总数内。

The targeted selection follows ordinary summaries through legacy policy recovery, stable identity and resumed segments, v5 authority, publication races, capacity pressure, exit and Settings recovery. The new TO fixture passed both cases. It verifies that multiple segments receive the frozen host fields by ID, ignores fabricated model fields, and covers legacy request shape, capacity gates and the possibility of incorrect prose. All five #124 identity cases passed, including multi-segment packing at a 32,000 input budget and resumption after a scripted interruption. Both fixture sets are included in the totals.

## 首错与历史证据 / First failures and prior evidence

本轮两组首次启动在 Bash 3.2 加载清单时以 `mapfile: command not found` 退出 127。尚未启 PG 或执行测试。原输出保留在私有 `f-bootstrap-first.log`、`r-bootstrap-first.log`，SHA-256 均为 `008fc0639512b4ac4c10447e712b088b31ac6f0ac660fa5ad21a7774ca5630f8`。用兼容的逐行读取执行，两组程序测试首跑通过。

The initial bootstrap for each group exited 127 with `mapfile: command not found` in Bash 3.2, before starting PostgreSQL or tests. The two private bootstrap logs retain the original error and exit status. The portable line reader allowed both groups to pass on their first test run.

Swift 首跑漏传示例 JSON 文件，解码器读取参数时以 `Index out of range` 退出 133。首错日志 SHA-256 为 `ef923f2d9ba1105299ef17fb1fc023a4c4782797ad495e9264e49de3b66289a8`。补齐 `docs/api/v1/examples.json` 参数后通过，未改脚本或示例。

The first Swift invocation omitted the sample JSON argument, causing an `Index out of range` trap and exit 133. Passing `docs/api/v1/examples.json` made the decoder pass with the original script and examples.

[首轮 418/420](closeout-integration.md)中的两个 #124 首错仍在原 TAP，均为 `SUMMARY_SOURCE_FRAGMENT_CAPACITY_BLOCKED`。[修后 422/422](closeout-recheck.md)属于 `64bc59d`，两个 TAP 摘要均已复核。[P18](closeout-to-interpretation.md) 的线上语义失败保持原判。[范围修复及历史回放](closeout-to-scope.md)保留早期预算失败、固定回答仍产生错误摘要的负例和此前 44/44 的集成夹具。上述历史分母均独立于本次的准确版本分母。

The first 418/420 run retains both #124 failures for `SUMMARY_SOURCE_FRAGMENT_CAPACITY_BLOCKED`. The prior 422/422 applies to `64bc59d`; both TAP digests matched its receipt. P18’s live semantic failure stands. The scope repair receipt retains the early capacity failures, the incorrect prose produced by the fixed-response replay, and the previous 44/44 fixture result. These historical counts are outside the exact-revision total above.

## 构建与文档 / Build and documentation

- `npm run check`、从 main 基线变更的 93 个 TS 文件的 Prettier 检查、`git diff --check 5413fdf3..85339ab` 和 API v1 Swift 示例解码通过。 / TypeScript, Prettier across the 93 TypeScript files changed from main, the baseline whitespace check and Swift API v1 example decoding passed.
- 独立副本执行 `npm run types:generate`、`npm run api:generate`、`npm run docs:generate`，差异和工作树状态均为空。产品提交的 `npm run docs:check` 校验 722 份 Markdown、5,439 个本地链接、零错误，148 个源文档、150 个本地化页面、949 条翻译单元为当前版本。 / Type, API and docs regeneration in a separate checkout produced an empty diff and clean status. The product revision’s docs check passed for 722 Markdown files and 5,439 local links, with 148 sources, 150 localized pages and 949 current translation units.
- 现行手册再以 `2fd91a7d82c77bbfffff5d0d8e8262beecd1dde8` 核对。源码、测试、锁文件与程序实测提交一致。[中文](../../../memory-and-prompts.md)及[英文](../../../en/memory-and-prompts.md)说明分片输入补回、旧计划恢复、World 专用提示及替换字段；生成无差异，文档检查 723 份 Markdown、5,449 个本地链接、零错误，952 条翻译单元为当前版本。回执在独立副本暂存后另做链接检查。 / Reviewed the current manuals at the stated docs revision, with source, tests and lockfile identical to the tested commit. Both manuals cover scoped segment inputs, saved-plan recovery, World-specific guidance and replacement fields. Regeneration was clean, all links passed, and the translation units were current. The staged receipt received a separate link check.

私有记录目录为 `.local/k145.6hmtZ28n/`，其中 `f/first.tap`、`r/first.tap` 的摘要见上表，另含准确文件清单、设施核验、安装、构建和文档日志。 / The private run directory holds both TAP files, the input lists, cluster identity checks, installation, build and documentation logs.

**本轮 NOT_TESTED** · 修复后真实模型语义、自然 T2/T3 漏记发现与采用、T4 纯冷读取用、生产周期、部署和托管 CI。P16/P18/P19 的历史回执按各自版本计，#125 规模验证及 #126 首版验收沿用原有边界。完整 benchmark 为 `NOT_REQUIRED_BY_MASTER_SCOPE`。

**NOT_TESTED in this run** · Live semantic behavior after this change, natural T2/T3 omission discovery and adoption, T4 cold retrieval and use without resident carry, production cadence, deployment and hosted CI. P16/P18/P19 remain version-bound. Scale validation and first-release acceptance remain with #125 and #126. The full benchmark remains `NOT_REQUIRED_BY_MASTER_SCOPE`.
