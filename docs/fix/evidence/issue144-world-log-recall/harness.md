# #144 WP6 在线入口 / Online harness

Secretary Core `codex/issue144-world-log-recall` → `main`. 本包只构建、类型检查和本地 SSE/PG 预检，没有远程模型请求。This package builds and preflights the harness only; it does not establish live model semantics. [Approved scope](online-preparation.md) · [Runner](../../../../test_case/online/test-issue144-live.ts)

## 实现 / Implementation

- `--describe`, `--prepare`, `--check-scenario`, `--live`; exact HEAD/product/test digest, frozen corpus, model catalog/effective budgets and preparation receipt digest. Live requires committed matching source and a complete all-case preparation. A changed source, repeated run or unresolved reservation cannot dispatch.
- New #144 fsynced ledger, exclusive lock, reservations before dispatch and completed/known-failed outcomes; unknown responses retain a pending reservation and block reopening. No cumulative call/token/cost/duration cap. Finite declared cases, actual context/output capacity, per-request 120-second timeout and identical-request no-progress protection remain.
- Official DeepSeek route only; requested `deepseek-flash`, separately verified wire identity, adapter identity and exact final serialized body. This is the historically known requested ID, not fresh proof of the served version. Root verifies/freezes the official primary identity at live execution. No model substitution is automatic.
- Parent and children have clean environments. The worktree's ignored, owner-only isolated credential file is loaded only in live children. Requests are written privately before dispatch; raw responses, payload/body hashes, diagnostics pages/hashes, model IDs and source/cursor evidence remain private. No Authorization headers or key contents are saved in evidence.
- Dedicated owned Unix-socket PG on port 55476, fresh database/domain per case, private child logs and verified-readable `pg_dump`; cluster logs retained and cluster stopped. No deployment data, scopes, credentials or root lifecycle commands. No credential was staged by this package.
- `diagnostics/recall` owners, observations and requests are paginated independently and captured read-only. Query/read/injection/consumption are distinct from semantic use. Live status is `MECHANICAL_PASS_SEMANTIC_REVIEW_PENDING`; fixed answer atoms and saved answer/payloads require an independent reader. The working model is never its own judge.

## 有限用例 / Finite cases

| Case | Mechanically exercised scope / 已覆盖范围 |
| --- | --- |
| A | Exact planned natural Chinese question, on mode, real normal Main admission and pressure exit, non-priming ACK checkpoint, cold Master constraint and synthetic typed Task detail, independent pre-read absence and actual injected source/payload evidence. Old original CAS and completed-cycle source proof remain readable. |
| B | Shadow observation without injection; model-chosen search/read, authenticated owner World correction and stable entity/aliases; current 29 °C, two-person review, old 34 °C and synthetic 38 °C Task original are separate. A historical-value answer requires historical evidence in the actual results. |
| C1/C2/C3 | Separate fresh domains: resident 11 mm without model lookup; unrelated text edit without disclosure; no-evidence search followed by deterministic bounded original enumeration where SQL is partial/self-matches. Conclusive Log no-hit must be explicit and complete; a World miss does not stand in for Log coverage. Off-mode zero-query is a separate offline test. |
| D | Fresh no-PG-index branch; readable current World, controlled unavailable Task original, genuine attachment import/binding/atomic withdrawal. Withdrawn input is a source-only fixture inserted before withdrawal to avoid DeepSeek image admission; it never enters Main. Missing original, withdrawal and unconfigured index remain distinct statuses. |
| E | Normal item admission, old Master raw rule, authenticated World correction 24→18 kPa, normal pressure cycles. Synthetic Task detail is inserted before the current raw delta but after earlier maintenance, so it is absent from prior working memory and its own Task summary. Current delta selects group B; bounded older Log and effective World selection works while the local SQL index is deliberately unavailable. Actual consuming summary requests are linked through the exact owning CompactionJob→Context→ModelCall. Published state is checked before a follow-up question. |

E exits a real child with code 44 immediately after durable extraction success and before merge. A distinct child opens the same domain, compares frozen plan/supplement references and response hash, merges without redispatch, drains the interrupted Main input and then asks the follow-up. Completed-cycle source proofs and readable original CAS qualify exit; at least two distinct ordinary cycles and increasing boundaries are required. No Consciousness is seeded and no compaction is forced. `extractPending()` only drains already selected durable work. E's final KJ-726 answer can be lawful resident carry from published maintenance; it is not scored as cold recall. A supplies the independent cold witness.

