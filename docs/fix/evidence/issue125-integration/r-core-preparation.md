# #125 第二阶段 R-Core 准备 / Stage two preparation

[中文计划](../../fix_20261214_issue125_integration.md) · [English plan](../../fix_20261214_issue125_integration.en.md) · [索引 / Index](../../README.md) · [驱动 / Controller](../../../../test_case/online/issue125/run.ts)

## 范围与基线 / Scope and baseline

2026-12-14 HKT。仅非部署检出，目标 main。基准 `81bb2fa7f799a05f59b3385119433854d81e97e8`。从 K2 `ec24400a5b174a86322038fa36574f47fb9fa2eb` 到基准的 src、test_case 和 package*.json 无差异。保留 [K1 实发](../issue189-budget-memory/live.md)、[第一阶段首错及判据](local-pr.md) 和 [K2 适用边界](../issue189-budget-memory/local-pr.md)。合并、issue 关闭、实测准入各自独立。

The baseline and K2 have identical product, test and package inputs. This work changes Core test drivers only. K1's 72 paid requests and zero strict whole-volume candidates out of four, the incomplete research and unrelated-update runs, and the strict C1 claim remain historical observations. The previous correction, status and omission errors remain open for review on this candidate.

| 上游 / Upstream | PR | 合入 main 后 / Main after merge |
| --- | --- | --- |
| [Core #190](https://github.com/ExplodeCode6324/Secretary/pull/190) | [3/3](https://github.com/ExplodeCode6324/Secretary/actions/runs/49249432368) | [3/3](https://github.com/ExplodeCode6324/Secretary/actions/runs/49262548208) · `9e58f198370ea27f27c024fb2d0e0054e7ddcb7c` |
| [benchmark #14](https://github.com/ExplodeCode6324/secretary-benchmark/pull/14) | [11/11](https://github.com/ExplodeCode6324/secretary-benchmark/actions/runs/49256072806) | [11/11](https://github.com/ExplodeCode6324/secretary-benchmark/actions/runs/49262610334) · `c8fd7e72a62a41bc6aabee6acecb3e6873c2faaf` |

两次合入后检查最初均在运行，后来逐项回查通过。非本轮候选 CI。检测环境为 macOS 15.8.2、8 核、16 GiB、初始可用 39 GiB，Node 22.22.0、npm 10.9.4、PG 18.6。递归子模块仅 Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`，无漂移。npm ci 装 144 包，审计提示 1 moderate、1 high，未改依赖。

Both initially pending post-merge runs finished successfully. They cover the two upstream merges only. The Mac, Node, npm and PostgreSQL versions above identify the isolated host. Recursive submodule verification matched Pi. The lock was preserved including the two existing npm audit findings.

## 参数 / Configuration

`52fa28297becfeab9a9ddb09d49f31411671eb06` 是共用实现，实发关闭。运行 `env -i PATH="$PATH" node --import tsx test_case/online/issue125/run.ts matrix` 可取候选提交、产品/测试/驱动树、文件 SHA-256、三窗、各角色预算及空请求读回。配置摘要为 [matrix(window)](../../../../test_case/online/issue125/plan.ts) 的 JSON.stringify UTF-8 字节 SHA-256，不计换行，顺序固定。包锁 `b5f1de700cb31925525a38a017b5ebd6bc254c4684eadc77aa1ec50f99210c7c`，本机安装锁 `72174a9f8b997928fa3f54579a74e9cf1154515ef4eb0918df51036811f941f5`。

The first shared implementation above disables live dispatch. The matrix command returns the actual checkout identity and policy readbacks. Hash the ordered UTF-8 serialization of each matrix without a trailing newline. Installation lock identity is host-specific. Pin the entire candidate SHA separately. Product tree `src` is `0d794643584fd42a15d74cb9ff4a8b13554ca29e`, `src/pi_secretary/src` is `9f242900afdb84f0d0b5d281908d7648313fbe9d`.

| 窗口及五角色输入上限 / Window and input cap | 安全 / Safety | 摘要重试 / Summary retry | Main 有工具可用 / Usable Main with tools | 配置 / SHA-256 |
| --- | --- | --- | --- | --- |
| 100000 | 5000 | 16384 | 82712 | `0d163eac87620e74c0c6a1cfe98c15a733455cc92f0e291b2226fc4e3fb698dc` |
| 64000 | 3200 | 16384 | 48512 | `c327083a7bd3f98e931e0448e4955dae6d4d530e1ff826711befbbd4a381013a` |
| 32768 | 2048 | 15360 | 18432 | `dea157bd2233009e43b92b5be52d846db652cb10c4187e29ac1007d28abd94ed` |

仅 App.open 测试注入 `opencode-go/deepseek-v4.1-flash`，端点 `https://opencode.ai/inference/go/openai/v1/chat/completions`。目录 1,000,000/384,000。Main、Task、摘要、提取、对齐首档 8192/4096/8192/4096/4096，末档为角色上限，对齐重试 8192。对齐 off，其他 low，独立推理硬限 unsupported。工具有则 4096，无则 0。Main 已呈现 World 字节只扣一次，余量补到 6144。普通周期 8 轮或 60 秒，最短间隔 120 秒，对齐周期 120 秒，World on/shadow，裁剪目标及门槛 0.3/0.6/0.8。诊断 schema "4"、capability 4、generation_policy 1、Main layout 2。

The OpenCode identity and URL apply only to the injected driver. Production retains RETIRED_LIVE_PROVIDER. Effective role limits follow the final tier. Reasoning shares the generation limit. Tools reserve 4096 only when present. Main counts the unrendered remainder of the 6144 World cap once. The frozen request policy is `request-local-tokenizer-v3`, but this adapter uses `utf8_bytes_upper_estimate_v1` without a trusted baseline. Check prefix reuse and actual prompt usage independently. Keep provider caps, retry opportunities and measured service identity separate from local admission.

## 开发演练 / Development rehearsals

本节为实施过程中的独立开发快照，不冒充 S 的实测。真实 Core、Pi、API、journal/CAS、PG 和工具，模拟模型与 IETF。100k 原短问和新中性通知两条轨迹均保留四册各 220 行、纠正、换进程与同题。各观察 7 个完整周期、6 个原文退出上界、4/4 个机械候选。原短问 5 次裁剪均未达 0.3 目标。按册、行、目标和指针分列。真实语义、自然遗忘和主动回查尚待实测。

At 100k both inventory fixtures kept all sources. Each used eight Main turns plus two same-loop continuations. Strict exercised three processes and an exact approved write, with C1 only CLAIMED. The research fixture reached two VERIFIED checks, including same-execution follow-up. These observations exercise the readers. They do not establish real model quality. Task at 32768 and cut recovery at 64000 both completed. A SIGKILL after the first committed input yielded INCOMPLETE. One successor imported the checked dump and completed exactly two original slots in total. A second successor stopped with SUCCESSOR_ALREADY_RESERVED before creating a directory.

| 模拟场景 / Fixture | 首次封存 SHA-256 / First sealed bundle | 观察 / Observation |
| --- | --- | --- |
| cold | `50bea1b07cfcf2318ca6c596d0498f3f49387cce7c56689c6834c85e87fa4b51` | 100k 终点 / complete |
| cold-neutral | `04a57254acf852735fe1d7086f47ca0c4af05106a73722613d699fb4c003ea31` | 100k 终点 / complete |
| strict | `230a8704d06a193de441b640907f239b331693c38ee5f7e264e5409e1cc4cf27` | C1 CLAIMED |
| research | `162f60900509131d0c60210c9584066dc8e92584689a67d848dc7f15e22b16e6` | C1/C2 VERIFIED |
| cold 64000 | `6c1bce88c257dc9b0e3c594d8184615db02115388b0be123c79f1a2746c2ec85` | 步 2 / step 2 · 57899 > 48512 |
| cold 32768 | `e43b99e4fc440914241d784c3ce4abe8ea73338b3f5449297c9322dc5c29fdf9` | 步 0 / step 0 · 36390 > 18432 |
| checkpoint | `84590f00d2c6086b4a7d7720adbf5713e107713d3f9914d669cadc97f6b975f1` | INCOMPLETE |
| resume | `7154c7c65695a854ac995b2da3b66c745cb595ea32f37f18e0f0b5c6a685adf1` | 唯一接续 / unique successor |

两小窗 cold 首错均为 CAPACITY_BLOCKED 后 NO_SCHEDULED_SUMMARY，保留原件与首问，禁止把单 Task 或短问通过计为长轨通过。私有汇总首次误把 INCOMPLETE 的角色表当作存在，改为显式缺表，原报告完整。首次类型检查因临时 W 禁用分支产生 4 条 never 类型错误，改成独立拒绝入口后通过。上述容量阻断仅适用本配置和完整材料，W 再核。

Both smaller windows blocked locally before the affected model dispatch. Neither failure identifies the remote provider limit. The private summary initially expected role totals on an incomplete bundle. The original report remained intact. The first type check failed on an unreachable provisional W branch. The isolated rejection entry fixed all four errors.

## 验证入口与边界 / Verification and limits

`52fa282` 以后的私有模拟由控制器发起。目录为非部署检出本地忽略的 `.local/issue125-v2/`，不得嵌套到旧运行目录。各标签全新且为小写。诊断、日志、账单、回执、请求及恢复清单保留在私有位置。运行输出末行第四项为 CLOSED，报告输出必须在封存目录之外。基准测试通用设施仍由 benchmark 入口管理。只读 report 不打开 Store、网络、模型、PG 或凭据。

Use new labels in the private root on the dedicated non-deployment checkout. Keep every predecessor, sibling successor claim and billing receipt. Obtain CLOSED from the fourth field of the original controller's last line. Store report output outside the sealed tree. A read-only replay opens no live facility.

```sh
umask 077
D=test_case/online/issue125
ROOT="$PWD/.local/issue125-v2"
core125() { env -i PATH="$PATH" node --import tsx "$D/run.ts" "$@"; }
report125() { env -i PATH="$PATH" node --import tsx "$D/report.ts" "$ROOT/$1" "$2"; }
git submodule status --recursive
npm ci
npm run check
# Test children use only PATH and SECRETARY_TEST_DATABASE_URL from an isolated test PG.
node --import tsx --test --test-concurrency=1 test_case/offline/issue189/{a,b,s,integration}/*.test.ts test_case/offline/issue125*/*.test.ts
node --import tsx --test --test-concurrency=1 test_case/offline/issue189/driver/*.test.ts test_case/online/issue125/*.test.ts
node_modules/.bin/prettier --check test_case/online/issue125/*.ts
npm run docs:check
git -c core.fsmonitor=false diff --check
core125 matrix
core125 simulate "$SIM" cold
report125 "$SIM" "$CLOSED"
core125 simulate "$CONTROL" cold-neutral 100000
core125 simulate "$CUT" checkpoint
# Exit 1 is the planned worker stop. Read its SHA from the original output.
report125 "$CUT" "$CUT_CLOSED"
core125 resume "$NEXT" "$CUT" "$CUT_CLOSED"
report125 "$NEXT" "$NEXT_CLOSED"
core125 resume "$DUP" "$CUT" "$CUT_CLOSED"
# Two independent local capacity counterexamples.
core125 simulate "$MID" cold 64000
core125 simulate "$SMALL" cold 32768
```

每组 PG 均以 [create/stop](../../../../test_case/online/issue145/pg.ts) 在仅有 PATH、LC_ALL=C 的父环境创建独立 socket 集群，用私有 DSN 派生每个测试数据库，finally 停机。首组 83/83，无跳过，TAP SHA-256 `288ab79df31194a8274dd6f17f96f20c76ed115a906b8a6e66a34ee866d6cdb9`。第二组首次 30/30，无跳过，`96c8582b7e52813b979fbcd3cfc39aa0c863b4b0475273bd57fcac35672ebf62`。后者包括新 7 项，覆盖三窗 × 七档、边界加一、跨合同、历史封套、轮内快照、原件行与答案常驻。脏树、旧变量、非法窗口均在进入模拟前拒绝。历史读取以验证封套负例、原有 F1/F2 和 #189 读取器用例为限，本包未加载旧归档。

Each standalone test group used a fresh socket-only cluster and per-test databases with verified shutdown. Product coverage includes pre-connect retry versus ambiguous in-flight effects, redirect refusal, saved-response replay, pending extraction and preservation of Settings and corrections, event/timer boundaries, mode persistence, tool continuation and the stable, World and Settings alignment controls. The two test groups together cover the targeted plan glob. No old archive was opened. The first formatting check flagged a wrapped expression in report.ts. Reformatting it preserved behavior.

编写 P3 文档期间，额外 world 模拟在重启遇 DIRTY_BUILD，保留 INCOMPLETE `b942863085804736baec49274f878fa931cba4fd76dd8a665ce12b715cf55998`，下一条 research-full 在建目录前被拒。待 P3 文档提交 `aaade3772b4d8d6a2b2114315405d1f3c0f59fb7` 后以新编号重验。world 等真实 15 秒、跨进程后处理逾期提醒一次，`2c517ec0e421d57a10582ae11ce594302059419f512768533b7a4835ca7ebee3`。research-full 两项 VERIFIED，`f6ecb47d8b586a2e649567d319a125bf7d01d3e4bdb70d27bd74cc789335b007`。

The clean-build guard stopped one world rehearsal at restart and refused a new research-full rehearsal while plan files were being edited. Both completed in fresh domains after that documentation commit. The timer fired exactly once after its real 15-second wait. Fixture output does not prove automatic World semantics.

## 实测场景及判读 / Live scenario review

- 原研究 `research`，另列 `research-full`。读 `delivery`、两次时间线、源切片、同一执行追问与在途短交互。按 `tasks`、`activity.packets`、`operations` 和授权记录区分 default、strict 两模式来源与版本、Task 无 World、审批、实际产物及检查等级。只在已封存并对账的 cold 缺 Task 时使用一次 `task` 补测。
- Use `research` first and separate its full-coverage control. Audit the public source, delivery, short concurrent input and follow-up on the same execution. Keep strict approval, the file bytes and criterion level separate. The task supplement needs a completed, reconciled cold run without a Task call.
- `world T1 T2 T3 T3U TO` 逐事件核资格和时点、纠正、撤销、待审、剩余义务及过期提醒。核 `activity.omission` 与普通周期、旧段覆盖、前向检查、发布和下一轮采用。零自然遗漏机会单列。不将机械出现判为语义正确。
- Check facts, obligations and pending state before the next summary. Distinguish natural omission, discovery, original lookup, forward checks, adoption and collateral conflict. No repair rate applies where no omission occurred.
- `T4 cold cold-neutral` 核 `projection` 的不同来源上界、提取、索引、实际退出、裁剪目标、头尾和工具；`coldEvidence` 按所有角色、常驻面、来源事件和后续工具可见区间分开审阅。合法保留记前提未达，缺证 UNRESOLVED。冷读候选不是自动评分。
- Verify two different completed source boundaries and actual later Main absence, review crop target and reasons, audit all roles and retained facts through the first source read. Distinguish target, row and whole-volume candidates. Check paraphrases, authority and correct use manually.
- `T5 control unrelated settings` 核无新输入两次实际到期、回绕、在途让出、无变化/无关更新/Settings、N1 前查和 N2 配对读取。按 `alignment`、`activity`、`metrics`、`checkpoints`、`diagnoses` 分列当前轮进度、等待、积压、启动、RSS 和重复字节。
- Compare real due opportunities with completed jobs and coalescing. Review foreground service, progress, wraparound, recovery, latency, backlog and repeated bytes. Record actual tier, count method, usage, role and first changed block. Missing usage stays unknown. No provider retries or untriggered paths earn credit from a simulated result.

## P3 · W → R-Core 操作 / Operator contract

R3 记录见[计划](../../fix_20261214_issue125_integration.md)。S 包含 `5ddfc7229138f68511439adeec832d4bf263b3ff` 的完整测试树 `91e9083428937ed51b09610e6d683568169a22b9`，其中 `test_case/online/issue125` 树为 `9a065338ff7a20c561f47a646553adf47b5f55cf`。以本回执提交后运行 `core125 matrix` 的 head 和调度验收的完整 SHA 固定 S。禁止拿早期树的关闭摘要为 S 放行。矩阵、生产代码、提示和 Pi 未因 P3 改变。新旧版本以 profile 隔离，旧封套只读。W 期间改动产品或驱动需新候选、重新固定及复测。

Use the full Git identity accepted by the scheduler and returned by `core125 matrix` after committing this receipt. The code commit above identifies the exact test and driver trees. A candidate-specific cold receipt must come from the final checkout. Historical or intermediate labels cannot authorize a live run. The versioned [selection validator](../../../../test_case/online/issue125/selection.ts) accepts only the current pair. Deferred pi-hermes and LongMemEval require independent future freezes and receipts.

W 对每个待选窗口先核长链和本轮 Core 场景容量。以同一 S、窗口和矩阵完成独立 `core125 simulate "$LOCAL" cold "$WINDOW"` 和只读复算，在 W 记录中绑定其标签及关闭摘要。终点须有实际退出上界至少两个、同域重启及无 gap。双臂实发长链、角色和重启资格由 W 独立确认。单独的 Core 模拟无权选窗。原版按大到小排除所有前序候选，只有原版三窗均不能核实时再以修订版 100k 新域验证。保留原版排除原因和证据。未知或缺证不作可用。

Run an isolated cold fixture on S for each candidate under consideration and replay the sealed result. W must independently check both systems' actual long chain, required Core workloads, role limits and restart. Preserve local capacity failures apart from service rejections. W supplies a private 0600 unlinked JSON file and an independent SHA-256 of its parsed JSON.stringify UTF-8 serialization. The following exact fields are mandatory. Evidence hashes bind the operator's verified private review, which the Core controller does not independently repeat.

| 字段 / Field | 合同 / Contract |
| --- | --- |
| version, purpose, track, run | `issue8-private-pair-v1`, `W`, `private`, 单独小写编号 / separate lowercase label `^[a-z0-9][a-z0-9-]{0,48}$` |
| core, benchmark | S 及 W 适配提交，40 位小写 Git SHA / S and W adapter commit |
| window, configuration, variant | 数值窗口、上述矩阵摘要、`original` 或 `native-budget-v1` / numeric window, matrix SHA-256, exact ProkBot variant |
| servedVersion | 实际 SSE model_version，未报用 `UNKNOWN` / returned version or UNKNOWN, never infer it from the routing fingerprint |
| materials, opportunities, decision | W 非评分材料、处理机会、完整选择结论各自 SHA-256 / ungraded material, opportunities and selection decision hashes |
| evidence | 仅含不同的 `secretary` 和 `prokbot` SHA-256 / distinct arm-specific evidence hashes, no extra arm |
| excluded | 按序排除的前序原版窗口数组，每项仅含 `window`、`reason`、`evidence` SHA-256 / preceding stock exclusions, all three required for the revised 100k fallback |
| coreCapacity | 仅含 `label` 和 `closed` / local same-S cold fixture label and sealed SHA-256 |

仅 W 成功且调度验收后，使用 [#189 的私有测试凭据和账务合同](../issue189-budget-memory/driver.md)，绝不从旧运行复制冻结或凭据。按步骤核对每次调用和账务。原始回执、账户、密钥引用、源正文、请求和数据库仅保留在授权私有域。不得直调 worker。下列为后续操作入口，本包未执行这些真实命令。

After W admission use the existing private test credential and billing protocol with the confirmed workspace, account and funds. Keep a separate observation before and after each run, hash the approved probe and verify service identity. The commands below describe future live work and were not used for preparation.

```sh
TOKEN=$(core125 freeze "$P" probe "$PROBE_BEFORE" "$W_RECORD" "$W_SHA")
core125 probe "$P" "$TOKEN"
core125 record-probe "$P" "$TOKEN" "$PROBE_AFTER"
FROZEN=$(core125 freeze "$LABEL" "$CASE" "$NOW" "$W_RECORD" "$W_SHA" "$P" "$TOKEN")
core125 live "$LABEL" "$FROZEN"
report125 "$LABEL" "$CLOSED" >"$PRIVATE_REPORT"
core125 record-run "$LABEL" "$CLOSED" "$AFTER"
# Optional isolated Task supplement. Then live, report and record-run as above.
TASK_TOKEN=$(core125 freeze "$T" task "$TASK_BEFORE" "$W_RECORD" "$W_SHA" "$P" "$TOKEN" "$COLD_LABEL" "$COLD_CLOSED")
# Pause only a resumable, running case. Resume only after a complete stopped seal.
core125 pause "$RUNNING" "$RUN_TOKEN"
core125 resume "$NEW" "$STOPPED" "$STOPPED_CLOSED" "$RESUME_BILL"
```

按照 [recovery.ts](../../../../test_case/online/issue125/recovery.ts) 仅在可证安全边界允许一个后继。核旧进程退出、epoch、同域、journal、CAS、调度游标、槽位、PG、导入表摘要和封存文件。研究、审批、计时器、探针及单独 Task 不允许此类接续。未知效果、身份变化、权限拒绝、账务不明、缺确认或不完整请求必须先停发对账，禁止新编号重发。

Recovery accepts one successor at a verified safe boundary only. Check domain, process exit, journal, object set, schedule, ledger, dump and restored tables. Research, approvals, timers, probes and isolated Task runs have no such continuation. Halt for reconciliation on uncertain sends or effects, identity drift, denial or funding uncertainty. Do not send again under a new label.

## R-Core 准备交接 / Preparation handoff

在 P3 驱动提交 `5ddfc72` 完成下表的干净检出验证。第一组 83 项所测产品与测试文件未变，保留实测。第二组扩到 32/32，新增双臂防混跑及服务版本漂移反例，TAP SHA-256 `df9d764c0266be65bc4f4ad88f9284596e8ca511dae028273680d4d4766746b6`。合计 115/115，无跳过。类型、格式、文档及 Git 空白检查通过。一次默认 Git 差异检查停滞，确认仅本树自己的只读命令后终止，按项目既有方式禁用该次 fsmonitor 重检通过，未改 Git 配置。

On the P3 driver commit, both 100k scripts produced 28 fixture requests, seven ordinary cycles, six exit boundaries and four mechanical candidates each. The original script hit the crop target zero times out of five. This is an observed retention outcome. Six sealed reports below reproduced byte-for-byte. A second checkpoint successor was refused without a new directory. Across all development and candidate rehearsals to this point, 20 bundles passed manifest and dump/restore verification. All 43 isolated cluster receipts, including three test-suite clusters, matched stopped process identities and pg_ctl status 3.

| 运行 / Rehearsal | 关闭摘要 / Closed SHA-256 |
| --- | --- |
| cold 100000 | `bcede60b6200d9db3bb27963159df4039fc6b2680b4e8b9a9e9c21ac84c6d192` |
| cold-neutral 100000 | `6e07233f11ccd9034e62019ec4743b74a52400698aed62fc66fbc480423263d3` |
| checkpoint | `0cd96bde28608efefd334fd41d82b06cf79e100695f8baf577516b793895f5f6` |
| resume | `ac4d303e4119d70e2f8290ab06bffde7d6a870c5ed6b262a3e7a0dde3174a47f` |
| cold 64000 · INCOMPLETE | `fbcfe64e784be30edca94ad3bcd003deb55e9e9b06792438583db863fd819438` |
| cold 32768 · INCOMPLETE | `dcab4cd2dff84d151d7b9d0f14ac32a93f8bc5fdf2c6bc9ba3988c1d5824232d` |

100k 两条链各 28 次模拟、7 个普通周期、6 个退出上界、4 个机械候选。原题目标达到 0/5。六份报告逐字节复算一致，重复后继未建目录。至本回执止 20 个包全清单及 PG 恢复核验通过，含三次测试设施共 43 个集群核验停机。两小窗本地负例均复现。W 只能用最终 S 的复验，不能复用本表中的中间提交作准入。

**NOT_TESTED** · 本轮无凭据读取、模型或 IETF 实发。未选窗。真实五角色和重试、自然静默与回绕、能力、九项实测、跨系统评分、Linux 候选 CI、独立实施复核、NAS 归档、部署与验收均未在本包完成。首轮 pi-hermes 与 LongMemEval 延期。交调度核定 S 后进入 R-B。

No credentials, real model or IETF dispatches. Window selection, live roles and retries, natural quiet intervals and wraparound, semantic quality, all nine live decisions, cross-system grading, candidate Linux CI, independent implementation review, NAS archival, deployment and final acceptance remain separate. Pi-hermes and LongMemEval are deferred. R-B receives S after scheduler acceptance.
