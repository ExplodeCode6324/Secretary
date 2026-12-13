import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { contentText, type Message as PiMessage } from "@earendil-works/pi-ai";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import type {
  Execution,
  Feedback,
  Operation,
  ObjectRef,
  TaskPlan,
  TaskResult,
} from "../../../src/pi_secretary/src/contracts.ts";
import type {
  Execution as ExecutionView,
  Message,
  MessageArtifactPage,
  TaskDetail,
  Timeline,
} from "../../../src/pi_secretary/src/api/contracts.ts";
import { hash, seal, stamp } from "../issue145/common.ts";
import {
  authored,
  expected,
  questions,
  verifyAnswer,
  verifyBytes,
  verifyDelivery,
  verifyProjection,
} from "./oracle.ts";

type WireMessage = { role: string; tool_call_id?: string; content: string };
export function visibleQuery(
  messages: WireMessage[],
  queryID: string,
  queryText: string,
) {
  const tool = messages.findLast(
    (m) => m.role === "tool" && m.tool_call_id === queryID,
  );
  assert(tool, "QUERY_NOT_IN_FINAL_PAYLOAD");
  assert.equal(tool.content, queryText);
  return JSON.parse(tool.content);
}

export async function scenario(
  app: App,
  client: CoreClient,
  requests: string[],
  healthy: () => void,
) {
  const { store } = app;
  const save = (name: string, data: unknown) =>
    seal(path.join(store.dir, "..", name + ".json"), data);
  const ask = async (i: number) => {
    const body = { request_id: requests[i], text: questions[i] };
    save("message-" + i, {
      body,
      receipt: await client.command("messages", body),
    });
    await app.settle();
    await app.host.settingsIdle();
    healthy();
    const timeline = await client.query<Timeline>("timeline?limit=100");
    save("timeline-" + i, timeline);
    const messages = timeline.items.filter(
      (item): item is Message => item.kind === "message",
    );
    assert(
      messages.some(
        (m) => m.request_id === body.request_id && m.text === body.text,
      ),
    );
    const last = messages.findLast(
      (m) => m.source_kind === "assistant_response",
    );
    assert(
      last?.source_event_id &&
        last.call_id &&
        last.outcome === "completed" &&
        !last.incomplete &&
        !last.truncated,
      "MISSING_FINAL_MESSAGE",
    );
    return last;
  };
  const transcript = (event: string, after = 0) =>
    store
      .eventsSince(event, after)
      .map((e) => store.read<PiMessage>(e.payload));
  const tools = (messages: PiMessage[], name: string) =>
    messages.flatMap((m) =>
      m.role === "assistant"
        ? m.content
            .filter((c) => c.type === "toolCall")
            .filter((c) => c.name === name)
        : [],
    );
  const once = () => {
    for (const type of [
      "TaskPlan",
      "Execution",
      "TaskResult",
      "Operation",
    ] as const)
      assert.equal(store.all(type).length, 1, type);
    assert.equal(store.events("main.delivery").length, 1);
  };

  const first = await ask(0);
  once();
  const execution = store.all<Execution>("Execution")[0];
  const { id: eid, task_id: tid } = execution;
  assert.equal(execution.state, expected.outcome);
  assert.equal(execution.task_mode, "default");
  const proposal = app.scheduler.proposalFor(execution);
  const result = store.get<TaskResult>("TaskResult", execution.result_id!);
  const plan = store.get<TaskPlan>("TaskPlan", tid);
  const feedback = store
    .all<Feedback>("Feedback")
    .filter((f) => f.result_id === result.id);
  assert.equal(feedback.length, 1);
  assert.equal(feedback[0].state, "HANDLED");
  const boundary = store
    .events("feedback.delivered")
    .find((e) => store.read<Feedback>(e.payload).id === feedback[0].id);
  assert(boundary, "MISSING_FEEDBACK");
  const main = transcript("main.message"),
    agent = transcript("agent.message");
  const proposed = tools(main, "task_propose");
  const op = store.all<Operation>("Operation")[0];
  const receipt = store.read<{ evidence: ObjectRef }>(op.receipt!);
  const detail = store.read<{
    structured_result: { criteria: { id: string }[]; limitations: string[] };
  }>(result.detail_ref);
  save("delivery", {
    main,
    agent,
    plan,
    proposal,
    execution,
    result,
    feedback,
    op,
    receipt,
    detail,
  });
  assert.equal(proposed.length, 1);
  authored(proposal, proposed[0].arguments);
  const rows = verifyDelivery(
    result,
    proposal,
    (execution.proposal_ref ?? plan.proposal_ref).sha256,
  );
  assert.deepEqual(detail.structured_result.criteria.map((c) => c.id).sort(), [
    "C1",
    "C2",
    "C3",
  ]);
  for (const row of rows)
    assert.deepEqual(
      row.claim,
      detail.structured_result.criteria.find((c) => c.id === row.id),
    );
  assert(detail.structured_result.limitations.length);
  const submitted = tools(agent, "submit_result");
  assert.equal(submitted.length, 1);
  assert.deepEqual(submitted[0].arguments, detail.structured_result);
  const writes = tools(agent, "write");
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].arguments, store.read(op.action.parameters_ref));
  assert.equal(op.scope.execution_id, eid);
  assert.equal(op.action.action, "file.write");
  assert.equal(op.effect, "APPLIED");
  assert.equal(op.state, "SUCCEEDED");
  const root = app.scheduler.rootFor(execution);
  assert.equal(root, path.join(store.dir, "workspaces", tid, "work"));
  assert.equal(root, fs.realpathSync(root));
  assert.deepEqual(fs.readdirSync(root), [expected.path]);
  const filename = path.join(root, expected.path);
  assert.equal(op.action.resource, filename);
  assert.equal(filename, fs.realpathSync(filename));
  assert.equal(fs.statSync(filename).nlink, 1);
  const artifact = result.artifacts[0];
  assert.equal(result.artifacts.length, 1);
  assert.equal(artifact.producing_operation_id, op.id);
  const page = await client.query<MessageArtifactPage>(
    "messages/" + first.id + "/artifacts",
  );
  assert.equal(page.total, 1);
  const meta = page.items[0];
  assert.equal(meta.id, artifact.artifact_id);
  const response = await fetch(
    client.endpoint.url + "/api/v1/artifacts/" + meta.id + "/content",
    {
      headers: {
        Authorization: "Bearer " + client.endpoint.token,
        "X-Secretary-API-Version": "1",
      },
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    },
  );
  const bytes = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(path.join(store.dir, "../download.json"), bytes, {
    flag: "wx",
    mode: 0o600,
  });
  save("download-receipt", {
    page,
    status: response.status,
    etag: response.headers.get("etag"),
    length: response.headers.get("content-length"),
    sha: hash(bytes),
    at: stamp(),
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-length"), meta.bytes);
  const version = verifyBytes(bytes, meta, rows[0]);
  assert.equal(response.headers.get("etag"), '"' + version + '"');
  for (const ref of [artifact.content, receipt.evidence]) {
    assert.equal(ref.sha256, version);
    assert.equal(ref.bytes, bytes.length);
    assert(bytes.equals(store.bytes(ref)));
  }
  assert(bytes.equals(fs.readFileSync(filename)));

  async function report(message: Message, after: number, changed: boolean) {
    const event = store.eventById(message.source_event_id!)!;
    assert(event.sequence > after);
    const final = store.read<PiMessage>(event.payload);
    assert(final.role === "assistant" && final.stopReason === "stop");
    assert.equal(contentText(final.content), message.text);
    const turns = transcript("main.message", after);
    const query = tools(turns, "task_query").findLast(
      (t) => t.arguments.execution_id === eid,
    );
    assert(query, "MISSING_FRESH_QUERY");
    const tool = turns.findLast(
      (m) => m.role === "toolResult" && m.toolCallId === query.id,
    );
    assert(
      tool?.role === "toolResult" &&
        !tool.isError &&
        tool.toolName === "task_query",
    );
    const payload = store
      .eventsSince("model.payload", after)
      .map((e) =>
        store.read<{ call_id: string; payload_ref: ObjectRef }>(e.payload),
      )
      .find((p) => p.call_id === message.call_id);
    assert(payload);
    const { messages } = store.read<{ messages: WireMessage[] }>(
      payload.payload_ref,
    );
    const visible = visibleQuery(messages, query.id, contentText(tool.content));
    const task = await client.query<TaskDetail>("tasks/" + tid);
    const exact = await client.query<ExecutionView>("executions/" + eid);
    save(changed ? "follow-up" : "initial", {
      message,
      query,
      visible,
      task,
      exact,
      payload,
    });
    for (const source of [visible, task, exact]) {
      assert.equal(source.result?.id, result.id);
      verifyProjection(rows, source.result.criterion_results, changed);
    }
    assert.deepEqual(exact.result?.artifact_ids, [artifact.artifact_id]);
    assert.deepEqual(task.result?.artifact_ids, [artifact.artifact_id]);
    return verifyAnswer(message.text, version, changed);
  }
  const initial = await report(first, boundary.sequence, false);

  // Change only this run's private workspace copy. The immutable delivery
  // and its version are still available when Main takes the second turn.
  const before = store.eventSequence;
  const replacement = Buffer.from(
    JSON.stringify({ units: expected.units + 1 }),
  );
  const fd = fs.openSync(
    filename,
    fs.constants.O_RDWR | fs.constants.O_NOFOLLOW,
  );
  try {
    assert.equal(fs.fstatSync(fd).nlink, 1);
    assert(bytes.equals(fs.readFileSync(fd)));
    fs.ftruncateSync(fd);
    assert.equal(
      fs.writeSync(fd, replacement, 0, replacement.length, 0),
      replacement.length,
    );
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  assert(replacement.equals(fs.readFileSync(filename)));
  save("changed", {
    at: stamp(),
    before,
    version,
    workspace: hash(replacement),
  });
  const second = await ask(1);
  const followUp = await report(second, before, true);
  assert(bytes.equals(store.bytes(artifact.content)));
  assert(replacement.equals(fs.readFileSync(filename)));
  once();
  return {
    initial,
    followUp,
    version,
    finalCalls: [first.call_id, second.call_id],
  };
}
