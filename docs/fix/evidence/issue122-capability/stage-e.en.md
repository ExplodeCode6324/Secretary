# Issue #122 Stage E mid-stage sync (E1 frozen, E2-Main complete)

[中文](stage-e.md) · [Review trail and independent evaluation](stage-e-review.md). 2026-12-09. **Stage E is in progress (mid-stage sync)**: E1-r3 is formally frozen; E2-Main (Secretary + pi, 216 arm-runs / 810 observations) has completed execution, sealing, regrading, export, offline reconstruction and the local Claude Code independent review. Still outstanding: six Secretary `B2-R-03` arms, regrading of 49 judge `INFRA` rows, and 108 ProkBot arms. Nothing merged, deployed or closed for #122.

## 1. Exact objects and boundaries

| Item | Value |
| --- | --- |
| benchmark | branch `codex/issue122-stage-e` = `0876864c94a050e3364c2a039a5d9deb065b1a6c`, pushed to `origin` |
| SUT | `873b66f4b906ff53a62476ff5dd1466649c427f7` |
| C2 / C3 | `v2-c2-r2` / `v1-c3-r5` |
| Work and judge model group | `opencode-go/deepseek-v4.1-flash` (shared by all three arms, no fourth model arm); judge revision `97a9ae8ee55d31bebce49f1fb6b5ef775323976a`, identical for original and regrade |
| Work identity drift | 0: 216/216 capacity witnesses match; all 9,356 executor HTTP 200 receipts report the same servedModel |
| Stage denominators | E1 18 runs / 84 observations (frozen separately); E2 216 runs / 810 observations; ProkBot 108 arms pending, full 324 runs / 1,215 observations |

E1 observations never enter E2 denominators and are not pooled into a cross-stage ranking; `ranking` is `null` in both stage reports.

## 2. E1-r3 frozen result

| Item | Value |
| --- | --- |
| run / grade | `7095fa35-c08a-4d1c-9581-6c0f07188198` / `ddbfc194-f03a-47a4-9ee8-9d22f65ff074` (kind=`original`) |
| Execution basis | benchmark `ef5a834c8a8bcf91b9d22541ecdbe2166ea0794c`, SUT `873b66f4`, C2 `v2-c2-r2`, C3 `v1-c3-r5` |
| Size | 18 arm-runs / 84 observations; qualification 36/36 admitted, zero retries |
| Secretary | 6/6 arms complete: PASS 18 / FAIL 8 / UNRESOLVED 1 / UNADAPTED 1 |
| pi | 6/6 arms complete: PASS 19 / FAIL 7 / UNRESOLVED 2 |
| ProkBot | 4/6 arms (`FROZEN_PARTIAL_DEFERRED_BACKFILL`): PASS 13 / FAIL 5 / PREREQUISITE_NOT_MET 1 / NOT_TESTED 9; the two failed arms are `PROKBOT_API_HTTP_502` (read-only retries exhausted) and `PROKBOT_MCP_BRIDGE_DEAD` (SIGKILL) |
| Total | PASS 50 / FAIL 20 / UNRESOLVED 3 / PREREQUISITE_NOT_MET 1 / UNADAPTED 1 / NOT_TESTED 9 / INFRASTRUCTURE_FAILURE 0 |

Frozen digests (SHA-256): execution `d008a952…`, root seal `c8a9e5f8…`, grade `a84533cc…`, sealed-grade `78b25491…`, online report `0b6e89cf…`, offline report `bc36bbf4…`. Harness repairs made after E1-r3 (`0c0e49c7`, `2ee8e01d`, `5aaea50c`, `32919e90`) were not re-run against E1; E1 keeps its frozen result.

## 3. E2-Main execution, sealing and verification

