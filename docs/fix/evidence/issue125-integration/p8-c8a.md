# #125 × benchmark #8 · P8 C8a 启动与操作收尾 / Launch and operation settlement

2026-12-15 HKT · `codex/benchmark8-p8-operations` → `main` · [计划及 R2](../../fix_20261215_issue125_integration.md) · [Plan and R2](../../fix_20261215_issue125_integration.en.md)

**FIXTURE_ONLY** · 基线 / base `7f971a06f3c81ce50669fedeabd1b7f72293abc0` · 实现与用例 / code and tests `707018200051f6300db19429ee55498b1d946b61` · `git diff --binary` SHA-256 `f2701d88b7320595a3f1c1118e35005131be915f4a9f5a4e547e427afffe8d39`。

## 生效时刻与证据 / Delivery boundary and evidence

- [授权](../../../../src/pi_secretary/src/authorization.ts)仍在派发事务中消费批准。[进程控制](../../../../src/pi_secretary/src/process-control.ts)先落 STARTING，核对本次 detached 子进程、组长、启动 token、主机和进程身份，持久化 RUNNING。[执行端](../../../../src/pi_secretary/src/effects.ts)复查指导和取消后才可用 fd 3 的唯一启动写端。调用写入前即封门并记为已尝试。STOP 不携带命令。[包装器](../../../../src/pi_secretary/src/process-runner.py)收到有效完整启动帧后才可能创建命令。保留原 Python 协议，未添加生产故障开关。写回、退出和空输出不能证明效果。
- Authorization still consumes a grant at dispatch. The launcher persists STARTING, checks the current detached child, group leader, token and host/process identity, then persists RUNNING. After checking guidance and cancellation, the only command writer on fd 3 closes its one-shot gate and marks delivery attempted before calling write. STOP carries no command. The unchanged Python wrapper can create the command only after receiving a valid frame. Write returns, exits and empty output cannot establish the effect.
- 同步原生 spawn 拒绝或参数校验失败，以及尚无 spawn 事件、无 PID 且明确收到本次 `spawn python3` 的 ENOENT，各证明未创建组。已有子进程以 exit 观察退出。无 ready 时，必须还能证明唯一写端从未尝试且门已关，才判未生效。仅在本机 macOS/Linux，对本次 detached 启动持有的大于 1 的组长 PID 做一次零信号组探测，ESRCH 才证实组消失。无可靠 PID、仍有成员、EPERM、异常均保留 UNCONFIRMED，无终止信号。完整身份沿用原生探测。历史 STARTING 的恢复投影不生成新证明。
- Native synchronous spawn refusal or argument rejection, or ENOENT from this spawn with neither a spawn event nor PID, proves no group was created. A child exit before readiness needs a permanently closed sole writer with zero attempts to prove non-delivery. Only on macOS/Linux, after that exit, one signal-zero probe of the group led by this detached child PID above 1 can confirm absence via ESRCH. Missing PID, surviving members, EPERM and other probe errors retain UNCONFIRMED. No termination signal is sent. Complete identity uses the existing native probe. A historical STARTING projection cannot produce fresh proof.
- 收尾入口仅接受本次派发及其合法进程修订。最后异步步骤之后同步校验 DISPATCHED、owner epoch、执行与 attempt、任务、完整动作、意图、参数摘要、token 和精确修订。一次 Store 提交落进程、效果、回执和唯一 `operation.result`。失主、存储错误或冲突保留最后耐久事实，没有补签或二次写入。通用 finish、人工裁定、重试、program 业务语义及公共契约不变。
- The settlement guard compares the dispatch snapshot and its own subsequent process revisions synchronously after the last asynchronous step. It checks DISPATCHED, owner epoch, execution, attempt, task, action, intent, parameter digest, token and exact revision. One Store commit contains process state, effect, receipt and one `operation.result`. Lost ownership, persistence failures and conflicts preserve the last durable facts. No replacement result or retry is attempted. Generic finish, manual resolution, retry rules, program semantics and public contracts remain unchanged.

## 私有回执 / Private receipt

