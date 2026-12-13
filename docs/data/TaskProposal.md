# TaskProposal

主会话只提出任务；不接受 authorized、grant 等模型声明。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/TaskProposal)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

| 字段 | 类型 / 值域 | 必填 | 说明与约束 |
| --- | --- | --- | --- |
| `schema_version` | 1 | 是 |  |
| `record_type` | "TaskProposal" | 是 |  |
| `request_id` | ID | 是 |  关联：[ID](ID.md) |
| `request_hash` | Digest | 是 |  关联：[Digest](Digest.md) |
| `submitted_at` | Time | 是 |  关联：[Time](Time.md) |
| `session_id` | ID | 是 |  关联：[ID](ID.md) |
| `goal` | string | 是 |  {"minLength": 1} |
| `constraints` | array<string> | 是 |  {"minItems": 0} |
| `acceptance_criteria` | array<string> | 是 |  {"minItems": 1} |
| `trigger` | Trigger | 是 |  关联：[Trigger](Trigger.md) |
| `preconditions` | array<Precondition> | 是 |  {"minItems": 0} 关联：[Precondition](Precondition.md) |
| `executor` | ExecutorSpec | 是 |  关联：[ExecutorSpec](ExecutorSpec.md) |
| `feedback_policy` | FeedbackPolicy | 是 |  关联：[FeedbackPolicy](FeedbackPolicy.md) |
| `deadline` | Time 或 null | 是 |  关联：[Time](Time.md) |
| `context_refs` | array<ObjectRef> | 是 |  {"minItems": 0} 关联：[ObjectRef](ObjectRef.md) |
| `parent_execution_id` | ID 或 null | 是 |  关联：[ID](ID.md) |
| `safety_rule_id` | ID | 是 |  关联：[ID](ID.md) |
| `reuse_task_id` | ID 或 null | 是 | null 新建计划；非空在同一工作内按本轮正式要求创建新执行，parent 必须是该任务最新已结束执行。计划基线不变。 关联：[ID](ID.md) |
| `source_context_refs` | array<ObjectRef> | 否 | 正式提供的来源材料引用；接续只继承这些来源，再装配直接 parent 的执行证据。context_refs 包含本轮全部来源及派生历史证据。旧提案按 checkpoint/result 原件关联识别来源。 关联：[ObjectRef](ObjectRef.md) |
| `scope_id` | ID 或 null | 否 |  关联：[ID](ID.md) |
| `title_candidate` | string | 否 | 仅新建任务的建议标题；Core 规范化分配，非身份。 |
| `task_mode` | TaskMode | 否 |  关联：[TaskMode](TaskMode.md) |
| `task_mode_source` | TaskModeSource | 否 |  关联：[TaskModeSource](TaskModeSource.md) |
| `task_mode_revision` | integer | 否 |  {"minimum": 1, "maximum": 9007199254740991} |
| `task_mode_updated_at` | Time 或 null | 否 |  关联：[Time](Time.md) |
| `task_mode_updated_by` | MASTER_UI / MAIN / CORE 或 null | 否 |  |
| `acceptance_checks` | AcceptanceChecks | 否 |  关联：[AcceptanceChecks](AcceptanceChecks.md) |

## 组合约束

```json
{
  "additionalProperties": false
}
```
