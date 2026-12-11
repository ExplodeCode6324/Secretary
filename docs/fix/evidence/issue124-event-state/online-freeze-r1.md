# Focused real-model freeze R1

Master explicitly replaced benchmark infrastructure/score gating with focused normal-entry real-model checks. This is not a full benchmark result.

- Run ID: `issue124-live-r1`.
- Requested provider/model: official `deepseek` / `deepseek-flash`. Record adapter and returned wire identities separately.
- Eight synthetic scenarios: ordinary item completion/restart; item cancellation; compound commitment partial then complete; waiting then cancellation; terminal historical reminder across maintenance/restart; explicit same-ID reopen; effective old constraint after maintenance/restart; explicit correction after maintenance/restart.
- Every scenario uses normal Main input and model-chosen tools. No forced target mutation or external grader. Task scope/unknown effects and races are covered by correctness fixtures; this batch does not claim live Task-effect acceptance.
- At most eight real HTTP dispatches per scenario (64 maximum in this freeze), with the approved aggregate ceiling of 96 across freezes. Reservations are persisted and fsynced before send. Consumed/uncertain run IDs cannot be reused. No automatic paid rerun. Transport failure stops remaining dispatches.
- Exact code, harness SHA-256, scenario SHA-256, credential path, owned socket-only PG DSN, empty temporary data root and shared ledger path are frozen privately before launch. Credentials come only from the nondeployment test-credentials directory. Never use agile data or keys.
- Codex owns freeze/ledger and acceptance; Hermes executes the single frozen command and reports results. No PR, merge, deployment or closure is part of this dispatch.

Status before dispatch: local targeted correctness and type/docs checks passing. Actual counts, serving identity, first failures and limitations will be recorded in the result receipt. No benchmark score is required.
