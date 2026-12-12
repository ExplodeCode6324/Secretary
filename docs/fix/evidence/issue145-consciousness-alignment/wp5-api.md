# #145 WP5 只读诊断与消费者 / Read-only diagnostics and consumers

2026-12-12 · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §3.5](../../fix_20261212_issue145_consciousness_alignment.md) · [R3](plan-review.md) · [WP1 合同](wp1.md)

调度转达 Master 已批准实施。Codex collaboration 独立执行 session，未取得独立 served-ID 回执。起点 `1368eabbd63f37a07665c47ca08db95ea717c4f2`。WP5 技术提交 **`d5cf637557384912060348b2d1c3a1a4813ba32c`**，26 文件。仅合成本机 fixture。未访问敏捷部署、共享服务、私有原始轨迹或模型凭据，未请求真实模型、运行完整 benchmark、推送或部署。

The technical commit passed the focused API fixtures independently of the parallel review and authority branches. The shared worktree also passed the consumer checks below. No live semantic, integrated WP4, CI or deployment acceptance is claimed. Current bilingual manuals are a separate handoff.

## 版本、路由和证据 / Wire contract

- `/core` 的 `capabilities.diagnostics`、全部 `diagnostics/*` 和调用列表内每次调用使用 `diagnostics_schema_version="4"` 与 `capability_version=4`。Core capability 和新路由声明 `alignment_capability_version=1`。Memory、Recall、Maintenance 的各自能力版本仍为 v1。普通 maintenance 仍只投影 `MaintenanceCycle`，owner 仍为 CompactionJob 或 SettingsApplication。历史 v3 不生成 alignment 记录，不进行隐式版本回退。
- `GET /api/v1/diagnostics/alignment?view=jobs|sweeps|findings`。默认 jobs，每页 1–20，默认 20。可选 `id`、相应类型的 `state` 和 `cursor`。单次只填充所选数组。相同已提交水位按首次创建顺序分页，游标绑定会话、epoch、journal sequence/digest、过滤条件与位置。水位或过滤条件改变返回 409 STALE_OR_INVALID_CURSOR，非法参数、数字和不存在身份分别返回 INVALID_QUERY、INVALID_LIMIT 和 NOT_FOUND。GET 沿 owner Bearer 入口执行，无新增写路由。
- `schedule` 报告 period、配置版本、锚点、精确毫秒、pending、合并数和在办/上次 job。未配置显示 not_configured。GET 即使经过到期点也不会登记触发。`coverage` 分列普通摘要 covered event、普通完整处理连续边界、检索索引水位、已发布对齐 sweep。索引未配置/不可用、尚无 proof 或缺少审阅证据时相应值为 null。sweep 给出冻结边界、generation、下一路径、独立游标引用、三条发现路径 remaining、reviewed_count、hole_count 及有限样本。未发布的冻结信息单列在 `jobs[].selected.frozen`。
- `selected`、`reads`、`judgment` 分别从 WP1 公共 CAS 读取。`reads.total` 含各种状态的读回记录，`body_count` 只计携带正文与 hash 的 ready/sliced，`judged_ids` 可含宿主分类的派生/撤回记录。切片不推导整源完成。明示空数组可计零。缺字段、CAS 损坏、不可读或单个观察 JSON 超过 16 MiB 保留引用，观察值为 null。嵌套样本最多 20，附 total/truncated。这个上限只作用于诊断读取。
- job 给出基础 revision、分段证据、call/request/result、首错与末错、重试/让出/恢复和替代血缘。首错仅公开允许的代码及原串摘要。独立 publication 经 WP1 校验后给出事务序号、finding 和 receipt 关联。`first_later_main` 记录发布后按 journal 顺序首个实测同会话 Main 最终 payload 的请求、响应引用和投影版本，缺证为 null。须结合后续答复或动作判断实际使用，不能从引用推断正确性。
- finding 公开来源身份、quote/scope 摘要、目标、处置、前向边界/证据/缺口、修复与 World 回执关联。仅投影已列明的 metadata。未经验证的模型目标字符串不作为 ID 公开。请求原文、候选、异常、引文、World result、文件系统路径均不直接输出。调用详情的 `request_evidence.reference` 采用 `content_version / bytes / media_type`，消费者用 content_version 取代原 sha256，bytes 为十进制串。Memory 目标和回执新增可空 origin、alignment_finding_id，识别 field_patch。

The owner-only GET separates scheduled work, frozen candidate evidence, published progress, later request references and repair receipts. Use exact filters and restart paging after a 409. A bounded sample reports its own truncation. Missing observations are null. A later Main payload establishes chronology only. Semantic use needs answer or action evidence.

## 消费者盘点和交接 / Consumer inventory

