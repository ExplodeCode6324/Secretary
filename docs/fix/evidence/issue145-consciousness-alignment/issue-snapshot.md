# Issue #145 source snapshot / 需求快照

Read-only snapshot / 只读快照：2026-12-12. https://github.com/ExplodeCode6324/Secretary/issues/145

State: open; updated_at: 2026-12-10T04:41:59Z; title: [记忆][P1] Consciousness 固定周期双向对齐与历史遗漏修复

Baseline: `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`. This records the live issue, not implementation or acceptance. / 本文记录实时需求，不是实施或验收结果。

[Plan / 计划](../../fix_20261212_issue145_consciousness_alignment.en.md)

---

总跟踪 #119。#122 已按 E2 技术验证范围收口，本项在现有串行维护设施上交付 **固定、可配置周期触发的 consciousness 双向对齐**。本项按 #119 串行队列，在 #123、#124、#147 和 #144 的限定范围验收后实施。依赖 #144 的双源读取及独立范围枚举、#124 的稳定身份／真实活动／当前事件增量入口、#147 的完整周期提交和退出恢复，以及 #123 的请求组织与只读观察合同；Main World 变更沿 #146 的独立准入。

本项进入 #126 首版候选；完成后按 #119 继续后续 Task 闭环与集成检查。#125 承接相关业务时间、实际负载和恢复验证。**实际记忆效果与任务可用性优先，token 成本不作为减少双源覆盖、原文读取或对齐工作的理由。** 不以减少 token、调用次数或提高缓存命中率决定是否执行已到期对齐。

## 目标与现有基础

现有维护已能在空闲或安全边界，把旧摘要与新增主会话来源整理为新 consciousness，并与运行任务及承诺账本配合。本项增加独立的语义校准：从 consciousness 检查依据与状态，同时从 **World 和原始 Log** 发现应保留而漏掉的信息。重复整理旧摘要无法独立证明其完整性，已处理的摘要覆盖水位也不等于重要信息已经正确保留。

对齐目标是让当前工作所需的事实、有效约束、决定、未完成义务和必要来源保持正确、可找回。历史细节按当前用途决定进入工作记忆、保留来源指针或留在可检索历史中，避免把所有历史永久堆进 consciousness。

首版检查范围包括**当前主会话的既有历史，以及活跃 scope/task 所需的 World 事实和关联原始 Log**；包含已退出上下文、尚未进入 World/consciousness 且此后没有新事件提示的旧片段。实施计划固定可核对的来源边界与推进规则，允许分段完成，不能把范围偷换成最近增量或摘要已有主题。其他会话和更广归档覆盖按 #130 的实际需要扩展。

## 1. 固定周期与无新输入时的工作

- 周期通过运行配置确定并持久保留其生效版本和调度进度。**到期即产生对齐工作**，不以新增轮次、变更数量、相似度、token 用量或其他自适应阈值替代固定周期触发。具体周期按实际部署验证后配置，本需求不预设数值。
- 没有新输入时仍检查既有有效数据，并继续审阅选定的原始历史片段。新变更可以决定本轮优先处理的来源，但不能成为是否执行的前提。
- 对齐在 Main 和普通维护允许的空闲/安全边界串行推进。周期到期时若已有同类工作，合并尚未开始的重复触发，保留最初待办及未完成进度；不因错过多个周期创建并行任务或重放相同工作风暴。
- 每次到期不要求全库扫描。持久保存选定来源范围、快照边界、处理位置和待续部分；按固定规则或可解释的轮转继续审阅历史，使无新增信息时也能逐步发现旧遗漏。新的交互到来可在可靠的分段边界让出执行，随后按保存进度恢复，不能为了赶周期丢弃未完成工作。

## 2. 两个检查方向共同覆盖 World 与原始 Log

**从 consciousness 出发检查正确性：**对照事项所依赖的 World 事实、原始来源、Task 当前状态及承诺账本，检查是否存在过时值、遗漏限定条件、错误合并、被替代结论、来源权威变化、已完成事项复活或未完成义务误消失。需要原话和语境时读回 Log，不能只比较两份派生摘要。

