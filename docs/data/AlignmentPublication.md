# AlignmentPublication

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/AlignmentPublication)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `record_type` | "AlignmentPublication" | 是 |  |
| `schema_version` | 1 | 是 |  |
| `policy_id` | string | 是 |  |
| `session_id` | ID | 是 |  关联：[ID](ID.md) |
| `domain` | Digest | 是 |  关联：[Digest](Digest.md) |
| `genesis` | Digest | 是 |  关联：[Digest](Digest.md) |
| `job_id` | ID | 是 |  关联：[ID](ID.md) |
| `journal_sequence` | integer | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `state` | COMMITTED / NO_CHANGE | 是 |  |
| `sweep_id` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `finding_ids` | array<ID> | 是 |  关联：[ID](ID.md) |
| `candidate_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `dependencies_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `result_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `read_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `selection_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `receipts` | array<ID> | 是 |  关联：[ID](ID.md) |

## 组合约束

```json
{
  "additionalProperties": false
}
```
