# PostgreSQL 数据库参考

WorldEntity、WorldAssertion 与 WorldGenesis 权威持久化在本地 journal 与 CAS 中。PostgreSQL 仅承载可重建的 `mem` 日志检索索引；下方的 `wm` 表为保留的历史只读归档结构。

现行初始化脚本为 [memory_search.sql](../src/schema/memory_search.sql)，由 `World.initializeMemorySearchSchema` 调用，不会新建或修改 `wm` 表。旧库迁移在单个只读 `REPEATABLE READ` 快照内完成并写入单笔 journal genesis 帧。

World 批次变更采用一次性精确审批，在单笔 journal 帧内完成 `AUTHORIZED → SUCCEEDED` 迁移并同步提交授权消费、事实与回执，不触发 Settings 重建或唤醒主会话。详见[World 记忆](world-memory.md)。

## 历史归档 SQL 表（wm）

以下历史表定义保留用于旧库只读导入与审计，不再作为现行 World 写入接口。

### wm.schema_version

```sql
version integer PRIMARY KEY CHECK (version > 0),
    installed_at timestamptz NOT NULL DEFAULT now()
```

### wm.entity

```sql
entity_id uuid PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('PERSON','ORGANIZATION','PROJECT','DEVICE','SERVICE','RESOURCE','GOAL')),
    display_name text NOT NULL CHECK (length(display_name)>0),
    external_key text UNIQUE,
    revision bigint NOT NULL DEFAULT 1 CHECK (revision>0),
    retired_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
```

### wm.source

```sql
source_id uuid PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('MASTER','OBSERVATION','TASK_REPORT','MODEL_INFERENCE')),
    source_key text NOT NULL UNIQUE,
    description text NOT NULL,
    retired_at timestamptz
```

### wm.predicate

```sql
predicate_key text PRIMARY KEY CHECK (predicate_key ~ '^[a-z][a-z0-9_.]+$'),
    description text NOT NULL,
    subject_kinds text[] NOT NULL CHECK (cardinality(subject_kinds)>0),
    value_type text NOT NULL CHECK (value_type IN ('STRING','NUMBER','BOOLEAN','OBJECT','ARRAY','ENTITY')),
    cardinality text NOT NULL CHECK (cardinality IN ('SINGLE','MULTI')),
    unit text,
    value_schema jsonb NOT NULL CHECK (jsonb_typeof(value_schema)='object'),
    definition_revision bigint NOT NULL DEFAULT 1 CHECK (definition_revision>0)
```

### wm.fact_slot

```sql
slot_id uuid PRIMARY KEY,
    subject_id uuid NOT NULL REFERENCES wm.entity(entity_id),
    predicate_key text NOT NULL REFERENCES wm.predicate(predicate_key),
    scope_key text NOT NULL DEFAULT '',
    revision bigint NOT NULL DEFAULT 0 CHECK (revision>=0),
    UNIQUE(subject_id,predicate_key,scope_key)
```

### wm.change_receipt

```sql
change_id uuid PRIMARY KEY,
    request_id uuid NOT NULL UNIQUE,
    request_hash text NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    outcome text NOT NULL CHECK (outcome IN ('APPLIED','CONFLICT','REJECTED')),
    result jsonb NOT NULL CHECK (jsonb_typeof(result)='object'),
    committed_at timestamptz NOT NULL DEFAULT now()
```

### wm.assertion

```sql
assertion_id uuid PRIMARY KEY,
    slot_id uuid NOT NULL REFERENCES wm.fact_slot(slot_id),
    slot_revision bigint NOT NULL CHECK (slot_revision>0),
    source_id uuid NOT NULL REFERENCES wm.source(source_id),
    change_id uuid NOT NULL REFERENCES wm.change_receipt(change_id) DEFERRABLE INITIALLY DEFERRED,
    value jsonb,
    object_entity_id uuid REFERENCES wm.entity(entity_id),
    epistemic text NOT NULL CHECK (epistemic IN ('OBSERVED','REPORTED','INFERRED','UNRESOLVED')),
    observed_at timestamptz,
    received_at timestamptz NOT NULL,
    valid_from timestamptz NOT NULL,
    valid_to timestamptz,
    fresh_until timestamptz,
    scope_description text NOT NULL CHECK (length(scope_description)>0),
    replaces_assertion_id uuid,
    UNIQUE(assertion_id,slot_id),
    UNIQUE(slot_id,slot_revision),
    FOREIGN KEY(replaces_assertion_id,slot_id) REFERENCES wm.assertion(assertion_id,slot_id),
    CHECK ((value IS NOT NULL AND value <> 'null'::jsonb AND object_entity_id IS NULL)
        OR (value IS NULL AND object_entity_id IS NOT NULL)),
    CHECK (valid_to IS NULL OR valid_to>valid_from),
    CHECK (fresh_until IS NULL OR fresh_until>=valid_from),
    CHECK (epistemic<>'OBSERVED' OR observed_at IS NOT NULL),
    CHECK (replaces_assertion_id IS NULL OR replaces_assertion_id<>assertion_id)
```

