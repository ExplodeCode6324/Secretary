# #8 P13 · 历史原文退出与证明

> 2026-12-16 范围更新。以下为 R3 复核时点的计划。Master 已暂停 200000 固定窗口的冻结与交接。两臂共用窗口的调整另案处理，原有证明和准入要求继续有效。

R3 独立复核计划增量。本工作包未创建候选头，下列提交均为准确基线。Secretary 分支 `codex/benchmark8-p13-hard-cap` 以 `9977559226c5fee14f333d43dfecaa9ca1491d9b` 为准。Benchmark 分支 `codex/issue8-p13-hard-cap` 以 `8173c79cad496d475b0e34b0b787b58ef786e4da` 为准。两者均以 `main` 为目标。下文 S 指 Secretary，B 指 secretary-benchmark 的 `test_case/online/benchmark/measurement`。本包只涉及证明和版本绑定。

## 1. S 保留原件并区分两种退出

- 沿用 Main 现有压力触发条件。普通整理维持 30% 目标和完整周期证明。整理后估值超过 floor(0.35 × usable_input_tokens) 时，再从活跃视图移除可安全召回的历史原文。预算与 Main 保持一致，包含工具和适用的基线。保护当前轮次、受保护尾段、工具请求与结果组、system、记忆头和布局。保持原检查点、身份和权限。摘要失败、提案未决与 35% 不可达分别记实。仅上下文裁剪成功不能覆盖工作记忆的最近成败。不得推进覆盖水位、代替裁决、豁免来源或生成虚假周期证明。
- 选择时检索须就绪且水位追平。只选同会话唯一、已处理、仍获准访问的来源。纯文本输入通过 `store.inputAcceptedEventIDs`、原件载荷和认证后的 `main.message` 出现位置绑定，再用 `memory-sources.ts:302–466 logSourceDocument` 核对接收事件、生产者、正文哈希和唯一原件 ID。环境输入沿用 `input-origin.ts handledEnvironmentText`。用户消息投影属于派生内容。最终答复须有唯一 stop 消息和确切 Log 原文。附件、工具回执和中间消息仅在另有可核验召回依据时才可退出。禁止暴露任意 CAS、派生内容或已撤回来源。保留 `memory_search`、有界 `memory_read` 的权限、来源及偏移校验，覆盖撤回和索引不可用情况。
- 普通整理仍走 `context.compacted` 和 v2 输入投影回执。独立的 `context.hard_limit` v1 事件按下表记录。结果为 REACHED 或 UNATTAINED。软目标独立记录。仅变更映射时关联新作业，保留输入投影回执和最近工作记忆作业。只记录实际移出项。未移出时计零，部分移出后仍超限亦须记录，普通阶段已退出项不得重复记入。硬裁作用于已投影前缀，后续整理、重启、重放和 Settings 保持已退出项不复活。同轮 `advanceMemory` 限于携带现有映射字段。`memory-summary.ts:90–124` 与 `settings-memory.ts:163–185` 仍用 `main.message` 和待处理原引用构造摘要来源。
- S `test_case/online/issue125/report.ts:278–318` 保留普通裁剪前 ≥0.60、普通达标后 ≤0.30 的断言。硬裁元数据单列。`continuation.ts:26–107` 及 `report.ts:403–469` 的旧退出清单按原生日志顺序和确切身份排除首次由硬裁移出的 Input 及后续追认，包括相邻 Main 间发生多次裁剪。保留原始差分、部分移出及失败。严格 `checkColdExit` 仍要求本次新发布的普通回执、合法祖先、考虑前完整周期证明、相邻 Main 实际消失、索引追平、无复活、重启以及独立的后续工作完成。仅硬裁必须不能过门；混合时只认有独立普通证据的来源。

```text
version=1, mode=HARD_CAP, intent_event_id, session_id, source_context_id, loop_id (nullable),
considered_journal_sequence, journal_digest, indexed_sequence, before, after,
cap_tokens, target_reached, hard_limit_reached, result, reasons,
hard_inputs=[{input_id, accepted_event_id, message_event_id, body_hash}],
reply_event_ids, continuation_event_ids, job_id (nullable)
```

