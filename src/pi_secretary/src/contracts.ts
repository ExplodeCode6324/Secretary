/* Generated from src/contracts/contracts.schema.json. Do not hand-edit. */

export type SecretaryDemoV1 =
  | Session
  | Input
  | Context
  | ModelCall
  | Consciousness
  | CompactionJob
  | TaskProposal
  | TaskPlan
  | Execution
  | Dispatch
  | WorkerReceipt
  | Checkpoint
  | TaskResult
  | Feedback
  | DecisionRequest
  | Operation
  | AuthorizationRequest
  | ApprovalCommand
  | AuthorizationRule
  | SafetyRule
  | ProgramRegistration
  | Notification
  | OperationLogRecord
  | ArchiveManifest
  | WorldChange
  | WorldCatalogChange
  | WorldCommand
  | WorldQuery
  | WorldReadResult
  | CommandReceipt
  | RuntimeConfig
  | TaskQuery
  | TaskControlCommand
  | MemoryReadRequest
  | MemoryReadResult
  | TaskQueryResult
  | ProgramInvocation
  | ProgramResult
  | JournalTransaction
  | UserInstructions
  | MainPromptSnapshot
  | SettingsDraft
  | SettingsApplication
  | ExtractionRecovery
  | CoreIdentity
  | AssistantProfile
  | ClientRegistration
  | ApiCommand
  | MemoryExtractionJob
  | WorkScope
  | WakeTimer
  | PushTarget
  | PushDispatch
  | Attachment
  | AttachmentImport
  | FailureHandling
  | Guidance
  | GuidanceInjection
  | GuidanceReceipt
  | WorldEntity
  | WorldAssertion
  | WorldGenesis
  | MemoryItemState
  | MemoryDeltaReceipt
  | MaintenanceCycle
  | AlignmentSchedule
  | AlignmentSweep
  | AlignmentJob
  | AlignmentFinding;
/**
 * 宿主产生的 UUID；模型不可冒充宿主或 Master 身份。
 */
export type ID = string;
/**
 * UTC RFC3339；时区意图在 Trigger.timezone 另存。
 */
export type Time = string;
/**
 * Host 状态由领域模块推进，见 docs/state-machines.md
 */
export type HostState =
  | "STOPPED"
  | "RECOVERING"
  | "IDLE"
  | "RUNNING"
  | "CAPACITY_BLOCKED"
  | "RECOVERY_BLOCKED"
  | "DRAINING";
/**
 * 已保存原始字节 SHA-256 小写十六进制。
 */
export type Digest = string;
/**
 * 状态枚举对应 src/state_machine/catalog.json 的 Input
 */
export type InputState = "ACCEPTED" | "CLAIMED" | "HANDLED" | "WITHDRAWN";
/**
 * 相对 data_root 或 workspace_root；运行时拒绝绝对路径、..、符号链接越界。
 */
export type RelativePath = string;
/**
 * Call 状态由领域模块推进，见 docs/state-machines.md
 */
export type CallState =
  "PREPARED" | "IN_FLIGHT" | "RESPONSE_SAVED" | "INTERRUPTED" | "FAILED";
/**
 * Compaction 状态由领域模块推进，见 docs/state-machines.md
 */
export type CompactionState =
  "QUEUED" | "SUMMARIZING" | "VALIDATING" | "COMMITTED" | "STALE" | "FAILED";
export type Trigger = {
  [k: string]: unknown;
} & {
  kind: "IMMEDIATE" | "AT" | "INTERVAL" | "EVENT";
  at: Time | null;
  interval_seconds: number | null;
  anchor_at: Time | null;
  /**
   * IANA 时区；UTC 时写 Etc/UTC
   */
  timezone: string;
  event_source: string | null;
  predicate_id: string | null;
  missed_policy: "REPORT_ONLY" | "SKIP" | "CATCH_UP_ONE";
  overlap_policy: "QUEUE" | "SKIP";
};
export type ExecutorSpec = {
  [k: string]: unknown;
} & {
  kind: "AGENT" | "PROGRAM";
  agent_profile: string | null;
  program_id: ID | null;
  program_revision: number | null;
  /**
   * 程序参数须再通过登记的 parameters_schema 校验；agent 参数为 {}。
   */
  parameters: {
    [k: string]: unknown;
  };
};
/**
 * Task 执行模式：仅支持 default 或 strict。
 */
export type TaskMode = "default" | "strict";
/**
 * Task 执行模式的来源。
 */
export type TaskModeSource =
  | "DEFAULT_NORMALIZED"
  | "MASTER_EXPLICIT"
  | "MAIN_DERIVED"
  | "LEGACY_NORMALIZED";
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
 */
export type AcceptanceChecks = CriterionChecks[];
/**
 * Plan 状态由领域模块推进，见 docs/state-machines.md
 */
export type PlanState =
  "INITIALIZING" | "ACTIVE" | "PAUSED" | "INIT_FAILED" | "CLOSED";
/**
 * 执行生命周期与短期留存是独立维度；终结历史不可回到 RUNNING。
 */
export type Execution = {
  [k: string]: unknown;
} & {
  schema_version: 1;
  record_type: "Execution";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  task_id: ID;
  state: ExecutionState;
  retention_state: RetentionState;
  /**
   * task_id+trigger occurrence 唯一
   */
  occurrence_key: string;
  plan_revision: number;
  attempt_id: ID | null;
  owner_epoch: number;
  /**
   * @minItems 0
   */
  waiting_request_ids: ID[];
  /**
   * @minItems 0
   */
  condition_results: ConditionResult[];
  continuation_of: ID | null;
  /**
   * 待接续请求 ID，分派后换为子执行 ID；旧 parent-only 新建使用 task ID，结束或撤销释放。
   *
   * @minItems 0
   */
  pending_followup_ids: ID[];
  cancel_requested: boolean;
  started_at: Time | null;
  ended_at: Time | null;
  last_activity_at: Time;
  /**
   * 初始候选 172800，可配置；只限终结且无待处理。
   */
  retire_after_seconds: number;
  result_id: ID | null;
  checkpoint_id: ID | null;
  /**
   * @minItems 0
   */
  unknown_operation_ids: ID[];
  proposal_ref?: ObjectRef4;
  recovery_call_id?: ID;
  scope_id?: ID | null;
  workspace_binding?: {
    kind: "DIRECTORY" | "NONE";
    root_path: string;
    notes_path: string | null;
  };
  /**
   * Task 内永久创建轮次；恢复保留，旧记录启动补齐。
   */
  execution_round?: number;
  task_mode?: TaskMode;
  task_mode_source?: TaskModeSource;
  task_mode_revision?: number;
  task_mode_updated_at?: Time | null;
  task_mode_updated_by?: ("MASTER_UI" | "MAIN" | "CORE") | null;
  external_session?: ExternalSession | null;
};
/**
 * 状态枚举对应 src/state_machine/catalog.json 的 Execution
 */
export type ExecutionState =
  | "CREATED"
  | "WAIT_PRECONDITION"
  | "READY"
  | "DISPATCHING"
  | "RUNNING"
  | "WAIT_DECISION"
  | "WAIT_AUTH"
  | "CANCEL_REQUESTED"
  | "RESULT_UNKNOWN"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED";
/**
 * Retention 状态由领域模块推进，见 docs/state-machines.md
 */
export type RetentionState = "HOT" | "ARCHIVE_PENDING" | "RETIRED";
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
 * 短结论与执行引用；主会话读到时详情已保存。
 */
export type Feedback = {
  [k: string]: unknown;
} & {
  schema_version: 1;
  record_type: "Feedback";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  state: FeedbackState;
  task_id: ID;
  execution_id: ID;
  kind:
    | "RESULT"
    | "DECISION_REQUIRED"
    | "PROGRESS"
    | "UNKNOWN"
    | "AUTHORIZATION_REQUIRED";
  summary: string;
  detail_ref: ObjectRef;
  result_id: ID | null;
  decision_request_id: ID | null;
  input_id: ID | null;
  created_at: Time;
  scope_id?: ID | null;
  authorization_id?: ID;
  suppressed_at?: Time;
  suppressed_reason?: string;
};
/**
 * Feedback 状态由领域模块推进，见 docs/state-machines.md
 */
export type FeedbackState = "QUEUED" | "DELIVERED" | "HANDLED" | "SUPPRESSED";
/**
 * Decision 状态由领域模块推进，见 docs/state-machines.md
 */
export type DecisionState = "OPEN" | "ANSWERED" | "OBSOLETE" | "EXPIRED";
/**
 * 决策请求分类：普通信息缺失、外部条件确认、引导冲突或需 Master 决定。
 */
export type DecisionKind =
  | "INFO_REQUIRED"
  | "EXTERNAL_CONDITION"
  | "GUIDANCE_CONFLICT"
  | "MASTER_DECISION";
/**
 * 最终 gate 的单位；权限、取消、对象版本在此核验。
 */
