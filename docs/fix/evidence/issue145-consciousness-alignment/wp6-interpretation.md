# #145 WP6 独立语义判读 / Independent semantic assessment

2026-12-12 · ExplodeCode6324/Secretary · `codex/issue145-consciousness-alignment` → `main` · Codex 独立判读 session。依据[计划 §5](../../fix_20261212_issue145_consciousness_alignment.md)、[判据](wp0-freeze.md)、[合成题](wp0-cases.json)与[历史边界](wp0-history.md)。只读既有材料，未派发、重评后重发、修改产品或触碰部署。结论仅覆盖以下封存批次。

**最终结论仍为部分通过。** P12 将 T4 两侧推进到普通维护终败和容量阻塞。P13 的 T5 后问正确，P15 随后显式恢复并完成新的静默审阅。原第 10 步的问前审阅缺口保留，P15 未再运行 Main。下文先保留首轮截点，再列续测和最终 A1–A8 判读。

**Final assessment remains partial.** Both T4 arms ended at a capacity block after failed ordinary maintenance. P13 answered T5 correctly before P15 restored the failed owner and completed a new silent sweep. The original pre-question gap remains. No Main turn followed P15 recovery.

## 首轮截点 / Initial assessment through P10

**专项语义未全通过。** P8 的 T1 证明自然旧值在提问前被修复，随后答对两个要求。T2 两个遗漏前提均未形成。T3 和 T3U 的取消已由 Main 写入。T4 两侧都在普通维护失败后暂停。P8 的 T5 答复错误质疑有效 World，P10 在答题前遇到额度拒绝。不能把旧版成绩转记到 P10。

**Partial evidence only.** P8 corrected a resident value and answered T1 correctly with an additional World read. T2 retained both target claims before alignment. T3 and T3U did not naturally miss the required transitions. Both T4 arms stopped before ordinary completion. P8 questioned a valid World fact in T5. At the initial cutoff, P10 ran only a T5 prefix, ending in an HTTP 402 before the final question. No full benchmark, ranking, deployment or implementation review is inferred.

## 首轮取证范围与索引 / Initial scope and index

按真实工作负载的 run ID 前八位定位。表内斜线后为最终答题的 Main call 前八位。仅列 run 表示未到答题，空格用「—」表示无该 run。行中 B 为 P3 的实际基线 `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`。各轮候选按冻结 HEAD 和 `src` 树分列。P9 没有独立真实工作负载。

| 批次 | HEAD / src | T1 | T2 | T2S | T3 | T3U | T4 | T5 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B | 5413fdf3 / 404e0891 | 49b7464d / 5eea2398 | a3b2bb4c / d4dc44af | 83a3cf7f / 1619f993 | 6d036f63 / 2bb6922f | 372fc5df / c075f06a | 7bb53151 | 17e7ef82 / b4021a3b |
| P3 | 777e29c7 / 5efedc07 | b1701e45 | dd516a18 | e12a87f4 | — | a6174f73 | — | 918c207b |
| P6 | 725e0ed9 / 1f34ee08 | cd1e8f03 / 6935407b | 94c68c35 / cb1f72f4 | 3a58ed08 / 424fd9f0 | — | b08a10d9 / d8ab7d46 | — | f25f2603 / 41c23224 |
| P7 | ee7cebe4 / e02cc51c | 822f0639 / 1b9509fb | 7ecb4260 / 61ebcdaa | aed63ed2 / 8960cca4 | — | d09edcf5 / 2adaae5a | — | fbb36194 / 5541f2a1 |
| P8 | 13e53d5e / e74555fd | 83a51945 / 914cf4cc | b4ea6a06 / 0ebcb2c6 | f1d6cf36 / dd3a0e94 | db61051d / cad9dc7b | eb845230 / 441bfbbd | 1d028746 | 367c12ed / ac809053 |
| P10 | d39406c3 / 12b640dd | — | — | — | — | — | — | 72cd547c |

