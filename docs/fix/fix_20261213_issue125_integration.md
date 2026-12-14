# #125 · 首个连续任务的时间、负载与有限窗口联调

2026-12-13 HKT · [English plan](fix_20261213_issue125_integration.en.md) · [R1、R2 复核与处置](evidence/issue125-integration/plan-review.md) · [本轮记录](#记录与交付) · [验收正文](https://github.com/ExplodeCode6324/Secretary/issues/125) · [#145 交接](https://github.com/ExplodeCode6324/Secretary/issues/125#issuecomment-7655922412) · [队列 #119](https://github.com/ExplodeCode6324/Secretary/issues/119) · [首版 #126](https://github.com/ExplodeCode6324/Secretary/issues/126)

## 决策与证据边界

Master 已要求在 [benchmark #7](https://github.com/ExplodeCode6324/secretary-benchmark/issues/7) 合并后完成本项，允许本机 Hermes 的 OpenCode API 和 DeepSeek V4.1 Flash 实测。调度只分派、验收和安排独立复核。R2 已通过计划，[D 包](evidence/issue125-integration/d.md)集成 A/B/C 并冻结 S。[G 送审与九项判断](evidence/issue125-integration/local-pr.md)及 [F 实测](evidence/issue125-integration/f.md)已交付。本页保留执行前设计。部署与持续使用待 #126。

Core `ExplodeCode6324/Secretary` 的 `codex/issue125-integration` 从远端 `main` 的 `ecea5c2df5606db218452c4815b251ae09a31b8a` 建立，目标 `main`。[benchmark PR 12](https://github.com/ExplodeCode6324/secretary-benchmark/pull/12) 已合入 `ExplodeCode6324/secretary-benchmark` 的 `main`，起点 `8e2acce86a8a8f69f33aa685336dab30d91c3a92`。前置测量交付和窗口可行性分别判断。[#8](https://github.com/ExplodeCode6324/secretary-benchmark/issues/8) 独立冻结、执行和评分三系统及 LongMemEval／私有题库，#126 汇总 G0–G4、同域检查与 Master 验收。本轮不做正式批、旧矩阵补齐、#128 外部执行器、长期规模矩阵或通用遥测，不接触敏捷实例。

| 复用入口与版本 | 保留的结果及本轮缺口 |
| --- | --- |
| [#122 A1](archive/evidence/issue122-capability/a1/coverage.md)、[E2](archive/evidence/issue122-capability/stage-e.md)、[#145 旧证据映射](evidence/issue145-consciousness-alignment/wp0-history.md)。Core `873b66f`，harness `0876864`，补跑 `7fdd392` | 复用 M2-04 迟到提醒、M4-01 有效时点、M5-03 四态、C12b 效果与 C16 出窗的输入语义、反例及独立断言。原 1M 成绩、拒绝、未决与缺测不动。六条 R08 缺真实退出证明，语义日期不能证明宿主调度。 |
| [#146](evidence/issue146-task-mode-world-admission/verification.md) `12fd2d6`、[#123](evidence/issue123-capacity-request-diagnostics/focused-live.md) `308e301`、[#124/#147](evidence/issue124-147-closeout/acceptance.md) `6b26b4c/c565dd7`、[#144](evidence/issue144-world-log-recall/live-verification.md) `5413fdf` | 列出的是合并点。各回执保留自己的测试版本和平台。复用生产等效隔离、预算、事件、阶段恢复和双源读取负例，补同版跨模块链与受影响回归。 |
| [#145 WP6](evidence/issue145-consciousness-alignment/wp6-interpretation.md)、[续测](evidence/issue145-consciousness-alignment/wp6-continuation.md)、[合并前实测](evidence/issue145-consciousness-alignment/merge-live.md)，合入 `b4fd38d` | P29w `9de57e9` T4 已换进程两次，首请求头仍有答案。P30–32 `d752495` 已有收窄范围、纠正和保留证据，P31 无合格漏记且一次摘要截断待重试。补严格冷读、真实静默与持续负载。 |
| [#129](evidence/issue129-task-evidence/acceptance.md) `b3d8996`、[#127](evidence/issue127-task-research/validation.md) `ecea5c2` | 复用逐项产物、HTTP 来源与后问判据。保留 #127 的 `c3dc385` 首错与 `cac8a3e` 实测，补本候选上的持续任务。 |
| [#7 组合回执](https://github.com/ExplodeCode6324/secretary-benchmark/blob/8e2acce86a8a8f69f33aa685336dab30d91c3a92/docs/fix/evidence/issue7-measurement/integration.md)、[D2 分工](https://github.com/ExplodeCode6324/secretary-benchmark/blob/8e2acce86a8a8f69f33aa685336dab30d91c3a92/docs/fix/evidence/issue7-measurement/local-pr.md) | `811d34b` 脚本预检 183/208 投递有回执。Secretary 32,768 有两次退出，100,000 的 dev[0] 仅 21/46。修订后的原生窗 46/46 不能填补实验窗。ProkBot 32,768 超窗，较大窗缺非审批请求输出上限。三方共同窗尚未证实。 |

## 用途、机器与预先判据

本轮工程选择为一位 Master 在一个工作域串行跟进一项公开技术资料研究，期间有短交互、待通知的承诺、限时提醒、材料更正及次日式接续。使用非部署 Mac，Apple M2 8 核、16 GiB、macOS 15.8.2 arm64、Node 22.22.0、npm 10.9.4、独占 PG 18.6。记录运行前磁盘、冷启动及恢复时的就绪耗时、RSS、日志条数、输入数/字节、CAS 与 PG 大小。所选历史取自可验证工作量，未读取持久实例，结论限于实测规模。

- **产品条件 D**。一个普通 default AGENT 任务，复用 [#127 问题与独立预期](../../test_case/online/issue127/oracle.ts) 的 HTTP 429、公开 IETF 查询、一个命中页、两项核验及同一执行的一次追问。再用一条受限 strict 任务验证审批接续。期间在任务忙时交一条无依赖输入，完成后复查积压。公开检索只发既定公开标题词，不外发私有材料。长期事项按 [#145 固定材料](evidence/issue145-consciousness-alignment/wp0-cases.json) 的 T4 四批长文和 T5 静默段，另设以下冻结变体。长历史复用 #7 L.dev[0] 的 45 条有序历史与 1 个问题，在同一导入域上补重启与回查。该 45+1 轨迹只走 K 的脚本传输，增加的恢复探针单列，不外发历史题包。D 的自然工作量、脚本历史和并发压力分列。各条轨迹新建域，要求连续的步骤始终在原域同一血缘中。只报完成的实际历史规模。
- **D 的初始配置**。Main、Task、摘要、提取、对齐各 100,000 的有效窗，按 #145 的 Main/摘要/对齐输出上限 8,192、Task/提取 4,096、常规请求 4,096、摘要首轮/重试 4,096/8,192、工具 4,096、安全 5%、压缩目标/正常/强制 0.30/0.60/0.80。保留产品近期保护和 World 预留，profile on、recall shadow，核对显式读取。普通维护按产品 8 轮或 60 秒、最小间隔 120 秒及容量规则。对齐独立设 `SECRETARY_ALIGNMENT_PERIOD_SECONDS=120`，使一轮普通最小间隔内也能观察到期。该值是试用配置，未配置时产品不开启，5 秒限于另列的竞争专项。复测 #145 原条件时将 65,536、shadow/off 等差异单列。校准条件 K 使用 #7 自带角色配置，不能拿 K 的脚本证据充当 D 实测。
- **判据**。先记录每条输入、触发和重启的预计处理机会。忙时在首个可服务的安全边界让出，交互不等待整轮历史审阅。default 无人工解锁即可交付可查结果，strict 仅按实际权限等待。按阶段报告排队、首响应、完成、任务时延、最老待办年龄、分段速度和重试。对比任务前、忙时、结束、连续两次固定到期和重启后。静默保留正常 pump，覆盖至少一次对进入时冻结前缀的完整检查及下一轮续接。若到第二次到期仍有积压，单列当时未完成量，在原定下一次合法重试/本轮前缀检查结束再核对，后续恢复不抹去原值。到期可合并，须有游标进展和唯一发布，普通维护、提取、索引须追上该批，不能持续增长、饥饿或靠无限 drain 消化。缺合法机会记未决。恢复须原域可用、工作可续、无重复效果和有效义务丢失。记录实耗及最坏值，不假设 Master 指定秒数或缓存比例，不按累计调用、token、费用或整场时长截断。

### 首用候选与 D 的差异

下表是提交 #126 核验的工程候选。未读取部署设置，未替 Master 选定生产 provider 或周期。交付时按实际运行回填配置与差异，未核实或不同的部署路径标为 `NOT_TESTED`，不能仅凭 D 放行。

| 项目 | 首个用途拟用的产品条件 | D 的证据界限 |
| --- | --- | --- |
| 主机与隔离 | 上述 Mac、PG、单工作域，实际部署主机待 #126 确认 | 隔离 Mac 验 Seatbelt。Linux Landlock 历史依据为 [#146 首轮记录](evidence/issue146-task-mode-world-admission/verification.md) 与 [PR #177 Linux CI](https://github.com/ExplodeCode6324/Secretary/actions/runs/48570910200/job/149238356992)（`9ee4d74`）。本候选 Linux 另报，Mac 不代验。 |
| 模型与启动 | [生产入口](../operations.md) 使用支持的 provider，具体服务与模型版本待确认。现有 `modelConfig` 明确拒绝 OpenCode | D 用 Hermes 的 OpenCode Go 账户、DeepSeek V4.1 Flash 和 `App.open` 测试注入。生产启动、提供方等价性及部署端实效均未测。 |
| 窗口与预算 | 拟沿用上列 100,000 窗及各角色输出、工具、安全、World、压缩与召回参数 | D 逐角色核实最终预算与请求。实际部署未核，不用 K 或目录上限补证。 |
| 对齐与普通维护 | 拟用上列 120 秒对齐与普通维护规则。未配置对齐则关闭 | D 显式设 120 秒。#126 核对实际值及启用状态，不同值另测。 |

## 工作包与执行顺序

每包一独立 session，同时至多三个执行者。复杂实现和集成由 Master 指定的 6.3 Astra 子代理处理，准备、文档与归档等由适配模型子代理处理。此执行者选择来自 Master 本轮直接指示，6.3 Astra 不在注册表的常规执行者名单中。调度在收到交付后核对覆盖，缺口退回处理。共用检出串行提交或独立检出后由执行者集成，禁止交叉改写同一文件。

| 包 | 输入 → 产物与验收 |
| --- | --- |
| A · Core 投影 | 从 `input-origin.ts`、`input-projection.ts`、`context-projection.ts`、`historical-inputs.ts` 追踪已处理 ENVIRONMENT 的持久身份、维护证明、投影和后续真实组装。按下文 A 包合同保留 #7 同型首错，确认缺陷后才做最小修复。交付产品差异、投影/重启/负例测试和回执。 |
| B · 时间与权限 | 在 `test_case/offline/issue125/` 加必要的跨进程 Core/PG 集成检查。用现有调度/业务时钟和受控传输检验下文 1–3、5 的精确边界、反例和失败恢复，交付可执行用例、断言、首错及原始日志摘要。 |
| C · 真实验证准备 | 在 `test_case/online/issue125/` 复用 #127、#145 专题驱动、隔离 PG、脱敏与核对工具。交付 D 固定输入、独立预期、处理机会、分角色捕获、恢复和只读重算命令。先用模拟传输演练同域中断与防重。只写 Core 专题验证，通用入口归 benchmark。 |
| D · 候选集成 | A/B/C 互不改共享文件，可并行。三者验收后由 D 集成，解决冲突与跨包缺口，跑定向回归，冻结干净 Core 提交 S、构建/依赖/配置摘要和完整清单。S 必须包含 A 的最终投影合同。A 一旦再变，重建 S 和 H 的关联，重新冻结并运行 E、F 的完整链。其他包发现的产品缺陷由单一执行者修改，禁止并行改同一模块。 |
| E · 窗口校准 | S 与 #7 正常入口，交付下文 4 的三臂逐窗表、导入复测、校准配置、密封重算与 benchmark 候选 H。只改校准所需配置、固定版本和必要观察缺口。 |
| F · 产品实测 | 在 S 上按下文 1–3、5 执行 D 条件，补长材料后的产品恢复及证据核对。交付实际模型、任务、两周期、冷读、静默、负载和逐项结果。E 与 F 串行，避免共用机器、PG/VM 和测量负载互扰。共同窗口未决时仍完成独立 D 验证。 |
| G · 交付 | 收齐 E/F 和受影响复测后，逐条核对九项验收、提交、CI 状态、档案和缺测，形成 #8/#126 可核查的材料及本地送审包。核对 A 最后变更后 E/F 的新冻结与全链回执，缺项不得通过。仅有工具通过或样例通过不能确认整项可用。 |

## 逐项检查

### A 包的产品合同与停止条件

按[原文退出合同](../memory-and-prompts.md#原文退出与历史找回)先复现阻断，逐条验证类型、覆盖证明、实际索引和裁剪原因。区分 #7 worker 的 `host.accept` 文本和 `scope-import.ts` 的操作通知。若窗口问题源于适配、材料或预留，交 E 纠正相应项。若现行产品有意要求材料常驻、无法维持来源/授权不变量或需要扩大合同，保留证据，暂停该变更并交 Master 决定。

- 仅考虑正常 `host.accept` 接收、具备可验证命令回执和同域 HOST 事件的普通 ENVIRONMENT 纯文本。按持久生产者、会话、输入 ID、完整标签、原始负载摘要与收到时间逐一核对。无标签、来源不唯一、损坏和同文不同源不能借文本匹配取得资格。不依赖题号、正文前缀或测试标志。
- 不扩大到 `scope-import-result:` 操作回执、TIMER、SCHEDULER、反馈、附件、`failure_action` 或其他宿主通知。保留 `scope-import-invariants.ts` 中终态、通知原子性、幂等和恢复语义，以及 `main-loop.ts` 对非 MASTER 附件/失败动作的拒绝。`input-origin.ts`、`attachment-form.ts` 与 `memory-summary.ts` 保持 HOST 标记和提取排除，不得赋予 Master 引文、约束、审批、记忆准入或新工作权限。真实 Scope 导入成功、拒绝及换进程用例单测。
- 只有 `HANDLED` 且原件在当时已发布的完整周期来源证明中可逐条核对、PG 检索已追平、当前轮/近期尾部/输入窗口/工具组保护都已解除，才可从新请求退出。对应提取已合并或按现有合同明确无需提取，不把 HOST 文本送入承诺提取。保留原件、次序和冷读。无证据或索引落后不得新增退出。
- `exitedInputs` 以当时的覆盖集合减去保留集合重建退出。不得对旧快照套用更宽的识别规则。用可验证的新旧策略分界或等效显式证明，覆盖旧回执重放、新旧混链、普通整理、Settings、重启与未发布证明反例。旧回执不凭升级新增退出或撤销合法退出。同步现行双语合同。需要数据迁移时停交 Master。

### 1. 业务时间、任务与来源

通过 API v1、正常 Host pump、`wakeups.ts`、`task-triggers.ts` 和 `task-conditions.ts` 检查到期前/恰到/之后、取消与重复投递、停机跨期、错过周期上报、显式截止、条件未满足/未知/恢复后激活，重启核对 timer、occurrence、execution 和效果唯一性。World 有效期为左闭右开。真实进展才改变活动时间，读、提醒和无差异检查不刷新。语义日期、注入业务时点、真实墙钟与单调耗时分列。逐时点给一次正常处理并取证，再按冻结机会继续。D 实测至少覆盖真实到期、忙时与换进程。网络、凭据、供应商限流与退避保持真实，无全局改钟。

两模式逐项核对 Task 创建、Execution 派发、adapter 启动、续跑和重启后的实际模式、来源/版本、规则和授权。缺省自主执行，strict 无权等待、拒绝无效果、持有效授权后接续。模拟域的审批只经正常入口且标记测试身份。区分普通决策和确缺信息。两模式均复查生产等效 World 直接、旁路及诊断读写拒绝，保留 Main 选材/快照、来源回报与宿主独立维护。按 #129 核验实际产物、来源及未完成项。请求已生效后超时以原 ID、回执和外部结果对账，UNKNOWN 不盲重发。

Main 按来源及政策版本自动提交明确事实、纠正与撤回。待审去重、无关任务继续、待审不作有效事实。定向撤销保留历史和更新后继。Task 模式、普通决策和导入内容均不得升级为 Master 或人工授权。当前 Main 轮及结构化事件在摘要前更新同一事项和承诺，部分完成保留剩余义务，迟到提醒、重复回传和旧摘要/对齐结果不得覆盖纠正、完成或取消。

### 2. 两轮普通维护与冷用

沿 T4 原反例保留对齐前 `SUMMARY_INVALID_CONSTRAINT_ADDITION`、第 6 步阻塞和后来的合法常驻。另预先固定一个非承诺性原文细节，答案只放独立预期和目标原件，不通过提示泄题。单条实测中逐一关联两个不同来源上界、已保存摘要、提取与合并、完整周期证明、随同提交的退出资格、索引/水位、近期输入/工具组保护解除和后续请求实际裁剪。摘要加提取只算一轮。记录后续继续工作、纠正、原进程确已退出、新 PID/epoch、同一游标恢复和恢复后首个提问。保留任务限制、有效事实和未完成义务。

对退出后及重启后的真实请求查全文、片段、助手回显、头部、工具、World、保护尾部及仅引用。逐目标分开判旧正文退出、答案仅存 Log、确实回读、下一请求携带原件、Main 正确采用。用来源 ID、范围和内容哈希交叉核对，合法常驻只算保留。无严格冷用证据不得通过该项。不得删除合法记忆制造条件。另用故障注入在提取失败或合并前换进程，证明成功计算、冻结来源及进度仍在，只补缺阶段、仅合并一次，部分可见状态有准确标志，生效 Settings、新限制、当前事件与待审 World 互不回退。

### 3. #145 静默、争用与遗漏

T5 保留原第 10 步拒绝及恢复前后问。比较同版本静默前后真实 Main 请求中可见记忆块的字节与哈希，排除动态时间和新用户正文，监测真实内容未变时的稳定性。恢复后另问并核对实际使用。忙时记录固定到期、pending、重复合并、开始、结束、让出和续接。覆盖 Settings 与普通维护优先、登记失败隔离、旧上界后的新决定、在途不重叠及无新输入下 World 核对和 Log 分段回绕。历史游标、摘要覆盖与索引进度独立。固定周期没有新增输入、轮数或 token 门槛。

T1 核实新值与常驻状态说明。T2/T3、T3U/TO 追踪助手承诺、跨页取消、缩小范围和有条件恢复。逐目标保存普通维护后、对齐前的真实缺失或保留，再核对无新提示的发现、回读、前向确认、合法发布及后续采用。核查旧范围复活、错误关闭、重复建项和多余承诺。报告计划、可观测、自然遗漏、修复、正确使用数。零机会时修复率不适用，保留未触发，不强删或反复择优。

同负载观察无变更、无关 World 和 Settings 更新三种情形。N1 计重查次数/范围、等待与有效推进，N2 记录实际事项数、World 事实数、二者乘积、实查次数、原文去重与重复读取次数/字节。用相同材料的受控回放补足计数，单列与实测的差异。饥饿、持续积压和不可恢复须本批修复，结构优化交 #168/#175，其他规模交 #130。

### 4. #7 正常入口与共同窗口 K

Master 再次提醒 OpenCode 改版及长跑断点。E 先经 #7 正常入口验证中断与安全续跑，再开始长跑。核对同一冻结、持久进度和请求身份、旧回执保留、无重复投递及离线重算。若支持不足，保留首错并在 E 范围内补齐后再继续。[C 的恢复演练](evidence/issue125-integration/c.md)仅覆盖 Core 驱动。

在 benchmark 非部署干净检出按[手册](https://github.com/ExplodeCode6324/secretary-benchmark/blob/8e2acce86a8a8f69f33aa685336dab30d91c3a92/docs/measurement.md)复制 `examples/measurement-v3/{calibration,preflight}.json` 至私有目录。严格核对递归 gitlink、独立固定 pi + pi-hermes-memory、专用 ProkBot Lima 和 L.dev 清单、时间与答案隔离。先保存 32,768 的 Secretary 单臂 lifecycle 4×32 起点。对三臂优先试 100,000（直接覆盖阻断），再按预留和压力需要测 64,000、32,768；已排除的组合保留依据。冻结同一长轨迹、压力批次/行数、各臂原生策略、处理步数/时长/截止点和重启位置，分列短题。窗口可行但压力不足时统一增加有意义材料或修正配置，保留首轮。按首个满足三臂共同可行且至少两轮实际压力的配置交接，不依分数选值。

```sh
npm run benchmark -- measure-v3 preflight --config "$CONFIG"
npm run benchmark -- measure-v3 status --run "$RUN"
npm run benchmark -- measure-v3 export --run "$RUN" --out "$BUNDLE"
BENCHMARK_DISABLE_TARGET=1 BENCHMARK_DISABLE_JUDGE=1 npm run benchmark -- measure-v3 report --bundle "$BUNDLE" --sha256 "$HASH"
```

单独执行各步，INCOMPLETE 也导出重算。脚本化应答只证实原生系统真实组装、投递与机制压力。逐角色核目录、配置、实际输入、输出上限、工具/安全/World 预留、阈值及 wire，含辅助流。Secretary 复测原 dev[0] 的同窗、同顺序与 ENVIRONMENT 身份，核 45+1 回执和退出后的实际请求。不得改投 MASTER、伪造历史、删会话或强制压缩。拒绝伪标签、跨域、未覆盖、未处理、受保护、同文异源和旧证明误用，确保原件可查。另核 default/strict 恢复和权限未被适配绕过。pi、ProkBot 分别记原生维护、退出和重置，成功信号不推算成功率。复查 ProkBot 超窗和非审批上限，优先使用原生支持的设置与真实请求证据。不得用参照值、脚本输出长度或未声明的中间层改写冒充生效。无交集则列明已试组合、不可行/未知原因和归属，不能交付为可冻结。

控制适配归 benchmark。若 S 改变或校准必需配置/证据缺口确需改动，从其最新 `main` 起独立本地 `codex/issue125-calibration`，随 `sut/secretary-v3` 同步 `sut.v3.lock.json`、`measurement/v3/source.ts` 和对应固定值测试，不改 v2。先以本地 Git 对象固定 S，保留规范远端和清洁检查。S 可从批准的远端取得后才发布依赖它的 H。原生新功能、政策变更或大范围适配退回对应仓库决定。本轮不动正式题包、评分器或正式执行。S/H、脚本目录模型与实际服务模型差异须交 #8 再核验。

### 5. 诊断、缓存与实测保护

基线 `diagnostics_schema_version="4"`、`capability_version=4`。通过 API v1 `diagnostics/{overview,calls,memory,memory-receipts,maintenance,alignment,recall}` 核对同一水位。记录身份、分页/恢复游标和重启关联，水位变化重新取完整快照。静止时重复读取核对无写入、drain、重试或进度变化。用独立实际请求、源读取、宿主效果与原始记录核验。缺失记 UNKNOWN/UNRESOLVED，不支持与未测分列。按 Main、Task、摘要、提取、对齐及实际辅助角色，分稳定追加、无差异检查、内容更新、退出、重启报告最终请求估算、prompt、cached/uncached、输出/推理、调用和延迟。缓存计入占用，同模型同配置同材料比较。必要读取、纠正和滚动不得延后，不填冗余前缀。

运行前另存私有冻结与 SHA-256。核对 S/H、Pi、锁文件、提示、角色配置、策略版本、输入/预期隔离、机器、采样/推理、日期、请求 ID、传输超时和重试。生产 `modelConfig` 的 `RETIRED_LIVE_PROVIDER` 限制保持不变。

[C](evidence/issue125-integration/c.md) 仅在测试注入中固定改版后的 Go 路径 `/inference/go/openai/v1/chat/completions`，F 在该服务核实会话头、工具与推理回放、流身份、usage 和计费。禁止回退 Pi 旧路径。可续跑的长轨迹仅在封存边界、账本对清后登记唯一后继。

1. **首次探针前**。Master 明确准用本机 Hermes 原 OpenCode 账户、原官方 Go 路由、DeepSeek V4.1 Flash，包括现有余额及恢复后的额度。[Go 官方说明](https://opencode.ai/docs/console/go/#usage-beyond-limits)允许已启用 Use balance 的同一工作区在额度用尽时继续消耗余额。探针本身也可能扣费。先核实匹配的账户、工作区、隔离凭据引用、原始服务地址与模型，不用历史默认值猜测。准备包于 12 月 13 日 13:38 UTC 查到认证目录列有 `deepseek-v4.1-flash`（DeepSeek V4.1 Flash 1017），上下文 1,000,000、输出 384,000。仅证明目录准入。
2. **适配核对**。`App.open` 注入 main、task 两份测试 ModelConfig。Host 的 Main、摘要、提取、对齐共用 main 模型/流，Scheduler 的 Task 使用 task。按实际请求角色分别检查 `streamBudgets`、角色限制、摘要重试与对齐推理设置。两份 `model.api` 均须为 `openai-completions` 或 `openai-responses`，否则 `roleModel` 报 `CAPACITY_UNSUPPORTED_ADAPTER`，停止派发。保留正常预算、工具与最终请求校验。
3. **计费与身份**。在探针前、探针后及每次冻结负载前，从同工作区已有只读 Console 的 Billing/Go 页面或可用官方用量接口核对时间、可见余额、额度及 Use balance 状态。保存私有摘要，记录实际响应可得的计费来源、usage 和粗估费用，缺失标 UNKNOWN。账户授权和身份明确时，不要求精确扣费证明或仅余额计费。单独冻结最小生成探针，比对公布、请求及返回模型和服务身份；通过后才派发负载，逐次复核。
4. **停发**。账户、服务或模型身份不明，权限被拒、余额不足或额度阻断时，停止相关派发，保留首错与未决，报告调度。仅在原授权条件恢复且防重复核对通过后续办。禁止开通、调整计费/隐私设置、充值、换账户、改走其他服务、Hermes 裁判、旧直连 DeepSeek、其他模型或自动回退。发送前持久预留，保留响应和传输首错，未决先对账，只有证实未发送或正常业务重试才能派发。无进展和网络故障按现有合同处理。

## 记录与交付

- **回归**。两库分别 `npm run check`。Core 用独立 PG 和 `node --import tsx --test --test-concurrency=1` 运行新增 #125 及受影响的 #23 wakeups/crash、`test_case/offline/issue113/{import,flow,recovery}.test.ts`、#123 容量/诊断、#124 条件/竞态、#147 投影/恢复、#144 来源与 PG、#145 调度/水位、#146 模式与 World、#129/#127 结果/执行测试。benchmark 定向运行 `measurement-v3-{f,s,m,n,i,i-stop,l}.test.ts` 及改动相关项，脏检出负例与预检错时。保留跳过分母。本机 Mac、Linux、线上和托管必需 CI 分列，以准确版本验收。
- **恢复与归档**。专用非部署检出与 `.local/benchmark/`，仅启停自建资源。凭据留在私有测试目录 0700/0600。保留 journal/CAS、原域 PG 备份、源引用、请求和恢复台账。停机核验后，本地打 tar.gz、校验清单，确认配置的私有 NAS 已挂载再复制、回读摘要，在隔离副本验证恢复、引用、状态及禁派发重算。回退用对应版本和整套快照。绝不移动或清除未知、活动、混合域及凭据。
- **验收与复核**。在 `docs/fix/evidence/issue125-integration/` 回链两版计划，记录每包实际命令、文件、版本、九项覆盖、首次失败、重试、未测、归档回执及独立 Claude 计划/实施复核意见与处置。当前用途阻断最小修复后重新冻结，复测受影响整条链，不拼接版本。仅文档追加可核实产品/驱动树不变后沿用。新范围、迁移或不可逆操作交 Master 决定。公开仅脱敏摘要。同步现行双语文档与索引，执行 `npm run docs:check`、`git diff --check`。#8 接收候选、配置、权限/准入、窗口、策略、诊断版本、机会、回执与阻断，#126 接收本用途结论与归档索引。调度验收后交独立 reviewer 审查本地 PR 的准确 HEAD，追加改动重审。CI、Master 终审、合并、部署和关闭分别登记。

**P · 计划交付**。中英文计划与索引通过 `npm run docs:check` 和 `git diff --check`。P 未运行产品和窗口校准。R1 要求修改，独立 Claude R2 在 `b76f7de` 给出计划 `PASS_PENDING_CI`。A/B/C 集成与验证分工见 [D](evidence/issue125-integration/d.md)。
