# Package C — prerequisite condition classification and bounded persistence

Issue #124, package C only. Repository `ExplodeCode6324/Secretary`, isolated non-deployment checkout
`secretary-issue124-conditions`, branch `codex/issue124-conditions`, base `049bc690` (package A/B tree,
PR #178 ancestry). Target `main`. No schema change, no memory/core authority change, no deployment,
lifecycle, agile or online/live-model run.

Authority: [English plan](../../fix_20261211_issue124_event_state.en.md) contract §1, R1.7, R2 third
bullet ("Scope denial cannot oscillate"), R3 Scope taxonomy table and R4 execution conditions
(recheck `SCOPE_BUSY` from current runtime; document `RESOURCE_NOT_READY` separately for expected
execution reservations and required missing Scope roots).

## Files

| File | Change |
| --- | --- |
| `src/pi_secretary/src/task-conditions.ts` (new) | Guarded condition evaluator: per-kind checks, errno/message classification, stable basis/fingerprint, Scope dispatch gate, canonical set, persistence equality. |
| `src/pi_secretary/src/task-triggers.ts` | `ready()` persists only a first observation or a real status/code/fingerprint/evidence change; `conditions()` delegates to the evaluator. `rootFor` added to the context slice. |
| `src/pi_secretary/src/execution-runner.ts` | Scope-denial segment of `run()` only: final recheck consumes the same gate ready() uses, records the identical canonical set and writes only on change. Dispatch, authorization, recovery and result paths untouched. |
| `test_case/offline/issue124/conditions.test.ts` (new) | Ten focused tests (below). |
| `docs/fix/evidence/issue124-event-state/conditions.md` | This receipt. |

Not changed: `contracts.ts`/`contracts.schema.json` (A's frozen `ConditionResult.reason_code` /
`error_fingerprint`), `scopes.ts` (`dispatchReason`, `rootFor`, `occupies` remain the authorization
authority), `store.ts`, memory modules, API schemas, docs beyond this receipt.

## Classification implemented

Every check performs a real guarded lookup/stat: `Scopes.dispatchReason` + `rootFor` for the Scope
gate, then `rootFor` → `safePath` → `fs.statSync` for resources, and `Store.find` for executions.
Exceptions are classified, never swallowed; `existsSync` (which masked I/O failures as `NOT_MET`)
is gone.

| Check outcome | Status / `reason_code` | Stable basis (fingerprint input) |
| --- | --- | --- |
| `SCOPE_ARCHIVED`, `SCOPE_ROOT_CONFLICT`, `SCOPE_NOT_FOUND`, other rejection strings | `NOT_MET` / `OUT_OF_SCOPE` | denial kind, scope ID, effective scope revision |
| `SCOPE_BUSY` | `NOT_MET` / `SCOPE_BUSY` | scope ID + occupying execution IDs, sorted; never a timestamp |
| `INVALID_PATH`, `INVALID_SCOPE_ROOT`, `SCOPE_ROOT_RESERVED`, `SYMLINK_REJECTED`, `HARDLINK_REJECTED`, `WORLD_ISOLATION_VIOLATION`, `INVALID_NOTES_PATH` | `UNKNOWN` / `INVALID_PATH` | condition ID, kind, target, stable reason |
| `EACCES`, `EPERM` | `UNKNOWN` / `PERMISSION_DENIED` | target + errno |
| `ENOENT`/`ENOTDIR`/`WORKSPACE_MISSING_OR_UNSAFE` for a required root (Scope directory root or private work root) | `UNKNOWN` / `RESOURCE_NOT_READY` | required root identity (execution/scope) + code |
| `ENOENT`/`ENOTDIR` for the checked target with the root verified present | `NOT_MET` / `PREDICATE_FALSE` | kind + target; absence only |
| `EIO`, `ELOOP`, other inspection failures | `UNKNOWN` / `IO_ERROR` | target + errno |
| known execution `SUCCEEDED` | `MET` / `MET` | kind + target |
| known execution non-terminal | `NOT_MET` / `PREDICATE_FALSE` | kind + target + observed state |
| known execution `FAILED`/`CANCELLED`/`EXPIRED` | `NOT_MET` / `UPSTREAM_TERMINAL_NOT_SUCCEEDED` | kind + target + terminal state |
| missing execution with no durable reference | `UNKNOWN` / `INVALID_REFERENCE` | kind + target |
| missing execution named by a durable host record | `UNKNOWN` / `RESOURCE_NOT_READY` | kind + target |
| device `local` | `MET` / `MET` | device identity |
| other device target | `NOT_MET` / `DEVICE_UNAVAILABLE` | device identity |

Decisions worth recording:

- **Reasons stay canonical short codes** (`SCOPE_BUSY`, `SCOPE_ARCHIVED`, `SCOPE_ROOT_CONFLICT`,
  `WORKSPACE_MISSING_OR_UNSAFE`, …) because existing #16/#83/#114 diagnostics assert them verbatim.
  The R3 "stable basis" that must name occupying execution IDs and the authorization revision is
  carried by the new `error_fingerprint` (deterministic order, no timestamp/mtime/size). No reason
  text was reworded to fit; no existing assertion was weakened or edited.
- **Missing expected execution reservation vs invalid reference.** `RESOURCE_NOT_READY` for a
  missing `EXECUTION_SUCCEEDED` target requires a durable record that already names that execution
  identity: `TaskPlan.active_execution_ids` or `Execution.pending_followup_ids`. Execution IDs are
  allocated at creation time in this repository, so no producer can create such a reference yet;
  the check reads existing host-owned lists instead of inventing a reservation table. A well-formed
  unknown ID is therefore `INVALID_REFERENCE`.
- **Required root distinction.** `rootFor(e)` runs before `safePath`/`stat`, so a vanished Scope
  root or private work root is `RESOURCE_NOT_READY`, while a verified root with an absent target is
  `PREDICATE_FALSE`. This is the documented separation R4 asked for.
- **Device UNKNOWN row not invented.** No host device probe exists; only the local executor is a
  registered device. A completed check for another target is known-unavailable. The
  `UNKNOWN`/`DEVICE_UNAVAILABLE` row needs a real probe and stays unimplemented rather than faked.
- **Condition `UNKNOWN` is not `Operation.RESULT_UNKNOWN`.** Conditions never set
  `RESULT_UNKNOWN`, `unknown_operation_ids`, or environment/process recovery state; tests assert no
  operation or dispatch exists after unverifiable checks.

## Persistence, `checked_at` and bounded growth

`ready()` evaluates the canonical set (declared preconditions, then the Scope gate last so
diagnostics keep the gate at the tail) and commits only when the execution state differs **or** the
set differs by `condition_id`/`status`/`reason_code`/`reason`/`error_fingerprint`/`evidence`.
`checked_at` is excluded from that comparison: it records the check that established the persisted
result, and evaluation still uses the current clock, deadline and cancel semantics independently.
Stable success and stable denial therefore produce no new Execution revision, journal transaction or
event. Fingerprints hash only stable basis parts, so mtime/size/checked time cannot churn them.

Scope denial before READY: the gate is part of the prerequisite decision, so a denied execution is
`NOT_MET`/`WAIT_PRECONDITION` from its first observation instead of becoming READY and being denied
later. The final dispatch recheck in `run()` evaluates the same gate through the same authority
(`Scopes.dispatchReason` + `rootFor`), records the identical canonical set and writes only on
change, so a stable denial cannot flip READY/WAIT_PRECONDITION and a revocation between readiness
and dispatch still prevents every effect (no Dispatch, Operation or ModelCall record). Declared
preconditions are not re-decided at dispatch, so authorized resumes and the existing
`PRECONDITION_CHANGED` action-time guard keep their behaviour.

## Tests and evidence

Command: `npx tsx --test --test-concurrency=1 test_case/offline/issue124/conditions.test.ts`
Result: **10/10 PASS** (`/tmp/c_conditions_4.log`, retest after the restart test fix; first run
9/10 with the revocation fixture writing the resource into the private work root instead of the
Scope root, corrected in the test only).

Covered: RESOURCE_PRESENT present/absent/READY; path escape/absolute/symlink; permission
`EACCES` → `UNKNOWN`, repair → verified absence → `READY`; errno taxonomy table (EIO, ELOOP, EPERM,
EACCES, ENOENT root vs target, INVALID_PATH, SYMLINK_REJECTED, WORKSPACE_MISSING_OR_UNSAFE) with a
volatile-value-free basis; EXECUTION_SUCCEEDED succeeded/non-terminal/terminal/unknown/reservation;
device local/unavailable; 3000 stable scheduler passes with byte-identical snapshot (sequence,
event sequence, record count, log count, revisions, condition results, `checked_at`) then exactly
one transition to READY; 800 denied passes on a real busy DIRECTORY Scope then release → both
executions SUCCEEDED with 2 dispatches; readiness-to-dispatch revocation (archive after READY → one
write, `OUT_OF_SCOPE`/`SCOPE_ARCHIVED`, identical set on 25 further rechecks, no effects); restart
without rewriting persisted results; cancel and past-deadline still ending blocked executions.
Fixtures are temporary directories with the offline fixture model; no agile instance, credentials or
real user data.

Affected existing suites (discovered by `preconditions`/`condition_results`/`dispatchReason` usage):

| Command target | Result |
| --- | --- |
| `issue16/{scopes,dispatch,workspace,review-contract,root-update}.test.ts` | 16/16 PASS |
| `issue16/verify-write`, `issue17/{authorization,shell-process}`, `issue93/{cancel-isolation,failures}`, `issue103/guidance`, `issue105/identity`, `issue146/{world-isolation,recovery-handoff}`, `issue25/transitions`, `audit/new` | 105/107 PASS, 2 failures below |
| `runtime/{runtime,task-reuse}`, `issue82/projection`, `issue83/{api,projection,window}` | 68/68 PASS |
| `issue83/archive-boundaries`, `issue93/cancel-isolation` (run with #114) | 4/4 PASS |
| `issue106/{delivery,receipts,restart,tui}` | 22/22 PASS |
| `issue123/*` (7 files) | 19/19 PASS |
| `issue114/shared` | 10/14 PASS — 4 failures, blocked by package D (below) |
| `npm run check` (`tsc --noEmit`) | PASS |
| `npx prettier --check` on the three changed source files | PASS |

## First failures and disposition

1. **BLOCKED — package D required (not fixed here).** `issue114/shared.test.ts` (4 tests) and
   `issue146/task-mode.test.ts` (1 test) fail with `ApiError: INVALID_REQUEST` at
   `api/protocol.ts:28` `validate("Execution", view)`. Cause: package A froze optional
   `ConditionResult.reason_code` and `error_fingerprint` in the domain contract but the authored
   public DTO source `docs/api/v1/schema.json` (`$defs.ConditionResult`, `additionalProperties:
   false`) has neither field, while `application-service.ts` projects `condition_results`
   verbatim. Base proof: with C's source changes stashed the same file is 14/14 PASS; with them the
   five projections reject the new optional fields. Required D change (Codex-owned, outside this
   package's allowed files): add optional `reason_code` (the frozen enum) and `error_fingerprint`
   (`^[a-f0-9]{64}$`) to `$defs.ConditionResult` in `docs/api/v1/schema.json`, then
   `npm run api:generate` (regenerates `src/pi_secretary/src/api/contracts.ts` and OpenAPI) and the
   desktop contract generation used by #10/#105. Both fields stay optional, so legacy records and
   examples without them remain valid; only `docs/api/v1/schema.json` references
   `condition_results` among `docs/api/`. No forbidden file was edited.
2. **Pre-existing, not caused by C.** `issue25/transitions.test.ts:251` expects the enforced-machine
   list without `MemoryCommitment`/`MemoryItemState`, which base `049bc69` added to
   `src/state_machine/catalog.json`. Catalog and test are untouched by C (`git status` shows only
   the four C files); kept for the scheduler to route to the A/B owner.
3. Retained first-failure of C's own tests: the revocation test initially resolved `RESOURCE_PRESENT`
   against the private work root instead of the DIRECTORY Scope root (9/10). Root cause was the
   fixture, not the implementation; fixed in the test and re-run to 10/10. No assertion was
   relaxed.

## Remaining limits / NOT_TESTED

- No live-model or online evidence: package F owns the frozen harness and call budget. C was tested
  only with the offline fixture model.
- No full-suite run by design (AGENTS.md local-fix rule and Master's instruction); the complete
  `npm run test` / CI evidence stays with the scheduler and CI, including the two D-blocked suites
  after D lands.
- `docs:check`/generated documentation and the `docs/fix/README.md` index update belong to package E;
  this receipt is the only document C adds.
- The `UNKNOWN`/`DEVICE_UNAVAILABLE` row needs a host device probe that does not exist; the
  reservation branch for `EXECUTION_SUCCEEDED` is unreachable until a producer creates durable
  expected-execution references. Both are documented, not simulated.
- Legacy executions whose persisted `condition_results` predate `reason_code` are re-persisted once
  on their first post-upgrade check (first observation), which is the intended transitional write.
- `effects.applyShell`/`applyWrite` already evaluated `conditions()`; they now also see the Scope
  gate, so an action refuses with `PRECONDITION_CHANGED` when the root disappears mid-run. No
  authorization check was weakened; the gate only adds the same authority ready() uses.
