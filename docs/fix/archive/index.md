# 历史修复计划

[中文](index.md) | [English](index.en.md)

以下计划与证据保留原文件名、原语言、原始成绩、首次失败与正文内容，现行行为见[手册](../../README.md)，活动修复队列见[修复计划](../README.md)。早期阶段索引保留在 [README](README.md)。

## 2026-12-10 首轮有界归档（`#146` WP0）

以下组别均已逐项核实关闭且无外部源码/手册断链风险，由 `docs/fix/` 原样迁入本目录及 [evidence/](evidence/)（路径映射已同步至 `docs/migration-map.json`）：

| 组别 | 结束核实依据 | 计划与证据入口 |
| --- | --- | --- |
| `#10` | Issue `#10` `CLOSED (NOT_PLANNED)`；PR `#56`（`069b734c`）删除废弃 SwiftUI | [fix_20261019_issue10_删除废弃SwiftUI客户端.md](fix_20261019_issue10_删除废弃SwiftUI客户端.md) |
| `#27` | Issue `#27` `CLOSED (COMPLETED)`；PR `#55`（`468a9c37`）已合入 | [fix_20261018_issue27_按代码重写文档.md](fix_20261018_issue27_按代码重写文档.md) · [evidence/issue27-docs.md](evidence/issue27-docs.md) |
| `#58`–`#61` | Issues `#58`–`#61` `CLOSED (COMPLETED)`（PR `#68`/`#69`/`#75`/`#76`），Tauri 桌面线已由 `#79`（PR `#85`，`0bbb1108`）退役 | [issue58](fix_20261019_issue58_Tauri可行性验证.md) · [issue59](fix_20261020_issue59_原生通信与可靠同步.md) · [issue60](fix_20261020_issue60_最小桌面真实模型链路.md)（[EN](fix_20261020_issue60_最小桌面真实模型链路.en.md)） · [issue61](fix_20261021_issue61_PhaseUI现行规范.md)（[EN](fix_20261021_issue61_PhaseUI现行规范.en.md)） · 证据：[issue58](evidence/issue58-feasibility/) / [issue59](evidence/issue59-native-bridge/) / [issue60](evidence/issue60-desktop-live/) / [issue61](evidence/issue61-phaseui/) |
| `#62`–`#63` | Issues `#62`–`#63` `CLOSED (NOT_PLANNED)`，Tauri/PhaseUI 已由 `#79`（PR `#85`，`0bbb1108`）退役 | [issue62](fix_20261021_issue62_PhaseUI设计系统.md)（[EN](fix_20261021_issue62_PhaseUI设计系统.en.md)） · [issue63](fix_20261023_issue63_主对话与统一时间线.md)（[EN](fix_20261023_issue63_主对话与统一时间线.en.md)） · 证据：[issue62](evidence/issue62-phaseui/) / [issue63](evidence/issue63-conversation/) |
| `#103`–`#105` | Issues `#103`–`#105` `CLOSED (COMPLETED)`；PR `#107`（`9a8049a4`）、`#108`（`5aa5753a`）、`#109`（`cfc3ca6e`）已合入 | [issue103](fix_20261106_issue103_guidance.md)（[EN](fix_20261106_issue103_guidance.en.md)） · [issue104](fix_20261106_issue104_streaming.md)（[EN](fix_20261106_issue104_streaming.en.md)） · [issue105](fix_20261107_issue105_identity.md)（[EN](fix_20261107_issue105_identity.en.md)） · 证据：[issue103](evidence/issue103-guidance/) / [issue104](evidence/issue104-streaming/) / [issue105](evidence/issue105-identity/) |
| `#111`–`#114` | Issues `#111`–`#114` `CLOSED (COMPLETED)`；PR `#115`（`301d8a59`）、`#116`（`1efcc9f9`）、`#117`（`c94daf29`）已合入，`#111` 由 Master 在 `#119` 审计评论确认完成 | [issue111](fix_20261112_issue111_world_model_scope.md)（[EN](fix_20261112_issue111_world_model_scope.en.md)） · [issue112](fix_20261112_issue112_world.md)（[EN](fix_20261112_issue112_world.en.md)） · [issue113](fix_20261112_issue113_scope.md)（[EN](fix_20261112_issue113_scope.en.md)） · [issue114](fix_20261112_issue114_shared.md)（[EN](fix_20261112_issue114_shared.en.md)） · 证据：[issue111](evidence/issue111-world-model-scope/) / [issue112](evidence/issue112-world/) |
| `#120` | Issue `#120` `CLOSED (COMPLETED)`；PR `#133`（`6f3cd063`）已合入 | [issue120](fix_20261114_issue120_benchmark.md)（[EN](fix_20261114_issue120_benchmark.en.md)） |
| `#122` | Issue `#122` `CLOSED (COMPLETED)`（E2 技术验证收口）；PR `#135`/`#137`–`#140`/`#142`/`#143`/`#148`（`519a5d7c`）已合入 | [memory_baseline](fix_20261118_issue122_memory_baseline.md)（[EN](fix_20261118_issue122_memory_baseline.en.md)） · [stage_b](fix_20261118_issue122_stage_b.md)（[EN](fix_20261118_issue122_stage_b.en.md)） · [stage_c_prep](fix_20261123_issue122_stage_c_prep.md)（[EN](fix_20261123_issue122_stage_c_prep.en.md)） · [automation](fix_20261127_issue122_automation.md)（[EN](fix_20261127_issue122_automation.en.md)） · [native_comparison](fix_20261127_issue122_native_comparison.md)（[EN](fix_20261127_issue122_native_comparison.en.md)） · [native_workflows](fix_20261127_issue122_native_workflows.md)（[EN](fix_20261127_issue122_native_workflows.en.md)） · [test_data_cleanup](fix_20261127_issue122_test_data_cleanup.md)（[EN](fix_20261127_issue122_test_data_cleanup.en.md)） · [operator_comparison](fix_20261202_issue122_operator_comparison.md)（[EN](fix_20261202_issue122_operator_comparison.en.md)） · [memory_shell](fix_20261203_issue122_memory_shell.md)（[EN](fix_20261203_issue122_memory_shell.en.md)） · [native_maintenance](fix_20261203_issue122_native_maintenance.md)（[EN](fix_20261203_issue122_native_maintenance.en.md)） · [prok_native_batch](fix_20261203_issue122_prok_native_batch.md)（[EN](fix_20261203_issue122_prok_native_batch.en.md)） · [capability_workpackages](fix_20261204_issue122_capability_workpackages.md)（[EN](fix_20261204_issue122_capability_workpackages.en.md)） · [local_review](fix_20261204_issue122_local_review.md)（[EN](fix_20261204_issue122_local_review.en.md)） · [measurement](fix_20261204_issue122_measurement.md)（[EN](fix_20261204_issue122_measurement.en.md)） · [stage_d](fix_20261205_issue122_stage_d.md)（[EN](fix_20261205_issue122_stage_d.en.md)） · 证据：[capability](evidence/issue122-capability/) / [local-review](evidence/issue122-local-review/) / [native-comparison](evidence/issue122-native-comparison/) / [native-maintenance](evidence/issue122-native-maintenance/) / [native-workflows](evidence/issue122-native-workflows/) / [data-cleanup](evidence/issue122-data-cleanup.md) / [measurement-plan-review](evidence/issue122-measurement-plan-review.md) / [measurement-results](evidence/issue122-measurement-results.json) / [c16-candidate](evidence/issue122-c16-candidate.json) / [historical-reuse](evidence/issue122-historical-reuse.json) |
| `docs_rewrite` (2026-12-10) | PR `#149`（`def17d72`）已合入 `main` | [fix_20261210_docs_rewrite.md](fix_20261210_docs_rewrite.md)（[EN](fix_20261210_docs_rewrite.en.md)） · [evidence/docs-rewrite-20261210/](evidence/docs-rewrite-20261210/) |