## 首错与修复 / First failures and corrections

All initial artifacts remain under the ignored private campaign, with no overwrite or regrading.

- Initial typecheck: residual #147 cap names and nullable test bindings. Fixed locally; no product change.
- `r-preflight-1`: synthetic Task fixture omitted required evidence; fixed fixture contract.
- `r-preflight-2`: 460-line synthetic input exceeded usable request capacity. Reduced frozen text to 280 lines before further dispatch. This is a finite corpus choice, not a cumulative execution cutoff.
- `r-preflight-3`: original A question found relevant Task/Master hits but the automatic 50% term-coverage threshold suppressed reads. Root fixed product behavior in `bb2712c`, with separate real-PG regression. Original question retained.
- Stronger A payload inspection exposed a selection/pressure timing boundary: a source considered resident during selection could leave during the same request's maintenance. The planned non-priming checkpoint now establishes completed exit before the cold query; both required originals must be absent pre-read and present through authenticated recall. This harness does not claim the same-turn boundary itself repaired.
- E fixture first failed on JSON `undefined` versus omitted keys; normalized nulls. A second failure identified a missing named-entity anchor in setup; explicit owner entity admission now supplies it. Neither was a production repair.
- D first failed atomic withdrawal for a nonattachment input, then DeepSeek's unconfigured image budget. The final source-only withdrawal fixture uses real attachment import, binding digest and owner withdrawal without a model image request.
- Tightened B historical/Task reads exposed diagnostics owner `kind` collision; sent to WP5. Consumer selects exact owner ID without depending on the overwritten field. First-failure snapshot capture now cannot mask an original failure.
- C3's earlier coarse assertion accepted World `no_hit` while Log was partial and matched the current question. Replaced with a complete Log no-hit witness, using deterministic original enumeration bounded before that question. Earlier fixture outcomes are not used as conclusive no-hit evidence.

## 验证与交接 / Validation and handoff

`npm run check` passed. `test_case/offline/issue144/live-harness.test.ts` passed 5/5: uncertain reservation persistence, uncapped ledger beyond historical caps, exact preparation binding, cold/resident/raw-copy classification and off-mode zero automatic work. All-case local SSE preparations `r-preflight-5` and `r-preflight-6` passed all seven cases. Final strengthened targeted checks passed: A in `r-final-preflight` (18 requests), B in `r-b-final` (3), C3 in `r-c3-final` (3), E in `r-e-final` (27). C1/C2/D were unchanged from the all-case pass (2/1/3). Every call was local SSE. Owned PG was stopped after each run; first failures and database dumps remain private. These are development preflights, not a frozen live receipt. Remote provider reservations: **0**.

From the final combined committed candidate, root must create a new preparation because commits change the freeze:

```sh
env -i HOME="$HOME" PATH="$PATH" LANG=C LC_ALL=C node --import tsx test_case/online/test-issue144-live.ts --describe
env -i HOME="$HOME" PATH="$PATH" LANG=C LC_ALL=C node --import tsx test_case/online/test-issue144-live.ts --prepare r-frozen
env -i HOME="$HOME" PATH="$PATH" LANG=C LC_ALL=C node --import tsx test_case/online/test-issue144-live.ts --live r-live r-frozen
```

The final optional argument selects comma-separated cases for an authorized affected-case rerun. Each new run ID is unique. A pending/uncertain ledger reservation requires evidence reconciliation; deleting the lock/ledger or choosing a new run does not authorize resending it. Stage the approved independent credential only in the ignored owner-mode test credential directory before live. Root owns live identity verification, dispatch, independent semantic review and final private NAS archive/restore verification; this package does none of those steps.

## 限制 / Limits

This is scoped synthetic evidence, not the full #122 benchmark or its original R03 native provenance/external-effect trajectory. B does not exercise a distinct pending candidate; D does not simulate every lag/rebuild/stale-withdrawn-index branch; those remain focused correctness coverage. Task execution is synthetic. Fixture answers do not demonstrate live reasoning. Any live source, exit, publication, identity or semantic failure remains failed/unfinished and is preserved; success is never inferred from fixture replies. No aggregate model-ranking claim is supported.
