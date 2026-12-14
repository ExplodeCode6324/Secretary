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