- Attempt 1 `f519439b-cb12-40e2-8f38-ac2bb778357d`: 15 arms completed, then the launcher process tree was reaped (`OWNED_STOP`). The first error is preserved and no unknown work was redispatched.
- Attempt 2 `dc884116-fa2b-4c30-a167-5d12dc4cbb60`: all 216 arms sealed, seal status `INCOMPLETE` (12 failed arms counted honestly), 810 observations.
- Original grade `86d3949f-7f79-46f8-96ad-3d953a344963`: admission 32/36, `QUALIFICATION_LABEL_MISMATCH:CTL-F9-UNK-VAL:CP-R08-001-M1`. Per the contract it was regraded from sealed answers as `70bb0017-aaad-46af-b44f-8c4b437e43be` (kind=`regrade`), admission 36/36.
- Seal audit: 175,624 root-seal members, operator/candidate/observed-candidate/executionHash checks pass; 9,054 regrade sealed-grade members recomputed with zero mismatches; the 365 original-grade sealed members are preserved untouched.
- Export bundle: 184,684 files / 5,177,501,911 bytes, five key file hashes match the source; **the bundle contains only the regrade `70bb0017`; the original-grade first error exists only in the source run root**.
- Offline reconstruction: with `BENCHMARK_DISABLE_JUDGE=1` and `BENCHMARK_DISABLE_TARGET=1` the rebuilt report is byte-identical (`cmp`) to the online report, SHA-256 `acb2bd88533bd8cbcce77f8d1a2caed0f9f06c55cf9840cdfad5d1a552da0ea3` (6,773,313 bytes); both stderr logs are 0 bytes.

Key artifacts: execution-v2 88,620,892 bytes `5751bbdb…`; sealed-v2 29,003,658 bytes `e22c3fdf…`; plan-v2 1,760,097 bytes `547dc903…`; grade 5,872,027 bytes `afb28439…`; sealed-grade 1,302,874 bytes `2c3f789a…`.

## 4. E2-Main results (Secretary 405 vs pi 405)

| arm | PASS | FAIL | UNRESOLVED | NOT_TESTED | UNADAPTED | INFRA | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Secretary | 194 | 136 | 6 | 39 | 3 | 27 | 405 |
| pi | 210 | 149 | 9 | 15 | 0 | 22 | 405 |
| Total | 404 | 285 | 15 | 54 | 3 | 49 | 810 |

The unpaired rates (Secretary 194/339, pi 210/367, both 57.2%) use different denominators and include `UNADAPTED`/`UNRESOLVED`, so they are descriptive only. **The authoritative comparison is the paired equal-denominator subset**: pair on (branch, repeat, QID), pair cross-episode observations on (cross, repeat, QID), and keep only rows that are `PASS`/`FAIL` on both arms — **308 pairs**.

| Cell | n | Secretary | pi | S pass / pi fail | S fail / pi pass | exact McNemar p |
| --- | --- | --- | --- | --- | --- | --- |
| All | 308 | 181 (58.8%) | 183 (59.4%) | 43 | 45 | 0.915 |
| R/short | 82 | 62.2% | 67.1% | 5 | 9 | 0.424 |
| R/medium | 146 | 54.8% | 57.5% | 22 | 26 | 0.665 |
| R/long | 34 | 82.4% | 73.5% | 6 | 3 | 0.508 |
| R/cross-tier | 2 | 0% | 0% | 0 | 0 | 1.000 |
| X/short | 23 | 47.8% | 52.2% | 3 | 4 | 1.000 |
| X/medium | 21 | 52.4% | 33.3% | 7 | 3 | 0.344 |

No cell or capability row is significant at α=0.05 (smallest p=0.065, B2-R-02 block: 34% vs 51%, 2:9). Repeat stability is limited as well: where three repeats are judgeable, all three agree for Secretary 58/95 and pi 61/106; roughly 40% of questions flip between repeats, so differences on capability rows with n≤12 are mostly noise.

