/* Generated from docs/api/v1/schema.json. Do not hand-edit. */

/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ApiV1".
 */
export type ApiV1 =
  | Core
  | Assistant
  | Receipt
  | Error
  | Envelope
  | SyncCursor
  | SyncChange
  | SyncTransaction
  | SyncPage
  | PresentedCommand
  | NotificationContent
  | Notification
  | NotificationPage
  | FailureDetail
  | GuidanceCommand
  | Guidance
  | GuidancePage
  | DiagnosticsRecall
  | DiagnosticsAlignment;
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Json".
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | unknown[]
  | {
      [k: string]: unknown;
    };
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "SyncChange".
 */
export type SyncChange =
  | {
      kind: "record";
      resource_type: string;
      resource_id: string;
      revision: string;
    }
  | {
      kind: "invalidate";
      resource_type: string;
      query: string;
    };
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Revision".
 */
export type Revision = string;
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskMode".
 */
export type TaskMode = "default" | "strict";
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskModeSource".
 */
export type TaskModeSource =
  | "DEFAULT_NORMALIZED"
  | "MASTER_EXPLICIT"
  | "MAIN_DERIVED"
  | "LEGACY_NORMALIZED";
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DecisionKind".
 */
export type DecisionKind =
  | "INFO_REQUIRED"
  | "EXTERNAL_CONDITION"
  | "GUIDANCE_CONFLICT"
  | "MASTER_DECISION";
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WaitingKind".
 */
export type WaitingKind =
  "NONE" | "DECISION" | "AUTHORIZATION" | "UNKNOWN_EFFECT";
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "MessageCommand".
 */
export type MessageCommand = {
  [k: string]: unknown;
};
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "AcceptanceCheck".
 */
export type AcceptanceCheck =
  | {
      kind: "artifact_exists";
      path: string;
    }
  | {
      kind: "text_contains";
      path: string;
      text: string;
    }
  | {
      kind: "json_object";
      path: string;
    }
  | {
      kind: "json_field";
      path: string;
      field: string;
    }
  | {
      kind: "json_equals";
      path: string;
      field: string;
      value: string | number | boolean | null;
    }
  | {
      kind: "material_contains";
      material: string;
      text: string;
    }
  | {
      kind: "operation_stdout";
      command: string;
      stdout: string;
      timeout?: number;
    }
  | {
      kind: "rfc_page_contains";
      query: string;
      text: string;
    };
/**
 * @minItems 1
 * @maxItems 100
 *
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "AcceptanceChecks".
 */
export type AcceptanceChecks = CriterionChecks[];
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldEdit".
 */
export type WorldEdit = {
  [k: string]: unknown;
} & {
  kind: "FACT" | "ENTITY";
  expected_revision: string;
  entity_kind?:
    | "PERSON"
    | "ORGANIZATION"
    | "PROJECT"
    | "DEVICE"
    | "SERVICE"
    | "RESOURCE"
    | "GOAL";
  display_name?: string;
  external_key?: string | null;
  retire?: boolean;
  mode?: "ASSERT" | "CORRECT" | "RETRACT";
  predicate_key?: string;
  scope_key?: string;
  value?: unknown;
  resolution_note?: string | null;
  /**
   * 宿主产生的 UUID；模型不可冒充宿主或 Master 身份。
   */
  entity_id?: string;
  /**
   * 宿主产生的 UUID；模型不可冒充宿主或 Master 身份。
   */
  subject_id?: string;
  /**
   * 宿主产生的 UUID；模型不可冒充宿主或 Master 身份。
   */
  assertion_id?: string;
  object_entity_id?: string | null;
  resolve_conflict_id?: string | null;
  /**
   * UTC RFC3339；时区意图在 Trigger.timezone 另存。
   */
  valid_from?: string;
  valid_to?: string | null;
  fresh_until?: string | null;
  /**
   * 实体别名；缺省时保留已有值，空数组清空。
   *
   * @maxItems 20
   */
  aliases?: string[];
};
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ID".
 */
export type ID = string;
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "EvidencePointer".
 */
export type EvidencePointer =
  | {
      kind: "artifact";
      path: string;
    }
  | {
      kind: "material";
      material: string;
      start: number;
      end: number;
    }
  | {
      kind: "operation";
      operation_id: ID;
    };
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "CheckEvidence".
 */
export type CheckEvidence =
  | {
      kind: "artifact";
      artifact_id: ID;
      path: string;
      content_version: string;
      bytes: string;
    }
  | {
      kind: "material";
      material: string;
      content_version: string;
      bytes: string;
      start?: number;
      end?: number;
    }
  | {
      kind: "operation";
      operation_id: ID;
      parameters_version: string;
      state: string;
      content_version?: string;
      bytes?: string;
    }
  | {
      kind: "rfc_page";
      source: "EXTERNAL";
      url: string;
      operation_id: ID;
      event_id: ID;
      search_operation_id: ID;
      extractor: "rfc-pre-v1";
      content_version: string;
      bytes: string;
      start?: number;
      end?: number;
      offset?: number;
      end_offset?: number;
    };
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Time".
 */
export type Time = string;
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TimelineItem".
 */
export type TimelineItem =
  | Message
  | {
      id: string;
      kind: "activity";
      revision: Revision;
      activity: Activity;
      [k: string]: unknown;
    };
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "OperationDetail".
 */
export type OperationDetail = Operation & {
  display: OperationDisplay;
  [k: string]: unknown;
};
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskBrowserRow".
 */
export type TaskBrowserRow =
  | {
      id: string;
      kind: "group";
      group: TaskBrowserGroup;
    }
  | {
      id: string;
      kind: "task";
      task: TaskBrowserTask;
    };
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "AttentionResponse".
 */
export type AttentionResponse = Attention | MasterAttention;
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldClaimKind".
 */
export type WorldClaimKind =
  | "DIRECT_STATEMENT"
  | "EXPLICIT_CORRECTION"
  | "EXPLICIT_RETRACTION"
  | "INFERENCE"
  | "THIRD_PARTY_REPORT"
  | "AUTHORIZED_THIRD_PARTY";
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "MaintenanceControlCommand".
 */
export type MaintenanceControlCommand =
  CycleControlCommand | AlignmentRetryCommand | ModelCallAbandonCommand;
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "AlignmentRetryCommand".
 */
export type AlignmentRetryCommand =
  | {
      request_id: string;
      action: "retry_alignment";
      alignment_job_id: string;
      expected_job_revision: number;
      call_id: string;
      expected_call_revision: number;
      request_sha256: string;
      payload_event_id: string;
      payload_sha256: string;
      http_status: 402;
      rejection_body: string;
      rejection_sha256: string;
      note: string;
    }
  | {
      request_id: string;
      action: "retry_alignment";
      alignment_job_id: string;
      expected_job_revision: number;
      note: string;
      mode: "reconcile_interruption";
      call_id: string;
      expected_call_revision: number;
      request_sha256: string;
      acknowledge_unresolved_debit: true;
      payload_event_id: string | null;
      payload_sha256: string | null;
    }
  | {
      request_id: string;
      action: "retry_alignment";
      alignment_job_id: string;
      expected_job_revision: number;
      note: string;
      mode: "resume_saved";
      call_id: string;
      expected_call_revision: number;
      request_sha256: string;
      response_sha256: string;
    }
  | {
      request_id: string;
      action: "retry_alignment";
      alignment_job_id: string;
      expected_job_revision: number;
      note: string;
      mode: "retry_local";
    };

export interface ApiV1Definitions {}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Core".
 */
