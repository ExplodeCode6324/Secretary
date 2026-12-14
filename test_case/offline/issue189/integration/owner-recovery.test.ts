import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { App } from "../../../../src/pi_secretary/src/app.ts";
import { serveCore } from "../../../../src/pi_secretary/src/api-v1.ts";
import { CoreClient } from "../../../../src/pi_secretary/src/core-client.ts";
import type {
  DiagnosticsCall,
  DiagnosticsCalls,
  ModelCallAbandonCommand,
} from "../../../../src/pi_secretary/src/api/contracts.ts";
import type {
  CompactionJob,
  Execution,
  Input,
  MemoryExtractionJob,
  ModelCall,
  Operation,
  SettingsApplication,
} from "../../../../src/pi_secretary/src/contracts.ts";
import { maintenanceControl } from "../../../../src/pi_secretary/src/maintenance-control.ts";
import { streamBudgets } from "../../../../src/pi_secretary/src/budget.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  roleModel,
  type StreamFn,
} from "../../../../src/pi_secretary/src/model.ts";
import { retryRuntime } from "../../../../src/pi_secretary/src/model-retry.ts";
import { durableStream } from "../../../../src/pi_secretary/src/transport.ts";
import { hash, id, revise } from "../../../../src/pi_secretary/src/store.ts";
import { testPostgres } from "../../helpers/postgres.ts";
import { reconciled } from "../../issue8/helpers.ts";
import { emptySettings } from "../../../../src/pi_secretary/src/settings-payload.ts";
import { getInstructions } from "../../../../src/pi_secretary/src/instructions.ts";
import {
  enqueueExtractions,
  EXTRACTION_SYSTEM,
} from "../../../../src/pi_secretary/src/memory-extraction.ts";
import { replanExtraction } from "../../../../src/pi_secretary/src/maintenance-repair.ts";
import { context } from "../a/helpers.ts";

