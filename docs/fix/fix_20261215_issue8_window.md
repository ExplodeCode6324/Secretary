# #8 × Core #125 · D9 共同窗口 200000 的选择和验收

2026-12-15 HKT · [English](fix_20261215_issue8_window.en.md) · 双仓增量计划，待独立复核。本稿不签发执行、实测或合并许可。

## 决定和依据

本批仅预注册 **200000**。保留 W4 未评分工作负载、历史证据、所有通过条件、重试和变体规则。500000 仅用于敏感性分析。旧批因维护停滞、本地拒发或隔离失败而停，均不能作为健康扩档证据。D9 单独记录 Master 对新共同窗的授权及依据，不改变旧 `HEALTHY_CAPACITY_OVERFLOW` 的含义、消耗状态或最小整数算法。

- B 为 secretary-benchmark，`codex/issue8-p9-feedback` 基线 `f5d2bece699f07ad45f027682f4530720078eab7`。下文 M 指 `test_case/online/benchmark/measurement/`，F 指 M 下 `formal/`。S 为 Secretary，拟在 `main@6b12f72597a1ca78cfd7f071fb059225f49cfe5e` 上用 `codex/benchmark8-p9-window`，仅改 T 即 `test_case/online/issue125/` 及对应测试、双语记录。两仓目标 main。S 基线与 P8 执行头 `0cf1b6f703485298998689cb74fd36e6f7c4058a` 树相同，旧检出、物件、冷测与分支保留。S 产品、Pi、P 原版和修订版产品、部署、私题、评分、额度策略都不改。
- 依据配套固定形状复算，W01–08 有 397 笔完成的 HTTP 回执，另有 1 笔 UNKNOWN。W02、W03 两次、W04、W06、W07、W08 共六批七个可复核 Main 本地拒发估值依次为 104637、132079、112624、110040、124510、155304、121626。拒发无上游 prompt 用量。W08 仅 76/81 帧完整，保留缺失。W01–08 修订 P 无真实测量。复核时将脱敏逐笔表、版本与独立摘要和本计划同送。
- 对这些形状用 `U = W − max(2048,ceil(W/20)) − 8192 − 4096`，World 余量已计入估算。最大 X 为 167592（155304 加预留），176413 刚好零余量，176414 才严格为正。只比较题前冻结的共同整数窗。200000 是所比新窗中足以留下正余量且压力阈值较低的一档。更大窗还可能延迟原文退出。固定形状只能排除原越界，不能证明新请求、上游容量、摘要成功、压缩或两臂准入。

| 窗口 | S 安全 / Main 可用 | 原形状可容纳 / 最小余量 | S 目标上界 / 正常 / 强制起点 | P 摘要阈值 / 工作可用 / 审批可用 |
| ---: | ---: | ---: | ---: | ---: |
| 128000 历史 | 6400 / 109312 | 1/7 / −45992 | 32793 / 65588 / 87450 | 87040 / 123904 / 112000 |
| 200000 新冻结 | 10000 / 177712 | 7/7 / 22408 | 53313 / 106628 / 142170 | 136000 / 195904 / 184000 |
| 500000 分析 | 25000 / 462712 | 7/7 / 307408 | 138813 / 277628 / 370170 | 340000 / 495904 / 484000 |

### 窗口和服务身份

