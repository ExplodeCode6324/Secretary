# Issue #123 WP0 前置门禁回执：#146 真实模型 Online 补测（首次失败留存）

- **关联计划**：[中文计划](../../fix_20261211_issue123_capacity_request_diagnostics.md) · [English Plan](../../fix_20261211_issue123_capacity_request_diagnostics.en.md)
- **分支与工作树**：`codex/issue123-capacity-request-diagnostics`（独立工作树 `run/issue123-core`，基线 `12fd2d60`）
- **状态**：**BLOCKED（测试凭据余额耗尽）** — 已按计划与 R3 复核执行条件暂停启动 WP A–E，等待 Master 决定。严禁借用敏捷实例凭据。

## 1. 环境准备与 Fail-Closed 前置校验（2026-12-11 05:13 CST / 2026-12-10 21:13 UTC）

1. 在 `run/issue123-core` 初始化 `src/pi_resource`（`16787ad5b2dc748047f314ca1bfe7708f30f54f3`）并执行 `npm ci --no-audit --no-fund`（141 packages，通过；`node_modules/` 未入提交）。
2. 两次运行均通过清洗环境（`env -i`）与 fail-closed 前置校验：
   - 私有测试凭据目录（非部署开发检出 `.local/test-credentials/`）：目录非符号链接、权限 `0700`；凭据文件均非符号链接、权限 `0600`。
   - 清洗后环境变量名集合仅包含：`HOME,PATH,PWD,SECRETARY_CREDENTIALS_FILE,SECRETARY_MODEL,SECRETARY_ONLINE_DATA_DIR,SECRETARY_PROVIDER,SHLVL,TMPDIR,_`（零 `DEEPSEEK_API_KEY`、`OPENAI_API_KEY`、`SECRETARY_MAIN_API_KEY`、`SECRETARY_TASK_API_KEY`、`SECRETARY_RUNTIME_FILE` 或敏捷环境变量残留）。
   - 数据目录为一次性 `mktemp -d /tmp/issue146-wp0-*-XXXXXX`（已确认非敏捷路径，测试后已清理）。

## 2. 实测首次失败记录

### 2.1 DeepSeek 主测（`deepseek` / `deepseek-flash`）

- **凭据条目**：非部署检出 `.local/test-credentials/.env.Secretary_test_deepseek`（脱敏，未读取/打印密钥）
- **时间（UTC）**：`2026-12-10T21:13:30.072Z`
- **命令**：清洗环境下 `./node_modules/.bin/tsx test_case/online/test-issue146-live.ts`
- **结果**：`exit=1`，`overall_pass=false`，`total_model_calls=4`（main=2, task=2），`total_tokens=0`，`total_latency_ms=3408`
- **首个及后续 Provider 错误**：
  - `402: {"message":"Insufficient Balance (request_id: 91d86461-caca-4440-93f9-b37ab9f5478c)","type":"insufficient_balance_error","param":null,"code":"insufficient_balance_error"}`
  - 同次运行其余请求 ID：`c7131bea-b84c-4f89-9385-4281a4573790`、`79754a23-8554-4259-bd8c-368beeda515f`（均为 `402 insufficient_balance_error`）
- **场景检查项**：`s1_default_task_and_os_sandbox` / `s2_strict_task_wait_auth_approve` / `s3_main_world_admission_pending_undo` 均因模型层 `402` 未产生工具调用与回复而未通过。

### 2.2 OpenAI 备选测试账户（`openai` / `gpt-6.1-sol`）

- **凭据条目**：非部署检出 `.local/test-credentials/.env.secretary_test_openai`（脱敏，未读取/打印密钥）
- **时间（UTC）**：`2026-12-10T21:13:53.816Z`
- **命令**：清洗环境下 `./node_modules/.bin/tsx test_case/online/test-issue146-live.ts`
- **结果**：`exit=1`，`overall_pass=false`，`total_model_calls=3`（main=1, task=2），`total_tokens=0`，`total_latency_ms=8599`
- **Provider 错误**：
  - `You have no credits remaining. Add credits to continue using the API at https://platform.openai.com/settings/organization/billing/.`
- **场景检查项**：3 个场景均因账户额度耗尽未产生真实模型响应而未通过。

## 3. 当前处置与待 Master 决定

- 严格遵守 `AGENTS.md`、Issue `#123` 2026-12-11 前置要求与 R3 复核执行条件：**未借用唯一持久敏捷实例凭据，未启动 WP A–E 编码**。
- 待 Master 补充独立测试凭据余额/指定其他非敏捷独立测试凭据后复测 WP0，或由 Master 明确指示是否先推进 WP A–E 离线实现与验证并将 WP0 + `#123` online 实测延后至凭据充值完成。
