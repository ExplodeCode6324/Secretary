import assert from "node:assert/strict";
import { App } from "../../../src/pi_secretary/src/app.ts";
import type { Execution } from "../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  fixtureStream,
} from "../../../src/pi_secretary/src/model.ts";

const [dir, eid] = process.argv.slice(2);
const app = await App.open(dir, { model: fixtureModel, stream: fixtureStream });
const { store } = app;
const ready = store.get<Execution>("Execution", eid);
assert.equal(ready.state, "READY");
const commit = store.commit.bind(store);
store.commit = (records, ...rest) => {
  commit(records, ...rest);
  const current = store.get<Execution>("Execution", eid);
  if (current.state !== "DISPATCHING") return;
  assert.equal(current.revision, ready.revision + 1);
  assert.equal(current.attempt_id, ready.attempt_id);
  assert.deepEqual(records, [current]);
  process.kill(process.pid, "SIGKILL");
};
await app.scheduler.run(eid);
await app.close();
throw Error("DISPATCHING_BOUNDARY_NOT_REACHED");
