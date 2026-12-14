import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { normalizeContext } from "@earendil-works/pi-ai";
import { fixture } from "../issue9/helpers.ts";
import { scenario } from "../issue21/helpers.ts";
import type {
  Context,
  Input,
  ModelCall,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  fixtureStream,
  roleModel,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { streamBudgets } from "../../../src/pi_secretary/src/budget.ts";
import { durableStream } from "../../../src/pi_secretary/src/transport.ts";
import {
  modelLifetime,
  retryRuntime,
} from "../../../src/pi_secretary/src/model-retry.ts";
import { boundedTools } from "../../online/tool-budget.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
const context = normalizeContext({
  messages: [
    { role: "user", content: "synthetic timeout control", timestamp: 0 },
  ],
});
for (const mode of [
  "before_headers",
  "after_event",
  "continuous",
  "after_refusals",
  "cancel",
]) {
  test(`Core is sole deadline owner: ${mode}, actual SDK local HTTP`, () =>
    fixture(async (f) => {
      let sends = 0,
        previews = 0;
      const server = http.createServer((req, res) => {
        req.resume();
        sends++;
        if (mode === "after_refusals" && sends < 3) {
          res.writeHead(sends === 1 ? 503 : 429, {
            "Content-Type": "application/json",
            "Retry-After": "3",
          });
          res.end(JSON.stringify({ error: { message: "overloaded" } }));
          return;
        }
        if (mode === "before_headers") return;
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        const chunk = () =>
          res.write(
            "data: " +
              JSON.stringify({
                id: "synthetic",
                object: "chat.completion.chunk",
                created: 0,
                model: "synthetic",
                choices: [
                  { index: 0, delta: { content: "x" }, finish_reason: null },
                ],
              }) +
              "\n\n",
          );
        chunk();
        if (mode === "continuous") {
          const timer = setInterval(chunk, 20);
          res.on("close", () => clearInterval(timer));
        }
        if (mode === "cancel")
          setTimeout(
            () => modelLifetime(f.app.store).abort(Error("CORE_STOPPING")),
            30,
          );
      });
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const model = {
        ...fixtureModel,
        provider: "local-diagnostic",
        baseUrl: `http://127.0.0.1:${(server.address() as any).port}/v1`,
      };
      // Leave room for cold SDK/loopback startup on shared CI workers. A 300ms
      // attempt could expire before the server receives it, testing startup
      // scheduling instead of the intended connected-stream deadline.
      const waits: number[] = [];
      let now = Date.now();
      const runtime = {
        timeoutMs: 1500,
        now: () => now,
        wait: async (ms: number) => {
          waits.push(ms);
          now += ms;
        },
      };
      retryRuntime.set(f.app.store, runtime);
      const stream = boundedTools(roleModel(model, "synthetic-key").stream, {
        used: 0,
        limit: 10,
      });
      const loop = id();
      const invoke = (generation = 0) =>
        Promise.resolve(
          durableStream(
            f.app.store,
            stream,
            {
              session_id: f.app.host.sessionID,
              task_id: null,
              execution_id: null,
            },
            loop,
            "MAIN",
            {
              generation,
              observe: (u) => {
                if (u.type === "event" && u.event.type === "text_delta")
                  previews++;
              },
            },
          )(model, context),
        );
      try {
        const expected =
          mode === "cancel"
            ? /MODEL_TRANSPORT_CANCELLED/
            : /BUDGET_MODEL_RECOVERY_OUTCOME_UNKNOWN/;
        await assert.rejects(invoke(), expected);
        const attempts = mode === "after_refusals" ? 3 : 1;
        assert.equal(sends, attempts);
        assert.deepEqual(waits, attempts === 3 ? [3000, 10000] : []);
        const calls = f.app.store.all<ModelCall>("ModelCall");
        assert.equal(calls.length, attempts);
        const last = calls.at(-1)!;
        assert.equal(last.transport_attempt, attempts);
        assert.equal(last.retry_at, null);
        assert(last.request_slot_id && last.logical_key);
        assert(
          calls.every(
            (c) =>
              c.request_slot_id === last.request_slot_id &&
              c.logical_key === last.logical_key,
          ),
        );
        assert(
          calls.slice(0, -1).every((c) => c.retry_at && c.state === "FAILED"),
        );
        assert.equal(last.state, "INTERRUPTED");
        if (mode !== "cancel") assert.match(last.error!, /TimeoutError/);
        assert.equal(f.app.store.events("model.payload").length, attempts);
        if (mode !== "before_headers")
          assert(previews > 0, "preview must arrive before deadline");
        assert(
          calls.every(
            (c) =>
              c.failure_kind ===
              (mode === "cancel" ? "CANCELLED" : "TRANSIENT"),
          ),
        );
        await f.restart();
        retryRuntime.set(f.app.store, runtime);
        const before = f.app.store.sequence;
        const blocked = new RegExp(
          "BUDGET_MODEL_RECOVERY_OUTCOME_UNKNOWN:" + last.id,
        );
        await assert.rejects(invoke(1), blocked);
        await assert.rejects(invoke(), blocked);
        assert.equal(f.app.store.sequence, before);
        assert.deepEqual(f.app.store.all<ModelCall>("ModelCall"), calls);
        assert.equal(sends, attempts);
        assert.deepEqual(waits, attempts === 3 ? [3000, 10000] : []);
      } finally {
        server.closeAllConnections();
        await new Promise<void>((r) => server.close(() => r()));
      }
    }));
}

test("a decorator returning after the Core deadline cannot journal a late payload or start a send", () =>
  fixture(async (f) => {
    const model = { ...fixtureModel, provider: "local-diagnostic" };
    let late!: NonNullable<Parameters<StreamFn>[2]>;
    let sends = 0;
    retryRuntime.set(f.app.store, { timeoutMs: 30 });
    const run = durableStream(
      f.app.store,
      (_m, _c, options) => {
        late = options!;
        return new Promise(() => {});
      },
      { session_id: f.app.host.sessionID, task_id: null, execution_id: null },
      id(),
      "MAIN",
    );
    await assert.rejects(
      Promise.resolve(
        run(model, context, {
          fetch: async () => {
            sends++;
            return new Response();
          },
        }),
      ),
      /OUTCOME_UNKNOWN/,
    );
    const before = f.app.store.sequence;
    await assert.rejects(
      async () => late.fetch!(model.baseUrl),
      /TimeoutError/,
    );
    await assert.rejects(
      async () =>
        late.onPayload!(
          {
            model: model.id,
            max_tokens: late.maxTokens,
            messages: context.messages,
          },
          model,
        ),
      /TimeoutError/,
    );
    assert.equal(sends, 0);
    assert.equal(f.app.store.sequence, before);
    assert.equal(f.app.store.events("model.payload").length, 0);
  }));

test("Main resume after a lost external response cannot open another generation for the claimed batch", async () => {
  let sends = 0;
  await scenario(
    undefined,
    async (app, reopen) => {
      app.host.accept("first", id());
      await app.host.drain();
      assert.equal(sends, 1);
      assert.equal(app.host.session.state, "RECOVERY_BLOCKED");
      const [call] = app.store.all<ModelCall>("ModelCall");
      assert.match(
        app.host.session.recovery_error!,
        new RegExp("OUTCOME_UNKNOWN:" + call.id),
      );
      const restored = await reopen();
      restored.host.accept("second", id());
      await restored.host.drain();
      assert.equal(sends, 1);
      await restored.host.resume(restored.host.session.revision);
      assert.equal(restored.host.session.model_retry_generation, 1);
      assert.equal(sends, 1);
      assert.equal(restored.host.session.state, "RECOVERY_BLOCKED");
      assert.match(
        restored.host.session.recovery_error!,
        new RegExp("OUTCOME_UNKNOWN:" + call.id),
      );
      assert.deepEqual(restored.store.all<ModelCall>("ModelCall"), [call]);
      assert.deepEqual(
        restored.store.all<Input>("Input").map((i) => i.state),
        ["CLAIMED", "ACCEPTED"],
      );
      const unrelated = durableStream(
        restored.store,
        fixtureStream,
        call.scope,
        id(),
        "MAIN",
      );
      const answer = await (
        await unrelated(restored.host.model, context)
      ).result();
      assert.equal(answer.stopReason, "stop");
      assert.deepEqual(
        restored.store.get<ModelCall>("ModelCall", call.id),
        call,
      );
    },
    () => {
      sends++;
      throw Error("ECONNRESET");
    },
    { ...fixtureModel, provider: "local-diagnostic", contextWindow: 131072 },
  );
});

test("three witnessed HTTP refusals still let new Master input recover the old batch first", async (t) => {
  const model = {
    ...fixtureModel,
    provider: "local-diagnostic",
    contextWindow: 131072,
  };
  const { stream } = roleModel(model, "synthetic-key");
  let sends = 0;
  t.mock.method(globalThis, "fetch", async () => {
    if (++sends <= 3)
      return Response.json(
        { error: { message: "overloaded" } },
        { status: 503 },
      );
    const chunk = {
      id: "local",
      model: model.id,
      choices: [
        { index: 0, delta: { content: "done" }, finish_reason: "stop" },
      ],
    };
    return new Response(
      "data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n",
      {
        headers: { "Content-Type": "text/event-stream" },
      },
    );
  });
  await scenario(
    undefined,
    async (app, reopen) => {
      retryRuntime.set(app.store, { wait: async () => {} });
      const first = app.host.accept("first", id());
      await app.host.drain();
      assert.equal(sends, 3);
      const refusals = app.store.all<ModelCall>("ModelCall");
      assert.equal(app.host.session.model_blocked_call, refusals[2].id);
      assert.equal(refusals[2].failure_kind, "TRANSIENT");
      assert.equal(refusals[2].retry_at, null);
      const restored = await reopen();
      const second = restored.host.accept("second", id());
      await restored.host.drain();
      assert.equal(restored.host.session.state, "IDLE");
      assert.equal(sends, 5);
      const inputs = restored.store.all<Input>("Input");
      assert.deepEqual(
        inputs.map((i) => i.id),
        [first.id, second.id],
      );
      assert(inputs.every((i) => i.state === "HANDLED"));
      assert.notEqual(inputs[0].loop_id, inputs[1].loop_id);
      const main = restored.store
        .all<Context>("Context")
        .filter((c) => c.request_budget?.role === "main");
      assert.deepEqual(
        main.map((c) => c.input_ids),
        [[first.id], [first.id], [first.id], [first.id], [second.id]],
      );
    },
    (m, c, o) =>
      streamBudgets.get(c)?.role === "main"
        ? stream(m, c, o)
        : fixtureStream(m, c, o),
    model,
  );
});

test("acceptance fetch refusal survives SDK error wrapping as LOCAL with zero sends", () =>
  fixture(async (f) => {
    const { acceptanceStream } =
      await import("../../online/acceptance-stream.ts");
    const usage = { main: 0, task: 0, tools: 0, calls: [] };
    const limits = { main: 4, task: 4, tools: 8, cutoff: Date.now() + 60000 };
    let physical = 0;
    retryRuntime.set(f.app.store, { wait: async () => {} });
    const model = { ...fixtureModel, baseUrl: "http://127.0.0.1:9/v1" };
    const stream = acceptanceStream(
      roleModel(model, "synthetic-key").stream,
      "main",
      usage,
      limits,
      () => {},
    );
    await assert.rejects(
      Promise.resolve(
        durableStream(
          f.app.store,
          stream,
          {
            session_id: f.app.host.sessionID,
            task_id: null,
            execution_id: null,
          },
          id(),
          "MAIN",
        )(model, context, {
          onPayload: () => {
            limits.cutoff = Date.now() - 1;
          },
          fetch: async () => {
            physical++;
            throw Error("UNEXPECTED_SEND");
          },
        }),
      ),
      /LOCAL.*LIVE_BUDGET_ADMISSION_REFUSED/,
    );
    assert.equal(physical, 0);
    assert.equal(usage.main, 0);
    const calls = f.app.store.all<any>("ModelCall");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].failure_kind, "LOCAL");
    assert.equal(usage.calls.length, 1);
    assert.equal((usage.calls[0] as any).termination, "ADMISSION_REFUSED");
  }));
