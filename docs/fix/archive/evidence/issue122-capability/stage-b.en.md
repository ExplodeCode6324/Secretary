# Issue #122 Stage B candidate delivery

2026-12-05. Master accepted Stage A and authorized Stage B (B1 then B2) under the new workflow. Codex schedules and accepts; local Hermes executed each package in a separate session using OpenCode Go deepseek-v4.1-flash. Corrections reused the package session. Awaiting independent local Claude Code review and Master acceptance. No C–F, remote PR, merge, deployment or issue closure.

Core branch codex/issue122-scope-audit targets main, based on accepted A a81ff7a52ed0f3d4f2bc0daa8a4d33c9ea2d12be; verified remote main 656ed62b858b6811044cd30d9db62ec24930bcd3. Benchmark codex/issue122-stage-b targets main, based on verified ff194540a6b938ac9bb0506a5d9da9fb7eda5558. Pre-existing archive/workflow changes remain untouched and excluded.

## Coverage and remaining work

M1 natural access/controls, M2 corrections/state, M3 authority/lineage, M4 declared time/load, M5 obligations/effects/recovery, M6 source/identity/authorization, and C16 have input support or explicit dependency. All 48 A1 entries have a disposition (30 mixed, 13 synthetic, 5 governance), including 7 adapter and 7 prerequisite flags. No product behavior, ordinary maintenance, raw-context exit, real process restart, model reconciliation or three-target comparison is established. Real elapsed-time scheduling remains #125. Long-load sufficiency remains a review concern.

## Artifacts and checks

[B1](b1/README.md): 72 records, 46 source-supported capability anchors, 7 time points, 15 state objects, 11 conflicts and 12 gaps. Scheduler reran 163 checks with zero failures. Source summaries, design suggestions and unknowns remain distinct.

[B2](b2/README.md): 12 episodes, 275 inputs, 51 checkpoints, 135 candidate slots, 18 boundaries and 5 resources. Inputs are 203 historical inputs (73.8%) and 72 synthetic (26.2%); zero verbatim user inputs. Scheduler reran 4748 checks with zero failures; executor separately reports 661 public checks with zero failures. Private artifacts stay in ignored benchmark storage; public artifacts are sanitized indexes and a neutral data guide. Key input/output hashes are retained in private acceptance records.

B1 revisions corrected counts, stale hash summaries and an overly narrow R/X handoff. B2 continued in the same session after a tool-round limit. First failures remain in package validation records. Master authorized reasonable interpretation; five explicit test assumptions now guide downstream answers while historical unknowns remain unknown. No user-information gate remains. No product runtime tests or target/judge experiments ran; executor inference is not a product measurement.

## Review focus and recovery

Claude R2 accepted the long-history material contract and confirmed all R1 findings fixed. Stage C must still freeze questions and experimental size; D/E must observe maintenance, context exit and behavior. R2 time-precision and maintenance-window findings have been revised by B2 and await R3.

No production state changed. Preserve private inputs, outputs, first errors and per-revision hashes; rollback is limited to this candidate and its private artifact snapshot. Do not delete unrelated branches or mixed/historical data. Final review receipt will identify exact commits and private artifact digests.

## R1 review and revisions

Claude R1 reviewed Core 5543237a76ee9bb69312b64e074b93d56f31fdb6, benchmark 3fcda3c79edfd4cad7d9a5aaea3b3a5a81bd5de3 and all 57 private manifest hashes. CHANGES_REQUIRED: B1 accepted; B2 required changes. No new docs-check errors; no CI required for this local data/docs gate. Original findings and data snapshot retained privately.

B2's original session removed purpose/answer hints from synthetic resource bodies (F1); separated a contradictory partial-state branch into an explicit synthetic object (F2); restored required coverage and made C1 probe slots adjustable through versioned B2 input revisions (F3); expanded long history with 20 real record excerpts, repeated updates and native imported-note provenance, coupling C16 to the longest trajectory (F4); separated delivery/event time and supplied visible antecedents (F5); removed redundant time flags and corrected synthetic time bases (F6). A historical Stage A receipt now links later authorization (F7).

Scheduler rejected an intermediate 2100-character long tier. Final proposed long tier: 71 inputs / 10420 characters; C16: 77 / 10532. R2 must assess semantic sufficiency. Excerpt/character minimum checks only protect this candidate from regression, not a general experiment threshold or proof. Two regenerated EOF blank-line errors were normalized without data changes. Author manifest head fields are execution-input baselines; review records identify exact candidate commits and reviewed hashes. R2 pending.

## R2 focused revision

Claude R2 reviewed Core 842d8acc418f8300ff376ec0290bfd6bcf313dd0 and benchmark d99141ae5ab783ce1a64d4a952c6c356b3353dec. CHANGES_REQUIRED on source time precision (G1) and back-to-back maintenance windows (G2); all R1 findings and long-history material accepted. The same author restored 60 historical semantic time fields to supported DATE/RELATIVE_UNKNOWN precision, keeping designed delivery time separate, and added source-precision checks. The first C16 window now sits mid-history with an existing lineage update between windows. No workload growth. Condensed-excerpt fidelity and duplicate handoff text corrected. Counts unchanged; scheduler reran 4748/0; author public check 661/0; author manifest 50/50 files matched. First errors and prior candidates remain private. R3 pending.
