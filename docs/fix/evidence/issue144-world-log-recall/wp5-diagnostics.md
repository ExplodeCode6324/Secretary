# WP5：只读召回诊断 / Read-only recall diagnostics

2026-12-12. Issue #144, repository `ExplodeCode6324/Secretary`, branch `codex/issue144-world-log-recall` → `main`. Implementation base `66a44f5`. Approved scope: plan §4.6 and WP3/WP4 persisted evidence contracts. Workflow commit `8be8e4d` is preserved. No Main, source-consumer, maintenance writer, deployment, online dispatch, push or merge change belongs to this package.

本包只增加诊断投影、API 合同和针对性验证；实际模型语义测量由 WP6 负责。下述载荷证明来自调用真实 durable `onPayload` 记录钩子的离线 provider fixture，不能当成真实服务商或模型能力验收。

## 合同与兼容性 / Contract and compatibility

- API remains `/api/v1`. `diagnostics_schema_version` and diagnostics `capability_version` advance from **2 to 3** in Core capability discovery and every existing diagnostic envelope. Existing route shapes otherwise remain unchanged. Consumers that explicitly require diagnostics v2 must recognize v3. `maintenance_capability_version=1` and `memory_state_capability_version=1` are unchanged.
- New owner-authenticated `GET /api/v1/diagnostics/recall` has `recall_capability_version=1`. No Task proxy, credentials or new source access is introduced. Existing local-owner HTTP authorization applies.
- Query: optional `kind=main|tool|maintenance`, optional `id`, `view=owners|observations|requests` (default owners), `limit=1..20` (default 20), `cursor`. Non-owner views require `id`. IDs are MainPromptSnapshot IDs, `main.tool.result` event IDs, CompactionJob IDs or SettingsApplication IDs. Unknown/duplicate parameters fail. Missing IDs return 404.
- Every response contains the common diagnostic watermark, session, view, observation availability, total, items and next_cursor. Each item has `{category, metadata, reference}`; references expose only `{content_version, bytes, media_type}`, never CAS paths. `RecallMetadata` is an explicit recursive allowlist with no raw body, query, snippet, source quote, entity names, error body, arbitrary tool arguments or credentials. Selection reasons are hashes.
- Pages bind the current session, owner epoch, journal sequence/digest and exact query filter/view. Any journal advance invalidates the cursor with `409 STALE_OR_INVALID_CURSOR`; callers start a fresh observation range. This is deliberately stricter than the independent source-layer frozen range cursor. Empty observations with unavailable receipt are not a no-hit success.
- Immutable evidence reads cap at 16 MiB; larger receipt reads report `capacity_unavailable`. Nested identifier lists cap at 20 and set `metadata_truncated` if shortened. Individual read/slice/range-page/summary-segment/request rows paginate independently through the observations/requests views; no raw continuation cursor is exposed. Missing historical fields and missing selection counts remain unknown/null rather than fabricated zero reads.

版本变更是显式的诊断合同升级；API v1、源查询合同和维护策略本身不变。来源行中的 `current` 是当时读取时保存的状态，不是诊断时再次读取或重新验证的当前状态。

## 证据映射 / Evidence mapping

| View / category | Authoritative saved evidence | Meaning and limits |
| --- | --- | --- |
| Main owner | `MainPromptSnapshot.recall_ref` | Actual frozen profile/recall mode, status, input/query hash, selection watermark, capacity deferral and counts. Environment changes do not rewrite a past request. |
| `world.query`, `.hit`, `.selected`, `.profile`, `.injected` | Same recall receipt | World hit identity, selected/read ref, captured status/revision/evidence state and actual recorded injection IDs. Profile is separate. |
| `log.query`, `.hit`, `.skipped`, `.unavailable`, `log.read`, `.selected`, `.injected` | Same recall receipt | Trigger, query hash/range/filter digest, policy, indexed watermark, completeness/partial state, original offsets and returned identities. Selection/read/injection are separate observations. |
| Tool owner / `tool.result`, `world.query`, `log.query`, `tool.continuation` | Existing `main.tool.result` | Tool name, invocation argument hash, result statuses, hit/read metadata, truncated result and retained continuation identity. Argument hash identifies the complete invocation without exposing query text. |
| Maintenance owner / `supplement.entry`, `.slice`, `.range`, `.page`, `.observation` | Owner `supplement_ref` | Frozen selection policy/hash/ranges, source role/required status, original IDs, body hash, slice offsets and immutable slice reference, completion/unavailable/deferred observations. |
| `summary.progress`, `.segment`, `.authority`, `.deferred`, `.constraint_additions`, `.constraint_retractions` | Ordinary progress_ref or Settings source/candidate refs | Plan/supplement hashes, completed/batch/chunk position, independently hashed supplement segments, authorizing references and deferred IDs. Constraint/quote text is omitted. |
| `requests` | ModelCall + Context + `model.payload` | Call/context identity and final payload ref, joined by exact session/owner loop; existing `/diagnostics/calls/{id}` supplies full request-block/model/cache diagnostics. |

Request carrier statuses distinguish:

- `verified_in_final_payload`: a Main snapshot's authenticated frozen turn carrier occurs verbatim in the saved final wire payload.
- `verified_tool_result_in_final_payload`: the specific tool-call ID and exact recorded result text match a downstream saved final payload. Other calls in the same loop remain `same_loop_only` associations and do not imply use.
- `verified_supplement_in_final_payload`: an exact saved summary supplement segment occurs in the summary payload. Its `body_hash`, `segment_index` and `supplement_hash` join to `summary.segment` source refs and offsets.
- `absent_from_final_payload`, `not_recorded`, `unavailable` or `unknown`: the evidence does not support that carrier claim. A raw-only summary can legitimately have no supplemental segment after deduplication.

