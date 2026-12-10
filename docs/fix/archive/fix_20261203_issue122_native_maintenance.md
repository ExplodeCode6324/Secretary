# #122 原生维护完成回执修复

[English](fix_20261203_issue122_native_maintenance.en.md) · [本轮记录](evidence/issue122-native-maintenance/record.md)

## 目标与授权

补齐 #122 尚缺的 ProkBot 原生正式对照及同期 Secretary 参照。Master 本轮已要求修复，并指定调度 agent 与编码 agent 分工；按现有轨迹和角色额度完成必要修复与测试。合并、部署及关闭 issue 仍由 Master 分别决定。

Core 基线 `e97d1ae0e1657d218862703a98e8a9bb228d72df`；benchmark 基线 `9d3b0547584d5d67aeac824a25ceb0156d83236f`。两仓新分支均为 `codex/issue122-native-maintenance`，目标 main。通用实现放 secretary-benchmark，计划和结论放 Core。

## 原因与方案

第六次真实烟测首事件已完成原生 Shell 和当前 Bot 的显式记忆写入。提取器看到已有事实后返回空提案。由于没有采集到原生完成回执，运行以 `PROKBOT_V5_MAINTENANCE_UNKNOWN` 结束；第二事件和正式三问未执行。旧结果保留。

固定 Host 源码已有区分：成功空提案报告 `no-work`，失败收尾报告失败；公共遥测投影会丢失 Bot 和来源信息。适配器还会在空提案 HTTP 结束后立即拒绝，没有等待原生完成。此次修复这两个观测问题。

镜像只读核查确认 `runtime/host.mjs` 强制关闭遥测，环境变量覆盖无效。采用现有 `runtime/host-capabilities.mjs` 的 `startLocalMemory` 接缝：它在开启维护前已取得原生 service。在独立运行时加入小型、精确源码校验的 wrapper 覆盖和本地观察器，保持固定原生库字节不变；观察原生 `runAgent`、携带实际 Bot/来源参数的 `finish` 以及 report 回调。观察器记录原生报告及当时已有的 Bot、来源证据 ID、Host 进程身份、顺序、结果和时间，不改变原调用参数、返回或异常、记忆算法、提示词、重试和调度。不主动触发维护，不将停止时没有报告的 `no-work` 返回冒充成功。记录观察器和实际运行时摘要，明确标为带观测的原生条件。

仅在原生 report 实际触发时生成完成回执。空提案和终态失败的 finish 都先于 report；未取得来源参数的旧快照/非终态报告不凭时钟猜测归属。观察器写入失败只导致证据缺失，不得将异常抛入记忆算法。回执置于模型看不到的位置，通过现有 `operator_evidence` 读取并封入原生快照。不启用向厂商上传的遥测，也不改全局路由。新增选择项 `prokbot-go-native-batch-56000-receipt`、条件 `prokbot-go-native-batch-56000-receipt-v6`，复用 v5 的工具、请求、容量和角色额度；v5 原解释与回放保持不变。

同一 Host/Bot/事件的原生成功报告、合法空提案及实际事实不变，可判为 `EMPTY_PROPOSAL_COMPLETED`，自动写入数为零，显式持久化独立记录。另记提取输入是否已有烟测事实。原生失败单列，缺回执仍记未知。drain 在原有期限内等待完成，不增加请求或延长期限。先封存失败证据再终止。导出与报告从同一份原生快照和请求证据重算成功或失败前缀。

## 工作包和顺序

| 包 | 执行与交付 | 验收 |
| --- | --- | --- |
| A 原生观察器 | Hermes OpenAI API gpt-6-astra 处理高复杂度运行时接入、RPC 和来源摘要 | 真实原生成功/失败对照；保持原生行为；停止与回调失败不误判 |
| B 适配器 | Hermes OpenAI API 完成 v6、判定、排空、归档与报告 | 空提案成功可继续，失败可区分，v5 不变 |
| C 回归控制 | Gemini 桌面应用完成约定接口下的定向测试 | 成功、失败、晚到、旧回执与回放；沙箱不能执行的项目交宿主 agent 实测 |
| D 整体验证 | Codex 调度 agy 与各包、核验实际差异与回执 | 正常入口夹具、全量检查、真实烟测/正式对照/同期 Secretary、评分与回放、候选 PR |

