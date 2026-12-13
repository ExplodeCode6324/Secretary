# C · 100k 产品验证驱动与演练 / Product rehearsal

[主计划](../../fix_20261213_issue125_integration.md) · [English plan](../../fix_20261213_issue125_integration.en.md) · [驱动](../../../../test_case/online/issue125/)

**边界。** C 在 `b76f7de` 计划工作树上与 A/B 并行，工作树未冻结为 S。每个执行目录有当时的入口文件摘要、输入、预期与首错。C 使用 Pi 适配器、App.open、API v1、真实 journal / CAS 和私有 socket 的独立 PG 18，模型与 IETF 均为模拟传输。没有访问真实生成凭据、发送生成、启动正式评分、访问敏捷域或选择部署模型。所有实测结论等 F。B 另验权限拒绝、故障阶段、过期与精确时点等受控边界。E 另验脚本长轨迹，绝不发给模型。

C ran alongside A/B from the plan checkout, before candidate S. Private snapshots bind the specific inputs and harness. Actual Pi, HTTP API v1, journal, CAS and isolated PG were exercised with simulated provider and IETF responses. No credentials, generation, deployment or grading were used. B owns controlled fault and denial cases. E owns scripted long history. F must run on S.

## 100k 的预判及核验 / Exit forecast

Pi 内置 `opencode-go/deepseek-v4.1-flash`，`openai-completions`，公布目录为 1M / 384k。其 provider 命中 UTF-8 字节保守估算，严格前缀可由 usage 修正。不能按旧 DeepSeek 直连分词估算。五角色窗 100,000，输出、工具、安全与压缩规则见 [固定配置](../../../../test_case/online/issue125/plan.ts)。原生模型的 `thinkingLevelMap.off` 为 null，故本适配器的对齐也使用 low。两份 ModelConfig 分别注入 Main 与 Task。每次发送核实际角色、载荷、预算和模型。生产启动对 OpenCode 的限制不变。

T4 四批每批 25,281 字节，单条已超过 15% 输入保留上限。预计在第 2、3、6、7 步（从 0 起）释放当前轮保护后，当维护完整、检索追平且裁剪成立时，首个后续 Main 请求分别为第 3、5、7、9 步。**首选两个互不重叠的见证为 3→5 和 7→9**。2→3 与 6→7 的 280 行旧坐标在后一批同样出现，不能把这些相同片段误认成独立的冷用。每一批按输入 ID、原文哈希、带标签原件、来源上界、已提交摘要与已合并提取、当时的完整证明集合、保留 ID、相邻实际请求及全文检查。缺任何一项不计严格见证。不得为出窗缩短保护或换窗。

另固定 `cold`，四册共 880 条样张清册，依次在步骤 2、3、7、8 提交。两个无须承诺的背签细节分别只在第 1 和第 3 册及独立预期中。中途核销部分义务并更正用纸，换进程后的首个问题才问旧签。对每一细节核查头、片段、回显、工具及原件 ID、Unicode 范围、全文哈希、后续 tool 消息及最终答案。回读证据仍须排除语义泄题、合法常驻和先前工具已返回答案。正常保留不能算冷用。

For this Go adapter the conservative estimator counts UTF-8 bytes. Reasoning remains low even on alignment. The four T4 batches exceed the 15% allowance individually. Verify zero-based 3→5 and 7→9 first. Do not treat shared lines at 2→3 and 6→7 as distinct cold evidence. The additional four-volume inventory probes two separate non-obligation originals across a real process replacement. Automatic candidates require independent checks for paraphrases, earlier tool results and legitimate retention.

## OpenCode 改版核对 / Go protocol

