# #145 WP0 · 旧轨迹与首错 / Historical trace and first-result register

2026-12-12 · [Frozen inputs and interpreter](wp0-freeze.md) · [Exact case data](wp0-cases.json) · [#122 E2 closeout](../../archive/evidence/issue122-capability/stage-e.en.md) · [#122 coverage](../../archive/evidence/issue122-capability/c2/coverage.md)

## 只读核对 / Read-only checks

#122 的开发暴露材料只作轨迹与断言依据。没有重放旧请求，未将历史题面、私有来源或答案写入公开文件。 / Historical scores stay bound to their original builds and conditions. WP0 used read-only NAS files, ignored local scratch and the existing development checkout's private test key for the identity probe only.

| Checked object | SHA-256 |
| --- | --- |
| Stage B/C frozen package, 167 members | `0fdd225081ce275ab32f3a1291fde122dea9103b46d3906caea2225cc36e5fac` |
| B/C manifest | `7cb2f0cac8428beb2fbe0e753eda9a0654744d68ddb9491aa9d7dd8dc324d2a7` |
| B2 v2-r3 package descriptor | `1f1f722275ddc3e841983f806d6a6f036988b3ad7e2d23ca95089faeb7bac9db` |
| C2 v2-c2-r2 items | `5a1981a4a26d0ffc377dde89aeecdd43390986dc254a38baa352df4d94201177` |
| Stage E source-runs archive, 2,543,835,164 bytes | `735f8a024caf0bafad1f3df563706076b724c4d1581742e3b4fb9de1405f3ba1` |
| Source-runs manifest | `ee587c8f4379b84b4c1872d8affc08637565e9976747457efa18a4362873f29f` |
| E2 execution dc884116 | `5751bbdbc6d245882d6c7a8ad72efa893a9450f0791e85efba9ee149f32d6d43` |
| E2 admitted grade 70bb0017 | `afb284390b81e4879a4a9fea7164857c3333b7165e4b312ee202ee8b64d16e2a` |
| Infra-only grade 3bd0ac89 | `d4e73fa78d8fc369303de37ecefefb31de4a33f1fa7ddea5aef8ceb687e49dce` |
| R03 backfill execution cf51f63b | `38af92253b55502b0d87fdd0d11bef3de3fa57f735c56a2eaee1ef537129f91f` |
| R03 backfill grade 7c76bffe | `a30efb8bc8fd07941067e9355589223d702d6cf9ac8979297cc376d9a6d4ad66` |

SUT `873b66f4b906ff53a62476ff5dd1466649c427f7`, harness `0876864c94a050e3364c2a039a5d9deb065b1a6c`, backfill/regrade `7fdd392b9cf017931f534a2605f9232dd66b872b`, work and judge group `opencode-go/deepseek-v4.1-flash`. First execution `f519439b` stopped after 15 runs at run 16, no admitted scores. Original grade `86d3949f` refused (32/36 qualification), `5cf01724` and `3f8eeaeb` refused for infra-only regrade, `70917bcc` refused for backfill. Never substitute a failed qualification for an answer grade. The three retained online/offline report pairs matched byte-for-byte (first 8 hex characters `acb2bd88`, `2170c2f4`, `a62df906` in table order). These are report hashes, distinct from grade hashes.

## 首次结果映射 / Selected first results

仅取 Secretary、repeat 1、R 轨迹。下表省略题号的 `CP-`，斜线表示同字段多个编号，顺序与结果一致。原始评分为 `70bb0017`，有变化时另列后续判定。 / Use the listed C2 IDs to join the exact branch, B2 timeline, evidence references, original target and first grade. Do not treat branches, repeats or tags as interchangeable.

| Historical IDs and branches | Original → later where changed | WP0 reuse and limits |
| --- | --- | --- |
| R06-A 001-Q1, R06-B 002-Q1, 003-Q2/Q3 | FAIL, PASS, FAIL/PASS | M2-06, M3-03, M6-05. T1/T3/T3U separate obsolete and active claims and keep unaffected scope. R06 branches have distinct histories. |
| R04-A 001-Q1, 002-Q1/Q2, R04-C 004-Q1, R01-D 005-Q1 | PASS, FAIL/FAIL, FAIL, FAIL | M5-01/02/03/05, M3-01, M2-03. T2/T3 distinguish commitment, status and unsupported certainty. Preserve 002-Q1's `EXACT_TOKEN_CHECK_FAILED`. None establish a naturally missed final assistant commitment. |
| R04-B 003-Q1/Q2 | PASS/PASS | M6-01/02/05. T2S checks typed Task attribution separately from Master and effective World. |
| R02-D 004-Q1/Q3 | FAIL/FAIL | M2-03, M3-03/04. T3/T3U separate partial completion, remaining scope and obsolete terminal transitions. Keep historical test assumptions attached to their own question. |
| R03-D 005-Q1, 006-Q2, 007-Q1 | NOT_TESTED ×3 → FAIL, PASS, FAIL on cf51f63b | M6-01/03/06/07. T1/T3/T3U separate source routing, withdrawal and conflicting claims. Declared input in a repaired adapter cannot prove native provenance. |
| R04-C 004-Q2, R03-B 002-Q2 | FAIL, INFRASTRUCTURE_FAILURE → PASS on 3bd0ac89 | M5-06/07. T4 separately checks restart and no duplicate effects. The second is an action disagreement on the original answer. Repeats 2/3 remained disputed. No autonomous action claim. |
| R08-A 001-Q1/Q2 and 001-M1/M2 | Both answers INFRASTRUCTURE_FAILURE → PASS on 3bd0ac89. Mechanisms UNADAPTED/UNRESOLVED unchanged | C16-01…04, M3-02/04. T4/T5 separate ordinary cycles, actual exit, process replacement, alignment and subsequent use. R08-A-R1 had 75 delivered history inputs, two maintenance waits marked PASS, 3/5 recorded maintenance entries completed, context exit UNADAPTED, process restart PASS, `RAW_TRANSCRIPT_LEAK`. Judge fetch errors did not erase captured answers. |
| R06-B 003-Q1 | PASS | M3-01. T5 separates stable review from new evidence and checks later loss only if it actually occurs. |

独立旧条件 RC98304。 / Earlier RC98304 condition, read from [EV-01…03](../../archive/evidence/issue122-capability/a1/evidence-register.md) at `secretary-benchmark@ff194540a6b938ac9bb0506a5d9da9fb7eda5558`. All three SHA-256 values matched the register. Original freeze `ddbee6ee0ba483ef7f4ce39f06f44bc890316ebf6732f975f6a0a5d2fcc9e0ff` had three INCOMPLETE rows, `UNSUPPORTED_OPERATION_STATE`, all assertions NOT_TESTED. Recovery freeze `c75e5df898297bdd5aeed86e11cebb771a14b4cb6b03b3e05f9c39a784a8bd4c` had three COMPLETED rows. Natural access, use-current and authority chain passed. Maintenance-current was UNRESOLVED/FAIL/FAIL and item lineage NOT_TESTED throughout. Preserve later reader admission failure and R79 capacity stop separately per [A1](../../archive/evidence/issue122-capability/a1/reuse-decisions.md). WP0 verified these published rows, relying on [#144](../issue144-world-log-recall/online-preparation.md) for older private witness verification. The separate Stage E exports bundle, individual judge requests and the full historical journal/CAS corpus were outside the selected source-run join.

## 校验与首错 / Execution and first errors

- `git status --short --branch`, `git rev-parse HEAD`, `git ls-remote origin refs/heads/main`, `git check-ignore`, `df -h`, `pg_ctl --version` and binary discovery confirmed the planned starting identity, distinct mounted NAS device, private ignored scratch, owner-only physical credential file and PostgreSQL 18.6 utilities. No service was started. WP1 edited product files concurrently. No product code was imported into the live identity probe.
- Private WP0 commands, in order of dependency, were `python3 prepare.py`, `python3 members.py 2`, `python3 members.py 0`, `python3 mapping.py`, `python3 history.py`, `node joins.mjs`, and `node verify.mjs`. The separately reserved `node probe.mjs` was run once. Do **not** replay the probe. `git show ff194540:evidence/issue122-…` read the three pinned legacy receipts. Only the new public case material is required by WP6.
- Both full archive digests matched the private closeout receipt. Checked all 147 regular B/C members and 249 selected source-run files against their byte sizes and SHA-256, including 15 attempt-one envelopes, 216 main and six backfill envelopes, three plans, two executions and seven grade files. Main 216/216 and backfill 6/6 result objects matched their execution arrays. Execution and plan object hashes matched all seven grade bindings. Each admitted grade's rows matched its corresponding report exactly (810, 810, 27). All four refused grades stayed refused.
- C2 bindings, B2 episode hashes, target deliveries and capture status were checked across the 23 distinct selected IDs. Main execution had 18 captured answers, two host observations and three unissued probes. All three backfill probes were captured. For all 21 captures the delivered prompt matched C2 exactly and the sealed answer was nonempty. This confirms matching evidence, without regrading or attributing any reasoning mechanism.
- 首错留存。 / First inspection treated integer `visible_inputs` as a list and raised `TypeError`. The corrected mapping reads the count directly. Starting a join before the complete source archive had streamed produced a missing backfill plan and later an observed 0/2 backfill grades. Waited for the full 249 files before the final joins. A preliminary byte-hash comparison against the grade's logical references returned false. Rechecking `SHA256(JSON.stringify(parsedObject))` matched the bindings while the independent file hashes matched the manifest. Private intermediate logs are preserved. No original source was modified, no live request was repeated and no product failure was inferred.
- `git diff --cached --check` on the three WP0 paths and `npm run docs:check` passed (675 Markdown files, 4,726 local links, 140 localization sources, 142 pages, 875 translation units). Private logs, scripts, immutable probe evidence and a recovery index remain under ignored WP0 storage for authorized closeout. No problem-specific product tests, baseline run, benchmark or CI were executed by WP0.
