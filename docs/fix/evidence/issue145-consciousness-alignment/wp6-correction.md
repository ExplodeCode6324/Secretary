# #145 WP6 · 字段替换的读取与反向覆盖 / Reading and protecting field corrections

2026-12-12 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-correction` → `codex/issue145-consciousness-alignment` → `main` · [批准计划](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [WP0](wp0-freeze.md) · [WP3](wp3.md) · [WP4](wp4.md)

调度转达 Master 授权。Codex collaboration 独立执行 session，未另取 served-ID。起点 `725e0ed`，产品及前两项测试 `d7983b9002bcc4167a8c31a621f2fa16c93081b6`，补充第三项测试与双语手册 `fe96081af3e566cbae04f60c949f2fba705455c7`。无实模派发、部署实例、共享服务、推送或合并。

## 在线首错与边界 / Initial live failure and scope

- 只读核对 WP6 P6 T1 候选的提问前快照、请求及工具结果、回答、audit。旧规格在 World 已被替代，HOST / ALIGNMENT 经过前向校验后精确改写单条约束，保留同一原件的另一项要求。Main 仍按旧规格作答，并误认修正后的值为过时值。原始对话、创建工具结果、摘要与原义务范围保留旧表述。工作记忆和 `memory_state` 提供修正值及回执 ID，却未说明该字段的来源和替换关系。多次重复的历史记录不应成为更新的依据。
- 首个 history 无效判断请求了未提供的目标 ID，替代作业恢复。随后一次 claim 错误也曾恢复。最后同段连续四次错误分别为提案缺 scope、非法 verdict、请求未提供的承诺 ID、提案缺 quote。末轮曾提出反向覆盖。连续无进展阻塞保留为真实失败。另据 WP6 报告，P6 T2S 出现将已提交的 Master World 编辑误作聊天中未经证明的记忆请求。该场景的实际判分由 WP6 保管。
- 私有冻结、请求、响应、原件、审计链与运行配置仍归 WP6。本包只读核对问题，未改历史证据。需要新冻结下的真实语义判读和后续 Main 结果。

The P6 T1 field write succeeded but the later answer reversed the correction. Main received several historical copies without the field's replacement relation. Invalid assessments, missing proposal fields and out-of-range context IDs also exhausted the existing four-response bound. WP6 separately reported an attribution error for a committed owner edit on T2S. These failures remain on record. Only WP6 runs and assesses new live requests.

## 方案 / Changes

- `memory-field-corrections.ts` 按目标取 ADOPTED finding、HOST / ALIGNMENT 字段回执与精确前像，核对同会话、目标版本范围、仍保留的值或已删除的目标、原件有效性。当前有效且无冲突的 Master World 或有效 Master Log 支持逐主张说明。来源失效只提示重查。说明按容量限制，头部继续遵守 32 KiB，保留按目标查询路径。普通摘要、Settings 重建、Main 头部、事项工具读回与对齐 ledger 均能看见。仅描述证据，不授予 v5、Task 或待审提案新权限。
- 在通过完整前向检查、实际写入前，`memory-state.ts` 拒绝同一或较早来源对仍受支持字段的精确倒改或删除替换值，留下 `MEMORY_SUPERSEDED_FIELD` 未解决发现。守卫只比较这一字段的来源，继续允许较早原件补其他有效限定和新 Master 决定恢复旧值。仍逐字段执行 revision、preimage 和来源校验。没有改写原摘要、obligation_scope、residual_scope、活动、进展、原始对话或工具历史。语义改写及跨字段指代继续依赖模型判断和完整前向核对。
- `main-memory.ts` 仅在有效、活跃、无冲突、未过期、同版的 MASTER World 事实全部由 `MASTER_UI` 的 `world.owner_requested` 支撑时，向正文读取附加 `owner_evidence`。这不代表聊天引语或执行许可。Task、推断及失效事实没有这条说明。
- `alignment-judgment.ts` 明确枚举、逐片短键、提案必填项和来源白名单。已确认无效响应按四类给出固定提示，预算不足则保留原提示。重试只在系统消息添加宿主说明，原始用户数据包、来源/依赖冻结、重试计数与每段至多一个请求不变。截断仍执行原有容量策略。未回显模型的错误文本或放宽分类器。

A bounded, read-only annotation links an adopted field to its original source, semantic time and exact replacement. It preserves scope, activity and unrelated terms. It also reaches ordinary summary requests without changing v5 authorization. Equal or earlier evidence cannot directly reverse a supported replacement. Independent older constraints and newly authorized reinstatements remain eligible. World reads distinguish committed owner edits from chat quotes. Format retries add fixed, budget-checked guidance to the system message only. Semantic paraphrases and cross-field ambiguity still require model interpretation and complete forward verification.

## 离线证据 / Offline evidence

安装复用 [WP1](wp1.md) 指定的本地 Git 对象与锁定子模块，执行 `npm ci --no-audit --no-fund`。以下命令在隔离开发检出运行。使用自有临时 Store、受控时钟、离线响应，仅压力回归使用自建 PostgreSQL 18.6。

```sh
npm run check
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 \
  test_case/offline/issue145/{wp2-review,wp3-authority,wp4-product,wp6-response}.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 \
  test_case/offline/issue145/wp6-correction.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 \
  test_case/offline/issue145/{wp2-review,wp3-authority,wp4-product,wp4-maintenance,wp6-response,wp6-correction}.test.ts \
  test_case/offline/issue124/{memory-state,main-delta}.test.ts \
  test_case/offline/issue144/{authority-natural,sources}.test.ts \
  test_case/offline/issue146/{world-admission,world-isolation}.test.ts \
  test_case/offline/issue147/regression-pressure.test.ts
