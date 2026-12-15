# D9-S · 共同窗口工具 / Common-window tooling

2026-12-15 HKT · [中文计划](../../fix_20261215_issue8_window.md) · [English plan](../../fix_20261215_issue8_window.en.md) · `codex/benchmark8-p9-window` → `main`

## 计划复核及处置 / Plan review and response

Master 已授权 200000 共同窗口的本轮工作。Core 本包限工具、定向验证及独立无凭据模拟，实发与合并另计。计划正文保留送审时点，末尾补交接链接。远端 main 为 `6b12f72597a1ca78cfd7f071fb059225f49cfe5e`，与 P8 执行提交 `0cf1b6f703485298998689cb74fd36e6f7c4058a` 共树 `5959c9756a610cbbef5775f7478807a4891de8f5`。后者仅供旧版回读。

Master authorized work on the common 200000 window. Core scope covers tooling, focused checks and isolated credential-free simulation. Live calls and merge require separate decisions. The submitted plan retains its review-time wording with a handoff link appended. Remote main and the historical P8 execution commit share the tree above. Preserve P8 for its own reader.

本机 Claude Code 对 D9 双仓增量计划给出 **PASS_PENDING_CI**。复核对照 CSV、预算、候选、旧停域、部分代码和公告规则。未运行代码，未核摘要、目录请求、未提供的源码行或 P8 结论。附带 `e261998e…` 用途未说明，未核。以下 SHA-256 由执行者复算。

Local Claude Code returned **PASS_PENDING_CI** for the two-repository plan. It compared the CSV, budgets, candidate rules, prior stop decisions, selected source excerpts and announcement rules. It did not execute code, verify hashes or catalog retrieval, check unseen lines or assess P8 outcomes. An extra unidentified `e261998e…` reference was unverified. The executor computed these SHA-256 values.

| 送审材料 / Reviewed material | SHA-256 |
| --- | --- |
| 中文原稿 / Submitted Chinese | `8ce4424de19e542321b53a8f452cee111547e4308f64b6c581c493227f2a1bd5` |
| 英文原稿 / Submitted English | `8f724644c9d471a1078c62953e7700f82fc2afb93704248bc4afdd81aaae9f12` |
| 复核回执 / Review | `cd9137beed792ca700d79e526da027af96c2f6e3e5ddc586f85e76abe42b2d98` |

1. **压力风险 / Pressure risk.** 大窗可能延后退出。实施前按固定旧形状复算，旧模拟 cold 峰 94726 已含输出和工具，低于新 Main 普通起点 106628。P4 修订 P 的 95236 低于新阈值 136000。旧实测的七次拒发只有六次估值达到新普通线，均无法推出新域的压力或原文退出。按授权保留脚本和截止，只据首条可判完整轨迹报告，压力不达即停。 / The old simulated cold peak of 94726 already includes reserves and lies below the new normal Main onset. The P fixture peak also lies below its new threshold. Six of seven historical refusal estimates cross the new normal line. These comparisons cannot predict fresh exits. Keep the original script and deadlines and stop on insufficient pressure.
2. **命令 / CLI.** `plan.ts` 具名常量绑定 `issue8-fixed-200000-v1`。matrix 无参数，simulate 必须显式传十进制 `200000`。不能覆盖策略、传旧扩档文件或由回执缺字段推断策略。 / Bind the named constant in code. Matrix takes no arguments. Simulation requires explicit decimal 200000. Reject overrides, expansion files and incomplete records.
3. **分层 / Versions.** 新旧 v2 由各自冻结提交解释。新读者缺策略即拒，旧 v2 回原读者。保留更早的只读记录和 P4 纯算法。 / Dispatch v2 by frozen commit. The new reader rejects missing policy. Keep earlier read-only formats and pure P4 arithmetic.
4. **公告 / Announcement.** S 仅在独立新分支换展示名。B 随新锁或其后换公告。128000 对照保留 P8 身份。请求 ID、服务返回及版本分别核。 / Change the S display only on the new branch. B switches at or after repinning. Preserve the P8 identity in the 128000 control. Distinguish request ID, response and version.
5. **合成估值 / Synthetic totals.** W06、W07 只有合成总估值，含 W07 所得最小余量 22408，均无被拒请求的服务端分词。 / The W06 and W07 totals are synthetic, including the W07 minimum margin of 22408. Provider counts are unavailable for rejected requests.
6. **Pi.** 离线独立安装副本读取 `@earendil-works/pi-ai@0.87.0` 的 `opencode-go/deepseek-v4.1-flash`。上下文 1000000，输出 384000，`asWindow(200000)` 返回 200000。Pi 源码锁 `16787ad5b2dc748047f314ca1bfe7708f30f54f3`。 / Verified the installed offline catalog, source pin and structural window check. Service capacity remains untested.

