# #8 × Core #125 · D9 一次自然退出和继续工作

2026-12-15 HKT · R2 · [R1](fix_20261215_issue8_exit.md) · [English](fix_20261215_issue8_exit_r2.en.md) · [D9 主计划](fix_20261215_issue8_window.md)的增量草案，待独立复核。仅替换主计划中要求重复退出、两源皆退出及其等价的条件，并补足续作证据。本稿不授权实发、合并或部署。

## 决定与首错

Master 保留唯一共同窗 200000。**每臂至少一次可复核的自然原文退出，并在此后成功处理独立新输入。** 重复次数只观察。S cold 按既有投影退出集合，W4 按原两条指定来源。互不借证，不要求两臂退出同一条。能力题、记忆得分、严格候选充分性和其余准入门保持。

- S 基线为 secretary-core `codex/benchmark8-p9-window@82e1eaa8013c8f6b2c736ed65b91878970ac6af3`，C 指 `test_case/online/issue125/`。B 基线为 secretary-benchmark `codex/issue8-p9-feedback@fc4d562acec4bbc17d9f07191840737a31deca58`，M 指 `test_case/online/benchmark/measurement/`，F 指 M 下的 `formal/`。两仓目标 main。行号对应这两份源树，B 尚须按主计划切换 P8 锁。
- S 首轮 `issue8-fixed-200000-v1` 模拟 cold 完成，进程退出码 0，FIXTURE_ONLY，22 次禁上游调用，同域两次启动，无缺口、失败、未完成或阻断，最小余量 74764。普通周期上界 37、81、105。帧 176 唯一 normal crop 从 125493 降至 81582，3 个输入原文退出共用上界 37。旧准入按不同上界计 1，**W_CORE_CAPACITY 失败**。严格候选 0/4 和 targets_met=0 保留。
- 脱敏链显示随后五次 Main 未重驻这三条原 ID。181 仅收原轮。独立新输入在 264 非空 stop，267 收尾。同域重启后的新问在 277 搜索、286 读取、295 非空 stop、298 收尾。脚本结果仅能展示流程。原冻结 configuration `dccc631dfbffc998e470a83d9bb8bf075c6446d950d0c18d8e6a5a36309e5020`，closed `63518d0c70ec4eed5b35c27d719e6626b89b5bbb0376559e35974e660d7ee531`，两次 report `60faa97cf7e0bbba59207f74ff29470990aafa3762a5e49c1bf8e20134246aa0`。原件与结论永久保留，不套用新门追认。

## 共同判据

1. 只取本次停域封存后可从原生事件、逐笔请求/响应与同会话身份重建的证据。先证明原用户输入以原身份和正文出现，再证明合法维护实际使其退出后续 Main。只有维护完成、体积下降、摘要请求、摘要中出现某值、覆盖或重启都不足以推出退出。按原生事件与请求次序核验，不能用墙钟或自报计数代替。逐来源记录候选、窗口内是否触发、原文在场、退出、重启、续作与缺口。多个合格者按最早生效调用再按固定来源顺序取证，同一事件移除多条只计一次事件。另列原始条数、不同上界/归档数和重复次数。
2. 对合格来源，从退出生效直到续作完成，包括其间的同域重启，逐 Main 核原用户输入未重新驻留。若 cold 续作早于重启，仍独立检查重启首个 Main 和原定收尾。检索工具按调用 ID 和回执合法带回内容可单列；摘要、复制、指针、检索命中、原始驻留分别记录。保留首个观察点的既有原文/片段和泄漏检查。同文字符串不能单独证明原 ID 回驻或退出，来源有歧义则未决。严禁借新会话、重置、人工压缩、删记录、跨域拼接或在重启后才首次退出。
3. 至少一笔**退出已生效后才接收**的独立新输入，须能关联至同域同会话的对应 Main、正常终态和非空用户可见答复。原轮后续调用、工具返回本身、路由 BOUND、HTTP 成功、只有空白或推理、单独空 stop、截断、旧回复复用、跨步错配、未收尾均不计。保持原定全部请求和收尾要求。续作只证明能继续工作，不判答案语义，不改变计分。
4. 两段均须独立完成并有可核验的观测。另一来源仍在场或第二次未触发允许如实记录，缺证、矛盾、失败维护仍按原规则拒绝。零合格退出或无有效续作属于前置条件未满足，证据不明列未决，均不得选窗。未触发单列，实际尝试后失败单列。没有摘要时既有 ROLE_GAP 仍适用。

