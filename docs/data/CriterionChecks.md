# CriterionChecks

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/CriterionChecks)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `id` | string | 是 |  {"pattern": "^C[1-9][0-9]{0,8}$"} |
| `coverage` | full / partial | 否 |  |
| `checks` | array<AcceptanceCheck> | 是 |  {"minItems": 1, "maxItems": 8} 关联：[AcceptanceCheck](AcceptanceCheck.md) |

## 组合约束

```json
{
  "additionalProperties": false
}
```
