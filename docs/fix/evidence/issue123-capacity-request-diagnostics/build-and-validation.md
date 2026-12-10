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

## Acceptance state

Validation in progress. Independent intermediate review was CHANGES_REQUIRED; dispositions are in [implementation review](implementation-review.md). Final candidate SHA, live results and exact-head independent review will be recorded before Master handoff. Merge/deployment remain subject to the repository review workflow.
