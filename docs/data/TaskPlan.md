# TaskPlan

id 即 task_id；先保存计划再建幂等目录，agent 在可执行时由 dispatch 拉起。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/TaskPlan)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `schema_version` | 1 | 是 |  |
| `record_type` | "TaskPlan" | 是 |  |
| `id` | ID | 是 |  关联：[ID](ID.md) |
| `revision` | integer | 是 | 宿主 CAS revision；从 1 开始。 {"minimum": 1, "maximum": 9007199254740991} |
| `updated_at` | Time | 是 |  关联：[Time](Time.md) |
| `state` | PlanState | 是 |  关联：[PlanState](PlanState.md) |
| `proposal_request_id` | ID | 是 |  关联：[ID](ID.md) |
| `proposal_ref` | ObjectRef | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `workspace` | RelativePath | 是 |  关联：[RelativePath](RelativePath.md) |
| `trigger` | Trigger | 是 |  关联：[Trigger](Trigger.md) |
| `preconditions` | array<Precondition> | 是 |  {"minItems": 0} 关联：[Precondition](Precondition.md) |
| `executor` | ExecutorSpec | 是 |  关联：[ExecutorSpec](ExecutorSpec.md) |
| `feedback_policy` | FeedbackPolicy | 是 |  关联：[FeedbackPolicy](FeedbackPolicy.md) |
| `next_due_at` | Time 或 null | 是 |  关联：[Time](Time.md) |
| `pending_occurrences` | array<string> | 是 |  {"minItems": 0} |
| `active_execution_ids` | array<ID> | 是 |  {"minItems": 0} 关联：[ID](ID.md) |
| `deadline` | Time 或 null | 是 |  关联：[Time](Time.md) |
| `safety_rule_id` | ID | 是 |  关联：[ID](ID.md) |
| `initialization_error` | string 或 null | 是 |  |
| `pending_requests` | array<object> | 否 | 已受理即时请求的唯一待执行表示；旧记录缺省为空。周期时间点仍使用 pending_occurrences。 关联：[ID](ID.md), [ObjectRef](ObjectRef.md), [Time](Time.md) |
| `scope_id` | ID 或 null | 否 |  关联：[ID](ID.md) |
| `title` | string | 否 | Core 数据域唯一且永久保留的标题；旧记录由启动迁移补齐。 {"minLength": 1, "maxLength": 64} |
| `identity_version` | 1 | 否 | 标题与固定轮次迁移完成版本。 |
| `execution_round_high_water` | integer | 否 | 永久轮次高水位，不随退役或窗口变化降低。 {"minimum": 0, "maximum": 9007199254740991} |
| `task_mode` | TaskMode | 否 |  关联：[TaskMode](TaskMode.md) |
| `task_mode_source` | TaskModeSource | 否 |  关联：[TaskModeSource](TaskModeSource.md) |
| `task_mode_revision` | integer | 否 |  {"minimum": 1, "maximum": 9007199254740991} |
| `task_mode_updated_at` | Time 或 null | 否 |  关联：[Time](Time.md) |
| `task_mode_updated_by` | MASTER_UI / MAIN / CORE 或 null | 否 |  |

## 组合约束

```json
{
  "additionalProperties": false
}
```
