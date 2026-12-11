# Issue #147 implementation / 实施记录

Plan commit: `9b98ed3befd79dfcfdc54668d7270c63190a6403`; source baseline `6b26b4c9a97e101fd5085357649ac771eba8a128`; branch `codex/issue147-maintenance-cycle`, target main.

Master approved the reviewed plan and bounded verification on 2026-12-11. New delivery direction: after independent implementation review, the reviewer creates the PR and follows exact-HEAD CI; Codex then notifies Master for final review. This does not authorize merge or deployment. The old plan's approval-wait text records the planning gate; this receipt records that it is now satisfied.

Master 于 2026-12-11 批准实施及计划内有界验证。后续由独立 reviewer 完成复核后提 PR、跟进准确 HEAD 的 CI，Codex 通知 Master 终审；未授权合并或部署。

## Work packages

- A: Hermes opencode-go/deepseek-v4.1-flash, high reasoning; historical evidence and corrected classifier accepted by Codex. No product model calls.
- B: Codex personally; implementation in progress with focused correctness evidence below.
- C: WorkBuddy MiniMax M4 delivered diagnostics; Codex corrected findings after quota exhaustion. Focused diagnostics/API retests passed; final integration pending.
- D: Hermes fixture regressions independently passed in the 60-test matrix; Codex and an authorized Sol executor finish remaining repair, pressure and source cases after Hermes rate limits.
- E: Sol finishes current bilingual documentation after external-executor rate limits.
- Live harness: Sol prepares offline validation only; Codex must inspect the freeze and harness before any of the approved live calls.
- Independent implementation review/PR/CI: not yet started; local Claude reviewer remains required.

## Verification ledger

Product live dispatches: 0 / 96 (four scenarios, at most 24 each; all roles/retries/probes included). No provider configuration or deployed agile state changed. Local private orchestration logs are under `.local/issue147/`; public receipts use sanitized evidence only.

## Baseline preparation

Initial `npm run check` failed because this checkout's node_modules lacked the already locked `js-tiktoken` dependency (TS2307 in budget.ts). Ran `npm ci` without dependency/lockfile edits; typecheck retest PASS. No audit upgrades applied.

Started an owned disposable PostgreSQL 18 test cluster, Unix-socket only, no TCP listener or deployment data. Exact private socket/cluster identity stays in `.local/issue147/pg-correctness/`.

Baseline `node --import tsx --test --test-concurrency=1` over all `test_case/offline/issue19/*.test.ts` plus runtime `memory-extraction.test.ts` and `memory-extraction-integration.test.ts`: PASS 63/63, 0 skipped (47.7 seconds). Test admin points only to the owned cluster. This confirms pre-change behavior, not new issue147 acceptance. First typecheck failure, npm install and baseline test logs retained privately.

## Master scope clarification

Master explicitly excludes the full benchmark because its infrastructure is not ready. Do not run the complete benchmark or make it an acceptance gate. Keep affected correctness regression and the approved issue147-focused four-scenario live semantic/recovery/actual-exit verification (96 total provider calls maximum). Full benchmark status: NOT_RUN_BY_MASTER_SCOPE. Do not repair/expand the benchmark infrastructure as part of this issue.

Master 明确不要求完整 benchmark（基建尚不完善）。本轮不运行、不作为门槛；仅保留受影响正确性回归及已批准 #147 定向真实验证，不扩建 benchmark 基建。

## A evidence acceptance and classifier correction

Codex independently reproduced 428 latest job counts from the verified private reduction, checked the manifest SHA against its receipt, and verified all 108 duplicate-export journal hashes match. Archaeological evidence is accepted for selecting B: freeze source-bound cycles, preserve independent stage successes, require extraction/merge/disposition proof before new exits. Historical v3 candidate-size errors do not establish an identical current-v4 defect or justify global retry tuning. Missing archive crop/Settings/STALE/terminal samples remain NOT_TESTED.

A's first classifier delivery is CHANGES_REQUIRED: missing prerequisite jobs were treated as NOT_REQUIRED; absent retry metadata as terminal; unrelated owner events could close an observation. Returned to Hermes in the same package/session. Codex begins B against the independently verified source evidence while Hermes finishes the disjoint classifier corrections; no B behavior or acceptance depends on that unaccepted helper. This controlled overlap changes the scheduling of A's test-only corrections, not the requirement to accept actual historical evidence before B. All A deliverables still require final scheduler acceptance before integration review.