## 2. B 禁止把仅活跃视图退出算作普通退出

`v3/secretary/evidence.ts:42–82` 从累计已观察到的来源和相邻实际请求构造自然退出候选，不看裁剪事件。`v3/lifecycle/exit.ts:433–492` 还可能在观察点前找到较晚才完成的周期。仅更名事件无法防止事后追认。诊断字段表达实际请求差分，删去其中硬裁 ID 会破坏 `formal/secretary/native-projection.ts:661–674` 的精确前驱对比。保留原字段和全部原始检查点。

在正式帧的共用读取入口加只读排除条件。成功路径 `formal/secretary/index.ts:255–257` 先结束适配再 `witness.publish`。发布、机制题截止点、调用见证、封存证据和 W 审计都经过 `formal/secretary/lifecycle.ts:23 framesOf`。复用 `formal/secretary/native-store.ts` 和 `native-proof.ts` 的 H2 原生日志解码与对象校验，可用小型函数集中排除逻辑。日志载荷本来就封存。不新增 worker 请求、公开诊断接口、授权、真实调用、第二套流水或通用递归取证。

1. 绑定新证据摘要，核对冻结、域、会话、逐代连续事务、前驱摘要、游标和结束水位。将每笔 Main 与调用及 `model.payload` 事务绑定。在该边界读取主机 `context.hard_limit` 事件，对照接收事件、已处理 Input、带标签原消息和正文哈希，核对生效映射与同事务上下文作业、意识记录。缺失、歧义、冲突均不得产生自然退出资格。完整隔离重建仍是独立前提。尽量在一次读取内复用解码结果。
2. 在独立读取视图仅剔除硬裁首次移出输入的自然退出资格，覆盖后续重复出现的同一相邻请求对及补完成。截止于右侧 Main 的原生事务，不得用未来信息补判。保留同一请求对中其他正常退出、原文缺失、重启与重置信号及原始失败。普通退出须对照普通裁剪和当时已完成的匹配周期。硬裁、延后裁决或事后重试本身均不得供应正证。若失败臂先发布后停域，缺证先不授自然退出，保留首错且不得准入。其他消费者不得改读未过滤检查点另行追认。
3. W4 和固定 200000、两切各 12/12、独立完整周期和递增边界、现行固定窗见证与延续规则、同域重启、后续工作及全部路由、隔离、UNKNOWN、重试门槛不动。`formal/host/isolation.ts:1353–55` 的失败重试分支须有真实超容量。`native-retry-maintenance.ts:214–260,812–827` 严格限定事务顺序。35% 不可达但仍低于总容量不能伪装成该拒发。不支持的事务组合仍阻断，不追加启动或模型机会。
4. 在 `formal/secretary/native-store.ts nativeEvidence` 绑定新的硬裁解释版本。更新定向 native-store 测试新值，P12 摘要 `39f4000f5bd1a75c8fb41670ac978a5416e43b6940834b470b53176cf33b994b` 移入拒绝反例。P12 同轮投影及证据隔离不变。历史批仅用各自原冻结读者。

## 复核后的实现约定

**1. 唯一映射。** 唯一持久化的硬裁执行依据是 `Consciousness.context_compaction` 中的作业、精确检查点来源和替换引用。硬事件只供审计及否决自然退出，不能再次裁剪。完整检查点按原边界分组，只在前缀执行 `applyCrop`，验证工具组，规范化宿主头，再由 `applyInputProjection` 仅应用普通回执链，最后接回完全不变的活跃尾段（`context-projection.ts:526–562`）。再次裁剪以已应用映射的前缀为输入，累计替换仍绑定原检查点。硬作业和映射同事务提交，不动 `input_projection_ref`、`last_job_id`、待处理来源和水位。重启时，原检查点精确命中映射则应用，否则已有投影视图不得复活原文；禁止模糊匹配，未知或冲突不得冒险派发。无新工作记忆时 `advanceMemory` 只携带原两种映射字段。Settings 先取投影后的 `retained_ref`，激活才清映射（`settings-memory.ts:246–257`、`settings.ts:645–681`），原始增量继续可处理。验证下一检查点前崩溃、活动重放、新轮次、再次裁剪、Settings、撤回及身份冲突。S 两个退出清单均应在首次回执去重前按来源和事务先排除硬裁首次移出，包括相邻 Main 之间先硬裁后普通整理。硬事件不提供正证。

