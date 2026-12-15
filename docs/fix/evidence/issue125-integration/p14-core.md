# Benchmark #8 × Core #125 · P14 局部验收 / Focused Core checks

2026-12-16 HKT · `codex/benchmark8-p14-citations` → `main` · 基线 / Base `d078c1891743aea9d703ebb8c9ad78fe7e8a3511` · **集成复核待补 / Integrated review pending**

[引证计划](../../fix_20261216_issue8_citations.md) · [Citation plan](../../fix_20261216_issue8_citations.en.md) · [启动诊断计划](../../fix_20261216_issue8_pre_ready.md) · [Launch plan](../../fix_20261216_issue8_pre_ready.en.md) · [诊断证据 / Diagnostic checks](p14-pre-ready.md) · [P13](p13-core.md)

## W13 裁定边界 / W13 evidence boundaries

本轮据已停 S 的脱敏核验记录和调度方补证整理。保留 W01–13 原件与原判。封存成员核验 1311/1311。采集完成只说明记录已封存，未证明准入。

This account uses de-identified checks on stopped S and supplemental evidence from the coordinator. Preserve W01–13 originals and verdicts. All 1311 sealed members verified. Completed capture establishes no admission result.

| 核对项 / Check | 观察与限制 / Observation and limits |
| --- | --- |
| 摘要 / Summary | 第 10、45 笔请求为同一作业第 1/4 片，无旧事项，均 HTTP 200。`items` 分别为 1852/4096、1708/3276 字节。首次缺项内引证且首条约束未逐字命中，Tx135 `SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT`。重试收到引证提示，仍以来源事件 ID 作为根级编辑的事项 ID。Tx596 `SUMMARY_INVALID_ITEM_ID` 与 `SUMMARY_INVALID_CONSTRAINT_ADDITION`。两引文可追溯，不能补足身份。 / Requests 10 and 45 returned HTTP 200 for segment 1 of 4 of one job with no previous items. The `items` arrays used 1852/4096 and 1708/3276 bytes. The first uncited constraint lacked a literal match. Despite retry guidance, the model used a source event ID as the edited item ID. Both quotes were traceable but could not establish that identity. |
| 两切 / Cutoffs | 两切各处理 12/12，完成周期覆盖分别 **0/12、0/12**。摘要未提交，下一次重试尚未到期。Tx275 有一项独立 Main 更新，不推进周期覆盖。 / Each cutoff had 12/12 handled and **0/12** covered by a completed cycle. The summary never committed and the next retry was not yet due. One separate Main update at Tx275 did not advance coverage. |
| 超窗与检索 / Overflow and search | Tx551 将 279053 降至 53983，可用 272712。安全补裁移出 16 个输入和 18 个答复，另强裁 18 组。两种裁剪均不计自然退出。重启后前 16 个输入仅 8/16 检索命中，3 条返回全文。两指定目标只见片段，未证明完整读取、正确使用或全部载荷可读。 / Tx551 reduced 279053 to 53983 against 272712 usable. Neither 16 inputs and 18 replies removed by recall-safe trimming nor 18 forced groups earn natural exit credit. After restart, search matched 8/16 earlier inputs, returning full text for three. Both designated targets appeared only as snippets. Full target reads, correct use and universal retrievability remain unproven. |
| `SOURCE_1` | 第 19 笔实发对应 `entry-13`。原生 Tx245/E183 唯一，但第 15–33 步共 19 帧均缺 B 认可的 `eventId`。保留缺证，接受或检索均不能替代。 / Request 19 corresponds to `entry-13`. The native event at Tx245/E183 was unique, but all 19 frames at steps 15–33 lacked an `eventId` accepted by B. Acceptance or search cannot supply this missing witness. |
| Task | 三次包装器就绪前以代码 1 退出，目标命令未启动，`NOT_APPLIED`。原因未知。首次摘要拒绝更早，未证因果。Tx490、498 的旧项缺 `task_refs`，拒绝符合既有规则。 / Three wrappers exited with code 1 before readiness. Commands never started and remain `NOT_APPLIED`. Cause unknown. The first summary rejection came earlier. No causal link was established. Missing `task_refs` on the old item explains the separate rejections at Tx490 and Tx498. |

## 变更、复核和验证 / Changes, review and checks

