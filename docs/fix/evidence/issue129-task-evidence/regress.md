# #129 E2 · 较早候选定向回归与隔离演练 / Earlier candidate regressions and isolated rehearsal

[候选验收 / Candidate acceptance](acceptance.md) · [本地送审 / Local review package](local-pr.md)

2026-12-13 · `ExplodeCode6324/Secretary` · `codex/issue129-task-evidence` → `main`

- 候选 / Candidate `ed87c1f88b9207b36ccba82741d19aa72fc827d5`
- 目标基线 / Target baseline `b4fd38db282083342447684fb3cd4a6f6569607d`
- Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · macOS · Node 22.22.0 · npm 10.9.4 · PostgreSQL 18.6

## 命令与覆盖 / Commands and coverage

```zsh
npm run check
npm run docs:check
npx tsx --test --test-concurrency=1 \
  test_case/offline/issue129/{a,b,c,d}/*.test.ts \
  test_case/offline/{issue8/api,issue93/failures,issue94/artifacts,issue94/delivery-api}.test.ts \
  test_case/offline/runtime/{task-reuse,shell,instructions,memory-extraction*}.test.ts \
  test_case/offline/issue146/{task-mode,recovery-handoff,world-isolation}.test.ts \
  test_case/offline/{issue124/task-semantics,issue144/sources,issue144/main,issue145/wp2-review}.test.ts
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/offline/issue129/c/rehearse.ts e2-ed87c1f
```

定向命令传入全部 21 个测试文件的显式路径，测试进程只获分配本轮 PostgreSQL 的 DSN，`CI=true` 使丢失 DSN 成为错误。`npm run check` 与候选文档的 `npm run docs:check` 均通过，覆盖 748 份 Markdown、5767 个本地链接和 150 份本地化页面。E3 修改文档后的检查单独登记。

The test invocation explicitly expanded all 21 paths. Its database setting addressed only this run's private PostgreSQL, and `CI=true` made a missing DSN an error. Type checking and the candidate's documentation check passed, covering 748 Markdown files, 5,767 local links and 150 localized pages. Record the checks on any subsequent E3 documentation changes separately.

21/21 个计划文件均已运行，发现的 **213/213** 个用例首次全部通过，0 失败、0 取消、0 跳过、0 TODO。TAP 运行时间 258.517 秒。本轮未产生测试首错，无重跑。候选相对目标基线的差异空白检查通过。

All 21 planned files ran and **213/213** discovered tests passed on the first attempt, with zero failures, cancellations, skips or TODOs. TAP recorded 258.517 seconds. There were no test failures or reruns. The candidate diff against the target baseline passed `git diff --check`.

| 组 / Group | 通过 / Passed |
| --- | ---: |
| #129 A 合同 / Contracts | 11/11 |
| #129 B 核验与落盘 / Verification and persistence | 19/19 |
| #129 C 脚本自检 / Harness self-tests | 7/7 |
| #129 D 查询投影 / Query projections | 12/12 |
| #8 API · #93 failures · #94 artifacts/delivery API | 36/36 |
| Runtime task-reuse · shell · instructions | 42/42 |
| #146 task-mode · recovery-handoff · world-isolation | 21/21 |
| #124 task-semantics · #144 sources · #145 wp2-review | 25/25 |
| Runtime memory extraction and integration | 25/25 |
| #144 Main · 含 9 项实际 PostgreSQL / 9 backed by PostgreSQL | 15/15 |

AC2–3 覆盖逐项缺失、虚报、格式和类型错误、错误来源和跨执行指针、部分覆盖、同长度改写与 CAS 损坏、链接和删除、重开与历史读取。AC4 覆盖两种模式的权限和 World 隔离、明确限制、批准与拒绝、过期、超时、截断、取消和未知效果恢复。AC5–6 覆盖提案和查询入口、旧记录、续作及 REDO、留存和容量、记忆提取及 #127 的来源范围和缺口样例。

