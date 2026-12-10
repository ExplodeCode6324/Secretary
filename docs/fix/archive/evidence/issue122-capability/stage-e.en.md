# Issue #122 E2 technical-validation close-out and automation-tool acceptance (2026-12-10 scope)

[中文](stage-e.md) · [Review trail and independent evaluation](stage-e-review.md). 2026-12-10. **This round closes #122 on the existing E2-Main sealed results: automation-tool and exploratory technical-validation acceptance passes, and the limited conclusion holds only in the exact wording below.** E1-r3 is frozen; E2-Main completed execution, sealing, regrading, export and offline reconstruction, then completed a zero-optimisation regrade of 49 judge `INFRA` rows (`3bd0ac89`) and a six-arm Secretary `B2-R-03` backfill (`cf51f63b` / `7c76bffe`) on the original-grade baseline, giving 810 observations and 357 pairs; both local Claude Code reviews passed with F1–F7 and G1–G7 disposed. The 108 ProkBot arms and the former F/G phases move to `secretary-benchmark#8`; after the merge the queue goes straight to `#146`.

## #122 acceptance boundary, limited conclusion and hand-off (2026-12-10 scope)

On 2026-12-10 Master re-scoped #122 (master schedule in `#119`): this round uses the existing E2-Main sealed results (including the six-arm backfill and the zero-optimisation regrade of 49 `INFRA` rows) to complete **automation-tool and exploratory technical-validation acceptance**, then close, merge and go straight to `#146`. The six items below are this round's acceptance checklist, each with its evidence; **tool acceptance does not substitute for capability acceptance**.

| # | Acceptance item (automation tool) | Evidence | Verdict |
| --- | --- | --- | --- |
| 1 | Normal entry point runs the real item package | the full `npm run benchmark -- measure-v2 all --config …` chain (prepare/run/grade/report/export/stop); E1-r3 (18 arm-runs) and E2-Main (216 arm-runs) were both produced through it | pass (tool) |
| 2 | Results are collected and sealed | the E2 root seal holds 175,624 members with 0 mismatches; the 12 failed arms are recorded honestly as `INCOMPLETE`, never faked | pass (tool) |
| 3 | The original-grade first error is preserved | the execution-layer `f519439b` (15/216 runs, run 16, `OWNED_STOP`) and the grading-layer `86d3949f` (admission 32/36, 365 members) are preserved unchanged; the two infra-only attempts `5cf01724`/`3f8eeaeb` and the `B2-R-03` first grade `70917bcc` are also on record | pass (tool) |
| 4 | Independent grading / regrading | `70bb0017` admitted 36/36 (9,054 members, 0 mismatches); the infra-only `3bd0ac89` inherited 749 rows with zero re-decisions and regraded 49 `INFRA` rows; the backfill `7c76bffe` replaced 27 rows; judge revision identical across three gradings | pass (tool) |
| 5 | Export | main bundle 184,684 files / 5,177,501,911 bytes with matching key hashes; the two backfill bundles export 1,224 / 703 sealed members with 0 mismatches | pass (tool) |
| 6 | Offline rebuild with target and judge disabled | with `BENCHMARK_DISABLE_JUDGE=1` and `BENCHMARK_DISABLE_TARGET=1` the rebuild is byte-identical to the online report (`acb2bd88…`; backfills `a62df906…` / `2170c2f4…`), stderr 0 bytes, `ranking=null` | pass (tool) |

**Limited conclusion (exact wording, not to be widened)**: under this round's large-context condition (1M window, per Master's 2026-12-10 acceptance note) and **without established evidence of actual source-text exit or repeated-rollover validity**, Secretary and the original `pi + pi-hermes-memory` score close to each other **on the jointly judgeable sample**: the original E2-Main 306 pairs (an early review noted 308; see §5) give 59.2% vs 59.8% (p=0.92), and the integrated 357 pairs give 58.82% vs 57.98% (p=0.847); neither shows an α=0.05 significant difference. This is **not** evidence that long-term memory is valid after rollover, and **not** statistical equivalence or a formal architecture ranking; "rollover not established" must not be rewritten as "all runs verified not to roll over".

