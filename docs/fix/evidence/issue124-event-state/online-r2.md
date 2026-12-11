# Focused live verification: final receipt

Master explicitly removed benchmark infrastructure and score gates. These are synthetic, isolated normal-Main tests, not comprehensive benchmark qualification. Core code is unchanged between R1 and R2; R2 changes only harness transport-stop and per-scenario limits.

R2 code: `5d450c02324030234f00805a2b21adb03df4120c`; run `issue124-live-r2`; harness SHA-256 `059950f108acf75771268738e4734f20eb232805ec7767e6f946151231d394bc`; scenario SHA-256 `9f49cd79fc0b095ae09009787000b4a60306fde41d6ca52cc0de2d9e4adf3184`. Requested/adapter/wire model: `deepseek` / `deepseek-flash`. Private freezes, journal/CAS, request hashes, call ledger and original logs are retained locally; no credentials or raw reasoning published.

| R2 scenario | Result | Actual calls / cap | Observed state |
| --- | --- | --- | --- |
| commitment-waiting | PASS | 7 / 10 | OPEN → WAITING → CANCELLED, residual cleared |
| terminal-reminder | PASS | 10 / 12 | CANCELLED preserved after summary/restart and old reminder |
| explicit-correction | PASS | 12 / 12 | New 450 constraint retained and answered after summary/restart |

R2 exit 0: 29 completed HTTP responses, no failed/uncertain reservation. Aggregate R1+R2: **91/96 reservations, 90 completed, one failed response, zero unresolved**. Combined eight distinct scenarios have passing evidence. R1 remains **5 PASS / 3 incomplete** and is not relabeled; see [first-run receipt](online-r1.md). R2 was a fresh isolated run, no ambiguous-operation replay.

A dispatch instruction mistakenly retained the R1 freeze path on the first R2 launch. `CODE_FREEZE_MISMATCH` rejected it before any HTTP. Launcher/error evidence was preserved separately; the corrected single launch used R2 freeze. This consumed no model budget. R1's transport-stop defect and two counted subsequent requests remain disclosed in its receipt; R2 refuses every HTTP dispatch after a transport error.

Scheduler checked scenario results, durable state/progress stages, call ledger and exit receipt. Hermes stopped the marked socket-only PostgreSQL cluster; scheduler independently confirmed no server running. Owned data and private evidence remain retained. No agile data, credentials or deployed service was used.

## Coverage boundary

Correctness fixtures and live behavior are separate evidence. Live checks cover item complete/cancel, commitment partial/complete, waiting/cancel, same-ID explicit reopen, terminal reminder suppression, old constraint and explicit correction. They do not establish population-level memory quality, live Task execution quality, native terminal visual acceptance, or a comprehensive benchmark pass. Native manual terminal checks and a real SIGKILL specifically during Settings atomic commit remain NOT_TESTED; injected commit failure and other process recovery fixtures provide narrower evidence. No merge/deploy/closure is authorized.
