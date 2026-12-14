import test, { type TestContext } from "node:test";
import { contentText } from "@earendil-works/pi-ai";
import {
  input,
  reviews,
  tick,
  type Packet,
} from "../../issue145/helpers/wp4.ts";
import { streamBudgets } from "../../../../src/pi_secretary/src/budget.ts";
import assert from "node:assert/strict";
import {
  roleModel,
  type StreamFn,
} from "../../../../src/pi_secretary/src/model.ts";
import { durableStream } from "../../../../src/pi_secretary/src/transport.ts";
import { diagnosticsQuery } from "../../../../src/pi_secretary/src/diagnostics.ts";
import { id } from "../../../../src/pi_secretary/src/store.ts";
import type {
  Context,
  ModelCall,
} from "../../../../src/pi_secretary/src/contracts.ts";
import { validate } from "../../../../src/pi_secretary/src/api/protocol.ts";
import type {
  DiagnosticsCall,
  DiagnosticsCalls,
} from "../../../../src/pi_secretary/src/api/contracts.ts";
import {
  createSummaryPlan,
  runSummary,
  type SummaryCandidate,
} from "../../../../src/pi_secretary/src/summary.ts";
import {
  providerUsage,
  rawUsage,
} from "../../../../src/pi_secretary/src/provider-usage.ts";
import { withApp } from "../../issue147/helpers/regression-harness.ts";
import { model, context, calibration, setEnv } from "./helpers.ts";

const observed = {
  prompt_tokens: 20,
  prompt_tokens_details: { cached_tokens: 5 },
  completion_tokens: 7,
  completion_tokens_details: { reasoning_tokens: 0 },
  total_tokens: 27,
  opencode: { tokens: { reasoning: 0, input: 1 } },
};
function sse(content = "ok", usage: unknown = observed, finish = "stop") {
  const event = {
    id: "synthetic",
    model: model.id,
    object: "chat.completion.chunk",
    created: 1,
    choices: [{ index: 0, delta: { content }, finish_reason: finish }],
    usage,
  };
  return new Response(
    "data: " + JSON.stringify(event) + "\n\ndata: [DONE]\n\n",
    { headers: { "Content-Type": "text/event-stream" } },
  );
}
const shared = roleModel(model, "synthetic").stream;
function driver(t: TestContext, replies: Response[]) {
  const bodies: Record<string, unknown>[] = [];
  // Leave the managed fetch in place so even a rejection is witnessed
  // through the same path as a real SDK request.
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      const next = replies.shift();
      assert(next, "unexpected dispatch");
      return next;
    },
  );
  return { stream: shared, bodies };
}

test("actual Pi SSE and diagnostic projections agree on every managed role including retry tiers", async (t) => {
  setEnv(t, calibration);
  const { stream, bodies } = driver(
    t,
    Array.from({ length: 7 }, () => sse()),
  );
  await withApp(
    "a189-wire-",
    stream,
    async (f) => {
      const app = f.app,
        store = app.store;
      const scope = {
        session_id: app.host.sessionID,
        task_id: null,
        execution_id: null,
      };
      const rows = [
        ["main", "MAIN", "initial", 8192],
        ["task", "TASK", "initial", 6144],
        ["summary", "COMPACTION", "initial", 8192],
        ["summary", "COMPACTION", "retry", 16384],
        ["extraction", "COMPACTION", "initial", 4096],
        ["alignment", "ALIGNMENT", "initial", 4096],
        ["alignment", "ALIGNMENT", "retry", 8192],
      ] as const;
      for (const [role, purpose, tier, n] of rows) {
        const call = durableStream(store, stream, scope, id(), purpose, {
          role,
          tier,
        });
        const response = await (await call(model, context)).result();
        assert.equal(response.stopReason, "stop", response.errorMessage);
        const body = bodies.at(-1)!;
        assert.equal(body.max_tokens, n);
        assert.deepEqual(body.thinking, {
          type: role === "alignment" ? "disabled" : "enabled",
        });
        assert.equal(
          body.reasoning_effort,
          role === "alignment" ? undefined : "low",
        );
        assert.equal("secretary_raw_usage" in response, false);
      }
      const version = store.sequence;
      const list = diagnosticsQuery(
        app,
        "diagnostics/calls",
        new URLSearchParams(),
      ) as DiagnosticsCalls;
      validate("DiagnosticsCalls", list);
      assert.equal(list.items.length, rows.length);
      for (const [index, call] of list.items.entries()) {
        const [role, , tier, n] = rows[index];
        const detail = diagnosticsQuery(
          app,
          "diagnostics/calls/" + call.id,
          new URLSearchParams(),
        ) as DiagnosticsCall;
        validate("DiagnosticsCall", detail);
        assert.deepEqual(detail, call);
        assert.equal(call.budget?.generation_policy?.tier, tier);
        assert.equal(call.budget?.requested_output_tokens, n);
        assert.deepEqual(call.wire_generation, {
          output_field: "max_tokens",
          output_tokens: n,
          thinking_type: role === "alignment" ? "disabled" : "enabled",
          reasoning_effort: role === "alignment" ? null : "low",
        });
        assert.equal(call.stop_reason, "stop");
        assert.deepEqual(call.usage, {
          prompt_tokens: 20,
          cached_input_tokens: 5,
          uncached_input_tokens: 15,
          output_tokens: 7,
          reasoning_tokens: 0,
          status: "observed",
          fallback_reason: null,
          validation: "provider_prompt_checked",
        });
        const preflight = store.get<Context>(
          "Context",
          call.context_id,
        ).request_budget!;
        assert.notEqual(
          preflight.estimated_tokens,
          call.budget?.estimated_tokens,
        );
        assert.equal(
          store.get<ModelCall>("ModelCall", call.id).state,
          "RESPONSE_SAVED",
        );
      }
      assert.equal(store.sequence, version);
      assert(!JSON.stringify(list).includes("synthetic request"));
    },
    { model },
  );
});

