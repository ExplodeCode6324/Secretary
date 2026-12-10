# ExternalSession

外部 Agent 或支持续跑的 PROGRAM 会话交接句柄，仅用于 Execution 续跑与原生 resume 交接。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/ExternalSession)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `adapter` | string | 是 |  {"minLength": 1} |
| `session_id` | string | 是 |  {"minLength": 1} |
| `resume_command` | string 或 null | 否 |  |
| `cwd` | string 或 null | 否 |  |
| `resumable` | boolean | 是 |  |

## 组合约束

```json
{
  "additionalProperties": false
}
```
