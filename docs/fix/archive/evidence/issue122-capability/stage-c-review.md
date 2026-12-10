# Issue #122 阶段 C 最终复核回执

2026-12-05。**阶段 C（C1/C2/C3）已完成交付并通过本机 Claude Code 独立复核，交 Master 终审。** 本回执取代阶段候选记录中的“待 R3”状态，不修改已审核候选内容。

## 准确审核对象

| 仓库 | 分支 / 目标 | 已复核提交 |
| --- | --- | --- |
| Core | codex/issue122-scope-audit → main | c0a141ae767b805da90b432efaed1a9191891cf0 |
| benchmark | codex/issue122-stage-b → main | 21e900b4ba435a033aff99938ffaec4cd3cd7a86 |

本轮为本地候选和本地 pull request 送审材料，无远端 PR、推送、合并或部署。本回执在复核后登记，不属于上述候选提交。完整记录见[阶段 C](stage-c.md)（[English](stage-c.en.md)）、[C2](c2/README.md)和[C3](c3/README.md)。

## 完整覆盖与未完成

48 个 A1 条目全部有题目、动作/效果、机制观察或治理去向，覆盖 M1–M6、C01–C16 与 R/X 分轨。当前 135 个观察项为 127 题、1 动作、2 纯效果、5 纯机制；36 个隔离分支，36 条独立评分控制。

这不代表产品能力通过：D 适配、E 实测和 F 分析未执行。R01/M1-02 保留弱源/UNRESOLVED 缺口；数据和题包均为 development-exposed，不称 held-out。裁判与工作模型仍属 DeepSeek Flash；独立账户/路由/上下文和跨模型出题修订不能保证消除同族偏差。

## 独立复核与验证

Claude Opus 5.5：R1、R2 CHANGES_REQUIRED；原作者会话修订后 R3 **PASS_PENDING_CI，本地数据/文档门禁无需 CI**。R3 无阻塞项。未来若发布远端 PR，按该 PR 的 CI 与合并流程办理。

- Hermes C1/C3 均显式使用 OpenCode Go DeepSeek。C2 由独立 Antigravity Gemini 执行，全部 128 个题目/动作提示实质改写、全部观察项有追溯，符合 Master 的非 DeepSeek 独立修订与去特征化要求。
- 修订解决来源与时点推断、提示泄底、词法误判、探针预热、动作接口、合法常驻与上下文退出冲突、效果控制及 E1 见证缺口。
- R3 独立复跑：C2 **8259/0**、C3 **1426/0**、定向回归 **157/0**。调度复跑一致。
- 复核快照 **138/138** 文件全部匹配；B1、B2 和 C1 与首轮保持一致。调度在最终登记时再次逐项核验。
- diff、本地化和相对链接检查通过。全量 docs:check 仍有 **213 个既有错误，新增 0**，不宣称全量检查通过。
- 首次失败、各轮复核、原候选及修订前私有快照完整保留。私有原文、题目、答案、fixture 身份及全量 SHA-256 清单仍在私有位置。

## 固定实验设计与待 Master 决定

- E2：三原生系统共用一个工作模型组，三次全新初态重复，**324 branch-run / 1215 观察**。
- E1：六个代表分支 × 三臂 × 一次，**18 run / 84 观察**，不计入 E2。
- 36 条控制不进入目标输入。负载三档、比较块顺序、题位/边界、fixture 身份、仅正文资源可见性均已固定。
- Master 终审包含单一工作模型组、上述规模与子集、fixture 和资源可见性，以及是否授权后续 D1–D4。当前授权止于阶段 C。

## D2 交接与证据限制

ProkBot 非流式通道、pi 的 X 轨读取/容量/进程内转录轮换，以及 Secretary/ProkBot 原生轮换均仍需 D2 适配；不可用应明确记 UNADAPTED。旧 runner 不消费本清单，D4 可执行候选尚未冻结。

R3 两项非阻塞交接意见必须保留：重放分支若发生目标自主写入，应按实际情况记录为未计分观察，不假定账本仍为种子状态；目标在显式动作题之前根据已给授权自主写入时，也要记录时序，不能忽略该行为。这些是后续 D2 的观察要求，不是本阶段已执行的结果。

Reviewer 本轮聚焦 R2→R3 差异、动作接口/效果/超时策略、运行计划/分母、任务效果项/控制与回归；未逐项重读所有未变题目。较早复核对部分长负载和 X 条目依赖校验器与来源映射，未深读全部 A1 私有原件；不夸大证据强度。

## English receipt

Stage C (C1/C2/C3) is delivered and independently accepted by local Claude Code R3, PASS_PENDING_CI with no CI required for this local data/docs gate. Exact reviewed commits are above; this post-review receipt does not alter them. All 138 snapshot hashes matched again at final delivery; B1/B2/C1 remain unchanged. C2 8259/0, C3 1426/0 and regression157/0 were independently rerun. Full documentation checks retain the identical 213 baseline errors, zero new errors.

Non-DeepSeek Gemini independently revised all 128 question/action prompts, with trace for all 135 observations; Hermes used OpenCode Go DeepSeek. This reduces author/respondent coupling, not a guarantee of no family bias. Fixed design: 36 branches, E2 324 runs/1215 observations, E1 18 runs/84 observations, 36 segregated controls. All 48 capability entries have dispositions, not product PASS; weak-source and native-adapter gaps remain explicit.

R3's two nonblocking D2 notes require observing autonomous writes in replay branches and writes before the explicit action prompt; never assume seeded ledger state or ignore timing. Remaining D dependencies, same-family judge and review coverage limits are retained. Master final acceptance and any subsequent D authorization remain separate. No experiment, remote PR, merge, deployment or issue closure occurred.
