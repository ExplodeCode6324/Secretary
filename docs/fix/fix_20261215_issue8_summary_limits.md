# #8 × Core #125 · P12 R2 普通摘要的双重长度限制

2026-12-15 HKT · [English](fix_20261215_issue8_summary_limits.en.md) · 定向增量计划。本稿不授权实发、合并或部署。

## 独立计划复核 R1 · CHANGES_REQUIRED

本机 Claude Code 仅审所供摘录，未执行测试。回执 SHA-256 `d11fe83939501d3f4fc38c8028d4151038b23f1e4d7890ddec4da65a581ed2a8`。三个阻断均采纳，S12 明确独立标记和版本分派，C12 按实现厘清矩阵身份。S12 和 T12 同时处理重试不复利、JSON 规范化计数、恢复隔离和原生错误精确匹配。已分别留存 R1 原稿。H6 投影另案。

## 独立计划复核 R2 · PASS_PENDING_CI

本机 Claude Code 仅审所供摘录，确认 R1 三项阻断均已解决，未执行测试。回执 SHA-256 `014781a89f992108146bbc00233cbada7228a43e9abaf44a199e00678af657cf`。采纳复核建议，v4 明示 UTF-16 单位，单独列出允许的掩码，核最小窗口的可用输入空间不减。同一循环同一槽的正文若变化，按原合同阻断。恢复时必须用原存计划及完全相同的请求，不能用新版本覆盖在途记录。实现复核、CI 及 Master 终审另计。

## 基线、证据和范围

- S 从 `codex/benchmark8-p9-window@2c2cd4426512918b0ab364f63b34e61cc62a61a5` 在 `core-p12` 的 `codex/benchmark8-p12-summary` 继续。B 从 `codex/issue8-p11-retry-segments@aaecc4b17c3dbd3a9e087bd320e941702211af7b` 在 `benchmark-p12` 的 `codex/issue8-p12-summary` 继续。目标均为 main。以下源码以 S 的 `src/pi_secretary/src`、C 为 S 的 `test_case/online/issue125`、M 为 B 的 `test_case/online/benchmark/measurement`、F 为 M 下 `formal` 为根。沿用 S `docs/fix/fix_20261214_issue125_integration.md` 的 C7 反馈保护和 `fix_20261215_issue8_exit_r2.md` 的 cold 准入、B `docs/fix/fix_20261215_issue8_retry_segments.md` 的失败隔离。Master 本轮只许必要局部离线验证，旧计划的全量、历史重放和完整回环不在本次执行范围。
- 来源会话及独验者提供的脱敏事实显示，W11 于 22:40:33 HKT 保持 INCOMPLETE。S 完成 12/34，动作 13 UNKNOWN，48 笔完成，严格批当时修订 P 未发，隔离 safe=true、blockers=[]。后续独立诊断另记。Tx493 首错 MEMORY_SUMMARY_LIMIT，Tx568 本地估算 188098 超出 Main 可用 177712。到期后 +2478 ms 唯一原生启动，Tx582 再报 SUMMARY_AGGREGATE_LIMIT，仍阻断。没有上游拒绝、清点超时、重新估值或模型必能改正的推论。
- 同一作业 269→309 的第 2/3 片，第 42、48 笔系统和来源一致。1055 B 源包覆盖 837 个 ASCII 字符的序列化事件。两稿各一项，均正常 stop。HTTP 生成上限 8192→16384 tokens，实际输出 854→805。用户体只改了 `candidate_byte_limit` 和 `previous_error`。上一片模型原始 `items` 3217 B，其中摘要 1657 个 UTF-16 单元、1663 B。宿主富化的 `previous_items` 3969 B 属于输入。第 42 笔原始数组 3549/4096 B，摘要 1863/1800 单元，超 63。第 48 笔沿用上一片摘要追加 166 单元，问题列表多 66 B，原始数组 3449/3276 B，先超 173 B，摘要 1823 单元也超 23。固定这一稿其余结构时，摘要序列化内容最多 1656 B。上述数字只解释该样本。新答复须按实计入已有项 ID、各字段和转义，不能拿富化前像或上次响应大小当作当前可用预算。
- `budget.ts:636`、`summary.ts:411–441,490–620,715–744,808–917,1002–1015,1190–1198`、`memory.ts:411–424` 先限制紧凑 `JSON.stringify(items)` 的 UTF-8 字节，再按 JS `.length` 验每项摘要。首轮上限 `A=max(128,floor(outputs[0]×0.5))`。任一 `attempt>1` 均取 `floor(A×0.8)`，只乘一次。`memory-summary.ts:121–140,273–373,377–411,535–590` 的作业轮次决定该轮每一片的预算，包括成功后新到达的片。首次片失败留下原进度，重试只重答该片。`summary-output.ts:84–108,136–148` 把两种长度首错都变成通用 JSON/必填/限制提醒，超聚合时侧查返回零。此次唯一重答没有点明摘要字段，也没有说明需同时压缩全数组。原始判定有据，确认存在的产品缺口是纠错信息不足。
- `memory-maintenance.ts:263–307,328–359` 只在旧作业成功推进且符合条件时才补后续目标。失败不能启动第二轮，容量仅在完整投影和待处理输入重验后解除。保留 `model-retry.ts` 的 5 分钟、30 分钟、2 小时退避与最多四轮，M `v3/secretary/{native,opportunity}.ts` 既有一次实钟机会、截止和 +5000 ms。不得加发、压缩输入、替改模型答复、截断字段、移走约束、改判或放宽任何上限。禁止按模型、语言、题目、动作、字节样本、批号或 benchmark 环境分支。

