# 记忆与提示词

## 请求组成

主会话请求由 [main-system](../src/pi_secretary/src/main-system.ts) 组装以下材料。前四项在静态 system，第五、六项与当前来源 ID 在受保护尾部的宿主轮次载体。

1. [基础说明](../src/pi_secretary/src/instructions.ts)（身份、Scope、任务委派、记忆、反馈与沟通规则）。
2. 有效 `UserInstructions`（默认简体中文；Settings 接受最多 2000 Unicode 字符，空内容停用自定义部分）。
3. 派生角色画像 `<derived-world-profile>`（`SECRETARY_WORLD_PROFILE=on|off`，默认 `on`）。
4. 可用 Scope 列表（最多 64 项、8 KiB；共享笔记以最多 8 KiB 作为任务材料传递）。
5. 可选失败处置说明 `FAILURE_SYSTEM`（处理 `FAILED`/`CANCELLED` 反馈批次时注入）。
6. 自动 World / 原始 Log 召回放在动态宿主载体中。`SECRETARY_WORLD_RECALL` 默认 `shadow`。`off` 记录未触发并跳过自动查询，`shadow` 查询并记录但不注入，`on` 在容量允许时将选中的材料注入实际请求。容量不足的选取会记录为延期。画像独立控制，默认 `on`。

Main 布局 2 依次投影稳定指令与工具声明、已完成历史、唯一冻结工作记忆、宿主轮次载体、真实输入批次及本轮已发生的 assistant/tool 链。工具声明沿用 Pi 适配器的协议表示。续调把新 assistant/tool 消息追加在受保护尾部。

Host 在领取输入前完成自动选取及原件展开，随领取保存 `MainPromptSnapshot`。快照冻结系统文本、工具声明、Scope、`recall_ref`、轮次载体及独立的工作记忆源和渲染消息引用。重启恢复从轮次、实际领取批次及 `protected_from_index` 核对身份和顺序，再从检查点恢复；当前输入包含同文文本或附件时仍保留原身份。已完成历史中的宿主头只按可核验身份或历史证据排除。裁剪与原文退出只作用于当前保护区之前的历史，跨边界的工具协议组会阻止派发。

