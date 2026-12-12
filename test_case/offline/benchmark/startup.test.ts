import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import type { ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { startupPhases, watchStartup } from "../../online/benchmark/startup.ts";
import { Domains } from "../../online/benchmark/domain.ts";
import { pgRunning, stopDatabase } from "../../online/benchmark/postgres.ts";
import {
  processStatus,
  readJSON,
  repository,
  writeJSON,
} from "../../online/benchmark/io.ts";

const identity = { id: "owned-run", nonce: "owned-incarnation" };
function worker() {
  return Object.assign(new EventEmitter(), {
    exitCode: null,
    signalCode: null,
  }) as unknown as ChildProcess;
}
function advance(child: ChildProcess, phase: string, owner = identity) {
  child.emit("message", { startup: { ...owner, phase } });
}

test("startup permits finite completed progress beyond a single no-progress interval", async () => {
  const child = worker(),
    watch = watchStartup(child, identity, 120);
  let ready = false,
    index = 0;
  const timer = setInterval(() => {
    if (index < startupPhases.length) advance(child, startupPhases[index++]);
    else ready = true;
  }, 45);
  try {
    await watch.wait(() => ready);
    assert(watch.receipt().elapsed_ms > 120);
    assert.deepEqual(
      watch.receipt().progress.map((p) => p.phase),
      startupPhases,
    );
  } finally {
    clearInterval(timer);
    watch.close();
  }
  assert.equal(child.listenerCount("message"), 0);
});

test("stalled startup cannot renew its deadline with replay, wrong identity or out-of-order phases", async () => {
  const child = worker(),
    watch = watchStartup(child, identity, 120);
  advance(child, startupPhases[0]);
  const timer = setInterval(() => {
    advance(child, startupPhases[0]);
    advance(child, startupPhases[1], { ...identity, nonce: "foreign" });
    advance(child, startupPhases[2]);
    advance(child, "heartbeat");
  }, 15);
  try {
    await assert.rejects(
      watch.wait(() => false),
      /WORKER_START_NO_PROGRESS: permit-validated/,
    );
    assert.deepEqual(
      watch.receipt().progress.map((p) => p.phase),
      [startupPhases[0]],
    );
    assert(watch.receipt().elapsed_ms < 1000);
  } finally {
    clearInterval(timer);
    watch.close();
  }
});

test("worker exit fails readiness immediately and never waits for the progress deadline", async () => {
  const child = worker(),
    watch = watchStartup(child, identity, 30000);
  Object.assign(child, { exitCode: 1 });
  try {
    await assert.rejects(
      watch.wait(() => false),
      /WORKER_START_FAILED/,
    );
    assert(watch.receipt().elapsed_ms < 1000);
  } finally {
    watch.close();
  }
});

test("exhausting the finite startup sequence cannot extend a missing ready state", async () => {
  const child = worker(),
    watch = watchStartup(child, identity, 120);
  for (const phase of startupPhases) advance(child, phase);
  const timer = setInterval(() => {
    child.emit("message", { startup: identity });
    advance(child, "future-step");
    advance(child, startupPhases.at(-1)!);
  }, 15);
  try {
    await assert.rejects(
      watch.wait(() => false),
      /WORKER_START_NO_PROGRESS: forecast-written/,
    );
    assert.equal(watch.receipt().progress.length, startupPhases.length);
    assert(watch.receipt().elapsed_ms < 1000);
  } finally {
    clearInterval(timer);
    watch.close();
  }
});

test(
  "actual failed ready identity retains first failure and stops owned worker and PG",
  { timeout: 90000 },
  async (t) => {
    const root = path.join(repository, ".local/benchmark/tests", randomUUID());
    await Domains.use(root, async (d) => {
      const run = await d.create();
      const ready = path.join(run.evidence, "ready.json"),
        exists = fs.existsSync.bind(fs);
      let injected = false;
      t.mock.method(fs, "existsSync", (file: fs.PathLike) => {
        const present = exists(file);
        if (file === ready && present && !injected) {
          injected = true;
          writeJSON(ready, {
            ...readJSON<any>(ready),
            nonce: "wrong-incarnation",
          });
        }
        return present;
      });
      try {
        await assert.rejects(d.start(run.id), /READY_IDENTITY_MISMATCH/);
        const failed = d.load(run.id);
        assert(injected);
        assert.equal(failed.state, "INCOMPLETE");
        assert.equal(failed.failure, "Error: READY_IDENTITY_MISMATCH");
        assert.equal(processStatus(failed.process), "STOPPED");
        assert.equal(pgRunning(failed.database), false);
        assert(fs.existsSync(path.join(run.active, "core/journal.jsonl")));
        const evidence = fs.readdirSync(run.evidence);
        const failure = evidence.filter((name) =>
          name.startsWith("startup-failure-"),
        );
        assert.equal(failure.length, 1);
        assert.equal(
          readJSON(path.join(run.evidence, failure[0])).last_completed,
          "forecast-written",
        );
        assert(evidence.includes("worker.log"));
        assert.equal(
          readJSON(path.join(run.evidence, "capacity-forecast.json")).length,
          6,
        );
      } finally {
        t.mock.restoreAll();
        await d.stop(run.id);
        await stopDatabase(run.database);
      }
    });
  },
);