const route = "memory/maintenance/control";
const model = {
  ...fixtureModel,
  provider: "local-diagnostic",
  contextWindow: 131072,
};
async function setup(t: TestContext, stream: StreamFn, dsn?: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue189-owner-"));
  let server: Awaited<ReturnType<typeof serveCore>> | undefined;
  t.after(async () => {
    await server?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  async function open() {
    await server?.close();
    const app = await App.open(dir, { model, stream }, dsn);
    server = await serveCore(app, 0, undefined, { pump: false });
    return { app, client: new CoreClient(server.endpoint), reopen: open };
  }
  return open();
}

// Use only API fields available to the local operator.
async function decision(client: CoreClient, role: string) {
  const { session_id, data_domain_id } = await client.core();
  const list = await client.query<DiagnosticsCalls>(
    "diagnostics/calls?role=" + role,
  );
  const call = list.items.findLast((c) => c.outcome_unknown);
  assert(call, JSON.stringify(list.items.map((c) => [c.role, c.state])));
  const detail = await client.query<DiagnosticsCall>(
    "diagnostics/calls/" + call.id,
  );
  assert.deepEqual(detail.outcome_unknown, call.outcome_unknown);
  const { expected_call_revision, request_sha256, abandonment_operation_id } =
    detail.outcome_unknown!;
  assert.equal(abandonment_operation_id, null);
  return {
    request_id: id(),
    action: "abandon_model_call",
    session_id,
    data_domain_id,
    loop_id: call.loop_id,
    call_id: call.id,
    expected_call_revision,
    request_sha256,
    acknowledge_unresolved_debit: true,
    note: "Private sentinel. Provider debit remains unknown.",
  } satisfies ModelCallAbandonCommand;
}
async function post(client: CoreClient, command: ModelCallAbandonCommand) {
  return client.command(route, { ...command });
}
async function run(client: CoreClient, path: string) {
  const request_id = id();
  await client.command(path, { request_id });
  const { receipt } = await reconciled(client, request_id);
  assert(
    ["ACCEPTED", "COMPLETED"].includes(receipt.state),
    JSON.stringify(receipt),
  );
}

testPostgres(
  "F1 Main: owner-only abandonment survives restart, never replays a timer or loses the queued Input",
  async (dsn, t) => {
    let sends = 0;
    const first = await setup(
      t,
      (m, c, o) => {
        if (streamBudgets.get(c)?.role === "main") {
          if (++sends === 1)
            return replyStream(
              [
                {
                  type: "toolCall",
                  id: "timer",
                  name: "schedule_wakeup",
                  arguments: {
                    at: new Date(Date.now() + 600000).toISOString(),
                    note: "Fixture timer",
                  },
                },
              ],
              m,
            );
          if (sends === 2) throw Error("ECONNRESET");
        }
        return fixtureStream(m, c, o);
      },
      dsn,
    );
    await first.app.world!.migrate();
    first.app.host.accept("fixture reminder");
    await first.app.host.drain();
    const { app, client, reopen } = await first.reopen();
    assert.equal(app.host.session.state, "RECOVERY_BLOCKED");
    assert.equal(app.store.all("WakeTimer").length, 1);
    app.host.accept("next item");
    await run(client, "session/resume");
    assert.equal(sends, 2);
    assert.equal(app.host.session.state, "RECOVERY_BLOCKED");
    const command = await decision(client, "main");
    const { store } = app;
    const original = store.get<ModelCall>("ModelCall", command.call_id);
    const before = store.sequence;
    const untrusted = new CoreClient({
      ...client.endpoint,
      token: "0".repeat(64),
    });
    await assert.rejects(post(untrusted, command), /UNAUTHENTICATED/);
    const { request_id, ...args } = command;
    assert.throws(
      () =>
        maintenanceControl(
          store,
          model,
          app.host.sessionID,
          { kind: "main", loop_id: command.loop_id },
          request_id,
          args,
        ),
      /OWNER_REQUIRED/,
    );
    const saved = store.all<ModelCall>("ModelCall")[0];
    for (const change of [
      { session_id: id() },
      { data_domain_id: id() },
      { loop_id: id() },
      { call_id: id() },
      { expected_call_revision: original.revision + 1 },
      { request_sha256: hash("wrong") },
      { note: " " },
      { acknowledge_unresolved_debit: false },
      { unexpected: "arg" },
      {
        call_id: saved.id,
        request_sha256: saved.request.sha256,
        expected_call_revision: saved.revision,
      },
    ])
      await assert.rejects(
        client.command(route, { ...command, ...change }),
        /CONFLICT|REQUIRED|NOT_FOUND|INVALID/,
      );
    assert.equal(store.sequence, before);
    const accepted = await post(client, command);
    const [op] = accepted.resource_ids;
    assert.equal(op.type, "Operation");
    const operation = store.get<Operation>("Operation", op.id);
    assert.equal(operation.action.resource, original.id);
    assert.equal(
      operation.action.parameters_hash,
      operation.action.parameters_ref.sha256,
    );
    const events = store.events("model.call_abandoned");
    assert.equal(events.length, 1);
    assert.equal(events[0].actor, "MASTER_UI");
    assert.equal(
      store.read<{ decision_event_id: string }>(operation.receipt!)
        .decision_event_id,
      events[0].event_id,
    );
    assert.deepEqual(store.get("ModelCall", original.id), original);
    assert.equal(store.sequence, before + 1);
    assert.deepEqual(await post(client, command), accepted);
    await assert.rejects(
      post(client, { ...command, note: "changed" }),
      /REQUEST_CONFLICT/,
    );
    await assert.rejects(
      post(client, { ...command, request_id: id() }),
      /CONFLICT/,
    );
    assert.equal(store.sequence, before + 1);
    assert.equal(sends, 2);
    const next = await reopen();
    assert.deepEqual(await post(next.client, command), accepted);
    const detail = await next.client.query<DiagnosticsCall>(
      "diagnostics/calls/" + original.id,
    );
    assert.equal(detail.outcome_unknown?.abandonment_operation_id, op.id);
    assert.doesNotMatch(
      JSON.stringify([
        detail,
        await next.client.query("requests/" + request_id),
      ]),
      /Private sentinel|ECONNRESET/,
    );
    await next.app.host.drain();
    assert.equal(sends, 2);
    await assert.rejects(
      Promise.resolve(
        durableStream(
          next.app.store,
          fixtureStream,
          original.scope,
          command.loop_id,
          "MAIN",
        )(model, next.app.store.read(original.request)),
      ),
      /RECOVERY_ABANDONED/,
    );
    await run(next.client, "session/resume");
    assert.equal(
      next.app.host.session.state,
      "IDLE",
      next.app.host.session.recovery_error ?? "",
    );
    assert.equal(sends, 4);
    assert.deepEqual(
      next.app.store.all<Input>("Input").map((i) => i.state),
      ["HANDLED", "HANDLED"],
    );
    assert.equal(next.app.store.all("WakeTimer").length, 1);
    assert.equal(next.app.store.events("main.tool.result").length, 1);
    assert.deepEqual(next.app.store.modelCallsFor(original.logical_key!), [
      original,
    ]);
  },
);

test("F1 Main: active IN_FLIGHT refused, prior-epoch crash sealed before explicit resume", async (t) => {
  let sends = 0;
  const { app, client, reopen } = await setup(t, (m, c, o) => {
    if (!sends++) throw Error("ECONNRESET");
    return fixtureStream(m, c, o);
  });
  app.host.accept("first");
  await app.host.drain();
  const command = await decision(client, "main");
  const failed = app.store.get<ModelCall>("ModelCall", command.call_id);
  // Reconstruct the exact in-flight shape at a simulated process boundary.
  const { failure_kind, retry_at, ...rest } = failed;
  const lost = revise(rest, {
    state: "IN_FLIGHT",
    error: null,
    completed_at: null,
    response: null,
  });
  app.store.commit([lost]);
  await assert.rejects(
    post(client, { ...command, expected_call_revision: lost.revision }),
    /MODEL_CALL_CONFLICT/,
  );
  const next = await reopen();
  const owner = await decision(next.client, "main");
  const receipt = await post(next.client, owner);
  assert.deepEqual(
    receipt.resource_ids.map((r) => r.type),
    ["ModelCall", "Operation"],
  );
  const sealed = next.app.store.get<ModelCall>("ModelCall", owner.call_id);
  assert.equal(sealed.state, "INTERRUPTED");
  assert.match(sealed.error!, /OUTCOME_UNKNOWN.*PROCESS_INTERRUPTED/);
  assert.equal(sealed.retry_at, null);
  assert.equal(sends, 1);
  await run(next.client, "session/resume");
  assert.equal(next.app.host.session.state, "IDLE");
});

for (const role of ["task", "summary", "extraction"])
  test(
    "F1 " +
      role +
      ": decision alone never dispatches and normal business recovery stays reachable",
    async (t) => {
      let sends = 0;
      const { app, client } = await setup(t, (m, c, o) => {
        if (streamBudgets.get(c)?.role === role && !sends++)
          throw Error("ECONNRESET");
        return fixtureStream(m, c, o);
      });
      const task = async () => {
        app.scheduler.propose(
          "Record this observation",
          id(),
          app.host.sessionID,
          { acceptance: ["acknowledge"] },
        );
        app.scheduler.tick();
        await app.scheduler.idle();
      };
      if (role === "task") await task();
      else {
        app.host.accept("Keep this original");
        await app.host.drain();
        await app.host.compact();
        if (role === "summary") await run(client, "session/compact");
        else await run(client, "memory/extraction/retry");
      }
      assert.equal(sends, 1);
      const command = await decision(client, role);
      const { store } = app;
      const original = store.get<ModelCall>("ModelCall", command.call_id);
      const receipt = await post(client, command);
      assert.equal(receipt.acceptance, "ACCEPTED");
      assert.equal(sends, 1);
      if (role === "task") {
        assert.equal(
          store.get<Execution>("Execution", command.loop_id).state,
          "FAILED",
        );
        await task();
        assert.deepEqual(
          store.all<Execution>("Execution").map((e) => e.state),
          ["FAILED", "SUCCEEDED"],
        );
      } else if (role === "summary") {
        await run(client, "session/compact");
        assert.equal(
          store.get<CompactionJob>("CompactionJob", command.loop_id).state,
          "COMMITTED",
        );
      } else {
        await run(client, "memory/extraction/retry");
        await app.host.extractPending();
        assert.equal(
          store.all<MemoryExtractionJob>("MemoryExtractionJob")[0].state,
          "SUCCEEDED",
        );
      }
      assert.equal(sends, 2);
      assert.deepEqual(store.modelCallsFor(original.logical_key!), [original]);
    },
  );

test("F1 direct Pi fetch: loopback connect refusal spends three attempts in one slot", async (t) => {
  const server = http.createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  await new Promise<void>((resolve) => server.close(() => resolve()));
  const m = { ...model, baseUrl: "http://127.0.0.1:" + address.port + "/v1" };
  const { app } = await setup(t, fixtureStream);
  const waits: number[] = [];
  retryRuntime.set(app.store, {
    now: () => 0,
    wait: async (ms) => {
      waits.push(ms);
    },
  });
  const send = durableStream(
    app.store,
    roleModel(m, "synthetic").stream,
    { session_id: app.host.sessionID, task_id: null, execution_id: null },
    id(),
    "MAIN",
  );
  await assert.rejects(
    Promise.resolve(send(m, context)),
    /MODEL_TRANSPORT_TRANSIENT/,
  );
  assert.deepEqual(waits, [2000, 10000]);
  const calls = app.store.all<ModelCall>("ModelCall");
  assert.equal(calls.length, 3);
  assert.equal(new Set(calls.map((c) => c.logical_key)).size, 1);
  assert.equal(new Set(calls.map((c) => c.request_slot_id)).size, 1);
  assert(calls.every((c) => !c.error?.includes("OUTCOME_UNKNOWN")));
});

test("F1 Settings summary: a retry before the decision cannot bypass the original call", async (t) => {
  let summaries = 0;
  const { app, client } = await setup(t, (m, c, o) => {
    if (streamBudgets.get(c)?.role === "summary" && !summaries++)
      throw Error("ECONNRESET");
    return fixtureStream(m, c, o);
  });
  app.host.accept("Settings source");
  await app.host.drain();
  app.settings.save(
    {
      ...emptySettings(),
      instructions: {
        content: "Answer concisely.",
        expected_revision: getInstructions(app.store).revision,
      },
    },
    app.settings.draft().revision,
  );
  const job = app.settings.request(
    app.settings.draft().revision,
    id(),
  ) as SettingsApplication;
  await app.settings.tick();
  const retry = async () => {
    await run(client, "settings/applications/" + job.id + "/retry");
    await app.settings.tick();
    return app.store.get<SettingsApplication>("SettingsApplication", job.id);
  };
  const command = await decision(client, "summary");
  assert.equal(command.loop_id, job.id);
  assert.equal((await retry()).state, "FAILED");
  await post(client, command);
  assert.equal(summaries, 1);
  const applied = await retry();
  assert.equal(applied.state, "APPLIED", applied.error ?? "");
  assert.equal(summaries, 2);
});

test("F1 packed extraction keeps the blocked call across requeue even with a derived loop", async (t) => {
  let sends = 0;
  const { app, client } = await setup(t, (m, c, o) => {
    if (!sends++) throw Error("ECONNRESET");
    return fixtureStream(m, c, o);
  });
  const { store, host } = app;
  const text = "packed original";
  const original = store.event(
    "main.message",
    { role: "user", content: text, timestamp: 0 },
    {
      session_id: host.sessionID,
      task_id: null,
      execution_id: null,
    },
    "MAIN",
  );
  store.commit([], [original]);
  const [job] = enqueueExtractions({
    store,
    sessionID: host.sessionID,
    source: null,
    completeMessages: [{ id: original.event_id, role: "user", text }],
  });
  // Start from a synthetic packing failure and let production replan and dispatch it.
  const failed = revise(job, {
    state: "FAILED",
    error: "COMMITMENT_COMPLETE_SOURCE_CAPACITY_BLOCKED",
  });
  store.commit([failed]);
  const packed = replanExtraction(store, failed, model, EXTRACTION_SYSTEM, []);
  store.commit([packed]);
  await host.extractPending();
  const command = await decision(client, "extraction");
  assert.notEqual(command.loop_id, job.id);
  const current = () =>
    store.get<MemoryExtractionJob>("MemoryExtractionJob", job.id);
  await run(client, "memory/extraction/retry");
  await host.extractPending();
  assert.equal(current().generation, packed.generation);
  assert.equal(current().state, "FAILED");
  await post(client, command);
  assert.equal(sends, 1);
  await run(client, "memory/extraction/retry");
  await host.extractPending();
  assert.equal(current().state, "SUCCEEDED");
  assert.equal(sends, 2);
});

test("F1 deny generic abandonment for alignment; claimed pre-connect failure, broken 2xx or redirect cannot authorize retries", async (t) => {
  const { app, client } = await setup(t, fixtureStream);
  const { session_id, data_domain_id } = await client.core();
  const scope = { session_id, task_id: null, execution_id: null };
  let redirects = 0;
  const server = http.createServer((req, res) => {
    req.resume();
    redirects++;
    res.writeHead(307, { Location: "/follow" });
    res.end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const address = server.address();
  assert(address && typeof address === "object");
  const url = "http://127.0.0.1:" + address.port;
  for (const kind of ["alignment", "forged", "parse", "redirect"]) {
    let sends = 0;
    const loop_id = id();
    const issue = durableStream(
      app.store,
      async (m, c, o) => {
        sends++;
        await o!.fetch!(url);
        throw Error("JSON stream parse failed");
      },
      scope,
      loop_id,
      kind === "alignment" ? "ALIGNMENT" : "MAIN",
    );
    await assert.rejects(
      Promise.resolve(
        issue(model, context, {
          fetch:
            kind === "redirect"
              ? undefined
              : async () => {
                  if (kind === "parse") return new Response("partial");
                  throw new TypeError("fetch failed", {
                    cause: Object.assign(Error("connect"), {
                      code: "ECONNREFUSED",
                      syscall: "connect",
                    }),
                  });
                },
        }),
      ),
      kind === "alignment" ? /MODEL_TRANSPORT_/ : /OUTCOME_UNKNOWN/,
    );
    assert.equal(sends, 1);
    const call = app.store.all<ModelCall>("ModelCall").at(-1)!;
    assert.equal(call.retry_at, null);
    if (kind === "alignment") {
      const detail = await client.query<DiagnosticsCall>(
        "diagnostics/calls/" + call.id,
      );
      assert.equal(detail.outcome_unknown, undefined);
      await assert.rejects(
        post(client, {
          data_domain_id,
          session_id,
          loop_id,
          action: "abandon_model_call",
          request_id: id(),
          acknowledge_unresolved_debit: true,
          note: "denied",
          call_id: call.id,
          expected_call_revision: call.revision,
          request_sha256: call.request.sha256,
        }),
        /MODEL_CALL_CONFLICT/,
      );
    }
  }
  assert.equal(redirects, 1);
  assert.equal(app.store.events("model.call_abandoned").length, 0);
});

test("F1 direct fetch: only structured DNS evidence qualifies across all four non-alignment roles", async (t) => {
  const { app } = await setup(t, fixtureStream);
  const scope = {
    session_id: app.host.sessionID,
    task_id: null,
    execution_id: null,
  };
  retryRuntime.set(app.store, { now: () => 0, wait: async () => {} });
  let fetches = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: unknown, init: RequestInit) => {
      assert.equal(init.redirect, "error");
      fetches++;
      throw new TypeError("fetch failed", {
        cause: Object.assign(Error("offline"), {
          syscall: "getaddrinfo",
          code: "EAI_AGAIN",
        }),
      });
    },
  );
  for (const role of ["main", "task", "summary", "extraction"] as const) {
    const before = fetches;
    const issue = durableStream(
      app.store,
      async (m, c, o) => {
        await o!.fetch!(model.baseUrl);
        throw Error("unreachable");
      },
      scope,
      id(),
      role === "main" ? "MAIN" : role === "task" ? "TASK" : "COMPACTION",
      { role },
    );
    await assert.rejects(
      Promise.resolve(issue(model, context)),
      /MODEL_TRANSPORT_TRANSIENT/,
    );
    assert.equal(fetches - before, 3);
    const last = app.store.all<ModelCall>("ModelCall").at(-1)!;
    assert.deepEqual(
      app.store
        .modelCallsFor(last.logical_key!)
        .map((c) => c.transport_attempt),
      [1, 2, 3],
    );
    assert.equal(last.retry_at, null);
    assert.doesNotMatch(last.error!, /OUTCOME_UNKNOWN/);
  }
});
