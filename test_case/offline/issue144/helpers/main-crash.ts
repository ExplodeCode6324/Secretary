import { App } from "../../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
} from "../../../../src/pi_secretary/src/model.ts";
import { base, id, now } from "../../../../src/pi_secretary/src/store.ts";
import type { Input } from "../../../../src/pi_secretary/src/contracts.ts";
const [dir, phase] = process.argv.slice(2);
const app = await App.open(
  dir,
  { model: fixtureModel, stream: fixtureStream },
  process.env.SECRETARY_SNAPSHOT_DATABASE_URL,
);
const input: Input = {
  schema_version: 1,
  record_type: "Input",
  ...base(),
  session_id: app.host.sessionID,
  dedupe_key: id(),
  producer: "MASTER",
  state: "HANDLED",
  payload: app.store.put("saffron historical secret amber-73", "text/plain"),
  loop_id: null,
  received_at: now(),
  feedback_id: null,
};
app.store.commit(
  [input],
  [
    app.store.event(
      "input.accepted",
      input,
      { session_id: input.session_id, task_id: null, execution_id: null },
      "MASTER_UI",
    ),
  ],
);
await app.world!.memorySearch.catchUp();
const commit = app.store.commit.bind(app.store);
app.store.commit = ((records, ...args) => {
  if (phase === "snapshot" && records.some((r) => r.record_type === "Context"))
    process.exit(33);
  const value = commit(records, ...args);
  if (
    phase === "checkpoint" &&
    records.some(
      (r) =>
        r.record_type === "Session" &&
        r.state === "RUNNING" &&
        r.last_context_id,
    )
  )
    process.exit(34);
  return value;
}) as typeof app.store.commit;
app.host.accept("Remember saffron historical secret");
await app.host.drain();
throw Error("CRASH_NOT_TRIGGERED");
