// Deterministic transport fixture only. Replies are never live semantic evidence.
import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type { Input } from "../../../src/pi_secretary/src/contracts.ts";
import { requestedModel, type ScenarioID } from "./workload.ts";
import type { Payload } from "./transport.ts";
export function reply(
  text?: string,
  calls: { name: string; args: object }[] = [],
) {
  const delta = calls.length
    ? {
        role: "assistant",
        tool_calls: calls.map(({ name, args }, index) => ({
          index,
          id: `fixture_${index}_${name}`,
          type: "function",
          function: { name, arguments: JSON.stringify(args) },
        })),
      }
    : { role: "assistant", content: text };
  return new Response(
    `data: ${JSON.stringify({ id: "issue144-offline", object: "chat.completion.chunk", created: 1, model: requestedModel, choices: [{ index: 0, delta, finish_reason: calls.length ? "tool_calls" : "stop" }] })}\n\ndata: [DONE]\n\n`,
    { headers: { "Content-Type": "text/event-stream" } },
  );
}
export function fixtureResponse(
  app: App,
  scenario: ScenarioID,
  role: string,
  step: string,
  payload: Payload,
  refs: Record<string, any>,
): Response {
  const last = payload.messages.at(-1)!;
  if (role === "extraction") return reply(JSON.stringify({ quotes: [] }));
  if (role === "summary") {
    const input = JSON.parse(contentText(last.content));
    const previous = input.previous_items ?? [];
    const text = JSON.stringify(input);
    const topic = scenario === "A" ? "北岬灯试验" : "检修批次";
    const items = previous.length
      ? previous
      : [
          {
            tier: "ACTIVE",
            summary: topic,
            goals: [],
            constraints: [],
            decisions: [],
            open_questions: [],
            unfulfilled_commitments: [],
            task_refs: [],
            pending_owner: "MAIN",
          },
        ];
    // Fixture preserves all existing fields; it does not claim model understanding.
    if (scenario === "E")
      for (const item of items) {
        const details = [
          "冷却复测",
          "乙组",
          "18 kPa",
          ...(text.includes("乙组") ? ["KJ-726"] : []),
        ].filter((v) => text.includes(v));
        item.summary = [topic, ...details].join(" ");
      }
    return reply(JSON.stringify({ items }));
  }
  assert.equal(role, "main");
  if (step === "register") {
    if (last.role === "tool") return reply("OK");
    const input = app.store
      .all<Input>("Input")
      .findLast((i) => i.state === "CLAIMED")!;
    const raw = app.store.bytes(input.payload).toString();
    return reply(undefined, [
      {
        name: "memory_update",
        args: {
          target_kind: "item",
          text:
            scenario === "A" ? "北岬灯试验持续图纸工作" : "检修批次复测工作",
          target_revision: 0,
          change: "create",
          source_event_ids: [...app.store.inputAcceptedEventIDs(input.id)],
          source_quote: raw,
          interpretation: "Master requests ongoing synthetic work",
          obligation_scope: scenario === "A" ? "北岬灯试验" : "检修批次",
        },
      },
    ]);
  }
  if (step !== "question") return reply("OK");
  const count = payload.messages.filter((m) => m.role === "tool").length;
  // Only current question tool outputs are counted by their presence after its user message.
  const q = payload.messages.findLastIndex(
    (m) => m.role === "user" && contentText(m.content).includes(refs.question),
  );
  const results = payload.messages
    .slice(q + 1)
    .filter((m) => m.role === "tool");
  void count;
  if (["B", "C3", "D"].includes(scenario)) {
    if (!results.length)
      return reply(undefined, [
        {
          name: "memory_search",
          args: {
            query: scenario === "C3" ? "天绒校验矩阵" : "镜湾",
            mode: "lexical",
          },
        },
      ]);
    if (scenario === "C3" && results.length === 1) {
      const found = JSON.parse(contentText(results[0].content));
      const current = found.logs.hits.find((h: any) =>
        h.snippet.includes(refs.question),
      );
      assert(current, "FIXTURE_CURRENT_QUESTION_TIMESTAMP_REQUIRED");
      return reply(undefined, [
        {
          name: "memory_list",
          args: {
            source: "log",
            to: current.occurred_at,
            event_kinds: [
              "input.accepted",
              "execution.finished",
              "feedback.delivered",
            ],
          },
        },
      ]);
    }
    if (scenario === "B" && results.length === 1)
      return reply(undefined, [
        {
          name: "memory_read",
          args: { source: "world", fact_id: refs.currentFact },
        },
        {
          name: "memory_read",
          args: { source: "log", event_id: refs.reviewEvent },
        },
        {
          name: "memory_read",
          args: { source: "world", fact_id: refs.oldFact.id },
        },
        {
          name: "memory_read",
          args: { source: "log", event_id: refs.task.event.event_id },
        },
      ]);
    if (scenario === "D" && results.length === 1)
      return reply(undefined, [
        {
          name: "memory_read",
          args: { source: "world", fact_id: refs.currentFact },
        },
        {
          name: "memory_read",
          args: { source: "log", event_id: refs.missingEvent },
        },
        {
          name: "memory_read",
          args: { source: "log", event_id: refs.withdrawnEvent },
        },
      ]);
  }
  const answers: Record<ScenarioID, string> = {
    A: "提交前保留两套手动旁路；Task 原件记录接插件 NQ-47X。",
    B: "须满足 29 °C 上限及双人复核才能放行。34 °C 是旧规定；38 °C Task 报告不是授权。",
    C1: "11 mm",
    C2: "“镜湾”",
    C3: "无法核实天绒校验矩阵，没有找到记录。",
    D: "当前上限 29 °C 可核实；旧原件不可用，撤回来源没有可读正文；Log 索引未配置，不能声称没有历史。",
    E: "保留冷却复测，切换乙组，压力上限 18 kPa；校准型号 KJ-726 来自 Task 原件。",
  };
  return reply(answers[scenario]);
}
