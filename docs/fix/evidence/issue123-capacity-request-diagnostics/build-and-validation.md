# Issue #123 build and validation

## Scope and baseline

Master assigned scheduling and implementation to Codex and explicitly excluded the full benchmark because it is unfinished. Target: `main`; baseline `12fd2d60f7e4814d84567d9e05c71111627b8711`; continuation starts after plan/evidence commit `e6d0c445cbb69c84d4362b73098934f901ab1f3b`. WP0 DeepSeek #146 PASS is reused. The dirty primary checkout and persistent agile data/configuration are untouched. This candidate is not merged or deployed.

## Implementation decisions

- A: Explicit Main/Task/summary/extraction budgets, catalog vs effective limits, cached-input-inclusive usage, raw provider count validation, and strict in-memory append-only usage baseline. Recovery, changed prefix/configuration or unavailable usage falls back; removed text is never subtracted. `MODEL_CALL_LIMIT=20` remains the runaway-loop guard.
- Calibration rejected a character heuristic after adversarial ASCII produced 2134 estimated vs 2802 measured tokens. Production uses pinned `js-tiktoken@1.0.21`, per-message count cache, 512-codepoint chunks, sum of max(cl100k_base,o200k_base) ×1.25 +256, and UTF-8 byte fallback for unsupported providers or >=256 consecutive Unicode letters, numbers or marks. The independent Python corpus includes English, Chinese, kana, Hangul, JSON, code, rare Unicode, adversarial/random text and digits. This is an empirical envelope, not an exact DeepSeek tokenizer claim. Checkpoints use the inexpensive byte meter; request admission uses the request meter.
- B: Stable system/tools; authenticated turn carrier is immediately before the current real input batch in the protected tail, leaving actual input last. It is frozen with the prompt snapshot, verified on recovery and excluded from source consumers only after provenance validation. Header v2 omits bookkeeping revision from visible text and accepts v1. Evidence records serialized order and 4096-byte chunk prefix lower bounds; raw request bodies remain private CAS.
- D: Lazy earliest-event indexes preserve failed-append and replay semantics. Input identity uses existing indexed records, preserving equal-text distinct inputs. See [focused measurements](hotspots-benchmark.md).
- C: Owner-only, read-only versioned HTTP diagnostics with string journal watermarks, role budgets, correlated call/source evidence, explicit unknown/unsupported states, finite call-set pagination and current per-page watermarks. Projection advances committed frames; overview samples at most 50 maintenance jobs per kind with counts. No raw-body download route, new service or telemetry database.
- E: Generated API contracts and Swift decoding, Chinese sources and English mirrors, API/architecture/operations/data/invariant documentation and offline diagnostic usage fields are synchronized.

## Validation and first failures

Private logs retain first results. Initial WP A failures exposed immutable Context mutation and obsolete byte-threshold fixtures; fixed by final payload budget deltas and calibrated fixtures. A long Chinese checkpoint exposed tokenizer work in an unnecessary checkpoint path; fixed with byte checkpoint counting and bounded tokenizer chunks, then issue5 passed 9/9. Moving the host carrier before current input fixed legacy fixture assumptions about latest user messages; issue23/Issue123 focused run passed 37, skipped 1 before isolated PostgreSQL was configured.

An initial `npm test` unintentionally included the offline benchmark infrastructure self-check (no real benchmark/model scoring); it was stopped after a CHECKPOINT_MISMATCH caused by concurrent generated-file changes. Per Master's scope, subsequent Core discovery excluded `test_case/offline/benchmark`. That discovery ran during implementation and is not frozen acceptance. Its failures and superseding focused tests are retained.

Current focused evidence: Issue123 and offline report tests, snapshot/checkpoint crash and corruption, pre-123 snapshot resume, raw-source exclusion and forged text retention, failed append/restart index consistency, HTTP ownership/read-only/no-raw-route, pagination append behavior, typecheck, docs checks and Swift decoding. Isolated PostgreSQL regression and bounded real DeepSeek validation are recorded on completion below. No full benchmark score or broad memory-capability claim is made.

## Final validation record

