import assert from "node:assert/strict";
import fs from "node:fs";
import { id } from "../../../src/pi_secretary/src/store.ts";
import type {
  Input,
  WakeTimer,
} from "../../../src/pi_secretary/src/contracts.ts";
import { iso, type Fixture } from "./fixture.ts";

const gate = (file: string) => ({
  condition_id: id(),
  kind: "RESOURCE_PRESENT" as const,
  target: file,
  required_revision: null,
});
const period = 3600_000;
export async function beforeTime(f: Fixture) {
  const { app, clock, client, store, task, work, executions, pump } = f;
  const due = clock.time + 86400_000;
  const source = await f.message("Remind me to check the three milestones.");
  const w = app.host.wakeups;
  const timers = ["cancel", "exact", "late"].map(
    (note, i) =>
      w.schedule(id(), { note, at: iso(due + (i === 2 ? 1 : 0)) }, [source])
        .timer_id,
  );
  const cancel = id();
  await client.command("wakeups/" + timers[0] + "/cancel", {
    request_id: cancel,
  });
  clock.time = due - 1;
  await pump();
  assert.equal(store.events("wakeup.fired").length, 0);
  clock.time = due;
  await pump();
  assert.deepEqual(
    timers.map((t) => w.get(t).state),
    ["CANCELLED", "FIRED", "PENDING"],
  );
  const blocked = await task({
    request_id: id(),
    goal: "check milestones",
    at: iso(due),
    preconditions: [gate("ready"), gate("proof")],
  });
  const deadline = await task({
    request_id: id(),
    goal: "do not run after deadline",
    at: iso(due),
    deadline: iso(due + 20),
    preconditions: [gate("missing")],
  });
  fs.symlinkSync("ready", work(blocked, "proof"));
  app.scheduler.tick(due - 1);
  assert.equal(store.all("Execution").length, 0);
  app.scheduler.tick(due);
  const [waiting] = executions(blocked);
  assert.deepEqual(
    waiting.condition_results.slice(0, 2).map((c) => c.status),
    ["NOT_MET", "UNKNOWN"],
  );
  assert.equal(waiting.occurrence_key, iso(due));
  app.scheduler.tick(due + 19);
  assert.deepEqual(executions(blocked), [waiting]);
  assert.equal(executions(deadline)[0].state, "WAIT_PRECONDITION");
  app.scheduler.tick(due + 20);
  assert.equal(executions(deadline)[0].state, "EXPIRED");
  assert.equal(store.all("Dispatch").length, 0);
  const interval = await task({
    request_id: id(),
    goal: "hourly review",
    interval_seconds: period / 1000,
  });
  const anchor = f.plan(interval).next_due_at!;
  return { timers, cancel, due, blocked, deadline, waiting, interval, anchor };
}

export async function afterTime(
  f: Fixture,
  prior: Awaited<ReturnType<typeof beforeTime>>,
) {
  const { timers, cancel, due, blocked, deadline, waiting, interval, anchor } =
    prior;
  const { app, client, clock, store, plan, work, executions, pump } = f;
  const missed = Date.parse(anchor) + 2 * period + 1;
  app.scheduler.tick(missed);
  assert.deepEqual(executions(blocked), [waiting]);
  assert.equal(executions(interval).length, 0);
  assert.equal(store.events("trigger.missed").length, 1);
  const next = Date.parse(anchor) + 3 * period;
  assert.equal(plan(interval).next_due_at, iso(next));
  const event = store.events("trigger.missed")[0];
  assert.deepEqual(store.read(event.payload), {
    task_id: interval,
    due: anchor,
    policy: "REPORT_ONLY",
  });
  assert.equal(
    store
      .all<Input>("Input")
      .filter(
        (i) => i.producer === "SCHEDULER" && i.dedupe_key === event.event_id,
      ).length,
    1,
  );
  clock.time = due + 1001;
  await pump();
  assert.deepEqual(executions(blocked), [waiting]);
  await client.command("wakeups/" + timers[0] + "/cancel", {
    request_id: cancel,
  });
  fs.unlinkSync(work(blocked, "proof"));
  for (const file of ["ready", "proof"])
    fs.writeFileSync(work(blocked, file), "present");
  await pump();
  assert.equal(executions(blocked)[0].id, waiting.id);
  assert.equal(executions(blocked)[0].state, "SUCCEEDED");
  assert(
    executions(blocked)[0].condition_results.every((c) => c.status === "MET"),
  );
  app.scheduler.tick(next - 1);
  assert.equal(executions(interval).length, 0);
  app.scheduler.tick(next);
  await app.scheduler.idle();
  app.scheduler.tick(next + 1);
  await pump();
  assert.deepEqual(
    executions(interval).map((e) => [e.occurrence_key, e.state]),
    [[iso(next), "SUCCEEDED"]],
  );
  assert.equal(executions(deadline)[0].state, "EXPIRED");
  assert.equal(store.events("trigger.missed").length, 1);
  assert.equal(store.all("Dispatch").length, 2);
  assert.equal(store.all("Execution").length, 3);
  assert.equal(store.all("TaskResult").length, 3);
  const fired = store.all<Input>("Input").filter((i) => i.producer === "TIMER");
  assert.equal(fired.length, 2);
  assert.equal(store.events("wakeup.fired").length, 2);
  for (const [i, tid] of timers.entries()) {
    const timer = store.get<WakeTimer>("WakeTimer", tid);
    assert.equal(timer.state, i ? "FIRED" : "CANCELLED");
    if (!i) continue;
    const input = fired.find((v) => v.id === timer.input_id)!;
    assert.equal(input.state, "HANDLED");
    const body = JSON.parse(
      store.bytes(input.payload).toString().split("\n")[1],
    );
    assert.equal(body.timer_id, tid);
    assert.equal(body.late_by_ms, i === 1 ? 0 : 1000);
  }
}
