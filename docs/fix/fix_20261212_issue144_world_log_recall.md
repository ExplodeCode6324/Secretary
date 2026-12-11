# #144 World / 原始 Log 召回与普通维护接入计划

[English](fix_20261212_issue144_world_log_recall.en.md) · [Issue](https://github.com/ExplodeCode6324/Secretary/issues/144) · [静态盘点](evidence/issue144-world-log-recall/inventory.md) · [需求快照](evidence/issue144-world-log-recall/issue-snapshot.md)

## 1. 基线、授权与交付

- 2026-12-12，Master 指定 Codex 为调度 agent。仓库 `ExplodeCode6324/Secretary`；分支 `codex/issue144-world-log-recall`，目标 `main`，产品基线 `14c8b8d6934c2e8e50de2d69e3694812c827868c`。远端 main 经 `ls-remote` 核实；第一次 fetch 的 HTTP2 失败保留为环境观察，不是产品测试失败。#146/#123/#124/#147 已现场核对为 closed。
- 新版 `AGENTS.md` 和全部 `workflows/` 文件从 Master 当前工作树原样带入，提交 `8be8e4d`，新增注册表纳入 Git。原工作树保持不动，不从远端旧版恢复这些文件。后续变基/合并逐文件比较，保留本轮新版规则。
- **本轮先完成双语计划与本机 Claude Code 独立计划复核，交 Master 确认；确认前不实施产品代码、不运行产品模型测试。** 本轮特定分工优先于注册表的一般执行列表：复杂工作由 Codex 本人或新的 GPT-6 Astra session 负责；边缘测试/证据/文档用适当模型子代理。复核者不参与调度或编码。
- **Master 补充：benchmark 基建尚不完善，不要求完整 benchmark 测试通过。** 本项采用定向 correctness、独立 PG 测试和受影响 online 轨迹验证程序及记忆效果；完整 benchmark 记为非 gate、未运行或基建阻断，不宣称整体能力已获验证。
- 本次实施授权将覆盖下述限定代码、测试和文档工作；不包含合并、部署、同步 agile、关闭 issue 或删除其他工作分支。实现后独立复核准确 HEAD，再交 Master 终审。

## 2. 目标与不做的范围

Main 按需/自动召回、Consciousness 普通维护和后继 #145 共用 World 与原始 Log 的来源身份、确定性范围枚举、原文读取和词汇召回。必须让正常 Main 与普通维护实际读取并正确使用来源；仅有 API、片段命中或问答成功不足以验收维护。

复用 journal/CAS/Core 权威、可重建 PG 索引、#123 请求组织与观察合同、#124 状态增量与 #147 完整维护周期。向量检索、新事实权威/通用状态写入器、#145 固定周期调度、完整 benchmark/跨系统竞赛、全历史存储迁移及部署均不在本期。遗留可复现词汇语义缺口列为 #130 交接材料，不伪称解决。

## 3. 已核实的起点

1. `memory-search.ts` 用整串 ILIKE + pg_trgm，按事件时间倒序；`readLog` 复用 searchDocument，Task 结果/反馈仅返回 summary，已有 detail_ref 未读回。无 event ID 只列最后 20 条。
2. `Store.eventById/eventsSince` 已可复用；事件序号与 journal 事务序号不是同一个坐标。World 已有别名、中文双字、事实有效期/冲突与独立候选入口，browse/recall 过滤与当前状态判定尚未完全统一。
3. Main 已有稳定 system、动态 host-turn-context 和持久 recall_ref；自动召回仅 World。仓库 profile 默认 on、recall 默认 shadow；off 目前也计算但不注入。部署配置本轮未读取，不据仓库默认推断实际部署。
4. 普通维护冻结当前 `main.message` delta 和运行任务摘要；缺少相关有效 World、当前 Task 原件与必要旧原文的统一访问。#147 的 source_event_ids/完整周期证明用于特定原始消息覆盖和退出，不能直接把新取回的参考材料塞进去。
5. #122 历史轨迹已找到公开映射，私有逐条原件尚待测试工作包核验。原题曾有弱来源歧义、harness 来源适配和 C16 原文仍常驻等限制，不能以历史分数推断本次具体根因。

## 4. 来源合同与最小设计

### 4.1 统一引用、读取与范围枚举

在现有 memory-search / World 实现之上提取小型共享来源层（候选 `memory-sources.ts`，只在减少重复时新增），提供内部 list/read/search；Main 通过现有 memory_search/memory_read 兼容扩展及必要的 memory_list 模型工具，宿主维护直接调用同一实现。保持现有参数可用，任何不适用于某源的过滤条件明确拒绝或标注不支持，禁止静默忽略。

返回稳定引用（domain/source kind/event_id 或 fact_id、revision、原始事件关联、内容 hash/分片偏移）、时间、范围、scope/task/item 关联、来源类别和有效/替代/撤回/冲突状态。候选独立标记并显式请求，默认当前事实不含候选和已失效事实；合法历史可读但不是当前权威。Task 回传始终为 Task 来源，不因读回而成为 Master 事实。World 原文循已认证 evidence 引用；Task 原文循冻结事件中 typed detail_ref，禁止模型任意传 CAS 路径/对象引用读私有材料。附件只读已有授权与支持格式，未展开的二进制内容明确表示不可读，不把元数据当正文。

Log 列举按事件序号升序、稳定 event_id 补充排序；支持时间半开区间、事件类别及 scope/task 过滤，返回实际范围与继续信息。首次冻结 domain、查询过滤摘要、上界事件序号/对应 journal 水位和版本；续页校验游标格式/域/过滤/版本，按 last scanned position 前进，即使一页没有匹配也可继续。追加不改变既定上界；读完可另开新范围。World 范围以既有快照/事实版本形成稳定页面，读取时同时提供当前有效性；跨页或恢复期间纠正/撤回不被旧快照隐去。无 PG 时仍可枚举和按稳定引用读回 journal/CAS；枚举范围可独立于 consciousness 关键词发现旧记录，为 #145 复用。

结果保留相互独立的完整性字段，区分成功无命中、未配置、索引落后、部分命中、超时、来源不可用及原文分片截短。报告实际搜索到的索引水位、源上界、返回/跳过/未读范围与 next_cursor/next_offset。缺 CAS、撤回、无匹配和不支持分别表达；任一部分源失败时不抹去其他成功结果，也不宣称“历史不存在”。单页/单次工具输出受实际窗口限制，通过继续读取完成需要的内容，无隐藏累计页数/调用/费用/总耗时配额。

### 4.2 词汇方案

首选复用 PG trigram/chunk 索引，增加显式 exact / lexical 模式；保留原文转义 ILIKE 的编号、代码、名称精确检索。lexical 采用确定性 Unicode/大小写/空白规范化、短语、多词覆盖和中文双字/实体别名展开，优先完整短语和高覆盖，时间用于合法过滤和稳定打破并列，不能代替来源权威。复用 World 已有 token/alias 能力，不为默认中文引入未经验证的原生 FTS 假设。WP2 用真实 PG 和已确认失败验证索引与查询组合，再冻结查询 policy；若当前索引不够，限定增加可重建派生列/索引及版本升级，不改 journal 权威。

保留原始文本/规范化位置映射，返回可核对的片段与展开引用；多词跨 chunk、Unicode 和特别长原文不丢关键命中。按源身份关联 input/main message、TaskResult/Feedback、摘要/原件，不合并真正独立证据；控制派生重复挤占结果。纠正/替代关系可正向与反向展开；相邻事件限定已授权 domain/过滤边界，不跨 scope 泄漏。World 当前/历史/候选过滤采用统一判定。

### 4.3 Main 接入与请求

扩展正常工具和说明：继续旧工作、此前决定、历史约束、可能变化的状态是检索判断依据；现有依据已充分且有效可直接答。无命中允许合理改写和放宽适当条件，不能由多次空结果推出不存在。自动召回复用当前轮输入与关联来源，不添加每轮模型判断器；自动候选可含 World 与 Log，引导需要时读原件。

复用 `SECRETARY_WORLD_RECALL=off|shadow|on` 控制本轮共享自动 recall：off 不查询/不注入且报告未触发，shadow 查询记录不注入，on 注入动态宿主材料。保留现有默认 shadow，验收显式用 on 证明真实注入，并分别验证默认 shadow 与主动查询仍可工作；profile 开关仍独立。精确记录选择、跳过原因及最终请求，实际部署不在本轮改变。

固定指令/工具定义与动态来源分离，复用 Pi/provider 支持的现有 carrier，不改变真实对话与工具调用组。profile/scope 内容未变时稳定排序与序列化，不把查询计数、revision 或时间戳混入静态前缀；语义更新立即进入本轮。同时覆盖正常 snapshot 和兼容重组/恢复两条路径。窗口不足时带可继续引用分片，而非丢弃必要来源。

### 4.4 普通维护接入与恢复

普通 `maintainIfNeeded → maintain → summary → extraction/merge → complete-cycle publication` 使用共享来源层。选择来源至少包括当前待整理消息/Task 原件、关联事项/实体的有效 World，以及按实际需要选择的较旧原始范围；以当前 delta 的真实关联、稳定事项身份、World evidence 和明确 scope/task/时间范围作为线索，不能只从旧摘要生成关键词搜索。通过可恢复范围枚举发现相应范围内未入 consciousness 的历史，按相关性选择需要的原件，不要求每轮遍历两库或全历史。

在现有 CompactionJob/维护阶段保存补充来源选择范围、枚举/分片进度、固定引用及内容 hash，恢复继续未完成部分；进入 summary 前固定本次必要材料，单次容量不够沿现有分段机制继续。区分三类证据：原始 main.message 覆盖/退出证明、只读补充上下文、可用于合法状态变更的原始支持。补充来源不扩大 covered_event_sequence，不自动成为提取已经完成的证明，也不授予状态写权限。必要来源不可用时保留明确未完成/重试状态；可选来源缺失如实标记，不能带着缺少的必要纠正发布“完整成功”。

摘要及提取保留有效条件、来源和纠正，发布前核对当前 World 状态、#124 item/commitment revision、Settings 和来源撤回；旧候选不能盖掉新纠正/取消，不把历史读取当新活动。读取导致的新增/纠正需求仍沿 #146/#124 的同一准入/增量入口；不借维护建立第二写入器。复用 #147 分阶段保存、完整提交与退出资格，已成功阶段恢复不重复计算/合并；World/Log 的阅读本身不宣告周期完成。兼容 pre-144 的在途维护记录，旧记录缺少补充字段时按显式兼容策略完成旧合同或重建必要选择阶段，不能伪造已读取证据。

### 4.5 只读观察与权限

扩展 #123 版本化 diagnostics DTO/API：有效配置/触发原因、查询输入身份与范围、命中引用、原文展开偏移/状态、索引水位、World revision、实际请求注入证据和维护阶段关联。复用持久 recall_ref/请求证据和已有事件记录，必要时增加最小读取回执；诊断只读取既存记录，不做搜索、建索引、模型调用或状态推进。采用有界元数据和引用，不复制无限正文。观察“已读取”与评测“正确使用”独立。

Main/宿主维护可访问；Task default/strict 均无 World/Log 查询代理、工具或底层凭据；Main 精选材料交 Task 时保留出处与最小必要内容。继续验证 #146 直接/间接隔离和 owner-only 诊断，不因新增 API 产生旁路。

### 4.6 首轮复核后的明确合同（覆盖前述概述中的歧义）

**F1：补充材料不是约束授权。** 新增具名 `supplemental_context` carrier，条目标记 source ref、角色、状态、选择理由、独立 hash 和分片进度。它独立分页/分段，不能放入现有不分段的 `plan.extra`，也不混入原始 `sources`、`source_hash`、covered IDs、sourceTime 或活动时点。`plan.extra` 中已有 Task 摘要和通知同样不能凭“包含引文”授权约束增删。变更 `summary.ts` 的引文校验为按来源引用和权限检查，保留 main.message 源的既有合法路径；提升 SUMMARY_POLICY，持久化补充材料 policy/hash/进度，重试不临时重新选材。

| 补充来源 | 能否支持 Consciousness 约束增删 | 必需证据/限制 |
| --- | --- | --- |
| 当前已提交、MASTER 来源的 World 事实 | 可以，但仅限其来源确证的明确陈述/纠正/撤回与适用范围 | 引用 fact ID/revision、有效原始证据 ID；发布时重新认证当前状态和证据，保留 authorizing ref；事实不能授权其未表达的撤回 |
| 认证后的原始 Master 事件 | 可以，仅限明确有效陈述/纠正/撤回 | 原始 event ID/hash、引文、对象/范围和语义时间匹配；不能用已被替代/撤回的旧文本推翻当前事实 |
| MODEL_INFERENCE、TASK_REPORT、Task 摘要、普通第三方材料 | 不可以 | 只能作为带标签背景；不得因为引文匹配而授权约束修改 |
| pending、superseded、withdrawn、证据不可用的 World/Log | 不可以 | 按需显示历史/状态，不作为现行约束授权 |

这仅规定既有 Consciousness 约束合并的合法依据，不赋予 World 写权限。每类允许与禁止来源分别有 fixture；至少包括“已纠正 World + 旧摘要”正例，以及 Task/推断/候选/失效文本中的同样引文不能撤销约束的反例。

必要补充超过单次容量时持久化未读范围并分片继续，不计入固定 extra。现有 64-segment 限制不得成为整项工作总额：需要时改为可恢复的单批处理边界，沿同一 job/cycle 保存下一批位置与已完成候选，全部必要批完成前不授予完整提交/退出资格。不可分割的必要内容仍超窗口时明确 capacity-blocked/未完成，不能裁掉后报成功；可选材料延后并标注，不阻塞可完成的维护。测试超过单页/单批、可选超大材料、必要不可读，以及恢复不重复合并。

**F2：普通维护只读 World。** 本项维护只通过现有 Consciousness/承诺合并更新工作记忆；它没有 World proposal/commit caller，不提交 World 纠正。发现疑似 World 问题仅保留有出处的 deferred finding，交现有 Main/Master 路径判断，不自动调用或引入周期调度。Main 原有 #146 写入不变。前文“需要变更沿 #146/#124”仅指合法 Main 路径及既有状态合并，不扩展维护写权限。

**F3：World 不存在可恢复快照，需要明确实现。** 当前 browse 的 filter+last ID 和进程内 worldSnapshot 不满足合同，WP1 必须补齐：游标包含 contract/query policy 版本、domain/genesis 身份、过滤摘要、固定 journal transaction watermark、固定 `as_of` 与 last ID。基于既有历史/projection frames 读出水位时的事实版本与成员资格，不能只用创建序号加当前状态假装历史快照；Store.firstSequence 可用于排除水位之后创建的事实。冻结 as_of 判定时效，ID 顺序分页，纠正/撤回不改变该轮成员集合，返回另带读取时 current status/revision 并使失效内容不再被当当前权威。水位后创建的事实排除，读完由调用方用返回上界开始新范围。policy/genesis 改变或历史水位不可重建时明确拒绝旧游标并要求重开范围，不静默跳页。测试跨页 valid_to 到期、较小 ID 的新事实、纠正、撤回和重启。Log 则按 sequence 扫描再用 occurred_at 过滤，不假设事件时间随序号递增。

**F4：原文与索引内容清单。** 撤回检查覆盖 input.accepted 与关联附件来源的 main.message，复用 assertActiveSourceEvents/withdrawnSource；撤回后只返回身份/状态、不返回正文或包含私有数据的 payload metadata，删除 searchDocument=null 时的无条件原始 payload 回退。host-turn-context、工具投影和摘要标记 derived、链接原始证据，不当独立原件。已 retired 的 Task 输出与 missing CAS 分别报告。

索引正文包含可认证且未撤回的 Master 输入文本、最终公开回复、TaskResult/Feedback 的 typed detail_ref 原始可读文本、通知正文，以及现有附件处理已提供的合法可读文本/已检查描述；未展开二进制附件只保留可定位元数据，不作为内容命中。Task 摘要为独立关联字段，不能代替 detail 正文，TaskResult/Feedback 重复通过来源关系去重。派生 host 注入不进入独立原件索引。提升 SEARCH_POLICY，使用现有重建机制，旧索引在追平之前报告 policy/coverage 不足。增加“只有 detail 中才有关键词”、撤回后已索引内容不泄漏、附件 main.message 撤回、host 注入不冒充原件、通知/附件可读与不可读、retired Task 测试。

**非阻塞实施决定也纳入验收。**

- memoryToolResult 对组合 facts/logs、超大单事实和 World 页保留来源/状态及继续指针；不得整体替换成无从续读的容量错误。新增 memory_list 时加入 failure-action/environment 的只读 allowlist 与 activity label。
- 自动 Log 查询发生在异步 Main 编排阶段，提交 prompt snapshot 前冻结结果；重放/重组只用已保存 recall_ref，不再次查询。Settings 组装的新语义请求可以重新选材并冻结，但恢复同一请求必须重用原证据。
- 补充选择必须早于 summary plan，且不混入 version-1 cycle manifest/hash。测试 pre-144 progress_ref 有/无、final_candidate_ref、提取待完成、TERMINAL_FAILED 和 restoreMaintenanceCycles legacy owner；明确保留旧合同或重建选择阶段，不改同一周期身份、不捏造新来源证明。
- Settings `fullMemoryRefresh` 纳入受影响回归：继续其已有全量刷新合同，复用共享 read 与补充 carrier，不能因 Settings 绕过来源/约束授权；不新增另一套选择/写入器。此路径与普通维护涉及共享 summary/schema，串行集成。

## 5. 工作包与执行顺序

| 包 | 责任与文件范围 | 交付与可验收条件 | 依赖/并行 |
| --- | --- | --- | --- |
| WP0 计划与流程 | Codex 调度；Sol 静态清点；Claude Code 独立复核 | 新流程提交、双语计划、逐轮复核、Master 实施决定 | 当前阶段；禁止提前编码 |
| WP1 来源合同 | Codex 本人或 GPT-6 Astra；memory-search/world/world-recall/store 的最小入口及源 schema | 稳定 typed read/list、状态/游标、World 统一有效性、原件可读、Task 无旁路；定向 fixture | 批准后先完成；共享合同/schema 串行 |
| WP2 词汇检索 | Codex 本人或 GPT-6 Astra；memory-search/world-recall、PG schema | exact/lexical、中文/多词/相关性、重复与纠正关系、索引重建与部分状态；真实 PG 证据 | WP1 后；与修改 world-recall 的 WP3 互斥 |
| WP3 Main | Codex 本人或 GPT-6 Astra；main-tools/main-system/main-loop/context-assembly/instructions | 三态配置、正常主动/自动双源 recall、原件展开与稳定最终请求 | WP2 后；可与 WP4 并行，双方不得同时改共享合同 |
| WP4 普通维护 | Codex 本人或 GPT-6 Astra；memory-summary/summary/maintenance-cycle/recovery/memory-state 最小适配 | 双源选择/读取/使用、补充来源分离、分页阶段恢复、完整提交与退出回归 | WP2 后；涉及 contracts 的修改由同一负责人串行集成 |
| WP5 诊断与测试材料 | Sol 子代理负责机械 DTO/fixture/证据整理；复杂权限/一致性由 Codex 负责 | 版本化只读观察、六类原因判定、来源到实际请求关联、回归材料 | WP1 合同就绪后可整理 fixtures；最终接线待 WP3/4 |
| WP6 定向验收与文档 | Sol 独立 session 跑测试/online 与证据；Luna 或 Sol 新 session 双语文档；Codex 汇总验收 | 下述矩阵、首错/复测/缺口、docs:check、候选提交；Claude 独立实现复核 | WP1–5 完成后冻结候选；文档可在合同稳定后并行 |

每个派出的工作包用新的 session；调度收到结果前按新工作流等待，不补做该包或另开调查。明确独立可并行包一次性派出后等待。复杂工作由调度本人执行时标明执行者身份；若采用 Astra，显式选择 `gpt-6-astra`。边缘默认 `gpt-6.2-sol`，只做文字/链接整理可选 `gpt-6-luna`；不得以边缘名义把来源/权限/维护正确性委派给低配置。reviewer 始终为独立本机 Claude Code。

## 6. 验收矩阵与测试范围

| 验收切面 | 可观察通过条件 | 证据方式 |
| --- | --- | --- |
| 双源访问与稳定枚举 | 无 PG 可列举/读回；相同固定范围跨追加、重启逐条一致，无遗漏/重复；时间/事件/scope/task 过滤；跨域/变过滤游标拒绝；Task detail 原件；World 当前/候选/撤回隔离 | 新 `test_case/offline/issue144/` + issue21/112，包含缺 CAS、Unicode 分片、零匹配页、边界时间 |
| 词汇效果 | exact 编号/代码保留，中文别名/不同表达、多词/短语及跨 chunk 关键原话命中；老有效约束不被新转述挤走；修复前失败保留 | 临时独立 PG，预期 event/fact ID 和原因；已确认失败修复前后对照；语义无法解决项归 #130 |
| Main 正常使用 | 触发→命中→原件→实际回答/行动分别取证；World 已纠正/旧摘要、仅 Log 有、自然续作、旧约束；足够常驻/无关提及/不存在作为边界；无硬性调用率要求 | 实际 online 正常入口；off/shadow/on fixture + on 主案例、shadow 主动查询真实案例；检查最后 provider payload |
| 普通维护独立验证 | 一次正常维护确实使用有效 World、当前原件及必要旧 Log，结果保留纠正和有效约束；索引不可用仍可范围发现旧原件；后续 Main 正确使用；不是手工写 consciousness | 正常入队/摘要/提取合并；独立核对读取回执、模型材料、已发布结果、周期 proof 和后续请求 |
| 恢复与维护边界 | 选材/分片中断、摘要成功提取失败、合并前中断恢复；新 Master 纠正/Settings/撤回优先；补充阅读不推进原文退出；完整周期后合格原文才退出且可回读 | 定向 fixtures 与一个同域跨进程恢复 online 轨迹；复用 #147 退出/阶段回归；明确缺失的手工 UI/平台证据 |
| 观察与请求 | 所有状态可辨；完整度不伪装；实际 query 水位及注入来源可核对；无语义变化前缀稳定、必要变化及时；GET 不改 journal/模型调用/周期 | issue123 request stability/diagnostics/replay + issue144 证据联结与连续诊断快照 |
| 权限与状态 | Task 两模式无法直接/间接访问 World/Log；host 选材不改变来源；无候选提权、事项/承诺复活或读取刷新活动 | issue146 隔离/准入/撤销 + issue124 source/state 回归 |
| 文档与交接 | 中英现行工具/记忆/诊断/测试入口同步，活动索引准确；#145 可复用 list/read；完整 benchmark 不作为门槛 | check/docs:check、计划-实现-证据映射、未测及剩余缺口 |

计划中的定向执行入口（实施后新文件才运行）：

```sh
npm run check
npm exec -- tsx --test --test-concurrency=1 'test_case/offline/issue144/*.test.ts'
npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue21/search.test.ts 'test_case/offline/issue112/*.test.ts'
npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue146/world-isolation.test.ts test_case/offline/issue146/world-admission.test.ts test_case/offline/issue146/world-undo.test.ts
npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue123/request-stability.test.ts test_case/offline/issue123/diagnostics.test.ts test_case/offline/issue123/replay.test.ts
npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue124/main-delta.test.ts test_case/offline/issue124/source-admission.test.ts test_case/offline/issue124/summary-identity.test.ts
npm exec -- tsx --test --test-concurrency=1 test_case/offline/issue147/regression-cycle.test.ts test_case/offline/issue147/regression-exit.test.ts test_case/offline/issue147/regression-recovery.test.ts test_case/offline/issue147/regression-source.test.ts test_case/offline/issue147/regression-proposals.test.ts test_case/offline/issue147/cycle-authority.test.ts test_case/offline/issue147/diagnostics.test.ts
npm run docs:check
```

PG 使用该测试域独占临时数据库；未配置导致的 skip 不计通过。按实际影响裁剪已有 fixture 文件，失败或新增变更才重复相关测试，不反复跑全量。CI 按仓库要求，完整 benchmark 非 gate。online 入口拟为 `test_case/online/test-issue144-live.ts`，复用 #124/#147 隔离/正常入口/wire 证据支持但去除会截断正常工作的累计 campaign 上限；提供 describe/prepare/live 阶段与冻结 run ID、防重复派发回执，实际 CLI 在实现记录中登记。

### 6.1 Online 材料、模型和判定

优先复用 #122 M1 的旧依赖/负控、M2 R06 的退出与纠正分离、M6 R03/R04 的合法来源与撤回、C16 的跨周期/重启/冷读取形状；见盘点中的准确公开路径与版本。测试工作包核对选中私有原行的输入、答案、request/tool 记录后才归因，无法取得则报告缺口并用明确新案例补测，不能伪称原轨迹修复。C16 曾有 RAW_TRANSCRIPT_LEAK，不把答案正确当冷读取成功。评分规则若变只重评同一已保存答案，保留首次成绩。

按用户已用的 DeepSeek V4 Flash 或可用官方 Flash 后继作为本轮主模型，实施时验证实际 API ID/served 身份并冻结；不自动重跑全部模型/跨系统。若主模型不可用，先记录阻断再请 Master 决定替换，不静默替换。新材料聚焦“仅 Log 存在”“World 纠正而摘要过时”“中文别名+多词”“旧有效约束”“维护独立枚举发现”“部分索引/来源不可用”及控制场景。每项要求明确预期来源、回答/行动、维护输出与错误分类，不要求固定调用数。读取成功的证据和人工/独立评分的使用正确性判定分别记录，争议保留原件由 reviewer 复核，不让工作模型自评成为唯一依据。

真实 online 运行只在 Master 批准本计划后。当前上下文容量、输出/工具余量、分页、分段、单次网络 timeout 和无进展故障保护继续存在；没有累计 token、调用次数、费用或整场时长上限。范围由明确案例与完成条件约束，成功完成即结束；运行失败保留首错，范围内修复后重新冻结受影响候选/实验并复测。

## 7. 数据、回滚和文档

只用非部署 worktree、自有 `.local/` 测试域和独立 PG；凭据在该开发域 `.local/test-credentials/`，目录 0700、文件 0600，从已有隔离测试配置安全复用，绝不复制敏捷凭据/Scope/数据库。不给子代理输出密钥。journal/CAS 是可恢复权威；只增加兼容字段与派生索引版本，重建失败保留旧索引并标注状态，旧候选兼容路径测试。无不可逆数据迁移；若发现确需迁移，另交 Master 决定。

发布前保存候选版本、索引 policy 与隔离域恢复步骤。测试结束停止自建设施，验证 NAS 实际挂载后按本地私有归档配置打 tar.gz、复制、校验清单/回执；保留活动、归属不明和混合数据，凭据单独管理。NAS 不可用则保留本地私有材料并记录归档缺口，不删除。代码回滚通过候选分支提交/revert；绝不改部署实例或把旧 workflow 恢复回来。

受影响文档至少覆盖 `docs/memory-and-prompts.md`、`docs/world-memory.md`、`docs/api/v1/diagnostics-contract.md`、相关 data-model/invariants/database/API schema、`test_case/online/README.md` 与英文镜像/翻译目录，及本轮双语记录、docs/fix 索引。schema 源变更后用 types:generate/api:generate，文档遵循 docs:generate/localize，不生成 docs/ja 或 docs/fr。#125 接收恢复/时间证据，#145 接收范围读取合同，#126 接收限定效果与归档入口；这些后继工作不是本项反向 gate。

## 8. 当前记录与待决定

产品构建、correctness、PG 与 online 测试：**尚未执行**。静态盘点已完成，新版 workflow 已提交。下一步由本机 Claude Code 只读复核本计划及所引源码，记录准确 HEAD、查阅材料、问题与处置；CHANGES_REQUIRED 修订后回审。复核完成后请 Master 批准上述实施与定向测试范围。完整 benchmark 不要求通过，合并/部署等后续动作不在该次批准内。