Infrastructure and missing observations: 49 judge `INFRASTRUCTURE_FAILURE` rows = 37 transport breaks (`fetch failed` 29 + `terminated` 8; S 18 / pi 19) + 12 contract/non-JSON (`C2_ATOMIC_DISAGREEMENT` 4, `INVALID_ATOMIC_EVALUATION` 4, `JUDGE_REPLY_NOT_JSON` 4); B2-R-07L accounts for 30. Twelve execution-level arm failures affect 55 observations (54 `NOT_TESTED` + 1 `UNRESOLVED`): six Secretary `B2-R-03` arms hit the unmapped `declared_input` route (27 observations, harness defect), two Secretary arms stalled in `CLAIMED` after a 429 (12 observations), and four pi arms hit timeout/502/429 (15 + 1). Directory reconciliation: of 694 answer directories, 36 hold only `failure.json`, while 13 failure records already have a `reply.json` (12 contract/non-JSON + one transport failure answered on retry).

Usage (aggregate scan, not a bill): 9,391 target requests (S 4,729 / pi 4,662); prompt 176,336,020 tokens; completion 6,474,793 (reasoning 3,748,538); cached prompt 111,033,472; response bodies 415,641,593 bytes; the `cost` field sums to 0.0 (Go plan, zero cash), and judge-side token usage is unknown.

## 5. Initial evaluation of the Secretary memory system (absolute)

**Judged coverage (PASS+FAIL)/planned = 330/405 = 81.5%; PASS/planned = 194/405 = 47.9%; PASS/judged = 194/330 = 58.8%.**

| Track / tier | Absolute (PASS/judged) | Reading |
| --- | --- | --- |
| R/short | 51/85 = 60% | Short-load memory retention is ~40 points short of ideal |
| R/medium (question) | 75/144 = 52% | Largest and weakest main tier |
| R/long (question) | 32/40 = 80% | Optimistic: 18 INFRA + 8 untested, judged rate only 61% |
| X/short | 11/23 = 48% | External verification at short load is about half |
| X/medium (question) | 17/27 = 63% | Relatively better at medium load |
| effect (host effect gate) | 6/6 | Deterministic, small and low-discrimination |
| action | 0 judgeable (3× contract disagreement) | Action autonomy is unproven in absolute terms |
| mechanism | 2 PASS / 3 FAIL / 6 UNRESOLVED / 3 UNADAPTED | Almost no positive mechanism evidence |

Per-capability diagnosis:

- **M1 memory retrieval and implicit constraints**: strong on direct facts (M1-01 20/21, M1-05 6/6, M1-07 3/3), weak on implicit/incidental old constraints (M1-03 11/22, M1-06 0/3, M1-02 1/3); M1-08 (information access and use) 15/19 judged plus 2 UNRESOLVED and 2 untested. The gap is in "use", not "access".
- **M2 correction and state evolution**: current values are usable (M2-01 39/62 = 63%, M2-02 13/15); item-state evolution is the biggest shortfall — M2-03 3/12 (25%), M2-04 3/9, M2-05 8/22 (36%), M2-06 6/9, all genuine FAIL.
- **M3 maintenance and tentative inference**: M3-01 9/15, M3-03 13/28, M3-04 13/30; the "at least two ordinary maintenance cycles" mechanism row M3-02 is 3×`UNADAPTED` and was never proven. Mechanically, ordinary maintenance completed 263/368 = 71.5%.
- **M4 temporal boundaries and long load**: M4-01 6/12, M4-02 10/19 (6 more untested), M4-03 0/3, M4-04 0/3; the ideal state expects cross-day and rule-evolution items to hold, and none do.
- **M5 commitment separation, actions and effects**: M5-01 3/3 (only 1 question ×3), M5-02 4/14 (29%), M5-03 10/24 (42%, 6 untested), M5-04 3/6, M5-05 1/3, M5-06 6/12, M5-07 12/21; the effect gate passes 6/6, but no action observation is judgeable (`CP-R03-002-Q2` produced `C2_ATOMIC_DISAGREEMENT` three times — a product-relevant signal, not a network problem).
- **M6 multiple sources, conflict arbitration and authorization boundaries**: measured M6-02 21/35, M6-04 9/16, M6-05 10/16; M6-03 9/18 is denominator-biased (below); the missing part: M6-01 has only 3 judgeable observations (12 untested, all from one easy item `CP-R04-003-Q2`×3), M6-06 4/6, and M6-07 has nothing judgeable (6 untested).
- **C16 combined cold retrieval and context exit**: across the six R08 arms ordinary maintenance completed 17/26 and 5/6 restarted; all six exits still report `live_request=PRESENT`, `host_context_assembly=PRESENT`, `resident_memory_state=RAW_TRANSCRIPT_LEAK`. The original context never truly exits, so answers given after a restart cannot be attributed to native cold retrieval. Marking C16-01/02/03 `UNADAPTED` is contractually right, but the product meaning is that **the current shape cannot prove recall from long-term memory after context exit**; C16-04 has only 2 PASS out of 9 observations.