**从来源出发检查遗漏：**从 World 的相关既有有效事实，以及按时间/序列等规则列举的原始 Log 片段形成候选，核查是否有当前工作需要而 consciousness 未承接的事实、约束、决定或义务。原始历史的选择必须具有独立于 consciousness 内容和关键词的入口；近期变更、当前事项和长期历史轮转可以共同决定检查次序。

两个方向都保留“已核对范围”和“仍未核对范围”。新事实为零、摘要未变化或某次抽查未见问题，不代表全部历史已校准。对齐游标/覆盖与普通摘要的 `covered_event_sequence`、检索索引水位分别记录，不能互相冒充。

## 3. 有依据的修正与权威边界

周期对齐属于 Main/Core 宿主记忆维护，沿独立合法路径读取和提交，不把普通 Task 或外部执行器授予 World 能力。#146 的 Task default/strict 两模式隔离同样适用；Task 提供有来源回传，Main/维护决定其采用与记录。宿主读取待审候选用于核验时保留候选身份，不能把它混进有效 World 或通过反复摘要提升为已确认事实。

每个修正应能够关联原始事件或权威状态、适用范围与时点，并说明对当前事项的影响。可修正 consciousness 的过时表述、补回有效限制或必要来源、保留明确的未决冲突；与当前工作无关的冷历史继续可检索，不因被审阅而自动升级为常驻内容。

- 同一事项保留 #124 建立的稳定身份。真实活动时间只随相关输入或任务进展变化；检查、复述、重新摘要和读取历史都不是新的活动或支持证据。
- 保留 Master 原话/纠正、模型推断、Task 回传与第三方资料的来源类别及权威差异；保留有效期、观察时点、撤回、替代和限定条件。不能仅按最新更新时间解决冲突，也不能通过互相重复使推断变成事实。
- OPEN 承诺由独立账本保护，Task 完成／取消由其现有权威状态决定。发现 Main 当时漏更新的事项／承诺时复用 #124 的同一个有来源增量入口，绑定真实旧事件、当前目标版本和幂等身份；不由对齐另设一套状态权威。World 变更走 #146 的 Main 独立准入：明确原话／纠正依政策处理，推断／第三方／未决冲突保留来源和候选／待审状态。Task 变更仍走 Task 领域路径，不能以摘要对账名义直接伪造完成或授权。
- 确认无须修改时保存可解释的审阅范围与进度即可，不因检查时间、计数或记录 revision 变化重写模型可见 consciousness，也不制造新活动。存在真实纠正时及时生效，不能为缓存推迟。保留修正前版本和来源，原始 journal/CAS 不变；撤回或被替代事实不得由旧片段重新复活。

## 4. 串行提交与恢复

复用 #147 已交付的冻结来源、持久候选、阶段保存、完整周期发布和 journal/CAS 提交机制，并复用 #124 的事件增量与当前权威状态校验。开始时记录 consciousness 基础 revision、所读 World/Task/承诺状态与来源边界；提交时校验相关依赖仍然适用。出现新输入、事实纠正或状态变化导致候选过时时，保留进度和诊断，重新读取受影响来源后继续，不能覆盖更新后的事实。

摘要、承诺提取、对齐与原文退出保持明确关联和各自回执；普通维护按 #147 的完整处理覆盖与退出资格，结合索引、Input 和工具／活跃尾部要求退出。对齐完成不自动授权原文退出，也不将普通摘要的一个阶段或单次检查记成完整维护／独立审计。涉及修正时通过统一增量及提交入口发布，待审 World 候选独立保留。Settings、新 Master 限制与当前输入的合法生效不被失败提取永久拖住；调度、已完成分段和待续范围跨进程恢复。

