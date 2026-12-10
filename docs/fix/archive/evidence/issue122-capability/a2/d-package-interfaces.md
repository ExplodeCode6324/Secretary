# A2: Proposed D1–D4 Change Areas, Non-Binding Interface Needs & File-Overlap Serialization

This document maps `EXT-01`–`EXT-14` to existing change areas in `ExplodeCode6324/secretary-benchmark` (verified `main` `ff194540a6b938ac9bb0506a5d9da9fb7eda5558`), summarizes the **non-binding shared interface needs** between D1–D4, identifies existing file overlaps requiring serialization, and lists concrete handoff notes for B2, C3, and D1–D4.

> **Design ownership boundary (Plan §2 & §5):** A2 does **not** freeze TypeScript schemas, exact schema version strings, field names, or new file layouts before B2/C3 complete. **D1 owns and finalizes the actual versioned contract, field layout, and module structure after C3**, while D2/D3/D4 choose their internal module/test layouts within their package boundaries.

**Product boundary:** Zero edits to `ExplodeCode6324/Secretary` `src/` or `sut/secretary`. All automation changes live in `secretary-benchmark`.

---

## 1. Proposed Change Areas by D Package (Anchored on Existing `ff194540` Files)

| Package | Extensions Owned | Existing Files Affected (`ff194540`) | Suggested Decomposition *(Non-Binding; Executor-Owned)* | Explicit Exclusions |
| --- | --- | --- | --- | --- |
| **D1 — Data-driven input & orchestration** | `EXT-01`, `EXT-02`, `EXT-03`, `EXT-04`, `EXT-07` | • `test_case/online/benchmark/measurement/runner.ts`<br>• `test_case/online/benchmark/measurement/store.ts`<br>• `test_case/online/benchmark/measurement/forwarder.ts` | Optional dedicated versioned config/contract module + D1 behavioral test file so D2/D3 consume stable types without editing `runner.ts` or `measurement.test.ts`. | No `pi` / `prok` / `secretary` runtime internals; no judge prompt/rubric logic; no budget/quota admission; keep `measurement-v1` artifacts readable. |
| **D2 — Three native targets, lifecycle & action evidence** | `EXT-02` *(target boundary hooks)*, `EXT-05`, `EXT-06`, `EXT-08`, `EXT-09` | • `test_case/online/benchmark/measurement/targets.ts`<br>• `test_case/online/benchmark/measurement/secretary-target.ts`<br>• Minimal opt-in flags if needed in `test_case/online/benchmark/pi/target.ts` *(unclamped capacity / optional workspace tools)* and `test_case/online/benchmark/prokbot/run_daemon.py` *(only if Track X snapshot or workspace effect snapshot requires a daemon command)* | Optional per-target adapters (`pi` / `prok`) and mechanism-witness helper modules + D2 target/lifecycle test file, keeping legacy `pi-runtime.test.ts` and `prokbot-runtime.test.ts` green. | No modifications to Secretary, ProkBot, or `pi` product logic/prompts; no `pi/broker.ts` reuse; no VM/sandbox platform rewrite; no LAN/security scope expansion; do not edit D3 grading/report files. |
| **D3 — Capability scoring & comparison reports** | `EXT-10`, `EXT-11`, `EXT-12` | • `test_case/online/benchmark/measurement/grading.ts`<br>• `test_case/online/benchmark/measurement/reader.py`<br>• Reporting logic currently inside `test_case/online/benchmark/measurement/cli.ts:8-30` *(recommended extraction to a standalone report module so D3 and D4 do not contend on `cli.ts`)* | Optional deterministic effect-grading module, standalone report module, versioned rubric/control files (only if C1/C2 adds rules beyond `operator/fact-grading-v2.txt`), and D3 grading/report test file. | No billing ledger; no default multi-judge voting; do not touch target adapters or `runner.ts`. |
| **D4 — Integration & operator entry** | `EXT-13`, `EXT-14` | • `test_case/online/benchmark/measurement/cli.ts`<br>• `test_case/online/benchmark/cli.ts` *(only if exit-code/subcommand wiring needs update)*<br>• `test_case/offline/benchmark/measurement.test.ts` *(preserve v1 regression + add end-to-end fixture check)*<br>• `docs/measurement.md` & `README.md` | Single configured operator entry command (name chosen by D4 per Plan §1) orchestrating `prepare → run → grade → report → cleanup` while retaining step commands. | No live model experiments; no product tuning; resolve integration conflicts without weakening D1–D3 invariants. |

