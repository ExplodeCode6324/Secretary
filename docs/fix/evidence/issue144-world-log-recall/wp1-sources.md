# #144 WP1：共享来源合同 / Shared source contract

[计划 / Plan](../../fix_20261212_issue144_world_log_recall.en.md) · [实施入口 / Implementation](implementation.md) · [测试 / Tests](../../../../test_case/offline/issue144/sources.test.ts)

2026-12-12；执行 / Executor: GPT-6 Astra, separate WP1 session. Repository `ExplodeCode6324/Secretary`, `codex/issue144-world-log-recall` → `main`. Master-approved scope and §4.6 govern. Product commit: **`e81a99121d65e2a5a42f527be1b6fc134b6e6037`**. Starting handoff `6a6c9eb`; product baseline `14c8b8d`; `AGENTS.md` and `workflows/` remain byte-for-byte identical to `8be8e4d` (`git diff 8be8e4d -- AGENTS.md workflows` empty).

## 交付 / Delivery

- 新增 [memory-sources.ts](../../../../src/pi_secretary/src/memory-sources.ts)：host-only 类型化身份、原件读取、Unicode 码点切片与稳定列举，无 SQL/model 依赖，无调用者 CAS/文件路径代理。`SourceRef` 绑定 domain、World genesis、来源类型/ID、revision、journal 水位与冻结 payload hash；读取返回正文 hash 和续读位置。Shared typed source references, originals and enumeration work directly from journal/CAS without PostgreSQL.
- Log 沿已提交 `TaskResult` / `Feedback.detail_ref` 读取完整文本或 JSON 原件；summary 独立保留，重复回传通过事件 ID 关联。保留 Task 来源与 scope/task；退役、缺失、损坏、格式不支持、无此事件、撤回各有独立状态。Task originals retain attribution and never become Master authority.
- 撤回的 `input.accepted` 与附件 `main.message` 不返回正文、附件名或 payload 元数据。删除旧 `readLog` 的无条件 raw fallback。宿主 carrier、tool projection、中间消息、调度输入明确标记派生；认证的 Master input-message 投影标记派生并链接 accepted 原件。附件仅返回现有原始文本及 `inspected:false` 定位元数据，不宣称检查二进制。Withdrawn content is suppressed, derived material is labelled, and no private assistant thinking is exposed.
- [Store](../../../../src/pi_secretary/src/store.ts) 增加只读 `recordsAt` / `journalDigestAt`；World 在固定 journal 水位重建事实、实体和输入状态，按固定 `as_of` 求成员。后续纠正、撤回、到期或新建较小 ID 均不改变该范围成员；每行另报 `current` 有效性、当前 revision、双向 replacement 关系和保守 `constraint_authority`。`constraint_authority` 仅是必要资格，不能代替 WP4 的引用、语义、scope、quote、发布时复核。Frozen membership and current authority are separate.
- World 历史记录缓存最多四个水位（仅缓存策略，非工作配额）；现行视图每次复核证据 CAS/撤回/新鲜度，语义签名未变时复用原 lexical index。`currentFactPredicate` 供 recall、browse、source 共用，避免每个 fact 重建实体集合。Historical reconstruction failure rejects the range instead of silently using present-day records.
- 兼容调整仅 `readLog` 委托新读取、`World.browse` 保留原 fact 行字段并添加 `source_ref/current/range/coverage`、`readWorld` 不在续页时重新解析现行 alias，且移除 `catalog` 后传给严格 filters。No Main tool wiring, maintenance, diagnostics or search-index policy/schema changes in WP1.

## 后续包接口 / Consumer handoff

```ts
import {
  listSources, readLogSource, readWorldSource, readSource,
  logSourceDocument,
} from "./memory-sources.ts";

const page = listSources(store, {
  source: "log", event_kinds: ["input.accepted", "execution.finished"],
  from: "2026-01-01T00:00:00Z", to: "2027-01-01T00:00:00Z",
  limit: 20, scan_limit: 100,
});
const original = readSource(store, page.rows[0].ref!, 0, 2000);
// Repeat the same filters + next_cursor, including when rows is empty.
// Slice continuation uses next_offset in Unicode code points.
const world = listSources(store, { source: "world", subject: "role:master" });
```