失败回执保留命令结果字段。新增的 `error`、`not_started`、`cleanup_errors` 与 `launch_ref` 分别表示首错类别、可证未启动（true，未知 null）、次生清理错误及私有 CAS 引用。启动对象版本为 1，含本次派发身份、派发与进程修订、启动阶段、门、唯一写端、尝试标记、子进程来源、ready、包装器退出码和信号、原生拒启及独立停机依据。包装器的退出码不充当命令码。未观察到的字段为 null。缺 ready 时只在私有对象记子进程号，公开进程仅有 token、状态。对账须核引用、字节、修订和事件。

The failure receipt retains command result fields and records the first error category, proved non-start (true, unknown null), separate cleanup failures and a `launch_ref` to a private CAS object. Version 1 binds dispatch identity and revisions, phase, gate, sole writer, attempt, spawn provenance, readiness, wrapper exit and signal, native refusal and independent stop evidence. Unobserved exit fields are null. Command and wrapper codes remain distinct. Without ready identity the child PID stays private. Reconcile references, bytes, revisions and events.

| proof | 判据 / Required facts | STOPPED 依据 / Stop evidence |
| --- | --- | --- |
| NO_CHILD | SPAWN，未写 / no attempt，SYNC_THROW 或 ENOENT | NO_GROUP |
| PRE_READY_EXIT | BEFORE_READY，CREATED，exit，未写 / no attempt | DETACHED_ESRCH |
| WRAPPER_NOT_STARTED | 同一身份，唯一完整拒启帧，包装器正常退出 / same identity, single complete refusal, clean wrapper exit | IDENTITY_STOPPED |
| null | 缺证、冲突、超时未确认、可能交付 / incomplete or conflicting evidence, unconfirmed timeout or possible delivery | 独立判定 / independent |

前三种收于 FAILED/NOT_APPLIED，停机缺证仍为 UNCONFIRMED。缺证分支收于 RESULT_UNKNOWN/UNKNOWN。既有已核实原生命令结果保持原判。 / The first three proofs settle as FAILED/NOT_APPLIED, independently retaining UNCONFIRMED when needed. Missing proof settles as RESULT_UNKNOWN/UNKNOWN. Verified native command results retain prior semantics.

## 验证与修订 / Verification and corrections

macOS 15.8.2 arm64 · Node v22.22.0 · npm 10.9.4 · Python 3.14.2 · PostgreSQL 18.6 · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · `npm ci --ignore-scripts` · `npm run check` · `node --import tsx --test --test-concurrency=1`。无凭据、独立 Unix socket、禁 TCP 监听、临时工作区。仅标明 PG 的正常命令用例使用独立测试库。 / Credential-free isolated Unix socket, TCP disabled, temporary workspaces. Only the PG-labelled native command case uses a dedicated database.

[新增用例](../../../../test_case/offline/issue125/shell-launch.test.ts)从[真实批准边界](../../../../test_case/offline/issue125/shell-approval.ts)调用执行端。故障仅注入测试子进程或管道。健康路径一写一标记，拒启无标记。回执丢失和可能已写即使有标记仍保留未知。核原始事务、对象摘要、进程修订、唯一派发和结果事件。覆盖迟到与重复帧、身份漂移、取消、同修订争用、人工裁定、不可提交及[提交两侧的进程强停](../../../../test_case/offline/issue125/shell-crash.ts)。提交前重启为 UNKNOWN，提交后保留结果，两次重开均无重派。

The tests reach real approval before injecting faults in test-only children or pipes. Normal execution writes one frame and one marker. Refusals produce no marker. Lost results and interrupted delivery remain unknown even with a marker. Assertions reconcile journal bytes, CAS digests, process revisions, dispatch and result events. Cases cover late and duplicate frames, mismatched identity, cancellation, revision races, manual resolution, failed checkpoints and SIGKILL before or after result commit. Two reopens preserve uncertainty before commit and the durable result after commit, with no redispatch.

各组重叠，不累加。摘要取私有运行日志。 / Groups overlap. SHA-256 values identify the private logs.

