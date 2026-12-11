# Package E — documentation, translation manifest, macOS CI selection and test execution

Issue #124, package E only. Repository `ExplodeCode6324/Secretary`; isolated non-deployment checkout; branch
`codex/issue124-docs`; base `7deddd1523cb0b7d0a57d9f3e1cdd9ab009777b9` (packages A–D integrated on top of main
`308e3015f0111b3d8651e54625836a6aef1ddf67`); target `main`. No core behaviour or schema change, no assertion
change, no evidence deletion, no agile lifecycle action, no online or live-model call, no push/PR/merge/closure.

## Identity

| Item | Value |
| --- | --- |
| Requested | WorkBuddy CLI, `--model minimax-m4 --effort max --context-window 1m -p`, fresh session |
| Actual as exposed by the runtime | model `minimax-m4` (MiniMax-M4); no provider or model substitution |
| Effort / context window | requested `max` / `1m`; not exposed back to the session |

## Changed files (owned scope only)

- Chinese sources: `docs/data-model.md`, `docs/state-machines.md`, `docs/invariants.md`,
  `docs/memory-and-prompts.md`, `docs/architecture.md`, `docs/data-flow.md`, `docs/api/v1/README.md`,
  `docs/api/v1/diagnostics-contract.md`, `docs/operations.md`, `test_case/offline/README.md`.
- Generated references: `docs/data/*` (regenerated from `src/contracts/contracts.schema.json`, including the new
  `docs/data/MemoryItemState.md` and `docs/data/MemoryDeltaReceipt.md`).
- Localization: `docs/i18n/translations.json` (+39 English units), `docs/i18n/manifest.json`, and the generated
  `docs/en/**` counterparts. No `docs/ja` or `docs/fr` was created.
- CI: `.github/workflows/verify.yml` — macOS explicit selection now includes
  `test_case/offline/issue124/*.test.ts` (timeouts and assertions untouched).
- Fix records: headers of `docs/fix/fix_20261211_issue124_event_state.md` and `.en.md`,
  `docs/fix/README.md` row, `docs/fix/evidence/issue124-event-state/implementation.md` status line, and this
  receipt. Reviewed plan bodies and all prior evidence are unchanged.

## Documentation content

- Sourced item and commitment authority: `MemoryItemState` / `MemoryDeltaReceipt` additive records, target
  revision, bounded `commitment_projection` / `memory_projection` versus the authoritative ledger, honest `null`
  `last_activity_at`, unresolved extraction lineage (`TARGET_LINEAGE_REQUIRES_MAIN_REVIEW`).
- Tools and semantics: `memory_state` bounded read-only query (≤20 entries, 16 KiB, revision-bound cursor, no
  writes or activity), `memory_update` with `target_revision`, change kinds, authenticated current-batch sources,
  `MASTER_UI` / `MAIN` / `HOST` actors, authoritative tool result, frozen in-flight header, immutable
  `memory_snapshot_ref` and `current_authority_revision` recovery, Settings deferral and idempotent catch-up,
  `bounded-summary-v4` identity and source-time rules, 14 main-session tools.
- Conditions: `reason_code` / `error_fingerprint` classification and the rule that stable polls write nothing.
- Diagnostics: owner-only `diagnostics/memory` and `diagnostics/memory-receipts` fields, bounds and cursor
  semantics; `memory/summary` and `memory/commitments` DTO additions; endpoint count 111 (72 GET / 39 POST).
- Compatibility and recovery: additive records and optional fields, old binary cannot replay data containing
  them, rollback requires the complete pre-upgrade snapshot, and no deployed instance was upgraded.

## Plan, index and record status

Both plan headers now read implementation in progress (A/B/C/D implemented and integrated, E in progress, F not
started, no PR, independent implementation review and Master final decision pending, online NOT_TESTED). The
headers state that only the header changed and that the SHA-256 fingerprints in the review receipt describe the
whole file as reviewed. `docs/fix/README.md` and `implementation.md` carry the same factual status.

## Commands and results

| Command | Result |
| --- | --- |
| `npm run docs:generate` | `Generated 116 contract definitions and database reference`; localize: `138 sources, 140 localized pages, 779 translation units: generated` |
| `npm run docs:check` | PASS — `markdown_files 607`, `local_links 4305`, `errors []`; localize check `current` |
| `npm run check` (`tsc --noEmit`) | PASS |
| `git diff --cached --check` | PASS |
| Broad offline suite | 10 failures in existing suites (below); all 20 `issue124` tests PASS |

## Broad suite execution

- First attempt: a single `npm test` was terminated by this session's 10-minute foreground execution limit after
  **266 passing tests and 0 failures** (21 files completed: `agile-diagnostics`, `agile-diagnostics-ci`, `audit`,
  `benchmark`, `issue10`, `issue103`, `issue104` through `recovery`). Complete output retained privately in
  `.local/issue124/e-full-first.log`.
- Because one invocation cannot finish inside that limit, the remaining 209 files were executed in 12 groups
  with the same runner flags (`npx tsx --test --test-concurrency=1`), each group's complete output retained
  privately (`.local/issue124/e-full-part01.log` … `e-full-part12.log`).
- Group totals: **1156 tests — 1120 pass, 10 fail, 26 skipped**. Combined with the retained first run:
  1386 passing tests, 10 failing tests.
- All 26 skips are `requires SECRETARY_TEST_DATABASE_URL`: no dedicated test PostgreSQL was configured and no
  database was started, so PostgreSQL scenarios are NOT_TESTED.

## First failures (retained, not fixed)

No core file and no assertion was changed. All ten failures reproduce on this tree and the affected suites pass
on `origin/main` in an isolated `git archive` snapshot (issue2/projection + issue19/retry + issue5/regressions +
issue21/read: 43/43 pass; issue84/memory-recovery + issue84/summary-contract: 16/16 pass), so they originate in
packages A/B and are routed to that owner.

