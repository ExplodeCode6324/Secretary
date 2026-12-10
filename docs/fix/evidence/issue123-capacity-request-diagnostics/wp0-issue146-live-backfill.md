# Issue #123 WP0 前置门禁回执：#146 真实模型 Online 补测（PASS）

- **关联计划**：[中文计划](../../fix_20261211_issue123_capacity_request_diagnostics.md) · [English Plan](../../fix_20261211_issue123_capacity_request_diagnostics.en.md)
- **分支与工作树**：`codex/issue123-capacity-request-diagnostics`（独立工作树 `run/issue123-core`，基线 `12fd2d60`）
- **最终状态**：**`PASS`**（DeepSeek `deepseek-flash` R3 全量 3/3 场景、15/15 检查项通过；完整保留 R1 余额受阻与 R2 `s2` 首次失败记录；全程严禁借用敏捷实例凭据）

## 1. 环境准备与 Fail-Closed 前置校验

1. 在 `run/issue123-core` 初始化 `src/pi_resource`（`16787ad5b2dc748047f314ca1bfe7708f30f54f3`）并执行 `npm ci --no-audit --no-fund`（141 packages，通过；`node_modules/` 未入提交）。
2. 所有运行均通过清洗环境（`env -i`）与 fail-closed 前置校验：
   - 私有测试凭据目录（非部署开发检出 `.local/test-credentials/`）：目录非符号链接、权限 `0700`；凭据文件均非符号链接、权限 `0600`。
   - 清洗后环境变量名集合仅包含：`HOME,PATH,PWD,SECRETARY_CREDENTIALS_FILE,SECRETARY_MODEL,SECRETARY_ONLINE_DATA_DIR,SECRETARY_PROVIDER,SHLVL,TMPDIR,_`（零 `DEEPSEEK_API_KEY`、`OPENAI_API_KEY`、`SECRETARY_MAIN_API_KEY`、`SECRETARY_TASK_API_KEY`、`SECRETARY_RUNTIME_FILE` 或敏捷环境变量残留）。
   - 每次运行均使用独立一次性 `mktemp -d /tmp/issue146-wp0-*-XXXXXX`（确认非敏捷路径，测试后清理）。

## 2. 首次失败记录保留（R1 与 R2）

### 2.1 R1（2026-12-10T21:13Z）— 账户充值前余额耗尽

- **DeepSeek（`deepseek` / `deepseek-flash`）**：`exit=1`，`402 insufficient_balance_error`（`request_id: 91d86461-caca-4440-93f9-b37ab9f5478c` 等，4 次调用，0 tokens）。
- **OpenAI（`openai` / `gpt-6.1-sol`）**：`exit=1`，`You have no credits remaining.`（3 次调用，0 tokens）。
- 处置：立即暂停并向 Master 汇报，未借用敏捷凭据。

### 2.2 R2（2026-12-10T21:17:51.107Z）— DeepSeek 恢复可用后首次实测

- Master 于 2026-12-11 05:17 CST 确认 DeepSeek 测试账户恢复可用后执行 R2：
- **Provider / Model**：`deepseek` / `deepseek-flash`，总调用 16 次（main=8, task=8），耗时 31,105 ms，`input_tokens=33062`（pi-ai 未缓存输入）、`output_tokens=6210`、`total_tokens=84712`。
- **结果**：`s1_default_task_and_os_sandbox` **PASS**（5/5），`s3_main_world_admission_pending_undo` **PASS**（5/5）；`s2_strict_task_wait_auth_approve` **FAIL**（`task_mode_strict=true`, `paused_at_wait_auth=true`, `has_pending_auth=true`, `wrote_strict_file=true`, `resumed_to_succeeded=false`, `model_calls=2` — 审批恢复并成功写出 `strict.txt`，但模型在仅 2 次调用后未提交 `submit_result`）。

## 3. R3 正式通过回执（`PASS`，2026-12-10T21:18:50.933Z）

- **凭据条目**：非部署开发检出 `.local/test-credentials/.env.Secretary_test_deepseek`（脱敏，未读取/打印密钥）
- **Provider / Model**：`deepseek` / `deepseek-flash`（`per_scenario_call_budget=6`）
- **命令**：清洗环境下 `./node_modules/.bin/tsx test_case/online/test-issue146-live.ts`
- **总体结论**：`WP0_R3_EXIT=0`，`overall_pass: true`，`total_latency_ms: 29807`，`total_model_calls: 20`（`main: 12`, `task: 8`），`usage: { input_tokens: 33452, output_tokens: 5464, total_tokens: 120452 }`（注：`total_tokens` 含缓存读取 tokens，亦直观印证 `#123` WP A 关于 `pi-ai` `usage.input` 仅统计未缓存输入的判断）。

| 场景 | 状态 | 调用数 | 耗时 (ms) | 检查项（全部 `true`） |
| --- | --- | --- | --- | --- |
| `s1_default_task_and_os_sandbox` | **PASS** | 5 | 7,502 | `task_mode_default`, `no_wait_auth`, `wrote_step1`, `ran_bash_and_sandbox_blocked`, `succeeded` |
| `s2_strict_task_wait_auth_approve` | **PASS** | 3 | 3,176 | `task_mode_strict`, `paused_at_wait_auth`, `has_pending_auth`, `resumed_to_succeeded`, `wrote_strict_file` |
| `s3_main_world_admission_pending_undo` | **PASS** | 12 | 18,890 | `auto_committed_negative_preference`, `third_party_stays_pending`, `pending_excluded_from_live`, `nonblocking_main_replied`, `version_safe_undo_succeeded` |

## 4. 门禁结论

WP0（Master 2026-12-11 `#146` 真实模型 online 补测前置门禁）已全部实测通过，允许按批准计划进入 **WP A** 实施。
