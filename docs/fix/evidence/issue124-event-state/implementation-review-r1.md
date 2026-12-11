# Issue #124 independent implementation review — R1

Target file (to write once plan mode is lifted): `.local/issue124/implementation-review-r1.md` (untracked, git-ignored).

- Repository: ExplodeCode6324/Secretary, checkout `secretary-issue124`, branch `codex/issue124-event-state` → target `main`
- Exact HEAD reviewed: `c0920f1fedca4534294f59d8542222ef2f0553f8`
- Base: `308e3015f0111b3d8651e54625836a6aef1ddf67` (105 files, +9302/−209)
- Reviewer: local Claude Code (independent; did not implement or schedule)
- Verdict: **CHANGES_REQUIRED**

## Materials inspected

- AGENTS.md, workflows/review.md
- Full English plan `docs/fix/fix_20261211_issue124_event_state.en.md`: R1–R3 dispositions plus Master's real-model amendment (focused live tests required; benchmark infrastructure and scores are not a gate)
- Evidence: implementation.md (including the owner resolutions of preparation failures, which this review keeps), online-r1.md, online-r2.md, the directory listing of conditions/documentation/plan-review receipts
- Code, read fully or by diff:
  - memory-state.ts (all of it)
  - task-conditions.ts (all of it)
  - memory-diagnostics.ts (all of it)
  - diffs of summary.ts, memory-summary.ts, memory-extraction.ts, memory.ts, memory-maintenance.ts, settings.ts, settings-memory.ts, main-tools.ts, main-loop.ts, execution-runner.ts, task-triggers.ts, context-projection.ts, context.ts, diagnostics.ts, application-service.ts, model.ts, store.ts, .github/workflows/verify.yml
  - consumers of `input.accepted` (conversation.ts, memory-search.ts, message-display.ts, activity-history.ts)
- Tests: issue124 offline suites, online harness and scenarios (explicit-correction scenario)

## Blocking findings

### B1. A candidate merge combines old and new constraints, so a correction can never take effect
- Where: `src/pi_secretary/src/memory-state.ts:715-717`, which builds `constraints: [...new Set([...old.constraints, ...proposal.constraints])]`. Summary (`memory-summary.ts`), Settings (`settings.ts:482`) and extraction all go through this merge.
- Trigger: an item has constraint "budget ≤ 300". Master then explicitly corrects it to 450. Summary or Settings returns the same `item_id` with the constraint "budget ≤ 450 (300 obsolete)".
- Reproduced with a temporary probe that calls `mergeMemoryCandidate`. The merged item's constraints were `["budget <= 300", "budget <= 450 (300 obsolete)"]`.
- Consequences:
  - The superseded value stays in authority for good. Items with constraints rank first in the projection, so it also holds a top header slot permanently.
  - Settings' "remove obsolete memory" and the v4 prompt's "retain its latest effective value" cannot work.
  - Lists can grow past the 16-entry bound, because `boundedItems` runs only before the merge.
- This contradicts plan §6 / acceptance row 8 (persistent old value and cold-history correction).
- Why it was missed: the live `explicit-correction` scenario asserts only that the answer is "450". It never checks the authoritative constraints, so it did not catch this.
- Fix direction: keep "constraints omitted by the model are retained", but let an explicit replacement remove the old value. One option is to accept the proposal's constraint set for the same ID and drop only the stale ones. A fixture must assert that the corrected value replaces the old one.

### B2. After any terminal target, background memory stops admitting new topics or obligations, and the source still leaves working memory
- Items: `memory-state.ts:742-753`.
  - If any item is non-OPEN, or any commitment is non-OPEN, or any item has a sequence above the frozen cut, then every new summary topic goes to `unresolved`.
  - Probe result: one COMPLETED item plus a new topic gave `unresolved: ["new-topic"]`, and the patch contained only the old item.