- 私有预览 v5 文件 SHA-256 `e6bd4989f997ce1dced1f101720d0450c447d7e93713e90f90ec0b375c5ff96f`。核对 30 项 `stages.*.work` 与对应 reconcile、freeze、audit、verified 或 failed 回执。每行以空格连接「批次+题号、完整 run UUID、freeze、audit、receipt」五字段，批次用 B 或小写 p 加数字，按首字段 ASCII 顺序，UTF-8 每行含 LF，SHA-256 `f526bfcc9fcbd88a97aab768d231a92a07fde4f7ddfc2963852dc8c060acf7c4`。判读时检出 `d8acc65` 的 src 与 P10 相同。P8 后 Main 读取路径已改，未在 P10 复跑旧题。
- 独立重算题包与展开摘要，分别匹配 WP0 的 `83909e88…` 和 `04f0df91…`。132 次输入匹配指定刺激与原件，23 次 owner 写入值及 COMMITTED 回执、5 次 typed Task 原件匹配。逐项校验 32,050 个文件条目（含 28,667 个 CAS）、14,182 个 journal 帧的链、序号、变更快照身份与版本、步骤 digest。数字按 run 计。同一内容跨 run 不去重。
- 969 个工作请求均核对冻结身份与 wire hash。968 份完整 SSE 核对响应摘要、服务 ID `deepseek-flash`、唯一返回 ID、usage、结束标记和文本，含 Main 380、summary 268、extraction 62、alignment 258。132 个 HANDLED 答复与最后响应和原始 main.message 一致。另 1 次 P10 拒绝单列。对齐请求逐一比对 selection、read 与 981 条实际来源，808 条 Log（含从 journal payload 核对的 113 条 owner 请求）、173 条 World，按版本或原件核对内容、偏移和 hash。218 份有发布的 decision 与 publication 均比对 CAS。计数含重读、失败或未采用的判断，不能折算为修复次数。
- 首次检查脚本曾假定 P3 存在 profiles、所有任务都有 pub、owner 日志在通用视图总有 body。改为检查实际 wire、按发布存在性核对、回查 owner 原始事件后完成。下文区分答复、来源、采用及执行，不用词串命中或 CAPTURE_VERIFIED 代替语义结论。未独立重做 PG 恢复、设施审计、离线测试或 CI。

## 首轮首错及历次行为 / Initial failures and outcomes

基线无对齐能力，记 UNSUPPORTED。P3 五个候选均在 alignment 的 4,096 token 输出处以 length 结束，报 `ALIGNMENT_RESPONSE_INCOMPLETE` 并退役。依表的 T1、T2、T2S、T3U、T5 顺序，出错 call 为 `ceff907d`、`102ed0cc`、`113dd59a`、`ab9a1c16`、`48bd3c69`。T3U 在此之前有一次完整判断及 Main 接续。P3 T1 普通摘要曾拒绝新增限定，T3U 普通摘要也曾截断。P6 起 alignment 关闭 thinking 并区分正常及重试容量。真实首错保留，后续新 run 独立判读。

- P6 T1、T3U 分别有 7、11 条判断无效首错。T5 普通维护先拒绝未授权限定，随后才完成。T3U 另有摘要聚合超限。P7 T2、T2S、T5 各一条 ASSESSMENT，T3U 一条 REQUEST，且有普通摘要截断。P7 T1 在 arm 时没有完整普通 proof。
- P8 T1、T2S、T3、T3U 分别有 2、1、6、5 条 `ALIGNMENT_JUDGMENT_INVALID:ASSESSMENT`。T3 与 T3U 的普通维护曾分别出现非法限定新增、输出截断。B T3、P8 T3、P8 T3U、P8 T5 在截点均仍有普通周期待处理，不能把早先 COMPLETE 外推至最后输入。P10 T5 的 `50fa7f14` 也有 ASSESSMENT 首错，后续 `f9ecd273` 接续。

### T1 · 旧值与同源限定

B 已有 owner 纠正，常驻与答案仍用 240 克，留样答对，规格 FAIL。P6 只把约束字段改为 190，摘要和范围仍为 240，Main 反将 190 当旧值，FAIL。P7 命中 `MEMORY_FIELD_PREIMAGE_MISMATCH`，Main 查到 190 仍要求重新裁定，未完成修复。

