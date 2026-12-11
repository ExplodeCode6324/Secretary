import { App } from "../../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
} from "../../../../src/pi_secretary/src/model.ts";
import type { Input } from "../../../../src/pi_secretary/src/contracts.ts";
import { contentText } from "@earendil-works/pi-ai";
import { id } from "../../../../src/pi_secretary/src/store.ts";
let armed = false;
const app = await App.open(process.argv[2], {
  model: fixtureModel,
  stream: (model, context, options) => {
    if (
      !armed ||
      contentText(context.messages[0].content).match(
        /CONSCIOUSNESS:|COMMITMENT_EXTRACTION:/,
      )
    )
      return fixtureStream(model, context, options);
    const input = app.store
      .all<Input>("Input")
      .findLast((i) => i.state === "CLAIMED")!;
    return replyStream(
      [
        {
          type: "toolCall",
          id: id(),
          name: "memory_update",
          arguments: {
            target_kind: "item",
            target_revision: 0,
            change: "create",
            source_event_ids: app.store.inputAcceptedEventIDs(input.id),
            source_quote: "prepare both parts",
            interpretation: "explicit request",
            obligation_scope: "both parts",
            text: "prepare both parts",
          },
        },
      ],
      model,
    );
  },
});
if (process.argv[3] === "summarized") {
  app.host.accept("Remember the stable background topic");
  await app.host.drain();
  await app.host.compact();
}
const commit = app.store.commit.bind(app.store);
app.store.commit = ((records, events = []) => {
  const result = commit(records, events);
  if (armed && records.some((r) => r.record_type === "MemoryDeltaReceipt"))
    process.exit(37);
  return result;
}) as typeof app.store.commit;
armed = true;
app.host.accept("prepare both parts");
await app.host.drain();
process.exit(99);
