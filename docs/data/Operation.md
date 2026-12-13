# Operation

最终 gate 的单位；权限、取消、对象版本在此核验。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/Operation)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `schema_version` | 1 | 是 |  |
| `record_type` | "Operation" | 是 |  |
| `id` | ID | 是 |  关联：[ID](ID.md) |
| `revision` | integer | 是 | 宿主 CAS revision；从 1 开始。 {"minimum": 1, "maximum": 9007199254740991} |
| `updated_at` | Time | 是 |  关联：[Time](Time.md) |
| `scope` | Scope | 是 |  关联：[Scope](Scope.md) |
| `state` | OperationState | 是 |  关联：[OperationState](OperationState.md) |
| `action` | ActionScope | 是 |  关联：[ActionScope](ActionScope.md) |
| `authorization_id` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `rule_id` | ID 或 null 或 builtin:workspace-write / builtin:readonly-shell / builtin:task-default-shell / builtin:task-default-program / builtin:task-default-rfc / builtin:world-auto-v1 | 是 |  关联：[ID](ID.md) |
| `rule_revision` | integer 或 null | 是 |  |
| `owner_epoch` | integer | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `attempt_id` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `retry_of` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `receipt` | ObjectRef 或 null | 是 |  关联：[ObjectRef](ObjectRef.md) |
| `effect` | NOT_STARTED / APPLIED / NOT_APPLIED / PARTIAL / UNKNOWN | 是 |  |
| `error` | string 或 null | 是 |  |
| `process` | object | 否 |  {"additionalProperties": false} |
| `generating_call_id` | ID | 否 |  关联：[ID](ID.md) |
| `guidance_supersession` | object | 否 |  {"additionalProperties": false} 关联：[ID](ID.md), [ObjectRef](ObjectRef.md), [Time](Time.md) |
| `world_admission` | WorldAdmission | 否 |  关联：[WorldAdmission](WorldAdmission.md) |

## 组合约束

```json
{
  "additionalProperties": false,
  "allOf": [
    {
      "if": {
        "properties": {
          "state": {
            "enum": [
              "SUCCEEDED",
              "FAILED"
            ]
          }
        }
      },
      "then": {
        "properties": {
          "receipt": {
            "$ref": "#/$defs/ObjectRef"
          }
        }
      }
    }
  ]
}
```