A final scheduler acceptance: after three correction rounds, focused classifier tests PASS 25/25 and independently replayed shared-required-job counterexample PASS. First failures and ineffective mutation control are preserved in the A report. The shared job's unresolved lineage now blocks every dependent cycle; missing requirements/metadata remain unknown. Package A accepted.

B initial integration: previous 63 targeted maintenance/extraction regressions PASS 63/63, 0 skipped. New scheduler-owned normal-entry tests PASS 3/3: two distinct completed ordinary source boundaries with atomic final merge/proof, extraction retry without rerunning the saved summary, and Settings applying while older raw source remains resident. These are early correctness results, not final B acceptance. Typecheck implementation errors were recorded in successive private b-check logs and corrected; latest b-check-12 PASS.

C dispatched in a new WorkBuddy `minimax-m4` session for read-only diagnostics/API/schema/client tests. D dispatched in a new Hermes `opencode-go/deepseek-v4.1-flash` high-reasoning session for fault regressions and preparation of the bounded live harness. Neither is authorized to execute product model calls or edit B files. C owns API diagnostic specification/generated outputs; B interface corrections are coordinated without concurrent schema edits.

B integration updates (ongoing, not final acceptance): scheduler-owned cycle tests now PASS 5/5, including a corrupted pending manifest that grants no proof, does not publish invalid CAS references, and resumes after verified byte restoration. Finalizer counter is 0 while waiting and 1 on actual completion. C findings F1/F2/F3 accepted: authenticated withdrawal is an explicit NOT_REQUIRED disposition, recoverable source conditions do not become invented terminal model failures, and finalizer attempts are recorded. Corrupt immutable CAS must remain a diagnostic integrity blocker without bypassing Store reference validation.

Affected correctness first run: 97/98 PASS. The #124 frozen-memory-header regression exposed replacement of a loop's frozen semantic header after pressure-only crop; B now carries only crop/exit mappings unless a genuinely new summary/Settings revision applies. The test separately counts ordinary summaries and verifies any additional crop jobs are committed CONTEXT_COMPACTION; all original header/current-authority assertions remain. Retest PASS 3/3. #21 log-slice fixture input is reduced from 28,000 to 26,000 bytes to reserve the expanded tool schema; unchanged shrink/continuation/budget assertions PASS. #28 extraction now asserts raw input remains resident while extraction fails, replacing the historical summary-only exit expectation; manual retry assertions remain and PASS. Combined retest PASS 4/4.

#28 projection unit fixtures now explicitly construct the required extraction success and authority merge through production stage helpers, rather than treating a committed summary alone as exit proof. v2 receipt assertions include ancestry and protected resident IDs. Projection/rollback retest PASS 8/8. These unit fixtures are separate from actual Host integration and do not certify model semantics.

A 200-round Host regression revealed repeated receipt-ancestry scans; the first slow run was stopped with evidence retained, and an incremental publication index plus bounded immutable coverage cache was added. A 180-second retest timed out before completion; profiling/retest is ongoing. Do not report this as PASS. Extraction retries now retain frozen dependencies whenever saved progress/packing exists; legacy recovery prioritizes uninspected owners over already-known corrupt owners so one damaged prefix does not starve later verifiable work. Main authorization binds the exact action, target, replacement and retraction values to the current authenticated Master instruction.

Later B validation: 200 actual Host turns PASS in 277.1 seconds, keeping production request budgets, bounded input window and target-limit assertions intact. CPU profiling attributes 177.7 seconds to fsyncSync; durable journal safeguards remain enabled. First interrupted/180-second timeout observations remain preserved separately. Attachment/history/withdrawal regressions PASS 34/34. New frozen extraction-dependency retry test PASS 1/1. Adjacent projection/source/memory suite first ran 40/45; five old crop unit tests lacked the now-required cycle evidence. Their fixtures now explicitly publish empty-quote extraction completion/merge through the same proof validation, preserving original crop/anchor/tool-group assertions. Crop suite retest PASS 13/13; these are synthetic unit stages, separate from the actual 200-turn Host evidence.

