import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { input } from "./helpers/wp4.ts";
import { streamBudgets } from "../../../src/pi_secretary/src/budget.ts";
import { maintenanceControl } from "../../../src/pi_secretary/src/maintenance-control.ts";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import { alignmentSchedule } from "../../../src/pi_secretary/src/memory-alignment-schedule.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import {
  fixtureModel,
  fixtureStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { id, hash, revise } from "../../../src/pi_secretary/src/store.ts";
import type {
  Operation,
  AlignmentJob,
  ModelCall,
  ObjectRef,
} from "../../../src/pi_secretary/src/contracts.ts";

const route = "memory/maintenance/control";
const period = "SECRETARY_ALIGNMENT_PERIOD_SECONDS";
const schedule = (app: App) => alignmentSchedule(app.store, app.host.sessionID);
const owner = (app: App) =>
  app.store.get<AlignmentJob>("AlignmentJob", schedule(app).owner_job_id!);
const tick = async (app: App) => {
  await app.pump();
  await app.host.settingsIdle();
};
async function fixture(
  t: TestContext,
  first: StreamFn,
  second: StreamFn = fixtureStream,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue145-interrupted-"));
  const previous = process.env[period];
  process.env[period] = "10";
  let server: Awaited<ReturnType<typeof serveCore>> | undefined;
  t.after(async () => {
    await server?.close();
    if (previous === undefined) delete process.env[period];
    else process.env[period] = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  let sent = 0,
    clock = 0;
  const stream: StreamFn = async (m, c, o) => {
    if (streamBudgets.get(c)?.role !== "alignment")
      return fixtureStream(m, c, o);
    await o?.onPayload?.(
      { model: m.id, max_tokens: o.maxTokens, messages: c.messages },
      m,
    );
    sent++;
    return (sent === 1 ? first : sent === 2 ? second : fixtureStream)(m, c, o);
  };
  const open = async () => {
    await server?.close();
    const app = await App.open(dir, { model: fixtureModel, stream });
    server = await serveCore(app, 0, undefined, { pump: false });
    if (!clock) {
      await input(app, "Keep the audit log for this case.");
      clock = Date.parse(schedule(app).next_due_at!);
    }
    retryRuntime.set(app.store, { now: () => clock });
    return { app, client: new CoreClient(server.endpoint) };
  };
  return {
    ...(await open()),
    open,
    sent: () => sent,
    advance: (ms: number) => (clock += ms),
  };
}

function interrupted(app: App) {
  const job = owner(app),
    call = app.store.get<ModelCall>("ModelCall", job.call_id!);
  const event = app.store.events("model.payload").at(-1)!;
  const payload = app.store.read<{ payload_ref: ObjectRef }>(event.payload);
  return {
    action: "retry_alignment",
    mode: "reconcile_interruption",
    request_id: id(),
    alignment_job_id: job.id,
    expected_job_revision: job.revision,
    call_id: call.id,
    expected_call_revision: call.revision,
    request_sha256: call.request.sha256,
    payload_event_id: event.event_id,
    payload_sha256: payload.payload_ref.sha256,
    acknowledge_unresolved_debit: true,
    note: "Private owner note after checking the request ledger.",
  } as const;
}

test("App.close during judgment blocks until owner reconciliation then resumes on a fresh slot", async (t) => {
  let entered!: () => void;
  const ready = new Promise<void>((resolve) => (entered = resolve));
  const first = await fixture(t, async () => {
    entered();
    return new Promise(() => {});
  });
  await first.app.pump();
  await ready;
  const live = interrupted(first.app);
  await assert.rejects(
    first.client.command(route, live),
    /ALIGNMENT_JOB_CONFLICT/,
  );
  const { app, client } = await first.open();
  const job = owner(app);
  assert.equal(job.state, "FAILED");
  assert.equal(job.next_attempt_at, null);
  const call = app.store.get<ModelCall>("ModelCall", job.call_id!);
  assert.equal(call.failure_kind, "CANCELLED");
  first.advance(60000);
  await tick(app);
  assert.deepEqual(owner(app), job);
  const pending = schedule(app).pending;
  assert(pending);
  assert.equal(first.sent(), 1);
  const command = interrupted(app);
  const accepted = await client.command(route, command);
  const event = app.store.events("memory.alignment.reconciled").at(-1)!;
  const receipt = app.store.read<{
    acknowledge_unresolved_debit: boolean;
    evidence: string;
    operation_id: string;
  }>(event.payload);
  assert.equal(receipt.acknowledge_unresolved_debit, true);
  assert.equal(receipt.evidence, "transport_interrupted");
  const operation = app.store.get<Operation>("Operation", receipt.operation_id);
  assert.equal(
    app.store.read<typeof receipt>(operation.receipt!)
      .acknowledge_unresolved_debit,
    true,
  );
  assert.doesNotMatch(
    JSON.stringify(await client.query("requests/" + command.request_id)),
    /Private owner/,
  );
  const next = owner(app);
  assert.equal(next.replaces_id, job.id);
  assert.deepEqual(next.due, job.due);
  assert.deepEqual(schedule(app).pending, pending);
  assert.deepEqual(app.store.get("ModelCall", call.id), call);
  assert.equal(first.sent(), 1);
  const resumed = await first.open();
  assert.deepEqual(await resumed.client.command(route, command), accepted);
  await tick(resumed.app);
  const result = resumed.app.store.get<AlignmentJob>("AlignmentJob", next.id);
  assert.equal(result.state, "NO_CHANGE", result.last_error ?? "");
  assert.notEqual(
    resumed.app.store.get<ModelCall>("ModelCall", result.call_id!).logical_key,
    call.logical_key,
  );
  assert.equal(first.sent(), 2);
});

test("a network failure requires explicit acknowledgement, matching evidence and the owner", async (t) => {
  const { app, client, sent } = await fixture(t, async () => {
    throw Error("ECONNRESET");
  });
  await tick(app);
  const command = interrupted(app);
  const { request_id, ...args } = command;
  const before = app.store.sequence;
  for (const principal of [
    { kind: "main", loop_id: id() },
    { kind: "local-owner", owner_id: id() },
  ] as const)
    assert.throws(
      () =>
        maintenanceControl(
          app.store,
          fixtureModel,
          app.host.sessionID,
          principal,
          request_id,
          args,
        ),
      /OWNER_REQUIRED/,
    );
  for (const patch of [
    { acknowledge_unresolved_debit: false },
    { acknowledge_unresolved_debit: undefined },
    { call_id: id() },
    { expected_call_revision: 1 },
    { expected_job_revision: 1 },
    { request_sha256: hash("other") },
    { payload_event_id: id() },
    { payload_sha256: hash("other") },
    { payload_event_id: null, payload_sha256: null },
    { http_status: 402 },
    { note: " " },
  ])
    await assert.rejects(
      client.command(route, { ...command, ...patch }),
      /CONFLICT|INVALID_REQUEST/,
    );
  await assert.rejects(
    client.command(route, {
      action: command.action,
      mode: "retry_local",
      request_id: id(),
      alignment_job_id: command.alignment_job_id,
      expected_job_revision: command.expected_job_revision,
      note: command.note,
    }),
    /ALIGNMENT_CALL_CONFLICT/,
  );
  assert.equal(app.store.sequence, before);
  await client.command(route, command);
  await assert.rejects(
    client.command(route, { ...command, note: "changed" }),
    /REQUEST_CONFLICT/,
  );
  await assert.rejects(
    client.command(route, { ...command, request_id: id() }),
    /ALIGNMENT_OWNER_CONFLICT/,
  );
  assert.equal(app.store.sequence, before + 1);
  assert.equal(sent(), 1);
  await tick(app);
  assert.equal(schedule(app).owner_job_id, null);
  assert.equal(sent(), 2);
});

test("same-epoch in-flight, rejection, successful response and scheduled retry cannot use interruption recovery", async (t) => {
  const { app, client } = await fixture(t, async () => {
    throw Error("network error");
  });
  await tick(app);
  const { store } = app;
  const original = store.get<ModelCall>("ModelCall", owner(app).call_id!);
  const response = store.put({
    stopReason: "stop",
    content: [{ type: "text", text: "ok" }],
  });
  for (const patch of [
    {
      state: "IN_FLIGHT",
      completed_at: null,
      error: null,
      failure_kind: undefined,
      retry_at: undefined,
    },
    { alignment_http_402_ref: store.put("refusal") },
    { alignment_rejection_status: 402 },
    { alignment_rejection_status: 503 },
    { failure_kind: "PERMANENT" },
    { error: "Error: HTTP 403" },
    { retry_at: new Date().toISOString() },
    { state: "RESPONSE_SAVED", response },
    { state: "FAILED", response },
  ] as const) {
    const call = revise(store.get<ModelCall>("ModelCall", original.id), {
      ...original,
      ...patch,
    });
    store.commit([call]);
    if (call.state === "IN_FLIGHT")
      assert.equal(store.inFlightEpoch(call.id), store.epoch);
    const before = store.sequence;
    await assert.rejects(
      client.command(route, interrupted(app)),
      /ALIGNMENT_CALL_CONFLICT/,
    );
    assert.equal(store.sequence, before);
  }
});

test("after local validation stalls, only the original saved response can resume, without a new request", async (t) => {
  const { app, client, sent } = await fixture(t, fixtureStream);
  const runner = app.host.alignmentRunner!;
  app.host.alignmentRunner = async (ctx) => {
    await runner(ctx);
    throw Error("CAPACITY_FIXTURE");
  };
  await tick(app);
  const job = owner(app);
  assert(job.result_ref && job.candidate_ref);
  const cmd = interrupted(app);
  await assert.rejects(client.command(route, cmd), /ALIGNMENT_JOB_CONFLICT/);
  const {
    acknowledge_unresolved_debit,
    payload_event_id,
    payload_sha256,
    ...common
  } = cmd;
  const resume = {
    ...common,
    mode: "resume_saved",
    response_sha256: job.result_ref.sha256,
  };
  await assert.rejects(
    client.command(route, { ...resume, response_sha256: hash("foreign") }),
    /ALIGNMENT_CALL_CONFLICT/,
  );
  await client.command(route, resume);
  assert.equal(owner(app).id, job.id);
  app.host.alignmentRunner = runner;
  await tick(app);
  const result = app.store.get<AlignmentJob>("AlignmentJob", job.id);
  assert.equal(result.state, "NO_CHANGE", result.last_error ?? "");
  assert.equal(result.replaced_by, null);
  assert.deepEqual(result.result_ref, job.result_ref);
  assert.equal(sent(), 1);
});

test("a cut stream after a confirmed transient refusal seals the final attempt and preserves partial output", async (t) => {
  const { app, client, sent, advance } = await fixture(
    t,
    async () => {
      throw Error("HTTP 429");
    },
    async (...args) => {
      const stream = await fixtureStream(...args);
      const partial = await stream.result();
      partial.stopReason = "error";
      partial.errorMessage = "stream interrupted";
      return stream;
    },
  );
  await tick(app);
  const { store } = app;
  const first = store.get<ModelCall>("ModelCall", owner(app).call_id!);
  assert.equal(first.alignment_rejection_status, 429);
  assert(first.retry_at);
  await assert.rejects(
    client.command(route, interrupted(app)),
    /ALIGNMENT_JOB_CONFLICT/,
  );
  advance(2500);
  await tick(app);
  const last = store.get<ModelCall>("ModelCall", owner(app).call_id!);
  assert.equal(last.state, "FAILED");
  assert.equal(last.transport_attempt, 2);
  assert(last.response);
  assert.equal(last.logical_key, first.logical_key);
  await client.command(route, interrupted(app));
  assert.equal(sent(), 2);
  await tick(app);
  assert.deepEqual(store.modelCallsFor(first.logical_key!), [first, last]);
  assert.equal(schedule(app).owner_job_id, null);
  assert.equal(sent(), 3);
});

test("timeout while reading an HTTP 402 body preserves refusal status and cannot become a generic interruption", async (t) => {
  const { app, client } = await fixture(t, async (_m, _c, o) => {
    await o!.fetch!("https://fixture.invalid");
    throw Error("refused");
  });
  const original = globalThis.fetch;
  const body = new ReadableStream({
    start(c) {
      setTimeout(() => c.close(), 400);
    },
  });
  const runtime = retryRuntime.get(app.store)!;
  runtime.timeoutMs = 100;
  try {
    globalThis.fetch = async () => new Response(body, { status: 402 });
    await tick(app);
  } finally {
    globalThis.fetch = original;
  }
  const call = app.store.get<ModelCall>("ModelCall", owner(app).call_id!);
  assert.equal(call.alignment_rejection_status, 402);
  assert.equal(call.alignment_http_402_ref, null);
  assert.equal(call.retry_at, null);
  await assert.rejects(
    client.command(route, interrupted(app)),
    /ALIGNMENT_CALL_CONFLICT/,
  );
});