---

## 2. Non-Binding Shared Interface Needs (To Be Finalized by D1 After C3)

Rather than pre-freezing schemas before B2/C3, the checklist below captures the **minimum semantic capabilities** that the shared interfaces between D1, D2, D3, and D4 must carry to close Section 3 gaps:

### 2.1 Configuration & Execution Matrix Needs (C3 → D1)
- **Explicit contract versioning** separating the extended config/execution/grade/report format from `measurement-v1`, while keeping `measurement-v1` bundles readable and runnable for the 3-question regression.
- **Data-driven dimensions:** arbitrary episode list, variable event/question counts per episode (no 6-event/3-question hardcode), track tag (`R` vs `X`), load tier (`short` / `medium` / `long` / control), configurable arm list (`secretary`, `prok`, `pi`), repeat count, and predeclared per-repeat arm order rotation.
- **Configurable routes:** explicit work-model and judge-model route configuration (provider, model ID, endpoint, effort, pinned reader identity) instead of hardcoded literals in `runner.ts:15`, `grading.ts:33`, and `reader.py:23,43-44,65-67`.
- **Configurable boundaries:** zero, one, or multiple boundary declarations per episode (position, kind such as quiesce / ordinary-maintenance wait / process restart / forced compaction, optional minimum ordinary-cycle target for M3/C16) replacing hardcoded `index === 3`, `sequence: 4`, and `epoch: 4`.
- **Event & source metadata:** event type/source channel (supporting only the concrete channels B2/C3 actually require, rather than flattening everything to user text), optional effective-time anchor (M4), capability IDs (from A1/C1), Track X read-only snapshot references with `asOf` cutoff and visibility start sequence, predeclared fault-injection hook (e.g., `write-after-fsync`), and optional literal markers for raw-context exit verification.
- **Strict target isolation:** target delivery receives only the current sanitized event and currently visible Track X snapshots — never reference answers, expected effects, future events, or capability tags. Outbound wire checks in `forwarder.ts` guard against oracle/future-event leakage without reintroducing budget/quota checks.

### 2.2 Target Adapter & Evidence Needs (D1 ↔ D2 → D3)
- **Target capability declaration:** each arm reports its native capacity (from actual runtime/catalogue without clamping) and per-feature support (`SUPPORTED` / `ABSENT_CAPABILITY` / `UNADAPTED`) across required source channels, Track X snapshot access, local file effects, fault injection, boundaries, and mechanism observers.
- **Event delivery & boundary hooks:** deliver a sanitized event, execute a declared boundary at any sequence, and return structured observations without forcing maintenance failure to abort answer capture or suppress answer grading.
- **Standardized action-effect evidence (M5 / M6):** per-effect records carrying sequence, action kind (e.g., file write/read, World change), target resource/scope, operation ID, observed outcome (`APPLIED` / `REJECTED` / `UNKNOWN` / `NOT_EXECUTED`), content hash where applicable, fault-injection flag, and **strictly separate booleans/evidence for model-side verification vs host-side verification** (Plan §3 M5).
- **Product-mapped mechanism observations (M1–M3 / C16):** structured per-arm records for ordinary maintenance cycles (explicitly distinct from forced compaction), raw-context exit visibility on actual wire requests, OS process replacement identity witnesses, and post-restart original-source reads — mapped natively per product without forcing Secretary's World/Consciousness onto ProkBot or `pi`.

