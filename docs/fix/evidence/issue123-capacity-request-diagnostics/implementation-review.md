# Issue #123 implementation review record

## Intermediate review: CHANGES_REQUIRED

Independent local Claude Code reviewed the complete English plan, workflow, working-tree implementation and relevant adapters. This review was deliberately before final calibration and live validation; it is not final acceptance. Reviewer did not edit code. Its test subprocesses were outside the read-only tool allowlist, so execution evidence is supplied by Codex.

| Finding | Disposition |
| --- | --- |
| Maintenance roles did not inherit Main limits | Summary, extraction and alignment inherit Main limits unless independently overridden; focused regression added. |
| Character-class estimate undercounted adversarial text | Replaced by pinned local tokenizer envelope; independent Python corpus and live provider validation required. First undercount preserved. |
| Previous evidence and input identity repeatedly scanned history | Added watermark reference lookup, chunk-hash prefix lower bound, and Input payload index. No prior full request read. |
| Persisted duplicate fingerprints / usage events | Removed duplicate fingerprint and usage event; Context stays immutable and final payload carries only budget deltas. |
| Pagination invalidated on every write | Cursor binds initial call-set boundary and filters; later appends do not invalidate it. Each page has its own committed watermark. |
| SDK can clamp malformed cached usage | Capture raw prompt count from cloned SSE without delaying successful response durability; validate against SDK totals and label SDK-only historical observations. |
| Missing recovery/provenance regressions | Added crash after snapshot / checkpoint, corrupted recovery, pre-123 snapshot, verified carrier exclusion and forged text retention. |
| Live harness isolation, source exit, prefix checks | Explicit environment allowlist, isolated PostgreSQL, bounded calls and stage assertions; final result recorded separately. |

## Intermediate re-review: CHANGES_REQUIRED (B6/B7)

Claude confirmed B1–B5 fixed and typecheck passed, then required measured tokenizer cost and a real pre-123 domain upgrade fixture. Codex added hash/count-only message caching and a Unicode word-run byte ceiling after the adversarial timing probe exposed pathological cost; the timing receipt retains both the interrupted probe and final measurements. A fixture generated with the actual old commit now verifies legacy budget/v1 header replay, one idle runtime rebuild, no duplicate header, and refusal of unfinished Main (2/2 PASS).

Additional comments addressed: strip host usage annotations from replayed provider messages; cancel unsuccessful response clones; label raw-checked versus SDK-only counts; validate isolated Unix-socket database identity; use the effective role in the harness; exercise usage-derived continuation; assert all four roles and derived-estimate coverage; add filtered cursor append/tamper cases; document unknown historical roles and carrier order. Recent maintenance samples are bounded. Exact-head review still required.

## Final review

Pending exact candidate commit, focused live receipt, and independent re-review. No merge or deployment authorized or performed.
