# Issue #124 implementation record

Master approved implementation of the R4-reviewed plan after planning commit `e152b53`. Additional instruction: the independent reviewer creates the PR after completing review and handles CI; Codex then requests Master's final approval. Merge/deploy/closure remain unauthorized.

Packages A/B/D: Codex personally. C/F: fresh local Hermes sessions with opencode-go DeepSeek. E: fresh WorkBuddy CLI session, minimax-m4 / effort max / 1m context. Approved online first batch ceiling: 96 total calls, frozen and tracked by Codex before dispatch. Current status: A–F complete, awaiting independent exact-candidate review and PR CI before Master final review. Focused live evidence covers eight scenarios across R1/R2 (91/96 actual HTTP reservations), with first failures preserved; see [R2 receipt](online-r2.md). No benchmark gate, merge, deployment or closure.

Baseline: `308e3015f0111b3d8651e54625836a6aef1ddf67`. Dedicated development checkout, no agile data or credentials. Dependency installation completed with pinned npm lockfile; no dependency upgrades.

## A/B decisions and first verification

- The normal tool names are `memory_state` and `memory_update`; its optimistic version argument is `target_revision` (receipt uses `expected_revision`). This avoids confusing domain version input with Settings activation metadata.
- Unprovable historical item activity is explicitly `null`, not the time of summary/checking. Existing known times remain unchanged through paraphrase. This is an additive nullable compatibility change requiring the API mirror and docs in D/E.
- Unknown extraction lineage in the presence of resolved obligations remains an unresolved private candidate (`TARGET_LINEAGE_REQUIRES_MAIN_REVIEW`); the normal Main domain tool can establish a genuinely new obligation with authenticated current input. Summary unresolved proposals retain their original candidate in CAS. No old source is deleted.
- First typechecks caught a tool-list insertion typo, new Mutation/sync mappings and readonly source arrays. Corrected without changing authorization or assertions; original logs retained privately.
- First new Store fixture lacked a Session (`MISSING_SESSION`), leaving its test owner open. The owned failed test process was stopped; fixture now creates the Session and awaits close. R2: 3/3 new state tests PASS.
- Existing issue3 commitment regressions plus state tests: 12/12 PASS.
- A/B focused first batch: 9 failures among 56, due to invented activity-time assumptions in synthetic summary sources and the tool schema parameter colliding with the Settings metadata test. Fixed by truthful unknown activity, using actual `source_id` times, and `target_revision`; original assertions retained. R2: 56/56 PASS.
- Normal Main entrance with summary disabled: fresh, v3 and v2 session variants PASS (3/3), including same-turn authoritative tool result, next-turn terminal visibility, frozen in-flight header and old snapshot protection.

## C/D integration and recovery

- Hermes C accepted at `a201bf6be28fcd52642bab87fdf02876717083ad`, integrated as `9a0fe75`; see conditions receipt. D synchronizes the public ConditionResult contract and new machine catalog with A/C. Integrated affected API/task/diagnostics/state-machine tests: 44/44 PASS.
- Owner-only memory and receipt routes return bounded state, source metadata, revisions and receipts without raw source bodies. Auth/read-only/privacy test PASS. Existing API memory timestamps admit truthful null legacy activity.
- Main checkpoints now persist the frozen memory snapshot in CAS. Recovery after a delta commit and before tool-result logging restores that snapshot while the tool result exposes current authority. Subprocess kill/restart tests pass both before first summary and after summary; receipts are not duplicated. First summarized fixture count assertion incorrectly ignored the preexisting summary item; fixed to compare before/after counts, preserving failure evidence.
- Current source validation requires CLAIMED input. Delayed Task feedback uses original feedback time and cannot overwrite a target with a newer semantic time. UI resolutions now produce atomic MASTER_UI receipts; Main receipts remain MAIN.
- Focused D final batch: 19/19 PASS. Additional failed-commit/no-residue and same-source/different-operation creation deduplication batch: 4/4 PASS. Earlier API test type errors and missing import were corrected; `npm run check` PASS. No online calls yet.

## E acceptance and owner fixes

