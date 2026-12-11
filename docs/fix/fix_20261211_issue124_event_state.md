# Issue #124：有来源的事件驱动事项状态与承诺终态

状态：A–F 已实施并完成定向验证；独立实施复核 R4 结论 **PASS_PENDING_CI**（源提交 `91ae877526a6b005ed43891c57b62171a10af0b2`；R1、R2 为 CHANGES_REQUIRED 且已修复，首轮 PR CI 失败已修复，见 [CI 回执](evidence/issue124-event-state/ci-first-failure.md) 与 [R4 回执](evidence/issue124-event-state/implementation-review-r4.md)）。PR [#179](https://github.com/ExplodeCode6324/Secretary/pull/179) 的准确 HEAD 检查结果为 CI 权威状态；待 Master 终审，未授权合并、部署或关闭 issue。真实模型共三轮定向运行、92/96 次调用：R1/R2 覆盖八个常规 Main 场景，R3 为一次预置的真实摘要更正检查；首轮失败保留，不设置 benchmark 门槛。正文中“目前构建/测试均未开始”为计划阶段历史表述，以本状态为准。[英文合同](fix_20261211_issue124_event_state.en.md) · [实施记录](evidence/issue124-event-state/implementation.md) · [在线结果](evidence/issue124-event-state/online-r3.md)。

本次仅更新本文件顶部状态；下方计划正文与 R4 复核时一致，[计划复核](evidence/issue124-event-state/plan-review.md) 记录的 SHA-256 指纹对应复核当时的整文件（含当时头部）。

## 基线与职责

仓库 `ExplodeCode6324/Secretary`；最新 main `308e3015f0111b3d8651e54625836a6aef1ddf67`（PR #178）；独立非部署检出，分支 `codex/issue124-event-state`，目标 main。原工作区既有未提交修改保留。#146 的准入与 #123 的容量、请求和诊断基础已进入基线；历史测试不替代本项验收。

Master 指定 Codex 调度并亲自处理复杂编码；Hermes 使用 `opencode-go / deepseek-v4.1-flash`，WorkBuddy 使用 `codebuddy --model minimax-m4 --effort max --context-window 1m -p`，承担外围工作；本机 Claude Code 独立复核。每个委派包独立 session 和隔离检出，记录请求及实际模型身份；不可用时不得静默换模型。当前授权只到方案和复核，未批准生产编码、真实实验、合并、部署或关闭 issue。

## 已核实缺口

1. `task-triggers.ts:conditions` 吞异常，`existsSync` 隐藏 I/O 错误，检查失败变成 NOT_MET。
2. `summary.ts:runSummary` 每次为事项生成新 ID 和当前活动时间，丢失身份延续并制造活动。
3. `memory-maintenance.ts:resolveMemoryCommitment` 固定发出 MASTER_UI；`memory.ts` 的自动关闭仅覆盖结果汇报承诺，不能直接开放 UI resolver 给模型。
4. 摘要用全局 Consciousness revision 检查，仍需事项级权威、来源和候选依赖保护；提取及 Settings 重建必须同样遵守。
5. #123 诊断基础缺少事项增量、版本、来源和幂等回执。

## 实施合同

- **条件诊断**：真实安全 lookup/stat 区分成功检查不满足与无法检查。已确认资源不存在或执行未成功为 NOT_MET；尚未生成的上游引用为 RESOURCE_NOT_READY/UNKNOWN；无效引用、越界路径、权限及 I/O 失败分别诊断。全部 MET 才 READY。相同错误按条件及错误指纹去重，允许环境恢复后正常复查，不形成持久记录/通知风暴。保持 Scope、取消、期限与 Operation.RESULT_UNKNOWN 对账。
- **权威及身份**：在既有 Store/journal 原子合同内添加有来源事项状态、目标 revision 和回执，无外部存储迁移。WorkItem 是投影，省略不删除权威。承诺沿用既有账本，不另造终态权威。宿主一次分配新 ID，跨分块 checkpoint、摘要及重启保留；已有 ID 校验会话和来源关联，不能仅靠文本相似度合并。历史关联不可证明时保持未决可读。
- **当前轮入口**：Main 正常领域工具提交目标、变更类型、范围、真实事件来源、预期版本和语义依据。变更含创建、进展、等待、部分完成、完成、取消及有新依据重启。宿主从 durable tool operation 派生操作身份，从真实来源取 actor/time/scope；校验接受事件、来源撤回及批次。历史核对使用显式验证上下文，不能任意引用旧事件关闭事项。原始 Master 输入和 Main 解释分别记录，绝不伪造 MASTER_UI。
- **生效与幂等**：状态、回执和事件同帧提交，通过工具结果返回已提交权威状态，使下一次依赖它的工具、行动或回答采用新状态；不改写本轮冻结头部，详见 R1 决策。相同操作和 payload 重放返回原结果，即使目标后来变更；同操作不同 payload 明确冲突。来源/版本过时返回诊断，重新读取后继续。提交失败不污染内存/索引。Task/Execution 持久终态经宿主确定性投影，崩溃后可幂等追赶。不为每个输入新增后台 LLM 调用。
- **义务范围**：无 Task 的一般承诺也能由明确 Master 完成/取消；Task 回执只履行实际匹配范围。单次执行成功、部分完成、材料阻塞或任务取消不等于复合义务全部完成。保留剩余 OPEN 和 UNKNOWN 外部效果；目标含糊不关闭。旧摘要、提醒和重复回传不能复活；重启须晚于终态的新有效来源及当前 revision。World 只走 #146，待审与事实分开，Task 模式不授予旁路。
- **时间与候选约束**：来源事件时间、语义时间和检查时间分列，只有相关新输入和真实进展刷新 last_activity_at；重述、旧引用、关键词旁及及检查不刷新。候选冻结来源截点和目标版本；摘要、提取、Settings 合并服从当前权威，不因无关 bookkeeping 改动全部失效，但保留 session/settings/scope/来源撤回等必要检查。终态不能被旧候选覆盖或换新 ID 重建。有效旧限制、纠正及 OPEN 义务不因模型省略而丢失；tier、原文退出、事实失效与 Task 终态分开。
- **只读观察**：扩充 #123 capability/schema，提供有界 owner-only 事项/承诺详情及回执历史，显示权威与投影、版本、来源引用及活动依据，旧数据未知不填零。查询不产生更新/活动。保留 API 和原生 TUI 兼容，不公开私有来源正文。

## 工作包及依赖

| 包 | 负责人 | 交付与验收 | 顺序 |
| --- | --- | --- | --- |
| A 权威及当前轮更新 | Codex 亲自 | schema/生成类型、领域服务、memory/Main/Task 回传接入，来源、原子提交、幂等及一般承诺测试 | 第一；核心状态唯一负责人 |
| B 身份与候选保护 | Codex 亲自 | summary、提取、Settings、maintenance、context 投影，稳定 ID/活动时间/不复活及旧数据兼容 | A 后；共享合同串行 |
| C 条件分类 | Hermes 新 session | task-triggers 条件判断和局部测试；异常分类、恢复、防风暴及取消期限兼容 | B 冻结后；禁止擅改 schema/权威 |
| D 诊断及兼容 | Codex 亲自 | diagnostics/application/API 合同及生成类型、只读测试、TUI 必要投影 | C 交付后 |
| E 测试接线与文档 | WorkBuddy 新 session | 现行双语文档、翻译配置、Mac CI、测试整理/执行和回执；不改核心行为 | D 后 |
| F 聚焦在线及整体验证 | Hermes 新 session，Codex 验收 | 正常入口聚焦 harness、隔离设施、实际运行证据；通用 runner 留 secretary-benchmark | E 后；失败交还对应负责人 |

本轮因共享合同和证据依赖默认串行。接口冻结后仅明确互不写同文件的夹具/文档可隔离并行。包派出后调度等待，仅必要查询和处理 Master 指示，不重复代做。每包交付准确提交/树、文件、命令、首错、复测及 NOT_TESTED；调度验收并对照全 issue 后交独立 reviewer。

## 验收矩阵

| Issue 条件 | 必须证据 |
| --- | --- |
| 1 条件 | 三态分类，未生成/无效引用、越界/符号链接、权限/I/O、错误不派发、修复可推进、防风暴、取消期限与 Operation UNKNOWN |
| 2 身份活动 | 真实分块摘要/重启不换 ID；非法/跨会话 ID 拒绝；真实进展刷新；整理/旧引用/旁及不刷新；旧数据关联未决可见 |
| 3 当前轮 | 正常 Master 输入到 Main 工具到下一回答/行动，摘要前已采用普通事项和一般承诺新状态，含有/无 Task |
| 4 义务 | 两段义务部分完成、等材料、单次执行成功、Task 取消、错配/无来源关闭、重复回传和旧提醒；效果未知保留 |
| 5 过时/恢复 | 暂停旧摘要/提取，合法提交新增量再恢复；Settings 使用下述独占门禁及回执追赶；终态及身份保留；目标冲突、无关 revision 不拒绝、提交前后崩溃/重放 |
| 6 来源权威 | Master/Main/Task/外部区分；伪造、撤回来源、Scope 违规拒绝；World 待审分离；无 UI 伪造 |
| 7 观察复用 | 有界鉴权读取状态/来源/版本/活动/回执，多次查询 Store sequence 不变；未来维护可复用服务而不冒充当前输入 |
| 8 语义保持 | M2/M3/M5/M6、常驻旧值、冷历史纠正分别检查维护输出及后续使用；有效旧约束/OPEN 义务跨失败维护、Settings、重启保留 |
| 9 环境文档 | 受影响 Core/隔离 PG、Linux/macOS CI、实际终端 TUI、双语和类型检查，fixture/online 分报 |

程序正确性：新增 `test_case/offline/issue124/*.test.ts`；受影响 issue3、issue2/93、runtime memory/extraction/settings-memory-boundary、issue146 来源/World、issue123 请求及诊断、任务条件/Operation 回归。运行 `npm run check`、`npm run docs:check`、`git diff --check`；跨模块集成时全量一次，局部修复不反复全量。Mac/Linux CI 显式覆盖 #124。原生验收使用终端 TUI。

记忆体系性能：批准后冻结准确代码、场景、来源、provider/model 和调用台账。主组 DeepSeek Flash，执行前核验实际服务 ID，不静默换模型；仅非部署测试凭据。首批建议最多 12 场景，每场景最多 8 次模型调用，总 96 次包含 Main/摘要/提取，无超预算自动重试；涵盖表内语义和 M2/M3/M5/M6、旧值/冷历史组，竞态用宿主屏障确定性复现。若 12 场景不足，在派发前修订冻结，不静默漏测。保存首错；修复复测新 run ID 并核对未决派发；额外批次超过此上限再请 Master 扩展范围。不冒充完整 benchmark 或 #147 完整维护验收。

实施 F 前选取 #122 相关归档轨迹，登记实际 run/case、预期/实际、轨迹所证根因；不能只凭分数推定。M2/M3/M5/M6 按已有定义，保留原成绩。合成回归补充而不替代历史关联证据。

## 恢复、排除范围和审批

旧记录兼容、完整重放和回滚说明必须具备。隔离测试数据域静止后完整备份 journal/CAS/PG/settings，验证升级；旧代码回滚恢复升级前全快照，不删除部分新事件。敏捷数据域不迁移。测试后停止自有设施，核对归属及配置 NAS 挂载后归档，凭据独立保存。基础设施不可用记 NOT_TESTED，不能算通过。

#147 负责完整维护周期及退出，#144 召回，#145 周期核对，#130 生命周期研究；不新增通用重试/迁移/授权政策。更新 data-model/state-machines/invariants/memory-and-prompts、API/工具/运行测试说明及英文副本；遵守 #146，不再生成 docs/ja、docs/fr。历史证据保留；活动索引新增本项状态，不顺手清理旧工作流。

审批顺序：Claude 计划复核、意见闭环回审 → Master 查看并明确批准 → 工作包实施及测试 → 独立准确候选复核和 CI → Master 终审。合并、部署、同步分支、关闭 issue 分别处理。目前构建/测试均未开始。

## R1 复核处置：冻结设计决策

首轮七项阻断全部采纳。以下具体决定优先于上文概述；尚未实施。

1. **存放与转换**：普通事项新增 `MemoryItemState` Store 记录（稳定 ID、会话、revision、有来源语义字段）；承诺仍以 `Consciousness.commitments` 为唯一权威，新增可选逐条 revision（旧记录视为 1）、progress=NONE/PARTIAL/WAITING、剩余范围及最后操作引用。两类 lifecycle 均 OPEN/COMPLETED/CANCELLED，终态回 OPEN 仅由有效 REOPEN；等待/部分不关闭义务。在 `src/state_machine/catalog.json` 登记。当前旧 WorkItem 首次合法更新沿用现有 ID，不自动关联旧历史随机 ID。目标 revision 管权威并发，cs.revision 保留 Store CAS，头部 attestation 保留实际投影快照版本。
2. **所有写入者合并当前权威**：Main、UI resolver、摘要、提取、Settings 统一提交合并服务，只应用自己的新增/提议，禁止旧快照整个账本回写。UI 保留真实 UI 来源但同样走版本/回执。摘要/提取提交前重新读取、验证依赖并保留当前终态/进展。提取明确既有目标或新义务与原始事件；按可证来源/沿袭关联，不能仅凭文本和 batch 去重。旧引文是否重复已关闭目标无法证明时保留未决候选，不新建 OPEN；新义务须新起源事件。测试跨 batch 同文、旧提醒改写及批次边界变化。
3. **同轮生效**：增量工具返回已提交状态、剩余范围、revision 和回执。后续步骤用此结果，本轮 `agent.state.messages` 冻结前缀/头部不改，下一轮重建。诊断区分 projected_consciousness_revision 与 current_authority_revision/目标版本，不把旧头标成新版本。沿用现有工具顺序执行，实际效果按宿主当前权威及预期目标版本校验。恢复重放保存结果。在线用 prompt/工具结果及状态共同证明。
4. **Task 范围**：确定性宿主投影只附真实 TaskResult/Feedback/进展引用，不一般性关闭义务或普通事项；关闭交 Main 有来源增量判断，或保留既有严格结果汇报规则。来源不取注入文本，活动不取会被 `retention.viewed()` 刷新的 Execution.last_activity_at，而取真实转换/回执事件时间。
5. **容量边界**：每会话新增准入上限 4096 个事项+承诺权威目标、16 MiB 语义载荷；旧超额可读，新建超限明确 CAPACITY，保留原始输入及义务，已有目标允许有界更新/关闭。回执放 journal/索引，不在目标或 prompt 中无界数组。诊断每页最多 100 且字节受限。工作投影最多 12 事项槽、32 KiB 渲染数据，同时受 #123 实际 token 预算约束；有效限制及 OPEN 剩余义务优先，再当前/最近终态、其他活跃/冷却项，按时间/ID 确定排序。明细历史通过稳定 ID 查；省略不删权威，Main 看有界计数/查询入口。完整 OPEN 集合装不下时采用 R2 的显式有界投影及 Main 查询，不因条目数量溢出阻塞 Main。重算真实 metadata_bytes/prior_bytes，测 12/13、字节边界及旧超额，无历史清理。
6. **合法竞态和 Settings**：摘要与 Main/宿主回执投影可竞态；提取 await 模型时可与后续工作竞态，均提交时合并当前权威并检查真实依赖及 CAS。Settings 保留 Main/UI 独占门禁及 SETTINGS_BASE_CONFLICT；apply 中延迟宿主事项/承诺投影，Task 回执照常持久化，Settings 经统一合并提交后、Main 恢复前幂等追赶。测试合法 Task 回执并发、提交/追赶前后崩溃及失败解除门禁；不伪造被门禁阻止的 Master 更新。摘要政策升级；旧 bounded-summary-v3 作业保留冻结证据并走明确 policy mismatch/recovery，不静默解释旧候选；记录恢复入口并测试，失败不退出原文。
7. **条件落盘**：A 冻结可选 reason_code/error_fingerprint，代码包括 MET、PREDICATE_FALSE、RESOURCE_NOT_READY、INVALID_REFERENCE、INVALID_PATH、OUT_OF_SCOPE、PERMISSION_DENIED、IO_ERROR、DEVICE_UNAVAILABLE、UPSTREAM_TERMINAL_NOT_SUCCEEDED。缺失执行仅在有真实计划/依赖预留证明将生成时 NOT_READY，否则 INVALID_REFERENCE（含格式合法但未知 ID）。上游失败/取消为 NOT_MET 加终态诊断，保持期限/取消语义。`ready()` 仅状态/代码/指纹/证据变化才提交，checked_at 指建立此持久结果的检查，不伪装最近轮询；当前判断及期限仍用实时钟。指纹排除时间/易变文本；首次观察及恢复落盘。Hermes 同时负责 ready/conditions，schema 仍由 Codex 冻结；数千次稳定复查不增长记录，环境恢复能 READY。

补充：Master 来源复用 loop-claimed MASTER Input → inputAcceptedEventIDs；增量操作身份取 `loopID:messageIndex:callID`，payload hash 单存，不直接用包含 args hash 的 toolKey；宿主追赶用回执事件+目标。诊断禁止调用 viewed()。在线冻结、调用台账与防重复派发由 Codex 管理，Hermes 执行。C 技术上依赖 A，流程上保持 B 后串行等待交付。

## R2 处置：投影、溢出与 Scope

剩余三项阻断全部采纳，以下优先于此前溢出描述。

- **原子投影（A/B）**：每次普通事项更新（含 UI/候选合并）同帧提交 MemoryItemState 和修订后的 Consciousness 投影或明确溢出元数据。在提交时确定性选取，头部渲染不依赖实时钟/当前 loop；canonicalHeader 仍仅由一个 cs 记录决定，revision/hash 对应同一内容。即使目标不在选取槽内也推进 cs.revision。本轮冻结头不动，下一轮无需摘要即可见新快照。测试关闭摘要时下一轮可见和版本/hash 不变量。
- **不阻塞的溢出及真实查询工具（A/D）**：头部最多 12 个普通事项槽及 12 个承诺槽，共享 32 KiB 和 #123 token 预算。cs 新增可选有界承诺投影字段，完整 `cs.commitments` 仍是权威，canonicalHeader 不再全量序列化账本；旧记录按确定性有界选择兼容，不改权威。显示 total/open/selected/omitted、版本和查询句柄。A 增加 Main 专用只读领域查询（不是 owner diagnostics，也不开放 Task），按 ID/状态查询/分页，每次最多 20 项、16 KiB，游标绑定 revision，不落盘/不记活动。目标省略时行动前按来源关联查询。投影数量/字节超限不进入 CAPACITY_BLOCKED，Main 能继续接收完成/取消。完整文本仍在权威，有界详情须明确截断/引用，不能假装完整。真正 #123 token 预算失败沿既有容量恢复，owner 可通过 Settings 调整合法预算/模型或真实 UI 处置义务后重新检查，不自动丢来源。测试 13+ OPEN、查询关闭、旧超额、分页变化及零读副作用。另将新增嵌入承诺准入限制为 512 KiB，避免每个增量重写 16 MiB；旧超额可读，允许有界既有目标更新并明确拒绝进一步增长，不强制转换数据。
- **Scope 拒绝不振荡（C）**：Hermes 增加负责 `execution-runner.ts:run` 的 Scope 拒绝小段；冻结核心后实施。在 READY 前纳入现有有效 Scope 检查，保留执行时最终复查防竞态。稳定拒绝为 NOT_MET/OUT_OF_SCOPE，保持 WAIT_PRECONDITION；最终复查使用同一标准化条件集，不每次轮询 READY/WAIT 往返。真实权限变化可转换，READY 后撤权仍不允许效果。证据/指纹不含检查时间、mtime、size 等易变值，除非其改变实际谓词结果。测试数千次稳定拒绝记录不增长、权限恢复及派发前撤权。Codex 复核此边界，不削弱最终鉴权。

Settings 保留已选的进展/活动持久投影延迟及幂等追赶；reviewer 建议只读关联作为可选简化，但单独只读关联不能更新已提交活动/投影，因此保留该机制及测试。复核记录链接已建立。无新增实施或真实调用授权。

## R3 处置：首次会话可见性及 Scope 分类

两项剩余阻断全部采纳。事项/承诺增量绝不修改 maintenance_version、last_job_id、settings_application_id。下一轮分三类：v3 已启用头部重建已提交有界头；旧 v2 继续 `workingMemoryMessage(cs)` 新版本及既有 covered-prefix 语义；尚无头部的新会话通过原始历史中的持久化权威工具结果可见，不伪造维护头。三类分别测试摘要关闭时事项和承诺更新及下一轮采用。后续真正维护遵守候选约束，不提前退出原文。“当前/最近”排序指最近已提交事件次序，不取实时钟或当前 loop。

A 冻结、C 在 READY 与最终派发一致映射：SCOPE_ARCHIVED/SCOPE_ROOT_CONFLICT → NOT_MET/OUT_OF_SCOPE，指纹含 scope、拒绝种类及有效权限版本；SCOPE_BUSY → NOT_MET/SCOPE_BUSY，按占用 execution ID 排序，不含时间；非法路径/INVALID_SCOPE_ROOT/SCOPE_ROOT_RESERVED/符号链接策略拒绝 → UNKNOWN/INVALID_PATH；EACCES/EPERM → UNKNOWN/PERMISSION_DENIED；必要 Scope 根 ENOENT → UNKNOWN/RESOURCE_NOT_READY（不同于已成功确认 RESOURCE_PRESENT=false）；EIO/其他文件系统检查失败 → UNKNOWN/IO_ERROR；已成功检查设备不可用 → NOT_MET/DEVICE_UNAVAILABLE，无法检查设备 → UNKNOWN/DEVICE_UNAVAILABLE。稳定依据使用真实目标及错误类，不制造新来源。

每一类稳定拒绝/UNKNOWN 均测试不增长记录；修复根目录/权限/I/O、释放 busy 后合法复查可推进。此表覆盖此前 blanket OUT_OF_SCOPE 描述，最终鉴权仍保留。Main 查询游标失效明确要求重读；测试 Task 进展频繁时可用准确 ID 有界查询取得进展，不依赖完整分页稳定。

## Master 执行阶段调整：真实模型验收

Master 明确：真实模型测试阶段不要求通过 benchmark，当前其基建尚不完善。F 改用隔离开发域、正常 Main 入口的定向真实模型测试，验证本 issue 的行为和状态证据，不以 benchmark runner、基建或评分通过为门槛。保留已批准的模型身份核实、96 次总调用上限、冻结及防重复派发、首次失败和隐私隔离。历史 benchmark 轨迹可作参考，不作为启动或交付的阻断依赖。程序正确性测试与真实模型证据仍分别报告；不宣称完整 benchmark 通过。
