# Issue #124 independent implementation review — R2

- Exact HEAD reviewed: `fad65ccd55801cbf486b45a249041085976f4cce` (core fix `c60879a376ea3b337d432868f3c0519fe86f009c`; previous review head `c0920f1fedca4534294f59d8542222ef2f0553f8`)
- Branch `codex/issue124-event-state` → target `main`; base `308e3015f0111b3d8651e54625836a6aef1ddf67`
- Reviewer: local Claude Code (independent; not implementer or scheduler)
- Verdict: **CHANGES_REQUIRED** — no PR was created, nothing was pushed, and nothing was committed.

## Scope inspected

- Full delta `c0920f1..fad65cc`:
  - source: memory-state.ts, summary.ts, memory-summary.ts, memory.ts, settings.ts, conversation.ts, main-tools.ts, context-projection.ts
  - new `review-regressions.test.ts` and the task-semantics additions
  - online harness and scenario changes
  - implementation.md final disposition, online-r3.md, plan header and README
- Merge/extraction/summary call paths re-read in context: `maintain` source selection and failure/retry handling, `mergeExtraction`, extraction job source IDs, the `runSummary` chunk format.

## R1 dispositions

| R1 | Status at fad65cc |
|---|---|
| B1 correction union | Fixed for explicit, source-quoted `constraint_retractions` (unit fixture + R3 live). New problem introduced, see N1. |
| B2 global terminal block | Global block removed; deferred proposals readable through `memory_state view=proposals`. Closed-target protection regressed for commitments and is inert for items, see N2. |
| B3 duplicate feedback rendering | Fixed (`conversation.ts:44-45` skips feedback Inputs). Conversation fixture rechecked; native terminal NOT_TESTED. |
| B4 projection recency / capacity | Fixed: source-order stamp, tier ranking, MINIMAL demotion of omitted background, capacity overflow deferred to proposals instead of throwing. |

## Blocking findings

### N1. A model rewording of constraints, with no explicit retraction, causes a permanent maintenance failure (introduced in c60879a)

- **Where:**
  - `memory-state.ts:818-826`: constraints are still the union of old and proposal values; only explicitly retracted strings are removed.
  - `memory-state.ts:847-848`: the new `fail("MEMORY_CONSTRAINT_LIMIT")` fires when the result exceeds `max(16, old.length)`.
- **Trigger:** an item with 9 or more constraints, and a summary (or Settings rebuild) that returns the same constraints lightly reworded, which the prompt does not forbid. Explicit retractions are only for intended replacement, so the model has no reason to emit them for a rewording.
- **Probe (temporary script in /tmp, outside the repo):**
  - 9 old constraints plus the same 9 reworded → `MEMORY_CONSTRAINT_LIMIT` thrown.
  - 4 plus 4 reworded → 8 constraints (every rewording doubles the list).
- **Consequence:**
  - The throw happens inside `maintain` after `runSummary` has checkpointed the completed candidate (`memory-summary.ts:241`, `candidate: saved?.candidate`).
  - The job goes to FAILED with retry, and the retry reuses the same saved candidate, so the merge fails again the same way every time.
  - Working-memory maintenance for the session stops, and raw context keeps growing toward the #123 capacity block.
  - Settings now runs the same merge before `prepareContext` (`settings.ts:432`), so an apply can fail the same way.
  - Below the limit, reworded duplicates still pile up in the highest-priority projection slots.
  - This is the dead end the review standard's Capacity check rules out, and it contradicts plan R1.5 (capacity failures must not block maintenance).
- **Fix direction:**
  - Never throw on constraint count at merge time.
  - For an item the model actually saw (frozen projection), treat the proposal's bounded list (≤16) as the semantic presentation, plus old constraints only when they were not reworded. Alternatively, keep displaced old constraints as a deferred, readable proposal rather than as a growing authority list.
  - Add a fixture in which a reworded candidate commits and stays bounded across repeated summaries, plus a test that a retry after merge failure can make progress.

### N2. Late extraction can re-create a commitment Main already closed; the item overlap guard can never fire

- **Commitments:** `memory.ts:342-346` now blocks a terminal ledger entry only on exact `text` equality or `source_batch` overlap.
  - Commitments that Main creates through `memory_update` have no `source_batch`.
  - Their `source_event_ids` are `input.accepted` IDs.
  - Extraction jobs carry `main.message` event IDs (`memory-extraction.ts:205,230`), so lineage never matches.
  - Nothing compares `source_end_sequence` with the target's `last_source_sequence`.
