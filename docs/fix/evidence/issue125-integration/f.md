# #125 F · 真实负载与逐项判读 / Live workload and case judgments

[主结论 / Review package](local-pr.md) · [中文计划](../../fix_20261213_issue125_integration.md) · [English plan](../../fix_20261213_issue125_integration.en.md) · [入口 / Driver](c.md) · [工具 / Tools](tools.md) · [处理机会 / Opportunities](opportunity.md) · [负载表 / Workloads](workloads.csv) · [分角色 / Role data](roles.csv)

2026-12-14 HKT · **14 条主场景均实发，12 条到达脚本终点，2 条未完成**。REVIEW_REQUIRED 只表示可判读。下表保留失败，包括完成脚本后的语义错误。每个场景各自使用同域同版，不拼接轨迹。9 个早期尝试和 2 个另冻对照在主分母外。

All fourteen primary scenarios ran. Twelve reached manual interpretation, two ended prematurely. A completed script conveys no semantic grade. Each trajectory used a single build and domain. Nine earlier attempts and two independently frozen controls are outside this denominator.

## 条件与首错 / Conditions and first failures

沿 [D](d.md) 的非部署 Mac、独立 PG 和[实测配置](../../../../test_case/online/issue125/plan.ts)。只在 `App.open` 测试注入使用原授权 OpenCode Go 和 DeepSeek V4.1 Flash。目录标记 1017，1,000,000/384,000，请求和返回均为 `deepseek-v4.1-flash`，底层权重未知。先独立探针，按修订 Go 聊天路径核会话、工具、推理回放、流终止与 usage。未改生产入口。五角色窗各 100,000，安全 5,000，Main/Task 工具 4,096，Main World 预留 5,793 按载荷计。常规输出 4,096，摘要与对齐实际 4,096 或 8,192，可用输入 86,808 或 90,904。压缩 0.30/0.60/0.80，profile on、recall shadow。普通维护 8 轮或 60 秒、最小间隔 120 秒，另开固定 120 秒对齐。真实时间、真实退避。未强删原文或人为清空积压。

The linked Mac setup and driver used an isolated PG and test-only model injection. The authenticated Go catalogue, requests and responses identify the service and model above, with underlying weights unknown. Independently probed before workloads. Checked session, tool and reasoning replay, stream termination and usage. Production entry unchanged. All five roles used the listed window and reserves. Regular output was 4,096, with observed summary and alignment limits up to 8,192. Ordinary maintenance at eight turns or 60 seconds with a 120-second minimum remained separate from fixed 120-second alignment. Real clocks and backoff, no forced eviction or unlimited drain.

| 版本 / Build | 保留处置 / Retained evidence |
| --- | --- |
| S · f01, f02 | 驱动错拦合法 partial 和本地审批说明。后续放行合规提案，验收仍要求完整核验。 / Harness rejected partial coverage and local notices. Later allowed valid proposals while retaining the full final checks. |
| `878c493` · f01a, f01b | 原题一项不完整。显式 full 两项通过，续读递归指针丢失答案，关闭时一条在途对齐 UNKNOWN，永不重发。 / Original had one partial check. Explicit full passed both checks but missed the answer behind nested pointers. One in-flight alignment at shutdown remains UNKNOWN. Never reissue. |
| `f1082a9` · f02a, f03 | 先停新派发再等在途响应或原超时。strict 一次授权写，World 回读受限。同段 low 连续四次仅推理、无正文。 / Shutdown now settles existing streams. Strict wrote once. World readback was constrained. Four low-effort responses exhausted output on reasoning alone. |
| S2 → S3 · f01c, f02b | S2 集成工具修复。两项无工具探针后，S3 起仅对齐禁推理、无 effort，其余四角色 low。原题两项 VERIFIED，摘要截断后追问遇容量门禁，驱动未等合法重试。strict 单次获批写入后内部只读被测试拒绝，任务失败。 / S2 includes the tool fix. Two probes supported disabling thinking only for alignment. Research verified both checks but the harness stopped before a scheduled retry. Strict failed after the test blocked a post-grant read. |
| S4 · f09 | 允许一次原定容量重试和受限写后核对。T3 上界 151 摘要重试提交、提取合并，仍需 owner 处置约束提案，另有独立 World 待批。无下一自动机会，驱动误报无进展，保留未完成。 / S4 added the scheduled opportunity and limited verification. T3 still required proposal disposition after merge. Independent World approval also remained pending. No automated next step. Kept the harness failure. |
| S5 | 仅在指定保留用例记录待审缺口，无新增审批、完整周期或退出资格。 / Allows explicit proposal-only gaps for designated retention cases without granting approval, completion or exit eligibility. |

