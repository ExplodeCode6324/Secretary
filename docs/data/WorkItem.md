# WorkItem

事项不等于任务；未履行且无人承接的事项不退出。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/WorkItem)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `item_id` | ID | 是 |  关联：[ID](ID.md) |
| `tier` | ACTIVE / QUIET / MINIMAL | 是 |  |
| `summary` | string | 是 |  {"minLength": 1} |
| `goals` | array<string> | 是 |  {"minItems": 0} |
| `constraints` | array<string> | 是 |  {"minItems": 0} |
| `decisions` | array<string> | 是 |  {"minItems": 0} |
| `open_questions` | array<string> | 是 |  {"minItems": 0} |
| `unfulfilled_commitments` | array<string> | 是 |  {"minItems": 0} |
| `task_refs` | array<ID> | 是 |  {"minItems": 0} 关联：[ID](ID.md) |
| `source_refs` | array<ObjectRef> | 是 |  {"minItems": 1} 关联：[ObjectRef](ObjectRef.md) |
| `last_activity_at` | Time 或 null | 是 | 真实来源活动时间；旧数据无可证时间时为 null，整理不能制造活动。 关联：[Time](Time.md) |
| `pending_owner` | MAIN / SCHEDULER 或 null | 是 |  |
| `revision` | integer | 否 |  {"minimum": 1} |
| `progress` | NONE / PARTIAL / WAITING | 否 |  |
| `obligation_scope` | string | 否 |  {"maxLength": 4000} |
| `residual_scope` | string | 否 |  {"maxLength": 4000} |
| `source_event_ids` | array<ID> | 否 |  关联：[ID](ID.md) |
| `last_source_sequence` | integer | 否 |  {"minimum": 0} |
| `last_operation_id` | ID | 否 |  关联：[ID](ID.md) |
| `semantic_at` | Time | 否 |  关联：[Time](Time.md) |
| `interpretation` | string | 否 |  {"maxLength": 4000} |
| `last_receipt_id` | ID | 否 |  关联：[ID](ID.md) |
| `state` | OPEN / COMPLETED / CANCELLED | 否 |  |

## 组合约束

```json
{
  "additionalProperties": false
}
```