### wm.assertion_state

```sql
assertion_id uuid PRIMARY KEY,
    slot_id uuid NOT NULL,
    status text NOT NULL CHECK (status IN ('ACTIVE','SUPPORTING','CONTESTED','RETRACTED','SUPERSEDED')),
    revision bigint NOT NULL DEFAULT 1 CHECK (revision>0),
    changed_by uuid NOT NULL REFERENCES wm.change_receipt(change_id) DEFERRABLE INITIALLY DEFERRED,
    changed_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY(assertion_id,slot_id) REFERENCES wm.assertion(assertion_id,slot_id)
```

### wm.evidence

```sql
evidence_id uuid PRIMARY KEY,
    log_event_id uuid NOT NULL,
    object_path text NOT NULL CHECK (object_path !~ '(^/|(^|/)\.\.(/|$))'),
    sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    media_type text NOT NULL,
    byte_count bigint NOT NULL CHECK (byte_count>=0),
    UNIQUE(log_event_id,sha256)
```

### wm.assertion_evidence

```sql
assertion_id uuid NOT NULL REFERENCES wm.assertion(assertion_id),
    evidence_id uuid NOT NULL REFERENCES wm.evidence(evidence_id),
    PRIMARY KEY(assertion_id,evidence_id)
```

### wm.conflict

```sql
conflict_id uuid PRIMARY KEY,
    slot_id uuid NOT NULL REFERENCES wm.fact_slot(slot_id),
    status text NOT NULL CHECK (status IN ('OPEN','RESOLVED')),
    opened_by uuid NOT NULL REFERENCES wm.change_receipt(change_id) DEFERRABLE INITIALLY DEFERRED,
    resolved_by uuid REFERENCES wm.change_receipt(change_id) DEFERRABLE INITIALLY DEFERRED,
    resolution_note text,
    UNIQUE(conflict_id,slot_id),
    CHECK ((status='OPEN' AND resolved_by IS NULL AND resolution_note IS NULL)
       OR (status='RESOLVED' AND resolved_by IS NOT NULL AND resolution_note IS NOT NULL AND length(resolution_note)>0))
```

### wm.conflict_member

```sql
conflict_id uuid NOT NULL,
    slot_id uuid NOT NULL,
    assertion_id uuid NOT NULL,
    PRIMARY KEY(conflict_id,assertion_id),
    FOREIGN KEY(conflict_id,slot_id) REFERENCES wm.conflict(conflict_id,slot_id),
    FOREIGN KEY(assertion_id,slot_id) REFERENCES wm.assertion(assertion_id,slot_id)
```

### wm.audit_outbox

```sql
event_id uuid PRIMARY KEY,
    change_id uuid NOT NULL UNIQUE REFERENCES wm.change_receipt(change_id),
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object'),
    created_at timestamptz NOT NULL DEFAULT now(),
    exported_journal_txn uuid,
    exported_at timestamptz,
    CHECK ((exported_journal_txn IS NULL)=(exported_at IS NULL))
```

### wm.settings_batch_receipt

```sql
application_id uuid PRIMARY KEY,
    request_hash text NOT NULL,
    result jsonb NOT NULL,
    committed_at timestamptz NOT NULL DEFAULT now()
```

## 现行日志检索表（mem）

`mem.document` 保存原文、独立 Task 摘要及各自的规范化文本。原件身份与关联用于去除重复 Task 投影并处理撤回。`mem.chunk` 保留分块投影。`mem.unavailable` 记录缺失、退役、格式受限等覆盖空洞。`mem.checkpoint` 绑定数据域、策略版本与 journal 摘要。这些表均可从 journal/CAS 重建。

