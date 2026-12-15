# #125 × benchmark #8 · P12 普通摘要长度 / Ordinary summary limits

2026-12-15 HKT · `codex/benchmark8-p12-summary` → `main` · [中文 R2](../../fix_20261215_issue8_summary_limits.md) · [English R2](../../fix_20261215_issue8_summary_limits.en.md) · [原同段反馈 / Prior feedback](p7-core.md)

## W11 保留的失败 / Retained W11 failures

以下为派发会话与其独验者提供的脱敏结论。修复端未读取或重放原件。W11 严格预检仍为 **INCOMPLETE**，S 完成 12/34，动作 13 为 UNKNOWN。第 42 笔摘要 1863 个 UTF-16 单元，超出 63。唯一重试的第 48 笔数组为 3449 B，超出 173 B，先触发整组拒绝。独验另测得单项 1823 单元。原判和首错不变。

These redacted findings come from the dispatch session and its independent examiner. The repair team did not access or replay the original records. W11 remains **INCOMPLETE** at 12/34 S actions with action 13 UNKNOWN. Reply 42 had 1863 UTF-16 units in one summary, 63 over. The only retry, reply 48, failed first on 3449 bytes for the array, 173 over. Independent measurement also found 1823 units in the summary. Both decisions and the first failure stand.

1. **覆盖后原文仍驻留。** 上一份已发布工作记忆将来源上界从 162 推进到 269，覆盖 13 个事件。第 38 笔模型给出 5 条约束，宿主恢复 1 条。6 条中 3 条已有权威，3 条仍是待审提案。重建候选为 6980 B，散列一致，第 39 笔已收到这份记忆。首次裁剪时提取尚未结束，只退出更早周期的 3 条原文，17 条降到 14 条，原文字节 86593 → 85497。112815 → 111623 是估值。这一周期的 13 条全留。随后提取覆盖 6/6，仍待 owner 裁决提案。12 份已收输入均未指明该提案，未见漏执行已授权的裁决。未退出仍记为失败。

   **Raw content stayed resident after summary coverage.** The earlier publication advanced the source boundary from 162 to 269, covering 13 events. The host restored one constraint alongside the five in reply 38. Three were authoritative and three awaited review. The reconstructed 6980-byte candidate matched the recorded digest and reached request 39. Extraction was still pending at the first crop. Only three older records left, reducing the count from 17 to 14 and raw bytes from 86593 to 85497. The change from 112815 to 111623 refers to estimates. All 13 current records remained. Extraction later covered 6/6, but owner disposition of proposals remained outstanding. None of the 12 accepted inputs identified that proposal. The evidence shows no missed authorized disposition. The exit failure stands.

2. **摘要混淆了不同范围的两批输入。** 逐事件核查发现，第 36–37 笔跨分片将两批视作同一批，后一批已获回答却被记作未答。第 38 笔已可见答复，候选仍未纠正，随后发布。此语义失真仍记为失败。两项结果都留作后续系统设计输入，本轮长度提示不保证修复它们。

   **Two batches with different scopes were conflated.** Event-by-event inspection found that replies 36–37 treated both batches as one across segments. The latter was recorded as unanswered despite an existing answer. The answer was visible on exchange 38, yet the error persisted through publication. This semantic failure stands. Both observations inform future system design. Length guidance alone offers no assurance of resolving them.

## 实施与复核 / Implementation and review

