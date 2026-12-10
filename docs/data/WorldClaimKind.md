# WorldClaimKind

Main 声明的 World 变更来源分类；宿主独立核验真实来源事件与授权边界。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/WorldClaimKind)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

```json
{
  "type": "string",
  "enum": [
    "DIRECT_STATEMENT",
    "EXPLICIT_CORRECTION",
    "EXPLICIT_RETRACTION",
    "INFERENCE",
    "THIRD_PARTY_REPORT",
    "AUTHORIZED_THIRD_PARTY"
  ],
  "description": "Main 声明的 World 变更来源分类；宿主独立核验真实来源事件与授权边界。"
}
```
