import test from "node:test";
import assert from "node:assert/strict";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type { Input } from "../../../src/pi_secretary/src/contracts.ts";
import { getInstructions } from "../../../src/pi_secretary/src/instructions.ts";
import { emptySettings } from "../../../src/pi_secretary/src/settings-payload.ts";
import { hash, id } from "../../../src/pi_secretary/src/store.ts";
import { cycles, jobs } from "../issue147/helpers/regression-harness.ts";
import {
  at,
  fixture,
  input,
  reviews,
  schedule,
  signal,
  tick,
} from "./helpers/wp4.ts";

process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "10";
process.env.SECRETARY_MEMORY_UPDATE_TURNS = "2";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";
const failure = "alignment.due_registration_failed";
const reason = "REVISION_CONFLICT: fixture private detail";

// Cover both an uncommitted mutation and a lost acknowledgement. Keep all
// ordinary and alignment owner/publication transactions on the real Store.
function inject(app: App, afterCommit = false) {
  const { store } = app;
  const commit = store.commit.bind(store);
  const attempted: string[] = [];
  store.commit = (...args) => {
    const [row] = args[0];
    if (row?.record_type !== "AlignmentSchedule" || !row.pending)
      return commit(...args);
    attempted.push(row.pending.id);
    if (afterCommit) commit(...args);
    throw Error(attempted.length === 1 ? reason : "SECOND_FAILURE");
  };
  return { attempted, restore: () => (store.commit = commit) };
}

function firstFailure(app: App) {
  const events = app.store.events(failure);
  assert.equal(events.length, 1);
  assert.equal(events[0].stream, "SYSTEM");
  assert.deepEqual(app.store.read(events[0].payload), {
    schedule_id: schedule(app).id,
    error_digest: hash(reason),
  });
}

test("Main advances through repeated registration failures and catches up the original due once", () =>
  fixture(async (app, script, f) => {
    const { store, host } = app;
    const original = schedule(app);
    const due = Date.parse(original.next_due_at!);
    const fault = inject(app);
    const accepted = host.accept("Check the invoice.");
    await tick(app, due);
    assert.equal(store.get<Input>("Input", accepted.id).state, "HANDLED");
    await tick(app, due + 10_000);
    assert.equal(fault.attempted.length, 2);
    assert.equal(fault.attempted[1], fault.attempted[0]);
    assert.deepEqual(schedule(app), original);
    assert.deepEqual(script.order, ["main"]);
    assert.equal(reviews(app).length, 0);
    firstFailure(app);

    fault.restore();
    await tick(app, due + 20_001);
    await tick(app, due + 20_001);
    const reopened = await f.restart();
    await tick(reopened, due + 20_001);
    firstFailure(reopened);
    const rows = reviews(reopened);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].state, "NO_CHANGE");
    assert.deepEqual(rows[0].due, {
      id: fault.attempted[0],
      config_version: original.config_version,
      first_due_at: original.next_due_at,
      last_due_at: new Date(due + 20_000).toISOString(),
      coalesced: 2,
    });
    assert.equal(Date.parse(schedule(reopened).next_due_at!), due + 30_000);
    assert.equal(script.packets.length, 1);
    assert.equal(reopened.store.all("Input").length, 1);
  }));

test("pump alone applies queued Settings despite a registration failure", (t) =>
  fixture(async (app) => {
    const { store, settings } = app;
    const content = "Use private storage for receipts.";
    const draft = settings.save(
      {
        ...emptySettings(),
        instructions: {
          content,
          expected_revision: getInstructions(store).revision,
        },
      },
      settings.draft().revision,
    );
    // Defer the eager tick in request(), so only pump can start this work.
    const deferred = t.mock.method(settings, "tick", async () => {});
    settings.request(draft.revision, id());
    deferred.mock.restore();
    assert.equal(settings.applications().at(-1)?.state, "QUEUED");
    const fault = inject(app);
    await tick(app);
    await settings.close(); // wait for the active application without starting one
    assert.equal(fault.attempted.length, 1);
    assert.equal(settings.applications().at(-1)?.state, "APPLIED");
    assert.equal(getInstructions(store).content, content);
    firstFailure(app);
  }));

