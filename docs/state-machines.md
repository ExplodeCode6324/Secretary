# 状态与调度

状态持久化与迁移校验见[架构：数据与提交](architecture.md#数据与提交)、[数据流：任务从提案到结果](data-flow.md#任务从提案到结果)和[系统不变量](invariants.md)。受管理状态机的可执行迁移表位于 [src/state_machine/catalog.json](../src/state_machine/catalog.json)。

`catalog.json` 另登记 `MemoryItemState` 与 `MemoryCommitment` 两台宿主状态机：初始 `OPEN`，终态 `COMPLETED` 与 `CANCELLED`；`progress`、`waiting`、`partial` 保持 `OPEN`，终态只能由带新有效来源的 `reopen` 回到 `OPEN`；全部迁移的守卫都是已校验来源加预期目标 revision。
