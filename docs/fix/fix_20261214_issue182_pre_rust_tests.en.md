# #182 companion R2 · Test cleanup before Rust migration

[中文](fix_20261214_issue182_pre_rust_tests.md) · [Fix index](README.md) · [#182](https://github.com/ExplodeCode6324/Secretary/issues/182) · [#190](https://github.com/ExplodeCode6324/Secretary/pull/190)

Master requested removal of obsolete fixtures. Limit this change to Secretary Core offline tests and bilingual records for this work. Preserve product behavior, configuration, data, CI selection and deadlines, benchmark tools, deployment and recovery safeguards. Keep #182 open for separate investigation of macOS startup latency.

## Editing and merge gates

- The review baseline is #190 at `e9e2c6c202d6bd755b1bf97bb5ad9014f174760d`. Start editing only after #190 merges into main, the coordinator confirms the tests and helpers below, referenced runtime and benchmark sources, `package.json` and `.github/workflows/verify.yml` are unchanged on current main, the new helper path is free and R2 passes independent plan review. Reassess any differences and revise the plan first. Create a new `codex/` worktree from current main and target main.
- A and B may be edited in parallel. Freeze the integrated commit before serial testing. Merge requires a fresh independent implementation review of the final candidate, passing Core (Linux), Core (macOS) and aggregate verify checks, and Master's final merge decision on that exact commit. Return any subsequent delta for review.

## A · Consolidate repeated test setup

1. In `test_case/offline/benchmark/recovery.test.ts:314–414,501–535`, replace the initial alpha write in counted local push with `BENCHMARK_INTERRUPTED_WRITE` under the default configuration. Remove the separate ordinary-write test without adding another write. Keep both `counted local push` and `ordinary uncertain-content writes cannot activate the opt-in crash barrier` in the merged test name.
2. Wait for `inputs === 1` and `executions[0].state === "SUCCEEDED"`. Verify that `executions[0].workspace_binding.root_path/continuity.txt` contains exactly `uncertain`, the evidence directory has no `write-barrier.jsonl`, and `worker-configuration.json` has no `fault_injection` setting before sending the notification. Preserve [#127 ordering](evidence/issue127-task-research/ci.md), the first DISPATCHED push, stop before due, a paused missed AT with no execution, successful post-ready AT, exactly one occurrence of each prior dispatch, the 90-second limit and cleanup.
3. In `test_case/online/benchmark/worker.ts:133–158,239–245,298–303`, the goal selects the content and the fault separately requires explicit activation. Retain the crash after writing, RESULT_UNKNOWN and original-resource reconciliation in `recovery.test.ts:253–313`. Retain alpha → beta via `guards.test.ts:258–282` and `test_case/online/benchmark/self-check.ts:96–117,236–275`.
4. In `recovery.test.ts:149–251`, keep the corrupt dump refusal before injection in before-retire and restore the original bytes. The refusal in `test_case/online/benchmark/domain.ts:589–605` precedes domain allocation. Remove the same setup in the other two phases. Retain all three rename faults, forged import refusals, restart, identity, interrupted cleaning and idempotent recovery per phase. Mark the after-retire and after-promote durations as no longer directly comparable with historical measurements.

Expect nine cases in this file instead of ten per platform, saving one database setup and one worker startup including six offline forecast cells. The separate case took 22.4 seconds on [Linux](https://github.com/ExplodeCode6324/Secretary/actions/runs/49249432368/job/151515492664) and 25.6 on [macOS](https://github.com/ExplodeCode6324/Secretary/actions/runs/49249432368/job/151515492212) in #190 attempt one. Medians across the 16 first attempts from the #144 startup revision through #190 were about 22.2 and 27.5 seconds. Measure actual savings separately by platform.

## B · Bound the #145 stage waits

Paths below are relative to `test_case/offline/issue145/`. Only the Linux full suite runs B in CI. The macOS job omits these three files. The first [#129 Linux run](https://github.com/ExplodeCode6324/Secretary/actions/runs/49063800148/job/150921300006) was silent for about 35 minutes after case 675. The exact stalled case remains unknown.

- Add a small wait helper in `helpers/`. Bound each entry wait to 15 seconds, identify the stage and necessary state on timeout, and clear the timer on exit. Preserve WP1's `release()` and WP4's `open()` APIs. Observe early completion or rejection only for actual in-flight work. The pump in `src/pi_secretary/src/app.ts:138–161` returns after scheduling background work. Its return cannot signal callback completion. Keep ordering, thresholds and pump counts unchanged.
- Before the first pump in each case, verify an enabled schedule, non-null `next_due_ms` and a due time reached by the test clock `retryNow(store)`, using the same millisecond semantics as `memory-alignment-schedule.ts:75–81`. Do not register a due event early or change the clock.
- **R1** checks that the schedule is due before line 108 in `r1-b1.test.ts:101–110`, then bounds the wait for ready. Retain actual close cancellation, owner reconciliation and recovery on a fresh slot. Ensure existing teardown closes the server on failure.
- **WP1** also checks that this session has no pending ordinary summary or extraction before line 551 in `wp1-schedule.test.ts:516–601`. Keep the 73,728 window. Do not apply the 77,662-specific `assertBelowMaintenance`. Add an initial budget assertion only if a rehearsal confirms it. The subsequent crossing of normal pressure must still commit one working-memory summary and one crop. Wait for entered, release alignment, then wait for summaryEntered while observing the outstanding compact. Attach both fulfillment and rejection handlers immediately, preserving the original promise for awaiting and error propagation. Set `done = true` only on success. Keep both assertions, `done === false` while the summary is paused and `done === true` after completion and idle.
- **WP4** checks both the due schedule and `assertBelowMaintenance(app)` after `at(app)` and before line 282 of `wp4-maintenance.test.ts:250–306` (`helpers/wp4.ts:159–168`, window 77,662). Bound the wait for entered. Preserve the expected failure of the first compact. Bound the wait for refresh while observing the second compact during the exclusive retry. Preserve the retry, pending finding and subsequent alignment assertions.
- Enclose both entry points and all assertions in outer try/finally blocks in WP1 and WP4. On any error release all test-owned pauses before observing pending operations and closing the app. Retain the first error and report cleanup failures separately. Avoid floating rejections and persistent polling.

## Verification and recovery

An exact-body scan of ordinary test callbacks across 331 tracked offline test files found no identical standalone callbacks. The two duplicate-name groups in `issue81/input.test.ts:189–230` exercise partial output and whitespace. The three retired variables in `issue189/a/config.test.ts:75–83` exercise refusal. Retain these, the whole self-check, both self-check-cleanup faults, startup identity, stale-index checks, acknowledged side effects, archival, the 200-turn pressure case and every operation deadline.

Use a non-deployment checkout, Node 22, PG18 tools and an isolated temporary directory. In a disposable test copy separately simulate a missing callback and an early rejection of in-flight work. Check bounded exit, first error and absence of dangling work or unhandled rejections. Run the following on the normal frozen candidate.

```sh
npx tsx --test --test-concurrency=1 test_case/offline/benchmark/recovery.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/issue145/{r1-b1,wp1-schedule,wp4-maintenance}.test.ts
npm run check
npm run docs:check
git diff --check
```

Record the exact SHA, commands, TAP totals, stage durations, comparability, first failures, reruns and review outcomes in `docs/fix/evidence/issue182-pre-rust-tests/`. Link back to both plans and update the index. Verify the identities and shutdown of owned workers and PG clusters and check for leftovers. On failure stop only owned resources, retain evidence and revert this test patch to recover. No external inference, full memory benchmark or deployment.
