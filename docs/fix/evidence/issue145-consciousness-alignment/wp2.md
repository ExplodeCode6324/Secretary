# #145 WP2 · 双源审阅与前向核验 / Dual-source review and forward checks

2026-12-12 · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main`.
[批准计划 / Plan](../../fix_20261212_issue145_consciousness_alignment.md) · [English](../../fix_20261212_issue145_consciousness_alignment.en.md) · [R3](plan-review.md) · [WP1](wp1.md) · [WP0](wp0-freeze.md)

**局部 fixture 通过 / Focused fixtures passed.** 起点 `1368eab`，WP5 先提交 `d5cf637`。WP2 程序与测试提交 **`f8e7662a21a306e475d4d1727f14d4e75a92c711`**。调度转达 Master 已批准实施。Codex collaboration 执行 session，调度指定 GPT-6-Astra high，未获取独立 served-ID。WP3 与 WP5 在同树并行，测试与类型检查使用当时工作树。仅提交本包文件。无敏捷设施、PG、线上模型、历史请求重放、推送或部署。

Scope is the WP1 review callback, private witnesses and source helpers. The harness used fresh app stores, the real scheduling/transport code, a controlled clock and scripted replies, and an authority double. No product mutation, ordinary summary loss, online judgment quality, independent implementation review, CI or deployment is inferred from these fixtures.

## 交接 / Handoff

- [alignment-review.ts](../../../../src/pi_secretary/src/alignment-review.ts) 导出 `reviewAlignmentSegment(ctx, authority)`。WP4 把 Host 的 runner 绑定到 `ctx => reviewAlignmentSegment(ctx, alignmentAuthority)`。冻结 sweep 与待审单位放在 selection 所指的私有 CAS。发布帧内才修改游标、当前 sweep 和 finding。按 claim → current-work → history → forward-check 固定轮转，跳空、跳未到重试时间，前向单独按 finding 循环。新触发复用未完冻结范围，三条发现路径结束后重新冻结，历史始终从头开始。COMPLETE 只表示本轮发现路径已逐项有处置。若仍有 pending、空洞或尚未完成的前向检查，需分别查看。
- [alignment-sources.ts](../../../../src/pi_secretary/src/alignment-sources.ts) 使用 #144 冻结游标与分页，范围涵盖当前会话原件、活跃 Scope/Task、有效 World 和证据。执行流的 session ID 可以为空，需经 TaskPlan 指向的 TaskProposal 认证会话。独立承诺账本兼容旧数据。事项复用 [maintenance-supplements.ts](../../../../src/pi_secretary/src/maintenance-supplements.ts) 公开的既有 itemLineage 函数。手工 World 编辑的 typed owner batch 只在宿主检查中补读。主会话 projections 和已撤回来源按无效力记录分类，不作为新依据。缺失、损坏、未知来源及无法核对的 World 快照留下显式缺口。附件内容本身没有视觉检查，模型只见原输入文字与未检查标记。
- [alignment-judgment.ts](../../../../src/pi_secretary/src/alignment-judgment.ts) 使用无工具的 alignment 请求。按实际输入容量与输出预留分段，按完整 Unicode 码点连续拼接 #144 的 4,000 字符片，续读时附最多 192 码点前文。每个可读片段须有逐项判断和原因。请求里的短键只映射本段已读的 ref.id，额外上下文限宿主提供的集合，放入 current-work，历史顺序保持不变。非法 JSON、判断缺项及越界请求触发 STALE 替代，重复相同错误按 WP1 保护阻塞。WP3 通过 [memory-sources.ts](../../../../src/pi_secretary/src/memory-sources.ts) 新增的宿主 readSourceRange 逐片重验跨 4,000 字符的选读正文。普通工具上限及 v5 权威规则不变。World proposal 字段由 WP3 对齐 #146 WorldEdit。
- [alignment-forward.ts](../../../../src/pi_secretary/src/alignment-forward.ts) 对每条 pending 单独记录原提案、依赖摘要、连续范围、逐片 job 和判断。核验包含原声明自身、全部后继历史、冻结和当前活跃工作、World 及相关原件。保留冻结后的新尾部，缺口期间不采用。完整时在同步 publish 中重建范围、重验最新 journal、有效性、每条读取的哈希、连续偏移和判断所属 job，交 WP3 的 prepare 再核验目标和权威。过期依赖有 STALE 血缘，替代 job 使原 pending 转 UNRESOLVED 并清除失效 proof，交后续发现重新解释。无效承诺、拒绝及重叠引文的具体处置由 WP3 验收。
- WP5 可读 `cursor_ref.remaining` 三条路径各自剩余单位，`holes_ref` 是本轮空洞观察列表，`coverage_ref.remaining/hole_count` 是单条前向检查的待核范围。reviewed_count 计完整分类的路径单位，跨路径或多条 finding 可重复；判断片段不等于整份原文覆盖。缺口恢复不删除旧观察。普通摘要水位、退出证明和检索就绪度均独立。

The provider-facing format is one JSON object with an assessment for each visible source key, proposals and optional offered context IDs. Forward checks request only per-slice effects. The host persists contiguous code-point intervals linked to actual reads and judgments. Discovery rewinds all three lanes independently of ordinary summaries. The fourth lane and its queue carry over. A late reversal extends the range before authority can act. Only WP3 can prepare a real mutation, and only WP4 binds that implementation to the host.

## 程序证据和首错 / Verification and first failures

Node 22.22.0。完整测试名称、断言及夹具见 [wp2-review.test.ts](../../../../test_case/offline/issue145/wp2-review.test.ts)。命令从非部署工作树根执行。开发过程另以同入口的 `--test-name-pattern` 选择失败或新增用例。

```sh
npm run check
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/wp2-review.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue144/{sources,maintenance,authority-natural,stale-publication}.test.ts
npx prettier --check src/pi_secretary/src/{alignment-forward,alignment-judgment,alignment-review,alignment-sources,memory-sources,maintenance-supplements}.ts test_case/offline/issue145/wp2-review.test.ts
git diff --cached --check
npm run docs:check
```

1. 首次类型检查遇到并行中尚未生成的 WP5 v4 diagnostics 类型以及迁移中的 TUI 及旧类型断言。未改其他包，后续检查通过。文件格式和提交前空白检查通过。
2. 首批 3/5。两个测试试图 HANDLED → WITHDRAWN，被状态机拒绝。改为 ACCEPTED 后仍因缺少附件及同帧撤回事件报 WITHDRAWAL_NOT_ATOMIC。改用真实附件导入、绑定、withdrawal metadata 与 input.withdrawn 原子记录后定向 2/2。
3. 新增六项首轮 5/6。Unicode 夹具的 19,500 输入上限在 fixture 字节估算下不足以容纳两个 4,000 码点片，与测试前提冲突。改为 38,400 并延长合成原文，保留单请求跨片、跨请求和重启续读三项断言，定向 1/1。没有修改 WP0 或产品容量配置。
4. 扩展 13/14。实际 scheduler 的 execution.finished 会话字段为空，历史原先只认主会话字段，漏掉关联 Task 原件。增加 TaskProposal 会话认证，定向 1/1。最终 **14/14**，无跳过。#144 四文件 **42/42**，无跳过，验证共享 helper 的原行为。未将中途及定向复跑结果累加。
5. R-B1 诊断注入普通摘要失落，验证零输入第二轮重新发现。R-B2、R2-B1、R2-N4、R3-N1/N3 覆盖跨页终态及值变更、发布前新尾部、缺失和损坏后的单独恢复、歧义、阻塞队列、重启、无效判断及相关/无关依赖变化。此处对七类动作测同一前向门。实际生命周期合法性、修复效果、撤回与版本守卫、World 准入仍由 WP3/4 的真实写入口验收。
6. R3-N6 → #125：45 条合成短原件，七条 finding 的完整原件区间分别 45 至 39 条（含各自主张），断言 **21 次前向 fixture 请求、294 条逐项判断、45 个不同来源**。每次最多一个 finding，未跨 finding 共用模型判断。最坏情况下总判断行数随各后继区间长度之和增长。冻结枚举需构造来源清单，最终发布同步复核全范围；大规模成本、线上 token、输入等待与实际耗时待 WP6/#125 分别量测。

Final offline results were 14/14 plus 42/42 existing regressions. First failures included the concurrent diagnostics type transition, invalid withdrawal fixture setup, an undersized synthetic slicing case and a real missing Task-stream association corrected above. WP4 must exercise actual authority integration, including ordinary maintenance and exit isolation. WP6 must measure actual wire and provider behavior, before/after effects and downstream Main use against its own freeze. Full benchmark remains outside this scope.

`npm run docs:check` 通过，678 Markdown files、4,746 local links、140 sources、142 localized pages、875 translation units current。
