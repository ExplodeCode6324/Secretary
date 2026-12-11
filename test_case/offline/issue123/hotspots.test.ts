import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Store } from "../../../src/pi_secretary/src/store.ts";
const scope = { session_id: null, task_id: null, execution_id: null };
test("lazy result index reads committed events once, keeps earliest and rebuilds after restart", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue123-index-"));
  let store = await Store.open(dir);
  try {
    const first = store.event(
      "main.tool.result",
      { key: "key", result: { value: 1 } },
      scope,
    );
    store.commit([], [first]);
    store.commit(
      [],
      [
        store.event(
          "main.tool.result",
          { key: "key", result: { value: 2 } },
          scope,
        ),
      ],
    );
    let reads = 0;
    const read = store.read.bind(store);
    store.read = ((ref: Parameters<typeof store.read>[0]) => {
      reads++;
      return read(ref);
    }) as typeof store.read;
    assert.equal(
      store.eventByPayloadKey("main.tool.result", "key")?.event_id,
      first.event_id,
    );
    const warm = reads;
    for (let i = 0; i < 100; i++)
      store.eventByPayloadKey("main.tool.result", "key");
    assert.equal(reads, warm);
    const owner = (
      store as unknown as { owner: { append: (...args: unknown[]) => unknown } }
    ).owner;
    const append = owner.append;
    owner.append = () => {
      throw Error("SYNTHETIC_APPEND_FAILURE");
    };
    try {
      assert.throws(
        () =>
          store.commit(
            [],
            [
              store.event(
                "main.tool.result",
                { key: "failed", result: {} },
                scope,
              ),
            ],
          ),
        /SYNTHETIC_APPEND_FAILURE/,
      );
    } finally {
      owner.append = append;
    }
    assert.equal(
      store.eventByPayloadKey("main.tool.result", "failed"),
      undefined,
    );
    // Creating an event/CAS blob without a committed frame is not index visibility.
    store.event("main.tool.result", { key: "uncommitted", result: {} }, scope);
    assert.equal(
      store.eventByPayloadKey("main.tool.result", "uncommitted"),
      undefined,
    );
    await store.close();
    store = await Store.open(dir);
    assert.equal(
      store.eventByPayloadKey("main.tool.result", "key")?.event_id,
      first.event_id,
    );
    assert.equal(
      store.eventByPayloadKey("main.tool.result", "uncommitted"),
      undefined,
    );
  } finally {
    await store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
