# WorldAdmission

World 变更准入结构化审计记录。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/WorldAdmission)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `mode` | AUTO_POLICY / MANUAL_APPROVAL | 是 |  |
| `policy_version` | "world-admission-v1" | 是 |  |
| `basis` | MASTER_EXPLICIT_FACT / MASTER_EXPLICIT_CORRECTION / MASTER_EXPLICIT_RETRACTION / MASTER_AUTHORIZED_THIRD_PARTY / MASTER_UI_APPROVAL | 是 |  |
| `claim_kinds` | array<WorldClaimKind> | 是 |  关联：[WorldClaimKind](WorldClaimKind.md) |
| `source_event_ids` | array<ID> | 是 |  关联：[ID](ID.md) |
| `target_revisions` | object | 是 |  {"additionalProperties": {"type": "integer", "minimum": 1, "maximum": 9007199254740991}} |
| `undo_window_until` | Time 或 null | 是 |  关联：[Time](Time.md) |
| `authorized_grant_id` | ID 或 null | 否 |  关联：[ID](ID.md) |
| `semantic_fingerprint` | string 或 null | 否 |  |
| `auto_eligible_indices` | array<integer> | 否 |  |

## 组合约束

```json
{
  "additionalProperties": false
}
```