## 任务、时间和语义 / Execution, time and semantics

- **f01d S4 · default，INCOMPLETE。** 任务实耗 44.742 秒，两次 HTTP 200，单一来源，两个检查均 partial，Main 如实报告 NOT_VERIFIED，终验 INCOMPLETE_CHECKS，追问与重启未测。短问排队、首次完整模型回复、处理完成分别 3.363/6.376/6.431 秒。另冻 **f01e S4** 显式 full，任务 26.972 秒，两个 VERIFIED，后问同一执行用 task_query、memory_read 找回缓存限制原句，重启不重复。短问 4.245/50.996/51.079 秒，含普通摘要 43.527 秒。两例各有一次摘要失败未到重试。对照不能替换原题。
- **f01d** executed autonomously. The single source supported two partial checks, reported accurately. The original stopped before follow-up and restart. The explicit full control **f01e** verified both checks, retrieved the cache rule and restarted without duplicate execution. The timing triples above measure queue, first complete model response and handling. Ordinary summary work delayed the control. Both ended before a pending retry.
- **f02c S4 · strict。** 两次重启、三个进程，审批前零写，唯一真实测试授权 CONSUMED 后恰写 18 B 一次，0 命令、0 推送，未实际调用写后只读，52.726 秒。核实实物，C1 仍为 CLAIMED。default 为 DEFAULT_NORMALIZED，strict 为 MASTER_EXPLICIT，均 rev1，Task 载荷 world_access=false。审批和拒绝、普通决策与缺必要信息的区分另见 [B](b.md)。
- **f02c** restarted twice across three processes. No pre-grant write. A single consumed test grant produced one exact file, no commands, push or post-write read. The artifact was independently checked. Its reported criterion remains CLAIMED. Mode sources and isolation are listed above. See B for rejection and decision controls.
- **f03a S3 · World。** 停机跨期后提醒只触发一次，晚 2,628 ms，处理 12.577 秒。旧地点 SUPERSEDED，新地点 RETRACTED，冗余笔记已撤，底稿保留，清点与等待承诺取消。旧条件仍 LIVE，不构成授权。第 3/5 条因无依据约束、摘要截断触发容量保护，估算 125,054/99,050 均高于 86,808，各一次 POST，到期后 231/191 ms 复工，390.980/384.603 秒才完成。末次索引 1,099/1,099，批内积压消退。五段查 47，尚有 6 个 claim，未证该例回绕。
- **f03a** fired the overdue timer once after restart. The correction, retraction, retained draft and cancellation took effect. The old condition conferred no authority. Invalid constraint and truncated summary forced two long guarded waits despite one delivery each. Both resumed on schedule, and the index caught up. The sweep remained incomplete.

### #145

