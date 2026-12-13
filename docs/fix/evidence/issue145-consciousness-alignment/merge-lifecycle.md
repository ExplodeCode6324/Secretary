# #145 · Main 在原事项登记恢复范围 / Reinstating scoped work in Main

2026-12-13 HKT · `codex/issue145-consciousness-alignment` → `main` · [计划 §§5–8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [原判读 / Original assessment](closeout-final-interpretation.md) · [原边界 / Prior boundaries](closeout-boundaries.md)

## 首次结果与停机副本 / First failures and stopped copies

从 `afecbe8` 开始。核对两组停机导出的 manifest、journal、CAS、请求摘要和恢复回执。分别复制 P20 帧 385 和 P22 帧 330 的 Store 前缀，使用原 CLAIMED 输入和已发工具参数离线调用共享入口。P20 原事件 196 首次重开改写了原义务，报 `MEMORY_OBLIGATION_SCOPE_MISMATCH`，实跑随后另建 ID。P22 原事件 155 的前两次重开同错，第三次沿用旧义务，把变更写进只供创建用的 `text`。回放重现 OPEN、NONE、空剩余范围和旧摘要。既有实测结果不变。

Starting at `afecbe8`, verified both stopped exports, including manifests, journal, objects, request digests and restore receipts. Replayed recorded tool arguments on separate Store copies through frames 385 and 330 with the actual claimed inputs. P20 event 196 attempted to change the original obligation, hit a scope mismatch and later created another identity in the live run. P22 event 155 failed twice for the same reason. Its third attempt kept the original obligation and used create-only text. Replay reproduced OPEN with no progress, an empty residual and unchanged wording.

## 合同与复验 / Contract and replay

- [Main 工具](../../../../src/pi_secretary/src/main-tools.ts)说明恢复须按原 ID、revision 和原始义务重开。既有 `change` 值改用等价字符串枚举。可选 `reopen_progress` 只用于 `reopen`。等通知用 WAITING，部分恢复用 PARTIAL。两者同时成立优先 WAITING，引文保留范围和条件。
- [共享入口](../../../../src/pi_secretary/src/memory-state.ts)要求此组合只引一条新领取的 Master 原件，逐字把 `source_quote` 写入 `residual_scope`，若另填后者须完全一致。保留旧事项的原义务、表述、其他限定和原始指针，新来源与时间沿既有生命周期字段和回执保存。重开不能借 Task 报告或用较新的无关事件给旧引文升权。已有事项单靠不同的 `text` 改写表述会在消耗来源前返回同 ID 重试指引。普通重开和历史已提交操作仍可重放。宿主历史、Task、World 和全局合同均未增加写权限。
- 修改两条首次请求的工具参数，沿用原义务、去掉 `text`、加 `reopen_progress=WAITING`，保留目标、版本、来源、引文和解释。两次均在原 ID 一次提交 OPEN/WAITING，完整记录仅票价或仅英文与等待条件，原始义务、摘要、来源指针、任务关联、决定和约束未变。重放无第二次写入。两份记忆头分别为 11,934 和 8,076 字节。另以 P22 帧 331 重放原 v1 已提交操作，结果逐字段相同，零写入。

The [Main tool](../../../../src/pi_secretary/src/main-tools.ts) keeps the same target, revision and original scope. The change enum accepts the same values. Optional `reopen_progress` on reopen selects PARTIAL for a subset or WAITING when work must wait. In the latter case the quote contains both the subset and the condition. The [shared handler](../../../../src/pi_secretary/src/memory-state.ts) copies the exact quote from one newly claimed Master source into the residual. Any explicit residual must match. A Task report or newer unrelated event cannot lend authority to an old quote. Trying to change existing item wording through text alone returns a same-ID retry hint before consuming the source. No new history, Task or World authority was granted.

For each first call, a controlled variant restored the original obligation, removed text and set WAITING. The target, revision, sources, quote and explanation stayed unchanged. Each copy recorded one OPEN/WAITING transition on the original identity with the exact fare-only or English-only condition. Other fields and origin pointers survived. The new evidence and time remain in lifecycle metadata and receipts. Header sizes were 11,934 and 8,076 bytes. Repeated operations did not write again. The already committed P22 v1 operation at frame 331 separately replayed its exact historical result without a write.

## 验证与边界 / Verification and limits

[新增夹具 / New fixtures](../../../../test_case/offline/issue145/merge-lifecycle.test.ts) · Node 22.22.0 · PostgreSQL 18.6，独立临时 socket / isolated temporary socket

```sh
npm run check
npx prettier --check src/pi_secretary/src/{main-tools,memory-state}.ts test_case/offline/issue145/merge-lifecycle.test.ts
npx tsx --test --test-concurrency=1 test_case/offline/{issue145/{merge-lifecycle,closeout-t3u,closeout-to-scope},issue123/{capacity,request-stability},issue124/{source-admission,memory-state,main-delta,recovery,task-semantics}}.test.ts
npm run docs:check
```

新夹具首轮 1/2。重启后未见版本化记忆头，改用文本读取仍失败。新域尚未完整普通维护，补上正常 compact 后通过 2/2。覆盖同 ID 重试、维护、重启、下一次 Main 头部、回执冲突、过期版本与来源、混合 Task 来源、字段组合、超长引文及旧版普通重开。定向回归 50/50，零跳过。独立临时 PG 已停止并删除。私有脚本 SHA-256 前缀，回放 `facdd74228ae`，容量 `f16a1a7be084`。

The first fixture run passed 1/2. Text decoding did not fix the missing header. A fresh domain needs ordinary maintenance before versioned headers appear. After normal compaction 2/2 passed, covering retry, maintenance, restart, the next Main header, receipt conflicts, stale revisions and sources, mixed Task evidence, invalid combinations, oversized quotes and plain reopen. All 50 targeted tests passed with zero skips. The temporary PG cluster was stopped and removed.

工具声明 1,701 → 1,608 字节。65,536 窗口、空消息、完整 Main 工具的本地预算，字节回退 16,410 → 16,317，DeepSeek 配置估算 5,019 → 5,014，可用 54,067。工具声明变化会改变请求指纹。模型仍须判明明确意图、同一事项和完整引文。无关键词猜测、无跨 ID 自动合并。原参数回放、受控变体和程序夹具不能证明模型会选择正确参数、避免新建或不再追问。真实模型复验、自然遗漏和端到端行为在本包为 `NOT_TESTED`。

Tool declaration bytes fell from 1,701 to 1,608. With no messages and all Main tools in a 65,536 window, local fallback estimates went from 16,410 to 16,317 and DeepSeek profile estimates from 5,019 to 5,014 against 54,067 usable. The tool change affects request fingerprints. Main still judges intent, identity and completeness of the quote. No keyword inference or cross-ID merge was added. These replays and fixtures cannot establish that a model will select the right arguments, avoid duplicates or stop asking for confirmation. Live retesting, natural omissions and end-to-end semantics remain `NOT_TESTED` in this package.