- Commitments: `memory.ts:342` (`c.state !== "OPEN" ||` inside `ledger.some`). One closed commitment makes `reconcileCommitments` skip every new extracted obligation in the session.
- Nobody reads the unresolved proposals:
  - `memory-summary.ts` (`unresolved_item_ids`) and `memory-extraction.ts:483-498` (`unresolved_quotes`) only write them into the job's CAS candidate.
  - No Main tool, header or diagnostics route reads them back (grep finds no reader).
  - The summary still commits `covered_event_ids: sources`, and Settings clears `pending_raw_refs`, so the raw turns leave the prompt anyway.
- Trigger: the normal #124 flow. Master completes or cancels anything, then later talks about a new topic or makes a new request, and summary or extraction runs.
- Consequence: from then on the session's background working memory is effectively frozen. New topics and obligations survive only in memory search.
- Plan R1.2 allows an unresolved proposal only when lineage cannot settle whether a historical quote duplicates a closed target. It must stay "until Main resolves", which needs a path where Main can see it. The implementation instead blocks all new identities across the whole session.
- Fix direction:
  - Hold back only candidates that plausibly duplicate a specific terminal target (same proven source events or lineage). Admit genuinely new topics.
  - Or surface unresolved proposals to Main (header count or `memory_state`) and keep their sources from leaving raw history until they are resolved.
  - Add a fixture: terminal item, then a new topic, then summary. The new topic must be visible in the next header.

### B3. Task feedback now appears twice in the Master conversation view, once as raw JSON
- Where: `main-loop.ts:262-271` adds an `input.accepted` event (actor SCHEDULER) for every delivered feedback Input. `conversation.ts:42-46` renders every `input.accepted` event, so it now shows a `system` message containing the Input payload.
- Reproduced: a temporary script opened an App, ran one fixture task and called `deliverFeedback` and then `conversation()`. It printed two entries:
  - `system | {"summary":"Offline fixture task finished","feedback_kind":"RESULT","execution_id":…,"detail_ref":…}`
  - `system | 任务反馈 · Offline fixture task finished …`
  - Base produced only the second entry.
- Consequences:
  - This is a regression in the TUI/API conversation. It also exposes internal ref hashes.
  - It contradicts plan §7: "Existing task/execution routes and TUI views preserve behavior".
  - Activity ordering also now indexes the extra event.
  - This is the kind of defect the NOT_TESTED native terminal check would have caught.
- Fix direction: keep the event (it is the source anchor for memory) but leave non-MASTER feedback inputs out of conversation rendering, or derive the anchor another way. Add a conversation regression test.

### B4. Projection ranking ignores recency for items that summaries create, and items are never removed, so the newest topic can drop out of the header
- How the pieces combine:
  - `mergeMemoryCandidate` seeds `byID` from all existing authority (`memory-state.ts:692`) and never removes an item.
  - New summary items get `{...proposal, revision: 1, state: "OPEN"}` with no `last_source_sequence` (`:754`).
  - The ranking at `:89-101` sorts by priority, then `last_source_sequence` (0 for all of these), then lexical ID. Summary IDs are `stableID` hashes, so that last step is effectively random.
  - Tier (ACTIVE/QUIET/MINIMAL) is not considered at all.
- Probe: with 13 OPEN items, the one whose ID sorts last (standing in for the newest topic) was omitted.
- Trigger: a long-lived session reaches more than 12 summary items, which is easy because each summary may add MINIMAL continuity items and nothing ever retires them.
- Consequences:
  - The current topic can disappear from the header and from the next summary's `previous_items`. That invites re-creation under a new ID, so duplicates accumulate.
  - Growth is monotonic up to the 4096-target cap. At the cap, `admit` throws `MEMORY_CAPACITY` inside summary and Settings, which risks a permanent maintenance failure. Plan R1.5 says capacity must not drop input or block.