## 构建与定向验证 / Build and focused checks

- 计划提交 / Plan `c5dd2545899e461fdd9608202da78d8ddfa2f096` · 工具 / Tools `63955a62ea458d5ce3873f4d25c023d320a3db18` · [驱动树 / Driver tree](../../../../test_case/online/issue125/) `4804c37c879be79c92a91fb66df21511dfd00b3d`。
- `plan.ts` 固定策略，`control.ts`、`run.ts` 只接受单窗。配置为 `SHA256(JSON.stringify(matrix(200000)))`，含策略和展示名，值 `dccc631dfbffc998e470a83d9bb8bf075c6446d950d0c18d8e6a5a36309e5020`。CLI 的构建身份、文件、策略回读和摘要本身在摘要外。 / The driver binds a single policy in code. The configuration digest covers the policy and display name. CLI build identity, files, runtime policy readback and digest itself are outside that hash.
- `selection.ts` 和 `report.ts` 核候选、排除、审批、公告、配置、冷读与恢复。单窗仅允许原版无排除，或切换版一次同窗缺 cap。旧域扩档状态只由旧头处理。拒绝重复来源上界和未找到或复用的阻断后继。产品、素材、问答、计量、压缩和评分不变。 / Check candidates, exclusions, approvals, announcement, configuration, cold and recovery. Require no exclusion for stock and exactly one same-window missing-cap exclusion on fallback. Historical expansion state stays with the original reader. Repeated source boundaries cannot count twice. Blocked requests need distinct, recorded successors. Product, workload, questions, metrics, compaction and grading are unchanged.
- 开发中 `npm run check`、`npm run docs:check`、`git diff --check` 退出 0。下列驱动组首轮 **36/36**（TAP `100190323ab2670e45eb8fd8b156553c9ae5ef0807ae4287606d884370b54df3`）。补 v2 降级及恢复后继检查后重跑 integration **15/15**（`4c45ee009add1dea2824d66bc513a6ba0920889f2bec8ebc79343ec05a62937d`），均退出 0，无跳过。 / Development checks exited 0. The initial driver suite passed, followed by an overlapping integration rerun after adding v2 downgrade and recovery successor checks. Neither run skipped tests.

## 准确提交验收 / Acceptance at the execution commit

以本记录提交后的干净 S 执行，实际结果由私有回执绑定该提交，避免写回后改变被验头。新提交须重新冻结。按[计划](../../fix_20261215_issue8_window.md)的清洁环境、原门与首错规则执行。 / Run on the clean commit containing this record. Private receipts bind the actual results to that immutable head. A new commit needs a new freeze. Follow the [plan](../../fix_20261215_issue8_window.en.md) for isolation and gates.

1. 核 Pi、分支、两份 npm 锁、源码及脚本。重跑类型、文档和格式检查。用下面两组命令，离线组限独立 Unix socket PG18，驱动组无 DSN。合并相对路径清单按下列顺序、组内字典序、逐行 LF，SHA-256 `509dea9170dce51fb7acc4ea94f2c7e3c0f3a5388d02a0eef172d80f2b31f881`。 / Verify Pi, branch, npm locks, source and driver. Repeat type, documentation and formatting checks. Give only the offline suite an isolated Unix-socket PG18 database. The manifest hashes the expanded relative paths in the order below with LF after every line.

```sh
node --import tsx --test --test-concurrency=1 test_case/offline/issue125/*.test.ts test_case/offline/issue189/driver/driver.test.ts
node --import tsx --test --test-concurrency=1 test_case/online/issue125/*.test.ts
```

2. 在 `test_case/online/issue125/run.ts` 核 matrix、Pi 五角色七档和 CLI 拒绝，再执行 `simulate s125-p9-cold cold 200000`。核停域、源库导出还原、同域重启、禁用 target 和 judge 的两次报告、独立摘要、实际退出、余量、缺口及原门。保持原 128000 阈值测试，另核新窗。私有回执登记命令结果、失败、停机和恢复路径。 / Check matrix, seven Pi tiers, CLI rejection, then the named fresh simulation. Verify shutdown, dump and restore, same-domain restart, repeated offline reports with target and judge disabled, independent digests, raw exits, margins, gaps and all original gates. Keep the old threshold tests alongside new coverage. Private receipts retain outcomes, failures, shutdown and restoration details.
3. **NOT_TESTED** · 真实模型、双臂选窗、正式评分和部署。准确提交的独立复核、PR CI、Master 终审和合并另计。 / Live models, paired selection, formal scoring and deployment remain untested. Review of the execution commit, PR CI, Master's final decision and merge are separate.
