# #145 WP6 · 截断响应与安全恢复 / Truncated judgments and recovery

2026-12-12 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-response` → `codex/issue145-consciousness-alignment` → `main` · [批准计划](../../fix_20261212_issue145_consciousness_alignment.md) · [English plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [WP1](wp1.md) · [WP2](wp2.md) · [WP4](wp4.md)

调度转达 Master 的实施与测试批准。Codex collaboration 独立执行 session，未另取 served-ID。基线 `777e29c701e1144895955edb71f581e4df874a8b`，产品和 fixture `cd2b5380130e2c850be7feae3a0439f6ceaba98b`，工具调用负例更新与现行手册 `d04c4f3799e5a140f80bd7454c376fc2469ccc8c`。本包无真实请求派发、凭据访问、共享服务、部署或远程写入。真实语义由 WP6 另冻重测。

## 首错与处置 / Initial failures and resolution

只读核验 WP6 P3 的三个候选首段 `claim` 请求体与响应流 SHA-256。三次请求均为 `deepseek-flash`，`thinking.type=enabled`，`reasoning_effort=low`。实收均为 `length`，推理占用 4096/4096，正文长度 0。T2、T2S、T5 分别有 4146、4792、3094 个输入 token。保留 P3 原始证据，不据此判定其他角色或轨迹。宿主已保存响应，`checked` 抛普通异常，失败作业保留 `result_ref`，5、30、120 分钟的维护退避后仍只读同一截断结果。

- [model.ts](../../../../src/pi_secretary/src/model.ts) 按每个请求的实际预算角色让 Pi 处理关闭可选推理。明确不支持关闭时保留 low。Main、普通摘要、提取等其他角色仍为 low。
- [memory-alignment.ts](../../../../src/pi_secretary/src/memory-alignment.ts)、[合同](../../../../src/pi_secretary/src/memory-alignment-contract.ts) 和[审阅](../../../../src/pi_secretary/src/alignment-review.ts) 把实收截断、工具调用、判断无效归入同一无进展指纹。保留旧 `STALE` 作业、首错、请求和响应，新作业双向链接，复用同一冻结片段、验证依赖并在下一次取锁时用新 key 请求。每次仍至多一请求。四次连续无效后阻塞。有效结果和候选重启复用，不推进无效覆盖。未修改来源范围、前向校验、发布权威或普通 v5。
- [alignment-judgment.ts](../../../../src/pi_secretary/src/alignment-judgment.ts) 初次按摘要输出预算分片。对同一冻结内容重取判断时以既有摘要重试配置、角色和模型上限、当前剩余窗口取限，实际输出以请求 Context 和最终 payload 为准。初次选取和扩输出都预留 256 token 适配器空间，最终容量门禁保持。此余量是工程选择，未穷举其他适配器。
- [transport.ts](../../../../src/pi_secretary/src/transport.ts) 和 [model-retry.ts](../../../../src/pi_secretary/src/model-retry.ts) 对齐只自动重试已知临时 HTTP 拒绝。结果不明、超时、网络中断和没有重试日期的终止调用在恢复时不能自动重发。终止调用除明确永久拒绝外，显式恢复须由宿主交入已对账的准确 call ID。这是宿主确认，代码本身不查询供应商账单。IN_FLIGHT 仍硬阻断。

The three private P3 first claims each exhausted the entire output on reasoning and returned no answer. The fix preserves the invalid response and retries the frozen slice through a linked job with a new key. It keeps successful results reusable and blocks uncertain delivery. The fresh request can use spare space up to the configured retry ceiling. These checks use synthetic replies. They establish no live repair or downstream Main behavior.

## 本地验证 / Local verification

Node 22.22.0，PostgreSQL 18.6，按 WP1 从本机已有 Git 对象初始化锁定的 pi_resource，执行 `npm ci --no-audit --no-fund`。下列离线命令均在专用非部署检出执行。使用 [WP4](wp4.md) 的 Unix-socket-only 临时 PG 步骤，独立用户 response145、端口 55583。清除继承的数据库环境，核验 Client.host、current_user、规范 data_directory、listen_addresses 为空及 inet_server_addr() 为 null。

```sh
npm run check
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/wp6-response.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 --test-name-pattern='truncat|full input|INTERRUPTED|IN_FLIGHT|RESPONSE_SAVED|timeout|transient|terminal transport' test_case/offline/issue145/{wp6-response,wp1-schedule,wp5-diagnostics}.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue123/{capacity,request-stability}.test.ts test_case/offline/issue19/retry.test.ts test_case/offline/issue144/authority-natural.test.ts
CI=true npx tsx --test --test-concurrency=1 test_case/offline/issue145/*.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/wp1-schedule.test.ts
npx prettier --check src/pi_secretary/src/{model,memory-alignment-contract,memory-alignment,alignment-review,alignment-judgment,transport,model-retry}.ts test_case/offline/issue145/{wp6-response.test,wp1-schedule.test,helpers/wp1-worker}.ts
npm run docs:localize
npm run docs:check
git diff --cached --check
```

1. [新 fixture](../../../../test_case/offline/issue145/wp6-response.test.ts) 在基线 0/2，实际为 FAILED、仅一次请求。初修后 2/2。新增小窗例的定向组首跑 9/10，真实 Pi 适配器在模拟 fetch 前拒绝 `final payload=10251, usable=10240`。补适配器预留后新 fixture 3/3。覆盖重启保留原件、新旧请求键及来源一致性、4096→8192、Main low、对齐 disabled、工具为空、半截但可解析 JSON、交替无效和小窗切片。
2. #123/#19/#144 既有回归 44/44，执行时尚未加最后的对齐专用 256 token 预留。类型、格式和 staged 空白检查通过。
3. #145 全组在产品 `cd2b538` 首跑 89/90，零跳过，日志 SHA-256 `be67e0743b801313a866702e4a2ac4b5d88261f49a18a7bb16577127505a7ca1`。唯一失败为 WP1 原工具响应负例断言 owner FAILED，实际已经创建 PENDING 替代。该文件执行后才修订此测试，改验原件、首错、STALE 与新 owner、零工具效果、零发布、单次请求。独立复跑 WP1 全文件 19/19，覆盖新增 INTERRUPTED 子进程退出、IN_FLIGHT、成功重用及 timeout 未对账拒绝。全组其余测试期间产品未改动。退出 trap 已停私有 PG，status 确认无服务。两组有重叠，未声称修订后单次全绿。
4. 文档检查通过，698 份 Markdown、5,085 个本地链接、零错误，148 个来源、150 个本地化页面、927 个翻译单元均同步。未运行托管 CI、完整 benchmark 或本包独立复核。
