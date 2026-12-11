# MaintenanceCycle

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/MaintenanceCycle)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `schema_version` | 1 | 是 |  |
| `id` | ID | 是 |  关联：[ID](ID.md) |
| `revision` | integer | 是 | 宿主 CAS revision；从 1 开始。 {"minimum": 1, "maximum": 9007199254740991} |
| `updated_at` | Time | 是 |  关联：[Time](Time.md) |
| `session_id` | ID | 是 |  关联：[ID](ID.md) |
| `record_type` | "MaintenanceCycle" | 是 |  |
| `owner_type` | CompactionJob / SettingsApplication | 是 |  |
| `owner_id` | ID | 是 |  关联：[ID](ID.md) |
| `source_manifest_ref` | ObjectRef | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `base_authority_ref` | ObjectRef | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `source_start_sequence` | integer | 是 |  {"minimum": 0, "maximum": 9007199254740991} |
| `source_end_sequence` | integer | 是 |  {"minimum": 0, "maximum": 9007199254740991} |
| `policy_id` | string | 是 |  |
| `state` | PENDING / COMPLETE / SUPERSEDED / TERMINAL_FAILED | 是 |  |
| `summary_state` | PENDING / SAVED / COMMITTED / NOT_REQUIRED | 是 |  |
| `extraction_job_ids` | array<ID> | 是 |  关联：[ID](ID.md) |
| `required_source_keys` | array<Digest> | 是 |  关联：[Digest](Digest.md) |
| `dispositions_ref` | ObjectRef | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `proof_ref` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `completion_journal_sequence` | integer 或 null | 是 |  |
| `superseded_by` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `reason` | string 或 null | 是 |  |
| `first_error` | string 或 null | 是 |  |
| `next_attempt_at` | Time 或 null | 是 |  关联：[Time](Time.md) |
| `finalize_attempts` | integer | 是 |  {"minimum": 0, "maximum": 9007199254740991} |
| `withdrawn_source_ids` | array<string> | 否 |  |

## 组合约束

```json
{
  "additionalProperties": false
}
```
