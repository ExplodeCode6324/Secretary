import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import { maintenanceControl } from "../../../src/pi_secretary/src/maintenance-control.ts";
import { alignmentSchedule } from "../../../src/pi_secretary/src/memory-alignment-schedule.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import {
  fixtureModel,
  roleModel,
  fixtureStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { base, hash, id, revise } from "../../../src/pi_secretary/src/store.ts";
import type {
  AlignmentJob,
  ModelCall,
  ObjectRef,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { AlignmentRetryCommand } from "../../../src/pi_secretary/src/api/contracts.ts";

const route = "memory/maintenance/control";
const period = "SECRETARY_ALIGNMENT_PERIOD_SECONDS";
const schedule = (app: App) => alignmentSchedule(app.store, app.host.sessionID);
const body = JSON.stringify({
  error: {
    message: "Private sentinel (request_id: " + id() + ")",
    type: "insufficient_balance_error",
    code: "insufficient_balance_error",
    param: null,
  },
});
const tick = async (app: App) => {
  await app.pump();
  await app.host.settingsIdle();
};
async function fixture(
  t: import("node:test").TestContext,
  mode: "legacy" | "current" | "sdk" | "timeout" | "unwitnessed" = "current",
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue145-owner-"));
  const previous = process.env[period];
  process.env[period] = "10";
  let server: Awaited<ReturnType<typeof serveCore>> | undefined;
  t.after(async () => {
    await server?.close();
    if (previous === undefined) delete process.env[period];
    else process.env[period] = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  let sent = 0;
  const stream: StreamFn = async (m, c, o) => {
    if (mode === "sdk" && !sent) {
      sent++;
      return roleModel(m, "offline-fixture").stream(m, c, o);
    }
    await o?.onPayload?.(
      { model: m.id, max_tokens: o.maxTokens, messages: c.messages },
      m,
    );
    if (++sent > 1) return fixtureStream(m, c, o);
    if (mode === "timeout") return new Promise(() => {});
    if (mode === "unwitnessed") throw Error("HTTP 402");
    await o!.fetch!("https://fixture.invalid");
    throw Error("DEBIT_REQUIRES_RECONCILIATION");
  };
  let clock = 0;
  const reopen = async () => {
    await server?.close();
    const app = await App.open(dir, { model: fixtureModel, stream });
    server = await serveCore(app, 0, undefined, { pump: false });
    clock ||= Date.parse(schedule(app).next_due_at!);
    retryRuntime.set(app.store, {
      now: () => clock,
      timeoutMs: mode === "timeout" ? 75 : 5000,
    });
    app.host.alignmentRunner = async (ctx) => {
      await ctx.judge([{ role: "user", content: "offline", timestamp: 0 }]);
      return { publish: () => ({ state: "NO_CHANGE" }) };
    };
    return {
      app,
      client: new CoreClient(server.endpoint),
      service: server.service,
    };
  };
  const first = await reopen();
  const { app } = first,
    { store } = app;
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(body, { status: 402 });
    await tick(app);
  } finally {
    globalThis.fetch = original;
  }
  const job = store.get<AlignmentJob>(
    "AlignmentJob",
    schedule(app).owner_job_id!,
  );
  assert.equal(job.state, "FAILED", job.first_error ?? "");
  assert.equal(job.next_attempt_at, null);
  let call = store.get<ModelCall>("ModelCall", job.call_id!);
  if (mode === "legacy") {
    // Only the fixture omits the new witness, like a historical journal.
    call = revise(call, {});
    delete call.alignment_http_402_ref;
    delete call.alignment_rejection_status;
    delete call.alignment_rejection_source;
    store.commit([call]);
  }
  if (mode === "sdk") assert.equal(call.state, "FAILED", call.error ?? "");
  const event = store.events("model.payload").at(-1)!;
  const payload = store.read<{ payload_ref: ObjectRef }>(event.payload);
  const command: AlignmentRetryCommand = {
    action: "retry_alignment",
    request_id: id(),
    alignment_job_id: job.id,
    expected_job_revision: job.revision,
    call_id: call.id,
    expected_call_revision: call.revision,
    request_sha256: call.request.sha256,
    payload_event_id: event.event_id,
    payload_sha256: payload.payload_ref.sha256,
    http_status: 402,
    rejection_body: body,
    rejection_sha256: hash(body),
    note: "Owner verified the refusal and restored funds.",
  };
  clock += 60000;
  await tick(app);
  assert.equal(sent, 1);
  assert(schedule(app).pending);
  return { ...first, job, call, command, reopen, sent: () => sent };
}

for (const mode of ["legacy", "current", "sdk"] as const)
  test(
    mode +
      " 402 owner command seals the first refusal and admits exactly one replacement across restarts",
    async (t) => {
      const { job, call, command, reopen, sent } = await fixture(t, mode);
      const { app, client } = await reopen();
      const { store } = app;
      const before = schedule(app),
        sequence = store.sequence;
      await client.query("diagnostics/alignment");
      assert.equal(store.sequence, sequence);
      assert.equal(before.owner_job_id, job.id);
      const { http_status, rejection_body, rejection_sha256, ...identity } =
        command;
      if (mode !== "legacy")
        await assert.rejects(
          client.command(route, {
            ...identity,
            mode: "reconcile_interruption",
            acknowledge_unresolved_debit: true,
          }),
          /ALIGNMENT_CALL_CONFLICT/,
        );
      assert.equal(store.sequence, sequence);
      const accepted = await client.command(route, { ...command });
      assert.equal(accepted.acceptance, "ACCEPTED");
      const after = schedule(app);
      const next = store.get<AlignmentJob>("AlignmentJob", after.owner_job_id!);
      assert.equal(next.state, "PENDING");
      assert.equal(next.replaces_id, job.id);
      assert.deepEqual(after.pending, before.pending);
      assert.deepEqual(next.due, job.due);
      assert.notEqual(next.id, job.id);
      assert.equal(next.call_id, null);
      assert.equal(sent(), 1);
      assert.equal(store.sequence, sequence + 1);
      const sealed = store.get<AlignmentJob>("AlignmentJob", job.id);
      assert.deepEqual(sealed, {
        ...job,
        revision: job.revision + 1,
        owner_epoch: store.epoch,
        replaced_by: next.id,
        updated_at: sealed.updated_at,
      });
      assert.deepEqual(store.get("ModelCall", call.id), call);
      assert.equal(store.all("MaintenanceCycle").length, 0);
      assert.equal(store.all("MemoryDeltaReceipt").length, 0);
      assert.deepEqual(
        accepted.resource_ids.map((r) => r.type),
        ["AlignmentJob", "AlignmentJob", "AlignmentSchedule", "Operation"],
      );
      const events = store.events("memory.alignment.reconciled");
      assert.equal(events.length, 1);
      assert.equal(
        store.read<{ evidence: string }>(events[0].payload).evidence,
        mode === "legacy" ? "owner" : "transport",
      );
      assert.deepEqual(await client.command(route, { ...command }), accepted);
      await assert.rejects(
        client.command(route, { ...command, note: "other" }),
        /REQUEST_CONFLICT/,
      );
      await assert.rejects(
        client.command(route, { ...command, request_id: id() }),
        /ALIGNMENT_OWNER_CONFLICT/,
      );
      assert.equal(store.sequence, sequence + 1);
      for (const path of [
        "requests/" + command.request_id,
        "diagnostics/alignment",
        "diagnostics/calls",
      ]) {
        assert.doesNotMatch(
          JSON.stringify(await client.query(path)),
          /Private sentinel|insufficient_balance_error|DEBIT_REQUIRES/,
        );
      }
      const resumed = await reopen();
      assert.deepEqual(
        await resumed.client.command(route, { ...command }),
        accepted,
      );
      await tick(resumed.app);
      const s = resumed.app.store;
      const published = s.get<AlignmentJob>("AlignmentJob", next.id);
      assert.equal(published.state, "NO_CHANGE", published.first_error ?? "");
      assert.notEqual(
        s.get<ModelCall>("ModelCall", published.call_id!).logical_key,
        call.logical_key,
      );
      assert.deepEqual(s.get("ModelCall", call.id), call);
      assert.deepEqual(s.get("AlignmentJob", job.id), sealed);
      assert.equal(sent(), 2);
    },
  );

test("owner, CAS, revisions, scoped request and external proof must all match", async (t) => {
  const { app, client, command, service, sent } = await fixture(t);
  const { request_id, ...args } = command;
  const before = app.store.sequence;
  assert.throws(
    () =>
      service.command({ kind: "local-owner", owner_id: id() }, route, command),
    /FORBIDDEN/,
  );
  for (const principal of [
    { kind: "local-owner", owner_id: id() },
    { kind: "main", loop_id: id() },
    { kind: "task", loop_id: id() },
  ] as const)
    assert.throws(
      () =>
        maintenanceControl(
          app.store,
          fixtureModel,
          app.host.sessionID,
          principal as any,
          request_id,
          args,
        ),
      /OWNER_REQUIRED/,
    );
  const other = body.replace("Private", "Foreign");
  for (const patch of [
    { expected_job_revision: 1 },
    { expected_call_revision: 1 },
    { alignment_job_id: id() },
    { call_id: id() },
    { payload_event_id: id() },
    { payload_sha256: hash("foreign") },
    { request_sha256: hash("foreign") },
    { rejection_sha256: hash("foreign") },
    { rejection_body: other, rejection_sha256: hash(other) },
    { rejection_body: "{}", rejection_sha256: hash("{}") },
    { http_status: 500 },
    { note: "   " },
    { cycle_id: id() },
    { rejection_body: undefined },
  ])
    await assert.rejects(
      client.command(route, { ...command, ...patch }),
      /CONFLICT|INVALID_REQUEST/,
    );
  assert.equal(app.store.sequence, before);
  assert.equal(sent(), 1);
});
for (const mode of ["timeout", "unwitnessed"] as const)
  test(mode + " cannot be unlocked with a self-reported 402", async (t) => {
    const { app, call, client, command } = await fixture(t, mode);
    assert.equal(call.alignment_http_402_ref, null);
    const before = app.store.sequence;
    await assert.rejects(
      client.command(route, { ...command }),
      /ALIGNMENT_(CALL|REJECTION)_CONFLICT/,
    );
    assert.equal(app.store.sequence, before);
  });
test("in-flight, saved, partial and scheduled transports cannot be replaced", async (t) => {
  const { app, call, client, command } = await fixture(t);
  const { store } = app;
  const response = store.put({
    stopReason: "stop",
    content: [{ type: "text", text: "ok" }],
  });
  for (const patch of [
    {
      state: "INTERRUPTED",
      error: "Error: HTTP 403",
      alignment_http_402_ref: undefined,
    },
    { state: "INTERRUPTED", alignment_http_402_ref: null },
    { state: "IN_FLIGHT" },
    { state: "RESPONSE_SAVED", response },
    { state: "FAILED", response },
    { state: "INTERRUPTED", response },
    { retry_at: new Date().toISOString() },
  ] as const) {
    const bad = revise(store.get<ModelCall>("ModelCall", call.id), {
      ...call,
      ...patch,
    });
    store.commit([bad]);
    const before = store.sequence;
    await assert.rejects(
      client.command(route, {
        ...command,
        expected_call_revision: bad.revision,
      }),
      /ALIGNMENT_(CALL|REJECTION)_CONFLICT/,
    );
    assert.equal(store.sequence, before);
  }
});

test("another attempt on the same logical key prevents owner replacement", async (t) => {
  const { app, call, client, command } = await fixture(t);
  const { store } = app;
  store.commit([{ ...call, ...base(), state: "IN_FLIGHT" }]);
  const before = store.sequence;
  await assert.rejects(
    client.command(route, { ...command }),
    /ALIGNMENT_CALL_CONFLICT/,
  );
  assert.equal(store.sequence, before);
});

test("a reconciled job is ineligible while the schedule is disabled", async (t) => {
  const { command, reopen } = await fixture(t);
  delete process.env[period];
  const { app, client } = await reopen();
  assert.equal(schedule(app).state, "not_configured");
  const before = app.store.sequence;
  await assert.rejects(
    client.command(route, { ...command }),
    /ALIGNMENT_OWNER_CONFLICT/,
  );
  assert.equal(app.store.sequence, before);
});
