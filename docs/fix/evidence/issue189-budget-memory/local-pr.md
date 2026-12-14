# #189 本地 PR 与 #125 交接 / Local PR and #125 handoff

2026-12-14 HKT · [#189](https://github.com/ExplodeCode6324/Secretary/issues/189) · [中文计划](../../fix_20261214_issue189_budget_memory.md) · [English plan](../../fix_20261214_issue189_budget_memory.en.md) · [索引 / Index](../../README.md) · [#125 交接要求 / Recheck scope](https://github.com/ExplodeCode6324/Secretary/issues/125#issuecomment-7685867951)

**本地候选 K2** 完整验证 2089/2089，真实模型请求 **0**。[Core K2 与 X 独立复审](implementation-review.md)均为 `PASS_PENDING_CI`。全部真实数据归 K1，单行退出与重启取回可证，整册严格冷用 **0/4**。文档增量复核、推送授权、CI 和 Master 终审待办。未合并、关闭或部署。

**Local candidate K2** passed 2089/2089 with **zero live requests**. Both [Core and X reviews](implementation-review.md) returned `PASS_PENDING_CI`. K1 alone has live evidence, including one recovered row and **0/4** strict whole-volume use. Documentation delta review, push authorization, CI and final approval remain pending. No merge, closure or deployment.

## 版本和变更 / Revisions and changes

`ExplodeCode6324/Secretary` · `codex/issue189-budget-memory` → `main`

| 对象 / Object | Git SHA |
| --- | --- |
| 基线 / Base | `2741799b6f9c2ea190dddd10bec0603bb1d92f8b` |
| K2 · 交接候选 / Handoff candidate | `ec24400a5b174a86322038fa36574f47fb9fa2eb` |
| K2 `src` / `test_case` | `0d794643584fd42a15d74cb9ff4a8b13554ca29e` / `91828e0b587649b52eb4107bac0f30eeccb92f6a` |
| K0 · 未放行 / Blocked | `3ee9d83fc0b1aa814976cee3b7f85530913c7033` |
| K1 · 唯一实测候选 / Sole live candidate | `601838551a4d51150efca1970fb73515666bdbeb` |
| K1 `src` / `test_case` | `bfa5894ba2fd256b1a4f78a098222a82e4476694` / `a84c9dc77e8c10d49f5bd9afa4a5cf1355c0f818` |
| Pi / `package-lock.json` blob | `16787ad5b2dc748047f314ca1bfe7708f30f54f3` / `84e2d30159561c91e03b3a309545e8392fe4e59a` |
| [C、D1 / Live audit](live.md) | `f73b431fb03eb67f038fb81402e7efd36a7055a2` |
| [D2 / Archive](archive.md) | `8018c528c01a9d0a77ba3fd2d6815e0dcf629299` |

[计划 R1 要求修改，R2 通过](plan-review.md)。按 [Master 后续决定](decision.md)，**只使用新配置**，取代 issue、R2 和 [S](s.md) 的旧变量回退、旧键重建、活动旧布局续发及双轨 reader 条款。旧变量即使为空或混设也拒绝。旧活动工作在原环境对账，保留原始历史。回退须配套恢复升级前数据、代码和配置。

[Plan review](plan-review.md) moved from changes required to R2 approval. [Master's later decision](decision.md) supersedes legacy provisions in the issue, R2 and S. Only new settings apply. Retired variables fail even if empty or mixed. No old key reconstruction, active legacy dispatch or dual-policy reader. Reconcile unfinished old work on its original runtime. Preserve history and roll back data, code and configuration together.

- [S](s.md) → [A](a.md) / [B](b.md) → [I1、I4](decision.md) / [I2](driver.md) / [I3](integration.md)。相对基线，K1 涉及 30 个源码文件、60 个离线及 34 个线上测试文件。覆盖存储和 API、五角色调用和传输、Main 投影与恢复、诊断和 TUI 拒绝分类。K1 至首轮送审 `a5261db` 仅改 `docs/fix/`。
- The linked receipts cover store and API contracts, role callers, transport, Main projection and recovery, diagnostics and TUI admission. K1 changes 30 source, 60 offline and 34 online test files from base. Changes from K1 through first review at `a5261db` are confined to `docs/fix/`.

- 首轮 `CHANGES_REQUIRED` 后，K2 补入 [F1](f1.md) 可证未建连重试、未决调用封存与诊断，[F2/F4](f2.md) 旧域门禁和裁剪回归，F3 补模型映射文档。七个产品源码文件、API schema、四个离线测试及文档有变化。Pi、锁文件和 #125 驱动树未变。K2 后本包仅改文档。
- After the initial `CHANGES_REQUIRED`, K2 adds proven pre-connect retries, owner disposition and diagnostics, a legacy startup gate, crop regression and model-mapping guidance. Seven product files, the API schema, four offline tests and docs changed. Pi, lockfile and the #125 driver tree are unchanged. This post-K2 package changes docs only.

## 本地验证与首错 / Local verification and first failures

Node 22.22.0 · npm 10.9.4 · PostgreSQL 18.6 · 隔离 PG、私有临时域 / isolated PG and scratch space · `npm run verify` = `check` + `docs:check` + `npm test`

| 候选 / Candidate | 通过 / 总数 · Passed / total | 失败 / 跳过 / 取消 · Failed / skipped / cancelled | 日志 / Log SHA-256 |
| --- | --- | --- | --- |
| K0 | 2031/2059 | 28 / 0 / 0 | `56c9334f385b11d4162f2c4c0b0432aa9fbf62f472d63e6ffc06e41c23afa141` |
| K1 | 2071/2071 | 0 / 0 / 0 | `1f80b9a52f9dc69c04283f97f0ae6b181b127b81db95cb1b121d044e629131e0` |
| K2 | 2089/2089 | 0 / 0 / 0 | `15d3f3228db6775c7c53bfbc3907b0081d055deae37e1f9b72887a5036e23546` |

K0 首错 #158 缺终发校验。#418–422 五次未处理拒绝后，用 SIGTERM 停掉卡住的 candidate-race 子进程，父进程跑完全套。[R1](r1.md) 11 项修复领取输入防重、工具活动和恢复，复测 121/121、20/20。[R2](r2.md) 11 项隔离头部压力并保留原阈值对照，62/62。[R3](r3.md) 6 项修复终发样例、历史槽和未决请求跨代重发，115/115。三组有重叠。仅 K1 通过后进入实测。

K0 first failed at #158 on missing final validation. After five unhandled rejections the stalled child received SIGTERM. The parent completed verification. The linked repairs cover 11 claim, tool and recovery failures, 11 pressure and continuation failures, and six payload, history and redispatch failures. Focused reruns overlap. Only K1 advanced to live testing.

| 原节拍模拟 / Full-cadence simulation | 封存 / Seal SHA-256 | 只读报告 / Read-only report SHA-256 |
| --- | --- | --- |
| `k0cold1` | `309be0a01b51edd0fdac5cdf8bb950899ec4a2f624b7db4a480122205d32aee0` | `333ef22fdb1b4b9603b8339cbddfd7d510548ce46189bb215650e20f6de8167d` |
| `k1cold1` | `fab7268b5cae6ae7a7b7b0af01025a5f6f05bc6c55a24ddb233d00b9a23babab` | `5b20cec967ff23a01fe7875b0d1076e761fb9308ff34600264cedabb95a92f92` |
| `k2cold1` | `f9bf611e9757222a2080012655b48dd904a01a350c9b6651778f9efd596e81b0` | `25d6a835ed5623fc3d24dea702a08c1a80f323abaf48a026667c350a77d3d2f2` |

[驱动](driver.md)三次 `simulate … cold` 均为 `FIXTURE_ONLY`。每次 28 请求（Main 10、摘要 11、提取 7），7 周期、5 次裁剪、6 条退出，重启后 4/4 个脚本候选符合机械判据。无 Task、对齐或语义评分。[K1 归档回读](archive.md)复算 K0、K1 两次模拟、真实 cold 和 Task 四份报告逐字一致，27 份逻辑备份离线解码，108 个 PG 核停。

Each simulation had 28 calls (10 Main, 11 Summary, seven Extraction), seven cycles, five crops and six exits. Four scripted targets met the mechanical rule after restart. None included Task, Alignment or semantic grading. K1 archive readback reproduced the K0 and K1 simulated and both live workload reports byte for byte. All 27 logical dumps decoded offline and shutdown was checked for 108 PG clusters.

### K2 复算与实测归属 / K2 recalculation and live attribution

- K2 停机报告及审核各双读一致。K1、K2 两次模拟各 28 条，估算最大差 0，策略、消息之外的请求参数、消息角色序列、裁剪、退出及严格判定一致。28 份正文散列均不同。屏蔽 ID、散列与时间后仅第 25–27 次仍有水位差异（索引 356/349，事件上界 170/166）。[K2 独立增量归档](archive.md)另记。
- K2's report and audit each reproduced byte for byte. Across 28 scripted calls per build, estimates, policies, wire options, role order, crops, exits and strict decisions agreed. Every raw body hash differed. After masking IDs, hashes and timestamps, only calls 25–27 differed in watermarks (index 356/349, event bound 170/166). See the separate [K2 archive record](archive.md).
- K2 离线校验 K1 封存请求（cold 71 + Task 1，探针除外）。五角色配置和空概览匹配，预检、终发预算、依据已存槽位和请求重算的逻辑键均 **72/72**，含 17 个可信基线。未重新生成槽位、派发或复现服务结果。复算回执 SHA-256 `de2455521160e5f1a5ef33a38ec9ea991da38f10ded5ab8a88cee25c6f5560a3`。
- K2 checked K1's sealed 71 cold and one Task requests offline, excluding the probe. All five settings and empty overviews matched. Preflight, final budget and logical keys recomputed against stored slots and transcripts matched **72/72**, including 17 trusted baselines. No slot regeneration, redispatch or provider reproduction.
- 请求构造、预算与布局同源，第 1、2、4、6、7 项可按代码和复算推断成功路径适用。下表全部服务观测只属 K1 的测试注入，产品默认直连仅离线。第 3、5 项新增的故障与恢复行为留 #125 实测。
- Shared request construction, budgeting and layout support inference for successful paths in items 1, 2, 4, 6 and 7. All service observations below belong to K1's test override. The default direct route has offline evidence only. #125 takes live failure and recovery rechecks for items 3 and 5.

## 九项验收 / Nine criteria

[配置、冻结摘要、分段及时延 / Settings, seals, blocks and timing](live.md) · [逐请求 / Per call](live-calls.csv) · [实测入口 / Driver](../../../../test_case/online/issue125/) · [回归 / Regression tests](../../../../test_case/offline/issue189/)

| 角色 / Role | 产品默认请求 / Default | C 请求 / Request | 上限 / Ceiling | 实发 / Sent × calls | 推理 / Effort | 可用输入 / Usable |
| --- | --- | --- | --- | --- | --- | --- |
| Main | 4096 | 8192 | 8192 | 8192 × 25 | low | 82712 |
| Task | 4096 | 4096 | 4096 | 4096 × 1 | low | 86808 |
| Summary | 16384 → 32768 | 8192 → 16384 | 16384 | 8192 × 33 | low | 86808 → 78616 |
| Extraction | 4096 | 4096 | 4096 | 4096 × 8 | low | 90904 |
| Alignment | 16384 → 32768 | 4096 → 8192 | 8192 | 4096 × 5 | off | 90904 → 86808 |

`issue189-budget-memory-v1` · `request-local-tokenizer-v3` · policy 1 · Main layout 2 · diagnostics v4/4 · `opencode-go/deepseek-v4.1-flash` · Pi `openai-completions`

cold 共 780940 输入、79265 生成（含 50613 推理），从预留到封存 1020.760 秒。Task 另计 3024 输入、204 生成（含 34 推理），未推进后续反馈。 / Cold used 780940 prompt and 79265 output tokens including 50613 reasoning over 1020.760 seconds from reservation to seal. Task separately used 3024 prompt and 204 output including 34 reasoning. Follow-up feedback was untested.

| # | 判定及边界 | Finding and limits |
| --- | --- | --- |
| 1 | [A](a.md) 五角色新配置生效。上限可继承，请求量独立。只提高上限不抬高请求。 | All five roles select independent requests. Raising an inherited ceiling alone leaves the request unchanged. |
| 2 | [I3](integration.md) 模拟调用方，[C](live.md) 实发首档 72/72 与预检及诊断一致。目录窗 100 万，部署窗 10 万，无另设输入上限，扣安全 5000、有工具 4096 及生成。low 开启，off 禁用且无 effort。独立思考硬限不支持。 | All initial sends matched preflight and diagnostics. The 100k deployment limit binds within 1M. No separate input cap. Reserve 5000 for safety, 4096 with tools and the effective generation amount. Off omits effort. No separate reasoning cap. |
| 3 | [#127 e1](../issue127-task-research/d-harness.md) 保留 4096 全耗于推理、空正文及 length。另计探针 1 次。K1 cold 71 次及独立 Task 1 次，46 次维护 JSON 可解析，3 次摘要仅推理即超 4096。真实重试未触发，重试档与损坏 JSON 仅离线验证，不保证无截断。 | Keep the earlier exhaustion failure. One probe is separate from 71 cold sends and one Task. All 46 maintenance outputs parsed. Three summaries used over 4096 reasoning tokens. Retry tiers and malformed responses have offline coverage only. No truncation guarantee. |
| 4 | [B](b.md) 与 C 的 25/25 Main 在已完成历史后、宿主 turn 和真实批次前仅一份冻结记忆。17 次同轮续调位置不变。 | All 25 Main bodies placed one frozen memory between completed history and the host turn with its inputs. All 17 continuations kept that position. |
| 5 | [B](b.md)、[I3](integration.md)、[R1](r1.md)、[R3](r3.md) 离线核同文输入、附件、工具组、来源、裁剪、崩溃及旧轮拒发。实测只换进程，未测真实在途故障。 | Offline evidence covers matching text, attachments, tool groups, authority, crop mappings, crashes and blocked legacy sends. Live restart was orderly. In-flight failure recovery remains unmeasured live. |
| 6 | 17 次同轮首差在新增 assistant，7 次跨轮首差均为块 3。仅 17 次同轮续调复用基线，余 55 次回退，含重启首问。cold 缓存 47.75%。无变化与仅更新记忆见 [B](b.md) 模拟。 | Seventeen append cases changed at the new assistant block. Seven new turns changed at block 3. Only the 17 continuations used a trusted baseline. The remaining 55 calls fell back, including restart. The 47.75% cold cache share is observational. Identical and memory-only changes are scripted controls. |
| 7 | [C](live.md) 8 个完整周期，7 条实退，裁剪达标 0/7。第三册 H-73448 在 J292 驻留、J352 完成证明、J353 正常压力退出、J376 缺席。重启后两工具分别送入 J724、J735，J757 采用。末次裁剪后无 Main 见证。 | Eight completed cycles, seven exits, zero of seven crops reached target. H-73448 left under normal pressure at J353. Both Log tools delivered it after restart and the answer used it. The final crop had no subsequent Main witness. |
| 8 | 下节 X 在本地通过 K2 联验。历史冻结使用原版。远端复现和合成提交尚未验证。 | Local K2 reader integration passed. Historical freezes retain their original readers. Remote reproduction and the combined commit are pending. |
| 9 | [双语配置](../../../memory-and-prompts.md)、[诊断](../../../api/v1/diagnostics-contract.md)、数据模型和运维已同步。本包 docs:check 通过，交接 K2，#125 尚未复验。 | [Configuration](../../../en/memory-and-prompts.md), [diagnostics](../../../en/api/v1/diagnostics-contract.md), data model and operations are synchronized. Local docs:check passed. K2 goes to #125 for rechecks. |

## X · 读取器复核与发布条件 / Reader review and release conditions

`ExplodeCode6324/secretary-benchmark` · `codex/issue189-reader` → `main` · [#7](https://github.com/ExplodeCode6324/secretary-benchmark/issues/7) · 本地回执 / local receipt `docs/fix/evidence/issue189-reader.md`

- H `bbc39ea750dd9d538f2e62d7e46276bfaf31b6f6` 绑定 C 的 reader。独立 App 脚本联验通过五角色概览深比较、七档预算试算及 19/19 请求关联。旧 pin 首次 15/16（S_POLICY_VERSION），另有空分段误计和 worker 2/4。修复后 K1 默认选测 21/21、隔离 worker 4/4。worker 校验环境和 Main 默认策略，宿主核各角色。100k 样例同时改变预留和生成量。
- H identifies C's reader. A scripted App checked all five overview budgets, seven tier calculations and 19 exact joins. The old pin failed one of 16 with S_POLICY_VERSION. Absent cache options created spurious blocks and missing cache usage left two workers unresolved. Reruns passed 21/21 focused and 4/4 isolated. The worker checks environment and Main policy. The host compares each role. The 100k profile changes reserves and generation together.
- 独立本机 Claude Code 对 X `cf4f864ea3e13d584b7083905e3909f7bf004173` 给出 **PASS_PENDING_CI**，无必改项。只读审查配置、终发、分段、用量、脚本、历史与双语说明，未运行命令、实测或核验 Git。原结论 SHA-256 `6fa24c3d2e41d766cf74e7be81e85345ddd3513a0daaa51e70685dccd340e292`。首轮另核本地 gitlink 和检出均为 K1。留意未知消息仍会阻断关联，旧字段用例仅证拒绝。
- Independent Claude Code returned **PASS_PENDING_CI** for that X commit with no required code changes. Read-only review covered configuration, wire, segments, usage, scripts, history and bilingual docs. No execution or Git verification by the reviewer. The first package separately checked the local gitlink and checkout against K1. Unknown segments still block joins. Retired-field tests show rejection only.
- **现行 X** `29649125a4061390b962d302ec948a32e106f60f` 固定 K2。[增量复审与 N4](implementation-review.md)通过，待 CI。显式指定 K2 选测 21/21，独立 App 1/1，五角色七档匹配、脚本关联 19/19，重试仅试算。默认 21/21。S 并行预检锁冲突，测试前退出 128，串行复测 4/4。分母重叠。
- **Current X** pins K2. Review passed pending CI. Explicit K2 selection passed 21/21, the isolated App 1/1 and scripted joins 19/19. All seven tiers matched, with retry tiers calculated only. Default checks passed 21/21. S exited 128 before testing on index-lock contention, then passed 4/4 serially. Counts overlap.
- **发布未就绪。** 仅 K1 联验时远端查询返回 422。K2 仅本地取得，远端可取性未核。保留 K2 并从获准远端验证全新递归检出。建议先合 [#13](https://github.com/ExplodeCode6324/secretary-benchmark/pull/13)，再解 v3 锁、来源常量和 F 断言三处冲突，连同 gitlink 四处保持 K2。实际合成提交须重新跑默认测试、隔离 worker、完整 verify、独立复核与 CI。
- **Release pending.** K1 lookup returned 422 during integration. K2 was imported locally and its remote availability is unverified. Preserve K2 and verify a fresh recursive checkout from the approved remote. Land #13 first if possible. Resolve the three conflicts in the v3 lock, source constant and F assertion, keeping all three and the gitlink on K2. Rerun default tests, isolated worker, full verify, independent review and CI on the combined revision.

## #125 · 同一候选的余项 / Remaining checks on K2

1. **保留失败。** 取回和采用各 4/4。短问误作检索，J543 在重启前已重现册一两项答案和册三其他行，严格整册 0/4。另有两次工具错误、额外顺序推断及对齐未回绕。保留 [#125 F](../issue125-integration/f.md) 的 12/14、首错和未决槽，禁止重发。 / Keep 4/4 retrieval and adoption separate from 0/4 strict. A misunderstood short request exposed both first-volume answers and other third-volume lines before restart. Preserve both tool errors, invented order, unfinished alignment sweep and #125's original 12/14. Never replay uncertain sends.
2. **先复用，再补证。** 固定 K2 和表列 C 配置，核五角色及共同窗口。按稳定追加、无变化、更新、退出、重启分列缓存和时延。补两个不同来源边界的完整维护、实际退出和严格冷读，复验工具预算、续读、真实重试、产品重定向拒绝及未决恢复。计划重启前先等空闲。保留纠正、权限、Settings、等待、持续负载及研究余项。 / Start with K2 and C's profile. Reconcile roles and the common window. Separate cache and latency for appends, unchanged inputs, updates, exits and restart. Fill two distinct source boundaries through maintenance, actual exit and strict cold use. Wait for idle before planned restarts. Recheck tool sizing, continuation, live retry, product redirect refusal and unknown-outcome recovery, plus pending corrections, authority, Settings, waits, sustained load and research.
3. 行为或配置变化须重冻受影响证据。#125 复验后由 [benchmark #8](https://github.com/ExplodeCode6324/secretary-benchmark/issues/8) 另冻条件并评分。本轮未跑完整基准，未证明通用性能或可部署性。四小时闲置软重置未实现、未施加，留 #167/#168。 / Re-freeze affected evidence after behavior or configuration changes. #8 freezes and scores conditions separately after #125. No full benchmark, general performance or deployment claim. Four-hour idle reset was neither implemented nor applied and stays with #167/#168.