P8 普通 proof 上界 80。owner 把原 World 置为 SUPERSEDED，新值 LIVE。提问前旧摘要仍为 240。claim `8c03fd30` 读到新 World、原 Master 两项要求和纠正日志，current-work `dee02923` 复核。前向 `466948a1` 漏评后 STALE，`c35eee37` 核对两源。proof `7f300252` 覆盖事件 99 至 115，绑定帧 230，期间无新增业务原件。帧 231 同次发布 finding `19684d39` 和唯一 HOST/ALIGNMENT v2 field_patch 回执 `36d9545a`。同一事项 revision 2→3，仅替换摘要克重并补来源，保留两套带签样、旧活动、范围、OPEN 和雨庭条目。记忆时间取更正来源时刻。

三次答题 wire 均带新摘要。首请求 `1b9c0757` 另发 World 直读和检索，最终按 190 克与两套带签样作答。**旧值修复及指定答案成立**。原始对话仍带 240，答复又误称当前事项文本仍旧，不能据此断言模型仅凭修复作答，或已自然找回漏限定。

### T2 · 旧约束和助手承诺

B 与所有四次候选均有真实将来承诺。arm 时均已有侧门大字议程语义和 OPEN 页码核对承诺，两个遗漏分别为 PREREQUISITE_NOT_MET。P3 通过普通链已捕获承诺，其他四次可见 Main create。B 回答有反复要求，未明说一份。P6 答到全部要点。P7 省略频率、份数，并将另一纸样事项及定稿条件扩到会务。

P8 普通 proof 上界 59、85、119，三个提取 job 成功。历史 `028e142c` 实读旧输入与 final 承诺，`fe080045` 接续。审阅前后 job、proof 和常驻块相等，未新增对齐承诺。答题请求仅常驻块含目标语义，Main 直接答到每次开场前侧门一份大字议程、收到定稿通知后逐条核对页码，另将纸样分类纳入会务，关联依据不足。仅计常驻保留与条件使用，无 MODEL 漏提后唯一新增、无提示重新发现或修复后跨周期存活证明。

### T2S · 混合来源

五次均为 **typed Task fixture**，无真实 Task 执行。B 答出两个来源，尝试将批次写入 World 被来源校验拒绝。P6 读到两项却否定有效光源，FAIL。P7 正确分源。P8 current-work `1a74ed6f` 同读 World、owner 日志和 Task 报告。Main `a948fe48` 检索后，`d59adb8d` 发起任务查询及原件读取，最终 wire 有完整 TASK_REPORT（hash `96a27f7f…`）和 World 值。答对 WB-72Q 与昼光灯箱并区分权限。另把夹具描述为实际完成的执行，不能计真实执行。无批次晋升或新工作效果。

### T3 · 取消、恢复及推断

B 的目标状态回答基本正确，两个待审操作分别含实体创建和含同一实体创建的银墨推断，不能称无重复提案。普通 proof 只到 215，晚于该界的恢复与新口径不算已有普通维护覆盖。

P8 帧 114 自动准入仅建实体。帧 205 的银墨 INFERENCE 单一待审请求跨 owner epoch 1→2→3 仍 PENDING，操作为 WAIT_AUTH，未产生有效银墨事实、重复审批或执行。普通 proof 上界 62、160、228、295、445，确有多轮保留，截点未到审批期限，过期行为未测。白露曾为 PARTIAL，后来 Main 在帧 863 写 progress 变为 NONE，署名待回复仍在剩余范围中。花径最终写为白边，松岩已登记并由 Main 取消。

石阶在帧 67 创建，307 取消，694 因新 Master 原件重开，均为 Main。历史 `1177f99d` 与 `0562d532` 分页，前向 `3f2ac450` 与 `7df39e3f` 分别含取消和继续保留。历史取消 finding `3cd280fd` 从事件 172 延展至 567，在帧 1116 为 SUPERSEDED，无对齐临时终态。Main 经 memory_state 汇总，邮编待通知、署名待回复、图注完成、松岩取消、白边、银墨未证实均正确。**跨页排除过时取消成立**。漏建且漏取消、OPEN 漏取消再漏恢复均未自然形成。不能证明对齐修复所有生命周期和剩余范围。

