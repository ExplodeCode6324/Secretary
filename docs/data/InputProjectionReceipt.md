# InputProjectionReceipt

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/InputProjectionReceipt)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

```json
{
  "oneOf": [
    {
      "type": "object",
      "properties": {
        "version": {
          "const": 1
        },
        "session_id": {
          "$ref": "#/$defs/ID"
        },
        "policy_id": {
          "$ref": "#/$defs/Digest"
        },
        "considered_journal_sequence": {
          "type": "integer",
          "minimum": 0
        },
        "coverage_ref": {
          "$ref": "#/$defs/ObjectRef"
        },
        "window_input_ids": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ID"
          },
          "maxItems": 100,
          "uniqueItems": true
        }
      },
      "required": [
        "version",
        "session_id",
        "policy_id",
        "considered_journal_sequence",
        "coverage_ref",
        "window_input_ids"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "version": {
          "const": 2
        },
        "session_id": {
          "$ref": "#/$defs/ID"
        },
        "policy_id": {
          "$ref": "#/$defs/Digest"
        },
        "considered_journal_sequence": {
          "type": "integer",
          "minimum": 0
        },
        "coverage_ref": {
          "$ref": "#/$defs/ObjectRef"
        },
        "window_input_ids": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ID"
          },
          "maxItems": 100,
          "uniqueItems": true
        },
        "previous_receipt_ref": {
          "anyOf": [
            {
              "$ref": "#/$defs/ObjectRef"
            },
            {
              "type": "null"
            }
          ]
        }
      },
      "required": [
        "version",
        "session_id",
        "policy_id",
        "considered_journal_sequence",
        "coverage_ref",
        "window_input_ids",
        "previous_receipt_ref"
      ],
      "additionalProperties": false
    }
  ]
}
```

## 组合约束

```json
{
  "oneOf": [
    {
      "type": "object",
      "properties": {
        "version": {
          "const": 1
        },
        "session_id": {
          "$ref": "#/$defs/ID"
        },
        "policy_id": {
          "$ref": "#/$defs/Digest"
        },
        "considered_journal_sequence": {
          "type": "integer",
          "minimum": 0
        },
        "coverage_ref": {
          "$ref": "#/$defs/ObjectRef"
        },
        "window_input_ids": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ID"
          },
          "maxItems": 100,
          "uniqueItems": true
        }
      },
      "required": [
        "version",
        "session_id",
        "policy_id",
        "considered_journal_sequence",
        "coverage_ref",
        "window_input_ids"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "version": {
          "const": 2
        },
        "session_id": {
          "$ref": "#/$defs/ID"
        },
        "policy_id": {
          "$ref": "#/$defs/Digest"
        },
        "considered_journal_sequence": {
          "type": "integer",
          "minimum": 0
        },
        "coverage_ref": {
          "$ref": "#/$defs/ObjectRef"
        },
        "window_input_ids": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ID"
          },
          "maxItems": 100,
          "uniqueItems": true
        },
        "previous_receipt_ref": {
          "anyOf": [
            {
              "$ref": "#/$defs/ObjectRef"
            },
            {
              "type": "null"
            }
          ]
        }
      },
      "required": [
        "version",
        "session_id",
        "policy_id",
        "considered_journal_sequence",
        "coverage_ref",
        "window_input_ids",
        "previous_receipt_ref"
      ],
      "additionalProperties": false
    }
  ]
}
```
