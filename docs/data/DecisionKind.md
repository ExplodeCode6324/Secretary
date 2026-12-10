# DecisionKind

决策请求分类：普通信息缺失、外部条件确认、引导冲突或需 Master 决定。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/DecisionKind)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

```json
{
  "type": "string",
  "enum": [
    "INFO_REQUIRED",
    "EXTERNAL_CONDITION",
    "GUIDANCE_CONFLICT",
    "MASTER_DECISION"
  ],
  "description": "决策请求分类：普通信息缺失、外部条件确认、引导冲突或需 Master 决定。"
}
```