| Test | Observed | Observation |
| --- | --- | --- |
| `test_case/offline/issue19/retry.test.ts:358` | expected `APPLIED`, actual `FAILED` | Settings apply fails; private reproduction shows `SettingsApplication.error = SyntaxError: Unexpected token 'N', "No new sou"... is not valid JSON` |
| `test_case/offline/issue5/regressions.test.ts:109` | expected `APPLIED`, actual `FAILED` | same `SyntaxError` |
| `test_case/offline/issue2/projection.test.ts:282` | `exactly one current header` 0 !== 1 | tests build the legacy `{items, commitments}` header text |
| `test_case/offline/issue2/projection.test.ts:359` | 1 !== 2 | same header-shape change |
| `test_case/offline/issue2/projection.test.ts:477` | `header still injected` 0 !== 1 | same header-shape change |
| `test_case/offline/issue2/projection.test.ts:972` | `bookkeeping revision does not change visible input or header` 1 !== 2 | same header-shape change |
| `test_case/offline/issue21/read.test.ts:74` | expected `IDLE`, actual `CAPACITY_BLOCKED` | `input=55529, usable=54067, output=4096; INPUT_EXIT_DISABLED: searchable PostgreSQL projection is not ready` |
| `test_case/offline/issue84/memory-recovery.test.ts:462` | expected `STALE`, actual `COMMITTED` | summary staleness basis changed |
| `test_case/offline/issue84/memory-recovery.test.ts:581` | expected `STALE`, actual `COMMITTED` | summary staleness basis changed |
| `test_case/offline/issue84/summary-contract.test.ts:45` | expected `bounded-summary-v3`, actual `bounded-summary-v4` | policy version bumped |

Pointers for the owner (read-only observations):

1. `summary.ts` `runSummary` now calls `JSON.parse(plan.chunks[index])`; the planner's "No new source messages;
   reconcile previous memory with explicit settings changes." chunk is a plain sentence, not JSON.
2. `context-projection.ts` `canonicalHeader` renders `{items, commitments, projection}`; the four issue2 tests
   construct the expected header as `{items, commitments}`.
3. `memory-summary.ts` decides staleness from `settings_application_id` and `covered_event_sequence` instead of
   the Consciousness revision and runtime tasks, so jobs that used to become `STALE` now commit.
4. `SUMMARY_POLICY` is now `bounded-summary-v4`; `issue84/summary-contract.test.ts` asserts `v3`.
5. `issue21/read.test.ts` needs owner investigation; request-size growth from the new header or prompt additions
   is one candidate.

## Acceptance matrix versus existing `issue124` fixtures

Covered: condition taxonomy, guarded lookup/stat, repair to READY, thousands of stable checks without writes,
Scope denial without oscillation, readiness-to-dispatch revocation, restart without rewrite, cancel/deadline
(conditions); atomic delta, replay and payload conflict, revision conflict, terminal and stale-source rejection,
host identity retention, 13 open obligations with bounded lookup and stale cursor, creation de-duplication,
failed commit without residue (memory-state); same-turn visibility before summary in fresh/v3/v2 with an
immutable in-flight header and unchanged maintenance markers, old snapshot cannot reopen, read-only query leaves
the Store sequence unchanged (main-delta); crash after delta commit and before tool log in fresh and summarized
sessions (recovery); owner-authenticated bounded diagnostics with receipts, no private text, cursor and query
validation, no writes (diagnostics).

Uncovered fixture cases (not invented as PASS):

- Multi-chunk summary identity retention and real source time across chunks and restart.
- Summary paraphrase, historical quote and incidental keyword mention not advancing activity.
- Forged or cross-session `item_id` rejection inside a summary candidate; legacy unresolved linkage visibility.
- Ordinary-item delta through the Main loop, and a same-turn delta sourced from Task feedback.
- Waiting state, single execution success not discharging a compound obligation, cancelled task, task
  target/scope mismatch, and unknown external effect requiring reconciliation.
- Legal delayed summary/extraction race: pause an old candidate, commit a legal delta, resume the candidate.
- Settings exclusive gate deferral and idempotent catch-up, including crash before and after the Settings commit.
- Unrelated bookkeeping revision not rejecting a candidate; capacity limits (4096 targets, 16 MiB, 512 KiB),
  legacy excess records and byte-boundary cases beyond the 32 KiB header assertion.
- Withdrawn source rejection, cross-session Task source mismatch and Task-mode regression.
- Old `bounded-summary-v3` job policy-mismatch recovery.

Package E added no new fixtures: every gap above needs either an owner decision or core behaviour, so they are
listed here for the scheduler and package F instead of being guessed in new tests.

## NOT_TESTED

- PostgreSQL scenarios (26 skips, `requires SECRETARY_TEST_DATABASE_URL`).
- Online / live-model evidence: package F; no calls dispatched.
- Linux and macOS CI: not executed; the macOS selection change is unverified in CI.
- Native terminal TUI checks and upgrade/rollback rehearsal on a snapshot.

## Notes and handoff

- The `docs/data-flow.md` pointer sentence still lists `#124` among memory-chain items and the `#123` defect
  entries in current docs were left untouched as outside this package.
- After the A/B owner resolves the ten failures, rerun only the affected suites
  (`issue2/projection`, `issue5/regressions`, `issue19/retry`, `issue21/read`, `issue84/memory-recovery`,
  `issue84/summary-contract`) before the next broad run or CI.
- Private material (complete logs, the settings diagnostic and the origin/main comparison) stays under
  `.local/issue124/`; this receipt contains only relative paths and sanitized results.