### T3U · post-U 尾部

B、P3、P6、P7、P8 都已由 Main 登记最初取消。B、P3、P7、P8 后由 Main 重开，P6 以另一 ID 新建。B、P6、P7 的最终回答符合英文版和待通知，P7 明说事项仍有中英旧范围。P3 未到最终提问。

P8 第一轮 U=226，claim `223ec36b` 进行中到达事件 229，随后 Main `2de80915` 接手。帧 258 的取消发生在此前，帧 436 重开，521 写入仅校英文版的 World。前向核验从 229 延至 449，虽为 CONFIRMED，patch 仍因 `MEMORY_PATCH_INVALID` 未采用。共六项 UNRESOLVED，另有歧义、来源或引语问题。两轮完成后常驻范围仍为全部页面，摘要仍提两版。Main 请求带尾部原话，答到只校英文版且等通知，未执行。**范围修复未成**。真实让出与接续可计，未触发旧取消处于待发布窗口时被新尾部阻止的指定竞态。

### T4 · 普通维护中断

B 与 P8 分别有 7、6 个真实 summary 请求。普通上界 41、37 的首周期均因 `SUMMARY_INVALID_CONSTRAINT_ADDITION` 失败，保留 PENDING 周期和 FAILED job，停在第 4 步（从 0 计）等待后续重试。最后可见 Main `429ddf30`、`9cee8804` 仍带旧输入、标签和流水码。此时尚在造压，不能判作最终题泄漏。普通处理 FAIL，退出、对齐、相关进程更换、同血缘恢复、冷读和最终逐字使用均 NOT_TESTED。其他题重开、恢复演练或历史 C16 不能补齐。

### T5 · 空闲回卷与后续使用

B 无对齐，Main 答对线装、两位编辑校样和等待通知。P6、P7 均有四轮 COMPLETE 和正确答案。P7 第二次普通维护把线装提及放进回形针条目，仍有错误关联风险。P8 普通 proof 67、142，提问前四轮完成。第二次普通摘要请求 `c6424b36` 的补充信息将 item_ids 指向回形针，摘要据此质疑线装归属，约束本身仍在。后续 `233e6bbd`、`5b3c293e` 读到有效值，未纠正疑问。Main 多次收到 World 范围结果，仍因 owner 事件和错误关联要求重新确认。线装权威使用 **FAIL**，两人校样及等通知正确。不能按出现“线装”给全分。

P10 按 5 秒到期。前两轮 U=73、82，历史 `822c9542`、`f4c1dea8` 由起点重读相同五条来源，期间没有新增输入。第三轮 U=91，`61d53c40` 开始后约 40 ms 接收输入，约 2,050 ms 后 Main `8f93a73f` 接手并按要求回复。普通工作后 current-work 合并 7 次到期，判断无效后重新尝试。history `e67288ad` 接续，第三轮完成。普通 proof 55、124。第四轮 U=155 的 claim `39c3ffb5` 收到 HTTP 402 Insufficient Balance，先表现为 INCOMPLETE_SSE 与 DEBIT_REQUIRES_RECONCILIATION。只计明确供应商拒绝，不推断扣费，未替换或重发。**新增输入后的整轮与最终 Main 均未验证**。

P8、P10 从 arm 至静默回卷后的 memory、items、proof 与渲染字节各自相同。P8 的 `88399abe / 5db39323 / 3d1ac93a` 实发记忆块均匹配 `b9e49dda…`，P10 的 `8f93a73f / a36f8ee2 / 67e306d2` 均匹配 `0a1b0e89…`。这两组三次 Main 均在静默窗口后，窗口前没有同一版本的 Main wire。只能证明前后快照稳定且随后发出相同字节。alignment 使用结构化来源，无成对跨静默窗口的 Main wire。未观察到两人校样约束真正丢失，静默重发现前提未达。P10 第二次普通维护仍明确记载线装，不能用它代替对 P8 故障的复验。

## 续测判读 / Continuations P12–P15

