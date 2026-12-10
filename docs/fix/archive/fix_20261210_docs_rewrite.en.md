# Mainline Documentation Rewrite Plan (2026-12-10)

## Scope and Context

- **Repository & Baseline**: `ExplodeCode6324/Secretary`, clean worktree and branch `codex/docs-rewrite-20261210` created from latest `origin/main` (`519a5d7c`, post-PR #148), targeting `main`. Existing uncommitted local edits (2026-12-05/06) in `secretary-core` are left untouched.
- **Roles**: Master explicitly assigned both scheduling and execution to the current agent (Antigravity) and independent review to local Claude Code CLI (explicitly overriding the older `AGENTS.md` line on `origin/main` registering Codex as scheduler). After Claude Code review passes, submit the PR to Master for final approval before merge.
- **Plan Review**: Independent review by local Claude Code CLI returned `PASS_PENDING_CI` with zero blocking findings and six non-blocking findings (N1–N6), all adopted in [plan-review.md](evidence/docs-rewrite-20261210/plan-review.md).
- **Goal**: Following the `#122` (PR #148) close-out, rewrite active mainline documentation strictly against the current codebase to anchor the upcoming `#119` serial fix queue (`#146` → `#123` → `#124` → `#147` → `#144` → `#145` → `#129` → `#127` → `#125` → `#126`) and subsequent roadmap:
  1. Match current code strictly for entrypoints, commands, tools, environment variables, and limitations; replace outdated code descriptions; explicitly map known defects from open issues to their target fix issue numbers.
  2. Link the benchmark repository ([secretary-benchmark](https://github.com/ExplodeCode6324/secretary-benchmark)) in the project README and state the four-stage roadmap: improve the memory system → build out external scaffolding (external agent integration) → run benchmarks and optimize against measured results (long-running, parallelizable with other work once prerequisites finish) → start building portable devices.
  3. Clean up wording: convert English patches appended into Chinese source docs into unified Chinese, tighten prose, and strip overly defensive boilerplate while keeping real engineering boundaries intact.

## Verified Code-vs-Docs Gaps

1. **Startup command mismatch**: `README.zh-CN.md` still states that `npm start` launches a `.demo-data` fixture instance, whereas `package.json` routes `start`/`stop`/`core`/`tui` through `scripts/agile.mjs` (which strips `SECRETARY_*` env vars and locks to the agile live domain `data/core`). Similarly, `SECRETARY_DATA=... npm run tui` in `docs/tui/run-and-test.md` does not work; standalone local Core/TUI usage requires `core-cli.ts` and `tui-cli.ts`.
2. **Stale tool and module inventories**: `docs/memory-and-prompts.md` omits `scope_import` and `scope_query` (Main has 11 tools); `docs/data-flow.md` omits `guidance_receipt` (Task has 6 tools); `docs/architecture.md` has a duplicate Mermaid edge (`Settings --> Store`) and omits `ensureTaskIdentities`, `scopeImports.drain()`, World recall, Scope import, Guidance, Master attention, and TUI modules.
3. **Completed work still described as pending/old**: `docs/world-memory.md` still says `#113` (`scope.import`) and `#114` (Shared workspaces) are pending; `README.zh-CN.md`, `docs/README.md`, and `docs/tui/run-and-test.md` still reference `#27`/`#7`/`#82`/`#91` as current branch state; `test_case/offline/README.md` omits `issue9`–`issue114`, `benchmark`, `agile-diagnostics`, and `tui-visual`.
4. **Known defects to map to open issues**:
   - `#146`: No `task_mode=default|strict` field yet; `bash`/`program` run under the host OS user without runtime World isolation.
   - `#123`: `budget.ts` uses `utf8_bytes_upper_estimate_v1` (UTF-8 byte upper estimate) rather than real provider usage and per-role effective window accounting, plus confirmed historical access hotspots.
   - `#124`: `summary.ts` regenerates `WorkItem.item_id` and overwrites `last_activity_at = now()` on every summary; `task-triggers.ts` `conditions()` swallows exceptions into `NOT_MET` instead of `UNKNOWN` diagnostics; `memory.ts` only auto-closes narrow result-reporting commitments rather than general commitments from Master completion/cancellation or authoritative Task receipts.
   - `#147`: Ordinary maintenance reliability across summary commits, commitment extraction/merge, watermarks, STALE/retry (5m/30m/2h) recovery, and qualified raw-source exit handoff.
   - `#144`: `memory-search.ts` only runs single-string `pg_trgm` `ILIKE` ordered by timestamp without multi-term lexical ranking or deterministic range pagination; World recall defaults to `shadow`; ordinary maintenance does not yet read World and raw Logs.
   - `#145`: No fixed-period bidirectional Consciousness reconciliation yet (no automatic audit against World and raw Logs without new input).
   - `#129`: `TaskResult` items currently record self-reported `verified_by=NOT_VERIFIED` without objective verification.
   - `#127`: No built-in Task search/web-read research loop yet; `#125` (finite-window lifecycle/recovery integration) and `#126` (G0–G4 first-use acceptance) serve as stage-1 closing gates; `#128` tracks on-demand external coding agent PROGRAM/resume trial; `#130` tracks all deferred conditional items (vector recall, broader history access governance, managed executor B2, independent Watchdog, future Rust Core migration planning, etc.); device issues `#6`/`#11`–`#13` remain frozen.
5. **Mixed language & defensive boilerplate**: Several Chinese primary docs contain pasted English sections from prior PRs, a stale `#106` temporary acceptance block in `docs/operations.md`, and repetitive ChatGPT-style disclaimers.

## Exclusions

- No changes to runtime TypeScript code, JSON/SQL schemas, state machine catalog, or generated OpenAPI/DTO/data-field files (`src/pi_secretary/src/**`, `src/contracts/**`, `src/schema/**`, `src/state_machine/**`, `docs/api/v1/*.json`, `docs/data/*.md`).
- No edits to historical archives, dated evidence, retired/historical designs, or reports (`docs/fix/archive/**`, prior `docs/fix/**`, `docs/BrainStorm_Baseline_v3.md`, `docs/api/v1/verification.md`, `docs/api/v1/issue9-verification.md`, `docs/tui/implementation-reference.md`, `docs/tui/requirements-and-backend-plan.md`, `docs/tui/acceptance*.md`, `docs/tui/source-map.md`, `docs/tui/color-provenance.md`, `docs/tui/api-coverage.md`, `test_case/reports/**`, `test_case/historical/**`).
- No edits to `AGENTS.md` or `workflows/**`.

## Affected Contracts and Entrypoints

- **Doc tooling**: `npm run docs:localize` (`src/pi_secretary/scripts/localize-docs.py`), `npm run docs:check` (`check-docs.py` + `localize-docs.py --check`), `npm run check` (`tsc --noEmit`), and `npx tsx --test test_case/offline/issue20/docs-check.test.ts`.
- **Compatibility anchors & link checks**:
  - Preserve `tui/requirements-and-backend-plan.md` reference in `README.zh-CN.md` and `docs/README.md` (checked by `check-docs.py`).
  - Preserve existing Chinese section anchors referenced elsewhere: `README.md#开发路线`, `docs/operations.md#开发验证`, `docs/operations.md#备份与升级`, `docs/operations.md#故障排查`, `docs/architecture.md#数据与提交`, `docs/data-flow.md#任务从提案到结果`, `docs/data-flow.md#记忆维护与设置`, `docs/memory-and-prompts.md#容量与配置`, `docs/api/v1/README.md#精确执行指导103`.
  - Add `docs/world-memory.md` to `localize-docs.py` `SOURCES` so the Chinese source renders synchronized `en`/`ja`/`fr` pages.

## Work Packages and Execution Order

| Package | Deliverables | Acceptance Criteria | Concurrency / Ordering |
| --- | --- | --- | --- |
| WP1: Top-level Entry & Index | `README.zh-CN.md`, `docs/README.md`, `docs/frontend/README.md` | Accurately distinguish agile npm commands vs standalone Core/TUI CLI; link `secretary-benchmark` and include the four-stage roadmap; keep `check-docs.py` navigation; clean Chinese prose | Independent of WP2–WP4; precedes WP5 |
| WP2: Architecture, Data Flow & Invariants | `docs/architecture.md`, `docs/data-flow.md`, `docs/invariants.md`, `docs/data-model.md`, `docs/state-machines.md` | Module table, startup sequence, tool lists, Scope import, Shared workspaces, Guidance, Master attention match code; explicit defect links to `#146`/`#123`/`#124`/`#147`/`#144`/`#145`/`#129`/`#127`; existing anchors preserved | File-disjoint from WP1/WP3/WP4; precedes WP5 |
| WP3: Memory, World & Database Docs | `docs/memory-and-prompts.md`, `docs/world-memory.md` (full Chinese source rewrite), `docs/database.md` (with matching Chinese template update in `src/pi_secretary/scripts/generate-docs.py` for idempotent generation) | Accurately document 11 Main tools, World profile/recall modes, current budget estimator, maintenance triggers/backoffs, commitment resolution, and log search; remove stale `#113`/`#114` pending notes; list `#123`/`#124`/`#147`/`#144`/`#145`/`#146`/`#130` defects and deferred items | File-disjoint from WP1/WP2/WP4; precedes WP5 |
| WP4: API, Operations, TUI & Test Docs | `docs/api/v1/README.md`, `docs/api/v1/push.md`, `docs/api/v1/attachments.md`, `docs/operations.md`, `docs/tui/run-and-test.md`, `docs/agile-attention/README.md` (factual alignment only, keeping its agile entry role), `test_case/README.md`, `test_case/offline/README.md`, `test_case/online/README.md`, `test_case/online/benchmark/README.md` (top pointer note) | Unified Chinese across primary docs; fix `tui-cli.ts` launch command; remove stale `#106` acceptance section while preserving a one-line pointer to `issue106-acceptance.ts` and `handoff.md`; align CI and `test_case/offline/` suite list; link `secretary-benchmark`; existing anchors preserved | File-disjoint from WP1–WP3; precedes WP5 |
| WP5: Localization, Verification & Review | `src/pi_secretary/scripts/localize-docs.py`, `docs/i18n/translations.json`, `docs/i18n/manifest.json`, generated `README*.md` & `docs/{en,ja,fr}/**`, `docs/fix/README.md`, review receipts | `npm run docs:localize`, `npm run docs:check`, `npm run check`, `docs-check.test.ts`, and `git diff --check` all pass with zero errors and zero untranslated Chinese in `en`/`fr`; PR CI green and local Claude Code review PASS | Depends on WP1–WP4 (exclusive writer of `translations.json` and generated pages) |

## Test Scope and Recovery

- **Test scope**: Docs and localization script only (no runtime logic or memory model changes; no live model benchmark runs). Run `npm run docs:localize`, `npm run docs:check`, `npm run check`, `npx tsx --test test_case/offline/issue20/docs-check.test.ts`, `git diff --check`, and verify PR GitHub Actions `verify`.
- **Recovery**: Isolated worktree on branch `codex/docs-rewrite-20261210`; never touches the agile instance, PostgreSQL data, credentials, or uncommitted edits in the main checkout. Rollback is a clean branch/worktree discard with zero data migration risk.