- **f04 S4 · T4。** 四批长文、8 个普通完整周期，边界 57/93/126/155/173/209/238/338。93/126/173/209 分别关联退出，3→5、7→9 后继正文无重合，2→3、6→7 各重合 280 行。末次索引 898/898。换进程后答对原件与限制，但两个细节已在工作记忆和 World 常驻，保留 2/2，严格冷用 0/2。
- **f04** covered eight separate complete cycles. Four batch exits were proven, with overlapping text at two earlier comparisons. Both details survived restart as resident information. Correct retention gives no strict cold-use credit.
- **f05 S4 · cold。** 七个普通完整周期 37/61/97/141/165/201/235。册一与三在 61、165 后退出，帧 169、403 核实摘要、提取合并、来源证明与投影。后继实际请求无原行、无未结工具；头部、World、工作记忆、回显及工具历史无四项答案。换进程索引 502/506→507/507，首问 #518。两次 memory_search 命中 MASTER 原件，码点范围 [122,322)、[345,545)，水位 518/521、partial。按事件、范围、正文摘要核对 #559 携带原片。后续 memory_read 在 #575、#588 再证。逐字采用 4/4，B4 取代 A3，原稿仍等通知，未建任务。末次索引 645/645，另一次问后摘要截断未到重试。
- **f05** independently proved two covered sources, merged extraction, actual eviction and no answer-bearing residue before the first post-restart question. The two partial searches delivered original slices into the next real request. Later reads confirmed them. All four answers were exact, correction and waiting obligation intact. Neither full recall nor exclusive causation by the later reads follows.
- **f06 S4 · T5。** 真实静默 1,244.696 秒，冻结 112，两轮 113/138 查 36/40、0 洞。实际 Main #196→400 记忆块 4,061→4,926 B，普通维护改写内容，未证相同内容稳定性。抢占自 Host 接收起 4.700 秒认领、7.354 秒处理。第 10 步截断，5 分钟后原定重试恢复，第三、四轮完成。一次已前向确认的追加因字段前像不符未发布。第 12 步及重启后第 14 步均正确采用装订、校样与等待条件，末次另有未到期截断。
- **f06** completed the frozen prefix and wrapped during real silence. Ordinary maintenance changed the visible memory, leaving identical-content stability unmeasured here. Interaction proceeded before a full sweep. Step ten recovered on schedule. One confirmed proposal failed its field precondition. Both answers, including after restart, were correct. A later truncation remained pending.
- **f07 S4 · T1。** World 已为 190，摘要仍为 240。前向确认后同事项修复一次，保留原范围并明示新值优先。答对 190 和两套带签样，擅加双方各留一套，整答失败。 / One confirmed same-item correction. The answer used the new value and quantity but invented a distribution rule.
- **f08 S4 · T2。** 两项义务保留，答允真实，未执行。完整采用 1/2，议程遗漏频次，另 1/2 部分采用。自然漏记 0/2，修复率不适用。 / Both obligations persisted. The reply omitted frequency on one. No natural omission to repair.
- **f09a S5 · T3。** 新域 7 个普通周期，无需 gap。事件 232 取消两项，#419/423 原身份已取消，#544 摘要另建副本。事件 407 恢复一项，#786 同身份只等通知核邮编。#1165 拟用旧取消，#1263 被新来源判 SUPERSEDED。#1207 拒绝的是另一草图提议。#1461 另建副本仍称两项取消，未见对该副本的纠正提议。原身份与实答 5/5 要点正确，银墨待审，未错误执行，保留矛盾副本失败。
- **f09a** completed seven cycles without a gap. Both original items were cancelled before a summary created a separate record. Later restoration narrowed one original correctly. A newer source defeated stale cancellation. The rejected sketch proposal targeted another item. All five answer points were correct but the contradictory duplicate persisted.
- **f10 S4 · T3U。** 在途后续原话已查，同身份恢复仅英文版且待通知，回答正确，未执行，末尾多问是否立即开始。未出现自然漏记或旧取消发布机会。 / Restored the original identity with the narrowed scope. The answer asked unnecessarily about starting. Neither an omission nor a stale publication attempt occurred.
- **f11 S4 · TO。** 4/4 原话退出，整项全漏 0/4。描图纸的每册数量限定部分遗漏 1/4。四段对齐可见原件，修复 0/1。实问靠 Log 找回，主目标采用 4/4。可选帮助和 Master 自己的工作被额外建项，未获执行授权。答复提写入失败却未交代后来已成功收窄。
- **f11** lost a quantity qualifier after raw exit. Four alignment segments saw the source without repair. Log retrieval supported all four answer targets. Extra items lacked authorization and the answer omitted a later successful scope update. Correct use cannot substitute for alignment repair.

## N1 / N2 · 争用与重读 / Contention and repeated reads

