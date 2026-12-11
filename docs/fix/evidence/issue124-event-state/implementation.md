# Issue #124 implementation record

Master approved implementation of the R4-reviewed plan after planning commit `e152b53`. Additional instruction: the independent reviewer creates the PR after completing review and handles CI; Codex then requests Master's final approval. Merge/deploy/closure remain unauthorized.

Packages A/B/D: Codex personally. C/F: fresh local Hermes sessions with opencode-go DeepSeek. E: fresh WorkBuddy CLI session, minimax-m4 / effort max / 1m context. Approved online first batch ceiling: 96 total calls, frozen and tracked by Codex before dispatch. Current status: A, B, C and D are implemented and integrated on this branch; E (documentation and test wiring) runs in a fresh WorkBuddy CLI session; F has not started. No online calls dispatched, no PR created; independent implementation review and Master's final decision are pending.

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
