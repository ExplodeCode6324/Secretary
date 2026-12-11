# macOS CI 接续 / macOS CI continuation

## 范围与计划 / Scope and plan · 2026-12-12

接续 Issue #147 / PR #180，分支 `codex/issue147-maintenance-cycle`，目标 `main`，起点 `dd1a056f050d0b99947c2d5419bf7dfdbac65f4e`。Master 已授权按工作流接续修复。Codex 调度并执行，本机 Claude Code 独立复核。旧交接引用的 `workflows/agent-registry.md` 当前不存在，采用现行 development/review 流程。远端 main 经 GitHub API 核实仍为 `6b26b4c9a97e101fd5085357649ac771eba8a128`；首次 git fetch 遇 TLS 错误，保留该事实。

Continue Issue #147 / PR #180 on `codex/issue147-maintenance-cycle`, targeting `main`, from `dd1a056f050d0b99947c2d5419bf7dfdbac65f4e`. Master authorized continuation under the workflow. Codex coordinates and implements; local Claude Code independently reviews. The handoff's agent-registry file no longer exists; current development/review instructions govern. GitHub API confirms main at `6b26b4c9a97e101fd5085357649ac771eba8a128`; initial git fetch failed with TLS error.

### A · 可观察诊断 / Observable diagnosis

修改 `test_case/online/benchmark/self-check.ts` 与 `test_case/offline/benchmark/guards.test.ts`。增加可选单调时钟阶段 trace，从 lease 获取前计时，覆盖创建/启动、重启、checkpoint/restore、索引/xmin、Shared 接续、工具边界、清理和报告。公开 trace 仅含固定阶段名、耗时、预算、状态及最后完成阶段；完整报告仅存私有测试目录。传入测试 abort signal，记录截止时阶段与部分报告；操作完成后检查 signal，不再启动业务操作，串行进入既有 ownership 清理，禁止用 Promise.race 造成清理与写入竞态。将第二域 create、清理登记和 start 分开，保留 start 失败时已创建 PG 的清理责任。首候选保留 120 秒和全部六项合同断言。

Edit `test_case/online/benchmark/self-check.ts` and `test_case/offline/benchmark/guards.test.ts`. Add optional monotonic phase tracing starting before lease acquisition, covering create/start, restart, checkpoint/restore, index/xmin, Shared continuation, boundaries, cleanup and reporting. Public events contain fixed phase names, elapsed/budget times, status and last completed phase only; full reports remain in private fixture roots. Pass the test abort signal, capture the active phase and partial report at cancellation, and check cancellation after each operation before further business mutations. Settle in-flight operations and use serial ownership-checked cleanup; never race cleanup against restore writes. Register the second created domain before starting it, retaining cleanup responsibility when start fails. Keep the initial 120-second deadline and all six contract assertions.

### B · 据证修复 / Evidence-driven stabilization

A 后冻结源码并运行定向 Mac guard，按需要由 reviewer 推送诊断候选获取 hosted trace。若操作停滞，仅修正定位到的阶段边界；若所有阶段正常但总时间不足，先取得包含 cleanup 的完整 hosted Mac 耗时，再据实际时间留合理余量。允许单独诊断执行采用更大外层观察窗口以取得完整耗时，但不能当作原 120 秒 guard 通过。保留各操作边界、全部断言和 macOS 覆盖。

After A, freeze source and run the focused Mac guard; have the reviewer publish the diagnostic candidate if hosted tracing is needed. Bound only an identified stalled operation. If normal operations exhaust the aggregate budget, obtain an uncensored hosted Mac completion including cleanup before selecting a justified margin. A separate diagnostic execution may use a larger observation window, explicitly not counted as a pass of the original 120-second guard. Keep local operation bounds, all assertions and macOS coverage.

### C · 验证与复核 / Verification and review

A→B→C 顺序执行，同一冻结源码的测试期间不编辑。运行相关 benchmark correctness（scripted provider，零付费调用）、取消/清理回归、`npm run check`、`npm run docs:check` 和 diff 检查。记录首错、准确 SHA、阶段耗时及设施停止。独立 reviewer 复核每个代码候选及其追加差异，跟进最终双平台 CI。完成后核对 issue 验收及文档索引，按工作流交 Master 终审。合并、部署与关闭分别办理。

Execute A→B→C sequentially; do not edit during frozen-source tests. Run affected scripted benchmark correctness (zero paid calls), cancellation/cleanup regressions, TypeScript, docs and diff checks. Retain first failures, exact SHAs, phase durations and facility-stop evidence. Independent reviewer checks each candidate and subsequent delta, then follows final Linux/macOS CI. Verify issue acceptance and document indexes before Master's final review under the workflow; merge, deployment and closure remain distinct.

