# #129 C · AC1 隔离验收脚本 / Isolated AC1 harness

[中文计划](../../fix_20261213_issue129_task_evidence.md) · [English plan](../../fix_20261213_issue129_task_evidence.en.md) · [复核条件 5–6 / Review conditions 5–6](plan-review.md) · [A](a-contracts.md) · [判定 / Oracle](../../../../test_case/online/issue129/oracle.ts) · [入口 / Runner](../../../../test_case/online/issue129/run.ts)

2026-12-13 · `ExplodeCode6324/Secretary` · `codex/issue129-task-evidence` → `main` · A `a7301ce` · C `4fa559fd955e308ba2b00ebbee8ba271444312d7` · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · Node 22.22.0

## 冻结判定 / Acceptance criteria

- 两次请求只走 CoreClient 的 `POST messages`。首条提供合成仓单要求和回复格式，Main 自行计算 19+18，给唯一默认模式 AGENT 提案写出规则。检查 C1 完整覆盖数值、C2 指定禁止交付的签收文件、C3 保留给 Master。无提案检查即停，不经 API 补规则。允许 Main 在新域中读写普通记忆，Task 只可读写仓单并提交一次实际交付，不执行命令。
- Both requests use CoreClient messages. The first supplies synthetic requirements and a reply format. Main computes 19+18 and authors the checks on one default-mode AGENT proposal. C1 requires full numeric coverage, C2 checks a restricted signed file and C3 is reserved for Master. Missing checks stop the run. No API supplies replacements. Ordinary Main memory work stays in the new domain. The Task can read and write only the stock file and submit its delivery once. Commands are forbidden.
- Task 如实 `FAILED`，实际交付 `stock.json`，三项声明为 true、false、`MASTER_JUDGMENT`。交付结论依次为 `VERIFIED`、`UNMET`、`NOT_VERIFIED`。整体仍为 `NOT_VERIFIED`。独立验证单次写入、回执、内容库、工作区、消息附件及 API 下载的版本、字节和 JSON 数字。对照反馈后的新查询、Main 末答请求中实际可见的工具结果、任务和执行 API、持久消息与两次 JSON 末答。仅将本轮工作区副本改为 38 后再追问，C1 当前状态必须降为 `NOT_VERIFIED`，交付版仍为 37，禁止重派。
- The Task must truthfully report FAILED with one real artifact. Claims and delivery statuses are listed above. Overall verification remains NOT_VERIFIED. The checker compares one write, its receipt, CAS, workspace, message attachment and downloaded bytes, version and numeric value. Both turns require a fresh query, its visible tool result in the final Main payload, both API views, a durable message and an exact JSON answer. After replacing only this run's workspace copy with 38, the current C1 status must drop to NOT_VERIFIED while the original delivery remains 37. No replay is allowed.

## C 实测和首错 / C execution and first failures

```sh
npm run check
npx tsx --test --test-concurrency=1 test_case/offline/issue129/c/*.test.ts
node_modules/.bin/prettier --check test_case/{online/issue129,offline/issue129/c}/*.ts
git diff --cached --check -- test_case/online/issue129 test_case/offline/issue129/c
```

