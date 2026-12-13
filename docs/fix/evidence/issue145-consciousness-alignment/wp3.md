# #145 WP3 · 历史修复权威与回执 / Historical repair authority

2026-12-12 · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main`.
[批准计划](../../fix_20261212_issue145_consciousness_alignment.md) · [R1–R3](plan-review.md) · [WP1 接口](wp1.md) · [英文计划](../../fix_20261212_issue145_consciousness_alignment.en.md)

调度转达 Master 的执行批准。Codex collaboration 独立执行 session，按本轮指定的 Astra high 角色执行，未另取 served-ID 回执。并行起点 `1368eab`。实现与 fixture 提交 **`ca703156b3248b4b311dbaa20d158c0e7ee83b29`**，直接父提交 `927882891e82bb06d1ea8cb058c540184ad4a43a`。采用 WP2 `f8e7662` 的宿主 `readSourceRange` 拼接认证接口，单次底层原文读取仍遵守 #144 上限。没有改动 stored schema、API wire、默认 Host 接线或普通 summary v5。

The code commit above covers the authority and offline fixtures. It depends on WP1 and WP2. WP4 still owns default Host binding and end-to-end recovery. No deployed resources, shared database, model credentials, live requests, push or merge were used.

## 实现与交接 / Changes and integration

- `memory-state.ts` 为 Main 和 alignment 共享同一准备、状态检查、容量、投影、结果、回执和事件构建管线。Main v1 仍以当前 CLAIMED 输入作为来源，保留原 payload hash 的恢复兼容。历史入口只准备，不单独提交 memory。v2 payload、真实语义时间、HOST / ALIGNMENT、finding、证明和原件身份关联在回执中。字段修改校验目标 revision、精确前像及来源，保留原进展、剩余范围、真实活动、来源事件、语义时点、解释和 Task 链接，只增加来源指针、版本及回执关联。普通 lifecycle 继续检查顺序、终态、未知效果与剩余范围，历史动作没有 reopen。Main 的 HOST Task refinement 排除 ALIGNMENT。
- `alignment-authority.ts` 导出 `alignmentAuthority`。observe 认证当前 owner、已选片段和判断，持久 PENDING 后才能 prepare。稳定身份绑定域、会话、原件、引文、目标类型和规范 scope。覆盖同源引文边界移动、已否决候选、重复发现和已采用内容丢失后的同血缘复核。prepare 在同步 publish 回调内核对发现时的 job、原件、当前前像、依赖和 WP2 assertForward 返回值，检查证明精确绑定当前 journal 与事件上界，仅 CONFIRMED 可执行。WP1 把返回的 records、events、finding、job 及 schedule 一次写入 journal。
- `alignment-evidence.ts` 对照 typed Log、有效 World、Task 与 Settings 依赖。新事项用 text 和可选 item.constraints / item.decisions，值需来自原引文。字段修正用指定条目的旧值，追加用 null 前像，删除用 null 新值，source_refs 用完整旧数组和 null 新值。只接受现有合法 Task 链接。源失效、目标或相关依赖变化触发 STALE，WP2 replacement 清空前向游标并交还发现路径。无关事项变更基于当前投影合并。
- `memory-extraction.ts` 抽出纯引文校验，另加保守的助手承诺筛查。输入必须是同会话真实 MAIN 事件、final assistant、stop、无工具调用、未撤回，精确完整引文等于承诺正文。MODEL 只可创建承诺。未调用普通提取 enqueue/run/merge，未新增、复用或修改普通 job、键或 proof。表述筛查不能穷尽语言或代替语义判断，非显式、含糊或未识别的说法不自动采用，后续履行或取消由 WP2 核对。
- `alignment-world.ts` 通过 #146 World.preview / propose 独立准入并保存真实操作回执。推断、报告和竞争项保留原审批策略。已有 World 操作时重绑回执，拒绝或撤销不会凭重复观察变成事实。与 WP2 协调后，仅在 `memory-alignment-contract.ts` 把 proposal.world_change 的旧记录类型改为 #146 实际接收的 WorldEdit。只支持事实 ASSERT / CORRECT / RETRACT，不为历史模型提供实体管理或授权入口。
- `main-tools.ts` 和 `memory-state.ts` 提供 Main 的只读 `memory_state(view=alignment_findings)`。有限分页返回处置、scope、typed refs 与回执 ID，原文走既有受控读取。只指针或未解决不写入常驻记忆。

Field patches retain progress, residual scope, source and activity history. Lifecycle deltas keep ordering, terminal and Task guards. A confirmed finding is published with the memory changes in one owner frame. World admission commits separately through #146 with recovery by operation identity. The historical MODEL path reuses pure quote validation only. Its conservative speaker and wording screen is incomplete across languages. Semantic coverage still depends on the forward judge and real-model evaluation.

## 正确性、首错与边界 / Verification, first failures and limits

使用私有临时 App/Store、合成来源、受控时钟和 fixture transport。测试文件为 `test_case/offline/issue145/wp3-authority.test.ts`。每项独立目录，无真实模型。WP3 suite 使用 WP1 真实 owner 和提交机制，前向判断/覆盖以合同桩测试。没有把桩当作完整历史轮转或 online 语义成绩。

```sh
npm run check
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/wp3-authority.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 --test-name-pattern='MODEL cannot' test_case/offline/issue145/wp3-authority.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue124/{memory-state,main-delta,task-semantics,recovery,source-admission}.test.ts test_case/offline/issue144/authority-natural.test.ts test_case/offline/issue146/{world-admission,world-isolation}.test.ts test_case/offline/issue147/{regression-source,regression-repair}.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 --test-name-pattern='MODEL final|already recorded|last-moment keep' test_case/offline/issue145/wp3-authority.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 --test-name-pattern='HOST progress|losing its alignment' test_case/offline/issue145/wp3-authority.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 --test-name-pattern='one superseded World' test_case/offline/issue145/wp3-authority.test.ts
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=1 test_case/offline/issue145/wp3-authority.test.ts test_case/offline/issue124/{memory-state,main-delta}.test.ts
npx prettier --check src/pi_secretary/src/{alignment-authority,alignment-evidence,alignment-world,main-tools,memory-alignment-contract,memory-extraction,memory-state}.ts test_case/offline/issue145/wp3-authority.test.ts
git diff --cached --check
npm run docs:check
```

- 首次 tsc 的本包错误为引文函数的类型谓词导致反向 filter 推断为 never[]，改为 boolean。同期 WP5 尚有未写完的 diagnostics / TUI 类型错误。末轮 npm run check、Prettier 和本包 staged 空白检查均通过。
- WP3 首批 5/5。扩到 12 项后首次 11/12，手写普通文本 WITHDRAWN 被 Store 以 WITHDRAWAL_NOT_ATOMIC 拒绝。改为真实附件导入、绑定和 withdrawAttachmentInput，定向 1/1。后续 16/16、21/21。最终 **29/29**，其中 WP3 **22/22**，另含 #124 Main 与 memory-state 7 项。普通漏提基线使用 fixtureStream 经真实 enqueue、runExtraction、mergeExtraction 返回空引文，随后对齐精确新增一次，核对普通 job 和 MaintenanceCycle 数据不变。
- 中途 10 文件回归 TAP **52/52**，零失败、零跳过，包含上述 7 项。该次 TAP 完结后包装脚本向 zsh 只读变量 status 赋值报错，外壳 exit 1。末轮改用其他变量收集状态，29 项命令 exit 0。后补内容集中在更严格的历史来源、World 已有操作、旧活动时间、拒绝与故障恢复检查。
- R-B2/B3、R2-B1/B2、R2-N1/N3、R3-N1/N2/N4 包括任务错配、HOST 例外隔离、旧时间与 PARTIAL/WAITING 保护、同一原文中已替代事实与仍有效限定分开、无变化、拒绝跨轮/引文重叠、旧承诺不复活、发布前最后一刻 keep、World 成功后丢失 alignment 帧再恢复。R3-N3 的完整缺页与恢复属于 WP2 / WP4。
- 另以忽略目录内临时脚本 `env -u SECRETARY_TEST_DATABASE_URL npx tsx .local/wp3-coupled.ts` 手动注入 `ctx => reviewAlignmentSegment(ctx, alignmentAuthority)`，走 WP1 runner、WP2 实际审阅和 WP3 实际写入口。单条合成 Master 约束与模拟 JSON 判断的三段分别为 history NO_CHANGE / PENDING、forward-check COMMITTED / ADOPTED、history NO_CHANGE / ADOPTED。只生成一条 memory delta。此项是非门槛的联接检查，默认 Host、普通优先级、持久进程恢复、v5 生存/拒绝、原文退出隔离仍由 WP4 交付。真实轨迹、后续 Main 使用、#125 成本、CI 及独立复核未在本包验证。

The final focused run passed 22 authority tests and 7 existing Main tests. The earlier 52-test regression includes those 7. Its TAP stream passed before a shell wrapper error. The first invalid withdrawal fixture was corrected using the actual attachment workflow. The three-segment coupled smoke used synthetic judgments. It does not establish live semantic outcomes, default scheduling, coverage at scale or downstream Main use.

文档检查通过，679 个 Markdown 文件、4,750 条本地链接零错误，140 sources / 142 localized pages / 875 translation units current.
