import {
  abandonment,
  requestLogicalKey,
  transcript,
  unknownOutcome,
  unknownCall,
} from "./model-recovery.ts";
import { providerUsage, type ProviderUsage } from "./provider-usage.ts";
import { previousRequestEvidence } from "./request-evidence-index.ts";
import { residentInputIDs } from "./input-projection.ts";
import { requestEvidence, type RequestEvidence } from "./request-evidence.ts";
import {
  requestFingerprint,
  observeUsage,
  type RequestBaseline,
  type RequestFingerprint,
} from "./request-fingerprint.ts";
import { putEvidence } from "./evidence.ts";
import {
  effectiveTools,
  assertRequestBudget,
  recoveredBudget,
  modelPolicy,
  assertFinalPayload,
  requestBudget,
  type RequestBudget,
  type BudgetRole,
  streamBudgets,
  streamHooks,
  type StreamHooks,
  transcriptFingerprint,
} from "./budget.ts";
import { activitiesFor } from "./activity.ts";
import {
  createAssistantMessageEventStream,
  type AssistantMessage,
} from "@earendil-works/pi-ai";
import { previewsFor, type PreviewUpdate } from "./preview.ts";
import type { StreamFn } from "./model.ts";
import type {
  Scope,
  ModelCall,
  Context,
  AlignmentJob,
  MainPromptSnapshot,
  Session,
} from "./contracts.ts";
import { Store, base, now, revise, hash } from "./store.ts";
import { saveContext } from "./context.ts";
import {
  alignmentTransportBlocked,
  emptyRefusal,
  retryNow,
  retryWait,
  retryAfter,
  retryRuntime,
  transportFailure,
  transportStatus,
  modelLifetime,
  PROCESS_INTERRUPTED,
} from "./model-retry.ts";

// Only the direct, non-redirecting fetch can prove that no connection
// was made. A socket reset, a generic timeout or exception text cannot.
function connectionFailed(error: unknown) {
  if (!(error instanceof TypeError)) return false;
  const cause = error.cause;
  const errors = cause instanceof AggregateError ? cause.errors : [cause];
  return (
    errors.length > 0 &&
    errors.every(
      (e: NodeJS.ErrnoException) =>
        (e?.syscall === "getaddrinfo" &&
          ["ENOTFOUND", "EAI_AGAIN"].includes(e.code ?? "")) ||
        (e?.syscall === "connect" &&
          ["ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH"].includes(
            e.code ?? "",
          )) ||
        e?.code === "UND_ERR_CONNECT_TIMEOUT",
    )
  );
}

// Only the actual fetch response can witness a payment refusal. Do not
// infer it from a thrown status, a provider message, or an interrupted 2xx.
async function rejectionBytes(response: Response) {
  const reader = response.clone().body?.getReader();
  if (!reader) return null;
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return size ? Buffer.concat(chunks) : null;
      size += value.byteLength;
      if (size > 4096) return null;
      chunks.push(value);
    }
  } catch {
    return null;
  } finally {
    void reader.cancel().catch(() => {});
  }
}

