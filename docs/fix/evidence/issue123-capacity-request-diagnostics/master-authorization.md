# Issue #123 Master 角色与执行授权回执（脱敏）

- **日期**：2026-12-11
- **关联议题**：[#123](https://github.com/ExplodeCode6324/Secretary/issues/123)（总跟踪 [#119](https://github.com/ExplodeCode6324/Secretary/issues/119)）
- **关联计划**：[中文计划](../../fix_20261211_issue123_capacity_request_diagnostics.md) · [English Plan](../../fix_20261211_issue123_capacity_request_diagnostics.en.md)
- **分支与基线**：`codex/issue123-capacity-request-diagnostics`（独立工作树 `run/issue123-core`，基于 `origin/main` `12fd2d60f7e4814d84567d9e05c71111627b8711`）

## Master 本轮显式指示摘要

1. **领取任务与工作流**：领取 Issue `#123`，按 `AGENTS.md` 与 `workflows/development.md` / `workflows/review.md` 制定中英文计划。
2. **本轮角色覆盖（仅限本轮，不修改 `AGENTS.md` 默认登记）**：
   - **调度 agent**：Antigravity。
   - **编码 agent（按任务复杂度分派）**：
     - 本机 Codex CLI（`gpt-6.2-astra`）：承担高复杂度工作包（WP A、WP B、WP C）。
     - 本机 Hermes CLI（`opencode-go` / `deepseek-v4.1-flash`）：承担中低复杂度、边界清晰的工作包（WP D、WP E）。
   - **复核 agent**：本机 Claude Code CLI（独立复核计划与后续实现，不参与调度或编码）。
3. **交付门禁**：先列好计划并经独立复核通过后呈报 Master，**仅在 Master 确认后启动执行**（含 `#123` 正文与评论要求的 WP0 `#146` 真实模型 online 补测门禁）。
4. **私有凭据与实例边界**：仅使用非部署检出 `.local/test-credentials/`，严禁借用唯一持久敏捷实例的凭据、Scope、数据库与服务，严禁向模型或公开文档暴露密钥。
