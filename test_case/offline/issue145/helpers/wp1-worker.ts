// Exit without gracefully draining our isolated journal. Only fixture model
// transport is possible in this worker.
import { App } from "../../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
} from "../../../../src/pi_secretary/src/model.ts";
import { alignmentSchedule } from "../../../../src/pi_secretary/src/memory-alignment-schedule.ts";
import { retryRuntime } from "../../../../src/pi_secretary/src/model-retry.ts";

const [dir, mode] = process.argv.slice(2);
const app = await App.open(dir, {
  model: fixtureModel,
  stream:
    mode === "INTERRUPTED"
      ? () => {
          throw Error("ECONNRESET");
        }
      : fixtureStream,
});
const { store, host } = app;
const at = Date.parse(alignmentSchedule(store, host.sessionID).next_due_at!);
retryRuntime.set(store, { now: () => at });
const commit = store.commit.bind(store);
store.commit = (...args) => {
  const rows = args[0];
  const due = rows.some(
    (r) => r.record_type === "AlignmentSchedule" && r.pending,
  );
  if (mode === "before" && due) process.exit(71);
  commit(...args);
  if (
    (mode === "due" && due) ||
    rows.some(
      (r) =>
        (r.record_type === "ModelCall" && r.state === mode) ||
        (r.record_type === "AlignmentJob" && r.state === mode),
    )
  )
    process.exit(71);
};
host.alignmentRunner = async (ctx) => {
  ctx.checkpoint({
    stage: "READ",
    lane: "history",
    read_ref: store.put({ fixture: true }),
  });
  await ctx.judge([
    { role: "user", content: "deterministic fixture", timestamp: 0 },
  ]);
  return { publish: () => ({ state: "NO_CHANGE" }) };
};
await app.pump();
await host.settingsIdle();
process.exit(72);
