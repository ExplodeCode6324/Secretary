# AlignmentSchedule

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/AlignmentSchedule)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `schema_version` | 1 | 是 |  |
| `id` | ID | 是 |  关联：[ID](ID.md) |
| `revision` | integer | 是 | 宿主 CAS revision；从 1 开始。 {"minimum": 1, "maximum": 9007199254740991} |
| `updated_at` | Time | 是 |  关联：[Time](Time.md) |
| `session_id` | ID | 是 |  关联：[ID](ID.md) |
| `record_type` | "AlignmentSchedule" | 是 |  |
| `domain` | Digest | 是 |  关联：[Digest](Digest.md) |
| `genesis` | Digest | 是 |  关联：[Digest](Digest.md) |
| `policy_id` | string | 是 |  {"minLength": 1} |
| `state` | active / not_configured | 是 |  |
| `period_seconds` | integer 或 null | 是 |  |
| `config_version` | integer | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `config_hash` | Digest | 是 |  关联：[Digest](Digest.md) |
| `effective_at` | Time | 是 |  关联：[Time](Time.md) |
| `anchor_at` | Time 或 null | 是 |  关联：[Time](Time.md) |
| `next_due_at` | Time 或 null | 是 |  关联：[Time](Time.md) |
| `next_due_ms` | string 或 null | 是 |  |
| `pending` | AlignmentDue 或 null | 是 |  关联：[AlignmentDue](AlignmentDue.md) |
| `owner_job_id` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `last_job_id` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `sweep_id` | ID 或 null | 是 |  关联：[ID](ID.md) |

## 组合约束

```json
{
  "additionalProperties": false
}
```