function savedResponse(message: AssistantMessage) {
  const replay = createAssistantMessageEventStream();
  replay.push({
    type: "done",
    reason: message.stopReason as "stop" | "length" | "toolUse",
    message,
  });
  replay.end(message);
  return replay;
}
type StreamContext = Parameters<StreamFn>[1];
function mismatch(callID: string): never {
  throw Error("BUDGET_MODEL_RECOVERY_IDENTITY_MISMATCH:" + callID);
}
// A business slot is independent of the current policy. Look it up before
// deriving a concrete key. Never reopen an unversioned slot for dispatch.
function locateRequest(
  store: Store,
  model: Parameters<StreamFn>[0],
  context: StreamContext,
  scope: Scope,
  loopID: string,
  purpose: Context["purpose"],
  role: BudgetRole,
  generation: number,
  requestKey?: string,
  resume?: ModelCall,
  sourceContextID?: string | null,
) {
  const base = { scope, loopID, purpose, generation };
  const identity = requestKey ?? transcript(context);
  const slot = hash(JSON.stringify({ ...base, identity }));
  const body = hash(JSON.stringify(transcript(context)));
  const logicalKey = (budget: RequestBudget) =>
    requestLogicalKey(slot, body, budget);
  let last: ModelCall | undefined;
  let frozen: RequestBudget | undefined;
  let saved: StreamContext | undefined;
  let unresolved: string | undefined;
  for (const ctx of store.indexed<Context>("Context", "loop_id", [loopID])) {
    if (ctx.capture_kind === "CHECKPOINT" || ctx.purpose !== purpose) continue;
    const call = store.find<ModelCall>("ModelCall", ctx.call_id);
    if (!call) continue; // The context commit can precede PREPARED.
    const budget = ctx.request_budget;
    if (
      ctx.capture_kind !== "MODEL_REQUEST" ||
      !budget ||
      !call.logical_key ||
      call.context_id !== ctx.id ||
      !call.request_slot_id ||
      !budget.generation_policy
    )
      mismatch(call.id);
    // A manual resume can change the generation (and hence the slot).
    // Keep unconfirmed dispatches bound to this loop, purpose and role.
    // Alignment has its own reconciliation and replacement protocol.
    if (
      purpose !== "ALIGNMENT" &&
      budget.role === role &&
      call.scope.session_id === scope.session_id &&
      call.scope.execution_id === scope.execution_id &&
      call.scope.task_id === scope.task_id &&
      call.state !== "IN_FLIGHT" &&
      unknownCall(store, call)
    ) {
      if (!abandonment(store, call)) unresolved = call.id;
      else if (call.request_slot_id === slot)
        throw Error("BUDGET_MODEL_RECOVERY_ABANDONED:" + call.id);
    }
    if (call.request_slot_id !== slot) {
      // Different chunks and retries share a maintenance loop. An unfinished
      // transport, an explicit ID or the same checkpoint cannot be skipped.
      if (
        call.id === resume?.id ||
        call.logical_key === logicalKey(budget) ||
        call.state === "IN_FLIGHT" ||
        call.state === "PREPARED" ||
        purpose === "ALIGNMENT" ||
        (!generation &&
          sourceContextID &&
          sourceContextID === ctx.source_context_id)
      )
        mismatch(call.id);
      continue;
    }
    const request = store.read<StreamContext>(call.request);
    if (
      ctx.provider_profile !== model.id ||
      ctx.adapter_version !== "pi-0.87.0" ||
      ctx.session_id !== scope.session_id ||
      ctx.execution_id !== scope.execution_id ||
      JSON.stringify(call.scope) !== JSON.stringify(scope) ||
      budget.role !== role ||
      call.logical_key !== logicalKey(budget) ||
      call.transport_attempt !== (last?.transport_attempt ?? 0) + 1 ||
      (last &&
        (last.logical_key !== call.logical_key ||
          last.request.sha256 !== call.request.sha256 ||
          last.failure_kind !== "TRANSIENT" ||
          !last.retry_at)) ||
      hash(JSON.stringify(transcript(request))) !== body ||
      JSON.stringify(store.read(ctx.raw_context)) !==
        JSON.stringify(request.messages) ||
      (call.state === "RESPONSE_SAVED" && !call.response)
    )
      mismatch(call.id);
    last = call;
    frozen = budget;
    saved = request;
  }
  if (resume && last?.id !== resume.id) mismatch(resume.id);
  if (unresolved && last?.state !== "RESPONSE_SAVED")
    throw Error(unknownOutcome(unresolved));
  return { slot, logicalKey, last, frozen, saved };
}