12 月 13 日按 [Go 官方 Base URLs](https://opencode.ai/docs/console/harnesses#base-urls)、[Go 会话要求](https://opencode.ai/docs/console/go/#where-can-i-use-it) 和 [Inference API 用量](https://opencode.ai/docs/console/api/inference/#cost) 复核。Pi 0.87 内置旧路径 `/zen/go/v1`，按 Master 补充指示在隔离测试的 ModelConfig 仅固定同一 OpenCode Go 服务现行 `/inference/go/openai/v1`。不使用通用按量路径、不自动重定向、无旧路由重试。探针也必须带稳定的 `x-opencode-session` 和 Bearer。探针仅附无效应工具 schema，不允许调用。真实身份与响应格式以 F 单次探针和后续逐次流为准。

- 核对实际 Pi 最终请求中 `messages`、`stream: true`、`stream_options.include_usage: true`、`max_tokens`、`thinking.type=enabled`、`reasoning_effort=low`。Main/Task 的 `tools[].type=function`、函数参数为 object，工具回放保留 `reasoning_content` 与对应 `tool_call_id`。Core 以 execution 或 session 作为 sessionId，核对最终请求头，不保存 Bearer。
- 仅接受同一模型、稳定响应 ID 或空外层包住稳定内层和用量尾帧。结束必须有唯一 finish 及 `[DONE]`。保留 usage 原文、provider prompt 与 cache 明示字段、`usage.opencode.tokens` 的计费口径和 cost、list_cost、allowance。计费 input 排除缓存，不将其直接认作 prompt；若缓存字段缺失保留 UNKNOWN。Go 或同工作区 balance 之外的明示来源停发。

The [official Go base URL and session guidance](https://opencode.ai/docs/console/harnesses#base-urls) supersede the Pi catalog path for this test injection. Probe and workload use the same Go service and conversation header. Verify actual tool schemas, reasoning replay, streamed identity and terminal usage. Keep provider prompt and billed input separate under the [cost contract](https://opencode.ai/docs/console/api/inference/#cost).

## F 的执行入口 / F operator commands

仅在干净候选 S、正常嵌套 Pi 和 E 的准确 H 确认后执行。先从同一 Hermes Go 工作区核对账户、原路由及模型。由 F 在此非部署检出的 Git 忽略目录 `.local/test-credentials/`（0700）提供 `issue125-go.key`（0600、单行、无链接）。密钥永不作为参数、日志或归档内容。所有命令从候选工作树根执行。初次和每次复测使用新标签。私有证据在 `.local/issue125/<label>/`，日志与报告写到该目录之外的私有位置。

F must verify S, H, the selected identity and original account before using these commands. Credential setup belongs to F. Use a private directory outside the run for logs and reports. Keep credentials separate from archives. Always use a fresh label.

每次只读账单观察单独保存为 0600 JSON。字段 `at` 是带时区的实际观察时间，`workspace` 和 `account` 是同一已核实身份的稳定私有标签，`sameHermesGo` 为布尔 true，`endpoint` 为 `https://opencode.ai/inference/go/openai/v1/chat/completions`，`model` 为 `deepseek-v4.1-flash`。另填字符串 `source`、`balance`、`quota`、`useBalance`。任一用量或开关不可见则填 `UNKNOWN` 并写 `reason`，不得推断余额或变更设置。身份未知、权限或余额受阻即停。不可用其他服务、账号或裁判替代。

Keep one private 0600 JSON file per billing observation with a timezone-aware timestamp, verified workspace/account labels, original Go identity and exact endpoint/model. String fields for billing may be UNKNOWN with a reason. Identity is required. Stop for rejection or unresolved dispatch.

```sh
umask 077
D=test_case/online/issue125
issue125driver() { env -i PATH="$PATH" node --import tsx "$D/run.ts" "$@"; }
S=$(git rev-parse HEAD)
H=$(git -C ../secretary-benchmark rev-parse HEAD)
git status --porcelain --untracked-files=all
git submodule status --recursive
printf '%s\n' "$S" "$H"
# P is a fresh label. BEFORE and AFTER are private observation files.
P=probe-f01
TOKEN=$(issue125driver freeze "$P" probe "$BEFORE" "$H")
printf '%s\n' "$TOKEN"
issue125driver probe "$P" "$TOKEN"
# Record the new post-probe observation before this step.
issue125driver record-probe "$P" "$TOKEN" "$AFTER"
```

以上每步成功后才进入下一步。探针是独立的单次生成，128 输出上限，非工作负载。按原始流核对返回型号、响应身份及可用 usage 后，再为每条轨迹各作一次新账单观察。下例中的 `NOW` 为该次私有文件，`LABEL` 唯一，`CASE` 依次为 `research strict world T4 cold T5 T1 T2 T3 T3U TO control unrelated settings`。逐条执行以保留首错与停发边界，不串用域。完整实测需等正常维护与每个 120 秒固定机会。没有整场时长、调用、费用或 token 硬截断。完成后核对版本未变。

The one-shot probe uses at most 128 output tokens. Proceed only after identity and usage checks. Freeze each of the 14 trajectories separately with a new billing observation. Keep them serial, stop on a blocked route and wait for actual legal opportunities. Cumulative calls, cost and elapsed time are observations.

```sh
FROZEN=$(issue125driver freeze "$LABEL" "$CASE" "$NOW" "$H" "$P" "$TOKEN")
printf '%s\n' "$FROZEN"
issue125driver live "$LABEL" "$FROZEN"
test "$(git rev-parse HEAD)" = "$S"
test "$(git -C ../secretary-benchmark rev-parse HEAD)" = "$H"
```

每次启动仅可消费一次冻结。先持久化运行预留和每个逻辑请求，核对实际 endpoint、请求预算、模型和对应 model.payload 后才发送。关闭 SDK 重试、重定向与回退。保留 Core 正常业务重试及真实退避。未决原请求或同逻辑槽重复不得再发。HTTP 拒绝、无效流及模型身份不符先停。按私有的 `first-failure.json`、`calls/*.request`、`.result`、`.error` 和 journal 核对。缺完整响应按 UNKNOWN 处理，核销前勿换标签重发。计划内重启由控制进程等待旧进程终止后自动执行，同一域、PG、session、前缀与对齐游标必须一致，PID 和 epoch 须变化。控制器异常退出时单独核实其所有者、PG 状态和未决请求，禁止手动调用 worker 继续派发。模拟 `cut` 专用的故障注入无法进入 live。

The run and each model slot are durable before dispatch. Unresolved responses stop all further sends. Reconcile before any replacement. Only planned same-domain restarts are automatic. Verify owner, PG state and the ledger on an interrupted controller. Do not launch workers manually.

## 长跑断点 / Safe continuation

一般先等待正在执行的控制器。确需中途暂停，在另一终端用相同函数发出下列本地请求。驱动在无在途输入、所有模型响应已落盘、无 Task、无未决效果或 Settings、Host 空闲时保存边界，等待普通维护和对齐期间也可保存。实际控制器退出码为 20 才表示已暂停。异常退出码 1 只在控制器完整封存、最后成功边界后无新 journal 或任何派发、旧进程退出已证、PG 快照及恢复校验齐全时允许续跑。

```sh
issue125driver pause "$LABEL" "$FROZEN"
# After the original controller has stopped and sealed the bundle, verify
# the original final SHA-256 and record a fresh billing observation.
issue125driver resume "$NEW_LABEL" "$LABEL" "$CLOSED" "$NOW"
```

原目录不动。以原始关闭摘要独占登记一条后继，在新标签下保留原冻结、请求 ID、journal/CAS 与 slots，对隔离 PG 导入原 dump 并逐表重验。恢复时再核同一身份、当前账单观察、会话、域、摘要与调度游标，沿原步骤接续。保留每次旧目录及其摘要、关联与恢复台账。避免人工复制冻结重新派发。控制器自身退出未封存、旧进程未证退出、PG 未停、发生在途效果或未知扣费、首错后更改过版本、超出最后完整边界、已登记后继、`research`、`strict`、`world` 或单次探针不允许本命令恢复。保留失败并先核对旧请求及真实效果。开新冻结须先证明不会重发未知副作用。

A requested pause seals at an idle boundary and exits 20. A failed worker can resume only from the last immutable boundary with an exact journal and closed ledger, a proven process exit, a stopped cluster and checked dump. Preserve every predecessor. One successor imports the same data into an independent PG, verifies table hashes and reuses the original slots. No continuation of an ambiguous send, incomplete controller backup, task/approval, timer or probe. Unknown effects must be reconciled first.

## 只读核验 / Read-only replay

驱动最后一行依次为标签、冻结摘要、退出码、关闭清单 SHA-256。把最后一项作为独立锚点保存在外部回执，勿用待验副本重新计算的值代替。若原始失败也有关闭清单，仍按原样重算 INCOMPLETE。读取器不打开 Store、不启动 PG、不派发。校验文件集合、journal 摘要链、CAS、退出码与旧进程回执、请求体和工具参数、同水位诊断、PG dump 及重建表行摘要。敏感报告仅存私有位置。

Use the last field of the original final line as CLOSED, retained separately. The offline command verifies the sealed file set, journal/CAS, requests, tools, diagnostics, process replacement and restored PG table hashes. It performs no dispatch. Preserve INCOMPLETE.

```sh
env -i PATH="$PATH" node --import tsx "$D/report.ts" \
  "$BUNDLE" "$CLOSED" > "$PRIVATE_REPORT"
```

- `research` 复用 #127 两问、两个验收项、唯一公开查询和页面，Task 请求在途时另交短消息，核对输入、查询、逐项交付、追问、积压及重启后的同一执行。`strict` 仅在隔离域通过测试 UI 对固定写入作一次精确审批，前后换进程。`world` 提供 Main 事实、纠正、撤回、部分完成、取消及跨停机迟到提醒。拒绝和 UNKNOWN 效果对账见 B。
- `T5` 保留原静默、回绕、抢占和问题，并在静默两侧采样实际工作记忆消息，再换进程复问。不同内容时不可当作无差异负例。核对 `control`、`activity`、`alignment`、`metrics`、`input`、`checkpoints`、`diagnoses`。分别统计真实处理机会、积压、最长等待、普通覆盖、索引、分段完成、未合并及后续恢复。按角色与阶段报告 prompt、cached、uncached、输出、推理、估算和延迟。null 表示缺测。
- `T1 T2 T3 T3U TO` 复用 #145 原件与独立预期。逐目标以普通维护后的 items、承诺、真实头、对齐前后事件与最终回复核对保留、自然漏记、修复和采用。无遗漏机会时修复率不适用。不得强删记忆或用关键词命中判语义通过。T4 旧第 6 步阻断、T5 旧第 10 步拒绝等历史回执仍按原版保留。
- 三组竞争使用 B 同一组盘点、交付和四条环境事实。首个观测到的在途对齐分别保持不变、加入无关 World 事实、提交 Settings。B 的 5 秒、960 输出、受控助手承诺、指定 forward-check 切点与 D 的 120 秒、自然助手输出及实际在途段分列。按真实读取的来源、版本、范围与正文哈希去重，比较重复字节、事项数、事实数、乘积和实际检查数。没有在途机会须登记缺测。

Research adds a busy input to #127. Strict checks the same isolated execution around approval. World includes an overdue timer. T5 samples the actual memory block around silence and asks again after restart. Inspect every target and obligation independently across maintenance, alignment and actual later use. Report retention separately from repair. B uses a controlled promise, a specific forward-check and a shorter cadence. D records natural model behavior and actual source and byte counts. Missing opportunities remain unresolved.

## C 演练回执 / Rehearsal evidence

以下命令使用上文的 `issue125driver`，全程模型和 IETF 网络派发均为零。模拟请求来自真实 Pi 最终构造，流响应是脚本值，不能解读为费用、缓存、模型质量或审批上线证据。`simulate` 走正常墙钟。`quick` 仅用于加速覆盖路径，普通维护间隔为 1 秒，对齐仅在指定步骤推进测试运行时的时点，不作为周期实测。计时 `readyMs` 从工作进程核验后、检查 PG 身份之前至 Core 就绪，`firstByteMs` 是获得 HTTP 响应头的耗时，不代表首个输出 token。

All C trajectories used simulated responses. The natural-clock run kept ordinary maintenance and alignment timing. Quick runs shortened ordinary timing and advanced the test clock only in selected alignment steps. Readiness excludes child launch. Header latency excludes the first generated token. No provider identity, cache or quality claim follows from C.

```sh
npm run check
node --import tsx --test --test-concurrency=1 test_case/online/issue125/run.test.ts
issue125driver simulate c01 T4
issue125driver simulate c09 world
issue125driver simulate c23 strict
issue125driver simulate c24 research
issue125driver simulate c29 cold
issue125driver quick c21 cut
issue125driver quick c28 T5
# Other quick cases each have a distinct label.
issue125driver quick "$NEW_LABEL" "$CASE"
# The checkpoint worker deliberately dies after exactly one completed input.
issue125driver simulate c32 checkpoint
issue125driver resume c33 c32 "$CLOSED"
# Issue pause from another terminal during review, then wait for exit 20.
issue125driver quick c34 T1
issue125driver pause c34 "$FROZEN"
issue125driver resume c35 c34 "$CLOSED"
```

- **静态检查与演练统计。** 首次 tsc 报 `diagnostics.ts` URL 与页类型循环推断 TS7022，补类型重跑。第三次遇 B 的 TS2339，由 B 处理。末次 `npm run check` 及定向测试 4/4 通过，无跳过。测试含 SSE 身份和缺帧、账本悬空/重复/篡改、输入与独立预期、模拟与真实隔离。按原始控制器锚点回放 35 份，28 份 `FIXTURE_ONLY`，7 份 `INCOMPLETE`。35 个原 PG 均有停止回执，34 个有 journal 的域均另建 PG 导入核对并停机。私有目录约 214 MiB。c01–23 在 `b76f7de` 上使用旧 Pi 目录路径的模拟，c24–27 为 `25d17fb`，c28–31 为 `4c9ff9e`，c32–35 为 `582ea98`。c24 起仅模拟新版 Go 请求。每次独立保存工作树驱动摘要。并行实现期证据不跨版本拼接成 S 结论。
- **100k 普通退出。** c01 自然 T4 完整覆盖上界 15、35、68、97、115、148。四批长文依次对应 35、68、115、148 的实际退出，其中 68 与 148 后的相邻请求无上一批长行。另两批各有 280 行与下一批重合。9 个按 120 秒节拍执行的对齐段覆盖至事件 177，48 项检查，0 洞。39 个模拟请求按 Main、摘要、提取、对齐分别 8、15、7、9。T4 无两项严格冷用见证。c29 自然 cold 独立完成 26 个请求、两进程、四次同水位双读。上界 35、109 的册一与册三出窗，后问四个细节均命中各自原件的 0–760 区间，两条工具结果在下一请求可见。4/4 为机械候选，真实语义和采用均未测。
- **其他轨迹。** c23 strict 跨两次重启，三进程、11 个模拟请求。c24 research 15 个请求，覆盖在途短输入、同一任务的两项核验、HTTP 查询和页面、追问、重启后单执行。c09 跨停机提醒恰触发一次，迟到 1,318 ms。c21 在本地提交后注入回执丢失，按原 ID 读回并核对，再在下条输入接收后强停并恢复。c28 T5 加速 40 请求，对齐 20 段，前后头部 1,297 与 2,166 字节，不能当作无差异见证。加速 c15–19 覆盖 T1/T2/T3/T3U/TO，c12、c13、c20 分别覆盖无变化、无关 World、Settings 竞争。
- **七份未完成。** c02 纠正时误读 World 字段，`NO_ASSERTION_TO_CORRECT`，按实际 `predicate_key` 匹配并以 c04 新冻结复测。c14 冻结后工作进程源码变化，在任何调用前拒绝，c20 新冻结。c27 换进程前 HEAD 变化，保留 23 个模拟请求并停，c29 新冻结。c25 和 c32 为主动注入 SIGKILL，控制器退出 1，分别由 c26 和 c33 导入恢复，同一域总共两个请求、每步一次。c32 后再次申请后继收到 `SUCCESSOR_ALREADY_RESERVED`，未创建运行目录。c30 和 c34 为主动暂停退出 20，分别由 c31 和 c35 恢复。末次在 T1 对齐时申请，完成 review 安全边界后暂停，恢复仅执行最后一问。测试从未重用未知派发。
- **脱敏关闭清单锚点。** c01 `c9c87cffc80846521fc51e0815a3d5fd4e04236b271ab8529f6e77932c78b806`，c29 `916656a655d2b01df49b9981581521e2cd80d095bbcd84c822721293a570fe63`，c33 `cb9fb39530a3dea8077288d07a6f2bdfc71ac70636769e5c6fb1f8b355262d3f`，c35 `628d964cebf155e0e7c9e9d55a23daf6b7b36895c8bffa04877c57717739e396`。其余锚点、身份及恢复关联仅留私有回执。

Type checks and 4/4 targeted tests passed after the recorded errors. Across 35 stopped bundles, 28 replayed as fixture only and seven remained incomplete. Those seven include one field mismatch, two source or HEAD drift refusals, two injected terminations and two requested pauses. All four successors preserved prior request slots and a second successor was refused. T4 exposed two non-overlapping actual exit boundaries at upper bounds 68 and 148. The separate inventory produced four mechanical candidates from two originals. D on S still requires fresh provider, timing and independent semantic evidence.


本包 `git diff --cached --check` 通过。`npm run docs:check` 的链接阶段核对 794 份 Markdown、6,271 条本地链接，错误 0。随后本地化阶段因 A 的三份合同待登记英语翻译而退出，交 D 集成共享清单后复测。真实 Go 探针、14 条真实轨迹、独立裁定、Linux、CI、部署与归档均不在本包结果内。

The staged diff and 6,271 local links passed. Localization stopped for A's three pending contract translations. D owns the shared manifest and rerun. Live probe, all 14 live scenarios, independent assessment, Linux, CI, deployment and archiving remain outside C.