- `6520752227e8e8f43122c8ad1c9f7419c56ffee4` 记录双语方案与两轮计划复核。原 R2 送审稿 SHA-256 中文 `4d304eab17086dd8543d330910b5c2417c94c4afd6d5f9bc4ae4203481e31e6c`，英文 `292e489353a94e7081c1e9e690d35bc0631c041f7df33fb003199921e82b9a80`。 / The plan commit records both review rounds. These digests identify the Chinese and English drafts before review dispositions.
- `daa0f542c90bd72c688b32f9e509620836bd52e9` 在 [summary.ts](../../../../src/pi_secretary/src/summary.ts) 和 [summary-output.ts](../../../../src/pi_secretary/src/summary-output.ts) 为新普通计划冻结 v4。标记互斥，v3 保留低十位。v4 在解析唯一正常结束的完整响应时，用私有符号、单次调用的 WeakMap 和原始异常对象确认本地错误，再核对未经裁切的错误全文。单项使用 `0x400`，整组仅用 `0x800` 并跳过内容复查。失败稿、数值样本和异常正文不进入提示。沿用原检查点绑定、预算、权限、退避和保护。 / New ordinary plans freeze v4 with distinct markers. V3 retains its original ten bits. V4 requires a single complete stopped reply. A private symbol and a per-call WeakMap identify the original local exception before its full text is checked. A summary failure adds `0x400`. An array failure uses `0x800` alone and skips further inspection. Feedback excludes rejected content, measured values and exception text. Checkpoint binding, budgets, authority, backoff and protection remain unchanged.
- `48306f9a0a3666e607dfc8da64a002637d32b2b8` 同步[中文手册](../../../memory-and-prompts.md)、翻译表、清单和[英文手册](../../../en/memory-and-prompts.md)。 / Updated both guides, the translation catalog and its generated manifest.
- Claude Code 静态复核 R1 针对 `daa0f54` 给出 **CHANGES_REQUIRED**，回执 `6d6311a6c5d7551584adf46a964d8d49a1bac757afb3d2ab6d56897e71320732`。送审摘录缺少系统前段和请求体。实际系统保留 `Return 1–12 items, never an empty items array.`，请求保留 `candidate_item_limit: 12`，删除的是重复描述。新增普通与 World 正反例验证，无需再改提示。两个生产模板都保留重写和去重说明，任意自定义正文沿 R2 追加 v4 标记。恢复入口原本先验合同再验检查点，无生产调用方依赖损坏合同和检查点的报错先后。v2 仅收紧无效时间表。 / Claude Code R1 flagged a missing item cap in excerpts that omitted the earlier system sentence and the request body. Both still carry the cap. Focused tests cover ordinary and World plans. Both production templates include rewriting and deduplication guidance. Custom systems retain their own text and append the v4 marker. Recovery already checked the contract before the checkpoint. No production caller depends on the error order for corrupt records. V2 rejects malformed time tables.
- Claude Code R2 对同一产品提交撤销上述阻断，**PASS_PENDING_CI**，回执 `c077209ec82086d3bdca106c3c8ff39b1913af4c473ec1524bb8d2175b2b9294`。两次均仅静态检查送审摘录。 / R2 withdrew the blocker on the same implementation. Both rounds were static reviews of supplied excerpts.
- `360f71d3ec08340fabae689abc6b371d2c4a5216` 记录 T12 测试及离线准入检查所用分支，未改矩阵或门槛。 / T12 added tests and pinned the branch used by the local admission check. The matrix and thresholds remain unchanged.

## 定向验证 / Focused checks

仅用空 HOME、私有 TMPDIR、双禁、操作系统禁网和脚本流，无数据库连接。下列三组为提交前检查，共 **27/27**，各组退出 0，均无跳过、取消或待办。脚本对照和重复运行另计。 / The scripted checks used a clean HOME, private TMPDIR, disabled target and judge, OS-level network denial and no database connection. The three precommit groups below total **27/27**. All exited 0 with no skips, cancellations or pending cases. Archive controls and repeat runs are separate.

| HEAD 与工作区 / HEAD plus working files | 通过 / Passed | 证据 / Evidence |
| --- | --- | --- |
| `6520752` + 分支与对应断言 / branch and admission assertion | 1/1 | [准入 / Admission](../../../../test_case/online/issue125/integration.test.ts) |
| `daa0f54` + 既有测试修订 / revised regressions | 16/16 | 同段反馈、时间、恢复、标记、World 与作用域 / Feedback, timestamps, recovery, markers, World and scope |
| `48306f9` + 最终 T12 工作区 / final T12 files | 10/10 | [双限 / Limits](../../../../test_case/offline/issue125/summary-limits.test.ts) · [版本 / Versions](../../../../test_case/offline/issue125/summary-versions.test.ts) |

