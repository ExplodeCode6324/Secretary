import { App } from "../../../src/pi_secretary/src/app.ts";
import { fixtureModel } from "../../../src/pi_secretary/src/model.ts";

// Exit after durable IN_FLIGHT, leaving the actual claimed turn and checkpoint intact.
const app = await App.open(process.argv[2], {
  model: fixtureModel,
  stream: () => process.exit(37),
});
app.host.accept("seed frozen transport request");
await app.host.drain();
throw Error("Expected a fixture dispatch");
