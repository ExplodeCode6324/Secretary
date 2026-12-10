# WaitingKind

执行当前等待分类，明确区分普通决策、权限授权与未知效果。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/WaitingKind)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

```json
{
  "type": "string",
  "enum": [
    "NONE",
    "DECISION",
    "AUTHORIZATION",
    "UNKNOWN_EFFECT"
  ],
  "description": "执行当前等待分类，明确区分普通决策、权限授权与未知效果。"
}
```
