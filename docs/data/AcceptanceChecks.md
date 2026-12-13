# AcceptanceChecks

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/AcceptanceChecks)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

```json
{
  "type": "array",
  "items": {
    "$ref": "#/$defs/CriterionChecks"
  },
  "minItems": 1,
  "maxItems": 100
}
```
