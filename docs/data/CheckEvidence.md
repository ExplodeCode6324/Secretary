# CheckEvidence

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/CheckEvidence)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

```json
{
  "anyOf": [
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "artifact"
        },
        "artifact_id": {
          "$ref": "#/$defs/ID"
        },
        "path": {
          "type": "string",
          "maxLength": 4096,
          "minLength": 1,
          "pattern": "\\S"
        },
        "content_version": {
          "type": "string",
          "pattern": "^[a-f0-9]{64}$"
        },
        "bytes": {
          "type": "string",
          "pattern": "^(0|[1-9][0-9]{0,15})$"
        }
      },
      "required": [
        "kind",
        "artifact_id",
        "path",
        "content_version",
        "bytes"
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
        "content_version": {
          "type": "string",
          "pattern": "^[a-f0-9]{64}$"
        },
        "bytes": {
          "type": "string",
          "pattern": "^(0|[1-9][0-9]{0,15})$"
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
        "content_version",
        "bytes"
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
        },
        "parameters_version": {
          "type": "string",
          "pattern": "^[a-f0-9]{64}$"
        },
        "state": {
          "type": "string",
          "maxLength": 96,
          "pattern": "^[A-Z][A-Z0-9_]*$"
        },
        "content_version": {
          "type": "string",
          "pattern": "^[a-f0-9]{64}$"
        },
        "bytes": {
          "type": "string",
          "pattern": "^(0|[1-9][0-9]{0,15})$"
        }
      },
      "required": [
        "kind",
        "operation_id",
        "parameters_version",
        "state"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "rfc_page"
        },
        "source": {
          "const": "EXTERNAL"
        },
        "url": {
          "type": "string",
          "pattern": "^https://datatracker\\.ietf\\.org/doc/html/rfc[1-9][0-9]{0,8}$"
        },
        "operation_id": {
          "$ref": "#/$defs/ID"
        },
        "event_id": {
          "$ref": "#/$defs/ID"
        },
        "search_operation_id": {
          "$ref": "#/$defs/ID"
        },
        "extractor": {
          "const": "rfc-pre-v1"
        },
        "content_version": {
          "type": "string",
          "pattern": "^[a-f0-9]{64}$"
        },
        "bytes": {
          "type": "string",
          "pattern": "^(0|[1-9][0-9]{0,15})$"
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
        },
        "offset": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "end_offset": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "kind",
        "source",
        "url",
        "operation_id",
        "event_id",
        "search_operation_id",
        "extractor",
        "content_version",
        "bytes"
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
        "artifact_id": {
          "$ref": "#/$defs/ID"
        },
        "path": {
          "type": "string",
          "maxLength": 4096,
          "minLength": 1,
          "pattern": "\\S"
        },
        "content_version": {
          "type": "string",
          "pattern": "^[a-f0-9]{64}$"
        },
        "bytes": {
          "type": "string",
          "pattern": "^(0|[1-9][0-9]{0,15})$"
        }
      },
      "required": [
        "kind",
        "artifact_id",
        "path",
        "content_version",
        "bytes"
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
        "content_version": {
          "type": "string",
          "pattern": "^[a-f0-9]{64}$"
        },
        "bytes": {
          "type": "string",
          "pattern": "^(0|[1-9][0-9]{0,15})$"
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
        "content_version",
        "bytes"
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
        },
        "parameters_version": {
          "type": "string",
          "pattern": "^[a-f0-9]{64}$"
        },
        "state": {
          "type": "string",
          "maxLength": 96,
          "pattern": "^[A-Z][A-Z0-9_]*$"
        },
        "content_version": {
          "type": "string",
          "pattern": "^[a-f0-9]{64}$"
        },
        "bytes": {
          "type": "string",
          "pattern": "^(0|[1-9][0-9]{0,15})$"
        }
      },
      "required": [
        "kind",
        "operation_id",
        "parameters_version",
        "state"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "rfc_page"
        },
        "source": {
          "const": "EXTERNAL"
        },
        "url": {
          "type": "string",
          "pattern": "^https://datatracker\\.ietf\\.org/doc/html/rfc[1-9][0-9]{0,8}$"
        },
        "operation_id": {
          "$ref": "#/$defs/ID"
        },
        "event_id": {
          "$ref": "#/$defs/ID"
        },
        "search_operation_id": {
          "$ref": "#/$defs/ID"
        },
        "extractor": {
          "const": "rfc-pre-v1"
        },
        "content_version": {
          "type": "string",
          "pattern": "^[a-f0-9]{64}$"
        },
        "bytes": {
          "type": "string",
          "pattern": "^(0|[1-9][0-9]{0,15})$"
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
        },
        "offset": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "end_offset": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "kind",
        "source",
        "url",
        "operation_id",
        "event_id",
        "search_operation_id",
        "extractor",
        "content_version",
        "bytes"
      ],
      "additionalProperties": false
    }
  ]
}
```
