# 真实模型验证

本目录保存需要真实模型 API 调用的显式验证脚本（不随 `npm test` 运行）。执行时须使用独立隔离目录与本地私有凭据，不得指向唯一持久敏捷实例。

## 基准评测仓库

长期的记忆基准评测、跨系统对照（Secretary / `pi + pi-hermes-memory` / ProkBot）与受控复测统一维护在独立仓库 [secretary-benchmark](https://github.com/ExplodeCode6324/secretary-benchmark)。本目录下的 [benchmark CLI 说明](benchmark/README.md) 保留 `#120`/`#121` 阶段建立的隔离设施与历史命令参考。

## API v1 场景脚本

配置含独立 `main`/`task` 密钥的私有凭据文件后手动运行：

```sh
export SECRETARY_MODE=live
export SECRETARY_MAIN_PROVIDER=deepseek
export SECRETARY_MAIN_MODEL='<主模型>'
export SECRETARY_TASK_PROVIDER=deepseek
export SECRETARY_TASK_MODEL='<任务模型>'
export SECRETARY_CREDENTIALS_FILE='<私有凭据文件>'
node --import tsx test_case/online/test-api-v1-live.ts --self-check
node --import tsx test_case/online/test-api-v1-live.ts --live --scenario memory-restart --evidence '<新建私有目录>'
```

| 脚本 / 场景 | 验证内容 | 默认上限 |
| --- | --- | --- |
| `test-api-v1-live.ts`（默认） | 主会话、任务、设置、整理与重启 | 12 次 HTTP、15 分钟 |
| `--scenario task-chain` | 同任务两轮执行与父执行身份 | 12 次、10 分钟 |
| `--scenario memory-restart` | 真实整理、进程重启与同域回忆 | 12 次、10 分钟 |
| `test-api-v1-artifacts-live.ts` | 工具写入、四件 CAS 产物下载与独立重算核验 | 12 次、10 分钟 |

上述脚本支持 `--self-check`（零模型调用验证正负对照）；`test-api-v1-live.ts` 另支持 `--memory-settings-only` 与 `--retry-compaction-from`。

## Issue #147 定向维护验证

从非部署检出的仓库根目录运行 [test-issue147-live.ts](test-issue147-live.ts)。先准备 PostgreSQL 服务端工具（`initdb`、`pg_ctl`、`pg_dump`）与本地 `.local/issue147` 目录。使用未设置 `SECRETARY_*`、`PG*` 或 `*_API_KEY` 环境变量的 shell。

```sh
mkdir -p .local/issue147
node --import tsx test_case/online/test-issue147-live.ts --describe
node --import tsx test_case/online/test-issue147-live.ts --prepare r147-prepare1
```

`--describe` 输出源码与语料冻结摘要、模型目录限制和实际预算。`--prepare <run>` 通过生产适配器连接本地 SSE 夹具，核对四个场景的请求打包与观察条件。准备阶段不读取测试凭据，也不向模型提供方派发。准备编号必须唯一。

调度者核对准备回执、源码冻结与剩余预算后，才使用 `--live <run> <preparation>`。该命令要求新运行编号和同一源码与语料冻结下的完整准备回执。真实运行使用 `.local/test-credentials/` 中独立的测试凭据，目录权限为 `0700`、文件为 `0600`。

```sh
node --import tsx test_case/online/test-issue147-live.ts --live r147-live1 r147-prepare1
```

四个场景分别检验普通整理与原文实际退出、终态更新与并行维护、Settings 生效与提取恢复，以及成功结果落盘后的重启复用。Main、摘要与提取采用 65,536 token 的生效窗口，每个场景最多观察 45 分钟。跨运行持久台账统一计入各角色请求和重试，每场景上限 24 次，合计上限 96 次。结果不明的派发仍计入额度，暂停继续发送并保留台账供对账。

脚本启动自有 PostgreSQL，为每个场景创建独立数据库，并保留数据库转储与首错证据。所有运行使用独立数据域，敏捷实例保留在原有数据域。准备结果与真实模型验收状态见[实施记录](../../docs/fix/evidence/issue147-maintenance-cycle/implementation.md)。

## Issue #144 双源召回定向验证

在非部署检出的仓库根目录运行 [test-issue144-live.ts](test-issue144-live.ts)。使用干净环境，确保 `initdb`、`pg_ctl`、`pg_dump` 与 `pg_restore` 可从 PATH 调用，并准备本地实体 `.local/` 目录。脚本为每个用例分配隔离数据库，使用自有 PostgreSQL 的 Unix socket。证据保存在私有 `.local/issue144/live-campaign/`。

`--describe` 显示冻结身份、语料及预算。`--prepare <run>` 用本地夹具跑完整矩阵。`--check-scenario <run> <case>` 用夹具单独核查一项（`A`、`B`、`C1`、`C2`、`C3`、`D`、`E`）。准备与单项核查均无需提供者凭据。

```sh
env -i HOME="$HOME" PATH="$PATH" LANG=C LC_ALL=C node --import tsx test_case/online/test-issue144-live.ts --describe
env -i HOME="$HOME" PATH="$PATH" LANG=C LC_ALL=C node --import tsx test_case/online/test-issue144-live.ts --prepare r144-prepare1
```

真实运行要求相同已提交 HEAD、源码冻结和完整准备回执，使用唯一运行号。`--live <run> <preparation> [cases]` 接受逗号分隔的用例集合，省略时运行全部用例。配置独立测试凭据文件 `.local/test-credentials/.env.Secretary_test_deepseek`，目录权限 `0700`、文件权限 `0600`。

```sh
env -i HOME="$HOME" PATH="$PATH" LANG=C LC_ALL=C node --import tsx test_case/online/test-issue144-live.ts --live r144-live1 r144-prepare1
```

用例覆盖冷原件、主动查询、模式对照、部分来源、普通维护下的原文退出与同域跨进程恢复。请求受单次超时、上下文预算与无进展检测约束。派发台账防止不明请求重复发送。核查实际请求与发布证据后仍需独立评定语义使用。定向验收范围与状态见[准备记录](../../docs/fix/evidence/issue144-world-log-recall/online-preparation.md)和[实施记录](../../docs/fix/evidence/issue144-world-log-recall/implementation.md)。

## Issue #145 固定周期对齐定向验证

[批准计划](../../docs/fix/fix_20261212_issue145_consciousness_alignment.md)及 [WP0 冻结](../../docs/fix/evidence/issue145-consciousness-alignment/wp0-freeze.md)定义基线、测试专用 5 秒周期、来源和轨迹。WP6 在自有设施验证 prepare/freeze/run/verify/resume/stop、先预留再派发的持久台账及恢复语义，随后记录准确真实执行命令。当前在线入口尚待 WP6，旧 #144/#147 脚本不提供对齐验收。

需以合并 #144 基线及候选的相同材料和配置核对自然遗漏、实际对齐请求、发布证据和后续真实 Main 答复或动作。测试时钟、真实经过时间、故障注入和真实语义分别报告，引用或单次无变化不足以证明修复。

## 其他专题在线脚本

| 入口 | 用途 |
| --- | --- |
| `npm run test:live` | 基础对话、缺失信息、未知结果、传输与拒绝路径 |
| `npm run test:task-reuse:live` | 多轮任务修改、接续与报告产物 |
| `npm run test:instructions:live` | 有效 `UserInstructions` 对模型行为的影响 |
| `npm run test:continuity:live` | 多逻辑日事实/语言连续性与设置切换 |
| `test-issue21-28-live.ts` | 隔离 PostgreSQL 下的旧输入退出与历史日志检索联合验证 |
| `test-issue83-live.ts` / `test-issue91-live.ts` / `test-issue92-live.ts` / `issue106-acceptance.ts` | TUI 任务浏览、历史/CoT、事项处理与执行中指导历史验收脚本 |
| `test-settings-live.ts` / `verify-memory-live.ts` | 指定隔离 Store 的设置与记忆探针 |

所有真实模型运行均保留原始失败与私有证据目录，公开汇总仅提交脱敏报告（历史基线见 [API 验证记录](../../docs/api/v1/verification.md)）。