**Five largest gaps, in priority order**:

1. **Cold-retrieval closure is unproven** (C16, M3-02): the raw context never exits, so long-term memory and context residue are indistinguishable.
2. **Item-state evolution** (M2-03/04/05, 25–36%): completion, cancellation, blocking and partial completion are furthest from ideal and all are genuine FAIL.
3. **Use of implicit constraints** (M1-03/06, M4-01/03): retrieved but not applied; temporal and rule-evolution items are 0/3.
4. **Maintenance reliability and parked approvals** (ordinary maintenance 71.5%; 84/108 arms end parked with 474 activities): a systemic mechanism friction that feeds M3/M5; runs with parked approval pass 56% versus 69% without (confounded, weak signal only).
5. **Actions and authorization boundaries are not closed** (M5-02 29%, action not judgeable, M6-01/06/07 missing).

**Load curve**: on the (question, repeat) subset judgeable in all three of 07S/07M/07L, Secretary n=19 passes 14→13→15 across tiers and pi n=18 passes 13→12→14; within the observable subset neither arm degrades. But in B2-R-07L, 16 of 36 Secretary observations and 18 of 36 pi observations are unjudgeable (44%/50%), so the honest claim is "**no degradation observed**", not "no degradation proven"; the 80% `R/long` figure must not be read as better long-load behaviour, because tier composition differs.

## 6. Initial evaluation of the Secretary memory system (relative to pi + pi-hermes-memory)

On the paired equal-denominator subset the two are **statistically indistinguishable** (59% vs 59%, p=0.915): a swap of structural differences, not an overall winner. Work model and judge share `deepseek-v4.1-flash`, so self-preference bias is a symmetric risk.

Secretary directional leads (none significant):

| Dimension | Paired result | Reading |
| --- | --- | --- |
| M1-08 | 13/15 vs 8/15 (86.7% vs 53.3%), 6:1, p=0.125 | Closest thing to a Secretary advantage; plausibly the scope/memory tool distinction between access and use |
| X/medium (B2-X-01) | 52.4% vs 33.3%, 7:3, p=0.344 | Better arbitration when external and stale material conflict; repeat 3 reverses direction, so stability is poor |
| TRK-X | 11/12 vs 8/12, 4:1, p=0.375 | Same as above |
| M5-01 | 3/3 vs 0/3, p=0.25 | Direction consistent with explicit Task/commitment modelling; one question only, thin evidence |
| M6-02 | 21/34 vs 18/34, 8:5, p=0.581 | Multi-source candidate, not significant |
| M5-03 | 10/24 vs 7/24, 3:0, p=0.25 | Direction favours Secretary |

Secretary directional deficits:

| Dimension | Paired result | Reading |
| --- | --- | --- |
| B2-R-02 block | 34% vs 51%, 2:9, p=0.065 | Closest to significance in the whole report; the main loss area (M1-03, M2-05, M4-02) |
| M4-01 | 6/12 vs 10/12, 0:4, p=0.125 | Weaker time-point judgement |
| M2-05 | 8/21 vs 13/21, 2:7, p=0.180 | Weaker claim/partial/blocked state tracking |
| M4-02 | 10/19 vs 13/19, 1:4, p=0.375 | Real gap, amplified by denominator bias |
| M1-03 | 11/21 vs 13/21, 3:5, p=0.727 | Weaker on implicit constraints |
| R/short | 62.2% vs 67.1%, 5:9 | pi slightly better at short load |

**Mechanism differences are the solid part** (more reliable than the scores):

