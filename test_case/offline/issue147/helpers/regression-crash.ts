// Deterministic crash boundary worker for package D recovery tests.
// Modes exit immediately after a durable commit, before the caller's next stage.
import { App } from "../../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
} from "../../../../src/pi_secretary/src/model.ts";
import { id } from "../../../../src/pi_secretary/src/store.ts";

const dir = process.argv[2];
const mode = process.argv[3];
type RecordLike = { record_type?: string; state?: string; merged?: boolean; final_candidate_ref?: unknown };
const app = await App.open(dir, { model: fixtureModel, stream: fixtureStream });
const exitCode: Record<string, number> = {
  "summary-saved": 41,
  "summary-committed": 42,
  "extract-succeeded": 43,
  merged: 44,
};
const matches = (records: RecordLike[]) => {
  switch (mode) {
    case "summary-saved":
      return records.some(
        (r) =>
          r.record_type === "CompactionJob" &&
          !!r.final_candidate_ref &&
          r.state !== "COMMITTED",
      );
    case "summary-committed":
      return records.some(
        (r) => r.record_type === "CompactionJob" && r.state === "COMMITTED",
      );
    case "extract-succeeded":
      return records.some(
        (r) =>
          r.record_type === "MemoryExtractionJob" &&
          r.state === "SUCCEEDED" &&
          !r.merged,
      );
    case "merged":
      return records.some(
        (r) => r.record_type === "MemoryExtractionJob" && r.merged === true,
      );
    default:
      return false;
  }
};
const commit = app.store.commit.bind(app.store);
app.store.commit = ((records: RecordLike[], events?: unknown[]) => {
  const result = commit(records as never, events as never);
  if (matches(records)) process.exit(exitCode[mode] ?? 40);
  return result;
}) as typeof app.store.commit;
app.host.accept("crash boundary source " + id());
await app.host.drain();
await app.host.compact();
process.exit(99);