// Check the durable slot before a recovered Main request can trigger any
// context change. The send path still performs all its own identity checks.
export function existingMainRequest(
  store: Store,
  model: Parameters<StreamFn>[0],
  session: Session,
  source: Context,
  context: StreamContext,
) {
  if (
    !session.active_loop_id ||
    session.active_loop_id !== source.loop_id ||
    session.last_context_id !== source.id
  )
    throw Error("PROMPT_CHECKPOINT_MISMATCH");
  const { last } = locateRequest(
    store,
    model,
    context,
    { session_id: session.id, task_id: null, execution_id: null },
    source.loop_id,
    "MAIN",
    "main",
    session.model_retry_generation ?? 0,
    undefined,
    undefined,
    source.id,
  );
  if (last) return true;
  // A new checkpoint ID or generation cannot hide a saved reply to this
  // same turn position. Its assistant message must advance the raw turn.
  for (const ctx of store.indexed<Context>("Context", "loop_id", [
    source.loop_id,
  ])) {
    if (
      ctx.purpose !== "MAIN" ||
      ctx.capture_kind !== "MODEL_REQUEST" ||
      !ctx.source_context_id
    )
      continue;
    const call = store.find<ModelCall>("ModelCall", ctx.call_id);
    if (call?.state !== "RESPONSE_SAVED") continue;
    const earlier = store.get<Context>("Context", ctx.source_context_id);
    if (earlier.messages.length >= source.messages.length) mismatch(call.id);
  }
  return false;
}

