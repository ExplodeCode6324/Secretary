# Issue #147 independent plan review

Baseline `6b26b4c9a97e101fd5085357649ac771eba8a128`; branch `codex/issue147-maintenance-cycle`; target main. [English plan](../../fix_20261211_issue147_maintenance_cycle.en.md) · [中文计划](../../fix_20261211_issue147_maintenance_cycle.md) · [Planning/cleanup evidence](planning-evidence.md).

Reviewer: local Claude Code, separate read-only CLI sessions (`--permission-mode plan`, Read/Grep/Glob only), no implementation or scheduler role.

## R1 — CHANGES_REQUIRED

[Original verdict](plan-review-r1.txt). Three blocking decisions: Settings rebuild can remove non-input history before completion proof; old v1 projection receipts would resurrect exited inputs if reinterpreted under new proof rules; a global contiguous-coverage gate would let one terminal/ambiguous hole block later crop forever. Five smaller clarifications: timing of earlier merges, source of mixed-job characterization, local branch deletion reporting, no new dependencies, and feasible frozen live budget.

All accepted and addressed in both plans' normative R1 dispositions. For Settings, chose retaining unqualified raw context while configuration/restrictions apply immediately, rather than the reviewer's suggested Settings-exit exemption. This behavioral choice is explicit for Master approval. Added versioned historical receipt carry-forward, per-source mandatory anchors, honest pinned-content capacity blocking, current-authority finalization, no dependency additions and an explicit 65,536-token controlled role window with 24/96-call accounting. Retained frozen-source retry, stale-job dependency linking and finalizer scheduling risks as mandatory implementation tests.

## R2 — CHANGES_REQUIRED

[Original verdict](plan-review-r2.txt). R1 blockers and C1–C5 independently confirmed resolved. Remaining blocker: deterministic packing/legacy errors and ambiguous candidate lineage lacked an actual bounded disposition/recovery entry. Accepted the actionable-recovery finding; did not adopt suggested incomplete-cycle raw-exit exceptions because the issue requires complete processing/merge before corresponding eligibility. Both plans add source-validated proposal disposition via Main and authenticated owner control while Main is blocked, bounded replan/identity repair, 20-batch offline accumulation tests, precise retained Context fields, post-APPLIED capacity handling and an explicit summary-coverage gate.

## R3 — CHANGES_REQUIRED

[Original verdict](plan-review-r3.txt). R2 alternative and all earlier clarifications accepted. Remaining blocker: owner control while Main is capacity blocked cannot adopt a valid new/changed candidate. Accepted: both plans add `adopt_into_authority`, a scoped host-verified Master decision event, unchanged #124 admission/terminal/constraint guards, lawful capacity release before retry, exactly-once Operation reconciliation and tests for the three candidate origins while Main is blocked. Replan for source-capacity and segment-limit errors is now unconditional acceptance scope.

## R4 — CHANGES_REQUIRED

[Original verdict](plan-review-r4.txt). Owner fresh-evidence and exactly-once design confirmed; reviewer corrected its own earlier premise that resolving terminal obligations frees capacity and that constraint updates already exist. Accepted both corrections: selected explicit hard-limit blocking rather than expanding into terminal-ledger archival; defined guarded adopt_constraint/retract_constraint operations with original source provenance separate from fresh owner authorization. Split under-limit, aggregate-limit, omitted-constraint and over-cap fixtures. Normative R4 sections supersede the earlier inaccurate release/constraint assumptions.

## R5 — CHANGES_REQUIRED

[Original verdict](plan-review-r5.txt). R4 authority-limit and source/authorization corrections confirmed. Reviewer identified the shrinking per-item constraint cap above 16 and corrected its earlier premise: mergeMemoryCandidate already supports validated additions/retractions. Accepted: a Master-authorized named replacement now uses that existing path atomically with the pre-change count as cap basis, preserving tombstone/Operation evidence. Added 16/20-constraint fixtures and the separate retract-then-add negative case. No second constraint engine.

An initial local plan-edit command failed before writing; the prematurely started R5 review was stopped without a verdict, the edit was applied and R5 restarted against complete files. This orchestration failure did not alter product code or run tests.

## R6 — PASS (plan only)

[Original verdict](plan-review-r6.txt). Reviewer explicitly reports PASS and no remaining plan blocker; it additionally calls this PASS_PENDING_CI because implementation/CI do not exist yet. This is plan approval for Master review, not implementation acceptance or a CI result. All earlier findings are confirmed resolved. Master implementation approval remains pending.

Retain two implementation notes from the reviewer: map merge's unresolved over-cap result to MEMORY_CONSTRAINT_CAPACITY without a success tombstone/receipt; construct the replacement exactly as old constraints minus the named one plus the authorized replacement so the existing retraction path cannot admit unrelated constraints. These enforce the reviewed final-set and authorization contract, not new scope. Normative R4/R5 sections explicitly override older capacity-release and two-step replacement wording; preserve iteration history.

## Reviewed plan fingerprints

- `fix_20261211_issue147_maintenance_cycle.md`: SHA-256 `765a1220dbd44934c038bce2f2a2165faf9d356c8df77bf3d69635f9a64e071c`.
- `fix_20261211_issue147_maintenance_cycle.en.md`: SHA-256 `f3596e5447a964cf0d99c2fd653696a9f4389885bc642f9423304340ceac88e2`.

Fingerprints above identify the complete content reviewed in R6. Afterwards only the plan status marker changed from PLAN_REVIEW_PENDING to WAIT_MASTER_APPROVAL. No design changes after PASS.

## Validation and authorization

Final docs/link/localization and whitespace checks recorded below. Initial docs failure (residual .DS_Store directories) and correction are retained in the planning evidence. A staged-whitespace check found trailing spaces in the R5 reviewer transcript; removed only trailing whitespace in the shared copy, private original retained, retest PASS. No product implementation, correctness run, online experiment, PR/CI, merge or deployment. Status: WAIT_MASTER_APPROVAL.

Final validation: `npm run docs:check` PASS — 622 Markdown files, 4352 local links; 138 sources, 140 localized pages, 782 translation units current. `git diff --cached --check` PASS. Shared plan/evidence scanned for private machine paths, network identifiers and token-like secrets; none found. Product tests and CI: NOT_STARTED, intentionally pending implementation approval.