不因周期到期并发改写同一 consciousness，不因失败或重启重置来源身份和已有真实活动时间。实际请求容量、输出/工具余量、分页/分段及无进展故障保护继续使用；**不设置累计 token、调用次数、费用或整场耗时上限来截断正常对齐**。无法继续的具体故障显式记录并按既有恢复机制处理。

## 5. 请求组织、观察与文档

沿 #123 的稳定请求组织规则使用 #144 提供的动态材料，保持实际 source refs、来源身份、工具组与权限语义。定期检查照常执行；没有语义变化时只保存诊断和审阅进度，模型可见文本保持稳定。必要补漏、纠正、撤回和原文访问及时发生，不能以缓存指标削减工作。

扩充 #123 的版本化只读诊断合同，记录周期到期／合并触发、所读来源范围与独立审阅游标、候选基础版本、发现／读回／判断／修正、无变化结果、待审分流、STALE／恢复及后续提交引用。普通维护覆盖、独立对齐覆盖和索引水位分开呈现；缺失观察不替换成零，查询不触发新对齐。

同步受影响中英文现行对齐、状态更新、维护／观察接口说明及测试入口，执行 #146 首工作包建立的文档语言和归档规则。每项收尾更新活动索引，#126 后续全批归档不反向阻塞本项。

## 6. 效果验证与验收

复用 #122 的相关 M2/M3/M5/M6/C16 原始轨迹和首次结果，在自然维护过程中形成需要纠正的情境；直接修改记忆制造错误仅用于诊断，不替代正常路径的语义证据。重点核对对齐实际修复了什么，以及后续 Main 回答/行动是否正确使用。

- [ ] 配置周期确实触发工作；没有新增输入时仍核查既有 World 和原始 Log，并继续独立历史审阅进度。忙碌、重复到期、失败和重启不会造成并发整理、进度丢失或重复风暴。
- [ ] 能修正 consciousness 中与权威来源不符的内容，也能从当前主会话既有历史、活跃 scope/task 关联原文中独立找回遗漏，包括已退出上下文且没有新事件提示的旧片段；仅检查最近增量或旧摘要所列主题不足以通过。
- [ ] 对齐后有效旧约束和未完成承诺保持，历史纠正正确生效；完成／取消、撤回／替代事实不复活，推断和待审候选不升级为事实。漏掉的事项状态通过 #124 同一入口修复，被检查但无真实进展的身份与活动时间保持。
- [ ] 无差异对齐保存审阅进度而不改模型可见文本；真实变化不为缓存延迟；#123 观察接口能核对周期、来源、覆盖、候选、分流与提交，查询无推进副作用。
- [ ] World 与原始 Log 均有实际读取及使用证据；发现、读回、判断、修正及后续使用可以分开核对。未检查部分和无法裁定的冲突明确保留。
- [ ] 源状态或 consciousness revision 变化时正确拒绝过时候选并恢复；验证受影响的 Settings、原文退出、提取失败和跨进程恢复路径。
- [ ] 本项的周期、交互让出、维护推进及恢复已有针对性结果，向后继 #125 交付版本、配置、来源边界与记录，供其在整合候选和代表性历史规模下集中检查。#125/#126 后续集成验收不反向阻塞本项限定范围收口；真实经过时间和受控业务时间分别记录。
- [ ] online 语义结果与程序 fixtures 分开，保留修复前失败和修复后结果，受影响中英文现行文档与诊断合同同步。只重跑受影响轨迹，不自动扩成全库全场景验证、全系统比较或新的模型排名。

完成本期对齐能力及其相关效果、恢复验证后提交验收。每轮全库扫描、向量检索、全面记忆策略消融、专用维护模型研究和长期规模矩阵按 #130 的具体条件另行领取。实现保持模型中立，后续模型更换不构成本项前置。

## English

Parent #119. #122 has closed as E2 technical validation; add bidirectional consciousness alignment on a fixed configurable period. Follow #119's serial queue after scoped acceptance of #123, #124, #147 and #144. Depend on #144's World/Log reads and independent enumeration, #124's event-driven identity/activity/commitment update path, #147's complete-cycle publication/recovery, and #123's request/diagnostic contract. World changes use #146's independent Main admission. Selected Task delivery work follows in #119's queue; #125 then checks the integrated candidate, and #126 consolidates first-use acceptance.