- This contradicts plan R1.5 / R3 ("current-turn/recent means most recently committed event order").
- Fix direction:
  - Stamp candidate-created and candidate-updated items with the commit's source sequence (the covered end sequence). This is not activity.
  - Rank by tier and recency.
  - Decide explicitly how model-omitted, non-obligation summary items leave the projection without being treated as authority deletion.
  - Add a test with 13 or more topics across summaries.

## Nonblocking observations and limitations

1. `memory_update` accepts `task_refs` on every change, but applies them only on `create` (`memory-state.ts:416-454`). On a non-create change the link is validated and then silently dropped. A target created before its Task can never be linked afterwards, so HOST progress projection and Task-sourced closure (`MEMORY_TASK_TARGET_MISMATCH`) cannot apply to it. Either reject the field or merge it with validation.
2. Two deltas on the same target from one Master message are rejected with `MEMORY_STALE_SOURCE` (`:355-361`), for example create followed by complete ("buy milk — already done"). This is safe, but worth documenting in the tool description.
3. `projectTaskMemory` (`:872-890`) runs on every Main loop. Each run scans every session Input, reads the Feedback, TaskPlan and proposal, and recomputes `memoryItems`, which includes the legacy CAS read, once per feedback input. Cost grows without bound over a persistent session. A durable cursor would make it O(new feedback).
4. The summary staleness guard no longer compares `runtimeTasks()` (`memory-summary.ts:~305`). Lifecycle is protected by the merge, so this is acceptable. Note that task context in a candidate can now be older than its commit.
5. In R2 the per-scenario caps were 10/12/12, against the plan's "×8" proposal. The 96-call aggregate ceiling, the freeze and the duplicate-dispatch guard held (91/96), and this is disclosed. Acceptable.
6. NOT_TESTED items:
   - Native terminal visual check: material, because B3 is a terminal-visible regression. It must be rechecked after the fix (at least the API conversation fixture).
   - SIGKILL during the Settings atomic commit: the Store commit is single-transaction, and injected commit failure plus the process recovery fixtures cover adjacent paths. Not material on its own; the honest NOT_TESTED disclosure is enough.
7. Package C (conditions and the Scope gate) matches the R2/R3 taxonomy:
   - Stable results do not re-commit (`ready()` early return and `sameConditions` in the runner).
   - The final dispatch recheck is preserved.
   - The `UNKNOWN/DEVICE_UNAVAILABLE` row is documented as not implementable, with no invented probe.
   - No defect found.
8. Diagnostics are owner-only, read-only and bounded (≤20 targets, last 5 receipts, ≤100 receipts per page). Source bodies are not serialized and `retention.viewed()` is not called. No defect found.
9. Privacy: the diff contains no machine-private paths or credentials. Live evidence publishes only hashes and receipts.

## Verification performed (read-only; no tracked file changed; no paid calls; no agile access)

| Check | Result |
|---|---|
| `git rev-parse HEAD` | `c0920f1fedca4534294f59d8542222ef2f0553f8`; tree clean |
| `npx tsc --noEmit` | PASS |
| `tsx --test test_case/offline/issue124/*.test.ts` | 41/41 PASS |
| issue3, issue2, issue84, issue123, issue25 suites | 145 PASS, 1 skip, 0 fail |
| `npm run docs:check` | PASS (138 sources current) |
| `git diff --check base..HEAD` | PASS |
| Temporary probes in /tmp, outside the repo (B1, B2, B4, B3) | each defect reproduced as described above |
| Mac CI selection | `test_case/offline/issue124/*.test.ts` added to verify.yml. Linux covers it through the `npm test` glob. |

## Required before re-review

Fix B1–B4, each with a regression fixture that would have failed at c0920f1. Re-run the issue124 suite, the affected summary, extraction, Settings and conversation suites, typecheck and docs check. Update the evidence receipts.

Re-running live tests is not required for B3. For B1, B2 and B4, the scheduler may decide whether a focused live recheck of explicit-correction is warranted, within the remaining 5-call authorized budget or with new Master authorization.

No PR was created, nothing was pushed, and nothing was merged or deployed.
