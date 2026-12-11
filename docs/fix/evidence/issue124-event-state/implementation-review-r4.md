# Issue #124 independent implementation review R4 (post-CI narrow fix)

- Reviewed source HEAD: `91ae877526a6b005ed43891c57b62171a10af0b2`, whose parent is the first PR HEAD `6bf6ed34708ea4327a5d3a658412b38d03a9591e`
- PR [#179](https://github.com/ExplodeCode6324/Secretary/pull/179) → `main`; branch `codex/issue124-event-state`
- Reviewer: local Claude Code, independent
- Verdict: **PASS_PENDING_CI**

The current exact-HEAD result in the PR #179 checks is the authoritative CI status. This receipt is not updated after CI, so it does not record a pass or fail.

## Scope

- The delta `6bf6ed3..91ae877` changes one source file, `src/pi_secretary/src/settings.ts`, plus two receipts: `ci-first-failure.md` and the `implementation.md` addition.
- All other source is unchanged since review R3 at `42b0999`. The R3 findings and limitations still apply: see [R3](implementation-review-r3.md), [R2](implementation-review-r2.md) and [R1](implementation-review-r1.md).
- The first CI failure stays recorded in [ci-first-failure.md](ci-first-failure.md) (Verify run 48721266585: Linux had 4 failures, macOS passed). The reviewer keeps the original logs privately.

## Finding verified

Before this fix, Settings passed every frozen extraction message key as `sourceIDs`. Some of those keys are internal `hash:index` snapshot keys, which failed the UUID contract and left the Settings apply BLOCKED.

The fix keeps only IDs that resolve through `store.eventById` to an event that:
- is a `main.message`;
- belongs to the frozen source's session;
- has a sequence at or before the frozen `end_sequence`.

This makes the filter at least as strict as the existing extraction filter. Snapshot keys stay in the source evidence and are no longer written into `source_event_ids`.

`sourceIDs` is now used only for the `source_event_ids` of newly admitted items; the late-terminal guard uses `sourceEnd`. An empty filtered list leaves the field out, which the merge already handles. No schema or assertion changed.

## Verification at 91ae877

| Check | Result |
|---|---|
| `npx tsc --noEmit` | PASS |
| runtime/settings, runtime/activity, issue124, issue2, issue3, issue84 offline suites | 183 pass, 4 skipped (PG-dependent locally), 0 fail |
| `npm run docs:check`, `git diff --check` base..HEAD | PASS |
| Owner record: the three PG-dependent SIGKILL cases on an owned isolated PG | 3/3 PASS, according to the owner's receipt (not re-run by the reviewer) |

No paid calls were made; the live aggregate stays at 92/96. The NOT_TESTED items and nonblocking limitations from R3 are unchanged. Merge, deployment, branch sync and issue closure are not authorized.