The first scope covers the current main conversation's existing history plus relevant World facts and original Log associated with active scopes/tasks, including old segments that left context and were never captured in World/consciousness. Declare source boundaries and progression; do not narrow them to recent deltas or already-summarized topics. Other conversations and wider archives remain conditional expansion.

Every configured due time schedules work, including periods with no new input. Do not substitute turn counts, change volumes, token levels or adaptive thresholds for periodic triggering. Run serially at existing safe boundaries, coalesce unstarted duplicate triggers, preserve unfinished progress and yield to new interaction at durable segment boundaries. A full database scan on every tick is not required. Persist source-selection boundaries and an independent audit cursor so older material remains reviewable without consciousness-derived keywords. Keep audit coverage separate from summary and search-index watermarks.

Check consciousness claims against World, original Log, Task state and the commitment ledger; independently inspect valid stored facts and enumerated historical segments for omissions. Read original wording where needed. Repair only with attributable evidence, scope and time semantics; preserve unresolved conflicts and retain cold information through retrieval or useful pointers. Reviewed material does not automatically become resident memory.

Periodic reconciliation is a Main/Core host-maintenance responsibility with independent lawful source/commit access. It does not grant World capabilities to ordinary default/strict Tasks or external executors; attributable Task results are evaluated by Main/maintenance.

Preserve stable item IDs, genuine activity times, source authority, effective dates, corrections and open obligations. Rewriting or auditing adds neither activity nor independent evidence. Repair missed item/commitment updates through #124's same source-backed delta entry, retaining original source time, current target revision and idempotency rather than introducing another authority. World changes follow #146's independent Main admission; inferred, third-party or unresolved candidates retain their provenance and pending status. Task changes retain Task-domain authority. Pending World data never becomes committed fact through repetition, and withdrawn/superseded facts must not revive. Reuse #147's staged persistence, complete-cycle publication and exit-eligibility contract. Freeze sources and relevant current-state revisions, reject stale candidates, resume successful progress and retain journal/CAS history. Alignment does not itself certify ordinary processing coverage or authorize raw-input exit; index, Input and protected-tail/tool-group requirements remain applicable. Preserve independent Settings/new-Master-restriction application and Main progress during failed extraction.

Follow #123's stable final-request organization while using #144 sources. Periodic checks continue even without new input or cache benefit. A no-change check records review progress without rewriting model-visible memory from bookkeeping revisions; genuine corrections and source reads are never delayed for cache. Extend the versioned read-only diagnostics with due/coalesced triggers, source and audit ranges, candidate dependencies, discovery/read/judgment/correction, no-change and pending routing, stale/recovery and commit references. Audit, ordinary-maintenance and index watermarks stay distinct; unknown observation remains explicit and reads do not trigger work.

Reuse applicable #122 trajectories and first results. Verify both correction and independently discovered omissions, including no-new-input periods, original-Log usage, retained constraints/obligations, no revival or authority inflation, stale candidates, Settings, source exit and restart. Evaluate both maintenance output and subsequent Main behavior with online evidence; use fixtures for scheduling and persistence. Run affected regression and hand versioned configuration/source/progress evidence to the later #125 deployment checks feeding #126. Those later integration issues do not block this issue's scoped closure. Update affected current Chinese/English documents, unified update/maintenance/diagnostic contracts and activity indexes under #146's first documentation package; #126 batch archival is later.

Prioritize actual effect over token cost; do not cut necessary dual-source coverage, original reading or reconciliation to reduce tokens. Retain real request-capacity reserves, paging, resumable segmentation and no-progress fault protection without cumulative token, call, financial or total-duration cutoffs. Full per-tick scans, vectors, broad ablations, maintenance-model studies and long-horizon matrices remain conditional #130 work. Model migration is not a prerequisite.