## 工作包与验收

计划经独立复核并处置后，S12 与 T12 按下列接口分文件并行，锁新提示哈希及整合验证须等 S12。另案 H6 投影若获准，单独评审、记录与验收，不并入摘要逻辑。改动相同文件或索引时串行。先固定最终 S，再由来源会话生成该头 cold，最后 B12 换锁与复核。旧树、原件和执行设施保持原状。

1. **S12 · 普通摘要指引。** 仅改 `summary.ts`、`summary-output.ts`。在 `withOrdinaryOutputContract` 普通计划冻结处原位精简改写长度指引，保留 `CONSCIOUSNESS:`、输出结构、原权限和证据要求、World 与作用域附文。说明每条 `summary` 至多 1800 个 UTF-16 单元，全数组同时不得超过本请求的 `candidate_byte_limit`，按解析后重新序列化的 `JSON.stringify(parsed.items)` 计 UTF-8 字节，包含键、标点、引用与转义。上限不是写作目标。结合整片及前像重新概括，避免逐片追加或跨字段重复，留足余量，完整保留事实、目标、有效约束、引证、冲突、限定与未决义务。不新增硬性或按样本设定的软配额，不要求删项。不得改变 Settings 共用的原始常量。保持同一系统提示覆盖全计划，在打包前用实际新提示、原最坏反馈、元数据和完整请求重新计量，避免增大固定开销导致小窗退化。沿用原分片算法和原失败门。
2. **S12 · 同片纠错与兼容。** 仅新普通计划冻结 `ordinary-summary-output-v4`，沿用 `bounded-summary-v5`。绑定系统、语义时间、字段顺序、原有各提示与新增固定提示。v4 严格核验版本、系统标记、摘要和原检查点绑定。v3 仍走原带掩码路径，保留 `summary.ts:125–207,900–912,939–978` 的所有 v3 检查。保留未标记旧计划、v1/v2/v3、Settings、已存应答与最终候选原系统字节、反馈、摘要算法、解析和恢复行为。不迁移、不降级。损坏或混用标记、系统、时间表、掩码、归属、来源、段或旧错须拒绝。
   - **标记互斥（R1 阻断 1）。** 保留 v1–v3 的 `OUTPUT_INSTRUCTIONS` 逐字不动。其末句只提精简主题，具体数字另见 `summary.ts:37` 基础系统。新增完整的 `OUTPUT_INSTRUCTIONS_V4`，两标记互不包含。只在新普通构造器把 `LEGACY_OPERATIONS` 替换为 v4 标记，自定义系统沿用追加路径。仅在新普通副本明确量纲，避免矛盾措辞。拒绝已冻结输入、构造前已有任一标记、重复或双标记。`assertOutputContract` 先独立识别两标记，再按版本分派。两标记和合同都无时沿用 Settings 或未标记旧计划。仅旧标记必须配 v1、v2 或 v3，仅新标记必须配 v4。其余组合含缺失、未知、降级或错配均在使用前拒绝。保留原系统和新增约束反馈哈希校验。
   - **显式分派（R1 阻断 2）。** `outputContract` 改为显式支持版本参数，替换 `legacyV2` 布尔选择器。先核版本与时间表形状，保留旧哈希数组及顺序。v1 无语义时间表，v2 加时间表，v3 再加 `modelFields` 与 `compact`，v4 在自身版本下另绑定固定长度指引和位定义。新建显式选 v4。`assertOutputContract`、`assertSummaryCheckpoint`、`runSummary` 的 catch 和 `segmentFeedbackMask` 统一使用支持掩码集合 {v3,v4}，保留两版的语义时间表校验。`summarySegmentRequest` 向 `outputFeedback` 明传已存版本。v1–v3 原措辞和次序保持，含 v3 零掩码的 `MEMORY_SUMMARY_LIMIT` 仍返回旧 `guidance.other` 与结尾字节。仅 v4 可用限长提示。
   - **可信分类。** 仅在解析唯一完整正常 stop 的助手响应时，由 `parseSummarySegment` 两个本地校验点产生带身份的错误。使用私有类型或等价的本地不可冒充标记，分别绑定 1007–1014 的原始数组字节拒绝及 1198 `boundedItems` 直接抛出的精确 `Error: MEMORY_SUMMARY_LIMIT`。保留原 Error 名称与文本。聚合另须用未裁切的完整原生错误逐字匹配 `^Error: SUMMARY_AGGREGATE_LIMIT: items_bytes=[0-9]+, candidate_byte_limit=[0-9]+; shorten items while preserving effective constraints$`，整个匹配值须等于输入。禁止仅凭文本分类。服务、Agent、传输、解析或存储错误即使同文也不得置位。不得回显捕获的文字或数字。聚合失败不再做内容侧查。原校验顺序和错误历史不变。
   - **检查点与呈现。** 保留三位十六进制加 64 位十六进制校验摘要。v3 仍只允许原 10 位。v4 低 10 位保持原指引，只在确认单项摘要错误时加 0x400，确认聚合错误时单独用 0x800。原有反馈摘要以合同、作业、来源、片号、片内容、前像、错误和镜像状态绑定全部位。双高位、聚合带低位、限长带镜像、高位与原生旧错不匹配均拒绝。无标记的同文异常仍只获原通用处理。不得放宽 v3 编码，零掩码也须绑定。按可信分类分别指出上次单项或整组越界，两种都提醒双限，引导大幅压缩、重写、去重、留余量并保全约束和事实。聚合先失败不推定单项超长。保留已有可并列提示，最多 512 UTF-16 单元及原双重转义预留，不截断。成功清空，新错替换，重启同槽同字节。不得在反馈中添加失败稿、标识、引文或自由异常文本。
