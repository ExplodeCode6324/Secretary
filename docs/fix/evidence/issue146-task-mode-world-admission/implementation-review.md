# Issue #146 实施复核记录

## R1 独立实现复核（2026-12-10）

- **复核者**：本机 Claude Code CLI（独立复核，未参与本轮调度或编码，未修改任何文件）
- **受审 HEAD**：`787b7beb38c828245ee10a18f4b57990a3a6901c`（分支 `codex/issue146-task-mode-world-admission`，基线 `origin/main` `def17d7294e3cfe26f6fda56069279183487e173`）
- **独立执行命令**：
  - `npm run check`：exit 0
  - `npm run docs:check`：exit 0（586 Markdown、4118 本地链接、0 错误；135 sources / 137 localized pages / 719 units current）
  - `npx tsx --test --test-concurrency=1 "test_case/offline/issue146/*.test.ts" "test_case/offline/issue20/docs-check.test.ts"`：34/34 pass、0 fail、0 skip
- **结论**：`CHANGES_REQUIRED`（1 项阻断问题 B1 + 6 项非阻塞建议/残余风险；WP0 / WP A / WP C 与 WP B 其余部分均无阻断）。

### R1 阻断项与处置

| 编号 | 复核发现 | R2 修订处置 |
| --- | --- | --- |
| B1 | `memory_undo_change` 以 `actor: "MAIN"` 调用 `undoBatch` 时，未限制原批次必须为同会话 `AUTO_POLICY` 自动提交，也未要求未撤回的 Master 文本来源事件，`world-invariants.ts:143` 亦未守门，导致 Main 可绕过不变量 14 直接撤销人工批准或 owner 批次 | **已完全修复（采纳方案 1）**：在 `world-undo.ts`（`verifyMainUndoSourceEvents`/`verifyMainUndoAuthority`/`prepareWorldUndo`）、`world.ts`、`main-tools.ts` 与 `world-invariants.ts`（实时提交与重放双守门）强制要求 `actor === "MAIN"` 时：(1) 目标批次必须为 `AUTO_POLICY`（`rule_id === "builtin:world-auto-v1"`）已提交 `world.change` 批次，否则拒 `WORLD_UNDO_AUTO_ONLY`；(2) 必须与当前会话一致，否则拒 `WORLD_UNDO_SESSION_MISMATCH`；(3) 必须附带当前 Master 文本轮次的有效未撤回 `MASTER_UI` 文本 `source_event_ids`，否则拒 `WORLD_UNDO_MASTER_EVIDENCE_REQUIRED`；同步更新 `docs/invariants.md`、`docs/world-memory.md`、`docs/memory-and-prompts.md` 及 `docs/en/**`，并在 `world-undo.test.ts` 新增覆盖手动/owner/非 Master 轮次/跨会话/附件撤回/直接写库篡改与 journal 重放篡改的反例测试；`MASTER_UI` HTTP API 保留完整 owner 撤销能力。 |

### R1 非阻塞建议与残余风险处置

| 编号 | 复核意见 / 残余风险 | 处置 |
| --- | --- | --- |
| N1 | Linux Landlock 放行整个 `/proc`（`task-sandbox.ts:418`），同 UID 任务进程可能读 `/proc/<Core pid>/environ` | **已修复**：将 Linux Landlock `ro_paths` 中的 `/proc` 收窄为 `/proc/self`，并在 `world-isolation.test.ts` 增加断言。 |
| N2 | macOS Seatbelt 采用 `(allow default)` 加敏感路径黑名单，宿主 HOME 中未列入清单的普通文件仍可读 | 计划已接受的最小隔离边界；保留为公开残余风险。 |
| N3 | Linux Landlock 低于 ABI v4 不拦截 Core/PG TCP 端口，且不拦截路径型 Unix socket（文件层已阻断 `core-endpoint.json` 与凭据）；实际 Linux Landlock 与 27 项 PG admin 测试待 PR CI 验证 | 保留为 CI 验证项与文档已知边界，待 PR 提交后由 GitHub Actions `core`（Linux）CI 实跑确认。 |
| N4 | 真实模型 online 验证受阻（`.local/test-credentials/` 下 DeepSeek 402 余额不足、OpenAI no credits，严禁借用敏捷凭据） | 如实留存首错与未测项于 [verification.md](verification.md)，交 Master 终审决定是补充测试凭据后补测，还是基于当前全量离线 + OS 沙箱 + 程序 fixture 证据接受。 |
| N5 | `verification.md` 记录的 `docs:check` 计数（571 / 4048）早于最终文档提交（586 / 4118） | **已修复**：按最新精确提交复跑 `npm run docs:check` 并同步更新 [verification.md](verification.md) 与计划 §5。 |
| N6 | 数据回放单向不对称（旧代码无法回放新帧），升级敏捷实例前须先快照 | 已写入 `docs/operations.md` / `docs/en/operations.md` 与计划 §4.2，保留为升级操作前置提示。 |

---

## R2 独立实现复核

- 待本机 Claude Code CLI 复核 R2 修订 HEAD 后补充。
