# ConditionResult

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/ConditionResult)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `condition_id` | ID | 是 |  关联：[ID](ID.md) |
| `status` | MET / NOT_MET / UNKNOWN | 是 |  |
| `checked_at` | Time | 是 |  关联：[Time](Time.md) |
| `evidence` | array<ObjectRef> | 是 |  {"minItems": 0} 关联：[ObjectRef](ObjectRef.md) |
| `reason` | string 或 null | 是 |  |
| `reason_code` | MET / PREDICATE_FALSE / RESOURCE_NOT_READY / INVALID_REFERENCE / INVALID_PATH / OUT_OF_SCOPE / PERMISSION_DENIED / IO_ERROR / DEVICE_UNAVAILABLE / UPSTREAM_TERMINAL_NOT_SUCCEEDED / SCOPE_BUSY | 否 |  |
| `error_fingerprint` | Digest | 否 |  关联：[Digest](Digest.md) |

## 组合约束

```json
{
  "additionalProperties": false
}
```