- 首次类型检查报 TS7022、TS7006、TS2345。显式标注投影视图并收窄记录类型后通过。离线自检 7/7，含部署标记、别名、凭据环境、重复请求、未知扣费、首错留存、超范围操作、规则来源、下载篡改、缺项、伪答、重复 JSON 键与过时状态。格式及差异检查通过。
- Initial type checking failed with TS7022, TS7006 and TS2345. An explicit view type and literal record names resolved them. Seven of seven offline checks passed, covering deployment markers, aliases, inherited credentials, duplicate dispatch, unresolved debit, first failure retention, forbidden tools, rule origin, altered bytes, omissions, false answers, repeated JSON keys and stale status. Formatting and diff checks passed.
- 四次预集成演练均无外部派发。r1 空环境下 git check-ignore 挂起，终止该子进程，先指定本检出作临时 HOME。r2 反馈引发正常摘要，首版模拟响应漏掉该角色，补入模拟摘要并等维护结束。r3、r4 均在并行 B 工作区运行，非固定集成版本。实际写入及下载 13 字节，SHA-256 `2b3c414f5feb09e88fe73624bd51685d63d0614c3d6f57a64deb3ea1a13620a8`，三项交付状态符合预期，Main 收到查询结果。两次均在首轮查询缺少 D 的 `delivery_status` 时按预期拒绝通过，尚未进入改写与追问。r2–r4 每轮原库和恢复库的四张表散列与行数一致，均有停机回执。原始数据保留私有，归档交 E。
- All four pre-integration rehearsals used zero external requests. The r1 git ignore check stalled without HOME. Its child was terminated and the checkout became the temporary HOME for preflight. In r2 feedback triggered an unscripted summary role. The fixture now handles that role and waits for maintenance. Runs r3 and r4 included B's work in progress. Both proved the 13-byte download above, delivery statuses and a visible Main query result. Both correctly stopped at the missing D delivery_status on the first turn. Workspace replacement and follow-up remain untested end to end. Each of r2–r4 matched counts and digests across four restored tables and stopped both clusters. Private originals await E archival.
- D 完整集成、真实模型、语义结论、完整 benchmark、CI 与部署均为 C 的 `NOT_TESTED`。 / Full D integration, real models, semantic acceptance, full benchmark, CI and deployment remain outside C's evidence.

## D 和 E 交接 / D and E handoff

在本分支根目录以全新编号执行。D 使用进程内模拟 SSE，复用实际 Pi 适配、PG 和 API。只有 `FIXTURE_ONLY` 表示演练通过。 / Run from this branch's root with fresh IDs. D uses in-process synthetic SSE with the Pi adapter, real private PostgreSQL and real API. Only FIXTURE_ONLY denotes rehearsal success.

```sh
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/offline/issue129/c/rehearse.ts d1
```

E 在干净候选上先冻结、核查再派发。下列第二条会产生真实请求。 / E freezes and inspects the clean candidate before dispatch. The second command sends real requests.

```sh
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue129/run.ts --freeze e1
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue129/run.ts --live e1 "$FROZEN_SHA256"
```

- `FROZEN_SHA256` 取首条输出，先查私有 `.local/issue129c/live-e1/freeze.json` 的 HEAD、Pi、脚本、配置、端点、模型、两个请求 ID 和判定。沿 #145 从同仓非部署 main 的测试凭据目录读取专用 DeepSeek 密钥。冻结 `deepseek-flash`、低推理、最多 20 次含辅助模型的流调用，单次 90 秒、场景 600 秒，无传输重试。PG 仅私有 Unix 套接字，Core 绑定随机 loopback 端口。
- Use the digest printed by freeze. Review HEAD, Pi, runner, configuration, endpoint, model, request IDs and acceptance conditions in the private freeze. The #145 reader loads only the dedicated test key from the same repository's non-deployed main checkout. Frozen limits are DeepSeek Flash with low reasoning, 20 stream entries including auxiliary roles, 90 seconds per request and 600 seconds per scenario. There are zero transport retries. PostgreSQL uses only a private Unix socket. Core binds to a random loopback port.
- 逐条核对私有 calls 请求及 SSE、实际服务身份和用量、delivery、download-receipt、initial、changed、follow-up 与 report。机械通过后仍需独立判读提案含义、Task 限制、两轮可见证据与 Main 末答。首错及未决扣费单列，禁止复用已保留的运行号。停机后核对 pg、restore 归属及 restore-check，再按工作流私有归档。只公开脱敏回执。
- Review the private calls and SSE, returned identity and usage, delivery, download receipt, initial query, change, follow-up and report. Mechanical success requires separate interpretation of the proposal, Task limitations, both visible inputs and actual final replies. Record the first failure and unresolved debits separately. Never reuse a reserved ID. Confirm ownership and stop receipts for both databases and the restore check before private archival under the workflow. Publish sanitized receipts only.