3. **T12 · 仅定向离线验证。** 在 S `test_case/offline/issue125/summary-limits.test.ts` 或同组现有文件加独立合成用例。以无凭据空 HOME、私有 TMPDIR、双禁、无数据库连接和无网络的脚本流，经 `createSummaryPlan → runSummary → parseSummarySegment → summarySegmentRequest` 及正常 `App.open` 普通维护入口。复用 `issue147/helpers/regression-harness.ts` 的临时目录、重启和测试时钟。先存旧反馈不足的合成首败。用 `node --import tsx --test --test-concurrency=1 --test-name-pattern` 精选新增和受影响测试，不启动完整套件。
   - 分别测试 BMP、非 BMP、引号、反斜线、换行、多项和转义。其余条件合法时每项 1800 可过、1801 须拒，全组 4096/3276 恰等可过、各多一字节须拒，双超保持聚合优先。另取不同输出配置验证预算取自计划。验证输入富化、元数据与小窗口原预留，测实际序列化后的请求和原固定容量拒绝。
   - 多片场景先通过一片，中片单项失败，重启后到期同作业重试一次。分开验证合规短答通过、后片清空提示仍用减额，以及双超再次失败。另以聚合首错验证双限纠错。断言原前像、来源、键、进度和次数不漂移，旧片无重发，未到期不发，失败无后片、发布、假证明、覆盖推进或解除保护。正例逐项比对保留的事实、约束、义务、引证和冲突。检查损坏、伪错误、无关错误、注入、既有并列提示、全掩码最坏长度和转义界。脚本只证行为，不保证真实模型语义或达标。
   - 精选 `issue125/{summary-feedback,summary-time,summary-recovery}.test.ts` 与 `issue145/closeout-{feedback,t4,to-scope}.test.ts`。旧 v1/v2 黄金数据须还原旧系统及哈希，禁止将旧摘要套新提示。追加 v3 旧同段失败的固定字节对照。另锁 v4 普通与 World 系统哈希，验证 Settings 原样、旧计划不降级、恢复键与请求字节一致。同步 C `plan.ts:336` 和 `integration.test.ts:47` 的准确分支，仅选 `^integration admission` 检查。只查改动文件类型、格式、差异和双语文档，记录命令、退出码、实际计数、跳过、首败和复测。
   - **R1 补测。** 等价的缩进与紧凑响应、`\uXXXX` 与直接 Unicode 须在重新序列化后数组字节相同。第 2、3、4 次都用同一减额。覆盖双标记、重复、缺失、交叉版本、哈希与时间表损坏、v3 高位、v4 非法组合、服务伪错含精确同文和后缀。核全部可达掩码最长提示，含单项错误并列低位提示。单个合成 Store 内构造 v3 与 v4 同 `requestKey`，该键不含输出合同摘要。依 `transport.ts:122–220,329–431` 验不同 loopID 各有独立槽和脚本结果，同 loop 同槽换正文须在新发前报 `BUDGET_MODEL_RECOVERY_IDENTITY_MISMATCH`，原 v3 同 loop 精确恢复复用原响应和字节且无重发。不改传输。