```sh
node --import tsx --test --test-concurrency=1 --test-name-pattern '^integration admission' test_case/online/issue125/integration.test.ts
node --import tsx --test --test-concurrency=1 --test-name-pattern '^(one bounded hint|only current, visible|a scripted correction|failure advice|v1 and v2|an unscoped item|same-segment repair|an unmarked saved|a missing output marker|ordinary marker|ordinary retry explains|ordinary output binds|ordinary raw and World|only new scoped ordinary)' test_case/offline/issue125/summary-{feedback,time,recovery,output}.test.ts test_case/offline/issue145/closeout-{feedback,t4,to-scope}.test.ts
node --import tsx --test --test-concurrency=1 --test-name-pattern '^length (limits|contracts)' test_case/offline/issue125/summary-{limits,versions}.test.ts
```

- 单项 1800/1801、事项 12/13、列表 16/17 和单串 1200/1201 分别通过和拒绝。紧凑、缩进及转义输入重序列化后等价。4096、3276、3001、2400 B 恰等通过，多 1 B 拒绝。双超先拒整组。普通与 World 提示分别 5537 → 5512 B 和 5760 → 5735 B。32000 输入、2048/4096 输出配置，原预留下可用空间 6841 → 6866 和 6617 → 6642。旧 256 边界通过，新 255 仍阻断。 / Item, count, list and string limits pass at equality and fail one unit over. Equivalent JSON encodings give equal counts. Each of the four byte limits passes at equality and fails one byte over. Aggregate rejection takes precedence. Both prompts shrink by 25 bytes, preserving the old minimum room and rejecting 255.
- 2049 个合法掩码按低位、单项、整组分组，最大 UTF-16 单元 / 双转义字节依次为 508/514、511/517、244/250，原双转义预留 3590 B。15 个伪错或坏 JSON 对照均未置高位。旧合同保留请求字节。相同键不同循环独立发出，同循环异正文在新发前拒绝，原 v3 同槽复用响应。 / Across 2049 legal masks the three maxima stay within 512 code units and the 3590-byte escaping reserve. Fifteen spoof or malformed JSON controls set no length bits. Separate loops isolate identical keys. A changed body in one slot fails before sending, while exact v3 recovery reuses its stored reply.
- 普通维护在第二片失败，重启后 299999 ms 不发，300000 ms 仅重试该片。短答保全事实、约束、引证、冲突和条件目标，随后分片清提示但仍用减额。再次双超则保留进度、原文及保护，不签完成证明，退避 30 分钟。 / A second-segment failure survived restart. No retry at 299999 ms, only the failed segment at 300000 ms. A concise answer kept the fixture facts, rule, citation, conflict and conditional goal. Later segments cleared advice while retaining the reduced cap. Repeated excess preserved progress and raw protection, withheld proof and scheduled the 30-minute backoff.

## 首败与复测 / First failures and retests

