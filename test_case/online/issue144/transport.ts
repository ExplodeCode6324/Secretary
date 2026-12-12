import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { writePrivateJSON } from "./facility.ts";
import { contentText } from "@earendil-works/pi-ai";
import {
  roleModel,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import {
  assertFinalPayload,
  streamBudgets,
} from "../../../src/pi_secretary/src/budget.ts";
import {
  acceptedWireModels,
  digest,
  model,
  provider,
  requestedModel,
  windowTokens,
  type ScenarioID,
} from "./workload.ts";
import type { Ledger, Reservation } from "./facility.ts";

export type Payload = {
  model: string;
  messages: { role: string; content: Parameters<typeof contentText>[0] }[];
};
export type CallEvidence = {
  step: string;
  role: string;
  final: Payload;
  bodyHash: string;
  estimate: number;
  output: number;
  effectiveWindow: number;
  pressure: number;
  returnedModels: string[];
  adapterModel: string;
  returnedProvider: string;
  usage?: unknown;
  responseText: string;
  reservation?: number;
  wireResponse: string | null;
};
export function hasText(
  payload: Payload,
  role: "system" | "user",
  text: string,
) {
  return payload.messages.some(
    (message) =>
      message.role === role &&
      message.content &&
      contentText(message.content).includes(text),
  );
}

// Assertion messages can contain entire compared payloads. Preserve only a
// narrow diagnostic code/canary; hash everything else without echoing secrets.
export function safePredispatchError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const first = message.split("\n")[0];
  return {
    message: /^[A-Z][A-Z0-9_]+(?::(?:MASTER|TASK)-E-CANARY-[a-z0-9]+)?$/.test(
      first,
    )
      ? first
      : "REDACTED_PREDISPATCH_ERROR",
    messageHash: digest(message),
  };
}