test("ordinary maintenance still publishes after a lost registration acknowledgement, replay consumes pending once", () =>
  fixture(async (app, script, f) => {
    await input(app, "Check the invoice.");
    assert.equal(cycles(app).length, 0);
    const due = Date.parse(schedule(app).next_due_at!);
    const fault = inject(app, true);
    // Make the ordinary summary due only after the initial Main drain.
    process.env.SECRETARY_MEMORY_UPDATE_TURNS = "1";
    try {
      await tick(app, due);
    } finally {
      process.env.SECRETARY_MEMORY_UPDATE_TURNS = "2";
    }
    assert.equal(fault.attempted.length, 1);
    assert.equal(cycles(app)[0]?.state, "COMPLETE");
    assert.equal(jobs(app).at(-1)?.merged, true);
    assert.equal(reviews(app).length, 0);
    const pending = schedule(app).pending;
    assert.equal(pending?.id, fault.attempted[0]);
    firstFailure(app);

    const reopened = await f.restart();
    assert.deepEqual(schedule(reopened).pending, pending);
    await tick(reopened, due);
    await tick(reopened, due);
    firstFailure(reopened);
    assert.equal(reviews(reopened).length, 1);
    assert.deepEqual(reviews(reopened)[0].due, pending);
    assert.equal(reviews(reopened)[0].state, "NO_CHANGE");
    assert.equal(schedule(reopened).pending, null);
    assert.equal(schedule(reopened).owner_job_id, null);
    assert.equal(Date.parse(schedule(reopened).next_due_at!), due + 10_000);
    assert.equal(script.packets.length, 1);
    assert.equal(cycles(reopened).length, 1);
  }));

test("a failed diagnostic write still permits Main and retains a redacted first error on stderr", (t) =>
  fixture(async (app) => {
    const { store, host } = app;
    const log = t.mock.method(console, "error", () => {});
    const event = store.event.bind(store);
    store.event = (...args) => {
      if (args[0] === failure) throw Error("SECONDARY_FAILURE");
      return event(...args);
    };
    inject(app);
    const accepted = host.accept("Check the invoice.");
    await tick(app);
    await tick(app);
    assert.equal(store.get<Input>("Input", accepted.id).state, "HANDLED");
    assert.equal(store.events(failure).length, 0);
    assert.deepEqual(
      log.mock.calls.map((c) => c.arguments),
      [
        [
          failure,
          { schedule_id: schedule(app).id, error_digest: hash(reason) },
        ],
      ],
    );
  }));

test("a non-writable Store still stops the pump", (t) =>
  fixture(async (app) => {
    const accepted = app.host.accept("Check the invoice.");
    inject(app);
    t.mock.getter(app.store, "writable", () => false);
    await assert.rejects(tick(app), /REVISION_CONFLICT/);
    assert.equal(app.store.get<Input>("Input", accepted.id).state, "ACCEPTED");
    assert.equal(app.store.events(failure).length, 0);
  }));

test("a schedule read fault is not retried in alignmentReady or leaked by maintenance", (t) =>
  fixture(async (app) => {
    const { store, host } = app;
    const log = t.mock.method(console, "error", () => {});
    const accepted = host.accept("Check the invoice.");
    const due = Date.parse(schedule(app).next_due_at!);
    const get = store.get.bind(store);
    let reads = 0;
    store.get = (type, key) => {
      if (type === "AlignmentSchedule") {
        reads++;
        throw Error(reason);
      }
      return get(type, key);
    };
    await tick(app, due);
    store.get = get;
    assert.equal(store.get<Input>("Input", accepted.id).state, "HANDLED");
    assert.equal(reads, 1);
    assert.equal(log.mock.callCount(), 0);
    firstFailure(app);
    await tick(app, due);
    assert.equal(reviews(app)[0]?.state, "NO_CHANGE");
  }));

test("ticks sharing a busy Main drain honor the latest registration failure, then coalesce the preserved pending", () =>
  fixture(async (app, script) => {
    const { store, host } = app;
    const due = Date.parse(schedule(app).next_due_at!);
    const entered = signal();
    const release = signal();
    const ordinary = script.ordinary;
    script.ordinary = async (...args) => {
      entered.open();
      await release.wait;
      return ordinary(...args);
    };
    const accepted = host.accept("Check the invoice.");
    at(app, due);
    await app.pump();
    await entered.wait;
    const pending = schedule(app).pending;
    const fault = inject(app);
    try {
      at(app, due + 10_000);
      await app.pump();
    } finally {
      release.open();
    }
    await host.settingsIdle();
    assert.equal(store.get<Input>("Input", accepted.id).state, "HANDLED");
    assert.deepEqual(schedule(app).pending, pending);
    assert.equal(reviews(app).length, 0);
    firstFailure(app);
    fault.restore();
    await tick(app, due + 10_000);
    assert.equal(reviews(app).length, 1);
    assert.deepEqual(reviews(app)[0].due, {
      ...pending,
      last_due_at: new Date(due + 10_000).toISOString(),
      coalesced: 1,
    });
    assert.equal(script.packets.length, 1);

    // A new outage after successful registration gets its own first error.
    inject(app);
    await tick(app, due + 20_000);
    assert.equal(store.events(failure).length, 2);
  }));
