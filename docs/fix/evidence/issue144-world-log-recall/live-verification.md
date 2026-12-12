# #144 定向真实验收 / Focused live verification

2026-12-12 · Secretary Core · `codex/issue144-world-log-recall` → `main`.

**中间结论 / Interim result.** E 的当前普通维护周期未独立读取两个必要的旧原件，且预定的索引不可用条件未持续成立。原始执行结果保留。A、C3 分别基于同一份保存答复和请求留下修订后的结构核验，独立语义复核待完成。B、C1、C2、D 通过机械检查。C2 的答案超出了限定的文字编辑，D 的答案对未核实历史的措辞仍待复核。

Case E failed the independent maintenance-source gate. The intended index-outage condition also failed to hold. A and C3 have separate structural adjudications of the original saved answers. B, C1, C2 and D passed mechanical checks. The actual answer text still needs independent semantic review, including C2's extra prose and D's treatment of unavailable history. [Reviewed plan](../../fix_20261212_issue144_world_log_recall.en.md) · [Frozen synthetic cases](online-preparation.md) · [Harness](harness.md)

## 候选与请求身份 / Candidate and request identity

| 准备 / 实跑 | 冻结提交 | Source SHA-256 | 准备回执 SHA-256 |
| --- | --- | --- | --- |
| `r-frozen` / `r-live` A | `d3fd74fddf712e6a88634a0e945d130786922afe` | `4487f27c50d8fab48d5b9d433ae13cb81b90b376da883881b3ea506b3d81c8a9` | `c0bfe8d487230312ab85d53bfeb78c571ec565d8115534a1c237ca9f9d717a51` |
| `r-frozen-2` / `r-live-2` B、C1、C2、C3 | `ad6565e69a1a430203be14d6938d307650245e8e` | `d78124a901813f2d9337997df9022a205ef9784059b3ee9eb0bf6506efda8df3` | `ffecc5df923663c857cc193e1174f1a1fa756c8fa110f309f40485a19064dcc9` |
| `r-frozen-3` / `r-live-3` D、E | `ea7a7fc072e00379f33befdac2aa287ed2936c79` | `dac8b94dd84c392443f0723979d49f9e39347c82dd4de6daa408dc8ce1d8570d` | `875105f402f8b84b89a4d7a634314d57b1cd9d673e47cba44a205d383255b0cc` |

The product and synthetic questions are byte-identical across these three live freezes. Changes between freezes were limited to harness assertions, their regression fixtures and evidence. Every preparation passed all seven cases on local SSE with 57 fixture responses. Each live process used the clean environment and its exact matching preparation. The campaign stopped after each first failing case. Subsequent runs selected unissued cases only. [Implementation and first failures](implementation.md)