export function captureTransport(config: {
  scenario: ScenarioID;
  run: string;
  key: string;
  directory: string;
  ledger?: Ledger;
  forbiddenBodyHashes?: string[];
  offlineFetch?: (role: string, step: string, payload: Payload) => Response;
  record: (calls: CallEvidence[]) => void;
  check?: (
    role: string,
    step: string,
    payload: Payload,
  ) => void | Promise<void>;
}) {
  assert(Boolean(config.ledger) !== Boolean(config.offlineFetch));
  const calls: CallEvidence[] = [];
  const requests = path.join(config.directory, "requests");
  fs.mkdirSync(requests, { recursive: true, mode: 0o700 });
  const base = roleModel(model, config.key);
  let step = "startup";
  let stopped: Error | undefined;
  let priorDispatch = "";
  const ensureRunning = () => {
    if (stopped) throw stopped;
  };
  const stream: StreamFn = async (selected, context, options) => {
    ensureRunning();
    const budget = streamBudgets.get(context);
    assert(
      budget &&
        ["main", "summary", "extraction", "task"].includes(budget.role ?? ""),
      "ROLE_BUDGET_UNAVAILABLE",
    );
    assert.equal(selected.id, requestedModel);
    assert.equal(selected.provider, provider);
    const role = budget.role!;
    let final: Payload | undefined;
    let estimate = 0;
    let reservation: Reservation | undefined;
    let response: Response | undefined;
    let wire: Promise<string | null> | undefined;
    let bodyHash = "";
    let predispatchError: unknown;
    const currentStep = step;
    const requestFile = path.join(requests, randomUUID() + ".json");
    try {
      const result = await base.stream(selected, context, {
        ...options,
        signal: AbortSignal.any([
          ...(options?.signal ? [options.signal] : []),
          AbortSignal.timeout(120_000),
        ]),
        onPayload: async (payload, actualModel) => {
          const changed = await options?.onPayload?.(payload, actualModel);
          final = (changed ?? payload) as Payload;
          assert.equal(final.model, requestedModel);
          assert.equal(budget.effective_context_window, windowTokens);
          assert(
            budget.effective_output_tokens <=
              (role === "extraction" ? 4096 : 8192),
          );
          estimate = assertFinalPayload(
            actualModel,
            final,
            budget,
            context,
          ).inputTokens;
          try {
            await config.check?.(role, currentStep, final);
          } catch (error) {
            predispatchError = error;
            throw error;
          }
          return final;
        },
        fetch: async (url, init) => {
          ensureRunning();
          assert(
            final && !response && !reservation,
            "UNEXPECTED_WIRE_DISPATCH",
          );
          const endpoint = new URL(
            url instanceof Request ? url.url : String(url),
          );
          assert.equal(
            endpoint.origin,
            "https://api.deepseek.com",
            "OFFICIAL_PROVIDER_REQUIRED",
          );
          assert.match(endpoint.pathname, /^(?:\/v1)?\/chat\/completions$/);
          assert.equal(init?.method?.toUpperCase(), "POST");
          assert.equal(typeof init?.body, "string", "UNEXPECTED_WIRE_BODY");
          const body = init!.body as string;
          assert.deepEqual(
            JSON.parse(body),
            JSON.parse(JSON.stringify(final)),
            "FINAL_PAYLOAD_WIRE_MISMATCH",
          );
          bodyHash = digest(body);
          assert(
            !config.forbiddenBodyHashes?.includes(bodyHash),
            "SAVED_REQUEST_REDISPATCH_FORBIDDEN",
          );
          const progressKey = `${currentStep}:${role}:${bodyHash}`;
          assert.notEqual(
            progressKey,
            priorDispatch,
            "IDENTICAL_REQUEST_NO_PROGRESS",
          );
          priorDispatch = progressKey;
          if (config.ledger) {
            reservation = config.ledger.reserve({
              run: config.run,
              scenario: config.scenario,
              step: currentStep,
              role,
              bodyHash,
              provider,
              requestedModel,
            });
          }
          writePrivateJSON(requestFile, {
            state: "RESERVED_BEFORE_DISPATCH",
            run: config.run,
            scenario: config.scenario,
            step: currentStep,
            role,
            bodyHash,
            body,
            provider,
            requestedModel,
            reservation: reservation?.id,
            fixture: !!config.offlineFetch,
          });
          response = config.offlineFetch
            ? config.offlineFetch(role, currentStep, final)
            : await (options?.fetch ?? globalThis.fetch)(url, {
                ...init,
                redirect: "error",
              });
          wire = response
            .clone()
            .text()
            .catch(() => null);
          return response;
        },
      });
      const done = await result.result();
      if (!response) {
        const cause = safePredispatchError(
          predispatchError ?? done.errorMessage ?? "UNKNOWN_PREDISPATCH_ERROR",
        );
        writePrivateJSON(requestFile, {
          state: "REJECTED_BEFORE_DISPATCH",
          run: config.run,
          scenario: config.scenario,
          step: currentStep,
          role,
          reservation: null,
          dispatched: false,
          payloadHash: final ? digest(JSON.stringify(final)) : null,
          ...cause,
        });
        throw Error(`PROVIDER_REQUEST_NOT_DISPATCHED: ${cause.message}`);
      }
      assert(
        response && final,
        config.offlineFetch
          ? `PROVIDER_REQUEST_NOT_DISPATCHED: ${done.errorMessage ?? "unknown"}`
          : "PROVIDER_REQUEST_NOT_DISPATCHED",
      );
      const body = await wire;
      writePrivateJSON(requestFile.replace(/\.json$/, "-response.json"), {
        http: response.status,
        body,
        sha256: body === null || body === undefined ? null : digest(body),
        reservation: reservation?.id,
      });
      const events = (body ?? "")
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data: "))
        .map((line) => line.slice(6));
      const returnedModels = [
        ...new Set(
          events
            .filter((e) => e !== "[DONE]")
            .map((e) => (JSON.parse(e) as { model?: string }).model)
            .filter((value): value is string => Boolean(value)),
        ),
      ];
      const complete =
        response.ok &&
        events.includes("[DONE]") &&
        !["error", "aborted"].includes(done.stopReason);
      const failed =
        !response.ok &&
        response.status >= 400 &&
        response.status < 500 &&
        ![408, 409, 429].includes(response.status);
      if (reservation && (complete || failed)) {
        config.ledger!.complete({
          id: reservation.id,
          state: complete ? "RESPONSE_COMPLETE" : "RESPONSE_FAILED",
          http: response.status,
          returnedModels,
          returnedProvider: done.provider,
          adapterModel: done.model,
          stopReason: done.stopReason,
        });
      }
      const evidence = {
        step: currentStep,
        role,
        final,
        estimate,
        bodyHash,
        output: budget.effective_output_tokens,
        effectiveWindow: budget.effective_context_window,
        pressure: budget.occupancy,
        returnedModels,
        adapterModel: done.model,
        returnedProvider: done.provider,
        usage: done.usage,
        responseText: contentText(done.content),
        wireResponse: body ?? null,
        reservation: reservation?.id,
      };
      calls.push(evidence);
      config.record(calls);
      assert(complete, "PROVIDER_RESPONSE_UNCERTAIN_OR_FAILED");
      assert(
        returnedModels.length === 1 &&
          acceptedWireModels.some((allowed) => allowed === returnedModels[0]),
        "PROVIDER_RETURNED_UNVERIFIED_MODEL_STOPPED",
      );
      assert.equal(done.provider, provider, "ADAPTER_PROVIDER_MISMATCH");
      return result;
    } catch (error) {
      // A response or transport failure must also disable upstream automatic retries.
      stopped = error instanceof Error ? error : Error("TRANSPORT_STOPPED");
      throw stopped;
    }
  };
  return {
    calls,
    stream,
    ensureRunning,
    setStep: (value: string) => {
      ensureRunning();
      step = value;
    },
  };
}
