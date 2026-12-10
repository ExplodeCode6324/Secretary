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

## Tokenizer cost follow-up

The initial synthetic 900,000-codepoint unbroken random-CJK probe was interrupted after prolonged synchronous tokenization; its partial log was retained. The fixed maximal-run detector uses a linear scan and byte fallback for >=256 UTF-16 code units of consecutive Unicode letters/numbers/marks. The same 200-message probe then took 3.821 ms cold; 100 crop candidates took 207.783 ms total (2.078 ms each), with estimate 2,706,090.

A separate near-catalog-window probe uses 100 messages / 300,000 deterministic random CJK codepoints separated every 64 characters, estimate 877,574 tokens. With message hash/count caching, cold counting took 12,804.426 ms; 90 changed crop candidates took 433.828 ms total (4.820 ms each). Reproduce with `npx tsx test_case/offline/issue123/helpers/tokenizer-timing.ts`. This intentionally difficult fresh input still blocks the Node event loop while cold tokenization runs; caching fixes repeated-candidate cost, not first-request latency at nearly a million tokens. No latency SLO is claimed. Ordinary live integration requests were much smaller; these measurements are kept distinct.

The cache stores at most 4096 segment hashes/counts and 128 complete-request hashes/counts, not raw message text. Segment boundaries add conservative separator allowance; the calibrated 1.25 envelope and 256-token cushion remain. Checkpoints continue to use inexpensive bytes.

## CI startup follow-up

Repeated capacity-forecast crop candidates now share a bounded 4096-entry chunk hash/count cache, in addition to message and request caches. This preserves the meter exactly while avoiding repeated tokenization of unchanged 512-codepoint chunks. The six-profile startup forecast completed in approximately 13 seconds; the affected archive and Core/PG restart/restore fixtures passed 2/2. See [CI failure and retest record](build-and-validation.md#ci-follow-up-repeated-capacity-forecasts). The cold arbitrary-input limitation above still applies.
