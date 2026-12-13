// Real PG, Store, Pi adapter, API and wire audit. Simulated SSE and IETF
// responses. Never imported by run.ts or assigned live credentials.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import type { App } from "../../../../src/pi_secretary/src/app.ts";
import type { Operation } from "../../../../src/pi_secretary/src/contracts.ts";
import { fixture } from "../../../online/issue145/wire.ts";
import { digest, seal, stamp } from "../../../online/issue145/common.ts";
import { audit, capture } from "../../../online/issue127/wire.ts";
import {
  execute,
  privateRun,
  reserveFreeze,
  limits,
} from "../../../online/issue127/control.ts";
import { questions, expected } from "../../../online/issue127/oracle.ts";
import { answer, proposal, transport } from "./samples.ts";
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
function offline(get: () => App) {
  const execution = () => get().store.all("Execution")[0].id;
  const event = () => get().store.events("operation.result")[1].event_id;
  const main = [
    () => tool("task_propose", proposal),
    () => fixture("已安排"),
    () => tool("task_query", { execution_id: execution() }),
    () => fixture(JSON.stringify(answer(event(), false))),
    () => tool("task_query", { execution_id: execution() }),
    () =>
      tool("memory_read", {
        source: "log",
        event_id: event(),
        offset: 31,
        length: 500,
      }),
    () => fixture(JSON.stringify(answer(event(), true))),
  ];
  const task = [
    () => tool("rfc_search", {}),
    () =>
      tool("rfc_read", { hit_id: "rfc6585", find: "429 Too Many Requests" }),
    () =>
      tool("submit_result", {
        outcome: "SUCCEEDED",
        summary: "429 一段时间内请求过多，Retry-After 可选",
        limitations: ["只读一页"],
        criteria: ["一段时间内请求过多", "响应头可选"].map((evidence, i) => ({
          id: "C" + (i + 1),
          evidence,
          met: true,
          pointers: [
            {
              kind: "operation",
              operation_id: get().store.all<Operation>("Operation")[1].id,
            },
          ],
        })),
        artifacts: [],
      }),
    () => fixture("已提交"),
  ];
  return (role: string) => {
    if (role === "summary")
      return fixture(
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
      );
    if (role === "extraction") return fixture('{"quotes":[]}');
    const next =
      role === "main"
        ? main.shift()
        : role === "task"
          ? task.shift()
          : undefined;
    assert(next, "UNSCRIPTED_FIXTURE_CALL");
    return next();
  };
}
const run = process.argv[2],
  dir = privateRun(run, false);
const snapshot = { run, questions, expected, limits, live: false };
const freeze = {
  snapshot,
  at: stamp(),
  requests: [randomUUID(), randomUUID()],
};
seal(dir + "/freeze.json", freeze);
const binding = { freezeHash: digest(freeze), run };
const requests = reserveFreeze(dir, binding.freezeHash, snapshot);
fs.mkdirSync(dir + "/calls");
await execute(
  dir,
  false,
  (get) => capture(get, dir, binding, offline(get)),
  requests,
  transport,
  (app, final) => audit(dir, binding, app, final),
);
