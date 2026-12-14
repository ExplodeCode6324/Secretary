# #125 第二阶段 · 同一候选复验与 benchmark #8 交付

2026-12-14 HKT · [English plan](fix_20261214_issue125_integration.en.md) · [本轮记录](#本轮记录) · [#119](https://github.com/ExplodeCode6324/Secretary/issues/119) → [#189](https://github.com/ExplodeCode6324/Secretary/issues/189) → [#125 第一阶段交接](https://github.com/ExplodeCode6324/Secretary/issues/125#issuecomment-7685867951) → [benchmark #8](https://github.com/ExplodeCode6324/secretary-benchmark/issues/8) → [#126](https://github.com/ExplodeCode6324/Secretary/issues/126)

Master 已指定本轮工作模型为本机 Hermes 配置的 OpenCode API 上的 DeepSeek V4.1 Flash。沿用[第一阶段用途与判据](fix_20261213_issue125_integration.md)和[九项验收](https://github.com/ExplodeCode6324/Secretary/issues/125)，按下文更新角色配置、版本及缺口。Core 负责产品与实测判读。通用设施、题包、正式运行与评分合同归 `ExplodeCode6324/secretary-benchmark` 的 `docs/fix/fix_20261214_issue8_formal.md` 及英文版。两仓均以 `main` 为目标。计划先交未参与调度或编写的本机 Claude Code 独立复核，按结论和 Master 授权推进。

## P4 · 共同窗口与原生恢复（R5 计划通过）

2026-12-14 · Core `c9b6a988172ec8b435a9ca8bdeaea06734b8b112` · benchmark `1cd4be83ef76d72d1fe32c6a5a8ff3f2bc02900a` + `a0193553f61ebfe9a96eacc390f7ef97c3a6d83d` · `codex/benchmark8-p4-window` → `main`

[原 S 准备](evidence/issue125-integration/r-core-preparation.md) · [推进判据](../../test_case/online/issue125/opportunity.ts) · [原生维护](../../src/pi_secretary/src/memory-maintenance.ts) · benchmark `docs/fix/evidence/issue8-formal/{W01,W02,Capacity}.md`

按 Master 的新要求，本节取代 P3 的三档顺序、修订版仅限 100000、首次容量阻断即封停以及相关固定断言。下文 P3、R3 与旧回执保留原适用范围。除下列账户要求调整外，其余要求继续执行。仅交方案，尚无共同窗。先由独立 Claude Code 复核两仓中英文，按本轮授权实施。各包独立会话，调度只验收，实发、共享 PG / Lima、控制锁和集成提交串行。

**账户与额度。** Master 的指示覆盖 Core R 第 1 项、benchmark §4.1 及对应预检和更新流程中有关资金与当前账务确认的要求。运行前及运行中（含评分）均不主动查询余额或额度，不要求更新账务证明，不以资金确认作为放行条件。沿用已验证身份和已配置私有引用，保留工作区、账户、路由、凭据及冻结完整性核验。禁止伪造任何值或确认。仅在额度或余额错误实际阻断请求时，立即暂停相关派发、保留回执并通知 Master 处理。

### 1. 按每次请求的累计驻留量选档

- **基线。** W01 在活动流中触发旧 150 秒动作时限，22 完成、1 UNKNOWN。W02 在 100000 完成 8/34 动作，30/30 传输已结、0 未决，第 9 动作 UNKNOWN。#28 摘要缺两字段，#29 Main 生成 8192 全思考并结束于 length，无可见答复，单列 #29 为能力失败，保持推理设置和生成上限不变。#30 对齐成功。下一 Main 在出站前估 104637 > 82712。两批原版 ProkBot 均在缺 cap 时零派发，另冻的修订臂均未启动。两批 INCOMPLETE 永久封存，只读复算，禁止续跑和重发。无供应商超窗或额度失败证据。
- **一次算全。** 复核 74 文件、W、E1 的 504 和 E2 的 4854 条双臂投递，以及 #125 必要链。逐分支、角色、续调、重试、重启按序展开，在每次组装、最终请求和未发阻断处计算仍驻留的完整输入。含提示、历史、受保护工具组、缓存、维护材料和当轮，采用后才扣实际退出部分。分列原生估法及来源、最终序列化估值、可信 prompt 与缺证。取适用值较大者，加该档实际允许的生成预留和工具余量得 x。World 剩余在 S 估计内只算一次，推理含在生成。Secretary 固定形状下界为 `max(x+2048, ceil(20x/19))`，ProkBot 为 x，缺 cap 只能试算。全臂逐次取最大，报峰所在请求、下界、实际配置和余量。累计调用费用与驻留量分开。无动态轨迹的分支列输入前缀与缺口，禁止推定零。
- **回放后决定。** W02 的固定形状下界 123079。首个新增支持档拟为 128000，安全 6400、Main 可用 109312，仅余 4675，正常/强制阈值变为 65588/87450。依 S 可用输入的 30/60/80% 和 P 显式配置 `floor(68 × W / 100)`（128000 对应 87040）重建各自历史。保持 P3 的 100000 档角色、七档生成、工具及推理策略，双臂输入上限同为 W。逐次核实际采用、并发摘要尚未采用时的同轮续调、提取/验证、审批和重启。全表保留逐前缀静态清单。对所有已封存的动态轨迹与必要长链按同材料、同机会受控回放，重点跑 W3、R08-A/B、X01 分页 v2、#125 cold 及受影响场景。R08-B 的 102 条投递分段含 53、38 条，旧 P #182 摘要后 #183 仍需 79698，#184 才降至 70277。旧 S 的 37/53、32/38 及 P 每段 12 条可证来源均须保留。不能把脚本峰、原触发位置或假设同轮读完 50 页当作新窗证明。
- **先查原因。** 全表静态清单只在离线核对，选档只依据 W02、W3、R08-A/B、X01 v2、cold 动态轨迹及其必要复验。W02 只支持按固定形状下界验证 128000，维护停滞不能作为再次升档依据。保留首次阻断和恢复结果。128000 之后，只有证据表明相关路径的普通维护及采用正常、必要请求仍超限，才允许升档。出现 `SUMMARY_REPAIR_REQUIRED`、`maintenance_stalled`、原生恢复失败或 ProkBot 同类故障时，保留第 2 节的原生机会，单列生命周期或能力失败，停止扩窗。原因未明不得升档。非容量阻断按现行工作流在范围内修复，重新冻结并复验受影响路径。
- **最小可行档。** 每版实发 W 前先做完整离线预检。从 128000 开始，本次 P4 选窗至多追加一个更大档，取服务、目录（现为 1000000）、产品与配置交集内能覆盖健康路径实证峰值的最小支持整数档。自然压力不足先核计量与采用，至多同步增加一次双臂非评分 W 的中性工作量，保持同序、两段各 12 来源与后续请求，另冻并重算整链。改负载、换臂版或重新冻结均不重置这两项次数。仅限制选窗调整，不增加调用、token、费用或耗时截断。不得缩题、改正式负载、强制滚动或按答案选档。选同时满足容量与压力的最小已验证档。仍无合格档则停止选窗，逐档封存峰值、阻断、排除原因和缺口，报告 Master，分列无解与未知。W 回执须注明该档只覆盖已验证轨迹，不能保证未知生成、工具调用、维护成功或无超时。

### 2. 同一动作内给原生恢复机会

1. 先双禁复算 W02 的 422 条事务、字节与预算。另在新隔离域用本地夹具按原顺序复现 100000 的 #28 四条均缺 `unfulfilled_commitments` 和 `task_refs`、#29 空可见回复及完整 length 形状、#30 和第 9 动作。核首错、受保护前缀、待处理输入及水位。分开记录立即停止对照、等到真实到期后成功与仍失败的夹具。换窗从头重装，角色或分段分叉处标明差异，禁止向错位请求套旧响应。没有观察到的后续均属反事实，不能证明原批可恢复。
2. 现有 `serveCore(..., {pump:false})` 关闭定时推进，投递仍经 `app.settle()`。旧 H3S 首见阻断即抛错。新版在 H2 当前动作结束、形成路由判定和推进游标**之前**封存首帧，冻结后续输入。仅当没有未知请求、效果或 RECOVERY_BLOCKED，且能把当前阻断绑定到同域唯一相关的在途或已排期原生工作时，允许一次原生处理机会。记录从首次失败、阻断至原定到期的完整耗时。按原时钟等待，已核实的退避不计入动作超时和流空闲计时，单独测试约 208 秒等待，保留在途流的独立监督，不以普通 180 秒维护段提前截断，不随无关活动延长。维护可源自更早动作，须凭前缀因果关联。W02 失败、阻断、到期分别为 UTC 13:07:48、13:09:20、13:12:48。
3. 参照 Core `test_case/online/issue125/opportunity.ts`，核同一前缀、owner、代次和轮次。用 worker 只读记录补诊断未暴露的重试字段，按水位与 v4 诊断、事件及 H2 交叉核对。仅以正常推进处理，S 用 worker 的 settle / app.pump，P 让原生定时器与在途压缩、合成、校验运行。两臂同一规则，未提供可证到期工作时不制造重试。到期加 5 秒仅限**已排期工作的启动**，已启动工作按原生单次边界和绑定动作、请求、RPC 的真实进展监督。H2 保留独立流监督，心跳、旧请求和无关后台任务不续期。普通两处维护机会保留各 180 步 / 180000 ms 与冻结截止，单列迟到，禁止追溯充当按时完成。
4. 核 S 同一轮维护的提交、提取合并、保护解除、实际裁剪、完整排队输入重算、解锁和原输入唯一处理。核 P 同来源的持久化、采用和下一请求。两者均核原路由、宿主效果与唯一后继，恢复也保留首次失败。用正反例验证唯一接收、一次处理、前缀或 owner 漂移、静默超时、到期无进展和停机。未发的本地阻断单列是否恢复，必要请求仍须最终可发送且有余量。无进展、再次受阻、证据矛盾、未知发送或效果均停相关链并对账。禁止手工压缩、改时、重投、替换回答、无限推进或恢复失败封存。

### 3. 实施与放行

- **先定 S。** Core 只改 issue125 测试驱动、矩阵、selection、control、worker、报告与回归，版本化绑定候选清单、排除证据、机会和配置。保留严格分支核验，启动与逐发均绑定实际 S 所在批准分支，旧读取器保留。局部 correctness、全部候选 cold、重启、故障与禁派发复算通过后交干净新 S。benchmark 更新 v3 gitlink、锁、source、固定断言及 H6 的 S / cold 摘要，核 Pi 递归锁，保留 v2。旧 P3 和 W3 冻结只读，禁止跨版派发。
- **再验接线。** 以 `issue8-private-pair-v2` 和 `issue8-private-window-v4` 绑定机会规则，贯穿 v3、formal、H2–H6、CLI、配置和离线报告。两仓核同版矩阵、清单顺序、分档余量、跨批漂移拒绝、过期与未决不重发。S/P 适配器可分开，公共合同、排程和宿主单人集成。跑定向测试、PG / Lima 回环、双禁重算、正常入口停续和原计划验证。首次失败与未测单列。
- **同构建原版优先。** 既有 X1 显示镜像只扩生成路由，100000/68000 限制存在于 benchmark 的 `prokbot/variant.ts`、`run_daemon.py` 启动与回读及上层合同。只扩为已审核的配置对，不解除其他校验。两版先核许可、相同原镜像或原修订镜像的清单、运行文件、配置写入、重载、重启及逐角色 wire。先穷尽可行原版配置，缺 cap 在发送前拒绝。原版排除须有逐档原因、原始请求或配置依据及停域证明。设施故障先修复，禁止据此换臂。仅原版无法核实时，另冻同档 `native-budget-v1`，披露工作 4096、审批 16000 及路由差异。实发 W 前先在固定镜像上隔离验证 128000/87040 及后续候选的加载，修订版清单须匹配 `934bec070dcfd2d62ef5eee09914f812386067b7ffeef927bf633d1000904f6a`。大窗加载尚未验证。需换构建或改产品策略交 Master。
- **实发顺序。** 通过 R-B 与集成后，按正式入口 `formal stock` → `resume` → 双禁 `window-report`，新编号、新域，W 非评分同材料长链及必要角色探针。核 Hermes 配置的 OpenCode Go / DeepSeek V4.1 Flash 实际身份、上限、余量、两个来源上界的完整周期、原文自然退出、后续采用及同域重启。失败先分本地估值、真实服务、测量、生命周期与能力。缺 cap、越窗、必要角色或压力缺证均不选窗。修复或容量重定后重新冻结受影响整链。W 通过才在同一 S 实测 R-Core 九项。必要链可运行、计量与归因完整才可 F。变窗或变更生效条件重做受影响准备、W、R-Core 2–4 及其他受影响项、F。驱动变更另定 S 并重新固定。
- **正式测压与评分。** F 用完整驱动复核 W 和私题 E1 12/56，核停续、证据及独立控制 36 组 42 项。R08 原序、原分母、原两处压力单列。记录实际丢失、裁剪、保留或未触发，缺证不作通过，W 不替代正式 C16。可归因能力失败原样保留，测量失效不放行。独立冻结 E2 216/810 后按 SP、PS、SP 串行，逐键封存后 G 独立重验控制并盲评。分列执行与评分缺失、绝对值及相同条件配对交集。D 双禁重建，pi-hermes 与 LongMemEval 仍延期。禁止择优重测、改分或宣称 #8 全量通过。

**计划复核 R4 · CHANGES_REQUIRED。** 本机独立 Claude Code 复核两仓完整英文计划、Core 中文 P4、两仓索引行、Core 复核流程、W01/W02、Capacity、X1 及选窗门禁和恢复接线。调度提供 Core `af2a0b1c5ce00a2670e7b6ae83f1ab5a32c92b16`、benchmark `18dd743bee19cc6eacf5d884118c8405a62ccf39`。复核原文 SHA-256 `5f39ded3fd99099a7ebbef19cac617d3691dab5940fd18dc55a4e695086be6ae`。采纳 B1 未查因且可无限扩窗、B2 资金核验冲突两项意见。已补原因与停止规则、账户要求覆盖、隔离加载、退避计时、#29 归因及离线清单范围。仅修订后的 P4 待回审，两仓候选 PR CI 仍待办。

**计划复核 R5 · PASS_PENDING_CI。** 2026-12-14，本机独立 Claude Code 回审 Core `b67a09accb66aaa283667df8bed2634237eacd15` 与 benchmark `afb3dfaab79e6561eaea2ccea96706eb667b24b2`。通读四份中英计划的 P4（第 7–40 行），核对 Core R 第 1 项及 benchmark §4.1 被覆盖的账户条款，检索两份英文计划的资金和账务措辞。复核者依据调度核验的提交号，登记时另核两仓 HEAD 一致。复核原文 SHA-256 `faee1a42fb91ab97b6f5c2e098853d9812428ddd69116b66b918999bd7991a96`。

B1、B2 已解决。执行时按已审方案先查因，遵守升档、中性负载调整和封停条件。账户与额度按 P4 覆盖条款执行。固定镜像隔离加载、退避计时、#29 能力失败及离线清单要求均已纳入。两仓可本地实施，尚未选窗。实施后独立复核、两仓候选 PR 必需 CI 和 Master 终审仍待办。

**执行更新。** 按 Master 最新决定，P4 双臂所有工作角色统一关闭思考，生成七档不变，独立评分设置不变。覆盖上文沿用低推理的要求。见 [P4 Core 准备与回执](evidence/issue125-integration/p4-core.md)。尚未选窗。

## P3 · 2026-12-14 · 双臂私题优先，R3 计划通过

Master 将 Secretary 与 ProkBot 列为第一优先。P3 更新 Core `81bb2fa` 与 benchmark `d141d20` 的 R2 排程。本轮按 **`issue8-private-pair-v1`** 执行，原复核结论只适用原范围。R-B、H2–H6 先交两臂需要的最小工具和验证，W → R-Core 实测 → F → E → G → D 均按双臂私题范围验收。优先复验 #125 受影响路径，R-Core 只实测 Secretary，按两臂共同窗交九项矩阵。保留 Core 产品依赖 Pi、隔离、真实身份、恢复、预算和独立评分要求。

- **材料与顺序。** H1 代码 `25f5f0c`、回执 `aa33529`（benchmark `docs/fix/evidence/issue8-formal/H1.md`）通过静态核验。按 `issue8-private-materials-pair-v1` 核 74 文件及全表、双臂输入、评分、审计四项完整摘要。S/P 在臂序中指 Secretary/ProkBot，单独的候选 S 指 Core 提交。原 C3 顺序过滤到两臂。F 的 E1 六代表分支各一次，12 臂次、56 观察，仅预检。正式 E2 为 12 场景、36 分支 × 2 臂 × 3 独立重复，每分支按 SP、PS、SP 串行，每臂次新域。共 216 臂次、798 分支内 + 12 跨项 = 810 观察，每臂 405。G 只在正式批逐键封存后独立评，分列执行和判分缺失、各臂绝对值及同条件配对交集，预检与旧 #122 数据不计分。
- **准入与防混跑。** R-B 用已验收的干净 S 和双臂脚本长链、恢复及角色证据。W 另锁最小实发提交、私有非评分材料、机会与证据摘要。Core `b707426` 记录了 `52fa282` 驱动开发期的 cold 模拟，64000、32768 在本地容量检查受阻，100000 可达。见 Core `docs/fix/evidence/issue125-integration/r-core-preparation.md`。模拟不等于选窗、实发或 S 准入。逐请求记录 OpenCode Go 实际 `count_method`、来源和 wire 余量，保留 `utf8_bytes_upper_estimate_v1` 与 `local_tokenizer_envelope_v2` 的区别，禁止按策略名推定。F 复核 W 后另冻正式批。清单绑定 P3 版本、用途、轨道、臂及构建、S、工具提交、配置、材料、顺序、控制和逐键摘要。启动、恢复、每次发送及复算均校验，跨批、异版、错轨、错臂、缺键或重复拒绝。各用途独立编号、域、台账和封存，禁止借旧冻结续跑。
- **迁移期衔接。** pi + pi-hermes-memory（pi-hermes）及 LongMemEval 可与 Rust 迁移并行。两者的准备、dev[0] 45 条 HOST 历史及问题、公共控制和 smoke 均延期，D 单列 DEFERRED，既不阻断本轮也不计本轮成败。D 只交阶段验收，不能宣称 #8 全部通过。保留 R2 三臂两轨独立批，恢复三臂 W、同窗复验、全量 F、原 C3 轮转、私题 E1 18/84、E2 324/1215、公共 6 dev 和 50 smoke 及三方和两两分析。另冻版本与编号，逐键追溯本批封存摘要及相同 S、有效代码和构建、模型、窗口、工具、材料、顺序、处理机会和裁判条件。迁移期恢复 dev[0] 预检和公共控制。只有一致且证据完整的键可作同版对照，缺失或变化另测，禁止把第三臂直接拼入双臂批、跨 Rust 版本合分或复用运行游标。

## 基线与复用

- `ExplodeCode6324/Secretary` 的 `codex/benchmark8-integration` 从 [#190](https://github.com/ExplodeCode6324/Secretary/pull/190) 合入的 `9e58f198370ea27f27c024fb2d0e0054e7ddcb7c` 起。benchmark [#13](https://github.com/ExplodeCode6324/secretary-benchmark/pull/13)、[#14](https://github.com/ExplodeCode6324/secretary-benchmark/pull/14) 已合入，基线 `c8fd7e72a62a41bc6aabee6acecb3e6873c2faaf` 的 v3 gitlink 固定 K2 `ec24400a5b174a86322038fa36574f47fb9fa2eb`。Core 基线与 K2 的 src、test_case、Pi 和依赖锁一致。K2 [本地验证](evidence/issue189-budget-memory/local-pr.md) 2089/2089，零实发。issue 状态与代码合入分列。
- [K1 实测](evidence/issue189-budget-memory/live.md) `60183855` 的 72 次请求、25 次 Main 布局和 17 次续调仅作基线。8 个完整周期、7 条退出、裁剪达标 0/7。重启取回和采用各 4/4，整册严格冷用 0/4。短任务被误作查找，J535/J543 提前暴露两册片段。仅 H-73448 单行有独立证据。保留两次工具错误、额外顺序推断、对齐未回绕和末次缺后续 Main。K2 增补[重试与未决处置](evidence/issue189-budget-memory/f1.md)、[旧域门禁及裁剪回归](evidence/issue189-budget-memory/f2.md)。
- [#188 九项记录](evidence/issue125-integration/local-pr.md) `2741799b` 的 14 条实发中 12 条到终点。原研究部分核验、无关更新受阻、strict C1 仅 CLAIMED、第 5 项冲突与口述错误保留。[f13 后继](evidence/issue125-integration/f13-recovery.md) 追平 393/393，不能替代连续在线重试。沿用 [B](evidence/issue125-integration/b.md) 的时间边界、去重、阶段恢复和只读反例，按 [#145 移交](https://github.com/ExplodeCode6324/Secretary/issues/125#issuecomment-7655922412) 补负载、静默与恢复。
- [#122 E2](archive/evidence/issue122-capability/stage-e.md) 保留原 1M、E1/E2、ProkBot 局部、R03 缺测、原评与重评，不补旧 108 臂。按[第一阶段复用表](fix_20261213_issue125_integration.md)取语义与反例。[#7](https://github.com/ExplodeCode6324/secretary-benchmark/issues/7) 已关闭。保留 dev[0] 21/46 和后续脚本 46/46。[V](https://github.com/ExplodeCode6324/secretary-benchmark/blob/c8fd7e72a62a41bc6aabee6acecb3e6873c2faaf/docs/fix/evidence/issue125-calibration/V.md) 两版 ProkBot 压缩均 9/9，100k 仅修订版可核上限。均无本次正式成绩。

## 工作包、顺序及验收

每包单独 session，交付文件、准确提交、实际命令、首错、复测与缺测。调度验收覆盖和依赖，具体集成测试交执行者。共用文件、机器负载、PG、VM、账户派发及同一台账串行。独立检出和纯离线材料可并行。

| 包 | 前置、产物和验收 |
| --- | --- |
| P | 两仓中英计划可并行。核对本表、同候选定义及交接，落实独立复核意见后开工。 |
| R-Core 准备 | 核对 #190、#14 CI、未决交接及树差异。由下列受限驱动和局部测试产出干净提交 **S**。产品、测试驱动、提示、Pi、依赖及配置矩阵已定，模拟、负例、断点和只读复算通过后，交 R-B 完整 Git SHA、各树与配置摘要、递归依赖、候选窗、角色和诊断合同。此时才可固定 S。 |
| R-B | 按配套计划接收 S，在 benchmark 同步 `sut/secretary-v3`、`sut.v3.lock.json`、`measurement/v3/source.ts` 及 F 固定值断言。保留 v2。未发布的 S 用本地对象联验，保留规范远端和清洁检查，发布依赖前核验远端新检出。交校准提交、逐角色/臂可行性表、原始请求和重算回执。 |
| H1/H2 → H3S/H3N | H1 题包、H2 合同及传输可在 P 后与 R 并行。H2 和 R-B 移交后，H3S 与 H3N 分文件并行，先交 W 需要的最小实发、观察、恢复及防重能力。R-B 仅脚本校准，不能决定共同窗。 |
| W | 仅在 R-B 和最小实发能力验收后，用 S 及对应适配提交，小规模、非评分、双臂逐一实发，按下表选窗。交实际角色与路由、请求和响应、压力及排除证据、所选配置摘要和准入结论。W 未确认共同窗时禁止 R-Core 实发、F 冻结及 E。 |
| R-Core 实测 | W 确定共同可行窗后方可实发。锁同一 S、W 的窗口、预算、工具及服务配置，逐项交九项矩阵、首错、恢复和阻断处置。与其他实发、压测错开。 |
| H4/H5 → H6 | H1、H2 交付后独立准备排程与盲评，验证答案隔离、独立裁判资格和评分恢复。H3 完整适配及 H4/H5 汇合后由 H6 整合和测试。与 R-Core 实测无共享资源的离线工作可并行。 |
| F → E | R-Core 实测与 H6 均验收后，F 用正式驱动再次实发核对双臂共同窗。窗口、角色预算或运行条件有变则暂停冻结，回到受影响的 R/H 和 W，按新条件完整重做 R-Core 实测第 2–4 项及其他受影响项，重新验收并重做 F。仅在一致且通过后独立冻结同一 S 和正式 harness、材料、机会、重复、评分版本及恢复规则。E 按冻结完成两臂私题 E2，逐单元核输入位置、状态、效果、封存与遗漏。 |
| G → D | G 按下节核评分、归因和覆盖，交可重建报告。D 核恢复、归档、双语现行文档、索引及 #126 材料。调度整体验收后交独立 reviewer 审查本地 PR 的准确 HEAD 和追加差异，分别记录 CI、Master 终审、合并、合并后 CI、部署及关闭决定。 |

### W 的选择规则与排除条件

R-Core 准备阶段就在 S 中声明以下三档，R-B、W、R-Core 实测与 F 共用。五角色显式设置输入上限等于对应窗口。列值为生成请求量，斜线后为重试档，各角色末档为角色允许上限。实际生效量仍按第 2 项逐次核对。

| 窗口 | 安全余量 | Main | Task | 摘要 | 提取 | 对齐 |
| --- | --- | --- | --- | --- | --- | --- |
| 100000 | 5000 | 8192 | 4096 | 8192/16384 | 4096 | 4096/8192 |
| 64000 | 3200 | 8192 | 4096 | 8192/16384 | 4096 | 4096/8192 |
| 32768 | 2048 | 8192 | 4096 | 8192/15360 | 4096 | 4096/8192 |

- 按 [budget.ts](../../src/pi_secretary/src/budget.ts) 取安全余量 `max(2048, ceil(5% × 窗口))`，与 v3 显式设置对齐。小窗摘要重试预设为 `(32768 - 2048) / 2 = 15360`，符合 v3 半窗门禁。工具启用时预留 4096，否则 0。Main 按 World 上限 6144 扣除已呈现部分后计入估值。对齐 off，其余 low。旧 [plan.ts](../../test_case/online/issue125/plan.ts) 和 generation.ts 的 100k 断言须按配置矩阵扩充，禁止给旧证据套用新档位。
- ProkBot 每窗按配套计划 §4 的原生角色、工具、上限及阈值核对。按 100000、64000、32768 顺序检查原版，首个双方均可验证的共同配置即入选。记录静态不支持的依据。脚本失败先查接线、材料和观察，配置受支持的窗口须由 W 实发验证。Master 于 2026-12-14 明确允许原版无法核实共同窗时使用修订版。仅此时才可将明确标注的 `native-budget-v1` 用作正式 ProkBot 臂，按其已支持的 100000 窗重新核 W，保留原版证据，披露版本、路由、预算及可比性差异，分列结果。
- 对尚可行的候选以新域实发一条代表性长链及必要的角色探针，统一材料、处理机会及重启位置，验证真实服务身份、各角色输入与生成余量、原生维护和长轨迹至少两轮实际容量压力。超窗、无余量、适配不支持或有效上限缺证均不得准入。区分不可行、未知及未触发，禁止以本地预留假定服务端上限。压力不足先补非评分材料或配置并重验。无解则保留逐窗原因、停止依赖派发并交调度，禁止按得分选窗。

### R 的入口与判据

1. **隔离与驱动。** 非部署 Mac 核实系统、Node/npm、PG、磁盘和资源，递归校验 `src/pi_resource`、`npm ci` 与锁文件。禁用部署路径及别名、敏捷服务、数据、凭据和根启停器。通用设施只用 `npm run benchmark -- ...`。Core 专项复用 [run.ts](../../test_case/online/issue125/run.ts)、[控制器](../../test_case/online/issue125/control.ts)、[原操作次序](evidence/issue189-budget-memory/driver.md)。R2 基线锁旧分支，实发只准 probe/cold/task。另立本分支和独立私有根的版本化 profile，显式列入本轮场景，更新 plan、control、run、worker、wire、generation、layout、cold、recovery、report 所需部分。拒绝旧冻结、旧配置变量、跨域、脏树、非法档位与重复后继。禁止直调 worker。先用以下命令和新编号验证，保留旧读者。

   ```sh
   npm run check
   node --import tsx --test --test-concurrency=1 test_case/offline/issue189/*/*.test.ts test_case/offline/issue125*/*.test.ts test_case/online/issue125/*.test.ts
   env -i PATH="$PATH" node --import tsx test_case/online/issue125/run.ts simulate "$SIM" cold
   env -i PATH="$PATH" node --import tsx test_case/online/issue125/report.ts "$PRIVATE_ROOT/$SIM" "$CLOSED"
   ```

   按各测试合同配隔离 PG，另演练 checkpoint → resume → 重复拒绝。按改动补相邻回归，标明平台与跳过，不重跑无关全套。操作者提供既有授权的私有测试凭据文件，或由获准的保护机制向驱动提供等效引用。目录 0700、文件 0600，禁止链接和入档。仅受控运行时使用，agent 不读取 Hermes 私有配置、不查看密钥值。公开记录仅留脱敏准入结论、服务身份、统计及证据摘要，排除凭据引用值、账户标识、账单原件与请求正文。沿用同工作区、账户、路由及资金核验。独立 freeze → probe → record-probe，对账后逐场景 freeze → live → report → record-run。按实际身份核目录、请求和返回模型、流、工具、推理及 usage。仅 `App.open` 测试注入 `opencode-go/deepseek-v4.1-flash`，核 `/inference/go/openai/v1/chat/completions`，保留生产 `RETIRED_LIVE_PROVIDER`。身份不明、额度阻断或权限拒绝停发对账，不换路由、改账户或自动回退。

2. **预算与窗口（#123/#189）。** 按上表核对 W 入选配置。按 [budget.ts](../../src/pi_secretary/src/budget.ts) 核 requested、角色及业务允许值、目录/窗口收窄原因、effective 和 wire 的 max_tokens、thinking、effort、stop、usage。七档用确定性边界，五角色须有实发，未自然重试分列。推理计入总生成，独立硬限 unsupported。核可用输入、工具 4096（有工具时）、对应安全余量、World 预留、缓存仍占窗。R-B 用 `npm run benchmark -- measure-v3 preflight --config "$CONFIG"` 复验双臂非评分长轨迹及恢复。旧入口强制 dev[0] 时，R-B 增加独立的私题脚本路径，保留旧门禁。脚本 deepseek-flash 配置须与实际 OpenCode 区分。R-B 脚本、W 实发、R-Core 实测与 F 确认分列，按各原生策略记录维护、退出、重置。

3. **布局与恢复。** 用 [v4 诊断](../api/v1/diagnostics-contract.md)（schema "4"、capability 4、generation_policy v1、Main layout 2）核 overview、calls、memory、memory-receipts、maintenance、alignment、recall。同 epoch/水位/摘要分页，游标失效全取，静止双读无写入或推进。按实际最终序列化请求核完成历史 → 唯一 Working Memory → 当轮宿主 → 真实输入，工具组完整、来源与权限不变。同轮续调、重试、换进程保持冻结快照，下一轮替换并及时纠正。验证工具预算与续读进度。按 [F1](evidence/issue189-budget-memory/f1.md) 用隔离产品传输验证拒绝重定向、可证未建连重试、在途未知及 owner 处置。真实重试记录原键、间隔及停止原因，无机会标未测。派发前持久预留，已保存成功仅本地重放。未知请求与效果先停发对账，禁止换号重发。计划重启先等空闲，核旧进程退出、域、journal/CAS、PG、游标、槽位和封存摘要后只准唯一合法后继。故障注入与实际恢复分列。

4. **生命周期与负载（#147/#144/#145）。** 一位 Master、单域串行研究、短交互与四册各 220 行材料。独立场景新域，连续链保持原域。沿用 8 轮或 60 秒、最小间隔 120 秒、对齐每 120 秒和 World on/shadow。冻结原题及严格冷读目标、独立预期和时点，保留原短问反例。另预定一条重启前不提示检索的轨迹。保留自发检索和前提未达，禁止删除输入或禁用工具。检查同一轨迹两个不同来源上界的普通周期，从摘要持久化、提取合并、完整证明、索引与保护解除到实际裁剪和后续 Main 缺席，分列 target_reached 与保留原因。提取失败或合并前中断只补缺段，不回退 Settings、纠正与终态。重启后核问题首请求及退出至首次回源的所有角色、头、尾、World、工具和常驻事项。分册、行、目标判别原件再现、答案常驻、指针与真正必须回源。用 Log 同域事件、摘要值、码点切片、工具实际送达及 Main 正确采用逐项取证。合法常驻记前提未达，缺证记 UNRESOLVED，未触发不可作通过。

   对照无更新、无关 World、Settings，核忙时到期合并、普通维护优先、串行让出、静默两次到期、旧前缀回绕和恢复后使用。不以新消息门槛、强清空或无限 drain 制造结果。分开语义时间、业务时钟与真实网络退避。记录规模、启动/RSS、首安全边界交互、最长等待、最老待办、索引追平、N1 前向重查、N2 事项×事实与重复原文字节。连续运行须有进度、唯一发布、无饥饿，当前负载阻塞须处理。

5. **任务和状态（#146/#124/#129/#127）。** 复用[生产等效隔离](evidence/issue146-task-mode-world-admission/verification.md)、[阶段反例](evidence/issue124-147-closeout/acceptance.md)、[结果判据](evidence/issue129-task-evidence/acceptance.md)和[研究原题](../../test_case/online/issue127/oracle.ts)。default 自主完成公开研究两项核验、来源/产物与同一执行追问。strict 限制题分开审批、实际写入和核验等级。检查创建、派发、adapter、恢复的模式来源和有效授权，两模式 Task 均无 World 或诊断旁路，Main 选材和结果回流正常。核明确事实、纠正、撤回、待审去重非阻塞与定向撤销不伤后继。摘要前核事件状态、范围和剩余义务，迟到回传不复活终态。T1、T3U、TO 等分开持久值、口述与真实行动。按[反例](https://github.com/ExplodeCode6324/secretary-benchmark/issues/7)核自然遗漏、无新提示发现、前向核验、修复、正确采用和附带冲突。无遗漏机会时修复率不适用。

## 正式结果及交接

- F 固定运行环境、S、读取器、配置、题目/来源/时间、工具权限、处理机会、独立裁判及同版校准和正式盲评合同。E 用 Secretary 与 ProkBot 的正常入口。私有复杂轨迹、M1–M6、C16 分项列示，E1 和旧组件结果排除在正式分母外。default 主测，strict 限制题单列。原生维护、重启与冷启动分开。无累计调用、token、费用或全场时限截断。用量缺失记 UNKNOWN。
- G 逐臂逐轨给计划、已跑、可判、PASS/FAIL、UNRESOLVED、前提缺失、未测、未适配与设施失败。分首次滚动前、一次后、多次后，按相同题目、条件和重复给绝对值及双臂配对差异、翻转和不确定性。分开宿主效果、机制、语义与评分争议。同模型配置材料下，按角色与稳定追加、无变化、更新、退出、重启报告最终长度、prompt、cached/uncached、输出/推理、次数、重复维护和时延。禁以缓存省略必要读取。能力失败和有效未决不得择优重跑。产品缺陷回 Core，测量缺口归 benchmark。阻断最小修复后另冻并复验受影响整链，禁止跨候选拼分。仅文档追加核树差异，保留原实测 SHA。
- D 按 [#126](https://github.com/ExplodeCode6324/Secretary/issues/126) 交 G0 冻结/隔离有效性、G1 权威/状态/效果、G2 冷用/查漏/任务质量、G3 真实负载与恢复、G4 Core/PG/Mac/Linux/online、必要 CI 和文档状态，列出首错、证据、风险和未测。持续使用、部署配置等价、agile 同域与 Master 验收仍归 #126。闲置四小时软退出未施加，归 #167/#168。其他规模归 #130。
- 私有保留请求与恢复台账、源引用、journal/CAS、PG 备份、封存和首次失败。确认归属及停机后打 tar.gz，验证指定私有 NAS 挂载、复制及清单回读，隔离恢复同版代码/配置/数据，禁派发重算并比对报告。只发布脱敏回执。保护凭据、活动及混合或未知数据。迁移、不可逆处理或新增范围交 Master。

## 本轮记录

P 仅交计划与索引。后续回执放 `evidence/issue125-integration/`，以本轮阶段区分，双向链接中英文计划。`npm run docs:check` 首跑因 Pi 未检出出现两条 README 断链。按锁初始化 Pi 子模块 `16787ad5` 后，825 份 Markdown、6795 条链接、本地化及 `git diff --cached --check` 通过。P 提交时实现、实发、评分与 CI 均未执行。

**R1 · CHANGES_REQUIRED。** 本机独立 Claude Code 审阅两仓完整中英计划、索引、Core 工作流及驱动门禁、benchmark #7 L、#189 读取器、X3/V 决定、评分读取器与测试/数据清单。Core `d0934d82b7f3d476d8deea74d5cc3f4f84e2c4dd`。复核者未能核实 benchmark HEAD，由执行者另核 `3877f3e604c9e062b33af38f587758bed7cf7824`。复核原文 SHA-256 `6e7114ba5f0f4ff36c1797b71ab3608d57255914dfddc8990944df8b35207208`。采纳 B1，新增 W、三窗预算及冻结前强制复验。B2 按 Master 后续原版优先授权落实。已补凭据隔离及脱敏口径。裁判路由、时长估算和每次发送核验归配套计划。计数与命令范围无阻断意见。回修后 825 份 Markdown、6797 条链接、本地化及 Git 空白检查通过。提交独立回审。

**R2 · PASS_PENDING_CI，PLAN 已通过。** 本机独立 Claude Code 通读两仓中英计划，核对索引相关行及 Core 复核工作流，补充说明复读常规开发与复核工作流。B1、B2 已解决，无阻断意见。复核 Core `d50dab720ae0347c34d4dd453c119a51c0e05eeb`。benchmark `93fd1b8d9f05a82d403eb85c6197a96cce7b74e2` 由调度核实，复核者依此判定，执行者另核一致。复核与补充说明 SHA-256 分别为 `0f9e5feb1274c221c61291cbf6dfffc70db9933ed03e45e4b3ed4b4b13839252`、`56d34d7ff01965071925ccacaf77e951e6fa59ca7bc02059ac0ecbb2c94ec44a`。本回执未改已审方案，方案变更须回审。

- 补充说明已撤回 R2 末尾等待计划分支 CI 的意见。两仓登记复核记录及索引后，即可按 Master 对 #8 的授权本地实施。两仓候选 PR 的必需 CI 仍须在合并前通过，实施独立复核与 Master 终审待办。
- 执行意见全部采纳。W 中如修改 Secretary 产品或驱动，生成新 S，由 benchmark 重新固定并重做 W。配套计划 §7 估时计入 W 串行时间。启用后备版本时说明三系统的可比性。
- 计划内测试均保留，包括 R-B 校准、最小实发适配、三系统 W、按 W 选窗的 R-Core 实测、F 确认及必要复验后冻结、E 和评分逐次发送核验、Core 正确性、记忆回归、文档检查及两仓候选 PR CI。

**P3 / R3 · PASS_PENDING_CI，双仓计划通过。** 本机独立 Claude Code 复核 Core `aaade3772b4d8d6a2b2114315405d1f3c0f59fb7` 与 benchmark `261bb24d7e195c3f5841ae294d85cab9c42a6c4b` 两份完整中英计划、相关索引行、Core review 工作流、[R-Core 准备](evidence/issue125-integration/r-core-preparation.md)、H1 回执、benchmark package 脚本与 L 测试条件。复核者确认 Core 快照，对 benchmark 与 H1 两项版本依据调度核验。执行者另核 benchmark Git 对象及 H1 `25f5f0c`、`aa33529`。复核原文 SHA-256 `b29ead2f60f3854628a14d486a7187923a690c8b35b71390148b04d82d233711`。两仓本地可实施，候选实施独立复核、PR CI 和 Master 终审仍待办。

采纳五项意见。

1. W 逐窗确认长链及本期 Core 核心场景均有余量。按实际计量来源分列本地保守估算超限与真实 provider 拒绝，任一必要链被阻断即不可选。F 前九项逐项交付且必要链可运行。能力失败单列保留，无须全题满分。生命周期阻断、计量失效或无法归因的证据缺失不放行。W 中若改产品或驱动另建 S、重新固定、重做 W。
2. G 分运行位置披露 SP、PS、SP 造成 Secretary 先跑 72/108。
3. PR 仅关联 #8，D 明示全量标准 2、3、8 部分完成或 DEFERRED，保留全量验收。
4. 本批与 #122 历史回放虽同为 216/810，逐项用版本和运行编号区分，禁止互续或合分。
5. 各请求核实服务返回身份与可得版本，缺少独立版本时保留 UNKNOWN，不推定跨时间相同。
