import { providerPromptTokens } from "./provider-usage.ts";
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
  assertFinalPayload,
  requestBudget,
  type RequestBudget,
  type BudgetRole,
  streamBudgets,
  transcriptFingerprint,
} from "./budget.ts";
import { activitiesFor } from "./activity.ts";
import {
  createAssistantMessageEventStream,
  type AssistantMessage,
} from "@earendil-works/pi-ai";
import { previewsFor, type PreviewUpdate } from "./preview.ts";
import type { StreamFn } from "./model.ts";
import type { Scope, ModelCall, Context, AlignmentJob } from "./contracts.ts";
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
      context = store.read<Parameters<StreamFn>[1]>(resume.request);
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
    const frozenBudget = resume
      ? store.get<Context>("Context", resume.context_id).request_budget
      : undefined;
    const budgetOptions = {
      baseline,
      role:
        metadata.role ??
        (purpose === "ALIGNMENT"
          ? ("alignment" as const)
          : purpose === "TASK"
            ? ("task" as const)
            : purpose === "COMPACTION"
              ? ("summary" as const)
              : ("main" as const)),
      maxTokens:
        frozenBudget?.effective_output_tokens ??
        metadata.maxTokens ??
        options?.maxTokens,
    };
    let budget: RequestBudget;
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
    // Agent-created prompt timestamps change on recovery; content and position do not.
    const key = hash(
      JSON.stringify({
        scope,
        loopID,
        purpose,
        generation: metadata.generation ?? 0,
        model: [model.provider, model.api, model.id, model.baseUrl],
        identity: metadata.requestKey ?? {
          ...context,
          messages: context.messages.map(({ timestamp, ...m }) => m),
        },
        maxTokens: budget.effective_output_tokens,
      }),
    );
    if (resume && key !== resume.logical_key)
      throw Error("MODEL_RECOVERY_IDENTITY_MISMATCH");
    const prior = store.modelCallsFor(key);
    let last = prior.at(-1);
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
        AssistantMessage & { secretary_raw_prompt_tokens?: number }
      >(last.response);
      const { secretary_raw_prompt_tokens: _hostUsage, ...response } = stored;
      // Provider transcript replay excludes host-only diagnostic annotations.
      metadata.onSaved?.(last, response);
      return savedResponse(response);
    }
    // Frozen request bytes also retain the original existing-ledger snapshot on replay.
    if (last) {
      context = store.read<Parameters<StreamFn>[1]>(last.request);
      budget = assertRequestBudget(model, context.messages, budgetOptions);
    }
    if (
      purpose === "ALIGNMENT" &&
      (alignmentTransportBlocked(last) ||
        store.find<AlignmentJob>("AlignmentJob", loopID)?.replaced_by)
    )
      throw Error("ALIGNMENT_TRANSPORT_UNKNOWN");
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
        after: string | null = null,
        networkError: unknown;
      let refusal: Buffer | null = null;
      let rawPrompt: number | undefined;
      let complete: AssistantMessage | undefined;
      let finalFingerprint: RequestFingerprint | undefined;
      try {
        signal.throwIfAborted();
        streamBudgets.set(context, budget);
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
                  if (purpose === "ALIGNMENT") signal.throwIfAborted();
                  const response = await (options?.fetch ?? globalThis.fetch)(
                    url,
                    init,
                  );
                  // Capture a rejection before awaiting its body: cancellation
                  // during the read must not turn it into an unknown outcome.
                  fetchStatus = status = response.status;
                  if (purpose === "ALIGNMENT" && response.status === 402)
                    refusal = await rejectionBytes(response);
                  else
                    void providerPromptTokens(response.clone(), (value) => {
                      rawPrompt = value;
                    });
                  after = response.headers.get("retry-after");
                  return response;
                } catch (error) {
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
                const changed = await options?.onPayload?.(
                  payload,
                  actualModel,
                );
                if (purpose === "ALIGNMENT") signal.throwIfAborted();
                const final = changed === undefined ? payload : changed;
                const facts = assertFinalPayload(
                  actualModel,
                  final,
                  budget,
                  context,
                  baseline,
                );
                finalFingerprint = requestFingerprint(
                  actualModel,
                  final,
                  budget.policy_id,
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
                        count_method: budget.count_method,
                        role: budgetOptions.role,
                        budget_override: {
                          estimated_tokens: budget.estimated_tokens,
                          occupancy: budget.occupancy,
                          count_source: budget.count_source,
                          fallback_reason: budget.fallback_reason,
                          ...(budget.baseline_call_id
                            ? { baseline_call_id: budget.baseline_call_id }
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
                ...(rawPrompt !== undefined
                  ? { secretary_raw_prompt_tokens: rawPrompt }
                  : {}),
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
        const observation = observeUsage(complete.usage, true, rawPrompt);
        baseline =
          finalFingerprint &&
          rawPrompt !== undefined &&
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
        const kind = transportFailure(
          timeout.aborted ? timeout.reason : (networkError ?? error),
          observed,
          options?.signal?.aborted,
        );
        const code = transportStatus(error, observed);
        const rejection =
          Number.isInteger(code) && code >= 400 && code <= 599 ? code : null;
        const witnessed = rejection !== null && rejection === fetchStatus;
        last = revise(current, {
          state: complete?.stopReason === "error" ? "FAILED" : "INTERRUPTED",
          response: complete ? store.put(complete) : null,
          error: String(error),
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
            kind === "TRANSIENT" &&
            attempt < 3 &&
            // An interrupted 2xx stream or unknown network outcome may have
            // been billed. Only retry a confirmed transient rejection.
            (purpose !== "ALIGNMENT" ||
              (witnessed &&
                !networkError &&
                !signal.aborted &&
                (!complete || emptyRefusal(complete))))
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
        signal.removeEventListener("abort", onAbort);
      }
    }
    throw Error("MODEL_ATTEMPTS_EXHAUSTED");
  };
}