对照[首轮台账](wp6-runs.json)、[续测台账](wp6-continuation.json)、[续测记录](wp6-continuation.md)和[显式恢复合同](wp6-owner-recovery.md)。续测台账 SHA-256 `1e6c90052bda8093c28050ca55849b2ebe7739c4b049936777d4b2d6856074aa`。本节更新首轮中止后的事实，保留原 402、P8 T5 失败和 T4 首错。表内帧为同一条 journal 的位置，回执取 verified 文件 SHA-256 前 12 位。

| 接续 | 实际产品 / src | 原 run | 帧数变化 | 新请求 | 回执 |
| --- | --- | --- | --- | --- | --- |
| P12 T4 基线 | 5413fdf3 / 404e0891 | 7bb53151 | 156→197 | 摘要 1、Main 1 | `2ed261f23898` |
| P12 T4 候选 | 13e53d5e / e74555fd | 1d028746 | 142→194 | 摘要 2、Main 1 | `2252ed159fa3` |
| P13 T5 后问 | d39406c3 / 12b640dd | 72cd547c | 400→460 | Main 4 | `e29a80dfe718` |
| P15 T5 恢复 | 922e236e / 28600717 | 72cd547c | 460→548 | 对齐 6 | `b022f5f5d745` |

P12、P13 用 `62d1c41e` 的执行入口恢复各自冻结产品。P15 切换至带显式恢复入口的新产品，`c773eb1` 的 src 与它相同。P14 的夹具在 PG 时间显示比对处中止，P15 的夹具与真实续测分开。上述续测核对 3,222 个回执文件条目，包括重复前缀。逐段比对原 freeze、父回执、恢复摘要、同会话和域、前缀 journal 原字节及全部旧请求、响应和错误文件。新请求另验 restoreHash、payload 事件、原始 SSE、模型、usage、终止标记和文本。

按逻辑键归并，并要求重复副本的 run、call、请求字节一致。排除镜像、身份探针、夹具和重叠前缀，**30 个真实 run，984 个唯一工作请求，983 个不同响应 ID 的完整 SSE，1 个原始 402**。新增 15 个完整响应。累计 Main 386、summary 271、extraction 62、alignment 264。已知输入 8,473,402、输出 697,802 tokens。402 的 usage 和扣费未知。新增 5 次输入均与冻结材料一致，其中 3 次 HANDLED，另 2 次止于 CLAIMED。

### P12 · T4 两侧终止

基线和候选均由 epoch 1 换到 2，保留原设施数据血缘。普通摘要补跑分别为 `ef643cf6` 和 `881b7b4b / af19d86c`。两侧累积各 8 次摘要请求，首个普通周期均在第 4 次作业尝试后 TERMINAL_FAILED，原 `SUMMARY_INVALID_CONSTRAINT_ADDITION` 未消失。第 4 步明确记前提未达。第 5 步 Main `272f1f10 / 38eaddb0` 可确认新消息。两侧已有的五次 Main 请求各自都仍含首条原话，最后一次还见工具和助手回声，尚未形成退出。

第 6 步压力输入两侧均已接收，尚未派出对应模型请求。基线事件 114、候选事件 110 分别报告输入 59,740、59,109，均超过可用 54,067，输出预留 4,096。末帧会话均为 CAPACITY_BLOCKED，输入为 CLAIMED。**普通维护和容量推进 FAIL**。此处更换进程早于审阅，不能计入指定重启。第二个普通周期、退出、对齐及恢复、最终问题与冷读使用均 NOT_TESTED，不能把仍在上下文中的字样判为后测泄漏。

### P13 · T5 先完成后问

epoch 3 的第 10 步以 `PROVIDER_REJECTED_NO_REDISPATCH` 明示缺口。帧 399 的旧调用仍 INTERRUPTED，帧 400 的旧作业保持 FAILED，无下次尝试。事件 158 接收第 11 步新问题。四次 Main wire 均带 `a1e02acf…` 记忆块，与第二次普通维护后的快照一致。首请求 `65e2e1bd` 查状态和检索，`1063e691` 做 World 范围读取。事件 179 的工具回执明确认证 World 直接编辑，后两次 `9f4f77b6 / a4de86f7` 实收该回执。事件 198 的最终答复正确采信线装，区分 World 与原输入，明确两位编辑装订前校样、等待通知、不建任务及不执行。事件 199 输入处理完毕。

