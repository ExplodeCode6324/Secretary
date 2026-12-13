import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { scenario } from "../issue21/helpers.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import type { Execution } from "../../../src/pi_secretary/src/contracts.ts";
import { claim, submitOnly } from "../issue129/b/helpers.ts";
import {
  fixtureModel,
  fixtureStream,
  roleModel,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import {
  requestBudget,
  streamBudgets,
} from "../../../src/pi_secretary/src/budget.ts";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import { readLogSource } from "../../../src/pi_secretary/src/memory-sources.ts";
import { memoryToolResult } from "../../../src/pi_secretary/src/main-tools.ts";

const model = { ...fixtureModel, contextWindow: 100000, maxTokens: 8192 };
const original = "界".repeat(13500);

function capture(app: App, event: string) {
  const page = readLogSource(app.store, event, 0, 4000);
  const packed = memoryToolResult.call(
    {
      ...app.host,
      history: () => [],
      model: { ...model, contextWindow: 5000 },
    } as any,
    page,
  );
  const pointer = JSON.parse(packed.content[0].text).continuation;
  assert(pointer && pointer.offset === 0);
  return { page, pointer };
}

const modes = [
  "trusted",
  "task",
  "missing",
  "malformed",
  "stale",
  "prefix",
  "policy",
  "wire",
] as const;
type Mode = (typeof modes)[number];
async function replay(t: TestContext, mode: Mode) {
  let event: string, saved: ReturnType<typeof capture>;
  const evidence = "task evidence ".repeat(1200);
  const task = submitOnly([{ ...claim(1), evidence }]);
  let execution: Execution;
  const reads: any[] = [];
  let sent = 0;
  const base = roleModel(model, "offline");
  const stream: StreamFn = (m, context, options) => {
    const role = streamBudgets.get(context)?.role;
    if (role === "task") return task(m, context, options);
    if (role !== "main") return fixtureStream(m, context, options);
    if (mode === "prefix" && !sent) {
      const first = context.messages[0];
      assert.equal(first.role, "system");
      context.messages[0] = { ...first, content: "changed " + first.content };
    }
    return base.stream(m, context, {
      ...options,
      onPayload: (body: any, provider) => {
        if (mode === "wire" && sent === 1)
          body.messages[0].content += "changed";
        return options!.onPayload!(body, provider);
      },
    });
  };
  const prior = process.env.SECRETARY_MAIN_INPUT_TOKENS;
  t.after(() => {
    if (prior === undefined) delete process.env.SECRETARY_MAIN_INPUT_TOKENS;
    else process.env.SECRETARY_MAIN_INPUT_TOKENS = prior;
  });
  // Exercise the actual adapter and transport's raw prompt check, entirely in memory.
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: unknown, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      const n = ++sent;
      if (n > 1)
        for (const message of body.messages.slice(mode === "task" ? -2 : -1)) {
          assert.equal(message.role, "tool");
          reads.push(JSON.parse(message.content));
        }
      const args =
        n === 1
          ? {
              source: "log",
              event_id: event,
              length: mode === "stale" ? 32 : 4000,
            }
          : n === 2 && (mode === "stale" || mode === "trusted")
            ? { ...saved.pointer, offset: 7, length: 4000 }
            : undefined;
      const prompt = 20000 + n * 5000;
      const usage =
        mode === "missing" || (mode === "stale" && n === 2)
          ? undefined
          : {
              prompt_tokens: prompt,
              prompt_tokens_details: {
                cached_tokens: mode === "malformed" ? prompt + 1 : 15000,
              },
              completion_tokens: 8,
              total_tokens: prompt + 8,
            };
      if (mode === "policy") process.env.SECRETARY_MAIN_INPUT_TOKENS = "99999";
      const delta = args
        ? {
            role: "assistant",
            tool_calls: [
              ...(mode === "task"
                ? [
                    {
                      index: 0,
                      id: id(),
                      type: "function",
                      function: {
                        name: "task_query",
                        arguments: JSON.stringify({
                          execution_id: execution.id,
                        }),
                      },
                    },
                  ]
                : []),
              {
                index: mode === "task" ? 1 : 0,
                id: id(),
                type: "function",
                function: {
                  name: "memory_read",
                  arguments: JSON.stringify(args),
                },
              },
            ],
          }
        : { role: "assistant", content: "done" };
      const chunk = {
        id: id(),
        created: 1,
        object: "chat.completion.chunk",
        model: model.id,
        choices: [
          { index: 0, delta, finish_reason: args ? "tool_calls" : "stop" },
        ],
        usage,
      };
      return new Response(
        "data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n",
        {
          headers: { "content-type": "text/event-stream" },
        },
      );
    },
  );
  await scenario(
    undefined,
    async (app) => {
      if (mode === "task") {
        app.scheduler.propose("Check item", id(), app.host.sessionID, {
          acceptance: ["one"],
        });
        app.scheduler.tick();
        await app.scheduler.idle();
        [execution] = app.store.all<Execution>("Execution");
        assert.equal(execution.state, "SUCCEEDED");
      }
      const input = app.host.accept(
        mode === "task" ? original.slice(0, 11000) : original,
      );
      event = app.store.inputAcceptedEventIDs(input.id)[0];
      saved = capture(app, event);
      await app.host.drain();
      const { store } = app;
      const payloads = store
        .events("model.payload")
        .map((e) => store.read<any>(e.payload))
        .filter((p) => p.role === "main");
      const budgets = payloads.map((p) => p.budget_override);
      assert.equal(budgets[0].count_source, "conservative_fallback");
      if (mode === "wire") {
        assert.equal(sent, 1);
        assert.match(
          app.host.session.recovery_error ?? "",
          /CAPACITY_BLOCKED: final payload/,
        );
        return;
      }
      assert.equal(
        app.host.session.state,
        "IDLE",
        app.host.session.recovery_error ?? "",
      );
      assert.equal(sent, payloads.length);
      assert.equal(
        reads.length,
        ["trusted", "task", "stale"].includes(mode) ? 2 : 1,
      );
      if (mode === "task") {
        assert.equal(reads[0].result?.execution_id, execution.id);
        assert.equal(
          reads[0].result.criterion_results[0].claim.evidence,
          evidence,
        );
        assert.equal(reads[1].body?.length, 4000);
        assert.equal(store.events("execution.finished").length, 1);
      }
      if (mode === "trusted") {
        assert.equal(reads[0].body?.length, 4000);
        assert.equal(reads[0].next_offset, 4000);
        assert.equal(reads[1].event_id, saved.pointer.event_id);
        assert.equal(
          reads[1].body,
          Array.from(JSON.stringify(saved.page)).slice(7, 4007).join(""),
        );
        assert.equal(reads[1].next_offset, 4007);
      }
      if (mode === "trusted" || mode === "task") {
        assert.equal(store.events("main.memory.continuation").length, 1);
        for (const [i, payload] of payloads.entries()) {
          if (!i) continue;
          const context = store.get<any>("Context", payload.context_id);
          const messages = store.read<any[]>(context.raw_context);
          const fallback = requestBudget(model, messages);
          assert(fallback.estimated_tokens > fallback.usable_input_tokens);
          assert.equal(fallback.usable_input_tokens, 86808);
          assert.equal(fallback.tool_reserve_tokens, 4096);
          assert.equal(fallback.safety_margin_tokens, 5000);
          assert(fallback.world_reserve_tokens! > 0);
          assert.equal(budgets[i].count_source, "usage_derived_estimate");
          assert.equal(budgets[i].baseline_call_id, payloads[i - 1].call_id);
          assert(
            budgets[i].estimated_tokens >
              20000 + 5000 * i + fallback.world_reserve_tokens!,
          );
          assert(budgets[i].estimated_tokens <= fallback.usable_input_tokens);
        }
      } else {
        if (mode === "stale")
          assert.equal(budgets[1].count_source, "usage_derived_estimate");
        assert.equal(budgets.at(-1).count_source, "conservative_fallback");
        assert(!budgets.at(-1).baseline_call_id);
        const read = reads.at(-1);
        assert(read.truncated && read.continuation);
        assert(!read.body || Array.from(read.body).length < 4000);
      }
    },
    stream,
    model,
  );
}

