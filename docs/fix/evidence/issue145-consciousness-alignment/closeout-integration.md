# #145 收尾离线集成 / Closeout offline integration

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §5.2、§8.1](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md)

**组合专项 170/170 通过。首轮定向回归捕获普通摘要分片容量门禁回归，待修复后复验。** / **All 170 focused cases passed. The first targeted run found an ordinary-summary fragment capacity regression pending repair and retest.**

## 版本和设施 / Revision and isolation

比较基线 / Comparison base `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`。实际运行提交 / Tested commit `1cb47ad1d936744c897cfd7296f85ff814b36eac`。使用该提交的干净私有副本，离线复用 npm 缓存并按锁文件重新安装依赖。 / A clean private copy of that commit used a fresh lockfile installation from an offline npm cache.

| Git 对象 / Git object | SHA-1 |
| --- | --- |
| 完整树 / Root tree | `b835c1ea4b6f311ffc3d37d1801e936853572cec` |
| 源码树 / Source tree `src` | `ad4ae17f3be0cd5ac094b472e545ff2b10417f55` |
| 测试树 / Test tree `test_case` | `db44711cd18a09a49bec4cb2cd1b3d3a1e325229` |
| 离线测试树 / Offline test tree `test_case/offline` | `bf349eb89c47c669a829beadb1d2d05bd1cc50c2` |
| #145 离线树 / Focused offline tree `test_case/offline/issue145` | `be53b2920b8d496b758721eabf624f8db2b88903` |
| 文档树 / Docs tree `docs` | `bb019c641db0b247376625a5c6d5ac8a75c84adb` |
| 锁文件 / Lockfile `package-lock.json` | `9161d5290213b19eb791442ff173a26598c066ab` |
| Pi 子模块 / Submodule `src/pi_resource` | `16787ad5b2dc748047f314ca1bfe7708f30f54f3` |

macOS arm64、Node 22.22.0、npm 10.9.4、PostgreSQL 18.6。两组分别初始化私有 PG，只使用 Unix socket。开始和停服前校验 PID/UID、目录、socket、端口、SQL 角色及无 TCP 监听。测试以最小环境和专用数据库 URL 运行，PG 场景独立建库。两组均已停服并验证状态 3，PID 文件、socket 和 lock 均消失。

Both groups used separate socket-only PostgreSQL clusters on macOS arm64. Process, filesystem and SQL identity were verified before tests and again before shutdown. The suites ran serially with only their own test DSN injected. Both clusters stopped with status 3. Their PID files, sockets and socket locks were absent.

## 结果 / Results

| 程序正确性 / Correctness | 文件数 / Files | PASS / total | 首轮 TAP SHA-256 / First-run TAP SHA-256 |
| --- | ---: | ---: | --- |
| #145 全部专项 / All #145 offline fixtures | 18 | 170/170 | `996a1a0857902bf87489f0054645d0ead58829f9e4107e6e3aae8f6a5f02d9f5` |
| 受影响调用方 / Affected callers | 43 | 248/250 | `fb0cd160e1b9036a953a05e5691bb06401deccfc880b235e05e0ac1cbab58e1d` |
| 去重合计 / Distinct total | 61 | **418/420** | — |

两组文件集合互斥，分母使用 Node TAP 用例总数。取消、跳过与待办均为 0。收尾夹具 T4 5、T3U 13、N4 7、T1 1 已计入 #145 专项。 / Counts come from TAP totals on disjoint file lists. Cancellation, skip and TODO counts were all zero. The five T4, thirteen T3U, seven N4 and one T1 cases are included in the focused denominator.