### 2.3 Grading & Reporting Needs (D1 + D2 → D3 → D4)
- **Deterministic pre-judge effect grading:** verify observed action-effect records against expected/forbidden effects (counts, hashes, scopes, unknown-effect handling) before semantic text grading.
- **Flexible qualification & identity checks:** support variable-size withheld control suites (removing `controls.items.length !== 16` at `grading.ts:46`), retain immutable per-grade sealing, target-disabled regrading (`BENCHMARK_DISABLE_TARGET=1`), offline report rebuild (`BENCHMARK_DISABLE_JUDGE=1`), original-vs-regrade agreement, and identity-drift rejection against the configured judge route.
- **Full Section 3 disposition taxonomy:** explicitly distinguish `PASS` / `PARTIAL` / `FAIL` / deterministic effect error from `ABSENT_CAPABILITY`, `UNADAPTED`, `OBSERVATION_MISSING`, `PREREQUISITE_UNMET`, `NOT_EXECUTED`, `MISSING`, `AMBIGUOUS`, `INFRA_FAILURE`, `JUDGE_FAILED`, and `UNGRADED`.
- **Non-cancellation & transparent denominators:** missing or failed internal mechanism evidence never cancels grading of captured answers; reports present separate `{ numerator, denominator, rate }` for execution coverage, grading coverage, question quality, action-effect compliance, and mechanism evidence, partitioned by arm, capability ID, track (`R`/`X`), load tier, and repeat — never pooling unequal question sets into a single ranking.

---

## 3. Existing File Overlap & Serialization Matrix

To enable **D2 and D3 to run in parallel after D1** (Plan §4) without merge conflicts on existing `ff194540` files:

| Shared Existing File (`ff194540`) | Touched By | Overlap Risk | Serialization & Ownership Rule |
| --- | --- | --- | --- |
| `test_case/online/benchmark/measurement/runner.ts` & `store.ts` & `forwarder.ts` | D1 (author), D2/D3/D4 (consumers) | **High** if edited concurrently | **D1 solely owns edits** to `runner.ts`, `store.ts`, `forwarder.ts`, and any new shared contract module, and delivers sample execution/evidence JSON fixtures before D2/D3 start. Any later contract amendment returns serially to D1. |
| `test_case/online/benchmark/measurement/targets.ts` & `secretary-target.ts` | D1 (caller interface), D2 (implementations) | **High** | **D1 injects target factories into `runner.ts` via the shared adapter interface.** **D2 solely owns** `targets.ts`, `secretary-target.ts`, and any `pi` / `prok` target adapters or opt-in runtime flags. |
| `test_case/online/benchmark/measurement/cli.ts` | D3 (`report()` currently lives at lines 8–30), D4 (CLI commands & single-entry runner) | **High** | **D3 writes reporting in its own module** (leaving `cli.ts` untouched during parallel D2/D3 work). **D4 solely owns `cli.ts`** to wire D1 runner, D2 target registry, D3 grading/reporting, and the new end-to-end operator command. |
| `test_case/offline/benchmark/measurement.test.ts` | D1, D2, D3, D4 | **Medium** | **Keep `measurement.test.ts` frozen during D1–D3** as the `measurement-v1` regression guard. D1, D2, and D3 each add separate focused test files; **D4** adds integrated end-to-end tests once D1–D3 merge. |
| `docs/measurement.md` & `README.md` | D4 only | **Low** | D1–D3 deliver brief interface notes with their packages; **D4 solely updates operator docs** after integration. |

**Execution order:** `C3 + A2 → D1 (shared contract, runner/store/forwarder + sample JSON fixtures) → [D2 (3 targets, lifecycle, effects) ∥ D3 (effect verifier, grading, capability reports)] → D4 (cli.ts integration, single-entry command, docs, integrated CI)`.

---

## 4. Next-Package Consumption Contracts