**2. 独立拒发与停机路径。** S 的 `context.hard_limit_intent` 对应 `context.hard_limit` v1。仅因整理后硬限未达而扣留 Main 时，应用状态为 `CAPACITY_BLOCKED`，由宿主精确赋值 `recovery_error` 为 `CAPACITY_BLOCKED: CONTEXT_HARD_LIMIT:<outcome_event_id>`，走下文独立提交路径，绕开 `main-loop.ts:1096–1121` 的整个普通错误格式化流程。末段须对应当前私有结果事件，禁止模糊匹配。不伪造 `model.capacity_blocked`、wire、模型调用或用量。保留原摘要错误及待裁决状态。同时真超容量时，保留原生拒发、预算与首因，另记配对的硬限决定，恢复需同时满足适用的两项检查。`memory-maintenance.ts:328–355` 不得在硬限仍未达时仅以普通容量可容纳而解除阻断。

- B 派发先经过 `v3/secretary/index.ts:1211–1215,932–959`，之后才是外层正式步骤检查。复用原 worker 的 `blocked` 回包和 `v3/secretary/native.ts:106–132 initialBlock`，在同 epoch、会话、日志序及摘要内读精确令牌和结果。核对活动轮或空闲边界、所有者、来源检查点、结果 ID、意图、事件配对、提交前摘要、角色、日志顺序、阈值未达、可用预算、本地拒发及无本次真超容量竞争。补充私有证据限于 ID、哈希、版本和数值。保留原 First 对象与真超限路径。原 `block` 取本会话最近一次容量事件（第 51–53 行），可能为旧证。独立硬因、令牌歧义或绑定不完整均不得复用旧事件授权重试。不增加 HTTP GET。
- 在 `block-probe.ts:70–149` 中先核硬因和稳定边界，再考虑反馈终局或 `pendingOriginal`。保留原 block 及 frame，记录本次首读和独立原因。在 `retrySchedule`、退避、等待、启动前以 `FORMAL_SECRETARY_HARD_LIMIT` 终止，不落入 `index.ts:1140–1149` 的通用错误改写。非派发动作只在已经阻断时复用同一只读 worker 边界，无需输入。核实实际帧并把硬因交给 `formal/secretary/index.ts:267–289`，不伪造派发帧或恢复回执。缺失或格式错误按未能确认而阻断。记录失败仍保留首因。`formal/run.ts:71–81,94–96,284–298` 保留首错、已保留动作 UNKNOWN 与本臂 INCOMPLETE，即使该次 Main 确为本地未发。
- `formal/host/isolation.ts:1997–2008,2043–2056` 采用下文 R3 首错与证明规则，禁止硬因进入容量重试、反馈或维护证明。不得据此放行隔离或诊断。独立的传输、早先恢复、原生、停妥和副作用检查照做，正式准入不动。硬事件不能证明 provider 超限。新证据版本绑定此规则。

**3. 必需反例。** 35% 至现行触发线之间须可正常前进，不提前硬裁，达到触发线后仍能正常调度整理。合法重启、显式恢复和既有正常恢复在满足全部适用限制后均应继续。覆盖 35–100% 本地硬失败，虽有较早真超限仍不启动或进入原重试证明，另测同时真超限、令牌冲突或缺失、不再投递后续动作。阈值不可达时仍保护当前输入与工具协议。

**R1 其他备注。** 原封存格式和对象遍历不变，维持 `nativeVersion = native-store-v2`，在 `nativeEvidence` 升解释版本。v1 硬结果仅含 ID、哈希和预算等值。`journalSlice` 已逐条按类型、长度、摘要、媒体类型和规范路径校验事件载荷（`native-store.ts:112–142,270–286`）。只校验已知字段，拒绝未知引用，不把任意字符串作路径。若写入方引入 ObjectRef，冻结前须按新增字段显式验字节并重评格式版本。`framesOf` 只用传入的 H2 引用和读取函数，无直接文件访问。失败臂停域前发布、恢复数据不全均不得因缺代次而获得默认通过，不以次错覆盖首错。历史封存仍用原读者。

