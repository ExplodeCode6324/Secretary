# #145 WP4 · 默认接线、发布与恢复 / Integration, publication and recovery

2026-12-12 HKT · ExplodeCode6324/Secretary · `codex/issue145-consciousness-alignment` → `main` · [批准计划](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [R1–R3](plan-review.md) · [WP1](wp1.md) · [WP2](wp2.md) · [WP3](wp3.md) · [WP5 API](wp5-api.md)

调度转达 Master 的实施和测试批准。Codex collaboration 独立执行 session，指定 Astra high，未另取 served-ID 回执。起点 `12b3963fec78be28d86c2d2a57b19fee41e9d014`。产品及测试 **`d77259299b84f6a537d583a09fc6ddd38fec29ee`**。仅增强 #144 R5-1 测试 **`00c77db3124ef7362b60db598d299e4f8bf5925b`**，树 `c9000941d8c9f069bc005bdfd1193a31be5b7a64`。无部署、共享服务、凭据、真实模型或远程写入。

The first commit integrates WP1–3 and adds offline coverage. The second strengthens one legacy recovery assertion. All model judgments here are synthetic. Real process termination and PostgreSQL checks use disposable owned facilities.

## 实现与证据范围 / Implementation and coverage

- **默认入口与请求**。Host 默认运行 `reviewAlignmentSegment(ctx, alignmentAuthority)`。测试从 `App.pump()` 进入并等待 `host.settingsIdle()`，一次到期推进一段。真实选择、读回、权限、提交、重放，合成对话和模型 JSON。请求明示现行 Settings 优先，内容仅作证据，带 revision；ledger 区分 item / commitment。MODEL 只能从 final `main.message` 用完整显式承诺的逐字引文作为 quote 和 text；不授予 Master 权威。World 纠正/撤销明确双层目标 ID 与版本。默认离线 stream 只返回逐片 uncertain，定制 fixture 按实际 packet 生成提案。普通周期完成却漏掉的助手承诺仅生成一次 HOST / ALIGNMENT delta，保留原件时间、普通 job/key/proof 与水位。再次完整回卷没有重复或渲染漂移。
- **发布和依赖**。提交和 replay 均校验同帧的 ADOPTED finding、forward-check COMMITTED job、目标、delta、记忆、事件及 CONFIRMED proof 的真实前序 digest、sequence 和事件上界。World 沿用 #146 独立准入和可重绑回执。六组竞态覆盖无关 item 保留较新改动、相关 item / Settings / Task / World / commitment 触发 STALE 及双向 replacement。前四项重读后采用，Task 保持 PAUSED，承诺变化后缺乏新提案则 UNRESOLVED。验证 candidate 落盘后的 post-U keep、准备后提交前的撤回、最后原件缺失和恢复重启，无中间错误写入。两轮改写被拒 World 提案不重复审批。另用明确注入模拟普通维护后丢失限定，零新增输入下同 finding 血缘只补字段。
- **恢复与隔离**。仅自有子进程在 RESPONSE_SAVED、候选保存、delta 准备完成尚未提交、原子提交完成尚未确认四处自发 SIGKILL。同域不同 PID 和新 epoch，恢复同 job，已存响应无重派，恰好一条 delta。交叉 proof 类型拒绝。完整 alignment 不进入普通 completedProofs、proofSources、Store 来源索引，不授予原文退出或替代失败周期。真实 PG 验证摘要已前移、提取失败时普通处理为空、对齐发布、SQL 追平、提取重试后处理推进但 SQL 暂落后，重启后各自恢复。
- **普通优先和升级**。普通 cadence、压力、到期提取或 merge 重试先行。重叠手工 compact 等待对齐让出后实际 full refresh，传递失败并可独占重试。提取终态仍保留原件，Settings 和后续 Main 可继续。对齐采用的限定经两次 v5 同 item 维护保留，转新 topic 仍被拒，原内容不丢。#144 R5-1 的 v4 权威升级检查本身免费，缺原件的后续失败实际消耗普通 5、30、120 分钟退避，终态通知一次。恢复原件后显式 compact 将旧 job 标为 STALE，保留 saved response。冷却期间完整 alignment 仍不 supersede，随后 v5 普通周期完成才替代。普通 owner union、v5 权威和存储/API schema 未改。

The default Host now runs the real discovery, forward check and authority path. Pending checks preserve stale lineage. Atomic publication and replay bind a memory delta to the exact journal predecessor. Independent World admission still uses #146. Fixtures cover omissions, changing dependencies, late reversals, recovery and the four distinct watermarks. An alignment result cannot release original messages. Ordinary v5 continues to reject transferring historical-only constraints to new topics.

## 环境与命令 / Environment and commands

Darwin arm64 · Node 22.22.0 · npm 10.9.4 · tsx 4.23.15 · PostgreSQL 18.6 · pi_resource `16787ad5b2dc748047f314ca1bfe7708f30f54f3`。独立临时 Store 与受控 retryRuntime，多数 WP4 fixture 为 10 秒，PG 与 R5-1 为 5 秒。每次 PG 命令独立 mktemp 根、umask 077、无 TCP，清除继承的 PG 与测试 DSN 变量。启动后核对客户端 socket、SQL current_user、规范 data_directory、空 listen_addresses 和 inet_server_addr() 为 null，再由测试 helper 建独立库。退出 trap 停止本次 cluster，检查 status 为 3。PG 用例单列，Linux npm test 全量 glob 可发现。以下两条 CI=true 命令各用全新设施。

Each PostgreSQL run had an independently verified private Unix socket and data root. These were local CI-mode invocations. No hosted CI or full benchmark ran.

```sh
npm run check
npx prettier --check $(git diff --name-only 12b3963 00c77db | grep '\.ts$')
git diff --cached --check
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 --test-name-pattern='R5-1' test_case/offline/issue144/legacy-authority-recovery.test.ts

# Per-run private setup, with ownership verification and EXIT cleanup as described above
umask 077
pgroot=$(mktemp -d /tmp/wp4.XXXXXXXX)
mkdir "$pgroot/s"
initdb --no-locale -E UTF8 -A trust -U wp4 -D "$pgroot/data"
pg_ctl -D "$pgroot/data" -l "$pgroot/pg.log" -o "-h '' -k $pgroot/s -p 55574" -w start
trap 'pg_ctl -D "$pgroot/data" -w -m fast stop && (pg_ctl -D "$pgroot/data" status || test "$?" -eq 3)' EXIT
export SECRETARY_TEST_DATABASE_URL="postgresql://wp4@localhost:55574/postgres?host=$pgroot/s"

CI=true npx tsx --test --test-concurrency=1 test_case/offline/issue145/*.test.ts
CI=true npx tsx --test --test-concurrency=1 \
  test_case/offline/issue123/{capacity,request-stability,diagnostics}.test.ts \
  test_case/offline/issue124/{memory-state,main-delta,recovery,source-admission,task-semantics}.test.ts \
  test_case/offline/issue144/{authority-natural,legacy-authority-recovery,maintenance,sources,stale-publication,diagnostics}.test.ts \
  test_case/offline/issue146/{world-admission,world-isolation}.test.ts \
  test_case/offline/issue147/{cycle-core,regression-cycle,regression-exit,regression-recovery,regression-repair,regression-settings,regression-source,regression-pressure}.test.ts \
  test_case/offline/runtime/settings.test.ts test_case/offline/issue24/pump.test.ts

git add docs/fix/evidence/issue145-consciousness-alignment/wp4.md
npm run docs:check
```

## 首错和复验 / First failures and reruns

1. 首批 product 6/7，post-U 测试遗漏 item.source_refs，改用真实原件。竞态初跑 0/6，tsc TS2322 同时定位非法 null last_activity_at，改用原时间。再跑 5/6，World 变更后另一发现路径刷新了 pending，旧检查缺少 STALE 记录。增加 pending 依赖检查，真实缺页保留 pending，已提交 #146 操作允许重绑，目标变化重建检查。六项加 post-U 复跑 7/7。
2. maintenance 6/7。提取终态后 Settings 有自己来源的合法 proof，改按原来源、索引、普通周期和未处理消息逐一检查。该例与 R5-1 定向 2/2。#145 首轮 82/83，WP1 busy 测试在关闭前释放 Main，默认 runner 已正常消费 pending。改为先 beginClose，验证关闭时保留 due。定向 1/1。
3. 受影响回归首轮 149/150。#147 压力第 7 批 CAPACITY_BLOCKED，估算 54,104，允许 54,067。精简 Main 的 memory_state 工具描述，保留两个 view、原件核验及权威限制，未改容量和压力用例。独立原测试复跑 1/1，20 批中 19 完成、1 待处理，常驻第 4/20 批，压缩 18 次。此处仅 fixture transport。

The first runs exposed an invalid fixture reference and timestamp, a missing stale transition on World changes, two incorrect proof/shutdown assumptions and a real Main capacity regression. The pressure test passed unchanged after shortening the tool description. Focused reruns overlap the final suites.

末轮两组启动于产品 `d772592`，期间仅增强另一目录下的 R5-1 测试，增强版另有单测。两组与定向测试均 exit 0，零失败、零跳过、零取消。私有日志含设施路径，仅列 SHA-256。六次 PG 运行均已确认停服。末轮 tsc、20 个 TS 文件的 Prettier 及 staged 空白检查通过。

| 本地执行 / Local run | 通过 / Passed | 私有日志 / Private log SHA-256 |
| --- | ---: | --- |
| #145 全部 7 文件，含 WP4 25 项 | 83/83 | `a51251e2d0410eb3774b9037a4210c9649d296e9ace6b4f443bc37f5f471b203` |
| 26 文件受影响回归 | 150/150 | `ccc8be37e0c467e3ef9aca324c67e30c865bcac158f37d5f97d197cdc00d21a7` |
| 加强 R5-1，完整 sweep | 1/1 | `33fae586f2a1a7d0e36f99f54501ec762271a68658bf47dbacff81f170871955` |

## 后续与缺证 / Handoff and limits

- WP5 手册应区分提供证据和授予权威、Settings 优先、普通 v5 限制、审阅与原文退出、四水位、diagnostics v4。测试周期不可作为生产周期。
- WP6 另冻最终 candidate、policy/config、真实请求和响应。建议逐段记录 alignment role 的实际 payload、预算、无工具、来源/判断/处置/回执链及最后尾部。每条声称修复的轨迹另跑 `5413fdf3d8eeece6455829e7b60c5a8a15b872d8` 与候选正常入口。未自然形成遗漏时保留未达。完整前向逐 finding 的成本和规模留 #125。
- 未验证在线语义、自然遗漏、后续真实 Main 使用、基线对比、生产周期、成本/缓存、CI、独立复核或部署。本包无真实模型调用，不作排名。

WP5 should document Settings precedence, the v5 limitation and distinct diagnostics and exit semantics. WP6 still needs frozen live baseline and candidate runs, natural repair opportunities, actual provider requests and downstream Main use. No semantic effectiveness or production-scale conclusion follows from these fixtures.

文档检查通过。680 Markdown files, 4,757 local links, zero errors. 140 sources, 142 localized pages and 875 translation units current.
