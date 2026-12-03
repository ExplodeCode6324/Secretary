# Issue 122 native maintenance follow-up

## Scope and authorization

On 2026-12-03 Master requested fixing the remaining #122 work under the tracked workflow, with Codex coordinating coding agents and preferential use of Hermes OpenAI API, Gemini App and agy. The current work covers the missing ProkBot native formal comparison and its contemporaneous Secretary reference. Merge, deployment and issue closure remain Master decisions.

Core base: `e97d1ae0e1657d218862703a98e8a9bb228d72df`. Benchmark base: `9d3b0547584d5d67aeac824a25ceb0156d83236f`. Both branches: `codex/issue122-native-maintenance`, target `main`. The standalone benchmark's original detached checkout was preserved; new checkouts use the current remote main.

## First failure and current diagnosis

The published sixth smoke stopped with `PROKBOT_V5_MAINTENANCE_UNKNOWN` after the first delivered event. The native explicit write and reviewed Shell completed; the extractor returned an empty proposal. Second event and formal comparison were not executed. Preserve this result. The fixed Host source has separate `no-work` and failure reports; its final cleanup alone does not distinguish them. This follow-up investigates collecting that existing distinction.

## Delegation and preparation

- Host source diagnosis: agy Gemini 4 Neon XHigh. First headless invocation denied an out-of-workspace source read; its log is retained. A second invocation includes the task source and report directories.
- Adapter analysis: Hermes official `openai-api`, requested `gpt-6.2-sol`, high reasoning, a fresh named session. Report received; 25 dependency-free subtests passed. A policy test failed to load because the new checkout's SUT submodule was not initialized. The earlier strip-only probe also failed on TypeScript parameter properties. Canonical verification follows prerequisite setup.
- Test-design analysis: Gemini desktop, Task mode, UI-selected Neon, isolated directory containing only relevant source and source excerpts.
- Independent review remains separate from these contributing agents and scheduler acceptance.

No new live benchmark has been dispatched in this preparation stage.

## Plan review

Full English plan submitted on 2026-12-03 03:52:47 UTC to a fresh independent Claude session (conversation identity and raw receipts retained privately), UI verified Opus 5.5 / Extra. Readback followed the workflow interval. Requests, original responses and digests are retained privately; the R3 disposition below records the final plan result.

## Runtime source inspection

The fixed image overwrites telemetry environment variables in its local Host entry, so the initial agent proposal of enabling telemetry with Docker environment flags is not applicable. The existing local memory wrapper obtains the native memory service before enabling synthesis; that is the selected observation hook. The pinned library SHA-256 was independently verified. The dedicated guest was started for read-only image inspection; no measured workload or persistent Host was launched.

Gemini supplied a completed test-design report. Its generated source excerpt line numbers counted Unicode line separators; use actual newline-based vendor source locations in the plan. This formatting discrepancy does not indicate different source bytes.

## Preparation validation

Canonical targeted baseline: 34/34 tests passed after initialization. The first canonical attempt had 25 passing subtests and two module-load failures because the pinned Pi submodule was absent. GitHub clone first failed with an HTTP/2 framing error; its automatic retry and a reference-based remote retry stalled. Those logs are retained. Using the already-present local repository completed checkout of the exact pinned `16787ad5b2dc748047f314ca1bfe7708f30f54f3` without changing the pin.

Core docs check initially reported four missing Pi README links for the same uninitialized submodule. After exact local initialization, documentation and localization checks passed (752 Markdown files, 7,343 links).

Historical sixth-smoke replay with both target and judge disabled reproduced the original JSON and Markdown byte for byte. SHA-256: JSON `1e3e60b4b1dba84bec33a225093e42ed167ef022d9d88d501b37a88463775e66`; Markdown `74aff97297bce1392c212b929241939d069791f688eeb4099e35e7bc5616daeb`. Status remains INCOMPLETE.

## Plan R1 disposition

Independent review returned CHANGES_REQUIRED after inspecting public pinned sources. It confirmed the diagnosis and asked for complete instance attachment/readback, strict single-source/count matching, v5-family parity, and offline reproduction before implementation retests. All concrete controls were incorporated in both plans; the current Master repair authorization remains controlling. A blanket historical no-repeat or new per-run permission gate was not reinstated. Full R2 submitted to the same Opus 5.5 Extra session at 04:09 UTC.