## R3 · 终局与重放

### B 的首错和终局隔离缺证

现场停止与双禁封存重读均分列业务和隔离两项结论。

1. **业务终局。** 保留 H2 首错 `summary(id).first`、摘要和动作 UNKNOWN。`formal/host/isolation.ts:1997–2008 inspectIsolation` 仅扩展识别首错的有限集合。stock 仍只认 `FORMAL_CAP_UNKNOWN` 及其原检查点例外。非 stock Secretary 保留 `FORMAL_SECRETARY_CAPACITY_BLOCKED`，仅在已核对的冻结 spec 和日程绑定 P13 新 nativeEvidence、支持的目的、轨道和 Secretary 臂时增认 `FORMAL_SECRETARY_HARD_LIMIT`。ProkBot 不新增原因。按实际原因校验 SHA-256，继续要求 FAILED、INCOMPLETE、pending 动作及原有冻结、所有者、动作、游标与时限检查。不得把其他首错换为硬因。合法硬因不触发 `FORMAL_ISOLATION_FIRST_ERROR`。错误原因、摘要或臂仍拒绝。原生结果缺失或不一致单独计证据问题，不重写 H2。保留 `continuation.ts:25–42` 对宿主错误、首错、head 和 pending 的精确比对。
2. **隔离处置。** 识别到硬限首错后，在 `isolation.ts:2043` 分流前独立追加必有阻断码 `HARD_LIMIT/TERMINAL_ISOLATION_UNPROVEN`。业务原因另核同边界补证、封存事件、会话状态与令牌、意图、检查点、作用域和预算，并单列 VERIFIED、MISSING 或 CONFLICT。缺失或冲突时保留首错，再追加 `HARD_LIMIT/CAUSE_MISSING` 或 `HARD_LIMIT/CAUSE_CONFLICT`。本地拒发已核实也不产生终局隔离证明。retryEvidence、retry、feedback 按现有类型保持 null 或缺省，不调用 `capacityBoundary`、`originalRetry`、`retryMaintenance` 或反馈特例为本步授证。早先恢复、传输、保留、代次、动作、原生停妥、效果和操作核验及其阻断均保留。非投递动作失败仍受原动作检查严格限制，不伪造 deliver。
3. **影响。** 第 2148 行仍由 `safe = blockers.length === 0` 决定。上述缺证码必有，故即使业务原因 VERIFIED，仍为 `safe=false`。把“未取得终局隔离证明”与已证实的不一致或副作用分列，不据缺证断言发生泄漏。`window.ts:494–505,558–587` 返回 INCOMPLETE、不可续作，首错与隔离报告分列。`continuation.ts:56–58` 和 `diagnostic-window.ts:207–212` 仍须隔离放行。不追加下一臂、诊断，不选窗、不准入、不出分。即使另有隔离通过结论，失败臂也不能满足 `audit.ts:445–459` 的 34 步 COMPLETE。所有历史原判及门槛保持不变。
4. **B 验收。** 合成合法 P13 硬失败要求停止与重读时宿主顶层和内嵌首因、摘要一致，必有上述缺证码和 `safe=false`，无 FIRST_ERROR、恢复启动、恢复成功、诊断授权及选窗。覆盖旧容量事件干扰、结果 ID/会话/意图/摘要不符、缺原生载荷、更早独立 wire 首错、非派发失败、H2 首错摘要篡改、stock/ProkBot 或旧冻结冒用硬因。各自独立异常照实保留，不覆盖首因。真超限和 stock 照旧识别，错误锁继续拒绝，其他副作用阻断不得丢失。

### S 精确令牌与重放接缝

