# 文档

本目录维护 Secretary Core 与原生 TUI 的现行技术文档。开始部署或开发请先阅读[运行手册](operations.md)与[终端运行与验证](tui/run-and-test.md)；基准评测设施位于独立仓库 [secretary-benchmark](https://github.com/ExplodeCode6324/secretary-benchmark)，当前串行修复队列见 [#119](https://github.com/ExplodeCode6324/Secretary/issues/119)。

项目首页 `README*.md` 保留多语入口，其余现行技术、运行、API、数据模型与子目录文档统一采用中文源文档加 `docs/en/` 英文生成副本的双语维护方式。

| 文档 | 内容 |
| --- | --- |
| [运行手册](operations.md) | 安装、启停、真实模型与数据库配置、备份、排障和开发验证 |
| [架构](architecture.md) | 模块职责、启动顺序、并发模型、存储提交与已知限制 |
| [数据流](data-flow.md) | 对话、任务执行、[IETF RFC 研究](data-flow.md#ietf-rfc-研究)、记忆维护、设置生效与通知同步 |
| [系统不变量](invariants.md) | 持久化、授权、恢复与来源约束及对应测试入口 |
| [记忆与提示词](memory-and-prompts.md) | 主/任务提示词、工作记忆、原文退出、容量预算与待修缺陷 |
| [World 记忆](world-memory.md) | World 事实存储、审批提交、画像与自动召回、升级恢复 |
| [数据库参考](database.md) | PostgreSQL `mem` 日志检索表与归档 `wm` 历史表定义 |
| [Core API v1](api/v1/README.md) | 本机认证、命令回执、分页查询、增量同步、指导与 Scope 导入 |
| [服务端推送](api/v1/push.md) | 推送目标、凭据配置、免打扰、重试与状态查询 |
| [本地图片附件](api/v1/attachments.md) | 图片导入、视觉预算、驻留规则与撤回流程 |
| [终端运行与验证](tui/run-and-test.md) | 原生 macOS TUI 的启动、命令、阅读交互与测试入口 |
| [敏捷实例说明](agile-attention/README.md) | 唯一持久敏捷实例的目录约定与启停入口 |

## 源码、参考与历史资料

- **运行源码**：Core 与 TUI 实现位于 [src/pi_secretary](../src/pi_secretary/src/app.ts)，固定 Pi 子模块位于 [src/pi_resource](../src/pi_resource/README.md)。
- **生成参考与公开合同**：[内部字段索引](data/README.md)由运行时 JSON Schema 自动生成；公开接口合同见 [schema](api/v1/schema.json)、[操作表](api/v1/operations.json) 与 [OpenAPI](api/v1/openapi.json)。
- **测试目录**：[测试总览](../test_case/README.md)、[离线回归](../test_case/offline/README.md)、[真实模型验证](../test_case/online/README.md) 与 [历史报告](../test_case/reports/README.md)。
- **历史设计、验收与修复记录**：[修复计划](fix/README.md)、[历史计划归档](fix/archive/index.md)、[旧客户端退役记录](frontend/README.md)、[TUI 临时实施参考](tui/implementation-reference.md)、[TUI 需求与后端改造依据](tui/requirements-and-backend-plan.md)、[TUI API 使用清单](tui/api-coverage.md)、[API 验证](api/v1/verification.md)、[同步验收](api/v1/issue9-verification.md) 与 [BrainStorm](BrainStorm_Baseline_v3.md)。产品后续规划见[项目 README](../README.md#开发路线)。