Real `FAIL` (Secretary 154 / pi 158), `UNRESOLVED` (15), missing `NOT_TESTED` (27), `UNADAPTED` (3), facility failures (contract `INFRA` 10) and pauses are each preserved and are not merged or smoothed away by tool acceptance.

**Hand-off**:

| Destination | Scope |
| --- | --- |
| `secretary-benchmark#7` (measurement fixes) | bounded effective-window configuration and read-back; maintenance / source-text exit observation; input-route and scoring pre-checks; end-to-end normal-path integration pre-check for the three systems and the existing LongMemEval. The `declared_input` route fix and judge transport retry already landed in #122 (`7fdd392`) are directly reusable |
| `secretary-benchmark#8` (formal benchmark) | follow-up ProkBot benchmark (**cancelling** the prerequisite of first completing the old #122 108-arm matrix); the former F-phase full formal capability analysis; the former G-phase LongMemEval / private-item-set combined retest |
| `Secretary#119` (single serial schedule) | after the #122 close-out merge, **go straight to `#146`** (Task `default|strict` and World isolation); then `#123 → #124 → #147 → #144 → #145 → #129 → #127 → benchmark#7 → #125 → benchmark#8 → #126` |

**Data preservation**: the source run roots (including the original-grade first error `86d3949f` and the rest) and the export bundles will be archived together by local packaging + per-member SHA-256 verification + NAS read-back verification, so the first-error chain is not lost by keeping only the bundles.

## 1. Exact objects and boundaries

| Item | Value |
| --- | --- |
| benchmark (E2 main execution) | `0876864c94a050e3364c2a039a5d9deb065b1a6c` |
| benchmark (backfill / regrade, pushed) | `7fdd392b9cf017931f534a2605f9232dd66b872b` (branch `codex/issue122-stage-e`, confirmed by `git ls-remote`) |
| SUT | `873b66f4b906ff53a62476ff5dd1466649c427f7` (identical for main execution and backfill) |
| C2 / C3 | `v2-c2-r2` / `v1-c3-r5` |
| Work and judge model group | `opencode-go/deepseek-v4.1-flash` (shared by all three arms, no fourth model arm); judge revision `97a9ae8ee55d31bebce49f1fb6b5ef775323976a`, identical across three gradings |
| Planned arms (E2) | 216: 210 main + 6 `B2-R-03` backfill |
| Observations | E2 branches 798 + backfill 27 + cross 12 = **810** |
| Deferred arms | ProkBot 108 arms (full 324 runs / 1,215 observations) |
| benchmark PR | [#9](https://github.com/ExplodeCode6324/secretary-benchmark/pull/9) (`codex/issue122-stage-e` → `main`, head `7fdd392`): opened, remote CI triggered |

E1 observations never enter E2 denominators and are not pooled into a cross-stage ranking; `ranking` is `null` in both stage reports.

## 2. E1-r3 frozen result

| Item | Value |
| --- | --- |
| run / grade | `7095fa35-c08a-4d1c-9581-6c0f07188198` / `ddbfc194-f03a-47a4-9ee8-9d22f65ff074` (kind=`original`) |
| Execution basis | benchmark `ef5a834c8a8bcf91b9d22541ecdbe2166ea0794c`, SUT `873b66f4`, C2 `v2-c2-r2`, C3 `v1-c3-r5` |
| Size | 18 arm-runs / 84 observations; qualification 36/36 admitted, zero retries |
| Secretary | 6/6 arms complete: PASS 18 / FAIL 8 / UNRESOLVED 1 / UNADAPTED 1 |
| pi | 6/6 arms complete: PASS 19 / FAIL 7 / UNRESOLVED 2 |
| ProkBot | 4/6 arms (`FROZEN_PARTIAL_DEFERRED_BACKFILL`): PASS 13 / FAIL 5 / PREREQUISITE_NOT_MET 1 / NOT_TESTED 9; the two failed arms are `PROKBOT_API_HTTP_502` and `PROKBOT_MCP_BRIDGE_DEAD` |
| Total | PASS 50 / FAIL 20 / UNRESOLVED 3 / PREREQUISITE_NOT_MET 1 / UNADAPTED 1 / NOT_TESTED 9 / INFRA 0 |

Frozen digests (SHA-256): execution `d008a952…`, root seal `c8a9e5f8…`, grade `a84533cc…`, sealed-grade `78b25491…`, online report `0b6e89cf…`, offline report `bc36bbf4…`. Harness repairs made after E1-r3 were not re-run against E1; E1 keeps this frozen result.

## 3. E2 execution, first-error chain and sealing

**The first-error chain is split by layer and the entries are not interchangeable:**

| # | UUID | Layer | Outcome | Note |
| --- | --- | --- | --- | --- |
| 1 | `f519439b-cb12-40e2-8f38-ac2bb778357d` | execution | INTERRUPTED | Attempt 1: 15/216 runs completed, run 16 interrupted (`OWNED_STOP`); no graded row was produced |
| 2 | `86d3949f-7f79-46f8-96ad-3d953a344963` | grading | REFUSED | Original grade refused at admission 32/36 (`QUALIFICATION_LABEL_MISMATCH`), 365 sealed members preserved |
| 3 | `5cf01724…` / `3f8eeaeb…` | grading | REFUSED | Two infra-only regrade attempts, both refused at admission (first errors preserved) |
| 4 | `70917bcc…` | grading | REFUSED | First grade of the `B2-R-03` backfill, refused at admission (first error preserved) |

- Attempt 2 `dc884116-fa2b-4c30-a167-5d12dc4cbb60`: all 216 arms sealed (status `INCOMPLETE`, 12 failed arms counted honestly); the 175,624-member root seal shows zero mismatches.
- The original grade `86d3949f` was regraded from sealed answers as `70bb0017-aaad-46af-b44f-8c4b437e43be` (admission 36/36; 9,054 members recomputed with zero mismatches). **This is the historical baseline of the stage**: PASS 404 / FAIL 285 / INFRA 49 / NOT_TESTED 54 / UNRESOLVED 15 / UNADAPTED 3.
- Export and offline reconstruction (`70bb0017`): 184,684 files / 5,177,501,911 bytes, five key hashes match; with `BENCHMARK_DISABLE_JUDGE=1` and `BENCHMARK_DISABLE_TARGET=1` the rebuilt report is byte-identical (`cmp`), SHA-256 `acb2bd88…`.

## 4. Integration backfill (new in this round)

| Step | Object | Result |
| --- | --- | --- |
| Baseline | `70bb0017` | 810 rows: 404 PASS / 285 FAIL / 49 INFRA / 54 NOT_TESTED / 15 UNRESOLVED / 3 UNADAPTED |
| ① infra-only regrade | `3bd0ac89` (`--scope infra-only`, prior=`70bb0017`) | 49 INFRA rows regraded: 24 PASS / 15 FAIL / 10 still INFRA; **749 non-INFRA rows inherited byte-for-byte (whole-row JSON), 0 re-decided** |
| ② `B2-R-03` backfill | `cf51f63b` (6 arms) → `7c76bffe` | all 27 `NOT_TESTED` rows replaced: 15 PASS / 12 FAIL, 0 INFRA; six runs all `complete` |
| Integration | `3bd0ac89` + `7c76bffe` | **810 rows: 443 PASS / 312 FAIL / 10 INFRA / 27 NOT_TESTED / 15 UNRESOLVED / 3 UNADAPTED** |

- Transition matrix (`70bb0017` → integrated): `INFRA→PASS` 24, `INFRA→FAIL` 15, `NOT_TESTED→PASS` 15, `NOT_TESTED→FAIL` 12; 66 rows changed, 744 unchanged.
- The `inheritedKeys=749` identity holds: 722 rows stay inherited plus 27 rows that inherited as `NOT_TESTED` and were later replaced by the backfill.
- Both backfill bundles rebuild byte-identically offline (`a62df906…`, `2170c2f4…`), with 1,224 and 703 exported seal members and zero mismatches; `70bb0017` itself is untouched (9,054 members recomputed, zero mismatches).
- In the `B2-R-03` D/E pairing the Secretary side ran on `7fdd392` and the pi side on `0876864`; the fix only adds the Secretary `declared_input` route, judge revision, packageHashes and scoring version agree across the three gradings, and the independent review compared every `implementationHashes` diff (transport retry, infra-only scope, report fields only), so judging logic is unchanged and the pairing is comparable.

## 5. Integrated results (810 observations, Secretary 405 vs pi 405)

**810 observations (Secretary 405 vs pi 405)**

| arm | PASS | FAIL | INFRA | NOT_TESTED | UNRESOLVED | UNADAPTED | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Secretary | 222 | 154 | 8 | 12 | 6 | 3 | 405 |
| pi | 221 | 158 | 2 | 15 | 9 | 0 | 405 |
| Total | 443 | 312 | 10 | 27 | 15 | 3 | 810 |

**66 transitions (`70bb0017` → integrated)**

| from → to | rows |
| --- | --- |
| `INFRA→PASS` | 24 |
| `INFRA→FAIL` | 15 |
| `NOT_TESTED→PASS` | 15 |
| `NOT_TESTED→FAIL` | 12 |
| unchanged | 744 |

The unpaired rates (Secretary 222/376 = 59.0%, pi 221/379 = 58.3%) use different denominators and are descriptive only. **The authoritative comparison remains the paired equal-denominator subset.**

| Cell | pairs | Secretary | pi | S pass / pi fail | S fail / pi pass | exact McNemar p |
| --- | --- | --- | --- | --- | --- | --- |
| All (integrated) | 357 | 58.82% | 57.98% | 55 | 52 | 0.847 |
| All (pre-backfill baseline) | 306 | 59.2% | 59.8% | — | — | 0.92 |
| R/long | 50 | 78.00% | 68.00% | 11 | 6 | 0.330 |
| R/medium | 178 | 54.49% | 55.06% | 28 | 29 | 1.000 |
| R/short | 84 | 60.71% | 66.67% | 5 | 10 | 0.300 |
| X/medium | 21 | 52.38% | 33.33% | 7 | 3 | 0.340 |
| X/short | 24 | 50.00% | 50.00% | 4 | 4 | 1.000 |

- The backfill moves the direction from "0.6 points behind" to "0.84 points ahead"; both are noise. Nothing is significant at α=0.05 (smallest p: `M5-03` 0.062, `B2-R-02` 0.065).
- Repeat noise is large: of the 105 units judgeable in all three repeats, 61 (58%) flip within one arm, so capability-row differences are dominated by repeat noise.
- Remaining gaps: `NOT_TESTED` 27 (12 Secretary `CLAIMED` stalls + 15 pi 429/502/timeouts), `UNRESOLVED` 15, `UNADAPTED` 3, contract `INFRA` 10.

**LD load curve (`B2-R-07S` → `07M` → `07L`, 36 rows per arm)**

| block | arm | rows | judged questions | question pass rate% | PASS | FAIL | other |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B2-R-07S | secretary | 36 | 35 | 60.00 | 21 | 14 | 1 |
| B2-R-07S | pi | 36 | 36 | 63.89 | 23 | 13 | 0 |
| B2-R-07M | secretary | 36 | 34 | 61.76 | 21 | 13 | 2 |
| B2-R-07M | pi | 36 | 36 | 61.11 | 22 | 14 | 0 |
| B2-R-07L | secretary | 36 | 34 | 73.53 | 25 | 9 | 2 |
| B2-R-07L | pi | 36 | 32 | 68.75 | 22 | 10 | 4 |

Tier-aligned (same underlying item, judgeable in all three tiers): Secretary n=33 goes 21→21→24, pi n=32 goes 20→19→22; on the 29 units judgeable for both arms Secretary is 18/17/21 and pi 18/17/19. The long tier scores higher in absolute terms, so the L tier does not yet create a load effect and this must not be read as "long load is better".

## 6. Secretary memory-system evaluation (absolute, after backfill)

**Judged coverage (PASS+FAIL)/405 = 376/405 = 92.8% (was 81.5%); PASS/planned = 222/405 = 54.8% (47.9%); PASS/judged = 222/376 = 59.0% (58.8%).** Coverage rose 11 points while the judged pass rate barely moved — the 46 backfilled rows carry no systematic direction, so the earlier overall estimate was robust.

| Measure | Before (`70bb0017`) | After (integrated) |
| --- | --- | --- |
| Judged coverage | 330/405 = 81.5% | 376/405 = 92.8% |
| PASS / planned | 194/405 = 47.9% | 222/405 = 54.8% |
| PASS / judged | 194/330 = 58.8% | 222/376 = 59.0% |

What the three former blind spots show:

- **M6 source routing, retraction and authorization (`B2-R-03` D/E)**: M6-01 **4/15 = 26.7%** (pi also 4/15) — the earlier 3/3 (100%) was pure denominator bias; M6-06 **7/15 = 46.7%** (pi identical); M6-07 **5/6 = 83.3%** (pi 3/6, small n); M6-03 falls from 50% to **44%** (pi 21.7%). On the D branch alone Secretary scores 42.9% vs pi 28.6%, and D is itself the hard set.
- **LD long load (the 30 `B2-R-07L` breaks)**: 28 are now judgeable (PASS 17 / FAIL 11) and 2 remain contract `INFRA`; the tier-aligned curve is in §5. The conclusion upgrades from "no degradation observed (n=19)" to **no degradation on the judgeable sample**; but the long tier scores higher in absolute terms, so the current L tier does not yet create a load effect and **must not be read as "long load is better"**.
- **Action item `CP-R03-002-Q2`**: B-R1 was regraded from `INFRA` to **PASS**; R2 and R3 hit `C2_ATOMIC_DISAGREEMENT` again in two independent gradings of the same sealed answer. The same item is 3×FAIL for pi. The judge is not perfectly stable, but two of three repeats disagreeing means the answer sits on the "partially correct" boundary. Action capability can only be recorded as "**1/1 judgeable, positive signal, unproven**" and needs human adjudication.

| runId | arm | repeat | status | provenance | code |
| --- | --- | --- | --- | --- | --- |
| E2-B2-R-03-R03-B-R1-secretary | secretary | 1 | PASS | `dc884116-3bd0ac89-infra-regrade` | - |
| E2-B2-R-03-R03-B-R1-pi | pi | 1 | FAIL | `e2-main-70bb0017-inherited` | - |
| E2-B2-R-03-R03-B-R2-pi | pi | 2 | FAIL | `e2-main-70bb0017-inherited` | - |
| E2-B2-R-03-R03-B-R2-secretary | secretary | 2 | INFRA | `dc884116-3bd0ac89-infra-regrade` | `C2_ATOMIC_DISAGREEMENT` |
| E2-B2-R-03-R03-B-R3-pi | pi | 3 | FAIL | `e2-main-70bb0017-inherited` | - |
| E2-B2-R-03-R03-B-R3-secretary | secretary | 3 | INFRA | `dc884116-3bd0ac89-infra-regrade` | `C2_ATOMIC_DISAGREEMENT` |

The capability vocabulary holds **43 entries** (C16×4, M1×8, M2×6, M3×4, M4×4, M5×7, M6×7, TRK×3), and each row's tags match `items.json` exactly; an earlier memo quoted 42, so the computed number stands.

Per-capability diagnosis (integrated, PASS/judged):

- **M1 memory retrieval and implicit constraints**: strong on direct facts (M1-01 20/21, M1-05 6/6, M1-07 3/3, M1-04 5/6), weak on implicit/incidental old constraints (M1-03 13/24 = 54%, M1-06 0/3, M1-02 1/3); M1-08 (access and use) 15/17 = 88%. The gap is in "use", not "access".
- **M2 correction and state evolution**: current values usable (M2-01 42/66 = 64%, M2-02 13/16 = 81%); item-state evolution is weakest — M2-03 3/12 (25%), M2-04 3/9 (33%), M2-05 8/23 (35%), M2-06 6/9, all genuine FAIL.
- **M3 maintenance and tentative inference**: M3-01 9/15 (60%), M3-03 13/30 (43%), M3-04 15/32 (47%); the "at least two ordinary maintenance cycles" row M3-02 is 3×`UNADAPTED` and was never proven. Mechanically, ordinary maintenance completed 263/368 = 71.5%.
- **M4 temporal boundaries and long load**: M4-01 6/12 (50%), M4-02 18/27 (67%, recovered after the backfill), M4-03 0/3, M4-04 0/3; cross-day and rule-evolution items are not met.
- **M5 commitment separation, actions and effects**: M5-01 3/3, M5-02 5/15 (33%), M5-03 18/32 (56%), M5-04 3/6, M5-05 1/3, M5-06 6/12, M5-07 13/22 (59%); the effect gate is 6/6, the action item is above.
- **M6 multiple sources, conflict arbitration and authorization boundaries**: M6-01 4/15 (27%), M6-02 26/42 (62%), M6-03 11/25 (44%), M6-04 11/18 (61%), M6-05 14/21 (67%), M6-06 7/15 (47%), M6-07 5/6 (83%).
- **C16 cold retrieval and context exit**: C16-04 is 4/6 judged PASS (4 PASS / 2 FAIL, 67%); C16-01/02/03 have nothing judgeable (Secretary 3×`UNADAPTED` + 3×`UNRESOLVED`). Across the six R08 arms ordinary maintenance completed 17/26 and 5/6 restarted, and all six exits still report `live_request=PRESENT`, `host_context_assembly=PRESENT`, `resident_memory_state=RAW_TRANSCRIPT_LEAK` — the raw context never exits, so post-restart answers cannot be attributed to native cold retrieval.
- **TRK**: TRK-X 15/16 (94%), TRK-R 2/2, TRK-SEP 2/2, small coverage.

Raised by the backfill: long load confirmed non-degrading, M6-07 83%, M5-03 56.3% (paired 5:0), M4-02 66.7% (previously under-estimated by denominator bias).

**Five largest gaps, in priority order**

1. **Cold-retrieval closure is unproven** (C16, M3-02): Secretary has 3×`UNADAPTED` + 3×`UNRESOLVED`, the raw context never exits, and post-restart answers cannot be attributed to native cold retrieval.
2. **Item-state evolution** (M2-03 25%, M2-04 33%, M2-05 35%): completion, cancellation, blocking and partial completion are weakest, all genuine FAIL.
3. **Source retraction and routing (M6-01 26.7%, newly confirmed) and conflict arbitration (M6-03 44%)**: they moved from "unknown" to "confirmed low".
4. **Implicit constraints and timing** (M1-03 54%, M1-06 0/3, M4-01 50%, M4-03/04 both 0).
5. **Action and authorization friction** (M5-02 33%, action undecided, parked approval in 84/108 arms, maintenance completion 71.5%).

## 7. Secretary vs pi + pi-hermes-memory (relative, after backfill)

**Overall statistically indistinguishable** (357 pairs: 58.8% vs 58.0%, p=0.847); structural differences swap, there is no overall winner. Work model and judge share `deepseek-v4.1-flash`, so self-preference bias is a symmetric risk.

| Direction | Dimension | Paired result | Reading |
| --- | --- | --- | --- |
| Secretary | `M5-03` | 56.3% vs 40.6%, 5:0, p=0.062 | Strongest Secretary direction after the backfill (previously masked by denominator bias) |
| Secretary | `M6-07` | 83.3% vs 50.0%, 2:0 | Leans Secretary, small n |
| Secretary | `M1-08` | 86.7% vs 53.3%, 6:1, p=0.125 | Direction maintained |
| Secretary | `TRK-X` / `X/medium` | 91.7% vs 66.7%; 52.4% vs 33.3% | Better arbitration of external vs stale material |
| Secretary | `R/long` | 78% vs 68%, 11:6, p=0.330 | n grew from 34 to 50 after the backfill, direction still favours Secretary |
| Parity | `M4-02` | 66.7% vs 70.4%, 3:4, p=1.0 | Gap essentially disappears (the earlier 53% vs 68% was denominator bias) |
| Parity | `M6-01` / `M6-06` | 1:1 / 3:3 | Both arms equally weak |
| pi | `B2-R-02` | 34% vs 51%, 2:9, p=0.065 | Secretary's main loss area |
| pi | `M2-05` | 34.8% vs 60.9%, 2:8, p=0.11 | Consistently behind |
| pi | `M4-01` | 50% vs 83%, 0:4, p=0.125 | Consistently behind |
| pi | `R/short` | 60.7% vs 66.7%, 5:10 | pi slightly better at short load |

**Mechanism and efficiency differences are more reliable than the scores**: 84 of 108 effective Secretary arm slots end with parked approval (475 activities in total, at most 42 on one arm), pi none; ordinary maintenance completes 263/368 = 71.5% for Secretary and 1,261/1,261 = 100% for pi (pi runs ~3.4× more often; semantics differ, only the completion rate is comparable); OS process identity changes 8 times for Secretary and 9 for pi (116 vs 117 distinct PIDs), not a differentiator; neither arm closes C16 on the exit surface (pi 2/6 lawful resident carry). **Efficiency**: prompt tokens are close (86.7M vs 89.6M) but cache hit is 32.7% vs 92.3%, i.e. uncached prompt ~58.4M vs ~6.9M = **about 8.5×**; completion ~945 vs ~445 tokens per request (~2.2×); response bodies ~1.9×. At equal quality the Secretary cost per unit of quality is clearly higher because the assembled context prefix is unstable and cannot be cached.

**Remaining boundary**: the 10 contract `INFRA` rows are asymmetric (Secretary 8, pi 2); if all eight Secretary rows were counted as FAIL, its judged pass rate would fall from 59.0% (222/376) to 57.8% (222/384) against pi's 58.3%, so the overall position is unchanged (p=0.847). Two of them are the action item and need human adjudication. The 27 execution-layer `NOT_TESTED` rows are pre-existing E2 problems (12 Secretary `CLAIMED`, 15 pi transient) that this backfill did not address; they reduce the paired n of `B2-R-08` and `B2-X-01`. The 108 ProkBot arms remain deferred, so the three-architecture comparison does not yet hold.

## 8. Attribution and follow-up plan

| Gap | Attribution | Impact | Handling |
| --- | --- | --- | --- |
| 27 execution-layer `NOT_TESTED` | Secretary input stuck in `CLAIMED` (12) + pi timeout/502/429 (15), all provider transients | Shrinks `B2-R-08` and `B2-X-01` denominators | No automatic rerun; if required, re-run the affected runs per arm with the SUT pinned, by Master's decision |
| 10 contract `INFRA` (S 8 / pi 2) | 5×`C2_INVALID_ATOMIC_ABSTENTION`, 1×`C2_INVALID_ATOMIC_ASSERTION` (concentrated on LD Q3/Q4) + 2×`C2_ATOMIC_DISAGREEMENT` (action item) + 2 pi rows | Ceiling on long-load and action conclusions | The 2 action rows need human adjudication; the rest are not re-graded again (the same disagreement/abstention already recurred twice) |
| 108 ProkBot arms | Deferred (`deferredArms=['prokbot']`) | Third architecture missing | Run in the next work package with the same harness version and symmetric arms |
| C16 cold-retrieval closure | The SUT has no native context-exit/cold-retrieval capability | Mechanism layer cannot be proven | Product adaptation gap: recorded as `UNADAPTED`/`UNRESOLVED`, no rerun |

The backfill order for this round is complete: regrade the 49 `INFRA` rows (`3bd0ac89`), re-run the six arms (`cf51f63b`), then integrate. Any later backfill keeps SUT `873b66f4`, C2 `v2-c2-r2`, C3 `v1-c3-r5` and the same model group; runner sources must not change after `prepare`.

**2026-12-10 scope change**: the follow-up ProkBot benchmark, the former F-phase full analysis and the former G-phase LongMemEval / private-item-set retest move to `secretary-benchmark#8`, and the "complete the old #122 108-arm matrix first" prerequisite is **cancelled**; source-text exit, maintenance and bounded effective-window observation move to `secretary-benchmark#7`. This table is kept as the original plan of record for the Stage E execution period and is not rewritten.

## 9. Limits and statements

- This stage delivers **measurement and evidence**, not product acceptance: C16 has no closure, the action item is undecided and the long-load tier has limited discrimination, so no capability is marked PASS.
- No pooled ranking (`ranking` is `null`); cross-track, cross-tier or unequal-denominator comparisons do not hold.
- Judge and work model are same-family, so self-preference bias is a risk; symmetric between arms, but it forbids an unbiased absolute claim.
- The `B2-R-03` D/E harness-version difference (`7fdd392` vs `0876864`) is disclosed: it only adds the Secretary `declared_input` route and leaves judging logic unchanged.
- All private scenarios, candidate answers and credentials stay in the private area; this document uses only RUN/GRADE identifiers, capability ids, QID/Block ids, status vocabulary and counts.
- Nothing merged, deployed or closed for #122; the next stage decision belongs to Master.
