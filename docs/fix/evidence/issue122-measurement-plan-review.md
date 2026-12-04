# Issue 122 measurement plan review

Date: 2026-12-04. Reviewer: independent local Claude Code CLI. Verdict: **PASS (plan only)**. This is the plan-stage receipt: Master confirmation was pending at that stage. Subsequent authorization, implementation and live results are recorded in the linked plans. No merge was authorized.

Core baseline: `0069ba25771c24958eb0dfd3da2d565cf83b79a9`. Benchmark baseline: `b359e5fa6c05ff27d57cdc6c74c1e034fb16d968`. Both candidate branches: `codex/issue122-measurement-plan`, target main. At the plan-review stage no new PRs had been created.

Reviewed [Chinese plan](../fix_20261204_issue122_measurement.md), [English plan](../fix_20261204_issue122_measurement.en.md), Core AGENTS/workflows and relevant benchmark source. Reviewer read source only; no tests or live requests. All three Master-provided workflow files are byte-identical to the original working tree and are included in this candidate.

## Review rounds and disposition

- R1: CHANGES_REQUIRED. Three blockers: inherited capacity overrides, fixed elapsed-time caps, and native quiescence before boundary. Seven bounded suggestions: stall/approval semantics, canary locations, identity drift, supersession, unnecessary human importer and Gemini wording. All accepted.
- First R2 submission: CHANGES_REQUIRED. The edit script failed with a UTF-8 SyntaxError before writing; the accidentally submitted packet therefore still contained R1 text. Original failed packet and response are retained privately. No implementation occurred.
- Revised R2 (third CLI request): PASS after reading the actual amendments in both files. The reviewer confirmed all blockers and suggestions resolved. Source inspection confirmed Prok zero defaults and the old reader output cap. Catalogue figures were not independently verified by the reviewer; prepare must verify them.
- After PASS, only the reviewer-requested stale wording cleanup and review/status records were applied: remove old human-import wording, align Gemini desktop wording, state PASS/pending Master, and repeat the explicit Prok zero/readback instruction. No new implementation scope was introduced.

## Validation

Initial documentation validation found four pre-existing links missing because the isolated Pi submodule was uninitialized. Remote clone also failed; local initialization of the exact pinned `16787ad5b2dc748047f314ca1bfe7708f30f54f3` from the existing checkout resolved the dependency. `npm run docs:check` passed before review-result recording (759 Markdown files, 7367 local links; 127 sources / 381 localized pages / 757 translation units current). Final indexed documentation check also passed, including all three newly staged documents: 762 Markdown files and 7373 local links; localization remained current. `git diff --check` passed. Product correctness and live measurement: NOT_RUN (planning only).

## Reviewer response

The following is the actual final review, except for any private absolute source paths (none in this response):

# Plan re-review R2: Issue 122 `measurement-v1`

**Verdict: `PASS`.** This is a plan review, so CI doesn't apply yet. The next step is Master's confirmation, and nothing gets implemented or dispatched before that.

I also have the earlier failed R2 submission on record: it still contained R1 text, the files hadn't changed, and I returned `CHANGES_REQUIRED`. This review covers the files as they are now on disk.

## Blockers resolved
- **B1 (capacity limits).** R2 item 1, line 71 in both files. The old 32768/4096 and 65536/4096 overrides, the `max_tokens > 4096` rejection and the input-token admission check are all excluded. The judge's 49152 cap is excluded too; that cap is real, at `operator/reader.py:48` and `questions.ts:227`.
  - I confirmed that 0 is Prok's native default for both settings (`prokbot/pin.ts:304-305`). The old values are pinned at `prok-zero-reasoning.ts:33-34`.
  - Where the effective capacity can't be observed, it is recorded as UNKNOWN, and the results form a separate capacity group.
- **B2 (time caps).** R2 item 2, line 72. Every constant I flagged is excluded, along with the fixed-RPC kill. Startup and restart deadlines are kept separate as fault deadlines. Package B gets fake-clock tests for a delivery past 15 minutes, a run past 90 minutes and output above 4096.
- **B3 (boundary quiescence).** R2 item 3, line 73. Before the event-four boundary, the runner waits for native idle with nothing in flight, using the progress-based wait. It does not require maintenance to succeed. If quiescence can't be confirmed, the prefix is sealed and the later questions are NOT_EXECUTED.

## Nonblocking items 1–7 resolved
1. **Stall layers.** R2 item 4. The 4-minute check is on raw bytes at the forwarder, and keepalives don't reset the 15-minute native-progress timer.
2. **Approval and stall statuses.** R2 item 4. WAITING_APPROVAL pauses the stall timer, and approvals by people are recorded. A delivered question that stalls without an answer is MISSING with reason STALLED; undelivered questions are NOT_EXECUTED.
3. **Canary locations.** R2 item 5. Canaries run inside both Prok containers and confirm the Lima home mount is unreachable. Secretary's sandbox has to cover child processes too.
4. **Judge identity.** R2 item 6. If the returned identity drifts, the batch is invalidated and must requalify; grades from different identities are not mixed.
5. **Supersession.** `docs/fix/README.md:3` now names this plan as the only entry point and marks the older #122 plans as historical.
6. **Human blind-grade import.** Removed (R2 item 7).
7. **Gemini wording.** Now the Gemini desktop app invoked through `gemini-app-cli`, matching `workflows/development.md:13`.

No budget, call cap, time cap or cost-accounting machinery has come back in. Cost is still a rough estimate only.

## Residual notes (not blocking)
- **Pass Prok's 0 explicitly.** If the setting is left out, the existing code falls back to non-native values: `prokbot/runtime.ts:415` uses `PROKBOT_DEFAULT_SUMMARY_THRESHOLD`, and `run_daemon.py:1804` defaults to 24000. The implementation should send 0 and record the value read back, as the old path does at `prok-companion.ts:178`.
- **Secretary catalogue values unchecked.** I couldn't verify the 1000000/384000 figures because the benchmark worktree has no installed `node_modules`. The plan already makes `prepare` confirm and record them. If the provider rejects a 384000 `max_tokens`, record it as a provider protocol limit, not a harness cap.
- **Outdated wording above the R2 section.** The precedence clause makes the R2 section authoritative, but these still say the old thing:
  - line 3 ("R1 awaiting")
  - §5 line 47 (human import)
  - Package E's "Gemini CLI route" (line 59)
  - §7 ("review pending")
  - `README.md:11` ("接续完成…", i.e. continue to completion)

  Cleaning them up when this review's result is recorded would avoid confusing an implementer.

## What I examined
- **Read:** both plan files (the full R1 text plus the R2 section at lines 69–77) and `docs/fix/README.md` lines 1–12.
- **Checked by grep or partial read:** `prokbot/pin.ts:298-309`, `prok-zero-reasoning.ts`, `operator/reader.py`, `questions.ts`, `prokbot/runtime.ts`, `run_daemon.py`, `bundle.ts`, `prok-companion.ts`.

I ran no tests, made no edits and dispatched nothing live.
