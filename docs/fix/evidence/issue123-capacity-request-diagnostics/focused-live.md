# Issue #123 focused DeepSeek validation

## Result

R4 PASS on 2026-12-11 (Hong Kong), provider/model requested and served `deepseek` / `deepseek-flash`, actual OpenAI-compatible adapter. 21 total model calls: 3 direct calibration + 18 durable Core calls. No full benchmark, external scorer or architecture comparison ran.

Isolation: scrubbed environment, dedicated non-deployment credential file (0700 parent / 0600 file, no symlinks or ambient API keys), empty private temporary Core data directory, separately created `issue123_live_*` database on a temporary PostgreSQL Unix socket. Harness now rejects any DSN outside that isolated naming/socket/user contract. Main window 50,000, input ceiling 26,000; summary/extraction window 200,000, input ceiling 150,000; recent input window 2. These are test overrides, not deployment defaults. Each stage <=6 calls, total <=25. R4 reached 6 in usage-baseline stage and 21 overall without further dispatch.

| Stage | Main | Task | Summary | Extraction |
| --- | ---: | ---: | ---: | ---: |
| calibration | 3 | 0 | 0 | 0 |
| stable | 2 | 0 | 0 | 0 |
| bookkeeping | 1 | 0 | 0 | 0 |
| updated_content | 1 | 0 | 1 | 1 |
| maintenance | 0 | 0 | 2 | 1 |
| natural_exit | 1 | 0 | 0 | 0 |
| task | 0 | 1 | 0 | 0 |
| usage_baseline | 2 | 0 | 2 | 2 |
| restart | 1 | 0 | 0 | 0 |

## Evidence

- All 21 observed usage records have provider raw prompt validation; every local fallback estimate met or exceeded the observed prompt count.
- Durable roles: Main 8, Task 1, summary 5, extraction 4. Count source: 17 conservative fallback, 1 usage-derived continuation. The derived path also met or exceeded observed prompt tokens; no reuse-rate claim is made.
- Aggregate measured prompt tokens 65,160, of which 37,376 cached and 27,784 uncached; output 3,662. These are cumulative test usage, not single-request capacity. Cache is observational with no hit-rate acceptance threshold.
- Static system/stable-context/tool hashes match across the first stable and bookkeeping turns. Canonical visible memory is invariant to a bookkeeping-only revision.
- Content correction to `cobalt` was verified in the R3 saved model response. R3 observed 5 source-exit correlations to HANDLED Inputs and COMMITTED compaction jobs; R4 independently requires source exit and records linked source Context/compaction IDs. Exit differences describe those requests, not a general permanent-exit guarantee.
- Task finished SUCCEEDED. Reopen preserved call IDs and a subsequent Main request completed IDLE. Host-only raw usage annotations are stripped from replayed provider messages; the dedicated replay regression verifies equality with the original response.

## First failures and scope of retests

R1 stopped before any provider response: an input ceiling of 20,000 conflicted with the default million-token window's 50,000 safety reserve. R2 made 7 successful provider calls but the synthetic Main/summary limits were too tight: summary reported `SUMMARY_FIXED_INPUT_CAPACITY_BLOCKED`, then Main became CAPACITY_BLOCKED and no natural-exit observation was possible. Neither failure is discarded or counted as PASS.

R3 corrected only isolated role limits and passed 19 calls. Intermediate review then required explicit usage-baseline coverage, all-role assertions, DSN validation and correct per-role harness measurement. R4 passed with those additions and the optimized message-count cache/Unicode fallback. The subsequent maximal-run regex implementation is a performance-equivalent scan; saved requests are re-metered offline and correctness regressions cover it, without another paid batch.

Private raw requests, responses, journal/PG data, exact call identities, logs and credential references remain outside Git. Public receipts contain only synthetic descriptions and aggregate observations. Archival/cleanup status is recorded with final validation.
