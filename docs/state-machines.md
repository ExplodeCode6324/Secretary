# 状态与调度

状态持久化与迁移校验见[架构：数据与提交](architecture.md#数据与提交)、[数据流：任务从提案到结果](data-flow.md#任务从提案到结果)和[系统不变量](invariants.md)。受管理状态机的可执行迁移表位于 [src/state_machine/catalog.json](../src/state_machine/catalog.json)。

`catalog.json` 另登记 `MemoryItemState` 与 `MemoryCommitment` 两台宿主状态机：初始 `OPEN`，终态 `COMPLETED` 与 `CANCELLED`；`progress`、`waiting`、`partial` 保持 `OPEN`，终态只能由带新有效来源的 `reopen` 回到 `OPEN`；全部迁移的守卫都是已校验来源加预期目标 revision。

## 维护周期的持久阶段

`MaintenanceCycle` 的状态为 `PENDING`、`COMPLETE`、`SUPERSEDED` 或 `TERMINAL_FAILED`。摘要阶段单独记录 `PENDING`、`SAVED`、`COMMITTED` 或 `NOT_REQUIRED`。提取达到 `SUCCEEDED` 后仍须等待本地合并；必要提案也须完成处置。条件已齐备时，幂等 finalizer 可独立发布完整证明，无需调用模型。观察超时只描述观察结果。对旧摘要或 Settings owner 的 `STALE`、`FAILED` 恢复，旧周期仅可在显式关联的 `COMPLETE` 替代周期覆盖相同未处理来源后标为 `SUPERSEDED`。

## 固定周期对齐调度与恢复

Core 启动时读取 `SECRETARY_ALIGNMENT_PERIOD_SECONDS`，接受正安全整数秒。配置变更持久更新版本和时间锚点，保留已有作业和审阅游标，独立于 Settings 运行配置指纹。未配置时记录 `not_configured`，暂停对齐派发，新到期及回卷都由宿主 pump 推进。到期使用 Store 的重试时钟，忙碌或重启跨过多个点时合并到同一个排队触发并保留最早到期时间。到期不创建 `WakeTimer`、`TIMER` Input 或新 Main 轮次。

Store 仍可写时，到期登记异常会推迟对齐取权，Main、Settings 和可运行的普通维护照常获得推进机会。下一次 pump 从持久边界和待处理触发重新登记。若上一笔登记已提交但丢失确认，重用已持久化的待处理触发。登记成功解除本次故障标记。Store 失去写权时，异常继续向上传递。

Main 空闲、无待领或已领输入、Settings 和其他写者让出后才能开始对齐段。普通整理、容量压力、到期提取和合并重试优先。手工 compact 在对齐段让出后执行自身普通整理，再完成原命令。每段最多一次对齐模型请求，段间重新检查优先工作。无效或相关依赖过期的候选记录 `STALE`、原证据及替代血缘；无法确认的请求停在相应失败证据上。重启可沿同一作业复用已持久化且核验通过的响应。审阅发布与适用的记忆改变同帧提交，World 准入另有回执。

本机 owner 通过[维护控制](api/v1/README.md#owner-维护控制)核验余额拒绝、对账中断或终局拒绝或恢复无调用的本地阻塞。仅宿主实际收到瞬态 HTTP 拒绝且无生成或用量迹象时，才可在原请求上安排自动重试，最多三次尝试。旧版未区分拒绝来源的重试到期时先阻塞，等待 owner 显式确认。重放时按调用进入 `IN_FLIGHT` 的事务判定 epoch，作业重新取得执行权不改变该证据。仅旧 epoch 的悬空调用可在对账同帧转为 `INTERRUPTED`，不设重试时间。原 `FAILED` 作业和首错保留，新 `PENDING` 作业继承同一到期身份，保留排队触发，两个作业的替代关系、调度、操作及命令回执同帧提交。下一次正常取得执行权后重新选段，若需判断则分配新调用和新逻辑键。任何普通维护证明和水位均不因此推进。已保存成功响应的本地校验恢复只重置原作业的无进展保护并登记校验时间。

`AlignmentSweep` 的 `COMPLETE` 只描述该代次的发现轮转。处理中的前向校验、缺页和待处置发现各自追踪。普通 `MaintenanceCycle` 仍只用于普通整理和 Settings，发布对齐不会完成或替代普通失败周期。
