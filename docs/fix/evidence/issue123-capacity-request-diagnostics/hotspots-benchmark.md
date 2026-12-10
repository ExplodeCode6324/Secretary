# Issue #123 focused history-access measurement

This is a synthetic correctness/performance probe, not a product memory benchmark or architecture ranking. Same process, Store, machine, event corpus and 100 repeated lookups; 1,000 committed `main.tool.result` events. Timings are one run and not service-level guarantees.

| Phase | Time (ms) | Payload CAS reads |
| --- | ---: | ---: |
| Store startup replay | 70.541 | 0 extra reads for new lazy index |
| Legacy scan, 100 lookups | 1821.831 | 100000 |
| First lazy lookup | 18.257 | 1000 |
| Warm index, 100 lookups | 0.034 | 0 |

The index retains only earliest committed event references and advances a per-type watermark. Failed journal append leaves no visible index entry; failed CAS reads do not advance the watermark. Restart rebuilds lazily from committed events. `Input` uses existing record indexes for session, loop and payload digest; equal body hashes still identify distinct input records, and callers retain source/identity checks.

Selected paths: tool result recovery, earliest model context recovery, repeated Input identity lookup, and targeted event/Execution indexes. Small configuration tables and maintenance-job inventories remain direct reads; this change does not introduce a generic persistent query engine. Request-evidence lookup uses an incremental role/scope reference map and never reads the preceding full wire body. Prefix bytes are a verified 4096-byte-chunk lower bound, not an exact provider cache prefix.

Validation: `test_case/offline/issue123/hotspots.test.ts` covers actual failed append, uncommitted events, earliest result, warm zero-read behavior and restart equivalence. Existing runtime/UNKNOWN/authorization/retry suites exercise affected callers. Raw measurement output is retained privately with first-failure logs.
