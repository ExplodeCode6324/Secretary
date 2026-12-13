# #127 C · 逐项核验与原文回读 / Verification and reread

[中文计划](../../fix_20261213_issue127_task_research.md) · [English plan](../../fix_20261213_issue127_task_research.en.md) · [R2](plan-review.md) · [A](a-contract.md) · [定向测试 / Tests](../../../../test_case/offline/issue127/c/verification.test.ts)

2026-12-13，`codex/issue127-task-research` → `main`。A `604951d`，内建规则补充 / builtin enum `afa6275`。Node 22.22.0，PostgreSQL 18.6。B、C、D 共享工作树并行开发，C 的检查使用 B 开发中的授权入口。E 另测集成提交。 / These checks used B's in-progress authorization entry in the shared B/C/D tree. E separately tests the integrated commit.

## 核验边界 / Verification boundaries

- [task-evidence.ts](../../../../src/pi_secretary/src/task-evidence.ts) 和 [rfc-evidence.ts](../../../../src/pi_secretary/src/rfc-evidence.ts) 共用 #129 的单次观察预算。B 本地复用与 C 检查均重建规范请求，核对同执行搜索命中和读取、参数摘要、派发时的 attempt 与授权、事件及同事务快照、HTTP 时间范围、原始字节和提取正文。跨审批续作以当时 attempt 为准。单次观察内复用已核对的页。新查询重新核对。
- B reuse and C verification share #129's bounded observation. They reconstruct requests, bind search hits to reads within the execution, and check parameters, dispatch-time attempt and authority, event and mutation snapshots in the same transaction, HTTP times, raw responses and extracted text. Each fresh query revalidates the originals.
- 每项需要一个读取操作指针。明确缺指针、缺搜索、无命中、缺读取和完整原文未命中为 FAIL/UNMET。指针冲突、歧义、未确认、截断、损坏或超预算为 NOT_VERIFIED。沿用 #129 对否定自评、部分覆盖、无检查自报及旧记录的处理。逐字命中仅证明该版原文出现该短语。解释正确性和锚点选择由 D/E 另核。
- Require a single read operation pointer per source criterion. Missing pointer, absent search, zero hits, absent read and complete misses yield FAIL/UNMET. Conflicts, ambiguity, uncertainty, truncation, corruption or budget exhaustion yield NOT_VERIFIED. #129 retains its rules for negative claims, partial coverage, unchecked claims and legacy results. A match establishes phrase presence in that saved version only. D/E separately assess interpretation and anchor choice.
- [instructions.ts](../../../../src/pi_secretary/src/instructions.ts) 和 [main-tools.ts](../../../../src/pi_secretary/src/main-tools.ts) 要求 Main 只用 Master 明确允许公开的标题词、逐字短语、按执行新查与按需回读。[memory-sources.ts](../../../../src/pi_secretary/src/memory-sources.ts) 仅在显式读取时解析可信网页事件。按域、会话、Task、执行、Scope、退役和原件有效性检查。正文标记 EXTERNAL，每页至多 4000 码点。沿用 #144 的域绑定和容量续读，续读时重查原件。常规检索和自动选材不展开网页。Main 工具保留原有调用日志和必要的容量回执，未新增派发、反馈或 Task 状态变更。
- Main must use explicitly public title words and verbatim phrases, query the execution afresh and reread only as needed. Explicit Log reads verify identity, ownership, scope, retention and the stored chain. EXTERNAL text is bounded to 4,000 code points. #144 continuations revalidate the source. Indexing and automatic selection exclude page originals. Existing Main tool logs and capacity receipts remain. Reads caused no new dispatch, feedback or Task transitions.

| A 样例 / Fixture | UTF-8 bytes | Unicode code points |
| --- | --- | --- |
| original | [7,27) | [3,23) |
| splitOriginal | [7,79) | [3,75) |
| realBreakHtml | [47,231) | [47,231) |

## 命令与结果 / Commands and results

```sh
npm run check
npx prettier --check src/pi_secretary/src/{rfc-evidence,task-evidence,memory-sources,main-tools,instructions}.ts test_case/offline/issue127/c/verification.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/issue127/c/verification.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/issue127/c/verification.test.ts test_case/offline/issue129/d/queries.test.ts test_case/offline/issue144/{sources,main}.test.ts test_case/offline/runtime/instructions.test.ts
```

