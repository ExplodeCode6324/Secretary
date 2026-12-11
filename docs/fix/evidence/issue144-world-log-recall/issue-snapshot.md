# Issue #144 snapshot

Fetched 2026-12-12 (Asia/Hong_Kong). Source: https://github.com/ExplodeCode6324/Secretary/issues/144

总跟踪 #119。#122 已按 E2 技术验证范围收口，本项交付同时覆盖 **World 当前事实与原始 Log** 的来源访问和词汇召回能力，供 Main 的按需／自动召回、Consciousness 日常整理及 #145 的固定周期对齐实际使用。本项按 #119 的串行队列，在 #146 独立权限、#123 容量／请求组织／观察基础、#124 事件驱动身份／状态和 #147 完整维护周期之后实施；完成后进入 #145。复用已稳定的维护路径，普通维护实际接入 World/原始 Log 时复用 #147 的周期、阶段、完整提交和退出资格，补齐受影响的合并、退出与恢复回归。本项进入 #126 首版候选。

## 目标与现有基础

让 Secretary 在需要既往事实、决定、约束和原话时能够找到合适来源，并把来源正确用于回答和行动。**召回与整理都必须实际接入 World 和原始 Log；效果优先，token 成本不作为裁剪必要来源或处理过程的理由。** 评价依据是任务效果、有效信息保持与纠正能力，调用次数和累计 token 不代替验收。

当前历史日志检索采用 PostgreSQL `pg_trgm` 索引支持的整串 `ILIKE` 子串匹配，按事件时间倒序；World 已有实体别名、中文双字片段、来源和时效处理的词汇召回。仓库中的 World profile 默认 `on`、World recall 默认 `shadow`，实际实例是否注入应读取其有效配置和请求记录确认。复用这些设施与原始 journal/CAS，不另建一套事实权威或存储体系。

## 1. World 与原始 Log 的来源访问

本项 World/Log 访问入口属于 Main 和宿主记忆维护职责。按 #146，Task 的 default/strict 模式都不获得这些 World 工具、底层凭据或任意查询代理；Main/Core 可按任务选择必要材料交付，Task 回传保持来源身份。读取后需要记录、纠正或撤回 World 时沿 #146 的 Main 独立准入；诊断接口与召回入口不能成为 Task 绕过隔离的代理。

- 通过清晰的来源选择和返回结构覆盖 World 当前事实、合法历史，以及原始 Log 中的输入、回复、任务回传等对应原文；仅有任务摘要或检索片段不足以代替必要原件。保留事件身份、实体/事项关联、source kind、时间、有效范围、替代/撤回和冲突信息。有效已提交事实、待审候选、失效／撤回来源分别返回其真实状态；默认当前事实召回不将候选当权威，按需查看候选时也不能混成已生效结论。
- 提供按时间或 journal 序列范围、事件类别及相关 scope/task **确定性分页列举来源**、再按稳定引用读取原文的能力。该入口允许维护程序发现尚未进入 consciousness 的历史内容，不能只依赖从现有摘要生成关键词再搜索。分页游标和来源边界应支持继续读取与重启恢复。
- Main 的按需／自动召回、Consciousness 日常整理和固定周期对齐共享来源语义与读取实现；按实际需要分别提供模型工具和内部入口。**本期须将普通维护实际接入 World 与原始 Log，能读取相关有效事实、当前原文及必要的旧原文，不能只交付一个供后继对齐调用的接口。** 每次来源选择按问题或维护需要进行，无须机械地每轮遍历两库；同一事实的身份、范围与状态保持一致。
- journal/CAS 与 Core 记录保持权威，PG 检索索引保持可重建。明确区分无命中、未配置、索引落后、部分结果、超时和来源不可用；返回已查询范围及继续读取信息。索引未追平或片段截短不能被表述为历史不存在。

## 2. 词汇召回与结果展开

- 优先改进现有词汇检索：查询规范化、短语与多词处理、实体名称/别名、中文处理、相关性排序，以及时间和来源过滤。原文精确匹配继续可用，避免改进语义宽度后丢失代码、编号、名称等精确查询能力。
- 结合现有数据与部署选择 PostgreSQL 全文检索、词汇索引或其组合；中文实际召回效果需要验证，不能仅以启用原生全文检索作为完成条件。本期不引入向量检索；若词汇方案仍存在明确语义缺口，保留失败例和原因交 #130 条件清单。
- 返回能说明命中内容及其来源的片段，并支持读回命中事件、必要相邻事件及同一事实的纠正/替代关系。对重复摘要、转述和原始来源去重或显式关联，避免多份派生文本挤掉关键原话或被误当成独立证据。
- 根据问题选择相关性、时点和来源，不能把最新文本自动视为最高权威；旧而有效的约束、被替代的历史值、模型推断与 Master 纠正分别保留其语义。

