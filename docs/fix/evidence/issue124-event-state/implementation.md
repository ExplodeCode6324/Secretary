# Issue #124 implementation record

Master approved implementation of the R4-reviewed plan after planning commit `e152b53`. Additional instruction: the independent reviewer creates the PR after completing review and handles CI; Codex then requests Master's final approval. Merge/deploy/closure remain unauthorized.

Packages A/B/D: Codex personally. C/F: fresh local Hermes sessions with opencode-go DeepSeek. E: fresh WorkBuddy CLI session, minimax-m4 / effort max / 1m context. Approved online first batch ceiling: 96 total calls, frozen and tracked by Codex before dispatch. Current status: A in progress; no online calls dispatched.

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
