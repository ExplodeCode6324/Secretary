import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { normalizeContext } from "@earendil-works/pi-ai";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { durableStream } from "../../../src/pi_secretary/src/transport.ts";
import {
  fixtureModel,
  replyStream,
} from "../../../src/pi_secretary/src/model.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import type { ModelCall } from "../../../src/pi_secretary/src/contracts.ts";
test("saved provider response replays without host-only raw usage annotation", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue123-replay-"));
  const app = await App.open(dir);
  try {
    const loop = id(),
      scope = {
        session_id: app.host.sessionID,
        task_id: null,
        execution_id: null,
      };
    const context = normalizeContext({
      messages: [{ role: "user", content: "Synthetic replay", timestamp: 0 }],
    });
    let sends = 0;
    const provider = () => {
      sends++;
      return replyStream([{ type: "text", text: "OK" }], fixtureModel);
    };
    const first = await (
      await durableStream(
        app.store,
        provider,
        scope,
        loop,
        "MAIN",
      )(fixtureModel, context)
    ).result();
    const call = app.store.all<ModelCall>("ModelCall").at(-1)!;
    app.store.commit([
      revise(call, {
        response: app.store.put({ ...first, secretary_raw_prompt_tokens: 100 }),
      }),
    ]);
    const replay = await (
      await durableStream(
        app.store,
        provider,
        scope,
        loop,
        "MAIN",
      )(fixtureModel, context)
    ).result();
    assert.deepEqual(replay, first);
    assert.equal(sends, 1);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
