# #144 现行文档 / Current documentation

2026-12-12. Secretary Core, `codex/issue144-world-log-recall` → `main`. [Reviewed plan](../../fix_20261212_issue144_world_log_recall.en.md#7-data-rollback-and-documentation) · [Implementation](implementation.md)

## 同步范围 / Scope

- 产品使用说明同步了[记忆与提示词](../../../memory-and-prompts.md)、[World 记忆](../../../world-memory.md)、[架构](../../../architecture.md)与[系统不变量](../../../invariants.md)。涵盖双源选取、冻结范围与原件续读、Main 召回模式、Task 读取边界、维护补充阅读及约束授权。
- [数据模型](../../../data-model.md)说明稳定引用、原件偏移和冻结回执。[数据库参考](../../../database.md)生成器保留历史 `wm` 只读定义，并从现行 `memory_search.sql` 生成策略 2 的 `mem` 表与索引。字段文档由持久化 Schema 生成。
- [诊断合同](../../../api/v1/diagnostics-contract.md)描述全局版本 3 和 owner 召回观测，分别列明来源读取、实际请求与语义运用的证据。机器可读 API 由 WP5 生成。
- [测试索引](../../../../test_case/README.md#issue-144-双源召回定向验证)和[在线入口](../../../../test_case/online/README.md#issue-144-双源召回定向验证)记录隔离条件、冻结命令与定向验收边界。完整 benchmark 按已审范围不作为门槛。

The English mirrors are generated from the Chinese sources and the reviewed translation catalog. The database generator now renders the live rebuildable index SQL and retains the archived World table definitions. The current docs cover original reads, permissions, request evidence, maintenance authority, recovery, and the focused offline and online entry points. The English contract continues to treat observed source use and correct application as independent evidence.

## 校验与边界 / Verification and limits

The first draft translation helper attempted to register a second English rendering for the unchanged attachment-invariant link. The existing catalog entry was retained. The first pre-generation `npm run docs:localize:check` reported stale mirrors for the edited Chinese sources and the manifest, with no untranslated text. The first generated English test link retained its Chinese anchor. The translation key was moved to the heading text so localization resolves the destination in both languages.

- `npm run docs:generate` generated 118 contract definitions and the database reference. Localization generated 142 pages from 140 sources and 864 translation units.
- `npm run docs:check` passed the tracked Markdown link scan and localization freshness check. The new focused-test anchors were also checked in both languages. The historical `wm` section matches its prior bytes, and both generated database pages contain the exact current initialization SQL.
- `git diff --check` passed. `git diff --exit-code 8be8e4d -- AGENTS.md workflows` confirmed the workflow files are byte-for-byte unchanged.

This package verifies documentation generation and links. Product correctness, actual PostgreSQL behavior and provider-request evidence are recorded with the owning implementation and test packages. The CLI documentation gives the focused validation entry and leaves online outcomes and independent semantic judgments to their test receipts. Full benchmark coverage and broader paraphrase recall remain outside this documentation verification. Workflow sources from `8be8e4d` retain their original bytes.