4. **C12 · S 的准确头和 cold 前置。** 修复端在干净准确 S 提交及独立复核后，将分支、HEAD、递归 Pi、依赖、局部证据和待办原子交来源会话。仅由来源会话在此分支干净非部署检出、独占隔离 PG18、新标签和新域运行下列单场无凭据模拟。C `run.ts:26–114,153–201`、`plan.ts:196–218`、`worker.ts:123–132` 对应 13 个步骤、四次清册、两次普通维护检查与一次同域重启，`issue145/pg.ts` 新建局部库和转储恢复校验库并停机。此入口不触发双臂 H6、P 或上游调用。修复端不运行模拟或操作设施。

```sh
umask 077
D=test_case/online/issue125
env -i PATH="$PATH" node --import tsx "$D/run.ts" matrix
env -i PATH="$PATH" node --import tsx "$D/run.ts" simulate "$LABEL" cold 200000
# 仅成功并核对停域后，从独立收据取 CLOSED，以下双禁报告运行两次。
env -i PATH="$PATH" BENCHMARK_DISABLE_TARGET=1 BENCHMARK_DISABLE_JUDGE=1 node --import tsx "$D/report.ts" "$PWD/.local/issue125-v3/$LABEL" "$CLOSED"
```

   核对七档、`digest(matrix(200000))`、封存、`digest(v)`（报告对象）、两次一致和 C `selection.ts:215–257` 的 `checkCapacity` 与 `checkColdExit`。要求同头同分支、FIXTURE_ONLY、非 live、无 gap、至少两次启动、正余量，阻断须恢复、有裁剪且后继唯一，至少一次已证自然原文退出及独立续作。任何失败或缺证保留首错并停在前置，不换锁或签放行。C `plan.ts:332–350,397–459` 的 `matrix(200000)` 不含 branch、HEAD 或系统提示。C `control.ts:230–264` 在快照内分别绑定 branch、head、configuration 和各 Git 树。此包只改分支与产品提示，故矩阵摘要预期仍为 `052827124c6b1f40edf58e7cad803be4606f22b34d6b47c9700120ec04c88721`。B12 必须重新计算并锁定新头实测 configuration，核新报告与矩阵一致。若偏离预期先停查。分支、头、标签、closed 和报告均须新证，禁止沿用旧封存。

