# #145 T4 · 普通摘要分片容量 / Ordinary summary capacity

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [计划 §8](../../fix_20261212_issue145_consciousness_alignment.md) / [Plan](../../fix_20261212_issue145_consciousness_alignment.en.md) · [首错 / First failures](closeout-integration.md) · [T4](closeout-t4.md)

起点 / Parent `2da9d2695ba1e7d579a4e73074e5eebd1b331278` · 产品与测试 / Code and test `64bc59db6ecdd93026122b1a33dca1521be859f0` · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`

## 首错与原因 / Failure and cause

[原 #124 用例](../../../../test_case/offline/issue124/summary-identity.test.ts) 在 `cb4ecb8` 与 `1cb47ad` 均为 3/5。两条多分片路径在装包阶段报 `SUMMARY_SOURCE_FRAGMENT_CAPACITY_BLOCKED`，重启用例尚未到预定中断。[新增断言](../../../../test_case/offline/issue145/closeout-t4.test.ts) 在修前也失败，确认无 World 的普通请求仍发送了 T4 说明。

Both multi-segment identity paths failed during packing. The restart case never reached the scripted interruption. A new pre-fix assertion confirmed that ordinary raw-only requests carried the extra World guidance.

在私有导出中取首例 8 轮产生的同一组规划参数，16 个来源、零补充、零 World 授权，仅切换 system。32,000 为配置输入上限，安全余量后可用 22,000。两次均额外预留 10,764，按 `utf8_bytes_upper_estimate_v1` 计量。提示增加 223 字节，序列化后多 224。诊断导出首次缺状态目录，再缺合同 schema，补齐同提交源码后运行。诊断不计入测试分母。

An instrumented private export ran the planner twice over the same 16 sources from eight turns, with zero supplements and no World authority. Only the prompt changed. The fixture's 32,000 input limit left 22,000 usable after safety and both plans reserved another 10,764. The byte estimator counted 224 extra serialized bytes. Two incomplete exports lacked the state catalog and contracts schema respectively. The diagnostic used the completed source export and is excluded from the test count.

| 系统提示 / System | UTF-8 bytes | 固定估算 / Fixed estimate | 可装包余量 / Remaining | 结果 / Result |
| --- | ---: | ---: | ---: | --- |
| T4 | 5,876 | 10,362 | 874 | 最后一次单字符探测 / Last single-code-point probe 22,001 > 22,000, BLOCKED |
| v5 基础 / Base | 5,653 | 10,138 | 1,098 | 240 分片 / segments |

[普通维护](../../../../src/pi_secretary/src/memory-summary.ts) 对新计划只计算一次授权表。存在 `MASTER_WORLD` 时保留 T4 提示，空目标也包含在内。其余计划恢复基础提示。同一计划全分片共用冻结提示与哈希，已存计划不重选。未改窗口、预留、装包、Settings、无权新增拒绝、发布复验或原文退出。

New ordinary plans use the T4 prompt whenever any authority is `MASTER_WORLD`, including an empty target list. All other new plans use the base prompt. Each plan retains a single frozen prompt and hash across segments and recovery. Budgeting, packing, Settings, rejection of unauthorized additions, publication validation and raw exit are unchanged.

## 离线验证 / Offline checks

```sh
npm run check
./node_modules/.bin/prettier --check src/pi_secretary/src/memory-summary.ts test_case/offline/issue145/closeout-t4.test.ts
./node_modules/.bin/tsx --test --test-concurrency=1 test_case/offline/issue124/summary-identity.test.ts test_case/offline/issue145/closeout-t4.test.ts
./node_modules/.bin/tsx --test --test-concurrency=1 test_case/offline/issue144/{authority-natural,maintenance,stale-publication,legacy-authority-recovery}.test.ts test_case/offline/issue147/{regression-exit,regression-proposals,summary-freeze}.test.ts test_case/offline/issue84/summary-contract.test.ts
npm run docs:check
```

原 #124 文件 Git 对象仍为 `a401c21d5c698b1d2e2cf25828aae75be9d7e39c`。5/5 通过，重启保留身份且不重发已完成的分片。T4 共 6/6，覆盖基础提示、有关联和无关联的新增、未决原文、伪造引文和混合编辑。

The unchanged #124 file passed 5/5, including restart identity and no resend of completed segments. All six T4 cases passed, covering the base prompt, linked and unlinked additions, pending raw proposals, forged quotes and mixed edits.

#144、#147、#84 相关回归 59/59，含不可分割的固定输入、超长来源元数据仍阻塞和 v5 退出。两组去重 **70/70**，零跳过。类型、格式及文档检查通过。 / All 59 adjacent tests passed, including rejection of oversized fixed input and indivisible source metadata, and coverage of v5 exit. **70/70** across the two disjoint groups with no skips. Type, formatting and documentation checks passed.

## 65,536 窗口影响 / Impact at 65,536

用 [T4 回放方法](closeout-t4.md) 在 P12 两个前缀的新副本运行 `bash .local/t4-closeout/pg.sh node --import tsx .local/capacity145/pressure.ts`。增加逐请求提示核对。两侧首轮 5 片均保留 T4 提示，均一次提交，拒写一次并保留完整 proof。第二轮是否改变取决于该轮的授权表。第 6 步两侧 Main 均本地调用一次且 HANDLED，仍见流水码。独立 socket PG 已停止，复查状态 3。

The local replay used fresh copies of both P12 prefixes and inspected each system prompt. The first five segments on both sides retained the T4 prompt, committed on attempt one, rejected one unscoped addition and kept full proof. The second plan depended on its own authorities. Step 6 reached Main once on each side with the serial still visible. The dedicated socket-only PostgreSQL cluster stopped with status 3.

| 前缀 / Prefix | 首轮 proof / First proof | 第二轮提示 / Second prompt | 第 6 步估算 / Step 6 estimate |
| --- | --- | --- | --- |
| 基线来源 / Baseline | 7/7 | 无 World，4 片改用基础提示 / No World, 4 switched to base | 28,346 ≤ 54,067 |
| 候选来源 / Candidate | 6/6 | 含 World，5 片保留 T4 / World present, 5 retained T4 | 27,855 ≤ 54,067 |

**NOT_TESTED** · 本轮没有真实派发。真实后续轮次可能更换提示和分片，须按新提交冻结。原文实际退出、进程更换与冷读及托管 CI 均未在此证明。 / No provider dispatch. Later live cycles may have different prompts and segment boundaries and require a fresh freeze. Actual raw exit, process replacement, cold access and hosted CI remain unverified here.

私有回执 / Private logs · `.local/capacity145/`

| 文件 / File | SHA-256 |
| --- | --- |
| first.tap | `1c76ab8977380ea4a9e96dd2295dea9935a8e8bcfa873ee64ddb840ee80d8478` |
| diagnostic4.log | `fa725f47edbd27c9a867e7642f22c6d98525f41648452d01033a9b9b9440cdb8` |
| verify.tap | `64431a925ab2e3185edd4f6c4c0909eab16f23860e80d860924bf1615ce47ad0` |
| regression.tap | `419f1c9ab08a990681b3962feb41270eec7e62e46fe520276cc906a4b11f55d0` |
| pressure.log | `f2301c03e63759b5a8a4e368998b97ed042871751141a8a96538b26ce004abdf` |
