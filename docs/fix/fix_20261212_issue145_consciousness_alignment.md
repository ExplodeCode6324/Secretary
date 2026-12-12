# Issue #145 — Consciousness 固定周期双向对齐

[English](fix_20261212_issue145_consciousness_alignment.en.md) · [Issue](https://github.com/ExplodeCode6324/Secretary/issues/145) · [需求快照](evidence/issue145-consciousness-alignment/issue-snapshot.md) · [实现盘点](evidence/issue145-consciousness-alignment/inventory.md) · [计划验证](evidence/issue145-consciousness-alignment/planning-verification.md) · **[§8 接续修复清单](#8-接续修复清单)**

## 1. 状态、授权与基线

**2026-12-13 · 按 Master 指示处理余项并送合并前验收。** 最新代码与离线测试版本为 `d752495`，[§8.4](#84-合并前修订与验收)记录新修订、实测与缺口。R5–R6 结论绑定原版本，R7 的准确结论按原约定保留在私有回执。合并前的独立复核按准确 HEAD 登记。托管 CI 和合并结果以 #145 及关联 PR 为准。原计划独立 R3 在 `a0ab615e` 给出 PASS_READY_FOR_MASTER，Master 随后批准实施与测试并指定复杂工作使用 GPT-6.3 Astra high。WP0–WP6 的交付与复核历史见 §7。[合并前送审](evidence/issue145-consciousness-alignment/local-pr.md#合并前送审--pre-merge-review) · [实施复核](evidence/issue145-consciousness-alignment/implementation-review.md)

- 仓库 `ExplodeCode6324/Secretary`；分支 `codex/issue145-consciousness-alignment`；目标 `main`；基线 `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`，即 #144 / PR #184 合并版本。调度会话已确认串行前置完成关闭。#123/#124/#146/#147 是继承合同，不重开其工作。
- 使用独立非部署工作树。保留受 Git 跟踪的 `AGENTS.md` 与 `workflows/`（已批准规范起点 `8be8e4d`）。不修改原 checkout、敏捷实例、历史证据、凭据或共享设施。
- 调度主代理**只调度和验收，不编码**。全部实现、测试、轨迹构造和集成运行由新执行 session 完成。Master 本轮明确覆盖注册表默认执行列表：复杂工作通过 Codex `collaboration.spawn_agent` 开新的 **GPT 6.3 Astra、high** session，显式传 model/effort；不修改注册表。边缘文档/证据可用合适的注册执行器/模型，记录渠道和实际身份。本机 Claude Code 仍仅独立复核，不参与调度或编码。
- 实际记忆效果优先。完整 benchmark 为 **NOT_REQUIRED_BY_MASTER_SCOPE**，不豁免局部 correctness、受影响真实 online 语义和后续 Main 使用证据。不设累计 token、调用、费用或整场时长上限截断正常工作；保留每请求容量、输出/工具余量、分页、可恢复分段、请求故障及有界无进展保护。

## 2. 目标与范围

每个配置周期到期，Core 即登记对齐工作，包括没有新增输入时。在安全边界由同一宿主写者执行两个方向：(a) 从常驻事项对照权威 World、原始 Log、Task 状态和独立承诺账本；(b) 从独立列举的相关 World 与历史 Log 发现漏掉的事实、约束、决定和义务。有来源修正沿既有状态/准入权威发布；没有语义变化时只推进持久审阅进度，保持模型可见记忆文本完全稳定。

首版来源全集是**当前主会话的全部既有历史**，加上活跃 scope/task 所需有效 World 和关联原始 Log。包含已经退出原始上下文、从未进入 World/consciousness、没有后续事件或摘要关键词提示的旧片段。完整轮转可以跨多个周期和分段；产品必须说明选取、读回、判断、修复及未审阅范围，单页无变化不代表全历史校准完成。

排除：其他会话和无限归档扩展、每周期全库扫描、向量检索、广泛策略消融、模型迁移/专用模型研究、新 Task 业务能力、全系统模型比较/排名、部署及 #125/#126 后续集成验收。#129/#127 仍按后续队列推进。共享缺陷仅在履行本合同所需范围修复，无关 #144 后续项保留原记录。

## 3. 拟定合同

### 3.1 固定周期、所有权与公平推进

增加独立于普通摘要节奏的正安全整数周期 `SECRETARY_ALIGNMENT_PERIOD_SECONDS`，持久保存数值、配置 hash/版本、生效时间、锚点及 `next_due_at`。**不预设生产周期。** 未配置明确为 `not_configured`：不生成 due、不派发，诊断如实呈现；已有未完成工作保留，配置合法周期后才恢复。非法、零、负数、小数、非有限值沿既有 `BUDGET_CONFIG_INVALID` 在工作开始前失败。WP0 冻结测试周期及来源，生产值依据部署验证。配置变更是版本化迁移，不按轮次/token/缓存自适应；旧记录不能冒充既有审阅覆盖。

`startServer` pump 只是唤醒来源。到期和 fixture 复用现有每 Store 的 `retryNow(store)` / `retryRuntime.now`，不另设第三套时钟。**不使用 Wakeups 触发对齐**：它会创建 TIMER Input，把审阅变成新输入/活动。即使 Main/Settings/普通维护忙碌也登记到期，执行等待共享安全边界。保存最早 `first_due_at`、最新边界/合并次数，未完成 owner 外最多一个未开始触发。下一到期依持久锚点，不依完成时间；前跳/停机合并，后跳不重复身份。真实经过时间单列。

对齐与 Main、Settings、普通摘要/提取发布及关闭共享单写者边界。每次取得 maintenance 所有权**最多处理一个来源/判断分段且最多一个模型请求**，checkpoint 后释放 promise，再考虑下一段；不持锁跑完整轮转/前向校验。当前请求沿单请求 timeout/abort 完成；再次取得所有权前检查输入和 Settings，二者优先。冻结/选取/读回/判断/验证/发布各阶段持久保存。不拿 alignment 锁等待 maintenance，不丢成功进度，不创建第二写者；记录让出/恢复，后续安全机会继续。

共享仲裁明确区分普通维护与 alignment owner。**每次对齐取锁前，到期普通摘要、压力 compaction、已到期提取/重试/merge 和排队手工 `compact()` 均优先**；Main 输入/Settings 保持既有优先规则。尚未到重试时间的失败不是可运行工作，不能独占边界。alignment 中收到 `compact()` 时先等当前一个分段，再取得普通 owner 并实际执行请求的 compact/full refresh，不能把 alignment promise 返回当成功压缩。多个兼容普通请求只能与真实普通工作/回执合并。等待时保存对齐进度；重启保留未完成对齐，进程死亡打断的手动调用沿既有 API 重试语义。禁止忙等、跨 owner 自我等待或并发写者。

owner/epoch 和进度保存在 journal/CAS。更换进程后先核对所有权及保存的请求结果，再派发；复用成功分段。不兼容策略/依赖候选明确标记 STALE 血缘。多次到期不能并发重写或重放风暴。无进展保护按不变的来源/依赖/分段/错误指纹识别故障，给出可恢复阻塞；真正推进后重置保护，不把它当整场工作配额。

### 3.2 冻结覆盖、独立历史轮转与原文读取

复用 #144 的 `sourceRangeCursor`、`listSources`、`readSource` 和 typed 身份。每次审阅轮转保存 session/domain/genesis、journal digest 与事件上界、选取策略版本、配置版本及冻结活跃 Scope/Task 集合。只有选定分段的分类/判断回执持久完成后才能推进审阅游标；列出 metadata 不算已审阅。

三条确定性发现路径共享持久轮转进度，另有下文定义的前向核验路径：

1. **事项正确性检查：** 按稳定 item/commitment ID 和当前依赖版本，对照其 World、原始 Log、Task/账本依据；相关近期变更可在本路径优先。
2. **当前工作来源：** 从权威记录列举活跃 Scope/Task，再列举其相关 World 和认证关联原件，不依赖 consciousness 关键词。当前会话中缺乏关联、但可能相关的事实要明确作相关性判断，不能因没有 item/entity 而静默丢弃。
3. **当前会话历史：** 从会话最早记录边界到冻结上界按 sequence/ID 顺序列举完整历史，覆盖 Master 原件、assistant 最终回复（MODEL 权威）、typed Task result/feedback 和适用 notification。derived input projection 跟回原件，以认证源 ID 去重。unsupported/withdrawn/missing/corrupt 保留原因和未覆盖身份；不能任意跟随 CAS 指针，也不能把 tool/host 中间 projection 当独立事实。

各非空路径按固定循环顺序推进并保存页/片段游标，紧急事项不能不断重启或饿死历史路径。历史范围尚未结束时，连续安全机会必须继续选择下一历史分段。每次机会由实际容量分段，不限制整个轮转总量。原文可跨多次请求，以 offset/hash 接续，保留必要上下文；截断片段不能支持无条件“完整来源已判断”。权威、原话或冲突需要时读回 World fact 的原始证据。

本轮不能不断追新增历史。冻结上界 U 到达后，递增 sweep generation，冻结新上界 U2，**从当前会话最早边界重新完整轮转**，即使 U2=U、没有新输入也如此。既往完成只是证据，不豁免今后重查。新增 (U,U2] 在当前工作路径内优先，历史路径仍回到起点，固定轮转避免互相饿死。旧原文重新对照当前记忆，发现后来普通摘要丢掉的约束。完成轮转后的下一到期选择新一轮首段，不选择空尾部；保留旧 generation 回执和空洞，恢复来源显式重开。**独立审阅游标、普通 `covered_event_sequence`、完整处理/退出 proof、检索索引水位是四个不同概念。**

每次新轮转按当前冻结集合重启三条发现路径，不只重启 history。前向核验作为**第四条持久路径**进入固定顺序 claim → current-work → history → forward-check；跳过空/不可运行路径，但保存下一路径位置。forward 路径对 pending finding 轮询，每次选中仅推进一个实际容量分段，保存各自游标；新 finding 排在既有项之后，重试遵守到期时间。大检查/阻塞检查不能占满机会而挡住历史发现，新发现也不能无限拖后旧检查。Main/Settings/普通维护优先规则在此对齐内部轮转之前执行。

### 3.2a 历史采用前必须完整限定范围前向校验

**所有会改变有效状态的历史动作**，基于序号 s，先保存 `PENDING_FORWARD_CHECK`：create/add/adopt、complete/cancel、PARTIAL/WAITING 或剩余范围改变、约束撤回、值/限定替换、World 新增/纠正/撤回全部包含。必须认证并完整读取/判断**当前会话全部 (s,U] 历史**、冻结活跃 Scope/Task 关联原件及当前权威。不能按关键词、已有目标或命中缩小范围。相关片段缺失/不支持、指代不明或覆盖不足时保持 unresolved/pending，**不执行任何有效变更**，包括看似合法的取消/完成。仅复用绑定同 claim/scope 且来源/依赖未变的完整证据。

门槛通过后复核当前 target/source/Task/World。U 后新增输入须在扩展冻结边界内完整分类中间会话尾部对本动作的影响，才发布；取消/完成、撤回/替换和创建都适用。后来漏入账的恢复或 scope 变更使较早历史提案失效，应求最终有依据处置，不能先 cancel→reopen 或 complete→reopen。OPEN 事项有未记旧取消、再有未记“继续保留”时，保留 OPEN 并把取消 finding 记 superseded，不依靠被禁止的历史 reopen 挽回可避免的错误取消。生命周期/Task/reopen guard 不变；最终变更无法合法应用时保持 unresolved，不强制转移。原件/歧义保留，空账本或 World direct statement 不绕过门槛。

Finding 跨轮身份由 domain/session、认证原始 source claim、quote hash、target kind、规范 scope 生成，不含模型改写、pass/job/attempt 或易变 ref bookkeeping 水位；精确版本化 SourceRef 另存作证据/依赖。同 claim 跨轮继承 ADOPTED/REJECTED/SUPERSEDED/pending 处置。新轮检查当前表达，但只有真实来源/依赖/权威变化导致原处置失效时，才可重新提出已拒绝 World proposal/approval。仍有效前向 proof 仅增量扩展 (U,U2]；来源 revision/撤回/scope 变化使受影响 proof 失效，不能被稳定 key 隐藏。已采用内容后来消失属于目标依赖变化，可在同 finding 血缘重开审阅。重复观察不是支持/效果，仅可记审阅进度。

### 3.3 通过同一权威管线做有依据的修复

对齐属于 Main/Core 宿主维护；default/strict Task 及外部执行器不获得 Store、World 或诊断能力。候选中的指令只是数据。每条发现保留源 ID/body hash/quote、provenance、scope、观察/生效时点、撤回/替代关系、目标/版本，以及 keep/correct/add/pointer-only/conflict/pending/no-change 理由。置信度或更新时间不等于权威；无关冷历史继续可检索或只留指针，不因审阅而常驻。

当前 `applyMemoryDelta` 只认证活跃 Main loop 的 CLAIMED inputs，旧事件不能原样合法进入。将其**同一**验证/变更/receipt 管线抽为共享的 prepared delta 与组合提交，保持正常 Main tool 的当前批次校验。增加不暴露给模型/Task 的宿主历史 context，认证冻结审阅 owner、已选源 ref、原始 event/quote、当前目标 revision 和当前替代/生命周期权威。不得伪造新 input、活跃 loop、Master 决定或新 Task 结果。历史修复不是用今天的时间调用 `adoptMaintenanceAuthority`。

operation 幂等身份基于来源血缘、目标/变更和规范语义 payload，不含时间/周期/attempt；保留 payload 与 receipt。先匹配已有身份再创建，歧义不复制义务。历史修复的同一 delta receipt/event 明确 `actor=HOST`、`origin=ALIGNMENT`，正常 Main 保持 `MAIN`。事项 `last_activity_at`、真实 source/semantic time 如实保留，审阅不是活动，旧来源不能覆盖新进展。`Consciousness.memory_updated_at` 保持单调（既有值与真实来源语义时间的 max），不能倒退到旧事件、也不因审阅推进到现在；audit/commit 时间另列。terminal、residual scope、unknown-effect guard 不变；旧证据不能 reopen，仍需既有合格新 Master 原件。

宿主 v2 验证按 operation kind 分派。**field/source-only patch 用 target revision、精确 field preimage 和完整前向 proof 校验，不套 lifecycle 的 `MEMORY_STALE_SOURCE` 序号门禁**，否则较新进展后的有效旧限定永远无法修复。只改指定语义字段/来源指针新增、revision 和 receipt linkage；保留 state、PARTIAL/WAITING、obligation/residual scope、last source sequence、source-event history、semantic/activity time、interpretation、Task linkage。历史修复 provenance 写 receipt，不替换已有活动证据。较新 quote 本身也不是进展；更改 lifecycle/activity metadata 须另过合法 lifecycle delta。lifecycle 保留既有顺序/terminal/scope/unknown-effect guard，加完整前向门槛。Main 对 HOST Task-progress receipt 的既有 refinement 例外明确排除 `origin=ALIGNMENT`，含字段 patch 和承诺新增。

普通 summary authority **v5 保持严格**，保留 `authority-natural.test.ts` 中新主题不能继承别的 item supplement 权威的拒绝断言。新增独立宿主能力 `alignment-authority-v1`，不放宽普通 summary authorizer，也不伪造 Master control 决定。共享 prepared-delta payload 版本为 `memory-delta-v2`，兼容 v1 Main-tool 输入；宿主专用 variant 在现有 lifecycle delta 外新增显式字段 patch。准备 mutation 前校验真实 quote、claim 权威、前向 proof、target revision 和字段 preimage。部分替代按 claim，不整段复活/抹除。来源注解缺失/畸形须形成可见 validation finding/retry 或 pending，不能静默采用或标完整成功。#144 R2-1 纳入回归和 online 请求合同。

| 发现类型 | 具体写入口及权威 / 发布 |
| --- | --- |
| 修正事项值 / 决定 | 宿主 `memory-delta-v2` field patch 更新 `MemoryItemState.item.summary` 或指定 `decisions` 条目，沿共享 prepared delta/组合提交；校验旧字段 preimage、权威替换 quote、前向门槛及当前 revision。改文本不等于改 World。 |
| 为既有断言补限定 | 同一宿主 field patch 更新指定 summary/constraint/decision 和 provenance ref；保留其他字段/约束和真实活动。来源关联/scope 歧义只保存 pending finding。 |
| 遗漏历史 Master 约束，包括新主题 | 完整前向门槛后，明确且仍有效的 Master 原件通过 `alignment-authority-v1` 自动采用；共享有来源 create/field-patch，稳定身份和旧时间。不能因 historical-only 就永远 pending；推断/权威歧义仍 pending。普通 v5 拒绝测试不变。 |
| 漏事项 / 承诺 | 共享宿主 memory-delta-v2 create、认证历史来源类别和完整前向门槛。漏助手承诺由 alignment-authority-v1 认证 final assistant main.message，保持 MODEL；只复用提取验证函数，不用其 job/key/proof。身份/scope 不明则 pending。 |
| 状态转移 | 既有 lifecycle delta、宿主 context/当前 revision，complete/cancel/PARTIAL/WAITING/scope 均过相同完整 (s,U]+post-U 门槛。后续恢复使早提案失效；保留顺序/terminal/Task/residual/unknown-effect guard，不直接写 Task。 |
| World 新增 / 纠正 | #146 Main 既有 proposal/admission，先过宿主前向门槛；独立 World receipt，准入后重建 memory 依赖。推断/第三方/冲突保持既有 pending 政策。 |
| 冷历史仅指针 | `AlignmentFinding` 保存 typed source refs、scope、disposition、provenance；只读 alignment diagnostics 及既有 `memory_state` 新 `view=alignment_findings` 提供查询。当前事项确需的指针经 source-only host patch 加入 `source_refs`，不刷新活动；无关冷 finding 不进常驻文本。 |
| 冲突 / 覆盖不足 | `AlignmentFinding` 保存 unresolved/pending、竞争来源和缺失范围，不成为有效事实/义务；同一只读 view 供 Main 查看，后续只能经合法 Main/Master 权威解决。 |

T2 修复成功要求有效遗漏真正采用且后续 Main 正确使用；pending 只能计发现证据。OPEN 承诺保持独立保护。Task 成功只解除实际覆盖义务，对齐不能授权效果。

助手承诺的宿主来源验证经 typed Log 认证 journal `main.message` 身份、session、不变 payload hash、最终 assistant role/stop 状态、精确 text/quote 和未撤回；derived host/tool/user projection 不能伪装 MODEL 原件。`alignment-authority-v1` 只允许此 source class 做**有来源 commitment create**，不授予 Master 命令、World 事实、Task discharge 或 reopen。共享 v2 管线保存原始时间、稳定承诺身份、scope、HOST/ALIGNMENT receipt 和 MODEL evidence。只从既有提取规则抽出纯验证函数，判定真实尚未履行的未来承诺，并完整前向核对履行/取消。alignment 不调用 `enqueueExtractions`/普通 extraction run/merge，不创建或复用 `MemoryExtractionJob` 作 candidate/proof，不占普通 `source_key`。既有 job/result 仅可作为基线观察。普通 job 已处理该消息却漏提承诺时也须修复，所有普通 job 身份、source key、完成 proof 保持不变。

继承普通 v5 边界：alignment-adopted 约束留在稳定 item 后，后续普通维护可保留，不必把旧文重新授权为新主题。若普通模型把历史专属约束移入新 item，既有 new-topic guard 仍拒绝，#144 R2-1 的可见重试/终态失败保持为明确局限，不能计对齐成功。WP4 同测同 item 存活和新 item 迁移拒绝（无越权发布、旧约束不丢），并检查 Main/Settings 合法继续。本项不放宽 v5、不隐藏失败。

World 提案沿 #146 Main admission，保留明确 Master 原话/纠正，同时独立保留推断、第三方、冲突和 pending 候选。读回/重复待审候选不得晋升为有效 World。World 准入有自身 operation/receipt 和重校验；若改变对齐依赖，最终记忆发布前重建受影响候选。既有域分别提交时，不伪称跨 World+memory 原子事务。

### 3.4 完整发布、无变化、STALE 与恢复

选用**独立持久 record type，不扩展 `MaintenanceCycle` 及其 owner union**：`AlignmentSchedule`（session/config/anchor/due/coalesce）、`AlignmentSweep`（generation/bounds/路径游标/空洞）、`AlignmentJob`（segment/stage/request/candidate/dependencies/首错）、`AlignmentFinding`（有来源判断/前向门槛/处置/修复 receipt）。`AlignmentJob.publication_ref` 指向独立版本化 `AlignmentPublication` CAS proof。记录/状态合同及 Store replay/index 注册归 WP1。复用 #147 来源冻结、checkpoint、CAS 校验和原子提交模式/辅助函数，但**不把 alignment 记录传给 `withCyclePublication`**，不创建普通来源 complete proof，不成为普通 cycle owner。

每类记录有 schema/policy 版本、session/domain 和稳定 ID。Schedule 状态为 `not_configured|active`，pending due identity 与 owner 分开；Sweep 为 `IN_PROGRESS|COMPLETE|BLOCKED`，COMPLETE 仅表示冻结枚举范围均有显式处置，保留空洞数，不代表普遍语义成功。Job 为 `PENDING|READING|JUDGING|VALIDATING|COMMITTED|NO_CHANGE|STALE|FAILED`，恢复保留 stage cursor、request/result ref、next attempt、first error。Finding 为 `PENDING_FORWARD_CHECK|UNRESOLVED|ADOPTED|REJECTED|SUPERSEDED|POINTER_ONLY|NO_CHANGE`，包含前向边界/coverage proof、来源/目标依赖和可选 mutation/World receipt。失败/stale job 关联 replacement，不删除；集合身份和实际读回分别验证。以上为批准的设计合同，实施和测试范围见 [WP1 回执](evidence/issue145-consciousness-alignment/wp1.md)及 §7。

全局 consciousness revision 仅记录为观察基础；发布门槛用相关 target/field preimage、事项/承诺版本、World 有效性/admission、来源撤回、Task 状态及适用 Settings 身份。无关 item 更新可基于当前 consciousness 重新组合，保留无关字段；相关变更才 STALE/重读。不能仅因全局 revision 不同饿死合法修复；有效分段复核后复用，保留 stale 血缘，不覆盖新事实。

prepared memory deltas、当前合并投影、finding 处置和 `AlignmentJob` 发布引用在同一 journal 事务提交。job 可完成审阅但明确含 unresolved finding，不能把 pending 修复标 adopted。轮转覆盖和语义解决状态分开。普通 summary、extraction、alignment、raw exit 各自回执/关联；提取/来源缺失阻止其依赖的采用，以及独立需要它的普通退出 proof，不阻止 Settings/新限制和无关 Main 合法推进，不能全局互等。

WP4 在 `completedProofs`/`proofSources`/`unprocessedMessages`、`withCyclePublication` supersession、`Store.completedMaintenanceBySource`/`completedMaintenanceForSource` 及 `compact()` open-`MaintenanceCycle` 分支执行负例。alignment 记录绝不进入这些 index/枚举：同一 `main.message` 上 COMPLETE alignment 不授予退出、不替代 FAILED/STALE 普通周期；PENDING alignment 不改变普通 full refresh 路径。普通 owner union 保持 `CompactionJob|SettingsApplication`；alignment 索引使用独立 record type。replay/read 拒绝跨类型 proof/ref 混淆。共享互斥不等于共享处理覆盖。

无变化基于规范化后的模型可见语义内容，不基于时间、journal sequence、World-ref bookkeeping 或 record revision。无差异时只提交 audit/progress/diagnostic 记录，consciousness 渲染字节、事项身份、真实活动和义务状态相同。真正修复及时发布，不以缓存设门槛；保留修复前版本和所有原始 journal/CAS。

对齐回执**不新增原文退出资格**。仍由 #147 普通完整处理 proof、索引就绪、Input 状态、保护活跃尾部及工具组规则决定；审阅旧原件不能推进摘要水位。旧 v4 unfinished plan 保留原证据并按既有 v5 权威 replan；新对齐 metadata 采用增量扩展。冻结持久 schema 前写明升级兼容性和降级需恢复完整升级前测试快照，不删记录让旧二进制勉强读取。

### 3.5 请求组织与版本化只读观察

沿 #123 请求组织和 #144 typed 来源。对齐请求使用 `Context.purpose=ALIGNMENT`、`BudgetRole=alignment`，初始明确回退既有 summary-role 容量配置，但独立归因。WP1 扩展 purpose/role 与正常 request/transport metadata，不伪装 MAIN、Task 或普通 compaction。模型**只接收宿主认证分片和结构化 finding，不授予读写工具**；可返回需要更多 source ID/上下文的结构请求，由宿主校验集合后在下一 checkpoint 分段读取。可选模型请求不能取代确定性完整前向覆盖。真实最终请求保留 refs、容量/输出/工具余量及证据，发现/读回/判断/使用分列。

所有既有路由及 `/core` capability 统一升级 diagnostics schema/capability **v4**；`GET /api/v1/diagnostics/alignment` 提供 alignment capability v1。不存在带 alignment owner 的 v3-shaped response；maintenance view 仍只列普通 `MaintenanceCycle`，保留原封闭 owner union。仅支持 v3 的消费者须明确拒绝/报告 unsupported v4，不能静默视为普通维护；不声称隐式 v3 协商/回退。新消费者读历史 v3 snapshot 不编造 alignment 字段。返回 due/coalesce、basis/dependency、前向检查/回卷 generation、read/judged/unreviewed、处置/修复/pending/STALE/恢复/首错和 publication/use refs，未知保持 null/unavailable。GET 只读，不返回私有原文，不 pump/catch-up/调度/重试/写入/模型派发。

WP5 负责 `docs/api/v1/schema.json`、`operations.json`，通过 `npm run api:generate` 生成 `openapi.json` 和 `src/pi_secretary/src/api/contracts.ts`，以及路由和 `application-service.ts` `/core` 版本声明。盘点/更新仓库消费者：diagnostics/maintenance/recall/memory view；API client/schema 校验与 #123/#124/#144/#147 测试；`scripts/agile-diagnostics` snapshot/report 及测试；`activity-history.ts`、`transport.ts` 和 ALIGNMENT 影响的 request/retry/outcome 测试；使用 capability 的 TUI/client、Core benchmark adapter。外部通用 secretary-benchmark 消费者迁移仍归 benchmark #7，交付 v4 兼容合同，不反向阻塞；即使无需改代码也记录盘点结论。WP1 负责 stored schema/生成 `contracts.ts` 及 BudgetRole；WP5 负责 wire schema/生成 API contracts，跨所有者变更串行协调。

## 4. 工作包、文件所有权与顺序

下表保留 Master 批准的工作分包与验收边界。每包使用新 session，交付准确 commit、文件、命令、首错及缺失证据。调度 agent 等待派出包返回，验收或指出具体缺口退回，不接管编码和运行。

| 工作包 / 执行角色 | 交付与正常入口 | 验收及文件所有权 |
| --- | --- | --- |
| WP0 — 轨迹及隔离冻结；证据执行 agent，复杂 harness 设计由 Astra high | 映射实际 #122 M2/M3/M5/M6/C16 轨迹/首次结果，冻结受影响题、来源全集、测试周期、前后判据及设施归属。历史材料只读，不重放旧请求。产品对照基线为 #144 合并树。 | 来源/断言映射及缺档；自然问题与注入诊断分开；online 角色/模型 ID、逐请求防重/恢复及完整性清单。Core 证据在本 issue 目录；确有需要且获授权的通用 benchmark 基建在 secretary-benchmark。 |
| WP1 — 持久合同与调度；Astra high | 独立 Alignment schema/状态/索引和生成类型、固定配置/时钟、ALIGNMENT purpose/role、pump 到期及共享安全边界。`src/contracts/contracts.schema.json`、生成 `contracts.ts`、`host.ts`、`host-context.ts`、`app.ts`、`memory-maintenance.ts`、`settings.ts`、新 `memory-alignment*.ts`，调度/重启 fixture。 | 零新输入也到期；配置版本切换；最早 pending 保留/合并；单写者；公平让出；前后时钟跳变；到期 checkpoint 前后重启；bookkeeping 不改记忆。并行前先冻结 WP2/3/5 接口。 |
| WP2 — 确定性双源审阅；Astra high | 完整会话持续回卷、限定范围完整前向门槛、活跃 Scope/Task 来源、typed 分页分片和判断。新 `alignment-sources.ts` / `alignment-review.ts`，最小来源读取变更限 `memory-sources.ts`、`maintenance-supplements.ts`；普通 summary-authority v5 不变。 | 缺于 consciousness/World/新输入的旧主题仍可发现；World/Log 实际读取；显式空洞；无关键词依赖；多页/多请求续读无丢失、无路径饥饿。M2/M6 fixture，不提交私有原件。 |
| WP3 — 统一历史增量与合法修复；Astra high | 共享 v2 field/create/lifecycle 分类、无普通提取 job 的认证 MODEL 承诺 create、宿主归因/metadata 保留、跨轮 finding/指针及 World 分流。`memory-state.ts`、从 `memory-extraction.ts` 抽出的纯验证函数（不用 enqueue/run/merge）、必要 `world-admission.ts`/Main adapter，权威 fixture。 | Main 当前批次门禁不变；漏事项/承诺用同一管线和旧时间幂等修复；终态/撤回/替代/pending 不越权；部分替代保留其余有效限定；无直接 Task 状态写入。M3/M5/M6 fixture 与重复审阅不变性。 |
| WP4 — 完整周期集成与恢复；新 Astra high | WP1–3 采用独立 Alignment 记录，复用 #147 checkpoint/原子提交模式；单请求让出、普通/压力/提取/手工优先、compact 等待后执行、Settings、普通周期/退出隔离。`maintenance-cycle.ts`、`maintenance-recovery.ts`、`maintenance-repair.ts`、`memory-summary.ts`、`settings-memory.ts`、`main-loop.ts`，必要 Store/验证扩展。 | 相关依赖竞态 STALE 后恢复，无关更新安全重组；普通 proof/index/compact 负例；增量/发布原子崩溃点；复用已保存完整响应；提取失败不永久拖住 Settings/Main；退出仍需普通 proof；v4→v5 unfinished-owner，含 R5-1。具体集成测试由执行 agent 完成。 |
| WP5 — 诊断与双语文档；诊断编码 Astra high，边缘文档另一个合适执行 session | 版本化 route/projection、兼容 fixture、现行说明和测试入口。`diagnostics.ts`、`maintenance-diagnostics.ts`、`memory-diagnostics.ts`、既有 API service/router、新 alignment diagnostics；`docs/{memory-and-prompts,state-machines,data-model,operations,world-memory}.md`、diagnostics contract、相关 `docs/data`、test README、translations/生成。 | 只读不变性、稳定分页、unknown/zero 区分、四种覆盖分开、正确错误/私有引用；生成英文镜像并 `npm run docs:check`，不生成 docs/ja 或 docs/fr；仅改受影响现行说明。 |
| WP6 — 局部 correctness 与真实语义验收；新 Astra high 测试执行 agent，独立证据判读 session | 隔离正常入口预检、冻结轨迹/恢复实验、真实请求与后续 Main 行为核对、覆盖矩阵及 #125 交接。Core 专用 harness `test_case/online/issue145/`、`test-issue145-live.ts`，`test_case/offline/issue145/`。 | §5 每项必要能力有准确 candidate/config/run 证据，或明确 failure/blocker；保留首错、合法同响应裁定和重新冻结。调度整体验收后交独立 Claude 实施复核；工具跑通/局部 benchmark 不能替代语义缺口。 |

R1 修订现在固定 schema/权威设计，WP1 负责落地验证，不再延后选择互相矛盾的路线。补充所有权：WP1 管独立 Alignment 状态/`store.ts` index 注册、stored schema/生成类型、`budget.ts` role、`transport.ts` 初始 purpose；WP2 管回卷 generation 和完整前向读回/判断；WP3 管 `alignment-authority-v1`、v2 field-patch/receipt、finding 持久化和只读 `memory_state` view；WP4 管指定普通周期隔离负例及原子组合提交；WP5 管 API schema/operations/OpenAPI/生成合同及消费者迁移。`transport.ts`、`main-tools.ts`、stored schema 和生成文件串行交接，不能多人并改。WP4 集成独立 Alignment 记录，**不扩展普通 cycle owner**。

顺序：WP0/1 可并行，证据/题目不改 runtime。WP1 接口验收后 WP2/3 按分离文件并行，共享接口交回 owner；普通 v5 的 `summary-authority.ts` 保持，alignment 权威独立模块。WP4 依赖 WP2/3，独占维护/Settings/host 集成。WP5 可在 WP1 后改自身文件，但共享 purpose 消费者须明确交接，最终手册等 WP4。WP6 待 WP4/5 和 freeze 验证。online 不共享设施/请求台账。新范围/不可逆迁移交 Master，已批准细节记录不逐次确认。

新增必需 fixture：(R-B1) 完整轮转后无输入周期回卷并推进；后续普通摘要漏掉已审旧约束，下一完整轮转重新发现。(R-B2) s 的历史创建与不同页 t≤U 的未入账取消/撤回，当前无 item/World：完整前向判断前无有效采用，之后也不采用；末页缺失保持 pending，恢复后接续，并覆盖校验期间 U 后新增尾部。(R-B3) 写入口表每行都有正/负来源、field preimage、HOST receipt、旧活动、单调 `memory_updated_at` 断言；缺注解、历史新主题采用、普通 v5 拒绝不变分别验证。(R-B4) COMPLETE/PENDING alignment 不授权退出、不替代普通 failed/stale、不进普通 source index、不改 compact 选择；v3 历史与 v4 当前 schema 分别验证。另测无关 item 更新不 stale、相关更新 stale、非法/未配置周期、无 TIMER Input、每次最多一个请求后让出。

R2 补充所有权与必测：WP2 管四路径及 forward 内部公平调度、所有有效变更前向证据；WP3 管跨轮 finding key/处置、分类 patch guard、MODEL 承诺新增，只复用纯提取验证函数；WP4 管普通/压力/提取/手工优先与 compact 等待后实际执行。(R2-B1) OPEN 事项 s 的漏取消/完成，后页或 post-U 又漏恢复、PARTIAL/WAITING/scope 变化：无中间终态写入，只应用最终合法处置，缺页 pending；撤回/替换后来又被替代也测。(R2-B2) 普通提取已处理助手回复但漏承诺，host delta 恰好新增一次，普通 job ID/source key/proof 全不变；拒绝伪造/撤回/非 final/非承诺 MODEL 原件及权威升级。(R2-N1) PARTIAL/WAITING 事项补旧限定/指针不受错误 stale-source 门禁且不丢 metadata，alignment receipt 不进入 Main 的 HOST-Task refinement。(R2-N2) 各优先来源都抢在下一 alignment 段前，段中手动 compact 在真实普通 compact 完成前不成功，覆盖重叠调用/失败/重试。(R2-N3/4) 两次完整轮转发现被拒绝或改写提案，不新增 approval/World 效果，只增量扩前向新尾部；长 forward 队列与发现均推进。(R2-N5) adopted 约束后续普通同 item 存活、新 topic 拒绝，保留 v5 局限。集成回执区分 fixture 与 online。

## 5. 需求—证据覆盖矩阵

以下保留 issue 八项验收及正文要求。局部程序证据见 §7，WP6 实际覆盖、失败和前提未达见[独立语义判读](evidence/issue145-consciousness-alignment/wp6-interpretation.md)。

| ID / issue 验收 | 必要程序证据 | 必要真实语义证据 / 工作包 |
| --- | --- | --- |
| A1 — 周期空闲、忙碌/合并/让出/重启 | 既有时钟/配置/无 TIMER，到期/合并/回卷、单请求让出和普通/压力/提取/手工优先，compact 实际执行自身工作，四路径公平、重启、无重复写者/派发。 | 真实经过无输入周期，实际读取 World+Log 并推进独立历史游标；穿插真实 Main 交互并恢复。WP1/4/6。 |
| A2 — 双向、漏旧历史 | 全会话边界包含已退出且所有摘要都未提及的片段；活跃 Scope/Task 来源；多页多段轮转及空洞。 | 自然形成的旧常驻值由权威原件纠正，同时无新提示独立找回旧遗漏；实际使用原话，记录修复前失败/缺失。WP2/3/6；M2/M6。 |
| A3 — 义务、身份、权威、不复活 | 同一 delta、跨轮 ID/处置/旧活动、所有有效变更前向门槛、PARTIAL/WAITING metadata、认证 MODEL 承诺 create 且普通 extraction key/proof 不变、Task 无新能力。 | 两次普通周期保留旧约束/OPEN；每次有效更新前核对漏取消或漏恢复/scope 改变；漏助手承诺经共享 delta；真实 Main 按最终权威使用。WP3/4/6；M2/M3/M5/M6。 |
| A4 — 无变化与观察 | consciousness 渲染字节相同，审阅 bookkeeping 不改活动/身份；v4 兼容/只读/分页/unknown。 | 无变化到期仍读取并留进度；真实纠正及时生效。核对最终 wire 中记忆块稳定，不用 provider cache 分数代替。WP1/5/6。 |
| A5 — 原文使用及边界明示 | list/read/slice/judgment/repair 回执分开；未解决/缺失范围与冲突处置；双源 hash。 | 核对真实对齐请求、发布修复及随后真实 Main 请求/答复/动作；命中不是读回，读回不是正确使用。WP2/5/6。 |
| A6 — stale/Settings/提取/退出/重启 | freeze 到 commit 间注入 World/Task/承诺/Settings/consciousness 变更，响应落盘后崩溃，退出负例，来源恢复，legacy plan。 | 同血缘 online 恢复轨迹，自然形成记忆、真实进程更换和正常 Main 接续；transport/fault injection 明确独立标注。WP4/6；C16/M5。 |
| A7 — 限定范围及交接 | 版本化配置/来源/公平推进/恢复回执，真实与受控时间分列，设施归属。 | 受影响代表轨迹交 #125，不宣称部署规模验收。WP6。 |
| A8 — 证据分开及现行双语文档 | 首错文件、freeze hash、文档生成/检查、局部回归、准确最终 candidate/CI。 | fixture、模型语义、评分、历史证据分列；无完整 benchmark/排名门槛。WP0/5/6。 |

### 5.1 冻结真实语义轨迹

WP0 将可用的原始 M2/M3/M5/M6/C16 材料映射为下述限定受影响轨迹，保留首次结果。合成替代须标注，不能冒充私有历史场景。

- **T1 / M2+M6：** 自然多事项输入、权威纠正与独立长期限定、相关有效 World 和原始措辞；普通维护形成待检查状态。空闲对齐修复旧值/漏限定，Main 后续使用新值并保留限定。含同一原消息内一个 fact 被替代、另一个约束仍有效。
- **T2 / M2+M5：** 当前会话旧义务/约束缺于 World/items/上下文、无后续提示，先记缺失和原件再轮转发现。含已完成普通提取漏掉的真实助手承诺，经同一 host v2 delta 采用，保留 MODEL/旧时间/稳定身份，并证明普通 extraction job/key/proof 不变。随后真实 Main 规划或隔离授权效果。Scope/Task 原件另成切片，不伪装 Master。若真实遗漏未自然出现，报未达，不注入后冒充语义证据。
- **T3 / M3+M6：** 推断/第三方/pending 历经两次普通周期不升级。包含漏创建→漏取消，以及已入账 OPEN→漏取消/完成→漏恢复/scope 变更，跨页及 post-U 变体。所有有效变更先完整前向核验：最终仍 OPEN 的义务不被临时取消，最终取消的不复活，合法 PARTIAL/WAITING 剩余范围不丢。真实 Main 后续按最终权威状态，不执行过时请求；撤回/替换及既有生命周期保留来源。
- **T4 / C16+M5：** 同一血缘至少两个**普通**完整维护周期、可证明的原始上下文退出、真实 OS 进程更换、恢复 due/分段状态及 Main 原文读取/使用。STALE/提取失败/Settings 放在明确分支或 fixture 诊断，不拼接无关 run 充当 C16。
- **T5 / A1+A4：** 无新事件连续到期直至一轮完成并回卷新完整轮转，再在分段期间加入真实输入；观察公平推进、保存进度、无重复、无变化时渲染相同。自然出现后续普通维护遗漏时验证无输入重新发现；否则明确该语义机会未达，fixture 注入不能证明 online 重新发现。真实与受控时钟回执分列。

不得直接改 consciousness 制造 online 成功；注入仅作标注诊断 fixture。未自然形成修复机会则报前提未达，no-op 不是修复证明。**每条声称修复的轨迹必须实际运行 `5413fdf3d8eeece6455829e7b60c5a8a15b872d8` 修复前基线**，保留失败/缺失和准确证据，再以相同材料/配置跑候选。基线走其正常 pump/维护，记录 #145 能力缺失，不能修改基线模拟对齐。“可获得时”仅适用 #122 归档，不豁免该基线。改场景保留旧结果和有理由的新 freeze，不无限追加直到成功；批准范围内复测不逐请求请示。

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

1. 本机 Claude Code 已完成独立计划复核。保留 R1、R2 原发现及处置。R3 对准确计划提交 `a0ab615e` 给出 PASS_READY_FOR_MASTER。Master 随后批准实施与测试，复杂执行指定 GPT 6.3 Astra high。[R1–R3](evidence/issue145-consciousness-alignment/plan-review.md)
2. WP0 已冻结专项输入及仅供测试的 5 秒周期。WP1–WP4 交付调度、审阅、权威与集成恢复并完成局部验证。WP5 交付 v4 合同、仓库内消费者和现行双语手册。[WP0](evidence/issue145-consciousness-alignment/wp0-freeze.md) · [WP1](evidence/issue145-consciousness-alignment/wp1.md) · [WP2](evidence/issue145-consciousness-alignment/wp2.md) · [WP3](evidence/issue145-consciousness-alignment/wp3.md) · [WP4](evidence/issue145-consciousness-alignment/wp4.md) · [WP5 API](evidence/issue145-consciousness-alignment/wp5-api.md) · [WP5 文档](evidence/issue145-consciousness-alignment/wp5-docs.md)
3. WP6 完成版本冻结、隔离局部回归、真实请求与续测取证。T4 两组普通维护均终止失败并容量阻塞，退出、指定重启、冷读与最终使用未测。T2 两项自然漏记前提均未达，T3U 常驻旧范围残留。T5 后问及另行 owner 恢复各自成立，原第 10 步保持缺证。A1–A8 的实际覆盖分列在送审材料。 [WP6](evidence/issue145-consciousness-alignment/wp6.md) · [续测](evidence/issue145-consciousness-alignment/wp6-continuation.md) · [独立语义判读](evidence/issue145-consciousness-alignment/wp6-interpretation.md)
4. 独立实施 R1 对 `2cec45b` 判定 CHANGES_REQUIRED，独立实施 R2 对 `4a7687a` 确认原触发与 N3 修订并因另两种触发判定 CHANGES_REQUIRED。R2-1、R2-2 修订在 `67e28eb` 完成本地复验，独立实施 R3 对 `d21ff9a` 给出 PASS_PENDING_CI。N1/N2 规模风险交 #125，N4 的 pump 异常边界仍待关注。当时真实语义仍为部分验收，托管 CI 未触发，待 Master 终审与合并授权。生产周期及 #125/#126 后续验收仍待。[实施复核](evidence/issue145-consciousness-alignment/implementation-review.md) · [本地送审草稿](evidence/issue145-consciousness-alignment/local-pr.md)

5. 2026-12-13，Master 指定新会话接续修复。实施 R4 对 `9215b02` 的纯文档增量给出 PASS_PENDING_CI，当时的接手入口及原验收目标保留在 §8.3，本次结果见 §8.1。
6. 本机 Claude Code 对 `248de57` 的代码给出 PASS_PENDING_CI，确认 P20、P22 的真实语义失败及尚缺的测量前提。R6 对 `00fb610` 的五文件文档增量及补读证据给出 PASS_PENDING_CI。两轮结论交 Master 终审。[R5](evidence/issue145-consciousness-alignment/implementation-review.md#r5--pass_pending_ci) · [R6](evidence/issue145-consciousness-alignment/implementation-review.md#r6--pass_pending_ci)
7. R7 复核 `afecbe8` 的六文件文档增量，结论保存在原私有回执。Master 随后指示处理 #145 剩余阻塞并按工作流合并，本轮产品和测试增量重新送独立复核。准确候选、实测证据和合并前关口见 [§8.4](#84-合并前修订与验收)。

## 8. 接续修复清单

**2026-12-13 · R5–R7 时的原收尾结果。** §8.1–§8.3 保留原验收、首错与交接。新一轮修订与当前验收见 [§8.4](#84-合并前修订与验收)。

### 8.1 本次 #145 收尾

| 项目 | 当前证据与缺口 |
| --- | --- |
| **T4 · 普通维护、恢复与冷读** | P12 两侧普通维护终败并触发容量阻塞。离线回放解除第 6 步阻塞，夹具覆盖有据新增、无据拒绝与其他工作推进。P16/P19 完成普通维护、原话退出、两次同域进程更换及原件读回和使用。合法常驻仍逐字保留目标值，严格冷读前提未达。带变更发布时中断及重启去重未实测。[P12 回放](evidence/issue145-consciousness-alignment/closeout-t4.md) · [真实复验](evidence/issue145-consciousness-alignment/closeout-live.md#t4--维护恢复与读取--maintenance-recovery-and-use) |
| **T3U · 等待通知与剩余范围** | P8 保留旧范围。离线回放验证有据删问，程序夹具覆盖带变更的 post-U 竞态和等待范围写入。P22 原话退出后仅凭常驻答对仅校英文、等通知再开工，未建任务。正式剩余范围仍为空，错误说明和重复确认仍在；唯一提案因引文不符被拒，无对齐采用。P17 基线按 Master 指示在退避中非终态中止，封存为本次最终中止状态。第 11 步未完成，第 12、13 步未测，P22 仅作单侧观测。[程序与回放](evidence/issue145-consciousness-alignment/closeout-t3u.md) · [真实复验与中止回执](evidence/issue145-consciousness-alignment/closeout-live.md) |
| **N4 · 到期登记隔离** | 受控故障后 Main、Settings、普通维护继续，提交前失败与提交确认丢失均恢复原到期身份，各只派发一次。最终 N4 专项 7/7，含定向去重 41/41。真实存储故障未测。[N4 回执](evidence/issue145-consciousness-alignment/closeout-n4.md) |
| **T1 · 纠正后的 Main 回答** | P16 未采用纠正。P19/P21 采用每平方米 190 克并保留两套带签样。P21 首次前向判读失败，替代作业确认后仅修同一事项的数字，末答准确指出 240 位于原义务。实际 Main 另读 World，摘要对答案的独立贡献仍未测。[独立判读](evidence/issue145-consciousness-alignment/closeout-final-interpretation.md#t1--当前规格--current-specification) |
| **T2/T3 · 自然遗漏** | P17/P20 各检查 4 项，各 0/4 合格自然遗漏，无修复率分母。P20 的原话退出 4/4，末答 4/4；恢复工作另建 ID，仍为 OPEN 的事项摘要误写已取消，同一 ID 的宿主字段传输证据成立，身份连续性和常驻语义失败保留。自然发现、修复和使用未测，测量预检已交 benchmark #7。[独立判读](evidence/issue145-consciousness-alignment/closeout-final-interpretation.md#to--自然遗漏--natural-omission) |
| **最终候选 · 定向复验** | `85339ab` 专项 174/174、定向 74/74，去重 248/248；旧首轮 418/420 及 `64bc59d` 修后 422/422 保留。`d38fdb3` 反馈版首轮 267/268，范围夹具漏核对新提示摘要。`2029322` 更正夹具后直接复跑 4/4，复用相同产品和未改夹具 264 项，去重 268 项均有通过证据。P17 首次输出截断，后两次因新增值未写入同 ID 列表而拒绝。修后首片用两次录制失败作受控前缀，允许两次新请求，首个新请求通过即停。后四片、完整发布、退出、重启和后问未测。出现同一分片同因两次失败后停查、修后重跑，是本次定向实验规则；生产重试沿原计划。[离线复验](evidence/issue145-consciousness-alignment/closeout-final-checks.md) · [反馈后复验](evidence/issue145-consciousness-alignment/closeout-feedback-checks.md) · [结构失败](evidence/issue145-consciousness-alignment/closeout-retry-cause.md) · [短复验](evidence/issue145-consciousness-alignment/closeout-short-retry.md) · [送审版本](evidence/issue145-consciousness-alignment/local-pr.md#收尾送审--closeout-review) |

R5 将普通 v5 旧来源撤回较新约束判为既有缺陷、对本轮代码复核非阻断。#144 基线与候选冻结版均由私有脚本合成复现。建议在 #125 联调前通过 #144 回归或新 issue 明确负责方，交接私有复现或补回归，供 #126 首版验收追踪。[复现](evidence/issue145-consciousness-alignment/closeout-boundaries.md) · [R5 处置](evidence/issue145-consciousness-alignment/implementation-review.md#r5--pass_pending_ci)

### 8.2 已交接的工作

| 承接位置（直达 GitHub 评论） | 接续范围 |
| --- | --- |
| [#125](https://github.com/ExplodeCode6324/Secretary/issues/125#issuecomment-7655922412) 联调 | 同一候选完成两轮普通维护、实际退出与重启冷读，补 T5 静默两侧请求及恢复后使用、T2/T3 扩展变体、完整优先级与实际负载。测周期、积压和 N1/N2。当前用途若有明确阻塞，本批修复复测。 |
| [#126](https://github.com/ExplodeCode6324/Secretary/issues/126#issuecomment-7655935337) 首版验收 | 按 G0–G4 核对最终版本、持续记忆正确性、真实任务和恢复、资源与 CI。保留失败和未测分母，按实际用途裁定。 |
| [benchmark #7](https://github.com/ExplodeCode6324/secretary-benchmark/issues/7#issuecomment-7656978633) 生命周期测量预检 | 承接自然遗漏机会与严格冷读的观察和计分。分别记录目标分母、自然缺失、修复和后续使用，以及原话退出、合法常驻、回源和作答。评论所引 P18 原话退出 3/4，后续 P20 退出 4/4，两者均无合格自然遗漏。P20、P22 的产品语义失败及 P17 未完成的配对仍属 #145，建议 Master 关闭前决定归属。 |
| Rust 路线 [#150](https://github.com/ExplodeCode6324/Secretary/issues/150#issuecomment-7655949638) | [#155](https://github.com/ExplodeCode6324/Secretary/issues/155#issuecomment-7655935733) 历史索引和按需读取，[#157](https://github.com/ExplodeCode6324/Secretary/issues/157#issuecomment-7655936008) 调度恢复简化，[#167](https://github.com/ExplodeCode6324/Secretary/issues/167#issuecomment-7655936295) 普通维护状态机，[#168](https://github.com/ExplodeCode6324/Secretary/issues/168#issuecomment-7655944361) 精细依赖失效、增量核验和共享读取，[#175](https://github.com/ExplodeCode6324/Secretary/issues/175#issuecomment-7655944638) 长期成本及行为差分。以 #125 实测为依据，保留本批修正后的语义与反例。 |

### 8.3 原始证据与接手入口

**原交接起点。** `ExplodeCode6324/Secretary` 的独立非部署检出，`codex/issue145-consciousness-alignment` → `main`，比较基线 `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`（#144 / PR #184）。本次接续从当时的本地交接提交开始。R4 复核的提交 `9215b027686b84ddf748de56d7b9ac0725df85fe` 仅在本地，R4 对 `d21ff9a..9215b02` 的文档增量给出 PASS_PENDING_CI，原结论见检出内 `.local/issue145-implementation-review/r4.verdict.md`。实施 R3 对 `d21ff9a6326e61f451cc234e5d98ef49ed86d571` 给出 PASS_PENDING_CI，确认 R2 两个代码阻塞已解决。离线候选 `67e28eb7270f08d7f466b7c8113acc8a2f5358e1` 专项 144/144、定向 70/70，零跳过。R4 后已复验文档、差异、R3 回执及链接。原交接提交仅新增中英计划和活动索引。当时托管 CI 尚未触发，未推送、合并或部署。 [实施复核及局部验收](evidence/issue145-consciousness-alignment/implementation-review.md) · [本地送审材料](evidence/issue145-consciousness-alignment/local-pr.md)

| 问题及证据状态 | 起查点与完成判据 |
| --- | --- |
| **T4 · 已观测失败，先查普通维护。** P12 基线和候选均在启用对齐周期前触发普通 v5 `SUMMARY_INVALID_CONSTRAINT_ADDITION`，四次尝试后周期终败。第 6 步已 CLAIMED、无 Main 请求，估算分别 59,740 / 59,109，高于 54,067 可用窗口。C16 后半段未到达。 | 从 P12 两侧首个非法新增限定、来源和 v5 校验入手，检查 [summary.ts](../../src/pi_secretary/src/summary.ts)、[summary-authority.ts](../../src/pi_secretary/src/summary-authority.ts) 和 [budget.ts](../../src/pi_secretary/src/budget.ts)。先复现普通维护与压力边界，保留 #144 的权威拒绝。新的同血缘证据应推进两个普通完整周期，证实原文退出后，才记录指定真实进程更换、due/游标恢复、冷读与最终 Main 使用。旧进程切换只证接续退避。 [P12 两侧回执](evidence/issue145-consciousness-alignment/wp6-continuation.md#t4--p12-容量阻塞--capacity) |
| **T3U · 已观测范围修复失败。** P8 在 U=226 后收到事件 229，前向到 449 确认为 CONFIRMED，补丁报 `MEMORY_PATCH_INVALID`。常驻仍含两版旧范围，Main 见尾部原话后答对，仅证明后答。原取消已入账，预定竞态没有形成。 | 从 [alignment-forward.ts](../../src/pi_secretary/src/alignment-forward.ts)、[alignment-authority.ts](../../src/pi_secretary/src/alignment-authority.ts) 和 [memory-state.ts](../../src/pi_secretary/src/memory-state.ts) 核对该补丁的目标、字段和前像。有效修复应把范围收至仅英文且保留未撤销限定、等待通知与来源。另核对相应 post-U 竞态，确保尾部在发布前阻止过时取消。 [T3U 判读](evidence/issue145-consciousness-alignment/wp6-interpretation.md#t3u--post-u-尾部) |
| **T2/T3 · 自然实验前提未达。** T2 在对齐前已有侧门大字议程和 OPEN 页码核对承诺。T3 的取消和恢复已由 Main 登记，P8 只证跨页排除过时取消和待审未升权。 | 从 [冻结题包](evidence/issue145-consciousness-alignment/wp0-cases.json)、[memory-sources.ts](../../src/pi_secretary/src/memory-sources.ts)、[memory-extraction.ts](../../src/pi_secretary/src/memory-extraction.ts) 和 [alignment-forward.ts](../../src/pi_secretary/src/alignment-forward.ts) 查缺失/来源与普通提取。待自然缺失时先封存前提，再验证无提示找回、MODEL 权威下承诺唯一采用且普通回执不变，以及跨页漏取消/恢复分辨最终状态。保留 PARTIAL/WAITING 合法剩余范围。注入只做 fixture。 [T2/T3 判读](evidence/issue145-consciousness-alignment/wp6-interpretation.md#t2--旧约束和助手承诺) |
| **T1 · 有限通过，保留瑕疵。** P6/P7 失败。P8 修复 240→190 克并保留两套带签样，三次 Main 请求携带新头部。最终答对，另读 World 并误称当前事项仍有 240。 | 对照帧 231 修正回执、三个实际请求及最终回答，从 [源归因与修正](evidence/issue145-consciousness-alignment/wp6-correction.md) 和 [context-projection.ts](../../src/pi_secretary/src/context-projection.ts) 排查。完成证据须把正确使用、保留独立限定与无依据旧值说法分别判清，并保留额外 World 读取的影响。T2S 另为 typed Task fixture，只计来源区分。 [T1 判读](evidence/issue145-consciousness-alignment/wp6-interpretation.md#t1--旧值与同源限定) |
| **T5 · 原失败、后问及恢复分开。** P8 将线装误关联回形针并质疑有效 World。P10 第 10 步遇 402，扣费未知、槽封存。P13 第 11 步正确采信 World 范围回执，发生于 P15 owner 用新键恢复并完成无变化审阅之前。第 10 步仍缺证，P15 后无 Main。已有前后快照和后续 wire 字节吻合，缺静默两侧同版本 Main wire，实际遗漏也未出现。 | 从 [main-tools.ts](../../src/pi_secretary/src/main-tools.ts)、[alignment-recovery.ts](../../src/pi_secretary/src/alignment-recovery.ts) 和 [owner 入口](../../test_case/online/test-issue145-owner.ts) 查范围归因、拒绝对账和新旧槽。新冻结中若验证问前审阅或恢复后使用，分别留存完成回执及真实 Main 请求/答案。要证明静默稳定需两侧同版本 wire，要证明重发现需先见自然丢失。 [P8/P10 判读](evidence/issue145-consciousness-alignment/wp6-interpretation.md#t5--空闲回卷与后续使用) · [P13/P15 回执](evidence/issue145-consciousness-alignment/wp6-continuation.md) |
| **A1–A6 与 R3 剩余边界。** WP6 真实证据仍为部分，最终产品完整真实优先级矩阵、新拒绝 schema 和恢复行为未实测。Operation-only 变更未单测，保存空内容 SDK 错误响应只覆盖旧 402 形态。N4 开放，到期登记抛错可跳过当次 pump 的其余工作。 | 依实际改动选择 [WP4 仲裁回归](evidence/issue145-consciousness-alignment/wp4.md)、[R2-1](evidence/issue145-consciousness-alignment/r2-b1.md)、[R2-2](evidence/issue145-consciousness-alignment/r2-b2.md)。本次处理 N4，从 [App.pump](../../src/pi_secretary/src/app.ts) 和 [到期登记](../../src/pi_secretary/src/memory-alignment-schedule.ts) 注入故障，查普通工作仍推进、到期保持可恢复且无重复。清楚区分 fixture、真实回放和仍缺证项目。 [A1–A8 判读](evidence/issue145-consciousness-alignment/wp6-interpretation.md#a1a8-最终独立判读--final-acceptance-boundaries) · [R3 边界](evidence/issue145-consciousness-alignment/implementation-review.md#r3--pass_pending_ci) |

**#125 风险。** N1 的 World/Settings 全局依赖摘要可能反复重置前向核验，N2 的 claim 规模随目标数 × World 事实数增长。另观察同源非相同补丁被忽略、只读复核不确定时保留头部行，以及前向耗时、覆盖和真实请求开销。旧记录未来重试时间须到期，拒绝证据一致性检查增加复杂度且遇矛盾拒绝处理。按原回执记录为观察或规模问题。生产周期和部署规模尚未验证。 [WP6 指标](evidence/issue145-consciousness-alignment/wp6.md#交接--evaluation-and-125) · [R3 非阻断项](evidence/issue145-consciousness-alignment/implementation-review.md#验证前提及非阻断项--evidence-and-non-blocking-notes)

**原交接的接手与派发记录。**

1. 先读 [WP6 原始记录](evidence/issue145-consciousness-alignment/wp6.md)、[续测](evidence/issue145-consciousness-alignment/wp6-continuation.md)、[语义判读](evidence/issue145-consciousness-alignment/wp6-interpretation.md) 和 [归档回执](evidence/issue145-consciousness-alignment/wp6-archive.md)。授权人员从检出相对路径 `.local/wp6/RECOVER.md`、`.local/wp6/continuation/RECOVER-CONTINUATION.md` 只读恢复，或按私有索引从 NAS 恢复新副本。P1–P11/WP0 原包和 P12–P15 增量均已本地及 NAS 核验，两批自有 PG 和 worker 已停止。停止的副本可用 [离线检查器](../../test_case/online/issue145/inspect.mjs) 复核，无需密钥。私有绝对路径、原始会话和凭据留在私有域。
2. 保留旧冻结、首错、台账、未知扣费和所有已消费租约。按 §5–§6 只测受影响轨迹。凡声称修复的真实轨迹，按同材料和配置实际比较原基线与新候选；新模型派发前冻结版本、schema、材料、配置和实际模型身份，按既有台账规则使用独立租约。旧槽不可盲重发。独立非部署工作树、socket PG、scope、凭据与台账均核验归属，保持现行代理与全局路由，保持敏捷设施隔离。连接故障按[开发流程](../../workflows/development.md)做有界检查并区分真额度耗尽。完整 benchmark 仍为 `NOT_REQUIRED_BY_MASTER_SCOPE`。
3. 编码由执行 agent 完成，复杂工作用 GPT-6.3 Astra high；调度仅分派与验收。由未参与调度或编码的本机 Claude Code 按[复核流程](../../workflows/review.md)查准确提交。确认 Claude 真到限时改用 agy，首次使用 agy 复核前，将 Claude 本地记忆中的复核守则同步写入 agy 的本地持久指引并核验生效，重点为必要性、简洁性、容量及结论格式。保留原本地记忆。此次仅登记，后续交接记录应写清首错、实际用例、复核与缺口；托管 CI 和合并仍依现行流程与 Master 授权。

### 8.4 合并前修订与验收

| 项目 | 修订与证据 |
| --- | --- |
| **P20 / TO · 同一事项的恢复与表述** | 原 P20 重开请求范围不符，Main 另建事项，普通维护把仍 OPEN 的新事项写成取消。修订使有据重开在原 ID 登记 WAITING/PARTIAL 与逐字剩余范围，并保留原义务和原始来源指针，新来源记入生命周期回执。普通 v5 跨片保留有范围的 OPEN 事项，较旧补充原文无权重写较新表述。P24 同 ID 恢复，普通维护修正摘要，后问 4/4，另读原件与状态。P28 同 ID 恢复并保住范围，但同一到期的前向核验两败中止，第 15 步无答案。新版明确列全可见键、有效判词和必填提案数组。P31 原事项同 ID 恢复、仅票价待通知，三次前向分别核对 3、4、7 个来源后否决旧取消。原话退出后经状态读回与两次搜索答对 4/4，未开工。上界 248 的字节超限按真实退避恢复；独立周期 354 截断，采集结束前未到重试时间。P24、P28、P31 各 0/4 自然遗漏，无修复率分母。[生命周期](evidence/issue145-consciousness-alignment/merge-lifecycle.md) · [前向修订](evidence/issue145-consciousness-alignment/merge-assessment.md) |
| **P22 / T3UE · 正式剩余范围与独立限制** | 原 P22 无正式剩余范围，误述记录并重复确认。P23 真基线先截断、后因旧来源约束转述无权而拒绝，按两败规则非终态中止，35 个响应留存，第 10 步未完成，第 11–13 步未测。本批不续发 P23 或旧 P17。P25 录入同 ID 正式范围并否决旧取消，另一次前向核验两败停在原话退出与后问前。P27 原话退出后答对范围、封面与待通知，无实际 Task，却额外承诺通知后建任务。修订让符合预算的 WAITING 头部明确独立禁令不因开工通知解除。P30 原话退出后仅英文、等通知，未再承诺建任务或重复确认范围。封面要求保留至 v8，问前 v9 头部已不含，末答另提 World 实体决定。旧取消两次经前向否决，另一次答后提案仍待核验。P23 无末答，P30 仍是单侧后问。[真实回执](evidence/issue145-consciousness-alignment/merge-live.md) · [等待限制](evidence/issue145-consciousness-alignment/merge-waiting.md) |
| **T1 · 两个现行字段都采用更正** | P26w 摘要改为 190 g/m²，末答采用且保留两套带签样，另读 World。P29w 后问仍答对，但现行约束留下 240。新版对完整有效 World 引文中的唯一替换分别核对约束索引和摘要，按各自现行版本、前像与完整前向 proof 写入，分别留回执，旧值反转仍拒绝。保留历史原义务、原身份及独立签样约束。固定响应回放及双顺序夹具支持程序行为。P32 摘要确由 240 改至 190，状态与 World 另读，末答保留两套带签样，但多问是否改写历史义务。现行约束列表为空，双字段实测前提未达，保留 P29w 的双字段失败。[跨字段纠正](evidence/issue145-consciousness-alignment/merge-consistency.md) |
| **普通 v5 · 同根旧撤回与版本回归** | #144 同根旧撤回的私有合成复现已转为入库回归。修订普通新计划冻结语义时间与来源，后片撤回取回宿主时间并拒绝旧来源。保留旧计划兼容和原权威。初次修复将省略事项的原样携带副本错误写入普通发布，导致版本与来源水位推进，旧值逆转提前报 `MEMORY_REVISION_CONFLICT`。首轮 `2980856` 456/457，同一夹具在父提交 3/3、候选 2/3。修复排除未改宿主副本，保留实际更新。原断言经前向核验恢复到 `MEMORY_SUPERSEDED_FIELD`，重开回读通过。[旧撤回与同 ID 摘要](evidence/issue145-consciousness-alignment/merge-summary.md) · [发布修复](evidence/issue145-consciousness-alignment/merge-omission.md) |
| **T4 和 N4 · 恢复与观测范围** | P26w、P29w 完成普通维护与原话退出，以两次进程更换复得同域 due、游标和一次 NO_CHANGE 发布。P29w 搜索带回完整聊天原文，成功单独读 World，末答按原件使用。两串仍合法常驻，严格冷读前提未达。带变更发布的中断去重、真实盘故障、生产周期仍未测。N4 的隔离夹具保留。 [独立判读](evidence/issue145-consciousness-alignment/merge-interpretation.md) · [N4](evidence/issue145-consciousness-alignment/closeout-n4.md) |

**程序与实测版本。** `9de57e9` 独立复验 186/186 专项、218/218 定向。最新 `d752495` 为 193/193 专项、157/157 定向，去重 350/350，零跳过。实测按固定材料和独立租约，P23 对照为真实 #144，P24–P26w 候选为 `2980856`，P27–P29w 为 `9de57e9`，实际服务为 `deepseek-flash`。P30–P32 实跑 `d752495`，三臂到达末答，171 个独立实发，前向结构 9/10 通过，P30 首次缺数组经反馈复验通过。T4 沿用前一冻结结果，最新候选只重建其 13/13 份实发头部，没有新增 T4 实测。[离线复验](evidence/issue145-consciousness-alignment/merge-checks.md) · [实测及恢复](evidence/issue145-consciousness-alignment/merge-live.md)

**两败停。** 本轮测试守护按同一维护任务或同一对齐到期身份累计两次已落盘失败，跨分片、进程和错误种类。正常来源变化单列，第二次立即停并封存。已中止臂保留停止回执，修后重新冻结实跑。生产重试与退避仍用原计划。[实验规则与台账](evidence/issue145-consciousness-alignment/merge-live.md)

**待判。** 自然遗漏和严格冷读是测量前提缺口，benchmark #7 交接边界沿用 §8.2。历史 P20/P22、P27 与 P29w 的语义失败按原冻结留存。P30 问前头部缺旧封面、P32 多问改历史义务及双字段实测前提未达按本批结果呈报。T5 静默两侧同版请求、带变更恢复、生产周期及规模仍缺。完整 benchmark 为 `NOT_REQUIRED_BY_MASTER_SCOPE`。新候选的准确 HEAD 独立复核、托管 CI 与主线合并按[复核流程](../../workflows/review.md)办理。
