# #145 · T3UE 首分片定向重试 / Targeted first-segment retry

2026-12-13 HKT · [原始失败 / Original failures](closeout-retry-cause.md) · [计划 §5–6 / Plan §§5–6](../../fix_20261212_issue145_consciousness_alignment.md)

**结果。** 修后候选在首个新请求中补全了目标事项的约束，首分片通过。允许最多两次新请求，实际一次，成功即停。基线只回放。候选的前两次失败是受控注入，不能据此推断它自然遇到这种错误的频率。

**Result.** The candidate filled the target item's constraint list on the first new request and passed segment one. One of at most two fresh attempts was used. The baseline ran offline only. Two injected failures supplied the candidate's retry history. Their natural incidence on this version is unknown.

## 版本与对照 / Versions and controls

| 版本 / Revision | 角色与差异 / Role and differences |
| --- | --- |
| `5413fdf3d8eeece6455829e7b60c5a8a15b872d8` | P17 封存实测，离线复放三次，wire 逐字一致。 / Sealed P17 live evidence. All three wire bodies reproduced byte for byte offline. |
| `03089453e94c741bc1c82cec4f2b834c027e7167` | 修前 #145 新计划已带事项范围和一行宿主状态优先说明，三次用户正文均与基线相同。 / Before this fix, new #145 plans already stored item scopes and appended one system line prioritizing host state. All three user messages matched the baseline. |
| `d38fdb3dc38c77853290cf785ce4a6ebd6c2dae1` | 修后计划相较修前仅创建时间和反馈摘要不同。两次前缀请求体一致，第三次仅 `previous_error` 由 42 字符通用错误改为 250 字符定向提示。 / Only creation time and the feedback digest changed from the pre-fix plan. Both prefix bodies matched. On attempt three only `previous_error` changed, from a generic 42-character error to 250 characters of targeted guidance. |

对封存副本核验 1,136 个清单条目、513 帧链和 37 对调用。每轮从独立 Store 的第 459、494 或 506 帧恢复。基线沿用冻结计划，另两版用 `createSummaryPlan({ordinary:true, …})` 重建，逐轮传递 `runSummary` 的实际检查点。五个分片、九个来源事件、目标前像、承诺、授权与限额一致。单独的调用代号防止复用历史逻辑键。未改产品时钟、提示正文、响应或校验。

The sealed copy passed 1,136 manifest checks, a 513-frame chain check and validation of 37 request/response pairs. Separate Stores started at frames 459, 494 or 506. The baseline retained its frozen plan. Both #145 exports rebuilt ordinary plans through the product API and carried forward actual summary checkpoints. All five segments, nine source events, prior items, commitments, authority and limits matched. A dedicated generation isolated call keys. Product timers, prompt construction, recorded replies and validators were preserved.

## 轮次 / Attempts

| 轮次 / Attempt | 来源 / Origin | 输入 / Input | 输出（推理） / Output (reasoning) | 输出上限 / Cap | 结果 / Outcome |
| --- | --- | ---: | ---: | ---: | --- |
| 1 · 463 | P17 回放 / replay | 11,027 | 4,096 (4,096) | 4,096 | `length` · 空正文，截断 / empty text, truncated |
| 2 · 498 | P17 回放 / replay | 11,034 | 4,782 (4,306) | 8,192 | `stop` · 顶层新增未写回目标 / addition absent from target |
| 3 · 510 | P17 对照回放 / control replay | 11,037 | 5,488 (5,084) | 8,192 | `stop` · 再次同一结构错误 / repeated structural mismatch |
| 3 · 修后 / fixed | **新实测 / fresh** | **11,092** | **2,932 (2,479)** | **8,192** | HTTP 200 · `stop` · 首片通过 / first segment accepted |