export type Operation = {
  [k: string]: unknown;
} & {
  schema_version: 1;
  record_type: "Operation";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  scope: Scope;
  state: OperationState;
  action: ActionScope;
  authorization_id: ID | null;
  rule_id:
    | ID
    | null
    | (
        | "builtin:workspace-write"
        | "builtin:readonly-shell"
        | "builtin:task-default-shell"
        | "builtin:task-default-program"
        | "builtin:task-default-rfc"
        | "builtin:world-auto-v1"
      );
  rule_revision: number | null;
  owner_epoch: number;
  attempt_id: ID | null;
  retry_of: ID | null;
  receipt: ObjectRef | null;
  effect: "NOT_STARTED" | "APPLIED" | "NOT_APPLIED" | "PARTIAL" | "UNKNOWN";
  error: string | null;
  process?: {
    token: string;
    state: "STARTING" | "RUNNING" | "STOPPED" | "UNCONFIRMED";
    machine?: string;
    boot?: string;
    pid?: number;
    pgid?: number;
    start?: string;
  };
  generating_call_id?: ID;
  guidance_supersession?: {
    reason: "SUPERSEDED_BY_GUIDANCE";
    /**
     * @maxItems 64
     */
    guidance_ids: ID[];
    at: Time;
    evidence: ObjectRef;
  };
  world_admission?: WorldAdmission;
};
/**
 * 状态枚举对应 src/state_machine/catalog.json 的 Operation
 */
export type OperationState =
  | "PREPARED"
  | "WAIT_AUTH"
  | "AUTHORIZED"
  | "DISPATCHED"
  | "SUCCEEDED"
  | "FAILED"
  | "RESULT_UNKNOWN"
  | "CANCELLED";
/**
 * Main 声明的 World 变更来源分类；宿主独立核验真实来源事件与授权边界。
 */
export type WorldClaimKind =
  | "DIRECT_STATEMENT"
  | "EXPLICIT_CORRECTION"
  | "EXPLICIT_RETRACTION"
  | "INFERENCE"
  | "THIRD_PARTY_REPORT"
  | "AUTHORIZED_THIRD_PARTY";
/**
 * host/scheduler 私有记录，模型不可提交批准状态。
 */
export type AuthorizationRequest = {
  [k: string]: unknown;
} & {
  schema_version: 1;
  record_type: "AuthorizationRequest";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  state: AuthorizationState;
  operation_id: ID;
  action: ActionScope;
  scope: Scope;
  display_ref: ObjectRef6;
  display_hash: Digest;
  expires_at: Time | null;
  decision_id: ID | null;
  decided_at: Time | null;
  decided_by: "MASTER_UI" | null;
  consumed_at: Time | null;
  remembered_rule_id?: string | null;
};
/**
 * 状态枚举对应 src/state_machine/catalog.json 的 Authorization
 */
export type AuthorizationState =
  "PENDING" | "APPROVED" | "REJECTED" | "REVOKED" | "EXPIRED" | "CONSUMED";
/**
 * Program 状态由领域模块推进，见 docs/state-machines.md
 */
export type ProgramState = "REGISTERED" | "ENABLED" | "DISABLED";
/**
 * Notification 状态由领域模块推进，见 docs/state-machines.md
 */
export type NotificationState =
  "QUEUED" | "SENDING" | "SENT" | "FAILED" | "DELIVERY_UNKNOWN";
/**
 * WorldCommand 状态由领域模块推进，见 docs/state-machines.md
 */
export type WorldCommandState =
  | "RECEIVED"
  | "WAIT_AUTH"
  | "READY"
  | "APPLYING"
  | "COMMITTED"
  | "CONFLICT"
  | "REJECTED"
  | "RETRYABLE_ERROR";
export type WorkScope = {
  [k: string]: unknown;
} & {
  schema_version: 1;
  record_type: "Scope";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  name: string;
  description: string;
  kind: "DIRECTORY" | "NONE";
  root_path: string | null;
  notes_path: string | null;
  state: "ACTIVE" | "ARCHIVED";
  default_write?: "allow" | "ask";
};
export type AlignmentLane =
  "claim" | "current-work" | "history" | "forward-check";

/**
 * 逻辑主会话；状态变化由宿主单写，进程停止仍保留。
 */
export interface Session {
  schema_version: 1;
  record_type: "Session";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  state: HostState;
  owner_epoch: number;
  active_loop_id: ID | null;
  /**
   * @minItems 0
   */
  claimed_input_ids: ID[];
  last_context_id: ID | null;
  consciousness_id: ID;
  last_journal_seq: number;
  recovery_error: string | null;
  runtime_settings_hash?: Digest;
  model_retry_generation?: number;
  model_blocked_call?: ID | null;
}
/**
 * 外部输入；工具返回不创建此对象。
 */
export interface Input {
  schema_version: 1;
  record_type: "Input";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  session_id: ID;
  /**
   * producer 内稳定键
   */
  dedupe_key: string;
  producer: "MASTER" | "SCHEDULER" | "ENVIRONMENT" | "TIMER";
  state: InputState;
  payload: ObjectRef;
  loop_id: ID | null;
  received_at: Time;
  feedback_id: ID | null;
  /**
   * @minItems 1
   * @maxItems 4
   */
  attachments?: AttachmentBinding[];
  content_digest?: Digest;
  withdrawal?: {
    request_id: ID;
    at: Time;
    reason: "OWNER_WITHDRAWN";
  };
  failure_action?: FailureAction;
  guidance_id?: ID;
}
/**
 * 不可变对象引用；必须校验内容散列。
 */
export interface ObjectRef {
  path: RelativePath;
  sha256: Digest;
  /**
   * 原始字节长度
   */
  bytes: number;
  /**
   * 如 application/json；不得用摘要代替原件。
   */
  media_type: string;
}
export interface AttachmentBinding {
  attachment_id: ID;
  import_request_id: ID;
  name: string;
  content: ObjectRef;
  width: number;
  height: number;
}
export interface FailureAction {
  failure_key: string;
  expected_revision: string;
  action: "REDO" | "DISMISS";
}
/**
 * 不可变完整 CHECKPOINT 用于恢复；MODEL_REQUEST 使用完整归一化请求预算通过容量检查后才允许发送。
 */
export interface Context {
  schema_version: 1;
  record_type: "Context";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  session_id: ID | null;
  execution_id: ID | null;
  loop_id: ID;
  call_id: ID;
  purpose: "MAIN" | "TASK" | "COMPACTION" | "ALIGNMENT";
  /**
   * @minItems 1
   */
  messages: Message[];
  raw_context: ObjectRef2;
  provider_profile: string;
  adapter_version: string;
  tools_schema: ObjectRef;
  consciousness_revision: number | null;
  /**
   * @minItems 0
   */
  input_ids: ID[];
  /**
   * @minItems 0
   */
  pending_tool_call_ids: string[];
  token_budget: number;
  estimated_tokens: number;
  reserve_tokens: number;
  /**
   * @minItems 0
   */
  omitted_refs: ObjectRef[];
  /**
   * @minItems 0
   */
  wm_fact_versions: string[];
  capture_kind?: "CHECKPOINT" | "MODEL_REQUEST";
  base_prompt_version?: string;
  instructions_revision?: number;
  system_prompt_hash?: Digest;
  settings_application_id?: ID | null;
  request_budget?: {
    estimated_tokens: number;
    effective_context_window: number;
    requested_output_tokens: number;
    effective_output_tokens: number;
    tool_reserve_tokens: number;
    safety_margin_tokens: number;
    usable_input_tokens: number;
    occupancy: number;
    count_method:
      "utf8_bytes_upper_estimate_v1" | "local_tokenizer_envelope_v2";
    policy_id: string;
    deployment_limit_verified: boolean;
    vision_profile_id?: Digest;
    catalog_context_window?: number;
    catalog_max_output_tokens?: number;
    world_reserve_tokens?: number;
    observed_prompt_tokens?: number;
    role?: "main" | "task" | "summary" | "extraction" | "alignment";
    count_source?:
      "observed_usage" | "usage_derived_estimate" | "conservative_fallback";
    fallback_reason?: string | null;
    baseline_call_id?: string;
    generation_policy?: GenerationPolicy;
  };
  source_context_id?: ID | null;
  compaction_job_id?: ID | null;
  protected_from_index?: number;
  current_authority_revision?: number | null;
  memory_snapshot_ref?: ObjectRef;
  memory_message_ref?: ObjectRef;
}
/**
 * 逻辑消息；provider 扩展块由原始 context 对象保留。
 */
export interface Message {
  message_id: ID;
  role: "system" | "developer" | "user" | "assistant" | "tool";
  content: ObjectRef1;
  tool_call_id: string | null;
  /**
   * @minItems 0
   */
  source_event_ids: ID[];
}
/**
 * 完整内容，含多模态引用；不在此做摘要。
 */
export interface ObjectRef1 {
  path: RelativePath;
  sha256: Digest;
  /**
   * 原始字节长度
   */
  bytes: number;
  /**
   * 如 application/json；不得用摘要代替原件。
   */
  media_type: string;
}
/**
 * 不可变对象引用；必须校验内容散列。
 */