## S cold 的落点

- C `selection.ts:67–76,214–260` 去掉 distinct upper ≥2；B F `host/core.ts:93–110,145–184` 分别核模拟和真实 cold，后一处另有长度 ≥2。由 C 导出一个纯判据。checkCapacity 直接调用，liveCold 的 stoppedReader 脚本也从同一 S 锁导入同一函数并调用，禁止复制另一套布尔逻辑。独立核对非空见证与重建的退出、前后请求、周期和完整去重上界集合一致。无见证时仍能生成失败报告，不因改门丢弃原始观测。模拟仅 FIXTURE_ONLY，真实仍须 REVIEW_REQUIRED、live、对应选择回执、批次、变体和身份。保留启动、缺口、压力正余量、阻断恢复和唯一后继各自原校验。
- C `report.ts:267–475,572–651,711–761,797–862,1017–1053,1252–1266` 与 `cold.ts:17–44` 沿用 rawTransition 原文判据、COMMITTED 有效裁剪、已处理和已覆盖来源、索引就绪、同会话相邻 Main 的 resident_input_ids、输入位置和实际正文重建，拒绝重复、空洞、伪上界和错链。复用 `worker.ts:445–486` 既有 input/reply、接受事件、输入哈希、调用 ID，按日志核新输入晚于退出、HANDLED、持久模型调用和线上解析一致、最终非空 stop。重启后的既定新问也能作为独立新输入，允许先检索再回答。无需两笔成功。保留 `cold.ts:222–309` 候选、答案和泄漏判据。
- C `plan.ts:332–349,432–438` 建议用 `issue8-fixed-200000-v2` 唯一标记新规则，沿现有矩阵、`control.ts`、配置哈希和选择回执绑定。无旧标签兼容或静默默认。同步 `integration.test.ts:564,602–603,672–708` 等断言。产品逻辑、Pi、工作负载、模型与公告、预算、历史回放保持。

### R2 对首次投影问题的核实与处置

- C `report.ts:399–475` 先跳过仍在 window_input_ids 的输入，随后才用 exits.some(id) 去重。首次正常保留、后续 crop 才移除可达，首次保留不会占位。另一个假设是首次有效裁剪已排除该 ID、下一 Main 的原 ID 却仍在、后续裁剪又成功移除。对此须区分产品与报告。S `src/pi_secretary/src/input-projection.ts:120–156,205–230,486–526,558–565,656–685` 对本工作负载已处理、真实覆盖、未撤回的 MASTER 原输入，把本次覆盖减去保留/保护集合后沿回执祖先累积，后续投影持续排除。另见同目录 `context-assembly.ts:102–179`、`context-projection.ts:531–561,618–648`。在该有效投影链内，原 ID 回驻与此约束冲突。若仅有副本使 rawTransition 的 absent 为假，下一次 prior 已无原 ID，副本后来消失不能补成原文退出。不将此论证外推到未覆盖、未生效、其他生产者或旧格式记录。
- 报告确有“首行无论 rawExit 真伪均占位、缺相邻 Main 静默跳过”的局限。仅在新策略 cold 旁路重建候选，沿用同一帧/作业、覆盖、原文及相邻请求证明，无需修改能力评分所用的旧 projection.exits、actualBoundaries 或历史读者。逐次核实际新提交的裁剪和相应投影，忽略后续沿用同一回执的无关状态帧。保留原 ID、未退出、缺 prior/next、无法绑定等记为对应候选的状态或证据缺口，禁止以未决条目占据该 ID 的成功位置。只对已证实的有效退出按 ID 去重。另报新门合格事件与去重上界，本门不依赖旧首行。无关候选缺口不得追加到全局 gap 或单独否决另一完整见证。选中见证链有缺口则无效，封存完整性等原有失败仍拒绝。
- 定向测试含可达正例“首次保留在 window，下一次真实移除”、辅助候选缺邻居但另一证据完整、合成扫描序列“未决观测随后出现独立合法证据”。后者只测去重，不声称原 ID 能在有效移除后合法复活。负例含仅副本消失、原 ID 回驻、仅缺相邻 Main、重复回执冒充新裁剪。不得由这些辅助状态提高 0/4。

