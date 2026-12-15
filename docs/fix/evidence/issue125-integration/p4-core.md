# #125 P4 · Core 选窗准备 / Core window preparation

[中文计划](../../fix_20261214_issue125_integration.md) · [English plan](../../fix_20261214_issue125_integration.en.md) · [历史 P3 / Historical P3](r-core-preparation.md) · [驱动 / Controller](../../../../test_case/online/issue125/run.ts) · [合同 / Contract](../../../../test_case/online/issue125/selection.ts)

## 范围与配置 / Scope and configuration

2026-12-14 HKT，`codex/benchmark8-p4-window` → `main`。从 `49f40ab10df2053ca34bfb25ae41837270a9eaa3` 开始，只改 #125 测试和记录。代码提交 `3126cfb206ab3b025759d36ac4eb8d7e2b697d2f`，测试树 `ffce6ec196b98b0a3b9499e55f7a9a19f6239cf3`，驱动树 `6df6be285387a7dea837597002cfdcc3ddb6e514`。远端查询初遇 HTTP/2 错误，GitHub 核 [#191](https://github.com/ExplodeCode6324/Secretary/pull/191) 合入 `9fe5ac3fbb4f840fbd87b11054f022c33769b8f8` 较基准 `9e58f19` 多六提交，仅文档及离线测试。未变基。

