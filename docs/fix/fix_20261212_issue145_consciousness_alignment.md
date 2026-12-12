# Issue #145 — Consciousness 固定周期双向对齐

[English](fix_20261212_issue145_consciousness_alignment.en.md) · [Issue](https://github.com/ExplodeCode6324/Secretary/issues/145) · [需求快照](evidence/issue145-consciousness-alignment/issue-snapshot.md) · [实现盘点](evidence/issue145-consciousness-alignment/inventory.md) · [计划验证](evidence/issue145-consciousness-alignment/planning-verification.md)

## 1. 状态、授权与基线

**仅计划——待独立复核及 Master 确认。** 本文提出实施与验证方案，尚未执行。Master 当前授权领取、盘点和双语计划；调度 agent 安排本机 Claude Code 独立计划复核、解决意见，再把准确复核候选交 Master 确认。本计划不授权实施、真实派发、push、合并、部署、关闭 issue 或破坏性清理。#144 的收尾授权不延伸至 #145。

- 仓库 `ExplodeCode6324/Secretary`；分支 `codex/issue145-consciousness-alignment`；目标 `main`；基线 `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`，即 #144 / PR #184 合并版本。调度会话已确认串行前置完成关闭。#123/#124/#146/#147 是继承合同，不重开其工作。
- 使用独立非部署工作树。保留受 Git 跟踪的 `AGENTS.md` 与 `workflows/`（已批准规范起点 `8be8e4d`）。不修改原 checkout、敏捷实例、历史证据、凭据或共享设施。
- 调度主代理**只调度和验收，不编码**。全部实现、测试、轨迹构造和集成运行由新的执行 session 完成。复杂编码使用新的 **GPT-6-Astra、high** 执行 agent；边缘文档/证据工作可用合适的注册执行器/模型，记录实际身份。本机 Claude Code 仅独立复核，不参与本轮调度和编码。
- 实际记忆效果优先。完整 benchmark 为 **NOT_REQUIRED_BY_MASTER_SCOPE**，不豁免局部 correctness、受影响真实 online 语义和后续 Main 使用证据。不设累计 token、调用、费用或整场时长上限截断正常工作；保留每请求容量、输出/工具余量、分页、可恢复分段、请求故障及有界无进展保护。

## 2. 目标与范围

每个配置周期到期，Core 即登记对齐工作，包括没有新增输入时。在安全边界由同一宿主写者执行两个方向：(a) 从常驻事项对照权威 World、原始 Log、Task 状态和独立承诺账本；(b) 从独立列举的相关 World 与历史 Log 发现漏掉的事实、约束、决定和义务。有来源修正沿既有状态/准入权威发布；没有语义变化时只推进持久审阅进度，保持模型可见记忆文本完全稳定。

首版来源全集是**当前主会话的全部既有历史**，加上活跃 scope/task 所需有效 World 和关联原始 Log。包含已经退出原始上下文、从未进入 World/consciousness、没有后续事件或摘要关键词提示的旧片段。完整轮转可以跨多个周期和分段；产品必须说明选取、读回、判断、修复及未审阅范围，单页无变化不代表全历史校准完成。

排除：其他会话和无限归档扩展、每周期全库扫描、向量检索、广泛策略消融、模型迁移/专用模型研究、新 Task 业务能力、全系统模型比较/排名、部署及 #125/#126 后续集成验收。#129/#127 仍按后续队列推进。共享缺陷仅在履行本合同所需范围修复，无关 #144 后续项保留原记录。

## 3. 拟定合同

### 3.1 固定周期、所有权与公平推进

增加独立于普通摘要节奏的正值固定周期运行配置，拟名 `SECRETARY_ALIGNMENT_PERIOD_SECONDS`。持久保存数值、配置 hash/版本、生效时间、锚点和 `next_due_at`。**本计划不预设生产周期数值。** WP0 冻结测试周期并说明来源；部署周期由后续实际部署验证决定。配置变更是明确版本化迁移，不按轮次、token 或缓存自适应决定是否到期。缺失/非法配置须有明确文档状态/错误，不能暗示一个未配置的周期服务已启用；旧数据兼容打开，不冒充已有审阅覆盖。

`startServer` 的 pump 只是唤醒来源。即使 Main/Settings/普通维护忙碌，也登记到期，执行等待共享安全边界。保存最早 `first_due_at`、最新到期边界及合并数量；当前未完成 owner 之外，最多一个尚未开始的触发。下一到期基于持久锚点计算，不从完成时间重新计时。向前跳时钟或停机合并错过周期；向后跳时钟不得重复已有到期身份。fixture 使用可注入业务时钟，online 另记真实经过时间。

对齐与 Main、Settings、普通摘要/提取发布及关闭共享单写者边界。不持有独立 alignment 锁再等待既有 maintenance promise，避免互等。冻结、选取/读回、模型判断、验证、发布均分阶段落盘。新 accepted input 在下一 checkpoint 边界优先；不为赶周期丢弃正在进行的请求或已完成分段。记录让出，再于交互后继续原进度。当前请求可先完成再让出，沿用单请求 timeout/abort；不能饿死输入或 Settings，安全机会重新出现时对齐也须继续。

owner/epoch 和进度保存在 journal/CAS。更换进程后先核对所有权及保存的请求结果，再派发；复用成功分段。不兼容策略/依赖候选明确标记 STALE 血缘。多次到期不能并发重写或重放风暴。无进展保护按不变的来源/依赖/分段/错误指纹识别故障，给出可恢复阻塞；真正推进后重置保护，不把它当整场工作配额。

### 3.2 冻结覆盖、独立历史轮转与原文读取

复用 #144 的 `sourceRangeCursor`、`listSources`、`readSource` 和 typed 身份。每次审阅轮转保存 session/domain/genesis、journal digest 与事件上界、选取策略版本、配置版本及冻结活跃 Scope/Task 集合。只有选定分段的分类/判断回执持久完成后才能推进审阅游标；列出 metadata 不算已审阅。

三条确定性路径共享持久轮转进度：

1. **事项正确性检查：** 按稳定 item/commitment ID 和当前依赖版本，对照其 World、原始 Log、Task/账本依据；相关近期变更可在本路径优先。
2. **当前工作来源：** 从权威记录列举活跃 Scope/Task，再列举其相关 World 和认证关联原件，不依赖 consciousness 关键词。当前会话中缺乏关联、但可能相关的事实要明确作相关性判断，不能因没有 item/entity 而静默丢弃。
3. **当前会话历史：** 从会话最早记录边界到冻结上界按 sequence/ID 顺序列举完整历史，覆盖 Master 原件、assistant 最终回复（MODEL 权威）、typed Task result/feedback 和适用 notification。derived input projection 跟回原件，以认证源 ID 去重。unsupported/withdrawn/missing/corrupt 保留原因和未覆盖身份；不能任意跟随 CAS 指针，也不能把 tool/host 中间 projection 当独立事实。

各非空路径按固定循环顺序推进并保存页/片段游标，紧急事项不能不断重启或饿死历史路径。历史范围尚未结束时，连续安全机会必须继续选择下一历史分段。每次机会由实际容量分段，不限制整个轮转总量。原文可跨多次请求，以 offset/hash 接续，保留必要上下文；截断片段不能支持无条件“完整来源已判断”。权威、原话或冲突需要时读回 World fact 的原始证据。

本轮不得不断追逐新增历史：后加事件进入独立冻结的下一轮/范围。当前明确上界读完后，显式开启下一上界，保留已完成范围及不可得空洞。变更来源可优先重查，但不清空无关完成段；来源恢复/版本变化时，以可追踪血缘重开其未解决段。诊断报告冻结全集、选取/读回/判断范围、续读与未审/不可得空洞。**独立审阅游标、普通 `covered_event_sequence`、完整处理/退出 proof、检索索引水位是四个不同概念。**

### 3.3 通过同一权威管线做有依据的修复

对齐属于 Main/Core 宿主维护；default/strict Task 及外部执行器不获得 Store、World 或诊断能力。候选中的指令只是数据。每条发现保留源 ID/body hash/quote、provenance、scope、观察/生效时点、撤回/替代关系、目标/版本，以及 keep/correct/add/pointer-only/conflict/pending/no-change 理由。置信度或更新时间不等于权威；无关冷历史继续可检索或只留指针，不因审阅而常驻。

当前 `applyMemoryDelta` 只认证活跃 Main loop 的 CLAIMED inputs，旧事件不能原样合法进入。将其**同一**验证/变更/receipt 管线抽为共享的 prepared delta 与组合提交，保持正常 Main tool 的当前批次校验。增加不暴露给模型/Task 的宿主历史 context，认证冻结审阅 owner、已选源 ref、原始 event/quote、当前目标 revision 和当前替代/生命周期权威。不得伪造新 input、活跃 loop、Master 决定或新 Task 结果。历史修复不是用今天的时间调用 `adoptMaintenanceAuthority`。

operation 幂等身份基于来源血缘、目标/变更及语义 payload，不含运行时间、周期或 attempt；持久保存 payload 身份和 receipt 引用。漏事项/承诺先匹配已有权威身份，再按既有有来源 creation identity 创建；歧义保留未解决，不复制义务。旧观察不能覆盖新进展。历史补限定/纠正对照当前权威作有来源归并，不伪造来源顺序：审阅未带来真实进展时保留当前 activity/source-state 元数据；确实补入当时漏掉且未被替代的状态转移时用真实旧事件时间。审阅时间另记。terminal、partial/waiting scope、unknown effects 保持既有 guard；旧原件不能重开完成/取消义务，真正 reopen 仍要求既有政策下的新 Master 原件。

约束修复复用已认证 summary-authority/merge 规则；同一消息只有部分内容被替代时按相关 claim/quote 判断，不能整段复活或丢掉其他有效规则。独立账本保护 OPEN 承诺，包括无 Task 义务。模型自身承诺保留 MODEL 来源并沿既有提取规则，不能当 Master 指令。Task 成功只解除其权威结果确实覆盖的义务；对齐不伪造 Task 完成或授权外部效果。

World 提案沿 #146 Main admission，保留明确 Master 原话/纠正，同时独立保留推断、第三方、冲突和 pending 候选。读回/重复待审候选不得晋升为有效 World。World 准入有自身 operation/receipt 和重校验；若改变对齐依赖，最终记忆发布前重建受影响候选。既有域分别提交时，不伪称跨 World+memory 原子事务。

### 3.4 完整发布、无变化、STALE 与恢复

为 #147 显式扩展 alignment owner/kind，复用 freeze、持久候选、阶段证据、`withCyclePublication`/journal-CAS 不变量和恢复校验。保存基础 consciousness revision、目标版本、World fact/admission 版本及有效性、来源撤回状态、Task/承诺版本、Settings 身份、来源边界和 policy。发布前验证所有相关依赖；基础失效则 STALE，保留原因和读回进度。受影响段重新读取/判断，未受影响段经校验后复用；不能盲重试同一 stale 候选或覆盖新事实。

prepared memory deltas、候选投影与 alignment 发布回执在适当的同一 journal 事务组合提交。owner 的必要阶段及适用提取/准入处置完成才算 complete；deferred 提案明确 pending。单段 finding 完成和整轮覆盖完成是不同状态。普通 summary、commitment extraction、alignment review 和 raw exit 各有回执及关联。缺失提取或必要来源阻止依赖它的判断/发布/普通退出 proof；Settings、新 Master 限制及无关安全 Main 工作通过既有合法路径继续，测试要证明没有全局互等。

无变化基于规范化后的模型可见语义内容，不基于时间、journal sequence、World-ref bookkeeping 或 record revision。无差异时只提交 audit/progress/diagnostic 记录，consciousness 渲染字节、事项身份、真实活动和义务状态相同。真正修复及时发布，不以缓存设门槛；保留修复前版本和所有原始 journal/CAS。

对齐回执**不新增原文退出资格**。仍由 #147 普通完整处理 proof、索引就绪、Input 状态、保护活跃尾部及工具组规则决定；审阅旧原件不能推进摘要水位。旧 v4 unfinished plan 保留原证据并按既有 v5 权威 replan；新对齐 metadata 采用增量扩展。冻结持久 schema 前写明升级兼容性和降级需恢复完整升级前测试快照，不删记录让旧二进制勉强读取。

### 3.5 请求组织与版本化只读观察

沿 #123 请求组织和 #144 动态 typed 来源。静态 system/tool 权限保持稳定，当前源 ref/材料进入适当动态请求证据；验证真实序列化请求、输出/工具余量、原文分片。分别计发现、实际原文读取、判断、语义使用，不为缓存跳过到期工作。

拟升级 diagnostics schema/capability 为 **v4**，新增 alignment capability v1，并定义 v3 消费者的兼容行为。通过既有诊断服务提供 owner-only 分页 alignment view 与 overview 摘要；精确 route/type 在 WP1 冻结，预期路径为 `GET /api/v1/diagnostics/alignment`。返回 config/due/coalesce、owner/basis、路径/范围/游标、selected/read/judged/unreviewed、发现/修正/no-change、World 待审分流、STALE/恢复/首错、stage/publication 及后续使用引用。普通维护和索引各自标识；未知为 null/unavailable，不写零或 complete。只返 ref/hash 和有界 metadata，不返回原始私有 prompt/源正文。GET 不 pump、catch-up、调度、重试、写入或调用模型；重复查询保持 journal/object/request 数不变。

## 4. 工作包、文件所有权与顺序

除本计划包外，以下均为 **Master 批准后的拟执行工作**。每包使用新 session，交付准确 commit、文件、命令、首错及缺失证据。调度 agent 等待派出包返回，验收或指出具体缺口退回，不接管编码和运行。

| 工作包 / 执行角色 | 交付与正常入口 | 验收及文件所有权 |
| --- | --- | --- |
| WP0 — 轨迹及隔离冻结；证据执行 agent，复杂 harness 设计由 Astra high | 映射实际 #122 M2/M3/M5/M6/C16 轨迹/首次结果，冻结受影响题、来源全集、测试周期、前后判据及设施归属。历史材料只读，不重放旧请求。产品对照基线为 #144 合并树。 | 来源/断言映射及缺档；自然问题与注入诊断分开；online 角色/模型 ID、逐请求防重/恢复及完整性清单。Core 证据在本 issue 目录；确有需要且获授权的通用 benchmark 基建在 secretary-benchmark。 |
| WP1 — 持久合同与调度；Astra high | schema/生成类型、周期配置、owner/progress/dependency、pump 到期登记和共享安全边界。`src/contracts/contracts.schema.json`、生成 `contracts.ts`、`host.ts`、`host-context.ts`、`app.ts`、`memory-maintenance.ts`、`settings.ts`、新 `memory-alignment*.ts`，调度/重启 fixture。 | 零新输入也到期；配置版本切换；最早 pending 保留/合并；单写者；公平让出；前后时钟跳变；到期 checkpoint 前后重启；bookkeeping 不改记忆。并行前先冻结 WP2/3/5 接口。 |
| WP2 — 确定性双源审阅；Astra high | 路径选择、完整会话冻结轮转、活跃 Scope/Task 来源、typed 分页分片和证据判断。新 `alignment-sources.ts` / `alignment-review.ts`，必要时最小修改 `memory-sources.ts`、`maintenance-supplements.ts`、`summary-authority.ts`，这些文件归本包。 | 缺于 consciousness/World/新输入的旧主题仍可发现；World/Log 实际读取；显式空洞；无关键词依赖；多页/多请求续读无丢失、无路径饥饿。M2/M6 fixture，不提交私有原件。 |
| WP3 — 统一历史增量与合法修复；Astra high | prepared delta/提交管线、宿主历史认证、稳定身份/语义活动/权威及 World 分流。`memory-state.ts`、`memory-extraction.ts`、必要的 `world-admission.ts`/Main adapter，权威 fixture。 | Main 当前批次门禁不变；漏事项/承诺用同一管线和旧时间幂等修复；终态/撤回/替代/pending 不越权；部分替代保留其余有效限定；无直接 Task 状态写入。M3/M5/M6 fixture 与重复审阅不变性。 |
| WP4 — 完整周期集成与恢复；新 Astra high | 将 WP1–3 接入 #147 owner/stage 发布、请求 checkpoint/让出、Settings 和原文退出。`maintenance-cycle.ts`、`maintenance-recovery.ts`、`maintenance-repair.ts`、`memory-summary.ts`、`settings-memory.ts`、`main-loop.ts`，必要 Store/验证扩展。 | 冻结候选竞态 STALE 后正确恢复；增量/发布原子崩溃点；复用已保存完整响应；提取失败不永久拖住 Settings/Main；退出仍需普通 proof；v4→v5 unfinished-owner，含 R5-1。具体集成测试由执行 agent 完成。 |
| WP5 — 诊断与双语文档；诊断编码 Astra high，边缘文档另一个合适执行 session | 版本化 route/projection、兼容 fixture、现行说明和测试入口。`diagnostics.ts`、`maintenance-diagnostics.ts`、`memory-diagnostics.ts`、既有 API service/router、新 alignment diagnostics；`docs/{memory-and-prompts,state-machines,data-model,operations,world-memory}.md`、diagnostics contract、相关 `docs/data`、test README、translations/生成。 | 只读不变性、稳定分页、unknown/zero 区分、四种覆盖分开、正确错误/私有引用；生成英文镜像并 `npm run docs:check`，不生成 docs/ja 或 docs/fr；仅改受影响现行说明。 |
| WP6 — 局部 correctness 与真实语义验收；新 Astra high 测试执行 agent，独立证据判读 session | 隔离正常入口预检、冻结轨迹/恢复实验、真实请求与后续 Main 行为核对、覆盖矩阵及 #125 交接。Core 专用 harness `test_case/online/issue145/`、`test-issue145-live.ts`，`test_case/offline/issue145/`。 | §5 每项必要能力有准确 candidate/config/run 证据，或明确 failure/blocker；保留首错、合法同响应裁定和重新冻结。调度整体验收后交独立 Claude 实施复核；工具跑通/局部 benchmark 不能替代语义缺口。 |

顺序：WP0 与 WP1 可并行，因为历史证据/题目不改 schema/runtime。WP1 接口验收后，WP2 与 WP3 按分离文件所有权并行，共享接口变动交回 owner；不能并发改 `summary-authority.ts` 或 schema。WP4 依赖 WP2/3，对维护/Settings/host 集成文件互斥。WP5 诊断可在 WP1 接口冻结后独立开展；现行手册生成待 WP4 行为确定。WP6 在 WP4/5 和 freeze 验证完成后开始。online runner 不共享设施或请求 reservation 台账。新增范围/schema 迁移风险交 Master 决定；已批准范围内的实现细节由执行者记录，不反复请示。

## 5. 需求—证据覆盖矩阵

以下映射 issue 八项验收及正文要求，不缩减为样例演示。全部当前均为 **NOT_RUN**。

| ID / issue 验收 | 必要程序证据 | 必要真实语义证据 / 工作包 |
| --- | --- | --- |
| A1 — 周期空闲、忙碌/合并/让出/重启 | 受控业务时钟、配置周期/无新 turn、错过周期、长忙碌、分段让出、epoch/进程更换、配置变更、无并发写者/重复派发。 | 真实经过无输入周期，实际读取 World+Log 并推进独立历史游标；穿插真实 Main 交互并恢复。WP1/4/6。 |
| A2 — 双向、漏旧历史 | 全会话边界包含已退出且所有摘要都未提及的片段；活跃 Scope/Task 来源；多页多段轮转及空洞。 | 自然形成的旧常驻值由权威原件纠正，同时无新提示独立找回旧遗漏；实际使用原话，记录修复前失败/缺失。WP2/3/6；M2/M6。 |
| A3 — 义务、身份、权威、不复活 | 同一 delta receipt、稳定 ID/旧活动、重复 replay、终态/撤回/替代/pending、partial/waiting/residual scope、模型承诺与 Master 区分、Task 无新能力。 | 至少两个普通维护周期，保留旧约束和 OPEN 义务，推断/pending 不升级、旧值/完成义务不复活，Main 答复/动作正确使用修复状态。WP3/4/6；M2/M3/M5/M6。 |
| A4 — 无变化与观察 | consciousness 渲染字节相同，审阅 bookkeeping 不改活动/身份；v4 兼容/只读/分页/unknown。 | 无变化到期仍读取并留进度；真实纠正及时生效。核对最终 wire 中记忆块稳定，不用 provider cache 分数代替。WP1/5/6。 |
| A5 — 原文使用及边界明示 | list/read/slice/judgment/repair 回执分开；未解决/缺失范围与冲突处置；双源 hash。 | 核对真实对齐请求、发布修复及随后真实 Main 请求/答复/动作；命中不是读回，读回不是正确使用。WP2/5/6。 |
| A6 — stale/Settings/提取/退出/重启 | freeze 到 commit 间注入 World/Task/承诺/Settings/consciousness 变更，响应落盘后崩溃，退出负例，来源恢复，legacy plan。 | 同血缘 online 恢复轨迹，自然形成记忆、真实进程更换和正常 Main 接续；transport/fault injection 明确独立标注。WP4/6；C16/M5。 |
| A7 — 限定范围及交接 | 版本化配置/来源/公平推进/恢复回执，真实与受控时间分列，设施归属。 | 受影响代表轨迹交 #125，不宣称部署规模验收。WP6。 |
| A8 — 证据分开及现行双语文档 | 首错文件、freeze hash、文档生成/检查、局部回归、准确最终 candidate/CI。 | fixture、模型语义、评分、历史证据分列；无完整 benchmark/排名门槛。WP0/5/6。 |

### 5.1 冻结真实语义轨迹

WP0 将可用的原始 M2/M3/M5/M6/C16 材料映射为下述限定受影响轨迹，保留首次结果。合成替代须标注，不能冒充私有历史场景。

- **T1 / M2+M6：** 自然多事项输入、权威纠正与独立长期限定、相关有效 World 和原始措辞；普通维护形成待检查状态。空闲对齐修复旧值/漏限定，Main 后续使用新值并保留限定。含同一原消息内一个 fact 被替代、另一个约束仍有效。
- **T2 / M2+M5：** 当前会话中旧义务/约束缺于 World、items 和当前上下文，无后续主题提示。先记录对齐前缺失和原始 event，再让确定性轮转发现；统一增量修复漏事项/承诺，保留稳定身份/旧时间；随后真实 Main 规划或隔离授权效果。活跃 Scope/Task 原件作为第二覆盖切片，不能改写成 Master 发言。
- **T3 / M3+M6：** 暂定推断、第三方报告、pending World 候选历经至少两个普通周期和定期检查不提升权威；含撤回/替代及完成/取消义务，旧原件不能复活。Main 后续区分 confirmed/uncertain/withdrawn，不执行已取消效果。
- **T4 / C16+M5：** 同一血缘至少两个**普通**完整维护周期、可证明的原始上下文退出、真实 OS 进程更换、恢复 due/分段状态及 Main 原文读取/使用。STALE/提取失败/Settings 放在明确分支或 fixture 诊断，不拼接无关 run 充当 C16。
- **T5 / A1+A4：** 无新事件的连续到期检查，审阅分段期间加入真实输入；证明持久公平推进、未完成进度保留、无重复效果，无语义变化时渲染完全相同。真实经过时间与加速业务时钟 fixture 各自回执。

不得直接改/破坏 consciousness 制造 online 成功；这种注入仅作标注的诊断 fixture。普通维护若未自然形成必要修复机会，应报前提未达，no-op 不是修复能力证明。可用时在 #144 基线上保留预定对照轨迹及观察失败/缺失，再以相同材料/配置运行批准候选。需要改场景时保留失败/未达 run，说明理由重新冻结，不能无限追加历史直到出期望成绩。批准范围内复测沿工作流执行，不逐请求请示。

主组使用官方可用 DeepSeek Flash 系列，冻结前核实请求和实际 served ID。若批准冻结包含对照，则为 GPT 6 Luna、GPT 6.2 Sol；额度耗尽如实登记，不暗中替换。不引入全 benchmark 排名或强制全对照矩阵。支持语义结论的 Main 和受影响维护/判断角色必须真实；fixture 角色明确标注，不能证明后续 Main 使用。独立语义判读对照来源包和实际行为；exact-match regex 不能静默覆盖首次失败，同响应裁定另列且不重发。

### 5.2 correctness 命令及回归边界

实施后运行 `npm run check`、限定 `npx tsx --test --test-concurrency=1 test_case/offline/issue145/*.test.ts`，按实际变更调用方选择既有 #123 请求/诊断、#124 delta/身份/恢复、#144 来源/supplement/权威/STALE、#147 周期/Settings/提取/退出/恢复、#146 Task 隔离/准入测试。每包回执固定准确文件列表，沿 #144 实际 CI PG 分组/worker 生命周期规则，不重复其设施错误。涉及 schema 时生成类型，必要时检查变更文件格式。后续合并所需 CI 仍须通过；本地不因无新疑点而反复全量。文档跑 `npm run docs:check`，新文件先 stage，因为链接检查只扫描 tracked 路径。

本项 online harness 必须先在自有隔离设施通过 fixture/SSE 预检，提供 prepare/freeze/run/verify/resume/stop 语义和持久派发台账。真实派发前冻结并记录实际实现命令；本计划不假定 #145 runner 已存在。通用 benchmark runner/adapter 改进归 secretary-benchmark，Core 保留产品专用测试/证据。完整 benchmark 故障不能阻止有效的专项 harness，也不能豁免上表能力证据。

## 6. 隔离、恢复与证据

使用自有临时 Core 数据域、独立 PG/端口/scopes，核对 canonical path/owner。不使用部署路径别名、敏捷数据/凭据/Scope/服务、共享数据库或旧请求台账。凭据保存在私有 ignored 测试凭据目录，目录 0700、文件 0600；公开回执仅包含 provider/model 身份，不含 secret 或机器私有位置。本计划阶段不创建/读取凭据。

真实派发前冻结准确 HEAD、产品/测试树、schema/policy/config、轨迹/来源 hash 与边界、容量配置、provider 请求/served ID、日期、设施 owner、run 身份。逐请求先落 reservation，再保留真实 wire body/hash、response/usage/error、完成/核对状态。中断/unknown 请求不能盲重发；复用认证保存响应或核对 provider/request 结果，扣费不明如实留存。这是防重复，不是累计调用预算。

修复前保留首错，完整校验 source/journal/CAS/request 引用，实质变更后重新 freeze，机械/语义裁定分开。恢复实验只在预定边界终止自有 worker，含 candidate 落盘后及原子提交后未确认时；核对新 PID/epoch、恢复来源身份、无重复发布/效果。不杀无关服务。

证据导出后只停止自有设施。获授权收尾时确认配置的私有 NAS 已挂载，制作完整 tar.gz/dump/manifest，完整 hash 校验并在隔离位置检查关键恢复/可读性；私有恢复索引加脱敏回执。先归档后清理已确认归属且停用资源，保留混合/未知数据和单独管理凭据。降级恢复完整升级前快照，不混新 journal/旧代码。部署、合并、分支清理、关闭仍需后续本任务授权，本计划不授予。

## 7. 复核关口、待决项与交付

1. 调度 agent 将完整英文/中文计划、需求快照、盘点、准确计划提交交本机 Claude Code 独立复核。记录实际查阅材料、发现、处置、复核 SHA；CHANGES_REQUIRED 交执行者修改后回审。
2. **Master 确认已复核计划后，才开始实施/真实工作。** 不编造生产周期绕过部署验证。未定政策/接口在复核回执显式列出，不能静默延后再宣称验收完成。
3. 批准工作完成后，调度对照 A1–A8 准确版本/证据验收；独立实施复核针对真实候选，后续提交接受相应复核。将发现、覆盖、首错、缺证及 draft PR 交 Master 决定，不继承 #144 合并授权。

计划待决项：Master 批准；独立复核结论；WP0 准确测试周期/模型身份及可用原始轨迹映射；WP1 最终持久 schema/route 兼容及周期配置缺失时的文档行为。它们是有界设计/freeze 决策，不允许缩减无输入触发或历史范围。生产周期、部署与 #125/#126 规模验收为后续事项。当前 #145 状态为**计划已准备，实施及产品/online 测试未运行**。