**f13 S4 首次无关更新失败。** 在干预前输入估算 104,735 > 86,808，两次普通摘要的 items 数组合计分别 2,102 和 2,361 UTF-8 B，超过 2,048 B，与输出 token 上限分开。两次均正常 stop。首个作业上界 50 的末片在 5 分钟后重试成功，第二个作业上界 148 的首轮又失败。达到预定一次重试边界后封存，仍有 1 个输入 CLAIMED、1 个周期待办。本次关停早于下一次机会。后续在[同链副本](f13-recovery.md)恢复原输入，未改本组数据。另冻 **f13a S5** 仅补在途干预。两次有效观测 1/2。

**First unrelated run failed before intervention.** Both outputs ended normally but exceeded the independent serialized item limit. Only the earlier job completed on its scheduled retry. At the planned stop one input and one cycle remained outstanding, before the next job was due. See the [isolated successor](f13-recovery.md) for later recovery outside this denominator. The independent control supplied the only observed intervention across two attempts.

实际三组干预点均在第二段 current-work，初读 6 条 584 B，到期至启动及段耗时分别见表。均 NO_CHANGE，无当段替换。跨轮或通道再次出现相同 6 片分别 12/60/39 次，1,636/6,308/4,030 B。未触发 [B](b.md) 的前向重查竞争点。下表按每轮 `read_ref` 与实际请求均可证的原文计，按来源、版本、内容和范围去重，排除无正文派生行。轮内计数不能相加当作跨轮去重值。

All three live points occurred in the second current-work segment. Each first read six slices totaling 584 B and ended NO_CHANGE. Follow-on reads across channels or sweeps are counted separately above. The targeted forward-check race occurred only in B. Per-sweep counts below require both a durable read plan and a wire slice, deduplicated by source, version, bytes and range. Derived rows without bodies are excluded.

| 条件 / Arm | 到期至启动、耗时 ms / Wait, duration | 事项+承诺 × World = 实读 / Actual | World 重读次/B / Repeats | 全部正文次/B / Reads | 重读次/B / Repeats | 段/查/洞 / Segments, checked, gaps |
| --- | --- | --- | --- | --- | --- | --- |
| f12 S4 baseline | 114, 3912 | (1+1)×3 = 6 | 3/58 | 34/8398 | 18/3084 | 6/63/0 |
| f13a S5 unrelated 1 | 52, 4165 | (1+1)×3 = 6 | 3/58 | 35/6930 | 19/3674 | 5/50/0 |
| f13a S5 unrelated 2 | — | (1+6)×4 = 28 | 24/462 | 122/19987 | 104/16537 | 10/137/0 |
| f14 S5 Settings | 103, 4278 | (2+5)×3 = 21 | 18/348 | 131/41118 | 115/36044 | 12/151/0 |

- 三者均未把场地事实当成交付，无执行或虚构期限。f12 另加无依据的登记前提。f13a 在请求发出后、响应前新增事实 130 生效，首轮上界 102，第二轮 141 已覆盖。四条笔记均生效，末答误称仅在会话，另将两条泛化成几条。五次修订未通过来源核查，末次摘要 2,180 B 超限，尚未到重试。
- f14 排队至 Settings 生效约 11.770 秒，实答用公制。#346 拟改为三条获授权录入、花园未记，仅引大厅原话，证据不足，UNSOURCED_PATCH 未解决。末答前未读取三条 World 原件，笼统称四条均未记录有误。三条 MASTER 笔记已生效，地点实体尚未归属。
- No arm treated site facts as delivery or acted. The baseline added an unsupported prerequisite. In f13a, update 130 landed in flight and was covered by the second sweep. Four notes persisted despite a contrary answer. Five patches lacked adequate sources. A later oversized summary was pending. In f14, Settings took effect and the answer used metric units. The proposed correction covered three authorized records and an unrecorded garden, citing only the hall. The rejected patch stayed unresolved. Three notes were live without a location assignment. The answer incorrectly denied all four.

## 主分母与审计 / Primary denominator and audit