Product, dependency locks and recursive Pi pin are unchanged from P3. The newer main above affects only docs and offline tests. Source tree `0d794643584fd42a15d74cb9ff4a8b13554ca29e`, Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`, package lock `b5f1de700cb31925525a38a017b5ebd6bc254c4684eadc77aa1ec50f99210c7c`, installation lock `72174a9f8b997928fa3f54579a74e9cf1154515ef4eb0918df51036811f941f5`. Pin the final clean SHA returned by the matrix command after this receipt. Every candidate requires its own same-S cold seal.

按 Master 后续决定覆盖 P4 的工作模型推理设置。双臂全部工作角色使用现有 off 配置，逐请求核 `thinking.type=disabled`、无 effort，发现正推理用量或非空思考即停，缺失保持未知。独立评分不变。工作模型与路由沿用 P3，七档不变。旧 P3 和 #189 只读。复用私有身份引用，校验工作区、账户、密钥、来源、模型与路由。不查询余额或额度，不要求资金确认。实际阻断才报错并停发。

Master subsequently required thinking off for both workloads. This supersedes the earlier low setting. No output increase or alternative reasoning policy is admitted. Missing provider observations stay unknown. The independent judge remains separate. Reuse the verified identity file. There is no balance or quota inquiry, fresh statement or funding gate. Preserve and report actual account failures. Startup and each send bind the approved branch, exact S, files, policy, account and selection. P4 uses the private root `.local/issue125-v3/`.

| 窗口 / Window | 安全 / Safety | Main 可用 / Usable | P 阈值 / Threshold | matrix SHA-256 |
|---|---|---|---|---|
| 128000 | 6400 | 109312 | 87040 | `f919e231360ed1b2ebc0824992dffa671f7f6d8772039e42be6d2f5d56192a10` |

## 交接 / Handoff

保留 P3 W 字段，更新 version 为 `issue8-private-pair-v2`，新增下表七项。除机会用规范键序外，Core 摘要按 JSON.stringify UTF-8 无换行。原始双臂轨迹、同域停机、健康维护与实际采用、全局升档和中性负载次数由 benchmark 独立审核。Core 绑定回执、矩阵、顺序与同树唯一扩档，模拟不能选窗。

Keep the P3 selection fields with the new version above and these seven additions. Core hashes ordered UTF-8 JSON.stringify without a newline. Benchmark independently verifies original traces, shutdown, adoption, eligibility and campaign-wide adjustment counts. Never reuse W01, W02 or earlier S freezes.

| 字段 / Field | 取值 / Value |
|---|---|
| workload, workPolicy, opportunityPolicy | `issue8-private-window-v4`, `off-v1`, `issue8-native-recovery-v1` |
| deadline | UTC ISO 毫秒 / ISO milliseconds, two maintenance phases using the same deadline, 180 steps and 180000 ms each. Hash with `opportunityHash(deadline)`. Expiry bars dispatch. |
| identity | 私有 / private SHA-256 of JSON.stringify([workspace,account,keyHash]) |
| candidates, expansion | `[128000]`, null 或 / or `[128000,W]`, `{reason:"HEALTHY_CAPACITY_OVERFLOW",arm:"secretary"或"prokbot",x,limit,evidence}` |

扩档按健康路径峰值取最小整数档，S 为 max(x+2048, ceil(20x/19))，P 为 x，W ≤ limit ≤ 1000000。按序在 excluded 列前档原版的 window、reason、evidence，与扩档证据一致。仅同档原版缺 cap 时再列该档 `FORMAL_CAP_UNKNOWN` 及独立证据，另冻修订臂。维护停滞、设施失败或缺证不得升档。

Only the evidenced minimum larger window is permitted. Exclude the earlier tier with the exact expansion reason and evidence. The variant also needs independent same-window stock cap exclusion. Preserve blocked attempts, ordinary recovery and failed retries. Never enlarge for stalled maintenance or missing evidence.

```sh
umask 077
D=test_case/online/issue125
core125() { env -i PATH="$PATH" node --import tsx "$D/run.ts" "$@"; }
report125() { env -i PATH="$PATH" BENCHMARK_DISABLE_TARGET=1 BENCHMARK_DISABLE_JUDGE=1 node --import tsx "$D/report.ts" "$PWD/.local/issue125-v3/$1" "$2"; }
core125 matrix
core125 simulate "$LABEL" cold 128000
report125 "$LABEL" "$CLOSED"
# Only after a justified expansion, using its private 0600 object and digest
core125 matrix "$EXPANSION" "$DIGEST"
core125 simulate "$NEXT" cold "$W" "$EXPANSION" "$DIGEST"
# Future live work after W acceptance
TOKEN=$(core125 freeze "$P" probe "$IDENTITY" "$W_RECORD" "$W_SHA")
core125 probe "$P" "$TOKEN"
core125 record-probe "$P" "$TOKEN"
FROZEN=$(core125 freeze "$RUN" "$CASE" "$IDENTITY" "$W_RECORD" "$W_SHA" "$P" "$TOKEN")
core125 live "$RUN" "$FROZEN"
report125 "$RUN" "$CLOSED"
core125 record-run "$RUN" "$CLOSED"
# Only for an eligible verified stopped boundary
core125 resume "$SUCCESSOR" "$STOPPED" "$STOPPED_CLOSED"
```

## 本地核验 / Local verification

使用独立 socket PG，锁定进程、导出还原比对和停机。运行 `npm ci --offline --ignore-scripts --no-audit --no-fund`、`npm run check`、Prettier、Git 空白检查。按 P3 两组相同 glob 使用 `node --import tsx --test --test-concurrency=1`。首组 83/83，第二组初测 37/37，补 Pi 七档、扩档锁与压力后 40/40。首次类型检查发现测试仍引用旧 windows，后续发现历史裁剪记录可缺，分别改为显式历史矩阵及 P4 恢复证明断言。额外复算首次误传相对目录，被 owned 拒绝，改为规范绝对路径后通过。脏树、环境污染、旧档和无证升档均在启动前拒绝。

The two isolated test groups covered the same globs as P3. TAP digests are `5f9f8afaf2e4816bf70b42aee4867bdf6ba5d030753ee32e998ef4ab9084e61d` and `7d19daa0b824945891e73efd75a79ac36448d234d578f0880594b7321854882a`. Type checks first exposed an obsolete list import and later an optional historical crop field. Both were corrected. A relative-path replay was refused and rerun with the canonical absolute directory. The seven actual Pi request tiers were intercepted locally. The scheduled-retry tests use an injected clock and include late start, slow completion, owner drift and unresolved transport.

开发提交 `a4aa943` 六次模拟均双禁复算两次一致。冷读和中性对照各 22 请求、两进程、4 个完整周期、4 个实际退出上界、4/4 机械候选，裁剪达标 0/2。首错 checkpoint 进程按预期终止，唯一后继合计两次请求，第二后继被拒。cut 另验丢失确认和重启，strict 三进程、C1 CLAIMED。以下 SHA 为关闭摘要。最终 S 另冻并在 benchmark 固定。

Six development seals replayed deterministically with dispatch and grading disabled. Each inventory case recorded 10 Main, 8 summary and 4 extraction requests, four completed cycles and exits, four mechanical candidates, and zero of two crop targets reached. A crash left one committed slot. Only one successor finished both slots. The separate cut recovered a lost acknowledgement. Strict crossed three processes and C1 remained CLAIMED.

| 模拟 / Fixture | Closed SHA-256 |
|---|---|
| cold | `bd15d1bb7c09b96c388068fecc4bbcbf831b29edfe460a6a26015e24f24c6f8f` |
| cold-neutral | `a9e9b15cea4862cc4ad30a3a9862d635352799b51c582537de7d1055a868a021` |
| checkpoint INCOMPLETE | `d6fcd61a20cb9b0bdebbef906e92332d8ebf0208a7a7909d0adc1a854d029500` |
| resume | `8b7961f79f8e6d56ee85a51bb40235888daf48fe4d3bba5e186d8bbffefbc36f` |
| cut | `402cf9ab396be55d5e63cd4dc3717489bdc1fddbd67157b1838d039b46bb671d` |
| strict | `74939f97543ac377536273af17783929ef26593c2e1b1156ecf4f1be031b2268` |

| 角色 / Role | 组装 / Assembly | 最终 / Native final | cl100k | x | 下界 / Bound | 余量 / Headroom |
|---|---:|---:|---:|---:|---:|---:|
| cold Main step 8 | 82438 | 80942 | 26344 | 94726 | 99712 | 26874 |
| cold summary | 23726 | 23725 | 8548 | 31918 | 33966 | 89682 |
| cold extraction | 22991 | 22990 | 9883 | 27087 | 29135 | 94513 |
| strict Task | 15389 | 15116 | 3785 | 23581 | 25629 | 98019 |

原生估法 `utf8_bytes_upper_estimate_v1`，模拟 prompt 不作可信实测，World 只计一次。对齐未在这些短链自然触发。**NOT_TESTED**：未读凭据、未实发；共同窗、实发语义、真实到期 W02 对照、独立复核、候选 CI 及归档另计。

The native estimator above includes the unrendered World remainder once. Fixture prompts are untrusted. Alignment did not occur naturally in these short chains. No credential access or external workload. Shared-window selection, real provider behavior, timed W02 controls, independent review, candidate CI and archival remain separate.