E accepted from WorkBuddy `be083b6d2774aa0ba849d8377cfe9b1a48792aa5` (integrated `4018d5b`). Full offline traversal: 1386 PASS, 10 FAIL, 26 PG-dependent SKIP, retaining the interrupted first invocation and remaining-file chunks. No failed assertion was deleted.

Owner resolved the no-source Settings regression: `runSummary` must not JSON-parse the explicit no-new-source sentence. Projection fixtures now derive the new bounded canonical format while retaining fake-header/real-input identity assertions; policy assertion expects approved v4. Stale-recovery fixtures race actual source-coverage dependencies rather than unrelated Task timestamps, retaining their STALE/cooldown/restart assertions; an additional test verifies unrelated bookkeeping can commit. Tool-slice workload now reserves space for the expanded tool schema (28,000-character filler rather than 32,000); all original slice/truncation/offset/two-request assertions remain. Private diagnostic attempts confirmed the original first request exceeded capacity and an intermediate payload left insufficient room for even a minimal tool response. Trial core budget modifications were discarded.

Affected six-suite retest: 57 PASS, 1 FAIL, 1 PG SKIP before final tool-budget fixture calibration. Final tool-read suite: 3/3 PASS. New unrelated-bookkeeping race: 1/1 PASS. Typecheck PASS. Remaining PG and targeted coverage gaps go to F preparation. Master amended F: focused isolated real-model checks are required; benchmark infrastructure/scores and historical trajectory selection are not blocking gates. No live calls dispatched.

## F preparation acceptance and owner corrections

Hermes prepared six fixture files at `5b259a3` (integrated `8080785`), session `local-f931e41ce05b7d00ac981aa198fc183014e906ca50c9d2412cc354a3abd47983`, requested/observed `opencode-go` / `deepseek-v4.1-flash`. Preparation reached its turn cap; same-session finalization retained failures, committed and stopped its owned PG. The live harness was not delivered and was taken over by Codex.

- Same-source HOST progress now permits exactly one MAIN refinement when target, source set, source sequence and HOST progress receipt agree. All scope/outcome/revision checks remain; a later MAIN receipt cannot reuse the source as another update.
- Legacy embedded items are preserved in an immutable `legacy_items_ref` before the view becomes bounded. Per-item authority overrides the snapshot, with no eager thousands-record backfill. The initial backfill trial and failed projection-length assertion are retained privately; the final fixture checks full authority visibility plus bounded projection and one updated record.
- Existing over-limit commitment ledgers allow bounded updates/closure (at most 16 KiB growth); new growth remains rejected. Added 16 MiB admission and 512 KiB legacy closure checks, 5/5 PASS after correcting a fixture missing mandatory source refs.
- Task same-turn test observes COMPLETED at the dependent response before any intervening summary, while allowing ordinary post-turn maintenance. 5/5 Task semantic tests PASS.
- PG E1's fixed occupancy assertion passes unchanged once the offline fixture model preserves the existing synthetic topic ID as required by v4. 200-round owned-PG test: 1/1 PASS. First PG failure remains recorded. The helper change affects offline fixture output only.
- Codex implemented `test_case/online/test-issue124-live.ts` plus eight synthetic scenarios. It checks exact code/harness/scenario hashes, explicit test credentials and isolated DB/data, persists and fsyncs each actual HTTP reservation before send, enforces eight calls per scenario and 96 aggregate across freezes, refuses consumed run IDs, preserves uncertain sends, and stops further dispatch after a transport failure. `--describe` makes no model call. No benchmark dependency or grading calls.

