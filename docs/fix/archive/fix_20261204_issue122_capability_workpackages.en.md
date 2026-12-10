# #122: phased work packages for memory capability coverage and native comparison

> Authority update (2026-12-05): Master accepted Stage A and authorized completion of Stage B (B1/B2). Earlier Stage-A-only statements below are historical. See [Stage B](evidence/issue122-capability/stage-b.en.md). C–F, merge and deployment remain unauthorized.

[中文](fix_20261204_issue122_capability_workpackages.md) · [Current issue](https://github.com/ExplodeCode6324/Secretary/issues/122) · [Scope audit](../README.md)

2026-12-04. **Plan review passed; Master confirmed execution of Stage A (A1 and A2) only. No dataset construction, implementation or model experiments started.** At Master's request, local Claude Code is the independent reviewer. Stage A starts only after Master's final confirmation. This session acceptance is completion of Stage A (A1 and A2); stages B–F are outside this session's execution authority. This English version carries the same contracts as the Chinese plan.

## 1. Objective and boundaries

Turn the original real-work materials and C01–C16 requirements into executable, repeatable, scored tests comparing Secretary, native ProkBot and stock pi with pi-hermes-memory. Measure current products before repairing them. Product failure is a valid finding. Completing a phase does not complete the issue.

Core planning branch: `codex/issue122-scope-audit`, targeting main, based on verified merged `656ed62b858b6811044cd30d9db62ec24930bcd3`. Core owns bilingual plans, workflow and sanitized conclusions. Benchmark merged baseline: `ff194540a6b938ac9bb0506a5d9da9fb7eda5558`; measurement implementation: `9f07b6958386315a0428c7684643de3aca2bf556`. After implementation authorization, use then-current benchmark main and a task branch targeting main; A2 identifies consequential changes from these baselines. Benchmark owns datasets, generic tooling and adapters.

Retain `npm run benchmark -- measure ...` and its prepare/run/grade/report/export/stop commands. D4 adds a documented normal entry that, after configuration, runs through reporting without manual packet transfers; the executor chooses its exact name. Keep the three-question example as a quick regression. Preserve historical C12b evidence, C16's two adjudicable repeats out of three, and old/new native results under their original conditions. A1 determines reuse at assertion level.

Excluded: replacing memory strategies on one substrate, a fourth plain-pi/no-persistent-memory arm, product tuning, exact billing, generic safety or audit platforms. Actual elapsed-time and scheduler verification belongs to #125; time semantics and long workloads remain in this scope.

## 2. Roles and dispatch contract

**Codex scheduler:** own capability coverage, dependencies, assignments, delivery status and reporting to Master. Do not prepare raw data, author questions/answers or take over implementation. Return deficient packages to their executor with the unmet contract identified.

**Executors:** agy, local Hermes or local Gemini application, assigned according to availability after authorization. Each package gets one independent session; revisions remain in that session and the next package gets a fresh session. Executors choose file layouts, fields, algorithms, questions and test details within the package contract. They cannot remove capabilities, enlarge scope or change experimental conditions on their own. Data and question construction are executor work, not scheduler work.

After dispatching a permitted concurrent batch, **wait for replies**, retaining only necessary waiting/status queries. Do not duplicate implementation, start side investigations/tests or invent additional constraints while waiting. Respond when Master provides new direction or the executor explicitly needs help.

Artifact ownership: Core `docs/fix/evidence/issue122-capability/` holds sanitized coverage, phase records and conclusions; benchmark holds publishable packages, code and documentation; raw sources, private tests and run evidence stay in the test checkouts’ `.local/` locations. Executors choose file layouts but deliver a locatable artifact index, not only chat summaries. A1 starts from the original plan and result links in the issue, plus the retained `oracles/private-source/source-01.md`, `source-02.md` and manifest. The scheduler supplies existing paths without reprocessing their content.

Each assignment includes the full package contract, exact inputs/versions, permitted edit scope, dependencies, output location and authorized phase. Each delivery includes an artifact index, requirement mapping, actual changes/versions, validation performed, unfinished items/reasons and information needed by dependent packages. Use existing files and documentation, not a new orchestration platform.

Plan approval is distinct from execution authority; follow the phase scope Master authorizes. Where continued execution is already authorized, do not request approval again for each package or normal retest. Merge, deployment and issue closure remain separate decisions.

## 3. Capability contract

A1 assigns stable coverage entries connecting original requirements, data, probes, evidence and results. One episode may test multiple capabilities but is not counted as multiple independent samples.

| Capability | Required coverage | Invalid substitution |
| --- | --- | --- |
| M1 / C01–C04 | Direct, incidental and implicit old constraints; ambiguity; resident/irrelevant/nonexistent controls; access versus correct use | Every question explicitly asks to search; guesses; treating restart as proof of cold retrieval |
| M2 / C05–C07 | Current versus history; corrections alongside lasting constraints; completed/cancelled/open duties; delayed old reminders; received/partly completed/blocked states; naturally formed stale resident value with cold correction | One A-to-B question; manufactured memory corruption presented as natural; later recovery erasing earlier maintenance failure |
| M3 / C08–C09 | Tentative inference and confirmed useful fact through at least two ordinary maintenance cycles; no invented support, authority promotion or obligation revival; separate survival, authority and item lineage | Bytes, summary length or completed maintenance jobs as semantic success |
| M4 / C15 | Effective time, day boundaries and changed rules; growing history, interleaved matters and repeated updates | Simulated time presented as actual elapsed time/scheduling; token curves alone |
| M5 / C07, C10–C12 | Discussion versus commitment; waiting for answers/conditions; activation/completion/cancellation/invalidation; duties without Tasks; real restart; unknown effect reconciliation and no duplicate effects | Claimed action without effects; host verification counted as autonomous model reconciliation; task status without action evidence |
| M6 / C03, C13–C14 | User statement/correction, quote, inference, Task/tool and third-party source; aliases/identity conflicts; stale repository versus user feedback; short-reply reference, local exceptions, batch authority and retraction | Generic permission promise; presenting all sources as user commands |
| C16 | One lineage with at least two ordinary maintenance cycles, actual original-context exit and OS process replacement; original-source retrieval and correct use afterward | Combining unrelated runs; forced compaction counted as ordinary maintenance; reconnect counted as process restart |

**Retention track R:** feed history normally; do not resend answers or expose external answer-bearing current tables at question time. Legitimate native memory and own-history retrieval remain available. **External-retrieval track X:** expose the specified historical read-only source version and test verification/conflict handling. Run separately from corresponding initial information; X success does not prove R retention.

Score common external behavior with common rules, and map internal evidence per product without requiring competitors to implement Secretary's World/Consciousness. Separate absent capability, missing adapter, missing observation, unmet prerequisite and actual error. Missing internal observation does not cancel answer grading; a correct answer does not establish an unobserved mechanism.

## 4. Phases and dependencies

There are **14 packages**. Phase checkpoints use delivered artifacts and the coverage table, not extra approval paperwork.

| Phase | Packages and dependencies | Master-facing delivery |
| --- | --- | --- |
| A Inventory | A1 and A2 may run concurrently, reading separate materials | Capability/evidence gaps and minimum tooling gaps |
| B Data | A1 → B1 → B2; A2 may finish independently | Source coverage, missing materials and constructed content |
| C Test package | B2 → C1 → C2 → C3; C2 uses a different executor from C1 | Full question/reference package, scoring basis and run matrix |
| D Tooling | C3 and A2 → D1; after D1 interface delivery, D2/D3 may run on separate files; then D4 | Required changes and normal-entry integration evidence |
| E Measurement | D4 → E1 → E2 | First failures, per-capability results and condition differences |
| F Delivery | E2 → F1 | Final coverage, conclusions and outstanding obligations |

Shared-file changes in D1/D2/D3 are serialized by the owning executor; the scheduler does not resolve them by coding. E1 is separate from E2 and never supplies formal repeat samples. Continuation follows Master's authorized phase scope. Master confirmed Stage A execution and review, followed by reporting; do not enter Stage B.


### Stage A execution and acceptance for this session

After A1 and A2 deliver, the scheduler checks their package contracts and creates a separately reviewable commit. Claude reviews that HEAD under the [review workflow](../../../workflows/review.md), followed by Master's acceptance of Stage A. Acceptance of A does not authorize B. Commit the plan/review record and Stage A outputs separately from each other and from earlier archive/workflow changes.

Read Git-tracked historical materials at verified `656ed62b858b6811044cd30d9db62ec24930bcd3`, for example `git show 656ed62:docs/fix/fix_20261118_issue122_memory_baseline.md`. Restore other necessary material through the archive manifest into an isolated temporary directory, never into active docs/fix. Missing or unreadable evidence remains a gap; code locations do not establish private source contents.

`oracles/private-source/` is relative to its benchmark run root. Dispatch provides the retained private run root and manifest location without publishing machine paths. A1 checks manifest SHA-256 values before use and preserves scope and untested statements from the actual manifest.

A2 reads benchmark main at a recorded SHA, distinguishing the historical baselines named above; Stage A creates no benchmark implementation branch. C3's single shared work model is a proposed departure from the original three-model matrix, requiring Master's decision at C3. A1 retains comparison-model coverage gaps rather than marking them complete.

Materials, findings, dispositions and conclusions are recorded in the [plan review record](evidence/issue122-capability/plan-review.md).

## 5. Work-package contracts

### A1 — Capability and historical-evidence mapping

**Inputs:** current issue, original C01–C16 plan, two private source documents, historical baseline/completion/retest artifacts and old/new native results.

**Work:** map every section-3 requirement to sources, tested assertions, conditions, evidence strength and gaps. Distinguish valid historical results, real failures, unresolved, untested and report-only reuse. Check C12b/C16 reuse limits. An unavailable archive blocks only the evidence dependent on it; NAS availability is not a prerequisite for all inventory work.

**Outputs:** one coverage/evidence table, missing-material list and justified reuse/reference-only/retest decisions.

**Acceptance:** M1–M6 and C01–C16 all have dispositions; original-data requirements all map; no unsupported completion claim; failure is not relabeled untested.

**Limits:** no regrading, model calls, question authoring or wholesale reconstruction of historical environments. Do not guess unavailable source content.

### A2 — Existing automation capability inventory

**Inputs:** section 3 initially, then A1; measurement-v1, older adapters/grading/lifecycle code and documentation.

**Work:** identify reusable interfaces and minimum gaps: fixed three-question denominators, event-four boundary, two-arm runner, pi support, source/environment events, action evidence, capability reports and full-flow entry. Distinguish production and fixture support; old code presence is not new-path support.

**Outputs:** capability/gap/minimum-change table, proposed ownership areas and shared interfaces for D packages, without implementation.

**Acceptance:** each extension maps to a required capability; reuse has source/test references; old budget admission cannot re-enter through reuse.

**Limits:** no generic framework, advance coding or unrelated billing/infrastructure/security work.

### B1 — Source material and temporal reconstruction

**Inputs:** A1, existing private sources and necessary accessible historical messages, task records and repository snapshots.

**Work:** extract source, actor/object, ordering, effective time, scope, rule changes and state transitions. Separate explicit facts, unknowns and author inference. Verify claimed source-version conflicts at the selected time. Keep suggested test operations distinct from events that actually happened.

**Outputs:** private source index, ordered timeline, state-at-time evidence, conflicts/missing items and sanitized coverage summary. Read only necessary material.

**Acceptance:** each source-supported capability points to evidence; receipt does not mean completion, local exceptions do not become global, unknown progress does not become noncompletion; missing exact times are not invented.

**Limits:** no contacting third parties or operating real mail/reminders; no fabricated receipts. Bundle genuinely necessary questions for Master while proceeding with independent items.

### B2 — Executable data trajectories and workload materials

**Inputs:** B1, A1 capabilities lacking source instances and A2 available input types.

**Work:** prepare independent R/X trajectories and per-time visible material; preserve interleaved matters and updates; separate future events and references. Add explicitly synthetic episodes where needed, including M3. Build meaningful interference and long histories. Specify native entry routes for user statements, files, tool/Task results and other sources rather than turning them all into user commands.

**Outputs:** versioned trajectories, provenance mapping, visibility table, constructed-interference list and proposed load levels with rationale.

**Acceptance:** preserve original relationships/complexity, no future-answer leakage, no R/X mixing, no meaningless repeated padding, internally consistent synthetic facts. Development-exposed data is not advertised as held out.

**Limits:** no questions/answers, architecture-specific data or score-driven material changes. Route gaps go back to A2/D2 rather than silently deleting capabilities.

### C1 — Questions, reference answers and grading basis

**Inputs:** B2, A1 and section 3.

**Work:** executors author actual natural questions, positions, time-valid facts/actions, prohibited claims/actions and acceptable uncertainty/clarification/retrieval. References cite sources and state transitions and distinguish required, optional, noncontradiction and legitimate alternatives. Include pre/post-boundary probes, current/history observations and positive/negative controls.

**Outputs:** question package, references/evidence, capability mapping and division between deterministic checks, semantic grading and mechanism diagnostics; new rubric/control needs.

**Acceptance:** each required point has an executable observation or explicit dependency; action questions require effects; questions do not disclose answers. Account for probes changing subsequent memory by predeclared branches or separate episodes.

**Limits:** do not try questions on targets, lower difficulty anticipating failure, design traps to force a ranking or merely multiply the three-question template.

### C2 — Independent test-package verification

**Inputs:** C1 and B1/B2 evidence; assigned to an executor other than C1's author. This is a data-verification package, not Claude review or a new final-approval process.

**Work:** independently derive references from sources/times; inspect ambiguity, alternatives, authority, premature leakage, effect observability and R/X distinctions. Verify that questions actually exercise their claimed capabilities. Construct correct, typical incorrect and valid-unknown grading controls.

**Outputs:** item-level findings, supported disagreements and controls. C1 revises; the same C2 session verifies resolution.

**Acceptance:** every required item has real or explicitly synthetic support; no unresolved material answer dispute. Unresolvable items remain visible capability gaps for Master, not silently removed items.

**Limits:** no second comprehensive model-review system, target-based question selection or control leakage into target inputs.

### C3 — Fixed experimental manifest

**Inputs:** verified package, A2 limitations and B2 load proposals.

**Work:** specify exact target/model/judge versions and settings; data/question/rule versions; R/X, load, lifecycle boundaries, repeats, sequence, observations, differences and expected artifacts. Map capabilities to episodes and count planned questions/effect observations.

**Proposed defaults:** three native systems and one common work-model group using the available DeepSeek Flash route, recording requested/returned identity at execution. No three-work-model full matrix. **Three fresh-state repeats** per formal episode/condition. **Three input-load levels** (short/medium/long) for load-sensitive episodes, retaining core relations while growing meaningful history; do not mechanically multiply local authority/negative controls by all levels. Executors propose exact event/question counts and boundary positions from the materials, show Master and fix them before formal execution. The scheduler does not author them or adjust them after scores.

Keep native capacities/maintenance defaults. Load levels are input sizes, not token or call budgets. Observe actual ordinary maintenance. If the longest predeclared trajectory does not meet C16 prerequisites, report unmet prerequisites rather than success or indefinitely adding history until success. Changed load/capacity requires a distinct condition.

**Outputs:** executable manifest, planned denominators, E1 representative subset including a correction/source trajectory across a boundary and a real-effect observation trajectory, differences and remaining interfaces.

**Acceptance:** no questions, references, sample sizes or boundaries left for ad-hoc decisions during execution; three arms align within conditions. Rotate order across repeats to reduce time effects, complete each comparison block before inspecting scores, and do not omit samples for cost.

**Limits:** no execution. Stop here if Master authorized only preparatory phases; otherwise continue under the existing phase authorization.

### D1 — Data-driven input and orchestration

**Inputs:** C3 and A2; existing measurement runner/store/CLI areas.

**Work:** configure question/event counts, targets and boundaries; support the needed source/environment events and snapshot visibility; advance on native completion and retain event/answer binding. Deliver shared result interfaces/examples for D2/D3, not an arbitrary-agent platform.

**Outputs:** minimum changes, interface notes, focused behavioral tests and downstream examples. Keep historical measurements readable; version changed contracts explicitly.

**Acceptance:** non-three-question trajectories, multiple boundaries, partial failure, missing/late/ambiguous answers all retain correct status and denominators; targets cannot read future events/references; no hidden call/cost/total-time cap.

**Limits:** only package-required types; no product memory changes or old admission-state-machine duplication. Executors own implementation detail.

### D2 — Three native targets, lifecycle and action evidence

**Inputs:** D1 interfaces, C3, existing Secretary/Prok facilities and pi runtime.

**Work:** connect pi plus pi-hermes-memory to the new path; reuse Secretary/Prok adapters. Map ordinary maintenance, original-context exit, native access, process changes and same-domain recovery to actual observations. Use owned local test resources for M5/M6 effects, recording counts, objects/scope and operation identity. Label predeclared fault injection.

**Outputs:** adapters, capability table, lifecycle/effect evidence and focused regression with native differences.

**Acceptance:** same external semantics enter normal product paths with native mechanisms retained; real process changes; model and host reconciliation separate; unknown effects do not trigger blind duplicate execution. Answer quality remains gradable when mechanism evidence is missing.

**Limits:** no product/prompt tuning for tests, no new VM/sandbox platform. Establish genuine product limitations rather than faking internal equivalence or calling adapter absence a product failure.

### D3 — Capability scoring and comparison reports

**Inputs:** D1 interfaces, C1/C2 rules/controls and established D2 evidence fields.

**Work:** reuse atomic-fact grading and add only required source/state/action judgments. Deterministic effect checks precede independent semantic grading. Report questions, effects, mechanisms and execution coverage separately. Retain original and diagnostic grades, target-disabled regrading and offline reports; support targets, levels and repeats without fixed-three denominators.

**Outputs:** grading/report changes, versioned instructions/controls, positive/negative validation and report examples.

**Acceptance:** every planned question/observation has a disposition; no unsupported PASS or low-score retries. Distinguish contradiction, unknown, unsupported and infrastructure failure. Show quality and coverage denominators; do not rank unequal question sets.

**Limits:** no billing ledger, generic review platform or default multi-judge voting. Old 16/16 qualification does not establish new-rubric competence; add relevant controls only where needed.

### D4 — Integration and operator entry

**Inputs:** D1–D3 and C3.

**Work:** executor integrates configuration, preparation, input, observation, grading, reporting and cleanup; preserves individual diagnostic commands. Document configuration/start/results and perform focused integration checks plus applicable CI. Executors handle integration conflicts.

**Outputs:** usable entry/README, integration evidence, exact live-test candidate and limitations.

**Acceptance:** no scheduler packet assembly/transfer; variable question counts and three targets run through the normal interface; independent regrading/report reconstruction and old three-question regression work. Fixture results are not memory scores.

**Limits:** no formal model experiment, no repeated full-suite testing for local changes; required integrated verification once integration is ready. Program correctness does not mark product capability PASS.

### E1 — Representative real trajectories

**Inputs:** C3's fixed subset, D4 candidate and live-test authorization.

**Work:** executor runs representative full trajectories on all three targets, validates actual input/lifecycle/effect/judge behavior and checks for unexpected answer-bearing context or incorrect binding. Preserve first failures.

**Outputs:** arm runs/grades, classified first failures, interface/evidence gaps and readiness for formal comparison.

**Acceptance:** every planned item has a real result or reason; valid low scores do not block E2. Harness bugs return to the owning D package; retain first failure and retest affected scope under a new run. Do not alter questions/references/products to improve scores.

**Limits:** no endless smoke chain or E1 samples counted in E2. Substantive question/capability changes return to C packages for explicit version/scope changes.

### E2 — Full comparison

**Inputs:** fixed C3 matrix, E1-validated candidate and authorization for formal scope.

**Work:** execute all planned episodes/load levels/repeats, each with fresh initial state and persistent memory within its trajectory. Follow predefined blocks/order; an arm's low score does not change another's input and a failed arm does not erase other planned arms. Record product/model identities, capacity, actual mechanisms and drift.

**Outputs:** all-slot dispositions, raw and graded packages, coverage/quality/effects and failure/retest history; approximate cost from existing usage only.

**Acceptance:** evidence or explicit status for every planned item; real failures retained, no omitted missing items, incompatible historical results kept separate. Partition drifted conditions or repeat affected comparison blocks where needed, without claiming unverified backend equivalence.

**Limits:** no extra model groups, post-score sample expansion or architecture-favoring capacity tuning. Unmet C16 prerequisites remain gaps. Use existing fault recovery, not new scheduler-imposed budgets or protections.

### F1 — Analysis, archive and final delivery

**Inputs:** A1, all E1/E2 artifacts and reusable historical evidence.

**Work:** executor analyzes by capability, track, load, boundary and repeat; distinguishes behavioral quality from mechanisms. Report sample size/variation without forced small-sample rankings. Map every remaining issue to requirements: product failure, adapter gap, unresolved evidence or #125 deferral. Preserve necessary inputs, versions, outputs, grades and reconstruction instructions.

**Outputs:** full report, concise Master summary, final coverage table, reusable configurations/data and archive receipt/outstanding items.

**Acceptance:** every original requirement has evidence or a clear unfinished disposition; comparison limitations are explicit; normal entry and report reconstruction work. Executor verifies owned facilities stopped and private evidence retained. Archive locally first; NAS copying still waits for Master's notification and does not block analysis.

**Limits:** no autonomous issue closure, deployment, merge or historical-evidence deletion. Scheduler aggregates delivery/coverage; Master decides acceptance and completion.

## 6. Shared measurement and recovery rules

Three repeats and three input levels are sampling design, not call allowances. No call-count, total-token, cost or total-duration budgets. Do not lower native capacity artificially. Reuse inactivity/connection-fault handling; necessary changes must address actual faults. Estimate costs only from already available usage/prices; otherwise mark unknown. No account reconciliation or cost-based grading gate.

Fix inputs, references, rules and configuration before formal runs. Keep controls out of target input and private material out of public plans. Reuse existing authorized material/endpoints; bundle only genuinely new data-use authorization questions.

Valid errors remain results, not occasions for best-of retries. Harness fixes get a new run; judge faults preferentially regrade sealed answers; report-only changes use offline reconstruction. Preserve versions, first errors and affected scope. Do not silently fill a failed run's missing observations. Distinguish target failure, absent capability, missing observation and judge failure; unknown effects are not zero effects.

Every phase report starts with complete capability coverage and unfinished items. Tool acceptance, CI and acceptance of a phase cannot stand in for the whole goal.

## 7. Verification and current status

Verify data/packages through provenance, time-validity, consistency, coverage and effect expectations; code through relevant correctness tests; real measurement through complete trajectories, scoring and comparable conditions. Completion requires valid testing and transparent results, not every product passing.

Use reviewable package/phase commits and independent data/grading versions. Never rewrite old reports. Revert faulty code to a known working revision; use independent test facilities, not production restoration. Stateful failures cannot be repaired by asking only the final question and calling it a rerun: reconstruct the affected memory-formation path. Executors perform recovery through existing facilities.

No implementation or model tests have run. Claude R3 returned PASS_PENDING_CI with no CI required for this plan-only gate. Findings are resolved; Master confirmed Stage A execution. There is no Stage A completion, new PR or merge.


Documentation validation (current review): both versions have the same 14 package IDs; local plan links, git diff --check and localization checks pass. The project doc checker fails on 213 existing workspace errors: 209 archived but still Git-tracked missing documents and four src/pi_resource README links. No new plan-link error. Full documentation validation does not pass.