策略 3 在 `input.handled` 事务的水位索引同域已核验的普通 HOST 文本，保留 `input.accepted` 原事件的身份与顺序。旧索引从 journal/CAS 重建。字面模式继续使用转义的 `ILIKE`，词法模式使用 NFKC、词项覆盖、中文双字和无歧义别名。搜索在一个只读 `REPEATABLE READ` 事务内捕获检查点和结果，再按当前权威复核命中。排序使用整篇正文，支持分块相距较远的匹配。检索片段的偏移指向原始字段，Task 摘要命中用 `read_offset` 回读原件。

现有索引通过幂等初始化，并在策略或覆盖不匹配时重建。查询报告实际读取的索引水位、来源上界及不完整状态。PostgreSQL 故障时仍可确定性列举和读取 World 与 Log 原件。退役、撤回、不可读或派生内容按来源合同处理。

```sql
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE SCHEMA IF NOT EXISTS mem;
CREATE TABLE IF NOT EXISTS mem.document (
    source_id text NOT NULL,
    event_id uuid NOT NULL,
    log_sequence bigint NOT NULL,
    occurred_at timestamptz NOT NULL,
    kind text NOT NULL CHECK (kind IN ('input','reply','task','notification')),
    session_id uuid,
    scope_id uuid,
    task_id uuid,
    body_hash text NOT NULL,
    PRIMARY KEY (source_id,event_id)
);
-- Rebuildable policy-2 content; full-body trigrams permit distant-term matches.
ALTER TABLE mem.document ADD COLUMN IF NOT EXISTS body text NOT NULL DEFAULT '';
ALTER TABLE mem.document ADD COLUMN IF NOT EXISTS summary text NOT NULL DEFAULT '';
ALTER TABLE mem.document ADD COLUMN IF NOT EXISTS normalized_body text NOT NULL DEFAULT '';
ALTER TABLE mem.document ADD COLUMN IF NOT EXISTS normalized_summary text NOT NULL DEFAULT '';
ALTER TABLE mem.document ADD COLUMN IF NOT EXISTS canonical_id text NOT NULL DEFAULT '';
ALTER TABLE mem.document ADD COLUMN IF NOT EXISTS original_event_ids uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE mem.document ADD COLUMN IF NOT EXISTS journal_sequence bigint NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS document_body_trgm ON mem.document USING gin (body gin_trgm_ops);
CREATE INDEX IF NOT EXISTS document_normalized_trgm ON mem.document USING gin (normalized_body gin_trgm_ops);
CREATE INDEX IF NOT EXISTS document_summary_trgm ON mem.document USING gin (summary gin_trgm_ops);
CREATE INDEX IF NOT EXISTS document_normalized_summary_trgm ON mem.document USING gin (normalized_summary gin_trgm_ops);
CREATE INDEX IF NOT EXISTS document_originals ON mem.document USING gin (original_event_ids);
CREATE TABLE IF NOT EXISTS mem.unavailable (
    source_id text NOT NULL, event_id uuid NOT NULL,
    journal_sequence bigint NOT NULL, occurred_at timestamptz NOT NULL,
    kind text, scope_id uuid, task_id uuid, session_id uuid, status text NOT NULL,
    PRIMARY KEY (source_id,event_id)
);
CREATE TABLE IF NOT EXISTS mem.chunk (
    source_id text NOT NULL,
    event_id uuid NOT NULL,
    chunk_index integer NOT NULL,
    body_offset integer NOT NULL,
    body text NOT NULL,
    PRIMARY KEY (source_id,event_id,chunk_index),
    FOREIGN KEY (source_id,event_id) REFERENCES mem.document ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS chunk_body_trgm ON mem.chunk USING gin (body gin_trgm_ops);
CREATE INDEX IF NOT EXISTS document_time ON mem.document (occurred_at DESC,event_id DESC);
CREATE INDEX IF NOT EXISTS document_scope ON mem.document (scope_id,occurred_at DESC);
CREATE INDEX IF NOT EXISTS document_task ON mem.document (task_id,occurred_at DESC);
CREATE INDEX IF NOT EXISTS document_kind ON mem.document (kind,occurred_at DESC);
CREATE TABLE IF NOT EXISTS mem.checkpoint (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    source_id text NOT NULL,
    policy_version integer NOT NULL,
    journal_sequence bigint NOT NULL,
    journal_digest text NOT NULL,
    document_count bigint NOT NULL,
    chunk_count bigint NOT NULL
);
COMMIT;
```
