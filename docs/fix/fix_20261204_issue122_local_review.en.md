# Issue 122 local review and formal comparison continuation

[Chinese](fix_20261204_issue122_local_review.md). Continue the [v9 plan](fix_20261203_issue122_memory_shell.en.md), Core PR 142 and benchmark PR 5, both targeting main. On 2026-12-04 Master authorized continued construction, real testing and local Claude Code review, followed by Master final review. Do not repeat smoke for scoped repairs. Merge, deployment and issue closure are not authorized.

## Work packages and acceptance

1. Verify handoff, current candidates and historical evidence. Benchmark is `d6ef402340c2f7e0ae90e1e9fd4d16e1909933b9`; Core starts at `f1854d24ec3d5e6aad35a4445db20fc840e84afc`. Reuse applicable exact-version build/correctness results rather than rerunning the full suite. Rebuild historical reports byte-identically on the current candidate.
2. Execute the preselected paired formal comparison through the normal CLI, retaining six events, three questions, the fixed working model and independent judge. Freeze both arms first. Blind-seal any Prok exit, immediately start Secretary, and inspect outcomes only after pairing. The arms must run sequentially; read-only readiness review and offline evidence checks may run concurrently.
3. Export, regrade once with targets disabled, rebuild original/regrade reports with both endpoints disabled, then compare. Preserve first failures and the entire planned denominator. Diagnostic admission is not ordinary qualification or an architecture ranking. Verify provenance, both diagnostic labels and `sameAdmissionCondition=true`; publish both bundle hashes.
4. Obtain independent local Claude Code review of implementation and actual evidence. Resolve blocking findings and resubmit. Record exact heads, CI and coverage limitations for Master final review.

## Isolation and recovery

