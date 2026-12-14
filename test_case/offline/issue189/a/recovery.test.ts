import assert from "node:assert/strict";
import test from "node:test";
import { normalizeContext } from "@earendil-works/pi-ai";
import {
  replyStream,
  type StreamFn,
} from "../../../../src/pi_secretary/src/model.ts";
import { retryRuntime } from "../../../../src/pi_secretary/src/model-retry.ts";
import { durableStream } from "../../../../src/pi_secretary/src/transport.ts";
import { diagnosticsQuery } from "../../../../src/pi_secretary/src/diagnostics.ts";
import {
  base,
  hash,
  id,
  revise,
} from "../../../../src/pi_secretary/src/store.ts";
import { buildContext } from "../../../../src/pi_secretary/src/context.ts";
import { requestBudget } from "../../../../src/pi_secretary/src/budget.ts";
import type { ModelCall } from "../../../../src/pi_secretary/src/contracts.ts";
import type { DiagnosticsCall } from "../../../../src/pi_secretary/src/api/contracts.ts";
import { withApp } from "../../issue147/helpers/regression-harness.ts";
import { model, context, calibration, setEnv } from "./helpers.ts";

const roles = [
  ["MAIN", "main"],
  ["TASK", "task"],
  ["COMPACTION", "summary"],
  ["COMPACTION", "extraction"],
  ["ALIGNMENT", "alignment"],
] as const;
const changed = normalizeContext({
  messages: [{ role: "user", content: "changed", timestamp: 2 }],
});
test("all five roles preserve a prepared slot across reopen and replay saved replies exactly once", async (t) => {
  setEnv(t, calibration);
  let physical = 0;
  const stream: StreamFn = (m, c) => {
    physical++;
    assert.deepEqual(c, context);
    return replyStream([{ type: "text", text: "saved" }], m);
  };
  await withApp(
    "a189-recovery-",
    stream,
    async (f) => {
      for (const [purpose, role] of roles) {
        const loop = id();
        const scope = {
          session_id: f.app.host.sessionID,
          task_id: null,
          execution_id: null,
        };
        const requestKey =
          purpose === "ALIGNMENT"
            ? loop
            : purpose === "COMPACTION"
              ? role + ":0:0:0"
              : undefined;
        const opts = { role, requestKey };
        const before = physical;
        const initial = durableStream(
          f.app.store,
          stream,
          scope,
          loop,
          purpose,
          {
            ...opts,
            onPrepared() {
              throw Error("INTERRUPT");
            },
          },
        );
        await assert.rejects(
          Promise.resolve(initial(model, context)),
          /INTERRUPT/,
        );
        const call = f.app.store.all<ModelCall>("ModelCall").at(-1)!;
        assert.equal(call.state, "PREPARED");
        assert(call.request_slot_id && call.logical_key);
        assert.notEqual(call.request_slot_id, call.logical_key);
        const { store } = await f.restart();
        const resume =
          purpose === "ALIGNMENT" || purpose === "TASK"
            ? { resumeCallID: call.id }
            : {};
        const run = () =>
          durableStream(store, stream, scope, loop, purpose, {
            ...opts,
            ...resume,
          });
        await assert.rejects(
          Promise.resolve(run()(model, changed)),
          /IDENTITY_MISMATCH/,
        );
        await assert.rejects(
          Promise.resolve(
            run()({ ...model, baseUrl: "http://127.0.0.1/changed" }, context),
          ),
          /IDENTITY_MISMATCH/,
        );
        const name =
          "SECRETARY_" + role.toUpperCase() + "_REQUEST_OUTPUT_TOKENS";
        const amount = process.env[name]!;
        process.env[name] = String(Number(amount) - 1);
        await assert.rejects(
          Promise.resolve(run()(model, context)),
          /IDENTITY_MISMATCH/,
        );
        process.env[name] = amount;
        assert.equal(physical, before);
        const fresh = structuredClone(context);
        fresh.messages[0].timestamp += 100;
        const first = await (await run()(model, fresh)).result();
        assert.equal(
          store.get<ModelCall>("ModelCall", call.id).state,
          "RESPONSE_SAVED",
        );
        assert.equal(
          store.get<ModelCall>("ModelCall", call.id).request.sha256,
          call.request.sha256,
        );
        assert.deepEqual(await (await run()(model, fresh)).result(), first);
        assert.equal(physical, before + 1);
        const reasoning = "SECRETARY_" + role.toUpperCase() + "_REASONING";
        const old = process.env[reasoning]!;
        process.env[reasoning] = old === "low" ? "off" : "low";
        await assert.rejects(
          Promise.resolve(run()(model, fresh)),
          /IDENTITY_MISMATCH/,
        );
        process.env[reasoning] = old;
        assert.equal(physical, before + 1);
      }
      assert.equal(f.app.store.all("ModelCall").length, roles.length);
    },
    { model },
  );
});

