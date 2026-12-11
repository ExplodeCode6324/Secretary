# Post-review focused real-summary R3

Run `issue124-live-r3`, code `c60879a376ea3b337d432868f3c0519fe86f009c`; harness SHA-256 `f81ed49c7711b4d5c73aeb824724c0cc1c3628afc172ca041f43554c825ac2b9`, scenario SHA-256 `ecb6e113b76e15b9d2483e7f31e99cbd5e17c7201d66950bf9042b3ed15ae344`.

**PASS**, exit 0, one actual HTTP call. A synthetic seeded item had `budget <= 300` and `no debt`; a source correction requested 450. The real summary model produced one validated explicit retraction. After the normal authority merge, constraints were exactly `no debt` and `budget <= 450`; the old 300 value was absent. This tests the new summary/merge protocol directly and does **not** claim a new normal-Main selection run. Eight normal-Main scenarios remain tied to R1/R2 versions.

Requested/adapter/wire identity: `deepseek` / `deepseek-flash`. R3 cap 5 used 1. Aggregate ledger: **92/96 reservations, 91 completed, one R1 failed response, zero unresolved**. Original R1 errors and R2 preflight failure remain preserved. No benchmark run or score gate.

Hermes executed the frozen single run and stopped its marked socket-only PG; scheduler checked result/constraint values and independently confirmed the server stopped. Private ledger, freezes, logs and journal/CAS remain retained. Final owner follow-up targeted checks: 20/20 PASS after the Settings authority projection and legacy write minimization changes. Independent re-review and PR CI remain pending; merge/deploy/closure are unauthorized.