The first browser readback encountered a detached debugger and blank tab; reopening the same existing conversation through the native Chrome UI recovered the completed response. No replacement reviewer was used.

## Coding allocation adjustment

Master explicitly reassigned the high-complexity runtime package to Hermes OpenAI API `gpt-6-astra`. agy's Opus 5.5 High session delivered source-verified interface preparation only, without source changes. Its material is handed to a fresh Hermes package-A session. The adapter remains with Hermes `gpt-6.2-sol`; Gemini App owns targeted regressions; agy Gemini Neon prepares integration orchestration; the scheduler executes host checks when headless command access is unavailable.

Full unmodified benchmark baseline `npm run verify` passed: 453 tests, 0 failures, 0 skipped, exit 0. The pinned isolated ProkBot runtime verified before observer implementation; its legacy runtime digest is `2828cf7204b61f7dff9f1d828ee72f63dbb2e554de6672f08f5ff910c0b77762`.

R2 accepted the source-binding, readiness, parity and retest resolutions, then requested a distinct v6 frozen rule object to avoid contradictory legacy text. Both plans now specify that small object and its explicit policy classification; old v5 policy files remain unchanged. R3 was submitted in the same dedicated review session.

Independent Opus 5.5 Extra R3 returned **PASS** for the complete R2 plan plus the exact frozen-rule addition. Read back after the prescribed ten-minute interval at 04:31 UTC. The reviewer explicitly accepted current repair-authorized retests with reproduced implementation faults. Implementation packages A and B are now dispatched under Master's current authorization; coding allocation follows Master's later explicit change to Hermes gpt-6-astra for A.


## Package A delivery

Hermes OpenAI API `gpt-6-astra` delivered the observer/runtime package. Its 18 observer/daemon tests and 11 existing runtime regressions passed. A real isolated Host start and same-Bot restart both returned attached/observed readiness with the pinned native library digest unchanged; the owned facility was removed successfully. Native empty/failure synthesis completion remains pending the normal CLI fixture. Shared-worktree typecheck first failures occurred in B-owned files under active development; logs are retained for integration follow-up. This is package evidence, not independent review or full integration acceptance.


## First normal CLI integration failure

The loopback v6 smoke completed event 1 with an actual bound native `no-work` report and `EMPTY_PROPOSAL_COMPLETED`, separately preserving its explicit write and Shell evidence. During Host restart, a native temporal extraction with an empty `newEvidence` array reached the broker before the adapter recorded its restart marker. The first failure was `PROKBOT_V5_HOST_CHANGED`; execution remains INCOMPLETE (one of two events). Its original snapshots, manifest and failure are retained privately with hashes. This establishes first-event native completion only. The adapter ordering and fixture handling of the real temporal request are being corrected before a fresh rehearsal. No external target or judge model calls occurred.


The corrected normal CLI negative fixture passed on its first host execution: one valid proposal tried to remove the actual explicit fact, followed by one approved verifier; native applySynthesis returned `invalid-output`. The bound native report classified as `NATIVE_FAILED`, no event was acknowledged and no second input was delivered. The explicit fact and memory files remained intact. Export and original JSON/Markdown replay with target/judge disabled were byte-identical. The expected experiment result is INCOMPLETE; the negative-control test itself passed. No external model calls.


The first formal-shaped rehearsal executed all six events but failed export with `PROKBOT_V6_RESTART_MEMORY_DIFFERS`. The scheduler launched it while B was revising boundary/archive handling: its running evaluator used the earlier boundary format, while export loaded the newly required temporal-quiescence proof. This is a scheduler integration-order error; the run and first export failure are retained, with no report repair or relaxed validation. Repeat the complete fixture only after the implementation stabilizes. It is not counted as a passing formal rehearsal.


## Restart correction and integrated controls

The restart transition now reserves its observation before native background probes can enter the shared sample queue. It validates the new Host identity, then releases every original probe. A genuine clock-only review uses the existing extraction allocation and its own native completion witness; the next input waits out the existing exclusion interval within the original boundary deadline. Runtime source diagnosis by Hermes `gpt-6-astra` independently confirmed that readiness can finish while this broker witness waits; no native runtime algorithm change was needed.