AC2–3 exercises missing evidence, false claims, format and type errors, invalid sources and foreign pointers, partial coverage, same-length replacement and CAS corruption, links and deletion, reopen and historical reads. AC4 exercises authority and World isolation in both modes, explicit restrictions, approvals and denials, expiry, timeouts, truncation, cancellation and unknown-effect recovery. AC5–6 exercises proposal and query entry points, legacy records, continuations and REDO, retention and response limits, memory extraction and the #127 source-span and coverage-gap examples.

## AC1 离线演练 / Offline AC1 rehearsal

一次 `FIXTURE_ONLY` 演练通过，耗时 12,164 ms，12 次合成流入口，0 外部请求，0 未决。通过 Core API 下载了 13 字节的合成产物，SHA-256 为 `2b3c414f5feb09e88fe73624bd51685d63d0614c3d6f57a64deb3ea1a13620a8`。初始交付的数值为 37，C1 通过，签收文件 C2 缺失，C3 待 Master 判断。工作区改成 38 后，追问仍呈现交付版本 37，并将 C1 当前结论降为 `NOT_VERIFIED`。两轮检查核对了查询的实际可见内容、API 回执与末答，未发现重派。

One `FIXTURE_ONLY` rehearsal passed in 12,164 ms with 12 synthetic stream entries, zero external requests and zero unresolved outcomes. The Core API served the 13-byte artifact with the SHA-256 above. The delivered value was 37, C1 passed, the C2 signed file was absent and C3 remained for Master. After the workspace changed to 38, the follow-up preserved the historical delivery at 37 and downgraded the current C1 status to `NOT_VERIFIED`. Both turns checked visible query contents, API receipts and final replies and found no repeat dispatch.

## 停机与恢复材料 / Shutdown and recovery evidence

定向回归新建私有、仅 Unix 套接字的 PostgreSQL 18.6 集群。运行前通过 SQL 核对目录、套接字、角色、数据库、无 TCP 监听与启动身份。九项 PostgreSQL 场景各自使用新数据库，结束后确认临时场景数据库均已移除。定向库 `pg_ctl status` 返回 3，PID 文件、进程和套接字全部消失。定向库数据目录、测试 TAP 和命令及核验记录均随 E 归档，复测时重新创建隔离集群。

Targeted regressions used a new PostgreSQL 18.6 cluster accessible through a private Unix socket. SQL confirmed directory, socket, role, database, absence of a TCP listener and startup identity. The nine PostgreSQL fixtures each used a newly created test database, and no per-test database remained afterward. The regression cluster returned `pg_ctl status` code 3 and its PID file, process and socket were gone. Preserve its data directory, TAP output, commands and verification with E's archive. Use a fresh isolated cluster for a rerun.

演练的原库和恢复库走独立私有 Unix 套接字。逻辑备份恢复后，四张表的行数和摘要逐表一致。两库均核对归属，确认 `pg_ctl status` 返回 3，PID 文件、进程和套接字全部消失。保留两库的原始数据目录、备份、演练证据和停机回执，交由 E 汇总校验与私有归档。恢复时使用相同版本 PostgreSQL 的新隔离集群，通过 `pg_restore` 载入备份，重新核对四张表的行数和摘要。私有目录、连接参数与实例标识仅保留在原始记录。

The rehearsal source and restore databases used separate private Unix sockets. A logical restore matched counts and digests for all four tables. Both clusters passed ownership checks and confirmed shutdown through `pg_ctl status` code 3 and absence of their PID files, processes and sockets. Their physical data, dump, rehearsal evidence and shutdown receipts accompany E's verification and private archival. Restore into a fresh same-version PostgreSQL cluster with `pg_restore` and compare all four table counts and digests. Private paths, connection details and instance identifiers are retained with the raw evidence.

E2 的真实模型语义、整体记忆质量、完整 benchmark、CI、合并及部署登记为 `NOT_TESTED`。真实 AC1 结论由 E1 单列。

E2 records live model semantics, broad memory quality, the full benchmark, CI, merge and deployment as `NOT_TESTED`. E1 reports live AC1 separately.