不改产品维护语义，不新增真实模型请求、不借用 agile 设施。既有归档和原始失败证据保持；恢复通过 Git 候选回退，测试设施沿已有 ownership 停止/封存机制处理。交接文件仅在全部要求完成并落正式记录后删除。

No maintenance-product semantics change, new provider requests or agile facilities. Preserve existing archives and original failures. Recover code through Git candidates and handle fixture resources through existing ownership stop/seal mechanisms. Delete the temporary handoff only after its required work is completed and recorded.

## 计划复核 R4 与修订 / Plan review R4 and amendments

Claude Code 对初稿给出 `CHANGES_REQUIRED`；六项意见全部采纳如下，等待回审。初稿没有实施。原始回执私有保存。

Claude Code returned `CHANGES_REQUIRED` for the initial plan. All six findings are accepted below; re-review is pending. No implementation preceded plan approval; the original receipt is retained privately.

1. 每一步开始/结束同步输出固定格式 stderr 行；进程被取消时，之前行仍保留于 hosted job log。仅输出固定名称、单调耗时、预算、状态、最后完成阶段与 `after_timeout`，不依赖晚写的本地报告。Every step synchronously emits fixed-format stderr start/end lines, so hosted job logs retain the last active/completed steps even on cancellation. Only fixed names, monotonic elapsed/budget times, status, last-completed phase and `after_timeout` are public; late local reports are supplementary.
2. 通过可选、调用域限定的 trace 上下文，分别观测 `source.ts` fingerprint、`domain.ts` restore preflight / worker fork / readiness、`postgres.ts` initdb / pg_ctl start-stop / verify / pg_dump / pg_restore、`io.ts` 每个 until 与 lease 获取/释放，以及 self-check seal/clean/报告。不改这些阶段的执行语义或默认截止。Use optional invocation-scoped tracing to distinguish fingerprint, restore preflight, worker fork/readiness, individual PG operations and verification, every until, lease acquisition/release, seal/clean and reporting. Instrumentation may therefore also touch source/domain/postgres/io plus a small trace helper. Existing operation semantics and deadlines remain unchanged.
3. 若需完整耗时，另加手工 `workflow_dispatch` 诊断工作流（不属于 required verify），明确标记 DIAGNOSTIC，指定当前分支 SHA，并记录 runner image/version。用独立入口显式 300 秒观察上限执行同一 selfCheck，核验同六项断言；必需 guard 仍 literal `120000`，诊断上限不可从 required 路径选择。工作流与入口均纳入复核。If uncensored timing is needed, add a separate manually dispatched DIAGNOSTIC workflow, outside required verify, pinned to the candidate branch SHA and recording runner image/version. Its separate entry explicitly observes the same selfCheck up to 300 seconds and checks the same six assertions. The required guard retains literal `120000` and cannot select the diagnostic limit. Review workflow and entry changes together.
4. 任何 aggregate 增时前，必须有至少两次完整 hosted macOS 诊断（含全部阶段、清理与报告），记录 runner image/version。预先确定规则：新总预算 = `ceil(1.25 * max(完整总耗时) / 10000) * 10000` 毫秒；包含清理，不另隐含叠加余量。先解决阶段停滞，再采用该规则；证据不足保持120秒。精确改动提交重新独立复核。Any aggregate increase requires at least two complete hosted macOS diagnostics, all phases through cleanup/report and runner image/version. Predetermined rule: `ceil(1.25 * max(complete total elapsed) / 10000) * 10000` milliseconds, including cleanup without hidden extra margins. Resolve phase stalls first; insufficient evidence leaves 120 seconds unchanged. Independently review the exact resulting commit.
5. 验收须最终准确 SHA 的 Linux、macOS、verify 全绿，六项合同全部 PASS；测试文件结束时核验所属 worker/PG 均停止并记录。根因未确认须如实保留，CI 豁免只能交 Master 决定。Acceptance requires green Linux/macOS/verify on the exact final SHA and all six cases passing, with recorded owned worker/PG shutdown at test-file completion. Unconfirmed causes remain explicit; only Master can decide CI exceptions.
6. node:test 超时后可能调度下一用例；晚清理仍留在原唯一目录和 lease 下，trace 标记 `after_timeout=true`，最终记录清理是否完成，不能计为通过。不释放 lease 后继续写入；不全局取消其他测试。After node:test cancellation, later tests may begin: late cleanup remains in its unique original facility under its held lease, emits `after_timeout=true`, and records completion without claiming a pass. No writes continue after lease release and no unrelated test is cancelled.

