# Secretary

[English](README.md) | [日本語](README.ja.md) | [Français](README.fr.md) | [中文](README.zh-CN.md)

Secretary 是面向 Master 的持续个人助理。Core 负责维护唯一主会话、工作记忆与 World 事实，调度执行 Agent 或登记程序完成任务，并通过本机 Core API v1、原生终端客户端（TUI）、定时唤醒与主动推送持续协作。项目基于固定版本的 Pi v0.87.0，配套基准评测仓库见 [secretary-benchmark](https://github.com/ExplodeCode6324/secretary-benchmark)。

## 快速开始

需要 Node.js ≥22.19、npm 和 Python 3。World 事实持久化在本地 journal 与 CAS，历史日志检索使用 PostgreSQL。

```sh
git submodule update --init --recursive
npm ci
node --import tsx src/pi_secretary/src/core-cli.ts start
node --import tsx src/pi_secretary/src/core-cli.ts status
node --import tsx src/pi_secretary/src/tui-cli.ts
node --import tsx src/pi_secretary/src/core-cli.ts stop
```

以上命令默认使用 fixture 模型与 `.demo-data` 数据目录在后台启动本机 Core，并用原生 TUI 连接。根目录的 `npm start`、`npm stop`、`npm run core`、`npm run tui` 固定路由至 `scripts/agile.mjs` 管理的持久敏捷 live 实例（`data/core`），见[敏捷实例说明](docs/agile-attention/README.md)。真实模型、PostgreSQL 配置、备份与管理见[运行手册](docs/operations.md)，开发检查运行 `npm run verify`（含 PostgreSQL 配置见[开发验证](docs/operations.md#开发验证)）。

## 文档

- [架构](docs/architecture.md)：模块职责、启动顺序、并发与存储边界。
- [数据流](docs/data-flow.md)：输入、任务、记忆维护、设置与通知主路径。
- [系统不变量](docs/invariants.md)：宿主代码与测试强制维护的约束。
- [记忆与提示词](docs/memory-and-prompts.md)：请求组装、工作记忆、原文退出、容量配置与待修缺陷。
- [World 记忆](docs/world-memory.md)：journal+CAS 事实存储、审批提交、角色画像与自动召回。
- [Core API v1](docs/api/v1/README.md)：客户端命令、查询、增量同步、指导与附件合同。
- [终端运行与验证](docs/tui/run-and-test.md)：原生 macOS TUI 的启动、交互与验证（历史设计见 [TUI 需求](docs/tui/requirements-and-backend-plan.md)）。
- [文档目录](docs/README.md)：字段参考、数据库说明、测试套件与历史归档。

## 开发路线

Core 已交付独立生命周期、Core API v1、可靠增量同步、Scope 导入与 Shared 工作区、Task `default|strict` 模式与 OS 沙箱 World 隔离、分层有来源 World 记忆准入与版本安全撤销、精确授权与未知结果裁定、模型重试、日志检索与原文退出、执行中指导、定时唤醒、主动推送及原生 TUI；`#122` 探索性基准验证与 `#146` 已完成。

后续规划按以下四个阶段推进：

1. **完善记忆体系**：按 [#119](https://github.com/ExplodeCode6324/Secretary/issues/119) 串行完成有效上下文容量计量与热路径优化（`#123`）、条件诊断与事项/承诺终态修复（`#124`）、普通维护闭环与原文退出可靠性（`#147`）、World 与原始日志双源召回（`#144`）、Consciousness 固定周期双向对齐（`#145`）、Task 逐项结果核验（`#129`）及带来源研究闭环（`#127`），经 `#125` 联调与 `#126` G0–G4 首版验收收口。
2. **完善外围脚手架（外部 Agent 接入）**：推进外部编码 Agent 通过 PROGRAM 接入与原生会话接续（`#128`），以及 `#130` 中按需领取的托管执行器适配器扩展。
3. **Benchmark 基准测试与定向优化**：依托独立评测仓库 [secretary-benchmark](https://github.com/ExplodeCode6324/secretary-benchmark) 开展基准测试（测量修复与受控复测）并根据评测结果持续定向优化。该任务为长期工作，在前置任务完成后可与其他任务并行推进。
4. **开始 Portable 设备的构建**：在前述阶段完成后解冻设备线（`#6`、`#11`–`#13`），推进 Portable 设备身份、可靠观测闭环、事件消费与远程工具执行。

其余未领取的扩展项与后续架构演进统一登记在 [#130](https://github.com/ExplodeCode6324/Secretary/issues/130)。Tauri/Svelte 与 SwiftUI 客户端均已退役。