- 合成旧头首轮缺来源引用，单项先报结构错误，整组已现反馈缺口，0/2，退出 1。补引用后相同脚本在 `2c2cd44` 仍 0/2，退出 1，两类原生错误均正确却给同一通用提示。对照 `daa0f54` 为 2/2，退出 0，原生错误和重试键一致，提示区分首因。 / The first archive fixture lacked a source reference and failed schema validation on the summary case. After fixing the reference, both old-head cases still received the same generic advice. The identical script passed both on the new product while retaining native errors and retry keys.
- 新增双限初跑 1/4，退出 1。备用档填充量为 −41，两项中片用例只生成两片。夹具初值 800 → 700、重复数 3200 → 4200 后 4/4，版本组 6/6，退出均 0。独立辅助断言漏设输出档，默认档得到 8192 B 而预期 4096 B，退出 1。指定 8192/16384 输出档后两模板四轮均通过，退出 0。 / The first limits run passed one of four due to negative padding and two undersized multi-segment fixtures. Corrected fixtures passed all four plus six version checks. A separate probe initially used the default output tier. With the intended explicit tiers, both templates passed all four rounds.
- 生产两文件与 T12 九文件分组执行 `tsc --noEmit` 和 `prettier --check`，`git diff --check` 和 `npm run docs:check` 均通过。首次文档检查退出 0，禁网环境报告 Git 文件监视器通信警告，随后独立的差异统计停滞，终止本次统计（143）。仅在复查命令中关闭该监视器后文档与差异检查均退出 0。 / File-scoped type, formatting, diff and documentation checks passed. The first documentation check exited 0 with a Git file-monitor warning under network denial. A later diff-stat command stalled and was stopped with exit 143. Rerunning the documentation and diff checks with process-local monitoring disabled exited 0.

## 整合复核与干净提交 / Integration review and clean commit

Claude Code 复核 `daa0f54` 至 `360f71d` 的文档与测试增量，沿用 S12 代码 R2，**PASS_PENDING_CI**，回执 `d0e0183d2491c5459c439edc9abec8aa6f1b3d60bc255f865989ec8043e6819d`。复核者未执行测试。已知边界包括最坏渲染仅余 1 个 UTF-16 单元，旧版系统黄金样本覆盖无范围的普通计划，未单独固定旧 World v3。两种新系统均已固定。

Claude Code reviewed the documentation and test changes from `daa0f54` to `360f71d` and retained the R2 product finding. The reviewer ran no tests. Worst-case feedback has one UTF-16 unit to spare. The legacy golden fixture covers unscoped ordinary summaries. A separate v3 World golden fixture remains untested. Both new templates are pinned.

在干净的 `360f71d3ec08340fabae689abc6b371d2c4a5216` 按相同隔离方式、文件和测试名称复验，新增 10/10、既有 16/16、分支准入 1/1，共 **27/27**，无跳过、取消或待办，各组退出 0。与提交前组完全重叠。对基线至该提交的 11 个 TypeScript 改动文件运行以下两条检查。类型、格式、差异及文档均退出 0，文档检查覆盖 850 份 Markdown、7042 条本地链接，翻译清单一致。核对 18 个变更路径，`test_case/online/issue125/plan.ts` 仅改分支。验前、验后 HEAD 一致且干净。此后本提交只记录证据及索引。

The same isolated checks on clean `360f71d` passed 10 new tests, 16 regressions and one branch admission test, with zero skips, cancellations or pending cases. Each group exited 0. The 27 cases fully overlap the precommit runs. The following checks cover all 11 changed TypeScript files. Types, formatting, diff and documentation checks exited 0, with 850 Markdown files, 7042 local links and a current translation manifest. Of 18 changed paths the driver plan changed only its branch. The checkout remained clean at the same HEAD. This later commit adds records and links only.

```sh
files=$(git diff --name-only 2c2cd44 360f71d -- '*.ts')
node node_modules/typescript/bin/tsc --noEmit --strict --target ES2023 --module NodeNext --moduleResolution NodeNext --allowImportingTsExtensions --skipLibCheck --esModuleInterop --resolveJsonModule $files
node node_modules/prettier/bin/prettier.cjs --check $files
git diff --check 2c2cd44 360f71d
npm run docs:check
```

**NOT_TESTED** · 修复端未运行完整套件、完整回环、cold、旧批重放、真实预检、模型实发、正式执行、评分、CI 或部署。新头 cold 与 B12 由派发会话另行接续。整合复核、最终头复核、CI、Master 终审与合并分别记录。 / The repair team ran no full suite, full loopback, cold simulation, historical replay, real preflight, provider calls, formal campaign, grading, CI or deployment. The dispatch session owns the next cold check and B12. Integration review, final-head review, CI, Master approval and merge remain separate.
