# #129 Task 逐项结果证据与客观核验

[English plan](fix_20261213_issue129_task_evidence.en.md) · [索引](README.md) · [#129](https://github.com/ExplodeCode6324/Secretary/issues/129) · [串行路线 #119](https://github.com/ExplodeCode6324/Secretary/issues/119)

## 1. 本轮决定和基线

2026-12-13，ExplodeCode6324/Secretary，`codex/issue129-task-evidence` → `main`。计划起点与远端 main 均为 `b4fd38db282083342447684fb3cd4a6f6569607d`（#145 经 PR #185 合入），Pi 固定 `16787ad5b2dc748047f314ca1bfe7708f30f54f3`。初次送审只覆盖计划。当前候选、实测与待办见第 5 节。按 Master 本轮授权和[复核流程](../../workflows/review.md)推进，完整 benchmark 不设门槛。

交付给 Main 的每一项结论都应能回答「本轮要求是什么、执行器说了什么、程序读到了什么、还缺什么、何时对哪个版本成立」。继续沿用 Task / Execution、Operation、Task Log、TaskResult 与现有引用。#146 负责模式与接续，#144 负责回源，#145 负责周期对齐。本轮不改变这些权限或作业，不实现 #127 搜索与网页读取、#128 外部编码试验、#130 语义裁判或 Watchdog。benchmark #7/#8 分别负责测量与正式配对复测。无部署、数据迁移或新评分系统。

基线实现位于 `src/pi_secretary/src/`。当前 `task-prompt.ts` 根据实际 proposal 编号 C1…Cn，`executor-tools.ts` 的 `submit_result` 拒绝漏项、重复、自认未满足却报成功、未决操作和不安全产物，保存说明与 CAS 字节。`execution-runner.ts::finish` 用同一提交保存结果、终态、事件和反馈记录，自评在 `detail_ref`，整体 `verified_by=NOT_VERIFIED`。`artifact-path.ts` 的当前路径状态只检查可用性。`task-planning.ts::query`、`retention.ts::detail` 与 `application-service.ts::result` 各有读取逻辑。[历史 API 验证](../api/v1/verification.md)记录了 `b4549eb2` 的空产物问题和后续真实算术产物下载验算。复用该方法；历史验证没有当前逐项合同和本轮 Main 回复，不能充作实测。

## 2. 拟定合同

1. **冻结要求。** 在 `task_propose` / `POST /api/v1/task-requests` → Scheduler → `TaskProposal` 增加可选 `acceptance_checks`。保留原字符串数组。按 C 编号指定有限、声明式检查、预期值和覆盖范围（完整客观要求或部分，缺省部分）。例如 C1 检查交付的 `report.json` 顶层字段 `total` 精确等于数字 42。每项可有多条检查，全部必需。以本次 Execution 的有效 proposal、编号与原文为准。校验编号、参数类型、长度、数量和路径，拒绝空规则、越界与重复冲突。无表达式、可执行代码、任意路径或原始 Store 定位符。Main 拆开复合要求，主观要求不声明完整覆盖。Task 可见规则，只能提交自评、产物和线索，不能修改规则、给自己签发核验或通过减少自评项缩小分母。
2. **确定来源。** 复用规范相对路径和 `artifact_id` 在本次已登记产物内匹配，读 `Store.bytes` 校验散列与长度。支持交付存在、实际文本内容、JSON 结构、必需自有字段及类型严格的标量相等。材料检查只解析本次正式来源 `source_context_refs` 的稳定位置和内容摘要，可验证原文片段是否存在；不把派生 checkpoint、摘要、模型引文或另一执行的引用当原件。明确给 #127 复用的来源身份、版本和片段范围，未来由其接入获准来源。引用存在不证明论点为真。限制解析开销，拒绝不安全路径、链接和歧义匹配，不去工作区寻找未交付文件。
3. **操作检查。** 仅核对本执行已有的指定检查命令及持久回执。按实际 Operation 的作用域、动作、参数、身份、状态、效果及回执交叉验证。精确命令成功也只证明该次命令执行及可观测输出；若要证明针对交付字节，须有可匹配的字节或摘要，否则限定范围。不得以首个同路径操作、裸 exit 0、模型转述或任选一次成功推断文件正确。执行命令只走现有 `bash` → `auth.prepare` → `applyShell`，继承持久模式、有效授权、限制与沙箱。检查器和查询只读，不另起进程，不授权或读写 World。Main 自查 World 仍走独立路径。
4. **写入逐项事实。** 在 `finish` 的既有终态提交中补充可选 `TaskResult.criterion_results`，同一结果经 `execution.finished` 可追溯。每项包含 C 编号、要求或绑定引用、声明及其 detail 来源、状态、检查范围、证据身份（任务/执行/结果、产物/材料/操作、版本摘要与长度）、检查结果和原因、核验时点及未覆盖部分。无结构提交或 PROGRAM 也按当轮要求列出空缺。保留原始 detail、失败分类、guidance、产物说明和整体 `NOT_VERIFIED`。执行状态和交付结论分开，结果缺口不自动改写终态、重派或改变目标。
5. **判定。** 有确定的必需交付缺失、内容不符或明确未满足，记 `UNMET`，优先于成功自报。仅当完整客观范围的全部必需检查都有有效证据且无冲突时记 `VERIFIED`，限定在明示谓词。仅有肯定自报且未作客观检查记 `CLAIMED`。其余为 `NOT_VERIFIED`，包括仅部分通过、来源不可读、未评估、证据冲突或检查本身出错。逐条区分对象未交付、检查失败、读取缺失、超时、截断、权限等待/拒绝、取消与 UNKNOWN。未决时即使无 TaskResult，查询也要呈现现有等待或未知及可用操作原因，不伪造终态。UNKNOWN 先走原效果核对，取消保持取消。
6. **读取与时效。** Main 的 `task_query(task_id)`（含嵌套详情）、`task_query(execution_id)`、API 任务与执行结果共用只读投影。按原身份重读关联 CAS/来源/回执，分开「交付版本核验时间」和「当前观察时间」。若展示当前工作区，按冻结根、安全普通文件和字节摘要比较；同名改写、删除、失效绑定或拒读均不得沿用旧通过。固定版本若仍可读，仅能明确作为该历史版本陈述。证据损坏或丢失时降级受影响项并给出原因，不修改旧事件；详情不可读不能吞掉所有可读项。遵守会话、Scope、RETIRED、分页与响应容量边界，不泄露原始凭据、宿主路径或任意对象。引用旧反馈、缓存工具结果、历史记忆时标明时点，当前结论需新查。Main 对照 Master 原要求补报 proposal 遗漏，区分自报、已核验范围、缺项和未知，不能仅据 summary/outcome 关闭复合承诺。查询不制造 `main.delivery` 或新活动。
7. **兼容。** 旧提案和旧结果可读，无证据不补发通过。新增检查纳入请求指纹和失败需求比对，旧回执仅兼容未携带新规则的请求。REDO 维持原要求；接续沿最新合法 parent，未变要求可继承原规则，替换验收数组时同步替换或清除规则，不能按旧序号错绑，不能继承旧通过。新字段须明确旧版严格读者的限制。

## 3. 执行包和顺序

每包独立执行 session，交付提交、命令、结果与首错。以下源码名相对上述目录。先 A，随后 B 与 C 并行，合流后 D，再 E。并行包分文件及测试目录，使用独立提交或隔离检出。跨包修订交原包处理后再集成，生成文件只由指定包写。

| 包 | 修改边界与交付 | 独立验收 |
| --- | --- | --- |
| A 合同及提案 | `src/contracts/contracts.schema.json`、`docs/api/v1/schema.json`、类型及 API 生成物，`main-tools.ts`、`task-planning.ts`、`failure-handling.ts`、`application-service.ts` 的提案入口、`task-prompt.ts`。固定检查、回执与投影类型及样例。 | `npm run types:generate`、`npm run api:generate`，新旧提案、双入口、指纹、续作、改序、REDO、非法输入通过；B/C 共享样例。 |
| B 核验与落盘 | 独立核验模块、`execution-runner.ts`，按需改 `executor-tools.ts`。交付只读证据解析/校验函数和同事务逐项结果。 | 用真实 CAS、材料和操作回执跑正反例。验证失败/取消/无提交、故障重开、单次反馈及不重复效果。 |
| C 集成验收脚本 | 仅 `test_case/online/issue129/` 及专属离线自检。复用隔离设施、CoreClient 与下载验算方法，记录真实请求和 Main 末答。 | 仅离线演练。确认隔离拒绝、首错保留、下载字节与回执独立比对，伪答和漏报不能通过。与 B 无共享写入。 |
| D 查询与汇报 | 消费 B，统一 `task-planning.ts`、`retention.ts`、`application-service.ts` 的结果投影，更新 `instructions.ts`、`main-tools.ts` 及必要反馈说明。 | 两种 Main 查询和 API 一致，局部失效、旧记录、容量、隔离及记忆回归通过。用 C 走离线集成。与 A 同文件且依赖 B，串行。 |
| E 候选验收和文档 | 固定 A–D 集成版本，执行下节定向回归与真实闭环。同步 `docs/{architecture,data-flow,memory-and-prompts}.md`、API v1 手册、受影响数据文档、`docs/en/` 与索引。 | 交付逐项矩阵、首错/复测、私有恢复回执、双语文档和本地 PR 材料。运行期间不并改候选；行为变更重新冻结受影响验证。 |

## 4. 验收矩阵与恢复

- **AC1 真实交付与汇报。** 从非部署检出使用全新私有 Store、独立 loopback PG 和临时工作区，核验实际路径、归属与模型身份。复用 `test_case/online/issue145/` 隔离经验和 `test-api-v1-artifacts-live.ts` 的字节比对。通过 `App.open`、`serveCore`、CoreClient `POST messages`，真实 Main 提案，真实 AGENT 制作并登记合成 JSON，反馈唤醒 Main 查询后给 Master 末答。设计同一任务含可核验字段、因明确限制不可交付的第二项及留给 Master 的主观质量，允许如实 FAILED 同时交付部分产物。沿消息/结果引用下载字节，独立校验内容、版本、逐项缺口、Main 实际可见输入和最终回答。核对追问时仍区分历史与当前。只见工具请求或测试替身回复不算通过。
- **AC2–3 缺口与时效。** 定向夹具覆盖漏评/重复、虚报成功、空或错文件、格式/字段/值错误、伪来源/跨执行引用、部分覆盖、多次同路径写、同长度替换、删除、CAS 缺失或损坏、链接、材料缺失、重启与历史读取。核对每个判定、时点和范围，其他项不受影响。
- **AC4 权限与恢复。** default 正常和受限、strict 有效授权/待批/拒绝、过期授权、非零退出、超时/截断、UNKNOWN、取消和重开。检查实际 Operation 数、唯一结果和反馈、未知期间零重派、查询无效果、两模式 World 隔离。
- **AC5–6 接口与回归。** `npm run check`，`npx tsx --test --test-concurrency=1 "test_case/offline/issue129/**/*.test.ts"`，同入口定向运行 `issue8/api`、`issue93/failures`、`issue94/{artifacts,delivery-api}`、`runtime/{task-reuse,shell,instructions}`、`issue146/{task-mode,recovery-handoff,world-isolation}`、`issue124/task-semantics`、`issue144/sources`、`issue145/wp2-review` 对应的 `.test.ts`。按实际影响增补。覆盖 #127 消费来源/范围/缺口的合同样例。同步生成和本地化后运行 `npm run docs:check`。程序断言与真实 Main/Task 语义分别报告，记录计划、执行、通过、失败和 `NOT_TESTED`。本轮不推断整体记忆质量或 benchmark 收益。

实测前冻结提交、Pi、配置与脚本摘要、合成要求、预期、模型/端点、请求标识、授权及重试边界。只用独立测试凭据（私有目录 0700、文件 0600），禁止敏捷数据、凭据、服务、别名和根目录启停。保留首错、实际服务身份、时长、调用与可得用量，未知单列。失败先核实效果，按原恢复路径接续；修复后新冻结复测，不覆盖旧证据。停机核验归属，仅归档本轮独立数据，按工作流检查挂载、私有 tar.gz 清单、散列及恢复方法；未知、混合或活动数据保留。恢复用新隔离目录及匹配版本重开，旧程序回退只用兼容数据或变更前副本，不覆写新日志。

后续在 `docs/fix/evidence/issue129-task-evidence/` 留下脱敏构建、测试、复核及交接记录并双向链接。调度整体验收后由独立 reviewer 复核准确 HEAD，记录各轮意见与处置、所需 CI、Master 终审、合并及合并后 CI，分别登记关闭与部署状态。向 #127 交付读取合同，向 #125/#126 移交候选与未测边界。

## 5. 当前候选与验收

计划 `0549df5` 的 [Claude Code 复核](evidence/issue129-task-evidence/plan-review.md)为 `PASS_READY_FOR_MASTER`，六项意见作为实施条件。Master 已授权按工作流完成本轮。本轮实际实现、编译、首错及定向复测见 [A 合同](evidence/issue129-task-evidence/a-contracts.md)、[B 核验](evidence/issue129-task-evidence/b-verification.md)、[C 验收工具](evidence/issue129-task-evidence/c-harness.md) 与 [D 读取](evidence/issue129-task-evidence/d-queries.md)。

真实运行绑定各自冻结。e1（`ed87c1f`）和 e2（`40f0a5f`）均失败并保留。e3（`7ccbcc7`）通过一次真实部分交付和两轮汇报，交付版仍可核验，工作区改写后当前结论降级。中间受理确认与 M2 有两处表述错误。最终候选定向 215/215，旧候选 213/213、提示修订 39/39、C 修订 8/8 各自登记，详见[候选验收矩阵](evidence/issue129-task-evidence/acceptance.md)及[本地 PR 送审材料](evidence/issue129-task-evidence/local-pr.md)。

双语文档随候选交付，API 手册提供 #127 读取样例。[独立 R1](evidence/issue129-task-evidence/implementation-review.md)审阅 `894fabb`，结论为 `PASS_PENDING_CI`。采纳分页意见，`00bdb9b` 修订后 D8b 从 0/1 到 1/1，定向 29/29。保留历史交付判定及客观检查范围的两项解释。[私有归档回执](evidence/issue129-task-evidence/archive.md)已核查两包的 NAS 读回与恢复。

R2 按独立回执所列的准确 HEAD、范围与结论判定，托管 CI 以关联 PR 的同版本运行记录为准。Master 终审、合并、合并后 CI、关闭与部署另记。完整 benchmark 按本轮范围未运行。

[PR #186 首次 CI 失败与定向修复](evidence/issue129-task-evidence/ci.md)记录共享离线 fixture 窗口调整、显式压力覆盖与 182/182 定向复测，并向 #125/#126 交接真实 Main 请求字节增量、后台维护余量及脚本 fixture 测量口径。[R3/R4 独立回执](evidence/issue129-task-evidence/implementation-review.md#r4--pass_pending_ci)记录对应版本、范围及完整托管 CI 和 Master 终审条件。