### R5 · 诊断触发方式修正 / Diagnostic trigger correction

R5 接受 1/2/4/5/6，指出仅在 PR 分支新增的 workflow_dispatch 不能从默认分支派发。采纳并替代上文第3项：临时独立工作流使用仅匹配 `codex/issue147-maintenance-cycle` 的 push 触发；`verify.yml` 不变，DIAGNOSTIC 不是 required check，job 上限15分钟（覆盖依赖安装与300秒观察）。使用两项独立 macos-15 matrix 样本取得同 SHA 的完整测量。最终候选前删除临时工作流及其独立入口，不留永久诊断 CI。stderr 用 `fs.writeSync(2, line)`；同时写无私有字段的 trace artifact 并 always 上传，避免 reporter 缓冲丢失。无 trace 上下文时 helper 直接执行原函数，不改变参数、超时。预算规则取 `max(120000, 公式结果)`，不缩短原预算。

R5 accepted items 1/2/4/5/6 and identified that a workflow_dispatch file added only on the PR branch is not dispatchable from the default branch. Replace item 3 with a temporary separate workflow triggered by push only to `codex/issue147-maintenance-cycle`; keep `verify.yml` unchanged. DIAGNOSTIC is not required, with a 15-minute job cap covering setup plus the explicit 300-second observation. Two independent macos-15 matrix samples collect complete timings at the same SHA. Remove both temporary workflow and separate entry before the final candidate. Use `fs.writeSync(2, line)` and also retain sanitized trace artifacts with always-upload to avoid reporter buffering losses. Without trace context helpers directly execute original operations with unchanged arguments/timeouts. The aggregate formula is floored at 120000 ms.

### R6 · PASS

本机 Claude Code 对上述修订计划给出 PASS，允许开始 A；原始回执私有保存。落实 matrix `fail-fast: false`、既有 pinned actions、只读 contents 权限、checkout 禁止持久凭据，以及仅上传固定公开 trace 字段。被截断的诊断不能计为完整样本。

Local Claude Code approved the revised plan (PASS) and cleared part A. Preserve matrix `fail-fast: false`, existing pinned actions, read-only contents permission, nonpersistent checkout credentials, and sanitized trace-only artifacts. Truncated diagnostic runs do not count as complete samples.

## A · 实施与本机验证 / Implementation and local verification

- `trace.ts` 使用调用域限定上下文与单调时钟；无上下文直接执行。固定字段记录进入/退出/错误/abort，sink 错误不改变已分配资源的返回或原始异常。低层仅包裹既有操作，不变更操作参数/截止。guard 显式传入 t.signal，并同步 stderr 输出。第二域在 start 前登记，取消只在高层业务步骤边界检查，当前操作返回后登记资源，再进入原 lease 下的串行清理；取消后的报告记 INCOMPLETE，不能算通过。保留全部六项合同。
- `trace.ts` uses invocation-scoped monotonic observation and directly executes without context. Fixed fields capture enter/leave/error/abort; sink failures cannot hide allocated returns or replace original errors. Low-level wrappers preserve arguments and deadlines. The guard passes t.signal and writes stderr synchronously. Domain B is registered before start; cancellation is checked only at business-step boundaries, allowing an in-flight allocation to return and be registered before serial cleanup under the original lease. Cancelled reports are INCOMPLETE, never passes. All six contracts remain.
- 当前原始 HEAD `dd1a056` 本机基线：guard PASS，75.588 秒；不是旧 `49db2e7` 的结果。trace 初候选本机 guard PASS，76.663 秒（源码为计划提交 `ca240a6` 上的候选差异，测试期间冻结）。四次 worker start 分别13.989/14.372/14.426/14.893秒；restore 3.170秒、checkpoint 1.807秒。只有本机观测，不能推定 hosted 根因。
- Current original HEAD `dd1a056` local baseline: PASS, 75.588 s, distinct from historical `49db2e7`. The first traced local guard passed in 76.663 s (candidate diff over plan commit `ca240a6`, frozen during execution). Four starts took 13.989/14.372/14.426/14.893 s; restore 3.170 s and checkpoint 1.807 s. This local observation does not establish the hosted cause.
- 新增 trace 与故障清理回归5/5 PASS：第二域启动失败、创建后立即取消均验证两个已分配域停止；另覆盖并发上下文隔离、abort后清理观测和sink异常不改变生命周期。总39.552秒，零付费调用。TypeScript 与 docs:check PASS。相关其他基建回归运行中。
- New trace/fault-cleanup regressions passed 5/5 in 39.552 s: second-domain start failure and cancellation immediately after creation both verify shutdown of both allocated domains; additional cases cover concurrent trace isolation, post-abort observation and sink failure preserving lifecycle results. Zero paid calls. TypeScript and docs checks passed; other affected infrastructure regressions are in progress.