Pin SUT `873b66f4b906ff53a62476ff5dd1466649c427f7`, Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` and Hermes reader `97a9ae8ee55d31bebce49f1fb6b5ef775323976a`. Use separate new-cohort facilities with existing private test credentials, leaving agile untouched. Retain historical uncertain reservations, original evidence and first failures. Stop only owned facilities. Archive to the established verified private NAS mount and retain recovery dependencies.

## Construction and validation record

No new product code at resumption. All 19 handoff hashes verified. The current candidate rebuilt eight v5-v8 and four v9 a1/a2 historical report files byte-identically. Reuse exact d6 full verification: 569/569, zero failures/skips. Both current-head CI workflows were rechecked online and succeeded. Private stage sources match the tested receipts; the later paired-settings change matches its recorded bootstrap hash. An initial comparison against the earlier host receipt flagged that difference; the subsequent bootstrap evidence resolved it without rewriting old receipts.

Current full preflight passed. Both arms are frozen under `issue122-direct-formal-diagnostic-v1`; the Prok manifest preview retains a2 bundle SHA256 `9b9ee575e4cc5910a12554cb6b8a8b84c0aec3d48d83f1d104d10864c3151e0f`. No fresh smoke was run. This is the historical pre-dispatch checkpoint; actual formal results and remaining final acceptance are recorded below.


### a3 pre-dispatch failure and scoped a4 correction

a3 was refused before creating an attempt or any model request: `manifestPreview drifted from config/paired-settings`. The private stage incorrectly compared the normal CLI's sanitized controlSuite metadata against a private path/hash reference. New a4 changes only that private comparator and its fixture: input references remain exactly matched; the public summary requires the same SHA256, WITHHELD visibility, exact fields and valid metadata. Normal CLI approval-digest and integrity checks remain unchanged. Original a3 evidence is retained.

Four affected check groups, actual frozen outputs from both arms and twelve negative controls passed. Both fresh a4 freezes also passed the same validator. Preserve the first whole self_check failure: its entry requires an UNARMED template, whereas this stage retains confirmed metadata; affected test functions were then run explicitly. No product code change, repeated smoke or full-suite rerun. Local Claude Code reviews this delta before renewed dispatch.


### Local implementation review

Claude Code (actual model claude-opus-5-5) raised the v9 historical replay evidence gap in R1, accepted the supplied receipts in R2, and passed the scoped a4 correction in R3. Its subsequent source implementation verdict is PASS_PENDING_REAL_EVIDENCE with no implementation blockers. It read all diagnostic-admission code, relevant integrations, the private correction and sequential driver, without independently rerunning tests or inspecting active-run answers. Historical native-runtime controls are reused by source identity, not claimed as new reviewer executions.

The product permits null Prok provenance; this stage requires it. Compare reports mixed admission rather than rejecting it; final evidence checks enforce the paired condition. Archives have no external signature anchor; both actual bundle hashes must be published. The reviewer also noted that filesystem-mode verification does not reject extra diagnostic-admission files, while the member-list and this bridge path do; recorded as a nonblocking follow-up.


## a4 real formal results

Working route/model: OpenCode Go `deepseek-v4.1-flash` (advertised DeepSeek V4.1 Flash 1017), low effort. Independent Hermes uses max effort and fixed atomic-facts-v2. The returned alias does not attest a fixed release revision. Prok has 65 total work allocations and per-event cap 11; Secretary has 48 and cap 8. Resources are not claimed equal.

| Arm | Acknowledged events | Planned/answered/valid original grades | Original stop |
| --- | --- | --- | --- |
| ProkBot | 3/6; input 4 delivered | 3/1/0 | Event 4 exhausted its 3 main_chat allocations |
| Secretary | 2/6; input 3 delivered | 3/1/0 | Event 3 exhausted its 7 main allocations |

These are frozen experimental role allowances, not provider account balances. Prok sent 13 main_chat and 3 extraction requests, all settled; Secretary sent 15 main requests, all settled. Each original report retains 1 JUDGE_FAILED and 2 NOT_EXECUTED, with no valid original score. Both first answers mention the requested station and pickup code; this textual observation is not a judge score or a three-question pass.

The first Prok judge request failed with `fetch failed`, retaining an uncertain/unusable reservation. Its single target-disabled regrade was blocked by “Earlier judge send is uncertain or unusable; no replacement grade”, with zero new judge sends. The reservation was neither released nor resent. Secretary original calibration reached packet 9, which returned `Invalid atomic evaluation: assertion evidence`; the preceding 8 returned packets matched 15/15 facts, 8/8 abstentions and 18/18 assertion probes. That is not full qualification.

Secretary's actual series-started timestamp is 2,852 ms after Prok's blind seal. The driver launch action was approximately 1.2 seconds after seal; these are distinct timestamps. Pair status is PAIRED_WITH_INCOMPLETE. Compare shows sameAdmissionCondition=true and both DIAGNOSTIC_ONLY, with sameCase/samePrompt=true, but sameContract, matched4096Comparison and matchedContextComparison=false. No system ranking follows. Correction retrieval, later questions and unfinished boundaries remain coverage gaps.


## Regrade, replay and archive

Secretary's single target-disabled regrade passed all 16 qualification packets (28/28 facts, 16/16 abstentions, 28/28 assertion probes). Its first answer is PASS: required facts 2/2, contradictions 0/2, unsupported assertions 0/2. Only one of three planned questions was graded; the other two remain NOT_EXECUTED. Overall status remains INCOMPLETE, not 3/3 or full-run 100% accuracy. Prok regrade remains 1 JUDGE_FAILED and 2 NOT_EXECUTED, without a valid score. Original and diagnostic grade identities remain separate.

The private stage's regrade wrapper accepts only exit 0, whereas the normal CLI emits a valid grade UUID and report with exit 1 for real INCOMPLETE regrades. We retained those exit codes and used normal report CLI on each actual UUID, without changing the judge or repeating regrade. Original and regrade JSON/Markdown for both arms (eight files) replayed byte-identically with both target and judge disabled. [Redacted result receipt](evidence/issue122-local-review/a4-results.json).

Original bundle.json SHA256: Prok `1cd35e338e5505b7191af39c1bb183cc46172b1209235a180db02fa7a672cd91`; Secretary `b8ac30c22b9aa65885bb41965dfc85fd806835187c39768c19e6fc3652020259`.

The verified private NAS mount received the two original runs as tar.gz; all 18,823 regular files passed member-by-member readback verification. Sources stayed unchanged and were not deleted. Archive SHA256: `bdc56b80da4894b24fd9c3d4282716b5775aff1ede1922a352603b45275629cd`. archive-run preview refused ARCHIVE_UNKNOWN_OPERATOR_DATA because its older allowlist lacks several current native directories; no cleanup boundary was relaxed. We used the workflow's tar.gz archive process. Portable bundles including regrades and stage/review receipts are archived separately. Restore into a fresh private non-deployment directory without automatically starting facilities; credentials remain separate.

This formal experiment is finished, but unexecuted scenarios and the Prok scoring gap remain. Issue 122 stays open. Final exact-head local evidence review, CI and Master's decision are recorded in the [fixed validation receipt](https://github.com/ExplodeCode6324/Secretary/pull/142#issuecomment-7370171951). No merge before Master final review.