- **WP2:** `logSourceDocument(store,eventID)` returns the full supported original for internal projection, separate `summary`, related IDs and attachment locators. Do not index derived carrier/tool/summary text as independent originals. `readLogSource` is the bounded public-reader foundation; `logSourceDocument` is not a tool. WP2 still owns SEARCH_POLICY bump, actual PG queries/rebuild, withdrawal deletion and original/summary indexing strategy.
- **WP3:** preserve source/status and `next_cursor` / `next_offset` when packing outputs. `SourceRead.fact` is a frozen fact record; inspect `current`, not only `fact.status`. `World.browse` keeps flattened fact rows. Catalog paging remains its existing separate interface. Pending candidates remain exclusively in existing explicit `world.pending` routes; committed source enumeration never promotes them. Oversized fact packing and combined-source tool capacity remain WP3.
- **WP4:** persist `SourceRef`, body hash, slices and range/filter identity before consuming supplements. Use `readSource` to revalidate after restart and before publication. No source read writes activity, World, commitments or cycle coverage. Original event IDs are evidence pointers, not automatic complete-cycle or constraint-mutation permission. A World historical-evidence reconstruction failure returns `SOURCE_SNAPSHOT_UNAVAILABLE: start a new range`; a malformed/foreign/old-policy cursor returns `INVALID_SOURCE_CURSOR: start a new range`. Required unreadable material must remain unfinished under WP4's policy.
- **#145:** Log `after_sequence` opens a later range after the returned `upper_event_sequence`; ranges report both frozen and current upper bounds. World lists support subject/predicate/topic/fact/history, observed-time half-open bounds, and evidence-linked scope/task/session filters. Log lists support occurred-time half-open bounds, exact event kinds, scope/task/session. Unsupported filters reject explicitly. Limits are per-page only. Empty matching pages may still have continuation; `complete` describes enumeration, not successful reading of every returned source or proof of model use.
- **状态 / Status:** per-source reads distinguish `ready`, `sliced`, `withdrawn`, `retired`, `missing_event`, `missing_fact`, `missing_cas`, `corrupt_cas`, `unavailable`, `unsupported_format`, `unsupported_source`, `derived`. List reports `ready/no_hit/not_ready/partial`, scanned/returned/skipped/unavailable IDs/unread and frozen bounds. Index lag/timeout/not-configured and mixed search completeness remain WP2; actual-consumption observations remain WP5.

## 验证与首错 / Verification and first failures

Only temporary synthetic Store/App domains were used; no live model, deployment, root start/stop, credentials, push, PR or merge. Dependencies installed with `npm ci --ignore-scripts` (142 packages; npm reported existing 1 moderate/1 high audit findings; lockfile unchanged).

| Exact command | Result |
| --- | --- |
| `npm run check` | Final PASS. First implementation run found duplicate `status` in `world-memory` and lost flattened browse `evidence_status`; fixed in compatibility adapter. New fixture compile errors (union narrowing, missing attachment binding / snapshot fields, nullable cursor) were fixed before final run. |
| `npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue112/recall.test.ts test_case/offline/issue112/world.test.ts test_case/offline/issue112/snapshot.test.ts test_case/offline/issue146/world-undo.test.ts` | 26 passed, 0 failed, 0 skipped (~46.9 s). Includes snapshot/crash replay and withdrawn evidence. |
| `npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue144/sources.test.ts` | Initial 1 passed / 5 fixture failures: immutable TaskResult mutation, missing AttachmentBinding field, invalid MainPromptSnapshot, and missing Session in two fixtures. Second 4 passed / 2 fixture failures: missing TaskPlan and missing authenticated Attachment import. Fixtures corrected to real contracts/import; next run 6/6 PASS. No product behavior was weakened to satisfy fixtures. |
| `npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue144/sources.test.ts test_case/offline/issue112/recall.test.ts test_case/offline/issue112/heldout.test.ts test_case/offline/issue112/api.test.ts test_case/offline/issue146/world-admission.test.ts test_case/offline/issue146/world-isolation.test.ts test_case/offline/issue21/search.test.ts` | 31 passed, 1 expanded-fixture failure, 2 explicit PG skips (~39.4 s). The new attachment-evidence World proposal correctly returned PENDING, not the fixture's assumed COMMITTED; corrected fixture to explicit approval + drain. All admission/isolation/API/recall cases passed. PG skips: `requires SECRETARY_TEST_DATABASE_URL`; actual SQL remains WP2. |
| `npm run check && npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue144/sources.test.ts test_case/offline/issue112/api.test.ts test_case/offline/issue112/world.test.ts` | Final PASS: 18 passed, 0 failed, 0 skipped (~8.2 s). Covers exact detail-only body, Unicode slices, immutable refs, missing/corrupt/retired, raw-fallback suppression, authentic host carrier, attachment withdrawal, frozen World membership after evidence withdrawal, Log empty pages/time bounds/appends/restart/filter binding, World correction/retraction/smaller IDs/valid-to expiry/restart, missing historical evidence, and read-only sequence. |
| `npm run docs:check` | PASS: 640 Markdown files, 4529 local links, no errors; 140 sources / 142 localized pages / 815 translation units current. |
| `git diff --check` and `git diff 8be8e4d -- AGENTS.md workflows` | PASS; workflow diff empty. |

Existing heldout report preserves two known paraphrase misses (`workplace silence`, `unreleased cartography`); its categorical gates pass, not every probe. No lexical improvement is claimed. After using the shared predicate's per-snapshot entity set, existing 10k-entity/fact warm recall p95 was 23.68 ms; 10k-fact p95 8.44 ms. These are offline synthetic observations, not full memory capability validation.

## 边界 / Remaining scope

WP1 is complete for source foundations. WP2–WP6 still own lexical ranking/index schema and real PG evidence, Main automatic/proactive tooling and capacity, ordinary maintenance/recovery/authority, diagnostics, online trajectories and current bilingual product documentation. Pending candidates use the existing explicitly selected API; this package does not add a second pending store. Full benchmark is non-gating/not run per Master. No schema migration was needed, so types/API generation was not run.