## 3. 自然触发与正确使用

调整 Main 的记忆工具说明及必要提示，使继续既有工作、引用此前决定、运用历史约束和核实可能变化的状态成为明确的检索判断依据。consciousness 看起来完整，不能替代对本次回答所依赖的既往细节作判断；当前请求中已有充分且有效依据时允许直接使用。

复用 World recall 的现有 `off/shadow/on` 配置及记录，明确候选实际采用的注入方式和依据。自动召回与模型主动查询都可提供来源，均需检查结果是否被正确理解和使用；不以每轮必查、固定调用次数或提高调用率作为通过要求。历史无命中时允许合理改写查询、放宽适当过滤并读回原文，连续无结果不应被升级为肯定的历史结论。

## 4. 请求组织、观察与文档

沿 #123 的实际请求组织合同接入自动召回和 profile／scope 材料：固定指令与动态检索数据分清，稳定排序和内容未变化时不因诊断计数／revision 重写模型前缀。记录实际注入的位置、来源及配置；不写死适配器不支持的消息布局，不改变真实历史、工具调用组和来源／权限语义。必要新事实、纠正和原文读取及时进入当前工作，不能为缓存省略召回或延期更新。

查询和回读复用 #124 的稳定事项身份与当前状态；普通维护采用 #147 的分阶段保存及完整周期提交，不能由检索成功直接宣布维护完成。对齐所需的增量更新入口和完整提交仍由 #124/#147 提供，本项不创建第二套状态写入器。

扩充 #123 的版本化只读观察合同：有效 recall 配置、触发／未触发、查询来源与范围、命中、原文展开、部分／截短／不可用、实际注入的来源与请求证据，以及相应 World 状态／revision。观察读取不调用模型或推进维护。来源被读取与被正确使用分别验证，自动召回包含某条来源不自动证明模型采用了它。

同步相关中英文现行记忆／工具／诊断说明和测试入口，沿 #146 首个工作包的文档语言及归档规则收尾；#125/#126 的后续集成与全批归档不反向成为本项 gate。

## 5. 效果验证与交付边界

复用 #122 已保存的输入、结果及相关 M1/M2/M6/C16 轨迹，补足本次改动需要的具体缺口。验证至少能区分：来源存在但未触发、已触发但未命中、命中但未读到关键内容、读到却误用，以及来源确实不可得；合法常驻答对、无关提及和不存在事件作为对应边界。

原始日志中有而 World/consciousness 没有的信息、World 已纠正而旧摘要仍保留的值、中文不同表达或简称、多词查询、旧而有效的约束、部分索引及分页原文读取，应有与实际任务相连的可核对结果。维护程序的确定性历史枚举需独立验证，不能用主会话问答成功代替。

- [ ] World 与原始 Log 均可查询、定位和读回；原始事件能够按范围分页发现，游标及来源身份可恢复。
- [ ] 选定的词汇方案解决已确认的查询失败，保留精确检索、中文、时点、来源和纠正关系的适用结果。
- [ ] Main 在相关自然场景正确使用记忆；找到来源与实际正确使用分别有证据，非必要检索不计为目标。
- [ ] Consciousness 普通维护实际读取并使用 World 和原始 Log；相关旧原文可回读，整理结果保持来源、有效条件和已发生纠正。Main 成功或仅向后继对齐提供 API 均不能代替这项接入验证。
- [ ] 明确实际 recall 配置、来源与最终请求注入；空／部分／不可用／截短正确解释，已提交事实与候选／撤回状态分开，候选不被升级为当前权威事实。
- [ ] #123 的请求组织与只读诊断接入可核对；无变化材料不制造无谓前缀变动，必要纠正／召回不延迟；#124 状态与 #147 完整维护边界保持，诊断不推进产品状态。
- [ ] 向 #145 提供可复用的 World/Log 读取及范围枚举入口，受影响 Core/PG/online 和产品路径完成回归，相关中英文现行文档与观察合同同步。
- [ ] 保留 #122 首次成绩及修复前失败；评分变化复用已有答案重评，检索与程序行为先作相关离线检查，新产品的自然使用与维护效果采用受影响轨迹的 online 验证，不自动重跑全题包、所有模型或跨系统比较。

