# AcceptanceCheck

当前运行契约中的结构或共享类型。

来源：[contracts.schema.json](../../src/contracts/contracts.schema.json#/$defs/AcceptanceCheck)。此页自动生成，描述内部合同；客户端使用 [API v1 DTO](../api/v1/README.md)。行为说明见 [数据模型](../data-model.md)。

```json
{
  "anyOf": [
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "artifact_exists"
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
          "const": "text_contains"
        },
        "path": {
          "type": "string",
          "maxLength": 4096,
          "minLength": 1,
          "pattern": "\\S"
        },
        "text": {
          "type": "string",
          "maxLength": 2048,
          "minLength": 1,
          "pattern": "\\S"
        }
      },
      "required": [
        "kind",
        "path",
        "text"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "json_object"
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
          "const": "json_field"
        },
        "path": {
          "type": "string",
          "maxLength": 4096,
          "minLength": 1,
          "pattern": "\\S"
        },
        "field": {
          "type": "string",
          "maxLength": 256,
          "minLength": 1,
          "pattern": "\\S"
        }
      },
      "required": [
        "kind",
        "path",
        "field"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "json_equals"
        },
        "path": {
          "type": "string",
          "maxLength": 4096,
          "minLength": 1,
          "pattern": "\\S"
        },
        "field": {
          "type": "string",
          "maxLength": 256,
          "minLength": 1,
          "pattern": "\\S"
        },
        "value": {
          "anyOf": [
            {
              "type": "string",
              "maxLength": 2048
            },
            {
              "type": "number",
              "minimum": -9007199254740991,
              "maximum": 9007199254740991
            },
            {
              "type": "boolean"
            },
            {
              "type": "null"
            }
          ]
        }
      },
      "required": [
        "kind",
        "path",
        "field",
        "value"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "material_contains"
        },
        "material": {
          "type": "string",
          "pattern": "^M[1-9][0-9]{0,8}$"
        },
        "text": {
          "type": "string",
          "maxLength": 2048,
          "minLength": 1,
          "pattern": "\\S"
        }
      },
      "required": [
        "kind",
        "material",
        "text"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "operation_stdout"
        },
        "command": {
          "type": "string",
          "maxLength": 2048,
          "minLength": 1,
          "pattern": "\\S"
        },
        "stdout": {
          "type": "string",
          "maxLength": 2048,
          "minLength": 1,
          "pattern": "\\S"
        },
        "timeout": {
          "type": "number",
          "minimum": 0.1,
          "maximum": 3600
        }
      },
      "required": [
        "kind",
        "command",
        "stdout"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "rfc_page_contains"
        },
        "query": {
          "type": "string",
          "minLength": 1,
          "maxLength": 80,
          "pattern": "^ *[A-Za-z][A-Za-z0-9 ]*$"
        },
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 256,
          "pattern": "\\S"
        }
      },
      "required": [
        "kind",
        "query",
        "text"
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
          "const": "artifact_exists"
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
          "const": "text_contains"
        },
        "path": {
          "type": "string",
          "maxLength": 4096,
          "minLength": 1,
          "pattern": "\\S"
        },
        "text": {
          "type": "string",
          "maxLength": 2048,
          "minLength": 1,
          "pattern": "\\S"
        }
      },
      "required": [
        "kind",
        "path",
        "text"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "json_object"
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
          "const": "json_field"
        },
        "path": {
          "type": "string",
          "maxLength": 4096,
          "minLength": 1,
          "pattern": "\\S"
        },
        "field": {
          "type": "string",
          "maxLength": 256,
          "minLength": 1,
          "pattern": "\\S"
        }
      },
      "required": [
        "kind",
        "path",
        "field"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "json_equals"
        },
        "path": {
          "type": "string",
          "maxLength": 4096,
          "minLength": 1,
          "pattern": "\\S"
        },
        "field": {
          "type": "string",
          "maxLength": 256,
          "minLength": 1,
          "pattern": "\\S"
        },
        "value": {
          "anyOf": [
            {
              "type": "string",
              "maxLength": 2048
            },
            {
              "type": "number",
              "minimum": -9007199254740991,
              "maximum": 9007199254740991
            },
            {
              "type": "boolean"
            },
            {
              "type": "null"
            }
          ]
        }
      },
      "required": [
        "kind",
        "path",
        "field",
        "value"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "material_contains"
        },
        "material": {
          "type": "string",
          "pattern": "^M[1-9][0-9]{0,8}$"
        },
        "text": {
          "type": "string",
          "maxLength": 2048,
          "minLength": 1,
          "pattern": "\\S"
        }
      },
      "required": [
        "kind",
        "material",
        "text"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "operation_stdout"
        },
        "command": {
          "type": "string",
          "maxLength": 2048,
          "minLength": 1,
          "pattern": "\\S"
        },
        "stdout": {
          "type": "string",
          "maxLength": 2048,
          "minLength": 1,
          "pattern": "\\S"
        },
        "timeout": {
          "type": "number",
          "minimum": 0.1,
          "maximum": 3600
        }
      },
      "required": [
        "kind",
        "command",
        "stdout"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "const": "rfc_page_contains"
        },
        "query": {
          "type": "string",
          "minLength": 1,
          "maxLength": 80,
          "pattern": "^ *[A-Za-z][A-Za-z0-9 ]*$"
        },
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 256,
          "pattern": "\\S"
        }
      },
      "required": [
        "kind",
        "query",
        "text"
      ],
      "additionalProperties": false
    }
  ]
}
```
