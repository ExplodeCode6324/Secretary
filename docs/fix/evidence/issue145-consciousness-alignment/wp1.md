# #145 WP1 · 调度、持久合同与并行交接 / Scheduling and durable interfaces

2026-12-12 · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main`.
[批准计划](../../fix_20261212_issue145_consciousness_alignment.md) · [R3](plan-review.md) · [English plan](../../fix_20261212_issue145_consciousness_alignment.en.md)

调度派发时基线 `d2d7cd4`，同树 WP0 仅证据提交 `42977d07dea7f3e63e8b0875a48162273e04a6ab` 先入历史。WP1 程序与 fixture 提交 **`38351616197724a721a83b80bc199b0f10d342ac`**。渠道为 Codex collaboration 执行 session，调度指定 GPT 6.3 Astra high。此处没有独立 provider served-ID 回执。Master 通过计划并授权实施与测试，由调度转达。

**WP1 通过局部 fixture，产品待 WP4 接线。** 本提交未给未接线的 due 写虚假成功。配置有效时 pump 已持久登记，只有安装 `Host.alignmentRunner` 后才会领用。覆盖范围是固定时钟、单写者、恢复、请求与存储合同。没有运行真实模型、全 benchmark 或部署，没有宣称已经判断历史、修复语义或通过 A1–A8。

The implementation commit above contains 18 files. The shipped review and authority implementations will be bound by WP4. At this boundary an unbound runner leaves the durable trigger pending. Offline results cover scheduling, transport attribution and persistence only.

## 配置、调度与恢复 / Runtime

- `App.open` 在打开 Store 前验证 `SECRETARY_ALIGNMENT_PERIOD_SECONDS`，Host 同步检查。只接受正安全整数。缺省为 `not_configured`，不存在生产默认。配置只在启动时生效，独立 hash / config_version，不改变 Settings 普通 runtime hash。切换配置重设锚点，原未完 owner、pending 和 sweep 保留。原版 journal 可直接重放，旧数据没有预授审阅覆盖。降级需还原完整升级前隔离快照，不能删除记录混用旧代码。
- `memory-alignment-schedule.ts` 的 `alignmentSchedule(store,sessionID)` 为只读查找。App.pump 先同步 `registerAlignmentDue`，时钟只用 `retryNow(store)`。测试以 `retryRuntime.set(store,{now})` 从持久锚点控制经过时间。按整数毫秒合并遗漏周期，`next_due_ms` 存精确十进制字符串，超出四位年份的极大合法周期才会出现 active 且 `next_due_at=null`。pending.id 与 first_due_at 继承最早触发，last_due_at 跟踪最新边界，coalesced 表示除首次外合并数。后跳不倒拨。无 TIMER、无 Input、无对齐唤醒任务。
- 每次到期领一个来源/判断 segment。一条未完成 job 与一个尚未开始的 pending 可并存。一次 maintenance owner 最多调用一次 judge，单次 transport 尝试完成即释放，失败重试也不在锁内等待。提交一段后下一次 due 接续 sweep。未完成分段可 checkpoint 并 yield，下一安全机会恢复同一 job。Main、Settings、普通维护、到期提取、压力及手工 compact 优先。跨 owner 排队的手工 compact 等待并实际发起普通工作，完整刷新由已持锁的 Settings 应用接手。
- `memory-alignment.ts` 恢复时先核对 job / ModelCall / Context / session / epoch 与请求、响应引用。已有 RESPONSE_SAVED 在新进程补绑 result_ref，不重复派发。原 IN_FLIGHT 变成明确阻塞，需核对外部结果，`retryAlignment(store,sessionID)` 也不能直接重发。超时或网络结果不明不自动发第二次。外部核对后，显式宿主重试可为已终止失败分配带血缘的新 job，确定性可修复错误则复用原 job。未增加公开控制 API。可重试项目依 retry_at 或现有 maintenanceRetryAt，连续同一来源、依赖、分段和错误指纹到四次时阻塞。推进后重置，保留 first_error。不存在整场工作额度上限。
- `store.ts` 分别注册 Schedule(session_id)、Sweep(session_id/state)、Job(session_id/state/sweep_id/call_id)、Finding(session_id/state/sweep_id/job_id/finding_key/target_id)。`memory-alignment-frame.ts` 的 `alignmentPublication(store,job)` 校验命名 CAS 合同和身份。重放检查 publication 事务序号、阶段引用、finding 与 delta 回执列表、owner 迁移及 NO_CHANGE 不改记忆。普通 MaintenanceCycle owner、完成索引与 proof 不变。sync-service 对新增四类 mutation 仅发 diagnostics 失效提示。
- Schema source is `src/contracts/contracts.schema.json`. `npm run types:generate` generates stored contracts, including a separate AlignmentPublication CAS type outside the mutation union. Preserve new records and use full pre-upgrade snapshots for downgrade. The schema includes the optional WP3 receipt fields `origin`, `payload_ref`, `alignment_finding_id` and the `field_patch` change. No relaxation of Main tool validation is implemented here.

## 并行接口冻结 / Interface freeze

以 [memory-alignment-contract.ts](../../../../src/pi_secretary/src/memory-alignment-contract.ts) 与生成的 [contracts.ts](../../../../src/pi_secretary/src/contracts.ts) 为准。所有私有 CAS 扩展保留 version 和下列公共字段。WP2 和 WP3 通过参数注入协作，独立编译时不导入对方的未交付文件。各包 fixture 直接安装自己的 runner / authority double，不能把这种桩当作真实产品工作。

| Owner | 必须提供的入口与约定 / Integration contract |
| --- | --- |
| WP2 | 新 `alignment-review.ts` 导出 `reviewAlignmentSegment: AlignmentReview`，调用 `(ctx, authority)`。WP2 持有 sweep generation、四 lane 轮转、选取、读取、判断、游标及前向覆盖证明。读 `ctx.sweep` 获取上次已发布 sweep，COMPLETE 后下次 due 重冻全部路径。新 sweep 用 base(id)，已有 sweep 用 revise，冻结后的边界及活跃集合不可变。新、旧 sweep 都填本次 last_job_id。先用 `ctx.checkpoint({sweep_id,lane,stage,...})` 持久冻结关联，未发布的新 sweep 及分段恢复所需数据由 WP2 放入 selection_ref 的扩展中。只有发布回调返回 sweep 才改变已审阅游标。 |
| WP2 → WP3 | 发现时逐个调用 `authority.observe(ctx,proposal,sources,pending)`。proposal 是不可信 AlignmentProposal，source_id 对应认证原始 ref.id，quote 为精确原文，scope 为规范业务范围。sources 是本段实际读回的 SourceRead，pending 是同帧已准备且尚未提交的 finding 数组。返回 undefined 表示沿用已有处置，否则按 id 合并，每帧同一记录仅一次 revision。首个可操作提案必须先持久为 PENDING_FORWARD_CHECK。 |
| WP2 → WP3 前向 / Forward | WP2 读 `finding.details_ref` 的 AlignmentFindingDetails.proposal，为每个 finding 维护 `forward_ref` 的 AlignmentForwardProof，`dependencies_hash=finding.dependencies_ref.sha256`，`from_sequence=finding.source_sequence`。coverage_ref 是 WP2 私有分页判断与依赖证据。跨段存到 finding 后继续。WP2 负责同步 `assertForward(finding)` 重新认证完整 (s,U] 与 post-U、相关权威及最新边界。只在最终 publish 回调中调用 `authority.prepare(ctx,finding,assertForward)`，传入包含最新 proof 的本帧 finding。若其 revision 已是持久前像 +1，WP3 仅补全该对象，不再次增加 revision。遇新尾部先延展核查，覆盖不足不写状态。 |
| WP3 | 新 `alignment-authority.ts` 导出 `alignmentAuthority: AlignmentAuthority`，实现同步 observe / prepare。负责 finding 稳定 key、重叠引文、处置继承、dependencies_ref、details_ref、目标版本与真实来源认证。prepare 必须主动调用并核对 assertForward、finding_key / proof / dependencies，限定 CONFIRMED 才可生效。返回 AlignmentChanges，含最终 finding、必要的 prepared memory 记录和 events，不单独 commit memory。World 走独立同步准入及自身 receipt，重复前查稳定身份。每段至多处理一个前向 finding 的发布，避免同帧重复修改 consciousness。 |
| WP4 | Host 默认安装 `alignmentRunner = ctx => reviewAlignmentSegment(ctx, alignmentAuthority)`。验证选取和权限两侧联接、最新尾部原子复核、依赖竞态、普通及 Settings 集成、完整退出隔离负例和失败恢复。另核对压力、到期提取/merge、手工失败重试与普通 v5 回归。必要共享代码变更由调度串行交接。 |
| WP5 | 独立观察 schedule.pending、owner_job_id、last_job_id、sweep_id、job 的 yields/resumes/failure、sweep.reviewed_count/hole_count、finding.state 与 forward_ref、独立 publication。selection_ref/read_ref/candidate_ref 的公共 CAS 分别为 AlignmentSelection / AlignmentReads / AlignmentJudgment。refs 是列举，reads 才是读回，judged_ids 才是分类，不能互推。缺少公共字段或不可读时保留 unknown。私人引文、raw response、原文和异常原串不可直接公开。Context.loop_id = job.id，purpose ALIGNMENT，request_budget.role 与 payload.role 均为 alignment。检查 v4 wire、activity-history、transport 消费者及 memory receipt `field_patch` / origin。 |

Runner is a host capability only. It receives a live `ctx.job` getter, last published `ctx.sweep`, Store, sessionID, world, model and two methods. `ctx.checkpoint(patch)` durably updates job metadata. `ctx.judge(messages,maxTokens?)` uses one tools-free host transcript, summary output sizing and the dedicated alignment role. The baseline already declared this budget role. Limits now inherit alignment → summary → main. A subsequent call within one acquisition fails. Re-acquiring the same job reuses its saved response. A different request requires a different segment. Return `{yield:true}` after durable progress or `{publish:()=>({state,records,events})}` for synchronous final revalidation and publication. Keep ledger, finding and sweep mutations together. Exclude job and schedule from the returned records because the owner appends them. A stale dependency throws `new AlignmentStale(reason)` and links a replacement. The owner rereads the latest schedule to preserve coalesced triggers. A stale global revision alone does not trigger replacement. World operations retain their own receipts.

## 测试及首错 / Verification and first failures

Node 22.22.0，PostgreSQL 18.6。仅合成 fixture 和自有隔离 Store。无历史请求重放。安装使用 `npm ci --no-audit --no-fund`。首次 `npm run check` 缺 pi_resource，`git submodule update --init src/pi_resource` 被已有单个 README 阻挡。私有保留原件后，网络浅克隆停滞，停止本次 clone，改用本仓库已存在的 Git 对象。检出锁定 `16787ad5b2dc748047f314ca1bfe7708f30f54f3`，cmp 确认 README 一致。

```sh
git -c submodule.demo_pi/pi_resource.url="$(git rev-parse --git-common-dir)/modules/demo_pi/pi_resource" -c protocol.file.allow=always submodule update --init --recursive src/pi_resource
npm run types:generate
npm run check
npx tsx --test --test-concurrency=1 test_case/offline/issue145/*.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue24/pump.test.ts test_case/offline/issue2/host-safety.test.ts test_case/offline/issue147/{cycle-core,regression-settings,regression-recovery}.test.ts test_case/offline/issue123/{capacity,request-stability}.test.ts test_case/offline/issue19/retry.test.ts test_case/offline/runtime/settings.test.ts test_case/offline/issue144/sources.test.ts
npx tsx --test --test-concurrency=1 --test-name-pattern='SIGKILL' test_case/offline/runtime/settings.test.ts
git diff --cached --check
git diff --exit-code src/pi_secretary/src/contracts.ts
npx prettier --check $(git diff --cached --name-only | grep -E '\.(mjs|ts)$')
```

- 类型检查初期的独立 proof 生成重复类型、Sync mutation 穷举缺项、未用 normalizeContext 构造品牌类型，及最后补接口时的 Pick 参数错误均已修复。生成复跑无 diff，check、文件格式和 staged whitespace 通过。
- WP1 首批 3/3。扩充到 13 项后首次 11 通过、2 失败。完整刷新 fixture 把消息数组误设成字符串，Settings 如实返回 FAILED，改为合法消息数组。重启显式 retry 未更新 owner_epoch，触发 ALIGNMENT_JOB_IMMUTABLE，修正为当前 Store epoch。两项定向复跑通过。扩充到 16/16，再补超时、非法写入和关闭，最终 **18/18**。其中私有 worker 在 due 帧前、后、IN_FLIGHT、RESPONSE_SAVED、NO_CHANGE 发布后直接 exit(71)，父进程重新打开同域，无盲重发。该组为受控业务时钟与 fixture transport。
- 既有回归先跑上述非 PG 命令中前 8 文件 57/57。补 runtime/settings 与 issue144/sources 后 69 通过、3 个 PG 条件跳过。后续仅补 alignment 侧超时保护、schedule frame 约束、CAS 类型与两个 fixture，末轮 18/18 覆盖这些变更。对 3 个跳过项单独创建 0700 私有目录和 Unix-socket-only PG，检查 Client.host、数据库角色、规范数据目录、listen_addresses 为空、inet_server_addr 为 null，使用本仓库 withTestDatabase，SIGKILL summary-checkpoint / before-local / after-local **3/3**。设施用 `initdb --no-locale -E UTF8 -A trust -U wp1 -D "$pgroot/pgdata"`，`pg_ctl -D "$pgroot/pgdata" -l "$pgroot/pg.log" -o "-h '' -k $pgroot/pgsock -p 55495" -w start`；测试仅向本次进程提供私有 socket DSN。EXIT trap 执行 `pg_ctl -D "$pgroot/pgdata" -w -m fast stop`，复核 status 为 no server running。未清理私有恢复材料。
- The final scheduling suite passed 18/18. Existing focused regressions passed 69 locally and 3 in a separate, verified private PostgreSQL run. The 57 earlier passes are included in the 69. No live semantic result, product-level WP4 integration, CI or deployment is claimed.
- `npm run docs:check` 通过，676 个 Markdown、4,731 个本地链接无错误，140 sources、142 localized pages、875 translation units current。
