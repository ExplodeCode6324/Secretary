# Dispatch

Scheduler -> worker 固定分派；重复 attempt_id 返回既有回执，不重新起进程。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/Dispatch)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `schema_version` | 1 | 是 |  |
| `record_type` | "Dispatch" | 是 |  |
| `id` | ID | 是 |  关联：[ID](ID.md) |
| `revision` | integer | 是 | 宿主 CAS revision；从 1 开始。 {"minimum": 1, "maximum": 9007199254740991} |
| `updated_at` | Time | 是 |  关联：[Time](Time.md) |
| `task_id` | ID | 是 |  关联：[ID](ID.md) |
| `execution_id` | ID | 是 |  关联：[ID](ID.md) |
| `attempt_id` | ID | 是 |  关联：[ID](ID.md) |
| `owner_epoch` | integer | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `plan_revision` | integer | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `executor` | ExecutorSpec | 是 |  关联：[ExecutorSpec](ExecutorSpec.md) |
| `workspace` | string | 是 | Execution-bound root; legacy relative task/work retained {"minLength": 1} |
| `resume_checkpoint_id` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `operation_ids` | array<ID> | 是 |  {"minItems": 0} 关联：[ID](ID.md) |
| `issued_at` | Time | 是 |  关联：[Time](Time.md) |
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