5. **B12 · 原子换锁。** 新 cold 合格后才同步 B `sut/secretary-v3` gitlink、`sut.v3.lock.json`、M `v3/source.ts`、F `host/core.ts:21–134` 的准确 HEAD、分支与唯一 label/closed/configuration/report，`examples/formal/{item-1,core-matrix}.json`、`docs/formal{,.en}.md` 和 `test_case/offline/benchmark/measurement-{v3-f,formal-p4}.test.ts`。保留 v2 `873b66f4b906ff53a62476ff5dd1466649c427f7`、两处 Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`、规范 origin、W4 和 `issue8-fixed-200000-v2`。在 F `host/window.ts` 的 retired 仅加独立核实的 W11 批名 SHA-256 `91c9f2362272db426212383bdb278d062eed204402498e4262f5467adffcb86d`，保持 legacy 不动，不碰旧读者或后续单独诊断。F `secretary/native-retry-maintenance.ts:332–410,533` 动态校验系统哈希、原生旧错、首片非空纠错和后续清空。摘要变更本身不改变 B 原生证据规则或 P11 `nativeEvidence`。
   - 仅选 `^isolated lock|^D9 requires|^P4 binds|^P4 rejects unpinned` 和必要的退役正反例。核错分支、旧头、旧封存、策略或依赖漂移遭拒，合成新名通过。由来源会话以 B `capacities(root)` 复读新头停域证据。独立核对干净两头、递归锁、F `host/work.ts:99–131` tooling、M `v3/source.ts:168–200` sourceFingerprint、nativeEvidence 及切换规则。执行头变化须重冻受影响环节，禁止沿用旧指纹。

## 留证、交付和回退

两仓 `docs/fix` 保留中英方案、索引、执行文件、局部证据、独立计划及准确头复核和处置。S 同步 `docs/memory-and-prompts.md`、`docs/i18n/translations.json` 与生成的 `docs/en/memory-and-prompts.md`，核 `npm run docs:check`。S 冻结后新增记录放 B 或独立私有回执，避免改动已封 S。私有目录 0700、文件 0600，公开只留脱敏结论。原子交接包独立列出准确双头、所有锁及摘要、局部首错与复测、Claude 结论、缺口和下一阶段归属。保持 W01–11 原件与原判。回退只扣留新候选，不修改历史数据。修复方全量测试、完整回环、真实预检、重放、模型调用、执行批、CI、部署和评分均为 NOT_TESTED。只有来源会话可在既有授权及全部原门满足后用全新冻结预检。调度验收、独立复核、CI、Master 终审与合并分别记录。

[实施、复核与局部验证](evidence/issue125-integration/p12-core.md)
