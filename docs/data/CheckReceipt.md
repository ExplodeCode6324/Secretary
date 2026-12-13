# CheckReceipt

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/CheckReceipt)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `predicate` | AcceptanceCheck | 是 |  关联：[AcceptanceCheck](AcceptanceCheck.md) |
| `outcome` | PASS / FAIL / NOT_VERIFIED | 是 |  |
| `reason` | string | 是 |  {"pattern": "^[A-Z][A-Z0-9_]*$", "maxLength": 96} |
| `evidence` | CheckEvidence 或 null | 是 |  关联：[CheckEvidence](CheckEvidence.md) |

## 组合约束

```json
{
  "additionalProperties": false
}
```