The observations separate unavailable/lagged index, no trigger/no hit, hit without original expansion, read without injection (shadow/capacity), recorded injection versus verified final request inclusion, and unknown semantic use. `meaning=correct_use_unknown` is explicit: reading or sending references never establishes a correct answer or correct constraint use.

诊断直接读取既有回执；不调用 search/list/read 来源服务、不刷新索引、不调用模型、不 drain/重试/推进维护，也不写 journal/CAS/产品状态。增量投影只更新进程内观察缓存。World 被替换、撤回等最新状态需由正常来源入口按其合同确认，不能从过去回执推断为当前授权。

## 实际验证 / Actual verification

Owned PostgreSQL 18 clusters use Unix sockets, TCP disabled, dedicated **55477**, isolated test databases and fixture streams only. Every runner records command, exit status, full output and cleanup. All owned clusters were stopped and retained; final cleanup reports `postmaster_pid_absent=true`. Evidence remains private under ignored `.local/issue144-wp5/`; aggregate archive belongs to final task handoff.

```sh
npm run api:generate
npm run check
python3 .local/issue144-wp5/run-pg.py integrated \
  test_case/offline/issue144/diagnostics.test.ts \
  test_case/offline/issue123/diagnostics.test.ts \
  test_case/offline/issue123/request-stability.test.ts \
  test_case/offline/issue123/replay.test.ts \
  test_case/offline/issue124/recovery.test.ts \
  test_case/offline/issue124/settings-catchup.test.ts \
  test_case/offline/issue147/diagnostics.test.ts \
  test_case/offline/issue147/regression-settings.test.ts
python3 .local/issue144-wp5/run-pg.py candidate test_case/offline/issue144/diagnostics.test.ts
npm exec -- tsx --test test_case/offline/issue124/diagnostics.test.ts
```

- Integrated focused batch: **30/30**, zero failures/skips. All named #123/#124/#147 regressions passed.
- Final candidate: **7/7**, zero failures/skips; three actual-PG Main off/shadow/on cases and four offline diagnostics cases. Verifies preserved original offsets/ref/status, independent pages, exact final carrier linkage, World maintenance supplement/request association, owner HTTP auth, strict schema/query, redaction, unavailable CAS, restart reconstruction and stale cursors. Write/full-scan methods are replaced with throwing guards during maintenance observation; Main query/index-refresh methods are similarly guarded. Journal sequence/event sequence/digest stay unchanged.
- #124 memory diagnostics: **1/1**, zero failures/skips; shared diagnostics-v3 schema stays compatible with provenance/receipt observations.
- Final typecheck, owned-file Prettier checks and `git diff --check` passed. API DTO/OpenAPI generation ran from checked-in schemas. Prose/localization/final docs checks belong to the parallel documentation package.

### 首错保留 / First failures retained

| Run | Recorded result and correction |
| --- | --- |
| schema helper | Initial private script used a wrong relative import path; generation failed before changing schemas. Corrected the path and regenerated. |
| first | **2/7 passed, 5 failed**. Fixture streams did not invoke onPayload, so final-wire evidence correctly remained unavailable; the tool case also lacked the downstream captured payload. Added the real durable payload callback to the deterministic provider fixture. |
| second / third | **6/7 passed** each. A raw-only summary had selected/read originals but deduplicated all supplements; `not_recorded` was correct. Added actually associated World background to exercise supplemental carrier linkage; preserved raw-only interpretation. |
| fourth | **7/7 passed**. |
| integrated | **30/30 passed** after exact tool-call-ID and summary-segment linkage. |
| final / candidate | **7/7 passed** each after explicit World query rows, missing-count nulls, restart/no-write guards and bounded carrier evidence reads. |

Typecheck first exposed other in-progress harness fields (`campaignLimit`, later World alias shape), and one new test query-union typing error. The test annotation was corrected; final shared typecheck passes. These are retained in private first/second/third/fourth check logs, not relabelled as passes.

## 剩余边界 / Remaining limits

No online semantic scoring or provider-network verification was performed in WP5. No full benchmark gate, Task sandbox retest, UI manual test or deployment occurred. WP3 owns the earlier #146 isolation regressions; WP6/final integration owns actual DeepSeek request/source joins and answer/constraint judgments. Read receipts are observational metadata, not a second source authority or writer.

## 集成修正：owner 分类 / Integration correction: owner identity

WP6's typed Task original read exposed a WP5 defect: the owner row merged source metadata after owner metadata, so a `SourceRead.kind=task` replaced `owner.kind=tool`. A consumer that used the returned kind to query observations received `INVALID_QUERY`. The source's generic `id` could similarly override the receipt identity. This was an implementation defect, not a harness-only issue.

The owner projection now applies immutable owner identity/classification after source metadata for both Main and tool owners. Source kind remains independently visible in the `tool.result` observation; API/schema versions and route parameters are unchanged. No source, Task, model or maintenance consumer code changed.

新增回归通过真实 Main 工具入口读取 typed `TaskResult` 的 `execution.finished` 原文：确认 owner 保持 `tool` 和工具回执 event ID、来源观察仍为 `task`，并可使用返回的 owner kind/id 分页读取观察与实际下游请求。正文保密和只读水位断言同时保留。

- Before fix: isolated new regression **0/1 passed**, expected `tool`, observed `task`; first failure retained in `.local/issue144-wp5/owner-kind-first.log`.
- After fix: focused diagnostics file **8/8 passed**, zero failures/skips, using the existing owned 55477 runner (`owner-kind-fixed`). No broader suite repeated. Typecheck and owned-file formatting/diff checks passed; PG stopped with cleanup receipt.
- This correction supersedes the earlier seven-test count for the diagnostics file. The earlier integrated 30/30 result remains historical evidence, not a rerun claim.
