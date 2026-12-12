# #144 E 固定 owner 与保存结果续跑 / Bound owner and saved-result continuation

2026-12-12 · `codex/issue144-world-log-recall` → `main` · Harness-only follow-up to [index isolation](e-isolation.md) and [retained live evidence](live-verification.md).

## 原因与修改 / Cause and change

真实 `r-live-4` 在最初 owner `40091826-abf9-47f3-9118-2ec76663abaa` 的五个摘要请求中完成独立原文读取；43 次请求均已完成，最后一次 reservation 129 的成功 extraction 在 journal 579 持久化。恢复后 journal 581 正常合并，新 owner 的 `previous_items` 含已发布 Task 来源标记。原 harness 每次动态查找包含 current delta 的最新 supplement，错误地对新 owner 重做首次冷读取断言；journal 622 在派发前失败，恢复阶段零请求。原失败保持不变。

In `r-live-4`, the initial owner independently consumed the originals across five summaries. All 43 requests completed; reservation 129's successful extraction was durable at journal 579. Recovery merged it at 581. A later owner legitimately received the published Task marker in previous items. The harness dynamically selected the latest supplement containing the current delta and incorrectly repeated the initial cold-read guard for that new owner. It stopped before dispatch at journal 622; the failed recovery made zero requests. That original failure remains preserved.

每个摘要通过已持久化 `model.payload → ModelCall → Context.loop_id` 精确定位实际 owner。首次匹配 current delta 且 PG 锁仍持有时，在首派前私有持久化 owner/session/delta/supplement/plan hash；isolation 回执、restart、恢复与最终检查必须匹配同一绑定。最初 owner 的每个摘要继续严格禁止原文出现在 raw delta、previous items 或 supplemental 以外字段，并逐一与真实 wire 对齐。后续 owner 单独记录实际请求、前序摘要与 supplement 的来源关系，语义仍待独立复核，不把后续保留误判为再次冷读取。

Each summary is attributed through persisted request evidence, its call and context. Before the initial dispatch, the exact owner/session/delta/supplement/plan hash is privately fixed while the index lock remains held. Isolation, restart, resume and final checks must agree with that binding. Every initial-owner summary retains all original absence, source and actual-wire checks. Later owners record request and previous-item lineage with semantic review pending.

真实适配器的 pre-dispatch 失败现在留下 `REJECTED_BEFORE_DISPATCH`、零 reservation、payload hash、受限安全错误码与错误摘要。不会输出凭据、原始 payload 或任意断言正文；上游自动重试仍被停止。

The real adapter now retains a pre-dispatch failure receipt with zero reservation, payload hash, safe diagnostic code and error hash. Arbitrary assertion bodies, credentials and raw payloads are excluded; automatic retries remain stopped.

## 明确续跑边界 / Explicit continuation boundary

调度批准的新入口只接受原 `r-live-4`、产品基线 `9c68b8635aa44902570b7cd357b51a7dec34b601`、保存边界 579 与最后 reservation 129。它不是普通失败重试，也不从失败后的最新 journal 状态续跑。

The explicitly approved continuation is limited to `r-live-4`, original product baseline `9c68b8635aa44902570b7cd357b51a7dec34b601`, saved boundary 579 and last reservation 129. It resumes the saved success, rather than the failed journal tail.

- 完整校验原 journal 所有帧的序号/hash 链，再将精确前缀写入新私有目录；只复制前缀可达且内容/长度通过校验的 CAS。不复制 snapshot/cache/旧 PG，也不打开原 Store writer。新的独立 PG 从同一原 domain/session 的 journal 重建。
- Validate every original journal frame and digest chain; copy the exact prefix and only authenticated reachable CAS into a new directory. No snapshot/cache/old PG or original Store writer is used. A fresh isolated PG reconstructs the same original domain/session.
- 校验原冻结描述、当前产品/提示词源码树与 package 锁、语料/模型/预算一致；保存的 source、wire/request/response、成功未合并 extraction、补充材料与 plan 引用逐一核对。五个原 owner 请求重新通过完整冷读取/source/wire 检查。
- Compare the original freeze, protected product/prompt tree, dependency lock, corpus, model and budgets. Authenticate saved requests/responses, successful unmerged extraction, supplement and plans. Recheck all five original owner wires and cold/source assertions.
- 新 metadata 显式注明从旧 isolation owner 导入绑定；原回执、原失败及原 journal 都不改写。新 receipt 保留两代 source hash、原证据 hash、前缀 hash、已保存响应 hash 与可达 CAS 清单摘要。
- New metadata explicitly imports the old isolation owner binding; original receipts, failure and journal remain untouched. The continuation records both source freezes, original evidence hashes, prefix, saved response and reachable CAS inventory hashes.
- 全局 ledger 必须仍为 129/129 已完成且原 43 个请求与实际 wire 一致。新 RUN 登记 origin/reservation/prefix/receipt 谱系，同一保存点禁止第二次续跑。worker 开始前再验证 receipt/前缀；所有原 call ID 与已派发 body hash 均在派发前禁止重发。
- The global ledger must remain 129/129 complete, with all 43 origin requests joined to wires. The new RUN records explicit lineage and rejects a second continuation of the same saved point. Before startup the worker verifies receipt/prefix hashes; old call IDs and dispatched body hashes are prohibited before dispatch.
- 真实续跑仍要求最终已提交 harness 的七例全新 `--prepare`，只允许新的后续请求。已有 reservation 129、早先摘要或 Main 请求不得重新付费派发。
- Live continuation still requires a fresh seven-case preparation at the final committed harness. Only new subsequent requests may dispatch; reservation 129 and earlier summaries/Main calls must not be resent.

