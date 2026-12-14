# ModelCall

模型传输生命周期；完整响应保存后才解析工具请求。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/ModelCall)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `schema_version` | 1 | 是 |  |
| `record_type` | "ModelCall" | 是 |  |
| `id` | ID | 是 |  关联：[ID](ID.md) |
| `revision` | integer | 是 | 宿主 CAS revision；从 1 开始。 {"minimum": 1, "maximum": 9007199254740991} |
| `updated_at` | Time | 是 |  关联：[Time](Time.md) |
| `state` | CallState | 是 |  关联：[CallState](CallState.md) |
| `context_id` | ID | 是 |  关联：[ID](ID.md) |
| `scope` | Scope | 是 |  关联：[Scope](Scope.md) |
| `transport_attempt` | integer | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `request` | ObjectRef | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `response` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `started_at` | Time 或 null | 是 |  关联：[Time](Time.md) |
| `completed_at` | Time 或 null | 是 |  关联：[Time](Time.md) |
| `error` | string 或 null | 是 |  |
| `logical_key` | Digest | 否 |  关联：[Digest](Digest.md) |
| `failure_kind` | TRANSIENT / PERMANENT / CANCELLED / LOCAL | 否 |  |
| `retry_at` | Time 或 null | 否 |  关联：[Time](Time.md) |
| `alignment_http_402_ref` | ObjectRef 或 null | 否 |  关联：[ObjectRef](ObjectRef.md) |
| `guidance_cutoff` | integer | 否 |  {"minimum": 0, "maximum": 9007199254740991} |
| `alignment_rejection_status` | integer 或 null | 否 |  |
| `alignment_rejection_source` | fetch / reported 或 null | 否 |  |
| `request_slot_id` | Digest | 否 |  关联：[Digest](Digest.md) |

## 组合约束

```json
{
  "additionalProperties": false,
  "dependentRequired": {
    "request_slot_id": [
      "logical_key"
    ]
  }
}
```
