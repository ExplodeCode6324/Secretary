# WP2 — 原始 Log lexical 检索 / Original Log lexical retrieval

## 范围与实现 / Scope and implementation

`codex/issue144-world-log-recall` → `main`; WP1 base `d70d7b3`. Implements approved §4.2 and §4.6/F4 in `memory-search.ts`, new `memory-lexical.ts`, the rebuildable `memory_search.sql` projection and focused tests. The workflow files at `8be8e4d` are unchanged. No Main, maintenance, diagnostics, deployment, online model call, push, PR or merge in this package.

- `SEARCH_POLICY=2`. Default `mode="exact"` preserves escaped literal `ILIKE` queries (including `%`, `_`, backslash, names and code); explicit `lexical` adds deterministic NFKC/case/whitespace normalization, whole-query phrase preference, document-wide term coverage, World Han bigrams and unambiguous entity alias groups. Ambiguous aliases are reported, never silently assigned. Alias membership is reconstructed at the frozen journal watermark and validated on cursor reuse.
- 原文来自 WP1 的 `logSourceDocument`。Master 输入、公开最终回复、Task typed `detail_ref`、可读通知参与索引；Task 摘要独立字段保留。宿主注入、工具投影、输入的重复 main.message 不作为独立原文；附件文件名、哈希及未检查二进制不是正文。TaskResult/Feedback 同一 task/execution/body 身份去重；独立输入即使字节相同也不合并。
- Full original and normalized body/summary columns are disposable derived data, with trigram indexes and parameterized candidate predicates. Existing chunks remain for rebuild/compatibility. Document-wide scoring finds terms in distant chunks. Complete phrases rank first; original-body term coverage dominates summary-only matches; time and event ID break ties. No recency bonus can displace a stronger original match.
- NFKC normalization uses grapheme boundaries and original code-point span maps. Snippets are exact slices of the original matched field, with mapped match spans; accents, full-width characters, supplementary characters and collapsed whitespace retain original offsets.
- 一个 `REPEATABLE READ READ ONLY` SQL 事务读取 checkpoint 和结果；返回的是本次查询水位，不是稍后后台补建水位。Query-bound keyset cursor freezes domain/genesis, policy, filter digest, journal digest/sequence, upper event sequence, source upper journal sequence and alias plan. Page size may change; query/mode/filter changes reject the cursor. Appends and restart do not shift the range. Empty revalidated pages can continue.
- Every returned row is reread from the authoritative current source and its body hash checked. Withdrawn/retired/missing/corrupt originals do not expose indexed text. Input withdrawal also physically deletes linked attachment-related document projections and their cascading chunks, including stale projected rows. Unavailable/unsupported/retired sources remain explicit projection-coverage categories rather than becoming a complete no-hit.
- Existing per-call limits remain: query 256 code points, page 1–20, SQL statement timeout 5 seconds, projection advance 100 journal frames. These are per-call/batch bounds; there is no aggregate page, call, cost or work quota. `catchUp()` drains a finite source watermark. No generated contract/API schema changed; SQL migration is idempotent through the existing startup/migrate path.

## WP3/WP4 接口交付 / Consumer handoff

```ts
const result = await world.memorySearch.search({
  query, mode: "lexical", // omit mode for compatible literal exact lookup
  from, to,              // half-open occurred_at range, timezone required
  kinds,                 // input | reply | task | notification
  scope_id, task_id, session_id,
  limit: 10, cursor,
});
```

`SearchOptions`, `SearchHit` and `SearchResult` are exported from `memory-search.ts`. Unknown filter keys throw `UNSUPPORTED_SEARCH_FILTER`; invalid query/filter/time/cursor fails explicitly. A cursor is a Log-search cursor, not a World/source-enumeration cursor. Keep the same query/mode/filters and pass `next_cursor` until null; a page can have zero hits and a usable cursor. A fresh query after completion can follow newly appended/indexed material. Do not infer exhaustion from `hits.length`.

- `status`: `ready` (hits and complete selected indexed range), `no_hit` (complete selected indexed range with no hit), `not_configured`, `not_migrated`, `rebuilding` (policy/coverage insufficient), `index_lag` (no hits while index behind), `partial` (hits or empty page with incomplete coverage), `search_timeout`, `unavailable`. One unavailable source does not erase successful hits. `complete`/`partial` are separate from hit count.
- `indexed_journal_sequence` is the queried/frozen watermark; null when none was queried. `range` exposes domain/genesis, filter digest, journal digest/sequence, upper event sequence, frozen source upper journal sequence and current journal sequence. `coverage` exposes scanned/returned counts, skipped event IDs/statuses, indexed unavailable counts by status, index lag and unread pages. Unknown associations in unavailable records are conservatively retained when assessing coverage.
- Hit: `event_id`, time/kind/session/scope/task, `ref`, `body_hash`, `original_event_ids`, `related_event_ids`, provenance, original `total_length`, score and `match_field`. `snippet`/`offset`/`matches` refer to that **matched field**. Summary-only hits have `match_field="summary"`, `derived=true`; they never replace the original body or claim that its contents were read.
- **Use `read_offset` for original expansion.** It equals body snippet offset for body hits, and zero for summary-only hits. Call WP1 `readSource(store, hit.ref, hit.read_offset, length)` or `readLogSource`; continue its `next_offset`. Summary spans must not be passed as original-body offsets. Source statuses/current World predicates remain WP1's authority contract.
- Async Main automatic Log selection must finish/freeze before the prompt snapshot; maintenance should persist selected references and progress. Both must preserve status/continuations when packing tool/model capacity. Search hits/snippets are selection evidence, not proof that the source was read or correctly used.
- World recall itself was not changed: existing World current/history source reads and enumeration remain WP1's implementation. Combined Main tools must explicitly route/reject World-inapplicable filters; do not forward only `history` while silently discarding caller filters. World pending/current/history product wiring, correction-aware source selection and diagnostics are subsequent packages.

