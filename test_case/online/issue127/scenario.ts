import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  contentText,
  type AssistantMessage,
  type Message as PiMessage,
} from "@earendil-works/pi-ai";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import type {
  Execution,
  ModelCall,
  Feedback,
  CriterionAssessment,
  ObjectRef,
  TaskPlan,
  TaskResult,
} from "../../../src/pi_secretary/src/contracts.ts";
import type {
  Execution as ExecutionView,
  Message,
  CriterionView,
  TaskDetail,
  Timeline,
} from "../../../src/pi_secretary/src/api/contracts.ts";
import { seal, hash } from "../issue145/common.ts";
import {
  authored,
  expected,
  questions as originalQuestions,
  verifyAnswer,
  inspectPage,
  verifyDelivery,
  span,
} from "./oracle.ts";

import { sources } from "./evidence.ts";
import type { SourceRead } from "../../../src/pi_secretary/src/memory-sources.ts";
type WireMessage = { role: string; tool_call_id?: string; content: string };
function plain(m: WireMessage): string {
  return typeof m.content === "string" ? m.content : contentText(m.content);
}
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

export function verifyProjection(
  rows: NonNullable<TaskResult["criterion_results"]>,
  view: CriterionView[] | undefined,
) {
  assert.equal(view?.length, rows.length);
  rows.forEach((row, i) => {
    const { observed_at, delivery_status, ...actual } = view![i];
    assert(Date.parse(observed_at) >= Date.parse(row.checked_at));
    assert.equal(delivery_status, row.status);
    assert.deepEqual(actual, row);
  });
}