export interface ObjectRef2 {
  path: RelativePath;
  sha256: Digest;
  /**
   * 原始字节长度
   */
  bytes: number;
  /**
   * 如 application/json；不得用摘要代替原件。
   */
  media_type: string;
}
export interface GenerationPolicy {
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
 * 模型传输生命周期；完整响应保存后才解析工具请求。
 */
export interface ModelCall {
  schema_version: 1;
  record_type: "ModelCall";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  state: CallState;
  context_id: ID;
  scope: Scope;
  transport_attempt: number;
  request: ObjectRef;
  response: ObjectRef | null;
  started_at: Time | null;
  completed_at: Time | null;
  error: string | null;
  logical_key?: Digest;
  failure_kind?: "TRANSIENT" | "PERMANENT" | "CANCELLED" | "LOCAL";
  retry_at?: Time | null;
  alignment_http_402_ref?: ObjectRef | null;
  guidance_cutoff?: number;
  alignment_rejection_status?: number | null;
  alignment_rejection_source?: ("fetch" | "reported") | null;
  request_slot_id?: Digest;
}
/**
 * 日志定位：main 至少 session；task 必须 task 与 execution；跨域见语义校验。
 */
export interface Scope {
  session_id: ID | null;
  task_id: ID | null;
  execution_id: ID | null;
}
/**
 * 当前工作记忆；全部摘要提交与原文承接集合一次保存。
 */
export interface Consciousness {
  schema_version: 1;
  record_type: "Consciousness";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  session_id: ID;
  /**
   * @minItems 0
   */
  items: WorkItem[];
  /**
   * @minItems 0
   */
  pending_raw_refs: ObjectRef[];
  /**
   * @minItems 0
   */
  covered_event_ids: ID[];
  last_job_id: ID | null;
  commitments?: MemoryCommitment[];
  covered_event_sequence?: number;
  settings_application_id?: ID | null;
  /**
   * 设置切换已摘要的精确消息哈希，防止引用交叠造成重复。
   */
  covered_message_hashes?: Digest[];
  maintenance_version?: 3;
  memory_source_ref?: ObjectRef;
  memory_updated_at?: Time;
  context_compaction?: null | {
    job_id: ID;
    source_ref: ObjectRef;
    messages_ref: ObjectRef;
    source_end_sequence: number;
    attachment_form_version?: 1;
  };
  input_projection_ref?: ObjectRef;
  commitment_projection?: MemoryCommitment[];
  memory_projection?: {
    items_total: number;
    items_open: number;
    items_selected: number;
    commitments_total: number;
    commitments_open: number;
    commitments_selected: number;
  };
  legacy_items_ref?: ObjectRef;
}
/**
 * 事项不等于任务；未履行且无人承接的事项不退出。
 */
export interface WorkItem {
  item_id: ID;
  tier: "ACTIVE" | "QUIET" | "MINIMAL";
  summary: string;
  /**
   * @minItems 0
   */
  goals: string[];
  /**
   * @minItems 0
   */
  constraints: string[];
  /**
   * @minItems 0
   */
  decisions: string[];
  /**
   * @minItems 0
   */
  open_questions: string[];
  /**
   * @minItems 0
   */
  unfulfilled_commitments: string[];
  /**
   * @minItems 0
   */
  task_refs: ID[];
  /**
   * @minItems 1
   */
  source_refs: ObjectRef[];
  /**
   * 真实来源活动时间；旧数据无可证时间时为 null，整理不能制造活动。
   */
  last_activity_at: Time | null;
  pending_owner: ("MAIN" | "SCHEDULER") | null;
  revision?: number;
  progress?: "NONE" | "PARTIAL" | "WAITING";
  obligation_scope?: string;
  residual_scope?: string;
  source_event_ids?: ID[];
  last_source_sequence?: number;
  last_operation_id?: ID;
  semantic_at?: Time;
  interpretation?: string;
  last_receipt_id?: ID;
  state?: "OPEN" | "COMPLETED" | "CANCELLED";
}
export interface MemoryCommitment {
  id: ID;
  text: string;
  state: "OPEN" | "COMPLETED" | "CANCELLED";
  /**
   * @minItems 1
   */
  source_refs: ObjectRef[];
  task_refs: ID[];
  resolution_event_ids: ID[];
  source_batch?: CommitmentSourceBatch;
  revision?: number;
  progress?: "NONE" | "PARTIAL" | "WAITING";
  obligation_scope?: string;
  residual_scope?: string;
  source_event_ids?: ID[];
  last_source_sequence?: number;
  last_operation_id?: ID;
  last_activity_at?: Time;
  semantic_at?: Time;
  interpretation?: string;
  last_receipt_id?: ID;
}
/**
 * 新提取承诺的固定事件批次；缺省只按旧 Context 来源兼容，不能凭相同 blob 推断事件归属。
 */
export interface CommitmentSourceBatch {
  owner_type: "CompactionJob" | "SettingsApplication" | "MemoryExtractionJob";
  owner_id: ID;
  source_event_ids: ID[];
  source_end_sequence: number;
}
/**
 * 固定范围摘要任务；新增输入不纳入覆盖集合。
 */
export interface CompactionJob {
  schema_version: 1;
  record_type: "CompactionJob";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  state: CompactionState;
  session_id: ID;
  base_revision: number;
  /**
   * @minItems 0
   */
  source_event_ids: ID[];
  /**
   * @minItems 1
   */
  source_refs: ObjectRef[];
  candidate_ref: ObjectRef | null;
  /**
   * @minItems 0
   */
  covered_event_ids: ID[];
  /**
   * @minItems 0
   */
  validation_errors: string[];
  memory_version?: 2;
  attempt?: number;
  source_end_sequence?: number;
  mode?: "WORKING_MEMORY" | "CONTEXT_COMPACTION";
  policy_id?: string;
  progress_ref?: ObjectRef;
  source_start_sequence?: number;
  /**
   * 仅上下文裁剪：保留原文及当前协议后是否达到目标占用；false 不代表删除保留材料。
   */
  target_reached?: boolean;
  retry_round?: number;
  retry_generation?: number;
  next_attempt_at?: Time | null;
  final_candidate_ref?: ObjectRef;
  supplement_ref?: ObjectRef3;
}
/**
 * 不可变对象引用；必须校验内容散列。
 */
export interface ObjectRef3 {
  path: RelativePath;
  sha256: Digest;
  /**
   * 原始字节长度
   */
  bytes: number;
  /**
   * 如 application/json；不得用摘要代替原件。
   */
  media_type: string;
}
/**
 * 主会话只提出任务；不接受 authorized、grant 等模型声明。
 */
export interface TaskProposal {
  schema_version: 1;
  record_type: "TaskProposal";
  request_id: ID;
  request_hash: Digest;
  submitted_at: Time;
  session_id: ID;
  goal: string;
  /**
   * @minItems 0
   */
  constraints: string[];
  /**
   * @minItems 1
   */
  acceptance_criteria: string[];
  trigger: Trigger;
  /**
   * @minItems 0
   */
  preconditions: Precondition[];
  executor: ExecutorSpec;
  feedback_policy: FeedbackPolicy;
  deadline: Time | null;
  /**
   * @minItems 0
   */
  context_refs: ObjectRef[];
  parent_execution_id: ID | null;
  safety_rule_id: ID;
  /**
   * null 新建计划；非空在同一工作内按本轮正式要求创建新执行，parent 必须是该任务最新已结束执行。计划基线不变。
   */
  reuse_task_id: ID | null;
  /**
   * 正式提供的来源材料引用；接续只继承这些来源，再装配直接 parent 的执行证据。context_refs 包含本轮全部来源及派生历史证据。旧提案按 checkpoint/result 原件关联识别来源。
   */
  source_context_refs?: ObjectRef[];
  scope_id?: ID | null;
  /**
   * 仅新建任务的建议标题；Core 规范化分配，非身份。
   */
  title_candidate?: string;
  task_mode?: TaskMode;
  task_mode_source?: TaskModeSource;
  task_mode_revision?: number;
  task_mode_updated_at?: Time | null;
  task_mode_updated_by?: ("MASTER_UI" | "MAIN" | "CORE") | null;
  acceptance_checks?: AcceptanceChecks;
}
/**
 * 运行前提只引用已登记检查器，禁止运行模型提交的表达式。
 */
export interface Precondition {
  condition_id: ID;
  kind: "DEVICE_AVAILABLE" | "EXECUTION_SUCCEEDED" | "RESOURCE_PRESENT";
  /**
   * 登记设备/资源标识或 execution UUID
   */
  target: string;
  required_revision: string | null;
}
export interface FeedbackPolicy {
  /**
   * 一次性终结必须 true；周期可按约定筛选。
   */
  terminal: boolean;
  on_change: boolean;
  on_blocker: true;
  on_unknown: true;
  /**
   * @minItems 0
   */
  milestones: string[];
}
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
 * id 即 task_id；先保存计划再建幂等目录，agent 在可执行时由 dispatch 拉起。
 */
export interface TaskPlan {
  schema_version: 1;
  record_type: "TaskPlan";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  state: PlanState;
  proposal_request_id: ID;
  proposal_ref: ObjectRef;
  workspace: RelativePath;
  trigger: Trigger;
  /**
   * @minItems 0
   */
  preconditions: Precondition[];
  executor: ExecutorSpec;
  feedback_policy: FeedbackPolicy;
  next_due_at: Time | null;
  /**
   * @minItems 0
   */
  pending_occurrences: string[];
  /**
   * @minItems 0
   */
  active_execution_ids: ID[];
  deadline: Time | null;
  safety_rule_id: ID;
  initialization_error: string | null;
  /**
   * 已受理即时请求的唯一待执行表示；旧记录缺省为空。周期时间点仍使用 pending_occurrences。
   */
  pending_requests?: {
    request_id: ID;
    occurrence_key: ID;
    due_at: Time;
    proposal_ref: ObjectRef;
  }[];
  scope_id?: ID | null;
  /**
   * Core 数据域唯一且永久保留的标题；旧记录由启动迁移补齐。
   */
  title?: string;
  /**
   * 标题与固定轮次迁移完成版本。
   */
  identity_version?: 1;
  /**
   * 永久轮次高水位，不随退役或窗口变化降低。
   */
  execution_round_high_water?: number;
  task_mode?: TaskMode;
  task_mode_source?: TaskModeSource;
  task_mode_revision?: number;
  task_mode_updated_at?: Time | null;
  task_mode_updated_by?: ("MASTER_UI" | "MAIN" | "CORE") | null;
}
export interface ConditionResult {
  condition_id: ID;
  status: "MET" | "NOT_MET" | "UNKNOWN";
  checked_at: Time;
  /**
   * @minItems 0
   */
  evidence: ObjectRef[];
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
  error_fingerprint?: Digest;
}
/**
 * 不可变对象引用；必须校验内容散列。
 */
export interface ObjectRef4 {
  path: RelativePath;
  sha256: Digest;
  /**
   * 原始字节长度
   */
  bytes: number;
  /**
   * 如 application/json；不得用摘要代替原件。
   */
  media_type: string;
}
/**
 * 外部 Agent 或支持续跑的 PROGRAM 会话交接句柄，仅用于 Execution 续跑与原生 resume 交接。
 */
export interface ExternalSession {
  adapter: string;
  session_id: string;
  resume_command?: string | null;
  cwd?: string | null;
  resumable: boolean;
}
/**
 * Scheduler -> worker 固定分派；重复 attempt_id 返回既有回执，不重新起进程。
 */
export interface Dispatch {
  schema_version: 1;
  record_type: "Dispatch";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  task_id: ID;
  execution_id: ID;
  attempt_id: ID;
  owner_epoch: number;
  plan_revision: number;
  executor: ExecutorSpec;
  /**
   * Execution-bound root; legacy relative task/work retained
   */
  workspace: string;
  resume_checkpoint_id: ID | null;
  /**
   * @minItems 0
   */
  operation_ids: ID[];
  issued_at: Time;
  task_mode?: TaskMode;
  task_mode_source?: TaskModeSource;
  task_mode_revision?: number;
  task_mode_updated_at?: Time | null;
  task_mode_updated_by?: ("MASTER_UI" | "MAIN" | "CORE") | null;
}
/**
 * PID 仅线索；核对 worker_instance/attempt，不能凭 PID 判断同一进程。
 */
export interface WorkerReceipt {
  schema_version: 1;
  record_type: "WorkerReceipt";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  dispatch_id: ID;
  attempt_id: ID;
  execution_id: ID;
  owner_epoch: number;
  worker_instance_id: ID;
  pid: number | null;
  status: "STARTED" | "CHECKPOINT" | "EXITED" | "LOST";
  checkpoint_id: ID | null;
  exit_code: number | null;
  observed_at: Time;
}
/**
 * 宿主保存原 context + 接续说明；恢复不执行历史工具。
 */
export interface Checkpoint {
  schema_version: 1;
  record_type: "Checkpoint";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  task_id: ID;
  execution_id: ID;
  executor_kind: "AGENT" | "PROGRAM";
  context_id: ID | null;
  raw_context: ObjectRef | null;
  program_resume_ref: ObjectRef | null;
  continuation: ObjectRef;
  /**
   * @minItems 0
   */
  artifact_refs: ObjectRef[];
  /**
   * @minItems 0
   */
  completed_operation_ids: ID[];
  /**
   * @minItems 0
   */
  pending_operation_ids: ID[];
  /**
   * @minItems 0
   */
  pending_tool_call_ids: string[];
  adapter_version: string;
  provider_profile: string;
}
/**
 * 完整结果先可查询，再反馈简要结论；PARTIAL/UNKNOWN 不意味着执行已结束。
 */
export interface TaskResult {
  schema_version: 1;
  record_type: "TaskResult";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  task_id: ID;
  execution_id: ID;
  outcome:
    "SUCCEEDED" | "FAILED" | "CANCELLED" | "EXPIRED" | "PARTIAL" | "UNKNOWN";
  summary: string;
  /**
   * @minItems 0
   */
  limitations: string[];
  /**
   * @minItems 1
   */
  evidence: ObjectRef[];
  /**
   * @minItems 0
   */
  artifacts: Artifact[];
  detail_ref: ObjectRef;
  needs_action: boolean;
  verified_by: "PROGRAM_CHECK" | "MAIN_REVIEW" | "NOT_VERIFIED";
  observed_at: Time;
  scope_id?: ID | null;
  /**
   * @minItems 1
   */
  criterion_results?: CriterionResult[];
}
export interface Artifact {
  artifact_id: ID;
  name: string;
  content: ObjectRef;
  workspace_path: RelativePath;
  producing_operation_id: ID | null;
  /**
   * Task model explanation; NOT_VERIFIED. Absent for legacy results.
   */
  description?: string;
}
export interface CriterionResult {
  id: string;
  requirement: string;
  task_id: ID;
  execution_id: ID;
  result_id: ID;
  proposal_version: string;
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
  checked_at: Time;
}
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
export interface CheckReceipt {
  predicate: AcceptanceCheck;
  outcome: "PASS" | "FAIL" | "NOT_VERIFIED";
  reason: string;
  evidence: CheckEvidence | null;
}
/**
 * 普通决定通过 TaskControl；授权走独立接口。
 */
export interface DecisionRequest {
  schema_version: 1;
  record_type: "DecisionRequest";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  state: DecisionState;
  task_id: ID;
  execution_id: ID;
  question: string;
  /**
   * @minItems 0
   */
  options: string[];
  impact: string;
  /**
   * @minItems 0
   */
  materials: ObjectRef[];
  deadline: Time | null;
  answer: {
    [k: string]: unknown;
  } | null;
  answered_by: ("MAIN" | "MASTER") | null;
  answer_request_id: ID | null;
  required_answerer?: "MASTER";
  kind?: DecisionKind;
  /**
   * @maxItems 64
   */
  guidance_ids?: ID[];
}
export interface ActionScope {
  /**
   * 已登记操作类型，如 file.write、world.change；不能任意解释 natural-language。
   */
  action: string;
  /**
   * 规范化对象标识
   */
  resource: string;
  parameters_ref: ObjectRef5;
  parameters_hash: Digest;
  expected_resource_revision: string | null;
  /**
   * 宿主产生的 UUID；模型不可冒充宿主或 Master 身份。
   */
  intent_id: string;
}
/**
 * 不可变对象引用；必须校验内容散列。
 */
export interface ObjectRef5 {
  path: RelativePath;
  sha256: Digest;
  /**
   * 原始字节长度
   */
  bytes: number;
  /**
   * 如 application/json；不得用摘要代替原件。
   */
  media_type: string;
}
/**
 * World 变更准入结构化审计记录。
 */
export interface WorldAdmission {
  mode: "AUTO_POLICY" | "MANUAL_APPROVAL";
  policy_version: "world-admission-v1";
  basis:
    | "MASTER_EXPLICIT_FACT"
    | "MASTER_EXPLICIT_CORRECTION"
    | "MASTER_EXPLICIT_RETRACTION"
    | "MASTER_AUTHORIZED_THIRD_PARTY"
    | "MASTER_UI_APPROVAL";
  claim_kinds: WorldClaimKind[];
  source_event_ids: ID[];
  target_revisions: {
    [k: string]: number;
  };
  undo_window_until: Time | null;
  authorized_grant_id?: ID | null;
  semantic_fingerprint?: string | null;
  auto_eligible_indices?: number[];
}
/**
 * 不可变对象引用；必须校验内容散列。
 */
export interface ObjectRef6 {
  path: RelativePath;
  sha256: Digest;
  /**
   * 原始字节长度
   */
  bytes: number;
  /**
   * 如 application/json；不得用摘要代替原件。
   */
  media_type: string;
}
/**
 * 仅已认证 Master UI 可调用；身份取服务端 session，不能从 body 信任。
 */
export interface ApprovalCommand {
  schema_version: 1;
  record_type: "ApprovalCommand";
  request_id: ID;
  authorization_id: ID;
  expected_revision: number;
  display_hash: Digest;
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
 * 手工确认的持续规则，主会话无写入口；每次操作匹配当前 revision。
 */
export interface AuthorizationRule {
  schema_version: 1;
  record_type: "AuthorizationRule";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  state: "ENABLED" | "DISABLED";
  /**
   * @minItems 1
   */
  actions: string[];
  /**
   * @minItems 1
   */
  resource_prefixes: string[];
  parameter_constraints: ObjectRef7;
  valid_from: Time;
  expires_at: Time | null;
  created_by: "MASTER_UI";
  confirmation_ref: ObjectRef;
}
/**
 * 不可变对象引用；必须校验内容散列。
 */
export interface ObjectRef7 {
  path: RelativePath;
  sha256: Digest;
  /**
   * 原始字节长度
   */
  bytes: number;
  /**
   * 如 application/json；不得用摘要代替原件。
   */
  media_type: string;
}
/**
 * 只能收紧执行条件；不能生成授权或改变未知停止要求。
 */
export interface SafetyRule {
  schema_version: 1;
  record_type: "SafetyRule";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  created_by: "MASTER_UI" | "MAIN";
  max_known_failure_retries: number;
  /**
   * @minItems 0
   */
  retryable_error_codes: string[];
  require_no_effect_for_retry: true;
  stop_on_unknown: true;
  /**
   * @minItems 0
   */
  extra_checks: string[];
}
/**
 * 人工登记；dispatch 固定 revision+code digest，更新不改历史。
 */
export interface ProgramRegistration {
  schema_version: 1;
  record_type: "ProgramRegistration";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  state: ProgramState;
  name: string;
  description: string;
  /**
   * 受人工登记控制；参数用 argv，禁止模型拼 shell 字符串。
   */
  entrypoint: string;
  code_digest: Digest;
  parameters_schema: ObjectRef;
  result_schema: ObjectRef;
  /**
   * @minItems 0
   */
  preconditions: string[];
  /**
   * @minItems 0
   */
  operation_kinds: string[];
  supports_resume: boolean;
  maintained_by: "HUMAN";
  validation_ref: ObjectRef;
  /**
   * 外部适配器声明是否支持 strict 审批模式；缺省视为由 Core 强制执行（true）。
   */
  supports_task_mode_strict?: boolean;
  /**
   * 外部适配器声明是否支持 World/Store 隔离；缺省视为由 Core OS 沙箱强制执行（true）。
   */
  supports_world_isolation?: boolean;
}
/**
 * 主会话普通通知；独立于授权 UI 展示。
 */
export interface Notification {
  schema_version: 1;
  record_type: "Notification";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  state: NotificationState;
  session_id: ID;
  channel: string;
  message: ObjectRef;
  delivery_key: ID;
  receipt: ObjectRef | null;
  requested_at: Time;
  read_at?: Time | null;
}
/**
 * 逻辑原始日志；MAIN/TASK 并列，不替代任务查询状态。
 */
export interface OperationLogRecord {
  schema_version: 1;
  record_type: "OperationLogRecord";
  event_id: ID;
  stream: "MAIN" | "TASK" | "SYSTEM";
  scope: Scope;
  sequence: number;
  /**
   * 事件注册表命名；如 input.accepted / tool.result / authorization.approved。
   */
  event_type: string;
  occurred_at: Time;
  recorded_at: Time;
  actor: "MASTER_UI" | "MAIN" | "EXECUTOR" | "SCHEDULER" | "HOST" | "PROGRAM";
  payload: ObjectRef8;
  causation_id: ID | null;
  correlation_id: ID;
  /**
   * @minItems 0
   */
  related_object_ids: ID[];
}
/**
 * 不可变对象引用；必须校验内容散列。
 */
export interface ObjectRef8 {
  path: RelativePath;
  sha256: Digest;
  /**
   * 原始字节长度
   */
  bytes: number;
  /**
   * 如 application/json；不得用摘要代替原件。
   */
  media_type: string;
}
/**
 * 退出 Scheduler 前完整性检查；归档不删除长期历史。
 */
export interface ArchiveManifest {
  schema_version: 1;
  record_type: "ArchiveManifest";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  task_id: ID;
  execution_id: ID;
  /**
   * @minItems 0
   */
  log_event_ids: ID[];
  /**
   * @minItems 1
   */
  objects: ObjectRef[];
  verified_at: Time | null;
  retired_at: Time | null;
}
/**
 * 主会话或登记来源提案；SQL 内不保存授权范围。
 */
export interface WorldChange {
  schema_version: 1;
  record_type: "WorldChange";
  request_id: ID;
  change_id: ID;
  request_hash: Digest;
  source_id: ID;
  subject_id: ID;
  predicate_key: string;
  /**
   * 单值为空，多值为稳定实例键；不能用随机键逃避冲突。
   */
  scope_key: string;
  expected_revision: number;
  mode: "ASSERT" | "CORRECT" | "RETRACT";
  value:
    | string
    | number
    | boolean
    | null
    | {
        [k: string]: unknown;
      }
    | unknown[];
  object_entity_id: ID | null;
  assertion_id: ID;
  replaces_assertion_id: ID | null;
  resolve_conflict_id: ID | null;
  resolution_note: string | null;
  provenance: Provenance;
  valid_from: Time;
  valid_to: Time | null;
  fresh_until: Time | null;
}
export interface Provenance {
  source_kind: "MASTER" | "OBSERVATION" | "TASK_REPORT" | "MODEL_INFERENCE";
  /**
   * 宿主产生的 UUID；模型不可冒充宿主或 Master 身份。
   */
  source_id: string;
  /**
   * @minItems 1
   */
  evidence: EvidenceRef[];
  observed_at: Time | null;
  received_at: Time;
  /**
   * 对象和适用范围
   */
  scope: string;
  epistemic: "OBSERVED" | "REPORTED" | "INFERRED" | "UNRESOLVED";
}
/**
 * World Model 证据引用；同时定位原始事件与字节。
 */
export interface EvidenceRef {
  /**
   * 宿主产生的 UUID；模型不可冒充宿主或 Master 身份。
   */
  log_event_id: string;
  content: ObjectRef;
}
/**
 * 实体登记、名称修订、无有效状态引用时停用，以及不可变来源登记。模型提案经过授权后进入统一设置生效流程；谓词目录由迁移维护。
 */
export interface WorldCatalogChange {
  schema_version: 1;
  record_type: "WorldCatalogChange";
  request_id: ID;
  change_id: ID;
  request_hash: Digest;
  kind: "UPSERT_ENTITY" | "REGISTER_SOURCE" | "RETIRE_ENTITY";
  entity_id: ID | null;
  entity_kind:
    | (
        | "PERSON"
        | "ORGANIZATION"
        | "PROJECT"
        | "DEVICE"
        | "SERVICE"
        | "RESOURCE"
        | "GOAL"
      )
    | null;
  display_name: string | null;
  external_key: string | null;
  source_id: ID | null;
  source_kind:
    ("MASTER" | "OBSERVATION" | "TASK_REPORT" | "MODEL_INFERENCE") | null;
  source_key: string | null;
  description: string | null;
  expected_revision: number;
  /**
   * @minItems 1
   */
  evidence: EvidenceRef[];
  /**
   * 实体别名；缺省时保留已有值，空数组清空。
   *
   * @maxItems 20
   */
  aliases?: string[];
}
/**
 * 跨 JSON journal / PG 的桥接状态；PG commit receipt 才证明已写。
 */
export interface WorldCommand {
  schema_version: 1;
  record_type: "WorldCommand";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  state: WorldCommandState;
  change: WorldChange | WorldCatalogChange;
  operation_id: ID;
  receipt_ref: ObjectRef | null;
  error: string | null;
}
/**
 * memory_read 的 World Model 查询分支；游标绑定筛选与快照。
 */
export interface WorldQuery {
  schema_version: 1;
  record_type: "WorldQuery";
  request_id: ID;
  subject_id: ID | null;
  predicate_key: string | null;
  as_of: Time;
  include_history: boolean;
  limit: number;
  cursor: string | null;
}
/**
 * 空结果不自动解释为事实不存在；CONTESTED 全部候选可查询。
 */
export interface WorldReadResult {
  schema_version: 1;
  record_type: "WorldReadResult";
  request_id: ID;
  /**
   * @minItems 0
   */
  facts: WorldFact[];
  observed_db_at: Time;
  next_cursor: string | null;
  omitted_count: number;
  missing_reason: ("NOT_FOUND" | "UNAVAILABLE" | "FILTERED") | null;
}
export interface WorldFact {
  subject_id: ID;
  predicate_key: string;
  scope_key: string;
  slot_revision: number;
  assertion_id: ID;
  status: "ACTIVE" | "SUPPORTING" | "CONTESTED" | "RETRACTED" | "SUPERSEDED";
  value:
    | string
    | number
    | boolean
    | null
    | {
        [k: string]: unknown;
      }
    | unknown[];
  object_entity_id: ID | null;
  provenance: Provenance;
  valid_from: Time;
  valid_to: Time | null;
  freshness: "CURRENT" | "STALE" | "UNKNOWN";
  fresh_until: Time | null;
}
/**
 * 入口幂等回执；同 request_id 不同 hash 返回冲突。
 */
export interface CommandReceipt {
  schema_version: 1;
  record_type: "CommandReceipt";
  request_id: ID;
  request_hash: Digest;
  status: "ACCEPTED" | "REJECTED";
  object_id: ID | null;
  reason: string | null;
  journal_seq: number;
}
/**
 * 复核默认值见 demo_design/DECISIONS.md，参数不等于 BrainStorm 最终结论。
 */
export interface RuntimeConfig {
  schema_version: 1;
  record_type: "RuntimeConfig";
  data_root: string;
  workspace_root: string;
  /**
   * 仅环境变量名，不存口令
   */
  postgres_dsn_env: string;
  retention_seconds: number;
  context_budget: number;
  context_reserve: number;
  compaction_threshold: number;
  max_workers: number;
  max_frame_bytes: number;
  max_input_bytes: number;
}
/**
 * DETAIL 成功且 execution 仍 HOT 时刷新留存；LIST 不刷新。
 */
export interface TaskQuery {
  schema_version: 1;
  record_type: "TaskQuery";
  request_id: ID;
  kind: "CAPABILITIES" | "LIST" | "DETAIL";
  task_id: ID | null;
  execution_id: ID | null;
  limit: number;
  cursor: string | null;
}
/**
 * 普通任务控制；无 APPROVE 授权操作。
 */
export interface TaskControlCommand {
  schema_version: 1;
  record_type: "TaskControlCommand";
  request_id: ID;
  expected_revision: number;
  action:
    | "PAUSE_PLAN"
    | "RESUME_PLAN"
    | "CLOSE_PLAN"
    | "CANCEL_EXECUTION"
    | "ANSWER_DECISION";
  target_id: ID;
  answer: {
    [k: string]: unknown;
  } | null;
  decision_request_id: ID | null;
}
/**
 * MemoryUtil 统一读入口；WORLD 需 world_query，其余分支必须为空。
 */
export interface MemoryReadRequest {
  schema_version: 1;
  record_type: "MemoryReadRequest";
  request_id: ID;
  source: "WORLD" | "CONSCIOUSNESS" | "OPERATION_LOG";
  world_query: WorldQuery | null;
  /**
   * @minItems 0
   */
  item_ids: ID[];
  /**
   * @minItems 0
   */
  event_ids: ID[];
  /**
   * @minItems 0
   */
  object_refs: ObjectRef[];
  limit: number;
  cursor: string | null;
}
/**
 * 读取只读，不更改 authority 或引发异步新输入。
 */
export interface MemoryReadResult {
  schema_version: 1;
  record_type: "MemoryReadResult";
  request_id: ID;
  source: "WORLD" | "CONSCIOUSNESS" | "OPERATION_LOG";
  world_result: WorldReadResult | null;
  /**
   * @minItems 0
   */
  items: WorkItem[];
  /**
   * @minItems 0
   */
  records: OperationLogRecord[];
  next_cursor: string | null;
  omitted_count: number;
  missing_reason: ("NOT_FOUND" | "UNAVAILABLE" | "FILTERED") | null;
}
/**
 * RETIRED 不复活旧执行，返回历史引用。
 */
export interface TaskQueryResult {
  schema_version: 1;
  record_type: "TaskQueryResult";
  request_id: ID;
  /**
   * @minItems 0
   */
  plans: TaskPlan[];
  /**
   * @minItems 0
   */
  executions: Execution[];
  /**
   * @minItems 0
   */
  results: TaskResult[];
  /**
   * @minItems 0
   */
  programs: ProgramRegistration[];
  next_cursor: string | null;
  /**
   * @minItems 0
   */
  historical_refs: ObjectRef[];
  unavailable_reason: ("NOT_FOUND" | "RETIRED" | "UNAVAILABLE") | null;
}
/**
 * 程序 stdin JSON 协议；stdout 输出结果，stderr 过程日志；超大内容写文件并由宿主收录。
 */
export interface ProgramInvocation {
  schema_version: 1;
  record_type: "ProgramInvocation";
  dispatch_id: ID;
  execution_id: ID;
  program_id: ID;
  program_revision: number;
  code_digest: Digest;
  workspace: RelativePath;
  parameters: {
    [k: string]: unknown;
  };
  resume_ref: ObjectRef | null;
}
/**
 * 必须校验登记 result_schema；退出码 0 不足以证明业务成功。
 */
export interface ProgramResult {
  schema_version: 1;
  record_type: "ProgramResult";
  dispatch_id: ID;
  execution_id: ID;
  outcome: "SUCCEEDED" | "FAILED" | "WAITING" | "UNKNOWN";
  summary: string;
  detail: ObjectRef;
  /**
   * @minItems 0
   */
  artifacts: Artifact[];
  effect: "NOT_STARTED" | "APPLIED" | "NOT_APPLIED" | "PARTIAL" | "UNKNOWN";
  resume_ref: ObjectRef | null;
  /**
   * @minItems 1
   */
  evidence: ObjectRef[];
}
/**
 * 单写事务，frame 原始 payload 字节 checksum 外包；同帧全生效或全不生效。
 */
export interface JournalTransaction {
  schema_version: 1;
  record_type: "JournalTransaction";
  txn_id: ID;
  sequence: number;
  owner_epoch: number;
  previous_digest: Digest;
  /**
   * @minItems 0
   */
  mutations: Mutation[];
  /**
   * @minItems 0
   */
  log_records: OperationLogRecord[];
  /**
   * @minItems 0
   */
  receipts: CommandReceipt[];
  committed_at: Time;
}
/**
 * 服务端加载 snapshot 后按 object_type 校验并执行状态 guards；revision 必须 +1。
 */
export interface Mutation {
  object_type:
    | "Session"
    | "Input"
    | "Context"
    | "ModelCall"
    | "Consciousness"
    | "CompactionJob"
    | "TaskPlan"
    | "Execution"
    | "Dispatch"
    | "WorkerReceipt"
    | "Checkpoint"
    | "TaskResult"
    | "Feedback"
    | "DecisionRequest"
    | "Operation"
    | "AuthorizationRequest"
    | "AuthorizationRule"
    | "SafetyRule"
    | "ProgramRegistration"
    | "Notification"
    | "ArchiveManifest"
    | "WorldCommand"
    | "UserInstructions"
    | "MainPromptSnapshot"
    | "SettingsDraft"
    | "SettingsApplication"
    | "ExtractionRecovery"
    | "CoreIdentity"
    | "AssistantProfile"
    | "ClientRegistration"
    | "ApiCommand"
    | "MemoryExtractionJob"
    | "Scope"
    | "WakeTimer"
    | "PushTarget"
    | "PushDispatch"
    | "Attachment"
    | "AttachmentImport"
    | "FailureHandling"
    | "Guidance"
    | "GuidanceInjection"
    | "GuidanceReceipt"
    | "WorldEntity"
    | "WorldAssertion"
    | "WorldGenesis"
    | "MemoryItemState"
    | "MemoryDeltaReceipt"
    | "MaintenanceCycle"
    | "AlignmentSchedule"
    | "AlignmentSweep"
    | "AlignmentJob"
    | "AlignmentFinding";
  object_id: ID;
  expected_revision: number;
  new_revision: number;
  snapshot: ObjectRef;
}
/**
 * 当前有效的 Master 说明；UI 先保存草稿，完整摘要并重建 context 后与应用状态一次提交。
 */
export interface UserInstructions {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  record_type: "UserInstructions";
  content: string;
  updated_by: "MASTER_UI" | "DEFAULT";
}
export interface MainPromptSnapshot {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  record_type: "MainPromptSnapshot";
  session_id: ID;
  base_prompt_version: string;
  instructions_revision: number;
  system_prompt_hash: Digest;
  system_message: ObjectRef;
  settings_application_id?: ID | null;
  recall_ref?: ObjectRef;
  turn_context_message?: ObjectRef;
  turn_context_hash?: Digest;
  memory_layout_version?: 2;
  memory_snapshot_ref?: ObjectRef;
  memory_message_ref?: ObjectRef;
}
/**
 * Master 待应用修改；payload 为 SettingsPayload，不是有效设置。
 */
export interface SettingsDraft {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  record_type: "SettingsDraft";
  payload_ref: ObjectRef9;
}
/**
 * 不可变对象引用；必须校验内容散列。
 */
export interface ObjectRef9 {
  path: RelativePath;
  sha256: Digest;
  /**
   * 原始字节长度
   */
  bytes: number;
  /**
   * 如 application/json；不得用摘要代替原件。
   */
  media_type: string;
}
/**
 * 固定批次的设置应用；数据库提交后必须完成重建才可继续主会话。
 */
export interface SettingsApplication {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  record_type: "SettingsApplication";
  session_id: ID;
  state:
    | "QUEUED"
    | "SUMMARIZING"
    | "COMMITTING"
    | "REBUILDING"
    | "APPLIED"
    | "FAILED"
    | "BLOCKED";
  payload_ref: ObjectRef;
  /**
   * SettingsSource 固定来源、完整分片、原记忆、事件截止和精确 World 变更；定义见 settings-memory.ts。
   */
  source_ref: ObjectRef | null;
  /**
   * SettingsCandidate 的记忆事项、宿主承诺及已完成分片数；仅候选，不提前生效。
   */
  candidate_ref: ObjectRef | null;
  error: string | null;
  request_id: ID;
  request_hash: Digest;
  context_id: ID | null;
  /**
   * 已保存原始字节 SHA-256 小写十六进制。
   */
  runtime_settings_hash: string;
  summary_generation?: number;
  input_projection_ref?: ObjectRef;
  supplement_ref?: ObjectRef10;
}
/**
 * 不可变对象引用；必须校验内容散列。
 */
export interface ObjectRef10 {
  path: RelativePath;
  sha256: Digest;
  /**
   * 原始字节长度
   */
  bytes: number;
  /**
   * 如 application/json；不得用摘要代替原件。
   */
  media_type: string;
}
/**
 * 历史提取恢复记录，仅保留读取旧 journal；生产路径不再创建。
 */
export interface ExtractionRecovery {
  schema_version: 1;
  record_type: "ExtractionRecovery";
  id: ID;
  revision: number;
  updated_at: Time;
  session_id: ID;
  group_key: Digest;
  attempt_id: ID;
  parent_attempt_id: ID;
  request_id: ID;
  request_hash: Digest;
  binding_ref: ObjectRef;
  generation: number;
  owner_epoch: number;
  state: "CLAIMED" | "SUCCEEDED" | "FAILED" | "BLOCKED";
  call_id: ID | null;
  quotes: string[];
  error: string | null;
  binding_snapshot: RecoveryBinding;
  request_snapshot: RecoveryRequest;
}
export interface RecoveryBinding {
  /**
   * 宿主产生的 UUID；模型不可冒充宿主或 Master 身份。
   */
  authorization_id?: string;
  /**
   * UTC RFC3339；时区意图在 Trigger.timezone 另存。
   */
  issued_at?: string;
  /**
   * UTC RFC3339；时区意图在 Trigger.timezone 另存。
   */
  expires_at?: string;
  group_key: Digest;
  attempt_id: ID;
  expected_revision: number;
  policy: string;
  implementation_version: string;
  config_hash: Digest;
  source_hash: Digest;
  model_call_id: ID | null;
  model_request_hash: Digest | null;
  actual_payload_hash: Digest | null;
}
export interface RecoveryRequest {
  /**
   * 宿主产生的 UUID；模型不可冒充宿主或 Master 身份。
   */
  authorization_id?: string;
  /**
   * UTC RFC3339；时区意图在 Trigger.timezone 另存。
   */
  issued_at?: string;
  /**
   * UTC RFC3339；时区意图在 Trigger.timezone 另存。
   */
  expires_at?: string;
  request_id: ID;
  group_key: Digest;
  attempt_id: ID;
  expected_revision: number;
  policy: string;
  implementation_version: string;
  config_hash: Digest;
  source_hash: Digest;
  model_call_id: ID | null;
  model_request_hash: Digest | null;
  actual_payload_hash: Digest | null;
}
export interface CoreIdentity {
  schema_version: 1;
  record_type: "CoreIdentity";
  id: ID;
  revision: number;
  updated_at: Time;
  owner_id: ID;
}
export interface AssistantProfile {
  schema_version: 1;
  record_type: "AssistantProfile";
  id: ID;
  revision: number;
  updated_at: Time;
  name: string;
}
export interface ClientRegistration {
  schema_version: 1;
  record_type: "ClientRegistration";
  id: ID;
  revision: number;
  updated_at: Time;
  name: string;
  owner_id: ID;
}
export interface ApiCommand {
  schema_version: 1;
  record_type: "ApiCommand";
  id: ID;
  revision: number;
  updated_at: Time;
  owner_id: ID;
  command: string;
  request_hash: Digest;
  state: "ACCEPTED" | "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "UNKNOWN";
  arguments_ref: ObjectRef;
  resource_ids: {
    type: string;
    id: ID;
  }[];
  error_code: string | null;
  result_ref: ObjectRef | null;
}
/**
 * 冻结的承诺提取来源与有界维护重试；独立于摘要覆盖水位。
 */
export interface MemoryExtractionJob {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  record_type: "MemoryExtractionJob";
  session_id: ID;
  source_keys: Digest[];
  source_event_ids: ID[];
  source_end_sequence: number;
  source_ref: ObjectRef;
  evidence_ref: ObjectRef;
  existing_ref: ObjectRef | null;
  candidate_ref: ObjectRef | null;
  state: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED";
  merged: boolean;
  round: number;
  generation: number;
  next_attempt_at: Time | null;
  error: string | null;
  quotes: string[];
  call_id: ID | null;
  owner_id?: ID;
  progress_ref?: ObjectRef;
  task_refs?: ID[];
  policy_id?: string;
  packing_ref?: ObjectRef;
  ambiguous_quotes?: string[];
  merge_error?: string | null;
  merge_next_attempt_at?: Time | null;
  merge_attempts?: number;
  repaired_by?: ID;
  repaired_from?: ID;
}
/**
 * 主会话持久定时唤醒；FIRED 与唯一 TIMER Input 同事务提交。
 */
export interface WakeTimer {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  session_id: ID;
  record_type: "WakeTimer";
  at: Time;
  note: string;
  /**
   * @minItems 1
   */
  source_event_ids: ID[];
  state: "PENDING" | "FIRED" | "CANCELLED";
  fired_at: Time | null;
  cancelled_at: Time | null;
  input_id: ID | null;
}
export interface PushTarget {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  record_type: "PushTarget";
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
  after_sequence: number;
}
export interface PushDispatch {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  record_type: "PushDispatch";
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
export interface Attachment {
  schema_version: 1;
  record_type: "Attachment";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  import_request_id: ID;
  name: string;
  content: ObjectRef;
  width: number;
  height: number;
}
export interface AttachmentImport {
  schema_version: 1;
  record_type: "AttachmentImport";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  attachment_id: ID;
  expected_sha256: Digest;
  expected_bytes: number;
  reserved_bytes: number;
  state: "PENDING" | "READY" | "FAILED";
  error_code: string | null;
  validation_limits: {
    file_bytes: number;
    side: number;
    pixels: number;
  };
}
export interface FailureHandling {
  schema_version: 1;
  record_type: "FailureHandling";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  failure_key: string;
  session_id: ID;
  task_id: ID;
  execution_id: ID | null;
  result_id: ID | null;
  disposition: "UNRESOLVED" | "DISMISSED";
  dismissed_sequence: number | null;
  intent_id: ID;
  input_id: ID;
  action: "REDO" | "DISMISS";
  phase: "REQUESTED" | "LINKED" | "BLOCKED" | "DISMISSED";
  error: string | null;
  linked_request_id: ID | null;
  requirements_digest: Digest | null;
  tool_receipt: {
    id: ID;
    fingerprint: Digest;
    intent_id: ID;
    result: {
      [k: string]: unknown;
    };
  } | null;
}
/**
 * Durable exact-execution guidance; independent sent, received and adopted milestones.
 */
export interface Guidance {
  schema_version: 1;
  record_type: "Guidance";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  task_id: ID;
  execution_id: ID;
  session_id: ID;
  source: "MASTER" | "MAIN";
  source_ref: ObjectRef;
  request_id: ID;
  request_hash: Digest;
  text: ObjectRef;
  text_bytes: number;
  sequence: number;
  sent_at: Time;
  received_at: Time | null;
  guided_at: Time | null;
  disposition:
    "PENDING" | "ADOPTED" | "CONFLICT" | "CANNOT_APPLY" | "UNPROCESSED";
  receipt_id: ID | null;
  closed_reason: string | null;
}
/**
 * Host-only injection provenance. A queued message is not reception or model consumption.
 */
export interface GuidanceInjection {
  schema_version: 1;
  record_type: "GuidanceInjection";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  execution_id: ID;
  /**
   * @maxItems 64
   */
  guidance_ids: ID[];
  attempt_id: ID;
  message: ObjectRef;
  message_hash: Digest;
  message_index: number | null;
  checkpoint_id: ID | null;
  received_at: Time | null;
}
/**
 * Append-only validated disposition from the actual durable model request and response.
 */
export interface GuidanceReceipt {
  schema_version: 1;
  record_type: "GuidanceReceipt";
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  execution_id: ID;
  guidance_id: ID;
  call_id: ID;
  tool_call_id: string;
  outcome: "ADOPTED" | "CONFLICT" | "CANNOT_APPLY";
  explanation: string;
  effective_requirements: string;
  /**
   * @maxItems 64
   */
  conflicts_with: ID[];
  /**
   * @maxItems 64
   */
  resolution_refs: ID[];
  observed_at: Time;
}
export interface WorldEntity {
  schema_version: 1;
  record_type: "WorldEntity";
  id: ID;
  revision: number;
  updated_at: Time;
  kind:
    | "PERSON"
    | "ORGANIZATION"
    | "DEVICE"
    | "SERVICE"
    | "RESOURCE"
    | "PROJECT"
    | "GOAL";
  display_name: string;
  /**
   * @maxItems 32
   */
  aliases: string[];
  role: "MASTER" | "SECRETARY" | null;
  external_key: string | null;
  retired_at: Time | null;
}
export interface WorldAssertion {
  schema_version: 1;
  record_type: "WorldAssertion";
  id: ID;
  revision: number;
  updated_at: Time;
  subject_id: ID;
  predicate_key: string;
  topic: string;
  value: unknown;
  object_entity_id: ID | null;
  /**
   * @maxItems 20
   */
  keywords: string[];
  source_kind:
    "MASTER" | "OBSERVATION" | "TASK_REPORT" | "MODEL_INFERENCE" | "UNRESOLVED";
  evidence_event_ids: ID[];
  valid_from: Time;
  valid_to: Time | null;
  observed_at: Time;
  fresh_until: Time | null;
  note: string | null;
  status: "LIVE" | "SUPERSEDED" | "RETRACTED";
  replaces_id: ID | null;
  change_id: ID;
}
export interface WorldGenesis {
  schema_version: 1;
  record_type: "WorldGenesis";
  id: ID;
  revision: number;
  updated_at: Time;
  manifest_ref: ObjectRef;
  entity_count: number;
  assertion_count: number;
  mode: "FRESH" | "LEGACY";
  owner_id: ID;
}
export interface MemoryItemState {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  session_id: ID;
  record_type: "MemoryItemState";
  state: "OPEN" | "COMPLETED" | "CANCELLED";
  item: WorkItem;
}
export interface MemoryDeltaReceipt {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  session_id: ID;
  record_type: "MemoryDeltaReceipt";
  operation_id: string;
  payload_hash: Digest;
  target_id: ID;
  target_kind: "item" | "commitment";
  source_event_ids: ID[];
  expected_revision: number;
  actual_revision: number;
  result_ref: ObjectRef;
  semantic_at: Time;
  actor: "MAIN" | "MASTER_UI" | "HOST";
  change:
    | "create"
    | "progress"
    | "waiting"
    | "partial"
    | "complete"
    | "cancel"
    | "reopen"
    | "field_patch";
  origin?: "MAIN" | "ALIGNMENT" | "MASTER_UI" | "HOST";
  payload_ref?: ObjectRef;
  alignment_finding_id?: ID;
}
export interface MaintenanceCycle {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  session_id: ID;
  record_type: "MaintenanceCycle";
  owner_type: "CompactionJob" | "SettingsApplication";
  owner_id: ID;
  source_manifest_ref: ObjectRef;
  base_authority_ref: ObjectRef;
  source_start_sequence: number;
  source_end_sequence: number;
  policy_id: string;
  state: "PENDING" | "COMPLETE" | "SUPERSEDED" | "TERMINAL_FAILED";
  summary_state: "PENDING" | "SAVED" | "COMMITTED" | "NOT_REQUIRED";
  extraction_job_ids: ID[];
  required_source_keys: Digest[];
  dispositions_ref: ObjectRef;
  proof_ref: ObjectRef | null;
  completion_journal_sequence: number | null;
  superseded_by: ID | null;
  reason: string | null;
  first_error: string | null;
  next_attempt_at: Time | null;
  finalize_attempts: number;
  withdrawn_source_ids?: string[];
}
export interface AlignmentSchedule {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  session_id: ID;
  record_type: "AlignmentSchedule";
  domain: Digest;
  genesis: Digest;
  policy_id: string;
  state: "active" | "not_configured";
  period_seconds: number | null;
  config_version: number;
  config_hash: Digest;
  effective_at: Time;
  anchor_at: Time | null;
  next_due_at: Time | null;
  next_due_ms: string | null;
  pending: AlignmentDue | null;
  owner_job_id: ID | null;
  last_job_id: ID | null;
  sweep_id: ID | null;
}
export interface AlignmentDue {
  id: ID;
  first_due_at: Time;
  last_due_at: Time;
  config_version: number;
  coalesced: number;
}
export interface AlignmentSweep {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  session_id: ID;
  record_type: "AlignmentSweep";
  domain: Digest;
  genesis: Digest;
  policy_id: string;
  state: "IN_PROGRESS" | "COMPLETE" | "BLOCKED";
  generation: number;
  config_version: number;
  journal_sequence: number;
  journal_digest: Digest;
  upper_event_sequence: number;
  active_scope_ids: ID[];
  active_task_ids: ID[];
  next_lane: AlignmentLane;
  cursor_ref: ObjectRef;
  holes_ref: ObjectRef | null;
  hole_count: number;
  reviewed_count: number;
  last_job_id: ID;
}
export interface AlignmentJob {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  session_id: ID;
  record_type: "AlignmentJob";
  domain: Digest;
  genesis: Digest;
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
  owner_epoch: number;
  due: AlignmentDue;
  config_version: number;
  base_revision: number;
  sweep_id: ID | null;
  lane: AlignmentLane | null;
  selection_ref: ObjectRef | null;
  read_ref: ObjectRef | null;
  dependencies_ref: ObjectRef | null;
  call_id: ID | null;
  request_ref: ObjectRef | null;
  result_ref: ObjectRef | null;
  candidate_ref: ObjectRef | null;
  publication_ref: ObjectRef | null;
  first_error: string | null;
  last_error: string | null;
  failure_fingerprint: Digest | null;
  no_progress_count: number;
  next_attempt_at: Time | null;
  resumes: number;
  yields: number;
  replaces_id: ID | null;
  replaced_by: ID | null;
}
export interface AlignmentFinding {
  schema_version: 1;
  id: ID;
  /**
   * 宿主 CAS revision；从 1 开始。
   */
  revision: number;
  updated_at: Time;
  session_id: ID;
  record_type: "AlignmentFinding";
  domain: Digest;
  genesis: Digest;
  policy_id: string;
  state:
    | "PENDING_FORWARD_CHECK"
    | "UNRESOLVED"
    | "ADOPTED"
    | "REJECTED"
    | "SUPERSEDED"
    | "POINTER_ONLY"
    | "NO_CHANGE";
  job_id: ID;
  sweep_id: ID;
  finding_key: Digest;
  source_refs: AlignmentSourceRef[];
  source_sequence: number;
  quote_hash: Digest;
  provenance: string;
  target_kind: "item" | "commitment" | "world" | "pointer";
  target_id: string | null;
  target_revision: number | null;
  scope: string;
  details_ref: ObjectRef;
  dependencies_ref: ObjectRef;
  forward_ref: ObjectRef | null;
  forward_upper_sequence: number | null;
  next_attempt_at: Time | null;
  mutation_receipt_id: ID | null;
  world_receipt_ref: ObjectRef | null;
}
export interface AlignmentSourceRef {
  version: 1;
  domain: Digest;
  genesis: Digest;
  source: "world" | "log";
  id: string;
  revision: number;
  journal_sequence: number;
  payload_hash: Digest;
}

export interface AlignmentPublication {
  record_type: "AlignmentPublication";
  schema_version: 1;
  policy_id: string;
  session_id: ID;
  domain: Digest;
  genesis: Digest;
  job_id: ID;
  journal_sequence: number;
  state: "COMMITTED" | "NO_CHANGE";
  sweep_id: ID | null;
  finding_ids: ID[];
  candidate_ref: ObjectRef | null;
  dependencies_ref: ObjectRef | null;
  result_ref: ObjectRef | null;
  read_ref: ObjectRef | null;
  selection_ref: ObjectRef | null;
  receipts: ID[];
}
export interface ScopeImportParameters {
  version: 1;
  request: ScopeImportProposal;
  proposal: {
    name: string;
    description: string;
    kind: "NONE" | "DIRECTORY";
    root_path: string | null;
    notes_path: string | null;
    default_write: "allow" | "ask";
    identity: null | {
      device: string;
      inode: string;
    };
  };
  /**
   * @minItems 1
   * @maxItems 20
   */
  source_event_ids: string[];
  loop_id: string;
}
export interface ScopeImportProposal {
  name: string;
  description?: string;
  kind: "NONE" | "DIRECTORY";
  root_path?: string | null;
  notes_path?: string | null;
  default_write?: "allow" | "ask";
}

export type Contract = SecretaryDemoV1;