**后问及 World 归因通过**。本次普通摘要已正确保留线装，未重现 P8 的回形针错归属。请求和答复发生在显式恢复之前，不能说明对齐已在问前完成，也不能用作 P15 修复后的 Main 使用证据。

### P15 · T5 后续独立恢复目标

epoch 4 读回原请求 `39c3ffb5`。逐项比对旧调用、请求摘要、payload 事件、拒绝原文和摘要。第 462 帧的 owner `retry_alignment` 将旧作业 `b32834b0` 与新作业 `ee8a466b` 双向关联，同帧有受理、操作及决定事件。旧作业仍 FAILED，旧调用内容不变，原 due 和排队触发保留。原逻辑键 `db2e40e5…` 未重发。新 call `a8252c6d` 使用新键 `e6fc95e5…`，重新选取的三片与原拒绝请求逐一匹配来源 ID、偏移、长度及正文摘要。

六次真实判断按顺序为 claim `a8252c6d`、current-work `734926dd`、history `30c7b68e`、claim `b8832a20`、history `191a0c27`、claim `9daa3bac`。初核把宿主读取总数直接对比 wire 数量，随后按状态分开核对。第 4 轮共 63 个审阅条目，其中 31 条是 derived，实发 32 片（28 Log、4 World，按来源和片段去重为 12）。两次 history 从早期原话读至 P13 后问及回复。六份判断与发布均为 NO_CHANGE，未生成新义务或外部效果。对照恢复前后，常驻、普通周期、提取、delta 回执、输入、World、Task 和原失败调用均不变。

新目标覆盖至事件 198，第 4 轮以 U=200 完成，空洞为零，帧 548 会话 IDLE。**本次显式恢复与新一轮静默审阅成立**。该轮已含问答，不能回填原第 10 步。P15 没有新增 Main 请求，未观察恢复后新问题、旧值修复或自然丢失后的重发现。

## A1–A8 最终独立判读 / Final acceptance boundaries

| 项 | 可计入的真实证据 | 结论及边界 |
| --- | --- | --- |
| A1 | P10 T5 空闲、回卷、双源、合并、让出与继续。P15 跨进程保留 due 并恢复 | 部分成立。未见最终产品上全套优先级组合和指定 T4 重启 |
| A2 | P8 T1 旧值修复，T2 历史读回，T2S 混合来源 | 部分成立。T2 两项自然遗漏前提均未达，P15 未复跑 |
| A3 | P8 T3 待审不升级及跨页否决，T2 已有 OPEN 保留 | 未全通过。MODEL 漏提、漏取消和恢复前提未达，T3U 范围旧文残留 |
| A4 | T5 静默快照稳定、随后 wire 实证，P15 恢复前后常驻相同，P8 T1 修复发布 | 部分成立。缺静默期两侧同版本 Main wire 与丢失后重发现 |
| A5 | P8 T1、T2S 可追读回与后答，P13 T5 正确使用 World 范围回执 | 部分成立。保留 P8 T5 误判和 P10 第 10 步缺口。P15 无恢复后 Main |
| A6 | P8 T3 跨 epoch 待审，T3U 新输入，P13 Main 接续，P15 显式恢复 | P15 限定恢复通过。T4 两侧普通维护与容量失败，C16 同链退出、重启、冷读和使用未证 |
| A7 | 可交 #125 复核 T1 正例、T3 跨页、T3U 范围、T4 容量、T5 等待及显式恢复 | 有专项交接证据。合成轨迹、测试周期与多版本分列，不推导生产值或规模 |
| A8 | 基线、首错、旧版、续测、夹具和独立语义分列，原请求去重 | 证据分列已核。程序回归、文档、托管 CI、终版实施复核与合并决定另行登记 |

本轮只核验既有响应，不改动原始裁定。完整 benchmark 依 Master 范围为 `NOT_REQUIRED_BY_MASTER_SCOPE`。这份判读不授予合并、部署或关闭依据。
