// Disposable child only. Terminate without cleanup at an exact durable frame.
import { App } from "../../../../src/pi_secretary/src/app.ts";
import { fixtureModel } from "../../../../src/pi_secretary/src/model.ts";
import { Script, tick } from "./wp4.ts";
const [dir, mode] = process.argv.slice(2);
const script = new Script();
const app = await App.open(dir, { model: fixtureModel, stream: script.stream });
const { store } = app;
const commit = store.commit.bind(store);
store.commit = (...args) => {
  const rows = args[0];
  const publishing = rows.some(
    (r) => r.record_type === "MemoryDeltaReceipt" && r.origin === "ALIGNMENT",
  );
  if (mode === "prepared" && publishing) process.kill(process.pid, "SIGKILL");
  commit(...args);
  if (
    (mode === "published" && publishing) ||
    rows.some(
      (r) =>
        (mode === "saved" &&
          r.record_type === "ModelCall" &&
          r.state === "RESPONSE_SAVED") ||
        (mode === "validated" &&
          r.record_type === "AlignmentJob" &&
          r.candidate_ref),
    )
  )
    process.kill(process.pid, "SIGKILL");
};
await tick(app);
throw Error("Expected publication boundary not reached");
