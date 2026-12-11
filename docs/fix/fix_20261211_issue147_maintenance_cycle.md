# Issue #147：完整维护周期、原文退出与恢复可靠性

**状态 `CLOSED`（2026-12-12 验收后关闭）**。Master 已批准终审提交 `6ba5e9073c9aaf24db8d556a41cfb86b0ff53730`，独立 reviewer 将 [PR #180](https://github.com/ExplodeCode6324/Secretary/pull/180) 合入 main，合并提交 `c565dd73a98c4ff00c075cbc017bce0a25278ba4`；合并前准确 HEAD 的 Linux、macOS 与 verify 全部通过。合并后 main CI（48852635532）的 Linux、macOS 与 verify 也全部通过，见[收尾记录](evidence/issue147-maintenance-cycle/closeout.md)。[首错与复测](evidence/issue147-maintenance-cycle/implementation.md#first-exact-head-ci-failure)、[实施复核](evidence/issue147-maintenance-cycle/implementation-review.md)与[完整英文计划](fix_20261211_issue147_maintenance_cycle.en.md)保留。真实模型证据仍绑定 `c8571a3`（42/96 次）；完整 benchmark 为 `NOT_RUN_BY_MASTER_SCOPE`，原生/手动 UI 为 `NOT_TESTED`。未部署或同步 agile。 九项逐条核对及未测边界见[独立结项审计](evidence/issue124-147-closeout/acceptance.md)；CI 可靠性后续归 #182。

## 基线与职责

对应 [#147](https://github.com/ExplodeCode6324/Secretary/issues/147)、总跟踪 #119；分支 `codex/issue147-maintenance-cycle`，目标 main，基线 `6b26b4c9a97e101fd5085357649ac771eba8a128`（PR #179 已合并）。2026-12-11 核对 #146/#123 已关闭，#124 实现已合并而 issue 仍开放；实施前重查依赖最新决定，不代其负责人关闭 issue。

按当前 AGENTS.md、development/review 工作流执行。Master 本轮指定 Codex 调度并亲自完成复杂实现；Hermes 使用 `opencode-go / deepseek-v4.1-flash`；WorkBuddy CLI 使用 `codebuddy --model minimax-m4 --effort max --context-window 1m` 承担边缘工作。本机 Claude Code 独立复核，不参与调度和编码。

已将 6 个旧分支保存至验证通过的 Git bundle，再 detach 对应工作树并删除分支引用；保留工作树数据。主检出 328 个跟踪文件及未跟踪的历史文档改动保存到具名 stash，快进 main 后建立本轮分支。私有恢复清单在 `.local/branch-cleanup/`；未删除远端分支、未改部署实例。第一次快进遇到暂态 index.lock，检查时已自行消失，重试成功，未手动删锁。

## 当前事实与待核实根因

- `memory-summary.ts` 已保存分段进度和冻结提取来源，在检查 Settings/覆盖依赖后提交摘要及当前权威记忆投影；摘要 COMMITTED 即推进 `covered_event_sequence`，早于提取合并。
- `memory-extraction.ts` 区分成功结果和合并，复用进度并按 #124 当前权威状态处理；谱系不明的候选会保留，因此 `merged` 不代表每项语义已明确处置。
- `input-projection.ts:coveredInputs` 有来源身份及冻结 owner 校验，但以摘要 COMMITTED／Settings APPLIED 作为处理覆盖依据；`context-projection.ts:buildCompaction` 主要检查摘要水位。两条退出路径都需要完整周期证明，不能只改一个水位。
- `settings-memory.ts` 的 extraction_complete 可在入队及候选处理后置位，不代表所有提取作业已合并；Settings 生效必须保持独立。
- `diagnostics.ts` 当前明确报告 `complete_cycle_status: unsupported`；复用 #123 增量只读诊断及请求来源证据。
- 当前 [issue #147](https://github.com/ExplodeCode6324/Secretary/issues/147) 的触发证据合同及其引用的 [collector 0876864c](https://github.com/ExplodeCode6324/secretary-benchmark/blob/0876864c94a050e3364c2a039a5d9deb065b1a6c/test_case/online/benchmark/measurement/v2/secretary-worker.ts) 将历史 263/368 定义为摘要／提取混合作业观察值。Hermes 先核查封存入口及证据缺口；工作包 A 再据具体轨迹选定修复。不将上述代码观察写成已证实的历史故障归因，不为跑分缩短退避。

## 冻结设计

1. **固定来源周期。** 在既有 Store/CAS/journal 内增加窄用途 `MaintenanceCycle` 记录，不造通用工作流。ID 由 session、owner 类型/ID、冻结来源边界摘要确定；owner 为 WORKING_MEMORY CompactionJob 或 SettingsApplication。CONTEXT_COMPACTION 不计普通周期。保存精确事件 ID/身份哈希、来源 refs、起止 sequence、摘要策略、基础权威及真实依赖 revision、所需 extraction source keys 与 job IDs。来源已被其他 job 提取时关联复用，不重复计算、不以异种 job 个数计轮。无来源阶段需明确验证为 NOT_REQUIRED；纯图片保留摘要/附件证据及无文本提取处置。
2. **分阶段保存、最终一致发布。** 周期 PENDING/COMPLETE/SUPERSEDED/TERMINAL_FAILED；阶段区分摘要待算/已保存/已提交、提取待算/运行/重试/成功、merge 待处理/已合并。观察超时仅报告未完成，不改成失败终态。通过原 journal/call 保留首错、尝试与重试。最终合法摘要候选先持久化，再入队和提交，局部失败不得重跑已成功模型计算。摘要覆盖发布前注册周期和冻结前提。摘要可部分可见，但不能授予新退出资格。较早成功的 merge 仍按 #124 及时独立发布，不等待其他 job；CAS revision 变化时按当前权威重算最终 merge，不重复成功模型计算。最后必要 merge 就绪时，权威对象变化、提取 merged、周期 COMPLETE 和不可变处理覆盖证明在同一 Store.commit 发布。已完成提取须按精确来源校验后复用；finalizer 按周期 ID/revision 幂等且不调用模型。
3. **未决语义不冒充完成。** 明确区分有依据的不合法承诺拒绝与需 Main 复核的谱系不明候选。后者是持久待办，必要语义处置未完成前阻止周期 COMPLETE，直到当前权威状态给出处置或有来源依据的明确拒绝；不因此冻结整个 Main。包 A 固定此分类。不能直接把 merged=true 当完整处理。沿 #124 的稳定身份、完成/取消终态、真实活动、约束及来源准入处理；旧候选不得复活终态，重启事项需要新有效依据，维护不刷新真实活动时间。
4. **Settings 和宿主权限独立。** Settings APPLIED、新 Master 限制保持及时生效；原文重建行为按 R1 明确改变，独立设置生效/恢复保持；提取失败不能回滚。Settings 周期待全部必要阶段结束才提供退出证明；构造请求使用的 pending Settings 来源也不得提前授予资格。覆盖 fullMemoryRefresh、settingsSource、prepareSettingsInputs、自动维护及 loop 内压力路径，特别是 Settings 水位推进后普通摘要不再选择的来源，必须保留关联待办且只入队一次。World 待审沿 #146 独立路径；Task default/strict 均不授予 World 能力，UNKNOWN 外部效果先对账，取消保持取消。
5. **恢复与活性。** 重启保留周期/owner/来源/分段身份及成功结果；验证最终模型响应保存后但阶段未更新、摘要提交后、提取成功但 merge 前、journal durable commit 前后 ACK 不明的崩溃。先对账再重写，不能因返回失败把已完成周期标成 FAILED。局部 merge 失败有持久可恢复状态及下一动作，终止失败有具体原因。STALE 保留证据，按真实依赖重新计算受影响部分，或指向覆盖相同未处理来源的明确替代周期；仅在语义依赖仍有效时复用计算。即使摘要已追平、无模型阶段到期，调度仍服务待 finalization。保持原退避及有界单次调度，不忙等；重试计数及终态通知明确。
6. **退出资格按来源验证。** 摘要水位仍服务摘要调度；另有周期/来源处理证明，仅在无缺口时推进连续处理边界，后续周期成功不得掩盖旧缺口。coveredInputs 和新投影收据按来源使用对应完成证明；通用 buildCompaction 将未合格来源及完整协议组保留为必需锚点。连续处理水位仅为诊断，不是全局裁剪门；旧缺口保留时后续合格来源可以退出，不伪造填洞或整轮完成。裁剪时重新检查身份/撤回、Input HANDLED、必要 merge/处置、当前检索就绪及索引水位、活跃输入/尾部/turn context 和完整工具组。完成、合格、实际退出是三件事，journal/event 不同类水位不能互相比较。保留原始 CAS/journal 回读；不得强制 reset、删来源、丢有效约束或人为缩小模型容量制造成功。
7. **兼容且不伪造历史完成。** 从 canonical `src/contracts/contracts.schema.json` 生成类型，窄增记录/状态/index 接线。新版本可读旧 journal/snapshot。旧摘要/Settings 仅在验证冻结身份、所需提取/合并/处置后懒建立周期；缺证明标 legacy-unverified/pending，并提供使用保留来源的有界修复路径。历史已发生裁剪/投影收据不重写、不补宣称新资格，后续新退出要求新证明。验证 #123/#124 fixture 升级、重复重启、snapshot/PG replay。此次不迁移部署域；新记录写入后旧 binary 可能无法回退，隔离测试域停止后保留失败证据，并恢复升级前备份到独立位置，不改旧帧或静默降级。
8. **只读诊断与请求稳定性。** 明确扩展 #123 capability/version 与 API/client decode。统一不可变水位下展示有限/分页周期与阶段、owner/job/来源边界、必要及完成 keys、pending/terminal/superseded 原因、首错/首次成功/重试、完整提交证明、处理与索引边界、退出原因及实际请求证据。缺观察用 null 加 availability，不能用零假装未发生；截断显式。使用增量投影，不每次全历史 CAS 扫描；查询不 drain/retry/compact/catchUp 或持久写入。纯重试簿记不改变模型可见前缀。部分记忆实质可见时说明来源及未完成边界并提供当前权威状态；纯状态计数留宿主元数据，实质纠正及时生效。公开诊断不提供原始提示正文。

## 工作包与依赖

| 包 | 负责人、主要文件 | 顺序与验收 |
| --- | --- | --- |
| A 封存轨迹和合同 fixtures | Hermes 新 session；`test_case/offline/issue147/`、脱敏证据 | 批准后先做。校验 manifest/digest，仅取必要封存数据至隔离 scratch；按来源/revision/状态/错误/attempt/next_attempt/merge/后续推进分类，普通维护与 crop 分开，未完成与失败分开。明确未决 merge、Settings 路径及 trace→修复选择。Codex 验收后 B 开始；证据缺失标 NOT_TESTED，无法指导修复的重大缺口交 Master。 |
| B 周期、原子发布、恢复和退出 | Codex 亲自；schema/types、store/state/sync、新 `maintenance-cycle.ts`、memory-summary/extraction/maintenance、settings、context-assembly/projection、input-projection、host recovery | 依赖 A；耦合文件单一 owner；覆盖上述 8 项和崩溃/重复/权威竞争、无缺口处理合同，不扩成平台。 |
| C 诊断/API 边缘接线 | WorkBuddy M4 新 session；diagnostics、API 规范和生成物、独立测试 | B 接口冻结后；不改 B 文件。水位一致、只读、分页、unknown、来源证据及客户端 decode 通过。 |
| D 回归/实验 harness | Hermes 新 session；offline matrix、`test_case/online/test-issue147-live.ts` 及场景 | B 接口冻结后可与 C 并行，文件不交叉；沿 #124 freeze/凭据/独立 PG 及 #123 最终请求证据。Codex 复核断言；本地 correctness/freeze 通过后才真实派发。 |
| E 中英文文档 | WorkBuddy 新 session；不变量12/13、维护/运行/data/API/测试文档、翻译及索引 | C/D 合同稳定后，不同时改 generator/schema。说明部分状态/完整处理/资格/裁剪、升级恢复及 #144/#145 交接，通过 docs 检查。 |
| F 集成和验收 | Codex 集成，本机 Claude Code 独立复核 | 全包完成后核对准确候选、真实证据及受影响产品回归，Linux/PG 与 macOS PR CI，最后交 Master。调度验收不替代独立复核。 |

每包独立 CLI session；缺陷回交对应执行者，复杂修复和集成由 Codex 负责。指定 CLI 不可用时不静默替换 provider/model。

## 验证及真实实验批准范围

程序正确性与真实模型记忆行为分别报告；每次保留首错、版本、环境、命令、结果、重测原因。计划阶段只跑文档、链接和空白检查。

正确性覆盖：

- 正常轮数/时间/反馈、idle/loop 内容量压力、显式 compact 原有 reset 语义、Settings/full refresh、startup；至少两个不同来源边界的完整普通周期，摘要加 extraction 只计一轮。
- 摘要保存后 enqueue 失败、摘要后提取失败、提取成功 merge 前崩溃、merge throw、提交 ACK 不明、各点重启；成功模型调用次数不增加，不重复承诺/收据。到期/未到期/终止重试、STALE 替代保留来源及首错，无静默 pending/忙等。
- Main 完成/取消/新限制与旧候选竞争；无关 runtime 更新；Settings APPLIED 而提取失败，后续限制/输入仍可推进；World 待审；Task 两模式/UNKNOWN/取消；未决语义最终处置。
- 后周期完成但前面有缺口，身份不符/撤回，Input 未 HANDLED，检索未就绪/落后，活跃尾部及工具组，纯图片、Settings/legacy 来源和历史裁剪域。真实配置容量压力下，在后续 provider 最终 payload 验证具体旧 source IDs 退出且 CAS/journal 可回读，约束/承诺/保护尾部仍在；只有 crop job 或数组变短不算通过。
- 诊断重复读及重启不改 Store sequence/eventSequence/digest、不调用模型；水位/unknown/分页正确；簿记前缀不变，实质变化及时生效。
- 旧 fixture 升级/snapshot/replay/PG 一致、来源损坏、完整提交帧验证和隔离域备份恢复。

命令：`npm run check`；新增 `npx tsx --test --test-concurrency=1 'test_case/offline/issue147/*.test.ts'`；按受影响调用方选择 issue19/21/28/93/123/124/146、runtime extraction/settings/context、Store/PG 回归；`npm run docs:check`；`git diff --check`。将 #147 纳入 macOS 定向 CI。准确 HEAD CI 承担既有完整 Linux Core/PG 与 macOS 校验，不把局部测试叫全量通过。实质受影响的原生客户端才做相应 manual/native 验证，缺项标 NOT_TESTED。

本计划申请批准的真实模型范围：官方当前配置的 DeepSeek Flash 主组，冻结请求及实际返回身份，不将 Hermes 编码模型当产品服务身份。四类场景：（1）两轮不同来源维护及自然容量退出；（2）保持承诺/约束并在维护期间完成/取消；（3）Settings 独立生效及失败阶段恢复；（4）成功结果持久化/重启/后续来源使用。每场景最多 24 次、整批 96 次 provider 调用，包含所有角色、重试和探针。派发前持久预留；不使用环境隐含凭据；独立目录、独立 PG、忽略目录内 0700/0600 测试凭据。保存最终 payload 的 source IDs、阶段/merge/commit 证明及语义内容。按真实角色容量产生自然来源量，不造 1K 窗口、不 reset。派发前冻结有限输入量及兼容真实退避的观察窗口；超时记观察未完成。模拟 stream/fault 与真实语义证据分开。断言失败、网络结果不明或预算耗尽停止相关派发，保留证据，不明预留按已占用；对账后可在剩余批准预算内接续，超预算交 Master。不增加独立 benchmark 评分、其他系统/供应商或正式 #8 跑批。批准此计划即批准该有界实验；计划阶段不真实调用产品模型。

## 交付和停止点

A–F 对每项 issue 验收给出代码/fixture/online 对照；缺证据不能用 fixture 通过替代。向 #144/#145 交付统一完成/合并/退出入口及恢复证据，不提前做增强召回或周期对齐。不做 #130 平台/并发/模型研究或 #125 长跑。本阶段不合并、不部署、不重启 agile、不跨分支同步、不关闭 issue、不公开原始数据。计划复核 PASS 后给 Master 看并等待明确实施授权；reviewer 不可用须报告，不能自选替代。

## R1 独立复核处置（执行合同）

Claude R1：CHANGES_REQUIRED。采纳 B1–B3、C1–C5；以下具体决定覆盖前文较宽泛描述，均仍待 Master 批准，没有实施。

- **B1 Settings 重建：** 选择保留未合格原文，不给 Settings 退出开豁免。立即发布配置、system 前缀及限制，原文退场独立。APPLIED context 不能只剩 rebuiltMessages；改为更新后的宿主 system/memory/Settings notice，加上尚无退出证明的既有有序 user/assistant/tool 历史，保全工具组和活跃尾部，仅按既有验证规则移除旧宿主 header/turn carrier，身份去重，不把旧设置当新授权输入。APPLIED 原子帧保留 raw refs 和周期待办，不能因摘要完成清空。fullMemoryRefresh 同策略；不能因 retained refs >1 无尽生成空 Settings，应先接续既有周期。合法新容量不足以容纳必需内容时 Settings 仍 APPLIED，Main 明确 CAPACITY_BLOCKED，并继续通过既有 Settings 控制入口接收/应用新限制；不承诺物理容量不足时无限推进。取得证明后由普通按来源裁剪退出。场景1禁止使用 Settings/full refresh 替换充当自然退出。加入文本、assistant/tool、图片来源在 APPLIED 前后提取失败/恢复的真实 payload 测试及多 refs 不无限 refresh。此保留行为变更明确包含在待 Master 批准范围。
- **B2 收据版本：** 读取已有 v1 CoverageSnapshot 时冻结旧 owner 语义；新增 v2 收据/快照，包含不可变周期证明和明确历史退出继承链/集合。既有退出依据验证后的 v1/v2 祖先，新退出只能依 v2 证明；之后每次从原始历史投影都应用历史退出与新合格退出并集。继承绑定 session/来源，不能授予不同输入资格。canonical schema 验证版本/链接，未知版本在写前拒绝。缓存已认证集合/快照，避免每读追溯全链。测试 v1→v2→v2、重启和后续请求无输入复活；无其他实质变化时前缀逐字节不变。旧 binary 遇新周期/v2 域须写前明确拒绝；保留准确旧基线 reader/shapeDefinition fixture 验证，回退仅恢复升级前备份。
- **B3 缺口：** Input 和通用 crop 均按来源处理，不以连续水位封锁全历史。未合格消息及整工具组保持驻留，其他合格来源可退出。撤回需来源权威支持的 WITHDRAWN/NOT_REQUIRED 处置，走既有撤回规则，不伪造提取成功；终止失败仅钉住自己的来源组，保留显式 retryExtractions generation 恢复及有界自动策略。谱系不明候选驻留并通过 Main 可见的持久候选引用/原因暴露，既有 #124 处置入口足够时复用；缺合法现有裁定则明确保持 pending、仅隔离其来源，不静默成功、不冻结其他历史，不增加不受限裁定工具。压力测试覆盖终止/未决/撤回缺口之后两个完成边界：后来合格来源退出、未撤回缺口和保护组保留；若必需驻留内容本身超容量，正确结果是明确 CAPACITY_BLOCKED。
- **C1：** 较早 merge 立即发布，仅最后 merge 与相应周期完成/证明同帧；共享 job 可同帧完成多个周期；已 merged 依赖仅验证当前来源/处置、不重复合并。权威变化已提交时允许 finalizer-only 提交。
- **C2：** 混合作业口径来自当前 issue 合同和固定 collector 引用，包 A 仍验证组成及逐作业状态；不能推导 pi 等价成功率。
- **C3/C4：** 6 个本地分支引用已在备份/detach 后删除。不得新增 runtime/dev dependency；依赖集合/lockfile 不变，仅允许必要测试脚本和 CI 登记。
- **C5 真实实验：** Main/summary/extraction 有效 context window 明确为 65,536 tokens，且不得超过实际 catalog；Main/summary 输出上限 8,192，extraction 4,096，同时受原角色及 catalog 限制。这是 #123 式受控配置，不宣称 native catalog 饱和，分别报告两种容量。用产品 estimator 对固定混合语言有限来源离线计算分段/分组，派发前冻结 hash/大小/限制。S1 预算估计 6 Main+4 summary+4 extraction+2 退出后 Main=16，留8；S2 6+4+4=14，留10；S3 4 Main+4 summary+4 extraction+2恢复 Main=14，留10；S4 4 Main+4 summary+4 extraction+2重启后 Main=14，留10。工具续轮、探针、重试和额外 groups 全计入24/96；派发前必须按真实 packing 验证两边界可完成，不能满足则在原65,536窗口内修题或申请扩额，不静默缩窗口。每场景冻结最长45分钟观察窗口，可观察所选首/次退避，不等待2小时退避，届时记观察未完成；后续退避由离线 fault tests 覆盖。确定性崩溃边界/无重复调用证明与真实模型语义断言分别报告。

B 包继续保留 R1 指出的实现风险：retry 使用 job 冻结来源而非当前 delta；STALE 已入队 keys 关联替代周期；Settings hash:occurrence 不能伪造 journal ID；APPLIED merge 失败必须持久可接续；仅待 finalizer 的周期不依赖新模型请求也能调度。

## R2 处置：明确修复和候选裁定入口

R2 确认 R1 B1/B2/B3、C1–C5 已解决，剩余阻塞是确定性提取失败及未决候选缺少实际可达处置。采纳此问题及有界累积测试。**不采纳**“终止失败或仅保存候选即可在未完整处理时授予退出”的建议：#147 要求必要阶段校验、提取/合并完成后才发布相应覆盖/退出依据，CAS 可读不能替代完整处理。以下替代先前“无合法入口则一直待定”的退路。

1. **持久候选及实际入口。** 将未决摘要/约束/quote 作为周期内有界、来源绑定候选引用，复用 candidate CAS，不建另一权威账本。proposal_id 由周期、来源身份和候选 hash 确定。扩展 memory_state listing 返回周期/proposal ID、相关来源 refs、原因及允许动作。新增窄用途 Main-only `memory_candidate_resolve` tool/Operation：proposal_id、expected proposal/cycle/target revisions、decision（link_current/reject_candidate/defer）、必要 target ID、认证 evidence event IDs。link_current 复用 #124 当前权威且不得重开终态；reject_candidate 需要当前 Master 明确澄清/撤回或确定性来源/权威校验证明重复、陈旧、无效来源、被更新终态否定；模型自称无依据不足以拒绝。defer 不改变完成/资格。不能为容量丢仍有效且无人表示的义务。原子保存处置/依据/权威/候选状态，全部必要候选处置后才 finalization。幂等 Operation 与版本检查拒绝重复冲突/陈旧决定，Task/第三方/host notice 不作授权。B 负责 main-tools 及记忆/权威辅助、声明/提示/schema/测试与双语文档。Main 正常入口可查可处理；若 CAPACITY_BLOCKED 无法运行 Main，则通过既有 local-owner Bearer Core 控制 API 提供同一窄处置命令，要求 Master 明确动作、相同来源/当前权威验证及 Operation，不提供免鉴权/任意写入。属于有限周期处置，不扩成 #145 对齐。
2. **source-capacity/segment-limit 修复。** 相同 packing 下判不可自动重试，不能单增 generation 反复失败；保留首错并暴露 repair-required。在同一 owner 维护控制入口提供显式 replan。从原冻结 CAS 重建并验证所有身份，同周期/source keys 下产生版本化 packing manifest。将总分段限制转为既有分段上限内的可恢复批次，每次调度只处理有限组。单条超长文本按稳定 offset 范围/校验 overlap 分块；保存原文偏移与 quote 来源，完整 quote 连同条件/主体必须匹配原文，跨边界不明者进入候选裁定。成功分段只在来源/依赖/边界仍一致时复用。manifest 证明完整覆盖且必要处置/merge 完成后才发布，不把未处理区间置 NOT_REQUIRED。CAS 损坏是来源完整性阻塞，不是假成功。无全局退避更改/无界循环/新 provider。A 查证历史发生情况，不宣称未观测根因；source-capacity 和 segment-limit 都可由代码构造达到，故其有界 replan 无条件属于实现及验收范围。
3. **historical-unresolved。** 不走模型重试；有界升级修复从不可变证据校验 alias/owner/来源，唯一可核对时关联恢复 manifest/当前权威前提，保留原终态记录并指向替代。无法唯一恢复则明确 source-integrity blocked，提供 owner 可见选择：补充可核验缺失证据，或 Master 经来源认证明确撤回该来源。撤回走现有合法语义，不冒充模型成功，不自动忽略有效约束。此异常完整性缺口可以要求 Master，但不能无限自动重试。
4. **有界累积测试。** 离线20批来源，交错 packing 终止、谱系不明、完整周期和真实压力；从 Main 及 Main capacity blocked 时的 owner 控制入口实际 replan/裁定；验证重复/陈旧/越权、崩溃/ACK、新限制面对相反历史。每个可修复缺口能通过明确授权入口清除，处理后才有证明；后续合格内容退出，处置后驻留量限于必要尾部/协议组和明确 defer 来源。主动保留/不可恢复损坏可因具体原因阻塞，不能宣称任意有效未决数据都能塞进有限窗口。不扩到 #125/#130 长期负载。真实96次不增加；新增 fault matrix 离线，场景3另检查保留相反历史时仍遵守新限制。
5. **实际保留字段。** APPLIED 的 Context.raw_context 保存有序原文，MaintenanceCycle refs/manifest 保存恢复身份；不建会被 finish() 覆盖的第二列表。pending_raw_refs 保持 latest-context 角色，修改 >1 dispatch 先接续已有周期，不无限空 Settings。
6. **Settings 容量检查。** retained-source 情况下，将 prepareSettingsContext 当前抛错的 request-fit 检查从 APPLIED 前失败门移出；合法新设置/限制与保留 Context 可一起提交，即使暂时超容量也仅将 Main 标成 CAPACITY_BLOCKED 并给具体来源原因，不发送超预算请求。owner Settings/repair 控制不依赖 Main 派发。其他凭据/provider/schema 等验证仍照常失败，不能吞错。
7. **摘要门。** 通用 crop 保留摘要已覆盖完整已完成历史及 memory_source_ref 的原全局前提；新增“完整处理”资格按来源。摘要失败由现有显式 compact retry 或 Master 对保留来源显式 Settings 重建修复，合法成功结果可复用；测试替代关联旧周期/义务不丢弃。诊断区分摘要未覆盖、提取/候选缺口。

均仍是待批准计划。owner control 的具体 operation/route 名称在 B 向 C/D 冻结接口前确定；上述授权、幂等和 Main 阻塞时仍可达是硬要求。

## R3 处置：Main 阻塞时可采纳有效候选

R3 接受 R2 修复替代方案及其他澄清，仅剩 owner 入口无法采纳真实新增/变化义务。为认证 owner-only 候选处置 Operation 增加 `adopt_into_authority`（创建有来源目标，或向现有目标应用有来源约束更新），要求 Master 明确选择、稳定 proposal ID、expected revisions、精确来源 refs 及幂等 key。持久化宿主验证的 Master 控制决定 journal event，绑定 Operation/proposal；以该事件作新 Master 证据，而非信任客户端自报 actor/source ID。来源准入只认这个窄类型认证事件，拒绝 Task、第三方、跨候选重放及伪造外形；权威更新和最终 link 引用该事件。无需模型调用，Main CAPACITY_BLOCKED 时仍可达。

复用 #124 admit() 限额、当前 revision、终态和约束保护，不无条件创建/重开/删约束。owner 组合操作可原子记录认证决定、准入目标创建/更新、候选处置，并仅在真实前提满足后 finalization。MEMORY_* 准入失败返回具体错误，保留候选/来源；Master 通过合法控制入口明确处置其他现存义务释放对应容量，再按当前版本重试。禁止静默淘汰活跃义务、绕限额、为解阻塞伪造拒绝。幂等保证 ACK 不明/重复点击只生效一次，失败准入不伪造成功决定或完成。新证据与权威变化使用既有原子 journal staging/验证；如不能同帧验证，使用持久 prepare-and-reconcile Operation，完整完成等待权威对账，prepare 标记不算完成。

20批 fixture 增加 Main 阻塞时三类有效候选 owner 采纳：与终态重叠而需新依据的事项、先合法释放容量再采纳的 admission-limited 新事项、既有事项的约束漂移。验证新且绑定的 Master 证据、#124 guard 不变、不复活终态、释放容量前拒绝/之后成功、重启/ACK 恰好一次、真正周期完成/退出及请求可容纳时 Main 恢复。负例包括错目标/来源、旧版本、Task/未认证控制、伪造事件、同 key 不同意图。两种确定性 replan 均无条件验收。真实调用预算不扩，仍待 Master 批准才实施。

## R4 处置：真实权威限额及约束操作

R4 修正两项前提（包括其早先建议）：终态对象仍占准入容量，且不存在约束 Delta 操作。均采纳。本节覆盖前文“处置旧义务释放容量”和“复用已有约束更新”的笼统说法。

- 选择 R4 选项 b：保持 #124 聚合 count/byte 规则。MEMORY_CAPACITY、MEMORY_AUTHORITY_CAPACITY、MEMORY_COMMITMENT_CAPACITY 是明确硬限，完成/取消不释放容量。失败保留候选/来源，暴露 authority-capacity blocker。Master 可 defer、仅确实意图如此时明确撤回该来源，或另行授权权威容量/归档变更；不能为过测试建议撤回仍需要的义务。本项不淘汰/归档终态、不改限额。未到权威限额时，Main 仅 request capacity 阻塞仍能采纳；真实权威到限的 fixture 断言阻塞、权威不变和幂等，不断言虚构释放后的成功。20批保证只涵盖限额内可修复情况，不保证无限权威增长。
- owner adopt_into_authority 内明确新增窄用途 adopt_constraint。调用 memory-state.ts 专门 guarded current-authority merge helper；请求 schema/shape validator 和 typed Operation result 记录 target/proposal、expected revisions、原来源约束值、认证 Master 决定事件及结果 revision。不假称 memory_update Delta 已支持，不套不兼容 MemoryDeltaReceipt。校验原冻结 quote/value、cycle/target revision、session/scope、无更新矛盾权威、目标 OPEN、不重开终态、去重及原 max(16, old.constraints.length) cap。投影/活动按明确新 Master 决定更新，不当维护簿记。
- 超 cap 返回 MEMORY_CONSTRAINT_CAPACITY。Master 可 defer，或同一 scoped Operation 家族显式 retract_constraint：指定确切旧约束/目标、新认证决定及 expected revisions；保存原历史及 tombstone/receipt。禁止任意删约束腾位、把自动维护当撤回授权。合法明确撤回后按当前权威/cap 重新校验采纳。Main 调用两动作也需具体真实当前 Master 指令，模型一般意图不能授权撤回；Main 阻塞时仍支持认证 owner 直接动作。
- 保持 sourceFor 的 active-loop/CLAIMED-Input 要求。无 loop owner validator 仅将宿主验证控制事件作授权；候选 quote/value 独立匹配原不可变 refs/身份/边界。合法 owner 动作搭配假 quote、错误来源/目标/scope 仍拒绝，不扩大 sourceFor 接收任意事件、不用授权文本替代原正文来源。
- 拆分 fixture：(a) 未到限、有新依据且与旧终态重叠的新目标采纳，不重开旧目标；(b) 聚合权威到限明确持续阻塞；(c) cap 内遗漏约束通过新 guard 采纳；(d) 超 cap 先阻塞，只有 Master 明确撤回特定旧约束才可腾槽并重新验证。加入无同意、假来源、旧 revision、终态、scope 不符、重复/不同意图 key、崩溃/ACK、投影/schema 测试。替代先前所有准入/约束缺口均能按原 guard 清除的承诺。

不新增 provider/dependency/部署/归档平台/真实调用额度；仍待 Master 批准。

## R5 处置：约束原子替换与变更前上限

R5 确认聚合限额、来源/授权修正，采纳其剩余 cap 问题及“既有 merge 已支持验证过的 additions/retractions”的纠正。R4 超 cap 的两步保证改成**Master 明确授权的一次原子替换**：同一 Operation 指定确切旧约束及有来源新约束，校验当前 target/cycle expected revisions 和新认证授权，再经 guarded helper 复用 mergeMemoryCandidate 的 additions/retractions evidence 路径，保持 summary.ts 原 source-quoted 校验与当前权威规则，不另造一套约束引擎。cap 为 max(16, 操作前 constraints.length)，基于同一冻结当前 revision，在删/增之前计算；最终集合（包括所有保留旧约束）须满足该 cap 及聚合 admission 限制。目标/投影、指定撤回 tombstone、采纳处置及 Operation receipt 原子提交；必要时沿既定 prepare/reconcile，但最终权威提交前不得发布完成。拒绝更新矛盾、终态、错来源/scope、revision 变化及无有效替换证据。

单独 retract_constraint 仍是合法明确 Master 撤回，但原数量超过16时**不保证**给未来采纳腾槽；独立后续采纳按当时 cap 校验，可能仍阻塞，不产生长期容量额度。fixture(d) 改测原数量16及20时原子替换且总数不增；另测从20分两步撤回变19、再增回20被拒绝并正确诊断。覆盖无同意、无关旧约束、假新 quote、旧revision、重复/异意图key和组合提交崩溃/ACK。不能仅为容量推定撤回意图。本节明确替代 R4 两步保证；真实预算及实施批准门不变。
