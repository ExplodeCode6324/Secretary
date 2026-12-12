# Issue #144: World / original Log recall and ordinary maintenance plan

[中文](fix_20261212_issue144_world_log_recall.md) · [Issue](https://github.com/ExplodeCode6324/Secretary/issues/144) · [Inventory](evidence/issue144-world-log-recall/inventory.md) · [Requirement snapshot](evidence/issue144-world-log-recall/issue-snapshot.md)

## 1. Baseline, authorization and delivery

On December 12, 2026, Master appointed Codex as scheduler for `ExplodeCode6324/Secretary`, branch `codex/issue144-world-log-recall`, target `main`. Product baseline: `14c8b8d6934c2e8e50de2d69e3694812c827868c`, verified against remote main with ls-remote. An earlier fetch failed with an HTTP2 framing error; this is an environment observation, not a product-test failure. Issues #146/#123/#124/#147 were checked live and are closed.

The current local AGENTS.md and all workflows were copied unchanged and committed as `8be8e4d`, including the previously untracked agent registry. The original checkout remains untouched. Rebases/merges must preserve these new workflow files rather than restore remote older versions.

**This turn produces the bilingual plan and an independent local Claude Code plan review, then waits for Master's confirmation. No product implementation or product online tests before that confirmation.** Master's task-specific delegation overrides the general executor registry: Codex personally or a fresh GPT-6 Astra session handles complex work; appropriate-model subagents handle peripheral testing, evidence and documentation. The reviewer does not schedule or implement.

**Master additionally states that incomplete benchmark infrastructure means a full benchmark pass is not required.** Focused correctness, isolated PostgreSQL and affected online trajectories verify program behavior and memory usefulness. A full benchmark is explicitly non-gating/not run or infrastructure-blocked, without any claim of complete capability validation. Plan approval covers the implementation, focused tests and documentation below, but not merging, deployment, agile synchronization, issue closure or deletion of other work branches. Implementation review binds the exact candidate HEAD and precedes Master's final review.

## 2. Outcome and exclusions

Main on-demand/automatic recall, ordinary Consciousness maintenance and future #145 share World/original-Log identity, deterministic enumeration, original reads and lexical recall. Both normal Main and ordinary maintenance must actually read and correctly use sources; an API, search snippet or successful Main answer cannot substitute for maintenance acceptance.

Reuse journal/CAS/Core authority, rebuildable PG indexes, #123 request/observation contracts, #124 sourced state updates and #147 complete-cycle publication. Exclude vectors, another authority/state writer, #145 periodic scheduling, full benchmark/cross-system competition, whole-history migration and deployment. Preserve concrete remaining lexical failures for #130 rather than claim they are solved.

## 3. Verified starting points

1. `memory-search.ts` uses whole-string ILIKE with pg_trgm and reverse event-time order. `readLog` reuses searchDocument, so Task result/feedback reads return summaries rather than typed detail_ref originals. Without an event ID it lists only the latest 20 events.
2. Store already exposes eventById/eventsSince; event sequence and journal transaction sequence are different coordinates. World has aliases, Han bigrams, validity/conflict metadata and a separate pending view, but browse and recall do not share all predicates/filters.
3. Main already separates a stable system from dynamic host-turn-context and persists recall_ref. Automatic recall is World-only. Repository defaults are profile on and recall shadow; off currently still computes. Deployment configuration has not been inspected and is not inferred from defaults.
4. Ordinary maintenance freezes current main.message delta and runtime Task summaries. It lacks shared access to effective World, original Task details and relevant older originals. #147 source_event_ids and complete-cycle proofs certify specific raw-message coverage/exit; supplemental retrieved context must not silently expand that proof.
5. Public #122 trace mappings are located, while selected private rows still need verification. Weak-source ambiguity, harness attribution and C16 retained originals limit those historical results; an aggregate score is not a diagnosed retrieval cause.

## 4. Shared source contract and minimal design

### 4.1 References, reading and enumeration

Extract a small shared source layer only where it removes duplication (proposed `memory-sources.ts`) over current memory-search/World implementations, with internal list/read/search. Extend existing Main memory_search/memory_read compatibly and add memory_list if needed; host maintenance calls the same implementation. Retain current arguments. A filter unsupported by a selected source is rejected or explicitly marked unsupported, never silently ignored.

Return stable references (domain, source kind, event_id or fact_id, revision, original-event relationships, body hash and offsets), time, scope/task/item associations, provenance, validity/replacement/retraction/conflicts. Pending candidates require explicit selection and remain separate from committed current facts. Historical evidence is readable but not current authority. Task output retains Task attribution. Follow authenticated World evidence or the frozen event's typed Task detail_ref, never arbitrary model-supplied CAS/file paths. Only authorized, supported attachment formats are readable; metadata does not imply that binary contents were inspected.

Enumerate Log in ascending event sequence with stable event ID tie-breaking; support half-open time ranges, event kinds and scope/task filters, returning queried bounds and continuation. Freeze domain, filter digest, upper event sequence, corresponding journal watermark and contract version on the first page. Validate cursor format/domain/filter/version; advance from the last scanned position even when a page has no matching items. Appends do not shift the frozen upper bound; a new range can follow completion. World pages use an existing snapshot/fact revision for deterministic paging and expose current validity at read time so corrections/retractions during paging/restart are not hidden behind a frozen snapshot. Enumeration and stable original reads work without PG, independently of consciousness-derived keywords, and are reusable by #145.

Use separate completeness fields for no hit, not configured, index lag, partial hits, timeout, unavailable source and sliced/truncated originals. Report the watermark actually queried, source upper bound, returned/skipped/unread range and next_cursor/next_offset. Missing CAS, withdrawn source, no match and unsupported format are distinct. One failed source does not erase other successful results or imply absent history. Per-page/tool output capacity supports continuation; no hidden aggregate page/call/cost/duration quota.

### 4.2 Lexical retrieval

Prefer the existing PG trigram/chunk index with explicit exact and lexical modes. Preserve escaped raw ILIKE for identifiers, code and exact names. Lexical mode deterministically normalizes Unicode/case/whitespace and handles phrases, term coverage, Han bigrams and entity aliases. Prefer complete phrases/high coverage; time is a legitimate filter and deterministic tie-break, not a substitute for authority. Reuse World's token/alias machinery; enabling native PostgreSQL FTS is not evidence of Chinese quality. WP2 validates actual PG queries and confirmed failures before freezing a query policy. If needed, add only rebuildable derived columns/indexes and a policy version, without changing journal authority.

Keep original text and normalized offset mapping for verifiable snippets/expansion. Cover terms spanning chunks, Unicode and long originals. Associate input/main-message, TaskResult/Feedback and summary/original pairs by identity without collapsing independent evidence; derivative repetition must not displace key originals. Expand correction/replacement relations both ways. Neighbor expansion stays within the authorized domain/filter scope. World current/history/pending predicates become consistent.

### 4.3 Main and final requests

Update normal tools/instructions so continuing prior work, previous decisions, historical constraints and potentially changed state cue retrieval judgment. Sufficient valid resident evidence may be used directly. Empty results permit reasonable reformulation/relaxation, not a conclusive claim that history never existed. Automatic recall uses current input and linked sources, without a new per-turn model classifier; candidates may include World and Log, with originals read when needed.

Reuse `SECRETARY_WORLD_RECALL=off|shadow|on` for shared automatic recall: off performs no query/injection and records non-triggering; shadow queries and records without injecting; on supplies dynamic host context. Keep the existing default shadow. Acceptance explicitly uses on for actual injection and separately checks shadow plus proactive querying; profile remains independent. Record selection/skips/final requests; do not change deployment in this task.

Keep fixed policy/tool schemas separate from dynamic sources through the existing provider-supported carrier, preserving true history and tool-call groups. Deterministically serialize unchanged profile/scope material; no diagnostic counters, bookkeeping revisions or timestamps in the static prefix. Necessary semantic changes enter immediately. Cover both normal frozen snapshots and compatibility/reassembly/recovery paths. When a request window is insufficient, expose continuations rather than silently omit necessary sources.

### 4.4 Ordinary maintenance and recovery

Integrate through normal `maintainIfNeeded → maintain → summary → extraction/merge → complete-cycle publication`. Selection includes current raw messages/Task originals, effective World associated with relevant items/entities and needed older original ranges. Use actual delta associations, stable item identity, World evidence and explicit scope/task/time bounds; do not rely solely on keywords from existing summaries. Resumable enumeration discovers historical material missing from consciousness within the selected ranges, then relevant originals are read. Do not mechanically scan both stores or all history every round.

Persist supplemental selection bounds, enumeration/slice progress, stable references and hashes in the existing CompactionJob/maintenance stages. Freeze necessary material before summarizing and use existing segmentation when one request cannot fit it. Separate (1) raw main.message coverage/exit proofs, (2) supplemental read-only context and (3) legitimate original support for state mutations. Supplemental reading does not expand covered_event_sequence, prove extraction completion or grant write authority. If required sources are unavailable, retain a truthful unfinished/retry state; optional failures remain visible rather than pretending that a missing necessary correction was incorporated.

Summary/extraction preserves source, validity and correction semantics. Before publication, revalidate current World state, #124 item/commitment revisions, Settings and source withdrawals. Stale candidates cannot undo newer correction/cancellation, and reading old evidence does not manufacture activity. Needed changes use the existing #146/#124 admission/delta path, never a second writer. Reuse #147 persisted stages, complete publication and exit eligibility; restart avoids duplicate computation/merge of successful stages. Reads alone do not complete maintenance. Explicitly support pre-144 in-flight records: either finish their documented old contract or rebuild the necessary selection stage, without fabricated evidence that supplements were read.

### 4.5 Read-only observation and permissions

Extend #123's versioned diagnostics DTO/API with effective modes/trigger reason, query identity/range, hit references, original expansion offsets/status, index watermark, World revision, actual injected request evidence and maintenance-stage links. Reuse recall_ref, request evidence and event records, adding the smallest read receipt only if needed. Diagnostics reads existing evidence; it does not search, rebuild indexes, call models or advance state. Store bounded metadata/references rather than unbounded duplicate bodies. Observed reading and evaluated correct use are separate.

Only Main/host maintenance owns these interfaces. Neither Task default nor strict receives World/Log query proxies, tools or credentials. Main-selected Task materials preserve provenance and necessary scope. Regress #146 direct/indirect isolation and owner-only diagnostics; new APIs cannot become a bypass.

### 4.6 Explicit contracts after first review (superseding ambiguities above)

**F1: Supplemental context is not constraint authority.** Introduce a labelled `supplemental_context` carrier whose entries carry source ref, role, status, selection reason, independent hash and slice progress. It is independently paged/segmented, never placed in today's unsplit `plan.extra`, and never mixed into raw `sources`, `source_hash`, covered IDs, sourceTime or activity time. Existing Task summaries/notifications in plan.extra likewise cannot authorize constraint edits merely because they contain the quoted text. Replace summary.ts's quote-only check with reference/authority validation, preserving the legitimate existing main.message path. Bump SUMMARY_POLICY; persist supplement policy/hash/progress and do not reselect live data on retry.

| Supplemental source | May support Consciousness constraint changes? | Required evidence / limits |
| --- | --- | --- |
| Current committed MASTER-source World fact | Yes, only for explicitly evidenced statement/correction/retraction in its scope | Fact ID/revision and active original evidence IDs; revalidate current fact/evidence at publication and record authorizing ref; a fact cannot authorize a retraction it does not express |
| Authenticated original Master event | Yes, only for explicit valid statement/correction/retraction | Original event ID/hash, quote, target/scope and semantic time; superseded/withdrawn old text cannot undo current facts |
| MODEL_INFERENCE, TASK_REPORT, Task summaries, ordinary third-party material | No | Labelled background only; quote matching never authorizes constraint mutation |
| Pending, superseded, withdrawn, or unavailable-evidence World/Log | No | Historical/status visibility when requested, never current constraint authority |

This governs the existing Consciousness merge, not World writes. Add a fixture for every allowed/forbidden class, including corrected World versus stale summary and matching Task/inference/pending/invalid quotes that must not retract constraints.

When necessary supplements exceed a request window, persist unread bounds and continue with slices outside fixed extra. The existing 64-segment limit cannot become an aggregate work quota: when needed, convert it into a resumable batch boundary under the same job/cycle, retaining next position and completed candidate. Do not grant complete publication/exit before all necessary batches finish. If an indivisible required unit cannot fit, report capacity-blocked/unfinished rather than discard it and claim success. Defer and label oversized optional context without blocking otherwise completable maintenance. Test multiple pages/batches, optional oversize, unavailable required content, and recovery without duplicate merge.

**F2: Ordinary maintenance reads World only.** In this issue it writes working memory solely through existing Consciousness/commitment merges. It gains no World proposal/commit caller and submits no World corrections. A suspected World inconsistency remains a sourced deferred finding for existing Main/Master judgment; it does not automatically invoke that path or introduce scheduling. Main's existing #146 writing stays unchanged. Earlier references to #146/#124 mean legitimate Main routes and existing state merges, not new maintenance write authority.

**F3: World resumable snapshots do not yet exist and must be implemented.** Current filter+last-ID browse and the process-local worldSnapshot cache do not meet the contract. WP1 adds cursor contract/query-policy versions, domain/genesis identity, filter digest, fixed journal transaction watermark, frozen as_of and last ID. Reconstruct fact versions and membership at that watermark from existing history/projection frames; creation sequence plus present-day state is not a historical snapshot. Store.firstSequence can exclude facts created after the watermark. Evaluate temporal validity at frozen as_of and page by ID. Corrections/retractions do not change membership, but each row separately reports current status/revision so obsolete content cannot masquerade as current authority. Exclude later-created facts and return the upper bound for a subsequent range. Reject old cursors after policy/genesis change or when their historical watermark cannot be reconstructed; request a new range rather than silently skipping. Test valid_to crossing between pages, a new smaller-ID fact, correction, retraction and restart. Log scans by sequence then filters occurred_at; time need not be monotonic with sequence.

**F4: Original bodies and searchable-content inventory.** Check withdrawal for input.accepted and attachment-associated main.message via assertActiveSourceEvents/withdrawnSource. Return identity/status without body or private payload metadata after withdrawal. Remove the unconditional raw-payload fallback when searchDocument is null. Label host-turn-context, tool projections and summaries derived and link originals; do not count them as independent originals. Report retired Task output separately from missing CAS.

Index authenticated, non-withdrawn Master input text, final public replies, readable original TaskResult/Feedback typed detail_ref text, notification bodies, and legitimate readable text/inspected descriptions already supplied by existing attachment handling. Unexpanded binary attachments provide locator metadata only, not content hits. Keep Task summary as a separate related field, not a replacement for detail body; associate TaskResult/Feedback duplicates. Exclude derived host injections from independent-original indexing. Bump SEARCH_POLICY and use the existing rebuild path, exposing insufficient policy/coverage until caught up. Add tests for detail-only keywords, no leaked withdrawn indexed content, withdrawn attachment main.message, derived host injection, readable/unreadable attachments/notifications, and retired Tasks.

**Nonblocking implementation decisions are also included in acceptance.**

- memoryToolResult preserves source/status and usable continuation for combined facts/logs, an oversized single fact and World pages; do not replace the entire result with an unresumable capacity error. If memory_list is added, include it in failure-action/environment read-only allowlists and activity labels.
- Run asynchronous automatic Log selection in Main orchestration and freeze it before prompt snapshot commit. Replay/reassembly reuses persisted recall_ref without querying again. A new semantic Settings request may select and freeze new material, but recovery of the same request reuses its evidence.
- Freeze supplements before building the summary plan, and keep them out of the version-1 cycle manifest/hash. Test pre-144 jobs with/without progress_ref, final_candidate_ref, pending extraction, TERMINAL_FAILED and restoreMaintenanceCycles legacy owners. Explicitly retain the old contract or rebuild selection without changing the same cycle's identity or fabricating source proof.
- Include Settings fullMemoryRefresh in affected regressions. Preserve its full-refresh contract while reusing shared reads and the supplemental carrier; Settings cannot bypass provenance/constraint authority. Do not add another selector/state writer. Serialize integration of its shared summary/schema files with ordinary maintenance.

## 5. Work packages, owners and dependencies

| Package | Owner / files | Deliverable and acceptance | Ordering |
| --- | --- | --- | --- |
| WP0 plan/workflow | Codex scheduler, Sol static inventory, independent Claude Code | Workflow commit, bilingual plan, review rounds, Master's implementation decision | Current stage, no product coding |
| WP1 source contract | Codex or GPT-6 Astra; minimal memory-search/world/world-recall/store interfaces and source schemas | Typed stable read/list, status/cursor, shared World predicates, Task originals, no Task bypass; focused fixtures | First after approval; shared schemas serialized |
| WP2 lexical retrieval | Codex or GPT-6 Astra; memory-search/world-recall, PG schema | Exact/lexical, Chinese/multi-term relevance, duplicate/correction links, rebuild/partial states; actual PG evidence | After WP1; mutually exclusive with WP3 edits to world-recall |
| WP3 Main | Codex or GPT-6 Astra; main-tools/main-system/main-loop/context-assembly/instructions | Three modes, normal proactive/automatic dual-source recall, originals, stable actual requests | After WP2; parallel with WP4 only outside shared files |
| WP4 ordinary maintenance | Codex or GPT-6 Astra; minimal memory-summary/summary/cycle/recovery/state adapters | Actual dual-source use, supplemental-source separation, paged recovery, complete-cycle and exit regressions | After WP2; same owner integrates schema changes serially |
| WP5 diagnostics/test material | Sol for mechanical DTO/fixtures/evidence; Codex for complex permission/consistency logic | Versioned read-only observation, six failure distinctions, source/request linkage, regressions | Fixture preparation after WP1; final wiring after WP3/4 |
| WP6 verification/docs | Fresh Sol session runs tests/online/evidence; fresh Luna/Sol session documents; Codex aggregates | Matrix below, first failures/retests/gaps, docs:check, candidate; independent Claude implementation review | Freeze candidate after WP1–5; docs can parallelize after contracts stabilize |

Each delegated package uses a fresh session. After dispatch, the scheduler waits under the new workflow rather than duplicating its work or opening unrelated investigations. Independent parallel packages are dispatched together before waiting. When Codex personally implements complex work, record the executor role; when using Astra, explicitly select `gpt-6-astra`. Peripheral default is `gpt-6.2-sol`; text/link housekeeping may use `gpt-6-luna`, never reclassifying permission/source/maintenance correctness as peripheral. The reviewer remains independent local Claude Code.

## 6. Acceptance and focused testing

| Slice | Observable passing conditions | Evidence |
| --- | --- | --- |
| Dual-source reads/enumeration | List/read without PG; same frozen range across append/restart without skips/duplicates; time/kind/scope/task filters; reject cross-domain/changed-filter cursors; Task details and separate World states | New offline/issue144 plus issue21/112; missing CAS, Unicode slicing, empty matching pages, time boundaries |
| Lexical quality | Keep exact code/IDs; Chinese aliases/rewordings, terms/phrases, cross-chunk originals; old valid constraints survive newer paraphrases | Owned disposable PG, expected event/fact IDs and explanations, retained pre-fix failures; residual semantic gaps for #130 |
| Normal Main use | Independently observe trigger, hits, original read and correct answer/action; corrected World/stale summaries, Log-only details, natural continuation and old constraints; resident/unrelated/nonexistent controls | Actual normal-entry online cases; fixture off/shadow/on; on primary cases and a shadow proactive-query live case; final provider payload |
| Independent ordinary maintenance | Normal maintenance uses effective World, current originals and needed older Log; published result preserves corrections/valid constraints; enumerate history despite unavailable index; subsequent Main uses result correctly | Normal enqueue/summary/extraction/merge; read receipts, model input, published output, cycle proof and subsequent requests; no hand-written consciousness |
| Recovery/cycle boundaries | Interrupt selection/slicing, extraction after successful summary, and before merge; preserve newer corrections/Settings/withdrawals; supplemental reads do not grant exit; qualified originals exit only after complete publication and remain readable | Focused fixtures plus one same-domain cross-process online recovery trajectory; #147 stage/exit regressions; explicitly retain untested manual UI/platform items |
| Observation/request stability | Distinguish all statuses, truthful completeness, queried watermark and actual injection; unchanged prefixes stable, necessary updates immediate; GET has no journal/model/cycle mutations | #123 request-stability/diagnostics/replay plus source-to-wire joins and repeated diagnostic snapshots |
| Permissions/state | Task default/strict no direct or indirect World/Log access; selected materials retain attribution; no pending promotion, revived obligations or reading-induced activity | #146 isolation/admission/undo and #124 source/state regressions |
| Documentation/handoff | Current CN/EN memory/tool/diagnostics/test docs and index match behavior; reusable #145 list/read; full benchmark non-gating | check/docs:check, plan-to-evidence mapping and explicit untested scope |

Planned focused commands (new files run only after implementation):

```sh
npm run check
npm exec -- tsx --test --test-concurrency=1 'test_case/offline/issue144/*.test.ts'
npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue21/search.test.ts 'test_case/offline/issue112/*.test.ts'
npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue146/world-isolation.test.ts test_case/offline/issue146/world-admission.test.ts test_case/offline/issue146/world-undo.test.ts
npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue123/request-stability.test.ts test_case/offline/issue123/diagnostics.test.ts test_case/offline/issue123/replay.test.ts
npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue124/main-delta.test.ts test_case/offline/issue124/source-admission.test.ts test_case/offline/issue124/summary-identity.test.ts
npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue147/regression-cycle.test.ts test_case/offline/issue147/regression-exit.test.ts test_case/offline/issue147/regression-recovery.test.ts test_case/offline/issue147/regression-source.test.ts test_case/offline/issue147/regression-proposals.test.ts test_case/offline/issue147/cycle-authority.test.ts test_case/offline/issue147/diagnostics.test.ts
npm run docs:check
```

PG tests use a database exclusively owned by this test domain. Missing configuration/skipped tests are not passes. Select related existing fixtures by actual impact; repeat only after changes/failure, avoiding repeated full suites. Repository-required CI remains required; full benchmark does not. Proposed online entry: `test_case/online/test-issue144-live.ts`, reusing #124/#147 isolation/normal-entry/wire-evidence support while removing cumulative campaign limits that interrupt normal work. Provide describe/prepare/live stages with frozen run IDs and duplicate-dispatch receipts; record the implemented CLI in the execution record.

### 6.1 Online cases, models and grading

Reuse relevant #122 M1 historical dependencies/negative controls, M2 R06's separated exit/correction questions, M6 R03/R04 attribution/retraction, and C16's multiple-cycle/restart/cold-read shape. Exact public paths/versions are in the inventory. Verify selected private original input, answer and request/tool evidence before cause attribution. If unavailable, report the gap and add explicit new cases without claiming the original trajectory fixed. C16 previously had RAW_TRANSCRIPT_LEAK; correctness of an answer does not prove cold recall. Any grading change regrades the same saved answer and preserves the first grade.

Use Master's established DeepSeek V4 Flash or an available official Flash successor as the primary model; verify/freeze actual API ID and served identity before execution. Do not automatically run all models/cross-system comparisons. If the primary model is unavailable, record the blocker and ask Master before substitution. Focus new cases on Log-only information, corrected World/stale summaries, Chinese aliases/multiple terms, old valid constraints, independent maintenance enumeration and partial-index/source-unavailable boundaries, plus controls. Declare expected sources, answer/action, maintenance output and failure categories. Reading evidence and human/independent semantic-use judgments remain separate; the workload model is not its sole grader. Preserve disputed evidence for review.

Run live cases only after Master's plan approval. Keep actual context capacity, output/tool reserves, pagination, segmentation, per-request network timeout and no-progress protection. There is no cumulative token, call-count, financial or whole-run duration cutoff. Declared cases and completion conditions bound the work, which ends when completed. Preserve first failure; in-scope repairs refreeze the affected candidate/experiment and rerun affected cases.

## 7. Data, rollback and documentation

Use only the non-deployment worktree, owned .local test domain and isolated PG. Credentials remain in the development domain's ignored `.local/test-credentials/` (0700 directory, 0600 files), safely reusing prior isolated test configuration, never agile credentials/Scope/database. Do not expose keys to subagent output. Journal/CAS remains recoverable authority; add compatible fields and derived index policies only. Rebuild failure retains the old index with truthful status; test old in-flight candidate compatibility. Any irreversible migration requires a separate Master decision.

Record candidate/index policy and isolated-domain recovery steps. After tests, stop owned facilities, verify the NAS is actually mounted, archive tar.gz using private local archive configuration, and verify manifests/receipts. Retain active, unknown/mixed data and separately managed credentials. If NAS is unavailable, retain local private evidence and report the archive gap; do not delete. Code rollback uses candidate commits/reverts, never changes the deployed instance or restores old workflow files.

Affected docs include memory-and-prompts, world-memory, diagnostics-contract, relevant data-model/invariants/database/API schemas, online test README, English mirrors/translation catalog, this bilingual record and docs/fix index. Regenerate source contracts/API via types:generate/api:generate and docs via docs:generate/localize; do not generate docs/ja or docs/fr. Hand recovery/time evidence to #125, reusable range-read contracts to #145, and scoped outcomes/archive entry points to #126. Their future work is not a backward gate.

## 8. Current record and pending decision

Product implementation, correctness, PG and online tests: **NOT RUN**. Static inventory is complete and the new workflow is committed. Independent local Claude Code next reviews this plan and referenced source read-only; record exact HEAD, material actually inspected, findings and disposition. Resolve CHANGES_REQUIRED and re-review before asking Master to authorize this implementation and focused test scope. A full benchmark pass is not required, and later merging/deployment is outside this approval.