| 入口 | 结论 |
| --- | --- |
| `docs/api/v1/{schema,operations,examples,openapi}.json`、`decode-examples.swift`、`src/pi_secretary/src/api/` | wire schema 与 operations 为源。生成 TS/OpenAPI，Swift 同步 capability。protocol 按命名 DTO 验证，原 service 已分发 diagnostics/*，api/routes.ts 仅登记写操作。 |
| diagnostics、maintenance、memory、recall、application-service、core-client | 新实时客户端在 diagnostics GET 检查 v4，`diagnosticsSnapshotVersion` 对归档按 v3/v4 标识分支，仅支持 v3 的读取器可传 [3] 显式拒绝 v4。冻结 #144 基线 maintenance 三个定义的 SHA-256，合成 v3 fixture 和 v4 分别校验。Recall 不关联 ALIGNMENT 请求。overview 增加独立 alignment 预算。 |
| activity、activity-history、transport、TUI | live 和 replay 均为 kind=alignment、scope=maintenance。TUI 显示 memory，不占用 Main 思考或回复状态。禁止对齐正文预览、伪工具活动和将对齐上下文推断为 Main 的 resident/exit。TUI 原能力消费只读 attachments。 |
| `scripts/agile-diagnostics/` | snapshot-reader 按快照携带的 schema 验证，无固定类型白名单。reports 独立归类 ALIGNMENT，按捕获会话汇总 schedule、sweep 与 job/finding 状态。历史无 schedule 时省略 alignment。只测合成文件，不运行实际捕获或恢复。 |
| Core benchmark、历史专项 | `test_case/online/benchmark/live-model.ts` 从 streamBudgets 记录实际请求角色，缺省沿 model role。evidence-audit 只选 task，未发现该适配器直接解析 diagnostics capability。旧 #123/144 的在线查询不比较全局版本。#144/147 专项 transport 的既定角色白名单保持原冻结范围，未授权派发对齐请求。外部 secretary-benchmark 的 v4 迁移归 benchmark #7。 |

文档执行者请据本节同步现行中英文 diagnostics contract、API 入口、数据模型、运维/状态机与测试入口，特别注明 v3 兼容方向、调用引用字段变化、分页失效、unknown 与四种覆盖。WP4 仍需正式 Host 绑定和完整维护隔离回归，WP6 核验真实 wire、实际修复与后续 Main 行为。仓库外客户端未实测。

## 验证和首错 / Verification

Node 22.22.0，PostgreSQL 18.6。以下均在非部署检出运行。先在并行工作树执行，最后以 `git archive d5cf637` 解出的只含该提交的临时目录复验 `npm run check` 及新增 HTTP 文件 **4/4**，仅链接本检出的 node_modules 和锁定的 pi_resource 子模块。

```sh
npm run api:generate
npm run check
swift docs/api/v1/decode-examples.swift docs/api/v1/examples.json
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/wp5-diagnostics.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/agile-diagnostics/{reader,reports}.test.ts test_case/offline/issue{123,124,144,147}/diagnostics.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 --test-name-pattern='all exact model descriptors' test_case/offline/benchmark/memory.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/wp5-diagnostics.test.ts test_case/offline/issue80/outcomes.test.ts test_case/offline/issue19/retry.test.ts test_case/offline/runtime/activity{,-history}.test.ts test_case/offline/tui-visual/visual.test.ts test_case/offline/issue123/{capacity,request-stability}.test.ts test_case/offline/issue8/{api,review}.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/{wp1-schedule,wp5-diagnostics}.test.ts test_case/offline/issue{123,124,144,147}/diagnostics.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/wp5-diagnostics.test.ts test_case/offline/issue123/diagnostics.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 --test-name-pattern='R4: external consumer' test_case/offline/issue8/review.test.ts
git diff --cached --check
npm run api:generate
git diff --exit-code -- docs/api/v1/openapi.json src/pi_secretary/src/api/contracts.ts
npx prettier --check $(git diff --name-only 1368eab d5cf637 | grep -E '\.(mjs|ts)$')
npm run docs:check
```

- 首次 `npm run check` 为 TUI activity-indicator 的可选 kind 传入 string 数组 includes，TS2345。显式处理未提供的 kind 后通过。Swift、格式、staged whitespace 及重生成无 diff。类型生成使用 api:generate，无 stored schema 改动。首次 docs:check 检查 677 份 Markdown、4,734 个本地链接无错误，140 sources、142 localized pages、875 translation units current。
- 新增 HTTP 4/4，含到期前后查询无写入/无调度、401、版本、分页、不可读引用、双源切片、独立计数、分流/修复关联、STALE 和重试。修复记录为合成投影 fixture，未用它证明语义采用。
- 读快照/报告与四组诊断首次 46 通过，3 个 #144 PG 条件跳过。额外创建 0700 临时目录和私有 Unix socket，核验 Client.host、角色 wp5、规范数据目录、listen_addresses 为空和 inet_server_addr 为 null。用 withTestDatabase 隔离执行下列定向命令 **3/3**，EXIT trap 停机，pg_ctl status 返回 no server running。未使用共享 PG。
- Core benchmark 单个 adapter 测试 **1/1**，合成 key、loopback SSE 和模拟传输，不向外发模型请求。活动/重试/容量/TUI/API 等组 **91/91**。随后补充冻结及发现详情后，WP1、WP5 与四组诊断复跑 37 通过，3 项为上述 PG 条件跳过。新增坏 payload 恢复检查后 WP5 + #123 **5/5**，最终 DTO 外部导入 **1/1**。各次执行有重叠，不相加。
- 并行树补充观察采用临时合成脚本调用实际 WP2 review 与 WP3 authority 的导出入口，由 fixture 显式安装 runner。一个输入后四次受控到期均为 NO_CHANGE，generation 1–4，每次 body_count 2、judged_ids.total 3。此项只用于检查公共观察 envelope，依赖尚在并行修改的文件，不计入准确提交的独立通过数。
- The first type check failed on the optional TUI activity kind. After the fix, the exact WP5 export passed type checking and 4/4 HTTP tests. The three database-only recalls separately passed on verified private PostgreSQL. No score or semantic acceptance is derived from the fixtures.

```sh
initdb --no-locale -E UTF8 -A trust -U wp5 -D "$pgroot/data"
pg_ctl -D "$pgroot/data" -l "$pgroot/pg.log" -o "-h '' -k $pgroot/s -p 55575" -w start
SECRETARY_TEST_DATABASE_URL="postgresql://wp5@localhost:55575/postgres?host=$pgroot/s" npx tsx --test --test-concurrency=1 --test-name-pattern='recall diagnostics: normal Main' test_case/offline/issue144/diagnostics.test.ts
pg_ctl -D "$pgroot/data" -w -m fast stop
pg_ctl -D "$pgroot/data" status
```
