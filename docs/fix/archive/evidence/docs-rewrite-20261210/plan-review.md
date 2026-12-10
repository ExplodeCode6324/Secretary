# 计划复核记录（2026-12-10）

- **复核者**：本机 Claude Code CLI（独立复核，未参与本轮调度或编写）
- **复核范围**：`run/docs-rewrite-20261210`（分支 `codex/docs-rewrite-20261210`，基于 `origin/main` `519a5d7c`），审查 `docs/fix/fix_20261210_docs_rewrite.md`、`docs/fix/fix_20261210_docs_rewrite.en.md` 并抽查 `package.json`、`scripts/agile.mjs`、`src/pi_secretary/src/{app,main-tools,executor-tools,budget,summary,task-triggers,memory-search,memory,main-system,model-retry,execution-runner,contracts}.ts`、`check-docs.py`、`localize-docs.py`、`.github/workflows/verify.yml`、核心文档及 open issue 列表。
- **结论**：`PASS_PENDING_CI`（无阻塞项；6 条非阻塞意见，要求在实施与复核中闭环并完成 PR CI）。

## 意见与处置

| 编号 | 复核发现 | 本轮处置 |
| --- | --- | --- |
| N1 | `docs/world-memory.md` 全文为英文；若未改写为中文直接加入 `localize-docs.py` 的 `SOURCES`，`ja`/`fr` 会输出英文 | 采纳：在 WP3 将 `docs/world-memory.md` 全文重写为中文源文档，并在 WP5 补齐 `en`/`ja`/`fr` 译文条目 |
| N2 | `docs/database.md` 属于本地化源文档且正文为英文，但未归入工作包或排除范围 | 采纳：纳入 WP3，同步更新 `src/pi_secretary/scripts/generate-docs.py` 对应段落模板并重新生成 `docs/database.md` 为中文源文档，确保 `npm run docs:generate` 幂等且三语同步 |
| N3 | 移除 `docs/operations.md` 中的 `#106` 临时验收段落时，会丢失 `issue106-acceptance.ts` 与 `fix/evidence/issue106-guide/handoff.md` 的唯一链接 | 采纳：在 `docs/operations.md` 执行中指导节保留一行指向两者的历史验收链接 |
| N4 | `origin/main` 上 `AGENTS.md` 仍登记 Codex 为调度 agent，本轮改为 Antigravity 兼任调度与编码 | 采纳：在计划与本记录中明示由 Master 在本轮指令中显式指定（“调度 agent 为你，编码 agent 也是你，复核为 claude code”） |
| N5 | `#130` 条件清单未写入缺陷与路线映射，`#125`/`#126` 应明确标注为第一阶段验收收口 | 采纳：在计划、README 与相关文档中补齐 `#130` 定位，并将 `#125`/`#126` 明确标注为记忆与自主任务阶段的联调及 G0–G4 验收门禁 |
| N6 | `docs/agile-attention/README.md` 为 `workflows/agile.md` 引用的实例入口，改动须限于事实核对，保持入口职责 | 采纳：仅保留事实层面核对，不改变其作为敏捷实例操作参考的定位与操作规则 |
