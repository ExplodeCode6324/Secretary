# AlignmentJob

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/AlignmentJob)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `schema_version` | 1 | 是 |  |
| `id` | ID | 是 |  关联：[ID](ID.md) |
| `revision` | integer | 是 | 宿主 CAS revision；从 1 开始。 {"minimum": 1, "maximum": 9007199254740991} |
| `updated_at` | Time | 是 |  关联：[Time](Time.md) |
| `session_id` | ID | 是 |  关联：[ID](ID.md) |
| `record_type` | "AlignmentJob" | 是 |  |
| `domain` | Digest | 是 |  关联：[Digest](Digest.md) |
| `genesis` | Digest | 是 |  关联：[Digest](Digest.md) |
| `policy_id` | string | 是 |  {"minLength": 1} |
| `state` | PENDING / READING / JUDGING / VALIDATING / COMMITTED / NO_CHANGE / STALE / FAILED | 是 |  |
| `stage` | FREEZE / SELECT / READ / JUDGE / VALIDATE / PUBLISH | 是 |  |
| `owner_epoch` | integer | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `due` | AlignmentDue | 是 |  关联：[AlignmentDue](AlignmentDue.md) |
| `config_version` | integer | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `base_revision` | integer | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `sweep_id` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `lane` | AlignmentLane 或 null | 是 |  关联：[AlignmentLane](AlignmentLane.md) |
| `selection_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `read_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `dependencies_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `call_id` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `request_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `result_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `candidate_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `publication_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `first_error` | string 或 null | 是 |  |
| `last_error` | string 或 null | 是 |  |
| `failure_fingerprint` | Digest 或 null | 是 |  关联：[Digest](Digest.md) |
| `no_progress_count` | integer | 是 |  {"minimum": 0, "maximum": 9007199254740991} |
| `next_attempt_at` | Time 或 null | 是 |  关联：[Time](Time.md) |
| `resumes` | integer | 是 |  {"minimum": 0, "maximum": 9007199254740991} |
| `yields` | integer | 是 |  {"minimum": 0, "maximum": 9007199254740991} |
| `replaces_id` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `replaced_by` | ID 或 null | 是 |  关联：[ID](ID.md) |

## 组合约束

```json
{
  "additionalProperties": false
}
```
