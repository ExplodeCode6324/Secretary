# #189 角色生成预算、推理策略与 Main 工作记忆布局

2026-12-14 HKT · [English plan](fix_20261214_issue189_budget_memory.en.md) · [验收条件](https://github.com/ExplodeCode6324/Secretary/issues/189) · [#125 交接](https://github.com/ExplodeCode6324/Secretary/issues/125#issuecomment-7685867951) · [队列 #119](https://github.com/ExplodeCode6324/Secretary/issues/119) · [本轮记录](#交付与恢复) · [R1 与处置](evidence/issue189-budget-memory/plan-review.md)

> **实施期间最新决定（2026-12-14 HKT）** Master 指定完成后只使用新配置。移除旧请求量变量及旧在途发送兼容，现役 #7 reader 采用单一新策略，历史数据与证据依原版本保留。下文保留 R2 所审方案，兼容相关条款以[本轮决定和 I1 交接](evidence/issue189-budget-memory/decision.md)为准。当前进度见[本地 PR 与交接](evidence/issue189-budget-memory/local-pr.md)。

## 起点与边界

`ExplodeCode6324/Secretary` 的 `codex/issue189-budget-memory` 从 `origin/main` 的 [2741799b6f9c2ea190dddd10bec0603bb1d92f8b](https://github.com/ExplodeCode6324/Secretary/commit/2741799b6f9c2ea190dddd10bec0603bb1d92f8b) 建立，目标 `main`。此提交与 issue 所引问题版本相同，`src` 树 `5cbb513afb10b84e15912ca1f088fc7ba3e312a3` 与 #125 S2–S5 相同。相对 S4，#125 线上工具还改过 `worker.ts`、`opportunity.ts` 及其测试。以当前树为准。

Master 已授权本项补修、针对性验证及本机 Hermes 所配 OpenCode 服务的 DeepSeek V4.1 Flash 实测，可用同账户余额。先做独立计划复核。顺序为 [benchmark #7](https://github.com/ExplodeCode6324/secretary-benchmark/issues/7) → #189 → **同一候选**的 #125 剩余联调和受影响复验 → [benchmark #8](https://github.com/ExplodeCode6324/secretary-benchmark/issues/8) 独立冻结与运行 → #126。#125 保持开放。本轮不跑或改 #8 题库、评分及跨系统矩阵，不选共同窗口，不接管 #125 其他验收，不接新生产 provider，不改敏捷实例、全局路由或 Pi 源码。四小时闲置软重置留给 #167/#168，本轮不实现、不施加，也不作为准入条件。

| 可复用证据 | 本轮用途与限制 |
| --- | --- |
| [#127 首错](evidence/issue127-task-research/d-harness.md)与[实测](evidence/issue127-task-research/validation.md) | `c3dc385` e1 第九次为直连 `deepseek-flash` low 的摘要。HTTP 200、完整流、`max_tokens=4096`，4096 全用于推理，空正文且 `length`。保留失败并固定为回归输入。4096 来自该次验收配置。`cac8a3e` e2 专项首轮调到 8192，另有提示和工具修改。不能由此断言单一因果或本服务不会截断。 |
| [#125 F](evidence/issue125-integration/f.md)、[角色表](evidence/issue125-integration/roles.csv)、[版本表](evidence/issue125-integration/local-pr.md) | 14 条实发，12 条到脚本终点。原研究及首次无关更新未完成，[f13 后继](evidence/issue125-integration/f13-recovery.md)只证明恢复。保留 f01b 未决请求，永不重发。普通摘要失败 12 次，7 次按期重试提交，5 次截止时未到期。S3 起实测对齐关闭推理。S4 `16adad0` f05 七个普通完整周期，册一、三在上界 61、165 后退出，换进程回源采用 4/4。f04 T4 有常驻答案，严格冷用 0/2。复用材料和判据，新策略与布局必须重验。 |
| [#123](evidence/issue123-capacity-request-diagnostics/focused-live.md)、[#147](evidence/issue124-147-closeout/acceptance.md)、[#125 工具](evidence/issue125-integration/tools.md) | 复用分段、可信前缀、完整周期与检索证明、续读游标和反例。旧实测用量不移作新计量。benchmark [#13](https://github.com/ExplodeCode6324/secretary-benchmark/pull/13) 的脚本校准与 Core 实测分列，其合并不阻塞本项。 |

## 工作包与文件归属

每包由独立 session 执行。调度只负责分派、验收、交回缺口和安排复核。Master 指定的两名 6.3 Astra 执行者分别承担 A、B。下表产品文件均相对 `src/pi_secretary/src/`。先在本树一次性初始化锁定依赖和 Pi 子模块 `16787ad5b2dc748047f314ca1bfe7708f30f54f3`。准备可与 P 并行，无真实请求。

| 包与顺序 | 唯一写入范围、交付物和验收 |
| --- | --- |
| P → 计划复核 | 本中英文计划及 [索引](README.md)。独立本机 Claude Code 审阅目录、文件边界、完整英文计划与判据，登记具体版本、意见和处置，阻塞项解决后回审。 |
| S → A、B | S 独占 `src/contracts/contracts.schema.json`、`docs/api/v1/schema.json` 和对应生成物 `contracts.ts`、`api/contracts.ts`、`docs/api/v1/openapi.json`。先确定以下最小可选字段、读旧规则和样例，生成并验证合法新旧记录、拒绝越界与错误类型，交冻结接口清单。两份 schema 均严格拒绝未声明字段，先消除并行写冲突。 |
| A ∥ B | A 独占 `budget.ts`、`model.ts`、`transport.ts`、`provider-usage.ts`、`request-fingerprint.ts`、`diagnostics.ts`、`settings.ts`、`execution-runner.ts`、`summary.ts`、`memory-summary.ts`、`memory-extraction.ts`、`maintenance-repair.ts`、`alignment-judgment.ts`、`memory-alignment.ts` 中所需改动和 `test_case/offline/issue189/a/`。逐角色交策略、调用、身份、诊断与 A 的反例测试。 |
| B ∥ A | B 独占 `main-loop.ts`、`context*.ts`、`turn-context.ts`、`request-evidence.ts`、`input-projection.ts`、`main-tools.ts`、`memory-maintenance.ts`、`settings-memory.ts` 中所需改动和 `test_case/offline/issue189/b/`。交新旧布局、恢复、投影、分段与 B 的反例测试。 |
| I → C | I 收齐 A/B，独占跨包衔接、必要的合同补齐、旧测试更新、`test_case/online/issue125/` 的窄适配、必要的 `test_case/{offline,online}/issue189/` 集成检查及现行双语文档。按下文在模拟传输下核对五角色、真实 Pi 最终请求、诊断消费者和同域闭环，交干净候选 K 与冻结清单。 |
| C → D | C 独占真实派发、独立测试域和停机证据，交一条容量闭环与必要的角色补测。D 校验全部回执、复算、私有归档、索引状态、九项结论与本地送审材料，调度整体验收后由独立 reviewer 复核准确 HEAD。 |

A、B 同树分文件并行，各自单独使用私有目录、端口及独立 PG。保持 `requestEvidence()`、`requestBudget()`、`durableStream()` 现有调用兼容。A 从现有会话和 loop 读取 S 约定的布局标识并进入策略与逻辑键，B 在快照写入并校验该标识，按现有参数产出分段。双方各自仅写本包测试与回执，提交用显式路径并串行取得 Git 索引。接口新增、共享生成、整合回归和最终冻结归 I，避免交叉覆盖。I 以两包真实输出为依据，C 需要固定候选，实测期间不改树。

## A · 从角色配置到最终请求

### 策略与兼容

变量前缀为 `SECRETARY_<R>_`，R 取 MAIN、TASK、SUMMARY、EXTRACTION 或 ALIGNMENT。按下表各行独立解析。

| 后缀 | 语义与优先级 |
| --- | --- |
| `CONTEXT_WINDOW` | 部署窗口。先取本角色，摘要与提取回退 Main，对齐按摘要、Main 顺序回退，Task 独立。仍受模型限制。 |
| `INPUT_TOKENS` | 输入驻留上限。继承顺序同上。 |
| `OUTPUT_TOKENS` | 角色允许上限。继承顺序同上。提高 `SECRETARY_MAIN_OUTPUT_TOKENS` 会提高未覆盖的摘要、提取及间接继承的对齐上限，不会改变请求量。 |
| `REQUEST_OUTPUT_TOKENS` | 本角色首轮请求量。缺省用下表对应旧值，角色间不继承。 |
| `RETRY_REQUEST_OUTPUT_TOKENS` | 仅摘要和对齐各自的重试请求量。缺省用旧重试值。 |
| `REASONING` | 本角色开关和强度。按下文解析。 |

| 角色 | 新请求量缺省时的旧入口与产品初值 | 本轮 100,000 窗校准起值，按请求量 / 角色上限 / 推理列出 |
| --- | --- | --- |
| Main | `SECRETARY_MAX_OUTPUT_TOKENS`，4096 | 8192 / 8192 / low |
| Task | 同一通用变量，4096 | 4096 / 4096 / low |
| summary | `SECRETARY_COMPACTION_OUTPUT_TOKENS`、`SECRETARY_COMPACTION_RETRY_OUTPUT_TOKENS`，16384、32768 | 8192 → 16384 / 16384 / low |
| extraction | 旧发送与装箱均固定 4096，保留缺省行为 | 4096 / 4096 / low |
| alignment | 独立沿用旧 compaction 两档，16384、32768 | 4096 → 8192 / 8192 / off |

新角色变量逐档优先于表中旧值，其他角色的新请求变量不串用。新请求必须是正安全整数，重试请求不得小于首轮，未显式设重试仍按旧回退并校验。非法空值、过大整数、非法比例、窗口无余量及显式不支持的设置在外发前报错。旧摘要和对齐保留半窗限制、重试余量与原定触发条件。新调用先解析再按尝试冻结，内部 `maxTokens` 只承接该次已选预算或已有更窄业务限制。旧冻结优先于当前配置，冲突时按恢复规则处理。 对新请求，`budgetConfig(role)` 提供本角色解析后的首轮请求量。`requestBudget()` 未传 `maxTokens` 时默认使用该值，未传角色时为 Main。`assertRequestBudget()`、预估、压力决策和实际发送同源，Task 同理。

`SECRETARY_<R>_REASONING` 表达开关与档位，至少验证 `off` 和 `low`。缺省沿用 low，对齐在支持时 off，否则记录回落。区分请求档位、适配器可表达的档位、实际发出值及服务端证据。仅接收当前模型和适配路径能确切映射的显式值，不能把近似降档、SDK 默认或忽略的参数标作支持。非推理模型及 fixture 保持原能力。独立思考 token 硬限记 unsupported，拒绝把 `thinking.budget_tokens` 当有效上限。正文、工具参数和推理共用总生成量，正文空间仅用于规划。 当前路径在最后变换后核对 `thinkingLevelMap.low` 与实际 `reasoning_effort`（当前均为 low），拒绝 `thinking.budget_tokens`、`thinking_token_budget` 及 Pi 兼容别名 `thinking_budget`、`thinking_budget_tokens`。用注入反例证明拒发。

保留产品初值以免在没有新证据时挤占小窗。校准将 Main 现有专项上限用于实际请求，摘要以 #127 e2 为起点并给 #125 的截断重试留空间，其他角色沿用 #125 已观察配置。I 先固定这组数和预期，C 用少量非评分请求验证，逐项发布产品默认、实测值、与 #125 原条件的差异和交给 #125 的建议值。若协议或容量反例要求修改，记录原因、首错，退回对应包后重新冻结受影响路径。正式 #8 配置留给后续，不按题目、答案、分数调参。 核对摘要按重试量装箱、对齐按 `max(1, floor(maxTokens/240))` 限行。记录分片、行数和受限原因，避免把分段变化误归因于模型。

### 同一解析结果与持久身份

1. `App.open` 下 Main 经 `main-loop.ts`，Task 经 `execution-runner.ts`。摘要含 Settings 的计划、分片装箱与两次输出，提取的 `extractionFits`、重排及发送两处硬编码，对齐的选片、重试余量和 `judge`，全部使用同一角色解析。经 `durableStream`、`streamBudgets`、`roleModel` 到 Pi，用实际受管角色选策略，未受管路径也校验。摘要不能把已截小的 plan.outputs 回填为原始请求，概览区分两档配置与零输入试算。
2. 记录模型目录、部署、输入、请求量、角色上限、模型上限、各次收窄原因及最终量 G。有效窗 W 取模型与部署较小值，可用输入为 `min(W − G, 输入上限或 W) − 工具增长预留 − 安全余量`。计入工具声明、附件、World、缓存输入和最终序列化开销。保留 Pi 夹限与 Responses 最小值检查，不能隐式扩大请求。预检、工具续读、终发检查各自保留计量及拒绝原因。最终 hook 在上游变换后验模型、唯一输出字段、思考开关、强度、互斥参数和附件，拒绝缺少上限、额外冲突字段及非预期改写。
3. S 优先复用现有 `Context.request_budget` 和私有 CAS，最小可选扩展存版本化请求策略（角色、档次、请求与限制、能力映射、推理及收窄原因）和恢复所需绑定。策略摘要及新逻辑键涵盖实际 provider、端点、模型、适配参数及 `thinkingLevelMap`、角色、生成、推理和 Main 布局。保留 scope、loop、代次和去时间的消息或业务 `requestKey`。区分业务槽位和具体策略，策略变化不得绕过旧槽位。Settings 的 `runtimeHash` 纳入五角色和布局，覆盖原先缺失的 alignment。
4. Task 与 alignment 核对 `resumeCallID`，Main 通过 loop、保护区和 checkpoint，summary 与 extraction 通过原业务键、分段和尝试核对。先查找旧调用，再核对已存请求、模型、配置、代次以及可复现的旧键，旧键算法不追加新字段。可证实的旧请求保留原角色、上限、推理和投影。已保存响应只重放，已准备和可重试状态沿原幂等、退避和次数规则。新旧键歧义、身份漂移或证据缺失须可诊断地停在原调用，不另造键派发。未知外部结果先对账，不重发未决测试请求。不新增隐式升额或无限续写。

### 诊断与验证

沿 `provider-usage.ts` 对现有 SSE 副本做有界读取，结合 `model.payload`、响应、`request-fingerprint.ts` 和 `diagnostics.ts`。按调用关联 `/api/v1/diagnostics/overview`、`calls`、`calls/:id`、最终参数、停止原因、总生成、其中推理、缓存与非缓存输入、耗时、分段和引用。检查原始 `completion_tokens`、`completion_tokens_details.reasoning_tokens` 及 `opencode.tokens.reasoning` 的存在和一致性，保留明确零，缺失、迟到、畸形或冲突处记 unknown。不得用 SDK 补出的零或计费 input 代替缺测，推理不重复加总。用量观察不阻塞已保存响应，不回灌模型、预览或调用身份。Context 保持发前不可变，终发值以关联载荷为准，不外露凭据和原文。

A 用表驱动正反例覆盖五角色覆盖与继承、单改上限、预检边界两侧、工具与无工具、提取装箱与发送、摘要重试、对齐 off、共享流串角色、推理硬限和 adapter 篡改。回放 e1 的 4096 推理耗尽特征，另测空正文、损坏 JSON、截断、拒绝、成功、缺失与冲突用量。核对旧键、新策略变化、显式恢复和无显式 ID 的恢复、已保存不重发及失败诊断。

## B · 本轮边界、快照与前缀

1. **布局版本。** `MainPromptSnapshot` 在新 loop 领取时持久标识新布局（拟为可选 `memory_layout_version=2`）。标识独立于头部 v1/v2。新 Main 请求逻辑顺序为稳定指令和工具声明 → 已完成历史 → 唯一冻结 Working Memory → 既有宿主 turn context → 完整真实输入批次 → 同轮 assistant/tool 链。工具保留 Pi 协议位置。当前 `headerIndex.enabled` 只覆盖已有摘要或 Settings 的 v3 记忆。新布局首轮也从会话真实 Consciousness 渲染一个确定性快照，空内容不虚构事实、来源、维护覆盖或 Master 事件。旧记录无标识走原规则，含尚无头和首个非 system 前置头。旧 loop 重建缺失快照也不得默认升级。新一轮才切换。
2. **定位与裁剪。** 沿 `main-loop.ts` 的 loop、已领取 `input_ids`、`protected_from_index` 和已验证的 turn 快照确定分界，核对会话、真实批次、顺序、载体和附件。历史预投影无当前轮时以已完成历史末端为候选，最后发送时在真实分界重新归一。同步 `boundMainRecall` 预估顺序、`projectForRequest`、工具结果预算、`context-assembly.ts`、`buildCompaction` 所有候选和最终投影。原始 checkpoint 坐标不改写。通过受保护尾部或逐步索引映射跨越精确前缀裁剪、已完成载体剔除、旧头清理、附件及输入投影。保留跨界工具组整体，边界冲突或快照损坏时报错，不猜最后一个 user，不移动或拆分活动组。
3. **所有权。** 校验 `secretary_memory_header` 版本、会话、意识对象、revision 和内容 hash，以及 turn 标签、快照引用和 CAS。按真实输入 ID、来源、数量、时间、附件和已有历史证明去重旧宿主材料。排除仅凭前缀或同文删除，保留可疑的未标旧文本。特别核查 `context.ts` 的首个同文误认、`request-evidence.ts` 的文本集合和 #125 报告的前缀匹配。按已验证消息位置、顺序和转换后内容对应 wire，歧义标记未知。不得使宿主材料成为 Master、授权、摘要或提取的新证据。保持原有 Scope、recall、纠正、失败动作与反馈权限。
4. **冻结。** 复用 `memory_snapshot_ref`，注意 `canonicalHeader` 还会读取 `fieldContext`。在需要时保存渲染后消息的不可变 CAS 引用，与快照和实际 checkpoint 绑定，校验哈希。覆盖首次领取、首次 checkpoint、`message_end`、`prepare` 和维护后发前的崩溃间隙。普通续调、退避和重启沿用相同字节与位置。纯 revision、游标或无差异检查不改可见内容。沿原规则在真正提交的摘要或 Settings 生效点换用新快照，单纯退出只更新裁剪和输入映射。变更后的有效冻结必须先于对应派发持久化，恢复不重复工具。跨轮只保留当前宿主块，及时体现实际纠正与权限变化。
5. **验收。** 固定配置与历史，走 `App.open`、Host、Pi 和截获的最终 HTTP body，对照 CAS 与 #123 分段 hash。验证首轮、稳定追加、无变化、仅记忆语义更新、同文多输入、伪标记、附件、多个 tool call/result、两轮替换、重试、裁剪及换进程，含旧 v1/v2 头和旧键。按下表核对 `earliest_changed_block`，另列工具、配置或更早历史变化。4096 字节分块只报前缀下界。A/B 联测 transcript 和 wire 两层，只有同配置、完整可信前缀、同存活链路且已核实的用量可复用。布局、策略、正文、工具、裁剪、视觉或重启失效时保守重算，不从旧精确值减差。比较可用输入、占用、阈值前后、误拦和超窗，缓存率及时延只作观察。

| 比较条件 | 最早变化点与核对 |
| --- | --- |
| 同轮稳定追加 | 保留原消息前缀，从新增 assistant/tool 的首块起不同，工具等后置属性可顺移。 |
| 无变化 | 同历史同请求字节，结果为 null。核有可比前次请求，缺基线另报。 |
| 仅记忆更新 | 固定相同历史或同轮采用新摘要，首变在工作记忆，其前历史字节一致。 |
| 跨轮 | 即使记忆不变，旧快照移除后通常从上一轮边界开始不同，按实际首差判读。 |
| 退出 | 从最早移除或替换的块重新比较，合法退出可早于记忆块。 |
| 重启 | 同一冻结应复原相同消息，跨轮依上项判读。分段可比较不等于恢复了可信用量。 |

## I · 集成与兼容

- **I 的预算一致性测试。** 用通用 4096、Main 8192、Task 6144（仅此离线样例，角色上限足够）对照默认和显式路径。逐点核对 `main-loop.ts` 的召回、压力与附件、`context-projection.ts` 所有候选、`context-assembly.ts` 裁剪前后、`memory-maintenance.ts`、`input-projection.ts` 退出、`main-tools.ts` 续读、`settings.ts` 保留上下文、`diagnostics.ts` 概览，及 Task 经 `durableStream` 的预检与最终 Pi body。同配置、输入与工具下，`effective_output_tokens` 和 `usable_input_tokens` 必须与最终预算一致。100,000 窗、安全 5000、工具 4096、无其他夹限时 Main 为 8192/82712，Task 为 6144/84760。无显式 tools 时 `effectiveTools` 仍可从消息恢复声明。逐点记录实际预留，仅对确有差异的工具集按预留差额核算，不能豁免生成量漂移。
- 保持 [诊断合同](../api/v1/diagnostics-contract.md) 的 v4/capability 4、旧字段、只读权限与水位，用可选字段同步 `DiagnosticsBudget`、`DiagnosticsCall`、`DiagnosticsUsage` 和必要的证据版本。旧 v3/v4 历史按自身能力读，缺失保持 unknown。用同水位重复查询、分页、重启和损坏样例验证读无副作用。对照 `model.payload` 和实际请求摘要，不能只看 DTO。
- 用 [benchmark #7 版本](https://github.com/ExplodeCode6324/secretary-benchmark/tree/8e2acce86a8a8f69f33aa685336dab30d91c3a92/test_case/online/benchmark/measurement/v3) 和现役读取器核对旧配置、扩展样例及旧冻结。重点看 `contract.ts` 严格字段、`config.ts`、`secretary/worker.ts` 环境白名单、`secretary/budget.ts` 的概览深比较与分档上限、`lifecycle/requests.ts` 的用量及 `lifecycle/` 的版本校验。`8e2acce` 与 #13 `0680062` 的 worker 均不允许新增角色变量，预算核对还固定了 `request-local-tokenizer-v2`、普通请求量和共享两档。旧冻结按原版本验证，K 另验独立请求量及推理，不能用旧配置通过代替。若实际拒读或错误解释，另派 X 从 benchmark 最新 main 建独立分支，仅修受影响读取、合同和离线样例，核 #13 兼容，保留历史冻结含义，不改 #13。X 可在接口确定后与 Core 集成并行，交付前用 K 核对，无真实跑批。若无需修改，给出可读取的回执。
- 以 `test_case/online/issue125/{control,plan,wire,worker,run,probe,report,recovery,diagnostics}.ts` 为入口，保留 #125 历史资料与解析规则。增加显式 #189 受限配置，核对本分支和独立私有目录，放行范围只含本轮探针、`cold` 和必要定向样例。替换新配置的写死额度和推理断言，校验最终 body、冻结角色、唯一调用及预算。旧 `report.ts` 的 strictCandidate 只检查 exit 对象，且只查 `memory_read`。新增或独立核验下节的真正退出与两种回源路径，补无实际退出、同文、漏工具片段及已有答案等误报反例。 I 分别用确定性样例验证 `memory_search`、`memory_read` 原片进入下一请求。C 按自然发生路径判读，未发生的一侧仅列模拟。
- 同步 [配置与记忆](../memory-and-prompts.md)、[诊断](../api/v1/diagnostics-contract.md)、受影响的数据模型、运行说明、`docs/i18n/translations.json` 和生成的 `docs/en/**`。用 `npm run types:generate`、`npm run api:generate`、`npm run docs:generate` 检查生成结果及重复生成无漂移，执行 `npm run check`、`npm run docs:check`、改动文件 Prettier 和 `git diff --check`。
- 在非部署 Mac 固定 Node、npm、Pi、锁文件及隔离 PG 版本，只将本轮专用 Unix socket 的测试 DSN 传入所需用例。以 `node --import tsx --test --test-concurrency=1` 按文件去重运行新增测试及受影响集合。重点为 `test_case/offline/` 的 `issue2/{budget,projection,summary-settings}`、`issue81/{input,provider}`、`issue93/{summary-budget,recovery}`、`issue123/{capacity,diagnostics,request-stability,replay,upgrade}`、`issue125-projection/`、`issue125/{tools,churn,recovery}`、`issue145/{wp2-review,wp6-transport,wp6-response}`、`issue147/{summary-freeze,regression-exit,regression-pressure,regression-recovery}` 对应 `.test.ts` 及线上驱动的离线测试。加 Task 回放、Settings 升级和五角色模拟 SSE，核原配置与新配置。完整模拟一次原节拍 `cold` 与封存重算，另用受控中断测续接和拒绝重复。逐组保留命令、首次失败、跳过及复测。

**K 放行。** I 在洁净候选 K 上以独占测试 PG、私有临时域与 `SECRETARY_TEST_DATABASE_URL`，隔离真实密钥和部署设施，执行一次完整 `npm run verify`（类型、文档、全量离线 `npm test`，含 `issue124/main-delta.test.ts` 与 `runtime/memory.test.ts`）。通过方可冻结和开始 C 的任何付费派发，含探针。记录 K、环境、完整分母、跳过和首错。失败先分组修复、定向复测，重新指定候选后验证通过再放行，避免每次局部修复反复全量。托管 CI 单列。

## C · 一条真实容量闭环

**派发前。** 核验 K、Pi、干净树、隔离根、PG 归属与余量，冻结配置、材料摘要、步骤、独立预期、运行号、请求 ID、重试与停止规则。仅在私有环境核实 Hermes 所配服务、同一账户与工作区、额度、余额和使用来源。凭据只进被忽略的 `.local/test-credentials/`（目录 0700、文件 0600），校验所有者、物理路径、无链接，不打印或归档密钥。额度无法读取的栏目标明原因，实际服务、账户或可用资金无法确认则停在派发前。部署入口 `modelConfig` 依旧拒绝 OpenCode。沿 [#125 注入](../../test_case/online/issue125/plan.ts) 的 `App.open`、Main/Task 两个 `roleModel` 和 `openai-completions`。历史为 `opencode-go/deepseek-v4.1-flash`，Pi 目录显示 1,000,000 / 384,000、旧路径及 `off:null`。重新核实 [Go 路径](https://opencode.ai/docs/console/harnesses#base-urls) `https://opencode.ai/inference/go/openai/v1/chat/completions`、服务目录与实际返回 ID。仅在验证过的测试配置使用路径和 `off:"none"` 映射。若身份或协议不符，先查明，禁止切换服务或回退旧路径。

**执行。** 采用 [#125 命令与恢复流程](evidence/issue125-integration/c.md) 的新编号和本轮目录。`run.ts simulate <label> cold` 后只读 `report.ts <root> <sealed-digest>`。真实路径依次为 `freeze probe`、`probe`、`record-probe`、`freeze cold`、`live`、停机复算，实际参数按原 CLI 位置传入。探针也可能扣费，不充值或改账户设置。分别核对探针前后及工作负载前后的额度和计费。H 只绑定 benchmark 读取器版本。核对 session、工具声明与结果 ID、推理回放、low 的 `thinking.type=enabled` 和 `reasoning_effort=low`、off 的 disabled 且无 effort、`max_tokens`、唯一 finish、完整流和可得 usage。探针独立计数，真实请求需覆盖普通回复、工具续调、结构化维护。优先从同链取证，缺角色时仅补最小独立非评分请求，例如无外部副作用的 Task。各角色区分真实、模拟和未测。依 [DeepSeek 思考控制](https://api-docs.deepseek.com/guides/thinking_mode/)识别字段，能力结论以本次服务证据为准。

**容量与回源。** 原样使用 [cold](../../test_case/online/issue125/plan.ts) 四册共 880 条、部分核销、用纸纠正、普通等待点、短问、换进程及首次旧签提问。五角色窗 100,000，安全 5%，有工具时预留 4096，World 按原规则。目标/正常/强制 0.30/0.60/0.80，profile on、recall shadow，普通 8 轮或 60 秒、最短 120 秒，对齐独立 120 秒。真实墙钟与退避，`ordinary` 只等合法机会。不用 quick、强制清空、缩短保护、按题注入维护或改答案。

- 逐请求关联实际占用与压力决策、裁剪前后及 `target_reached` 或保留原因，核对已处理的原始 Input、源区间、摘要提交、提取成功合并、普通 `MaintenanceCycle.COMPLETE`、证明及退出资格、索引追平、输入窗口和本轮/工具保护解除。未覆盖、提取未完、索引落后、保护跨界和强制压力的负例可在 I 验证。
- 至少一处受影响的合格旧原文须先在 Main 请求中出现，随后在同链真实请求中退出。核对 `rawExit=true`、前后调用 ID、驻留 ID、完整内容与分片。检查从退出到换进程后首问的全部载荷，独立排查头部、World、历史、回显、工具和释义残留。合法常驻只能记保留。核对旧 PID 退出、新 PID/epoch、同域 session、游标和检索追平。以 `memory_search` 返回的 Log 原片或 `memory_read` 核事件、原件 hash、Unicode 范围、正文及 tool ID，证实进入下一实际请求。逐目标另记答案采用、B4 纠正和等待义务。保留原始 Log，重启不重复副作用。无自然压力、合格退出或真实回源证据均不得判闭环通过。若观察到第二边界，一并交接，不要求 #189 代做 #125 两边界验收。
- 保留每次派发前的独占槽位、冻结摘要、原始流与首错。禁止 SDK 自动重试、重定向和替代路由。按既有业务规则处理 length、空正文和 JSON 失败。身份漂移、未决发送、拒绝或无进展先停发核对，原编号不得重用。续跑只接受已证进程退出、无不明派发或效果、完整封存、最后安全边界、journal 与 PG 恢复摘要一致的唯一后继。修复后新编号重新冻结，不拼接不同版本。

## 交付与恢复

本轮记录放 `docs/fix/evidence/issue189-budget-memory/` 并双向回链。P 仅交计划、索引与复核记录。R1 要求修改，修订待回审，尚无实施、功能与实测或 CI 结论。D 对照 issue 九项依次列五角色配置、最终参数与物理边界、校准与真实输出、唯一布局、身份和恢复、前缀与用量、容量退出与回源、消费者兼容、文档与交接。逐项给出证据、失败、未测和风险。记录 K 完整 SHA、源码树、依赖、诊断/布局版本、各角色配置与实发值、受影响入口、分段、用量、延迟和同一轨迹。证据提交与 K 分列并核无行为漂移。#125 以 K 为唯一实测候选，先核可复用项，再补两种来源边界、工具预算与恢复、共同窗口及其余联调。后续行为或配置变化重冻对应证据。不能推断部署可用、普遍记忆性能或得分提升。

不迁移历史数据。沿用 `SETTINGS_UPGRADE_REQUIRES_IDLE_MAIN`、`SETTINGS_RECOVERY_REQUIRES_ORIGINAL_RUNTIME`。未完成的旧 Main 或 Settings 在已备份隔离域按原代码和原配置完成或对账，应用级验证旧域活动 Main 或已领取输入拒绝升级、空闲旧域仅排一次重算并从旧 v1/v2 或重建头进入新轮、K 上崩溃在 K 恢复。无布局标识的旧 Main 重放仅做单元验证，不能宣称 K 经 `App.open` 接续旧活动轮。非 Main 旧键按角色在可达的任务/传输路径测 `resumeCallID` 和 `requestKey`，记录实际入口与阻断。回退使用旧代码、配置和升级前完整数据域，禁止旧读者直接回放新记录。停止本轮自有设施并核身份，按工作流对私有 journal、CAS、PG 逻辑备份、首错与清单本地打包 tar.gz，核实私有 NAS 挂载后复制、回读校验并在新目录恢复核对。保留未决、未知归属、活动设施及另管凭据。共享文档只放脱敏回执。实施追加变更回审，按 [复核流程](../../workflows/review.md) 登记准确 HEAD、CI 和 Master 终审。合并、关闭、部署分别记录。

## D · 本地送审与交接

2026-12-14 HKT · [计划 R2 已通过](evidence/issue189-budget-memory/plan-review.md)。上文保留原计划。[本地 PR 与九项验收](evidence/issue189-budget-memory/local-pr.md)以 K2 `ec24400a` 交接 #125。K2 本地 verify 2089/2089，0 次实发。仅 [K1 实测](evidence/issue189-budget-memory/live.md)证实单行退出和重启取回，严格整册 0/4。[实施复审](evidence/issue189-budget-memory/implementation-review.md)对 K2 和 X 均给出 `PASS_PENDING_CI`。待文档回审、推送授权、CI 与终审。[归档记录](evidence/issue189-budget-memory/archive.md)
