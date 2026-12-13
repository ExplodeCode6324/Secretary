# #145 托管 CI 超时修复 / Hosted CI timeout repair

2026-12-13 HKT · `ExplodeCode6324/Secretary` · `codex/issue145-consciousness-alignment` → `main` · [PR #185](https://github.com/ExplodeCode6324/Secretary/pull/185)

独立 R8 对准确提交 `d537c08977a0e8cd9d068e602df03c01b5a2df68` 给出 **PASS_PENDING_CI**。私有回执的 SHA-256 为 `dae0ee8a360f340d09b7c3d4bb19e49900d2a2cbbb6b724b251d4d11af99536b`。R8 的覆盖范围见实施复核记录。修订后的检查与合并状态以 PR #185 为准。 [实施复核 / Implementation review](implementation-review.md#合并前候选--pre-merge-candidate)

Independent review R8 issued **PASS_PENDING_CI** for exact commit `d537c08977a0e8cd9d068e602df03c01b5a2df68`. The digest above identifies the private review receipt. The implementation review records R8's scope. PR #185 shows the checks and merge status for the revised commit.

## 首次托管 CI / First hosted CI run

| 检查 / Check | 耗时 / Elapsed | 结果 / Result |
| --- | --- | --- |
| [Core (Linux)](https://github.com/ExplodeCode6324/Secretary/actions/runs/49023692706/job/150791074054) | 40m 17s | GitHub 首条注释为 `The job has exceeded the maximum execution time of 40m0s`，随后取消正在运行的 `npm run verify`。TAP 输出 1,765 条 `ok` 和零条 `not ok`，无末尾汇总。 / GitHub's first annotation recorded the 40-minute execution limit, followed by cancellation during `npm run verify`. TAP emitted 1,765 `ok` lines, zero `not ok` lines and no final summary. |
| [Core (macOS)](https://github.com/ExplodeCode6324/Secretary/actions/runs/49023692706/job/150791074302) | 27m 52s | 915/915，通过。 / Passed 915/915. |
| [verify](https://github.com/ExplodeCode6324/Secretary/actions/runs/49023692706/job/150804247329) | 2s | Linux 被取消，汇总门槛按设计失败。 / The aggregate gate failed because Linux was cancelled. |

在设定相同的两个 #144 成功运行中，Linux 均有 1,650 项，本轮中断前最后一项在其中排第 1,569。此后的 81 项连同 TAP 汇总分别耗时 46 秒与 64 秒。本轮没有新增该位置之后的用例，只有末尾 TUI 文件内一项既有用例增加断言。历史尾段用于估算剩余量，完整候选仍由新一轮托管 CI 验证。

The two green #144 runs used the same workflow. Both Linux jobs reported 1,650 cases, and the last test seen before cancellation in #145 was case 1,569 in each baseline. The following 81 cases and TAP summary took 46 and 64 seconds. The candidate adds no cases after that position and adds one assertion to an existing case in the final TUI file. These historical tails estimate the remaining work. The revised hosted run will verify the complete candidate.

| 对照 / Comparison | Linux | macOS |
| --- | ---: | ---: |
| [#144 PR](https://github.com/ExplodeCode6324/Secretary/actions/runs/48920766938) | 26m 10s | 26m 50s |
| [#144 main](https://github.com/ExplodeCode6324/Secretary/actions/runs/48923893270) | 34m 31s | 22m 22s |

## 修复与本地验证 / Repair and local verification

- Linux 上限由 40 分钟增至 55 分钟。按历史尾段推算，本轮约需 41–42 分钟，留出约 13–14 分钟余量。两个对照 Linux 作业耗时相差 8 分 21 秒。 / The Linux cap increases from 40 to 55 minutes. The historical tail suggests roughly 41–42 minutes for this workload, leaving about 13–14 minutes of headroom. The two prior Linux job durations differed by 8m 21s.
- macOS 上限由 30 分钟增至 40 分钟。首轮成功仅剩 2 分 8 秒，历史两次耗时相差 4 分 28 秒。 / The macOS cap increases from 30 to 40 minutes. The first run passed with 2m 8s to spare, and the two historical job durations differed by 4m 28s.
- 本地用 Node.js 和 `js-yaml` 解析修订前后的工作流，核对上限并移除两项上限后比较完整结构。触发、运行环境、命令、串行测试、检查范围及汇总门槛等字段均一致。通过 `npm run docs:check` 和 `git diff --check`。 / Locally, Node.js and `js-yaml` parsed the workflow before and after the edit. The check asserted both timeout changes and compared the complete parsed structures after removing those two fields. Triggers, environments, commands, serial test execution, coverage and the aggregate gate matched. `npm run docs:check` and `git diff --check` passed.
- GitHub API 的原始日志、注释、作业元数据和本地验证命令保存在检出的私有 `.local/issue145-merge-ci/`。首错 Linux 日志 SHA-256 为 `51d81f71badb3dbfc6e4324153343f2ab01c72b669df3abed04c837a239b82e3`，注释 SHA-256 为 `4155f0e284891b03e320f774b83eb47861a636386d8e17d36059f8b1e5676b3e`。 / The checkout's private directory above contains the original GitHub API logs, annotations, job metadata and local verification commands. The digests identify the Linux first-failure log and annotation respectively.
