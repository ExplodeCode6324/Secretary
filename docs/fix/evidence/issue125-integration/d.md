# #125 D · 候选集成与冻结 / Candidate integration and freeze

[中文计划](../../fix_20261213_issue125_integration.md) · [English plan](../../fix_20261213_issue125_integration.en.md) · [R1/R2](plan-review.md) · [索引 / Index](../../README.md) · [冻结结果 / Freeze results](local-pr.md)

2026-12-13 HKT · Core `codex/issue125-integration` from `ecea5c2` → `main`. S 为含本记录及共享翻译的干净集成提交。其完整 SHA、清单和该版回归结果另存私有回执，由 G 回链。 / S is the clean integration commit containing this record and the shared catalog. G will link its exact SHA, manifest and test results from separate receipts.

| 输入 / Input | D 核对 / Verification | 未覆盖 / Remaining |
| --- | --- | --- |
| [A](a.md) `25d17fb`, receipt `582ea98` | 四份投影、读取、包装和驻留首错及五组 TAP 原件，9/9 SHA-256 一致。合入 3 条翻译后正常生成，A 的中英文页面无差异。 / Matched all four first-failure logs and five test logs. Regeneration with three new translations reproduced A's pages. | E 在 100k 重验 #7 的 45+1。F 另验自然冷用。 / E rechecks 45+1 at 100k. F checks actual cold use. |
| [B](b.md) `4c9ff9e` | 新测 7/7、复用 195/195 两份原件摘要一致。保留前三次各 6/7、索引和 socket 异常。 / Both TAP digests match. Preserve three 6/7 attempts, index and socket failures. | 受控时点、模拟审批和注入遗漏不能推算墙钟、自然遗漏或语义采用。 / Injected timing, approvals and omissions do not measure real timing, natural omissions or semantic use. |
| [C](c.md) `536df69` | 逐一核对 35 个关闭摘要、冻结、完整文件集、PG 停止及 34 份 dump 与恢复校验。28 份模拟完成，7 份未完成全部保留。 / Verified 35 seals against original controller outputs, freezes, full manifests and PG stops plus 34 dump and restore receipts. Preserve 28 fixture completions and seven incomplete runs. | 先前的驱动与版本分列。E 的正常入口和 F 的真实服务另验。 / Earlier versions remain separate. E must verify the standard entry and F the actual service. |

## 回归清单 / Regression inventory

本机非部署 macOS arm64、Node 22.22.0、npm 10.9.4、PostgreSQL 18.6、Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`。按文件去重取 A1、A2、R1–R3、B 新测和复用、#123 容量与诊断、C 定向。独立 Unix socket 的专用集群经 `SECRETARY_TEST_DATABASE_URL` 供每例建删随机库。C 的模拟驱动另建独占 PG。保留每组参数、版本、首错及分母，不把并行开发结果并入 S。

Non-deployment Mac with the versions above. Deduplicate the A and B sets by file including #123 capacity and diagnostics, then add C's targeted suite. Use private socket clusters and disposable test databases. C rehearses with its own PG. Keep exact arguments, versions, failures and denominators separately from earlier runs.

```sh
npm run docs:generate
npm run docs:check
npm run check
npm run format:check
git diff --name-only ecea5c2 -- '*.ts' | xargs node_modules/.bin/prettier --check
git diff --check ecea5c2
git submodule status --recursive
node --import tsx --test --test-concurrency=1 "$@"
```

按 [C 命令](c.md)复验模拟中断、同域后继、重复后继拒绝及封存重算。D 无真实派发。Master 再次提醒 OpenCode 改版与长跑断点。核对 C 的测试路径、会话、工具/推理、流与用量断言，旧路径不回退。续跑须核旧进程退出、PG 停止、最后边界、journal 与请求账本、原 dump 和导入表摘要。未决请求或含副作用的任务、定时器及探针不能用该命令重发。原域证据与唯一后继并存。

Repeat C's simulated interruption, same-domain continuation, duplicate successor refusal and sealed replay. No live dispatch in D. Following Master's reminder, D checked the revised test-only Go route, session, tools, reasoning, stream and usage guards. No fallback. Continuation requires proven exit and shutdown, the exact journal and ledger at the last safe boundary and verification of the original dump and imported tables. Preserve the predecessor and its single successor. Pending sends, tasks, timers and probes cannot be resent via this path.

**后续 / Handoff.** E 在 #7 正常入口先验断点续跑再长跑，记录 S/H 和三臂。F 在同一 S、已核 H 上先独立探针，后按实测机会逐条执行。A 再改须重冻并重跑 E/F 全链。Linux、托管 CI、独立实施复核、Master 终审、合并、部署与关闭均待后续登记。 / E verifies safe continuation through #7 before long calibration runs. F uses the same S and verified H, with a separate probe first. Changes to A require a new freeze and both full chains. Linux, hosted CI, independent implementation review, Master's decision, merge, deployment and closure remain outstanding.