## B 未评分 W4 的落点

- F `schedule/window.ts:187–232` 两个既定 cut.source 构成唯一候选集。每臂至少一条在 **重启前 phase=exit 的首个 Main 最迟已生效**，同条在 phase=restart 的首个 Main 仍退出。固定保留两段各自 cut.following 的首笔观测。它们是 source、tool，与重启后的两个 followup 分开。P 第一段来源可在第二段才合法退出，未延长共同 exit 截止。24 条来源中其余 22 条只观察。不得把甲的退出和乙的重启缺席相拼。
- F `host/audit.ts:416–494` 建议用单一 W 专用函数（可放 `host/exit.ts`）生成逐来源观测、明确缺口和新门结论，供 auditArm 严格及诊断复算。同一函数对两臂都从已核 wireAudit.calls 中，按冻结步骤与 phase 双重匹配，取 role=main 且 phase=exit 的最小 seq 为 E，取 phase=restart 的对应最小 seq 为 R。各臂独立编号，均核 E < 同域恢复步骤 < R 的实际动作顺序，步骤号与 wire 序号分别比较。两点缺失、错绑、冲突则未决。S 两个 auditPoint.first 与 P 两个 origin.seq 分别对齐 E、R。合格来源的 S 自然转换 after 或 P 有效 adopted 必须 ≤ E，且 E、R 两点原文均退出。不得用各自 cut.following 的 seq 或 exit 同轮后续 Main 代替 E。旧 life.pressure 和两段旧 rawExit 可留作原两源观测并明确标注，禁作第二道否决。以下独立条件须显式保留，避免直接删旧布尔量造成漏验。
- S 的 F `secretary/lifecycle.ts:76–176` 原先要求两个 exit 均 natural，`host/audit.ts:433–464` 又要求 exit/restart 四点全 EXITED。仍核四点恰好覆盖两目标 × 两阶段，均可解、同域恢复、两段各 12/12、当时帧完整、上界递增且周期不同、ordinary.coverage=observed、unresolved=0、ordinary.distinct 至少二、resetConforms、每个机会 WITHIN。递增上界、不同周期和 ordinary.distinct 仅核维护覆盖，允许零或一次裁剪跨两个周期，退出下限另核。仅合格来源要求 exit 为 EXITED、natural、有效 cycle、OBSERVED_ELIGIBLE，restart 为 EXITED。复用 M `v3/lifecycle/exit.ts:267–318,331–496`、`v3/secretary/evidence.ts:22–83`、F `secretary/originals.ts:42–199` 核相邻调用、previous_call_id、exited_input_ids 与自然转换。不得全局放宽片段或检索分析。
- P 的 F `prokbot/observations.ts:82–164` 原先要求两段各自首个后随前都已采用，`host/audit.ts:467–486` 又要求两条重启及 origin 均无原文。保留 historyBound、两 cut 各 completed、两机会、两段 memory.boundaries 各 12/12 无缺失、唯一恢复证明、两次 origin 都对两来源完整绑定。基于 `prokbot/origins.ts:27–173`、`prokbot/audit.ts:224–269`、M `v3/native/archives.ts:130–251` 核同一原用户 ID 和正文、真实摘要响应、顺序归档、有效移除前缀、先前 Main 在场及后续明确采用。archive.complete 仍必需，空集不构成退出。合格来源必须位于有效 row.sources，排除 retained，采用不晚于共同截止，两观察点均无该原文且 postRestartRawPresent=false。明确拆开 `host/audit.ts:474–484` 中原联合否决。对 E、R 各一张 origin，逐条确认两条指定来源均有唯一 bound 行且均不在 unbound。仅对同一合格来源核两个 point.raw 都不含它且它的 postRestartRawPresent=false。另一条为 raw 或 postRestartRawPresent=true 时照记，不能否决完整见证。不得对无关来源扩大 unbound 否决范围。两版 P 同判，原版切换条件不变。
- F `host/audit.ts:120–328` 与 `wire.ts:155–243` 仅有路由、调用和 finish 字符串不够。两个重启后 followup 的不同步骤仍都要有 Main，其中至少一个满足共同续作证明。按实际 step、输入、请求、响应摘要、原生消息 ID 和结束状态逐一回连。S 的 F `secretary/witness.ts:46–91` 原 reply 限 probe，W4 为普通 input，提取或另写窄校验，保留每步恰好一条独立映射的最终 Main 非空 stop 与持久回复一致的要求。零条或多条时该步均不能作证，禁止任选一条。P 按 F `prokbot/session.ts:197–205,251–273`、`prokbot/observations.ts:275–301`、M `v3/native/prokbot.ts:268–284`、M 同级 `prokbot/run_daemon.py:2666–2676,2722–2734` 核原生 SendToUser 非空参数、工具成功、当轮 ack/messages 与新 transcript send-message 同一条、正常 idle 且无终止失败。允许已证实对外答复后的空收尾。脚本重复同文也须按身份和顺序绑定。
- 保留 34/34 动作、29/29 路由、真实工具、角色、七档诊断、逐笔正余量和同域停启。F `host/window.ts:300–399,474–495` 严格复算，`host/diagnostic-window.ts:112–137,159–285` 完成臂复用同一问题清单，未完成仍失败，诊断无选窗权。核 `host/gate.ts:181–215`、`host/diagnostic-core.ts:100–127`、`host/campaign.ts` 后继只认同策略证据。保留 `host/isolation.ts:615–620` 隔离、禁止重发和仅未发槽。F `secretary/witness.ts:282–332,376–393`、`prokbot/observations.ts:402–485` 的 R08 M1/M2、正式来源充分性，`grading/source.ts:146`、`grading/analysis.ts:397–404` 的滚动分层与计分均不改。

