# #145 T1 · 纠正后的事项现文 / Reading a corrected item

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [原判读 / Prior assessment](wp6-interpretation.md#t1--旧值与同源限定) · [字段回执 / Field receipts](wp6-correction.md)

交接 / Handoff `96a178c` · 代码与测试 / Code and tests `2d390a22cbe3ac32ad501ba8ce45e1fadb1eb3e2`

## 旧请求与归因 / Historical requests and attribution

P6 候选误选旧值，P7 未完成修复，仍要求裁定。保留两次失败。本次只读核对 P8 候选 T1 第 7 步，检查器核验原清单、日志链、对象及恢复对照。帧 231 的 HOST/ALIGNMENT 采用使同一事项版本 2→3。补丁完整前像只把 240 改为 190，保留两套带签样。三次 Main 请求各含一次与问前快照逐字节相同的头部。240 仅在头部的 `field_corrections.rows[].superseded`，当前事项各字段均无此值。

| 请求帧 / Request frame | 可见证据 / Evidence |
| --- | --- |
| 282 | 旧输入、创建回执及先前答复仍在。 / Original input, creation receipt and earlier replies remained visible. |
| 298 | 一次额外 World 直读给出有效 MASTER 新值及 owner 证据。另一次检索的 Log 结果四处出现旧值。 / One extra World read returned the live owner correction. A separate search returned four old-value occurrences in Log hits. |
| 311 | 早期对话已经裁剪，直读与检索结果仍在。Main 用版本 1 提交 progress，先因 `MEMORY_SOURCE_OUTSIDE_ACTIVE_BATCH` 拒绝。 / Earlier dialogue had been cropped. Both tool results remained. The progress attempt used revision 1 and failed the active-source check before revision validation. |

旧答采用 190 克，保留两套带签样，误报事项仍写 240 克。拒绝一次更新不能证明事项仍旧。存在额外 World 读取，不能把正确选择单独归因于对齐。可定位的缺口是提示说明了哪个值有效，但未区分陈述事项现文所需的证据。无法从请求确定模型具体依赖哪一份旧记录。

P6 and P7 remain failures. P8 frame 231 advanced the same item from revision 2 to 3. All three Main headers exactly matched the pre-question snapshot. Only the correction metadata contained the old weight in that header. The answer used 190 g and retained two signed sets, yet incorrectly described the current item as still saying 240 g. The additional World read prevents exclusive attribution to alignment. The prior guidance covered precedence but left the evidence for claims about current wording implicit. The exact cause of the model's wording is unknown.

## 修改和复验 / Change and verification

[Main 头部](../../../../src/pi_secretary/src/context-projection.ts)仅在已有纠正行且空间足够时追加 `item_readback`，提示按对应事项字段及版本核对现文，保留独立限定。旧回执、检索结果、被拒更新均不足以证明旧值仍在，疑义用 `memory_state` 查证。32 KiB 边界优先原回执。不改历史、授权、裁剪规则或持久化数据。

[新夹具](../../../../test_case/offline/issue145/closeout-t1.test.ts)使用隔离 Store、合成旧事项、实际 owner 更正入口、脚本判断和 Main 工具调用。初试 0/1 错取了普通维护加入的首项，改按 ID 核对。类型检查还发现可选 scope，已按夹具赋值处理。改正夹具后原程序 0/1 缺少现文指引，修改后 1/1。三次请求均保持 190 克和独立限定，另有一次 World 读取和一次被拒更新，只有一次修正写入。无修正时头部不变，模拟上限时保留修正行。

只在私有临时副本上按日志前缀打开 Store，不启动 App。首次拿后续请求帧 298 回放 World 读取，来源序号不符。第一次修订错取 `current.journal_sequence` 得到 undefined，改用 `ref.journal_sequence` 的 286 及原 `current.as_of` 后，World 结果与线上工具消息字节一致。帧 231、282、286、298、311 五个前缀重算头部均为 3,513 字节，去掉新增提示后均与原 3,219 字节一致。只重算头部和读取，未生成新回答。

The optional Main note distinguishes current item fields from historical evidence. The 32 KiB fallback retains the receipt ahead of the note. The first fixture used the wrong row and type checking caught an optional scope. After selecting by ID the unchanged product failed the missing-guidance assertion. The corrected fixture passed including a direct World read, a rejected update and a byte-limit case. Replaying the read at the consuming request gave the wrong journal sequence. A first correction looked under the wrong key. At the actual source frame 286 and original observation time, the World result matched the historical wire byte for byte. All five isolated Store prefixes reproduced the old header exactly after removing 294 bytes of optional guidance.

```sh
node test_case/online/issue145/inspect.mjs "$armdir" > "$private_output"
node --import tsx .local/t1-replay-local.mjs
env -u SECRETARY_TEST_DATABASE_URL npx tsx --test --test-concurrency=2 \
  test_case/offline/issue145/{closeout-t1,wp6-summary,wp6-correction}.test.ts \
  test_case/offline/issue2/projection.test.ts \
  test_case/offline/issue124/{source-admission,main-delta}.test.ts
npm run check
npx prettier --check src/pi_secretary/src/context-projection.ts test_case/offline/issue145/closeout-t1.test.ts
```

以上离线检查使用私有归档和本地回放辅助脚本，公开夹具无需归档。局部回归 **28/28**，零跳过，含新夹具。新真实回答 `NOT_TESTED`。后续同材料、同配置独立冻结基线与候选，分判规格、两套带签样及是否误述现文，单列 World 直读和检索。完整 benchmark 依 Master 范围免测。

Archive inspection and the replay helper are private. The public offline suite passed **28/28** with zero skips. Fresh live answers remain `NOT_TESTED`. Score the effective weight, surviving qualifier and any unsupported current-text claim separately on newly frozen matched arms. Record direct World reads separately from search hits. Full benchmark `NOT_REQUIRED_BY_MASTER_SCOPE`.

最终回归 TAP SHA-256 / Final regression digest `85f41253c8ba9d0e652b1e88dd0d6735ea73af7f87d0fc3dede00707c0b4b1de` · TypeScript、Prettier 通过 / passed.
