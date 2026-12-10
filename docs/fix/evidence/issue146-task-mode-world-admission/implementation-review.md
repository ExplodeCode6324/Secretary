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
| B1 | `memory_undo_change` 以 `actor: "MAIN"` 调用 `undoBatch` 时，未限制原批次必须为同会话 `AUTO_POLICY` 自动提交，也未要求未撤回的 Master 文本来源事件，`world-invariants.ts:143` 亦未守门，导致 Main 可绕过不变量 14 直接撤销人工批准或 owner 批次 | **已完全修复（采纳方案 1）**：在 `world-undo.ts`（`verifyMainUndoSourceEvents`/`verifyMainUndoAuthority`/`prepareWorldUndo`）、`world.ts`、`main-tools.ts` 与 `world-invariants.ts`（实时提交与重放双守门）强制要求 `actor === "MAIN"` 时：(1) 目标批次必须为 `AUTO_POLICY`（`rule_id === "builtin:world-auto-v1"`）已提交 `world.change` 批次，否则拒 `WORLD_UNDO_AUTO_ONLY`；(2) 必须与当前会话一致，否则拒 `WORLD_UNDO_SESSION_MISMATCH`；(3) 必须处于 Master 文本轮次并附带同会话有效未撤回的 `MASTER_UI` 文本 `source_event_ids`（未显式传入时自动取当前轮次 Master 文本事件），否则拒 `WORLD_UNDO_MASTER_EVIDENCE_REQUIRED`；同步更新 `docs/invariants.md`、`docs/world-memory.md`、`docs/memory-and-prompts.md` 及 `docs/en/**`，并在 `world-undo.test.ts` 新增覆盖手动/owner/非 Master 轮次/跨会话/附件撤回/直接写库篡改与 journal 重放篡改的反例测试；`MASTER_UI` HTTP API 保留完整 owner 撤销能力。 |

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

## R2 独立实现复核（2026-12-10）

- **复核者**：本机 Claude Code CLI（独立复核，未修改任何文件）
- **受审 HEAD**：`36ca72e21543f8af3eeb1becd1dcf9ea9364665b`（分支 `codex/issue146-task-mode-world-admission`，对比 R1 差异 `787b7beb..36ca72e`，20 文件 `+860/-37`，工作区干净）
- **独立执行命令**：
  - `npm run check`：通过（`tsc` 0 错误）
  - `npm run docs:check`：通过（587 Markdown、4126 本地链接、0 错误；135 sources / 137 localized pages / 719 translation units current）
  - `npx tsx --test --test-concurrency=1 "test_case/offline/issue146/*.test.ts" "test_case/offline/issue112/world.test.ts" "test_case/offline/issue113/import.test.ts" "test_case/offline/issue20/docs-check.test.ts"`：**62/62 通过**（0 失败，0 跳过；其中 `issue146` 34/34 通过）
  - `git diff --check 787b7beb..36ca72e`：无问题；卫生检查无本机 `/Users/` 路径或密钥特征
- **结论**：**`PASS_PENDING_CI`**（B1 已完全修复并通过 5 层校验与反例/重放篡改测试，N1 已修复，N5 已同步；无阻断项）。
- **R2 非阻塞说明与合并前提**：
  1. `verification.md` 中全量 `npm run verify`（1,379 / 1,352）标明对应 `e6f7f836`，`36ca72e2` 经 62/62 专项+回归独立复测（已更新标注）。
  2. 已将 R1 表格中 B1 措辞修正为与代码完全一致（“Master 文本轮次 + 同会话未撤回 `MASTER_UI` 文本 `source_event_ids`”）。
  3. `World.undoBatch` 幂等摘要不含 `source_event_ids`（同 `request_id` 换证据重试返回首次结果），作为已知非阻断细节保留记录。
  4. **合并前提**：PR 上 GitHub Actions `core`（Linux，覆盖 Landlock 实跑与 27 项 PG admin 测试）与 `core_macos` 全部通过，且由 Master 对 N4（测试账户余额为零导致真实模型 online 场景未获通过回执）及最终合并作出决定。
- **Master 阶段决定（2026-12-10）**：Master 明确批准基于当前全量离线 + OS 沙箱 + 隔离程序 fixture 证据继续推进（豁免本轮付费真实模型 online 补测），并允许推送 `codex/issue146-task-mode-world-admission` 分支提 PR 运行 CI。最终合并仍待 CI 全绿、本机 Claude Code 最终核验与 Master 终审确认。
