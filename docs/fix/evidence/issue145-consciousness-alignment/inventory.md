# #145 计划盘点 / Planning inventory

2026-12-12 · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · 基线 / baseline `5413fdf3d8eeece6455829e7b60c5a8a15b872d8`.

[中文计划](../../fix_20261212_issue145_consciousness_alignment.md) · [English plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [实时需求快照 / Live issue snapshot](issue-snapshot.md) · [本轮验证 / Planning verification](planning-verification.md)

本轮只静态读取源码、测试与已提交证据。没有运行产品、模型、benchmark、数据库或访问私有归档。表中的缺口是静态合同差距，不是已经执行的失败案例。 / This is static inspection of source, tests and committed receipts. No product, model, benchmark or database was run and no private archive was accessed. Gaps below are contract findings, not executed failures.

## 正常调用及差距 / Normal calls and gaps

| 入口 / Entry | 已有合同及 #145 工作 / Existing contract and #145 work |
| --- | --- |
| `api-v1.ts:startServer` → `App.pump` → `host.drain` → `maintainIfNeeded` | 服务已有 300ms pump，不能把 pump 频率当对齐周期。`memory-maintenance.ts:memoryDue` 无新 `input.handled` 即返回 false；当前按轮数/增量年龄/pressure 的普通维护不是固定对齐。Add independent durable due accounting before busy execution gates; execute only at safe boundaries. |
| `host.ts`, `host-context.ts`, `main-loop.ts` | `maintenance` promise 参与 drain、退出及 close；Main 在批次边界让出。新的对齐须共享互斥所有权、分段 checkpoint 和进程 epoch，不能另起写者。Shared single-writer ownership and persisted segment yields are required; in-memory promises alone do not prove restart safety. |
| `memory-sources.ts` | typed `SourceRef` 绑定 domain/genesis、源 ID/revision、journal boundary 和 payload hash；`sourceRangeCursor`/`listSources` 固定上界并按 Log sequence/ID 或 World ID 分页；`readSource` 按原件读取，保留 derived/withdrawn/missing/corrupt 状态。Reuse authenticated source reads; list metadata is not a semantic read receipt. |
| `maintenance-supplements.ts:createMaintenanceSupplements` | 当前根据 delta、OPEN item 的不可变起点与 receipt lineage、相关 Task/World entity 建立范围。能回读已有事项的旧来源，但无 item、无 entity、无新提示的全旧片段没有独立入口。Add current-session full-history rotation, independent of summary themes/keywords; keep the existing supplements for priority reads. |
| `memory-sources.ts:logSourceDocument` | 原始 Master input、assistant final reply、Task result/feedback 等有 typed 身份；user projection 指向输入原件，host/tool 中间 projection 不能当独立事实。主会话历史不能只列 `input.accepted` 而丢失模型作出的承诺。Include final assistant replies with MODEL authority, authenticated Task originals and explicitly classified unsupported/derived rows. |
| `memory-state.ts:applyMemoryDelta` / `sourceFor` | 当前仅接受同一 Main loop 的 CLAIMED inputs；稳定 create ID、receipt 幂等、当前 target revision、newer source、terminal/unknown-effect/Task guards 已有。#145 不能直接用旧 event 调用或伪造 CLAIMED。Extend this same pipeline with a host-only frozen historical source context and shared staged mutation builder; preserve active-batch enforcement for Main tools. |
| `memory-state.ts:adoptMaintenanceAuthority` | 这是明确 Master 控制决定的路径，使用现在时间和 decision event 更新活动；不是无新指令的历史修复入口。Do not reuse it to stamp audits as fresh activity or to invent Master approval. |
| `summary-authority.ts`, `summary.ts`, `memory-summary.ts` | 当前 summary authority policy v5，认证原话/约束，旧 v4 unfinished plan 依保留原件 replan。summary checkpoint、supplement revalidation、STALE 已有。Retain this boundary; new alignment policy must not revive legacy permission paths. |
| `maintenance-cycle.ts`, `maintenance-recovery.ts`, `memory-extraction.ts`, `settings.ts` | `freezeCycle`、stage candidates、`withCyclePublication`、原文 proof、recovery 已有；owner 目前为 CompactionJob/SettingsApplication。对齐须显式新增 owner/kind 及 recovery 校验，不能将空 delta 的普通 job 当全历史审计，也不能扩大 raw-exit proof。 |
| `world-admission.ts`, `world.ts`, `world-recall.ts` | World admission 与当前有效性、撤回/替代、候选分流独立。对齐宿主可读有效事实及分别标记的候选，写入仍走 Main 独立准入；Task default/strict 无 World 能力。 |
| `settings.ts` runtime hash、`host.ts` config validation | 普通维护环境配置有验证及 hash。增加周期配置的正值验证、持久生效版本/时间及下一到期；不把普通最小维护间隔拿来充当 #145 周期。 |
| `diagnostics.ts`, `maintenance-diagnostics.ts`, API service/router | 当前 diagnostics v3，维护只读投影能区分 unknown/error。新增版本显式表示 due/coalesce、范围、读回、判断、修复和恢复；查询不得创建任务或补写状态。 |
| `src/contracts/contracts.schema.json`, generated `contracts.ts` | 新增调度/游标/owner/候选依赖必须首先有 schema 和恢复兼容性，再生成类型。Existing records without alignment metadata remain legacy/unknown, not already audited. |

## 已知前置证据 / Prerequisite evidence

#144 PR #184 合并基线已由调度会话确认，当前工作树 HEAD 与其一致；其 final CI `48920766938`（Linux 1648 pass / 2 platform skips，macOS 913 pass）是前置回执，不是 #145 测试。 / The coordinator supplied #144's merge/closeout and final CI receipt; local HEAD matches the merge. These are prerequisite results, not #145 execution evidence.

已查阅 [#144 独立复核](../issue144-world-log-recall/implementation-review.md)、[原真实结果](../issue144-world-log-recall/live-verification.md)、[2 次 summary authority 验证](../issue144-world-log-recall/authority-live.md)。原 142 次请求属于各自冻结版本；2 次新增请求仅 summary 真实，Main 与 extraction 为 fixture。其金额正则首次 FAIL 和同响应复核保持原样。C2 格式偏差、D/E 对部分搜索和来源不可得的措辞不能被 #145 复用为成功证据。

The original 142 requests and two later summary requests remain bound to their separate frozen builds. The latter used fixture Main and extraction, so they establish neither real Main use nor complete alignment. Retain original failures and same-answer adjudication without dispatching old requests again.

| 前置后续项 / Prior follow-up | #145 处置 / Disposition |
| --- | --- |
| R2-2：一条 superseded World 引用使整个原始消息失去约束授权 | 在 WP3/WP4 测“同源旧值被替代、其他旧约束仍有效”的字段级权威分解。若影响双向修复必须在 #145 限定路径修；不做全库策略重写。Test partial supersession; repair the shared path only where #145 needs it. |
| R2-3：Settings 新主题释义要求逐字引用 | 保留可见失败与独立 Settings 生效合同，覆盖失败不永久阻塞新限制；一般释义能力不是本轮自动扩展。Keep explicit failure and Settings progress; broad paraphrase policy remains separate. |
| R2-4：required supplement 不可得最终停止自动重试 | 对齐显式 BLOCKED/重试/修复恢复回执，未读范围不可丢弃。不取消故障保护，不因周期反复重发。Preserve incomplete ranges and a recoverable fault, rather than a due-trigger retry storm. |
| R5-1：legacy 非 exhausted owner 原件不可得可能等间隔无终态通知 | WP4 纳入未耗尽 legacy 恢复 fixture。若阻碍对齐进度或故障可观察性，局部修复；保留旧原件与 v5 replan。Test non-exhausted legacy recovery; no permission rollback. |
| F4：World 重建/全页扫描、Log 每页过滤等性能 | 记录代表性分页/让出结果，不能削掉覆盖；只修导致无进展或交互失去边界的本轮缺陷。大规模性能矩阵交 #125/#130。 |
| F5：World ref journal 变化、自动 recall 关键词等 | 不以整个 ref 或审阅时间变化认定语义变化；全历史对齐绕过关键词触发，Main 泛化 recall 不自动扩 scope。 |

## 历史轨迹来源 / Historical trajectory sources

[#122 原工作包 §3](../../archive/fix_20261204_issue122_capability_workpackages.en.md) 固定 M2/M3/M5/M6/C16 的能力边界；[#147 archive analysis](../issue147-maintenance-cycle/history-analysis.md) 区分混合 job 数、真实故障和未完成窗口。#145 WP0 必须在隔离只读材料中解析可用的实际轨迹与首次结果，记录原冻结 hash、适用断言、缺失归档。没有在本计划轮打开私有档案；不得宣称已复现或具备新成绩。

The applicable historical concepts are M2 (corrections/lifecycles), M3 (authority through repeated maintenance), M5 (obligations/restart/effects), M6 (source authority and retraction), and C16 (one lineage, two ordinary cycles, actual raw exit, OS process replacement and later original-source use). WP0 must map actual accessible artifacts before execution. Historical scores remain report-only; unavailable evidence is explicitly missing.
