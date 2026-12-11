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
