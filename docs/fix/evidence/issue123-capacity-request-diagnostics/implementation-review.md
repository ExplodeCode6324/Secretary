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

Local Claude Code reviewed exact candidate `bdd9f6ffc19dbb704e4edcaeab181890e0f96f9d` against `e6d0c445` and returned **PASS_PENDING_CI**, with no blockers. It independently ran typecheck, 148/148 Issue123/diagnostics/upgrade/issue2 tests, 78/78 issue5/issue146/API tests, docs checks and diff whitespace checks; confirmed macOS CI includes Issue123; reproduced 877,574-token cold counting at 12.4 seconds and 90 warm candidates in 424 ms. It relied on Codex's scoped PG, Swift and live receipts for those environments. CI was pending at review time; current check status is on [draft PR #178](https://github.com/ExplodeCode6324/Secretary/pull/178).

Non-blocking limitations retained explicitly: cold synchronous counting and possible cache thrashing beyond roughly 2000 dual-form messages; late cloned-SSE usage can safely reduce baseline reuse; World-recall data may be conservatively double-reserved after relocation. These do not claim benchmark capability or require unrelated #147 maintenance changes. No merge, deployment or issue closure occurred.

The follow-up commit contains only final evidence/index/plan status updates, including frozen R5 and archive readback; it is submitted for a separate documentation review. The code remains the reviewed `bdd9f6f` tree.

## CI startup follow-up review

Independent Claude Code reviewed `86d90b6ed705b400d3aafceac6f3dae0965490b8` against `87e69f9` and returned **PASS_PENDING_CI**, no blockers. Scope: chunk memoization and two evidence documents. The reviewer independently verified cold/warm arithmetic equality for changed transcripts, bounded hash/count storage, unchanged synthetic estimate 877574, 25/25 focused tests, typecheck, docs check and diff whitespace. It confirmed both first CI logs contain the same 12 startup timeout failures and that local retests cover only two affected fixtures; fresh CI must cover the remaining ten.

The saved R5 equivalence receipt predates the commit and has no code digest; it is not exact-head frozen live evidence. The reviewer's own equality tests on the exact commit independently cover arithmetic. Cold synchronous counting and larger-working-set cache thrashing remain known limitations. The original frozen live run remains at `bdd9f6f`. Master final review and passing current-head Linux/macOS CI remain required.

## Final independent acceptance and CI

Independent Claude Code returned **PASS** for `c2b1dccc05f4e39e68aa5d40e5be47bbe8e83617`, ready for Master final review, after inspecting [CI run 48676935354, attempt 2](https://github.com/ExplodeCode6324/Secretary/actions/runs/48676935354/attempts/2). Linux: 1402 total, 1400 passed, 2 platform/clipboard skips; macOS: 780/780 passed; aggregate verify passed. Both test logs identify the merge of this candidate into main `12fd2d60`.

The first macOS attempt on this same code had 779 passes and one cancelled 120-second whole-fixture timeout in Core/PG isolation/restart/restore. The unchanged failed-job retry passed that fixture in 113.8 seconds; Linux passed it in 72.0 seconds. This is timing variability, not an all-attempts pass or product latency acceptance. Original failure logs are preserved. The fixture remains close to its deadline on macOS and can flake again; no per-test deadline was increased.

Remaining nonblocking limits: fresh near-million-token cold counting can block the event loop for approximately 12.4–12.8 seconds; bounded caches can thrash with larger working sets; late provider usage falls back safely; World-recall text may be conservatively counted twice. Frozen live evidence remains R5 at `bdd9f6f`; subsequent memoization equivalence was independently checked. No full benchmark was run. Raw evidence and review receipts are privately archived with NAS readback verification.

This final documentation receipt changes no code or CI policy. Its own brief independent review and current-head CI are linked from [PR #178](https://github.com/ExplodeCode6324/Secretary/pull/178). Master final approval remains required; no merge, deployment or issue closure was performed.
