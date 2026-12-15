# Benchmark #8 × Core #125 · P14 citations for new items in ordinary summaries

2026-12-16 HKT · [中文](fix_20261216_issue8_citations.md) · [Implementation and checks](evidence/issue125-integration/p14-core.md)

## Scope and evidence

Master requested a targeted repair. Continue from Core `d078c1891743aea9d703ebb8c9ad78fe7e8a3511` on `codex/benchmark8-p14-citations` targeting `main`. Preserve W01–13 evidence and verdicts.

Both W13 calls covered segment 1 of 4 in the same job with empty `previous_items`, identical sources and an identical system prompt. The first response omitted citations on a new item and its first constraint lacked a literal authorization match. The retry received citation guidance but used a source event ID as the target of root edits. Both quotes matched current originals. There was no previous item to edit. Both outputs fit their budgets. The cycle did not commit. The evidence identifies the output defects but cannot establish why the model chose that format.

## Implementation and acceptance

1. Replace guidance only before `withOrdinaryOutputContract` in `summary.ts` freezes a new ordinary plan. Keep one immutable system prompt for the whole plan. Evaluate the condition against each segment’s actual `previous_items`. When empty, create only new items, omit `item_id` and leave both root edit arrays empty. The host assigns work item IDs. Use authority IDs only as `source_ref` in constraint evidence. Allow ordinary edits on later segments with previous items.
2. For a new item with no standing constraint, use empty `constraints` and omit `constraint_sources`. Preserve historical facts, fulfilled one-turn instructions, conflicts and unresolved obligations. Keep all qualifiers and scope on effective rules. Prefer complete authorized literals. Cite each paraphrase on the same item with a `constraint` identical to its list entry and a verbatim `source_quote` from the corresponding authorized current source. Omit `item_id` from citations. Missing evidence cannot justify dropping real obligations.
3. Preserve byte-identical Settings, old plans and checkpoint replay. Keep the unique v4 marker, World and scope guidance, validation order, permissions, identity generation, feedback masks, call limits, budgets, packing and trimming. Use synthetic cases for empty-to-nonempty transitions, no rules, valid citations, missing or invalid evidence, misplaced fields, wrong and duplicate IDs, mirrors, length limits, retry recovery, legacy digests, new fingerprints and small-window reserves.
4. Commit the candidate branch in `test_case/online/issue125/plan.ts` separately with an old-branch rejection case. Verify the unchanged 300000 matrix digest. Preserve simulation, formal protocols, admission and other targets. The source session owns the single simulation and subsequent admission after the final Core freeze.

## Review and boundaries

agy R1 returned `PASS_PENDING_CI` on both static plans. Apply the review notes on markers, citation shape, input reserve, historical digests and freeze order. Run focused offline checks only, with isolated HOME and TMPDIR, no credentials, denied network, target and judge disabled. Retain first failures and rerun results. Full tests, CI, real model compliance, natural exit and admission remain `NOT_TESTED`. Withhold a failed candidate and preserve evidence. Never change verdicts, resend or reopen old domains. Implementation review, Master’s decision and merge remain separate.
