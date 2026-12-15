# Benchmark #8 × Core #125 · P15 root edits in ordinary summaries

2026-12-16 HKT · [中文](fix_20261216_issue8_edits.md) · [Implementation and checks](evidence/issue125-integration/p15-core.md)

## Scope and evidence

Master requested a targeted repair. Continue from Core `8180b373f6b97aa16352b26e55290ccdda711b61` on `codex/benchmark8-p15-edits` targeting `main`. Preserve all W01–14 evidence and verdicts.

The first W14 segment created three provisional items with two citation bindings. Both requests for the second segment carried all three reconstructed host IDs. Each response returned each correct ID once, but both supplied a bare string as a root addition. The first response also omitted the retraction quote. The retry supplied that quote and its source but repeated the bare addition. Even a literal mirrored on the correct item requires a valid target and citation on every explicit edit. The marker lists arrays and describes fields in prose. Only new-item citations have a concrete layout. The fixed feedback covers IDs and quotes without locating missing fields on the root edit. The evidence shows no host ID drift or false rejection. It cannot establish why the model chose that format.

## Work and acceptance

1. Replace redundant wording only before `withOrdinaryOutputContract` in `summary.ts` freezes a new ordinary plan. Put the shared object-only format `[{item_id,constraint,source_quote,source_ref}]` beside `constraint_additions` and `constraint_retractions`. Target the returned previous item. Only `source_authority` entries can authorize edits. Use their IDs only as `source_ref`, never as `item_id`. Require verbatim quotes of rules or explicit changes. Preserve exact retractions, same-item mirrors, terminal protection, current raw corrections, stricter supplemental rules, new-item citations and the empty-list condition.
2. Keep a single immutable system per plan and the complete v4 marker exactly once. Preserve Settings, custom prompts, World and scope suffixes, frozen system bytes and checkpoint replay. Keep feedback versions, masks, codes, fields, validation, authority, identity generation, retries, length limits, packing, triggers, trimming and admission unchanged. Never infer a missing binding or ignore malformed edits.
3. Use isolated synthetic cases for an empty first segment, reordered prior items, valid objects, missing retraction quotes, mirrored bare additions and a corrected retraction with a still-invalid addition. Verify original error combinations, no publication and no early requests. Retain rejection of wrong targets, different mirrors, forged quotes and misplaced evidence. Check current raw replacement, identical system bytes across segments and retries, historical and new digests, old checkpoint replay, unique markers and unchanged Settings. Limit ordinary and World systems to 5503 and 5726 bytes, with packing room at least 6875 and 6651 on the existing small-window check.
4. Commit the new branch in `test_case/online/issue125/plan.ts` separately with a prior-branch rejection case. Preserve the 300000 matrix and simulation and formal protocols. The source session owns the new simulation and subsequent binding after the final Core freeze.

## Review and boundaries

agy R1 returned `PASS_PENDING_CI` on the two static plans. Apply the review notes on named object arrays, explicit authority and byte and replay checks. Use a clean environment, private HOME and TMPDIR, both disable flags and a network-denying sandbox. Record first failures, reruns and exact commits. Withhold a failed candidate and preserve evidence. Full tests, CI, actual model compliance and formal admission remain `NOT_TESTED`. Implementation review, Master’s decision and merge remain separate.
