# #129 E 最终定向回归 / Final targeted regression

[Candidate acceptance](acceptance.md) | [Local review package](local-pr.md) | [Earlier E2](regress.md)

2026-12-13 · ExplodeCode6324/Secretary · `codex/issue129-task-evidence` → `main`

- 产品和测试版本 / Product and test revision `7ccbcc7ce1521180a4573497560042ea939d572f`
- 目标基线 / Target baseline `b4fd38db282083342447684fb3cd4a6f6569607d`
- Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · macOS · Node 22.22.0 · npm 10.9.4 · PostgreSQL 18.6

## 回归结果 / Regression results

与 E2 相同的 **21/21** 个计划文件均已运行。发现 **215/215** 个用例，首次实际运行全部通过，0 失败、0 取消、0 跳过、0 TODO。TAP 耗时 235.169 秒。相对 E2 新增 A12（保留受限交付要求与首次诚实提交）和 C8（向 Main 传递的内容边界）。测试清单、分文件计数和原始 TAP 见 `targeted-manifest.json`、`targeted-counts.json` 和 `targeted.tap`。

All **21/21** files planned for the E2 suite ran. All **215/215** discovered tests passed on their first execution, with zero failures, cancellations, skips or TODOs. TAP took 235.169 seconds. A12 covers preservation of blocked delivery requirements and a truthful initial submission. C8 covers what the harness passes to Main. The manifest, per-file counts and raw TAP are in `targeted-manifest.json`, `targeted-counts.json` and `targeted.tap`.

| 组 / Group | 通过 / Passed |
| --- | ---: |
| #129 A 合同 / Contracts | 12/12 |
| #129 B 核验与落盘 / Verification and persistence | 19/19 |
| #129 C 脚本自检 / Harness self-tests | 8/8 |
| #129 D 查询投影 / Query projections | 12/12 |
| #8 API · #93 failures · #94 artifacts/delivery API | 36/36 |
| Runtime task-reuse · shell · instructions | 42/42 |
| #146 task-mode · recovery-handoff · world-isolation | 21/21 |
| #124 task-semantics · #144 sources · #145 wp2-review | 25/25 |
| Runtime memory extraction and integration | 25/25 |
| #144 Main · 含 9 项 PostgreSQL / 9 backed by PostgreSQL | 15/15 |

预检首次启动在建立数据库和执行测试之前退出，原因是移植 E2 脚本时沿用了旧的输出目录深度。保留 `runner-preflight-first-failure.log` 和原脚本，修正路径检查后执行了本回执的唯一一次测试运行。

The first harness preflight stopped before any database setup or test execution because the copied E2 harness still assumed its former output-directory depth. The original runner and `runner-preflight-first-failure.log` are preserved. The corrected preflight led to the single test run recorded here.

## 静态检查 / Static checks

- `npm run check` 与相对于目标基线的 `git diff --check` 通过。Prettier 检查全部 28 个变更 TypeScript 文件，含仓库格式脚本范围内 16 个及 #129 测试和脚本 12 个，全部通过。
- `npm run check` and `git diff --check` against the target baseline passed. Prettier passed all 28 changed TypeScript files, including 16 covered by the repository formatting script and 12 #129 tests and scripts.
- 私有镜像从固定版本输入重新运行类型与 API 生成器。内部类型、公开 API 类型和 OpenAPI 三个产物逐字节一致。检查全部 21 个测试文件与固定版本逐字节一致，并核对 Pi 检出。
- The type and API generators ran in a private mirror from the frozen inputs. The internal types, public API types and OpenAPI output all matched byte for byte. All 21 test files matched the frozen revision byte for byte, and the Pi checkout matched its recorded revision.

## 停机与恢复 / Shutdown and recovery

新建 PostgreSQL 18.6 集群只开放权限为 0700 的私有 Unix 套接字。数据库角色、目录、启动时间及套接字归属已核验，SQL 和进程文件描述符检查均确认无 TCP 监听。测试以收敛的环境和 `CI=true` 运行，仅传入本轮测试 DSN。九项 PostgreSQL 用例各自创建数据库，结束后全部清理。已确认 `pg_ctl status` 为 3，实例 PID、PID 文件、套接字及其锁全部消失。停机后的物理页检查扫描了 1,248 个文件、3,882 个块，坏校验和为 0。

The fresh PostgreSQL 18.6 cluster used a private, mode-0700 Unix socket. Its role, paths, startup time and ownership were verified. SQL and process file-descriptor checks confirmed no TCP listener. The test process received the run's dedicated DSN with `CI=true` in a minimal environment. All nine PostgreSQL cases used newly created databases and removed them afterward. `pg_ctl status` returned 3, and the process, PID file, socket and socket lock were gone. Offline page verification scanned 1,248 files and 3,882 blocks with zero bad checksums.

私有 `pg/` 是已关停的物理副本。需读取时，校验档案散列后将它复制到权限为 0700 的新隔离目录，使用兼容的 PostgreSQL 18.6 及相同平台，执行 `pg_checksums --check`。启动前指定新私有套接字，设置空 `listen_addresses`，再核对目录与身份；测试用例数据库已清理，复现用例须创建全新隔离集群。将 `run-targeted.py` 复制到 `.local/` 下另一个空回归目录，保留 E2 测试清单在同级 `issue129e/regression/`，用 PostgreSQL 18.6 工具运行脚本，执行完成后核对 TAP 和停机回执。连接参数和实例身份细节留在私有原始记录。

The private `pg/` directory is a stopped physical copy. For inspection, check the archive hash, copy the data to a new mode-0700 isolated directory, and use compatible PostgreSQL 18.6 on the same platform. Run `pg_checksums --check`, start with a new private socket and empty `listen_addresses`, then verify ownership and identity. Per-case databases were removed. For a rerun, copy `run-targeted.py` into a fresh output directory under `.local/`, retain the E2 test manifest in the sibling `issue129e/regression/` directory, and use the PostgreSQL 18.6 tools. Review the TAP and shutdown receipt afterward. Raw connection and instance details stay in the private records.

本回执覆盖 AC2–6 的定向程序验证。真实模型、离线闭环演练、全套测试、整体记忆质量、benchmark、CI、合并和部署由其他证据或阶段单独登记。

This receipt covers targeted program checks for AC2–6. Live-model behavior, the offline end-to-end rehearsal, the full test suite, broad memory quality, benchmarks, CI, merge and deployment are recorded by their respective evidence or stages.
