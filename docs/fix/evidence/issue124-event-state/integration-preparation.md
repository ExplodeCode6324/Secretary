# Issue #124 Package F — integration preparation

Status: **PREPARATION ONLY — candidate NOT READY.** Two committed fixtures retain known
core failures as evidence. No core source, schema, or behavior was changed. No online or
paid model calls were made. Live harness is **NOT_IMPLEMENTED**. No push, PR, merge, or
issue closure.

- Repo: `secretary-issue124-integration`
- Branch: `codex/issue124-integration`
- Base commit: `8081535319a2b2814d2707d6a9cf347d7e0cca92`
- Preparation model/provider: `deepseek-v4.1-flash` / `opencode-go`
- Harness session ID: not exposed by the runtime; not recorded.

## 1. Fixture tests added

All under `test_case/offline/issue124/`; only new files were added.

| File | Tests | Pass | Fail |
| --- | ---: | ---: | ---: |
| `summary-identity.test.ts` | 5 | 5 | 0 |
| `candidate-race.test.ts` | 3 | 3 | 0 |
| `task-semantics.test.ts` | 5 | 4 | 1 |
| `settings-catchup.test.ts` | 2 | 2 | 0 |
| `policy-recovery.test.ts` | 1 | 1 | 0 |
| `source-admission.test.ts` | 4 | 3 | 1 |

Total: **18 pass / 2 fail (20 tests)**. Command:
`npx tsx --test --test-concurrency=1 --test-timeout=60000 test_case/offline/issue124/*.test.ts`

Coverage:

- Real multi-chunk summary preserves model-visible `previous_items` IDs, per-chunk source
  activity, paraphrase/keyword non-activity, restart identity, and resumes from a saved
  checkpoint without resending completed chunks.
- Unknown, duplicate, and another-session item IDs are rejected without authority commit.
- In-flight summary candidates survive unrelated bookkeeping revisions, cannot overwrite a
  terminal delta, and delayed extraction merges cannot resurrect a cancelled commitment.
- Waiting/partial/residual, explicit reopen, single-Task-success semantics, Task target
  mismatch, unknown external effects, ordinary-item same-turn visibility.
- Settings exclusive gate defers Task receipts; catch-up is idempotent after restart;
  commit-failure + explicit retry preserves the deferred receipt.
- Old `bounded-summary-v3` job fails closed with `SUMMARY_POLICY_RECOVERY_MISMATCH`, no model
  send, frozen evidence and pending source retained across restart.
- Legacy excess read bounds, creation caps, and byte-bounded header selection.
- Withdrawn attachment source is rejected by delta admission and extraction merge.

## 2. First failures retained

### A. Task-feedback same-source Main delta is blocked

`task-semantics.test.ts` → "normal Main loop consumes a Task feedback Input and commits its
scoped completion".

First observed tool result: `MEMORY_STALE_SOURCE: {}`.
Durable target: revision 2 / `OPEN` with interpretation
`Task receipt ...; obligation remains OPEN`; assertion requires `COMPLETED`.

Cause: host Task projection runs before Main from the same `input.accepted` event and
advances `last_source_sequence`; Main's scoped completion citing that event is then rejected
as stale. This makes a same-turn Task-sourced completion unreachable in the single-feedback
case. Owner decision needed.

### B. Bounded update drops legacy `cs.items` excess

`source-admission.test.ts` → "legacy excess items stay readable...".

Observed actual `12` vs expected `4097` after one bounded partial update of an existing
legacy target. Cause: `applyMemoryDelta` writes the bounded projection back into
`Consciousness.items`; legacy items without `MemoryItemState` are dropped from authority.
This is data loss for legacy excess, not only a display bound.

## 3. PG18 previously skipped cases

An exclusive, socket-only temporary PostgreSQL 18 cluster was used (unique role/database,
non-default port, private DSN). It was stopped and verified before handoff. No existing,
deployed, or agile PG instance was used.

- 19 test files run with `SECRETARY_TEST_DATABASE_URL`; **18 files exit 0, 1 exits 1**.
- All 26 cases previously skipped for `requires SECRETARY_TEST_DATABASE_URL` actually ran.
- Passing groups included issue20, issue21 (api/crash/projector/recovery/search/world),
  issue23, issue28 availability/extraction/settings, issue81 history,
  issue84 memory-recovery (14/14), issue112 migration, runtime settings (9/9),
  issue19/retry (18/18), runtime memory-extraction (20/20),
  memory-extraction-integration (5/5), settings-memory-boundary (1/1).

### PG first failure

`test_case/offline/issue28/host.test.ts` E1: after 200 Host rounds, assertion
`occupancy > 0.3 && occupancy < 0.6` failed.

Observed: occupancy `0.6796752177853405`, estimated `36748`, usable `54067`,
reason `PRESERVED_INPUT_OR_ACTIVE_PROTOCOL_EXCEEDS_TARGET`, `target_reached=false`.
Assertion and test were not modified. This case was previously skipped without a DSN.
Owner to decide whether the occupancy bound or the preserved-anchor rule is authoritative.

## 4. Hangs and disposition

No final fixture hangs; the six files complete. Earlier fixture defects were corrected
without weakening assertions:

- Settings gate had no real summary source and waited forever → a Main turn supplies the
  source before arming the gate.
- A manually claimed Input blocked Settings apply → the fixture marks it `HANDLED`.
- Withdrawn source first used an invalid non-attachment Input → replaced with a real
  attachment import plus `withdrawAttachmentInput`; that test now passes.

## 5. Unresolved gaps

- 16 MiB authority-byte cap and 512 KiB bounded update/closure semantics.
- Real SIGKILL of the Settings atomic commit (commit-injection used instead; existing
  SIGKILL suites cover other durable boundaries).
- Standalone task-mode regression suite was not rerun.
- **Live harness NOT_IMPLEMENTED.** No runner, call ledger, freeze hash, scenario matrix, or
  DeepSeek execution was created. No HTTP provider calls were dispatched.
- `npm run check` (`tsc --noEmit`) ran once at handoff: exit 0.

## 6. Handoff

Do not freeze or start the live experiment from this candidate. Owner must address bugs A
and B, decide C, and implement the live harness with a global call ledger before any paid
run. The candidate is committed on the branch but is deliberately **not ready**. The
committed fixtures are sanitized: no credentials, no private paths, no model calls.