## 实际验证 / Actual verification

All PostgreSQL runs used local PostgreSQL 18 on a newly initialized, invocation-owned cluster under a private temporary directory, user `issue144`, Unix socket only, port 55474, **TCP disabled**. Each test used `testPostgres`/`withTestDatabase` to create and drop its own `secretary_test_*` database. No deployment credentials/database/root lifecycle commands were used. The private runner is `.local/issue144-wp2/run-pg.py`; it strips inherited PG variables, writes an ownership marker, preserves logs/receipts and always stops its own cluster in `finally`.

实际命令 / Commands (run from this non-deployment worktree):

```sh
npm run check
python3 .local/issue144-wp2/run-pg.py final \
  test_case/offline/issue144/lexical.test.ts \
  test_case/offline/issue21/search.test.ts \
  test_case/offline/issue21/recovery.test.ts
```

The runner supplies only its owned `SECRETARY_TEST_DATABASE_URL` and executes `npm exec -- tsx --test --test-concurrency=1` with those files. Earlier focused run `second` additionally ran:

```text
test_case/offline/issue144/sources.test.ts
test_case/offline/issue112/recall.test.ts
test_case/offline/issue112/heldout.test.ts
```

- Final WP2 tests: nine tests (eight actual PG, one pure deterministic normalization/alias/offset test). They cover literal escaping, original-vs-summary ranking, phrase/multi-term/Chinese alias retrieval, independent evidence, distant chunks, Unicode spans, typed Task details, filters, missing CAS, policy rebuild, notification/attachment content inventory, verified host-carrier exclusion, retirement, physical withdrawal deletion, cursor restart/range binding, empty revalidated pages and concurrent actual-PG checkpoint/query consistency.
- Existing issue21 search/recovery: five real-PG tests, including an actual five-second table-lock timeout, migration absence, interrupted projection rollback and source/digest/count rebuild. Two assertions were deliberately updated to the new contract: TaskResult/Feedback collapse from two hits to one (and assert linkage); lock the now-queried `mem.document` table rather than `mem.chunk`.
- WP1 source regression: six tests passed. Existing World recall/heldout: eight tests passed. Its 40-probe heldout report still has the two existing paraphrase misses (`workplace silence`, `unreleased cartography`); these were not regraded or represented as solved. Observed warm World p95: 31.77 ms at 10,007 entities/10,015 facts; 11.52 ms at 10,015 facts. These are existing synthetic World measurements, not large-PG throughput evidence or full memory capability acceptance.

## 首错与设施回执 / First failures and facility receipts

Private raw output is preserved under `.local/issue144-wp2/{first,second,third,fourth,fifth,final}/`; no skip was counted as pass.

| Run | Actual result and preserved correction |
| --- | --- |
| first | 11 tests, 6 passed / 5 failed / 0 skipped. New fixture failures: direct WorldEntity commit correctly rejected (`WORLD_ACCEPTOR_REQUIRED`), empty TaskResult evidence rejected, stale-projection SQL UUID/text parameter needed explicit casts. Existing expectations: old duplicate count and old chunk-lock target. Corrected fixture authority/evidence/casts and changed the two contract-specific existing assertions above. |
| second | 25 tests, 23 passed / 2 failed / 0 skipped. Fixture input event needed `MASTER_UI` actor for World entity admission; `invalidate()` alone invalidates checkpoint cache rather than forcing an otherwise valid projection to rebuild, so the missing-CAS rebuild fixture explicitly made policy stale. All existing source/World/issue21 regressions passed. |
| third | 7 tests, 7 passed / 0 failed / 0 skipped. |
| fourth | 14 tests, 12 passed / 2 failed / 0 skipped. Added fixtures needed current Task title/round allocation; plain text Inputs cannot use attachment withdrawal. Fixed Task identity through committed plan then round allocation; the empty-page case now removes its owned unique CAS object, while actual attachment withdrawal remains separately tested. |
| fifth | 9 tests, 9 passed / 0 failed / 0 skipped, including retirement and real concurrent catch-up boundary. |
| final | 14 tests, 14 passed / 0 failed / 0 skipped (13 actual PG + one pure function). Final `npm run check` passed after the type-only import fix. |

Typecheck first caught test access to an inferred union without `coverage`; exported explicit `SearchResult` fixed the consumer contract. A later missing type-only `TaskResult` import was corrected. Subsequent `npm run check` passed. No product failure or missing evidence was relabelled as success.

Every run's `cleanup.json` records the task-owned cluster, absent `postmaster.pid`, and stopped state. Stopped owned cluster directories and startup/test/server logs are preserved for diagnosis; no shared PG process was stopped. The final run/result and cleanup are recorded in `final/{receipt,cleanup}.json` and `final/tests.log`.

## 剩余边界 / Remaining scope and limits

This package provides source retrieval correctness, not normal-Main/maintenance usage acceptance. No online model calls or full benchmark were run; the full benchmark remains non-gating under Master's scope. WP3–WP6 still own prompt/tool wiring, capacity-safe combined source paging, ordinary maintenance authority/recovery, diagnostics, focused online trajectories and current bilingual product docs.

Lexical retrieval remains term/phrase/alias based. It does not infer synonyms, negation, semantic correction or truth from unstructured old text; World source state and consumer authority checks remain necessary. The existing two paraphrase misses remain #130 leads. The full-body derived columns and indexes trade projection space for document-wide matches; a 100k-document PG performance campaign was not run. Per-page latency failures remain explicit timeout/partial states with resumable range information. No claim of full capability acceptance is made.