- **独立提交。** 仅硬限拒发时走 S 主计划 R3 独立提交分支，在权威边界持久化或绑定结果，合并写入 `Session.state=CAPACITY_BLOCKED`、精确 `CAPACITY_BLOCKED: CONTEXT_HARD_LIMIT:<outcome_event_id>` 与对应宿主拒发。整段绕过 `main-loop.ts:1097–1102` 的 `String(error)` 和索引后缀。索引不可用等原因仅入结构化结果，普通异常分支不改。索引未就绪、落后和正常场景均逐字节核对会话与拒发令牌，重启再核。不得有 `Error: ` 前缀或 `INPUT_EXIT_DISABLED` 后缀。篡改文本不得被认可或回退到旧的容量重试。
- **Settings。** 在 `settings.ts:680–685` 保留未决硬结果与意图。普通容量有余或 `MAINTENANCE_SOURCE_PENDING_CAPACITY` 都不能覆盖或清除未决的硬状态和令牌。激活后按当前受保护输入、精确投影视图及适用上限重验，仅重验通过才能关闭。测试带未决意图激活后仍未达、激活后重启、随后重验通过，确认原文不复活、历史失败不重算。
- **回执和历史读者。** `report.ts:403–469` 中硬事务携带旧回执且无普通压力时，新增普通退出行必须为零。去重前排除。断言 `scanCrops` 不把硬事件当普通裁剪，另测旧回执再出现时 `REUSED` 不能产生 EXIT。覆盖相邻同一对 Main 中另一输入确有普通新回执退出。仅新冻结读者启用否决。若需扩大 `framesOf` 内部参数，原读者与夹具的原始帧解码保持字节兼容。P13 正式路径强制有绑定的 H2 来源，缺源或摘要不符不得回退到原帧授证。历史冻结留在各自准确版本，不迁移、不重判。

## 3. 依赖与验收

A. S 负责写入、读取和分支锁。改 `test_case/online/issue125/plan.ts:336` 与 `integration.test.ts:47`。定向离线覆盖仅普通、仅硬裁后补成功、同一请求对混合退出、重放、无操作或部分退出仍超限、身份异常、索引缺失、同文不同 ID、受保护协议、原文复活。不得调整题目和冻结矩阵制造自然退出。

B. S 事件形态确定后，B 读者可先行，不依赖最终 S 提交。只用合成封存正反例补核上述情形、篡改缺件、停域前失败、同轮冻结投影、跨代身份、缺完整周期、任一切 11/12、旧锁和旧批拒绝。只做必要局部离线验证。禁完整测试、CI、回环、真实请求、预检、跑批、设施、旧域、两项暂停实验和看板操作。

C. S 精确提交复核后，仅派发会话在该干净分支及提交封存全新单场模拟 cold。双禁两读一致及独立验收后核对新标签、closed、digest(matrix(200000)) 及 digest(v)。`selection.ts:215–253` 要求 FIXTURE_ONLY、live=false、至少两次启动、无缺口、正余量、如有阻断须逐笔唯一恢复，并通过 checkColdExit 及分支、头部检查。P12 cold 不可转用。分支在矩阵摘要外，配置须重算，不得预设相同或替用真实运行。

D. 然后同步 `sut/secretary-v3`、`sut.v3.lock.json`、`v3/source.ts`、`formal/host/core.ts`、`examples/formal/{core-matrix,item-1}.json`、`docs/formal{,.en}.md` 和局部测试 `measurement-{formal-p4,v3-f}.test.ts`。保留 v2 和双 Pi。`formal/host/window.ts retired` 仅追加派发方所给 W12 完整批名 SHA-256 `538f424c7e5981c3c19666ee00b8f613aacef40d7d2f857f54a971fb7e2c393d`，旧表与 W07–11 不变。严格 W12 INCOMPLETE 和 P 未发送与后续独立诊断分开记录，不重开。更新双语计划、局部证据和索引，按准确提交独立复核。

E. 在含文档的最终干净 B 提交重算 `sourceFingerprint()`、`formal/host/work.ts conditions()` 工具链、证据和静态策略摘要，交叉核对锁、Git 链接、递归依赖和全部交付摘要。区分静态检查、派发方安装、真实切换、双禁容量读取和预检。把成对版本与私有校验摘要原子交接给派发会话。保留历史树和原判，无合并、部署、issue 外发或权限变更。
