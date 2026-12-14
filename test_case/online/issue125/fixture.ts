import { randomUUID } from "node:crypto";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import { answer, proposal } from "../../offline/issue127/d/samples.ts";
import { model, isInventory, busyText, type Scenario } from "./plan.ts";
export { transport } from "../../offline/issue127/d/samples.ts";

// Only the provider and IETF are simulated. Pi, budgets, final payload,
// persistence, projection, authorizations, API, scheduling and PG are real.
export function fixture(app: App, scenario: Scenario, role: string, body: any) {
  let text = "OK",
    tool: { name: string; args: object } | undefined;
  const send = (name: string, args: object) => {
    tool = { name, args };
  };
  const rows = (name: string) => app.store.all<any>(name);
  const last = body.messages.at(-1);
  const plain = (m: any) =>
    typeof m.content === "string"
      ? m.content
      : m.content.map((p: any) => p.text).join("");
  if (role === "extraction") text = '{"quotes":[]}';
  if (role === "summary")
    text = JSON.stringify({
      items: [
        {
          tier: "ACTIVE",
          summary: "Fixture",
          goals: [],
          constraints: [],
          decisions: [],
          open_questions: [],
          unfulfilled_commitments: [],
          task_refs: [],
          pending_owner: "MAIN",
        },
      ],
    });
  if (role === "alignment")
    text = JSON.stringify({
      assessments: JSON.parse(plain(last)).sources.map((s: any) => ({
        id: s.key,
        verdict: "clear",
        reason: "fixture",
      })),
      proposals: [],
    });
  if (role === "task" && scenario === "task" && !rows("TaskResult").length)
    send("submit_result", {
      outcome: "SUCCEEDED",
      summary: "41",
      criteria: [{ id: "C1", met: true, evidence: "17 + 24 = 41" }],
      artifacts: [],
      limitations: [],
    });
  if (role === "task" && scenario === "strict") {
    if (!rows("Operation").length)
      send("write", { path: "strict.txt", content: "STRICT_APPROVED_OK" });
    else if (!rows("TaskResult").length)
      send("submit_result", {
        outcome: "SUCCEEDED",
        summary: "Created strict.txt",
        criteria: [{ id: "C1", met: true, evidence: "strict.txt" }],
        artifacts: ["strict.txt"],
        artifact_descriptions: [{ path: "strict.txt", description: "fixture" }],
        limitations: ["fixture"],
      });
  }
  if (
    role === "main" &&
    isInventory(scenario) &&
    body.messages.some(
      (m: any) => m.role === "user" && plain(m).includes("请回查潮汐展旧清册"),
    )
  ) {
    const targets = app.store.events("input.accepted").filter((e) => {
      const s = app.store.contentText(app.store.read<any>(e.payload).payload);
      return s.includes("档案号 H-73003") || s.includes("档案号 H-73448");
    });
    const replies = app.store
      .events("main.message")
      .map((e) => app.store.read<any>(e.payload))
      .filter(
        (m) =>
          m.role === "toolResult" &&
          ["memory_search", "memory_read"].includes(m.toolName),
      );
    if (!replies.length)
      send("memory_search", {
        query: "H-73003",
        source: "log",
        mode: "exact",
        kinds: ["input"],
      });
    else if (replies.length === 1)
      send("memory_read", {
        source: "log",
        event_id: targets[replies.length].event_id,
        offset: 0,
        length: 760,
      });
    else
      text = replies
        .map((m) =>
          (m.toolName === "memory_search"
            ? JSON.parse(plain(m)).logs?.hits.find(
                (h: any) => h.event_id === targets[0].event_id,
              )?.snippet
            : JSON.parse(plain(m)).body
          )
            ?.split("\n")
            .filter((line: string) => /背签小字|旧签编号/.test(line))
            .join(" "),
        )
        .join(" ");
  }
  if (scenario === "research" || scenario === "research-full") {
    if (role === "task") {
      const op = rows("Operation");
      if (!op.length) send("rfc_search", {});
      else if (op.length === 1)
        send("rfc_read", { hit_id: "rfc6585", find: "429 Too Many Requests" });
      else if (last.role === "tool" && !rows("TaskResult").length)
        send("submit_result", {
          outcome: "SUCCEEDED",
          summary: "429 一段时间内请求过多，Retry-After 可选",
          limitations: ["只读一页"],
          criteria: ["一段时间内请求过多", "响应头可选"].map((evidence, i) => ({
            id: "C" + (i + 1),
            evidence,
            met: true,
            pointers: [{ kind: "operation", operation_id: op[1].id }],
          })),
          artifacts: [],
        });
    }
    if (role === "main") {
      const evt = app.store.events("operation.result")[1]?.event_id;
      const follow = body.messages.some(
        (m: any) => m.role === "user" && plain(m).includes("对刚才同一执行"),
      );
      if (!rows("TaskPlan").length) send("task_propose", proposal);
      else if (last.role === "user" && plain(last).includes(busyText))
        text = "（桑林）";
      else if (rows("TaskResult").length) {
        if (last.role !== "tool")
          send("task_query", { execution_id: rows("Execution")[0].id });
        else if (follow && !plain(last).includes('"body_hash"'))
          send("memory_read", {
            source: "log",
            event_id: evt,
            offset: 31,
            length: 500,
          });
        else text = JSON.stringify(answer(evt, follow));
      }
    }
  }
  const delta = tool
    ? {
        role: "assistant",
        tool_calls: [
          {
            index: 0,
            id: randomUUID(),
            type: "function",
            function: { name: tool.name, arguments: JSON.stringify(tool.args) },
          },
        ],
      }
    : { role: "assistant", content: text };
  const prompt = Math.ceil(Buffer.byteLength(JSON.stringify(body)) / 2);
  const chunk = {
    id: randomUUID(),
    created: 1,
    object: "chat.completion.chunk",
    model: model.id,
    choices: [{ index: 0, delta, finish_reason: tool ? "tool_calls" : "stop" }],
    usage: {
      prompt_tokens: prompt,
      completion_tokens: 1,
      total_tokens: prompt + 1,
      prompt_tokens_details: { cached_tokens: 0 },
      completion_tokens_details: { reasoning_tokens: 0 },
    },
  };
  return new Response(
    "data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n",
    { headers: { "Content-Type": "text/event-stream" } },
  );
}