## 早期归档（2026-09-28 至 2026-10-18）

| 日期 | 计划 |
| --- | --- |
| 2026-09-28 | [world_model管理与统一设置生效](fix_20260928_world_model管理与统一设置生效.md) |
| 2026-09-28 | [world_model部署与效果验证](fix_20260928_world_model部署与效果验证.md) |
| 2026-09-29 | [task_scheduler任务复用与多次执行](fix_20260929_task_scheduler任务复用与多次执行.md) |
| 2026-09-29 | [world_model属性中文说明](fix_20260929_world_model属性中文说明.md) |
| 2026-09-29 | [流式输出与思考过程显示计划](fix_20260929_流式输出与思考过程显示计划.md) |
| 2026-10-02 | [独立回归与安全渲染](fix_20261002_独立回归与安全渲染.md) |
| 2026-10-05 | [issue1_当前活动展示计划](fix_20261005_issue1_当前活动展示计划.md) |
| 2026-10-05 | [issue2_上下文容量与记忆分离计划](fix_20261005_issue2_上下文容量与记忆分离计划.md) |
| 2026-10-06 | [issue3_记忆来源与承诺证据修复](fix_20261006_issue3_记忆来源与承诺证据修复.md) |
| 2026-10-06 | [issue4_失败记忆提取恢复与结果对账](fix_20261006_issue4_失败记忆提取恢复与结果对账.md) |
| 2026-10-08 | [issue5_设置提取证据与历史原文投影](fix_20261008_issue5_设置提取证据与历史原文投影.md) |
| 2026-10-10 | [issue8_Core新版协议与独立服务计划](fix_20261010_issue8_Core新版协议与独立服务计划.md) |
| 2026-10-10 | [issue8_全量文档与实现对齐](fix_20261010_issue8_全量文档与实现对齐.md) |
| 2026-10-11 | [issue19_模型有界重试与提取恢复简化](fix_20261011_issue19_模型有界重试与提取恢复简化.md) |
| 2026-10-11 | [issue20_统一测试入口与GitHubActions](fix_20261011_issue20_统一测试入口与GitHubActions.md) |
| 2026-10-12 | [issue16_18_Scope与未知结果裁定](fix_20261012_issue16_18_Scope与未知结果裁定.md) |
| 2026-10-12 | [issue17_授权粒度与批准并记住](fix_20261012_issue17_授权粒度与批准并记住.md) |
| 2026-10-12 | [issue21_28_记忆检索与旧输入有界退出](fix_20261012_issue21_28_记忆检索与旧输入有界退出.md) |
| 2026-10-12 | [issue9_轻量增量同步与通知已读](fix_20261012_issue9_轻量增量同步与通知已读.md) |
| 2026-10-12 | [当前实现文档重写](fix_20261012_当前实现文档重写.md) |
| 2026-10-13 | [issue10_PR2a原生连接底座](fix_20261013_issue10_PR2a原生连接底座.md) |
| 2026-10-13 | [issue10_PR2b聊天与导航](fix_20261013_issue10_PR2b聊天与导航.md) |
| 2026-10-13 | [issue10_PR2c日常管理](fix_20261013_issue10_PR2c日常管理.md) |
| 2026-10-13 | [issue10_macOS原生客户端与旧入口退役](fix_20261013_issue10_macOS原生客户端与旧入口退役.md) |
| 2026-10-13 | [pr38_39_复核修订](fix_20261013_pr38_39_复核修订.md) |
| 2026-10-14 | [issue10_PR3原生联合验收与旧入口退役](fix_20261014_issue10_PR3原生联合验收与旧入口退役.md) |
| 2026-10-16 | [issue23_Core主会话定时唤醒](fix_20261016_issue23_Core主会话定时唤醒.md) |
| 2026-10-17 | [Core入口与门禁收敛](fix_20261017_Core入口与门禁收敛.md) |
| 2026-10-17 | [issue22_服务端主动送达](fix_20261017_issue22_服务端主动送达.md) |
| 2026-10-17 | [issue24_存储性能与追加路径](fix_20261017_issue24_存储性能与追加路径.md) |
| 2026-10-17 | [issue25_模块拆分与状态机校验](fix_20261017_issue25_模块拆分与状态机校验.md) |
| 2026-10-17 | [issue34_process_recovery](fix_20261017_issue34_process_recovery.md) |
| 2026-10-18 | [issue26_提示词分节重写](fix_20261018_issue26_提示词分节重写.md) |

关联的运行摘要与验证记录保存在 [evidence](evidence/)。
