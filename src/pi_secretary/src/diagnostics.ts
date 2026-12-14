import { abandonment, unknownCall } from "./model-recovery.ts";
import { diagnosticsVersion } from "./api/diagnostics-version.ts";
import { alignmentDiagnostics, evidenceRef } from "./alignment-diagnostics.ts";
import { recallDiagnostics } from "./recall-diagnostics.ts";
import {
  memoryDiagnostics,
  memoryReceiptDiagnostics,
} from "./memory-diagnostics.ts";
import {
  maintenanceDiagnostics,
  maintenanceOverview,
} from "./maintenance-diagnostics.ts";
import type { App } from "./app.ts";
import type {
  ModelCall,
  Context,
  ObjectRef,
  Execution,
  TaskPlan,
  CompactionJob,
  MemoryExtractionJob,
  Operation,
} from "./contracts.ts";
import { requestBudget, type BudgetRole } from "./budget.ts";
import type { ProviderUsage } from "./provider-usage.ts";
import type { DiagnosticsCall } from "./api/contracts.ts";
import { observeUsage } from "./request-fingerprint.ts";
import { ApiError } from "./api/protocol.ts";
import { waitingKindOf } from "./execution-utils.ts";
import type { RequestEvidence } from "./request-evidence.ts";

type Payload = {
  call_id: string;
  context_id: string;
  payload_ref: ObjectRef;
  request_budget?: Context["request_budget"];
  budget_override?: Partial<NonNullable<Context["request_budget"]>>;
  evidence?: RequestEvidence;
  resident_input_ids?: string[];
};
function wireGeneration(
  body: Record<string, unknown>,
): DiagnosticsCall["wire_generation"] {
  const fields = (
    ["max_tokens", "max_completion_tokens", "max_output_tokens"] as const
  ).filter((key) => Object.hasOwn(body, key));
  const value = body[fields[0]];
  if (
    fields.length !== 1 ||
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1
  )
    return null;
  const thinking = (body.thinking as { type?: unknown } | undefined)?.type;
  const effort =
    body.reasoning_effort ??
    (body.reasoning as { effort?: unknown } | undefined)?.effort;
  return {
    output_field: fields[0],
    output_tokens: value,
    thinking_type:
      thinking === "enabled" || thinking === "disabled" ? thinking : null,
    reasoning_effort:
      (
        [
          "none",
          "off",
          "minimal",
          "low",
          "medium",
          "high",
          "xhigh",
          "max",
        ] as const
      ).find((level) => effort === level) ?? null,
  };
}
type Projection = {
  mainRequests: { sequence: number; id: string | null }[];
  summaryOrder: string[];
  extractionOrder: string[];
  positions: Map<string, number>;
  order: string[];
  contexts: Map<string, Context>;
  filters: Map<string, string[]>;
  frame: number;
  calls: Map<string, ModelCall>;
  payloads: Map<string, Payload>;
  summaries: Map<string, CompactionJob>;
  extractions: Map<string, MemoryExtractionJob>;
};
const projections = new WeakMap<App["store"], Projection>();
function projection(app: App) {
  const store = app.store;
  let p = projections.get(store);
  if (!p)
    projections.set(
      store,
      (p = {
        mainRequests: [],
        summaryOrder: [],
        extractionOrder: [],
        positions: new Map(),
        order: [],
        contexts: new Map(),
        filters: new Map(),
        frame: 0,
        calls: new Map(),
        payloads: new Map(),
        summaries: new Map(),
        extractions: new Map(),
      }),
    );
  while (p.frame < store.projectionFrames.length) {
    const frame = store.projectionFrames[p.frame];
    for (const mutation of frame.mutations) {
      if (mutation.object_type === "ModelCall") {
        const r = store.read<ModelCall>(mutation.snapshot);
        if (!p.calls.has(r.id)) {
          p.positions.set(r.id, p.order.length);
          p.order.push(r.id);
          const ctx = store.get<Context>("Context", r.context_id);
          p.contexts.set(r.id, ctx);
          for (const [key, value] of Object.entries({
            role: ctx.request_budget?.role ?? "unknown",
            purpose: ctx.purpose,
            execution_id: r.scope.execution_id,
            loop_id: ctx.loop_id,
          })) {
            const index = key + ":" + value;
            const ids = p.filters.get(index) ?? [];
            ids.push(r.id);
            p.filters.set(index, ids);
          }
        }
        p.calls.set(r.id, r);
      }
      if (mutation.object_type === "CompactionJob") {
        const r = store.read<CompactionJob>(mutation.snapshot);
        if (!p.summaries.has(r.id)) p.summaryOrder.push(r.id);
        p.summaries.set(r.id, r);
      }
      if (mutation.object_type === "MemoryExtractionJob") {
        const r = store.read<MemoryExtractionJob>(mutation.snapshot);
        if (!p.extractions.has(r.id)) p.extractionOrder.push(r.id);
        p.extractions.set(r.id, r);
      }
    }
    for (const e of frame.log_records)
      if (e.event_type === "model.payload") {
        let payload: Payload;
        try {
          payload = store.read<Payload>(e.payload);
        } catch {
          // An unreadable envelope could itself be the first later Main
          // request. Do not skip across that gap or cache it after repair.
          if (
            e.scope.session_id === app.host.sessionID &&
            !e.scope.execution_id
          )
            p.mainRequests.push({ sequence: frame.sequence, id: null });
          projections.delete(store);
          continue;
        }
        const context = p.contexts.get(payload.call_id);
        if (
          context?.purpose === "MAIN" &&
          context.request_budget?.role === "main" &&
          context.id === payload.context_id &&
          context.session_id === app.host.sessionID &&
          !context.execution_id &&
          e.scope.session_id === context.session_id
        )
          p.mainRequests.push({
            sequence: frame.sequence,
            id: payload.call_id,
          });
        p.payloads.set(payload.call_id, {
          call_id: payload.call_id,
          context_id: payload.context_id,
          payload_ref: payload.payload_ref,
          request_budget: payload.request_budget,
          budget_override: payload.budget_override,
          evidence: payload.evidence,
          resident_input_ids: payload.resident_input_ids,
        });
      }
    p.frame++;
  }
  return p;
}
export function diagnosticsWatermark(app: App) {
  return {
    journal_sequence: String(app.store.sequence),
    event_sequence: String(app.store.eventSequence),
    journal_digest: app.store.digest,
    owner_epoch: String(app.store.epoch),
  };
}
export function diagnosticsQuery(app: App, route: string, q: URLSearchParams) {
  const allowed = new Set(
    route === "diagnostics/recall"
      ? ["kind", "id", "view", "cursor", "limit"]
      : route === "diagnostics/calls"
        ? ["role", "purpose", "execution_id", "loop_id", "cursor", "limit"]
        : route === "diagnostics/memory"
          ? ["kind", "state", "id", "cursor", "limit"]
          : route === "diagnostics/memory-receipts"
            ? ["id", "cursor", "limit"]
            : route === "diagnostics/alignment"
              ? ["view", "state", "id", "cursor", "limit"]
              : route === "diagnostics/maintenance"
                ? ["state", "id", "cursor", "limit"]
                : [],
  );
  for (const key of q.keys())
    if (!allowed.has(key) || q.getAll(key).length > 1)
      throw new ApiError("INVALID_QUERY");
  const p = projection(app),
    store = app.store;
  const common = {
    ...diagnosticsVersion,
    watermark: diagnosticsWatermark(app),
  };
  if (route === "diagnostics/alignment")
    return {
      ...common,
      ...alignmentDiagnostics(app, q, (sequence) => {
        // First observed later Main wire payload. Its presence is not evidence
        // that an answer understood or relied on this particular publication.
        let left = 0,
          right = p.mainRequests.length;
        while (left < right) {
          const mid = Math.floor((left + right) / 2);
          if (p.mainRequests[mid].sequence <= sequence) left = mid + 1;
          else right = mid;
        }
        const request = p.mainRequests[left];
        if (!request?.id) return null;
        const call = p.calls.get(request.id)!,
          ctx = p.contexts.get(request.id)!;
        return {
          call_id: request.id,
          context_id: ctx.id,
          journal_sequence: String(request.sequence),
          projected_consciousness_revision: ctx.consciousness_revision ?? null,
          request_ref: evidenceRef(p.payloads.get(request.id)?.payload_ref),
          response_ref: evidenceRef(call.response),
          state: call.state,
        };
      }),
    };
  if (route === "diagnostics/recall")
    return { ...common, ...recallDiagnostics(app, q) };
  if (route === "diagnostics/memory")
    return { ...common, ...memoryDiagnostics(app, q) };
  if (route === "diagnostics/memory-receipts")
    return { ...common, ...memoryReceiptDiagnostics(app, q) };
  if (route === "diagnostics/maintenance")
    return { ...common, ...maintenanceDiagnostics(app, q) };
  function callView(call: ModelCall) {
    const ctx = p.contexts.get(call.id)!,
      linked = p.payloads.get(call.id),
      payload = linked?.context_id === ctx.id ? linked : undefined;
    let wire: DiagnosticsCall["wire_generation"] = null;
    if (payload)
      try {
        wire = wireGeneration(store.read(payload.payload_ref));
      } catch {}
    let response:
      | {
          usage?: unknown;
          stopReason?: DiagnosticsCall["stop_reason"];
          secretary_raw_prompt_tokens?: number;
          secretary_raw_usage?: ProviderUsage | null;
        }
      | undefined;
    if (call.response)
      try {
        response = store.read(call.response);
      } catch {
        // A saved result can outlive its readable usage evidence.
        response = undefined;
      }
    const usage = observeUsage(
      response?.usage,
      call.state === "RESPONSE_SAVED",
      response?.secretary_raw_prompt_tokens,
      response?.secretary_raw_usage ??
        (ctx.request_budget?.generation_policy ? null : undefined),
    );
    const previous = payload?.evidence?.previous_call_id
      ? p.payloads.get(payload.evidence.previous_call_id)
      : undefined;
    const resident = payload?.resident_input_ids;
    const budget = ctx.request_budget
      ? {
          ...ctx.request_budget,
          ...payload?.request_budget,
          ...payload?.budget_override,
        }
      : null;
    if (
      budget &&
      payload?.budget_override &&
      !payload.budget_override.baseline_call_id
    )
      delete budget.baseline_call_id;
    return {
      ...common,
      id: call.id,
      session_id: call.scope.session_id,
      task_id: call.scope.task_id,
      execution_id: call.scope.execution_id,
      loop_id: ctx.loop_id,
      context_id: ctx.id,
      projected_consciousness_revision: ctx.consciousness_revision ?? null,
      current_authority_revision: ctx.current_authority_revision ?? null,
      purpose: ctx.purpose,
      role:
        payload?.request_budget?.role ?? ctx.request_budget?.role ?? "unknown",
      state: call.state,
      ...(ctx.purpose !== "ALIGNMENT" &&
      ctx.request_budget?.generation_policy &&
      unknownCall(store, call)
        ? {
            outcome_unknown: {
              expected_call_revision: call.revision,
              request_sha256: call.request.sha256,
              abandonment_operation_id: abandonment(store, call),
            },
          }
        : {}),
      model: payload?.evidence?.model_config ?? null,
      adapter_version: ctx.adapter_version,
      budget,
      usage,
      wire_generation: wire,
      stop_reason: response?.stopReason ?? null,
      cache: {
        status: usage.cached_input_tokens !== null ? "observed" : "unknown",
        cached_input_tokens: usage.cached_input_tokens,
        uncached_input_tokens: usage.uncached_input_tokens,
      },
      latency_ms:
        call.started_at && call.completed_at
          ? Math.max(
              0,
              Date.parse(call.completed_at) - Date.parse(call.started_at),
            )
          : null,
      request_evidence: payload
        ? {
            status: "available",
            reference: evidenceRef(payload.payload_ref),
            semantic: payload.evidence ?? null,
          }
        : { status: "unavailable", reference: null, semantic: null },
      sources: {
        status: resident ? "available" : "unavailable",
        input_ids: ctx.input_ids,
        resident_input_ids: resident ?? null,
        exited_input_ids:
          resident && previous?.resident_input_ids
            ? previous.resident_input_ids.filter((id) => !resident.includes(id))
            : null,
        exit_observation:
          resident && previous?.resident_input_ids
            ? "request_difference_only"
            : "unknown",
        source_context_id: ctx.source_context_id ?? null,
        compaction_job_id: ctx.compaction_job_id ?? null,
      },
    };
  }
  if (route === "diagnostics/overview") {
    const roles = (
      ["main", "task", "summary", "extraction", "alignment"] as BudgetRole[]
    ).map((role) => ({
      role,
      status: "available",
      configured_budget: requestBudget(
        role === "task" ? app.scheduler.model : app.host.model,
        [],
        { role },
      ),
    }));
    return {
      ...common,
      session_id: app.host.sessionID,
      roles,
      world: {
        configured: !!app.world?.configured,
        search_status: app.world?.memorySearch.state ?? "not_configured",
        indexed_journal_sequence:
          app.world?.memorySearch &&
          ["ready", "rebuilding"].includes(app.world.memorySearch.state)
            ? String(app.world.memorySearch.indexedSequence)
            : null,
        input_exit:
          app.world?.memorySearch.state === "ready" &&
          app.world.memorySearch.indexedSequence >= store.sequence
            ? "available"
            : "disabled_search_not_ready",
      },
      session: {
        state: app.host.session.state,
        active_loop_id: app.host.session.active_loop_id,
      },
      maintenance: {
        status:
          p.summaries.size || p.extractions.size ? "available" : "unavailable",
        summaries: p.summaryOrder
          .slice(-50)
          .map((id) => p.summaries.get(id)!)
          .map((j) => ({
            id: j.id,
            state: j.state,
            source_end_sequence: j.source_end_sequence,
          })),
        extractions: p.extractionOrder
          .slice(-50)
          .map((id) => p.extractions.get(id)!)
          .map((j) => ({
            id: j.id,
            state: j.state,
            merged: j.merged,
            next_attempt_at: j.next_attempt_at ?? null,
          })),
        summary_count: p.summaries.size,
        extraction_count: p.extractions.size,
        sample_limit: 50,
        ...maintenanceOverview(app),
      },
      call_count: p.calls.size,
    };
  }
  if (route === "diagnostics/calls") {
    const limit = Number(q.get("limit") ?? 50);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200)
      throw new ApiError("INVALID_LIMIT");
    const filter = ["role", "purpose", "execution_id", "loop_id"].map(
      (k) => [k, q.get(k)] as const,
    );
    let offset = 0,
      upper = p.order.length;
    const cursor = q.get("cursor");
    if (cursor) {
      try {
        const decoded = JSON.parse(Buffer.from(cursor, "base64url").toString());
        if (
          decoded.session !== app.host.sessionID ||
          JSON.stringify(decoded.filter) !== JSON.stringify(filter) ||
          !Number.isSafeInteger(decoded.offset) ||
          decoded.offset < 0 ||
          !Number.isSafeInteger(decoded.upper) ||
          decoded.upper < 1 ||
          decoded.upper > p.order.length ||
          p.order[decoded.upper - 1] !== decoded.boundary
        )
          throw Error();
        offset = decoded.offset;
        upper = decoded.upper;
      } catch {
        throw new ApiError("STALE_OR_INVALID_CURSOR", 409);
      }
    }
    // The projection is incremental; pagination reads no historical journal/CAS
    // bodies outside matched calls. Immutable references remain owner-only metadata.
    const selected = filter
      .filter(([, value]) => value !== null)
      .map(([key, value]) => p.filters.get(key + ":" + value) ?? []);
    selected.sort((a, b) => a.length - b.length);
    const rest = selected.slice(1).map((ids) => new Set(ids));
    const calls = selected.length
      ? selected[0].filter(
          (id) =>
            p.positions.get(id)! < upper && rest.every((ids) => ids.has(id)),
        )
      : p.order;
    const length = selected.length ? calls.length : upper;
    const end = Math.min(length, offset + limit);
    return {
      ...common,
      items: calls.slice(offset, end).map((id) => callView(p.calls.get(id)!)),
      next_cursor:
        end < length
          ? Buffer.from(
              JSON.stringify({
                session: app.host.sessionID,
                upper,
                boundary: p.order[upper - 1],
                filter,
                offset: end,
              }),
            ).toString("base64url")
          : null,
    };
  }
  const parts = route.split("/");
  if (parts.length === 3 && parts[1] === "calls") {
    const call = p.calls.get(parts[2]);
    if (!call) throw new ApiError("NOT_FOUND", 404);
    return callView(call);
  }
  if (parts.length === 3 && ["tasks", "executions"].includes(parts[1])) {
    const execution =
      parts[1] === "executions"
        ? store.find<Execution>("Execution", parts[2])
        : undefined;
    const task = store.find<TaskPlan>(
      "TaskPlan",
      execution?.task_id ?? parts[2],
    );
    if (!task || (parts[1] === "executions" && !execution))
      throw new ApiError("NOT_FOUND", 404);
    const executions = execution
      ? [execution]
      : store.indexed<Execution>("Execution", "task_id", [task.id]);
    return {
      ...common,
      task_id: task.id,
      executions: executions.map((e) => ({
        execution_id: e.id,
        state: e.state,
        task_mode: e.task_mode ?? "default",
        waiting_kind: waitingKindOf(e),
        external_session: e.external_session ?? null,
        world_admissions: store
          .indexed<Operation>("Operation", "scope.execution_id", [e.id])
          .filter((o) => o.world_admission)
          .map((o) => ({
            operation_id: o.id,
            state: o.state,
            mode: o.world_admission!.mode,
          })),
        call_ids: p.filters.get("execution_id:" + e.id) ?? [],
      })),
    };
  }
  throw new ApiError("NOT_FOUND", 404);
}
