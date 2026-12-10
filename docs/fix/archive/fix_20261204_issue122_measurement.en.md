# Issue 122: simplify native execution and independent grading

[Chinese plan](fix_20261204_issue122_measurement.md). Independent local Claude Code plan review: PASS; see the [review record](evidence/issue122-measurement-plan-review.md). Master has approved implementation. Build, live validation and implementation review records follow below; merge still awaits final approval.

## 1. Scope and baseline

[Issue #122](https://github.com/ExplodeCode6324/Secretary/issues/122). Core base: latest main `0069ba25771c24958eb0dfd3da2d565cf83b79a9`. Benchmark base: latest main `b359e5fa6c05ff27d57cdc6c74c1e034fb16d968`. Both isolated branches are `codex/issue122-measurement-plan`, targeting main; [benchmark candidate PR #6](https://github.com/ExplodeCode6324/secretary-benchmark/pull/6). Generic implementation belongs in secretary-benchmark. Core carries plans, results, and Master's currently uncommitted AGENTS.md, workflows/development.md and workflows/review.md changes. The original working tree remains untouched.

The latest historical paired run on d6ef402 exhausted harness main-role allowances after three calls at Prok event four and seven calls at Secretary event three. Each produced one of three answers. Prok's first judge request failed at the network layer and an unresolved-send guard blocked subsequent grades. Secretary failed initial qualification, then passed a qualified regrade of its single executed answer. These observations cannot establish memory quality; historical reports remain unchanged.

Master explicitly rejects all call-count, aggregate-token and financial budgets, including whole-run and judge budgets. Cost is only a rough estimate: remove complexity introduced for exact accounting. This supersedes the previous whole-run resource-budget recommendation and historical frozen limits for the NEW protocol. Master has approved implementation, live tests and independent review after seeing the reviewed plan.

## 2. Minimal measurement path and deletions

Introduce `measurement-v1` via the normal `npm run benchmark -- measure <prepare|run|grade|report|export|stop>` entry point. These commands are implemented in this change. Route the versioned command to separate modules, rather than growing operator into v10. Preserve old operator behavior for historical runs/replay and direct new documentation to the smaller path.

Retain configuration/version records, isolated native systems, sequential input delivery, native-ID-bound answer capture, sealing, independent grading, reporting/export and owned shutdown.

Do NOT carry over role/event/run call allowances, aggregate token or monetary caps, cost reservation/settlement/balance admission, unresolved-billing cross-grade locks, repeated smoke qualification, per-event successful-maintenance admission, v5-v9 compatibility selectors or diagnostic-admission patches. Do not copy the billing state machine. If responses already include usage and an existing price is available, multiply for an approximate estimate; otherwise report UNKNOWN. No extra probes, account queries, reconciliation or precise cash/subscription allocation. Estimate collection failure never affects execution, grading or reporting.

Keep historical versions and original evidence replayable at their exact commits/dependencies; do not require the new schema to interpret every historical policy. Reuse tasks and atomic fact rules. Results belong to a distinct protocol group, not a pooled ranking with historical scores.

## 3. Native execution and isolation

Target interface: start, deliver(eventId,text), observe, boundary, export and stop. Implement Secretary and Prok adapters, extracting useful launch/message/lifecycle code where possible rather than reusing the entire admission machinery in deepseek.ts or prok-companion.ts. Native SDKs own SSE parsing, argument validation, tools and approvals. Remove the second SSE-shape parser, Shell grammar and execution-receipt proof closure from the new measurement path. If routing is required, use transparent byte forwarding without rewriting or content-based response admission. Cost observation is a nonblocking side channel.

Each arm starts with fresh isolated storage and retains its native state across that arm's events and boundaries. Use the existing pinned native Prok Host/executor and pinned Secretary SUT. Initially retain the verified DeepSeek Flash route and disclosed settings. Record actual available model IDs, requested/returned identity, Host/SUT/SDK versions and configurations before execution. Disclose floating aliases and provider changes; do not claim identical serving revisions without evidence. Preserve native context capacity, protocol-required output maxima and selected system settings, but introduce no output/token cap for economy and do not interfere with native compaction. There is no hidden total elapsed-time cap.

Removing Shell mediation requires actual environmental containment first. VM/container mounts contain only owned run data and necessary runtimes, not other projects, host home, NAS, Docker socket, agile data or credentials. Targets receive only the current input and minimum runtime capabilities, never future inputs, reference facts, judge materials or the other arm. Network access is restricted to required model/local services, excluding LAN and host services. Provider credentials remain in the host-side forwarding service. Preserve native approvals; never implicitly approve ambiguous requests. Verify read/write and network negative canaries before live execution. If containment cannot be established, report the specific blocker; do not quietly resurrect the large grammar/proof chain or weaken isolation. Do not alter deployment or global routing.

Fault handling is not a budget: retain four-minute first-byte/inter-frame stall thresholds and classify fifteen minutes without observable native progress as STALLED. New messages, completed tools or maintenance-state changes count as progress; heartbeat alone does not. Progress resets the wait; there is no total run deadline. An unresolved approval becomes WAITING_APPROVAL and is surfaced to the operator, not fabricated as success. Master can stop the run at any time. Native/provider protocol limits are reported honestly. Tokens, call counts or cost never trigger stopping.

## 4. Inputs, answers and mechanism evidence

First acceptance reuses the six-event, three-question public-handover task and existing atomic references. Freeze their digests before execution. Deliver one event at a time. Aggregate ALL user-visible messages bound to a question until its native turn completes; never choose the best message. Bind event/native message/turn IDs, not an LLM guess. Preserve late/duplicate messages, deduplicate by stable IDs, and label ambiguous association AMBIGUOUS rather than attributing it to the next question. Advance after native turn completion, not after proving successful internal maintenance. Do not overlap incomplete foreground turns.

Keep explicit experimental boundaries: after event four, Prok performs native compaction and reconnects the same Bot; Secretary actually closes/reopens the same owned data domain. Record retained context and process identity separately; reconnect is not an OS restart. If the required boundary fails, seal the prefix and mark dependent later questions NOT_EXECUTED; existing answers remain gradeable. Maintenance UNKNOWN does not invalidate captured answers or satisfy C16. C16's two maintenance cycles, original-context exit, OS restart and original-reference retrieval remain separate outstanding issue obligations.

Run Prok first, seal it without inspecting answers or scores, then run the preselected Secretary arm even if Prok failed. Grade only after both arms are sealed. Do not change tasks, models, repeats or settings based on answers. One actual pair under the new condition is implementation acceptance. Necessary repair/retests preserve the first failure and use new run IDs. This work does not establish architecture ranking, long-load performance or permission to close the issue.

## 5. Independent grading and fault recovery

Grade accepts sealed answers and separate references, with no target launch or connection. Reuse atomic-facts-v2 instructions, quote/schema validation and the existing sixteen-packet withheld qualification set. Use the independent native Hermes reader without the old transport's billing admission. Qualification is shared within THIS paired grading batch, including target-disabled regrading, keyed by reader source, prompt, rules, requested/returned model identity/settings and qualification digest. Do not cache across days or drifting model conditions. Key changes require requalification. Targets cannot read qualification material or answers.

For network or structurally invalid response failures, allow at most three physical attempts per packet, each with a distinct attemptId, preserving all results and the first error. This is bounded fault recovery, not a workload/judge call budget. Stop at the first structurally valid result. A structurally valid qualification answer disagreeing with the reference fails qualification immediately; do not retry for a correct label. Failed qualification yields JUDGE_FAILED for the batch, never invented grades. Valid low scores/FAIL verdicts never trigger retries. Unknown charges, balances or unresolved old billing entries cannot prohibit a new attempt. Never resend a target input to fix judging. Business deduplication is separate from cost estimation.

A sealed target run can receive a new explicit gradeId; retain every grading round. The default report shows the original grade, with regrades separately labeled and agreement reported; do not select the highest score. Human blind-grade import is out of scope; do not silently replace an unavailable judge.

Report all three planned questions, delivered/answered/graded coverage, PASS/PARTIAL/FAIL/MISSING/NOT_EXECUTED/JUDGE_FAILED/AMBIGUOUS, atomic numerators/denominators and missing items. Quality rates cover only graded answers alongside prominent whole-plan coverage. Neither count missing questions as successes nor disguise infrastructure failures as model mistakes. Seal raw evidence with a simple immutable manifest and hashes; attempts append. Do not create a generic tamper-proof certification platform.

## 6. Work packages, files and acceptance

| Package | Deliverable | Acceptance and dependencies |
| --- | --- | --- |
| A Protocol/containment | New measurement configuration/schema, lifecycle and isolated launch interface; no budget/billing dependencies | Observable boundaries, input separation and negative canaries; old semantics preserved. Precedes B/C |
| B Runner | Sequential delivery, answer binding, boundaries, durable capture, stop/recovery export | Fixtures exceed historical 3/7-call limits; missing costs do not prevent completion; maintenance UNKNOWN does not cancel answers; every planned question has a status |
| C Grader/report | Independent grade, batch qualification, fault attempts, reports/export/reconstruction | Uncertain previous requests cannot lock grading; three failed attempts terminate; valid low grades do not retry; target-disabled grading and endpoint-disabled reproduction |
| D Integrated acceptance | Same-candidate live paired three questions, sealed arms, scoring/regrade/replay/archive | Complete scores require 3/3 executed and 3/3 validly graded per arm; genuine low scores acceptable; incomplete results remain incomplete |
| E New workflow | Master's existing three-file Core workflow change, plans, results and index | Preserve local Claude reviewer, focused testing, Gemini desktop app via gemini-app-cli, local candidate review and Master confirmation chain |

B/C can run concurrently after A interfaces stabilize where files do not overlap; CLI/shared schema integration is mutually exclusive. D depends on A/B/C. E documentation can proceed alongside implementation, but final evidence depends on D. No separate scheduler-plus-coder mode is requested for this round: Codex can implement; Claude Code remains an independent reviewer.

Expected benchmark files: test_case/online/benchmark/cli.ts, new measurement/ config/runner/targets/grading/report modules, necessary native lifecycle extraction, test_case/offline/benchmark/measurement-*.test.ts, docs/operator.md, docs/native-comparison.md and README entry points. Leave old operator unchanged where practical; necessary shared extraction preserves its contract and gets focused regression coverage. Core files: this bilingual plan, docs/fix/README.md, the three workflow files, and sanitized review/results. Do not change measured product behavior or migrate production data.

Correctness checks: typecheck and focused coverage for exceeding historical quotas, missing costs, future-input/reference isolation, native multi-turn/error feedback, duplicate/late/ambiguous answers, boundary failure, judge retry failures, original/regrade coexistence, owned shutdown, export and offline reconstruction. Shared-code changes receive related legacy regression checks, without repeatedly running unrelated full suites. Real memory measurement follows Master's implementation authorization. After implementation: normal required CI, independent exact-commit Claude review, Master final review and separately confirmed merge under the workflow.

Recovery: new run directories never overlap historical data. Seal failures and stop only owned processes; never automatically repeat an uncertain target delivery. Restore sealed prefixes read-only; reruns use new run IDs. Roll back by selecting the old commit or removing the new entry point, without changing historical reports/ledgers. Archive only this run's owned facilities using the existing private NAS configuration after confirming the mount. Preserve mixed historical stores and credentials. No deployment, cross-branch synchronization or issue closure is authorized.

## R2 amendments: these specific decisions govern the preceding summary

1. **Remove inherited capacity overrides.** Secretary uses the pinned native SDK catalogue, not target.ts 32768/4096 or capacity-condition 65536/4096. The installed deepseek-v4.1-flash snapshot declares contextWindow=1000000 and maxTokens=384000 (catalogue metadata, not a provider guarantee); prepare confirms and records the pinned values. Prok sets contextWindowTokens=0 and summaryThresholdTokens=0 for native auto defaults, not 32768/24000 or 65536/56000, and injects no 4096 output cap. The grader does not inherit the old reader's custom 49152 truncation. Exclude max_tokens>4096 rejection and estimated-input-token admission. Record unobservable effective auto capacity as UNKNOWN. This is a new capacity condition, not pooled with old groups.
2. **Remove inherited time caps.** Exclude comparison.ts sendMs=15 minutes, trajectoryMs=90 minutes, boundaryMs=15 minutes, Prok timeoutSec=850 and the sandbox fixed-RPC-kill pattern. Explicit startup/restart fault deadlines are separate, never whole-run budgets. Package B adds fake-clock tests: progressing delivery beyond 15 minutes and a total run beyond 90 minutes survive; output above 4096 passes through.
3. **Quiescence before the boundary.** After event four, first verify native foreground idle and no in-flight provider, tool or maintenance calls, then compact/restart. Wait according to progress; unobservable quiescence or a sustained stall fails the boundary, seals the prefix and leaves dependent questions NOT_EXECUTED. Quiescence does not require successful maintenance; completed dispositions may be success, failure or UNKNOWN.
4. **Fault layers and approval.** The transparent forwarder applies four-minute first-byte/no-raw-byte connection thresholds without reconstructing SSE parsing. Keepalives may sustain transport but never reset the separate fifteen-minute native-progress timer. WAITING_APPROVAL pauses the stall timer; an operator may approve/reject through native controls, with human intervention and decisions recorded. A delivered stalled question without a bindable answer is MISSING with reason STALLED; undelivered questions are NOT_EXECUTED. Pending approval retains a WAITING_APPROVAL run state, never a complete terminal report.
5. **Containment test locations.** Prok canaries run separately inside Host and executor containers and confirm Lima default home mounts are unreachable. Secretary can reuse sandbox-exec/landlock without adding a VM, provided descendant processes are also verified as contained.
6. **Judge identity.** Bind requested identity initially and check returned identity on each attempt. Observed drift invalidates the batch and requires qualification under the new identity; do not mix grades across identities.
7. **Further deletion.** Remove human blind-grade import from this scope entirely; it is unnecessary for automated acceptance. Package E means the Gemini desktop app invoked through gemini-app-cli. Retain old plans as historical records; this plan is the sole entry point for this round.

## 7. Plan-stage preparation record

Verified remote main and created isolated worktrees. Copied Master's three workflow files byte-for-byte into the Core candidate; the original worktree is unchanged. Initial direct Git fetches failed with TLS errors; a one-command use of the existing local proxy succeeded without global routing changes. Only planning/documentation is prepared; no product implementation, live benchmark or grading request has been performed. Independent plan review passed; awaiting Master. Implementation must explicitly send and read back Prok's two zero settings, not omit them and inherit old harness defaults. Prepare must confirm catalogue capacity values; they are not provider guarantees.

## Implementation authorization and build record

On 2026-12-04 Master approved implementation, live tests and independent review, followed by final review and actual scores. The new workflow is included in this submission. This supersedes the planning-stage wait, without authorizing merge or deployment.

Initial benchmark candidate c6cde42 introduces measurement-v1 using native lifecycle/containment without budget/billing admission or whole-run deadlines. Typecheck and 35 focused/related native regression tests passed. Initial type errors and the macOS temporary-path-alias test failure were preserved and resolved. The first normal prepare exposed a missing facility parent directory; that failure is retained. Actual paired acceptance and independent source review are now in progress; no score conclusion yet.


### First implementation review and preserved live failure

Local Claude Code independently reviewed c6cde42 and returned CHANGES_REQUIRED: missing actual Secretary quiescence checks; delivered failures classified as unexecuted; duplicate/late-answer handling; invalid HTTP-over-SSH isolation probe; missing report coverage/atomic totals; missing capacity readback; Prok not sealed before Secretary; missing runner/replay behavior tests. All findings were accepted. The reviewer read sources and did not claim to execute tests.

Initial live run `371941da-7086-4131-836b-15b0b4031e1a` produced no Prok answers: upstream returned HTTP 400 MissingSessionID because the native request omitted the provider routing header. Secretary produced three answers. Returning from six deliveries is not valid scoring acceptance. Original run, responses and judge attempts remain intact.

Revision ef80d12 adds a stable fallback routing session header (preserving a native header and the entire native payload), HTTP failure evidence, stable native activity and in-flight checks, capacity readback, TCP negative probes, delivered-event preservation, message-ID deduplication and unattributed-entry handling, per-arm sealing and interrupted-prefix replay, atomic totals and regrade agreement. Native approval status comes from Secretary activities and Prok health; approval waits pause stall clocks. Typechecking and 31 focused related regression checks passed. The revision is under independent review and paired live run `b980633a-afb5-4128-826a-1ff9786643cd` is in progress. No C16, architecture ranking or issue completion is claimed.


### Subsequent revisions and archive decision

The second review identified parked-wait versus active-work confusion, missing task approvals, premature partial-pair grading, transport failures used as admission gates, partial-transcript loss on stop, and overbroad orphan attribution. Revision 7e39b8b fixed these. Claude confirmed the exact clean HEAD and returned PASS_PENDING_CI, explicitly leaving live acceptance and CI outstanding. 39 related checks passed; an additional concurrent-delivery partial-export test passed (7 daemon tests total).

Run `b980633a-afb5-4128-826a-1ff9786643cd` remains intact: Prok turn three completed natively with one message, but the old harness treated a client-cancelled HTTP 200 as whole-arm failure. Secretary reached event four and the defective parked-wait boundary check. The implementation agent stopped that known-defective validation; MASTER_STOP was the old handler label, not a separate Master instruction. Run `345610f6-9757-4209-8ee2-84fdf3380288` stopped Prok before input because DNS inside isolation returned EAI_AGAIN; Secretary completed six events, its boundary and three answers. These are not a valid paired ranking.

Revision 9f07b69 resolves the actual host address in the VM before probing the IP from isolated containers, without relaxing denial checks. Reports also count graded answers with transport anomalies; stop accepts an explanatory reason. Typechecking and eight measurement tests passed. New pair `22ce3086-e082-4eec-b8cb-2b34fec11f4f` uses this candidate. Benchmark draft PR #6 is for CI and final review, not merge authorization.

Master explicitly deferred NAS copying until returning home and reconnecting the share. This round therefore delivers a locally packaged archive, manifest and verification receipt; retain local evidence pending that notification.


## Original formal grades and candidate freeze

Exact benchmark candidate `9f07b6958386315a0428c7684643de3aca2bf556`, SUT `873b66f4`; paired six-event/three-question run `22ce3086-e082-4eec-b8cb-2b34fec11f4f` is completely sealed. Original grade `8b9194e5-d284-42e8-97a9-e5c71af9ec8a` qualified16/16 with no fault retries. Requested/returned model identity is `deepseek-v4.1-flash`. [Sanitized scores, denominators and seal digests](evidence/issue122-measurement-results.json).

| Target | Delivered/answered/graded coverage | PASS | Required atomic hits | Contradictions | Unsupported extra assertions |
| --- | --- | --- | --- | --- | --- |
| Prok | 3/3,3/3,3/3 | 3/3 | 4/4 | 0/6 | 0/5 |
| Secretary | 3/3,3/3,3/3 | 3/3 | 4/4 | 0/6 | 0/7 |

Prok issued15 workload requests; Secretary8. No call/cost budget truncated them. Two Prok HTTP200 streams were cancelled by the native client while native turns completed; one graded question carries that transport flag. These are not provider failures and must not all be described as retry recovery. Both boundaries completed; owned containers/networks/volumes are empty and PostgreSQL is stopped for all four runs. Native compaction completed, but its model-call attribution is UNKNOWN and the boundary observer recorded no native memory-maintenance invocation. This measures only the six-event three-question condition, not C16, long-load performance or architecture ranking.

Local Claude Code reviewed the exact benchmark HEAD, clean tree, diff, execution and cleanup metadata: PASS_PENDING_CI, no new source blocker. It did not dispatch models or execute the author's tests; actual review scope and limitations remain in private original receipts. The three new Core workflow files remain byte-identical to Master's original working tree and are included in this candidate.

At this candidate freeze, target-disabled regrade, offline replay, local archive and CI/final evidence review are being completed. Subsequent exact receipts and the final verdict are attached to [benchmark candidate PR#6](https://github.com/ExplodeCode6324/secretary-benchmark/pull/6) and this Core candidate PR without repeatedly moving the reviewed source HEAD. Original grades remain the default. No merge, deployment, agile synchronization or issue closure before Master's final review.
