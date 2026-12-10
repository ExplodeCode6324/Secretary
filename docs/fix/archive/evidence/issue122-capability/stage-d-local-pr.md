# Issue #122 Stage D local PR and validation receipt

## Candidate

Core review base: `c0a141a`. Benchmark candidate: `846b042095c652d1b622d6eb1926345a07977bc1`, branch `codex/issue122-stage-d`, target main. Benchmark D base: `21e900b4ba435a033aff99938ffaec4cd3cd7a86`. No remote PR, push, merge or deployment was performed. Core receipt commit is supplied externally to avoid a self-referential hash. Existing workflow edits are excluded.

Stage D adds configuration-driven native execution and independent scoring without changing C2 questions/answers. `npm run benchmark -- measure-v2 all --config <private-config>` performs prepare/run/grade/report. The same entry supports prepare, run, grade, report, export, stop; no question or grade copying is required. Fixture/scripted-native routes are explicitly separate from E candidate routes. See [English delivery](stage-d.en.md), [中文交付](stage-d.md), and [C3 superseding notice](c3/handoff.md).

## Exact final validation

| Check | Result |
| --- | --- |
| `npm run verify` on frozen 846b042 | Exit 0; 630 tests, 625 pass, 0 fail, 5 default skips; 1355 seconds |
| Explicit three native runtimes plus real npm CLI | Exit 0; 4/4, no skips; 152 seconds |
| D3 pinned reader, including no-bytecode regression | 18/18, no skips |
| D4 private-plan sentinel/CLI focused tests | 6/6 |
| Native candidate runner hashes versus exact git commit | 24/24 match |
| Core `npm run docs:check` with new files staged | 809 Markdown files, 7468 local links, 0 errors; localization current |
| Post-native benchmark working tree | Clean |
| Post-native owned runtime processes | None remaining; data retained |

Final scripted-native CLI run `f6f253f0-af7a-4cec-a642-528862fc6ee9`, grade `91201bae-d6ba-404d-83ba-933650360be9`: 3 runs/12 observations, 20 local target requests, 12 local pinned-Hermes judge requests, 12 deliberate nonanswers correctly FAIL. Offline report with targets/judge disabled matches. This is program correctness evidence, not memory performance or C16 acceptance. No external model provider was invoked.

Private logs under benchmark `.local/issue122-stage-d/d4/`: `verify-final-r4.log`, `clean-native-final-r4.log`, `final-source-attestation.json`, `reader-pycache-r1.log`, `oracle-canary-r1.log`, and the final native-cli receipt named by its run ID. First failed rounds and original data remain intact. The full suite's synthetic root failure fixture was moved unchanged to its private first-failures directory with SHA-256 receipt before native candidate preparation; no tracked file changed.

## Review and scope

Claude R1 requested changes; R2/R3 findings produced further local repairs. R4 was PASS_PENDING_CI and did not request code changes. The coordinator will provide final test receipts and exact Core commit for final reviewer confirmation. Master acceptance remains separate.

C3 r5 changes only Master's approved correction of pi same-process new_session, retaining sample counts, C2 question/answer content and other contracts. Actual C16 M1/M2 are UNRESOLVED for all arms: exit is immediately followed by restart and has no intervening live_request before probe. Additional native fixtures prove adapter wiring only. pi host-context/summary ABSENT derive from one zero-message observation. Secretary/Prok same-process rotation remains genuinely UNADAPTED. Prok same-UID socket and matcher retry/out-of-order limitations, oracle-sentinel limitations, and ordinary-maintenance/long-load quality remain disclosed in the bilingual delivery.

本回执仅证明阶段D程序实现及本地脚本端点验收；E真实模型与F能力结论未执行。准确提交、首错、清理与剩余限制均保留，最终Master验收及后续发布仍独立处理。