| 组 / Run | 通过 / Passed | SHA-256 |
| --- | --- | --- |
| #17 shell-process, #18 process-protocol, #103 guidance, runtime shell | 48/48 | `561fda325b2330724f9bbfdc0b96b04ee1fabfe2ffc7d7c3f900b040dde1baf9` |
| 故障初测 / Initial faults | 15/24 | `7cef29156d700f48c22852d909ccaa3fc53a879d2d8b70fb91f208c5fe4f08ab` |
| 修订夹具 / Fixture correction | 24/24 | `368460e470b881b836f60cabf09e1374be8c44d0ef2aa6303d21d097a0dff0ef` |
| 扩展竞态 / Added races | 33/34 | `f2f07d96184c5b2175099b4df05c4441f184e6c0794421d6c5d7f20a8230fe44` |
| 增加提交失败及身份变异 / Checkpoints and identity mutations | 38/38 | `ac1afc61876b3d88319e0cd7565f4d7ceb74996f27419a92fca22839d9396d7c` |

首错为清理故障误打到 Node 的内部退出处理，另有七项在子进程回收前立即验停遇到 EPERM，一项在标记前已经断管。改为只注入本次清理回调、测试收尾有界等待组消失、写后故障先等标记。生产停机结论不升级。后续人工裁定夹具误拦自己的裁定，改为只拦 DISPATCHED 的 RUNNING 修订。同时保留 RUNNING 提交异常的原始错误，避免尝试第二次提交。最后增加 STOP 和重复 start 的直接门测试。

The first cleanup fault hit Node's own exit handler. Seven teardown checks saw EPERM before child reaping and one pipe closed before the marker. The fixture now targets only the cleanup callback, waits a bounded time for group absence during teardown and observes the marker before inducing a post-write error. Production shutdown evidence stays unchanged. A later manual-resolution hook intercepted itself. It now matches only the RUNNING revision while DISPATCHED. Checkpoint errors also propagate their original failure without a second commit attempt. Final tests add direct repeated starts and STOP.

## C8a 交付 / Handoff

- 最终串行回归 **134/134**，新增 40，既有 94，零跳过。14 份文件按下列顺序展开，前缀 `test_case/offline/`，后缀 `.test.ts`，通配按文件名排序。清单每行相对路径，末行含 LF。 / Final serial run **134/134**, including 40 new cases, 94 regressions and zero skips. Expand the 14 files in order below under `test_case/offline/`, appending `.test.ts` and sorting wildcard matches by filename. The manifest has one relative path per line with a final LF.
  - `issue125/shell-launch`, `issue17/{authorization,shell-process}`, `issue18/*`, `issue34/recovery`, `issue103/guidance`, `runtime/{shell,process-lifecycle}`
  - SHA-256 清单 / manifest `d204d1625e9a2e80199132ebeb541bee5faa88354e7fdeeb2f87188bfc71f643` · 日志 / log `3e9ad244ae9cab2b4344cdf84bb1e5061502c573d9ee12823f2b2f57776cf421`
- `npm run check` 通过。首次 `npm run docs:check` 输出通过，随后外层 zsh 为只读变量赋值失败，直接复验通过，838 份 Markdown、6955 项链接无错误，翻译同步。 / Type checking passed. Documentation checks reported success before their first shell wrapper assigned a read-only variable. The direct rerun passed on 838 Markdown files, 6,955 links and the translation check.
- 停机前测试库和其他客户端均为零。独立 PG18 正常停止，`pg_ctl status` 返回 3，原进程和 socket 已消失，本树相关工作进程为零。私有停机回执 SHA-256 `38f737827f32ecc226b9ab428b666a4b467fe137783cd4b60dabf7feaa215071`。 / No test databases or other clients remained. The isolated PG18 server stopped cleanly. Status was 3 with the original process, socket and tracked checkout workers absent.
- **NOT_TESTED** · Linux 实机、真实模型、W07 历史域、跨仓隔离、正式执行和评分。C8b 负责父执行和工具读回，含外层异常不得对未安全提交的 shell 补签。C8c 负责整体验证。独立实施复核、CI、合并及部署均未在本包执行。 / No native Linux, live models, historical W07 domain, cross-repository isolation, formal workload or grading. C8b owns parent and cached tool behavior, including preventing an outer catch from signing a replacement shell result. C8c owns integrated validation. Independent implementation review, CI, merge and deployment are separate.