The fresh corrected smoke passed both events, including two empty current-event proposals, one separate native clock-only review, explicit write/recall and real Shell. Export and both-disabled replay passed. Related adapter regressions passed 67/67, real smoke/formal freeze parity 2/2, and Gemini's additional regression controls 5/5. Full verification and fresh formal/failure/v5 controls are in progress.

agy Gemini Neon delivered private orchestration using the existing CLI. Its initial read-directory and headless shell permission failures were retained; host execution by the scheduler passed its offline self-check and fresh read-only catalogue/quota/runtime preflight plus isolated Hermes reader loopback. No measured model experiment was dispatched by these checks.


The fresh stable-code formal-shaped fixture passed all six events and three fixture-graded questions, empty completion before and after the event-four restart, target-disabled diagnostic grading, and byte-identical dual-disabled replay. The corrected native invalid-output control also passed again on this code. Both runs used only the loopback carrier and fixture judge; their scripted answers are not memory-performance evidence. Core documentation/localization checks passed (752 Markdown files, 7,345 links, 127 sources, 381 localized pages, 757 translation units).

A preparation-only live freeze probe correctly refused the still-dirty development checkout. It made no model call; live freezes will use the clean candidate commit after verification.


The v5 empty-at-recall native control also passed: the old condition remains INCOMPLETE with UNKNOWN, despite an empty proposal and preserved explicit fact. Its export and offline replay passed without invoking either external model endpoint.

The first integrated full-suite invocation started before committing the candidate. It exposed the unchanged clean-checkout and frozen-harness guards in live-admission/regrade tests. Source fingerprints remained unchanged during the run. Preserve the complete first log, inspect every failure, then run the full suite again on the clean candidate commit; do not weaken the guards or assertions. This invocation is not a passing full verification.


The first full invocation finished with 484 tests: 471 passed, 13 failed, none skipped. Eleven failures hit live-admission/regrade source checks; two additional Stage C freezes hit their unchanged clean-source prerequisite. The source fingerprints were unchanged for the entire run. The known 116-byte generated failure-fixture artifact was copied, hash/readback-verified and removed from the checkout; no implementation files changed. The unchanged candidate was committed as benchmark `b6022a36bbd9bfde55e7ddfb7e597fee7783eb0c`. A fresh full verification started from its clean checkout.


Clean-candidate full verification passed on `b6022a36bbd9bfde55e7ddfb7e597fee7783eb0c`: **484/484 tests, zero failures/cancellations/skips**, exit 0, 1,918.640 seconds. All 273 captured source/test fingerprints remained unchanged. Every first-run failed test passed without source or assertion changes. The generated fixture artifact was separately retained and verified before removal; the execution checkout is clean. The v6 smoke freeze passed on the same commit with the preselected contemporaneous Secretary condition. No live model call preceded these checks.


## First live v6 smoke

The fresh smoke used implementation `b6022a36bbd9bfde55e7ddfb7e597fee7783eb0c` after full verification. Fresh metadata immediately before dispatch matched the frozen catalogue and base tariff. Its first main-chat response returned HTTP 200 and model alias `deepseek-v4.1-flash`, with one `SendToUser` call containing only `content`. The actual native tool declaration requires `type`; the unchanged v5-family argument validator stopped the group with `PROKBOT_V5_UNSCOPED_DELIVERY` before release. Smoke coverage is INCOMPLETE 0/2, no native maintenance result, no formal questions and no judge calls. No Secretary run was dispatched. The original response, source schema and first failure are retained privately; export and dual-disabled byte-identical replay passed. Hermes `gpt-6-astra` is checking the pinned Host validation/handler path before attributing this result to the model or adapter. No replacement has been dispatched.


Hermes `gpt-6-astra` completed the native diagnosis. The actual required-type schema, native parsing wrapper and handler were executed as verbatim pinned closures with inert effect boundaries, then repeated with the image's actual installed recovered common factory. Both reject the exact archived arguments with `ToolCallArgParseError: type: Required` before interaction or send; an independent valid-text control reaches only the delivery sentinel. Zero model calls and real deliveries. The initial whole-library diagnostic failed on missing `tree-sitter`; it is retained separately. The benchmark refusal matches its frozen argument contract. Native per-tool error feedback could permit later self-correction, while this benchmark condition stops at admission; changing that policy would be a different condition. No production change is indicated by this input.


