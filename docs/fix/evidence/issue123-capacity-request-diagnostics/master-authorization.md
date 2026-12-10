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
3. **交付门禁与执行确认（2026-12-11 05:11）**：Master 已审阅通过 R3 `PASS` 的中英文计划并显式确认启动实施（含 §1.4 角色覆盖确认、私有测试凭据可用、≤ 25 次聚焦 online 上限及 `Settings.runtimeHash` 升级副作用知悉）。
4. **Codex 模型档位与额度停机守则（Master 2026-12-11 05:11 追加约束）**：
   - 本机 Codex 可按工作包难度选用 `gpt-6.2-astra` 或更低档位模型（WP A/B/C 为高复杂度核心工作包，坚持使用 `gpt-6.2-astra`）。
   - 若 Codex 触及额度上限，**立即停止工作**，等待次日周额度重置后由 Master 通知再继续；**严禁用低档模型替代执行高难度工作包**。
5. **私有凭据与实例边界**：仅使用非部署检出 `.local/test-credentials/`，严禁借用唯一持久敏捷实例的凭据、Scope、数据库与服务，严禁向模型或公开文档暴露密钥。
