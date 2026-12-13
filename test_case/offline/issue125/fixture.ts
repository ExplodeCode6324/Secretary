import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import { validate } from "../../../src/pi_secretary/src/api/protocol.ts";
import { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import {
  fixtureModel,
  fixtureStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import type {
  Receipt,
  DiagnosticsCalls,
  DiagnosticsOverview,
  TaskCommand,
} from "../../../src/pi_secretary/src/api/contracts.ts";
import type {
  Execution,
  Input,
  TaskPlan,
} from "../../../src/pi_secretary/src/contracts.ts";

export async function open(
  root: string,
  dsn: string,
  stream: StreamFn = fixtureStream,
) {
  const clock = { time: Date.now() };
  const app = await App.open(
    path.join(root, "core"),
    { model: { ...fixtureModel, contextWindow: 100000 }, stream },
    dsn,
    { clock: () => clock.time },
  );
  const { store } = app;
  const server = await serveCore(app, 0, undefined, { pump: false });
  const resets: string[] = [];
  const reset = (error: unknown) => {
    const cause = error instanceof TypeError ? error.cause : undefined;
    return (
      cause instanceof Error &&
      "code" in cause &&
      (cause.code === "ECONNRESET" || cause.code === "UND_ERR_SOCKET")
    );
  };
  class FixtureClient extends CoreClient {
    override async query<T = unknown>(
      route: string,
      options?: { timeoutMs?: number },
    ): Promise<T> {
      try {
        return await super.query<T>(route, options);
      } catch (error) {
        if (!reset(error)) throw error;
        resets.push(route.split("/")[0] + ":read");
        return super.query<T>(route, options);
      }
    }
  }
  const client = new FixtureClient(server.endpoint);
  const core = await client.core();
  // A local keep-alive socket can reset while the same process is busy with
  // fixture model work. Reconcile admissions only, never replay a Task effect.
  async function admit(
    route: string,
    body: Parameters<CoreClient["command"]>[1],
  ) {
    try {
      return await client.command(route, body);
    } catch (error) {
      if (!reset(error)) throw error;
      const request = body.request_id;
      if (store.find("ApiCommand", request)) {
        resets.push(route + ":receipt");
        const { receipt } = await client.query<{ receipt: Receipt }>(
          "requests/" + request,
        );
        assert.equal(receipt.request_id, request);
        return receipt;
      }
      if (store.hasRequestIdentity(request)) throw error;
      resets.push(route + ":same-id");
      return client.command(route, body);
    }
  }
  async function message(text: string) {
    const receipt = await admit("messages", {
      request_id: id(),
      text,
    });
    const input = receipt.resource_ids.find((r) => r.type === "Input")!.id;
    await app.host.drain();
    assert.equal(store.get<Input>("Input", input).state, "HANDLED");
    return store.inputAcceptedEventIDs(input)[0];
  }
  async function task(command: TaskCommand) {
    const receipt = await admit("task-requests", { ...command });
    return receipt.resource_ids.find((r) => r.type === "TaskPlan")!.id;
  }
  const plan = (key: string) => store.get<TaskPlan>("TaskPlan", key);
  const executions = (key: string) =>
    store.all<Execution>("Execution").filter((e) => e.task_id === key);
  const work = (key: string, file: string) =>
    path.join(app.scheduler.workspace, key, "work", file);
  async function pump() {
    await app.pump();
    await app.scheduler.idle();
    await app.host.drain();
    await app.host.settingsIdle();
  }
  const identity = {
    pid: process.pid,
    epoch: store.epoch,
    domain: core.data_domain_id,
    instance: core.instance_id,
    session: app.host.sessionID,
  };
  return {
    app,
    store,
    server,
    client,
    clock,
    identity,
    resets,
    admit,
    message,
    task,
    plan,
    executions,
    work,
    pump,
    root,
  };
}
export type Fixture = Awaited<ReturnType<typeof open>>;

export async function quiesceIndex(app: App) {
  const index = app.world!.memorySearch;
  // Let the asynchronous advance from the pump finish before taking a new
  // finite snapshot. In particular, a failed in-flight advance can resolve
  // without reaching a target captured by a concurrent catchUp().
  await index.idle();
  await index.catchUp();
  assert.equal(index.state, "ready", JSON.stringify(index.status()));
  assert.equal(index.indexedSequence, app.store.sequence);
  return index;
}

export async function snapshot({ app, client, store }: Fixture) {
  const index = await quiesceIndex(app);
  const witness = () => ({
    journal_sequence: String(store.sequence),
    event_sequence: String(store.eventSequence),
    journal_digest: store.digest,
    owner_epoch: String(store.epoch),
  });
  const before = witness(),
    indexed = index.indexedSequence;
  async function read() {
    const routes = {
      overview: "DiagnosticsOverview",
      "calls?limit=1": "DiagnosticsCalls",
      memory: "DiagnosticsMemory",
      "memory-receipts": "DiagnosticsMemoryReceipts",
      maintenance: "DiagnosticsMaintenance",
      alignment: "DiagnosticsAlignment",
      recall: "DiagnosticsRecall",
    };
    const pages = [];
    for (const [route, schema] of Object.entries(routes)) {
      const page = await client.query<
        Pick<
          DiagnosticsOverview,
          "watermark" | "capability_version" | "diagnostics_schema_version"
        >
      >("diagnostics/" + route);
      validate(schema, page);
      if (route === "overview")
        assert("session_id" in page && page.session_id === app.host.sessionID);
      assert.equal(page.diagnostics_schema_version, "4");
      assert.equal(page.capability_version, 4);
      assert.deepEqual(page.watermark, before);
      pages.push(page);
    }

    return pages;
  }
  const pages = await read();
  assert.deepEqual(await read(), pages);
  const ids: string[] = [];
  let cursor: string | null = null,
    first: string | null = null;
  do {
    const calls: DiagnosticsCalls = await client.query(
      "diagnostics/calls?limit=1" +
        (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
    );
    assert.deepEqual(calls.watermark, before);
    for (const item of calls.items) {
      assert.deepEqual(item.watermark, before);
      assert(!ids.includes(item.id));
      ids.push(item.id);
    }
    cursor = calls.next_cursor;
    first ??= cursor;
  } while (cursor);
  const second = ids[1];
  assert.deepEqual(
    ids.sort(),
    store
      .all("ModelCall")
      .map((r) => r.id)
      .sort(),
  );
  assert.deepEqual(witness(), before);
  assert.equal(index.indexedSequence, indexed);
  assert(first);
  return { first, second, before };
}

export async function resume(
  f: Fixture,
  previous: Awaited<ReturnType<typeof snapshot>>,
) {
  const cursor = previous.first;
  const next = await f.client.query<DiagnosticsCalls>(
    "diagnostics/calls?limit=1&cursor=" + encodeURIComponent(cursor),
  );
  assert.equal(next.items[0].id, previous.second);
  assert.notEqual(next.watermark.owner_epoch, previous.before.owner_epoch);
  assert.equal(next.watermark.journal_digest, f.store.digest);
  await assert.rejects(
    f.client.query(
      "diagnostics/calls?role=task&limit=1&cursor=" +
        encodeURIComponent(cursor),
    ),
    /STALE_OR_INVALID_CURSOR/,
  );
}

export const iso = (time: number) => new Date(time).toISOString();
export async function save(f: Fixture, data: object) {
  await quiesceIndex(f.app);
  const checkpoint = {
    journal_sequence: String(f.store.sequence),
    journal_digest: f.store.digest,
    source_id: f.store.projectionFrames[0].digest,
  };
  fs.writeFileSync(
    path.join(f.root, "witness.json"),
    JSON.stringify({
      identity: f.identity,
      data,
      checkpoint,
      resets: f.resets,
    }),
    { flag: "wx" },
  );
}
