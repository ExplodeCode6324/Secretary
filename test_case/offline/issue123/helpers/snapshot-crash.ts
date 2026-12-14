import { App } from "../../../../src/pi_secretary/src/app.ts";
const [dir, phase] = process.argv.slice(2);
const app = await App.open(dir);
const commit = app.store.commit.bind(app.store);
app.store.commit = ((records, ...args) => {
  if (
    ["snapshot", "legacy"].includes(phase) &&
    records.some((r) => r.record_type === "Context")
  )
    process.exit(33);
  if (phase === "legacy")
    records = records.map((r) => {
      if (r.record_type !== "MainPromptSnapshot") return r;
      const copy = { ...r };
      delete copy.turn_context_message;
      delete copy.turn_context_hash;
      delete copy.memory_layout_version;
      delete copy.memory_snapshot_ref;
      delete copy.memory_message_ref;
      return copy;
    });
  const value = commit(records, ...args);
  if (
    phase === "legacy" &&
    records.some((r) => r.record_type === "MainPromptSnapshot")
  )
    process.exit(33);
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
app.host.accept("Snapshot recovery input, retain this real utterance.");
await app.host.drain();
await app.close();