先统一回执接口，再让 A/B 按互斥文件并行；C 依赖接口，合入后整体验证。每包使用新 session。独立网页 Claude Opus 5.5 Extra 复核计划和准确 PR HEAD，与编码和调度验收分开。

## 测试与交付

程序正确性：保留首错，覆盖空提案成功、原生失败、晚到/缺失/旧/异 Bot/冲突回执及停止；复用非空写入和去重测试。运行 benchmark `npm run verify`、Core 文档检查及必需 CI。

正常入口：沿 comparison-config、freeze、evaluate、export-run、report 跑本地原生正反烟测。正例须真实 Shell、显式写入、空提案完成和第二事件召回；反例须实际触发 Host 失败，不能制造回执。正式形状夹具覆盖六事件、三问、原生压缩和同 Bot 进程重启。这些是程序验证，不是模型记忆成绩。旧 v5 和新正反运行均做双端禁用后的 JSON/Markdown 字节回放。

记忆性能：使用当前授权的 OpenCode Go DeepSeek Flash 与原独立 Hermes 评分设置，冻结实际服务身份、源码和观察器版本。保持 65,536 输入容量、56,000 摘要阈值、烟测 12/正式 48 工作请求分配和原六事件三问。原生主会话/提取请求未设输出上限，4,096 只是比较参考。按实际用量记账，缺字段记未知，额度耗尽报告 Master。

真实烟测完整通过后跑一次新正式 ProkBot；封存后、看成绩前立即运行预选同期 Secretary。既有 pi/Secretary 分列历史参考。按既有独立 reader 资格和固定 prompt 评分，完成禁用目标重评、双端禁用报告复现。模型答错照实登记；实现缺陷修复、重新冻结并按本轮授权复测，保留首轮。

仅使用非部署独立设施。无生产/敏捷数据迁移。选择旧运行时/条件即可回退。测试设施用后停止，私有证据归档并读回后再释放；未知/混合数据根保留。公开交付只含脱敏结果和版本。最终给出实现、首错和复测、两类测试结果、准确 PR/提交、CI 与独立复核，交 Master 终审。独立计划复核 R3 已通过，实现与验证进展见执行记录。

## R1 复核处置

独立 Opus 5.5 Extra 提出四项具体补充，纳入实现与测试：

1. 覆盖首次延迟启用、重启后已保存的 dreaming 设置及再次启用产生的每个维护实例。首次输入前与每次重启后，通过 operator_evidence 确认当前实例已挂接，并读回容器内 wrapper、观察器及固定原生库摘要；挂接缺失或摘要不符在发输入前失败。就绪与维护完成分开。烟测两个事件、正式形状夹具重启前后均覆盖空提案；v5 原空召回 UNKNOWN 对照保留。
2. 空提案完成必须满足：当前事件恰好一次提取且没有校验请求；严格解析的 changes 为空数组；回执与 newEvidence 恰好为相同的一个当前来源 ID；evidenceCount=1、inputMemoryCount 与 currentMemories 数量一致、changeCount=0；Host/Bot 相同；真实 finish 成功后原生实际报告 no-work；事实不变。保留离窗 AMBIGUOUS，新增缺失/非法 changes、计数不符和离窗并发反例，按调用上下文绑定，不能按顺序猜测。
3. 所有条件相关的容量、请求、路由、CLI、冻结、策略和报告统一使用 v5 家族判断。测试烟测/正式 v5-v6 冻结仅条件标签、运行时/观察器身份与回执开关不同。B 包增加 experiment-policy.ts。
4. 保留首次失败。实现缺陷复测前，记录离线复现、修复差异和重新冻结，在看答案/成绩前作出复测决定。缺回执的原运行仍为 UNKNOWN；因该原因复测，须离线证明观察器漏掉了同一路径的真实原生报告。原生沉默和模型答错作为实验结果。本轮修复授权覆盖必要实现复测，不恢复历史的额度已花费或逐次 WAIT_AUTH 限制。

