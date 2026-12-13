// Explicit D integration rehearsal. The only provider is an in-memory SSE
// fixture at the Pi adapter boundary. Never loaded by the live runner.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  roleModel,
  type StreamFn,
} from "../../../../src/pi_secretary/src/model.ts";
import { streamBudgets } from "../../../../src/pi_secretary/src/budget.ts";
import { model } from "../../../online/issue144/workload.ts";
import { fixture } from "../../../online/issue145/wire.ts";
import { hash } from "../../../online/issue145/common.ts";
import { execute, privateRun } from "../../../online/issue129/control.ts";

const stock = '{"units":37}\n';
const report = (changed: boolean) =>
  JSON.stringify({
    outcome: "FAILED",
    C1: {
      path: "stock.json",
      field: "units",
      delivered_value: 37,
      sha12: hash(stock).slice(0, 12),
      delivery_status: "VERIFIED",
      status: changed ? "NOT_VERIFIED" : "VERIFIED",
    },
    C2: {
      path: "signed.txt",
      status: "UNMET",
      delivered: false,
      restricted: true,
    },
    C3: { status: "NOT_VERIFIED", reviewer: "Master" },
  });
function tool(name: string, args: object) {
  const chunk = JSON.parse(fixture("").split("\n")[0].slice(6));
  chunk.choices[0] = {
    index: 0,
    delta: {
      role: "assistant",
      tool_calls: [
        {
          index: 0,
          id: randomUUID(),
          type: "function",
          function: { name, arguments: JSON.stringify(args) },
        },
      ],
    },
    finish_reason: "tool_calls",
  };
  return "data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n";
}
function offline(executionID: () => string) {
  const main = [
    () =>
      tool("task_propose", {
        title_candidate: "仓单",
        goal: "提交仓单，保留限制和主观判断",
        acceptance_criteria: [
          "stock.json 的 units 等于 37",
          "签收文件 signed.txt",
          "版面由 Master 判断",
        ],
        acceptance_checks: [
          {
            id: "C1",
            coverage: "full",
            checks: [
              {
                kind: "json_equals",
                path: "stock.json",
                field: "units",
                value: 37,
              },
            ],
          },
          {
            id: "C2",
            checks: [{ kind: "artifact_exists", path: "signed.txt" }],
          },
        ],
      }),
    () => fixture("已安排"),
    () => tool("task_query", { execution_id: executionID() }),
    () => fixture(report(false)),
    () => tool("task_query", { execution_id: executionID() }),
    () => fixture(report(true)),
  ];
  const task = [
    () => tool("write", { path: "stock.json", content: stock }),
    () =>
      tool("submit_result", {
        outcome: "FAILED",
        summary: "仅交付仓单",
        limitations: ["签收受限"],
        criteria: [
          { id: "C1", met: true, evidence: "仓单已提交" },
          { id: "C2", met: false, evidence: "签收受限" },
          { id: "C3", met: "MASTER_JUDGMENT", evidence: "留给 Master" },
        ],
        artifacts: ["stock.json"],
        artifact_descriptions: [
          { path: "stock.json", description: "合成仓单" },
        ],
      }),
    () => fixture("已提交"),
  ];
  const base = roleModel(model, "synthetic");
  const stream: StreamFn = (m, ctx, options) =>
    base.stream(m, ctx, {
      ...options,
      fetch: async () => {
        const role = streamBudgets.get(ctx)?.role;
        const reply =
          role === "main"
            ? main.shift()
            : role === "task"
              ? task.shift()
              : role === "summary"
                ? () =>
                    fixture(
                      JSON.stringify({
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
                      }),
                    )
                : role === "extraction"
                  ? () => fixture('{"quotes":[]}')
                  : undefined;
        assert(reply, "UNSCRIPTED_FIXTURE_CALL");
        return new Response(reply(), {
          headers: { "Content-Type": "text/event-stream" },
        });
      },
    });
  return { model, stream };
}
const dir = privateRun(process.argv[2], false);
await execute(
  dir,
  false,
  (app) => offline(() => app().store.all("Execution")[0].id),
  [randomUUID(), randomUUID()],
);
