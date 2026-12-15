# Benchmark #8 × Core #125 · P14 就绪前诊断 / Pre-ready diagnostics

2026-12-16 HKT · [中文计划](../../fix_20261216_issue8_pre_ready.md) · [English plan](../../fix_20261216_issue8_pre_ready.en.md) · `2dfe2270679d96f437fd9cfe525b36622acb500e`

## 变动与复核 / Scope and review

agy R1 静态计划复核为 `PASS_PENDING_CI`。已核对分支与基准，采纳整数类型、异常链抑制与空输出断言。按计划只在 [包装器](../../../../src/pi_secretary/src/process-runner.py) 的 `run` 中调用新辅助函数。人工检查差异确认只改就绪前两次身份调用，原始函数、就绪字段、控制流、沙箱和授权均保留。三个历史退出码 1 仍原因未知，维持 `NOT_APPLIED`。后续 81–86 只提供阶段线索，不能代替身份、启动和停机证据。

agy R1 reviewed the static plan with `PASS_PENDING_CI`. Branch and baseline were checked. The mock includes the requested integer type, suppressed context and empty stream assertions. Diff review confirmed that only the two pre-ready identity calls use the new helper. Original identity functions, readiness fields, command control, sandbox and authority are unchanged. Three earlier exits with code 1 remain unexplained and `NOT_APPLIED`. Codes 81–86 provide phase hints only. All identity, launch and stop evidence requirements still apply.

## 局部验证 / Focused checks

[合成 mock](../../../../test_case/offline/issue125/pre_ready_identity.py) 仅从语法树取出辅助函数，注入模拟进程号及两种身份查询。测试命令中 `d` 代表本次新建的私有临时目录，含空的 home 和 tmp 子目录。

The [synthetic mock](../../../../test_case/offline/issue125/pre_ready_identity.py) extracts only the helper from the syntax tree. It injects a mock PID and both identity lookups. The command used a new private directory `d` containing empty home and tmp directories.

```sh
env -i PATH=/usr/bin:/bin HOME="$d/home" TMPDIR="$d/tmp" BENCHMARK_DISABLE_TARGET=1 BENCHMARK_DISABLE_JUDGE=1 \
  /usr/bin/sandbox-exec -p '(version 1)(allow default)(deny network*)' \
  /usr/bin/python3 -I -B test_case/offline/issue125/pre_ready_identity.py -v
```

首次运行通过 3/3，无跳过，无首错。共 13 种输入，包括成功 1 种、两个阶段各 5 类已知异常和各 1 个未知异常。逐例断言调用顺序及空输出，进程身份失败时不读取主机身份。已知异常只给出指定的整数退出码并抑制上下文，未知异常保持原对象。

First run passed 3/3 with no skips or prior failure. Thirteen cases covered success, five mapped exception types per stage and one unmapped exception per stage. All checked exact order and empty streams. A failed first lookup skips the host lookup. Mapped errors yield the specified integer codes with suppressed context. Unmapped errors retain object identity.

|SHA-256|对象 / Object|
|---|---|
|`afc5a2d16ed98678845322e1c3e8295a72c5b7e38f3acb4335e8c182ac4994b3`|process-runner.py|
|`cf781415f9d72404b42f388cd7cbc13383a6e8fc12d89a949471c8307ec83aba`|pre_ready_identity.py|
|`b4ed85b6aae52ae91a4cceb5c4ab860676108c5a9619a4b0a2bd65ab30d82c29`|私有测试日志含退出状态 / Private test log with exit status|

`NOT_TESTED` 真实包装器与子进程、主机探测、原生回执、端到端执行、实发、完整套件及 CI。整合后的独立复核和重新冻结由调度方安排。

`NOT_TESTED` covers real wrapper and child execution, host probes, native receipts, end-to-end execution, live dispatch, full suites and CI. Independent implementation review and a new freeze remain with the coordinator.