Final pre-live targeted batch (all #124 fixtures plus request stability and summary/Settings): **61/61 PASS**, no skips. Typecheck and bilingual docs checks PASS. Capacity suite 5/5 PASS, Task semantics 5/5 PASS, original PG E1 1/1 PASS. First failures remain in the E/F receipts and private logs. R1 real-model freeze documented separately; no benchmark qualification claim.

## Independent implementation review R1 and owner disposition

Claude independently reviewed `c0920f1fedca4534294f59d8542222ef2f0553f8`: **CHANGES_REQUIRED**, four blocking findings, reproduced independently; see [full review](implementation-review-r1.md). Codex accepted all four and personally fixed the core paths:

1. Explicit constraint retractions now carry the existing target/constraint and an exact quote from the current source fragment or Settings changes. Summary validates this bounded protocol, checkpoints it across chunks, and merge removes only specified old constraints; unrelated omitted constraints survive. Concurrent target revisions still win. Growth beyond the per-item constraint allowance fails explicitly.
2. Unrelated terminal records no longer globally block new topics/promises. Only matching terminal quote/lineage is withheld. Deferred proposals are readable through bounded, read-only `memory_state view=proposals`; the header and tool describe this path. They remain historical evidence, not executable instructions or authority.
3. Task feedback retains its authenticated input event but conversation skips that duplicate Input rendering and preserves the existing readable feedback entry. The fixture checks both singular feedback and absence of the internal JSON payload.
4. Summary candidates receive covered source sequence for projection ordering, without inventing semantic activity. Tier and source order select the current topic; omitted background without constraints/obligations becomes MINIMAL but remains in authority. Admission limits defer new summary proposals in the committed candidate rather than failing maintenance. Settings builds its frozen context from the merged authority. Unchanged legacy authority is not eagerly backfilled into thousands of records.

New fixtures run against the original candidate reproduced **5 expected failures** (constraint replacement, new topic admission, current-topic projection, full-capacity maintenance, conversation duplicate). Four other Task tests passed there. The first baseline launch lacked its pinned submodule, was rejected before test execution, and remains separately recorded. First new fixture attempts used an invalid helper/property and missing source refs; those failures are retained, corrected without weakening behavior assertions. Final focused correction fixtures pass; affected summary/extraction/Settings/issue124 suites: **160/160 PASS**. Typecheck and docs check PASS. Follow-up verification covers the final Settings projection and legacy write minimization changes.

R1/R2 live evidence remains tied to its recorded versions. A further frozen, seeded real-summary test is prepared within the remaining five-call aggregate allowance, specifically asserting old constraint absence in authority plus corrected and unrelated constraint retention. This is narrower than normal-Main live selection and will be reported separately. No extra paid allowance, benchmark gate, merge, deployment or closure is assumed.

## Independent implementation review R2 and owner disposition

Claude reviewed `fad65ccd55801cbf486b45a249041085976f4cce`: **CHANGES_REQUIRED**; [full R2 receipt](implementation-review-r2.md). B3/B4 were accepted; two remaining/new edge cases were accepted and fixed by Codex:

- N1: Never throw a constraint-count error at merge time. Preserve unchanged constraints verbatim; new constraints on existing topics require validated `constraint_additions` with a source quote. Explicit replacements retain the existing retraction protocol. Unverified paraphrases and over-limit candidate sets are deferred and readable even for existing targets, rather than repeatedly accumulating or failing a saved candidate forever. Replay of the same completed candidate and repeated paraphrases stay bounded; unrelated effective constraints survive.
- N2: Input-accepted and message-event IDs are distinct namespaces. Late new identities now compare the batch's durable journal source cut against current terminal-update sequences, deferring ambiguous older candidates regardless of wording. Fresh later batches remain admissible. Tests pause real summary/extraction, commit Main terminal deltas, then release differently worded/new-ID candidates and assert no OPEN re-creation, using actual `main.message` and `input.accepted` events.

Three new regressions fail at `fad65cc` (N1, late differently-worded extraction, late new-ID summary) and pass after the fix. Correction/addition/bounds fixtures: 6/6 PASS. Affected issue124, issue2, issue3, extraction and Settings suites: 163/163 PASS. Typecheck/docs check PASS. No additional paid calls: aggregate remains 92/96; R3 live correction evidence is tied to its recorded version, and reviewer R2 did not require another live run. Original errors and all independent CHANGES_REQUIRED receipts remain preserved. Independent R3 review and PR CI are pending.

## First PR CI failure

Independent R3 passed conditionally and reviewer opened PR #179 at metadata HEAD `6bf6ed3`. Linux CI exposed a Settings provenance regression missed by the preceding local affected set (four runtime Settings/activity failures); macOS passed. Owner accepted the finding, preserved first logs, and filtered Settings source event IDs using actual same-session journal events bounded by the frozen source cut. See [first CI receipt](ci-first-failure.md). Assertions/schema remain unchanged; the two omitted runtime suites are now explicitly included. Narrow independent R4 review and a fresh exact-HEAD CI run are required.
