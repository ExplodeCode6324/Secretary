import { contentText } from "@earendil-works/pi-ai";
import { App } from "../../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
} from "../../../../src/pi_secretary/src/model.ts";
const [dir, phase] = process.argv.slice(2);
const pressure = phase === "summary" || phase === "adopted";
let armed = false;
const app = await App.open(dir, {
  model: { ...fixtureModel, contextWindow: 140000 },
  stream: (m, c, o) => {
    if (
      /CONSCIOUSNESS:|COMMITMENT_EXTRACTION:/.test(
        contentText(c.messages[0].content),
      )
    )
      return fixtureStream(m, c, o);
    if (armed && phase === "tool")
      return replyStream(
        [
          {
            type: "toolCall",
            id: "only_read",
            name: "memory_state",
            arguments: { view: "authority" },
          },
        ],
        m,
      );
    return replyStream([{ type: "text", text: "Acknowledged." }], m);
  },
});
app.host.accept("Existing history.");
await app.host.drain();
if (app.host.session.state !== "IDLE")
  throw Error(app.host.session.recovery_error!);
const commit = app.store.commit.bind(app.store);
let initial: string | undefined;
app.store.commit = ((records, events, ...args) => {
  const value = commit(records, events, ...args);
  for (const r of records) {
    if (r.record_type === "MainPromptSnapshot") {
      initial = r.memory_message_ref!.sha256;
      if (phase === "claim") process.exit(63);
    }
    if (
      r.record_type === "Context" &&
      r.capture_kind === "CHECKPOINT" &&
      r.purpose === "MAIN"
    ) {
      if (
        phase === "checkpoint" ||
        (phase === "adopted" && r.memory_message_ref?.sha256 !== initial)
      )
        process.exit(63);
    }
    if (
      r.record_type === "ModelCall" &&
      ((r.state === "PREPARED" && phase === "prepared") ||
        (r.state === "RESPONSE_SAVED" && phase === "saved"))
    )
      process.exit(63);
    if (
      r.record_type === "CompactionJob" &&
      r.mode === "WORKING_MEMORY" &&
      r.state === "COMMITTED" &&
      phase === "summary"
    )
      process.exit(63);
  }
  if (
    phase === "tool" &&
    events?.some((e) => e.event_type === "main.tool.result")
  )
    process.exit(63);
  return value;
}) as typeof app.store.commit;
armed = true;
app.host.accept(pressure ? "x".repeat(60000) : "Same real text.");
app.host.accept("Same real text.");
await app.host.drain();
throw Error(
  "No interruption: " + phase + " " + app.host.session.recovery_error,
);