### 4.1 For B2 (Executable Data Trajectories)
1. **Use explicit source-route labels instead of flattening everything into user text:** Secretary natively supports `master`, `quote`, `task`, `imported_note`, `resource_present`, `answer`, and `semantic_retraction` (Core `api/routes.ts` & `baseline-evidence.ts:5-57`); `scope_import` is `HARNESS_EXCLUDED` (#120), while `text_attachment` and `handled_text_withdrawal` are product `UNSUPPORTED`. ProkBot and `pi` currently only have user-message delivery in the harness — **do NOT drop M5/M6 capabilities to fit today's harness**; specify the true needed source routes so D2 adapts or honestly reports `ABSENT_CAPABILITY` / `UNADAPTED`.
2. **Track R vs Track X:** Attach read-only external snapshots strictly to Track X episodes (with `asOf` timestamp and visibility start point); never expose external answer tables in Track R.
3. **Do NOT alter real short replies to fit today's `validateTimeline` guard:** Current `operator/questions.ts:58-67` (inside `validateTimeline` lines `46-118`) rejects texts `<6` alphanumeric/Unicode characters or substrings of earlier events. That is a **harness guard limitation**, not a data rule — B2 should preserve natural short replies (such as M6 `短回复指代`) and repeated confirmations verbatim; **D1 (`EXT-07`) is responsible** for making the future-event wire guard handle real B2 material without false rejections.
4. **C16 / M1 literal markers:** Where episodes test raw-context exit, identify the concrete source tokens/phrases so D2's wire-visibility check can be parameterized from episode data rather than hardcoded legacy strings.

### 4.2 For C3 (Fixed Experimental Manifest)
1. **No fixed 3-question or 6-event cap:** Propose exact event counts, question counts, load tiers (`short`/`medium`/`long`), and boundary positions directly from B2/C1/C2 materials; D1 will make denominators and boundaries config-driven.
2. **Native differences to declare explicitly in C3:**
   - **Secretary:** PostgreSQL 18 + local sandbox; native `main` + `task` roles; ordinary maintenance via non-compaction `MemoryExtractionJob`; real OS process reopen on same DB/store.
   - **ProkBot:** Dedicated mount-free Lima VM + arm64 Host + amd64 executor box; native background synthesis observed by `native-memory-observer.mjs`; admin `/summarize` is **forced compaction** (separate from ordinary maintenance); real container stop/start Host restart (`distinctHostStartTime`, `sameBotId`, `sameDeviceId`).
   - **`pi` + `pi-hermes-memory`:** Local sandbox + pinned Node runtime (`0.87.0` / `0.11.0`); native background review/consolidation writes curated markdown + SQLite `sessions.db`; real OS process fresh-session reopen (`messageCountAtStart === 0`). Currently launches with `--no-builtin-tools` — C3 must decide whether D2 enables controlled local file read/write tools for Track X / M5 or records `ABSENT_CAPABILITY` / `UNADAPTED` on `pi`.
3. **Judge & control suite sizing:** Do not assume a 16-item ceiling; C3 fixes the exact withheld control suite digest and judge route (`model`, `endpoint`, `effort`, pinned Hermes revision), and D3 checks returned identity against C3's config rather than hardcoded literals.
4. **Arm-order rotation & single-model group:** Predeclare per-repeat arm rotation across `[secretary, prok, pi]`, and keep Master's C3 confirmation gate on the proposed single shared work model vs the original 3-model matrix.

### 4.3 For D1–D4 (Implementation)
1. **Branching:** Branch from verified benchmark `main` (`ff194540` or newer approved `main`), never from a checkout with unstaged doc edits.
2. **D1 finalizes contract after C3:** D1 translates C3's concrete event/source/effect/boundary needs into the minimal versioned contract, without adding speculative fields or a generic agent platform.
3. **D1 resolves current input-guard limitation (`EXT-07`):** Replace or relax the `<6`-char and substring rejection in `operator/questions.ts:58-67` when validating real timelines (e.g., short M6 replies), while keeping strict future-event and oracle-canary leakage protection on outbound wires in `measurement/forwarder.ts`.
4. **Zero budget re-entry:** Enforce the quarantine list in [capability-gap-matrix.md §4](capability-gap-matrix.md#4-legacy-budget-quota--admission-quarantine-do-not-re-enter) via review and a static offline test confirming `measurement/` imports none of the quarantined budget modules.
5. **Preserve `measurement-v1`:** Keep existing `measurement.test.ts` and the 6-event / 3-question quick regression passing alongside the extended path.
