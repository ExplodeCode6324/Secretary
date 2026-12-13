# CriterionResult

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/CriterionResult)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `id` | string | 是 |  {"pattern": "^C[1-9][0-9]{0,8}$"} |
| `requirement` | string | 是 |  {"minLength": 1} |
| `task_id` | ID | 是 |  关联：[ID](ID.md) |
| `execution_id` | ID | 是 |  关联：[ID](ID.md) |
| `result_id` | ID | 是 |  关联：[ID](ID.md) |
| `proposal_version` | string | 是 |  {"pattern": "^[a-f0-9]{64}$"} |
| `detail_version` | string | 是 |  {"pattern": "^[a-f0-9]{64}$"} |
| `claim` | CriterionAssessment 或 null | 是 |  关联：[CriterionAssessment](CriterionAssessment.md) |
| `coverage` | full / partial / none | 是 |  |
| `checks` | array<CheckReceipt> | 是 |  {"minItems": 0, "maxItems": 8} 关联：[CheckReceipt](CheckReceipt.md) |
| `status` | VERIFIED / CLAIMED / UNMET / NOT_VERIFIED | 是 |  |
| `reason` | string | 是 |  {"pattern": "^[A-Z][A-Z0-9_]*$", "maxLength": 96} |
| `uncovered` | array<string> | 是 |  {"minItems": 0} |
| `checked_at` | Time | 是 |  关联：[Time](Time.md) |

## 组合约束

```json
{
  "additionalProperties": false
}
```
