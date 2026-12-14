# InputCoverageSnapshot

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/InputCoverageSnapshot)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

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
        "journal_sequence": {
          "type": "integer",
          "minimum": 0
        },
        "journal_digest": {
          "$ref": "#/$defs/Digest"
        },
        "settings_application_id": {
          "$ref": "#/$defs/ID"
        }
      },
      "required": [
        "version",
        "session_id",
        "journal_sequence",
        "journal_digest"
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
        "journal_sequence": {
          "type": "integer",
          "minimum": 0
        },
        "journal_digest": {
          "$ref": "#/$defs/Digest"
        },
        "cycle_proof_refs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ObjectRef"
          }
        }
      },
      "required": [
        "version",
        "session_id",
        "journal_sequence",
        "journal_digest",
        "cycle_proof_refs"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "version": {
          "const": 3
        },
        "session_id": {
          "$ref": "#/$defs/ID"
        },
        "journal_sequence": {
          "type": "integer",
          "minimum": 0
        },
        "journal_digest": {
          "$ref": "#/$defs/Digest"
        },
        "cycle_proof_refs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ObjectRef"
          }
        },
        "environment_input_ids": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ID"
          },
          "minItems": 1,
          "uniqueItems": true
        }
      },
      "required": [
        "version",
        "session_id",
        "journal_sequence",
        "journal_digest",
        "cycle_proof_refs",
        "environment_input_ids"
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
        "journal_sequence": {
          "type": "integer",
          "minimum": 0
        },
        "journal_digest": {
          "$ref": "#/$defs/Digest"
        },
        "settings_application_id": {
          "$ref": "#/$defs/ID"
        }
      },
      "required": [
        "version",
        "session_id",
        "journal_sequence",
        "journal_digest"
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
        "journal_sequence": {
          "type": "integer",
          "minimum": 0
        },
        "journal_digest": {
          "$ref": "#/$defs/Digest"
        },
        "cycle_proof_refs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ObjectRef"
          }
        }
      },
      "required": [
        "version",
        "session_id",
        "journal_sequence",
        "journal_digest",
        "cycle_proof_refs"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "version": {
          "const": 3
        },
        "session_id": {
          "$ref": "#/$defs/ID"
        },
        "journal_sequence": {
          "type": "integer",
          "minimum": 0
        },
        "journal_digest": {
          "$ref": "#/$defs/Digest"
        },
        "cycle_proof_refs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ObjectRef"
          }
        },
        "environment_input_ids": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ID"
          },
          "minItems": 1,
          "uniqueItems": true
        }
      },
      "required": [
        "version",
        "session_id",
        "journal_sequence",
        "journal_digest",
        "cycle_proof_refs",
        "environment_input_ids"
      ],
      "additionalProperties": false
    }
  ]
}
```
