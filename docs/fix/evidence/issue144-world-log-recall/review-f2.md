# F2：冻结范围全量排序 / Full frozen-range ranking

## 范围与处置 / Scope and disposition

针对独立 reviewer 在 `e91ac219ba14b0d8bd29393606f9393911da2686` 报告的 F2，本执行包从 `16af99c` 开始，在 `codex/issue144-world-log-recall`（目标 `main`）修订 World `memory_search`。已阅读完整英文批准方案与 R1 结论。未参与独立 reviewer 角色；本回执供独立回审使用。

This execution package addresses R1 F2 from baseline `16af99c`, after reading the complete approved English plan and implementation review. It is implementation evidence, not independent approval.

- `main-memory.ts` 先完整枚举同一冻结范围，再对所有匹配按原有词法/字面分数及事实 ID 排序，最后应用返回页大小。来源内部页仅控制每次枚举大小，无累计扫描或页数上限。
- `memory-sources.ts` 增加只读 `sourceRangeCursor`，复用既有范围冻结与验证，避免续页重新选择现时范围。
- 新 `world-search-ranked-v2` 游标绑定查询/模式、原始来源游标、排名位置及排序摘要；来源游标继续绑定域、genesis、过滤、策略、水位与时间。重新打开后从同一范围重建排序，不依赖进程缓存。旧搜索游标明确拒绝；不静默重启。
- 事实的冻结原件、引用与排名不随现时纠正、撤回或新事实变化；每次读取另报 `current`，旧内容不获当前约束权威。不可重建的快照仍报 `SOURCE_SNAPSHOT_UNAVAILABLE`；重建排序不一致报 `MEMORY_CURSOR_MISMATCH`。
- `status=partial` 表示尚有排名结果或不可用来源；`complete` 仅在来源选择完整且结果已读完时为真。覆盖字段区分完整扫描数、匹配数、返回数、剩余数和 `selection_complete`；范围另报排名前后位置及策略。`no_hit` 仅用于已完整搜索且无匹配。

The search now ranks the complete frozen membership before slicing results. Each continuation rebuilds that range, validates the same ordered reference/score digest, and returns fresh current-validity metadata separately. Source enumeration remains ID-ordered; only search result pagination is score-ordered. Existing exact references, filters, lexical scoring, pending isolation, original reads and live withdrawal checks are retained. No provider, SQL-index, automatic recall or maintenance behavior is changed by this package.

## 首错与修复 / First failures and repairs

Before the product fix, the new suite returned **0/5**: (1) ID-first weak match displaced the last-ID strong match across 125 facts; (2) a later exact match was absent behind irrelevant rows; (3) continuation began with weak rather than highest-ranked facts; (4) an added obsolete search-policy field was accepted; (5) the initial withdrawal fixture incorrectly attempted a plain-input withdrawal and hit `WITHDRAWAL_NOT_ATOMIC`. The first four are product regressions; the fifth is test construction, not a product failure.

Withdrawal fixture repairs additionally preserved observed `ATTACHMENT_MODEL_UNSUPPORTED` (fixture model lacks vision) and `PENDING` versus expected `COMMITTED` (attachment proposals correctly require approval). The final fixture imports a synthetic attachment, commits a typed Input as the existing source test does, approves its proposal through the normal authorization path, and commits an atomic withdrawal. No production gate was relaxed. One local edit script had a missing substring and made no edit; the resulting unchanged test rerun repeated the vision error.

The first `npm run check` also saw concurrent F1 work's `authority-natural.test.ts:118` missing `complete` and `original_event_ids` on `SupplementFragment`. This was reported to the scheduler, not patched by F2; the later check passed after the owner corrected it.

## 验证 / Verification

- `npm exec -- tsx --test test_case/offline/issue144/world-search-ranking.test.ts`: **6 passed, 0 failed, 0 skipped**. Covers 125 facts spanning internal source pages; weak/irrelevant earlier rows; genuine misses; page-size changes; append/correction/retraction/restart; exact historical reads; foreign-domain/query/mode/filter/policy/legacy cursor rejection; filtered complete miss; withdrawal/current authority; unavailable historical CAS; pending exclusion in current/history search.
- `npm exec -- tsx --test --test-name-pattern='Main list/read|nested capacity|Main rejects unsupported|World historical membership|withdrawal suppresses' test_case/offline/issue144/main.test.ts test_case/offline/issue144/sources.test.ts`: **5 selected tests passed, 0 failed**. Existing coverage includes Main tools, capacity continuations, oversized World values, historical validity expiry and source restart. Other tests were not selected; this is not a whole-file or PG-suite pass.
- `npm run check`: **passed** after the concurrent F1 type repair.
- `git diff --check`: **passed** before final receipt creation; final owned diff checked again before commit.

## 限制与文档交接 / Limits and documentation handoff

全范围扫描的耗时/内存随冻结事实数增长，每个结果页都重新扫描；未做大规模性能验收。当前正确性要求选择完整排序，无隐性总量配额。若之后增加优化，应保留相同冻结成员与可验证排序。此包未运行真实模型或完整 benchmark，后者依 Master 指令不作门槛；未进行推送、合并、部署或私有设施清理。

Full scans cost time/memory proportional to the frozen store and repeat per result page. Large-store performance is not validated. No new live run is claimed: this repair changes deterministic source selection/order and truthful pagination metadata, while scoring, source authority and provider interfaces remain unchanged. Existing live receipts do not establish the newly repaired beyond-first-page behavior; the focused deterministic fixtures do. Independent re-review and candidate CI remain scheduler/reviewer duties.

Scheduler documentation handoff: update `docs/world-memory.md` (currently says search ranks within each frozen source page), its English mirror, and `docs/memory-and-prompts.md` plus English mirror to describe whole-frozen-range search ranking, `world-search-ranked-v2`, explicit old-cursor rejection, partial-versus-selection-complete coverage, and current validity independent of frozen order. Source `memory_list` remains ID-ordered. No shared current documentation was edited by this package.
