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
