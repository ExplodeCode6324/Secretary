# Issue #147 文档验证 / Documentation verification

适用工作树为 `codex/issue147-maintenance-cycle`，基线为 `6b26b4c9a97e101fd5085357649ac771eba8a128`。文档根据实施中的工作树与计划 R1–R5 核对。Review and CI still need the final candidate commit.

[中文计划](../../fix_20261211_issue147_maintenance_cycle.md) · [English plan](../../fix_20261211_issue147_maintenance_cycle.en.md) · [实施记录 / Implementation](implementation.md)

## 现行文档 / Current documentation

- 架构、数据流、系统不变量、记忆与提示词、状态机及数据模型记录摘要覆盖、逐来源完整周期证明、历史 v1 与新增 v2 回执、Settings 驻留和升级回退。Architecture, data flow, invariants, memory, state and data-model guides document summary coverage, per-source completion proof, v1 and v2 receipts, Settings retention and rollback.
- API 和运行手册记录全局诊断版本 2、维护路由能力版本 1、实际退出需要相邻 Main 最终请求证据、认证 owner 的提案处置与有限修复。The API and operations guides cover global diagnostics version 2, maintenance capability version 1, observed exits from linked Main payloads, authenticated owner dispositions and bounded repair.
- 离线手册登记 issue147 套件。中文源、翻译目录和英文生成副本同步，修复索引与两份计划使用 `IMPLEMENTING`。The offline guide includes the issue147 suite. Chinese sources, the catalog and generated English pages are synchronized. Both plans and the index show `IMPLEMENTING`.

## 首错与复测 / First failure and retest

| 命令 / Command | 结果 / Result |
| --- | --- |
| `npm run docs:generate` 首次 / First run | FAIL。内部字段生成完成，英文生成因 4 条中文行缺完整翻译而中止，涉及记忆指南的约束、输入投影与 #147 状态段落，以及诊断权限段落。Contract references rendered, but localization stopped on four incomplete translation units. The first log is `e-docs-generate-1.log` in the private issue working directory. |
| `npm run docs:generate` 复测 / Retest | PASS。补齐整行词条并核对片段链接后，生成 118 个合同定义和数据库参考，140 份源文档对应 142 页生成文档与 809 条翻译。Generated 118 contract definitions and the database reference, with 140 sources, 142 localized pages and 809 translation units. |
| `npm run docs:check` | PASS。检查 627 份 Markdown、4,439 个本地链接及英译同步，零错误。临时 Git 索引含新增的中英文合同页和本回执。Checked 627 Markdown files, 4,439 local links and English localization with zero errors. The temporary index included the new bilingual contract pages and this receipt. |

## 验证边界 / Verification scope

记录时首轮离线基础矩阵为 60/60 PASS，补充验证进行中。真实模型派发为 0/96，完整 benchmark 为 `NOT_RUN_BY_MASTER_SCOPE`。待独立实施复核、PR 与 CI，尚未合并或部署。The initial offline matrix passed 60/60, with additional verification in progress. Live dispatch stood at 0/96. The full benchmark is `NOT_RUN_BY_MASTER_SCOPE`. Independent implementation review, the PR and CI remain pending, and no merge or deployment has occurred.

后续定向真实验证已完成；当前状态见[真实验证回执](live-verification.md)与修复索引，以上 0/96 为本次文档工作包初验时的历史观察。Subsequent focused live verification is complete; the linked receipt and fix index carry the current status. The 0/96 observation above records the earlier documentation-package check.