// No stream, including one containing tool calls, reaches Agent before durable success.
export function durableStream(
  store: Store,
  stream: StreamFn,
  scope: Scope,
  loopID: string,
  purpose: Context["purpose"],
  metadata: {
    role?: BudgetRole;
    guidanceCutoff?: () => number;
    checkGuidance?: (context: Parameters<StreamFn>[1], cutoff: number) => void;
    consciousnessRevision?: number | null;
    onPrepared?: (call: ModelCall) => void;
    onSaved?: (
      call: ModelCall,
      response: AssistantMessage,
      baseline?: RequestBaseline,
    ) => void;
    attemptID?: string;
    maxTokens?: number;
    tier?: "initial" | "retry";
    requestKey?: string;
    resumeCallID?: string;
    generation?: number;
    requestMetadata?: () => {
      sourceContextID?: string | null;
      compactionJobID?: string | null;
      consciousnessRevision?: number | null;
      currentAuthorityRevision?: number | null;
    };
    activityPhase?: "正在整理回复";
    observe?: (update: PreviewUpdate) => void;
  } = {},
): StreamFn {
  let count = 0;
  let baseline: RequestBaseline | undefined;
  return async (model, context, options) => {
    const resume =
      count === 0 && metadata.resumeCallID
        ? store.get<ModelCall>("ModelCall", metadata.resumeCallID)
        : null;
    if (resume) {
      baseline = undefined;
      if (
        JSON.stringify(resume.scope) !== JSON.stringify(scope) ||
        !resume.logical_key
      )
        throw Error("MODEL_RECOVERY_IDENTITY_MISMATCH");
      const stored = store.read<StreamContext>(resume.request);
      if (
        context.messages.length &&
        JSON.stringify(transcript(context)) !==
          JSON.stringify(transcript(stored))
      )
        mismatch(resume.id);
      context = stored;
    }
    if (
      purpose === "ALIGNMENT" &&
      (count > 0 ||
        !scope.session_id ||
        scope.execution_id ||
        scope.task_id ||
        (metadata.role !== undefined && metadata.role !== "alignment") ||
        effectiveTools(context.messages).length)
    )
      throw Error("ALIGNMENT_REQUEST_CONTRACT");
    options = {
      ...options,
      signal: AbortSignal.any([
        modelLifetime(store).signal,
        ...(options?.signal ? [options.signal] : []),
      ]),
    };
    if (++count > 20) throw Error("MODEL_CALL_LIMIT");
    const requestMetadata = metadata.requestMetadata?.();
    const role =
      metadata.role ??
      (purpose === "ALIGNMENT"
        ? "alignment"
        : purpose === "TASK"
          ? "task"
          : purpose === "COMPACTION"
            ? "summary"
            : "main");
    if (
      (purpose === "MAIN" && role !== "main") ||
      (purpose === "TASK" && role !== "task") ||
      (purpose === "COMPACTION" && role !== "summary" && role !== "extraction")
    )
      throw Error("BUDGET_ROLE_MISMATCH");
    const snapshot =
      purpose === "MAIN"
        ? store.find<MainPromptSnapshot>("MainPromptSnapshot", loopID)
        : undefined;
    if (
      snapshot &&
      (snapshot.session_id !== scope.session_id ||
        snapshot.memory_layout_version !== 2)
    )
      throw Error("BUDGET_MAIN_SNAPSHOT_MISMATCH");
    const budgetOptions = {
      baseline,
      role,
      tier: metadata.tier,
      maxTokens: metadata.maxTokens ?? options?.maxTokens,
    };
    const located = locateRequest(
      store,
      model,
      context,
      scope,
      loopID,
      purpose,
      role,
      metadata.generation ?? 0,
      metadata.requestKey,
      resume ?? undefined,
      requestMetadata?.sourceContextID,
    );
    let last = located.last;
    let budget: RequestBudget;
    if (last) {
      baseline = undefined;
      context = located.saved!;
      budget = recoveredBudget(
        model,
        context.messages,
        budgetOptions,
        located.frozen!,
        last.state === "RESPONSE_SAVED",
      );
    } else
      try {
        budget = assertRequestBudget(model, context.messages, budgetOptions);
      } catch (error) {
        let diagnostic: RequestBudget | undefined;
        try {
          diagnostic = requestBudget(model, context.messages, budgetOptions);
        } catch {}
        store.commit(
          [],
          [
            store.event(
              "model.capacity_blocked",
              {
                loop_id: loopID,
                purpose,
                model: model.id,
                provider: model.provider,
                api: model.api,
                request_ref: putEvidence(store, context),
                request_budget: diagnostic ?? null,
                source_context_id: requestMetadata?.sourceContextID ?? null,
                error: String(error),
                sent: false,
              },
              scope,
            ),
          ],
        );
        throw error;
      }
    const key = located.logicalKey(budget);
    const identity = JSON.stringify(modelPolicy(model));
    const guidanceCutoff = resume
      ? resume.guidance_cutoff
      : last
        ? last.guidance_cutoff
        : metadata.guidanceCutoff?.();
    if (!resume && !last && guidanceCutoff !== undefined)
      metadata.checkGuidance?.(context, guidanceCutoff);
    const observe = (update: PreviewUpdate) => {
      try {
        // Host judgment bodies must never enter interactive previews.
        if (purpose !== "ALIGNMENT") metadata.observe?.(update);
      } catch {}
    };
    if (last?.state === "RESPONSE_SAVED" && last.response) {
      metadata.onPrepared?.(last);
      observe({
        type: "start",
        id: last.id,
        loop: loopID,
        session: scope.session_id ?? "",
        ...(purpose === "TASK"
          ? {
              task_id: scope.task_id!,
              execution_id: scope.execution_id!,
              transport_attempt: last.transport_attempt,
              attempt_id: metadata.attemptID,
            }
          : {}),
      });
      observe({ type: "saved", id: last.id });
      const stored = store.read<
        AssistantMessage & {
          secretary_raw_prompt_tokens?: number;
          secretary_raw_usage?: ProviderUsage | null;
        }
      >(last.response);
      const {
        secretary_raw_prompt_tokens: _hostPrompt,
        secretary_raw_usage: _hostUsage,
        ...response
      } = stored;
      // Provider transcript replay excludes host-only diagnostic annotations.
      metadata.onSaved?.(last, response);
      return savedResponse(response);
    }
    if (
      purpose === "ALIGNMENT" &&
      (alignmentTransportBlocked(last) ||
        store.find<AlignmentJob>("AlignmentJob", loopID)?.replaced_by)
    )
      throw Error("ALIGNMENT_TRANSPORT_UNKNOWN");
    if (snapshot && last) {
      const session = store.get<Session>("Session", snapshot.session_id);
      const source = requestMetadata?.sourceContextID;
      if (
        session.active_loop_id !== loopID ||
        !source ||
        source !== session.last_context_id ||
        (session.model_retry_generation !== undefined &&
          session.model_retry_generation !== (metadata.generation ?? 0))
      )
        throw Error("BUDGET_MAIN_CHECKPOINT_MISMATCH:" + last.id);
    }
    // A lost external dispatch has no proof of rejection or debit. Retain
    // the call for reconciliation. Offline fixtures have no external effects.
    if (
      last?.state === "IN_FLIGHT" &&
      (model.provider !== "fixture" ||
        store.inFlightEpoch(last.id) === store.epoch)
    )
      throw Error(unknownOutcome(last.id));
    if (last?.state === "IN_FLIGHT") {
      last = revise(last, {
        state: "INTERRUPTED",
        failure_kind: "TRANSIENT",
        error: PROCESS_INTERRUPTED,
        completed_at: now(),
        retry_at: new Date(
          retryNow(store) + (last.transport_attempt === 1 ? 2000 : 10000),
        ).toISOString(),
      });
      store.commit([last]);
    }
    const failure = (call: ModelCall) =>
      Error(
        `MODEL_TRANSPORT_${call.failure_kind ?? "LOCAL"}:${call.id}: ${call.error ?? "failed"}`,
      );
    if (
      last &&
      last.state !== "PREPARED" &&
      (last.transport_attempt >= 3 || last.failure_kind !== "TRANSIENT")
    )
      throw failure(last);
    for (
      let attempt =
        last?.state === "PREPARED"
          ? last.transport_attempt
          : (last?.transport_attempt ?? 0) + 1;
      attempt <= 3;
      attempt++
    ) {
      options?.signal?.throwIfAborted();
      // Alignment yields ownership between transport attempts, including Retry-After.
      if (
        purpose === "ALIGNMENT" &&
        last?.retry_at &&
        Date.parse(last.retry_at) > retryNow(store)
      )
        throw failure(last);
      if (last?.retry_at && purpose !== "ALIGNMENT")
        await retryWait(
          store,
          Math.max(0, Date.parse(last.retry_at) - retryNow(store)),
          options?.signal,
        );
      options?.signal?.throwIfAborted();
      if (last) {
        const current = store.modelCallsFor(key).at(-1);
        if (current?.id !== last.id || current.revision !== last.revision)
          mismatch(last.id);
      }
      const input =
        last?.state === "PREPARED"
          ? store.get<Context>("Context", last.context_id)
          : saveContext(
              store,
              context.messages,
              scope,
              purpose,
              model.id,
              loopID,
              model.contextWindow,
              {
                consciousnessRevision: metadata.consciousnessRevision,
                captureKind: "MODEL_REQUEST",
                budget,
                ...requestMetadata,
              },
            );
      const call: ModelCall =
        last?.state === "PREPARED"
          ? last
          : {
              schema_version: 1,
              record_type: "ModelCall",
              ...base(input.call_id),
              state: "PREPARED",
              context_id: input.id,
              scope,
              transport_attempt: attempt,
              logical_key: key,
              request_slot_id: located.slot,
              ...(guidanceCutoff !== undefined
                ? { guidance_cutoff: guidanceCutoff }
                : {}),
              request: putEvidence(store, context),
              response: null,
              started_at: null,
              completed_at: null,
              error: null,
            };
      if (last?.state !== "PREPARED") store.commit([call]);
      metadata.onPrepared?.(call);
      const active = revise(call, { state: "IN_FLIGHT", started_at: now() });
      store.commit(
        [active],
        purpose === "TASK"
          ? [
              {
                ...store.event(
                  "model.task_preview",
                  {
                    call_id: call.id,
                    attempt_id: metadata.attemptID ?? null,
                    preview_epoch: previewsFor(store).epoch,
                  },
                  scope,
                ),
                causation_id: call.id,
              },
            ]
          : [],
      );
      observe({
        type: "start",
        id: call.id,
        loop: loopID,
        session: scope.session_id ?? "",
        ...(purpose === "TASK"
          ? {
              task_id: scope.task_id!,
              execution_id: scope.execution_id!,
              transport_attempt: call.transport_attempt,
              attempt_id: metadata.attemptID,
            }
          : {}),
      });
      const activity = activitiesFor(store),
        activityID = "model:" + call.id;
      const parent =
        purpose === "TASK"
          ? "task:" + scope.execution_id
          : purpose === "COMPACTION"
            ? (store.find("SettingsApplication", loopID)
                ? "settings:"
                : "compaction:") + loopID
            : null;
      try {
        activity.start(
          activityID,
          scope,
          purpose === "COMPACTION"
            ? "compaction"
            : purpose === "ALIGNMENT"
              ? "alignment"
              : "model",
          purpose === "COMPACTION"
            ? "正在整理记忆"
            : purpose === "ALIGNMENT"
              ? "正在核对记忆"
              : (metadata.activityPhase ?? "正在思考"),
          parent,
          { loop_id: loopID, call_id: call.id },
        );
      } catch {}
      const timeout = AbortSignal.timeout(
        retryRuntime.get(store)?.timeoutMs ?? 120000,
      );
      const signal = AbortSignal.any([
        ...(options?.signal ? [options.signal] : []),
        timeout,
      ]);
      let onAbort: () => void = () => {};
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => reject(signal.reason ?? Error("MODEL_ABORTED"));
        if (signal.aborted) onAbort();
        else signal.addEventListener("abort", onAbort, { once: true });
      });
      void aborted.catch(() => {});
      let status: number | undefined,
        fetchStatus: number | undefined,
        fetchStarted = false,
        notConnected = false,
        after: string | null = null,
        networkError: unknown;
      let refusal: Buffer | null = null;
      let raw: ProviderUsage | null = null;
      const capture = new AbortController();
      let complete: AssistantMessage | undefined;
      let finalFingerprint: RequestFingerprint | undefined;
      try {
        signal.throwIfAborted();
        if (identity !== JSON.stringify(modelPolicy(model)))
          throw Error("CAPACITY_PAYLOAD_MODEL_CHANGED");
        // A caller can reuse a TranscriptContext for multiple roles.
        // Scope both weak maps to this attempt, including overlapping calls.
        context = { ...context };
        streamBudgets.set(context, budget);
        let observed = false;
        const hooks: StreamHooks = {
          capture(response) {
            fetchStarted = true;
            if (!response.ok || capture.signal.aborted || observed) return;
            observed = true;
            try {
              void providerUsage(response.clone(), capture.signal)
                .then((value) => {
                  raw = value ?? null;
                })
                .catch(() => {});
            } catch {} // An uncloneable stream is not a transport failure.
          },
        };
        streamHooks.set(context, hooks);
        // Every transport attempt starts from the original preflight. Wire
        // measurements belong to its payload event, never its stored Context.
        const wireBudget = { ...budget };
        const response = await Promise.race([
          Promise.resolve(
            stream(model, context, {
              ...options,
              signal,
              maxRetries: 0,
              maxTokens: budget.effective_output_tokens,
              // SDK onResponse runs only after withResponse succeeds; fetch captures error headers too.
              fetch: async (url, init) => {
                try {
                  signal.throwIfAborted();
                  if (fetchStarted) throw Error("MODEL_MULTIPLE_FETCH");
                  fetchStarted = true;
                  const response = await (options?.fetch ?? globalThis.fetch)(
                    url,
                    purpose === "ALIGNMENT"
                      ? init
                      : { ...init, redirect: "error" },
                  );
                  // Capture a rejection before awaiting its body: cancellation
                  // during the read must not turn it into an unknown outcome.
                  fetchStatus = status = response.status;
                  if (purpose === "ALIGNMENT" && response.status === 402)
                    refusal = await rejectionBytes(response);
                  else hooks.capture(response);
                  after = response.headers.get("retry-after");
                  return response;
                } catch (error) {
                  notConnected =
                    purpose !== "ALIGNMENT" &&
                    !options?.fetch &&
                    !fetchStatus &&
                    !signal.aborted &&
                    connectionFailed(error);
                  networkError = error;
                  throw error;
                }
              },
              onResponse: async (response, actualModel) => {
                status = response.status;
                after = response.headers["retry-after"] ?? after;
                await options?.onResponse?.(response, actualModel);
              },
              onPayload: async (payload, actualModel) => {
                signal.throwIfAborted();
                const changed = await options?.onPayload?.(
                  payload,
                  actualModel,
                );
                signal.throwIfAborted();
                const final = changed === undefined ? payload : changed;
                let facts;
                try {
                  if (identity !== JSON.stringify(modelPolicy(actualModel)))
                    throw Error("CAPACITY_PAYLOAD_MODEL_CHANGED");
                  facts = assertFinalPayload(
                    actualModel,
                    final,
                    wireBudget,
                    context,
                    baseline,
                  );
                } catch (error) {
                  store.commit(
                    [],
                    [
                      store.event(
                        "model.capacity_blocked",
                        {
                          stage: "final",
                          loop_id: loopID,
                          purpose,
                          call_id: call.id,
                          context_id: input.id,
                          request_ref: call.request,
                          request_budget: wireBudget,
                          error: String(error),
                          sent: false,
                        },
                        scope,
                      ),
                    ],
                  );
                  throw error;
                }
                finalFingerprint = requestFingerprint(
                  actualModel,
                  final,
                  wireBudget.policy_id,
                );
                const previous = previousRequestEvidence(
                  store,
                  scope,
                  budgetOptions.role,
                );
                const evidence = requestEvidence(
                  store,
                  actualModel,
                  final,
                  budgetOptions.role,
                  context.messages,
                  previous,
                );
                store.commit(
                  [],
                  [
                    store.event(
                      "model.payload",
                      {
                        call_id: call.id,
                        context_id: input.id,
                        payload_ref: putEvidence(store, final),
                        count_method: wireBudget.count_method,
                        role: budgetOptions.role,
                        budget_override: {
                          estimated_tokens: wireBudget.estimated_tokens,
                          occupancy: wireBudget.occupancy,
                          count_source: wireBudget.count_source,
                          fallback_reason: wireBudget.fallback_reason,
                          ...(wireBudget.baseline_call_id
                            ? { baseline_call_id: wireBudget.baseline_call_id }
                            : {}),
                        },
                        evidence,
                        resident_input_ids:
                          purpose === "ALIGNMENT"
                            ? undefined
                            : scope.session_id
                              ? residentInputIDs(
                                  store,
                                  scope.session_id,
                                  context.messages,
                                )
                              : [],
                        ...facts,
                      },
                      scope,
                    ),
                  ],
                );
                hooks.payloadHash = hash(JSON.stringify(final));
                return final;
              },
              sessionId: scope.execution_id ?? scope.session_id ?? loopID,
            }),
          ),
          aborted,
        ]);
        const replay = createAssistantMessageEventStream();
        if (metadata.observe || purpose === "TASK") {
          const iterator = response[Symbol.asyncIterator]();
          while (true) {
            const next = await Promise.race([iterator.next(), aborted]);
            if (next.done) break;
            observe({ type: "event", id: call.id, event: next.value });
            if (purpose !== "TASK") replay.push(next.value);
          }
        }
        complete = await Promise.race([response.result(), aborted]);
        if (["aborted", "error"].includes(complete.stopReason))
          throw Error(complete.errorMessage ?? "MODEL_ABORTED");
        // Usage capture is best-effort metadata; never delay or retry a saved response
        // merely because the provider leaves its SSE connection open.
        await Promise.resolve();
        store.commit(
          [
            revise(active, {
              state: "RESPONSE_SAVED",
              response: store.put({
                ...complete,
                secretary_raw_usage: raw,
              }),
              completed_at: now(),
              error: null,
            }),
          ],
          [
            {
              ...store.event("model.response", complete, scope),
              causation_id: call.id,
            },
          ],
        );
        const observation = observeUsage(complete.usage, true, undefined, raw);
        baseline =
          finalFingerprint &&
          observation.validation === "provider_prompt_checked" &&
          observation.prompt_tokens !== null
            ? {
                fingerprint: finalFingerprint,
                promptTokens: observation.prompt_tokens,
                callID: call.id,
                transcript: transcriptFingerprint(
                  model,
                  context.messages,
                  budget,
                ),
              }
            : undefined;
        metadata.onSaved?.(
          store.get<ModelCall>("ModelCall", call.id),
          complete,
          baseline,
        );
        observe({ type: "saved", id: call.id });
        try {
          if (complete.stopReason === "length") {
            activity.step(activityID, "输出已截断");
            activity.end(activityID, "truncated");
          } else activity.end(activityID, "succeeded");
        } catch {}
        if (purpose === "TASK") return savedResponse(complete);
        if (metadata.observe) {
          replay.end(complete);
          return replay;
        }
        return response;
      } catch (error) {
        baseline = undefined;
        const current = store.get<ModelCall>("ModelCall", call.id);
        if (current.state === "RESPONSE_SAVED") throw error; // Storage/observer failures must never resend saved success.
        const observed =
          purpose === "ALIGNMENT" ? (fetchStatus ?? status) : status;
        const kind =
          notConnected && !options?.signal?.aborted
            ? "TRANSIENT"
            : transportFailure(
                timeout.aborted ? timeout.reason : (networkError ?? error),
                observed,
                options?.signal?.aborted,
              );
        const code = transportStatus(error, observed);
        const rejection =
          Number.isInteger(code) && code >= 400 && code <= 599 ? code : null;
        const witnessed = rejection !== null && rejection === fetchStatus;
        const refusalUnproven =
          !witnessed ||
          !!networkError ||
          signal.aborted ||
          (complete && !emptyRefusal(complete));
        // A broken 2xx stream is unknown even if the SDK calls it a
        // local parse error. Alignment retains its own rejection rules.
        const unresolved =
          purpose === "ALIGNMENT"
            ? (kind === "TRANSIENT" ||
                (kind === "CANCELLED" && fetchStarted && !witnessed)) &&
              refusalUnproven
            : model.provider !== "fixture" &&
              (fetchStarted || kind === "TRANSIENT" || kind === "PERMANENT") &&
              !(notConnected && (!complete || emptyRefusal(complete))) &&
              refusalUnproven;
        last = revise(current, {
          state: complete?.stopReason === "error" ? "FAILED" : "INTERRUPTED",
          response: complete ? store.put(complete) : null,
          // Attempt three has no retry_at even on a confirmed refusal.
          // Persist the outcome code alongside the original failure.
          error:
            unresolved && purpose !== "ALIGNMENT"
              ? unknownOutcome(call.id) + ": " + String(error)
              : String(error),
          completed_at: now(),
          failure_kind: kind,
          ...(purpose === "ALIGNMENT"
            ? {
                alignment_rejection_status: rejection,
                alignment_rejection_source: witnessed
                  ? "fetch"
                  : rejection
                    ? "reported"
                    : null,
                alignment_http_402_ref:
                  kind === "PERMANENT" &&
                  fetchStatus === 402 &&
                  refusal &&
                  !signal.aborted &&
                  !networkError
                    ? store.put(refusal, "text/plain")
                    : null,
              }
            : {}),
          retry_at:
            kind === "TRANSIENT" && attempt < 3 && !unresolved
              ? new Date(
                  retryNow(store) +
                    Math.max(
                      attempt === 1 ? 2000 : 10000,
                      retryAfter(after, retryNow(store)),
                    ),
                ).toISOString()
              : null,
        });
        store.commit(
          [last],
          complete ? [store.event("model.response", complete, scope)] : [],
        );
        observe({ type: "failed", id: call.id });
        try {
          activity.end(
            activityID,
            kind === "CANCELLED" ? "interrupted" : "failed",
            error,
          );
        } catch {}
        if (purpose === "ALIGNMENT") throw failure(last);
        if (unresolved && kind !== "CANCELLED")
          throw Error(unknownOutcome(last.id));
        if (kind !== "TRANSIENT" || attempt === 3) {
          if (
            complete &&
            ["error", "aborted"].includes(complete.stopReason) &&
            metadata.observe &&
            purpose !== "TASK" &&
            kind !== "CANCELLED"
          ) {
            const diagnostic = {
              ...complete,
              errorMessage: failure(last).message,
            };
            const failed = createAssistantMessageEventStream();
            failed.push({
              type: "error",
              reason: diagnostic.stopReason as "error" | "aborted",
              error: diagnostic,
            });
            failed.end(diagnostic);
            return failed;
          }
          throw failure(last);
        }
      } finally {
        capture.abort();
        streamHooks.delete(context);
        streamBudgets.delete(context);
        signal.removeEventListener("abort", onAbort);
      }
    }
    throw Error("MODEL_ATTEMPTS_EXHAUSTED");
  };
}
