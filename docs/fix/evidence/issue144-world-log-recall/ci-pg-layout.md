# 拆分公共读取器 CI 测试 / Public reader CI test split

2026-12-12 · Secretary Core · [PR #184](https://github.com/ExplodeCode6324/Secretary/pull/184) · `codex/issue144-world-log-recall` → `main` · 基线 / Base `ea09fe0dc0d40c4fa0db5fe4d172d80bb47a78d2` · [中文方案](../../fix_20261212_issue144_world_log_recall.md) · [English plan](../../fix_20261212_issue144_world_log_recall.en.md)

## 首错 / First failure

macOS CI 在 `6f69613071436fff7c008f53b5dd68d6c6a838b3` 运行公共读取器测试。纯 Log 路由断言通过，随后同一文件注册的 PostgreSQL 用例抛出 `CI requires SECRETARY_TEST_DATABASE_URL for PostgreSQL tests`。macOS 作业通过 `test_case/offline/benchmark/*.test.ts` 选中该文件，且未配置该变量。本地在基线上以相同环境复现，1 项通过，1 项文件级失败，退出码 1。[macOS CI 作业](https://github.com/ExplodeCode6324/Secretary/actions/runs/48911658097/job/150428291214)

The pure Log routing assertion passed on macOS CI at `6f69613071436fff7c008f53b5dd68d6c6a838b3`. The PostgreSQL case registered by the same file then threw `CI requires SECRETARY_TEST_DATABASE_URL for PostgreSQL tests`. The macOS job selects that file through `test_case/offline/benchmark/*.test.ts` and leaves that variable unset. Running the file locally on the base under the same environment reproduced one pass, one file-level failure, and exit code 1. [macOS CI job](https://github.com/ExplodeCode6324/Secretary/actions/runs/48911658097/job/150428291214)

## 修复与覆盖 / Repair and coverage

- 纯 Log 路由用例留在 [benchmark 测试文件](../../../../test_case/offline/benchmark/public-reader-policy2.test.ts)，继续由 macOS 与 Linux 选中，包括拒绝 World 选项、游标与无效过滤条件。
- The pure Log routing case remains in the [benchmark test file](../../../../test_case/offline/benchmark/public-reader-policy2.test.ts) for both macOS and Linux. It still covers rejection of World options, cursors and invalid filters.
- 将真实 PostgreSQL fixture 移至 [issue144 测试目录](../../../../test_case/offline/issue144/public-reader-policy2-pg.test.ts)。Linux `npm test` 的 `test_case/offline/**/*.test.ts` 会选中它。逐字节校验确认两项测试正文及所有断言与基线一致。改动仅涉及测试文件的拆分与导入。
- The existing [PostgreSQL fixture](../../../../test_case/offline/issue144/public-reader-policy2-pg.test.ts) now lives under `issue144`, where Linux `npm test` discovers it through `test_case/offline/**/*.test.ts`. A byte comparison confirmed that both test bodies and all assertions match the base. The code delta consists of the split and its imports.

## 验证 / Verification

```sh
env -u SECRETARY_TEST_DATABASE_URL CI=true npx tsx --test --test-concurrency=1 \
  test_case/offline/benchmark/public-reader-policy2.test.ts
CI=true python3 .local/issue144-wp2/run-pg.py ci-pg-layout/owned-pg \
  test_case/offline/issue144/public-reader-policy2-pg.test.ts
npm run check
npm run docs:check
npm exec -- prettier --check \
  test_case/offline/benchmark/public-reader-policy2.test.ts \
  test_case/offline/issue144/public-reader-policy2-pg.test.ts
git diff --check
```

本地 macOS arm64、Node 22.22.0 与 CI 同环境复测，纯路由用例 **1/1 通过**。PostgreSQL 18.6 隔离 Unix socket 集群中，迁移后的 SQL 集成用例 **1/1 通过**。两次均为 0 失败、0 跳过、0 取消。集成覆盖真实导入、查询与读取、Unicode 摘录、过滤、独立正文标识、source 隔离和 Core checkpoint 完整性。测试结束后确认本工作包创建的 PostgreSQL 已停止。两个 glob 的发现范围、TypeScript、双语文档、Prettier 和 diff 检查均通过。

The focused macOS arm64 rerun used Node 22.22.0 with the CI environment and the pure routing case **passed 1/1**. The moved SQL integration case **passed 1/1** using an isolated PostgreSQL 18.6 cluster on a private Unix socket. Both runs had zero failures, skips and cancellations. The integration exercised actual import, search and read, Unicode snippets, filters, independent document identities, source isolation and Core checkpoint integrity. The task-owned PostgreSQL was confirmed stopped. Both discovery globs, TypeScript, bilingual docs, Prettier and diff checks passed.

## 留存证据与复核 / Retained evidence and review

同一 macOS CI 作业另有 `archive.test.ts` 在等待 worker 就绪时触发 `WAIT_TIMEOUT`。此前在 `80a9fb8158c4d803fcacf28980ccf07f20d77917` 的本地聚焦复测 2/2 通过，CI 首错的根因仍未确认。本次范围为测试布局。此增量待独立复核，双平台最终 CI 待候选提交验证。

The same macOS CI job also recorded `WAIT_TIMEOUT` while `archive.test.ts` waited for its worker to become ready. The earlier focused local rerun passed 2/2 at `80a9fb8158c4d803fcacf28980ccf07f20d77917`. The cause of that CI failure remains unconfirmed. This delta covers test layout and awaits independent review and final CI on both platforms.

原 CI 日志和 archive 复测保存在 `.local/issue144-implementation-review/`，本轮运行及退出回执保存在 `.local/issue144-wp2/ci-pg-layout/`。The original CI and archive rerun logs are retained in `.local/issue144-implementation-review/`. The commands, results and exit receipts for this repair are retained in `.local/issue144-wp2/ci-pg-layout/`.

| 证据 / Evidence | SHA-256 |
| --- | --- |
| `ci-r2-macos-job-150428291214.log` | `102d6a1dba75d3e34d14f0e26856da4048b6017deab4d7846371e355231c14ee` |
| `ci-r2-archive-local.log` | `f2a57412d5b5d6617cd4133b5f21754e61d86ee01bb232d3dfb4aede59d0d468` |
| `macos-before.log` | `432811b5c1a121b1e65f8aca9bf6921788a558a1b156c97b361b4a69ac649c8b` |
| `macos-after.log` | `88887318ac7a8bcb6c3dc97630c6eee6e41418a838a26bf831545536dc10905d` |
| `body-parity.json` | `cb85af68d01aa248a0d97bca585353dffcb81936df9a3528b2a67dd43447b896` |
| `owned-pg/tests.log` | `5a9afa3e22a532f4ae32ad2875a136bc609a5504880dac3c069fed8fe9628689` |
| `owned-pg/cleanup.json` | `eb5b7fcf1e209cf1028a3e3b2b19d04c2a3eadd6010725c2c8bed0e34aa33b25` |