# Independent pressure rerun. Use a new private data root after clearing
# inherited PG and test connection variables. Verify ownership before testing.
umask 077
pgroot=$(mktemp -d "$PWD/.local/p.XXXXXX")
mkdir "$pgroot/s"
initdb --no-locale -E UTF8 -A trust -U corr -D "$pgroot/d"
pg_ctl -D "$pgroot/d" -l "$pgroot/pg.log" -o "-h '' -k $pgroot/s -p 55684" -w start
trap 'pg_ctl -D "$pgroot/d" -m fast -w stop && (pg_ctl -D "$pgroot/d" status || test "$?" -eq 3)' EXIT
export SECRETARY_TEST_DATABASE_URL="postgresql://corr@localhost:55684/postgres?host=$pgroot/s"
# Check client host, real data_directory, role, listen_addresses and inet_server_addr().
npx tsx --test --test-concurrency=1 test_case/offline/issue147/regression-pressure.test.ts

npx prettier --check $(git diff --name-only 725e0ed | grep '.ts$')
npm run docs:localize
npm run docs:check
git diff --cached --check
```

1. 首次 tsc 提示 ledger 在非焦点记录省略 source_refs 后不能作为完整 WorkItem，改在字段投影之前生成说明。初步回归 56/56。首批新测试 1/2，压力触发的真实普通摘要新增无关事项，跨 Main 输入直接比较全头部不成立。改为核对修正事项、请求及后续重启前后的对应快照。首次测试类型检查发现对只读 stream 赋值。移至测试 app 创建时注入。中途出现未执行异步函数体却显示成功的假通过及消息类型错误，tsc 发现并修复，未计入结果。
2. 修复后新测试 2/2，再扩展为 **3/3**。第一项用普通摘要后注入的合成旧事项、真实 owner 编辑、默认 pump 与合成判断，验证仅一项修正、WAITING 与同源限定保留、来源真实时间、Main 首次请求与 `memory_state` 读回、错误前向判断仍无法直接倒改、重启及撤回。第二项通过默认入口连续注入三种格式错误，验证同一数据包、固定提示、无错误覆盖和最后恢复。第三项验证早期独立限定可补、PARTIAL 及新活动时间保持、较新 Master 决定可重新采用旧值。人工构造输入和判断不证明自然遗漏或实模语义。第三项加入时大组仍在运行，结果重叠，不累加。独立三项日志 SHA-256 为 `558fb53b951d4ba65d6149e5e6b3bc0137466f28c84708b7fabc9ca8116d730d`。
3. 扩展回归实跑 108 项，其中 107 通过、0 失败、1 跳过。启动于产品 `d7983b9`，加载新增测试时已包括第三项。日志 SHA-256 为 `80a1353402a7b4924837707a5b9d98f23b901668d24a86168895416ff3eb9fdf`。跳过的 #147 压力回归另建独占 PG，本地 socket、数据库角色和规范数据目录匹配，监听地址为空、服务端 IP 为 null。独立复跑 **1/1**，20 个批次中 19 已处理、1 待处理、压缩 18 次。日志 SHA-256 为 `592407b4628bde217daf6e77501fe9bc9cd289786683631edcbfede0dd1f0129`。退出时确认本实例已停服。tsc、Prettier、空白及文档检查通过，698 Markdown、5,077 条本地链接、148 个源文件、150 个本地化页面、930 个翻译单元。

The larger run passed 107 tests with one PostgreSQL skip. The skipped pressure case passed separately on a verified private socket-only cluster, with 19 completed boundaries, one pending and 18 compactions. The cluster was stopped and its status checked.

The initial type check caught an incomplete ledger row. The first new suite passed one of two tests because a real pressure summary added unrelated items between observations. Type checks also caught an invalid stream assignment, message types and a test callback returning an unexecuted function. The corrected focused suite passed all three cases. These fixtures verify transport content and host behavior, with scripted judgments only. No live answer, complete benchmark, CI, independent review or deployment is claimed here.

## P7 后续修正 / Follow-up on P7

P7 T1 的提问前快照中，事项的两个可编辑列表都为空，原值在复合摘要和原始义务范围。只读核对请求与响应，四份相关提案中三份给出精确的完整旧摘要和只改一处的新摘要。首份因整段新摘要不在引文中被拒为 `UNSOURCED_PATCH`。另一份误把摘要片段定位到空列表首项，前向判断虽确认，写入时仍被 `MEMORY_FIELD_PREIMAGE_MISMATCH` 拒绝。最终 Main 查到 World 新值，却因事项冲突要求确认。没有提问前修复证据。普通维护的候选处置不在本补丁中处理，未代签审批。

程序 `84982a42e58661c236044b52d0fe91172c4bab35` 接在 `e1750c9` 之后。含事项的发现请求区分真实列表元素和摘要片段，摘要前向请求核对变动主张和保留条件。完整前像、目标 revision、精确 scope、来源引文与完整前向 proof 仍是门槛。

- 新的 `replace.from` 必须在旧摘要中唯一，`replace.to` 逐字来自当前认证引文。只允许使用二者重建出完全相同的新摘要。无模式、模糊匹配或跨字段替换。对齐增量保留完整前后像及局部证据，读回只注明替代片段。
- 已有整段引文写法保留。缺少显式片段、完整新摘要又不在引文中的提案，只接受受限的 World 校验。当前引用须为有效 Master World 事实的完整值，直接替代同主体、谓词和主题下有活跃证据的已替代 Master 事实。两份事实之间仅允许单个完整 Unicode 词变化。该词必须在摘要中唯一，并且同一替换逐字重建完整新摘要。保存前序 World 身份和 revision，相关版本进入依赖。两种核验同时适用时须同时通过。
- 既往列表定位错误保留。只有同一来源和目标的另一份合法摘要提案才能在此路径重开对应未解决前像错误。旧 proof 不复用，必须重新持久化 pending 和检查全部后继。语义指代及引文覆盖的含义继续由判断模型和前向核对负责。分词边界不清、旧词重复等不满足精确校验时，不从模型改写反推授权。含事项的发现提示改变，模型回答和容量分段可能变化。

The live P7 T1 trace exposed a general authorization gap. Three proposed complete summaries retained the sibling clause, but the host required the whole new summary to occur in a quote about just one change. Another proposal pointed at an empty list. Main later found the corrected World value but still asked for confirmation. The new contract verifies the complete preimage, one unique phrase, its sourced replacement and the complete reconstructed result. A linked pair of Master World facts can witness a single whole-word substitution. Invalid list edits are never redirected. An eligible new proposal must pass a new forward check. Scope, lifecycle, ordinary approval policy and unrelated clauses stay unchanged.

```sh
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 \
  test_case/offline/issue145/{wp2-review,wp3-authority,wp4-product,wp6-response,wp6-correction}.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/wp6-summary.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/{wp6-summary,wp6-correction}.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/{wp3-authority,wp6-summary}.test.ts