1. M `v3/pair.ts:12–108`、`v3/config.ts:32–88`、`v3/native/profile.ts:123–177`，B `test_case/online/benchmark/prokbot/{variant.ts:47–127,run_daemon.py:267–317,2482–2530,2927–2938}`。两版 P 的 Go 配对实验配置接受整数 128000–1000000，阈值 `floor(68W/100)`。原版上游配置数字上限 100000000 仅见历史 `docs/fix/evidence/issue125-calibration/verification.md:54`。当前配对最高配置 1000000 对应阈值 680000，按规定 cap 推得工作/审批最多 995904/984000，原版缺 cap 时无可验预算。P 不再另扣安全、World 或工具预留，工具已在正文。P 原生精确分词、内部更早的压缩或拒绝点、实际服务硬上限未证，不能把配置阈值当保证。
2. [OpenCode Go 文档](https://opencode.ai/v2/docs/console/go/) 指向[公开模型列表](https://opencode.ai/inference/go/v1/models)，与 [Go 目录](https://models.opencode.ai/providers/opencode-go/) 一致。本轮无凭据读取 50859 字节，SHA-256 `316e95291d7b0f455110e64bbf6b5039f0dd35b1b59aab885ad0f0b04fe9a9b6`。请求 ID `deepseek-v4.1-flash`，公布 `canonical_id=deepseek/deepseek-v4.1-flash-1214`，展示名 `DeepSeek V4.1 Flash 1214`，目录上下文/输出 1000000/384000。冻结前复核所用条目，记录时点和摘要，相关字段漂移则停、重新核定。清单其他条目变化不自动视作换模。
3. 送审修改限新冻结的 F `contract.ts:19–25` 的 announced 规范名、T `control.ts:301–310` 展示名及相应断言。F `transport.ts:190`、`host/audit.ts:134,202–213`、`grading/wire.ts:145,219–224` 沿用同一公告。保持 Go 端点、Pi 目录锁和请求 ID。逐笔分列公告、请求、返回 model 与真实 model_version，缺版本仍为 UNKNOWN，冲突按原合同停。P8 公布 1017 的记录只在原冻结读者下重放，不推断服务切换日期或跨版本成绩。

## D9-S 与 D9-B 共同合同

旧 T `selection.ts:30–62,158–249` 与 F `host/{sizing.ts:16–29,core.ts:22–49,71–110}` 都锁首窗 128000。改示例或只改 B 会在 S 模拟 cold、候选或选窗回读处被拒。保留通用 profile 支持范围、旧 P4 纯函数和旧测试。新策略单独命名为 `windowPolicy=issue8-fixed-200000-v1`，唯一可执行组合为 `window=200000`、`candidates=[200000]`、`expansion=null`。禁止调用方改档、隐式缺省策略、追加扩档、伪造先前排除或按结果切换。保持 `issue8-private-pair-v2`、`issue8-private-window-v4`、`off-v1`、`issue8-native-recovery-v1` 与 `native-auto-review-low-v1`。策略区分轮次，工作负载字节和时钟独立于策略。

- **D9-S** 在 T `plan.ts:332–448` 单列新分支、策略和执行窗口，写入当前 matrix 配置摘要。T `run.ts:153–230`、`control.ts:55,175–218,253–265,315–392` 对 matrix、simulate、freeze、verify、恢复与实测统一校验，拒绝旧扩档文件和错窗，早于建域或读取凭据。T `selection.ts:81–291`、`report.ts:572–641` 固定字段及值，核 snapshot、cold、approval、selection 与清单的同一版本。只在同档原版缺 cap 且切换时有一条 `FORMAL_CAP_UNKNOWN` 排除，否则空。保持旧读者分层和独立摘要，无跨版续跑。报告和双禁读者亦验公告。T `integration.test.ts`、`run.test.ts` 补正反例。
- **D9-B** F `host/{core,sizing,store,work,choices,window}.ts` 绑定配置、cold、条件摘要、两版设置及规则、header、decision、selection 和复算，核 S 的矩阵策略与分支。每次外发、停续、诊断、R-Core、E1、E2 和导出重建走同一策略与窗口。沿用 `host/work.ts:64–129,253–267` 从 selected.window 构建两臂，`schedule/batch.ts:180–181` 及 `contract.ts:165–265` 验等窗、角色预算和策略。测试确认绑定传递，已有摘要链充分的下游无需改动。禁止新增题目、批号、工具名或某次请求特判。
- **执行顺序** 两仓计划先经独立复核。S 工具与 B 独立政策单测可并行，B 与 H9/A9/B9/C9 触及同文件时串行。先在 P8 锁的 P9 反馈候选完成 I9 的 128000 原生拒发、恢复、迟启与正常双臂对照，再单独提交换锁。最终版本保留可复现的 128000 拒发构造和双禁复算，原件用旧冻结读者。新头真实路径只开 200000，验证相同反馈在新条件的实际结果，禁止强造同一步拒绝。PG18、Lima、控制器跨检出独占。
- **交接** 在干净准确 S 提交运行模拟 cold。原门通过后才更新 B `sut/secretary-v3`、`sut.v3.lock.json`、M `v3/source.ts`、F `host/core.ts` 的 HEAD、分支和唯一实测 pin（新 label、closed、configuration、report），`examples/formal/{window,core-matrix,item-1}.json` 及 `measurement-formal-p4`、`measurement-v3-f` 等当前断言。保留 v2 `873b66f4b906ff53a62476ff5dd1466649c427f7` 与两份 Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`。保留规范 origin，发布前从规范远端空目录递归验证。执行头变化后重新冻结并复验。

## 启动前的离线选择和失败边界

1. **固定筛查。** 先封存脱敏预算表、判定规则、候选、策略、同种子回环条件、通用脚本回复和停止规则。用不加载裁判或正式答案的独立复算核逐角色、阈值、W08 同形状 200000 余 56086、P 预算、配置回读。分列已发、未发、缺值和模拟，保留最早分叉，禁止将旧响应赋给新请求。P4 修订 P 的 70 笔脚本 W4、摘要峰 95236 和 S 的旧峰均不推定新域触发。
2. **模拟 cold 为必要条件。** 非部署干净 S，按 T `run.ts` 以清洁环境运行下列入口，新标签和独立 PG18，核七档、配置、脚本与锁。停妥后独立保存 closed，再用 T `selection.ts:212–235` 和 F `host/core.ts:71–124` 同算法复算。要求 FIXTURE_ONLY、同头同配置、无 gap、同域重启至少两次启动、至少两个不同来源上界的实际原文退出、正峰值余量，阻断须有恢复、裁剪和唯一后继。T `report.ts:398–474` 按 rawExit 的 distinct upper 计数。两个 ordinary 完成或两次摘要不能替代实际退出。

```sh
umask 077
D=test_case/online/issue125
env -i PATH="$PATH" node --import tsx "$D/run.ts" matrix
env -i PATH="$PATH" node --import tsx "$D/run.ts" simulate "$LABEL" cold 200000
env -i PATH="$PATH" BENCHMARK_DISABLE_TARGET=1 BENCHMARK_DISABLE_JUDGE=1 node --import tsx "$D/report.ts" "$PWD/.local/issue125-v3/$LABEL" "$CLOSED"
```

3. **双臂原生回环。** cold 通过后由正常 H6 CLI 在新锁、新域、新种子和相同材料下先验两版 P、再完整成对验证。仅本地脚本端点、无上游凭据、禁裁判，按 `measurement-formal-h6-rehearsal.test.ts:151–225,293–308` 及手册走 variants → stock → status → resume → 双禁 window-report。保留 128000 回归的断言，另测 200000。正常回环须两臂各 34/34、29/29、两切面各 12/12、真实工具、后随请求、同域重启、停机、逐笔正余量和全部原门，FIXTURE_ONLY，无 selection。故障回环验超限、缺 cap、首段仅 8/12、未压缩、退出迟到、零余量和不一致配置，预期拒绝与正常回环通过分列。
4. **判定。** 首次可评价的完整自然轨迹决定可行性。设施或取证缺陷单列未决，保首错，修复后新冻复验，禁止筛选种子。若 cold 无法过门，不写新 pin、不启动正式宿主。先报告可测范围，只按已有 H3S/H3N 独立无凭据夹具，以新测试参数显式给两侧同一 200000、W4、种子和截止，量化自然维护、滚动和缺口，保留原版加载和修订版隔离研究边界。这些结果无选窗效力。cold 通过而正常回环压力不达，保持 FAIL/INCOMPLETE，不签真实放行。一次未触发只证明该轨迹，无静态程序矛盾证据时不宣称所有轨迹不可能。无自动缩窗、500000、改阈值、填充、人工推进、延时补覆盖或改题。确需其他政策交 Master。

## 维护、预算和后继验收

- S 五角色七档均 off，Main 8192、Task 4096、摘要 8192/16384、提取 4096、对齐 4096/8192。按实际角色、工具和 cap 核 native、assembly、完整序列化与实发 prompt 的可用最大值，World 仅一次。S `src/pi_secretary/src/{budget.ts:397–528,context-projection.ts:597–638,context-assembly.ts:102–178,input-projection.ts:54–68,611–655}` 正常压缩达 60% 且已覆盖才能选投影，目标 30%、强制 80%。近期已覆盖输入至多 12 条，额度取 15% 可用量与目标扣必留部分后非负值的较小者。窗口变大会保留更多短来源，普通维护提交不保证退出。F `secretary/lifecycle.ts:76–176` 分段按当时帧核完整、上界递增、不同周期，exit 和 restart 各两源均 EXITED，pressure=MET。
- P 两版启动、重载、重启、恢复核配置及构建完整性。原版缺 cap 在预留前拒绝，禁补写。仅同窗唯一首笔 `FORMAL_CAP_UNKNOWN`、全臂零预留零发、原请求与停域封存齐全才切到预冻 `native-budget-v1` 新域，原版完成则保留。工作含压缩、提取、验证均 none/disabled 且 4096，仅可证独立原生审批 low/enabled 且 16000。F `wire.ts:70–153` 预发要求 P 的序列化估值 ≤ 可用值，正式余量严格为正。F `prokbot/observations.ts:82–164` 两段分别核原生归档、覆盖、最迟在各自首个后随 Main 已采用、原文退出且重启后仍退出，pressure=OBSERVED。只看到摘要或提取不算。
- F `host/{audit.ts:43–115,292–327,341–494,window.ts:300–399,442–495}` 同批同条件按 stock 后新域 S→P 顺序执行，双臂共同验收。W4 仍两段各八批 × 1000 行、每段 12 来源、每机会 180 步/180000 ms 和同一截止，保留 backoff、原生 300 秒排期与启动 +5000 ms。严格臂未完成即停，已完成但任一问题仍拒选。失败臂禁止续发。只据新冻结有效隔离证据和原授权显式启动唯一独立诊断后继，最多填从未发出的槽，两臂均尝试则零新增。不得用诊断结果生成选窗或补正式分。
- 仅另获许可且前项验收后才执行真实 W，复核身份、四项变体回执和 choiceDigest，全新批号、种子、日程和账本。禁裁判，无查账或新增总量截断。保留实际用量、版本和首错。未知发送/效果、漂移、额度实阻或停域不明即停报。仅真实双臂通过、双禁复算且调度验收的 SELECTED 才私交 selection 和独立 selectionHash，按原 probe、同窗真实 cold、九项 R-Core、E1、E2、独立评分顺序。F `host/{core.ts:145–184,gate.ts:183–215,diagnostic-window.ts:145–267}` 核后继同头同窗同变体同证据。分列计划、执行、可判、缺测和首次失败，未测保持 NOT_TESTED。
- 两仓 `npm run check` 和定向 `node --import tsx --test --test-concurrency=1`。S 跑 T 的 integration、run、opportunity 及受影响的 #125 回归和 `npm run docs:check`。B 跑 measurement-v3-{pair,f}、measurement-formal-{p4,capacity,schedule,window,h6*,diagnostic*,secretary*,prokbot*}、prokbot-{variant,budget-native} 的相关用例及新增测试。私有原生模式与双禁只读重建分列。反例覆盖旧窗、缺策略、误用扩档、错分支、旧 cold、角色或阈值漂移、公告与返回混淆、错排除、过期及重发。用原冻结读者复验 W01–08 永久封停，禁止扩大可执行白名单。
- 交付两仓双语计划、复核处置、命令和退出码、真实覆盖、首错、跳过、停域回执与恢复说明，更新 B `docs/formal{,.en}.md` 和双方索引。原件私有 0700/0600，公开仅脱敏。回滚只撤本次工具和锁，保留所有旧域与新失败。调度验收、Claude Code 独立准确头复核、PR CI、Master 终审、合并和合后 CI、实发与关闭分别登记。

[复核处置及 Core 记录](evidence/issue125-integration/d9-s.md)