test("ambiguous old slots, same-epoch requests and external in-flight outcomes cannot be redispatched", async (t) => {
  setEnv(t, calibration);
  const stream: StreamFn = () =>
    assert.fail("unresolved request reached dispatch");
  await withApp(
    "a189-stale-",
    stream,
    async (f) => {
      const scope = {
        session_id: f.app.host.sessionID,
        task_id: null,
        execution_id: null,
      };
      const prepare = async (loop: string) => {
        const before = durableStream(f.app.store, stream, scope, loop, "MAIN", {
          onPrepared() {
            throw Error("STOP");
          },
        });
        await assert.rejects(Promise.resolve(before(model, context)), /STOP/);
        return f.app.store.all<ModelCall>("ModelCall").at(-1)!;
      };
      const oldLoop = id(),
        store = f.app.store;
      const { generation_policy: _, ...rest } = requestBudget(
        model,
        context.messages,
      );
      const { context: input } = buildContext(
        store,
        context.messages,
        scope,
        "MAIN",
        model.id,
        oldLoop,
        model.contextWindow,
        {
          captureKind: "MODEL_REQUEST",
          budget: { ...rest, policy_id: hash("unversioned") },
        },
      );
      const old: ModelCall = {
        schema_version: 1,
        record_type: "ModelCall",
        ...base(input.call_id),
        context_id: input.id,
        scope,
        logical_key: hash("old"),
        state: "PREPARED",
        transport_attempt: 1,
        request: store.put(context),
        response: null,
        started_at: null,
        completed_at: null,
        error: null,
      };
      store.commit([input, old]);
      const pendingLoop = id(),
        pending = await prepare(pendingLoop);
      f.app.store.commit([
        revise(pending, {
          state: "IN_FLIGHT",
          started_at: new Date().toISOString(),
        }),
      ]);
      const run = (loop: string) =>
        durableStream(f.app.store, stream, scope, loop, "MAIN");
      await assert.rejects(
        Promise.resolve(run(pendingLoop)(model, context)),
        /OUTCOME_UNKNOWN/,
      );
      const app = await f.restart();
      const before = app.store.sequence;
      await assert.rejects(
        Promise.resolve(run(oldLoop)(model, context)),
        /IDENTITY_MISMATCH/,
      );
      await assert.rejects(
        Promise.resolve(run(pendingLoop)(model, context)),
        /OUTCOME_UNKNOWN/,
      );
      assert.equal(app.store.sequence, before);
      assert.equal(
        app.store.get<ModelCall>("ModelCall", pending.id).state,
        "IN_FLIGHT",
      );
      const detail = diagnosticsQuery(
        app,
        "diagnostics/calls/" + old.id,
        new URLSearchParams(),
      ) as DiagnosticsCall;
      assert.equal(detail.id, old.id);
      assert.equal(detail.budget?.generation_policy, undefined);
      assert.equal(detail.usage.reasoning_tokens, null);
    },
    { model },
  );
});

test("a delayed usage clone never blocks a saved response, fabricates zeros or seeds a baseline", async (t) => {
  setEnv(t, calibration);
  const raw = new ReadableStream({
    start(c) {
      c.enqueue(Buffer.from("data: "));
    },
  });
  const wire = new Response(raw);
  const stream: StreamFn = async (m, c, o) => {
    await o!.onPayload!(
      {
        model: m.id,
        messages: c.messages,
        max_tokens: o!.maxTokens,
        thinking: { type: "enabled" },
        reasoning_effort: "low",
      },
      m,
    );
    await o!.fetch!("http://127.0.0.1/disabled");
    return replyStream([{ type: "text", text: "observed" }], m);
  };
  await withApp(
    "a189-late-",
    stream,
    async ({ app }) => {
      const loop = id();
      const call = durableStream(
        app.store,
        stream,
        { session_id: app.host.sessionID, task_id: null, execution_id: null },
        loop,
        "MAIN",
        {
          onSaved(_, __, baseline) {
            assert.equal(baseline, undefined);
          },
        },
      );
      const answer = await call(model, context, {
        fetch: async () => wire,
        signal: AbortSignal.timeout(2000),
      });
      assert.equal((await answer.result()).stopReason, "stop");
      const saved = app.store.all<ModelCall>("ModelCall")[0];
      const detail = diagnosticsQuery(
        app,
        "diagnostics/calls/" + saved.id,
        new URLSearchParams(),
      ) as DiagnosticsCall;
      assert.equal(detail.usage.status, "unknown");
      assert.equal(detail.usage.reasoning_tokens, null);
      assert.equal(detail.usage.output_tokens, null);
      assert.equal(detail.cache.cached_input_tokens, null);
      await wire.body?.cancel();
    },
    { model },
  );
});

test("only a witnessed transient rejection can spend another external attempt", async (t) => {
  setEnv(t, calibration);
  let attempts = 0;
  const transient: StreamFn = async (m, c, o) => {
    attempts++;
    if (attempts === 1) {
      await o!.fetch!("http://127.0.0.1/disabled");
      throw Error("HTTP 503");
    }
    if (attempts === 2) return replyStream([{ type: "text", text: "ok" }], m);
    throw Error("ECONNRESET");
  };
  await withApp(
    "a189-refusal-",
    transient,
    async ({ app }) => {
      retryRuntime.set(app.store, { wait: async () => {} });
      const scope = {
        session_id: app.host.sessionID,
        task_id: null,
        execution_id: null,
      };
      const send = (loop: string) =>
        durableStream(
          app.store,
          transient,
          scope,
          loop,
          "MAIN",
        )(model, context, {
          fetch: async () => new Response(null, { status: 503 }),
        });
      const loop = id(),
        uncertain = id();
      assert.equal((await (await send(loop)).result()).stopReason, "stop");
      assert.equal((await (await send(loop)).result()).stopReason, "stop");
      assert.equal(attempts, 2);
      for (let i = 0; i < 2; i++)
        await assert.rejects(
          Promise.resolve(send(uncertain)),
          /OUTCOME_UNKNOWN/,
        );
      assert.equal(attempts, 3);
      assert.equal(
        app.store.all<ModelCall>("ModelCall").at(-1)?.retry_at,
        null,
      );
    },
    { model },
  );
});
