# 修复计划

主线文档重写（2026-12-10，PR #148 合并后）：[按当前代码重写主线文档计划](fix_20261210_docs_rewrite.md) · [English](fix_20261210_docs_rewrite.en.md) · [计划复核记录](evidence/docs-rewrite-20261210/plan-review.md) · [实施复核记录](evidence/docs-rewrite-20261210/implementation-review.md)。

当前 #122 入口：[能力工作包计划](fix_20261204_issue122_capability_workpackages.md)。Master 已接受阶段 A，授权完成阶段 B；见[阶段 B 候选](evidence/issue122-capability/stage-b.md)及[阶段 A 回执](evidence/issue122-capability/stage-a-review.md)。下文旧状态为历史记录。

本轮 #122 以“原生执行与独立评分简化计划”为唯一实施入口；Master 已批准实施，真实配对已完成，合并待 Master 终审。下列旧 #122 计划及其“继续执行”描述仅作为历史保留。

[#122 原生执行与独立评分简化计划](fix_20261204_issue122_measurement.md)及[英文版](fix_20261204_issue122_measurement.en.md)：无预算硬限制、费用仅粗估。配对 `22ce3086-e082-4eec-b8cb-2b34fec11f4f`，原始评分 `8b9194e5-d284-42e8-97a9-e5c71af9ec8a`，两臂均 3/3 PASS；benchmark 实现复核 PASS_PENDING_CI，最终回执见候选 PR。

[#122 本机 Claude Code 复核与正式对照续接](fix_20261204_issue122_local_review.md) · [English](fix_20261204_issue122_local_review.en.md)：沿用现有 PR，局部修复后直接真实测试，完成后交 Master 终审。

> **2026-10-30：** 当前客户端重建依据为 [TUI 临时实施参考 v1.7](../tui/implementation-reference.md) 及其第 11 节的六个功能批次和 #84 终验。#82/#83/#84 已全文重写，另建四个分批 issue；领取工作以新正文为准。旧 #62—#67 GUI 工作保持冻结；#79—#81 属已完成业务基线。下表保留历史计划及当时状态，不沿旧 Tauri 页面或回滚前 #82 的方案继续实施。

[#122 原生记忆 Shell 范围修复](fix_20261203_issue122_memory_shell.md)及[英文计划](fix_20261203_issue122_memory_shell.en.md)已通过独立计划复核，接续完成候选验证、真实评分和 PR/CI，随后交 Master 终审。

[#122 原生维护完成回执修复](fix_20261203_issue122_native_maintenance.md)及[英文计划](fix_20261203_issue122_native_maintenance.en.md)保留 v6–v8 实现、复核及真实 smoke 首错，后续范围调整使用上方独立计划。

[#122 ProkBot 原生多工具响应方案](fix_20261203_issue122_prok_native_batch.md)与[英文版](fix_20261203_issue122_prok_native_batch.en.md)已获独立网页 Claude 的计划复核通过，覆盖 56,000 阈值下的原生实测条件。

[#122 重复评测、可用门槛与基线对比](fix_20261202_issue122_operator_comparison.md) 的[英文计划](fix_20261202_issue122_operator_comparison.en.md)已通过独立复核。

[#122 原生系统对照实验](fix_20261127_issue122_native_comparison.md) 已取得 pi 加 pi-hermes-memory 和 Secretary 的真实三问结果。ProkBot 已完成本地原生压缩与重连验证，真实三问仍待实测。[执行与评分记录](evidence/issue122-native-comparison/record.md)

前序 [#122 原生对照工作流准备](fix_20261127_issue122_native_workflows.md) 提交 Master 检查。

当前计划记录范围、方案、复核意见与验证结果；已结束计划及其证据保存在[归档](archive/index.md)，按原版本追溯。

| Issue | 计划 | 状态 |
| --- | --- | --- |
| agile 005 | [实施计划](fix_20261108start_敏捷迭代专题/005-实施计划.md) · [English](fix_20261108start_敏捷迭代专题/005-implementation-plan.en.md) · [操作与验证](fix_20261108start_敏捷迭代专题/005-操作与验证.md) · [提示词盘点](fix_20261108start_敏捷迭代专题/005-提示词盘点.md) | Master 已批准；实现、CI 与同一 Claude 会话终审进行中 |
| #111 | [World / Scope 总计划（中文）](fix_20261112_issue111_world_model_scope.md) · [English](fix_20261112_issue111_world_model_scope.en.md) · [交接与历史档案](evidence/issue111-world-model-scope/README.md) | 完整 R5 总计划；子项分别维护执行计划；系列真实记忆验收留待全部完成后在 agile 进行 |
| #112 | [World 实施计划（中文）](fix_20261112_issue112_world.md) · [English](fix_20261112_issue112_world.en.md) · [验收记录](evidence/issue112-world/acceptance.md) | [PR #115](https://github.com/ExplodeCode6324/Secretary/pull/115) 已合并；隔离后端验证与 main CI 通过；系列真实验收后置 |
| #113 | [Scope 导入执行计划（中文）](fix_20261112_issue113_scope.md) · [English](fix_20261112_issue113_scope.en.md) | 待实施；精确授权、原子 Scope 创建及独立环境报告轮次 |
| #114 | [Shared 执行计划（中文）](fix_20261112_issue114_shared.md) · [English](fix_20261112_issue114_shared.en.md) | 待实施；默认虚拟 Shared、持久任务目录及路径可见性 |
| #105 | [稳定标题、固定轮次与导航（中文）](fix_20261107_issue105_identity.md) · [English](fix_20261107_issue105_identity.en.md) | R2 Claude Opus 5.5 Extra 计划复核 PASS；非阻塞细化已纳入；[复核记录](evidence/issue105-identity/plan-review.md)；实施待 Master 批准 |
| #82 | [终端双入口计划（中文）](fix_20261030_issue82_terminal.md) · [English](fix_20261030_issue82_terminal.en.md) | R3 Claude Opus 5.5 Extra 三轮计划复核 PASS；[复核记录](evidence/issue82-rebuild/plan-review.md)；实施待 Master 批准 |
| #81 | [附件闭环（中文）](fix_20261023_issue81_附件闭环.md) · [English](fix_20261023_issue81_附件闭环.en.md) | R3；协调已批准实施，Claude Opus 5.5 Extra 三轮计划复核 PASS；[复核记录](evidence/issue81-attachments/plan-review.md)，[实施证据](evidence/issue81-attachments/implementation-review.md)；待准确 HEAD 复核与 CI |
| #80 | [回复终态与推理预览（中文）](fix_20261023_issue80_回复终态与推理预览.md) · [English](fix_20261023_issue80_回复终态与推理预览.en.md) | 已合并；[PR #86 最终记录](https://github.com/ExplodeCode6324/Secretary/pull/86#issuecomment-6368012380)，[main CI 通过](https://github.com/ExplodeCode6324/Secretary/actions/runs/39976324062) |
| #79 | [Tauri 退役（中文）](fix_20261023_issue79_Tauri退役.md) · [English](fix_20261023_issue79_Tauri退役.en.md) | 已合并；[PR #85 最终记录](https://github.com/ExplodeCode6324/Secretary/pull/85#issuecomment-6364909080)，[main CI 通过](https://github.com/ExplodeCode6324/Secretary/actions/runs/39952748532) |
| #63 | [主对话与统一时间线（中文）](fix_20261023_issue63_主对话与统一时间线.md) · [English](fix_20261023_issue63_主对话与统一时间线.en.md) | Master 已批准 R2 修订；实施与验证中，随后同一 Claude 会话复核及 PR/CI |
| #62 | [PhaseUI 设计系统（中文）](fix_20261021_issue62_PhaseUI设计系统.md) · [English](fix_20261021_issue62_PhaseUI设计系统.en.md) | R2 中英文计划；Claude Opus 5.5 Extra 三轮复核 PASS，实施待 Master 批准 |
| #61 | [PhaseUI 现行规范（中文）](fix_20261021_issue61_PhaseUI现行规范.md) · [English](fix_20261021_issue61_PhaseUI现行规范.en.md) | R1 已批准；文档整合完成，待 Master 终审 |
| #59 | [原生通信与可靠同步](fix_20261020_issue59_原生通信与可靠同步.md) | PR #69；实现完成，R2 并发修订验证中 |
| #58 | [Tauri 可行性验证](fix_20261019_issue58_Tauri可行性验证.md) | Master 已授权，Mac 实施与验收中；Linux 暂缓且不阻塞 |
| #27 | [按代码重写文档](fix_20261018_issue27_按代码重写文档.md) | PR #55 已合并，main CI 通过 |
| #10 | [删除废弃 SwiftUI 客户端](fix_20261019_issue10_删除废弃SwiftUI客户端.md) | 计划复核通过，实施与验证中 |

既有 Core 计划在本目录全量保留。自 2026-11-08 起，敏捷迭代计划统一放在本目录下的 `docs/fix/fix_20261108start_敏捷迭代专题/`；入口为[文档收敛与敏捷基线](fix_20261108start_敏捷迭代专题/001-文档收敛与敏捷基线.md)及其 [English](fix_20261108start_敏捷迭代专题/001-document-consolidation-and-agile-baseline.en.md)。当前行为以[现行手册](../README.md)为准。



## 每轮交付怎样归档

常规计划沿用 `fix_YYYYMMDD_issue编号_主题.md`，英文版同名加 `.en.md`。配套材料放 `evidence/issue编号-主题/`；同一议题有多轮时沿用主题并标明日期或轮次。敏捷计划及其材料沿用敏捷专题目录和三位编号。中文方案链接英文版及本轮记录，记录链接回方案。

| 每轮材料 | 至少写清 |
| --- | --- |
| 方案及验收标准 | 目标、范围、基线、正常入口、可观察的通过条件、实施授权 |
| 构建记录 | 实际修改、关键决策、偏差、实现版本与 PR |
| 测试证据 | 版本、环境、命令、预期与实际、首次失败、复测、未测项、CI 或归档回执 |
| 复核结论 | 轮次、审查人和范围、意见与处置、准确 HEAD、Master 决定及合并后 CI |

可按规模写成同一文件的具名小节，或分为关联文件。仅交方案的轮次注明构建和测试尚未执行。原始私有材料按既有规则留存，在这里放脱敏结果与可追溯的版本或回执。历史文件保留原名。
