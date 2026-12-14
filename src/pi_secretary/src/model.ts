// Agent execution is upstream source, not a local reimplementation of its loop.
export { Agent } from "../../pi_resource/packages/agent/src/agent.ts";
export type {
  AgentMessage,
  AgentTool,
  StreamFn,
} from "../../pi_resource/packages/agent/src/types.ts";
import type { StreamFn } from "../../pi_resource/packages/agent/src/types.ts";
import {
  createAssistantMessageEventStream,
  contentText,
  type AssistantMessage,
  type Model,
  type Api,
} from "@earendil-works/pi-ai";
import {
  assertRequestBudget,
  assertFinalPayload,
  type BudgetRole,
  streamBudgets,
  streamHooks,
  streamReasoning,
  modelPolicy,
} from "./budget.ts";
import { fingerprintHash } from "./request-fingerprint.ts";
import { getModel, streamSimple } from "@earendil-works/pi-ai/compat";
export const fixtureModel: Model<Api> = {
  id: "secretary-fixture",
  name: "Offline fixture (not a language model)",
  api: "openai-completions",
  provider: "fixture",
  baseUrl: "http://127.0.0.1/disabled",
  reasoning: false,
  input: ["text"],
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  // The fixture counts UTF-8 bytes. Keep short Main turns below normal
  // maintenance pressure with the full World reserve and Task check schemas.
  contextWindow: 73_728,
  maxTokens: 4096,
};
export function replyStream(
  content: AssistantMessage["content"],
  model = fixtureModel,
) {
  const s = createAssistantMessageEventStream();
  const message: AssistantMessage = {
    role: "assistant",
    content,
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      totalTokens: 0,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    },
    stopReason: content.some((c) => c.type === "toolCall") ? "toolUse" : "stop",
    timestamp: Date.now(),
  };
  queueMicrotask(() => {
    s.push({
      type: "done",
      reason: message.stopReason as "stop" | "toolUse",
      message,
    });
    s.end(message);
  });
  return s;
}
export const fixtureStream: StreamFn = (model, context) => {
  const latest = context.messages
    .filter((m) => !("secretary_turn_context" in m))
    .at(-1);
  const system = context.messages
    .filter((m) => m.role === "system")
    .map((m) => JSON.stringify(m))
    .join(" ");
  // The offline provider only acknowledges slices. Semantic repairs require
  // a scripted fixture or a genuine provider judgment.
  if (
    context.messages.some(
      (m) =>
        m.role === "system" &&
        contentText(m.content).startsWith("ALIGNMENT_V1."),
    )
  ) {
    const packet = JSON.parse(contentText(latest!.content)) as {
      sources: { key: string }[];
    };
    return replyStream(
      [
        {
          type: "text",
          text: JSON.stringify({
            assessments: packet.sources.map(({ key }) => ({
              id: key,
              verdict: "uncertain",
              reason: "offline fixture",
            })),
            proposals: [],
          }),
        },
      ],
      model,
    );
  }
  // Offline extraction protocol only; never used by roleModel/live streams.
  if (system.includes("COMMITMENT_EXTRACTION:"))
    return replyStream([{ type: "text", text: '{"quotes":[]}' }], model);
  if (system.includes("TASK_EXECUTOR")) {
    const packet = [...context.messages]
      .reverse()
      .find(
        (m) =>
          m.role === "user" &&
          contentText(m.content).includes('"secretary.agent-task.v1"'),
      );
    const payload = packet
      ? JSON.parse(contentText(packet.content))
      : { assignment: { acceptance_criteria: [{ id: "C1" }] } };
    return replyStream(
      [
        {
          type: "toolCall",
          id: "complete-" + context.messages.length,
          name: "submit_result",
          arguments: {
            outcome: "SUCCEEDED",
            summary: "Offline fixture task finished",
            criteria: payload.assignment.acceptance_criteria.map(
              (c: { id: string }) => ({
                id: c.id,
                met: true,
                evidence: "Synthetic fixture only",
              }),
            ),
            artifacts: [],
            limitations: ["Offline synthetic result"],
          },
        },
      ],
      model,
    );
  }
  if (latest?.role === "toolResult")
    return replyStream(
      [
        {
          type: "text",
          text: "已保存结构化结果：" + contentText(latest.content),
        },
      ],
      model,
    );
  const text = latest ? contentText(latest.content) : "";
  if (system.includes("CONSCIOUSNESS")) {
    const previous = JSON.parse(text).previous_items as
      { item_id?: string; summary?: string }[] | undefined;
    const existing = previous?.find(
      (item) =>
        item.summary === "Offline fixture summary; source retained by host.",
    );
    return replyStream(
      [
        {
          type: "text",
          text: JSON.stringify({
            items: [
              {
                tier: "ACTIVE",
                summary: "Offline fixture summary; source retained by host.",
                ...(existing?.item_id ? { item_id: existing.item_id } : {}),
                goals: [],
                constraints: [],
                decisions: [],
                open_questions: [],
                unfulfilled_commitments: [],
                task_refs: [],
                pending_owner: "MAIN",
              },
            ],
          }),
        },
      ],
      model,
    );
  }
  if (text.startsWith("task:"))
    return replyStream(
      [
        {
          type: "toolCall",
          id: "task-" + context.messages.length,
          name: "task_propose",
          arguments: { goal: text.slice(5).trim() },
        },
      ],
      model,
    );
  return replyStream(
    [{ type: "text", text: "[离线验证模式] 已处理：" + text }],
    model,
  );
};
export type ModelConfig = { model: Model<Api>; stream: StreamFn };
export function modelConfig(role: "main" | "task" = "main"): ModelConfig {
  if (process.env.SECRETARY_MODE !== "live")
    return { model: fixtureModel, stream: fixtureStream };
  const prefix = role === "main" ? "SECRETARY_MAIN" : "SECRETARY_TASK";
  const provider =
      process.env[`${prefix}_PROVIDER`] ?? process.env.SECRETARY_PROVIDER,
    modelID = process.env[`${prefix}_MODEL`] ?? process.env.SECRETARY_MODEL;
  if (!provider || !modelID)
    throw Error("Live mode requires SECRETARY_PROVIDER and SECRETARY_MODEL");
  if (provider === "opencode" || provider === "opencode-go")
    throw Error("RETIRED_LIVE_PROVIDER: configure deepseek / deepseek-flash");
  const model = getModel(
    provider as Parameters<typeof getModel>[0],
    modelID as never,
  );
  if (!model) throw Error("Unknown Pi model");
  const apiKey = process.env[`${prefix}_API_KEY`];
  if (!apiKey) throw Error(`Live role ${role} requires ${prefix}_API_KEY`);
  return roleModel(model, apiKey, role);
}
export function roleModel(
  model: Model<Api>,
  apiKey: string,
  role: BudgetRole = "main",
): ModelConfig {
  // Credentials only live in this closure: never put them in Context or logs.
  const stream: StreamFn = (m, context, options) => {
    if (m.api !== "openai-completions" && m.api !== "openai-responses")
      throw Error(`CAPACITY_UNSUPPORTED_ADAPTER: ${m.api}`);
    if (options?.thinkingBudgets !== undefined)
      throw Error("BUDGET_REASONING_TOKEN_LIMIT_UNSUPPORTED");
    const identity = JSON.stringify(modelPolicy(m));
    const managed = streamBudgets.get(context);
    const hooks = streamHooks.get(context);
    const budget =
      managed ??
      assertRequestBudget(m, context.messages, {
        role,
        maxTokens: options?.maxTokens,
      });
    return streamSimple(m, context, {
      ...options,
      apiKey,
      maxRetries: 0,
      fetch: async (url, init) => {
        const response = await (options?.fetch ?? globalThis.fetch)(url, init);
        hooks?.capture(response);
        return response;
      },
      maxTokens: budget.effective_output_tokens,
      onPayload: async (payload, actualModel) => {
        const changed = await options?.onPayload?.(payload, actualModel);
        const final = changed === undefined ? payload : changed;
        if (JSON.stringify(modelPolicy(actualModel)) !== identity)
          throw Error("CAPACITY_PAYLOAD_MODEL_CHANGED");
        if (!managed) assertFinalPayload(actualModel, final, budget, context);
        else if (hooks?.payloadHash !== fingerprintHash(final))
          throw Error("CAPACITY_PAYLOAD_CHANGED_AFTER_VALIDATION");
        return final;
      },
      reasoning: streamReasoning(m, budget),
      transport: "sse",
      headers: {
        ...options?.headers,
        "User-Agent": "secretary-pi-demo/0.2",
      },
    });
  };
  return { model, stream };
}

import type { TSchema } from "typebox";
import type { AgentTool } from "../../pi_resource/packages/agent/src/types.ts";
export function tool<T extends TSchema>(value: AgentTool<T>): AgentTool {
  return value as AgentTool;
}
