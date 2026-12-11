# First PR CI failure and owner fix

PR [#179](https://github.com/ExplodeCode6324/Secretary/pull/179), first published HEAD `6bf6ed34708ea4327a5d3a658412b38d03a9591e`; [Verify run 48721266585](https://github.com/ExplodeCode6324/Secretary/actions/runs/48721266585).

- Core macOS: PASS.
- Core Linux: FAIL, four tests among 1452 (1446 passed).
- Aggregate verify: FAIL because Linux failed.

Reviewer retained the original Linux and gate logs privately, reproduced the failures locally, and correctly withheld acceptance. Three `runtime/settings.test.ts` cases and one `runtime/activity.test.ts` case rejected `MemoryItemState.item.source_event_ids` entries that were not UUIDs. The owner's previous affected set omitted these runtime suites after the Settings source-sequence change; macOS CI does not select them either. Earlier baseline passes do not establish the later candidate's behavior.

Root cause: Settings frozen extraction messages include internal `hash:index` snapshot keys as well as real journal event IDs. The new Settings merge passed all keys to a field reserved for events. Owner fix filters through actual Store journal lookup, requiring `main.message`, the same session, and sequence at or before the frozen source cut. Snapshot keys remain in their original source evidence; they are not forged into event identities. No schema or assertion was weakened.

Local verification includes the two previously omitted runtime suites plus issue124 Settings catchup and issue2 summary/Settings. First local run: 30 PASS, 0 FAIL, 3 PG-dependent SKIP. Those three SIGKILL recovery cases were then run against the verified owned socket-only PostgreSQL facility: 3/3 PASS, zero skips. The facility was stopped after testing. Typecheck, docs check and diff check pass. Reviewer must independently review the narrow fix, update PR #179 and rerun exact-HEAD CI. No merge/deployment/closure is authorized; live aggregate remains 92/96 without additional calls.
