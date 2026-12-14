import { App } from "../../../../src/pi_secretary/src/app.ts";
import { fixtureStream } from "../../../../src/pi_secretary/src/model.ts";
import { hash, id } from "../../../../src/pi_secretary/src/store.ts";
import { model } from "../a/helpers.ts";

const [dir, stage] = process.argv.slice(2);
const app = await App.open(dir, { model, stream: fixtureStream });
const commit = app.store.commit.bind(app.store);
app.store.commit = ((records, ...args) => {
  // Seed a pre-policy slot without rewriting an immutable record after commit.
  if (stage === "legacy")
    records = records.map((record) => {
      if (record.record_type === "Context" && record.request_budget) {
        const { generation_policy, ...budget } = record.request_budget;
        return {
          ...record,
          request_budget: { ...budget, policy_id: hash("old-policy") },
        };
      }
      if (record.record_type === "ModelCall") {
        const { request_slot_id, ...old } = record;
        return { ...old, logical_key: hash("old-task") };
      }
      return record;
    });
  commit(records, ...args);
  if (
    records.some(
      (r) =>
        r.record_type === "ModelCall" &&
        r.state === (stage === "legacy" ? "PREPARED" : stage),
    )
  )
    process.exit(79);
}) as typeof app.store.commit;
app.scheduler.propose("Record the observation", id(), app.host.sessionID, {
  acceptance: ["acknowledge"],
});
app.scheduler.tick();
await app.scheduler.idle();
throw Error("Expected a Task interruption");
