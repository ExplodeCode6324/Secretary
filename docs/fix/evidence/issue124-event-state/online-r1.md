# Focused real-model R1 result and R2 freeze

R1 code `6d041b5dd46463d54684816c8a090018d99d6c2e`; run `issue124-live-r1`. Eight normal-Main synthetic scenarios, requested and observed wire model `deepseek` / `deepseek-flash`.

R1: **5 PASS / 3 incomplete**, 62 actual HTTP reservations (61 completed responses, one HTTP 500 response failure, no unresolved reservation). PASS: ordinary item complete/restart, item cancel, compound commitment partial/complete, explicit same-ID reopen, old constraint after maintenance/restart. Waiting reached OPEN/WAITING, and terminal-reminder reached CANCELLED, but their final stages exhausted the eight-call scenario caps. Explicit correction encountered HTTP 500 and later its cap. Initial failures are preserved; none are relabeled PASS.

Harness deviation: the R1 transport-stop flag was checked at the scenario boundary, allowing two additional HTTP dispatches after the HTTP 500 (reservations 61 and 62). Both are counted within the original 96 ceiling. R2 checks this flag before every HTTP request, preventing Host retry machinery from dispatching after a transport failure. Local cap refusals may appear as adapter connection errors; ledger counts distinguish these from actual requests.

R2 is a new isolated run, not a replay of uncertain operations. It rechecks only the three incomplete synthetic scenarios under remaining approved aggregate capacity: waiting 10, terminal-reminder 12, explicit-correction 12 (maximum 34, aggregate maximum 96 including R1's 62). Per-scenario limits are frozen explicitly; code checks their sum against remaining ledger capacity and refuses unresolved reservations or reused run IDs. Exact code/harness/scenario hashes and isolated paths are frozen privately before dispatch. No benchmark score or new funded allowance is requested or assumed.

R1's owned PG was stopped and verified; evidence and original logs remain private. R2 result is pending; no merge/deploy/closure authorization.
