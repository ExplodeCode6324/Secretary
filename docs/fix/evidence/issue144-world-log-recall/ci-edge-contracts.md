# Linux CI 的 World 读取与诊断示例 / World read and diagnostics examples in Linux CI

2026-12-12 · Secretary Core · [PR #184](https://github.com/ExplodeCode6324/Secretary/pull/184) · `codex/issue144-world-log-recall` → `main` · 本工作包基线 / Local base `25193004e6eabecf80809f9f935e61074ca68d10`

## 首错 / First failures

[Linux Verify](https://github.com/ExplodeCode6324/Secretary/actions/runs/48907696143/job/150414769536) 在 `e91ac219ba14b0d8bd29393606f9393911da2686` 报出以下两项失败。本地在同一个测试入口以隔离 PostgreSQL 重现了两项首错，0/2 通过，无跳过。

[Linux Verify](https://github.com/ExplodeCode6324/Secretary/actions/runs/48907696143/job/150414769536) reported these two failures at `e91ac219ba14b0d8bd29393606f9393911da2686`. Both reproduced locally through the same test entry points with isolated PostgreSQL, with 0/2 passing and no skips.

| 入口 / Entry point | 首错 / First failure |
| --- | --- |
| `test_case/offline/issue21/world.test.ts:72` | 已解析的主体没有事实，完整查询得到 `no_hit`，旧测试期待 `ready`。 The resolved subject had no facts. The complete query returned `no_hit` and the old test expected `ready`. |
| `test_case/offline/issue8/api.test.ts:492` | 公开 `Core` DTO 校验报 `INVALID_REQUEST`，样例的两个诊断版本字段仍为 v2。 Public `Core` DTO validation returned `INVALID_REQUEST`. The example still advertised diagnostics v2 in both version fields. |

## 修正 / Corrections

1. 通过 owner 入口提交一条带 Master 来源的 [World 测试事实](../../../../test_case/offline/issue21/world.test.ts)。经真实 Main 工具核对旧 `subject_id`、别名及别名加 `subject_id: null`，三种选择器均返回同一主体的可验证类型化来源并可读取原文；空主体返回完整 `no_hit`、空行和空续页游标。两个非空选择器仍触发 `SELECTOR_CONFLICT`，包含指向同一实体的情形。

   Commit a Master-sourced [World test fact](../../../../test_case/offline/issue21/world.test.ts) through the owner entry point. Legacy `subject_id`, alias, and alias with `subject_id: null` each return a verifiable typed reference to the same subject's readable original through the actual Main tool. The empty subject returns a complete `no_hit`, empty rows, and no continuation cursor. Both non-null selectors still trigger `SELECTOR_CONFLICT`, including when they resolve to the same entity.
2. 将 [公开 JSON 示例](../../../api/v1/examples.json) 中 `Core.capabilities.diagnostics` 改为 `diagnostics_schema_version: "3"` 和 `capability_version: 3`。[Swift 解码示例](../../../api/v1/decode-examples.swift) 验证这两个公开字段。原有 Issue #8 测试继续按公开 schema 校验示例和实际 API DTO。

   Set `diagnostics_schema_version: "3"` and `capability_version: 3` in `Core.capabilities.diagnostics` in the [public JSON example](../../../api/v1/examples.json). The [Swift decoding example](../../../api/v1/decode-examples.swift) verifies both public fields. The existing Issue #8 test continues to validate the example and actual API DTOs against the public schema.

## 验证 / Verification

```sh
python3 .local/issue144-wp5/run-pg.py ci-edge/fixed \
  test_case/offline/issue21/world.test.ts \
  test_case/offline/issue8/api.test.ts \
  test_case/offline/issue9/api.test.ts
swift docs/api/v1/decode-examples.swift docs/api/v1/examples.json
npm run check
npm run docs:check
npm exec -- prettier --check test_case/offline/issue21/world.test.ts docs/api/v1/examples.json
git diff --check
```

三份测试共 **17/17** 通过，0 失败、0 跳过。Swift 解码、TypeScript、双语文档与格式检查通过。修复前和修复后均使用各自独立的 PostgreSQL 18 Unix socket 集群，测试结束后两个集群成功停止。原始 Linux CI 日志、复现日志、命令与退出回执、集群停止回执保存在 Git 忽略目录，待整体验收归档。范围为离线正确性，集成 CI 和独立复核由 #144 整体验收处理。

All **17/17** tests passed across the three files, with zero failures or skips. Swift decoding, TypeScript, bilingual documentation, and formatting checks passed. Baseline and repaired runs used separate PostgreSQL 18 clusters on Unix sockets, and both clusters stopped successfully. The original Linux CI log, reproduction output, commands, exit receipts, and cluster stop receipts are retained in Git-ignored evidence for the aggregate archive. This package covers offline correctness, with integration CI and independent review handled in the #144 handoff.