export interface Core {
  api_version: "1";
  data_domain_id: string;
  owner_id: string;
  instance_id: string;
  session_id: string;
  state: string;
  mode: string;
  capabilities: {
    [k: string]: Capability | AttachmentCapability | DiagnosticsCapability;
  };
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Capability".
 */
export interface Capability {
  state:
    | "supported"
    | "not_supported"
    | "not_configured"
    | "temporarily_unavailable";
  allowed: boolean;
  reason: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "AttachmentCapability".
 */
export interface AttachmentCapability {
  state: "supported" | "not_supported" | "not_configured";
  allowed: boolean;
  reason: string | null;
  formats?: ("image/png" | "image/jpeg")[];
  limits?: {
    [k: string]: string | number;
  };
  import_allowed?: boolean;
  reserved_bytes?: string;
  import_count?: number;
  residency_policy?: "attachment-residency-v1";
  handled_image_loops?: 0;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsCapability".
 */
export interface DiagnosticsCapability {
  state: "supported";
  allowed: true;
  reason: null;
  diagnostics_schema_version: "4";
  capability_version: 4;
  alignment_capability_version: 1;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Assistant".
 */
export interface Assistant {
  name: string;
  actor_id: "assistant";
  revision: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Receipt".
 */
export interface Receipt {
  request_id: string;
  command: string;
  acceptance: "ACCEPTED";
  state: "ACCEPTED" | "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "UNKNOWN";
  revision: string;
  resource_ids: ResourceLink[];
  error_code: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ResourceLink".
 */
export interface ResourceLink {
  type: string;
  id: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Error".
 */
export interface Error {
  code: string;
  message: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Envelope".
 */
export interface Envelope {
  api_version: "1";
  data: Json;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "SyncCursor".
 */
export interface SyncCursor {
  cursor: string;
  sequence: string;
  instance_id: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "SyncTransaction".
 */
export interface SyncTransaction {
  cursor: string;
  changes: SyncChange[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "SyncPage".
 */
export interface SyncPage {
  transactions: SyncTransaction[];
  next_cursor: string;
  has_more: boolean;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "PresentedCommand".
 */
export interface PresentedCommand {
  request_id: string;
  client_id: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "NotificationContent".
 */
export interface NotificationContent {
  text: string;
  media_type: string;
  content_version: string;
  bytes: string;
  truncated: boolean;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Notification".
 */
export interface Notification {
  id: string;
  revision: string;
  state: "QUEUED" | "SENDING" | "SENT" | "FAILED" | "DELIVERY_UNKNOWN";
  session_id: string;
  channel: string;
  requested_at: string;
  updated_at: string;
  created_sequence: string;
  read_at: string | null;
  presented: {
    client_id: string;
    presented_at: string;
  }[];
  content: NotificationContent;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "NotificationPage".
 */
export interface NotificationPage {
  items: Notification[];
  version: string;
  next_cursor: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "FailureDetail".
 */
export interface FailureDetail {
  id: string;
  failure_key: string;
  revision: string;
  session_id: string;
  task_id: string;
  execution_id: string | null;
  result_id: string | null;
  kind: "EXECUTION" | "TASK_INIT";
  state: string;
  retention_state: string | null;
  reason: string | null;
  disposition: "UNRESOLVED" | "DISMISSED" | "REDO_SUCCEEDED";
  status: string;
  error: string | null;
  intent_id: string | null;
  input_id: string | null;
  linked_request_id: string | null;
  linked_execution_id: string | null;
  linked_result_id: string | null;
  continuation_blocker: string | null;
  redo_available: boolean;
  dismiss_available: boolean;
  main_recovery_mode:
    | "NONE"
    | "EXPLICIT_REQUIRED"
    | "NEXT_MASTER_INPUT"
    | "CAPACITY_COMPACTION_REQUIRED";
  main_recovery_message: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "GuidanceCommand".
 */
export interface GuidanceCommand {
  request_id: string;
  task_id: string;
  text: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Guidance".
 */
export interface Guidance {
  id: string;
  task_id: string;
  execution_id: string;
  source: "MASTER" | "MAIN";
  text: string;
  revision: string;
  sequence: string;
  sent_at: string;
  received_at: string | null;
  guided_at: string | null;
  disposition:
    "PENDING" | "ADOPTED" | "CONFLICT" | "CANNOT_APPLY" | "UNPROCESSED";
  reason: string | null;
  receipt: Json | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "GuidancePage".
 */
export interface GuidancePage {
  /**
   * @maxItems 100
   */
  items: Guidance[];
  next_cursor: string | null;
  version: string;
}
/**
 * Owner-only recorded recall/supplement witnesses. Queries do not search, refresh, call a model or change product state. Read/injection evidence never establishes semantic correctness. Non-owner views require id. Cursors bind the exact journal watermark and become stale on change.
 *
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsRecall".
 */
export interface DiagnosticsRecall {
  diagnostics_schema_version: "4";
  capability_version: 4;
  watermark: DiagnosticsWatermark;
  recall_capability_version: 1;
  session_id: string;
  view: "owners" | "observations" | "requests";
  status: "available" | "unavailable" | "capacity_unavailable";
  total: number;
  /**
   * @maxItems 20
   */
  items: RecallObservation[];
  next_cursor: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsWatermark".
 */
export interface DiagnosticsWatermark {
  journal_sequence: string;
  event_sequence: string;
  journal_digest: string;
  owner_epoch: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "RecallObservation".
 */
export interface RecallObservation {
  category: string;
  metadata: RecallMetadata;
  reference: RecallReference | null;
}
/**
 * Allowlisted recorded metadata only. Absent fields are unknown. Source status/current fields describe the captured read, not a new source read. Nested arrays cap at 20 and metadata_truncated marks omissions.
 *
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "RecallMetadata".
 */
export interface RecallMetadata {
  status?: string;
  source_status?: string;
  role?: string;
  facts?: string;
  logs?: string;
  source?: string;
  event_id?: string;
  fact_id?: string;
  id?: string;
  domain?: string;
  genesis?: string;
  payload_hash?: string;
  body_hash?: string;
  query_hash?: string;
  policy?: string | number;
  profile_mode?: string;
  recall_mode?: string;
  trigger?: string;
  selection_hash?: string;
  source_hash?: string;
  supplement_hash?: string;
  supplement_policy?: string;
  version?: string | number;
  mode?: string;
  as_of?: string;
  journal_digest?: string;
  filter_digest?: string;
  through_id?: string;
  after_id?: string;
  match_field?: string;
  kind?: string;
  provenance?: string;
  evidence_status?: string;
  replaces_id?: string;
  source_id?: string;
  item_id?: string;
  source_ref?: string;
  semantic_at?: string;
  text_hash?: string;
  tool_name?: string;
  session_id?: string;
  task_id?: string;
  scope_id?: string;
  from?: string;
  to?: string;
  argument_hash?: string;
  tool_call_id?: string;
  reference_status?: string;
  carrier_status?: string;
  request_status?: string;
  observation?: string;
  meaning?: string;
  reason_hash?: string;
  continuation_event_id?: string;
  contract_version?: number | null;
  revision?: number | null;
  journal_sequence?: number | null;
  world_journal_sequence?: number | null;
  indexed_journal_sequence?: number | null;
  upper_event_sequence?: number | null;
  source_upper_journal_sequence?: number | null;
  current_journal_sequence?: number | null;
  current_upper_event_sequence?: number | null;
  after_sequence?: number | null;
  through_sequence?: number | null;
  offset?: number | null;
  next_offset?: number | null;
  total_length?: number | null;
  read_offset?: number | null;
  match_offset?: number | null;
  score?: number | null;
  scanned?: number | null;
  returned?: number | null;
  count?: number | null;
  end?: number | null;
  source_end?: number | null;
  completed?: number | null;
  batch?: number | null;
  chunks?: number | null;
  hit_count?: number | null;
  read_count?: number | null;
  selected_count?: number | null;
  injected_count?: number | null;
  profile_count?: number | null;
  range_count?: number | null;
  entry_count?: number | null;
  observation_count?: number | null;
  slice_count?: number | null;
  page_count?: number | null;
  request_count?: number | null;
  policy_version?: number | null;
  segment_index?: number | null;
  effective?: boolean;
  same_revision?: boolean;
  constraint_authority?: boolean;
  derived?: boolean;
  complete?: boolean;
  partial?: boolean;
  truncated?: boolean;
  unread?: boolean;
  index_lag?: boolean;
  required?: boolean;
  injection_capacity_deferred?: boolean;
  has_more?: boolean;
  metadata_truncated?: boolean;
  /**
   * @maxItems 20
   */
  original_event_ids?: string[];
  /**
   * @maxItems 20
   */
  replaced_by_ids?: string[];
  /**
   * @maxItems 20
   */
  item_ids?: string[];
  ref?: RecallMetadata;
  current?: RecallMetadata;
  range?: RecallMetadata;
  coverage?: RecallMetadata;
  filters?: RecallMetadata;
  sources?: RecallMetadata;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "RecallReference".
 */
export interface RecallReference {
  content_version: string;
  bytes: string;
  media_type: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsAlignment".
 */
export interface DiagnosticsAlignment {
  diagnostics_schema_version: "4";
  capability_version: 4;
  watermark: DiagnosticsWatermark;
  alignment_capability_version: 1;
  session_id: string;
  view: "jobs" | "sweeps" | "findings";
  total: number;
  next_cursor: string | null;
  schedule: DiagnosticsAlignmentSchedule;
  coverage: {
    summary_covered_event_sequence: string | null;
    processing: {
      sequence: string | null;
      contiguous: boolean;
    };
    index: {
      status: "available" | "unavailable";
      search_status: string | null;
      indexed_journal_sequence: string | null;
    };
    alignment: DiagnosticsAlignmentSweep | null;
  };
  /**
   * @maxItems 20
   */
  jobs: DiagnosticsAlignmentJob[];
  /**
   * @maxItems 20
   */
  sweeps: DiagnosticsAlignmentSweep[];
  /**
   * @maxItems 20
   */
  findings: DiagnosticsAlignmentFinding[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsAlignmentSchedule".
 */
export interface DiagnosticsAlignmentSchedule {
  id: string;
  revision: number;
  updated_at: string;
  policy_id: string;
  domain: string;
  genesis: string;
  state: "active" | "not_configured";
  period_seconds: number | null;
  config_version: number;
  config_hash: string;
  effective_at: string;
  anchor_at: string | null;
  next_due_at: string | null;
  next_due_ms: string | null;
  pending: DiagnosticsAlignmentDue | null;
  owner_job_id: string | null;
  last_job_id: string | null;
  sweep_id: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsAlignmentDue".
 */
export interface DiagnosticsAlignmentDue {
  id: string;
  first_due_at: string;
  last_due_at: string;
  config_version: number;
  coalesced: number;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsAlignmentSweep".
 */
export interface DiagnosticsAlignmentSweep {
  id: string;
  revision: number;
  updated_at: string;
  policy_id: string;
  state: "IN_PROGRESS" | "COMPLETE" | "BLOCKED";
  generation: number;
  config_version: number;
  journal_sequence: string;
  journal_digest: string;
  upper_event_sequence: string;
  active_scope_ids: DiagnosticsAlignmentIds;
  active_task_ids: DiagnosticsAlignmentIds;
  next_lane: "claim" | "current-work" | "history" | "forward-check";
  cursor_ref: DiagnosticsMaintenanceRef | null;
  remaining: {
    claim: number;
    "current-work": number;
    history: number;
  } | null;
  holes_ref: DiagnosticsMaintenanceRef | null;
  hole_count: number;
  holes: {
    total: number;
    /**
     * @maxItems 20
     */
    items: {
      id: string;
      lane: "claim" | "current-work" | "history" | "forward-check";
      status: string | null;
      offset: number;
    }[];
    truncated: boolean;
  } | null;
  reviewed_count: number;
  last_job_id: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsAlignmentIds".
 */
export interface DiagnosticsAlignmentIds {
  total: number;
  /**
   * @maxItems 20
   */
  items: string[];
  truncated: boolean;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsMaintenanceRef".
 */
export interface DiagnosticsMaintenanceRef {
  content_version: string;
  bytes: string;
  media_type: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsAlignmentJob".
 */
export interface DiagnosticsAlignmentJob {
  id: string;
  revision: number;
  updated_at: string;
  policy_id: string;
  state:
    | "PENDING"
    | "READING"
    | "JUDGING"
    | "VALIDATING"
    | "COMMITTED"
    | "NO_CHANGE"
    | "STALE"
    | "FAILED";
  stage: "FREEZE" | "SELECT" | "READ" | "JUDGE" | "VALIDATE" | "PUBLISH";
  owner_epoch: string;
  due: DiagnosticsAlignmentDue;
  config_version: number;
  base_revision: number;
  sweep_id: string | null;
  lane: ("claim" | "current-work" | "history" | "forward-check") | null;
  call_id: string | null;
  selection_ref: DiagnosticsMaintenanceRef | null;
  read_ref: DiagnosticsMaintenanceRef | null;
  dependencies_ref: DiagnosticsMaintenanceRef | null;
  request_ref: DiagnosticsMaintenanceRef | null;
  result_ref: DiagnosticsMaintenanceRef | null;
  candidate_ref: DiagnosticsMaintenanceRef | null;
  publication_ref: DiagnosticsMaintenanceRef | null;
  publication: {
    journal_sequence: string;
    finding_ids: DiagnosticsAlignmentIds;
    receipt_ids: DiagnosticsAlignmentIds;
    first_later_main: DiagnosticsAlignmentMain | null;
  } | null;
  selected: {
    total: number;
    /**
     * @maxItems 20
     */
    items: DiagnosticsAlignmentSource[];
    truncated: boolean;
    finding_id: string | null;
    frozen: {
      generation: number;
      journal_sequence: string;
      journal_digest: string;
      upper_event_sequence: string;
      cursor_ref: DiagnosticsMaintenanceRef | null;
      active_scope_ids: DiagnosticsAlignmentIds;
      active_task_ids: DiagnosticsAlignmentIds;
    } | null;
  } | null;
  reads: {
    total: number;
    /**
     * @maxItems 20
     */
    items: DiagnosticsAlignmentRead[];
    truncated: boolean;
    body_count: number;
  } | null;
  judgment: {
    judged_ids: DiagnosticsAlignmentIds;
    proposal_count: number;
    requested_count: number | null;
  } | null;
  first_error: DiagnosticsAlignmentFailure | null;
  last_error: DiagnosticsAlignmentFailure | null;
  failure_fingerprint: string | null;
  no_progress_count: number;
  next_attempt_at: string | null;
  resumes: number;
  yields: number;
  replaces_id: string | null;
  replaced_by: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsAlignmentMain".
 */
export interface DiagnosticsAlignmentMain {
  journal_sequence: string;
  call_id: string;
  context_id: string;
  state: string;
  projected_consciousness_revision: number | null;
  request_ref: DiagnosticsMaintenanceRef | null;
  response_ref: DiagnosticsMaintenanceRef | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsAlignmentSource".
 */
export interface DiagnosticsAlignmentSource {
  source: "world" | "log";
  id: string | null;
  revision: number;
  journal_sequence: string;
  payload_hash: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsAlignmentRead".
 */
export interface DiagnosticsAlignmentRead {
  source: "world" | "log";
  ref: DiagnosticsAlignmentSource | null;
  status: string;
  body_hash: string | null;
  offset: number | null;
  next_offset: number | null;
  total_length: number | null;
  truncated: boolean;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsAlignmentFailure".
 */
export interface DiagnosticsAlignmentFailure {
  code: string | null;
  digest: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsAlignmentFinding".
 */
export interface DiagnosticsAlignmentFinding {
  id: string;
  revision: number;
  updated_at: string;
  policy_id: string;
  state:
    | "PENDING_FORWARD_CHECK"
    | "UNRESOLVED"
    | "ADOPTED"
    | "REJECTED"
    | "SUPERSEDED"
    | "POINTER_ONLY"
    | "NO_CHANGE";
  job_id: string;
  sweep_id: string;
  finding_key: string;
  source_refs: {
    total: number;
    /**
     * @maxItems 20
     */
    items: DiagnosticsAlignmentSource[];
    truncated: boolean;
  };
  source_sequence: string;
  quote_hash: string;
  scope_hash: string;
  provenance: string | null;
  target_kind: "item" | "commitment" | "world" | "pointer";
  target_id: string | null;
  target_revision: number | null;
  details_ref: DiagnosticsMaintenanceRef | null;
  details: {
    discovery_job_id: string | null;
    change:
      | "create"
      | "field_patch"
      | "progress"
      | "waiting"
      | "partial"
      | "complete"
      | "cancel"
      | "world"
      | "pointer"
      | "conflict"
      | "keep";
    field: ("summary" | "decisions" | "constraints" | "source_refs") | null;
    reason_hash: string;
  } | null;
  dependencies_ref: DiagnosticsMaintenanceRef | null;
  forward_ref: DiagnosticsMaintenanceRef | null;
  forward_upper_sequence: string | null;
  forward: {
    from_sequence: string;
    upper_event_sequence: string;
    journal_sequence: string;
    journal_digest: string;
    disposition: "PENDING" | "UNRESOLVED" | "SUPERSEDED" | "CONFIRMED";
    coverage_ref: DiagnosticsMaintenanceRef | null;
    coverage: {
      remaining: number;
      hole_count: number;
    } | null;
  } | null;
  next_attempt_at: string | null;
  mutation_receipt_id: string | null;
  world_receipt_ref: DiagnosticsMaintenanceRef | null;
  world: {
    batch_id: string;
    operation_id: string;
    authorization_id: string | null;
    status:
      "COMMITTED" | "PENDING" | "APPROVED" | "EXPIRED" | "FAILED" | "REJECTED";
  } | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ExternalSession".
 */
export interface ExternalSession {
  adapter: string;
  session_id: string;
  resume_command?: string | null;
  cwd?: string | null;
  resumable: boolean;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "EmptyCommand".
 */
export interface EmptyCommand {
  request_id: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ProfileCommand".
 */
export interface ProfileCommand {
  request_id: string;
  name: string;
  expected_revision: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ClientCommand".
 */
export interface ClientCommand {
  request_id: string;
  name: string;
  client_id?: string;
  instance_id?: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskCommand".
 */
export interface TaskCommand {
  request_id: string;
  goal: string;
  reuse_task_id?: string;
  parent_execution_id?: string;
  program_id?: string;
  at?: string;
  interval_seconds?: number;
  deadline?: string;
  /**
   * @maxItems 100
   */
  materials?: string[];
  /**
   * @maxItems 100
   */
  constraints?: string[];
  /**
   * @maxItems 100
   */
  acceptance?: string[];
  /**
   * @maxItems 100
   */
  preconditions?: {
    /**
     * 宿主产生的 UUID；模型不可冒充宿主或 Master 身份。
     */
    condition_id: string;
    kind: "DEVICE_AVAILABLE" | "EXECUTION_SUCCEEDED" | "RESOURCE_PRESENT";
    /**
     * 登记设备/资源标识或 execution UUID
     */
    target: string;
    required_revision: string | null;
  }[];
  scope_id?: string | null;
  title_candidate?: string | null;
  task_mode?: TaskMode | null;
  acceptance_checks?: AcceptanceChecks;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "CriterionChecks".
 */
export interface CriterionChecks {
  id: string;
  coverage?: "full" | "partial";
  /**
   * @minItems 1
   * @maxItems 8
   */
  checks: AcceptanceCheck[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskModeCommand".
 */
export interface TaskModeCommand {
  request_id: string;
  task_mode: TaskMode;
  expected_revision: Revision | number;
  reason?: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "AnswerCommand".
 */
export interface AnswerCommand {
  request_id: string;
  answer: Json;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ApprovalCommand".
 */
export interface ApprovalCommand {
  request_id: string;
  expected_revision: string;
  display_hash: string;
  decision: "APPROVE" | "REJECT" | "REVOKE";
  remember?:
    | {
        prefix_tokens: number;
        expires_at: string | null;
      }
    | {
        path_prefix: string;
        expires_at: string | null;
      };
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "RevisionCommand".
 */
export interface RevisionCommand {
  request_id: string;
  expected_revision: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DraftCommand".
 */
export interface DraftCommand {
  request_id: string;
  expected_revision: string;
  payload: {
    instructions: null | {
      content: string;
      expected_revision: string;
    };
    /**
     * @maxItems 100
     */
    edits: WorldEdit[];
    /**
     * @maxItems 0
     */
    command_ids: unknown[];
  };
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ResolveCommand".
 */
export interface ResolveCommand {
  request_id: string;
  state: "COMPLETED" | "CANCELLED";
  note: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ProgramCommand".
 */
export interface ProgramCommand {
  request_id: string;
  entrypoint: string;
  name: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "RuleCommand".
 */
export interface RuleCommand {
  request_id: string;
  action:
    | "file.write"
    | "program.run"
    | "world.change"
    | "world.record_third_party"
    | "shell.run"
    | "rfc.search"
    | "rfc.read";
  resource: string;
  parameters?: Json;
  constraints?:
    | {
        kind: "file-prefix";
      }
    | {
        kind: "command-prefix";
        /**
         * @minItems 1
         */
        command_prefix: string[];
      }
    | {
        kind: "program";
        program_id: string;
      }
    | {
        kind: "world-third-party";
        /**
         * @minItems 1
         */
        source_kinds: ("TASK_REPORT" | "OBSERVATION")[];
        /**
         * @minItems 1
         */
        predicates?: string[];
        /**
         * @minItems 1
         */
        subject_ids?: string[];
      };
  expires_at?: string | null;
  valid_from?: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Session".
 */
export interface Session {
  id: string;
  revision: Revision;
  state: string;
  recovery_error: string | null;
  recovery_mode:
    | "NONE"
    | "EXPLICIT_REQUIRED"
    | "NEXT_MASTER_INPUT"
    | "CAPACITY_COMPACTION_REQUIRED";
  recovery_message: string;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Source".
 */
export interface Source {
  content_version: string;
  bytes: string;
  media_type: string;
  event_ids: string[];
  locator_state: string;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskSummary".
 */
export interface TaskSummary {
  id: string;
  revision: Revision;
  state: string;
  goal: string;
  active_execution_ids: string[];
  scope_id?: string | null;
  active_executions: {
    id: string;
    state: string;
    execution_round: number;
  }[];
  latest_execution_id: string | null;
  latest_execution_state: string | null;
  pending_request_count: number;
  title: string;
  latest_execution_round: number | null;
  scope_kind?: "SHARED" | "NONE" | "DIRECTORY";
  scope_name?: string;
  workspace_info?: TaskWorkspace;
  task_mode?: TaskMode;
  task_mode_source?: TaskModeSource;
  task_mode_revision?: Revision;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskWorkspace".
 */
export interface TaskWorkspace {
  path: string;
  root_kind: "NONE" | "DIRECTORY";
  location: "CORE_HOST";
  availability: "planned" | "verified" | "unavailable";
  reason: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Result".
 */
export interface Result {
  id: string;
  revision: Revision;
  outcome: string;
  summary: string;
  limitations: string[];
  artifact_ids: string[];
  needs_action: boolean;
  verified_by: string;
  observed_at: string;
  scope_id?: string | null;
  scope_kind?: "SHARED" | "NONE" | "DIRECTORY";
  scope_name?: string;
  workspace_info?: TaskWorkspace;
  /**
   * @minItems 0
   */
  criterion_results?: CriterionView[];
  criterion_results_omitted?: number;
  criterion_results_unavailable_reason?: string;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "CriterionView".
 */
export interface CriterionView {
  id: string;
  requirement: string;
  task_id: ID;
  execution_id: ID;
  result_id: ID;
  proposal_version: string | null;
  detail_version: string;
  claim: CriterionAssessment | null;
  coverage: "full" | "partial" | "none";
  /**
   * @minItems 0
   * @maxItems 8
   */
  checks: CheckReceipt[];
  status: "VERIFIED" | "CLAIMED" | "UNMET" | "NOT_VERIFIED";
  reason: string;
  /**
   * @minItems 0
   */
  uncovered: string[];
  checked_at: Time | null;
  delivery_status: ("VERIFIED" | "CLAIMED" | "UNMET" | "NOT_VERIFIED") | null;
  observed_at: Time;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "CriterionAssessment".
 */
export interface CriterionAssessment {
  id: string;
  met: boolean | "MASTER_JUDGMENT";
  evidence: string;
  /**
   * @minItems 1
   * @maxItems 16
   */
  pointers?: EvidencePointer[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "CheckReceipt".
 */
export interface CheckReceipt {
  predicate: AcceptanceCheck;
  outcome: "PASS" | "FAIL" | "NOT_VERIFIED";
  reason: string;
  evidence: CheckEvidence | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Proposal".
 */
export interface Proposal {
  goal: string;
  constraints: string[];
  acceptance_criteria: string[];
  scope_id?: string | null;
  task_mode?: TaskMode;
  task_mode_source?: TaskModeSource;
  task_mode_revision?: Revision;
  acceptance_checks?: AcceptanceChecks;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskDetail".
 */
export interface TaskDetail {
  id: string;
  revision: Revision;
  state: string;
  goal: string;
  baseline: Proposal;
  effective_proposal: Proposal | null;
  latest_execution_id: string | null;
  latest_state: string | null;
  continuation: {
    allowed: boolean;
    reason: string | null;
    [k: string]: unknown;
  };
  pending_requests: {
    request_id: string;
    due_at: string;
    [k: string]: unknown;
  }[];
  pending_request_count: number;
  result: Result | null;
  scope_id?: string | null;
  title: string;
  latest_execution_round: number | null;
  scope_kind?: "SHARED" | "NONE" | "DIRECTORY";
  scope_name?: string;
  workspace_info?: TaskWorkspace;
  task_mode?: TaskMode;
  task_mode_source?: TaskModeSource;
  task_mode_revision?: Revision;
  waiting_kind?: WaitingKind;
  external_session?: ExternalSession | null;
  /**
   * @minItems 0
   */
  verification_blockers?: VerificationBlocker[];
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "VerificationBlocker".
 */
export interface VerificationBlocker {
  operation_id: ID;
  state: string;
  reason: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Execution".
 */
export interface Execution {
  id: string;
  revision: Revision;
  task_id: string;
  state: string;
  retention_state: string;
  last_activity_at: string;
  waiting_request_ids: string[];
  unknown_operation_ids: string[];
  cancel_requested: boolean;
  result: Result | null;
  scope_id?: string | null;
  condition_results: ConditionResult[];
  /**
   * Authoritative FAILED result cause and corroborated authorization category; no disposition.
   */
  failure?: null | {
    category:
      | "authorization_rejected"
      | "authorization_revoked"
      | "execution_failed"
      | "initialization_failed"
      | "unclassified"
      | null;
    reason: string;
    authorization: string | null;
    authorization_state: string | null;
    operation_state: string | null;
    cause_evidence:
      | "rejection_proven"
      | "recorded_non_rejection"
      | "inconsistent"
      | "unavailable"
      | null;
    operation: string | null;
  };
  execution_round: number;
  title: string;
  scope_kind?: "SHARED" | "NONE" | "DIRECTORY";
  scope_name?: string;
  workspace_info?: TaskWorkspace;
  task_mode?: TaskMode;
  task_mode_source?: TaskModeSource;
  task_mode_revision?: Revision;
  waiting_kind?: WaitingKind;
  external_session?: ExternalSession | null;
  /**
   * @minItems 0
   */
  verification_blockers?: VerificationBlocker[];
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ConditionResult".
 */
export interface ConditionResult {
  condition_id: string;
  status: "MET" | "NOT_MET" | "UNKNOWN";
  checked_at: string;
  evidence: {
    content_version: string;
    bytes: string;
    media_type: string;
  }[];
  reason: string | null;
  reason_code?:
    | "MET"
    | "PREDICATE_FALSE"
    | "RESOURCE_NOT_READY"
    | "INVALID_REFERENCE"
    | "INVALID_PATH"
    | "OUT_OF_SCOPE"
    | "PERMISSION_DENIED"
    | "IO_ERROR"
    | "DEVICE_UNAVAILABLE"
    | "UPSTREAM_TERMINAL_NOT_SUCCEEDED"
    | "SCOPE_BUSY";
  error_fingerprint?: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Artifact".
 */
export interface Artifact {
  id: string;
  name: string;
  task_id: string;
  execution_id: string;
  content_version: string;
  bytes: string;
  media_type: string;
  state: string;
  relative_path: string | null;
  path_base: "scope" | "task" | "unknown";
  scope_id: string | null;
  path_unavailable_reason: string | null;
  result_id?: string | null;
  description?: string | null;
  source_root?: string | null;
  current_path?: string | null;
  current_unavailable_reason?: string | null;
  description_source?: string;
  current_state?: "available" | "unavailable";
  observed_at?: string;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Message".
 */
export interface Message {
  id: string;
  kind: "message";
  revision: Revision;
  role: string;
  at?: string;
  text: string;
  thinking?: string;
  call_id: string | null;
  incomplete: boolean;
  next_cursor: string | null;
  persistence?: "transient" | "durable";
  preview_status?: "running" | "saved" | "incomplete";
  truncated?: boolean;
  source_event_id?: string;
  request_id?: string;
  task_id?: string;
  execution_id?: string;
  result_id?: string;
  decision_request_id?: string;
  notification_id?: string;
  source_kind?:
    | "master_input"
    | "assistant_response"
    | "task_feedback"
    | "notification"
    | "system_input";
  outcome?:
    | "completed"
    | "continued"
    | "truncated"
    | "failed"
    | "interrupted"
    | "unknown";
  preview_availability?: "active" | "expired";
  thinking_preview?: ThinkingPreview;
  input_id?: string;
  input_revision?: string;
  input_state?: "ACCEPTED" | "CLAIMED" | "HANDLED" | "WITHDRAWN";
  /**
   * @maxItems 4
   */
  attachments?: AttachmentMetadata[];
  withdrawn?: boolean;
  tool_name?: string;
  delivery_count?: number;
  delivery_cursor?: string | null;
  model_call_id?: string;
  transport_attempt?: number;
  preview_epoch?: string;
  body_offset?: number;
  thinking_offset?: number;
  body_length?: number;
  thinking_length?: number;
  [k: string]: unknown;
}
/**
 * Non-authoritative visible reasoning prefix: at most 20 extended grapheme clusters and 4096 JSON-encoded text bytes including an added ellipsis. No redacted blocks or signatures.
 *
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ThinkingPreview".
 */
export interface ThinkingPreview {
  /**
   * Raw model text; terminal consumers must escape or sanitize control characters and ANSI sequences before rendering.
   */
  text: string;
  /**
   * Visible source was omitted from this preview; independent of response outcome and retained-body truncation.
   */
  truncated: boolean;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "AttachmentMetadata".
 */
export interface AttachmentMetadata {
  attachment_id: string;
  import_request_id: string;
  name: string;
  media_type: "image/png" | "image/jpeg";
  bytes: string;
  sha256: string;
  width: number;
  height: number;
  created_at: string;
  availability: "available" | "unavailable";
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Activity".
 */
export interface Activity {
  id: string;
  kind?: string;
  /**
   * Display status. Includes truncated for a persisted length-limited model response; persistence and parent business states are unchanged.
   */
  status?: string;
  phase?: string;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Timeline".
 */
export interface Timeline {
  items: TimelineItem[];
  version: string;
  generation: string;
  before: string | null;
  after: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "MemoryItem".
 */
export interface MemoryItem {
  item_id: string;
  tier: string;
  summary: string;
  goals: string[];
  constraints: string[];
  decisions: string[];
  open_questions: string[];
  task_ids: string[];
  sources: Source[];
  updated_at: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Commitment".
 */
export interface Commitment {
  id: string;
  text: string;
  state: string;
  task_ids: string[];
  resolution_event_ids: string[];
  sources: Source[];
  source_event_ids: string[];
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Decision".
 */
export interface Decision {
  id: string;
  revision: Revision;
  state: string;
  task_id: string;
  execution_id: string;
  question: string;
  options: string[];
  impact: string;
  deadline: string | null;
  answer: Json | null;
  answered_by: string | null;
  answer_request_id: string | null;
  required_answerer?: "MASTER";
  kind?: DecisionKind;
  /**
   * @maxItems 64
   */
  guidance_ids?: string[];
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Authorization".
 */
export interface Authorization {
  id: string;
  revision: Revision;
  state: string;
  display_hash: string;
  expires_at: string | null;
  scope: {
    session_id: string | null;
    task_id: string | null;
    execution_id: string | null;
    [k: string]: unknown;
  };
  display?: Json;
  remembered_rule_id?: string | null;
  remember_context?: null | {
    root: string;
    action: "file.write" | "shell.run";
    path: string | null;
    tokens: string[] | null;
  };
  guidance_warning?: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Settings".
 */
export interface Settings {
  draft: {
    id: string;
    revision: Revision;
    payload: Json;
    [k: string]: unknown;
  };
  applications: {
    id: string;
    revision: Revision;
    state: string;
    [k: string]: unknown;
  }[];
  blocked: boolean;
  world_available: boolean;
  effective_instructions: {
    revision: string;
    content: string;
    [k: string]: unknown;
  };
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "MemoryStatus".
 */
export interface MemoryStatus {
  revision: Revision;
  state: string;
  maintenance_mode: string;
  last_success_at: string | null;
  pending_source_bytes: string;
  errors: string[];
  covered_event_sequence: string | null;
  extraction?: {
    id: string;
    state: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED";
    round: number;
    next_attempt_at: string | null;
    error: string | null;
  }[];
  next_attempt_at?: string | null;
  retry_round?: number;
  extraction_pending_count?: number;
  extraction_failed_count?: number;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "AttentionItem".
 */
export interface AttentionItem {
  id: string;
  type: string;
  revision: Revision;
  expires_at: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Attention".
 */
export interface Attention {
  items: AttentionItem[];
  version: string;
  next_cursor: string | null;
  counts: {
    authorizations: number;
    decisions: number;
    [k: string]: unknown;
  };
  as_of: string;
  valid_until: string | null;
  session_id: string;
  view?: "default";
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskPage".
 */
export interface TaskPage {
  items: TaskSummary[];
  version: string;
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ExecutionPage".
 */
export interface ExecutionPage {
  items: Execution[];
  version: string;
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ArtifactPage".
 */
export interface ArtifactPage {
  items: Artifact[];
  version: string;
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "MemoryPage".
 */
export interface MemoryPage {
  items: MemoryItem[];
  version: string;
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "CommitmentPage".
 */
export interface CommitmentPage {
  items: Commitment[];
  version: string;
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DecisionPage".
 */
export interface DecisionPage {
  items: Decision[];
  version: string;
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "AuthorizationPage".
 */
export interface AuthorizationPage {
  items: Authorization[];
  version: string;
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "RelatedPage".
 */
export interface RelatedPage {
  items: {
    id: string;
    type: string;
    basis: string;
    [k: string]: unknown;
  }[];
  version: string;
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "RequestStatus".
 */
export interface RequestStatus {
  receipt: Receipt;
  resources: {
    id: string;
    type: string;
    state: string | null;
    revision: string | null;
    [k: string]: unknown;
  }[];
  result: Json | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldPage".
 */
export interface WorldPage {
  items: Json[];
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldSlot".
 */
export interface WorldSlot {
  slot: {
    slot_id: string;
    subject_id: string;
    predicate_key: string;
    scope_key: string;
    revision: string;
    [k: string]: unknown;
  } | null;
  world_version: string;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ClientRegistration".
 */
export interface ClientRegistration {
  id: string;
  revision: Revision;
  name: string;
  owner_id: string;
  updated_at: string;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskRequestStatus".
 */
export interface TaskRequestStatus {
  request_id: string;
  task_id: string;
  occurrence_key: string | null;
  execution_id: string | null;
  state: string;
  reason: Json | null;
  goal: string;
  constraints: string[];
  acceptance_criteria: string[];
  scope_id?: string | null;
  title: string;
  execution_round: number | null;
  acceptance_checks?: AcceptanceChecks;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "PendingRequestPage".
 */
export interface PendingRequestPage {
  items: {
    request_id: string;
    due_at: string;
    goal: string;
    constraints: string[];
    acceptance_criteria: string[];
    acceptance_checks?: AcceptanceChecks;
    [k: string]: unknown;
  }[];
  version: string;
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Operation".
 */
export interface Operation {
  id: string;
  revision: Revision;
  state: string;
  scope: {
    session_id: string | null;
    task_id: string | null;
    execution_id: string | null;
    [k: string]: unknown;
  };
  action: {
    action: string;
    resource: string;
    parameters_hash: string;
    intent_id: string;
    [k: string]: unknown;
  };
  effect?: string;
  resolution?: {
    outcome: "APPLIED" | "NOT_APPLIED" | "PARTIAL" | "UNVERIFIED";
    resolved_by: "MASTER_UI";
    note: string;
    resolved_at: string;
    note_truncated?: boolean;
    [k: string]: unknown;
  } | null;
  process_state?: "STARTING" | "RUNNING" | "STOPPED" | "UNCONFIRMED" | null;
  scope_id?: string | null;
  display?: OperationDisplay;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "OperationDisplay".
 */
export interface OperationDisplay {
  parameters: OperationText;
  stdout: OperationText;
  stderr: OperationText;
  reason: OperationText;
  source_truncated: boolean | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "OperationText".
 */
export interface OperationText {
  state: "available" | "unavailable";
  text: string;
  bytes: string;
  content_version: string | null;
  truncated: boolean;
  next_cursor: string | null;
  unavailable_reason: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "OperationPage".
 */
export interface OperationPage {
  items: Operation[];
  version: string;
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Program".
 */
export interface Program {
  id: string;
  revision: Revision;
  state: string;
  name: string;
  description: string;
  code_digest: string;
  supports_resume: boolean;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ProgramPage".
 */
export interface ProgramPage {
  items: Program[];
  version: string;
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "AuthorizationRule".
 */
export interface AuthorizationRule {
  id: string;
  revision: Revision;
  state: string;
  actions: string[];
  resource_prefixes: string[];
  valid_from: string;
  expires_at: string | null;
  constraints:
    | {
        parameter_hash: string;
      }
    | {
        kind: "file-prefix";
      }
    | {
        kind: "command-prefix";
        /**
         * @minItems 1
         */
        command_prefix: string[];
      }
    | {
        kind: "program";
        program_id: string;
      }
    | {
        kind: "world-third-party";
        /**
         * @minItems 1
         */
        source_kinds: ("TASK_REPORT" | "OBSERVATION")[];
        /**
         * @minItems 1
         */
        predicates?: string[];
        /**
         * @minItems 1
         */
        subject_ids?: string[];
      };
  match_count: number;
  last_matched_at: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "RulePage".
 */
export interface RulePage {
  items: AuthorizationRule[];
  version: string;
  next_cursor: string | null;
  builtin_policies: {
    id:
      | "builtin:workspace-write"
      | "builtin:readonly-shell"
      | "builtin:task-default-shell"
      | "builtin:task-default-program"
      | "builtin:task-default-rfc";
    revision: number;
    description: string;
    match_count: number;
    last_matched_at: string | null;
  }[];
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "OperationResolveCommand".
 */
export interface OperationResolveCommand {
  request_id: string;
  expected_revision: Revision;
  outcome: "APPLIED" | "NOT_APPLIED" | "PARTIAL" | "UNVERIFIED";
  note: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Scope".
 */
export interface Scope {
  id: string;
  revision: Revision;
  updated_at: string;
  name: string;
  description: string;
  kind: "DIRECTORY" | "NONE";
  root_path: string | null;
  notes_path: string | null;
  state: "ACTIVE" | "ARCHIVED";
  default_write?: "allow" | "ask";
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ScopeCreateCommand".
 */
export interface ScopeCreateCommand {
  request_id: string;
  name: string;
  description?: string;
  kind: "DIRECTORY" | "NONE";
  root_path?: string | null;
  notes_path?: string | null;
  default_write?: "allow" | "ask";
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ScopeUpdateCommand".
 */
export interface ScopeUpdateCommand {
  request_id: string;
  name?: string;
  description?: string;
  kind?: "DIRECTORY" | "NONE";
  root_path?: string | null;
  notes_path?: string | null;
  expected_revision: Revision;
  default_write?: "allow" | "ask";
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ScopePage".
 */
export interface ScopePage {
  items: Scope[];
  version: string;
  next_cursor: string | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "Wakeup".
 */
export interface Wakeup {
  id: string;
  revision: string;
  session_id: string;
  updated_at: string;
  at: string;
  note: string;
  state: "PENDING" | "FIRED" | "CANCELLED";
  source_event_ids: string[];
  fired_at: string | null;
  cancelled_at: string | null;
  input_id: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WakeupPage".
 */
export interface WakeupPage {
  items: Wakeup[];
  version: string;
  next_cursor: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "PushTargetConfig".
 */
export interface PushTargetConfig {
  name: string;
  kind: "NTFY" | "BARK" | "MACOS_NOTIFICATION";
  endpoint: string | null;
  enabled: boolean;
  quiet_hours: {
    timezone: string;
    start: string;
    end: string;
  } | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "PushTarget".
 */
export interface PushTarget {
  id: ID;
  revision: string;
  updated_at: Time;
  name: string;
  kind: "NTFY" | "BARK" | "MACOS_NOTIFICATION";
  endpoint: string | null;
  enabled: boolean;
  quiet_hours: {
    timezone: string;
    start: string;
    end: string;
  } | null;
  generation: ID;
  after_sequence: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "PushTargetPage".
 */
export interface PushTargetPage {
  items: PushTarget[];
  version: string;
  next_cursor: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "PushDispatch".
 */
export interface PushDispatch {
  id: ID;
  revision: string;
  updated_at: Time;
  target_id: ID;
  generation: ID;
  notification_id: ID;
  state: "PENDING" | "SENDING" | "DISPATCHED" | "FAILED" | "CANCELLED";
  batch_id: ID | null;
  attempts: number;
  /**
   * @maxItems 4
   */
  attempt_history: {
    id: ID;
    at: Time;
  }[];
  next_attempt_at: Time;
  dispatched_at: Time | null;
  error_code:
    | (
        | "SECRET_UNAVAILABLE"
        | "PROVIDER_REJECTED"
        | "TRANSPORT_FAILED"
        | "UNSUPPORTED_PLATFORM"
        | "CONTENT_UNAVAILABLE"
        | "INTERRUPTED"
      )
    | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "PushDispatchPage".
 */
export interface PushDispatchPage {
  items: PushDispatch[];
  version: string;
  next_cursor: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "PushTargetCreateCommand".
 */
export interface PushTargetCreateCommand {
  request_id: ID;
  name: string;
  kind: "NTFY" | "BARK" | "MACOS_NOTIFICATION";
  endpoint: string | null;
  enabled: boolean;
  quiet_hours: {
    timezone: string;
    start: string;
    end: string;
  } | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "PushTargetUpdateCommand".
 */
export interface PushTargetUpdateCommand {
  request_id: ID;
  expected_revision: Revision;
  name: string;
  kind: "NTFY" | "BARK" | "MACOS_NOTIFICATION";
  endpoint: string | null;
  enabled: boolean;
  quiet_hours: {
    timezone: string;
    start: string;
    end: string;
  } | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "SSEPreview".
 */
export interface SSEPreview {
  id: string;
  version: number;
  status: "running" | "saved" | "incomplete";
  truncated: boolean;
  blocks: {
    index: number;
    type: "text";
    text: string;
    [k: string]: unknown;
  }[];
  thinking_preview?: ThinkingPreview;
  [k: string]: unknown;
}
/**
 * Data of the transient SSE event; no durable cursor and no full reasoning blocks. Activities remain an open sampled snapshot.
 *
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "SSETransient".
 */
export interface SSETransient {
  previews: SSEPreview[];
  activities: {
    [k: string]: unknown;
  };
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "AttachmentImportCommand".
 */
export interface AttachmentImportCommand {
  request_id: string;
  source_path: string;
  expected_sha256: string;
  expected_bytes: string;
  name: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskBrowserExecution".
 */
export interface TaskBrowserExecution {
  id: string;
  state: string;
  kind: string;
  retention_state: string;
  created_at: string | null;
  created_sequence: string;
  started_at: string | null;
  ended_at: string | null;
  invoked_at: string | null;
  ordering_source: string;
  history_availability: string;
  execution_round: number;
  task_mode?: TaskMode;
  task_mode_source?: TaskModeSource;
  task_mode_revision?: Revision;
  waiting_kind?: WaitingKind;
  external_session?: ExternalSession | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskBrowserTask".
 */
export interface TaskBrowserTask {
  id: string;
  scope_id: string | null;
  scope_name: string;
  revision: string;
  goal: string;
  goal_truncated: boolean;
  state: string;
  executor: string;
  trigger: string;
  next_due_at: string | null;
  deadline: string | null;
  schedule_status: string;
  current_reasons: string[];
  active_executions: TaskBrowserExecution[];
  latest_execution: TaskBrowserExecution | null;
  pending_request_count: number;
  pending_occurrence_count: number;
  pending_due_at: string | null;
  attention_ids: string[];
  unknown_operation_ids: string[];
  latest_result: string | null;
  initialization_error: string | null;
  current: boolean;
  latest_result_observed_at: string | null;
  unresolved_failure_count?: number;
  failure_summary?: string | null;
  title: string;
  scope_kind?: "SHARED" | "NONE" | "DIRECTORY";
  workspace_info?: TaskWorkspace;
  task_mode?: TaskMode;
  task_mode_source?: TaskModeSource;
  task_mode_revision?: Revision;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskBrowserGroup".
 */
export interface TaskBrowserGroup {
  id: string;
  scope_id: string | null;
  name: string;
  count: number;
  created_at: string | null;
  created_sequence: string | null;
  active_at: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskBrowserCounts".
 */
export interface TaskBrowserCounts {
  scopes: number;
  archived_scopes: number;
  shared_tasks: number;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskBrowserPage".
 */
export interface TaskBrowserPage {
  items: TaskBrowserRow[];
  counts: TaskBrowserCounts;
  generation: string;
  version: string;
  before: string | null;
  after: string | null;
  as_of: string;
  valid_until: string | null;
  target: string | null;
  historical: TaskBrowserTask | null;
  suggestions: string[];
  locator_suggestions?: TaskLocatorSuggestion[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskLocatorSuggestion".
 */
export interface TaskLocatorSuggestion {
  task_id: string;
  title: string;
  state: string;
  executions: {
    id: string;
    execution_round: number;
    state: string;
  }[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskBrowserDetail".
 */
export interface TaskBrowserDetail {
  id: string;
  kind: "message";
  revision: Revision;
  role: string;
  at?: string;
  text: string;
  thinking?: string;
  call_id: string | null;
  incomplete: boolean;
  next_cursor: string | null;
  persistence?: "transient" | "durable";
  preview_status?: "running" | "saved" | "incomplete";
  truncated?: boolean;
  source_event_id?: string;
  request_id?: string;
  task_id?: string;
  execution_id?: string;
  result_id?: string;
  decision_request_id?: string;
  notification_id?: string;
  source_kind?:
    | "master_input"
    | "assistant_response"
    | "task_feedback"
    | "notification"
    | "system_input";
  outcome?:
    | "completed"
    | "continued"
    | "truncated"
    | "failed"
    | "interrupted"
    | "unknown";
  preview_availability?: "active" | "expired";
  thinking_preview?: ThinkingPreview;
  input_id?: string;
  input_revision?: string;
  input_state?: "ACCEPTED" | "CLAIMED" | "HANDLED" | "WITHDRAWN";
  /**
   * @maxItems 4
   */
  attachments?: AttachmentMetadata[];
  withdrawn?: boolean;
  task: TaskBrowserTask;
  executions: TaskBrowserExecution[];
  task_mode?: TaskMode;
  task_mode_source?: TaskModeSource;
  task_mode_revision?: Revision;
  waiting_kind?: WaitingKind;
  external_session?: ExternalSession | null;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskBrowserMessages".
 */
export interface TaskBrowserMessages {
  items: Message[];
  generation: string;
  version: string;
  before: string | null;
  after: string | null;
  availability: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "MasterAttentionItem".
 */
export interface MasterAttentionItem {
  id: string;
  key: string;
  type: "authorization" | "decision" | "failure" | "unknown";
  revision: Revision;
  state: string;
  session_id: string;
  task_id: string | null;
  execution_id: string | null;
  operation_id: string | null;
  authorization_id: string | null;
  execution_state: string | null;
  retention_state: string | null;
  warning: string | null;
  preview: string;
  initiated_at: string | null;
  initiated_sequence: string;
  expires_at: string | null;
  actionable: boolean;
  failure_category:
    | "authorization_rejected"
    | "authorization_revoked"
    | "execution_failed"
    | "initialization_failed"
    | "unclassified"
    | null;
  detail_route: string;
  authorization_state: string | null;
  operation_state: string | null;
  cause_evidence:
    | "rejection_proven"
    | "recorded_non_rejection"
    | "inconsistent"
    | "unavailable"
    | null;
  failure_handling?: FailureDetail | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "MasterAttention".
 */
export interface MasterAttention {
  view: "master";
  items: MasterAttentionItem[];
  next_cursor: string | null;
  version: string;
  counts: {
    authorizations: number;
    decisions: number;
    failures: number;
    unknown: number;
    authorization_rejected: number;
    authorization_revoked: number;
    execution_failed: number;
    initialization_failed: number;
    unclassified: number;
    total: number;
  };
  as_of: string;
  valid_until: string | null;
  session_id: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "FailureAction".
 */
export interface FailureAction {
  failure_key: string;
  expected_revision: string;
  action: "REDO" | "DISMISS";
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ResumeCommand".
 */
export interface ResumeCommand {
  request_id: string;
  expected_revision?: Revision;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "MessageArtifactPage".
 */
export interface MessageArtifactPage {
  /**
   * @maxItems 20
   */
  items: Artifact[];
  total: number;
  next_cursor: string | null;
  version: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "SSETaskTransient".
 */
export interface SSETaskTransient {
  epoch: string;
  version: number;
  /**
   * @maxItems 32
   */
  previews: {
    id: string;
    task_id: string;
    execution_id: string;
    transport_attempt: number;
    attempt_id: string;
    version: number;
    status: "running" | "saved" | "incomplete";
    truncated: boolean;
  }[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskTargetResolution".
 */
export interface TaskTargetResolution {
  task_id: string;
  title: string;
  execution_id: string;
  execution_round: number;
  state: string;
  task_revision: string;
  execution_revision: string;
  version: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "TaskLocatorSuggestions".
 */
export interface TaskLocatorSuggestions {
  /**
   * @maxItems 20
   */
  items: TaskLocatorSuggestion[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldBatchCommand".
 */
export interface WorldBatchCommand {
  request_id: string;
  /**
   * @minItems 1
   * @maxItems 20
   */
  changes: {
    intent:
      | "CREATE_ENTITY"
      | "EDIT_ENTITY"
      | "RETIRE_ENTITY"
      | "ASSERT"
      | "CORRECT"
      | "RETRACT";
    local_ref?: string;
    subject?: string;
    entity_kind?:
      | "PERSON"
      | "ORGANIZATION"
      | "DEVICE"
      | "SERVICE"
      | "RESOURCE"
      | "PROJECT"
      | "GOAL";
    display_name?: string;
    rename?: {
      from: string;
      to: string;
    };
    aliases?: {
      /**
       * @maxItems 32
       */
      add?: string[];
      /**
       * @maxItems 32
       */
      remove?: string[];
    };
    predicate?: string;
    topic?: string;
    value?: unknown;
    /**
     * @maxItems 20
     */
    keywords?: string[];
    target_fact_id?: string;
    valid_from?: string;
    valid_to?: string | null;
    fresh_until?: string | null;
    source_note?: string;
    expected_target_revision?: number;
  }[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldPreviewRequest".
 */
export interface WorldPreviewRequest {
  text: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldRecallPreview".
 */
export interface WorldRecallPreview {
  status: "hit" | "no_hit" | "unavailable";
  text: string;
  fact_ids: string[];
  bytes: number;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldAdmissionView".
 */
export interface WorldAdmissionView {
  mode: "AUTO_POLICY" | "MANUAL_APPROVAL";
  policy_version: "world-admission-v1";
  basis:
    | "MASTER_EXPLICIT_FACT"
    | "MASTER_EXPLICIT_CORRECTION"
    | "MASTER_EXPLICIT_RETRACTION"
    | "MASTER_AUTHORIZED_THIRD_PARTY"
    | "MASTER_UI_APPROVAL";
  claim_kinds: WorldClaimKind[];
  source_event_ids: string[];
  target_revisions: {
    [k: string]: number;
  };
  undo_window_until: string | null;
  authorized_grant_id?: string | null;
  semantic_fingerprint?: string | null;
  auto_eligible_indices?: number[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldBatchResult".
 */
export interface WorldBatchResult {
  batch_id: string;
  operation_id: string;
  authorization_id: string | null;
  status:
    "PENDING" | "APPROVED" | "COMMITTED" | "FAILED" | "EXPIRED" | "REJECTED";
  error: string | null;
  result: unknown;
  admission?: WorldAdmissionView | null;
  deduplicated?: boolean;
  auto_eligible_indices?: number[];
  undo_window_until?: string | null;
  undo_available?: boolean;
  undone_by_batch_id?: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldPendingItem".
 */
export interface WorldPendingItem {
  id: string;
  batch_id: string;
  operation_id: string;
  authorization_id: string;
  session_id: string | null;
  status: "PENDING";
  changes: {
    [k: string]: unknown;
  }[];
  source_event_ids: string[];
  claim_kinds: WorldClaimKind[];
  auto_eligible_indices: number[];
  semantic_fingerprint: string | null;
  created_at: string;
  expires_at: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldPendingPage".
 */
export interface WorldPendingPage {
  items: WorldPendingItem[];
  next_cursor: string | null;
  version: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldBatchSummary".
 */
export interface WorldBatchSummary {
  id: string;
  batch_id: string;
  operation_id: string | null;
  authorization_id: string | null;
  session_id: string | null;
  status:
    "PENDING" | "APPROVED" | "COMMITTED" | "FAILED" | "EXPIRED" | "REJECTED";
  admission_mode: "AUTO_POLICY" | "MANUAL_APPROVAL" | "OWNER_DIRECT" | null;
  policy_version: string | null;
  basis: string | null;
  admission: WorldAdmissionView | null;
  auto_eligible_indices: number[];
  undo_window_until: string | null;
  undo_available: boolean;
  undone_by_batch_id: string | null;
  created_at: string;
  updated_at: string;
  error: string | null;
  result: unknown;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldBatchPage".
 */
export interface WorldBatchPage {
  items: WorldBatchSummary[];
  next_cursor: string | null;
  version: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "WorldUndoCommand".
 */
export interface WorldUndoCommand {
  request_id: string;
  reason?: string | null;
  expected_revisions?: {
    [k: string]: number;
  };
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsBudget".
 */
export interface DiagnosticsBudget {
  estimated_tokens: number;
  effective_context_window: number;
  requested_output_tokens: number;
  effective_output_tokens: number;
  tool_reserve_tokens: number;
  safety_margin_tokens: number;
  usable_input_tokens: number;
  occupancy: number;
  count_method: "utf8_bytes_upper_estimate_v1" | "local_tokenizer_envelope_v2";
  policy_id: string;
  deployment_limit_verified: boolean;
  vision_profile_id?: string;
  catalog_context_window?: number;
  catalog_max_output_tokens?: number;
  world_reserve_tokens?: number;
  observed_prompt_tokens?: number;
  role?: "main" | "task" | "summary" | "extraction" | "alignment";
  count_source?:
    "observed_usage" | "usage_derived_estimate" | "conservative_fallback";
  fallback_reason?: string | null;
  baseline_call_id?: string;
  generation_policy?: DiagnosticsGenerationPolicy;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsGenerationPolicy".
 */
export interface DiagnosticsGenerationPolicy {
  version: 1;
  tier: "initial" | "retry";
  initial_request_output_tokens: number;
  retry_request_output_tokens: number | null;
  deployment_context_window: number | null;
  input_limit_tokens: number | null;
  role_output_limit_tokens: number | null;
  business_output_limit_tokens: number | null;
  requested_reasoning:
    "off" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
  adapter_reasoning:
    "off" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max" | null;
  reasoning_fallback:
    "model_unsupported" | "adapter_unsupported" | "off_unsupported" | null;
  reasoning_token_limit: "unsupported";
  reduction_reasons: (
    | "business_limit"
    | "role_limit"
    | "model_limit"
    | "half_window"
    | "pi_context"
  )[];
  memory_layout_version?: 2;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsUsage".
 */
export interface DiagnosticsUsage {
  status: "observed" | "unknown";
  prompt_tokens: number | null;
  uncached_input_tokens: number | null;
  cached_input_tokens: number | null;
  output_tokens: number | null;
  fallback_reason: string | null;
  validation?: "provider_prompt_checked" | "sdk_only" | "unavailable";
  reasoning_tokens?: number | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsBlock".
 */
export interface DiagnosticsBlock {
  index: number;
  kind: string;
  sha256: string;
  bytes: number;
  estimated_tokens: number;
  message_count: number;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsEvidence".
 */
export interface DiagnosticsEvidence {
  evidence_version: 1;
  role: "main" | "task" | "summary" | "extraction" | "alignment" | "unknown";
  model_config: {
    provider: string;
    api: string;
    model: string;
    compat_hash: string;
  };
  blocks: DiagnosticsBlock[];
  previous_call_id: string | null;
  earliest_changed_block: number | null;
  prefix_match_bytes: number;
  prefix_match_kind?: "verified_chunk_lower_bound";
  wire_chunks?: {
    sha256: string;
    bytes: number;
  }[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsCall".
 */
export interface DiagnosticsCall {
  diagnostics_schema_version: "4";
  capability_version: 4;
  watermark: DiagnosticsWatermark;
  id: string;
  session_id: string | null;
  task_id: string | null;
  execution_id: string | null;
  loop_id: string;
  context_id: string;
  purpose: string;
  role: "main" | "task" | "summary" | "extraction" | "alignment" | "unknown";
  state: string;
  model: {
    provider: string;
    api: string;
    model: string;
    compat_hash: string;
  } | null;
  adapter_version: string;
  budget: DiagnosticsBudget | null;
  usage: DiagnosticsUsage;
  cache: {
    status: "observed" | "unknown" | "unsupported";
    cached_input_tokens: number | null;
    uncached_input_tokens: number | null;
  };
  latency_ms: number | null;
  request_evidence: {
    status: "available" | "unavailable";
    reference: DiagnosticsMaintenanceRef | null;
    semantic: DiagnosticsEvidence | null;
  };
  sources: {
    status: "available" | "unavailable";
    input_ids: string[];
    resident_input_ids: string[] | null;
    exited_input_ids: string[] | null;
    exit_observation: "request_difference_only" | "unknown";
    source_context_id: string | null;
    compaction_job_id: string | null;
  };
  projected_consciousness_revision?: number | null;
  current_authority_revision?: number | null;
  stop_reason?:
    | "stop"
    | "length"
    | "toolUse"
    | "error"
    | "aborted"
    | "deferred"
    | "pending"
    | null;
  wire_generation?: {
    output_field: "max_tokens" | "max_completion_tokens" | "max_output_tokens";
    output_tokens: number;
    thinking_type: "enabled" | "disabled" | null;
    reasoning_effort:
      | "none"
      | "off"
      | "minimal"
      | "low"
      | "medium"
      | "high"
      | "xhigh"
      | "max"
      | null;
  } | null;
  outcome_unknown?: {
    expected_call_revision: number;
    request_sha256: string;
    abandonment_operation_id: string | null;
  };
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsCalls".
 */
export interface DiagnosticsCalls {
  diagnostics_schema_version: "4";
  capability_version: 4;
  watermark: DiagnosticsWatermark;
  items: DiagnosticsCall[];
  next_cursor: string | null;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsOverview".
 */
export interface DiagnosticsOverview {
  diagnostics_schema_version: "4";
  capability_version: 4;
  watermark: DiagnosticsWatermark;
  session_id: string;
  roles: {
    role: "main" | "task" | "summary" | "extraction" | "alignment" | "unknown";
    status: "available";
    configured_budget: DiagnosticsBudget;
  }[];
  session: {
    state: string;
    active_loop_id: string | null;
  };
  maintenance: {
    status: "available" | "unavailable";
    summaries: {
      id: string;
      state: string;
      source_end_sequence: number;
    }[];
    extractions: {
      id: string;
      state: string;
      merged: boolean;
      next_attempt_at: string | null;
    }[];
    complete_cycle_status: "supported";
    summary_count?: number;
    extraction_count?: number;
    sample_limit?: number;
    cycle_count?: number;
  };
  call_count: number;
  world?: {
    configured: boolean;
    search_status: string;
    indexed_journal_sequence: string | null;
    input_exit: "available" | "disabled_search_not_ready";
  };
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsTask".
 */
export interface DiagnosticsTask {
  diagnostics_schema_version: "4";
  capability_version: 4;
  watermark: DiagnosticsWatermark;
  task_id: string;
  executions: {
    execution_id: string;
    state: string;
    task_mode: "default" | "strict";
    waiting_kind: string;
    external_session: ExternalSession | null;
    call_ids: string[];
    world_admissions?: {
      operation_id: string;
      state: string;
      mode: string;
    }[];
  }[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsMemory".
 */
export interface DiagnosticsMemory {
  diagnostics_schema_version: "4";
  capability_version: 4;
  watermark: DiagnosticsWatermark;
  memory_state_capability_version: 1;
  consciousness_revision: number;
  total: number;
  next_cursor: string | null;
  targets: {
    kind: "item" | "commitment";
    id: string;
    state: "OPEN" | "COMPLETED" | "CANCELLED";
    progress: "NONE" | "PARTIAL" | "WAITING";
    revision: number | null;
    projected: boolean;
    last_activity_at: string | null;
    semantic_at: string | null;
    source_event_ids: string[];
    source_events: {
      id: string;
      actor: string | null;
      type: string | null;
      occurred_at: string | null;
    }[];
    source_refs: {
      content_version: string;
      bytes: string;
      media_type: string;
    }[];
    sources_truncated: boolean;
    linkage: "sourced" | "legacy_unresolved";
    task_ids: string[];
    receipt_count: number;
    receipts: {
      id: string;
      operation_id: string;
      actor: "MAIN" | "HOST" | "MASTER_UI";
      change:
        | "create"
        | "progress"
        | "waiting"
        | "partial"
        | "complete"
        | "cancel"
        | "reopen"
        | "field_patch";
      expected_revision: number;
      actual_revision: number;
      source_event_ids: string[];
      semantic_at: string;
      origin: ("MAIN" | "ALIGNMENT" | "MASTER_UI" | "HOST") | null;
      alignment_finding_id: string | null;
    }[];
    receipts_truncated: boolean;
  }[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsMemoryReceipts".
 */
export interface DiagnosticsMemoryReceipts {
  diagnostics_schema_version: "4";
  capability_version: 4;
  watermark: DiagnosticsWatermark;
  memory_state_capability_version: 1;
  total: number;
  next_cursor: string | null;
  receipts: {
    id: string;
    operation_id: string;
    actor: "MAIN" | "HOST" | "MASTER_UI";
    change:
      | "create"
      | "progress"
      | "waiting"
      | "partial"
      | "complete"
      | "cancel"
      | "reopen"
      | "field_patch";
    expected_revision: number;
    actual_revision: number;
    source_event_ids: string[];
    semantic_at: string;
    target_kind: "item" | "commitment";
    target_id: string;
    origin: ("MAIN" | "ALIGNMENT" | "MASTER_UI" | "HOST") | null;
    alignment_finding_id: string | null;
  }[];
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "CycleControlCommand".
 */
export interface CycleControlCommand {
  cycle_id: string;
  proposal_id?: string;
  target_id?: string;
  extraction_job_id?: string;
  expected_cycle_revision: number;
  expected_memory_revision: number;
  target_revision?: number;
  expected_job_revision?: number;
  action:
    | "link_current"
    | "reject"
    | "defer"
    | "adopt_into_authority"
    | "replan"
    | "retry_merge"
    | "repair_source";
  authority_action?:
    | "create_item"
    | "create_commitment"
    | "adopt_constraint"
    | "retract_constraint"
    | "replace_constraint";
  value?: string;
  old_constraint?: string;
  source_quote: string;
  note: string;
  authorization_quote?: string;
  /**
   * @minItems 1
   * @maxItems 20
   */
  authorization_event_ids?: string[];
  request_id: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "ModelCallAbandonCommand".
 */
export interface ModelCallAbandonCommand {
  request_id: string;
  action: "abandon_model_call";
  data_domain_id: string;
  session_id: string;
  loop_id: string;
  call_id: string;
  expected_call_revision: number;
  request_sha256: string;
  acknowledge_unresolved_debit: true;
  note: string;
}
/**
 * This interface was referenced by `ApiV1Definitions`'s JSON-Schema
 * via the `definition` "DiagnosticsMaintenance".
 */
export interface DiagnosticsMaintenance {
  diagnostics_schema_version: "4";
  capability_version: 4;
  watermark: DiagnosticsWatermark;
  maintenance_capability_version: 1;
  session_id: string;
  total: number;
  next_cursor: string | null;
  cycles: {
    id: string;
    revision: number;
    state: "PENDING" | "COMPLETE" | "SUPERSEDED" | "TERMINAL_FAILED";
    policy_id: string;
    owner: {
      type: "CompactionJob" | "SettingsApplication";
      id: string;
      status: "available" | "unavailable";
      state: string | null;
      revision: number | null;
      mode: string | null;
    };
    source_boundary: {
      start_sequence: number;
      end_sequence: number;
    };
    stages: {
      summary: {
        state: "PENDING" | "SAVED" | "COMMITTED" | "NOT_REQUIRED";
      };
      extraction: {
        state:
          | "PENDING"
          | "RUNNING"
          | "RETRY"
          | "SUCCEEDED"
          | "FAILED"
          | "NOT_REQUIRED"
          | "UNKNOWN";
      };
      merge: {
        state: "PENDING" | "MERGED" | "NOT_REQUIRED" | "UNKNOWN";
      };
    };
    keys: {
      status: "available" | "unavailable";
      required_total: number;
      required: string[];
      completed_total: number | null;
      completed: string[];
      pending_total: number | null;
      pending: string[];
      waived_total: number | null;
      truncated: boolean;
    };
    association: {
      status: "available" | "unknown";
      complete: boolean | null;
    };
    extraction_jobs: {
      id: string;
      status: "available" | "unavailable";
      state: string | null;
      merged: boolean | null;
      policy_id: string | null;
      next_attempt_at: string | null;
      merge_next_attempt_at: string | null;
      merge_attempts: number | null;
      error_code: string | null;
      merge_error_code: string | null;
      repaired_from: string | null;
      repaired_by: string | null;
    }[];
    sources: {
      status: "available" | "blocked";
      reason_code: string | null;
      manifest: DiagnosticsMaintenanceRef;
      total: number | null;
      items: {
        id: string;
        identity_hash: string;
        extraction_key: string | null;
        withdrawn: boolean;
        message: DiagnosticsMaintenanceRef;
      }[];
      truncated: boolean;
    };
    withdrawn_source_ids: {
      total: number | null;
      items: string[];
      truncated: boolean;
    };
    proof: {
      status: "available" | "unavailable" | "blocked";
      reason_code: string | null;
      reference: DiagnosticsMaintenanceRef | null;
      completion_journal_sequence: number | null;
      processed_source_count: number | null;
    };
    dispositions: {
      status: "available" | "unavailable";
      reason_code: string | null;
      total: number | null;
      items: {
        proposal_id: string;
        action: string;
        resolved: boolean | null;
        operation_id: string;
        target_id: string | null;
        target_revision: number | null;
      }[];
      truncated: boolean;
    };
    proposals: {
      status: "available" | "unavailable";
      reason_code: string | null;
      pending: number | null;
      total: number | null;
      items: {
        proposal_id: string;
        kind: string;
        owner_id: string;
        pending: boolean;
      }[];
      truncated: boolean;
    };
    reason: {
      status: "available" | "unavailable";
      code: string | null;
      cause_code: string | null;
    };
    first_error: {
      status: "available" | "unavailable";
      code: string | null;
      cause_code: string | null;
    };
    retry: {
      next_attempt_at: string | null;
      finalize_attempts: number;
    };
    superseded_by: string | null;
    next_step: {
      status: "available" | "unknown";
      action: string | null;
    };
    summary_coverage: {
      status: "available" | "unavailable";
      owner_state: string | null;
      covered_event_count: number | null;
      source_end_sequence: number | null;
    };
    processing_completion: {
      state: string;
      verified: boolean;
    };
    actual_exit: {
      status: "available" | "unavailable";
      observation: "request_difference_only" | "unknown";
      latest_call_id: string | null;
      resident_input_ids: string[] | null;
      exited_input_ids: string[] | null;
      truncated: boolean;
    };
  }[];
  authority: {
    status: "available" | "unavailable";
    reason_code: string | null;
    consciousness_revision: number | null;
    targets: {
      used: number | null;
      limit: number;
    };
    authority_bytes: {
      used: number | null;
      limit: number;
    };
    commitment_bytes: {
      used: number | null;
      limit: number;
    };
  };
  boundaries: {
    processed: {
      status: "available";
      basis: "cycle_records";
      sequence: number | null;
      contiguous: boolean;
      total: number;
      items: {
        cycle_id: string;
        start_sequence: number;
        end_sequence: number;
        state: string;
      }[];
      truncated: boolean;
    };
    index: {
      status: "available" | "unavailable";
      search_status: string | null;
      indexed_journal_sequence: string | null;
    };
  };
  integrity_notices: {
    total: number;
    items: {
      event_id: string;
      owner_id: string | null;
      owner_type: string | null;
      reason_code: string | null;
      next_action: string | null;
    }[];
    truncated: boolean;
  };
}
