# #145 修后离线复验 / Post-repair offline recheck

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §5.2、§8.1](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md)

## 实测版本和隔离 / Tested revision and isolation

实际运行 / Tested `64bc59db6ecdd93026122b1a33dca1521be859f0`。目标基线 / Main baseline `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`。

| Git 对象 / Git object | SHA-1 |
| --- | --- |
| 完整树 / Root tree | `21b7eb90992c7439e6e5bbef5ce8a9abc4e86a17` |
| 源码树 / Source tree `src` | `d522c919a6edba4b24d444c8c4a527ea3aa537c7` |
| 测试树 / Test tree `test_case` | `e10589f665ba45ce82fe150fa47d60b2f2ea89d7` |
| 离线测试树 / Offline test tree `test_case/offline` | `d954a9bac29634004762574bd15100104e3a497d` |
| #145 离线树 / #145 offline tree | `19a8624a4fddb7b075bd415cf9a48cf50306226e` |
| 文档树 / Docs tree `docs` | `f7be327e0939016a6640a8da457e543b24a6fd77` |
| 锁文件 / Lockfile `package-lock.json` | `9161d5290213b19eb791442ff173a26598c066ab` |
| Pi 子模块 / Submodule `src/pi_resource` | `16787ad5b2dc748047f314ca1bfe7708f30f54f3` |

使用该提交及 Pi 固定提交的独立干净本地副本。用复制后隔离的 npm 缓存按锁文件执行 `npm ci --offline`。macOS arm64、Node 22.22.0、npm 10.9.4、PostgreSQL 18.6。两组串行运行，每组有自己的临时目录、最小环境与 Unix socket PostgreSQL。执行前和停服前校验 PID/UID、数据目录、socket、端口、SQL 角色以及网络监听为空。场景各自建库。结束时两组服务器状态均为 3，PID 文件、socket 和 socket lock 均消失。

Clean private checkouts used the tested commit and pinned Pi commit. Each lockfile installation ran with `npm ci --offline` against an isolated copy of the npm cache. Both groups ran serially on macOS arm64 with Node 22.22.0, npm 10.9.4 and PostgreSQL 18.6. Each group used its own temporary directories, minimal environment and Unix-socket PostgreSQL instance. The runner checked process, filesystem and SQL identity and verified no TCP listeners before running and shutting down. PostgreSQL fixtures created their own databases. Both allocated clusters returned stopped status 3, with their PID files, sockets and socket locks removed.

## 程序正确性 / Correctness

| 范围 / Scope | 文件 / Files | PASS / total | TAP SHA-256 |
| --- | ---: | ---: | --- |
| #145 全部专项 / All #145 offline fixtures | 19 | 172/172 | `3e57d7bfe3b003d5e56cf750b900785e792f81a8cd1e43f29fa90f485e0c3d8e` |
| 首轮 43 个定向文件 / Same 43 targeted files as the first run | 43 | 250/250 | `dd78bb5233de6d11b49f1f2f255e67f9a86abf139761824bff694806dbb80da7` |
| 去重合计 / Distinct total | **62** | **422/422** | — |