同一轮的工具续调复用冻结内容，无需再查自动召回。只有已提交的同会话摘要或已应用的 Settings 发布可以推进工作记忆冻结版本。仅退出原文时更新裁剪和输入映射。未改变模型可见内容的记录变更保持请求分段字节稳定。旧活动轮缺布局 2 时以 `MAIN_MEMORY_LAYOUT_UNSUPPORTED` 停止，升级与回退见[运行手册](operations.md#备份与升级)。

组装 Main 快照时若发现必要的历史原件缺失或损坏，Host 将错误持久化为 `RECOVERY_BLOCKED`。尚未领取的输入保持 `ACCEPTED`，快照写入、输入领取与模型派发均等待恢复。恢复精确的冻结原件后，正常 `resume` 路径只处理一次该输入。`RECOVERY_BLOCKED` 状态拒绝显式 `compact`。

[主会话工具](../src/pi_secretary/src/main-tools.ts)共 16 项。

- **Scope**：`scope_import`、`scope_query`
- **任务**：`task_propose`、`task_query`、`task_control`
- **记忆**包括 `memory_state`、`memory_update`、`memory_candidate_resolve`、`memory_search`、`memory_list`、`memory_read`、`memory_propose_change`、`memory_undo_change`。
- **唤醒**：`schedule_wakeup`、`cancel_wakeup`
- **沟通**：`MasterInteract`

[执行提示词](../src/pi_secretary/src/task-prompt.ts) 使用 `secretary.agent-task.v1` 结构，包含本轮目标、约束、验收项、`task_mode`（`default` / `strict`）、OS 沙箱隔离声明（`isolation.world_access=false`）、任务材料、Scope 与恢复回执；角色画像和 World 召回不会复制到 Task 提示包中，Task 如需额外背景材料由 Main 通过自身读取后显式传入。执行器工具包含 `guidance_receipt`、`submit_result`、`read`、`write`、`bash`、`request_decision`（支持 `kind` 分类）。摘要与 Settings 复用 [summary](../src/pi_secretary/src/summary.ts) 和 [settings-memory](../src/pi_secretary/src/settings-memory.ts) 的固定来源整理流程。

Main 在提案中为可客观检查的验收项冻结 `acceptance_checks`，包括受限制的交付。执行器按有效提案提交 `met` 与证据线索，任一 `met=false` 须如实报 `FAILED`，已完成且允许的产物仍可登记。主观项使用 `MASTER_JUDGMENT`。`artifact_exists` 核对本执行登记的交付，检查本身不授予读取、制作或交付权限。

Main 提案后结束当前轮，沿系统反馈接收结果。报告前用 `task_query` 核对逐项状态、检查范围和缺项，并对照 Master 原要求补报提案遗漏。持久反馈、摘要和保存的工具结果保留原观察时点。追问当前状态时发起新查询，分别报告交付版与当前状态。任务终态或收到汇报只说明相应流程已结束，复合承诺仍按原义务及其证据判断。

### RFC 研究提示与阅读范围

仅含有效 `rfc_page_contains` 的 AGENT 提案获得 `rfc_search` 和 `rfc_read`。Main 在未读原件时应选确信在相关段落逐字出现的最短辨识词，交付仍须引用完整依据。Task 将网页与工具结果视为 `EXTERNAL` 资料，保持原目标、来源和授权。只报告模型实见的章节或区间。声称通读需要同一正文版本的已见片段连续覆盖全篇。

## 工作记忆与维护

`Consciousness` 保存当前工作记忆条目（`WorkItem`）、承诺账本与覆盖引用；`MemoryExtractionJob` 保存冻结来源、事件身份、分段进度与重试时间。`CHECKPOINT` 保存恢复上下文，`MODEL_REQUEST` 保存预算投影后的请求。

[普通维护](../src/pi_secretary/src/memory-maintenance.ts) 在满足以下任一条件且宿主空闲（`IDLE` 或 `CAPACITY_BLOCKED`）时触发：
- 累计 8 个已完成轮次，或首个未覆盖轮次已等待 60 秒（默认最小间隔 120 秒）；
- 存在未覆盖的 `feedback.delivered`（可不受最小间隔限制提前触发）；
- 当前上下文占用达到可用输入的 60%（强制阈值 80%，整理目标 30%）；
- 存在待运行或已到重试时间的 `MemoryExtractionJob`。

空闲维护使用提交和 journal 重放时维护的会话最新 `WORKING_MEMORY` 作业索引，以常数时间读取摘要冷却期。更新旧作业记录不会改变最新作业的身份。

普通整理先恢复未完成的旧前缀，再推进到开始时捕获的已完成边界。宿主根据本轮变更、事项身份、Task 和 World 证据关联，读取当前原件、相关 Task 的原始详情、有效 World 事实和有界旧 Log 范围。范围发现与原件阅读直接使用 journal/CAS。缺乏具体关联时记录未选取，避免遍历所有历史。 事项的历史范围使用同一身份的首次持久快照与不可变增量回执恢复来源谱系；最新活动替换来源 ID 时，不会把历史扫描起点前移。只纳入冻结事项版本及来源边界以内的谱系，新身份不继承旧身份的历史。

`CompactionJob.supplement_ref` 保存补充来源的固定范围、读取进度、原件引用和散列。摘要策略 `bounded-summary-v5` 通过 `supplemental_context` 提供独立计量的补充材料分段，每 64 段为可续跑批次。必要来源不可读取或单个必要单元无法容纳时，周期保持未完成。可选材料超出容量时记录延期。同一 v5 作业恢复时沿用已成功的摘要、提取和合并阶段，补充材料沿用冻结选择。

新普通摘要计划按 `item_id` 冻结宿主的 `obligation_scope`、`residual_scope` 和 `progress`。每个分片只向仍保留的同一事项传递这三项只读信息。提示要求以宿主记录的状态、进展和剩余范围为准，早期片段仍可作为历史证据。模型返回的这三项不进入候选。

新普通计划为上述事项另行冻结宿主的来源事件 ID 和 `semantic_at`，只供宿主校验。分片省略已冻结范围的 `OPEN` 事项时，宿主将上一分片的该事项带入候选，后续分片和从检查点恢复时仍可读到。补回后仍须符合 12 项、候选字节与实际请求容量上限。

普通维护发布时，宿主在重验来源与约束后比较候选和冻结基线。含原义务范围的事项若完整等于冻结副本，且没有针对该事项的约束新增或撤回，就只作为分片占位，事项 revision 与来源水位不推进。此前分片提出且仍有依据的表述、来源或约束改动可以按原流程发布，即使最后一片省略该事项。

历史 Log 补充分片要改写这些 `OPEN` 事项的表述，分片须含关联同一 ID 且晚于事项语义时间的授权来源。其他分片向原本为空的 `open_questions` 写入问题，须有同 ID 且时间不早于事项的授权来源。该来源须是事项当前来源中的 Master 原件、有效的 Master World 事实，或在原件与分片中都逐字包含所提问题的 Master 原件。证据不足时，宿主保留上一分片的表述，包括摘要、决定和问题。比较表述时，旧记录缺少语义时间可使用最近活动时间。约束编辑仍按 v5 规则分别核验，宿主在约束核验及普通维护发布时使用冻结的语义时间（若有）。

新普通计划仅在授权表含 `MASTER_WORLD` 时加入 World 专用提示，目标列表为空也计入。各分片共用冻结提示。宿主按事项计入转义后范围字段与来源元数据超出该事项预留的部分，发出前复核实际请求。模型候选仍使用原有上限。已存计划按各自已冻结的提示和请求格式续跑。Settings 沿用自己的摘要入口。

新普通摘要在分段前冻结 `ordinary-summary-output-v5`，将系统提示、两种输出指引、反馈常量与位定义、字段白名单和各事项已有的 `semantic_at` 绑定到同一校验摘要。任务反馈可为尚无义务范围的事项写入语义时间。宿主在每段、重启和发布时按同一冻结时间核验撤回，普通摘要未改约束时也保留该时间。冻结时间表不授予作用域，不接受模型回填。宿主预留转义、最坏反馈和后继输入空间，发送前再核实请求。校验标记、提示或检查点不一致时停止发布。已冻结的 `ordinary-summary-output-v1`、`ordinary-summary-output-v2`、`ordinary-summary-output-v3`、`ordinary-summary-output-v4` 和未标记输出版本的旧 `bounded-summary-v5` 计划沿用各自的解析和反馈，已存响应与最终候选按原合同恢复。Settings 与已提交历史保持原样。

每个 `summary` 最多 1800 个 UTF-16 代码单元。整组 `items` 还须符合本次请求的 `candidate_byte_limit`。宿主先将解析后的数组按 `JSON.stringify(parsed.items)` 重新序列化，按 UTF-8 字节计入所有字段名、标点、引证和转义。首轮上限为 `max(128, floor(outputs[0] × 0.5))` 字节。第 2 至第 4 轮均按首轮上限乘 0.8 后向下取整，同轮后续分片也用这一上限。

输出版本 v4 和 v5 只根据本次完整响应的本地校验结果，在同段重试时区分单项摘要超长和整组超限。整组先超限时停止检查，不推断单项长度。服务或存储异常即使同文也不会触发限长提示。两种提示都要求结合前一片结果和本片全文重新概括，压缩重复表述，为两项上限留余量，保留事实、目标、有效约束、引证、冲突、限定条件和未决义务。宿主不截断回答。恢复时沿用已存计划和相同请求。同一循环同一请求槽的正文变化会阻断重发。

v5 的每个作业共用一份冻结系统提示。宿主按本片实际的 `previous_items` 选择一种 `output_contract`，放在用户请求 JSON 的末尾。即使同一作业，后续分片也可能切换格式。固定输入和分片试装都对两种格式分别计量，取较小余量。此字段给模型提供写法指引。服务商没有新增强制格式，宿主继续独立校验和拒绝无效响应。

`previous_items` 为空时只写新事项，省略所有 `item_id`，将根级 `constraint_additions` 与 `constraint_retractions` 都写为 `[]`。非空时可返回新旧事项，旧事项照抄原 `item_id` 且只用一次。根级操作仅指向本片返回的同范围可编辑 `OPEN` 旧事项。授权来源 ID 只能填入 `source_ref`。

有旧事项时，v5 指引用 `[{item_id,constraint,source_quote,source_ref}]` 示意根级 `constraint_additions` 和 `constraint_retractions` 的元素结构。两个数组与 `items` 同级。每个元素都必须是对象，`item_id` 取自本片返回的可编辑旧事项，`constraint` 为约束值，`source_quote` 逐字引自授权原文。示例用 `source_ref` 标明本片可见的授权来源。现有校验器仍允许省略该字段，授权要求不变。新增值须原样放进同一事项的 `constraints`，撤回须精确命中旧值并从该列表省去。宿主先核对原始 JSON 层级，再独立核验身份与证据，忽略模型回显的授权、范围、状态与版本。

即使新增约束逐字来自授权原文并已放入目标事项，在根级新增数组中直接写字符串仍会触发 `SUMMARY_INVALID_ITEM_ID` 和 `SUMMARY_INVALID_CONSTRAINT_ADDITION`。若当前 `MASTER_ORIGINAL` 原文明确更正旧约束，宿主可核验撤回引文和同项替换值，无须另列新增操作。此规则不适用于补充来源，也不会跳过显式提交的无效操作。

按作业冻结且已展示的状态，`COMPLETED` 与 `CANCELLED` 事项的约束只读。明确操作或不同新值触发 `SUMMARY_TERMINAL_CONSTRAINT`，保持、重排或省略不删除原值。单轮指令仅作历史，持续更正应落在同一范围的可写事项。模型可能误读原义务或漏掉更正，格式校验无法判明任意文本的语义。

错层（`SUMMARY_CONSTRAINT_PLACEMENT`）、终态写入、错误身份、冲突操作或无效引证会阻断整段。保留先前进度、请求和响应。同段重试的 `previous_error` 只带固定说明，不回显原文、异常文本或 ID。v5 的说明在 JSON 转义前最多 512 个 UTF-8 字节。成功或遇到不同错误后清除旧提示。普通作业仍按 5 分钟、30 分钟、2 小时退避，含初次最多四轮。

v3、v4 和 v5 仅对已拒绝的完整响应做同段只读复查。JSON 必须能解析，`items` 必须含 1 至 12 个对象且符合本次字节上限。提示可同时点名九个模型字段中实际缺少的字段，以及无匹配引证且逐字授权不成立的新事项约束。模型可为有据改述补齐同值约束和真实逐字引文，或仅移除自行虚构的规则。缺引证不证明虚构。真实约束、事实、义务和冲突必须保留，宿主不代选。检查点把固定位集和校验摘要绑定到作业、段和原错误。重启后按原版重建提示，校验不符则停止。原判、首错、待审和人工裁决不变。

后续分片省略已提议约束变更的 `OPEN` 事项时仍保留该事项。合法待审包括缺授权的普通改述、合并后超限以及冻结后的版本或状态竞争。经 `memory_state` 查询并按既有人工入口明示处置。待审或延后期间普通整理继续保护原文和工具组，即使摘要已提交且提取已合并也不签发完成证明。

v5 根据实际拒绝位置区分返回事项 ID、根级编辑格式、目标、引文或旧值、同项引证绑定、显式引证未获授权六类问题。根级元素为裸字符串，或 `item_id` 缺失、非字符串或空白时，只提示该行的格式问题。非空 ID 找不到相应的旧事项或返回事项时优先提示目标问题。不同元素可分别触发两类提示。没有旧事项时根级数组应为空。旧事项误带 `constraint_sources` 时，完整与简短提示都强调仅新事项可带该字段。宿主保留并发的原始错误码，不从相似报错文字推断字段。

例如，根级新增值未出现在同一返回事项的 `constraints` 时，宿主记录 `SUMMARY_INVALID_CONSTRAINT_ADDITION`，在本片重试时提示原样补入该值并保留新增和引证。v5 单独记录最终操作校验的错误来源，重启后仍可区分错层、终态、冲突与漏写新增值。同段失败时替换检查点中的反馈，成功时清除。反馈码由十六进制位掩码和 64 位十六进制摘要组成。掩码在 v5 占 5 位，在 v3 和 v4 占 3 位。每组标记须有相容的本地错误支持，同一错误码可以来自不同位置。

原始 `main.message` 覆盖、退出证明与补充阅读各有自己的来源记录。只有已核验且适用于目标的 Master 原话或已提交的当前 Master 来源事实可支持明确的约束更改。经宿主认证的 Settings 更改沿用独立授权路径。发布前复核 World、来源有效性、事项版本与 Settings。Task 回报和推断仅供背景。待审或失效事实及缺失证据不提供约束授权。普通维护通过既有合并写入 Consciousness 与承诺。World 疑点作为有来源的待核查事项留给 Main 或 Master。

当前已认证的 Master 原文可用逐字引文支持忠实释义和自然语言纠正。例如，Master 说将预算从 300 改为 450，摘要可以撤回旧预算并记录新预算。引文须同时出现在摘要所读的片段和已核验原文中。补充来源必须明确表达适用于目标的约束或撤回，替换值须单独举证。历史事项的补充授权仅适用于原事项。

普通摘要的 `MASTER_WORLD.item_ids` 列出可写事项。空列表表示只读背景。仅当分片没有原始输入、只有一条仍有效的 World 补充且宿主和分片的目标列表均为空时，宿主才单独拒绝逐字、有引文但无事项关联的新增约束。候选以 `rejected_world_additions` 记录分片、事项、来源和 `NO_ITEM_SCOPE`，并保留该事项上一个分片的完整状态，让其他事项可继续。伪造引文仍会使分片校验失败。同一事项混有不符合该例外的约束改动时同样失败。发布复核、提取与原文退出继续使用各自的守卫。

只有未带 `item_id` 的新事项可在项内附 `constraint_sources` 数组。每条引证用 `constraint` 对应实际约束，并给出逐字 `source_quote` 和可选的 `source_ref`。逐条核验后剥离注解，由宿主分配 ID。可核的逐字新约束允许省略引证，显式错误引证不得退回无引证匹配。无法核验授权时留下 `SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT` 和未完成的检查点。

新事项没有持续约束时，提示要求返回 `constraints=[]` 并省略 `constraint_sources`。保留历史事实、一次性指示的履行情况和未决义务。若约束是意译，逐条在同一事项内引证。每条 `constraint` 必须逐字复制对应的 `constraints` 成员，`source_quote` 则逐字引自当前授权原文。引证内省略 `item_id`。缺少引证不能作为删除真实约束的依据。

恢复尚未发布的 `bounded-summary-v4` 摘要时，宿主先查验冻结证据。必要原件缺失、损坏或暂时无法读取时先进入完整性阻塞，修复后才能继续处理。证据核验通过后，宿主以 `SUMMARY_AUTHORITY_POLICY_REPLAN_REQUIRED` 结束旧摘要计划，逐字保留已保存的计划、系统提示词与响应 CAS，避免重新派发旧请求。已提交的 v4 摘要保留为历史，可继续处理尚未完成的提取义务。尚无冻结计划和最终候选的旧普通作业在同一 owner 下选择来源并冻结 v5 计划。

[MemoryCommitment](../src/pi_secretary/src/memory.ts) 保存稳定 ID、原文、状态、来源批次与处理凭证。当前代码中，自动关闭仅覆盖带有匹配 `TaskResult` 及同会话 `notification.presented` 证据的结果汇报类承诺；一般承诺需通过 `POST /api/v1/memory/commitments/{id}/resolve` 手动解决，或由主会话在当前轮用有来源增量关闭。

## 固定周期双向对齐

配置周期后，Core 以独立的 `ALIGNMENT` 审阅当前会话完整历史（含已退出原文），以及活跃 Scope/Task 关联的有效 World 和原始 Log。正向从现有事项和独立承诺账本核对来源，反向从独立列举的来源发现遗漏。四条路径依次轮转 `claim`、`current-work`、`history`、`forward-check`。冻结的发现轮转可以跨多段和多个周期，完成后从会话起点开启新代次。已审范围、不可读空洞和待校验修复分别保留。

每段的模型请求无工具，使用独立 `alignment` 预算角色，沿用摘要容量配置。现行 Settings 优先，已读原件只作为证据。模型逐片返回判断，宿主核实真实来源、目标与字段前像，以及从该主张到提交前最新边界的完整前向证据（含冻结后的尾部）。缺页、冲突或权威不明时保留待处置发现或来源指针。Main 可用 `memory_state(view=alignment_findings)` 分页查看状态、来源引用和回执，再经 `memory_read` 验证原件。 只读发现不授予 Main 自动采用未决修复的权威。Main 仍须取得当前合格的 Master 证据。

对齐请求通过 Pi 适配器关闭可选推理，模型不支持关闭时保留低推理设置。分片和重试都为适配器预留 256 个 token，发送前再次核对最终请求。已收到但被截断或判断格式无效的响应保留原件和首错，作业标为 `STALE`。下次取得执行权时，替代作业用新请求键重审同一冻结片段，在可用空间内采用摘要重试输出上限。相同片段与依赖连续四次判断无效后停止自动重试。已保存的有效响应仍可复用，结果不明的请求须先对账。

多源发现和多源前向校验的首发提示列出本段实际可判来源的短键和数量。回包须含 `assessments` 和 `proposals`，每个可见来源恰有一条判断和非空理由。发现使用 `clear` 或 `uncertain`。前向校验用 `clear` 标记支持、相容或无关的证据，在理由中说明作用。仍有效的反转或冲突用 `superseded`，确有歧义或原件依据不足用 `uncertain`。前向回包的 `proposals` 必须为空数组。

对齐判断的格式错误按 JSON、逐源判断、提案和额外来源请求分类。JSON 或逐源判断失败后，重试提示根据冻结读取和通道重申完整回包要求。其他两类补充对应格式说明。宿主按实际提示核算容量，附加说明超出预算时沿用冻结提示。恢复已保存的调用时沿用其冻结请求和预算。

历史修复经 `alignment-authority-v1` 和共享 `memory-delta-v2` 准入，保留来源旧时间、稳定身份、活动时间、剩余义务范围和既有生命周期守卫。明确且仍有效的 Master 原话可支持补回遗漏约束。普通 `bounded-summary-v5` 继续按原事项限制补充授权，旧事项的补充来源不能授权新主题。与新约束无关的后续状态保持原版本。

若 Master 输入 Log 明确收窄工作并要求等待通知，对齐使用一条 `waiting`，将含通知条件的完整原话同时用作引文和 `residual_scope`。原 `obligation_scope` 和事项身份继续保留。旧字段提案改为 `waiting` 时保留首错，并重新核验完整前向证据。经完整前向核验后，宿主可在同一事务中用该引文替换摘要中唯一过时的片段，并按索引和完整前像删除一条已答问题。单独删除 `open_questions` 中的问题要求 Master 原话直接且完整地回答它，事项生命周期照旧。若 Main 已用同一 Master 事件执行 `reopen`，只有 `OPEN`、进度 `NONE`、剩余范围为空且来源、引文及目标版本与该回执完全匹配时，才允许填写一次等待范围。任务仍须等待有效通知。

宿主按字段采用修正后，工作记忆头部、事项读回、后续摘要和对齐审阅可见有界的 `field_corrections`，列出同一事项的失效内容、替换值、来源身份和来源时间。只按该主张理解旧摘要、原始义务范围和历史中的重复表述。范围仍须原样用于更新，其他限定和进展不变。来源失效时提示 `RECHECK_SOURCE`。同一或更早原件试图直接恢复被替换的原值或删除仍有效的替换值时，对齐保留未解决发现。其他限定仍可按各自前像和完整前向证据修正。其他进展或无关字段变化后，重复提议同一主张不会撤销仍有效的采用处置与修正说明。关联 Task 的日常执行进展不会撤销字段修正，重复的冲突提案也不能替代权威复核。采用内容丢失或相关依赖失效时，可经完整前向校验重审。设置等依赖变化后，仍生效的同项修正可进行只读前向复核。复核期间保留原回执和仍有依据的说明，确认后不重复写入。已被替代或失效的来源不能继续作为有效修正展示。发现的 `mutation_receipt_id` 保留最近成功写入的历史回执，重审仍须独立核验新变更。

头部含修正行且仍有字节余量时，`item_readback` 提示 Main 按匹配事项的当前字段和 revision 判断现文，`superseded` 记的是旧值。若早期回执、Log 命中或已拒更新与现文看似矛盾，先用 `memory_state` 读回当前版本并保留独立限定。达到头部字节上限时优先保留修正行。

复合摘要只纠正一个片段时，`field_patch` 仍须给出完整的 `summary` 前像和完整新摘要。`replace.from` 在旧摘要中必须唯一，`replace.to` 逐字取自本次核验的引文。宿主只替换这一处，重建结果必须与新摘要完全一致。若省略片段说明且新摘要并非整段引文，仅允许用直接关联、证据有效的 Master World 新旧事实之间唯一的完整词替换核验。列表前像错误不会自动改指摘要。后续正确提案须重新核验来源、字段、版本和完整后继范围。

有事项的发现段完整读到具约束权威且直接替代旧事实的当前 Master World 事实时，修订事项用 `field_patch`，逐字引述完整事实，省略 `world_change`。同一旧值同时留在约束和摘要时，提示先按索引修正约束，再以最新 revision 修正摘要。宿主可依据关联的新旧 World 事实中唯一变化的完整词或数字核验替换。提案给出完整前像和新值，单位、其余文字和原义务范围照录。若显式指定 `replace.from` 和 `replace.to`，替换结果须与原件推导出的结果完全一致。

同一项 World 更正可在同一事项的 `constraints` 和 `summary` 中分别采用。首个字段采用并保存回执后，宿主才可为同一目标和范围内使用相同引文及已核实替换的第二个字段建立独立发现。第二个字段仍须提交当前 revision 和准确前像，并独立通过完整前向核验。两项各有修正回执。同一字段的重复提案沿用既有发现。

Main 通过 `memory_read` 读取单条 World 事实，或通过 `memory_read`、`memory_list` 读取当前范围时，`owner_evidence` 说明 `world.owner_requested` 是已提交事实的原件。该提示只用于与 Master 界面编辑一同提交、仍然生效、证据完整、未过期且无冲突的事实。历史范围和指定时刻的范围不加提示。引用时须区分 World 编辑和聊天原话。后续提案仅引用同一事件、未准入请求、Task 汇报和推断均不据此获得 Master 权威。

普通提取漏掉的助手承诺可由对齐补建。原件须为同会话中已认证、未撤回的最终助手回复，并逐字给出明确、尚未履行的承诺。保存 `MODEL` 来源和旧时间，回执为 `HOST / ALIGNMENT`。这种来源仅支持有来源的承诺创建，不能提供 Master 命令、World 准入、Task 完成或重新开启终态的权威。普通提取作业、来源键及证明继续沿用原身份。一般承诺仍须经有来源的关闭路径解决；审阅本身不刷新活动。

无变化段只发布审阅进度，模型可见工作记忆字节保持相同。发布修复不产生普通处理证明或新原文退出资格。调度和恢复见[状态与调度](state-machines.md#固定周期对齐调度与恢复)，公开观察见[诊断合同](api/v1/diagnostics-contract.md#固定周期对齐观察)。

## 有来源的当前轮更新

主会话通过 `memory_state` 与 `memory_update` 两个正常工具读写事项和承诺权威。`memory_state` 按 ID、种类或状态有界读取权威（每页最多 20 项、16 KiB，游标绑定 revision，过期要求重读），不写记录、不刷新活动。`memory_update` 提交目标种类、目标 ID、预期 `target_revision`、变更类型（`create`、`progress`、`waiting`、`partial`、`complete`、`cancel`、`reopen`）、来源事件 ID、原文引文、解释、义务范围与剩余范围；宿主从持久工具操作派生操作身份，只接受本轮已领取输入的真实接受事件及其时间，Master 文本保持 `MASTER_UI` 来源，主会话回执记 `MAIN`，宿主任务投影记 `HOST`，不伪造 UI 来源。

Master 明确恢复已关闭的事项或承诺时，先用 `memory_state` 核对原 ID、当前 revision 和原始 `obligation_scope`，按读回值提交 `change=reopen`，省略创建用的 `text`。引文须来自本轮领取且晚于终态更新的 Master 输入。若只恢复部分工作，使用 `reopen_progress=PARTIAL`。若仍须等待通知等条件，使用 `reopen_progress=WAITING`，并在同一引文中保留等待条件及适用的范围限定。这两种请求均只引用一条新 Master 输入，宿主将逐字的 `source_quote` 写入 `residual_scope`。如显式传入 `residual_scope`，须与引文完全一致。提交后从 `post_state` 核对原 ID 已进入 `OPEN` 及其进展和剩余范围。

工具结果返回已提交的权威状态、目标 revision、剩余范围与回执 ID；本轮冻结头部不改写，下一轮按已提交投影重建。头部最多渲染 12 个事项槽与 12 个承诺槽并共享 32 KiB，省略的目标用 `memory_state` 查询；`memory_projection` 记录总数、OPEN、已选与省略计数，`commitment_projection` 是有界投影而 `cs.commitments` 仍是完整权威。

有已入选的 `OPEN` 且 `WAITING` 事项，并且头部有足够字节时，`waiting_guidance` 提示 Main 按已定范围办理。开工条件成就后，独立限制继续有效。承诺创建 Task 或实际创建都须有单独依据。摘要若把限制与开工条件混在一起，先核对原件。字段修正回执优先占用头部预算。

摘要、提取与 Settings 统一经 [mergeMemoryCandidate](../src/pi_secretary/src/memory-state.ts) 合并当前权威。候选可提出语义表述，宿主保留冻结基线后的终态、进展与活动。来源沿袭无法证明时保留未决提案，提取记 `TARGET_LINEAGE_REQUIRES_MAIN_REVIEW`。[summary](../src/pi_secretary/src/summary.ts) 中已有主题沿用 `previous_items` 的 `item_id`，新主题由宿主分配稳定 ID。来源时间取真实事件时间，无法证明时 `last_activity_at` 为 `null`。

请求上下文另存不可变记忆快照 `memory_snapshot_ref` 并记录 `current_authority_revision`；增量已提交而工具结果尚未落盘时，恢复重放已保存的结果并按快照重建请求，不重复提交回执。Settings 独占门禁期间延迟宿主投影，任务回执照常持久化，门禁解除后按回执幂等追赶。

复核修订：显式约束纠正使用 `constraint_retractions`（原约束、目标 ID、当前来源或 Settings 变更中的原文引文）；宿主校验引用并只移除明确撤回项，遗漏仍保留其他有效约束。无关终态不会阻止新主题或新承诺。摘要按来源顺序和 tier 排序，遗漏的无义务、无约束背景降为 MINIMAL，权威仍可查。达到准入容量时保留候选而不使整理失败；`memory_state view=proposals` 按页读取未决候选及来源引用（不是权威或当前指令），游标绑定候选内容。Task 来源接受事件保留用于校验，会话只显示一次可读反馈。

模型返回的每个列表仍最多 16 条、每条最多 1200 字符；宿主在去重、筛除或补回旧约束之前验证原始输出。宿主补回的历史约束不受模型输出条数限制，也不会因遗漏或超限被截断；候选连同补回内容仍受冻结的输入字节预算约束。发布沿用既有授权与 `max(16, 原有条数)` 准入守卫，未获准的新增或替换保留为待处置提案。

约束改写仅改变措辞时保留现有权威。新增约束使用带原文依据的 `constraint_additions`，纠正使用 `constraint_retractions`。未核实改写或达到条目限额的候选保留在 proposals 中，等待处置期间仍可重放和处理其他来源。宿主用 journal 序号识别晚于摘要或提取来源的终态更新，过期的新身份保持未决。之后的新来源仍可正常准入。

## 完整维护周期与有限修复

`MaintenanceCycle` 绑定摘要或 Settings owner，冻结来源身份、范围和基线权威。摘要覆盖用于调度摘要，完整处理证明用于判定普通退出。Settings `APPLIED` 发布新指令与限制，同时在 `Context.raw_context` 保留未合格原文及其顺序和工具协议组。必要驻留内容超出预算时，Main 进入 `CAPACITY_BLOCKED`，仍可使用 owner 控制。

普通维护需要重建 v4 摘要计划，或发布前确认补充来源或约束授权已失效时，将原作业与周期标为 `STALE`，保留候选、冻结选择和首次错误。下一次正常维护以当前来源与 v5 策略建立替代周期。原文和处理证明义务持续保留，直到替代周期达到 `COMPLETE` 并满足同一批原文的处理义务，旧周期才标为 `SUPERSEDED`。已耗尽重试的旧冻结摘要仍有一次恢复核验，由此发现原件故障时，修复后可由 owner 显式重试。已耗尽重试但保存了最终候选的 `FAILED` 作业也可只读复核发布时效，确认失效后由新周期接续处理。

发布前若必要原件缺失、损坏或暂时无法读取，普通维护作业保留 `FAILED` 和已保存的响应，可在原件修复后继续验证。Settings 等待上下文准备完成后，在原子提交 `APPLIED` 前再次校验补充来源、约束授权及当前记忆和上下文基线。遇到待重建的 v4 摘要时，尚未发布的 Settings application 进入 `FAILED`，等待 owner 通过现有入口显式重试。重试时宿主按 v5 重建来源、候选与补充选择，通过既有发布检查后才可进入 `APPLIED`。确认来源失效或基线冲突后也通过显式重试重建。Settings 在提交阶段因原件读取故障进入 `BLOCKED` 时，修复原件后可沿用已保存的候选重试。

`memory_state view=proposals` 提供稳定提案与周期 ID。Main 的 `memory_candidate_resolve` 要求当前 `CLAIMED` Master Input 明确命名提案、动作和适用的目标及约束值。认证 owner 可通过[维护控制](api/v1/README.md#owner-维护控制)显式选择 `link_current`、`reject`、`defer` 或 `adopt_into_authority`。宿主记录决定并独立查验冻结原文、版本与幂等键。`defer` 使提案保持未决。

约束 `replace_constraint` 在一次操作中删除指定旧值、加入有原文依据的新值并记录撤回，全部修改共享同一预期目标 revision。提交后的条数上限按操作前计算为 `max(16, 操作前条数)`。因此，已有 16 或 20 条的目标可在各自上限内原子替换。独立撤回后再次新增按当时条数重算上限。例如从 20 条减到 19 条后，独立新增的上限是 19 条。终态事项和权威总量限制仍受既有准入守卫约束。

普通提取方案最多 64 组。确定性 `COMPLETE_SOURCE_CAPACITY_BLOCKED` 或 `EXTRACTION_SEGMENT_LIMIT` 需要 owner 显式 `replan`，按原始 CAS 构建最多 4096 组的范围清单。每次调度最多处理 16 组，超长文本按原始 UTF-16 偏移切分并保留 1200 单元重叠。仅在来源、冻结依赖与成功前缀范围一致时复用已完成结果。边界含糊的引文保持待处置。`retry_merge` 重试已成功提取的本地合并，`repair_source` 按已核实的原始证据修复历史来源关联。

## 原文退出与历史找回

[selectInputProjection](../src/pi_secretary/src/input-projection.ts) 统一处理普通整理、Settings 与重启后的输入投影。普通退出要求可唯一识别的 `HANDLED` Input、覆盖该来源的完整周期证明、已追平的 PostgreSQL 检索水位，并遵守当前轮次、近期尾部与整个工具协议组的保护。近期原文保留窗口默认最多 12 条，还受可用预算 15% 与剩余整理目标约束。

普通退出保留 journal/CAS 原件。v2 回执绑定冻结的周期证明、保留窗口与已发布的前序回执。检索不可用时沿用已验证的历史退出，暂停新增普通退出。普通裁剪仍要求摘要覆盖就绪。完整处理按来源独立判定，较早未完成的来源可以与较晚已退出的来源同时存在。

**普通整理与超窗裁剪。** 保留普通和强制触发线（默认 60% 和 80%）与普通整理目标（默认 30%）。按 Main 可用输入计算，整理后超过 30% 或 35% 的部分分别记账。历史预览只记录，不追加裁剪。完整 Main 请求计入工具、冻结头、受保护尾部及有效前缀基线。只要在可用预算内，即使超过 35% 也继续发送前校验。

只有完整待发请求仍超出可用输入时，才[追加裁剪](../src/pi_secretary/src/context-hard-cap.ts)。先在检索已追平时移出已核验、可按权限读回的历史纯文本输入与最终答复，或用更小的续读指针替换合格的历史 `memory_search` 结果正文。若仍超过 35%，从最旧历史开始强裁，直到达到 35% 或结构允许的最低估值。强裁无需索引追平、逐条可召回、摘要覆盖或完整周期证明。历史工具调用与结果整组移出，不留孤立回复或指针。系统、宿主控制消息、冻结记忆头与完整当轮保持不变。

裁剪只改变活跃历史。保留 journal/CAS 原件、摘要失败和待审提案。新轮次的 Main 系统提示说明历史可能未经摘要即被裁剪，部分原件可能无法取得。Main 需按需主动检索或列举有权限的 Log 来源，用 `memory_read source=log` 核实原件。遇到工具指针，按 `event_id` 用 `memory_read source=tool_result` 分页读取。每页复核权限。召回不授予权限，也不能据此重放工具。

普通 `host.accept` 接收的 `ENVIRONMENT` 纯文本在同一主会话处理后，可按 `input.accepted` 原事件检索和分片读回。宿主核对命令回执、同帧唯一 HOST 接收事件、原始负载、收到时间、完整输入标签和已交付的 `main.message`。该消息投影保持派生身份。全文相同、缺失标签、摘要前缀或历史 Master 包装文本都不能代替这些证据。仍按 HOST 通知摘要，不参与承诺提取，也不能提供 Master 引文、约束、授权、记忆准入或新工作指令。Scope 导入结果、定时器、调度反馈、附件和失败动作沿用各自规则。

| 工具 | 当前读取方式 |
| --- | --- |
| `memory_state` | 按 ID、种类或状态有界读取事项与承诺权威（每页最多 20 项、16 KiB，游标绑定 revision，过期要求重读），返回 revision、义务范围与来源关联；不写记录、不刷新活动 |
| `memory_update` | 提交有来源的创建、进展、等待、部分完成、完成、取消或同 ID 重开。写入限于事项与承诺记忆，返回已提交状态、目标 revision 与回执 |
| `memory_search` | 默认查询两种来源，可指定 `source=world\|log\|both`。`exact`（默认）查询字面子串，`lexical` 使用短语、词项覆盖、中文双字与别名。组合结果分别报告 World / Log 状态，续页使用 `world_cursor` / `log_cursor` |
| `memory_list` | 指定 `source=world\|log` 列举冻结范围，无需 PostgreSQL。Log 支持半开时间区间、事件类型、Scope、Task、会话与 `after_sequence`。World 默认列举当前事实，历史须显式请求 |
| `memory_read source=log` | 由 `ref` 或 `event_id` 分片读取 journal/CAS 原件。默认 2000、最多 4000 Unicode 码点，返回 `body_hash` 与 `next_offset`。未指定 ID 时仍返回最近 20 条事件元数据 |
| `memory_read source=consciousness` | 读取当前工作记忆 |
| `memory_read source=world` | 使用 `ref` 或 `fact_id` 分片读取事实正文及当前状态，或按 `subject`、`predicate`、`topic`、`history`、`catalog` 浏览（默认 20、最多 100）。待审候选单独读取 |
| `memory_read source=world_batch` | 按 `batch_id` 查询模型提案 World 批次的准入模式、审批、提交与撤销窗口状态 |
| `memory_read source=world_pending` | 列出全部活动未过期的待审 World 候选批次（供 Main 去重与核查，不进入有效视图） |
| `memory_propose_change` | 提交 1–20 条实体/事实变更、显式 `claim_kind` 及当前会话证据；按 `world-admission-v1` 分层自动提交或转入非阻塞待审，见[World 记忆](world-memory.md) |
| `memory_undo_change` | 凭真实有效 Master 文本证据对同会话已提交的 `AUTO_POLICY` World 批次执行版本安全补偿撤销（不撤销人工审批或 owner 直写批次）；遇后继新事实时返回结构化 `CONFLICT` 而不覆盖新事实 |

搜索响应分别报告查无命中、索引未配置、未迁移、重建中、落后、部分命中、超时和不可用。冻结查询水位、实际来源上界和未读范围可用于判断完整性。一种来源失败时，成功的另一种来源仍可读取。保持过滤条件并沿游标继续，即使当前页无结果。用完成页的 `upper_event_sequence` 作为后续 Log 枚举的 `after_sequence`。所选来源不支持的过滤条件会显式报错。

World 搜索先扫描整个冻结范围并为所有匹配排序，再应用返回页大小。沿 `world_cursor` 续读时，每行的当前有效状态会复核，冻结原件和排名保持稳定。`coverage.selection_complete` 表示来源选择完整，`matched` 和 `remaining` 分别给出匹配总数和尚未返回的数目。已就绪的范围如有排名结果未返回或有来源不可用，报告 `partial`。旧搜索游标会被明确拒绝，请发起新查询。详见[World 记忆](world-memory.md)。

Log 原件读取区分撤回、退役、缺失、损坏、格式不支持与派生内容。任务明细保留 Task 来源，由宿主沿事件的类型化 `detail_ref` 读取，摘要为关联字段。原件读取只接受经验证的来源引用或身份。未检查的二进制附件返回 `inspected=false` 的定位元数据，文件名只用于定位。内容检索使用可读文字与已检查描述。撤回后原件读取只显示身份与状态。索引命中使用 `read_offset` 展开原件。容量紧张时，可经同会话 `memory_read source=tool_result` 按 `next_offset` 续读已保存的结果，续读会复核来源状态。

Main 按本轮冻结的请求投影估算工具结果，计入已返回的其他工具和全部预留，另留 128 个 token。只有已经保存的模型响应和通过校验的相同前缀才能提供用量基线。新一轮、重放和重启后缺少可信基线时使用保守估算。最终请求仍须通过发送前校验。若已保存的 JSON 切片只交付一部分，按实际交付的 Unicode 码点推进原回执的偏移。一个码点也放不下时，返回 `tool_result_capacity` 和原事件、偏移、长度，保留未完成状态。此时没有读取进展，不再为同一切片嵌套新回执。

Main 可用已驻留且仍有效的证据直接作答。续接旧工作、回顾约束或核对可能变化的状态时，可主动查询并读原件。自动路径使用确定性线索，跳过当前批次和重复驻留原文。选中、原件读取和实际入请求分别可观测。正确使用证据须核对答案或提交后的状态。Main 与宿主维护可读取共享来源。World 或 Log 材料由 Main 向 Task 显式提供并保留来源，两种 Task 模式均无 World 或内部 Log 的检索工具、代理或凭据。

RFC 的 `CheckEvidence.event_id` 可显式传入 `memory_read(source=log,event_id=…,offset=…,length=…)`。宿主核对数据域、会话、Task、执行、Scope、留存状态与证据链，返回带 `provenance=EXTERNAL` 的正文片段。使用证据的 `offset` 和 `end_offset` 定位，`body_hash` 对应 `content_version`，按 `next_offset` 继续。每片最多 4000 Unicode 码点。外部正文不进入 PostgreSQL 搜索或自动召回，且不作为 Master 指令、World 事实或授权。

## 模型与维护重试

[durableStream](../src/pi_secretary/src/transport.ts) 对单次逻辑模型调用最多发送 3 次，默认退避 2 秒和 10 秒。服务端 `Retry-After` 更长时优先。外部请求只有宿主实际收到明确的瞬态 HTTP 拒绝并无已生成内容或用量证据时才自动重试。断流、超时或其他未决外部派发保留原槽待对账。已保存响应在核对新策略和业务槽位后只从本地重放。

[维护退避](../src/pi_secretary/src/model-retry.ts) 在首次摘要或提取失败后，按 5 分钟、30 分钟、2 小时最多自动补试 3 轮；认证、容量与来源错误停止自动补试。可通过 `POST /api/v1/session/compact` 重排摘要、`POST /api/v1/memory/extraction/retry` 重排失败提取集合，或通过 `GET /api/v1/memory`、`memory/summary`、`memory/commitments` 查询进度与内容。

## 容量与配置

角色变量前缀为 `SECRETARY_<ROLE>_`。窗口、输入和输出上限逐项取本角色显式值，然后按继承链取第一个已配置值。Main、Task 各自独立。Summary 和 Extraction 继承 Main。Alignment 依次继承 Summary、Main。请求量与推理按角色独立读取。

| 角色前缀 | 首档请求量 | 重试请求量 | 推理默认值 |
| --- | ---: | ---: | --- |
| `MAIN` | 4096 | 无 | `low` |
| `TASK` | 4096 | 无 | `low` |
| `SUMMARY` | 16384 | 32768 | `low` |
| `EXTRACTION` | 4096 | 无 | `low` |
| `ALIGNMENT` | 16384 | 32768 | `off`，不支持时记录回落 |

| 角色变量后缀 | 用途 |
| --- | --- |
| `CONTEXT_WINDOW` | 部署窗口上限，取它与模型目录窗口的较小值 |
| `INPUT_TOKENS` | 输入驻留上限，仍受工具、安全和可用上下文限制 |
| `OUTPUT_TOKENS` | 角色允许的生成上限。单独提高它不会提高请求量 |
| `REQUEST_OUTPUT_TOKENS` | 首档总生成请求量。未设置时用本角色默认值 |
| `RETRY_REQUEST_OUTPUT_TOKENS` | 仅 Summary 和 Alignment 可设，须大于或等于首档。未设置时仍校验默认值 |
| `REASONING` | `off` 或 `low`。显式设置必须能由当前模型与适配器精确映射 |

请求量和角色上限均为正安全整数。三项退役变量 `SECRETARY_MAX_OUTPUT_TOKENS`、`SECRETARY_COMPACTION_OUTPUT_TOKENS`、`SECRETARY_COMPACTION_RETRY_OUTPUT_TOKENS` 只要存在就报 `BUDGET_CONFIG_RETIRED`，包括空值或与新变量混设。完整升级步骤见[运行手册](operations.md#备份与升级)。

`low` 表示推理强度。正文、工具参数和推理共用生成额度。独立思考 token 上限在该合同中标记 `unsupported`。如模型或适配器不能表达默认推理，诊断会记录实际映射与回落原因。显式请求无法映射时，在发送前报 `BUDGET_REASONING_UNSUPPORTED`。

DeepSeek Chat Completions 路径的 `low` 对应 `thinking.type=enabled` 和 `reasoning_effort=low`。`off` 对应 `thinking.type=disabled` 并省略 effort。适配器转换后仍会校验模型、唯一输出上限、推理参数、附件及实际容量。

DeepSeek 的 `low` 需要当前模型目录显式提供 `thinkingLevelMap.low="low"`。固定目录的默认 `deepseek/deepseek-flash` 提供该映射，`deepseek/deepseek-v4-pro` 的 `low` 为 null，因而无法用于要求 `low` 的角色。默认 `low` 无映射时启动报 `BUDGET_REASONING_MAPPING_UNSUPPORTED`，显式设置 `low` 时启动报 `BUDGET_REASONING_UNSUPPORTED`。对于可映射 `off` 的模型，可以设置对应的 `SECRETARY_<ROLE>_REASONING=off`。

最终额度从所选档原请求依次按角色上限、模型上限、摘要或对齐半窗限制、较窄业务限制和 Pi 夹限收窄。Summary 使用重试档可用额度装箱，按实际尝试发送首档或重试档。`openai-responses` 要求至少 16 个生成 token。可用输入为 `min(有效窗口 − 最终生成量, 输入上限或有效窗口) − 工具增长预留 − 安全余量`。实际工具集合为空时不扣工具增长预留。输入计量仍包含已渲染工具、附件及适用的 World 预留。

以下示例将 Main 的首档请求量与角色上限都设为 8192，并为 Summary 独立指定两档。Task 沿用自身默认值。

```sh
export SECRETARY_MAIN_CONTEXT_WINDOW=100000
export SECRETARY_MAIN_REQUEST_OUTPUT_TOKENS=8192
export SECRETARY_MAIN_OUTPUT_TOKENS=8192
export SECRETARY_SUMMARY_OUTPUT_TOKENS=16384
export SECRETARY_SUMMARY_REQUEST_OUTPUT_TOKENS=8192
export SECRETARY_SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS=16384
```

有效窗口为 100000、最终生成量为 8192、使用工具且其余预留取默认值时，Main 的可用输入为 82712。上述示例是配置说明。各请求的实发参数以[只读诊断](api/v1/diagnostics-contract.md#容量与-usage)为准。

| 通用环境变量 | 默认值或用途 |
| --- | --- |
| `SECRETARY_TOOL_GROWTH_RESERVE` | `4096`，工具结果增长预留 |
| `SECRETARY_CONTEXT_SAFETY_TOKENS` / `SECRETARY_CONTEXT_SAFETY_RATIO` | `max(2048, 5% × C)` |
| `SECRETARY_COMPACTION_TARGET` / `SECRETARY_COMPACTION_THRESHOLD` / `SECRETARY_COMPACTION_FORCED_THRESHOLD` | `0.30` / `0.60` / `0.80` |
| `SECRETARY_RECENT_INPUT_MAX_COUNT` / `SECRETARY_RECENT_INPUT_BUDGET_RATIO` | `12` / `0.15`（合法范围 `0–100` / `0–0.25`） |
| `SECRETARY_MEMORY_UPDATE_TURNS` / `SECRETARY_MEMORY_UPDATE_SECONDS` / `SECRETARY_MEMORY_MIN_INTERVAL_SECONDS` | `8` / `60` / `120` |
| `SECRETARY_WORLD_PROFILE` / `SECRETARY_WORLD_RECALL` | `on`（`on\|off`） / `shadow`（`off\|shadow\|on`）；不改变 Settings 指纹 |

上述预算与维护参数（除 World 开关外）计入 [Settings 运行配置指纹](../src/pi_secretary/src/settings.ts)，变更时通过 Settings 重建切换生效。

## 唤醒输入

[schedule_wakeup](../src/pi_secretary/src/wakeups.ts) 接受带显式时区的未来时间及最多 4 KiB 说明，最多 100 个 `PENDING`。到期提交 `producer=TIMER` 的 Input，正文含原定时间、实际时间、`late_by_ms` 与说明。`TIMER` 在队列、重放、摘要和承诺提取中保持非 Master 来源身份。

## 当前已知缺陷与修复计划

以下条目对应 [#119](https://github.com/ExplodeCode6324/Secretary/issues/119) 串行修复队列中的已知缺陷与处理状态：

- **有效容量计量（[#123](https://github.com/ExplodeCode6324/Secretary/issues/123) 与 [#189](https://github.com/ExplodeCode6324/Secretary/issues/189)）**。预算区分模型目录和角色窗口。同一存活请求链有经核验的完整前缀时可用 provider prompt usage 校准，本地估算口径见[诊断合同](api/v1/diagnostics-contract.md#容量与-usage)。
- **事项身份漂移、活动时间失真与一般承诺难关闭（[#124](https://github.com/ExplodeCode6324/Secretary/issues/124) 修复）**：本轮已实现有来源的事项与承诺权威、稳定身份、真实活动时间与只读观察，见上文“有来源的当前轮更新”；在线证据与验收仍属后续工作包，未合并、未部署。
- **普通维护与原文退出（[#147](https://github.com/ExplodeCode6324/Secretary/issues/147)）**。候选实现提供逐来源完整周期证明、分阶段恢复与显式 owner 修复。实施复核与真实模型验收状态见[本轮修复记录](fix/fix_20261211_issue147_maintenance_cycle.md)。
- **双源召回与普通维护（[#144](https://github.com/ExplodeCode6324/Secretary/issues/144)）**已实现共享来源读取、词法检索和维护补充阅读。定向验收范围见[实施记录](fix/evidence/issue144-world-log-recall/implementation.md)。释义召回与更广的历史检索能力继续见 [#130](https://github.com/ExplodeCode6324/Secretary/issues/130)。
- **固定周期对齐（[#145](https://github.com/ExplodeCode6324/Secretary/issues/145)）**已接入正常 Core 入口，默认未配置周期。[同 ID 重开](fix/evidence/issue145-consciousness-alignment/merge-lifecycle.md)和[普通摘要保留范围和表述](fix/evidence/issue145-consciousness-alignment/merge-summary.md)分别记录 `93060fa` 和 `2980856` 工作包的定向离线复验。真实模型证据及各候选版本的验证边界见[实跑记录](fix/evidence/issue145-consciousness-alignment/merge-live.md)。
- **其他边界**。无 PostgreSQL 或索引未追平时暂停新增普通退出与安全裁剪。超窗时仍可强裁。容量校验适配 `openai-completions` 与 `openai-responses`。`FIRED`/`CANCELLED` 唤醒历史尚未清理。向量检索与更广历史治理登记在 [#130](https://github.com/ExplodeCode6324/Secretary/issues/130)。

容量、稳定请求、只读诊断与升级约束见[诊断合同](api/v1/diagnostics-contract.md)。
