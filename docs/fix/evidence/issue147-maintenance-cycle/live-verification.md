# Issue #147 focused live verification

Status: **LIVE_PASS**, four scenarios; independent implementation review and PR CI remain separate gates. No merge, deployment or full benchmark was performed.

## Frozen scope and identity

- Source candidate: `c8571a3649ac2cf1d4da537efc157347280f7e49` (product implementation `70afcad8cd64688119c2891b8658819762edbb22` plus an isolated-PG locale fix).
- Frozen source/workload digest: `67569af25c5cb58ed2c14eba18ecc51c18172ff0b1c66c265ea3bd53f56fcac9`.
- Requested and actual returned wire model: `deepseek-flash`; provider: `deepseek`, official endpoint enforced before dispatch. All 42 responses returned that identity. Coding-agent identities are unrelated to this runtime measurement.
- Installed catalog: 1,000,000 context tokens / 384,000 maximum output tokens. The approved effective context was **65,536 for Main, summary and extraction**, with output ceilings at most 8,192/8,192/4,096. Actual request budgets and packing are retained with final wire evidence. This is a controlled configured-window test, not native-catalog saturation or a full memory benchmark.
- Finite synthetic multilingual corpora, hashes, role budgets and a 45-minute observation bound per scenario were frozen before dispatch. Same-candidate offline preparation passed with 37 fixture calls; paid calls below are counted independently. The first clean-environment preparation stopped before any provider call because PostgreSQL lacked a locale; its startup log is retained and the owned child-process locale fix was independently re-prepared.

## Complete call denominator

| Scenario | Main | Summary | Extraction | All roles / limit | Result |
| --- | ---: | ---: | ---: | ---: | --- |
| S1 | 4 | 6 | 2 | 12/24 | PASS |
| S2 | 8 | 8 | 2 | 18/24 | PASS |
| S3 | 3 | 3 | 2 | 8/24 | PASS |
| S4 | 2 | 1 | 1 | 4/24 | PASS |

**42/96** reservations were durably written before dispatch, and all 42 have RESPONSE_COMPLETE outcomes. No uncertain or pending reservation remains; no independent probe, extra provider or grading run was added. The campaign ledger remains retained rather than reset. The actual count exceeds the fixture prediction because real responses/tool continuations and packing differ; every such request is charged to the same scenario and campaign limits.

## Observed behavior

1. **Two ordinary cycles and source exit:** two distinct immutable source boundaries completed summary/extraction/merge processing. Both original sources left later actual serialized Main payloads under natural request pressure (approximately 84.83% and 85.89% of usable input), while current input remained resident. Original CAS bytes and proof membership were checked. The later real-model answer used both retained layout decisions, which were present in the current working-memory header; neither old raw source reappeared.
2. **Current authority and conditions:** Main completed one sourced item and cancelled another while the earlier maintenance cycle had committed summary but not merged its required extraction. Both exact IDs and terminal states survived finalization with sourced Main receipts. The written-approval constraint and still-open signed-contract condition remained authoritative, and the later model answer preserved both requirements.
3. **Settings and delayed recovery:** one explicit local pre-dispatch fault held extraction pending. Settings still became APPLIED, the contrary old raw source remained present, and the real Main answered HOLD under the new restriction. The harness waited for the existing five-minute due time in wall-clock time (no live retry-clock acceleration), then extraction succeeded and merged. Settings stayed applied and the later Main again answered HOLD. The injected local fault is reported separately from provider behavior.
4. **Durable success and restart:** the harness interrupted immediately after the successful extraction job/response was durably saved, before merge. Reopening the same owned domain reused that response without another model request, merged the original source exactly once and completed its cycle. The next real Main used the retained handoff code correctly. This is a controlled persistence-boundary experiment; offline SIGKILL cases cover process-crash boundaries separately.

## Evidence and limits

Private run records include final wire payloads, request budgets and serving identity, source IDs, journal/CAS proof snapshots, first failures, role counts, database dumps and SHA-256 receipts. No source text, private filesystem identity, credentials or raw model trace is published here. PostgreSQL scenarios use their own isolated data domains; the persistent agile instance is unchanged. Credentials remain separately managed outside the evidence package.

- Live receipt SHA-256: `a4932f6fb46c73dd20bf0ba6ce39924410305b83979928893ca54f15c5064be5`.
- Campaign ledger SHA-256 at completion: `7b5c1f285942a23944ae30ec4ccfd698e64ab607ef10de956116eef5c99bf707`.

A separate restoration check verified all **1,285 CAS objects**, all four journal digest chains and all **42 final request-body CAS/ledger associations**. All four custom PostgreSQL dumps matched their byte/hash/catalog receipts and were actually restored into a fresh owned Unix-socket-only PostgreSQL 18 cluster. Restored document counts were 5/7/2/2, chunk counts 53/35/2/2, with one matching checkpoint per scenario; document event IDs and checkpoint digests matched the original journals. The restoration cluster was stopped and removed, and the original campaign ledger hash was unchanged. The original test-cluster log also matched its SHA receipt.

These focused synthetic scenarios establish the observed behavior above, not broad memory quality, comparison-system results or benchmark scores. Full benchmark: **NOT_RUN_BY_MASTER_SCOPE**. Native/manual UI acceptance: **NOT_TESTED** (no user-interface change in this task). Independent review, exact-HEAD CI and Master's final decision must still be recorded separately.
