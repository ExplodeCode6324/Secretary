import assert from "node:assert/strict";
import fs from "node:fs";
import { contentText } from "@earendil-works/pi-ai";
import {
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import type {
  AuthorizationRequest,
  Dispatch,
  Operation,
  TaskResult,
} from "../../../src/pi_secretary/src/contracts.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import { snapshot, resume, type Fixture } from "./fixture.ts";

const file = "receipt.txt";
const adapters = new Map<string, string[]>();
export const writeStream: StreamFn = (m, c, o) => {
  if (
    !c.messages.some(
      (v) =>
        v.role === "system" && contentText(v.content).includes("TASK_EXECUTOR"),
    )
  )
    return fixtureStream(m, c, o);
  const packet = c.messages.findLast(
    (v) =>
      v.role === "user" &&
      contentText(v.content).includes("secretary.agent-task.v1"),
  )!;
  const { identity, task_mode, isolation, continuation, assignment } =
    JSON.parse(contentText(packet.content));
  const task: string = identity.task_id;
  assert.equal(isolation.world_access, false);
  const history = adapters.get(task) ?? [];
  history.push(task_mode);
  adapters.set(task, history);
  if (
    !continuation.resumed &&
    !continuation.operations.length &&
    history.length === 1
  ) {
    return replyStream(
      [
        {
          type: "toolCall",
          id: "write-" + task,
          name: "write",
          arguments: { path: file, content: task },
        },
      ],
      m,
    );
  }
  const denied = assignment.goal === "reject";
  return replyStream(
    [
      {
        type: "toolCall",
        id: "finish-" + task,
        name: "submit_result",
        arguments: {
          outcome: denied ? "FAILED" : "SUCCEEDED",
          summary: denied ? "Write rejected" : "Receipt recorded",
          criteria: [
            {
              id: "C1",
              met: !denied,
              evidence: denied
                ? "Authorization rejected"
                : "Saved workspace receipt",
            },
          ],
          artifacts: denied ? [] : [file],
          artifact_descriptions: denied
            ? []
            : [{ path: file, description: "Task id" }],
          limitations: denied ? ["Rejected"] : [],
        },
      },
    ],
    m,
  );
};

function inspect(f: Fixture, task: string, mode: "strict" | "default") {
  const exec = f.executions(task);
  assert.equal(exec.length, 1);
  const dispatch = f.store
    .all<Dispatch>("Dispatch")
    .filter((d) => d.task_id === task);
  assert(dispatch.length);
  for (const record of [f.plan(task), ...exec, ...dispatch]) {
    assert.equal(record.task_mode, mode);
    assert.equal(record.task_mode_revision, 1);
    assert.equal(
      record.task_mode_source,
      mode === "strict" ? "MASTER_EXPLICIT" : "DEFAULT_NORMALIZED",
    );
  }
  const writes = f.store
    .all<Operation>("Operation")
    .filter(
      (o) =>
        o.scope.execution_id === exec[0].id && o.action.action === "file.write",
    );
  assert.equal(writes.length, 1);
  return { write: writes[0], execution: exec[0] };
}

function delivered(f: Fixture, task: string, mode: "strict" | "default") {
  const { write, execution } = inspect(f, task, mode);
  assert.equal(write.state, "SUCCEEDED");
  assert(write.receipt);
  assert.equal(execution.state, "SUCCEEDED");
  assert.equal(fs.readFileSync(f.work(task, file), "utf8"), task);
  const result = f.store.get<TaskResult>("TaskResult", execution.result_id!);
  assert.equal(result.artifacts.length, 1);
  assert.equal(f.store.bytes(result.artifacts[0].content).toString(), task);
  return write;
}

export async function beforeModes(f: Fixture) {
  const pending = [];
  for (const goal of ["approve", "reject"]) {
    const task = await f.task({ request_id: id(), goal, task_mode: "strict" });
    await f.pump();
    const { write, execution } = inspect(f, task, "strict");
    assert.equal(execution.state, "WAIT_AUTH");
    assert.equal(write.state, "WAIT_AUTH");
    assert.equal(fs.existsSync(f.work(task, file)), false);
    assert.deepEqual(adapters.get(task), ["strict"]);
    const auth = f.store.get<AuthorizationRequest>(
      "AuthorizationRequest",
      write.authorization_id!,
    );
    assert.equal(auth.state, "PENDING");
    pending.push({ task, goal, auth });
  }
  const auto = await f.task({ request_id: id(), goal: "record" });
  await f.pump();
  const write = delivered(f, auto, "default");
  assert.deepEqual(adapters.get(auto), ["default", "default"]);
  assert.equal(write.rule_id, "builtin:workspace-write");
  assert.equal(write.authorization_id, null);
  const cursor = await snapshot(f);
  return { pending, auto, write, cursor };
}

export async function afterModes(
  f: Fixture,
  prior: Awaited<ReturnType<typeof beforeModes>>,
) {
  await resume(f, prior.cursor);
  assert.deepEqual(delivered(f, prior.auto, "default"), prior.write);
  for (const { task, goal, auth } of prior.pending) {
    const approve = goal === "approve";
    assert.equal(inspect(f, task, "strict").write.state, "WAIT_AUTH");
    assert.equal(fs.existsSync(f.work(task, file)), false);
    const route = "authorizations/" + auth.id + "/decision";
    const body = {
      request_id: id(),
      expected_revision: String(auth.revision),
      display_hash: auth.display_hash,
      decision: approve ? "APPROVE" : "REJECT",
    };
    const { service, endpoint } = f.server;
    // Inject a client timeout at the boundary after durable acceptance and before HTTP send.
    const abort = new AbortController();
    const command = service.command.bind(service);
    service.command = (...args) => {
      const receipt = command(...args);
      abort.abort(
        new DOMException("synthetic after-commit timeout", "TimeoutError"),
      );
      return receipt;
    };
    try {
      await assert.rejects(
        fetch(endpoint.url + "/api/v1/" + route, {
          method: "POST",
          headers: {
            Authorization: "Bearer " + endpoint.token,
            "X-Secretary-API-Version": "1",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          signal: abort.signal,
        }),
        { name: "TimeoutError" },
      );
    } finally {
      service.command = command;
    }
    const { receipt } = await f.client.query<{
      receipt: { request_id: string };
    }>("requests/" + body.request_id);
    assert.equal(receipt.request_id, body.request_id);
    await f.pump();
    const decision = f.store.get<AuthorizationRequest>(
      "AuthorizationRequest",
      auth.id,
    );
    assert.equal(decision.state, approve ? "CONSUMED" : "REJECTED");
    if (approve) {
      assert.equal(delivered(f, task, "strict").authorization_id, auth.id);
      assert.deepEqual(adapters.get(task), ["strict"]);
    } else {
      const { execution, write } = inspect(f, task, "strict");
      assert.notEqual(write.state, "SUCCEEDED");
      assert.equal(execution.state, "FAILED");
      assert(!fs.existsSync(f.work(task, file)));
    }
    const seq = f.store.sequence;
    assert.deepEqual(await f.client.command(route, body), receipt);
    assert.equal(f.store.sequence, seq);
  }
  await f.pump();
  assert.equal(f.store.all("AuthorizationRequest").length, 2);
  assert.equal(f.store.all("TaskResult").length, 3);
  await snapshot(f);
}