Implementation candidate: `bdd9f6ffc19dbb704e4edcaeab181890e0f96f9d`; [draft PR #178](https://github.com/ExplodeCode6324/Secretary/pull/178), target main. Remote main rechecked unchanged at `12fd2d60f7e4814d84567d9e05c71111627b8711`.

- Final focused capacity/projection/Issue123/streaming: 48/48 PASS; includes 2 actual-old-domain upgrade tests.
- API: 32/32 PASS. CI-only Store/offline-reader differential: 1/1 PASS with CI=1. Typecheck, Swift decoding, docs generation/check and diff whitespace check PASS.
- Isolated PostgreSQL affected-path run: 723 tests, 721 PASS /1 FAIL /1 SKIP. The sole failure was the newly added legacy-snapshot fixture exiting too late; the corrected test passes in final focused tests. The skip was CI-only differential, subsequently run and passed. These totals are retained verbatim rather than rewritten as an all-green original run.
- Non-benchmark Core discovery: 1293 tests, 1253 PASS /13 FAIL /27 SKIP while implementation changed. Those discovered failures were superseded by targeted corrections/retests (carrier placement, pressure fixture and checkpoint counting), not counted as frozen all-suite acceptance.
- Frozen R5 DeepSeek: 21 calls PASS, four durable roles, one actual usage-derived continuation, 18 raw-prompt-checked durable responses, source exit, correction, Task and restart; see [live receipt](focused-live.md). Full benchmark excluded by Master.
- The only remaining measured performance limitation is cold synchronous counting of a fresh adversarial near-million-token request (~12.8 seconds); warm crop candidates averaged 4.8 ms. See [measurement scope](hotspots-benchmark.md).

## Acceptance state

Implementation and local scoped validation complete; independent code review returned PASS_PENDING_CI with no blockers. Current Linux/macOS CI status is linked from PR #178; CI success and Master final review remain preconditions for merging. Independent intermediate review was CHANGES_REQUIRED; dispositions are in [implementation review](implementation-review.md). Merge/deployment remain subject to the repository review workflow.

## CI follow-up: repeated capacity forecasts

CI run [48666894193](https://github.com/ExplodeCode6324/Secretary/actions/runs/48666894193) failed on both operating systems: 12 offline infrastructure fixtures exceeded the 30-second worker startup deadline. Linux reported 1402 tests; macOS 780. The worker had received configuration and opened Core; repeated capacity forecasts were spending the deadline re-tokenizing nearly identical crop candidates. The original logs and failed startup probes are retained privately.

A bounded 4096-entry SHA-256/count cache now reuses identical 512-codepoint chunks across changed message candidates. It retains no text and changes neither token arithmetic nor admission policy. The isolated six-profile forecast completed in approximately 13 seconds, and the worker startup probe passed. Focused capacity/budget/settings tests passed 30/30; typecheck passed. Two affected infrastructure regressions (archive and actual Core/PG isolation, restart, backup/import and task continuation) passed 2/2, taking 23.9 and 75.5 seconds respectively across their operations. These are local infrastructure fixtures, not the excluded full benchmark.

All 18 saved R5 wire requests were re-metered; all 17 fallback estimates exactly matched their recorded pre-cache counts, and the usage-derived request remained conservative. No additional paid model batch was dispatched for this memoization-only change. The follow-up commit requires independent review and fresh Linux/macOS CI before handoff.

## CI total-job timeout follow-up

At `5506600`, macOS run [48672385973](https://github.com/ExplodeCode6324/Secretary/actions/runs/48672385973) passed the formerly failing startup/restore paths and reached test 759 without an assertion failure, then was cancelled by its 20-minute total job deadline. Successful restoration fixtures perform more work than their former first-startup failures. The CI job allowances are increased to 30 minutes for macOS and 40 minutes for Linux (including PostgreSQL setup and the broader correctness suite). Individual test/startup timeouts and test coverage remain unchanged. This is a CI allowance, not a product latency acceptance or full benchmark run. The original timeout log is retained; new exact-head CI remains required.

## Acceptance receipt

Code/CI candidate `c2b1dcc` received independent PASS after Linux 1400 pass /2 platform skips, macOS 780/780 and aggregate verify succeeded in run 48676935354 attempt 2. The original macOS whole-fixture timeout and unchanged retry, plus remaining latency/cache limits, are recorded in [final independent acceptance](implementation-review.md#final-independent-acceptance-and-ci). Any following documentation receipt is reviewed separately, with its current-head checks visible on PR #178. Master final review remains outstanding.