| 收尾项 / Item | 在本版本执行的离线证据 / Offline evidence executed on this revision |
| --- | --- |
| [T4](closeout-t4.md) | 普通 v5 摘要接受具有关联的有效 World 新增。无事项范围时保留目标前像，允许另一个事项推进。伪造引文、混合未授权新增与未处置提案仍被拒绝。重开 Store 核对发布结果。 / Ordinary v5 accepts a valid linked World addition. A read-only supplement preserves the target prior state while independent work advances. Forged or mixed unauthorized edits and unresolved proposals still fail. Store reopen checks publication. |
| [T3U](closeout-t3u.md) | 同一 Master 来源补全等待范围，精确移除已答问题，保留原义务与身份。普通维护、索引及退出后，在重开的 Store 中检查 Main 输入只含有效范围与等待通知。并发 post-U 恢复在发布前阻止过时取消。 / A sourced waiting completion preserves the original obligation and identity, removes the exact answered question and survives a cold Main request after ordinary maintenance, indexing and exit. A post-U keep invalidates stale cancellation at publication. |
| [N4](closeout-n4.md) | 登记异常、读故障及丢确认期间，Main、Settings 和普通维护继续。验证首错留痕、写权丢失传播、共享 drain、多个到期边界合并、原 pending 接续及单次派发。 / Main, Settings and ordinary maintenance continue over due-registration, read and lost-acknowledgement faults. Fixtures check the first fault record, propagation of lost writability, shared drain, coalescing of multiple due boundaries and one dispatch for the saved pending trigger. |
| [T1](closeout-t1.md) | 同一修正及两套带签样限定保留在后续 Main 请求，另行记录 World 直读和被拒更新。现文提示与历史回执可区分，达到头部预算边界时保留回执。 / Successive Main requests keep the corrected value and two signed sets qualifier. A direct World read and rejected stale update are observed separately. Current-text guidance distinguishes the historical receipt and yields to it at the header size limit. |
| 恢复 / Recovery | #145 含预备候选及提交丢确认的进程更换，PG 水位重开，来源缺失与恢复，已存响应、截断、终局拒绝对账及替代派发防重。定向回归含旧 v5 计划、普通提取与原文退出、Settings 接续、压力/容量及 Task World 准入隔离。 / #145 covers process replacement at candidate preparation and lost publication acknowledgement, SQL watermarks, original-source restoration, saved responses, truncation, terminal refusals and successor deduplication. Adjacent fixtures exercise legacy v5 plans, extraction and raw exit, Settings recovery, pressure/capacity and Task World isolation. |

以各组独立 PG URL 执行以下文件。 / Commands use one isolated test DSN per group.

```sh
CI=true SECRETARY_TEST_DATABASE_URL="$isolated_pg_url" \
  ./node_modules/.bin/tsx --test --test-concurrency=1 test_case/offline/issue145/*.test.ts

CI=true SECRETARY_TEST_DATABASE_URL="$isolated_pg_url" \
  ./node_modules/.bin/tsx --test --test-concurrency=1 \
    test_case/offline/issue2/projection.test.ts \
    test_case/offline/issue19/retry.test.ts \
    test_case/offline/issue24/pump.test.ts \
    test_case/offline/issue84/summary-contract.test.ts \
    test_case/offline/issue93/deadline.test.ts \
    test_case/offline/issue123/{capacity,diagnostics,replay,request-stability}.test.ts \
    test_case/offline/issue124/{candidate-race,diagnostics,main-delta,memory-state,policy-recovery,recovery,settings-catchup,source-admission,summary-identity,task-semantics}.test.ts \
    test_case/offline/issue144/{authority-natural,diagnostics,legacy-authority-recovery,main,maintenance,sources,stale-publication}.test.ts \
    test_case/offline/issue146/{recovery-handoff,task-mode,world-admission,world-isolation}.test.ts \
    test_case/offline/issue147/{cycle-authority,cycle-core,diagnostics,regression-cycle,regression-exit,regression-pressure,regression-proposals,regression-recovery,regression-repair,regression-settings,regression-source,summary-freeze}.test.ts \
    test_case/offline/runtime/settings.test.ts
```

## 定向回归首错 / First targeted regression failure