- 总时长 22,701.643 秒，82 输入 81 HANDLED，6 次换进程。初始就绪最慢 388 ms、重启 1,201 ms（不含派生）。从接收至认领、首个主请求、首次完整模型回复、完成的最坏观测依次 4.700/371.116/374.926/390.980 秒，未完成不计为零。快照 RSS 峰值 456,294,400 B，CAS/PG 末次可见峰值 33,308/65,904 KiB。38 次同水位双读一致，其中 5 次索引落后。末次 13 个域追平，f01d 182/186。
- 59 个普通完整周期，Settings 另 1 个。普通摘要失败 12，7 次到期后 30–297 ms 开始重试并提交，余 5 个未到期（f01d、f02c、f05、f06、f13），末次未合并提取 0。184 个 pending 快照含合并。176 段对齐中 173 NO_CHANGE、1 COMMITTED、2 STALE 后替换。无并行段或重复发布迹象。18 轮完整扫描，6 轮未完。首次到期至开段最慢 329.542 秒，单段最慢 9.661 秒。到期点最老输入 351.657 秒、周期 474.730 秒。
- 12 条可核第二次到期。World 有 1 输入，T4、cold、T1、T3、T3U 各有 1 周期（T4、T3 各 1 未合并），之后追上。f13 有 1 输入和 1 周期，该周期后来完成，输入仍阻塞。其余 5 条无这三类积压。研究与 strict 未观察到第二次到期。
- Total elapsed across runs was 22,701.643 s with 81/82 handled inputs and six process changes. Maxima above distinguish readiness excluding spawn, claim, first Main request, first complete model response and handling. Snapshot sizes exclude missing observations. All 38 repeated diagnostic pairs agreed, five with a lagging index. Only f01d ended behind.
- Seven of twelve failed summaries became due and committed. Five had no due retry yet. Pending snapshots include coalescing. Two stale segments were replaced, with no observed overlap or duplicate publication. Eighteen sweeps completed and six remained open. At the second due point, six transient backlogs later cleared. The unrelated run retained a blocked input. Five other runs had no such backlog and two lacked a second observation.

[workloads.csv](workloads.csv) 的时长和年龄以 ms 计，容量按列名，空值为缺测。`cycles` 只计普通完整周期。[roles.csv](roles.csv) 按角色分列本地估算、实际 prompt、缓存、未缓存、输出（含推理）、响应头和完整流耗时之和、占用和预留。`all` 可跨角色加总。阶段相互重叠，严格追加要求同参数且旧 messages 完整保留。未出现的组合无观测。缓存仍占窗。对齐本地估算占用最高 99.29%，实际 prompt 峰值 36,670。真实输出、维护内容和分工变化，不推断命中率因果。两表的 control 均仅指 f01e、f13a，f12 属主组。

Workload times and ages are milliseconds. Blank fields are unavailable. Cycles count only ordinary completions. Role rows separate local estimates, prompt and cache components, output including reasoning, summed response-header and full-stream latencies, occupancy and reserves. Sum only `all` across roles. Stages overlap. Stable append requires unchanged parameters and preserved prior messages. Missing combinations are unobserved. Cache counts against capacity. No causal cache comparison. The control group contains only f01e and f13a.

主组 693 次，prompt 6,405,431（缓存 2,989,056），输出 508,123（推理 326,101），usage.cost 约 $0.8081。另两对照 45 次。25 实测域 898 个确认响应，8 探针另计，共 906，prompt 8,626,762（缓存 4,405,248），输出 715,376（推理 475,268），usage.cost 约 $1.0132，list_cost 约 $1.0757。末 44 次恢复额度汇总与用量及列表金额相符，usage.cost 为零。实际扣款及剩余可用额 UNKNOWN。另 7 模拟域。32/32 原报告重算一致，15 REVIEW_REQUIRED、10 INCOMPLETE、7 FIXTURE_ONLY，各域原 PG 与独立恢复副本四表相符、均停。F 私有清单 SHA-256 `e988c1fa67c5e8d2d37e2ede7118ccb59aea09d4f1d373e0f98cce7872847c38`，35,329 项，371,869,585 B。

Primary totals exclude 45 control responses. All 25 live domains plus eight probes yielded 906 confirmed responses, apart from one unresolved historical send. The last 44 matched the usage aggregate and list amount with zero reported cost. Cost fields do not establish actual debits or remaining funds. Seven fixture domains bring sealed replay to 32/32 matching reports. Four PG tables matched each independent restore. All original and restored databases stopped. The digest identifies the private F allowlist.