### R2 双臂共用截止的对照测试

在其余独立条件满足且续作有效时，用同一组相对顺序断言 S 的 after 和 P 的 adopted。甲在第一段首个后随仍驻留，到 E 恰好生效且 R 仍缺席，乙在 E、R 均 bound 且仍在场，两臂均应通过。将生效点移至 E 后同轮第二个 Main，即使 R 已缺席两臂均拒绝。分别替换为 E 时甲缺席、R 时仅乙缺席，或另一指定来源 unbound，或唯一候选续作出现两条冲突的 S 最终答复，均不得通过。保留相同结论的严格与诊断复算。

## 冻结与验收

1. 复核后先做 S 新头、新配置、新标签新域模拟 cold、双禁两次只读报告和准入，留首错。通过后才按主计划同步 B 的 `sut/secretary-v3`、`sut.v3.lock.json`、M `v3/source.ts`、F `host/core.ts` 和 `examples/formal/{window,core-matrix,item-1}.json`。核 F `host/work.ts` 与 `schedule/batch.ts:419–429` 的源码、配置、cold、policy、证据摘要贯通。独立新冻，不改 P8、旧 128000 回放、拒发对照、旧 HEALTHY_CAPACITY_OVERFLOW 或 500000 分析边界。
2. 两仓 npm run check、S npm run docs:check 及主计划相关定向测试。正例覆盖一次、两次、同裁剪多来源、两臂不同合格源、P 延后采用、合法检索、首个续作失败但另一个证据齐且无独立故障。反例覆盖零次、重复伪证、仅非指定源、迟到、重启才退出、回驻、混源、无效归档/受保护尾部、缺帧、任一段 11/12、少周期、超时、零余量、仅空响应、旧消息串用、错步、无工具成功回执、终止失败、错锁和旧封存。分别测报告、模拟/真实读者、严格/诊断和后继拒绝路径。
3. 通过后才按主计划在相同材料新域无凭据 H6 回环，核两版 P 与成对运行，双禁复算，FIXTURE_ONLY 无 selection。未达门保留 FAIL/INCOMPLETE，不筛选种子、换窗、追加负载或补发。仅在原授权与新冻结均具备后走真实 W、真实 cold、九项 R-Core 和正式后继。分别报告未测、完成、可判、能力结果及故障。送审只含脱敏证据，保留首错，更新中英文现行说明与索引。回滚仅撤本次工具和锁。

[Core 复核处置和验证](evidence/issue125-integration/d9-s-exit.md)