相关基建回归最终98/98 PASS（531.957秒；名称过滤实际仍执行完整文件集，包含组合guard与新增用例）。随后补齐取消快照的当前/最后阶段与 teardown.verify 计时。此增量首轮漏导入 traceSnapshot，TypeScript 报 TS2304，取消快照回归3通过/1失败（未写快照），原始日志保留；修正显式 import 后仅重跑受影响四项和类型检查。该失败不涉及资源泄漏：失败断言前已验证两个域停止。

Affected infrastructure regressions ultimately passed 98/98 in 531.957 s (the name filter still ran the complete file set, including the combined guard and new cases). A subsequent small observability addition included active/last phase in cancellation snapshots and teardown.verify timing. Its first attempt omitted the traceSnapshot import: TypeScript reported TS2304 and the snapshot regression returned 3 pass/1 fail (missing snapshot). Preserve those original logs. After adding the explicit import, retest only the affected four cases and TypeScript. This failure did not leak resources: both domains had already been verified stopped before the failing assertion.

增量复测4/4 PASS（20.560秒），TypeScript、docs:check、diff检查 PASS。以上本机结果对应本节描述的候选文件字节；提交前不再更改代码。独立准确SHA实施复核与hosted证据尚待完成。

Incremental retest passed 4/4 in 20.560 s; TypeScript, docs and diff checks passed. These local results cover the candidate file bytes described here; no further code edits precede the candidate commit. Independent exact-SHA implementation review and hosted evidence remain pending.

## R7 · 诊断候选复核 / Diagnostic candidate review