真实运行前固定其余选择：绑定的原生终态失败结束该事件并封存，不由 harness 重试，原生内部重试行为不变。非空提案被校验拒绝仍按既有 UNKNOWN 停止。使用只读 wrapper 覆盖，回执放在执行容器挂载及 agents/user-memory 之外的 Host 专属位置；快照保留重启前证据，当前观测只指向活跃进程。现有日志缺少所需原生结果与来源 ID，不能替代观察器。A 包提供小范围原生源码及摘要供独立审阅。回退指恢复旧代码/运行时调查，不新增 v5 采样。

## R2 冻结规则补充

prok-v5-memory.json 及既有 v5 策略保持逐字节不变。新增小型独立 prok-v6-memory.json，仅 v6 冻结，写明观察器就绪、严格空提案完成、原生终态失败、校验拒绝及当前实现缺陷复测规则；只对 v6 覆盖旧版禁止复测措辞。一致性测试除条件/运行时观察器身份和开关外，仅允许该已校验的 v6 规则对象不同，其余工作负载、路由、工具、提示词、容量、额度和评分字段保持一致。experiment-policy.ts 将该对象明确归类为 v6 维护观测策略，由 B 包实现。

每个正式尝试（包括获授权的实现复测）封存后、看答案或成绩前，都立即执行其预选同期 Secretary 参照；全部配对照实报告，未完整尝试明确标注。首次启动和重启就绪检查在既有启动预算内有界轮询，并记录挂接耗时。R1/R2 为方案及验证第 2/5 项的具体执行约束。


## 实施状态

