# Benchmark #8 × Core #125 · P14 pre-ready identity diagnostics

2026-12-16 HKT · [中文](fix_20261216_issue8_pre_ready.md) · [Implementation and checks](evidence/issue125-integration/p14-pre-ready.md)

## Scope and evidence

Core `codex/benchmark8-p14-citations` at `d078c1891743aea9d703ebb8c9ad78fe7e8a3511` targets `main`. Benchmark compatibility was read against `65a34fea0273f568d6c7b6538f08dc3536260445`. Three P13 wrappers exited with code 1 before readiness. No command started. Core attaches its output listeners only after readiness, so the empty streams cannot identify the cause. Keep P13 evidence, verdicts and unknowns intact. This package improves future diagnostics only.

## 1. Narrow production change after approval

In src/pi_secretary/src/process-runner.py, isolate the existing ordered calls to identity(os.getpid()) and host_identity() inside a small helper called only by run(token). Preserve the exact READY fields, their order and values, signal setup and report call. Only at those two identity calls, convert the following existing exceptions to SystemExit with fixed nonzero integers raised from None. No new probe, retry, command or telemetry. Keep all other exceptions, fd4 write behavior, and the remainder of run unchanged.

|Failure category|Process identity|Host identity|
|---|---:|---:|
|subprocess.CalledProcessError|81|84|
|OSError|82|85|
|ValueError, RuntimeError or AttributeError|83|86|

These values are phase hints only. They do not identify a command, errno, parser defect or access denial. Use the table only for a matching new source pin with a complete BEFORE_READY / CREATED / PRE_READY_EXIT receipt, null signal and no attempted start. An interpreter can itself exit with a matching value. No automatic diagnosis, eligibility decision or branch may depend on these numbers. Any other condition, unpinned source, legacy 1, absent or conflicting record remains unclassified. Never forward stderr, exception messages, argv, machine details, raw output or paths.

## 2. Boundary and compatibility review

This file participates in identity and sandbox enforcement (Core docs/invariants.md 8 and 10). Keep identity, host_identity, probe, command, signal handling, stop, sandbox, startup delivery, PID matching, ownership and authorization unchanged. No changes to process-control.ts, effects.ts, log schemas, registered-program return paths or external tools. Registered programs share the wrapper and retain their existing thrown launch error. Their receipt coverage is outside this package. Probe, term and kill modes and independently imported helpers remain unchanged.

Core process-control.ts lines 136–214 and 318–325 already preserve nonnegative exit codes. Benchmark measurement/formal/secretary/native-action-shell.ts lines 221–231 and 343–375 check the integer range 0 through 255, signal exclusivity, exact proof and independent detached stop evidence, plus the unchanged empty receipt streams. No verifier edits or additional fields. The separate ready refusal path still requires code 0. No scoring, authority, privilege, failure or evidence gates change.

Tracked references show no separate script signature or per-script pin requiring a new signing step. This is a source-level finding only. A changed Core commit still needs a fresh complete benchmark pin and freeze by the coordinator, including sut/secretary-v3 gitlink, sut.v3.lock.json, measurement/v3/source.ts, measurement/formal/host/core.ts, formal examples, matching pin assertions and dependent hashes. P13 stays frozen under its original code. No deployment, old evidence rewrite or migration. If additional signing, receipt format, control protocol or isolation changes prove necessary, stop at documentation and report.

## 3. Local validation and rollback

After checking the branch, use a pure offline Python mock in a single interpreter. Exercise the helper with synthetic data, patched process ID and stub identity functions. Verify success preserves exact values and call order, each of six integer codes, suppressed exception context, fail-fast with no second lookup, empty stdout and stderr, and unexpected exceptions still propagating. Inspect the diff to confirm no changed preconditions, report, start or post-ready path. No real child, runner invocation, probes, service, environment inspection, network, benchmark, full CI or live verification. Mark all such behavior NOT_TESTED. Record the first failure and retest only approved cases.

The production edit precedes mock validation. The package is independent of memory work but its exact revision must be integrated before any new freeze. Deliver the narrow diff, mock and redacted results to the coordinator for independent review. Roll back by removing only this change from a future candidate and repinning that candidate. Leave prior receipts and sealed evidence untouched.

agy R1 returned `PASS_PENDING_CI` after reviewing the redacted plan and source excerpts only. Use an isolated HOME and TMPDIR, deny network access and disable target and judge.
