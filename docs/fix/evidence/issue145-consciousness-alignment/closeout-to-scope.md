# #145 · TO 普通维护的范围传递 / Scope in ordinary summary requests

2026-12-13 HKT · `codex/issue145-consciousness-alignment` → `main` · [§8.1](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [P18 判读 / Assessment](closeout-to-interpretation.md) · [T3U](closeout-t3u.md) · [容量 / Capacity](closeout-capacity.md)

**程序问题已复现并修复，历史语义失败保留。** P18 用 `64bc59d`。新实现与测试为 `85339aba31688e7942c91358df2c288e4adae189`。本包仅做历史回放与离线测试，真实效果 **NOT_TESTED**。

**Reproduced and fixed the loss of host fields between ordinary segments.** The original semantic failure stands. This package ran historical replay and offline tests only.

## 归因 / Attribution

1. 栗园在帧 411 已重开。帧 553、638、759 的普通摘要保留虚假冲突。帧 857 的两个字段提案共用域、会话、来源、引文、目标类型及范围，按[既有键](../../../../src/pi_secretary/src/alignment-authority.ts)只暂存首项。第二项摘要替换也不是引文连续子串。它没有独立采用或拒绝回执。帧 950 经前向确认只删原索引的已答问题，未授权重写摘要或关闭义务。保持既有去重和权限边界。
2. 两次 Main 之间的普通维护共 5 段。第 1 段见 OPEN、原始范围、仅票价的剩余范围和进度。后 4 段原实现只传回状态和版本等元数据，遗漏三个范围及进度字段。第 4 段读旧取消后误写，第 5 段虽读恢复原话仍沿用。帧 1145 [合并](../../../../src/pi_secretary/src/memory-state.ts)时宿主保留 OPEN 和仅票价，摘要写成已取消。帧 1150 同时出现矛盾和恢复原话，答后帧 1242 摘要才改回。没有中途误关、前向越权或误执行。
3. 帧 1150 展务事项的义务、摘要、决定三处均保留东廊茶歇，新增圆桌未撤销地点。事件 509 仍误报地点失效。这项是 Main 语义错误。没有加入词表、推断取消、改写自然语言或新增权限。

The item had already reopened at frame 411. Ordinary summaries at 553, 638 and 759 reported a spurious conflict. The two field proposals at 857 shared a finding key. Only the indexed question removal received forward confirmation and adoption at 950. The second proposal also lacked a verbatim replacement. It had no separate disposition. Deduplication and write authority are unchanged.

The first ordinary request between the two Main calls carried the host scope. The next four lost it. Segment four adopted the earlier cancellation in prose and segment five retained it despite seeing the reinstatement. Publication at 1145 preserved OPEN and the fare-only residual. Main saw both versions and the original reinstatement at 1150. The prose recovered only after the answer at 1242. No unauthorized transition or execution occurred. The tea location was explicit in the obligation, summary and decisions on the second Main request. Its invalidation in answer 509 was a separate model error.

## 修复与回放 / Implementation and replay

[普通入口](../../../../src/pi_secretary/src/memory-summary.ts)在新[计划](../../../../src/pi_secretary/src/summary.ts)按 item_id 冻结 obligation_scope、residual_scope、progress。仅对模型请求中仍保留的同一事项补回这三项。模型输出继续按语义字段白名单读取。每个 ID 只能出现一次，按其保留的来源元数据和转义后范围计算超出单项预留的字节。发出前重查实际投影。旧计划、Settings、无范围计划、原始候选上限及授权均不变。

New ordinary plans freeze three fields per ID and project them onto retained items only when rendering requests. The candidate parser still ignores proposed host fields. Each unique item keeps its own source references. Reserve any excess over the slot's metadata allowance including the escaped scope, then check the actual projected input. Existing plans, Settings, unscoped plans, candidate limits and authorization remain unchanged.

从停机副本复制帧 1095 及以前的 journal 和对象到独立目录，Store 校验打开。核对请求及回包关联哈希，用原计划和重建计划分别运行 runSummary，固定五条已保存回答。原计划 5/5 用户消息字节相同。新计划逐项比对用户消息，仅增补本应保留的字段。来源、补充摘要、五段边界、输出预算和 9,188 字节上限相同。原 journal 摘要未变。

Opened a separate Store copy through frame 1095. Verified request and result linkage, replayed the same five saved answers under both plans and checked every user message. All original bodies matched byte for byte. The new user messages differed only in the projected fields. Source and supplement hashes, segment boundaries, output budgets and the 9,188-byte enriched candidate bound matched. The stopped journal digest was unchanged.

| 指标 / Metric | 旧计划 / Saved | 新计划 / New |
| --- | ---: | ---: |
| 栗园三字段可见 / Target with all three fields | 1/5 | 5/5 |
| 存续且原有范围的事项次 / Retained scoped item appearances | 5/21 | 21/21 |
| 系统提示字节 / System bytes | 5,653 | 5,719 |
| prior_input_bytes | 11,764 | 12,044 |
| 末段仍复现相同错误摘要 / Same erroneous prose under fixed replies | 是 / Yes | 是 / Yes |

负例表明，信息丢失可以确定性修复，模型仍可能误读。需按新提交重新冻结受影响的真实轨迹，核对每次普通维护和后问。自然遗漏、原话退出及线上语义不能由本回放补证。

The negative control confirms that restoring the fields cannot guarantee correct interpretation. Fresh affected trajectories need a new freeze, ordinary checks and follow-up requests. No credit for natural omission, raw exit or live semantic repair.

## 验证 / Verification

[新增夹具](../../../../test_case/offline/issue145/closeout-to-scope.test.ts) **2/2**。原 #124 多段与重启、T3U、T4、v5 及冻结回归 **44/44**，无跳过。独立 socket PG 确认归属与停止。Node 22.22.0。 / Two new fixtures and 44 adjacent regressions passed with no skips. Verified ownership and shutdown of the dedicated socket-only PostgreSQL cluster.

首次夹具用 32,000 输入、4,096 初始输出，固定输入超限。改为 #124 的 2,048 初始输出后，修前稳定复现三字段全缺。缩短造压输入。初版全额叠加预算及较长提示均触发单段容量阻塞。按实际单项来源计算超额并缩短提示后通过。保留超限拒绝、无范围项、乱序 ID、伪造字段、旧计划和错误文字负例。

The first 32,000-input fixture blocked on fixed input at 4,096 initial output. Matching #124's 2,048 output reproduced all three missing fields on the old code. The pressure input was shortened. Early variants overreserved metadata or used a longer prompt and blocked packing. Charging the per-ID excess and shortening the guidance passed with existing budget gates intact. Controls cover capacity rejection, unscoped items, reordered IDs, forged fields, saved plans and contradictory prose.

```sh
node --import tsx .local/to145/replay.ts
node --import tsx --test test_case/offline/issue145/closeout-to-scope.test.ts
CI=true bash .local/t4-closeout/pg.sh node --import tsx --test --test-concurrency=1 test_case/offline/issue124/summary-identity.test.ts test_case/offline/issue145/{closeout-t4,closeout-t3u}.test.ts test_case/offline/issue144/{summary-bounds,legacy-authority-recovery}.test.ts test_case/offline/issue147/summary-freeze.test.ts test_case/offline/issue84/summary-contract.test.ts
npm run check
./node_modules/.bin/prettier --check src/pi_secretary/src/{summary,memory-summary}.ts test_case/offline/issue145/closeout-to-scope.test.ts
npm run docs:check
```

私有记录 SHA-256 前缀 / Private digest prefixes · first.tap `85773a83b32e` · pre.tap `31e940f7a4a4` · post.tap `3c19dea97520` · post2.tap `54baa498e452` · final.tap `f25b14e30695` · reg.tap `860476fff287` · replay.ts `23893036c7fd` · replay.log `26df8f80875f`