C scheduler review returned CHANGES_REQUIRED despite its six passing initial tests: missing job associations must not report success through empty-array every(), verified legacy aliases and withdrawals need accurate stage accounting, unavailable counts need null, contiguous processing diagnostics must expose holes/corrupt proofs, actual-exit comparison must be Main-only, and cursor watermark changes need rejection or frozen replay. Same WorkBuddy session owns corrections. C's reported missing control operation specification and outdated Core diagnostic capability emitter were accepted; Codex updated the emitter and authorized C to complete the existing command specification/generation.

E started in a fresh WorkBuddy minimax-m4 session for current bilingual documentation. Controlled overlap: stable B contracts are ready for draft documentation; C/D edits do not overlap E files. Final documentation verification and package acceptance still wait for C/D integration. No permission gate or scope expansion is inferred from routine documentation coordination.

WorkBuddy returned confirmed HTTP 429 quota exhaustion for both the C correction session and fresh E session. No quota purchase or global configuration change was made. Codex takes over C's complex diagnostic corrections; E is reassigned to a new Hermes opencode-go/deepseek-v4.1-flash high session for the same documentation scope. First 429 logs are retained. This is an execution-provider limitation, not a product failure or an independent reviewer substitution.

Codex added explicit current-authority fixtures at both 16 and legacy 20 constraints. A small valid summary proposal need not echo every existing constraint through the model's 16-string output limit, so these acceptance cases are reachable with valid retained authority; replacing them with a 15-entry case would be insufficient. The tests found that an explicit atomic replacement left the named retracted value counted as unresolved. B now treats the authorized named retraction as disposed while preserving any other outstanding candidate values. A separate 20-to-19 retraction still blocks a later twentieth addition under max(16, current count). First failures and corrected reruns are preserved.

C root correction verification: diagnostic/source-boundary/HTTP/authority tests and existing API suite ran 26 tests: 25 passed, one exposed operation-spec ordering against the command registry. The command spec was reordered to match the registry and the unchanged public DTO/Swift example test then PASS. An earlier failure correctly showed fixture streams have no serialized provider payload observation; the new diagnostic test now explicitly asserts unknown until synthetic recorded payload evidence is supplied, then verifies Main-only selection. It does not claim a real provider exit. API capability examples are updated to schema/capability2. Owner command HTTP authentication and replay while Main is blocked PASS: unauthenticated401, authenticated202 with valid Receipt, no repeated authority revision. Focused extraction transport/parser regressions PASS25/25.

### D/E executor interruption and scheduler takeover

WorkBuddy returned a quota exhaustion error. Hermes D and E returned provider rate limits and entered 600-second retries. Only these two task sessions were interrupted through their gateway session generations; both subsequently reported `running=false` and an empty pending queue. The global gateway and configuration were unchanged. Codex took over the incomplete files. Original D proposal tests and temporary probes are retained privately. Two incorrect duplicate cap tests were removed: canonical authority can contain 16/20 constraints, and `max(16,14)` equals 16. The approved exact 16/20 replacement and 20→19→20 rejection cases remain in `cycle-authority.test.ts` and have passed. This is not a waiver of those cases.

### Integrated regressions and new repair findings

The first integrated issue147 matrix passed 60/60 (`d-integration-1.log`), including the four durable crash boundaries, Settings retention, owner dispositions, diagnostics, legacy contract fixture and history classifier. An unawaited fixture compact call was corrected; no production assertion was removed. Full benchmark remains NOT_RUN_BY_MASTER_SCOPE, and live product dispatch remains 0/96 at this observation.

Both unconditional owner replans are exercised by `regression-repair.test.ts`: a single oversized original and 65 complete-message groups beyond the ordinary limit. Each uses the exact immutable source, owner command, complete packing verification, at most 16 groups per pass, restart with successful prefix reuse and final merge proof. First attempts exposed fixture request-ID omissions (required UUID), then an actual packing boundary defect: the old estimator represented system as parts and user as a string, while Agent emits system string and user text parts. A maximal repaired segment passed planning but failed dispatch by 11 estimated tokens before any provider call. The production estimator now mirrors Agent message shape and ordinary extraction uses that same helper. Repair plus runtime extraction retest passed 27/27 (`d-repair-5.log`); no budget/safety margin was reduced.

