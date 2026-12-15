import test from "node:test";
import {
  model,
  stream,
  publish,
  afterPublication,
} from "./hard-cap-ordinary.ts";
import { withApp } from "../issue147/helpers/regression-harness.ts";

for (const wrapper of [false, true])
  test(`P13 ordinary crop replays ${wrapper ? "Settings subset" : "Master and completed reply"} after withdrawal, later cycle and Settings`, () =>
    withApp(
      "p13-ordinary-",
      stream,
      async (f) => {
        await publish(f.app, wrapper);
        await afterPublication(f);
      },
      { model: { ...model } },
    ));