for (const mode of modes)
  test("Main tool-result budget and final wire / " + mode, (t) =>
    replay(t, mode),
  );

async function read(app: App, args: object) {
  const tool = (app.host as any)
    .tools(id())
    .find((t: any) => t.name === "memory_read");
  return JSON.parse((await tool.execute(id(), args)).content[0].text);
}

test("zero room keeps the same saved source and offset across retries and restart", () =>
  scenario(undefined, async (app, reopen) => {
    const input = app.host.accept("😀界".repeat(6000));
    const event = app.store.inputAcceptedEventIDs(input.id)[0];
    const { page, pointer } = capture(app, event);
    const request = { ...pointer, offset: 1001, length: 2000 };
    const prior = process.env.SECRETARY_MAIN_INPUT_TOKENS;
    try {
      process.env.SECRETARY_MAIN_INPUT_TOKENS = "1800";
      for (let i = 0; i < 2; i++) {
        const blocked = await read(app, request);
        assert.equal(blocked.status, "tool_result_capacity");
        assert.deepEqual(blocked.continuation, request);
        assert(!blocked.body && !blocked.complete && !blocked.next_offset);
      }
      assert.equal(app.store.events("main.memory.continuation").length, 1);
      process.env.SECRETARY_MAIN_INPUT_TOKENS = "5200";
      const partial = await read(app, request);
      const length = Array.from(partial.body).length;
      assert(length > 0 && length < request.length);
      assert.equal(partial.status, "sliced");
      assert.equal(partial.next_offset, request.offset + length);
      assert.equal(partial.continuation.event_id, request.event_id);
      assert.equal(partial.continuation.offset, partial.next_offset);
      const data = Array.from(JSON.stringify(page));
      assert.equal(
        partial.body,
        data.slice(request.offset, partial.next_offset).join(""),
      );
      app = await reopen();
      delete process.env.SECRETARY_MAIN_INPUT_TOKENS;
      const next = await read(app, partial.continuation);
      assert.equal(
        next.body,
        data.slice(partial.next_offset, next.next_offset ?? undefined).join(""),
      );
      assert.equal(app.store.events("main.memory.continuation").length, 1);
    } finally {
      if (prior === undefined) delete process.env.SECRETARY_MAIN_INPUT_TOKENS;
      else process.env.SECRETARY_MAIN_INPUT_TOKENS = prior;
    }
  }));