Master authorized Sol subagents when third-party executors are rate-limited. Fresh Sol executors now finish current bilingual docs, remaining pressure/source tests and PREPARED_ONLY live harness. They do not replace the independent local Claude reviewer. The source executor found queued legally withdrawn attachment text could reach extraction before the existing merge guard rejected it. Codex added source-withdrawal checks before extraction and each segment dispatch; unchanged withdrawn jobs are not blindly requeued. First failure and retests remain private (`d-extra-source-second.log`, `b-withdrawal-dispatch-retest.log`); all-waived and Settings replacement pass, partial-source repair remains under verification.

### Additional acceptance results

- Adjacent #93/#146, runtime Settings, Settings evidence, Store and PostgreSQL suite: 101/101 PASS (`b-adjacent-final-1.log`).
- Aggregate authority fixture: 4096 COMPLETED/CANCELLED items still consume the admission limit. Explicit owner adoption is rejected with MEMORY_CAPACITY twice, commits no decision/authority mutation, preserves the valid pending source and remains blocked across reopen (`d-capacity-3.log`, PASS). Earlier failures were a fixture-only invalid tier (`BACKGROUND` instead of canonical `QUIET`); both failures are retained.
- Constraint owner negatives and replay: 3/3 PASS (`d-authority-negative-2.log`), including 16/20 atomic replacement, unrelated retraction, fabricated quote/value, wrong target, stale target/cycle versions, unauthenticated owner, fabricated Main authorization, conflicting idempotency intent and exact operation replay after reopen. The first negative run used the wrong expected error-code label; the production guard correctly returned MEMORY_INVALID_RETRACTION and made no partial write.
- The source suite after pre-dispatch withdrawal guards passes 3/3: all-waived NOT_REQUIRED, partial-source explicit repair/merge, and verified Settings replacement of a failed summary.
- Repository-wide `format:check` reported 17 files; 16 are unchanged baseline files. The one changed file (`diagnostics.ts`) was formatted; no unrelated files were rewritten.

### Scheduler integrated acceptance before live freeze

Latest issue147 integration: **67/67 PASS**, zero skipped (`d-integration-final-1.log`). This includes the new 20-batch pressure/withdrawal/Settings replacement matrix, both deterministic replans, aggregate authority limits and exact constraint replacement/replay negatives. Adjacent API, retry, attachment withdrawal and provider-wire fixtures: **72/72 PASS** (`b-control-withdrawal-api-1.log`). Changed product-source formatting: **26 files PASS** (`format-changed-source.log`); repository-wide formatting still has the previously identified unchanged baseline warnings. These are correctness fixtures, not real-model quality.

The 20-batch fixture keeps Main at 65,536 and extraction at a separately frozen 16,384 to construct packing faults. It finishes 19 cycles and intentionally leaves one deferred; final Main retains only the deferred source and active batch among original batch markers, with both protected tool groups intact. Two later qualified sources leave an actual emitted fixture Main request before an earlier hole is repaired, while their journal IDs/CAS remain readable. No assertion infers extraction success from withdrawal or from merged alone.

Current bilingual documentation and privacy preflight passed; exact candidate will be rechecked after the live harness is finalized. Online preparation uses the real adapter with local SSE fixtures and owned PostgreSQL only. Its first successful four-scenario preparation consumed 37 fixture calls and zero provider reservations; it does not establish live semantic quality. Real dispatch still awaits final candidate freeze and scheduler harness acceptance within the already approved 24/96 limits.

Candidate `70afcad8cd64688119c2891b8658819762edbb22` passed typecheck, current bilingual docs check and the four harness guard tests. Its first exact-HEAD prepare in the documented clean environment stopped during owned PostgreSQL startup: absent locale caused the macOS server to report multithreaded startup. Preserved startup log and SHA receipt verify this was before provider dispatch (0/96). The harness now sets LC_ALL=C only for its child PostgreSQL setup commands; no global configuration changed. A new candidate and fresh same-HEAD preparation are required.