export function verifyRead(
  r: SourceRead,
  text: string,
  ids: { event_id: string; operation_id: string },
) {
  assert.equal(r.source, "log");
  assert.equal(r.provenance, "EXTERNAL");
  assert.equal(r.operation_id, ids.operation_id);
  assert.equal(r.event_id, ids.event_id);
  assert.equal(r.url, expected.url);
  assert.equal(r.body_hash, hash(text));
  assert.equal(r.total_length, [...text].length);
  assert(
    typeof r.offset === "number" &&
      Number.isInteger(r.offset) &&
      r.offset >= 0 &&
      typeof r.body === "string",
  );
  const length = [...r.body].length;
  const end = r.offset + length;
  assert(length > 0 && length <= 4000 && end <= r.total_length);
  assert.equal(r.body, [...text].slice(r.offset, end).join(""));
  assert.equal(r.next_offset, end < r.total_length ? end : null);
  assert.equal(r.truncated, end < r.total_length);
  assert.equal(r.status, r.truncated ? "sliced" : "ready");
  return { offset: r.offset, end };
}
export function covers(
  ranges: { offset: number; end: number }[],
  range: ReturnType<typeof span>,
) {
  assert(range, "MISSING_EXPECTED_PASSAGE");
  for (let i = range.offset; i < range.end_offset; i++)
    assert(
      ranges.some((r) => i >= r.offset && i < r.end),
      "PASSAGE_NOT_VISIBLE",
    );
}
export async function scenario(
  app: App,
  client: CoreClient,
  requests: string[],
  healthy: () => void,
  questions: readonly string[] = originalQuestions,
  beforeTimeline?: (index: number) => Promise<void>,
) {
  const { store } = app;
  const save = (name: string, data: unknown) =>
    seal(path.join(store.dir, "..", name + ".json"), data);
  const ask = async (i: number) => {
    const started = Date.now();
    const body = { request_id: requests[i], text: questions[i] };
    save("message-" + i, {
      body,
      receipt: await client.command("messages", body),
    });
    await app.settle();
    await app.host.settingsIdle();
    healthy();
    if (beforeTimeline) await beforeTimeline(i);
    const timeline = await client.query<Timeline>("timeline?limit=100");
    save("timeline-" + i, { timeline, elapsed_ms: Date.now() - started });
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
      assert.equal(store.all(type).length, type === "Operation" ? 2 : 1, type);
    assert.equal(store.events("feedback.delivered").length, 1);
    assert.equal(store.all("AuthorizationRequest").length, 0);
    assert.equal(store.all("DecisionRequest").length, 0);
    assert.equal(store.events("main.delivery").length, 0);
  };

  const first = await ask(0);
  once();
  const execution = store.all<Execution>("Execution")[0];
  const { id: eid, task_id: tid } = execution;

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

  const detail = store.read<{
    structured_result: {
      criteria: CriterionAssessment[];
      limitations: string[];
    };
  }>(result.detail_ref);
  const evidence = sources(store, execution);
  const { page, ids } = evidence;
  const findings = inspectPage(page, proposal.acceptance_checks!);
  save("delivery", {
    main,
    agent,
    plan,
    proposal,
    execution,
    result,
    feedback,
    detail,
    evidence,
    findings,
  });
  assert.equal(proposed.length, 1);
  authored(proposal, proposed[0].arguments);
  assert.deepEqual(
    proposal.context_refs.map((ref) => store.contentText(ref)),
    proposed[0].arguments.materials ?? [],
  );
  const rows = verifyDelivery(
    result,
    proposal,
    (execution.proposal_ref ?? plan.proposal_ref).sha256,
    page,
    ids,
    findings,
  );
  assert.equal(execution.state, "SUCCEEDED");
  assert.equal(result.execution_id, eid);
  assert.equal(result.task_id, tid);
  assert.deepEqual(detail.structured_result.criteria.map((c) => c.id).sort(), [
    "C1",
    "C2",
  ]);
  for (const row of rows)
    assert.deepEqual(
      row.claim,
      detail.structured_result.criteria.find((c) => c.id === row.id),
    );
  assert(detail.structured_result.limitations.some((s) => s.trim()));
  const submitted = tools(agent, "submit_result");
  assert.equal(submitted.length, 1);
  assert.deepEqual(submitted[0].arguments, detail.structured_result);
  assert.equal(
    app.scheduler.rootFor(execution),
    path.join(store.dir, "workspaces", tid, "work"),
  );
  assert.deepEqual(fs.readdirSync(app.scheduler.rootFor(execution)), []);
  const payloads = () =>
    store
      .events("model.payload")
      .map((e) =>
        store.read<{ role: string; call_id: string; payload_ref: ObjectRef }>(
          e.payload,
        ),
      );
  const messagesFor = (call: string) =>
    store.read<{ messages: WireMessage[] }>(
      payloads().find((p) => p.call_id === call)!.payload_ref,
    ).messages;
  const taskInputs = payloads()
    .filter((p) => p.role === "task")
    .map((p) => messagesFor(p.call_id));
  const assignment = taskInputs[0].find(
    (m) => m.role === "user" && plain(m).includes("secretary.agent-task.v1"),
  );
  assert(assignment, "NO_TASK_ASSIGNMENT");
  const packet = JSON.parse(plain(assignment));
  assert.deepEqual(packet.identity, { task_id: tid, execution_id: eid });
  assert.deepEqual(
    packet.assignment.acceptance_checks,
    proposal.acceptance_checks,
  );
  assert.deepEqual(
    packet.assignment.acceptance_criteria,
    proposal.acceptance_criteria.map((text, i) => ({
      id: "C" + (i + 1),
      text,
    })),
  );
  assert.equal(packet.assignment.goal, proposal.goal);
  assert.deepEqual(packet.assignment.constraints, proposal.constraints);
  assert.equal(packet.task_mode, "default");
  assert.equal(packet.isolation.world_access, false);
  assert.deepEqual(
    packet.materials.map((m: { content: string }) => m.content),
    proposed[0].arguments.materials ?? [],
  );
  const visibleTool = (
    turns: PiMessage[],
    messages: WireMessage[],
    tool: { name: string; id: string },
  ) => {
    const item = turns.findLast(
      (m) => m.role === "toolResult" && m.toolCallId === tool.id,
    );
    assert(
      item?.role === "toolResult" &&
        !item.isError &&
        item.toolName === tool.name,
    );
    return visibleQuery(messages, tool.id, contentText(item.content));
  };
  const searches = tools(agent, "rfc_search");
  assert(searches.length);
  const taskFinal = taskInputs.at(-1)!;
  for (const q of searches) {
    const search = visibleTool(agent, taskFinal, q);
    assert.equal(search.event_id, evidence.search_event);
    assert.equal(search.operation_id, ids.search_operation_id);
    assert.equal(search.source, "EXTERNAL");
    assert.equal(search.query, expected.query);
    assert.equal(search.url, expected.search);
    assert.deepEqual(
      search.hits.find((h: { hit_id: string }) => h.hit_id === expected.hit_id),
      evidence.hit,
    );
  }
  const chunks = tools(agent, "rfc_read").map((t) => {
    const data = visibleTool(agent, taskFinal, t);
    assert.equal(data.event_id, ids.event_id);
    assert.equal(data.operation_id, ids.operation_id);
    assert.equal(data.search_operation_id, ids.search_operation_id);
    assert.equal(data.source, "EXTERNAL");
    assert.equal(data.content_version, findings.version);
    assert.equal(data.url, expected.url);
    assert.equal(data.hit_id, expected.hit_id);
    assert.equal(data.total, [...page.text].length);
    assert.equal(data.extractor, "rfc-pre-v1");
    if (data.offset === null) {
      assert.equal(data.text, "");
      return { offset: 0, end: 0 };
    }
    assert(Number.isInteger(data.offset) && data.offset >= 0);
    const end = data.offset + [...data.text].length;
    assert.equal(data.text, [...page.text].slice(data.offset, end).join(""));
    assert.equal(data.next_offset, end < data.total ? end : null);
    return { offset: data.offset as number, end };
  });
  covers(chunks, span(page, expected.meaning));
  covers(chunks, span(page, expected.retry));
  async function report(message: Message, after: number, follow: boolean) {
    const event = store.eventById(message.source_event_id!)!;
    assert(event.sequence > after);
    const final = store.read<PiMessage>(event.payload);
    assert(final.role === "assistant" && final.stopReason === "stop");
    assert.equal(contentText(final.content), message.text);
    assert.deepEqual(
      store.read<AssistantMessage>(
        store.get<ModelCall>("ModelCall", message.call_id!).response!,
      ).content,
      final.content,
    );
    const turns = transcript("main.message", after);
    const query = tools(turns, "task_query").findLast(
      (t) => t.arguments.execution_id === eid,
    );
    assert(query, "MISSING_FRESH_QUERY");
    for (const id of [
      query.id,
      ...tools(turns, "memory_read").map((t) => t.id),
    ])
      assert(
        !transcript("main.message")
          .slice(0, -turns.length)
          .some((m) => m.role === "toolResult" && m.toolCallId === id),
        "STALE_TOOL_ID",
      );

    const messages = messagesFor(message.call_id!);
    assert(
      messages.some(
        (m) =>
          m.role === "user" && plain(m).includes(questions[follow ? 1 : 0]),
      ) ||
        (!follow &&
          payloads().some(
            (p) =>
              p.role === "main" &&
              messagesFor(p.call_id).some(
                (m) => m.role === "user" && plain(m).includes(questions[0]),
              ),
          )),
      "QUESTION_NOT_IN_PAYLOAD",
    );
    const visible = visibleTool(turns, messages, query);
    const task = await client.query<TaskDetail>("tasks/" + tid);
    const exact = await client.query<ExecutionView>("executions/" + eid);
    const reads = tools(turns, "memory_read")
      .filter(
        (t) =>
          t.arguments.source === "log" && t.arguments.event_id === ids.event_id,
      )
      .map((t) => {
        const read = visibleTool(turns, messages, t);
        assert.equal(read.offset, t.arguments.offset ?? 0);
        return { tool: t, read, ...verifyRead(read, page.text, ids) };
      });
    save(follow ? "follow-up" : "initial", {
      message,
      query,
      visible,
      task,
      exact,
      reads,
    });
    for (const source of [visible, task, exact]) {
      assert.equal(source.result?.id, result.id);
      verifyProjection(rows, source.result.criterion_results);
    }
    if (follow) covers(reads, span(page, findings.quote));
    return {
      answer: verifyAnswer(message.text, ids.event_id, findings, follow),
      reads: reads.map(({ offset, end }) => ({ offset, end })),
      queries: tools(turns, "task_query").length,
    };
  }
  const initial = await report(first, boundary.sequence, false);
  const before = store.eventSequence;
  const second = await ask(1);
  const followUp = await report(second, before, true);
  once();
  assert.deepEqual(sources(store, execution), evidence);
  // Separate repeated payload appearances from actual fetches and explicit reads.
  const appearances = store.events("model.payload").map((e) => {
    const p = store.read<{
      role: string;
      call_id: string;
      payload_ref: ObjectRef;
    }>(e.payload);
    const { messages } = store.read<{ messages: WireMessage[] }>(p.payload_ref);
    return {
      role: p.role,
      call: p.call_id,
      tool_ids: messages
        .filter((m) => m.role === "tool")
        .map((m) => m.tool_call_id),
      full_body: messages.some(
        (m) =>
          m.content &&
          (plain(m).includes(page.text) ||
            plain(m).includes(JSON.stringify(page.text).slice(1, -1))),
      ),
    };
  });
  save("appearances", appearances);
  assert(
    !appearances.some((p) => p.role === "main" && p.full_body),
    "FULL_BODY_IN_MAIN",
  );
  return {
    initial,
    followUp,
    ids,
    version: findings.version,
    search_tools: searches.length,
    chunks,
    finalCalls: [first.call_id, second.call_id],
  };
}
