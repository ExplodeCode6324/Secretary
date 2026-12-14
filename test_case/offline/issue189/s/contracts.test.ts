import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type {
  DiagnosticsBudget,
  DiagnosticsCall,
} from "../../../../src/pi_secretary/src/api/contracts.ts";
import {
  diagnosticsSnapshotVersion,
  diagnosticsVersion,
} from "../../../../src/pi_secretary/src/api/diagnostics-version.ts";
import { validate } from "../../../../src/pi_secretary/src/api/protocol.ts";
import { buildContext } from "../../../../src/pi_secretary/src/context.ts";
import type {
  Consciousness,
  Context,
  GenerationPolicy,
  MainPromptSnapshot,
  ModelCall,
} from "../../../../src/pi_secretary/src/contracts.ts";
import {
  base,
  hash,
  id,
  shape,
  Store,
} from "../../../../src/pi_secretary/src/store.ts";

const common = {
  ...diagnosticsVersion,
  watermark: {
    journal_sequence: "1",
    event_sequence: "0",
    owner_epoch: "1",
    journal_digest: hash("journal"),
  },
};

type Budget = NonNullable<Context["request_budget"]>;
const oldBudget = {
  estimated_tokens: 512,
  effective_context_window: 100000,
  requested_output_tokens: 4096,
  effective_output_tokens: 4096,
  tool_reserve_tokens: 0,
  safety_margin_tokens: 5000,
  usable_input_tokens: 90904,
  occupancy: 512 / 90904,
  count_method: "utf8_bytes_upper_estimate_v1",
  policy_id: "legacy",
  deployment_limit_verified: true,
} satisfies Budget;

function budget(
  role: NonNullable<Budget["role"]>,
  retry = false,
): Budget & DiagnosticsBudget {
  const twoTiers = role === "summary" || role === "alignment";
  const policy: GenerationPolicy = {
    version: 1,
    tier: retry ? "retry" : "initial",
    initial_request_output_tokens: 4096,
    retry_request_output_tokens: twoTiers ? 8192 : null,
    deployment_context_window: 100000,
    input_limit_tokens: null,
    role_output_limit_tokens: 4096,
    business_output_limit_tokens: null,
    requested_reasoning: role === "alignment" ? "off" : "low",
    adapter_reasoning: role === "alignment" ? "off" : "low",
    reasoning_fallback: null,
    reasoning_token_limit: "unsupported",
    reduction_reasons: retry ? ["role_limit"] : [],
    ...(role === "main" ? { memory_layout_version: 2 } : {}),
  };
  return {
    ...oldBudget,
    role,
    policy_id: hash(JSON.stringify({ role, policy })),
    catalog_context_window: 1000000,
    catalog_max_output_tokens: 384000,
    requested_output_tokens: retry ? 8192 : 4096,
    generation_policy: policy,
  };
}

