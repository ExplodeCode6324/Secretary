# 测试目录

| 目录 | 用途 |
| --- | --- |
| [offline](offline/README.md) | 合成模型、临时 Store、本机进程、TUI 与隔离 PostgreSQL 离线回归 |
| [online](online/README.md) | 显式真实模型调用、工具产物、记忆连续性与历史实测脚本 |
| [reports](reports/README.md) | 按日期和版本保存的脱敏历史报告 |
| [historical/offline](historical/offline/README.md) | 早期版本的接口与负载探针 |

从仓库根目录运行 `npm run verify` 执行全量离线验证，环境与 CI 说明见[运行手册：开发验证](../docs/operations.md#开发验证)。

## 测试分类与独立基准仓库

本项目按变更类型选择验证范围：

- **程序正确性（correctness）**：功能逻辑、协议、持久化、恢复与 TUI 改动，运行相关 `test_case/offline/` 回归与 `npm run verify`。
- **记忆体系性能（memory benchmark）**：记忆检索、维护、容量与上下文改动，在独立基准评测仓库 [secretary-benchmark](https://github.com/ExplodeCode6324/secretary-benchmark) 运行受控评测并补充相关离线回归；跨两类的改动两者都测。

本仓库内的 [test_case/online/benchmark](online/benchmark/README.md) 保留 `#120`/`#121` 阶段建立的隔离设施与历史命令说明；通用 benchmark runner、跨系统对照与后续受控复测（benchmark `#7`/`#8`）统一维护在 [secretary-benchmark](https://github.com/ExplodeCode6324/secretary-benchmark)。

## Issue #144 双源召回定向验证

[离线回归](offline/issue144/)覆盖来源范围、原件、权限、真实 PostgreSQL 词法检索、Main 冻结请求和维护恢复。使用专用测试 PostgreSQL 运行涉及 SQL 的用例，检查报告中的跳过数。[定向在线验证](online/README.md#issue-144-双源召回定向验证)另外核查真实模型调用中的原件、实际请求、语义运用和维护发布。完整 benchmark 本轮不作为门槛。

## Issue #145 固定周期对齐定向验证

[离线回归](offline/README.md#issue145-固定周期对齐)覆盖调度、前向校验、合法修复、进程恢复、与普通周期隔离及 v4 诊断。[定向在线计划](online/README.md#issue-145-固定周期对齐定向验证)另行验证自然遗漏、实际原件与后续 Main 使用。按 Master 批准范围，完整 benchmark 为 `NOT_REQUIRED_BY_MASTER_SCOPE`。

## 运行隔离约定

- 离线测试与 benchmark 均使用独立临时目录和独立测试数据库，禁止连接唯一持久敏捷实例的数据目录、凭据或数据库集群。
- `SECRETARY_TEST_DATABASE_URL` 仅指向专用测试 PostgreSQL，不得指向敏捷集群。
- 公开报告保留完整用例分母、首次失败与复测记录，所有原始凭据和私有轨迹留在受控私有目录（如 `.local/`）。
