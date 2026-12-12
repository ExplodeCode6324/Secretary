# CI 公共组件 adapter 修复 / CI public component adapter repair

## 范围与原因 / Scope and cause

在 `8e3714daeffa385184e308baa3e40053301aa482` 上修复 PR #184 / issue #144 的受影响调用方；分支 `codex/issue144-world-log-recall`，目标 `main`。Master 已授权定向修复与测试，完整 benchmark 非 gate。本包不修改产品 `src/`、工作流、真实模型调用、历史评分、部署或原始 benchmark 数据。

This package repairs the existing public component caller after Core search policy 2. The old nine-column insert left full/normalized bodies and canonical identity empty, so actual SQL could not retrieve the imported corpus. The former chunk-relative hit mapper also added a now-absent `body_offset`. Two CI fixtures were stale: one supplied no policy-2 checkpoint and received rebuilding/no hits; the other supplied a fake Store without authenticated event lookup.

## 改动 / Changes

- 组件导入明确写出 policy-2 派生列，正文与规范化正文由同一输入生成，每个独立 turn 保留自己的 canonical ID；保留兼容 chunk。只写组件独立 source 的 SQL rows，不创建 Core journal/CAS 输入、不伪造 Core checkpoint 或原始证据身份。
- The bounded eight-field hit allowlist remains unchanged. Snippets use the shared lexical plan/match-offset mapping and code-point slicing, without exposing full SQL bodies, private source data, Core refs or provenance claims. Default exact mode remains literal; explicit lexical mode shares normalization but has no World aliases.
- 显式 `source=log` 转换为查询参数，World 过滤与游标明确拒绝；保持历史时间截止。policy 2 多取的一条仅用于判定 partial，不作为额外命中泄出；无命中为 `no_hit`。prompt 与 adapter version/policy 记录同步更新，8 次工具/9 次模型请求上限不变。
- Existing parity fixtures now use actual App/Store journal and CAS, typed Master Input and TaskResult originals, a checkpoint bound to the real journal digest/watermark, and committed final replies. Tests compare the shared public fields and separately assert authenticated product provenance/ref/status. Product typed reads were not weakened.

## 验证 / Verification

```sh
npx tsx --test --test-name-pattern='public v2 snippets|public read adapter' test_case/offline/benchmark/memory.test.ts
npm run check
python3 .local/issue144-wp2/run-pg.py ci-adapter-final \
  test_case/offline/benchmark/memory.test.ts \
  test_case/offline/benchmark/public-reader-policy2.test.ts
```

定向两个旧 CI 用例均通过；最终完整受影响离线 fixture 文件加新集成文件 **42 passed / 0 failed / 0 skipped**；TypeScript 检查通过。新 PG 测试通过组件实际导入、共享 SQL 查询、组件命中与 read 映射，比较真实产品搜索：长文本跨 chunk、emoji、NFKC/组合重音/空白、literal 转义、多词、相同正文的独立 turn、limit/partial、时间/session/kind 与 source 隔离。断言公开输出字段白名单、组件源未进入 journal、Core checkpoint 未改写。

The final run used the existing isolated runner to initialize a new task-owned PostgreSQL 18 cluster, with TCP disabled and a private Unix socket. The integration scenario created/dropped its own database. Cleanup confirmed the owned server stopped and `postmaster.pid` absent; stopped data and logs are preserved. No deployment database or credentials were used. This is model-free component correctness evidence, not a full benchmark run or model capability/quality acceptance.

## 首错与证据 / First failures and evidence

Private logs are retained under `.local/issue144-implementation-review/` and `.local/issue144-wp2/ci-adapter-{r1,final}/`; shared receipts expose only relative paths and hashes.

| Evidence | Outcome / 结果 | SHA-256 |
| --- | --- | --- |
| `ci-adapter-before.log` | Both CI failures reproduced before edits: 0 vs 1 hit; missing `eventById` | `9781f777c2c61acda3bd88dda9d4d1e3fb3881dadcccc6fe37ac2a23a8a45a36` |
| `ci-adapter-fixtures-r1.log` | New fixture assertions initially used `ref.event_id` instead of `ref.id`, and `ready` instead of correct `sliced`; corrected without product changes | `8a64fa4c35d0bc66bf2dc718ae5259e35e58f0586653c9d8469e19190133cf10` |
| `ci-adapter-typecheck-r1.log` | Test union needed an explicit `body` presence assertion; fixed | `f7f278d6c61c904c2b995d7e4f65ec8f01b9b6bebca68d63075f1a230c80c1cc` |
| `ci-adapter-final/tests.log` | 42 passed, no failures or skips | `2dbce4c06a9b018280cf69b658378494cd5b6d9a97873bf631067da979a291de` |
| `ci-adapter-final/cleanup.json` | Owned PostgreSQL stopped, data preserved | `0c945adab12bbe7f561ef5cc88be48f845e00c4f91fb0fdcd828e0f58b1e260f` |

## 复核边界 / Review boundary

本修复晚于 R2 的 `8e3714da` 冻结点；须独立复核本次 adapter/test delta 并核对后续 CI。未 push、合并、清理分支、部署或关闭 issue。

This is a scoped caller compatibility repair. World corpus/alias retrieval and search pagination remain unsupported in the public component and are now explicitly reported. Existing historical benchmark results are unchanged; any future model run must freeze the new adapter/system hashes separately.
