# AlignmentFinding

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/AlignmentFinding)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `schema_version` | 1 | 是 |  |
| `id` | ID | 是 |  关联：[ID](ID.md) |
| `revision` | integer | 是 | 宿主 CAS revision；从 1 开始。 {"minimum": 1, "maximum": 9007199254740991} |
| `updated_at` | Time | 是 |  关联：[Time](Time.md) |
| `session_id` | ID | 是 |  关联：[ID](ID.md) |
| `record_type` | "AlignmentFinding" | 是 |  |
| `domain` | Digest | 是 |  关联：[Digest](Digest.md) |
| `genesis` | Digest | 是 |  关联：[Digest](Digest.md) |
| `policy_id` | string | 是 |  {"minLength": 1} |
| `state` | PENDING_FORWARD_CHECK / UNRESOLVED / ADOPTED / REJECTED / SUPERSEDED / POINTER_ONLY / NO_CHANGE | 是 |  |
| `job_id` | ID | 是 |  关联：[ID](ID.md) |
| `sweep_id` | ID | 是 |  关联：[ID](ID.md) |
| `finding_key` | Digest | 是 |  关联：[Digest](Digest.md) |
| `source_refs` | array<AlignmentSourceRef> | 是 |  关联：[AlignmentSourceRef](AlignmentSourceRef.md) |
| `source_sequence` | integer | 是 |  {"minimum": 0, "maximum": 9007199254740991} |
| `quote_hash` | Digest | 是 |  关联：[Digest](Digest.md) |
| `provenance` | string | 是 |  |
| `target_kind` | item / commitment / world / pointer | 是 |  |
| `target_id` | string 或 null | 是 |  |
| `target_revision` | integer 或 null | 是 |  |
| `scope` | string | 是 |  |
| `details_ref` | ObjectRef | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `dependencies_ref` | ObjectRef | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `forward_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `forward_upper_sequence` | integer 或 null | 是 |  |
| `next_attempt_at` | Time 或 null | 是 |  关联：[Time](Time.md) |
| `mutation_receipt_id` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `world_receipt_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |

## 组合约束

```json
{
  "additionalProperties": false
}
```
