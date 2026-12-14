import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import { scenario } from "../../issue21/helpers.ts";
import { apply } from "../../issue28/helpers.ts";
import type { TestContext } from "node:test";
import type { App } from "../../../../src/pi_secretary/src/app.ts";
import { tick, reviews } from "../../issue145/helpers/wp4.ts";
import { calibration, model as offlineModel, setEnv } from "../a/helpers.ts";
import { hash, id } from "../../../../src/pi_secretary/src/store.ts";
import {
  fixtureStream,
  roleModel,
  type StreamFn,
  type AgentMessage,
} from "../../../../src/pi_secretary/src/model.ts";
import {
  effectiveTools,
  requestBudget,
  streamBudgets,
  type BudgetRole,
  type RequestBudget,
} from "../../../../src/pi_secretary/src/budget.ts";
import type {
  Context,
  Execution,
  ObjectRef,
} from "../../../../src/pi_secretary/src/contracts.ts";
import type {
  DiagnosticsCalls,
  DiagnosticsOverview,
} from "../../../../src/pi_secretary/src/api/contracts.ts";
import { diagnosticsQuery } from "../../../../src/pi_secretary/src/diagnostics.ts";
import { validate } from "../../../../src/pi_secretary/src/api/protocol.ts";

const defaults = {
  main: 8192,
  task: 6144,
  summary: 8192,
  extraction: 4096,
  alignment: 4096,
};
export type Body = {
  model: string;
  max_tokens: number;
  reasoning_effort?: string;
  thinking: { type: string };
  tools?: unknown[];
  messages: { role: string; content: string; tool_call_id?: string }[];
};
type Wire = {
  raw: string;
  servedModel: string;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
    prompt_tokens_details: { cached_tokens: number };
    completion_tokens_details: { reasoning_tokens: number };
  };
};
type Receipt = {
  role: BudgetRole;
  context_id: string;
  payload_ref: ObjectRef;
  resident_input_ids: string[];
};
// The environment and optional catalog identity can match another 100k
// reader profile. The only fetch here is the in-memory SSE fixture below.
export async function withRoleEvidence(
  dsn: string,
  t: TestContext,
  inspect: (evidence: {
    app: App;
    bodies: Body[];
    wire: Wire[];
    overview: DiagnosticsOverview;
    calls: DiagnosticsCalls;
    pressure: { bands: string[]; crops: number; firstInputExited: boolean };
  }) => void | Promise<void>,
  profile: { env?: NodeJS.ProcessEnv; model?: App["host"]["model"] } = {},
) {
  const model = profile.model ?? offlineModel;
  const env = {
    ...calibration,
    SECRETARY_WORLD_RECALL: "on",
    SECRETARY_ALIGNMENT_PERIOD_SECONDS: "120",
    ...Object.fromEntries(
      Object.entries(defaults).map(([role, amount]) => [
        "SECRETARY_" + role.toUpperCase() + "_OUTPUT_TOKENS",
        String(
          role === "summary" ? 16384 : role === "alignment" ? 8192 : amount,
        ),
      ]),
    ),
    ...profile.env,
  };
  setEnv(t, env);
  const amounts = {
    ...defaults,
    task: Number(env.SECRETARY_TASK_REQUEST_OUTPUT_TOKENS),
  };
  function parity(b: RequestBudget, role: BudgetRole, hasTools: boolean) {
    const amount = amounts[role];
    assert.equal(b.role, role);
    assert.equal(b.requested_output_tokens, amount);
    assert.equal(b.effective_output_tokens, amount);
    assert.equal(b.effective_context_window, 100000);
    assert.equal(b.safety_margin_tokens, 5000);
    assert.equal(b.tool_reserve_tokens, hasTools ? 4096 : 0);
    assert.equal(b.usable_input_tokens, 95000 - amount - b.tool_reserve_tokens);
    assert.equal(b.occupancy, b.estimated_tokens / b.usable_input_tokens);
  }

  const pi = roleModel(model, "offline").stream;
  const bodies: Body[] = [];
  const wire: Wire[] = [];
  const marker = "citrine742";
  const original = marker + " 档案🗂 蓝签001 " + "reference. ".repeat(1170);
  let tool: "memory_search" | "memory_read" | undefined;
  let eventID: string;
  const stream: StreamFn = async (m, c, o) => {
    const role = streamBudgets.get(c)!.role;
    const next = role === "main" ? tool : undefined;
    if (next) tool = undefined;
    const reply =
      role === "main"
        ? next
          ? [
              {
                type: "toolCall" as const,
                id: next + "-1",
                name: next,
                arguments:
                  next === "memory_search"
                    ? { source: "log", query: marker, kinds: ["input"] }
                    : {
                        source: "log",
                        event_id: eventID,
                        offset: 3,
                        length: 40,
                      },
              },
            ]
          : [{ type: "text" as const, text: "Recorded." }]
        : (await (await fixtureStream(m, c, o)).result()).content;
    const tools = reply.filter((p) => p.type === "toolCall");
    const delta = tools.length
      ? {
          tool_calls: tools.map((p, index) => ({
            index,
            id: p.id,
            type: "function",
            function: {
              name: p.name,
              arguments: JSON.stringify(p.arguments),
            },
          })),
        }
      : { content: contentText(reply) };
    const chunk = {
      id: id(),
      created: 1,
      model: m.id,
      object: "chat.completion.chunk",
      choices: [
        {
          index: 0,
          delta:
            role === "alignment"
              ? delta
              : { reasoning_content: "Fixture only.", ...delta },
          finish_reason: tools.length ? "tool_calls" : "stop",
        },
      ],
      usage: {
        prompt_tokens: 18500,
        completion_tokens: 40,
        total_tokens: 18540,
        prompt_tokens_details: { cached_tokens: 52 },
        completion_tokens_details: {
          reasoning_tokens: role === "alignment" ? 0 : 3,
        },
      },
    };
    return pi(m, c, {
      ...o,
      fetch: async (_url, init) => {
        const raw = String(init?.body);
        wire.push({ raw, usage: chunk.usage, servedModel: chunk.model });
        bodies.push(JSON.parse(raw));
        return new Response(
          "data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n",
          { headers: { "Content-Type": "text/event-stream" } },
        );
      },
    });
  };
  await scenario(
    dsn,
    async (app, reopen) => {
      await app.world!.migrate();
      const { host, store } = app;
      const first = host.accept(original, id(), "ENVIRONMENT");
      eventID = store.inputAcceptedEventIDs(first.id)[0];
      for (let i = 0; i < 5; i++) {
        if (i)
          host.accept(
            "Packet " + i + " " + "background. ".repeat(1090),
            id(),
            "ENVIRONMENT",
          );
        await host.drain();
        assert.equal(
          host.session.state,
          "IDLE",
          host.session.recovery_error ?? "",
        );
      }
      const decisions = store
        .events("context.maintenance_decision")
        .map((e) =>
          store.read<{ budget: RequestBudget; band: string }>(e.payload),
        );
      const crops = store.events("context.compacted").map((e) =>
        store.read<{
          before: RequestBudget;
          after: RequestBudget;
          target_reached: boolean;
        }>(e.payload),
      );
      for (const { budget, band } of decisions) {
        parity(budget, "main", true);
        assert(budget.occupancy >= 0.6);
        assert.equal(band, budget.occupancy >= 0.8 ? "FORCED" : "NORMAL");
      }
      for (const { before, after, target_reached } of crops) {
        parity(before, "main", true);
        parity(after, "main", true);
        assert(after.estimated_tokens < before.estimated_tokens);
        assert.equal(target_reached, after.occupancy <= 0.3);
      }
      const receipts = store
        .events("model.payload")
        .map((e) => store.read<Receipt>(e.payload))
        .filter((r) => r.role === "main");
      assert(receipts[0].resident_input_ids.includes(first.id));
      // A different reader profile can use a different tokenizer. The M1
      // test requires both pressure bands, a real crop and a raw exit.
      const pressure = {
        bands: decisions.map((d) => d.band),
        crops: crops.length,
        firstInputExited:
          !receipts.at(-1)!.resident_input_ids.includes(first.id) &&
          !JSON.stringify(store.read(receipts.at(-1)!.payload_ref)).includes(
            marker,
          ),
      };
      const next = await reopen();
      const index = next.world!.memorySearch;
      await index.catchUp();
      assert.equal(index.state, "ready");
      for (const name of ["memory_search", "memory_read"] as const) {
        tool = name;
        const start = bodies.length;
        next.host.accept("Use the lookup tool.");
        await next.host.drain();
        assert.equal(
          next.host.session.state,
          "IDLE",
          next.host.session.recovery_error ?? "",
        );
        const continuation = bodies
          .slice(start)
          .filter((b) =>
            b.messages.some((m) => m.tool_call_id === name + "-1"),
          );
        assert.equal(continuation.length, 1);
        const result = continuation[0].messages.at(-1);
        assert.equal(result?.tool_call_id, name + "-1");
        assert.equal(result?.role, "tool");
        const parsed = JSON.parse(result!.content);
        if (name === "memory_search") {
          const hit = parsed.logs.hits[0];
          assert.equal(hit.event_id, eventID);
          assert.equal(hit.body_hash, hash(original));
          assert.equal(
            hit.snippet,
            Array.from(original)
              .slice(
                hit.read_offset,
                hit.read_offset + Array.from(hit.snippet).length,
              )
              .join(""),
          );
          assert(hit.snippet.includes(marker));
        } else {
          assert.equal(parsed.body_hash, hash(original));
          assert.equal(parsed.body, Array.from(original).slice(3, 43).join(""));
          assert.equal(parsed.next_offset, 43);
        }
      }
      await next.host.compact();
      await apply(next);
      await tick(next);
      assert(reviews(next).length);
      next.scheduler.propose(
        "Record this observation",
        id(),
        next.host.sessionID,
        { acceptance: ["acknowledge"] },
      );
      next.scheduler.tick();
      await next.scheduler.idle();
      const [task] = next.store.all<Execution>("Execution");
      assert.equal(task.state, "SUCCEEDED");
      const watermark = next.store.sequence;
      const overview = diagnosticsQuery(
        next,
        "diagnostics/overview",
        new URLSearchParams(),
      ) as DiagnosticsOverview;
      validate("DiagnosticsOverview", overview);
      assert.equal(overview.roles.length, 5);
      for (const { role, configured_budget } of overview.roles) {
        assert(role !== "unknown");
        parity(configured_budget, role, false);
        assert.deepEqual(configured_budget, requestBudget(model, [], { role }));
      }
      const calls = diagnosticsQuery(
        next,
        "diagnostics/calls",
        new URLSearchParams(),
      ) as DiagnosticsCalls;
      validate("DiagnosticsCalls", calls);
      assert.equal(next.store.sequence, watermark);
      const events = next.store.events("model.payload");
      assert.equal(bodies.length, events.length);
      assert.equal(calls.items.length, events.length);
      const seen = new Set<string>();
      for (const [i, e] of events.entries()) {
        const r = next.store.read<Receipt>(e.payload);
        const b = bodies[i];
        assert.deepEqual(next.store.read(r.payload_ref), b);
        const ctx = next.store.get<Context>("Context", r.context_id);
        const messages = next.store.read<AgentMessage[]>(ctx.raw_context);
        const preflight = ctx.request_budget!;
        const detail: DiagnosticsCalls["items"][number] = calls.items.find(
          (c) => c.id === ctx.call_id,
        )!;
        const hasTools = !!b.tools?.length;
        assert.equal(hasTools, r.role === "main" || r.role === "task");
        assert.equal(effectiveTools(messages).length, b.tools?.length ?? 0);
        parity(preflight, r.role, hasTools);
        parity(detail.budget!, r.role, hasTools);
        assert.equal(detail.budget!.policy_id, preflight.policy_id);
        assert.equal(detail.budget!.effective_output_tokens, b.max_tokens);
        assert.equal(detail.wire_generation?.output_tokens, b.max_tokens);
        assert.deepEqual(b.thinking, {
          type: r.role === "alignment" ? "disabled" : "enabled",
        });
        assert.equal(
          b.reasoning_effort,
          r.role === "alignment" ? undefined : "low",
        );
        assert.equal(b.model, model.id);
        assert.equal(
          detail.usage.reasoning_tokens,
          r.role === "alignment" ? 0 : 3,
        );
        assert.equal(detail.usage.output_tokens, 40);
        if (r.role === "task") assert.equal(ctx.execution_id, task.id);
        if (r.role === "main") {
          const continuation = b.messages.at(-1)?.role === "tool";
          const source = continuation
            ? "usage_derived_estimate"
            : "conservative_fallback";
          assert.equal(preflight.count_source, source);
          assert.equal(detail.budget!.count_source, source);
          if (continuation) {
            const previous = next.store.read<Receipt>(events[i - 1].payload);
            const parent = next.store.get<Context>(
              "Context",
              previous.context_id,
            );
            assert.equal(parent.loop_id, ctx.loop_id);
            assert.equal(preflight.baseline_call_id, parent.call_id);
            assert.equal(detail.budget!.baseline_call_id, parent.call_id);
          } else assert.equal(preflight.baseline_call_id, undefined);
        }
        seen.add(r.role);
      }
      assert.deepEqual(seen, new Set(Object.keys(amounts)));
      await inspect({ app: next, bodies, wire, overview, calls, pressure });
      t.diagnostic(
        JSON.stringify({
          crops: crops.length,
          pressure: decisions.map((d) => [d.band, d.budget.estimated_tokens]),
          roles: Object.fromEntries(
            [...seen].map((role) => [
              role,
              calls.items.filter((c) => c.role === role).length,
            ]),
          ),
        }),
      );
    },
    stream,
    model,
  );
}