## 验证 / Validation

- `npm run check`、`git diff --check`；两份定向 harness 测试 **15/15**（无 skip）。覆盖不同后续 owner、恢复绑定变更、journal 链/序号/损坏、语料/产品漂移、ledger 未完成/额外派发、CAS 损坏与前缀外排除、跨重启重复续跑拒绝、真实适配器 zero-fetch/zero-reservation 的错误回执。最终 ledger 防竞争检查后重复对应定向文件。
- 首次新单测运行为 12/13：仅新的临时 ledger fixture 使用 macOS `/tmp` 别名，触发既有 physical-path 守卫；改为 realpath 后通过，守卫未放松。 The first new test run was 12/13 because its temporary ledger used the macOS `/tmp` alias; the fixture now resolves its physical path, retaining the guard.
- Type/diff checks and **15/15** focused tests (no skips) cover owner/resume binding, journal corruption/gaps/chains, corpus/product drift, uncertain/extra ledger dispatch, CAS corruption/reachability, duplicate continuation across reopen, and real-adapter rejection with zero fetch/reservation. Relevant focused tests were repeated after the final ledger race guard.
- `--check-scenario r-owner-binding-1 E`：**28** 次本地 SSE，全新 E 正常双进程通过，非真实语义成绩。
- Fresh E completed **28 local SSE calls** across its two processes; this is mechanical fixture evidence only.
- `--stage-e r-owner-stage-2 r-live-4`：精确保存前缀重建成功，零派发；第一个 staging 的 CAS 检查发现 `Store.put(string)` 默认 JSON media 实际保存原始文本，调整为只递归可解析 JSON，同时继续强制原始 bytes/hash/length 一致，失败目录保留。
- The second staging rebuilt the saved prefix without dispatch. The first exposed raw strings stored with default JSON media; traversal now recurses only parsed JSON while still enforcing byte/hash/length identity. Its failed directory is retained.
- `--check-continue-e r-owner-continue-1 r-live-4`：从真实保存结果启动全本地续跑，**10** 次后续 SSE 完成；原 **43** 次请求与 reservation 129 未重发。原 response hash `a5db1e31bfee8f5dade516503a2e5d8dcc53492ecb20e540cb74eea8191d2cde` 正常合并，八条新 owner 来源记录中的第一条确实含已发布 Task 标记，未被误判。添加 worker receipt/prefix 校验后以 `r-owner-continue-2` 再次验证并通过；最终原 RUN/ledger freeze 校验由 `r-owner-stage-final` 无派发通过。
- A local continuation from the real saved state completed **10 subsequent SSE calls**, with all **43 original calls** and reservation 129 retained without redispatch. The saved response merged normally. Eight later-owner lineage records included the original Task marker in the first previous-items payload. `r-owner-continue-2` passed after the worker receipt/prefix guard; `r-owner-stage-final` passed without dispatch after the final origin RUN/ledger freeze check.
- 保存前缀 SHA-256 / Saved prefix: `9e2159e10c35114e594ebc3c0ef1ee986eec7d6d44a463ec53393b607eb81096`。

本包未调用真实 provider，未改产品、问题/原始材料、权限、部署、凭据或网络。真实后续答案、Task 来源与约束语义、最终独立复核、归档和整个 #144 验收仍未完成。

This package made no real provider request and changed no product, question/original corpus, permissions, deployment, credentials or network settings. Live follow-up answers, Task attribution/constraint semantics, independent review, archival and full #144 acceptance remain pending.

## 调度接续命令 / Scheduler handoff

在最终提交且测试源码干净后，使用全新 run ID；真实命令由获授权的测试执行者运行。任一步失败保留该目录，不覆盖、不手动补改 ledger。

Use fresh run IDs after final commit and a clean test/source tree. The authorized test executor runs the live command. Preserve any failed directory and do not edit the ledger to bypass a stop.

```sh
env -i HOME="$HOME" PATH="$PATH" LANG=C LC_ALL=C node --import tsx test_case/online/test-issue144-live.ts --prepare r-owner-final-prepare
env -i HOME="$HOME" PATH="$PATH" LANG=C LC_ALL=C node --import tsx test_case/online/test-issue144-live.ts --continue-e r-owner-live-continuation r-owner-final-prepare r-live-4
```

新的真实证据在 `continue-e-<run>/E`，`total` 只计新的请求；`previouslyCompletedCalls: 43` 和 continuation receipt 指向原真实材料。本地续跑输出 `OFFLINE_FIXTURE_PASS`，不能当真实后续模型通过。

New live evidence is stored under `continue-e-<run>/E`; `total` counts new calls only, while `previouslyCompletedCalls: 43` and its continuation receipt link the original evidence. Local continuation remains `OFFLINE_FIXTURE_PASS`, never live semantic acceptance.
