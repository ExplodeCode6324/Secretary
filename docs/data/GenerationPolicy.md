# GenerationPolicy

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/GenerationPolicy)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `version` | 1 | 是 |  |
| `tier` | initial / retry | 是 |  |
| `initial_request_output_tokens` | integer | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `retry_request_output_tokens` | ['integer', 'null'] | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `deployment_context_window` | ['integer', 'null'] | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `input_limit_tokens` | ['integer', 'null'] | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `role_output_limit_tokens` | ['integer', 'null'] | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `business_output_limit_tokens` | ['integer', 'null'] | 是 |  {"minimum": 1, "maximum": 9007199254740991} |
| `requested_reasoning` | off / minimal / low / medium / high / xhigh / max | 是 |  |
| `adapter_reasoning` | off / minimal / low / medium / high / xhigh / max / None | 是 |  |
| `reasoning_fallback` | model_unsupported / adapter_unsupported / off_unsupported / None | 是 |  |
| `reasoning_token_limit` | "unsupported" | 是 |  |
| `reduction_reasons` | array<business_limit / role_limit / model_limit / half_window / pi_context> | 是 |  |
| `memory_layout_version` | 2 | 否 |  |

## 组合约束

```json
{
  "additionalProperties": false
}
```