1. A 的四处 TS2339 已消除。首次复测见 D 的 oracle.ts:42/44 TS7022，随后 wire.ts:54/57 TS2345。D 修订后类型和格式检查通过。 / A's four TS2339 errors cleared. Initial rechecks exposed D's TS7022 and then TS2345 at the listed locations. Type and formatting checks passed after D's fixes.
2. C 首轮 0/15，夹具有否定自评却提交 SUCCEEDED，被 #129 拒绝。改为 FAILED 后 11/15，修正空指针数组及两次 Main 工具日志预期。扩展后 18/19，跨页命中到达末尾，修正 next_offset 为 null。 / C started at 0/15 because the fixture submitted SUCCEEDED with a negative claim. Switching to FAILED gave 11/15. Omitted the invalid empty pointer array and accounted for two normal tool records. The expanded run reached 18/19. Corrected the EOF expectation to a null next_offset.
3. 首次回归 61 项通过 52、跳过 9，未设测试 PG。补测启动脚本因强制删除写法被拒，未执行。改用独立临时目录，仅 Unix socket，核对 PG 数据目录、无 TCP 监听后设置 SECRETARY_TEST_DATABASE_URL。补充时间、命中身份和同 Task 跨执行样例后通过 **64/64**，失败 0、跳过 0（C 22、#129 查询 13、#144 Main 15、来源 6、指令 8）。核对归属、停机后清理该临时目录。
   / First regression had 52 passes and 9 skips out of 61 without a test database. An initial setup command with forced cleanup was rejected before execution. The replacement used an isolated temporary Unix-socket cluster, verified the data directory and disabled TCP listener, and set the test DSN. Added timestamp, hit identity and same-task execution isolation cases. **64/64** passed with no failures or skips across the groups above. Verified ownership and stopped the cluster before cleanup.
4. B 加强授权前置校验后，C 将重复读取和伪命中改为直接注入测试 Store 的反例，缺搜索或无命中不再制造读取。改后 `npm run check` 通过，C **22/22**，0 跳过。 / To accommodate B's stronger gates, injected duplicate and mismatched reads directly into the test Store and omitted reads for absent search or zero hits. Types passed and C passed **22/22**, no skips.

NOT_TESTED · C 使用真实 Store、CAS、事件、Main 工具及 CoreClient，合成响应与模型流。真实联网、真实模型、集成提交验收、全量回归、整体记忆性能及部署均未在 C 执行。 / Real Store, CAS, events, Main tools and CoreClient with synthetic responses and model streams. No live provider, model, integrated-commit acceptance, full suite, overall memory performance or deployment in C.

## E1 后的 C 修订 / C revision after E1

调度回报 E1 的 C2 锚点多写了一个词，完整原文未命中，保留原判 `UNMET`。Main 系统与 `task_propose` 提示现在要求，读到原文前只选确信在相关段落逐字出现且有辨识度的最短术语，禁止预测相邻文字。保留全部验收及交付要求，仍须读取并引用完整依据。C6 检查两处提示及题目词泄漏，C8 用合成样例验证多写一词时交付和复查仍为 `FAIL/UNMET`。未修改谓词、核验或评分逻辑。

The scheduler reported that E1's second anchor added a word absent from the complete page. Its `UNMET` verdict stands. Main and the proposal tool now require the shortest distinctive term known verbatim in the relevant passage before seeing the source, with no guessed extension. All criteria, delivery requirements and full supporting quotations remain required. C6 checks both prompts for this guidance and question leakage. C8 preserves `FAIL/UNMET` on delivery and recheck of an overextended synthetic phrase. Predicates, verification and grading are unchanged.

```sh
npx tsx --test --test-concurrency=1 test_case/offline/issue127/c/verification.test.ts test_case/offline/runtime/instructions.test.ts
npx prettier --check src/pi_secretary/src/{instructions,main-tools}.ts test_case/offline/issue127/c/verification.test.ts
npm run check
```

首次 30/31。运行中调整了 Main 提示措辞，SIGKILL 恢复用例在重开时触发 `SETTINGS_UPGRADE_REQUIRES_IDLE_MAIN`。固定提示后重跑 **31/31**（C 23、指令 8），0 跳过。格式和类型检查通过。C 未重跑真实模型，后续效果待 E 新冻结。

First run 30/31. Main wording changed during the run and the SIGKILL recovery fixture raised `SETTINGS_UPGRADE_REQUIRES_IDLE_MAIN` on reopen. With stable prompts, **31/31** passed (C 23, instructions 8), zero skips. Formatting and types passed. C did not rerun live models. E will evaluate behavior under a new freeze.
