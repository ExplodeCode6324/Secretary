# MaintenanceControlArguments

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/MaintenanceControlArguments)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `cycle_id` | ID | 是 |  关联：[ID](ID.md) |
| `proposal_id` | ID | 否 |  关联：[ID](ID.md) |
| `target_id` | ID | 否 |  关联：[ID](ID.md) |
| `extraction_job_id` | ID | 否 |  关联：[ID](ID.md) |
| `expected_cycle_revision` | integer | 是 |  {"minimum": 0, "maximum": 9007199254740991} |
| `expected_memory_revision` | integer | 是 |  {"minimum": 0, "maximum": 9007199254740991} |
| `target_revision` | integer | 否 |  {"minimum": 0, "maximum": 9007199254740991} |
| `expected_job_revision` | integer | 否 |  {"minimum": 0, "maximum": 9007199254740991} |
| `action` | link_current / reject / defer / adopt_into_authority / replan / retry_merge / repair_source | 是 |  |
| `authority_action` | create_item / create_commitment / adopt_constraint / retract_constraint / replace_constraint | 否 |  |
| `value` | string | 否 |  {"minLength": 1, "maxLength": 1200} |
| `old_constraint` | string | 否 |  {"minLength": 1, "maxLength": 1200} |
| `source_quote` | string | 是 |  {"minLength": 1, "maxLength": 4000} |
| `note` | string | 是 |  {"minLength": 1, "maxLength": 4000} |
| `authorization_quote` | string | 否 |  {"minLength": 1, "maxLength": 4000} |
| `authorization_event_ids` | array<ID> | 否 |  {"minItems": 1, "maxItems": 20} 关联：[ID](ID.md) |

## 组合约束

```json
{
  "additionalProperties": false
}
```