- **Probe:**
  - Ledger: a COMPLETED Main commitment, text "send the report to Wang by Friday", `last_source_sequence: 5`.
  - Extraction batch: `source_end_sequence: 4` (older than the completion), quote "I will send the report to Wang by Friday".
  - Result: the commitment stays COMPLETED, and a new OPEN commitment with the quoted text is added.
- **Real trigger:**
  - Turn 1's trailing extraction is still waiting on the model while Master completes or cancels the obligation in turn 2 through `memory_update`.
  - The extraction then merges a reworded verbatim quote.
  - A closed obligation comes back as OPEN under a new ID, and reminders resume.
- **Plan violated:** §6 / R1.2 ("Late candidates cannot reopen, erase or re-create a resolved target under a new ID"; host lineage, not text-only dedupe), and acceptance rows 4/5 (old reminders; pause candidate → legal delta → resume).
  - At c0920f1 the global block (R1-B2) hid this path.
  - The live terminal-reminder PASS ran on R1/R2 code and is no longer evidence for the current guard.
- **Items:** the new `overlaps()` guard (`memory-state.ts:854-857`) compares summary source IDs with terminal-target `source_event_ids`.
  - Summary sources are `main.message` events (`memory-summary.ts:73-84`).
  - Items can only become terminal through `applyMemoryDelta`, which writes `input.accepted` IDs.
  - So the two sets can never intersect, and the late-candidate guard is dead code in production.
  - Items stay protected only when the model reuses the existing `item_id`.
  - The regression fixture passes only because it uses synthetic IDs from a single namespace.
- **Fix direction:** set up a single lineage mapping. Options:
  - Record the loop / `main.message` IDs on Main deltas.
  - Map extraction and summary batches to their loops' `input.accepted` events.
  - At minimum, send a candidate to the proposals view when any terminal target was updated after the candidate's `source_end_sequence`, scoped to that batch.
  - Add a fixture for the late-extraction case using real `main.message` / `input.accepted` events.

## Nonblocking observations

1. `queryMemoryProposals` reads every CompactionJob, MemoryExtractionJob and SettingsApplication in the store, plus each candidate CAS, on every call. Output is bounded but the scan is not. It is read-only, so acceptable for now; a per-session index or cursor is recommended.
2. Priority still puts any item with constraints first, even COMPLETED or CANCELLED ones (`memory-state.ts:89-95`).
3. Nothing retires MINIMAL items. In a persistent instance the 4096 cap will eventually defer every new summary topic to proposals. This follows the plan's "no new pruning", but the deferred-proposal path should be documented as the steady state.
4. Earlier nonblocking notes still apply:
   - `task_refs` is silently ignored on non-create changes.
   - A same-source second delta is rejected.
   - `projectTaskMemory` scans every input on each loop.
5. Every working-memory header now carries a static `deferred_candidates` hint (about 120 bytes, inside the 256-byte slack).
6. NOT_TESTED: native terminal visual check (B3 now fixed at fixture level) and SIGKILL during the Settings atomic commit. Both are disclosed honestly; neither is material on its own.

## Verification (read-only; no tracked change; no paid calls; no agile)

| Check | Result |
|---|---|
| HEAD | `fad65ccd55801cbf486b45a249041085976f4cce`, tree clean |
| `npx tsc --noEmit` | PASS |
| issue124 + issue3 + issue2 + issue84 suites | 164 pass, 1 skip, 0 fail (165 total) |
| Probes (/tmp only) | N1 thrown at 9 + 9 reworded constraints; N2 OPEN re-creation of a COMPLETED Main commitment from a late extraction |

The owner's claims about the R1 fixes (five assertions that fail at c0920f1, 160/160 and 20/20 targeted runs, 92/96 live ledger) agree with the tracked receipts. I did not re-run the owner's original-head regression log.

## Required before R3 review

Fix N1 and N2, each with a regression fixture that fails at fad65cc, using real event namespaces for N2. Re-run the affected suites, typecheck and docs check.

A focused live recheck is at the scheduler's discretion, within the remaining 4 authorized calls or with new Master authorization. It is not required by this review.