使用真实 online 模型验证自然检索及来源使用，fixtures 验证查询、游标和恢复等程序行为。当前上下文容量、输出/工具余量、分页/分段和无进展故障保护继续保留；**不设置累计 token、调用次数、费用或整场耗时上限来截断正常工作**。分页和分段用于让工作可继续完成，不作为隐藏的总量配额。费用与资源使用可按现有记录观察，效果是首要判断。

本项保持模型中立。Qwen4 35B 等候选的后续接入按实际可用版本与测试结果决定，不作为本项实施前置，也不预设性能结论。时间和部署恢复的相关证据交 #125，最终效果与集成结论交 #126。

## English

Parent #119. #122 has closed as E2 technical validation; deliver reusable source access and lexical recall for both World and original Log records. Main's on-demand/automatic recall, ordinary Consciousness maintenance and #145 share source identity, validity and reading semantics. Ordinary maintenance must actually read and use both World and original Log, including relevant older originals; providing an API only for the later alignment issue is insufficient. Follow #119's serial post-#122 queue after #146's independent authority and the scoped acceptance of #123's capacity/request/diagnostic foundation, #124's event-driven state and #147's complete-cycle contract. Reuse the now-reliable ordinary maintenance path and add affected commit, extraction/merge, exit and recovery regressions when integrating enhanced World/Log access. #145 follows this issue, and the result belongs to #126's first-use candidate.

World/Log interfaces here serve Main and host memory maintenance. Neither Task default nor strict grants World tools, credentials or arbitrary query proxies; Main/Core selects necessary task materials and retains result provenance. World recording/correction/retraction uses #146's independent Main admission. Neither recall nor diagnostic access supplies a Task-side bypass.

Reuse journal/CAS authority and rebuildable PostgreSQL indexes. Add deterministic, resumable enumeration by time or journal sequence with appropriate source/scope/task filters, plus original-source reads. Maintenance must be able to discover historical material independently of consciousness-derived keywords. Preserve distinctions between no match, unavailable, lagging, partial and truncated results. Keep committed valid facts, pending candidates and withdrawn/invalid evidence explicitly separate; current-fact recall must not promote an uncommitted candidate to authority.

Improve query normalization, phrases/multiple terms, names and aliases, Chinese handling, relevance and source expansion while retaining exact lookup. Validate actual Chinese behavior before selecting PostgreSQL full-text or other lexical mechanisms. Vectors are outside this delivery; retain concrete remaining failures for #130. Link derived repetitions to their original evidence and preserve corrections, authority, validity and historical values.

Make historical dependence a natural retrieval cue rather than relying only on a model noticing missing context. Existing sufficient resident evidence may be used directly. Inspect effective deployment configuration and request records: repository defaults are profile `on` and recall `shadow`, not proof of deployed behavior. Distinguish triggering, finding, reading and correctly using evidence; do not optimize tool-call frequency.

Follow #123's final-request organization and read-only diagnostic contract. Separate stable instructions from dynamic recall/profile/scope data, keep serialization deterministic and avoid model-visible changes from no-op bookkeeping. Preserve real history, tool groups, source identity and permission semantics; necessary retrieval/corrections are never delayed for cache. Do not hard-code an unsupported message layout. Record effective configuration, triggers, query/source ranges, hits, expansion, unavailable/partial results and actual request evidence. Reading diagnostics does not call models or advance maintenance. Reuse #124 stable current-state semantics and #147's staged/complete-cycle publication rather than creating another state writer or treating retrieval success as cycle completion.

Reuse applicable #122 cases and saved results, adding only affected checks for World/Log access by both Main and ordinary maintenance, Chinese and multi-term recall, original-source expansion, corrections, legitimate no-search answers and resumable enumeration. Use online models for semantics and fixtures for program behavior; retain original failures and avoid automatic full-suite, cross-model or cross-system reruns. Supply integration evidence to #145, time/recovery evidence to #125 and candidate results to #126. Update affected current Chinese/English documentation, diagnostic contracts and indexes under #146's initial documentation package; later integration/batch archival is not a backward acceptance gate.

Prioritize actual usefulness and correctness over token cost; do not reduce necessary original-source access to save tokens. Preserve real request-capacity, output/tool reserves, paging, resumable segmentation and no-progress fault protection, but impose no cumulative token, call, financial or total-duration cutoff on normal work. Remain model-neutral; a future Qwen4 35B migration is neither a prerequisite nor a performance claim.