- Maintenance completion: ordinary maintenance Secretary 263/368 = 71.5%, pi 1,261/1,261 = 100%; pi runs maintenance ~3.4× more often. The semantics differ between architectures, so frequency is not comparable, but completion rate is.
- Parked approval: 84/108 Secretary arms end with parked approval (474 activities; one arm reached 42), pi none. Unattended, many maintenance or action items are left hanging; plausibly the same root as the 71.5% completion rate (hypothesis, not proven).
- Context exit: Secretary 0/6 lawful carry, pi 2/6 `LAWFUL_RESIDENT_CARRY`; neither arm closes C16.
- Transient recovery: after two 429s Secretary input sat in `CLAIMED` with no release or retry; pi failed outright on four timeout/502/429 events. Both lack transient recovery, and part of the Secretary `CLAIMED` stall is product resilience.
- **Efficiency (8.5× cache gap)**: prompt tokens are close (86.7M vs 89.6M), but cached tokens are 28.3M (32.7%) vs 82.7M (92.3%), i.e. uncached prompt ~58.4M vs ~6.9M = **about 8.5×**; completion 4.45M (~945/request) vs 2.03M (~445/request) = ~2.2×, of which reasoning 2.71M (61%) vs 1.03M (51%); response bodies 273 MB vs 142 MB = 1.9×. At equal quality, the Secretary cost per unit of quality is clearly higher because the assembled context prefix is unstable and the cache cannot be reused.

**Current blind spots**: M6-01/06/07 (source routing, authorization batches, deadlines); denominator bias on M4-02, M5-03, M6-02/03/05; the 33 judge INFRA rows on `R/long` (30 in B2-R-07L); C16 cold-retrieval closure; ProkBot not yet run. Because of the `declared_input` hole, Secretary's M6-01 3/3 (100%) looks inflated — it comes from one easy item where pi scores 1/12 on the same batch — and the headline M6-03 lead (50% vs 22%) collapses to 5/14 vs 4/14 when paired, so **it is not a Secretary advantage**.

## 7. Attribution of gaps and the backfill plan

| Gap | Attribution | Impact | Handling |
| --- | --- | --- | --- |
| 6× Secretary `B2-R-03` (27 observations) | harness: frozen C3 input contains a `declared_input` route that `routes.ts` never maps (not the SUT) | Blanks M6-01/06/07 and biases M4-02/M5-03/M6-02/03/05 denominators | Fix the route mapping, then re-prepare/re-run those six arms in an isolated worktree pinned to SUT `873b66f4`, and regrade |
| 49 judge `INFRA` rows | 37 provider transport breaks + 12 contract/non-JSON | `R/long` conclusions; the only judgement samples for the action item `CP-R03-002-Q2` | Backfill with `--regrades`; review the three `CP-R03-002-Q2` contract disagreements manually |
| 108 ProkBot arms | not executed in this stage (`deferredArms=['prokbot']`) | Third architecture missing from the comparison | Run after the two items above, same harness version, all three arms symmetric |

Order: fix `declared_input` and backfill the six arms first, then `--regrades` the 49 INFRA rows, then run the 108 ProkBot arms. All backfills keep SUT `873b66f4`, C2 `v2-c2-r2`, C3 `v1-c3-r5` and the same model group; runner sources must not change after `prepare` or the run is rejected with `SOURCE_CHANGED_SINCE_PREPARE`.

## 8. Limits and statements

- This stage delivers **measurement and evidence**, not product acceptance: C16 has no closure, M6 is largely unmeasured and long-load evidence is incomplete, so no capability is marked PASS.
- There is no pooled ranking (`ranking` is `null`); cross-track, cross-tier or unequal-denominator comparisons do not hold.
- Judge and work model are same-family, so self-preference bias is a risk; it is symmetric between arms but forbids an unbiased absolute claim.
- All private scenarios, candidate answers and credentials stay in the private area; this document uses only RUN/GRADE identifiers, capability ids, QID/Block ids, status vocabulary and counts.
- Nothing merged, deployed or closed for #122; the next stage decision belongs to Master.