test("adapter rewrites, extra caps, approximated effort, unsupported hard limits never reach fetch", async (t) => {
  setEnv(t, calibration);
  let sends = 0;
  const fetch = async () => {
    sends++;
    return sse();
  };
  const changes = [
    { model: "other" },
    { max_tokens: undefined },
    { max_tokens: 8193 },
    { max_tokens: undefined, max_completion_tokens: 8192 },
    { max_output_tokens: 8192 },
    { max_completion_tokens: 8192 },
    { thinking: { type: "disabled" } },
    { reasoning_effort: "medium" },
    { reasoning_effort: undefined },
    { reasoning: { effort: "low" } },
    { enable_thinking: true },
    { thinking: { type: "enabled", budget_tokens: 4096 } },
    { thinking_token_budget: 1 },
    { thinking_budget: 1 },
    { thinking_budget_tokens: 1 },
  ];
  for (const change of changes) {
    const stream = await shared(model, context, {
      fetch,
      onPayload: (p) => ({ ...(p as object), ...change }),
    });
    const reply = await stream.result();
    assert.equal(reply.stopReason, "error");
    assert.match(reply.errorMessage!, /CAPACITY_|BUDGET_/);
  }
  const off = roleModel(model, "synthetic", "alignment").stream;
  const forged = await off(model, context, {
    fetch,
    onPayload: (p) => ({ ...(p as object), reasoning_effort: "low" }),
  });
  assert.match((await forged.result()).errorMessage!, /CAPACITY_REASONING/);
  for (const field of [
    "thinking_token_budget",
    "thinking_budget",
    "thinking_budget_tokens",
  ] as const) {
    const m = {
      ...model,
      compat: { ...model.compat, thinkingTokenBudgetField: field },
    };
    const response = await (
      await roleModel(m, "fixture").stream(m, context, { fetch })
    ).result();
    assert.match(response.errorMessage!, /BUDGET_REASONING_TOKEN_LIMIT/);
  }
  const changed: StreamFn = (m, c, o) =>
    shared(m, c, {
      ...o,
      fetch,
      onPayload: async (p, a) => {
        const verified = await o?.onPayload?.(p, a);
        return { ...(verified as object), max_tokens: 1 };
      },
    });
  await withApp(
    "a189-changed-",
    changed,
    async ({ app }) => {
      const stop = durableStream(
        app.store,
        shared,
        { session_id: app.host.sessionID, task_id: null, execution_id: null },
        id(),
        "MAIN",
      );
      await assert.rejects(
        Promise.resolve(
          stop(model, context, {
            fetch,
            onPayload: (p) => ({ ...(p as object), reasoning_effort: "high" }),
          }),
        ),
        /CAPACITY_REASONING/,
      );
      const blocked = app.store.read<{
        stage: string;
        sent: boolean;
        call_id: string;
      }>(app.store.events("model.capacity_blocked").at(-1)!.payload);
      assert.equal(blocked.stage, "final");
      assert.equal(blocked.sent, false);
      assert.equal(
        blocked.call_id,
        app.store.all<ModelCall>("ModelCall")[0].id,
      );
      const call = durableStream(
        app.store,
        changed,
        { session_id: app.host.sessionID, task_id: null, execution_id: null },
        id(),
        "MAIN",
      );
      await assert.rejects(
        Promise.resolve(call(model, context)),
        /CAPACITY_PAYLOAD_CHANGED_AFTER_VALIDATION/,
      );
      assert.equal(
        app.store.all<ModelCall>("ModelCall").at(-1)!.failure_kind,
        "LOCAL",
      );
    },
    { model },
  );
  assert.equal(sends, 0);
});

