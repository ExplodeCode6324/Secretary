import { beforeStages, stagedStream } from "./stages.ts";
import { open, save } from "./fixture.ts";
import { beforeModes, writeStream } from "./modes.ts";
import { beforeTime } from "./time.ts";
const [root, scenario] = process.argv.slice(2);
const f = await open(
  root,
  process.env.ISSUE125_DATABASE!,
  scenario === "modes"
    ? writeStream
    : scenario === "stages"
      ? stagedStream(true)
      : undefined,
);
try {
  if (scenario === "time") await save(f, await beforeTime(f));
  else if (scenario === "modes") await save(f, await beforeModes(f));
  else if (scenario === "stages") await save(f, await beforeStages(f));
  else throw Error("invalid scenario");
} finally {
  await f.server.close();
}
