# #127 Task 外部研究与来源核验

[English plan](fix_20261213_issue127_task_research.en.md) · [计划复核](evidence/issue127-task-research/plan-review.md) · [本地送审包](evidence/issue127-task-research/local-pr.md) · [索引](README.md) · [#127](https://github.com/ExplodeCode6324/Secretary/issues/127) · [#119](https://github.com/ExplodeCode6324/Secretary/issues/119)

## 1. 目标和依据

2026-12-13，ExplodeCode6324/Secretary，`codex/issue127-task-research` → `main`。起点与远端 main 同为 `b3d89963921b72bdc2193f12fc1b3c6acaf23c0e`（[PR #186](https://github.com/ExplodeCode6324/Secretary/pull/186) 已合入，#129 已关闭），Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`。本次送审限计划，实施前按[工作流](../../workflows/review.md)记录独立复核、意见处置及执行条件。

只交付一类公开标准研究。真实 Main 选材、提出要求并采用结果，真实 AGENT 搜索、读网页并给出能回读的证据。[#129 验收](evidence/issue129-task-evidence/acceptance.md) 的 `7ccbcc7` e3 证明 Core API、真实模型、部分交付和两次 Main 汇报可用。其 `material_contains` 只认提案 M 材料，`operation_stdout` 只认 shell，#144 的 `memory_read` 尚不解析网页回执。复用现有逐项检查、查询和 Log，不把旧实测当研究验收。保留 #146 模式与隔离、#145 周期，不改沙箱、World 写入、Pi 或部署。无新记忆层、通用 URL 代理、第二搜索商、GUI、MCP、外部编码或数据迁移。

**接口探测。** 选用 [IETF Datatracker 只读 v1 API](https://datatracker.ietf.org/api/) 与同站 HTML，无需搜索密钥。Node 22.22.0 以 HTTPS GET、禁止重定向、`Accept-Encoding: identity` 匿名读取[标题含 HTTP Status Codes 的 RFC](https://datatracker.ietf.org/api/v1/doc/document/?title__icontains=HTTP%20Status%20Codes&type=rfc&limit=5)，200 JSON 969 字节，唯一命中 `rfc6585`。读取[该页](https://datatracker.ietf.org/doc/html/rfc6585#section-4)（请求不带片段）得 200 HTML 62,814 字节，正文位于多段 pre。探测只证明当时接口可达，未调用模型。实施时复核响应结构、版本、实际字节和时延，网页变化如实留证。

## 2. 合同与边界

1. **入口和选材。** Main 对照当前请求，按需经 #144 读取原始 Log / World，只向 Task 传必要的受控材料。沿 `task_propose` 或 `POST /api/v1/task-requests` 在 AGENT 的 `acceptance_checks` 加 `rfc_page_contains`（`query` 为公开英文标题词组，`text` 为正文中要核对的非空短语）。本轮一个规范化查询，可有多个谓词。限定长度、字符和总预算，拒绝不一致的查询、非法参数和 PROGRAM。Main 只选请求明确允许公开的标题词，禁发会话、凭据、文件、原文和私有标识。沿用指纹、有效 proposal、续作替换和 REDO，旧任务不增加联网工具。各谓词保留 query 使 #129 单条检查自足。本轮仅以检查是否存在选择工具，不授予外发权限。新枚举须说明旧严格读者兼容边界。
2. **两个 Task 工具。** `rfc_search` 仅执行冻结的查询，`rfc_read` 仅接受本执行成功搜索回执中的命中标识，主机重建 URL。仅 `https://datatracker.ietf.org` 默认端口和证书校验，固定 `/api/v1/doc/document/` 的 `title__icontains`、`type=rfc`、`limit=5`，页面为 `/doc/html/rfc<正整数>`，校验类型、编号和名称一致。无调用者 URL、任意参数、跟随链接、Cookie、认证、脚本或子请求。拒绝所有 3xx，15 秒覆盖连接到读完，流式上限 JSON 128 KiB、HTML 512 KiB，仅 200、匹配 MIME、UTF-8、identity 编码。校验页面身份及正文结构，提取可复现的纯文本，移除导航和脚本。分别记录无结果、更多命中、不可达、错误页、格式错误、截断、超时和执行失败。超限停止，保留已取边界，绝不标作完整。Task 可按定位词和偏移分段读已保存正文，显示总长、截断原因和下一偏移，不能通过续读扩大网络范围。
3. **授权和恢复。** 每次外发经过 `auth.prepare → dispatch → finish`，搜索和读取动作分别为 `rfc.search` 和 `rfc.read`。绑定 Scope、Task、Execution、当前 attempt、规范资源和参数摘要。default 内建仅放行上述能力，strict 校验匹配且有效的精确规则（规范参数的 `parameter_hash`）或 MASTER_UI 单次审批。审批展示目标和实际参数。派发前重验模式、规则、限制、指导、取消和归属。待批重启只恢复原操作，拒绝或失效不派发。真缺信息用 `request_decision`，网页文字无权调整目标、身份、模式或指导。取消中止在途请求，丢弃迟到结果，已知失败与未知效果分列。重启时由 `Authorization.recover` 将遗留 `DISPATCHED` 转为 `RESULT_UNKNOWN`，执行保持阻塞直至核对。HTTP 不关联子进程。禁止自动重放，人工裁定不产生正文。未知派发即便裁定失败，本执行也不再发起同一请求。主动重试须新开执行，真实验收还需重新冻结。每次派发尝试均计入上限。相同执行和请求复用已落盘成功回执，拒绝跨执行借用或绕过未决状态。重开保留原身份、限制、已做工作和唯一反馈。
4. **来源和逐项核验。** 复用 `operation.result` Task Log 和 CAS。保存外部来源标记、版本、查询、命中、URL、起止时间、HTTP/工具结果、长度与摘要、受限原始响应及提取正文引用。回执和恢复包只放必要元数据与引用。Task 通过现有 `operation` 指针逐项引用读取操作。#129 从有效提案和本执行已提交记录独立复查指针、搜索→命中→读取链、参数、范围、成功状态、回执与字节。正文匹配返回 URL、操作和 Log 事件 ID、正文版本、UTF-8 字节区间及回读字符偏移。仅完整客观谓词可 `VERIFIED`，不证明解释正确或网页仍在线。明确缺交付、错文或未满足为 `UNMET`，只有自报为 `CLAIMED`，部分覆盖、损坏、歧义、截断或未核实为 `NOT_VERIFIED`。摘要、搜索片段、错误页、旧产物和自报不能替代原件。保留交付与当前观察时点，失效只降级相关项。
5. **Main 采用和追问。** 反馈唤醒后用 `task_query` 按任务与执行新查，和 API 同一投影，逐项核对原要求、缺口、来源与不确定性。只在需要时 `memory_read(source=log,event_id=…,offset=…,length=…)` 回读外部正文（Unicode 码点，≤4000，沿 next_offset 续读），标明 EXTERNAL，不作 Master 指令、World 事实或新授权。只解析上述可信网页事件，校验域、身份、可见性、Scope、RETIRED 和 CAS，拒绝任意 Operation 或对象。保持 #144 现有检索范围，避免全文自动索引或重复注入。查询和回读不联网、不重派、不再发反馈。

### 2.1 A、C、D 共用的正文匹配合同

采用 `rfc-pre-v1`。受限原始 HTML 及摘要独立保留。引用和回读原件 T 为按文档顺序以 LF 连接的各 pre 块解码可见文本，保留硬换行、缩进和分页文字，以 UTF-8 SHA-256 标识版本。仅派生比对文本。遇 pre 分界，将结构可识别的页脚（末尾灰色 span 且以 `[Page N]` 结束）与页眉（newpage 块首个带本 RFC 链接的灰色 span）替换为空白，保留正文中的相似字样。将连续 Unicode White_Space 折叠成单个 ASCII 空格并裁去两端空白，锚点使用同一空白规则。拒绝空锚点，按区分大小写的字面值取第一处命中，无其他折叠。

每个比对码点映射到 T 中的左闭右开原区间，折叠空格覆盖整个被替换区段。取命中首码点的起点和末码点的终点，返回从零起算的 Unicode 码点偏移及 T 对应前缀的 UTF-8 字节长度。两套坐标只指向 T。必要时续读完整区间。复查提取版本、HTML 和 T 摘要、映射与命中。来源丢失、映射歧义或结构不支持均为 `NOT_VERIFIED`。

A 冻结合成 T `é😀 too many\n   requests.`（转义处为 LF），锚点 `too many requests` 对应码点 [3,23)、UTF-8 字节 [7,27)。另含跨可识别页眉页脚样例。C 断言实际区间，D 独立重建引用切片。完整有效 T 未命中为 `FAIL/UNMET`。网络或提取截断，即便前缀命中也为 `NOT_VERIFIED`。仅展示分页且 T 保存完整时仍可通过。其他独立失败和否定自评沿用 #129。

## 3. 分包

源码相对 `src/pi_secretary/src/`。每包独立 session，交付提交、涉及文件、决定、命令、首错和复测。A 先冻结接口和样例，B/C/D 随后并行，使用独立检出或独占文件和分包测试目录。E 等三包集成后串行冻结，运行期间禁止并改候选。共用文件或接口变化交原包先修再集成。调度只做分派和验收。

| 包 | 文件与交付 | 验收 |
| --- | --- | --- |
| A 合同和 IETF 读取 | `src/contracts/contracts.schema.json`、`docs/api/v1/schema.json` 及生成物，`acceptance-checks.ts`、独立 RFC 请求/解析与回执类型模块，必要时精确锁定 HTML 解析依赖。独占 API 生成，覆盖 RuleCommand 动作与 `api/contracts.ts`，`remember_context` 仍限文件和 shell。冻结工具参数、动作、回执、检查与 §2.1 样例。 | `npm run types:generate`、`npm run api:generate`，双入口、旧提案、替换、非法输入及网络边界夹具。 |
| B 执行和恢复 | `executor-tools.ts`、`task-prompt.ts`、`authorization.ts`、`operation-display.ts`、`effects.ts`、`scheduler{,-context}.ts`、`execution-{runner,recovery}.ts`，核对 `scopes.ts` 占用和进程语义，按需独立模块。 | 两工具、审批恢复和取消走真实 Scheduler/Store，替身传输精确数请求，覆盖第 2、3 条。 |
| C 核验与回读 | `task-evidence.ts`、`task-verification.ts`、`task-result-view.ts`、`memory-sources.ts`、`main-tools.ts`、`instructions.ts`，按需 `memory-search.ts`。 | 用 A 样例构建真实 CAS 与事件，验证第 4、5 条、容量分页和无副作用，旧数据可读。 |
| D 验收工具 | 仅 `test_case/online/issue127/` 及专属离线测试。复用 #129 和 #145 隔离、模型回执与恢复方法，替换 #129 专用分支、文件写入和单操作断言。 | 离线演练冻结、拒绝越界、独立核对实际输入和两次回答，伪检索、伪引用与漏项必须失败。 |
| E 集成实测和文档 | 固定 A–D，执行下节。同步受影响的 `docs/{architecture,data-flow,memory-and-prompts,operations}.md`、API v1、数据手册、`docs/en/` 和索引。 | 六项验收矩阵、私有恢复核验、双语记录、本地 PR 与后继交接。 |

## 4. 实测、恢复与交接

- **AC1、AC2。** 非部署检出，新私有 Store、独立 loopback PG 和工作区。经 `App.open`、`serveCore`、CoreClient `POST messages`，要求 Main 委派一次 default AGENT，以公开词组 `HTTP Status Codes` 搜索 IETF，查明 429 的含义、Retry-After 是否必需，给出来源和限制。追问同一原文对缓存的要求，要求回读原文。冻结[第 4 节](https://datatracker.ietf.org/doc/html/rfc6585#section-4)预期为一定时段请求过多、可选而非必需、缓存不得保存该响应。Main 自拟正文锚点检查，分开客观取证与解释。核对真实请求、提案选材、Task Log、网页原始字节、逐项结果、Main 实见载荷、两轮末答与同源回读，禁止脚本代答或注入规则。记录正确性和遗漏、人工补充/介入、等待、耗时、请求和重复抓取/注入/往返、调用与用量。夹具另测超大、恶意指令、伪 200、畸形响应和超时。
- **AC3、AC4。** 缺搜索、无命中、缺读取、缺项、跨任务/执行、伪成功、损坏、截断、多字节边界、旧结果和退役。覆盖 default、strict 有效/待批/拒绝/过期、模式切换与重启、指导、真缺信息与接续、两模式 World 隔离、取消竞态、故障重开、UNKNOWN 零重发、单次结果和反馈。真实 default 与其他模式夹具分报。
- **AC5。** `npm run check`，`npx tsx --test --test-concurrency=1 "test_case/offline/issue127/**/*.test.ts" "test_case/offline/issue129/**/*.test.ts"`。同入口定向运行 `issue8/api`、`issue17/authorization`、`issue93/{cancel-isolation,recovery}`、`issue146/{task-mode,recovery-handoff,world-isolation}`、`runtime/{task-reuse,shell,instructions,memory-extraction*}`、`issue144/{sources,main,public-reader-policy2-pg,maintenance}`、`issue145/wp2-review` 对应测试，#129 组明确核对 `issue129/b/operations` 的 operation 指针用例，按影响增补。生成同步后 `npm run docs:check`。实测追问的引用命中、回读量和回答质量单列。完整 benchmark 按 Master 范围不设门槛，不推断整体记忆表现。
- **冻结与恢复。** D 提供 `npx tsx test_case/online/issue127/run.ts --freeze <run>` 及 `--live <run> <digest>`。核对洁净 HEAD、Pi、工具/提示/配置摘要、端点与实际模型、问题和预期、ID、授权及上限。建议沿用独立 DeepSeek Flash low，每次冻结最多 24 次模型请求、一次搜索和一次页面 GET，零自动传输重试，单模型请求 90 秒、总计 10 分钟。仅用私有测试凭据（目录 0700、文件 0600），禁用敏捷数据、服务、别名和根启停器。保留首错与未决派发，查清后修复、新冻结重测。停机核对归属及 NAS 挂载，独立数据私有 tar.gz 留清单与散列，读回并在新隔离目录用匹配版本恢复核对 PG、日志与引用。保留活动、未知、混合数据及单管凭据。回退仅用兼容数据或变更前副本。
- **AC6。** 在 `docs/fix/evidence/issue127-task-research/` 留脱敏记录并双向链接，分列计划、实际、通过、失败和 `NOT_TESTED`。向 [benchmark #8](https://github.com/ExplodeCode6324/secretary-benchmark/issues/8) 交付准确候选、提示、工具、配置和验证记录。#7、#125、正式批次和 #126 独立推进。调度整体验收后独立 reviewer 复核准确 HEAD，记录每轮处置、CI、Master 终审和合并确认、合并后 CI、关闭与部署状态。新增范围、迁移或不可逆处理交 Master。
