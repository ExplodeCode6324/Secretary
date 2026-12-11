# Issue #124 independent implementation review R3

- Reviewed source HEAD: `42b0999024d02897d676f1046cabbc618ee139d1` (fix commit "fix(memory): defer unverified constraints and late terminal candidates"; previous review heads `c0920f1fedca4534294f59d8542222ef2f0553f8` R1 and `fad65ccd55801cbf486b45a249041085976f4cce` R2)
- Base `308e3015f0111b3d8651e54625836a6aef1ddf67`; branch `codex/issue124-event-state` → `main`
- Reviewer: local Claude Code, independent (not implementer or scheduler)
- Verdict: **PASS_PENDING_CI**

The only commit allowed after the reviewed HEAD is a reviewer metadata commit, whose parent is the reviewed HEAD. It may touch only:
- this receipt
- the two plan headers
- the `docs/fix/README.md` #124 row

The PR body and the reviewer's private receipt record the audit of that diff. No source or test file differs from the reviewed HEAD.

## Scope

- Actual delta `fad65cc..42b0999`:
  - `memory-state.ts`: merge of constraints, late-candidate cut, proposals view
  - `memory.ts`: late terminal cut in `reconcileCommitments`
  - `summary.ts`: validated `constraint_additions`
  - `memory-summary.ts`, `settings.ts`: additions passed to the merge
  - new and changed `candidate-race` and `review-regressions` tests
  - R2 disposition in `implementation.md`
- Earlier review rounds covered the full base diff; see [R1](implementation-review-r1.md) and [R2](implementation-review-r2.md). Their findings and first failures stay as recorded.

## R2 findings — disposition verified

| Finding | Verification |
|---|---|
| N1: reworded constraints threw `MEMORY_CONSTRAINT_LIMIT` and the saved candidate failed forever | The throw is gone. Unverified proposal constraints are dropped from authority and the item is listed as a deferred, readable proposal. Over-limit results keep the old set and are deferred. Genuine additions need a source-quoted `constraint_additions` entry, validated in `runSummary`. Reviewer probes: 9 + 9 reworded constraints merge to 9, no throw; 4 + 4 merge to 4; a pure rewording keeps the old set and lists the item for deferred review. |
| N2: a late extraction or summary could re-create a closed Main target | Both paths now compare the batch's durable `source_end_sequence` with the terminal target's `last_source_sequence`. Both are journal sequences, so the message-event vs input-accepted ID mismatch no longer matters. Reviewer probe: a COMPLETED Main commitment updated at sequence 5 and an extraction batch ending at 4 produce no new OPEN commitment. Later, fresher batches are still admitted. |

Independent old-head check: the HEAD versions of `candidate-race.test.ts` and `review-regressions.test.ts` were run against the `fad65cc` source in a temporary detached worktree. Three tests fail there and pass at HEAD:
- late reworded extraction
- late summary new identity
- reworded constraints bounded / replay

## Verification at 42b0999

| Check | Result |
|---|---|
| `npx tsc --noEmit` | PASS |
| issue124, issue3, issue2, issue84, issue123, issue146 offline suites | 222 pass, 1 skip, 0 fail |
| `npm run docs:check` | PASS |
| `git diff --check` base..HEAD | PASS |
| Paid model calls by reviewer | none. The aggregate stays 92/96 over three live runs: R1 and R2 covered eight normal-Main scenarios on their recorded code versions, and R3 was one seeded real-summary correction check at `c60879a`. |

## Nonblocking limitations (accepted for PR; Master may track as follow-up)

1. **Rewordings during a correction pass.** When a candidate carries a retraction for an item, its other proposal constraints are admitted without verification. A correction pass that also rewords other constraints can therefore leave near-duplicate constraints. Growth is bounded: above 16 the merge keeps the old set and defers. Repeated corrections with rewording could make later corrections defer rather than apply. Suggested follow-up: admit only constraints authorized by an addition or retraction.
2. **Unbounded proposals scan.** `memory_state view=proposals` scans all job records and their candidates on each call. Output is bounded and the call is read-only.
3. **Earlier notes still apply:**
   - `memory_update` ignores `task_refs` on non-create changes.
   - A second delta from the same source is rejected.
   - `projectTaskMemory` scans every input on each loop.
   - Terminal items that have constraints keep top projection priority.
   - Nothing retires MINIMAL items, so the 4096 cap eventually routes new summary topics to deferred proposals. This follows the plan's no-pruning rule.
4. **NOT_TESTED:**
   - native terminal visual check (the conversation fixture was rechecked)
   - a real SIGKILL during the Settings atomic commit

   Both are disclosed honestly. Neither is material for this candidate.
5. **No benchmark gate.** Live evidence is focused and synthetic, per Master's amendment. No benchmark score is claimed.

No merge, deployment, branch sync or issue closure is authorized by this review.