本机 Claude Code 独立复核准确提交 `f07221a4e9216857144cd855bb27829f558a5ff5`，结论 `PASS_PENDING_CI`，确认六项合同、120秒guard、低层原参数/截止、调用域隔离、第二域清理登记、取消后串行清理与私有数据边界；无阻塞发现。reviewer核对干净HEAD并推送同SHA到PR180，未改main或全局Git配置。[必需 Verify](https://github.com/ExplodeCode6324/Secretary/actions/runs/48841485689) 与 [临时诊断](https://github.com/ExplodeCode6324/Secretary/actions/runs/48841478032) 随之运行。本机准确SHA再次PASS（总76.5秒），cleanup_completed=true，零真实模型调用。

Local Claude Code independently reviewed exact `f07221a4e9216857144cd855bb27829f558a5ff5` and returned `PASS_PENDING_CI`, with no blocking findings on six contracts, the 120-second guard, unchanged low-level arguments/deadlines, invocation isolation, second-domain registration, serial post-abort cleanup or privacy. The reviewer verified clean HEAD and pushed the same SHA to PR180 without changing main or global Git configuration. Required Verify and temporary diagnostics then ran. The exact SHA also passed locally again (about76.5 s), with cleanup_completed=true and zero provider calls.

## B · 完整 hosted 测量与修复依据 / Complete hosted timing and stabilization

[诊断run48841478032](https://github.com/ExplodeCode6324/Secretary/actions/runs/48841478032) 同一SHA的两份独立macos-15样本均SUCCESS，六项合同全部PASS、cleanup完成、无abort/error。环境均为 ImageOS=macos15、ImageVersion=20261207.0585.1、macOS15.8.3 / build24H241。阶段行在job log中按实际时间出现，另保留两份只含固定公开字段的artifact、完整私有下载与SHA256。以下总时间从lease前计时至报告完成及lease释放，未被120秒截断。

Both independent macos-15 samples in diagnostic run48841478032 succeeded at the same SHA, with all six cases passing, cleanup complete and no abort/error events. Both used ImageOS=macos15, ImageVersion=20261207.0585.1, macOS15.8.3 / build24H241. Phase lines appear in the job logs at their actual execution times; sanitized trace artifacts, full private downloads and SHA256 receipts are retained. Total timing starts before lease acquisition and includes reporting and lease release, without 120-second truncation.

| 阶段 / Phase (ms) | [Sample1](https://github.com/ExplodeCode6324/Secretary/actions/runs/48841478032/job/150182330760) | [Sample2](https://github.com/ExplodeCode6324/Secretary/actions/runs/48841478032/job/150182331127) |
| --- | ---: | ---: |
| Total | 124381 | 124806 |
| A start | 25786 | 26094 |
| B start | 27308 | 25334 |
| A restart | 23728 | 24571 |
| Restored start | 23784 | 26233 |
| Physical restore | 4130 | 4789 |
| Checkpoint | 2034 | 2321 |
| Report | 1511 | 1714 |
| Final owned-state verification (3 domains) | 241 | 231 |
| Lease release | 10 | 39 |

证据确认当前hosted Mac正常完整流程超过120秒，主要为四次worker启动累计约101秒；没有观察到单阶段停滞，各既有操作截止保持。该结论不反向补造历史三次取消时未采集的阶段信息。按预先规则 `max(120000, ceil(1.25 × 124806 / 10000) × 10000) = 160000`，仅把macOS此组合guard总截止设为160秒，Linux保留120秒；30秒worker-ready/PG子进程、20秒poll、8秒stop等操作边界不变。继续检查全部六项，并显式断言cleanup_completed=true。临时诊断工作流与独立入口已删除，最终相对main不包含它们。

Evidence establishes that the normal complete workflow on the current hosted Mac exceeds120 seconds, dominated by about101 seconds across four worker starts. No individual-stage stall was observed; all existing operation limits remain. This does not retroactively invent missing phase data for the three historical cancellations. The predetermined rule yields160000 ms. Only this combined guard's macOS aggregate deadline becomes160 seconds; Linux retains120 seconds, and30-second worker/PG operations,20-second polling and8-second stopping boundaries remain unchanged. Keep all six assertions and explicitly require cleanup_completed=true. Remove the temporary workflow and separate entry so neither is present in the final diff against main.

最终候选的准确SHA独立复核及双平台CI仍待完成。No final acceptance is claimed until independent exact-SHA review and both required platform checks pass.

## R8 · 最终候选复核 / Final candidate review

本机 Claude Code 独立复核准确代码提交 `cf8bbc8b46009cb4b2466b4e2ebb34c45c2ac226`（相对已审诊断候选 `f07221a`），结论 `PASS_PENDING_CI`。范围：代码差异仅为 `guards.test.ts` 组合guard的总截止（darwin 160000，其余平台120000）、相应trace预算，以及新增 `cleanup_completed=true` 断言；六项合同保留，低层操作截止未变。临时诊断工作流与独立入口已删除，相对 `origin/main` 的差异不含二者。独立重算两份私有trace：两样本 job 均SUCCESS、同一SHA与runner镜像，均以 `self-check` leave 结束（124381/124806 ms，含报告与lease释放），无 error/abort/after_timeout、无未闭合阶段、无阶段超出自身预算；四次worker启动合计约101/102秒。公式 `max(120000, ceil(1.25 × 124806 / 10000) × 10000) = 160000` 复核一致。剩余风险：hosted worker-ready 等待占其30秒上限最多86%，保持不变，后续若出现 `WORKER_START_FAILED` 须按首错处理，不得放宽。历史四次hosted超时（PR三次、main一次）的阶段仍未观测。本轮之后仅追加本复核与状态文档；最终CI与Master准确SHA确认尚待完成，未合并、未部署、未关闭issue。

Local Claude Code independently reviewed exact code commit `cf8bbc8b46009cb4b2466b4e2ebb34c45c2ac226` (delta from reviewed diagnostic `f07221a`) and returns `PASS_PENDING_CI`. Scope: the only code change is the combined guard's aggregate deadline in `guards.test.ts` (darwin 160000, other platforms 120000), the matching trace budget, and a new `cleanup_completed=true` assertion; all six contracts remain and low-level operation deadlines are unchanged. The temporary diagnostic workflow and separate entry are deleted and absent from the diff against `origin/main`. Recomputed from both private traces: both jobs succeeded at the same SHA and runner image, each ends with `self-check` leave (124381/124806 ms including report and lease release), with no error/abort/after_timeout events, no unclosed phases and no phase exceeding its own budget; four worker starts total about 101/102 s. The formula `max(120000, ceil(1.25 × 124806 / 10000) × 10000) = 160000` checks out. Residual risk: hosted worker-ready waits used up to 86% of their unchanged 30-second limit; a future `WORKER_START_FAILED` must be handled as a first failure, not by loosening. The phases of the four historical hosted timeouts (three on the PR, one on main) remain unobserved. Only this review and status documentation follow; final CI and Master's exact-SHA confirmation are pending. No merge, deployment or issue closure.
