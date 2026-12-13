# EvidencePointer

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/EvidencePointer)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

```json
{
  "anyOf": [
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "artifact"
        },
        "path": {
          "type": "string",
          "maxLength": 4096,
          "minLength": 1,
          "pattern": "\\S"
        }
      },
      "required": [
        "kind",
        "path"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "material"
        },
        "material": {
          "type": "string",
          "pattern": "^M[1-9][0-9]{0,8}$"
        },
        "start": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "end": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "kind",
        "material",
        "start",
        "end"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "operation"
        },
        "operation_id": {
          "$ref": "#/$defs/ID"
        }
      },
      "required": [
        "kind",
        "operation_id"
      ],
      "additionalProperties": false
    }
  ]
}
```

## 组合约束

```json
{
  "anyOf": [
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "artifact"
        },
        "path": {
          "type": "string",
          "maxLength": 4096,
          "minLength": 1,
          "pattern": "\\S"
        }
      },
      "required": [
        "kind",
        "path"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "material"
        },
        "material": {
          "type": "string",
          "pattern": "^M[1-9][0-9]{0,8}$"
        },
        "start": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "end": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "kind",
        "material",
        "start",
        "end"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "operation"
        },
        "operation_id": {
          "$ref": "#/$defs/ID"
        }
      },
      "required": [
        "kind",
        "operation_id"
      ],
      "additionalProperties": false
    }
  ]
}
```
