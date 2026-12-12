# #145 WP6 · 余额拒绝后的显式恢复 / Owner recovery after a payment refusal

2026-12-12 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-owner-recovery` → `codex/issue145-consciousness-alignment` → `main` · 基线 / Base `62d1c41e463be8cd6b64065992bec2c55b47c270`. [计划 §3.1/3.4](../../fix_20261212_issue145_consciousness_alignment.md) · [English plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [WP1](wp1.md) · [WP6](wp6.md) · [Previous response recovery](wp6-response.md)

## 首错与核验 / Initial failure and verification

调度转达 Master 已批准实施及恢复验收。Codex collaboration 执行 session，未另取 served ID。P10 T5 静默检查收到 HTTP 402，未有 usage，扣费未知。P13 原件只读核验覆盖 460 个 journal 帧的封装摘要和序号、关联类型的快照摘要、请求与最终 payload 的 CAS，以及独立台账中相同 call 的请求与错误。第 399 帧调用 `INTERRUPTED/PERMANENT`，第 400 帧作业 `FAILED`。恢复后 Main 能继续，对齐仍无下次重试或替代作业，另有排队触发。旧版只保存对账标记，402 和余额不足正文来自外部台账。只读内存索引调用准备函数，校验结果为 `owner`、新作业、原 due 及排队触发均保留。未在真实域打开写 Store、提交命令或派发请求。真实恢复及后续语义由 WP6 另验。

P13 retained the terminal refusal across a successful Main continuation. The historical ledger establishes the HTTP status and refusal body. Core alone cannot authenticate that external evidence or establish billing. The read-only reconstruction checked eligibility only. The original request slot stays sealed.

## 合同 / Contract

- [维护控制](../../../../src/pi_secretary/src/maintenance-control.ts) 经现有 `POST /api/v1/memory/maintenance/control` 使用独立 `retry_alignment` 参数。仅本机 owner，经 [API 合同](../../../api/v1/README.md#owner-维护控制)核对两组 ID 与 revision、请求、最终 payload 事件及摘要、私有拒绝原件和摘要。没有新增工具、Task 权限或诊断写入口。原内部 `retryAlignment` 仅可恢复本地确定性错误或复用已保存响应，单凭 call ID 不能解封。
- [恢复核验](../../../../src/pi_secretary/src/alignment-recovery.ts) 限定启用的当前 owner、同会话判断失败、唯一调用尝试、无重试日期、永久失败和明确的 402 余额不足格式。允许 SDK 的空错误包装，禁止生成内容、成功响应、在途、超时及无有效对账证据的请求。新 [transport](../../../../src/pi_secretary/src/transport.ts) 在实际 fetch 的 402 上最多保留 4096 字节完整原件。字段为 null 时不能由自报 402 覆盖。仅历史缺字段、无响应的 `INTERRUPTED` 且已有专用对账标记可按 owner 独立核验的外部台账恢复。其他错误格式不在本包范围。
- [作业转换](../../../../src/pi_secretary/src/memory-alignment.ts) 只登记新作业。原件、首错、到期身份及排队触发保留。作业双向链接、Schedule、Operation、决定事件与 API 受理同帧。正常 pump 按原优先级重新选段，判断使用新调用及逻辑键。相同内容可有相同 CAS。普通周期、权限、记忆和退出证明不变。存储字段为可选增量，降级恢复完整升级前私有快照。
- [Operations](../../../en/operations.md#configuring-and-troubleshooting-periodic-alignment) · [API](../../../en/api/v1/README.md#owner-maintenance-control) · [Scheduling](../../../en/state-machines.md#fixed-period-alignment-scheduling-and-recovery). Only the local owner may attest to the legacy refusal. Current calls require an exact match against captured HTTP evidence. Authorization and the linked replacement commit together. No provider, model or deployment identity is selected by this change.

## 局部验证 / Focused verification

Node 22.22.0，锁定 Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`，从本地 Git 对象在本检出建立独立副本。仅合成临时域、回环 HTTP 和内存 fetch。无在线实验、共享服务、敏捷实例、全 benchmark、托管 CI 或独立实施复核。

```sh
npm ci --no-audit --no-fund
npm run api:generate
npm run types:generate
npm run docs:generate
npm run check
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/wp6-owner-recovery.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/{wp6-owner-recovery,wp1-schedule,wp6-response,wp5-diagnostics}.test.ts test_case/offline/issue147/{cycle-authority,regression-repair,diagnostics}.test.ts test_case/offline/issue19/retry.test.ts
npm run docs:check
npx prettier --check src/pi_secretary/src/{alignment-recovery,application-service,maintenance-control,memory-alignment,transport,contracts,api/contracts}.ts test_case/offline/issue145/{wp1-schedule,wp6-owner-recovery}.test.ts
git diff --cached --check
```

[新测试](../../../../test_case/offline/issue145/wp6-owner-recovery.test.ts) 首跑 5/6。旧记录 fixture 显式持有 undefined，而 JSON 重放省略该键。改为旧版真实缺键形态。相邻组 64/64，零跳过，含修订后 6 项。该组日志末尾另用 grep 查找失败行，无匹配使包装命令退出 1，TAP 为 64 通过、失败 0。后续补 Pi 适配器 402 的真实 SDK 路径与模拟 HTTP，7/7。再补重复逻辑键、停用周期、旧记录错误状态和新记录 null 证据拒绝，更新服务参数类型，最终新组 **9/9**。覆盖两次重启、单帧受理、幂等、错误 owner、Main/Task、过期版本、交叉请求、篡改、超时、在途、已存结果、私有字段不外泄和新键推进。类型检查通过。

The overlapping runs are reported separately. The tests used a deterministic runner and synthetic responses, including the real Pi adapter against a mocked HTTP 402. They provide correctness evidence only. The new command does not assert that a replacement judgment has succeeded.

文档检查首次通过，700 个 Markdown、5,124 个本地链接，暂存本回执后 701 个 Markdown、5,138 个本地链接、148 个源文件、150 个本地化页面、935 个翻译单元。重新生成 API、存储合同及文档后无额外差异。Prettier 和暂存区空白检查通过。/ Documentation, formatting and staged whitespace checks passed.