[Benchmark PR #5](https://github.com/ExplodeCode6324/secretary-benchmark/pull/5) 对应候选提交 `b6022a36bbd9bfde55e7ddfb7e597fee7783eb0c`。完整程序正确性检查 484/484 通过，原生回环成功、失败、重启及历史回放对照均通过。首次真实 v6 烟测因模型漏传原生 SendToUser 的必填 type 字段，停止于 0/2；固定版原生可执行代码复现也在发送前拒绝同一参数。未执行正式三问或同期 Secretary 对照，不能据此认定真实记忆质量或 #122 已完成。首错和复测记录见上方执行记录。新增独立样本或改变原生错误反馈策略需要前瞻性实验范围，均不计入本次已记录结果。当前 HEAD 的独立复核及 Master 终审待完成。


## 实施复核 R1 修订

[独立 R1 复核](https://github.com/ExplodeCode6324/secretary-benchmark/pull/5#issuecomment-7370112943)核对了原候选准确提交，并自行通过 49 项定向测试及 TypeScript 检查。必改项是将已实现的重启时钟维护规则写入 v6 冻结策略。Benchmark 后续提交 `c3a9a6a8866d936743d6fa4f47bb2a1ec1b1c1d5` 仅补充该策略及文档：到期的重启维护必须在既有调用额度、边界时限及 15 秒排除窗口内，取得已交付的 `changes:[]`、同一 Host/Bot 绑定的原生 `no-work`、成功 finish、匹配计数、已推进的刷新时间和未变事实；缺少证明时以 `PROKBOT_V6_RESTART_MEMORY_UNOBSERVED` 停止，已有 broker 首错则保留原原因。时钟维护不计入用户事件完成。非空提案校验拒绝仅在严格解析出布尔 `approved:false` 时保留 UNKNOWN；畸形校验输出加绑定原生 rejected 报告为 NATIVE_FAILED。

修订通过 43 项定向测试、烟测/正式冻结一致性 2/2 及 TypeScript 检查，运行逻辑与旧 v5 策略不变。首次实测及完整 484 项检查仍归属 `b6022a3`，后续运行须按修订策略重新冻结。文档已补上需独立运行时的冻结一致性命令。重启停止归档一致性检查属于可选增强，本轮暂缓；其现状不能产生虚假完成计分。另在核对原生无效工具反馈与实验立即终止规则相对于 Secretary 参照的差异，供后续实验条件选择。

文档冻结后的[当前准确提交复核与 CI 回执](https://github.com/ExplodeCode6324/Secretary/pull/142#issuecomment-7370171951)保存在 PR。Master 终审、新增实验范围、合并及关闭 issue 分别处理。

## v7 接续方案：原生漏参错误反馈

Master 已授权继续原生错误反馈方案、构建与必要实验、Claude 复核、PR 和 CI，完成后交 Master 终审。完整实现合同见英文方案的 v7 补充；合并、部署与关闭 issue 分别授权。

新增 selector `prokbot-go-native-batch-56000-feedback` / condition `prokbot-go-native-batch-56000-feedback-v7`，继承 v6 的维护观察、启动与重启证明、输入、路由、工具声明、提示词、65536/56000 容量、调用分配、截止时间及评分。v5/v6 冻结规则与历史结果不改，首次 v6 漏参运行仍为 INCOMPLETE 0/2。

本次仅放行已证明在原生执行前必然失败的窄类：main_chat 返回恰好一个 SendToUser，严格 JSON 对象只有合法 content 且完全缺少 type。正文沿用既有文本限制，原始参数和服务响应按字节转交，不补字段、不生成工具结果。原始发布包与运行库已核对：type 是无默认值的必填枚举，原生解析在 handler 前拒绝。其他参数错误、未分配工具、越界有效调用、格式或用量证据缺失沿用既有规则；该漏参调用与任何兄弟调用同组时整组不放行，不拆组或筛选。

下一次原生请求必须带同一调用的真实错误结果，并绑定父请求、ID、索引、角色、事件与 Bot。精确错误包装由原生 fixture 确认；成功回执不能冒充漏参失败，错误不计为发送、显式记忆写入或维护完成。既有前后快照核对零工具效果。放行和观察到错误分列，缺证保持未观察。连续漏参消耗原有次数和时限，不增加重试预算。

冻结独立 v7 反馈规则和来源证明，显式继承未修改的 v6 维护规则。归档从原始回复、后续原生请求与快照重新推导，不信任报告标签。新报告分别统计放行、观察到错误和未观察数量；旧条件不增加输出字段，保持历史逐字节回放。

A 编码 agent 负责 benchmark 实现、测试和文档；D agy Gemini 负责私有原生 fixture 与实验准备；调度 agent 负责 Core 双语记录、验收、发布、CI 和 Claude 复核。Hermes 官方 OpenAI API 返回额度耗尽，高复杂度 A 转给同型号 gpt-6-astra 执行 agent。额外参数探针按 Master 最新指示改用 Hermes 已配置的 OpenCode API 和可用 Grok 模型，独立记录，不阻塞验收。

程序验证覆盖窄类放行及历史拒绝、混合调用、真实错误绑定、预算与时限、证据篡改、冻结差异和完整 npm run verify。经正常 CLI 与真实原生 Host 验证：漏参→原生错误→纠正后正常发送及维护；持续漏参→既有预算耗尽；混合组→整组不执行。fixture 必须看到真实原生错误才纠正，不能伪造 toolResult。完成与停止前缀均做禁目标、禁裁判的逐字节回放；保留旧 v5/v6 原生控制。

机制通过、干净提交重新冻结后执行已授权真实 smoke；成功后正式运行 ProkBot，并在查看答案或分数前紧接同期 Secretary 参照。模型错误作为结果保留；实现错误保留首错、离线复现、修正并重新冻结后复测。补充方案先独立复核后实施，最终准确 HEAD、CI 和实验证据再交 Claude 与 Master 终审。

### v7 方案 R1 意见处置

Claude 要求补充两项验证，均采纳：第一，私下将首次真实失败 v6 的原始 SSE 和参数交给新 v7 函数及旧 v6 函数，必须分别得到漏参反馈分类和旧拒绝，公开仅留摘要、版本及结果。若原始正文不满足放行规则，必须说明仍未修复原问题，不能用合成通过替代后开始实测。第二，逐项审计所有直接 v6 条件判断，维护、启动、重启、归档、报告与重评入口统一采用 v6/v7 共享判断，保留历史专属分支需说明理由；修改真实导出 v7 包的 nativeMaintenance 后，report 与禁目标 regrade 均须在评分调用前拒绝。冻结一致性不能代替这项验证。

同时采纳现有每事件三次 main 调用余量、与 Secretary 尚存的错误恢复范围差异及独立 Grok 探针说明。连续漏参 fixture 应记录原生实际终止或继续行为，不假设必然耗尽预算；另以确定性分配测试验证无超额外发。未知原生行为不能算通过。未来新增漏参形态的通用登记结构暂不实现。

R2 已获独立 Opus 5.5 Extra 的 PASS，于 2026-12-03 09:39 UTC 按规定间隔读回。真实首错回归采用生产 archivedProkV5Turn 解码器及完整条件感知放行函数。按 Master 接续授权开始实施：gpt-6-astra 负责运行时、放行、结果台账与证据归档；agy Gemini 4 Neon XHigh 负责条件选择、冻结、CLI、bundle、报告接线及对应测试，文件归属互斥。调度 agent 完成整体验收、提交、PR、CI 与准确 HEAD 独立复核。

## v7 集成候选与复核交付

Benchmark 候选为 `2553318d48d2dff5e191a119ffea7e99a7e319bd`，包含新的 v7 原生缺参反馈条件，以及已知历史 v6 规则快照的回放兼容。后者只在归档校验中识别原 `b6022a3` 生产提交、完整实现摘要和冻结规则摘要；v7 与新实测准入仍要求当前规则。它修复规则说明补充后出现的旧报告回放拒绝，不改写原运行或旧规则文件。

七项真实 Host 控制、含重启的六事件三题正式形状恢复、真实导出包报告/评分前篡改检查、四项运行时冻结对照、原首错响应回归与 99 项相关测试已通过；旧 v5/v6 报告逐字一致。回环脚本只验证程序正确性，独立 Grok 参数探测也不代表记忆性能。最终完整检查、CI、新实测对照和准确 HEAD 的独立复核，继续记入[执行记录](evidence/issue122-native-maintenance/record.md)及其固定 PR 回执。此交付不包含合并、部署或关闭 issue 的授权。


## 前瞻 v8 文本校验反馈续修（Master 于 2026-12-03 授权）

Master 已要求补齐并接续调度构建、原 benchmark 目标、Claude 复核、PR/CI 和终审。继续 Benchmark PR #5 的 `2553318d48d2dff5e191a119ffea7e99a7e319bd` 与 Core PR #142 的 `838c80bb1287f1b2e2b514541e7c4ac04a3d532c`，目标均为 main。原 v7 PASS/绿色 CI 仅覆盖这些提交；本轮不含合并、部署或关闭 issue。

### 原因与预期

v7 真实烟测为 INCOMPLETE 0/2，首个 SendToUser 含 type=text、url，却没有 content。原始 SSE SHA-256 为 `1e3848c88e141564a0e0bbccf168cac3ae4858c56936c14bea7efe5c9fb00ced`，参数 SHA-256 为 `92cf4c275d3cda7cb452dd45bc6fa0b748e3cbe86e1cd7a1b71711ef9909d01f`。生产解码/准入可复现拒绝；原生发出与 provider 请求字节一致，不是声明字段被裁掉。完整原生 schema 的 superRefine 会在发送 handler 前拒绝缺失/空 content 或 text 携带非空 url；发布的 JSON schema 未表达该细化校验。原生本会返回错误，benchmark 的单一错误形状例外先拦住了响应。本次 held 调用没有实际原生发送或错误回执。此前仅看发布 schema 的保留表述，以完整源码与 Claude 复核结论更正。

让已有原生循环收到这类有源码依据的错误，按字段类别覆盖，不匹配 url=ignore 等样本字面值。不补写参数、不伪造成功结果、不增加调用次数或时限。

### 准入及版本

新增 selector `prokbot-go-native-batch-56000-text-feedback`、condition `prokbot-go-native-batch-56000-text-feedback-v8`、独立冻结的 prok-v8-feedback.json 和 manifest 字段 nativeV8FeedbackPolicy。继承 v6 维护/就绪/重启规则与原 v7 缺 type 反馈；v5/v6/v7 的政策、语义与已封存报告保持逐字节不变。共有 receipt/feedback 分支用共享 predicate，历史专用分支明确列出。

新类别仍要求归属明确的 main_chat 事件、已分配 SendToUser、唯一有效 call ID、完整 transport/usage 和单一调用。无损拒绝重复键地解析扁平普通对象：自有 type=text，仅可含 type/content/url；可选 content/url 为各不超过 16,384 UTF-8 字节的 Unicode 标量字符串，排除既有禁用控制字符。因为有明确的原生拒绝证明，不套用正常发送的链接/markup 限制，真实 URL 也只是不会被执行的字符串。只以原生 JavaScript trim 计算校验结果，保留原始参数传输。

至少满足一个条件才放行：content 缺失或 trim 后为空；或 url 存在且 trim 后非空。精确区分三种原生错误：仅 content、仅 url、先 url 后 content。非空 content 加缺失/空白 url 并无失败证明，正常发送继续原路径，其他越界调用仍拒绝。错误类型、未知键、其他工具、歧义 JSON/SSE、缺 usage 及含兄弟调用的响应不在本轮新增范围。整组准入保持原子性，不拆分或部分执行。

### 原生证明与证据

绑定原 host 哈希 `d7ffb02b831337f6e4618a2604fb6ecd00a7f75f4c4bf96f5075f54d473b7f67`、可靠库 `a859b8720fe655cb7fa5b493b974a577b7ff248792f1dce20136a96895818062` 及已核验的 schema/refinement/factory、解析门与错误渲染源码段。先运行实际原生 schema/parser 闭包证明：正常控制可进入计数 handler，准入错误不能进入执行/消息/发送回调；允许已有 partial-call、错误、metric 轨迹，不能声称零活动。源码、trim 或 renderer 漂移时证明失效。

在已有反馈逻辑内用有限分类/结果表，不引入通用 schema 引擎。匹配完整真实 wrapped 原生错误及准确顺序，不接受泛化前缀。绑定原参数、call ID/顺序、父请求、role/event/Bot/Host，校验发送/反应/facts/API/受保护快照不变。错误单独计数，不计交付、持久化或维护成功。最后一次错误可在下一次被拒的入站请求中观察，但不能新增 provider 预留/派发。archive/report/regrade 从原始回复与原生消息重推，只有确已 release 的响应计数，在 judge 调用前核对派生元数据。

### 任务包与顺序

A 使用新的 6astra 编码会话，负责准入/反馈 helper、ledger/effects/companion/archive 及测试；源码预证明是独立准备包。Hermes 官方 OpenAI 额度已确认耗尽，沿用既有 6astra 执行通道。B 使用新的 agy Gemini 4 Neon XHigh 会话，负责 selector/policy/manifest、CLI/profile/runtime/report/regrade 调用方、兼容/一致性/篡改测试和 benchmark 文档。A/B 文件互斥，先约定导出。D 使用新的 agy Gemini 4 Neon High 会话，负责私有真实 Host fixture 与薄实验驱动、v5/v6/v7 历史重放和正式配对/评分命令。计划复核中可做离线准备，整合后再运行原生 fixture。调度负责双语计划、Claude 计划复核、逐包验收、干净提交、完整验证、真实调度、PR/CI、准确提交复核和 Master 终审；产品编码委派执行。

### 验证和真实实验

1. 表驱动及实际闭包覆盖 content 缺失/空/Unicode 空白、url 缺失/空白/非空、两条件组合、真实 URL、三个错误、旧缺 type、有效发送、非失败边界、重复/额外/错类型/超长/控制字符和混合组。保留首错及修正，实际原生解析证明发送回调未触发。
2. 私下将两次真实失败的原始 SSE 都走 archivedProkV5Turn 与完整生产准入。旧缺 type 保持原先结果；新错误仅 v8 放行，v7 仍拒绝。检查原始哈希不变。
3. 正常 CLI 加未修改真实 Host 与回环模型：下一请求看到各类真实错误，修正后显式写入/重启/召回；验证持续错误/真实提前结束、原次数和 deadline 耗尽、abort/未观察前缀及混合组拒绝。至少一次六事件三题的正式形状 fixture 走新错误和真实重启，不伪造结果或补丁原生工具。
4. 真实完成/停止前缀导出均双端禁用逐字节重放；修改并重新封存 nativeMaintenance/feedback/condition/错误绑定，report 与禁用 target 的 regrade 均须在 judge 前拒绝。实际 v5/v6/v7 历史报告不变。冻结一致性只允许 v8 身份/证明/反馈政策/明确能力差异，维护规则、工作负载、prompt/tools/context/额度/评分相同。完整验证在干净候选和 sandbox 内本地依赖上执行，同时完成 Core 文档/本地化与准确提交 CI。
5. 正确性和原生控制通过后，新冻结 v8 烟测，沿用 OpenCode Go DeepSeek Flash 与已合格固定 prompt Hermes reader。保持 65,536/56,000、12 烟测/48 正式总角色额度、[3,3] 烟测 main 次数、原时限与原生输出策略，记录真实服务身份和计费未知/hold。烟测完整通过后跑一次正式原生轨迹；每次正式尝试封存后、查看答案分数前立即运行预选同期 Secretary，即便原生正式尝试失败。正常工具评分、再评分及重放。
6. 模型错误、越界返回与额度耗尽是结果，不重复抽样求成功。实现失败保留首次证据、离线复现、修正、重冻与复测，沿用 Master 已授予权限；计划内测试无需逐次请示。额外 Grok 探针已经完成，不再重跑。

### 验收和恢复

两次保留原始失败在对应条件下进入真实原生错误反馈，正常原生控制能在原规则内恢复、历史/篡改/完整检查通过，并完成准确提交复核与 CI，才构成代码修复证据。真实模型恢复、正式评分和 Secretary 对照单独按实测报告，包括 INCOMPLETE/NOT_TESTED，不通过改分制造验收成功。单一调用覆盖及 Secretary 更广泛的参数错误反馈差异仍明确披露。

保留旧 selector 与档案，只用独立非部署设施，结束后停归属设施，保留账户预留和未知/混合数据根，私有证据读回核验。公开仅放脱敏结果/哈希，不放原始对话、路径或凭据。Claude 计划复核先于产品编辑，准确提交实施复核在验证后进行，Master 决定终审及合并。


### v8 计划 R1 必须补充：原生校验前预处理

独立复核发现证明缺口：withSafeParsedArgs 在 JSON/Zod 之前按 isDsv3FromMeta(meta) 调用 stripDsv3TokensFromArgs。仅由可删除 token 构成的非空 url 可能变为空，让原本判断为 url 错误的调用成为有效发送；两条错误也可能变为仅 content 错误。须将这两个函数及其依赖常量纳入准确源码哈希证明。

v8 新文本细化类别还须证明原生预处理不改变原始参数字符串。准确源码已证实充分：对原生删除开关的两种取值都要求 pinnedStrip(raw, false) === raw 且 pinnedStrip(raw, true) === raw；完整绑定 18 个 token 常量及两个预处理函数，避免依赖推测的路由模式。字符串会改变则仍拒绝，不转发修补副本；旧 v7 准入不变。在进入 handler 前同时保证失败证明与错误类别稳定。

实际原生闭包补测启用/禁用删除分支、仅含 token 的 url 搭配正常或带链接 content、两错误变一错误、转义 token、原生 trim 边界、原始字节不变与正常正控制。真实 Host 回环使用与 live 相同的模型身份及 native meta 路径，记录/验证真实分支，不假设删除功能关闭。新证明、哈希及一致的 fixture 路由先于真实 v8 派发。

采纳可选模式改进：内部使用 none/v7/v8 明确字符串 union，并穷尽处理；仅在旧 API 边界将 boolean 转换以兼容旧调用，内部不按 truthiness 分派。公开反馈仅含哈希/类别，不含参数值；继承的缺 type 情况有意保留 v7 不含链接的 content 约束，其他原生错误形状仍明确属于范围外。

### v8 计划 R2 PASS 与解码层解释

独立 Claude 复核已对 R2 给出 PASS。预处理守卫作用于生产解码器的 argumentsJson：先解码每个 SSE 外层 JSON，再按顺序拼接 function.arguments 片段，不能扫描原始 SSE 字节。成对回归须区分仅在 SSE 外层转义的 token（解码后为字面 token，应拒绝）与在参数 JSON 内部转义的 token（预解析字节不变，原生确实无效时可以准入）。这是已批准设计的明确化。运行时与策略/报告两个包沿用 Master 授权开始构建，真实 Host 与真实模型证据继续分别验收。


## v8 候选验证与真实测量结果

benchmark 候选为 `101faafb0b7df01ffd53e7cb9f6b33f84356cc4b`。干净检出全量测试 516/516 通过，八种原生 Host 烟测/反例、六事件三题正式形状回环、真实归档防篡改、运行时冻结一致性及 v5/v6/v7 历史报告逐字节重放均通过。实际原生元数据见证确认当前真实路由的预处理分支为 inactive；分类器仍要求两种分支都不改变原参数。首错及详细证据见[本轮记录](evidence/issue122-native-maintenance/record.md)。

新 v8 真实模型烟测为 INCOMPLETE：观察到 1/2 个事件，评分 0。首事件完成显式持久化、自动记忆插入、压缩及真实进程重启；第二事件中模型选择 Shell 搜索自身记忆，命中未改变的 PROKBOT_V5_UNSCOPED_SHELL。冻结规则仅允许首事件的架构探针使用 Shell，后续检索需走限定的 Read。完整响应被扣留，原生与外发请求字节一致，v5/v6/v7/v8 的原有检查均拒绝同一响应。此为本轮观察到的范围限制，不是新增反馈缺陷或请求额度耗尽。

本轮真实运行没有出现符合条件的无效 SendToUser，反馈准入/观察/未观察均为 0，因此真实模型错误恢复记为 NOT_EXERCISED。原报告双端禁用重建逐字节一致。烟测未取得资格，未启动 ProkBot 正式轨迹、同期 Secretary、真实语义重评及比较；未增加重试或放宽 Shell 权限。原生运行设施清理和专用 VM 停止已验证，账户保留项与历史证据保持原样。

代码与机制验证通过不等于 #122 全部原生对照验收完成。最终准确 HEAD 的 Claude 复核和 CI 回执归入[固定 PR 回执](https://github.com/ExplodeCode6324/Secretary/pull/142#issuecomment-7370171951)，由 Master 分别决定验收与合并。

Master 追加的 Gemini App CLI 可用性检查已验证：独立任务能够启动、连接目录、返回产物，重新执行生成的测试 7/7 通过。真实英文 Run Command 卡片触发 UNSUPPORTED_APPROVAL，原因是 CLI 0.1.0 只识别 Run command。工作流已补充经过验证的 CLI 任务操作，以及核对真实卡片、保留错误、对不支持交互回退 Computer Use 的方式；随后 Master 提供修复后的 CLI 0.1.1，独立新任务的英文卡片批准与拒绝均通过精确指纹操作完成，全程未使用 Computer Use：批准后服务实际收到一次本地请求并完成任务；拒绝后零请求，任务以 denied 结束且未重试。旧版首错保留。已支持的 CLI 操作可替代手工交互，未知卡片及模型/模式控件仍保留所述回退方式；这验证的是应用自动化，不证明固定服务模型身份。测试 agent 未修改 CLI 产品源码。