test("Store reopens legacy and v2 prompt, checkpoint and call records without upgrading old shapes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "issue189-s-"));
  let store = await Store.open(dir);
  try {
    const scope = { session_id: id(), task_id: null, execution_id: null };
    const cs: Consciousness = {
      schema_version: 1,
      record_type: "Consciousness",
      ...base(),
      session_id: scope.session_id,
      items: [],
      pending_raw_refs: [],
      covered_event_ids: [],
      last_job_id: null,
    };
    store.commit([
      cs,
      {
        schema_version: 1,
        record_type: "Session",
        ...base(scope.session_id),
        state: "IDLE",
        owner_epoch: store.epoch,
        active_loop_id: null,
        claimed_input_ids: [],
        last_context_id: null,
        consciousness_id: cs.id,
        last_journal_seq: store.sequence,
        recovery_error: null,
      },
    ]);
    const system = {
      role: "system",
      content: "fixture",
      timestamp: 0,
    } as const;
    const snapshot: MainPromptSnapshot = {
      schema_version: 1,
      record_type: "MainPromptSnapshot",
      ...base(),
      session_id: scope.session_id,
      base_prompt_version: "fixture",
      instructions_revision: 0,
      system_prompt_hash: hash(system.content),
      system_message: store.put(system),
    };
    const rendered = {
      role: "user",
      content: "frozen",
      timestamp: 0,
      secretary_memory_header: {
        version: 2,
        session_id: scope.session_id,
        consciousness_id: cs.id,
        revision: cs.revision,
        content_sha256: hash("frozen"),
      },
    };
    const frozen = {
      memory_snapshot_ref: store.put(cs),
      memory_message_ref: store.put(rendered),
    };
    const current: MainPromptSnapshot = {
      ...snapshot,
      ...base(),
      memory_layout_version: 2,
      ...frozen,
    };
    function record(loop: string, policy: Budget) {
      return buildContext(
        store,
        [system],
        scope,
        "MAIN",
        "fixture",
        loop,
        100000,
        { captureKind: "MODEL_REQUEST", budget: policy },
      ).context;
    }
    const old = record(snapshot.id, oldBudget);
    const next = record(current.id, budget("main"));
    const checkpoint: Context = {
      ...record(current.id, oldBudget),
      capture_kind: "CHECKPOINT",
      ...frozen,
    };
    delete checkpoint.request_budget;
    function call(c: Context): ModelCall {
      return {
        schema_version: 1,
        record_type: "ModelCall",
        ...base(c.call_id),
        context_id: c.id,
        scope,
        transport_attempt: 1,
        state: "PREPARED",
        logical_key: hash(c.id),
        request: c.raw_context,
        response: null,
        started_at: null,
        completed_at: null,
        error: null,
      };
    }
    const prepared = { ...call(next), request_slot_id: hash("slot") };
    const records = [
      snapshot,
      current,
      old,
      next,
      checkpoint,
      call(old),
      prepared,
    ];
    store.commit(records);
    const sequence = store.sequence;
    for (const invalid of [
      { ...snapshot, memory_layout_version: 2 },
      { ...current, memory_layout_version: 1 },
      { ...current, memory_layout_version: "2" },
      { ...current, memory_layout_version: undefined },
      {
        ...current,
        memory_message_ref: { ...frozen.memory_message_ref, sha256: "bad" },
      },
      { ...checkpoint, memory_snapshot_ref: undefined },
      { ...prepared, request_slot_id: "bad" },
      { ...prepared, logical_key: undefined },
    ])
      assert.throws(
        () =>
          store.commit([invalid as Context | MainPromptSnapshot | ModelCall]),
        /INVALID_CONTRACT/,
      );
    assert.equal(store.sequence, sequence);
    await store.close();
    store = await Store.open(dir);
    for (const r of records)
      assert.deepEqual(store.get(r.record_type, r.id), r);
    assert.deepEqual(store.read(frozen.memory_snapshot_ref), cs);
    assert.deepEqual(store.read(frozen.memory_message_ref), rendered);
    assert.throws(
      () => store.read({ ...frozen.memory_message_ref, sha256: hash("other") }),
      /CORRUPT_OBJECT/,
    );
    const roles = [
      "main",
      "task",
      "summary",
      "extraction",
      "alignment",
    ] as const;
    const purposes = {
      main: "MAIN",
      task: "TASK",
      summary: "COMPACTION",
      extraction: "COMPACTION",
      alignment: "ALIGNMENT",
    };
    for (const role of roles) {
      for (const retry of role === "summary" || role === "alignment"
        ? [false, true]
        : [false]) {
        const b = budget(role, retry);
        shape({ ...next, purpose: purposes[role], request_budget: b });
        validate("DiagnosticsBudget", b);
      }
    }
    validate("DiagnosticsOverview", {
      ...common,
      session_id: scope.session_id,
      roles: roles.map((role) => ({
        role,
        status: "available",
        configured_budget: budget(role),
      })),
      session: { state: "IDLE", active_loop_id: null },
      maintenance: {
        status: "unavailable",
        summaries: [],
        extractions: [],
        complete_cycle_status: "supported",
      },
      call_count: 0,
    });
    const b = budget("main");
    const policy = (patch: Record<string, unknown>) => ({
      ...b,
      generation_policy: { ...b.generation_policy, ...patch },
    });
    for (const invalid of [
      { ...b, role: undefined },
      { ...b, policy_id: "legacy" },
      { ...b, catalog_max_output_tokens: 0 },
      { ...b, requested_output_tokens: 0 },
      { ...b, effective_output_tokens: 2 ** 53 },
      { ...b, role: "task" },
      { ...b, role: "summary" },
      {
        ...budget("summary"),
        generation_policy: {
          ...budget("summary").generation_policy,
          retry_request_output_tokens: null,
        },
      },
      policy({ retry_request_output_tokens: -1 }),
      { ...b, generation_policy: null },
      policy({ version: 2 }),
      policy({ tier: "retry" }),
      policy({ retry_request_output_tokens: 1 }),
      policy({ initial_request_output_tokens: 0 }),
      policy({ business_output_limit_tokens: 1.5 }),
      policy({ role_output_limit_tokens: 2 ** 53 }),
      policy({ deployment_context_window: "100000" }),
      policy({ input_limit_tokens: -1 }),
      policy({ memory_layout_version: "2" }),
      policy({ requested_reasoning: "fast" }),
      policy({ adapter_reasoning: true }),
      policy({ reasoning_token_limit: 4096 }),
      policy({ reduction_reasons: ["role_limit", "role_limit"] }),
      policy({ secret: "forbidden" }),
      policy({ reasoning_fallback: undefined }),
    ]) {
      assert.throws(
        () => shape({ ...next, request_budget: invalid }),
        /INVALID_CONTRACT/,
      );
      assert.throws(
        () => validate("DiagnosticsBudget", invalid),
        /INVALID_REQUEST/,
      );
    }
  } finally {
    await store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("diagnostics v4 retains old fields, explicit zero and unknown, with strict generation and stop metadata", () => {
  const old: DiagnosticsCall = {
    ...common,
    id: id(),
    session_id: id(),
    task_id: null,
    execution_id: null,
    loop_id: id(),
    context_id: id(),
    purpose: "MAIN",
    role: "main",
    state: "RESPONSE_SAVED",
    model: null,
    adapter_version: "fixture",
    budget: oldBudget,
    usage: {
      status: "unknown",
      prompt_tokens: null,
      cached_input_tokens: null,
      uncached_input_tokens: null,
      output_tokens: null,
      fallback_reason: "USAGE_MISSING_OR_ZERO",
    },
    cache: {
      status: "unknown",
      cached_input_tokens: null,
      uncached_input_tokens: null,
    },
    latency_ms: null,
    request_evidence: {
      status: "unavailable",
      reference: null,
      semantic: null,
    },
    sources: {
      status: "unavailable",
      input_ids: [],
      resident_input_ids: null,
      exited_input_ids: null,
      exit_observation: "unknown",
      source_context_id: null,
      compaction_job_id: null,
    },
  };
  const wire = {
    output_field: "max_tokens",
    output_tokens: 4096,
    thinking_type: "enabled",
    reasoning_effort: "low",
  } as const;
  const current: DiagnosticsCall = {
    ...old,
    budget: budget("main"),
    wire_generation: wire,
    stop_reason: "length",
    usage: { ...old.usage, output_tokens: 4096, reasoning_tokens: 4096 },
  };
  for (const c of [
    old,
    current,
    { ...current, usage: { ...current.usage, reasoning_tokens: 0 } },
    {
      ...current,
      stop_reason: null,
      wire_generation: null,
      usage: { ...old.usage, reasoning_tokens: null },
    },
    {
      ...current,
      role: "alignment",
      purpose: "ALIGNMENT",
      budget: budget("alignment"),
      wire_generation: {
        ...wire,
        thinking_type: "disabled",
        reasoning_effort: null,
      },
    },
  ]) {
    validate("DiagnosticsCall", c);
    validate("DiagnosticsCalls", { ...common, items: [c], next_cursor: null });
  }
  for (const invalid of [
    { request_slot_id: hash("private") },
    { stop_reason: "unknown" },
    ...[-1, 2 ** 53, 1.5, "0"].map((reasoning_tokens) => ({
      usage: { ...current.usage, reasoning_tokens },
    })),
    ...[
      { output_tokens: 0 },
      { output_tokens: "4096" },
      { output_field: "maxTokens" },
      { thinking_type: true },
      { reasoning_effort: 1 },
      { body: "forbidden" },
    ].map((patch) => ({ wire_generation: { ...wire, ...patch } })),
  ])
    assert.throws(
      () => validate("DiagnosticsCall", { ...current, ...invalid }),
      /INVALID_REQUEST/,
    );
  assert.equal(diagnosticsSnapshotVersion(old), 4);
  assert.equal(
    diagnosticsSnapshotVersion({
      diagnostics_schema_version: "3",
      capability_version: 3,
    }),
    3,
  );
});