Implementation draft: [benchmark PR #5](https://github.com/ExplodeCode6324/secretary-benchmark/pull/5), exact HEAD `b6022a36bbd9bfde55e7ddfb7e597fee7783eb0c`, target main. This records a tested observability repair and an incomplete real smoke, not completed native formal qualification. CI and independent current-HEAD review are pending.


## Implementation review R1 correction

The [independent R1 review](https://github.com/ExplodeCode6324/secretary-benchmark/pull/5#issuecomment-7370112943) verified the exact original heads and independently passed 49 targeted tests plus TypeScript checking. It requested that the already implemented restart clock-review rule be explicit in the frozen v6 policy. Benchmark follow-up `c3a9a6a8866d936743d6fa4f47bb2a1ec1b1c1d5` changes that policy and its documentation only. A due post-restart review requires delivered `changes:[]`, matching same-Host/Bot native `no-work`, successful finish, matching counts, advanced refresh and unchanged facts within the existing allocation/deadline and 15-second exclusion interval. Missing proof stops with `PROKBOT_V6_RESTART_MEMORY_UNOBSERVED`; an earlier broker failure keeps its original reason. Clock reviews never count as user-event completion. Rejected nonempty verification remains UNKNOWN only for strictly parsed boolean `approved:false`; malformed verifier output with a bound native rejection is NATIVE_FAILED.

The follow-up passed 43 targeted tests, smoke/formal freeze parity 2/2 and TypeScript checking. Runtime logic and old v5 policy are unchanged. The first live smoke and full 484-test run remain attributed to `b6022a3`; the amended policy requires a new freeze for any later run. The separate runtime-dependent parity command is now documented. The optional restart-stop archive consistency enhancement is deferred because it cannot grant false completion credit. The difference between native invalid-tool feedback and the experiment's terminal admission rule is being checked against the Secretary reference before another experiment condition is selected.

[Current exact-HEAD review and CI receipts](https://github.com/ExplodeCode6324/Secretary/pull/142#issuecomment-7370171951) are maintained on the PR after this document is frozen. Master final sign-off, any additional experiment scope, merge and issue closure remain distinct decisions.


## v7 continuation authorization and plan review

Master authorized the native-error-feedback repair, continued construction and testing, independent Claude review, PR/CI and final Master review. The full original goal remains the native comparison and contemporaneous Secretary reference; merge, deployment and issue closure remain separate. Independent Opus 5.5 Extra R1 required an actual first-failure admission regression and full inheritance of v6 maintenance checks, including report/regrade tamper rejection. Both were added to the bilingual plan. R2 returned PASS, read back at 09:39 UTC on 2026-12-03. Implementation now proceeds with runtime and integration plumbing split between coding agents; source acceptance and live qualification are still pending.

## Optional Grok parameter probe

Master redirected the optional test to the existing OpenCode API with Grok. Official OpenAI executor dispatches had returned credit exhaustion before processing. The first Grok request then received HTTP 400 MissingSessionID at the gateway; this first failure is retained. The corrected diagnostic added the required OpenCode session header and explicit client User-Agent and preserved the request body byte-for-byte (SHA256 ab25fe9fff87b03d2b500026a3b1aeda436e1b852b92180e60cb8e6f3ebe28a3). One effective Responses API request returned model alias grok-4.7, completed, and one actual SendToUser function call with type=text and nonempty content. No tool executed. Required native parameters were complete in this synthetic probe. Scheduler independently read the raw response and verified the unchanged request bytes. This used a direct diagnostic client with the existing Hermes OpenCode credential, not a measured Hermes CLI tool turn. It is not a same-prompt DeepSeek comparison, a causal explanation of the omission, or memory-performance evidence, and it remains outside the frozen v7 workload and acceptance gates.

## v7 integrated candidate and native feedback controls

The scheduler accepted packages A and B and committed benchmark `2c0d79cf1d1a1e342717c068431f5c7c18dd5625`. The hard runtime package used `gpt-6-astra`; after the requested Hermes official-API dispatch returned credit exhaustion before processing, the same model ran through the internal execution agent. agy Gemini 4 Neon XHigh supplied condition/archive/report plumbing and private integration staging. Package A passed 54 targeted tests; the integrated focused suite passed 98/98 and TypeScript checking. First failures in the new fixtures were retained and corrected (snapshot aliasing, macOS temporary-path alias, missing synthetic manifest/usage fields and sandboxed process/socket restrictions); the positive regrade assertion still requires reaching the disabled-judge gate.

On that clean candidate, the exact original v6 raw-response/arguments digests were rechecked through normal archived parsing and full admission: v7 accepts only `NATIVE_INVALID_SEND_MISSING_TYPE`, while v6 still refuses `PROKBOT_V5_UNSCOPED_DELIVERY`. Original bytes are unchanged. Broker controls passed for persistent invalid calls, trajectory abort, mixed/unknown/unsafe calls and incomplete/missing-usage responses.

The real unmodified Host recovery rehearsal passed on its first execution: two events, six main-chat calls, one actual missing-type error bound to its original call, explicit memory write, same-Bot restart/recall and byte-identical dual-disabled replay. The separate persistent-invalid rehearsal also passed: three admitted calls and three native error receipts, followed by the unchanged allowance stop; the refused fourth inbound request made no fourth provider dispatch. These are scripted mechanism controls with zero external model calls, not model self-correction or memory-performance measurements. Both v6 and v7 smoke/formal runtime freeze parity passed (4/4), preserving prior workload/context/output/maintenance invariants. Full clean-candidate verification and the remaining formal/export controls are in progress.

All seven tracked v7 native control modes then passed, including invalid/unsafe sibling ordering and the old v6 refusal control. The first final-candidate historical replay passed v5 but refused the original v6 bundle with `PROKBOT_V6_FROZEN_MEMORY_POLICY_DIFFERS`. Diagnosis confirmed that `c3a9a6a` changed only policy documentation after the original `b6022a3` run. The retained archive is intact. A compact compatibility repair is being built in a separate checkout so the running candidate suite and native formal fixture keep stable source bytes: recognize the exact known v6 producer, implementation map and frozen policy, retain all archive validation, and keep current-policy requirements for v7 and new live admission. No original report or policy file is rewritten.

The formal-shaped native recovery fixture passed all six events and three fixture-graded questions, including one genuine original-call missing-type result, native maintenance across restart, diagnostic grading on a separate copied bundle, and byte-identical dual-disabled replay. Real exported smoke/formal bundles passed both tamper controls: altered maintenance/feedback metadata and condition downgrade are rejected by report and target-disabled regrade before any judge dispatch. These remain loopback correctness controls with zero external model calls. agy's first attempt to launch the formal fixture was denied by its approval layer before execution; Master explicitly authorized the scheduler's local execution, which then passed.

The historical compatibility follow-up passed TypeScript checking and 99 targeted tests in its isolated checkout. Actual sealed v5/v6 original reports reproduced all four JSON/Markdown files byte-for-byte; original bundles and frozen v5/v6/v7 policy files remain unchanged. It recognizes the exact historical v6 producer, full frozen implementation map and known policy digest at archive validation, while preserving the full native evidence checks and strict current-policy live smoke admission. The preliminary typecheck failed only because the separate checkout's nested SUT clone was unfinished; the final pinned local setup and retest passed. No assertion was relaxed.

Full clean-candidate verification on `2c0d79cf1d1a1e342717c068431f5c7c18dd5625` passed **498/498 tests, zero failures/cancellations/skips**, exit 0, in 1,852.103 seconds. All 290 source/document/test fingerprints remained unchanged. The known 116-byte generated Stage C failure-fixture artifact was copied and hash/readback-verified before removal. The final archive-compatibility candidate `2553318d48d2dff5e191a119ffea7e99a7e319bd` has separate 99-test evidence and is undergoing its own full clean verification and exact-HEAD CI. Current final CI, live comparison and independent review results are maintained at the fixed receipt linked above after this documentation is frozen.