npm run check
npx prettier --check $(git diff --name-only e1750c9 84982a4 | grep '.ts$')
npm run docs:localize
npm run docs:check
git diff --cached --check
```

初期回归 59/59，期间补强回执片段读回检查以及重新提案须已有 CONFIRMED 前向记录。新测试首次 3/3，最终修正两文件 6/6，权限和摘要两文件 25/25，重叠不累加。后两组日志 SHA-256 分别为 `b45d068879cf539bd671ff930a9cd1a8d5eff1584aff0d258a1094b9ab0f54de`、`ae49123c97dbd6325e48e7283822d132bfa2089b561a7b78a64db82168771d85`。合成 fixture 覆盖唯一性、错字段、缺引文、越界改动、同句未变条件、World 前序版本、Log 纠错重提及前向证明、旧活动与范围保持。未开展新的实模派发，真实 P7 后续结果由 WP6 独立冻结和判读。

Early regressions passed 59/59. The focused tests passed 3/3, followed by overlapping final runs of 6/6 and 25/25. No hosted CI, deployment or live semantic result is inferred from those offline fixtures.

## P8 范围读取的原件归因 / P8 attribution on World ranges

只读核对 P8 T5 的审计与 Main 实际请求。事件 216 是按主体的 `memory_read`，245 是按谓词的 `memory_list`。两条路径都给出完整的 `fact.value`、引用和当前权威状态，却漏掉单条读回的 `owner_evidence`。Main 后续质疑已生效 Master 编辑的归属。P8 T1 事件 135 单条读回已有说明。原始日志不公开，直接用 Log 索取 `world.owner_requested` 返回 `unsupported_source` 的边界保持。

程序 `4618dc1ca142eddf6bf624901496882ba41966c4` 接在 `04362a2` 之后。Main 在共享来源层完成过滤和分页后，为当前 World 范围及单条读取统一验证原件。事实须有当前同版权威、完整有效证据、未过时，且唯一原件是与事实创建一同提交的 Master 界面请求。另一提案即使可以合法引用同一事件，也不能借用该直接编辑标记。每页合并检查原范围内冲突与当前全部事实的冲突，覆盖筛选范围外和分页后新增的竞争记录。显式历史范围和指定时刻范围省略标记。搜索、原始日志、Task、候选准入和底层共享读合同未变。说明占用工具结果容量，仍由原有的预算与续读处理。未暴露批次内其他记录。未改动普通摘要中的语义关联。

P8 T5 events 216 and 245 both supplied complete facts to Main without the annotation present on a single read in T1 event 135. Main now checks direct creation in the same committed frame as the original Master UI request on single reads and current World pages. The page check includes current conflicts outside the selected range. Merely citing an earlier edit does not identify a new proposal as that direct edit. Historical and explicit as-of ranges omit the annotation. Existing source permissions, tool capacity controls and continuation handling remain in place.

```sh
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/wp6-world-range.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 \
  test_case/offline/issue145/{wp6-world-range,wp6-correction}.test.ts \
  test_case/offline/issue144/sources.test.ts test_case/offline/issue146/{world-admission,world-isolation}.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 \
  --test-name-pattern='Main list/read works|Main rejects unsupported|capacity continuation|nested capacity' test_case/offline/issue144/main.test.ts