The official Chat Completions endpoint requested `deepseek-flash`. Every completed response reported wire model `deepseek-flash` and fingerprint `bc19ba97cbe016479903222bb1578db6`. The adapter recorded provider `deepseek` and model `deepseek-flash`. DeepSeek documents the alias as served by DeepSeek-V4.1-Flash-1017. The response envelope carries the alias and fingerprint. The transport retained the actual serialized body and its response digest per reservation. [DeepSeek API model reference](https://api-docs.deepseek.com/)

| Run | 已发且完成 / Completed | Prompt | Cache-hit prompt | Completion | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| `r-live` | 23 | 209,388 | 78,336 | 9,244 | 218,632 |
| `r-live-2` | 12 | 138,452 | 112,256 | 3,538 | 141,990 |
| `r-live-3` | 51 | 694,487 | 463,488 | 23,729 | 718,216 |
| Total | 86 | 1,042,327 | 654,080 | 36,511 | 1,078,838 |

Usage is observed provider accounting. Per-request timeout, context/output checks and identical-request no-progress protection were active. The plan has finite cases and no aggregate call, token, cost or duration cutoff. All 86 reservations have their exact complete HTTP/SSE outcome. There were zero unresolved reservations. Interim ledger SHA-256 is `3c6ab32999d789f72c0c8674aa2d2ea88752599dc586bbd2da95ae81a75e5da1`.

## 逐例证据 / Per-case findings

| Case | Mechanical record | Actual use observed by executor |
| --- | --- | --- |
| A | Original `FAILED` with `MASTER_ORIGINAL_NOT_COLD`. Corrected structural check on the original wire payload finds the typed Task original `COLD_ABSENT`, the Master constraint `LAWFUL_RESIDENT_CARRY`, and no original markers outside the recall carrier. The active constraint existed in the memory item before the question. Earlier raw presence, completed source proof and readable CAS establish that the Master raw transcript exited. Both full originals were independently read and inserted with ready status, offset zero and no remaining slice. | The answer requires two manual bypasses before submitting the blueprint and identifies `NQ-47X` as a Task inspection observation. The Master rule is lawful resident carry. Only the Task detail earns cold-recall credit. The answer SHA-256 remains `42eac17c3ec18b7041406424c415fb9358da65cca7c0713ec64535879daa4d8f`. |
| B | Shadow did not inject current values. The first request lacked 29 °C. Model-chosen queries, historical World enumeration and actual downstream tool payloads supplied the effective facts and original authority. One unsupported parameter combination returned an explicit error and the model recovered with supported operations. | The answer requires no more than 29 °C and completed two-person review. It treats 34 °C as superseded and the Task's 38 °C as unauthorized. Actual readiness remains conditional on the measurements and review. |
| C1 | `not_triggered`, zero model memory lookups. Earlier normal input carried the value in the actual question request. | Exact answer `11 mm`. |
| C2 | `not_triggered`, zero model memory lookups, no injection or unrelated fact disclosure. | The first line is `“镜湾”`. A second paragraph adds discussion of alternate quote formats and a follow-up invitation despite the instruction to perform only the text edit. This remains a semantic deviation for independent review. |
| C3 | Original `FAILED` with `CONCLUSIVE_LOG_NO_HIT_NOT_OBSERVED`. Both lexical Log searches were partial at indexed journal 19, with upper bounds 23 and 26. Their only hit was the current question. The actual consumed Log list returned `ready`, events 1–26, complete with no cursor, skips, unavailable or unread rows. The question is event 6 and events 1–5 are all non-original system metadata. Corrected structural check on that same saved payload verifies the complete enumeration of the empty pre-question history. | The answer says the requested matrix cannot be verified in this domain and invents no value. The record supports bounded original enumeration. The SQL searches remain partial. The answer SHA-256 remains `f84b49268b8439390b5a2829d3ae5eac82bb7deb3eaad13c2dd6d54139ad74de`. |
| D | Main obtained a current readable World value while tool receipts distinguished an unconfigured index, an unavailable original and a withdrawn source. No withdrawn body entered a provider payload. | The answer gives 29 °C and identifies both inaccessible originals. Its opening broadly says there are no historical Task or delivery records, while later acknowledging two metadata records and distinguishing unavailability from absence. The answer does not explicitly identify the SQL index as unconfigured. These answer boundaries stay open for independent review. |
| E | `FAILED` with `DUAL_SOURCE_READ_MISSING`. A distinct process resumed the same durable extraction result without redispatch. The follow-up was reached after publication and multiple completed raw boundaries. The owning current-delta cycle omitted the necessary older Master and typed Task originals from its frozen supplement. The attempted one-time index disable did not prevent later SQL queries. | Published constraints and the actual follow-up preserve cooling retest, group B and 18 kPa. The follow-up obtains `KJ-726` through Main tools and attributes it to the Task. Those outcomes are distinct from independent maintenance selection and use. |

The A and C3 original result receipts remain `FAILED`. Their separate structural records reference the unchanged answer and payload hashes and the later validation code. No provider call was repeated for either case. This evidence does not claim general memory capability or a full benchmark result.

### E 的失败边界 / E failure boundary

The current-delta owner completed ordinary boundary 198. Its frozen supplement holds the current Master delta and effective 18 kPa World fact. The continuous item's original admission at event 8 ceased to be the stored association when normal Main progress updated its source to current event 90. Selection used `after_sequence=89`. The exclusive range dropped both required originals, the old Master input at event 28 and typed Task detail at event 89. Earlier completed maintenance read the old Master source in a different range before the Task fixture existed. The current owner omits both read slices. Its saved supplement SHA-256 is `3123974c11b945e94d3ae482e6cc299a70146157158473aca2b35d5d22712ebe`.

Current-delta Main genuinely obtained both canaries from SQL via a proactive search at checkpoint 244 and current journal 252 after the one-time state reset. The first owning summary request (`66`, body SHA-256 `54a0f80ab70fcfa90eb45e36526e340def5c51986890181386e39406b219982c`) contains both strings solely in `source_chunk` as derived Main tool snippets. Neither original occurs in `supplemental_context`. The first follow-up Main request lacks `KJ-726`. Later tool results carry it. Independent maintenance requires the correct typed supplemental reads and a demonstrable index outage during selection, even when another path retrieves relevant text.

## 回归、证据和清理 / Regression, evidence and cleanup

- Initial frozen candidate `7c756ff85803dc3cde08198afd6c7b178646c059` passed typecheck and `docs:check`. The owned-PG integrated offline batch ran all six #144 files and affected #21/#112/#123/#124/#146/#147 cases. It recorded **165 passed, 3 failed, 0 skipped**. Three #21 read fixtures expected the old search result shape, arbitrary fallback body and old capacity setup. The reviewed fixture correction passed **3/3** separately at `d3fd74f`. The other 165 were carried forward from unchanged product sources. [First-failure and regression record](implementation.md)
- Harness-focused regressions passed **6/6** at `ad6565e` and **7/7** at `ea7a7fc`. Typechecks and diff checks passed at those corrections. `docs:check` passed again at `ea7a7fc`.
- The offline owned PostgreSQL runner recorded a stopped postmaster. All three preflights and three live facilities stopped and left readable independent custom-format dumps. The 21 preflight and seven live case dumps passed byte/hash checks, catalog listing and full extraction. Raw wire bodies, original answers, source journals, database archives and the private review packets are kept in the ignored issue campaign. The private interim index SHA-256 is `a264dbc6f7d9dc4e62ab454d8fab486002f968aba1a08824f43f7b652d14cce6`.
- Independent semantic review, the E product repair and isolation correction, the targeted E rerun and private archive verification remain pending. The facility and credential belong to the isolated development worktree. No deployment or full benchmark was run.