回放行列出历史用量。三版均拒绝原 463、498、510 回包。另行 SSE 夹具只在目标列表补齐原值即通过。新实测只给 463、498 的历史前缀，未传入 510 回包或夹具答案。身份探针和工作请求均返回 `deepseek-flash`，探针另计 7 输入、2 输出。每次外发前落盘独占预留，核验原始 SSE、结束标记、用量及宿主保存状态。无重发或未决传输。第二次新尝试及其 5 秒间隔均未触发。

Replay rows show historical usage. All three builds rejected the original 463, 498 and 510 replies. A separate positive SSE fixture passed after mirroring only the missing value. The live trial started after 463 and 498, without the 510 reply or fixture answer. Both identity probe and workload returned `deepseek-flash`. The probe separately consumed seven input and two output tokens. Exclusive reservations preceded dispatch. Raw SSE, completion, usage and saved host responses were verified. No resend or uncertain transport occurred. A second new attempt and its five-second delay were unused.

**改写与绕过。** 模型保留唯一新增的目标、值及引文，逐字写入同一事项的 `constraints`，未撤销新增或改投其他事项。响应仍未给出 `source_ref`。现有校验认证当前 `MASTER_ORIGINAL`，来源重验通过，纯合并探针含该原值，目标无未决项。输入估算 16,565 / 54,067，事项 1,287 / 1,638 UTF-8 字节。

**Correction and bypass check.** The model retained the sole addition's target, value and exact quote. It copied the value verbatim into the same item's `constraints` without dropping or redirecting the addition. It still omitted `source_ref`. Existing checks authenticated the current `MASTER_ORIGINAL`. Source revalidation passed and a pure merge probe retained the value without deferring the target. Estimated input was 16,565 of 54,067 tokens. Items used 1,287 of 1,638 UTF-8 bytes.

**边界。** 单次受控前缀诊断。不能证明反馈的独立因果效应、次数或间隔最优，也不计作双侧新实测。未跑后四片、发布、退出、重启或后续 Main。 / **Limits.** This single controlled trial cannot isolate causality or determine optimal retry counts or delays. Only the candidate received fresh traffic. The other four segments, publication, context exit, restart and later Main behavior were untested.

## 核验与归档 / Verification and recovery

冻结 / Freeze SHA-256 · `aec8e78674fee9985ecb9cf9036a780d2718f9107f56f24930ce1a665d494bf3` · Pi `16787ad5`.

私有命令 / Private commands · `bash invoke.sh early`, `bash invoke.sh fixture`, `bash invoke.sh live d38fdb3dc38c77853290cf785ce4a6ebd6c2dae1`, `bash invoke.sh verify`. 租约已消费，仅离线核验。 / Leases consumed. Offline verification only.

首轮离线工具误将宿主附加的原始输入用量字段计入 SDK 回包比对，已留存失败并单独核对该字段。13 个完成的独立 Store 共核验 6,407 帧及快照、请求和响应引用，含重复的历史前缀。无 PG 或常驻 worker。

The first offline harness check included a host-only raw input count in SDK equality. The failure was preserved and that count checked separately. Across 13 completed Stores, 6,407 frames including repeated prefixes were checked with snapshot, request and response references. No PG or persistent worker was used.

`python3 archive.py pack` · `python3 archive.py publish` · 本地与私有 NAS 对同一 40,226,365 字节归档的 16,681 个文件逐一核验，从 NAS 隔离恢复后重新通过离线校验。保留私有清单、租约、恢复索引及首错。不含测试凭据。

The local and private NAS copies matched across all 16,681 files in the 40,226,365-byte archive. An isolated restoration from NAS passed offline verification again. Private manifests, consumed leases, recovery instructions and the first harness failure are retained. Test credentials were excluded.

`npm run docs:check` · 共享树首次遇并行更新中的译文，隔离导出首次缺 Pi 子模块首页。译文同步及补入锁定版首页后，两处复验均通过。 / The first shared check saw a translation in progress. The isolated export initially lacked the Pi submodule README. Both passed after translation synchronization and inclusion of the pinned README.