npm run check
npx prettier --check src/pi_secretary/src/{main-memory,main-tools}.ts test_case/offline/issue145/wp6-world-range.test.ts
npm run docs:localize
npm run docs:check
git diff --cached --check
```

专项首轮 2/4。连续工具调用各自推进日志，测试误把不同页的日志水位当成相同，另一个撤回样例遗漏主体。按每页实际水位检查引用，并补全合法撤回参数后 4/4。含该专项的回归 29/29，另跑 Main 工具 4/4，均无跳过。两组日志 SHA-256 分别为 `cacb91e8be429eaa214df4cbb9e4561da5e3a329ec93538386f4158825b053de`、`2de589951e54afd9f5c9f2eb6b82daf493846fdff42240336a2e13e50cb622ce`。验证了同页原件与单条提示一致、私有相邻编辑隔离、重启、待审与引用旧事件的提案、过期及撤回、分页后冲突、完整 JSON 续读及跨会话限制。没有新增实模请求，T5 的最终归因仍待 WP6 新冻结复测。

The first run passed two of four fixtures. The other two assumed a common journal watermark across separate tool calls or omitted the retraction subject. After correcting these fixtures all four passed. The larger run passed 29/29 including those four, and four additional Main tool regressions passed. No new live request was sent. T5 attribution in the final answer still requires a fresh WP6 observation.