agy 静态计划复核 R1 对 `07c10de` 引证与分支绑定、`2dfe227` 诊断均为 `PASS_PENDING_CI`。采纳单一提示标记、新项引证不写 ID、旧冻结兼容、最小预留、分支负例及诊断异常链和空输出断言。agy 对实现头 `017be99` 的 R1 静态复核为 `PASS_PENDING_CI`，仅审脱敏材料。补齐本页链接，保留未实测的包装器路径。复核估计提示缩短 10 字节并列出旧余量。实际普通提示 5512→5503、World 提示 5735→5726 字节，均缩短 9 字节。下列余量以测量记录为准。

agy returned `PASS_PENDING_CI` on R1 static plans for citations and branch binding (`07c10de`) and diagnostics (`2dfe227`). The changes cover the single prompt marker, omission of IDs in new-item citations, frozen-plan compatibility, capacity reserve, branch rejection, exception chaining and empty output. The agy R1 implementation review of `017be99` returned `PASS_PENDING_CI` on supplied de-identified material. This page resolves the missing link. The wrapper path remains untested. The reviewer estimated a ten-byte reduction and quoted the old reserves. Measurements show nine bytes saved in each prompt, from 5512 to 5503 for ordinary and 5735 to 5726 for World. The figures below use the measured reserves.

- `8b782ab30e9177ee99c15c1615981468cda605de` 只为就绪前身份读取增加阶段线索，81–86 不能确定根因或替代启动、停机证明。单解释器 mock 首次 3/3，13 种输入。 / Adds pre-ready identity lookup hints only. Codes 81–86 cannot identify the root cause or substitute for launch or shutdown evidence. The single-interpreter mock passed 3/3 on the first attempt across 13 inputs.
- `0202b449ae262cd071e18fc91fa8f0243c5f89be` 仅调整新普通摘要的冻结提示。空 `previous_items` 时两根级编辑数组均为空，新事项意译逐条在项内引证。首测在 `07c10de` 上两类旧提示均缺空表条件，退出码 1。定向合成 16/16。保留两套旧 v4 系统和合同固定散列，重建重试，拒绝混用检查点。输入上限 32000 时，普通和 World 测试余量分别由 6866→6875、6642→6651。 / Only the frozen prompt for new ordinary summaries changed. With empty `previous_items` both top-level edit arrays stay empty. Cite paraphrases within each new item. Both earlier prompt variants lacked the empty-list condition in the initial check at `07c10de`, exit 1. Focused synthetic checks passed 16/16. Both old v4 system and contract hashes remain pinned. Retries reconstruct and mixed checkpoints fail. At the 32000 input limit, fixture headroom rose from 6866 to 6875 for ordinary and 6642 to 6651 for World.
- `017be99f999f46e4b43b287886bc9e1850ca92bc` 绑定 P14，旧分支被 `W_BRANCH` 拒绝。定向 3/3。`matrix(300000)` 摘要仍为 `fddf14d50b0faa0fa85537ff969686889c0d8d5962209dccbed99d717f4e1337`。 / Binds P14 and rejects the previous branch with `W_BRANCH`. Focused checks passed 3/3. The 300000 matrix digest above remains unchanged.

隔离环境禁网、禁目标与裁判。`node --import tsx --test --test-concurrency=1 --test-name-pattern` 按名筛选，私有命令与结果清单 21/21 校验通过。实现头的 8 个变更 TS 文件通过严格 `tsc --noEmit` 与 `prettier --check`，两个 Python 文件通过语法树解析。基线差异检查通过，Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`、依赖锁均未变。

The isolated named selections disabled networking, target and judge. The private manifest verified all 21 command and result files. At the implementation commit eight changed TypeScript files passed strict type and format checks and two Python files parsed successfully. The baseline diff passed checks. Pi and the dependency lock remained unchanged.

**NOT_TESTED** · 本修复侧未运行完整套件、CI、真实包装器、回环、模拟 cold、预检或实发。新提示的实际采纳、自然退出和准入均待验证。仅来源会话在最终 S 独审与冻结后使用新隔离标签执行一次 `cold 300000`，停域后双禁两读。通过后 B 才可绑定新 S 和新收据，不移植旧封存。

The repair team ran no full suite, CI, real wrapper, loopback, cold simulation, preflight or live dispatch. Model adoption, natural exits and admission remain unverified. Only the dispatch session may run one isolated `cold 300000` with a new label after independent review and freeze of S. Require two matching reads with target and judge disabled after shutdown before B binds the new S and receipt. Prior seals are ineligible.