定向完全沿用[首轮清单](closeout-integration.md#结果--results)，包含原失败的 #124 文件。专项按 `test_case/offline/issue145/*.test.ts` 展开，新增 P16 T1 文件，T4 文件新增 raw-only 提示断言。两组清单交集为零。各组均以其专用 PG URL、`CI=true` 和 `./node_modules/.bin/tsx --test --test-concurrency=1` 执行。分母来自 TAP，用例跳过、取消和 TODO 均为 0。

The targeted run used the original 43-file list, including the #124 file with both prior failures. The focused glob gained the P16 T1 file and the T4 file gained a raw-only prompt case. The lists are disjoint. Each group used its own DSN with `CI=true` and `./node_modules/.bin/tsx --test --test-concurrency=1`. TAP counted zero skips, cancellations and TODOs.

| 包含在分母内 / Included in totals | 修后验证 / Post-repair checks |
| --- | --- |
| [#124 分片身份 / Fragment identity](../../../../test_case/offline/issue124/summary-identity.test.ts) | 5/5。原文件 Git blob `a401c21d5c698b1d2e2cf25828aae75be9d7e39c`。32,000 预算夹具完成多分片提交，脚本中断恢复保留模型可见身份并重用已完成分片。 / The unchanged fixture completed a multi-segment commit under the configured 32,000 budget. The scripted interruption retained model-visible identity and reused completed segments. |
| [T4 容量 / Capacity](closeout-capacity.md) | 6/6。raw-only 请求使用基础提示。保留有效关联新增和无关联隔离，伪造引文、混合未授权编辑与未处置提案继续拒绝。 / Raw-only requests use the base prompt. Linked edits still work, unlinked edits stay isolated, and forged quotes, mixed unauthorized edits and unresolved proposals fail. |
| [P16 T1](closeout-p16-t1.md) | 1/1。先拒绝改述和单位移位，随后确认同源的单词替换，保留首错、原义务和两套签样，重复提案不重复写入。 / The fixture rejects paraphrasing and unit movement, then admits the sourced single-word correction with the first failure, original obligation and two signed sets retained. The repeated proposal produced one write in total. |
| [T3U](closeout-t3u.md)、[N4](closeout-n4.md)、[T1](closeout-t1.md) | 分别 13/13、7/7、1/1。等待范围、post-U 发布竞态、到期登记故障与恢复、修正后 Main 请求均通过。 / Waiting-scope correction, the post-U publication race, due registration and recovery, and corrected Main requests all passed. |

## 首错和私有记录 / First failures and private records

[首轮集成](closeout-integration.md)保留原结果 418/420。首个失败为 #124 普通摘要装包触发 `SUMMARY_SOURCE_FRAGMENT_CAPACITY_BLOCKED`，作业实际 FAILED，预期 COMMITTED。第二项在预定脚本流中断前遇到同一门禁。原专项和定向 TAP 的 SHA-256 已核对一致，原回执与记录保留。修后专项及定向首跑无失败。

The first integration stays recorded as 418/420. The first #124 case hit `SUMMARY_SOURCE_FRAGMENT_CAPACITY_BLOCKED` during packing and recorded FAILED where it expected COMMITTED. The second hit the same error before its scripted stream interruption. The original focused and targeted TAP digests still match the first receipt. Both post-repair suites passed on their first attempt.

隔离日志保存在验证检出的私有目录 `.local/j145.HJ14zaOF/`。`r/first.tap` 与 `f/first.tap` 的 SHA-256 见上表。同目录含两个准确文件列表、退出码、PG 建库和身份检查、安装、构建和文档检查日志。首次集成、容量诊断和 P16 历史回放继续见各自回执。

The private run directory `.local/j145.HJ14zaOF/` holds the TAP files, exact input lists, exit codes, PostgreSQL initialization and identity logs, installation and build logs, and documentation checks. The first integration, capacity diagnostics and P16 historical replay remain in their original receipts.

## 构建、格式及文档 / Build, formatting and docs

`npm run check`、基线差异内 92 个 TS 文件的 Prettier 检查与 `git diff --check 5413fdf3..64bc59db` 通过。另用独立干净副本运行 `npm run types:generate`、`npm run api:generate`、`npm run docs:generate`，Git diff 和状态均为空。API v1 Swift 示例解码通过。候选的 `npm run docs:check` 检查 717 份 Markdown、5,404 个本地链接、零错误，148 份源文档、150 份本地化页面以及 949 条翻译单元为当前版本。回执暂存后另做文档检查。

TypeScript, Prettier on all 92 changed TypeScript files, and the baseline diff whitespace check passed. Type, API and documentation regeneration in a separate clean copy produced an empty Git diff and status. The Swift API v1 example decoder passed. The candidate's documentation check found no errors in 717 Markdown files and 5,404 local links, and verified 148 sources, 150 localized pages and 949 translation units. A separate documentation check covered the staged receipt.

**本次复验 NOT_TESTED** · 新真实模型、重新执行历史回放、T4 同血缘真实原文退出、进程更换与冷读、T3U/T1 新真实作答、T2/T3 自然遗漏、生产周期及部署、托管 CI。#125 的规模验证和 #126 首版验收沿用各自边界。完整 benchmark 为 `NOT_REQUIRED_BY_MASTER_SCOPE`。

**NOT_TESTED in this recheck** · Fresh provider behavior, fresh execution of historical replays, T4 same-lineage live raw-context exit, process replacement and cold access, fresh T3U/T1 answers, natural T2/T3 omissions, production cadence and deployment, and hosted CI. Scale validation and first-release acceptance remain with #125 and #126. The full benchmark remains `NOT_REQUIRED_BY_MASTER_SCOPE`.
