# 离线回归

从仓库根目录执行 `npm run verify`，依次运行 TypeScript 类型检查、文档与多语言检查，以及全部 `test_case/offline/**/*.test.ts`。需要 Node.js ≥22.19、Python 3、固定 Pi 子模块与 npm 依赖。

## 套件总览

| 套件目录 | 覆盖范围 |
| --- | --- |
| `runtime/`、`audit/` | Core 主循环、壳层执行、任务复用、留存归档、指令、记忆与审计回归 |
| `issue2/`、`issue3/`、`issue5/`、`issue21/`、`issue28/` | 容量预算、记忆来源与承诺、设置提取、日志检索与原文投影退出 |
| `issue8/`、`issue9/`、`issue16/`、`issue17/`、`issue18/`、`issue19/`、`issue20/` | Core API v1、增量同步、Scope、授权与记忆规则、未知效果裁定、模型重试、文档检查 |
| `issue22/`、`issue23/`、`issue24/`、`issue25/`、`issue34/` | 服务端推送、定时唤醒、Store 存储与传输、状态机校验、进程生命周期恢复 |
| `issue10/`、`issue63/`、`issue80/`、`issue81/`、`issue82/`、`issue83/`、`issue84/`、`issue91/`、`issue92/`、`issue93/`、`issue94/`、`issue103/`、`issue104/`、`issue105/`、`issue106/`、`tui-visual/` | 回复终态与推理预览、附件闭环、原生 TUI 交互/浏览/事项/取消/交付/流式/稳定身份/执行指导与视觉回归 |
| `issue112/`、`issue113/`、`issue114/` | journal+CAS World 存储与召回、Scope 导入原子事务、Shared 工作区投影 |
| `agile-diagnostics/`、`agile-diagnostics-ci/` | 敏捷实例只读诊断与 CI 校验 |
| `benchmark/` | 隔离 benchmark 控制器、checkpoint/restore、恢复与归档离线验证 |
| `issue124/` | 前置条件分类与有界落盘、有来源事项/承诺权威、当前轮增量、崩溃恢复重放与只读诊断 |
| `issue147/` | 完整维护、来源退出、历史回执兼容、Settings 保护、诊断与显式修复 |
| `issue145/` | 固定周期、双向来源审阅、前向证据、有来源修复、恢复、四水位与 v4 只读诊断 |

## PostgreSQL 与环境要求

- PostgreSQL 场景通过 [helpers/postgres.ts](helpers/postgres.ts) 读取 `SECRETARY_TEST_DATABASE_URL`，为每个场景创建并清理独立的 `secretary_test_` 数据库（测试角色需要 `CREATEDB` 权限）。本地未配置该变量时自动跳过，Linux CI 强制执行。
- `benchmark/` 离线套件要求安装 PostgreSQL 18 完整服务端工具（`initdb`、`pg_ctl`、`pg_dump`、`pg_restore`），使用自建临时集群，不依赖 `SECRETARY_TEST_DATABASE_URL`。

定向命令、遗留测试库清理与 CI 配置见[运行手册：开发验证](../../docs/operations.md#开发验证)。历史探针归档在 [historical/offline](../historical/offline/README.md)。

## issue147 完整维护周期

`node --import tsx --test --test-concurrency=1 test_case/offline/issue147/*.test.ts` 运行来源证明、诊断、历史分类、16/20 条约束原子替换、Settings 原文保留、崩溃恢复及显式修复的离线用例。首次失败、复测和真实模型验收状态见[实施记录](../../docs/fix/evidence/issue147-maintenance-cycle/implementation.md)。

## issue145 固定周期对齐

从非部署检出根目录运行专项离线套件。

```sh
npx tsx --test --test-concurrency=1 test_case/offline/issue145/*.test.ts
```

`wp4-watermarks-pg.test.ts` 需要自有隔离 PostgreSQL，运行前按上文配置 `SECRETARY_TEST_DATABASE_URL`。检查跳过项，未配置的 SQL 场景不计通过。该套件使用合成模型响应和受控时间，含真实自有进程恢复与独立 PostgreSQL 边界验证。首错、复验和相关回归清单见 [WP4](../../docs/fix/evidence/issue145-consciousness-alignment/wp4.md) 与 [WP5 API](../../docs/fix/evidence/issue145-consciousness-alignment/wp5-api.md)。
