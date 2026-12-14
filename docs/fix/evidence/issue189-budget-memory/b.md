# #189 B · 工作记忆、轮次与恢复 / Working memory, turn boundaries and recovery

[中文计划](../../fix_20261214_issue189_budget_memory.md) · [English plan](../../fix_20261214_issue189_budget_memory.en.md) · [S](s.md) · [R2](plan-review.md) · [#189](https://github.com/ExplodeCode6324/Secretary/issues/189) · [测试 / Tests](../../../../test_case/offline/issue189/b/)

2026-12-14 HKT · `codex/issue189-budget-memory` → `main` · 起点 / Base `1b99247` · Node 22.22.0 · PostgreSQL 18.6

## 生效范围 / Scope

Master 在实施中指定只使用新配置，取代 R2 和 S 的旧布局恢复分支。新领取的 Main 使用 `memory_layout_version=2`。在途旧轮缺布局或整个快照，报 `MAIN_MEMORY_LAYOUT_UNSUPPORTED`，不重建、不派发。保留原始历史。已完成历史中的 v1/v2 头核对属主、版本、修订与内容摘要。无标记旧头还需同会话 Main Context 首个非 system 消息的完整 CAS 和对应修订证明。存在同文 Input 或证据不足时保留。

Master superseded legacy resume support in R2 and S. Main claims use layout 2. Missing layout or snapshot on an active loop blocks dispatch with the error above. Historical records are preserved. Tagged headers require the correct owner, version, revision and digest. Unmarked legacy headers need matching first non-system CAS and revision in a Main Context of the same session. Ambiguous matches and real Inputs remain intact.

- [Main](../../../../src/pi_secretary/src/main-loop.ts) 在领取时把原始 Consciousness 与实际渲染的完整消息分别写入 `memory_snapshot_ref`、`memory_message_ref`，含当时的纠正信息。按原领取记录、会话、输入顺序、生产者、时间和附件核对，原始 checkpoint 的 `protected_from_index` 指向宿主 turn。首个、消息结束和发前 checkpoint 与会话指针同事务，模型请求再核对来源 checkpoint 和保护尾部逐消息摘要。只在同会话已提交摘要或已应用 Settings 时换头，单纯退出只带入裁剪和输入映射。
- Main freezes the source Consciousness and rendered message separately, including field corrections. Replay checks the original claim, session, Input order, producer, time and attachment identity. Checkpoints bind the session pointer atomically. Their raw boundary denotes the turn carrier. Model requests verify the source checkpoint and every protected message digest. A committed summary or applied Settings publication can advance the freeze. Raw exits carry only crop and Input mappings.
- [投影 / Projection](../../../../src/pi_secretary/src/context-projection.ts) 统一按已完成历史、唯一冻结记忆、宿主 turn、真实批次和本轮工具链计量与发出。活动轮传 `layout: {header, protectedFromIndex}`，省略时为已完成历史末端预览。精确前缀裁剪及退出只处理历史，跨界工具组阻断。附件、来源及 Settings 读取排除已证实的宿主材料，保留同文真实输入。首轮也有记忆，无须新增 Master 事件。
- The request places one frozen message after completed history and before the turn, real batch and tool chain. Active projections pass the explicit layout above. Previews without it use the end of completed history. Crops and exits operate on history only. A conflicting tool boundary blocks dispatch. Attachment, origin and Settings readers exclude verified host material while preserving same-text Inputs. The first turn needs no synthetic Master event.
- [分段 / Evidence](../../../../src/pi_secretary/src/request-evidence.ts) 沿用 v1。按 Pi 转换后实际用户消息顺序及内容对应，无法确认记 `unknown`。跳过 JSON 省略的顶层 undefined 字段。首差按块摘要比较，4096 字节分块只证明前缀下界。
- Evidence v1 checks ordered transformed user occurrences and returns unknown for ambiguous correspondence. It ignores omitted JSON options and compares block hashes for the first change. Matching 4096-byte chunks give only a prefix lower bound.

## 定向离线验证 / Targeted offline verification

私有临时根、独立回环 PG 与合成测试数据。A、B 同树并行，以下为独立运行快照，不能累加或当成候选 K 的验收。每组在仓库根用 `node --import tsx --test --test-concurrency=1`，文件参数如下。 / Separate private scratch space and loopback PostgreSQL. These runs overlapped A in the same tree. Each row is a separate result, independent of candidate acceptance.

| 文件参数 / File arguments | 结果及首错 / Results and first failures |
| --- | --- |
| `test_case/offline/issue{123/request-stability,124/main-delta,124/recovery}.test.ts` | 初跑 9/12，旧恢复和两项旧位置断言。 / First run 9/12, old resume and two prior layout expectations. |
| `test_case/offline/issue{2/projection,81/input,147/regression-pressure,147/regression-exit}.test.ts` | 初跑 37/38，无标记同文无法证明为宿主。 / First run 37/38, unauthenticated text alone cannot identify a host message. |
| `test_case/offline/issue{2/projection,81/input,123/request-stability,124/main-delta,124/recovery,147/regression-pressure,147/regression-exit}.test.ts` | 新规则 39/50，跳过 0。下列 11 项交 I。 / 39/50 under the new rules with no skips. Eleven cases below remain for integration. |
| `test_case/offline/issue189/b/*.test.ts test_case/offline/issue{81/provider,124/main-delta,147/regression-exit,147/regression-pressure}.test.ts` | **25/25**，跳过 0。含 20 轮压力与修复、退出、两种 Pi 图像协议和 Main delta。 / No skips. Includes 20 rounds of pressure and repair, exits, both Pi image protocols and Main deltas. |
| `test_case/offline/issue189/b/*.test.ts` | 增补 Settings 旧头和协议顺序检查后 **14/14**，跳过 0。 / Final rerun after historical Settings filtering and stricter protocol ordering, no skips. |

[wire](../../../../test_case/offline/issue189/b/wire.test.ts) 从 App、Host、Pi 发至本地 HTTP，核对最终 body 与 CAS。模拟 429 重试首差 null，同轮两个工具续调首差为首个新增 assistant 块。跨轮首个真实输入与旧头字节相同，首差在其后一块。首次误期 3，实为 4。第二次同文重算误报块 13，修正 JSON 省略项后为 null。真实提交离线摘要后，固定旧历史和 turn 单独经 Pi 复发到回环，核对仅记忆块开始变更。另测合成退出、同文图片转认证存根、重启。仅同活跃链路可信前缀复用用量，换策略、正文或重启保守重算。

The loopback HTTP test checks Pi bodies against CAS through App and Host. A scripted 429 retry leaves every block unchanged. Two tool calls append an assistant block. The first genuine Input matches the former header byte for byte, moving the first cross-turn difference from the expected block 3 to 4. An identical-body rerun then exposed a false difference at 13 from omitted JSON options. After the fix it returns null. A separate Pi send fixes history and turn while using a newly committed fixture summary, isolating the first difference at memory. The test also covers a synthetic removal, matching image text, authenticated stubs and restart. Only verified live prefixes calibrate usage. Policy, content and process changes fall back conservatively.

[recovery](../../../../test_case/offline/issue189/b/recovery.test.ts) 在领取、初始 checkpoint、PREPARED、RESPONSE_SAVED、工具日志、摘要提交和新冻结落盘七处中止子进程。另四例缺标记、损坏内容、批次倒序及错误边界均阻断。初跑 9/10，工具恢复应含原请求和续调共两次，改核重启后只发一次、仅一条工具结果。 / Seven child-process exits and four negative cases. The original tool request and its continuation produce two stored requests. Corrected the fixture to require one post-restart send and one result. Saved responses require no resend.

`npm run check` 初次遇并行 A 的传输空值和 #91 角色类型，另一次为 B 的 Pi Message 数组收窄，修后通过。B 文件 `prettier --check` 和 `git diff --check` 通过。 / Initial shared type errors involved transport nullability and #91 roles. B then narrowed Pi message types for the fixed-history send. Final type and scoped formatting checks passed.

## 交接 / Handoff

I 更新 #2 七项投影断言，按已验证头和真实输入身份定位，保留无证据同文，要求有效意识属主。#81 一项检查存根和记忆共存。#123 一项检查旧轮拒绝重发。#124 两项按 [readMemory](../../../../src/pi_secretary/src/context-memory.ts) 和 checkpoint 的保护边界重建活动投影。#125 读取器、跨角色预算与其余集成回归留 I。 / I owns the seven #2 projections, the #81 stub alongside memory, #123 old-loop rejection, and both #124 active projections using the persisted freeze and boundary. Reader updates and cross-role integration remain separate.

私有 TAP SHA-256 / Private TAP SHA-256

- 39/50 `e0c85f636b45d9250340af66a9e0640b40dbd52bb20bcb6bc14321eda395a606`
- 25/25 `ba3ca832bb76b288089ee7924c9a15400ac9778c3db15cf39d7648b66c8cd9ba`
- 14/14 `48fb6dcfea1624a5e5455808f62840b4aaadda28ef000451d2f42b2e33ada132`

PG 测试库残留 0，核对专用实例后 `pg_ctl -m fast -w stop`，状态、原进程、PID 文件及停机日志复核通过。未跑全量、真实模型、CI 或部署，离线用量不代表服务缓存或性能。 / No remaining test databases. Clean shutdown verified by status, process exit, missing PID file and server log. No full suite, live model, CI or deployment. Synthetic usage supports no service cache or performance claim.
