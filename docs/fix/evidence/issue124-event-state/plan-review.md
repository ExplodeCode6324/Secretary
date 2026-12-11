# Issue #124 plan review / 计划复核

Baseline: `308e3015f0111b3d8651e54625836a6aef1ddf67`; branch `codex/issue124-event-state`, target `main`.
Scope: [English plan](../../fix_20261211_issue124_event_state.en.md) and [中文计划](../../fix_20261211_issue124_event_state.md), relevant source and live issue #124 acceptance.
Reviewer: local Claude Code, separate read-only CLI sessions, `--permission-mode plan`; not scheduler or implementer.

## R1 — CHANGES_REQUIRED

[Original review](plan-review-r1.txt). Seven blockers: authority/revisions; wholesale snapshot writers; same-turn frozen header; task receipt obligation scope; capacity bounds; legal Settings races; condition persistence and reason-code ownership. All accepted. Both plans now contain numbered frozen decisions responding to every blocker plus precision fixes. No implementation occurred.

## R2 — CHANGES_REQUIRED

[Original review](plan-review-r2.txt). Three remaining blockers: atomically persist ordinary-item Consciousness projection; nonblocking bounded commitment projection with a real Main lookup tool; Scope denial must not oscillate READY/WAIT. All accepted in both plans under R2 dispositions. R1 blockers 2, 3, 4 and 6 were independently confirmed resolved. Optional read-time-only Task receipt joining was not selected because committed activity/projection still needs updates; retained bounded idempotent catch-up and tests.

## R3 — CHANGES_REQUIRED

[Original review](plan-review-r3.txt). Two remaining blockers: fresh/v2/v3 next-loop visibility without changing maintenance markers, and explicit Scope failure taxonomy. Both accepted in the R3 bilingual dispositions. R2 overflow and oscillation/ownership corrections confirmed resolved.

## R4 — PASS

[Original verdict, private local duplicate path omitted](plan-review-r4.txt). Local Claude Code confirms the complete plan is ready for Master approval with no remaining blockers. R4 checked the R3 visibility and Scope corrections plus prior resolved contracts. Raw CLI output stays in private local evidence; shared receipts omit private duplicate-file paths. Master implementation approval has not been requested or granted.

## Planning checks

- First `npm run docs:check`: FAIL, missing `src/pi_resource/README.md` referenced by `docs/README.md` and `docs/en/README.md` in the new isolated checkout. Remote initialization was stopped after prolonged stalled download. An independent local clone of the existing submodule was checked out at the exact pinned commit `16787ad5b2dc748047f314ca1bfe7708f30f54f3`. Retest `npm run docs:check`: PASS (598 markdown files, 4176 local links; 136 sources/138 localized pages/740 translation units current). Original failure retained here.
- Final `git diff --check`: PASS; final docs/link validation recorded below.
- Production code, fixtures and online experiments: NOT_STARTED (plan-only turn).

## Execution conditions retained from R4

Package A must verify crash after delta commit/before raw-context save and #123 crop before first summary: persisted authority remains queryable and recovery restores the durable tool result. Recheck SCOPE_BUSY from current runtime after restart. Document RESOURCE_NOT_READY separately for expected execution reservations and required missing Scope roots. Cursor churn, one-time upgraded-header byte changes, 512 KiB embedded-ledger rewrite costs, Settings catch-up, legacy identity uncertainty, old summary-policy recovery and the tight online budget remain implementation risks, not current acceptance evidence.

## Reviewed plan fingerprints

- `fix_20261211_issue124_event_state.md`: SHA-256 `24edeaec8021823e6528a0d3967835436912b7e2c2390a01f8f41a7ec9062857`
- `fix_20261211_issue124_event_state.en.md`: SHA-256 `73370380778eb2927fedc4eefc78d78d8c6ec1249b4b88de1a45f960e3c6ebb8`

Final validation after receipt/index update: `npm run docs:check` PASS; `git diff --check` PASS; separate relative-link check for both plans and review receipt PASS. No production files changed. Status: WAIT_MASTER_APPROVAL.

Staged whitespace check initially found an extra trailing blank line in redacted R3/R4 transcripts; removed only trailing whitespace. `git diff --cached --check` retest passed.