[既有 #124 多分片用例](../../../../test_case/offline/issue124/summary-identity.test.ts) 在 32,000 的摘要输入预算触发 `SUMMARY_SOURCE_FRAGMENT_CAPACITY_BLOCKED`。首例作业为 FAILED，预期 COMMITTED。第二例在预定的脚本流中断边界之前失效。原定向 TAP 包含两条完整首错。以下重跑使用相同锁文件、Pi 子模块和测试对象 `a401c21d5c698b1d2e2cf25828aae75be9d7e39c`，与主分母重叠。

Two existing #124 identity fixtures hit `SUMMARY_SOURCE_FRAGMENT_CAPACITY_BLOCKED` with a 32,000 summary input budget. The first case expected COMMITTED and recorded FAILED. The second stopped before its scripted stream interruption. The first targeted TAP retains both failures. The comparisons used the same test blob `a401c21d5c698b1d2e2cf25828aae75be9d7e39c`, lockfile and Pi pin. They overlap the main denominator.

| 比较版本 / Comparison | PASS / total | TAP SHA-256 |
| --- | ---: | --- |
| main 5413fdf3 | 5/5 | `8cea77d1b811b7e5410bedd8dd83ed1adf8d3be63bea6301bedc043289e65c7b` |
| 本次收尾前 / Before closeout 96a178c | 5/5 | `c01bc04b9e012697906b800207069a9945f5368971c79e9613ae2b8abd124849` |
| T4 直接父提交 / Direct parent 7369f32 | 5/5 | `5d37892416a9067fe96652d47bf72016ec61fe465194c017fb4233c6d44a39a5` |
| T4 cb4ecb8 | 3/5 | `cb6269b4515a2fd4ef46f0bed80d48eda3ddec40ffcec983c104bea443eee8e2` |
| 集成候选 / Integrated candidate 1cb47ad | 3/5 | `74b06b1046da27eaac88a4d7961eb4bfbb2b97b36f2cf769edd5bb53ce5488ca` |

T4 将 `ORDINARY_SUMMARY_SYSTEM` 的 World 目标范围说明用于所有普通计划，包括无 World 补充的 raw-only 计划。异常发生在 `createSummaryPlan` 装包阶段；后续的无范围 World 隔离分支尚未运行。新增固定提示开销使原预算下至少一个必需的来源片段无法装包。修复以及修后验证交接给专项执行与复验。

T4 applied the World target-scope note to all ordinary plans, including raw-only plans. The failure occurs when `createSummaryPlan` packs the sources, before the unscoped World path can run. Repair and post-repair verification are handed back to the designated executors.

## 构建与首错 / Build and first failures

`npm run check`、对基线差异内 90 个 TS 文件的 Prettier、`git diff --check 5413fdf3..1cb47ad` 均通过。`npm run types:generate`、`npm run api:generate` 和 `npm run docs:generate` 在第二份私有副本重建，跟踪文件零差异。API v1 Swift 示例解码通过。原候选 `npm run docs:check` 为 714 份 Markdown、5,382 个本地链接、零错误，148 个源文档、150 份本地化页面及 943 条翻译单元为当前版本。本回执另在已暂存状态检查。 / TypeScript, Prettier on all 90 added or modified TypeScript files and the baseline diff whitespace check passed. Regenerating contracts, API and manuals in a separate copy produced no tracked differences. The API v1 Swift examples decoded successfully. The candidate's docs check covered 714 Markdown files and 5,382 local links with zero errors, and verified 148 sources, 150 localized pages and 943 translation units. The staged receipt received a separate check.

首个私有安装缓存为空，`npm ci --offline` 报 `ENOTCACHED`。复制已有本机包缓存到私有目录后，同一锁文件离线安装通过。首轮生成物一致，实际生成副本的状态检查看到其私有依赖符号链接。仅在该副本精确排除此链接后复跑，工作树干净。比较用副本首次缺少已固定的 Pi 子模块，初始化后重跑。各项设施首错保留。产品包原首错及归档重放分别见上表各回执。 / The empty private cache caused the first offline install to return ENOTCACHED. A copy of the existing package cache resolved setup with the same lockfile. Initial generated bytes matched. The first status check reported the private dependency symlink, and a rerun with a path-specific exclusion verified a clean generated copy. The first comparison copies lacked the pinned Pi submodule and were rerun after initialization. Setup logs are preserved. Earlier product failures and historical replays retain their original receipts above.

| 私有首错日志 / Private first-failure log | SHA-256 |
| --- | --- |
| Offline dependency setup | `e7ce1f9c4104722ae3861c70987bc5eeac3fea26f2a6c4215d909f0dc9efc5ba` |
| Generator working-copy status | `cf8b9e3c1e47cd671f179e23127d98edb70689fbf4ed08f9960baec974f11cfc` |

本回执的 `NOT_TESTED` 范围包括新真实模型、历史归档回放复跑、T4 同血缘真实退出/进程更换/冷读、T3U/T1 新真实作答、T2/T3 自然遗漏、生产周期与部署、托管 CI。明确的 #125 规模及 #126 首版验收边界继续适用。完整 benchmark 为 `NOT_REQUIRED_BY_MASTER_SCOPE`。 / Fresh provider behavior, historical archive re-execution, T4's same-lineage live exit/restart/cold access, fresh T3U and T1 answers, natural T2/T3 omissions, production cadence, deployment and hosted CI remain outside this receipt. The #125 scale and #126 acceptance boundaries still apply. The full benchmark remains `NOT_REQUIRED_BY_MASTER_SCOPE`.