test("raw SSE missing, split, conflicting, malformed, oversized and partial usage stay unknown", async () => {
  const missing = { prompt_tokens: 1, completion_tokens: 4 };
  assert.deepEqual(rawUsage(missing), {
    prompt: 1,
    output: 4,
    cached: null,
    reasoning: null,
  });
  assert.equal(
    rawUsage({ ...missing, opencode: { tokens: { reasoning: 2 } } }).reasoning,
    2,
  );
  assert.equal(rawUsage({ opencode: { tokens: { input: 50 } } }).prompt, null);
  for (const n of [null, 1, -1, "0", 1.2, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(
      rawUsage({ ...observed, opencode: { tokens: { reasoning: n } } })
        .reasoning,
      null,
    );
  assert.equal(
    rawUsage({ ...missing, completion_tokens_details: { reasoning_tokens: 5 } })
      .reasoning,
    null,
  );
  const segment = (u: unknown) =>
    "data: " + JSON.stringify({ usage: u }) + "\r\n\r\n";
  const both =
    segment(observed) +
    segment({
      ...observed,
      completion_tokens_details: { reasoning_tokens: 2 },
      opencode: { tokens: { reasoning: 2 } },
    });
  const streamed = new ReadableStream({
    start(c) {
      for (const chunk of [both.slice(0, 8), both.slice(8), "data: [DONE]\n\n"])
        c.enqueue(Buffer.from(chunk));
      c.close();
    },
  });
  assert.deepEqual(await providerUsage(new Response(streamed)), {
    prompt: 20,
    cached: 5,
    output: 7,
    reasoning: null,
  });
  assert.equal(await providerUsage(new Response("data: {\n\n")), undefined);
  assert.equal(
    await providerUsage(new Response("x".repeat(1024 * 1024 + 1))),
    undefined,
  );
  assert.equal(
    await providerUsage(new Response(segment(observed), { status: 402 })),
    undefined,
  );
});

test("#127 e1 empty length, bad JSON, empty body, rejection and successful bounded retry", async (t) => {
  setEnv(t, {
    ...calibration,
    SECRETARY_SUMMARY_REQUEST_OUTPUT_TOKENS: "4096",
    SECRETARY_SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS: "18000",
    SECRETARY_SUMMARY_OUTPUT_TOKENS: "8192",
  });
  const item = {
    tier: "ACTIVE",
    summary: "retained",
    goals: [],
    constraints: [],
    decisions: [],
    open_questions: [],
    unfulfilled_commitments: [],
    task_refs: [],
    pending_owner: "MAIN",
  };
  const exhausted = {
    prompt_tokens: 60,
    completion_tokens: 4096,
    total_tokens: 4156,
    completion_tokens_details: { reasoning_tokens: 4096 },
  };
  const { stream, bodies } = driver(t, [
    sse("", exhausted, "length"),
    sse(JSON.stringify({ items: [item] })),
    sse("{"),
    sse(""),
    new Response("rejected", { status: 402 }),
  ]);
  await withApp(
    "a189-summary-",
    stream,
    async ({ app }) => {
      const store = app.store;
      const refs = [store.put("proof")];
      const plan = createSummaryPlan({
        model,
        refs,
        items: [],
        commitments: [],
        sources: [{ id: "fixture", text: "retain text" }],
      });
      assert.deepEqual(plan.outputs, [4096, 8192]);
      let candidate: SummaryCandidate = { items: [], completed: 0 };
      const common = {
        store,
        model,
        stream,
        sessionID: app.host.sessionID,
        consciousnessRevision: 1,
        refs,
        plan,
        commitments: [],
        checkpoint: (next: SummaryCandidate) => {
          candidate = next;
        },
      };
      const loopID = id();
      await assert.rejects(
        runSummary({ ...common, loopID, candidate }),
        /SUMMARY_OUTPUT_TRUNCATED/,
      );
      assert.equal(bodies.length, 1);
      const result = await runSummary({
        ...common,
        loopID,
        candidate,
        round: 1,
      });
      assert.equal(result.completed, 1);
      assert.equal(bodies[1].max_tokens, 8192);
      for (const expected of [
        /JSON|SyntaxError/,
        /JSON|SyntaxError/,
        /402|PERMANENT/,
      ]) {
        await assert.rejects(
          runSummary({
            ...common,
            loopID: id(),
            candidate: { completed: 0, items: [] },
          }),
          expected,
        );
      }
      const calls = (
        diagnosticsQuery(
          app,
          "diagnostics/calls",
          new URLSearchParams(),
        ) as DiagnosticsCalls
      ).items;
      assert.equal(calls.length, 5);
      assert.equal(calls[0].stop_reason, "length");
      assert.equal(calls[0].usage.output_tokens, 4096);
      assert.equal(calls[0].usage.reasoning_tokens, 4096);
      assert.equal(calls[1].budget?.requested_output_tokens, 18000);
      assert.deepEqual(calls[1].budget?.generation_policy?.reduction_reasons, [
        "role_limit",
      ]);
      assert.equal(calls[4].outcome_unknown, undefined);
      assert.equal(calls[4].usage.output_tokens, null);
      assert.equal(calls[4].usage.reasoning_tokens, null);
    },
    { model },
  );
});

test("alignment selects one row, preserves it on restart, and spends only the narrowed retry tier", async (t) => {
  setEnv(t, {
    ...calibration,
    SECRETARY_ALIGNMENT_REQUEST_OUTPUT_TOKENS: "300",
    SECRETARY_ALIGNMENT_RETRY_REQUEST_OUTPUT_TOKENS: "2400",
    SECRETARY_ALIGNMENT_OUTPUT_TOKENS: "1800",
    SECRETARY_ALIGNMENT_PERIOD_SECONDS: "10",
    SECRETARY_MEMORY_UPDATE_SECONDS: "3600",
  });
  let count = 0;
  const stream: StreamFn = (m, c, o) =>
    shared(m, c, {
      ...o,
      fetch: async () => {
        if (streamBudgets.get(c)!.role !== "alignment") return sse();
        const packet = JSON.parse(
          contentText(c.messages.at(-1)!.content),
        ) as Packet;
        assert.equal(packet.sources.length, 1);
        return ++count === 1
          ? sse("", observed, "length")
          : sse(
              JSON.stringify({
                assessments: packet.sources.map((x) => ({
                  id: x.key,
                  reason: "ok",
                  verdict: "clear",
                })),
                proposals: [],
              }),
            );
      },
    });
  await withApp(
    "a189-alignment-",
    stream,
    async (f) => {
      await input(f.app, "First source.");
      await input(f.app, "Second source.");
      await tick(f.app);
      const first = reviews(f.app)[0];
      assert.equal(first.state, "STALE", first.last_error ?? "");
      const app = await f.restart();
      await tick(app);
      const second = reviews(app)[1];
      assert.equal(second.state, "NO_CHANGE", second.last_error ?? "");
      assert.deepEqual(second.read_ref, first.read_ref);
      const calls = (
        diagnosticsQuery(
          app,
          "diagnostics/calls",
          new URLSearchParams("role=alignment"),
        ) as DiagnosticsCalls
      ).items;
      assert.deepEqual(
        calls.map((c) => [
          c.budget?.generation_policy?.tier,
          c.budget?.requested_output_tokens,
          c.wire_generation?.output_tokens,
          c.wire_generation?.thinking_type,
        ]),
        [
          ["initial", 300, 300, "disabled"],
          ["retry", 2400, 1800, "disabled"],
        ],
      );
      const before = app.settings.runtimeHash;
      process.env.SECRETARY_ALIGNMENT_REQUEST_OUTPUT_TOKENS = "301";
      assert.notEqual((await f.restart()).settings.runtimeHash, before);
    },
    { model },
  );
});
