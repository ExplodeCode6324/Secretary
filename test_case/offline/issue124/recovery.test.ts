import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  replyStream,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import type {
  Context,
  Consciousness,
} from "../../../src/pi_secretary/src/contracts.ts";
import { projectContext } from "../../../src/pi_secretary/src/context-projection.ts";
for (const mode of ["fresh", "summarized"]) {
  test(`delta committed before tool log recovers once with frozen request memory (${mode})`, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue124-crash-"));
    const child = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "test_case/offline/issue124/helpers/delta-crash.ts",
        dir,
        mode,
      ],
      { encoding: "utf8" },
    );
    assert.equal(child.status, 37, child.stderr);
    const calls: AgentMessage[][] = [];
    const app = await App.open(dir, {
      model: fixtureModel,
      stream: (m, c) => {
        calls.push(structuredClone(c.messages));
        return replyStream([{ type: "text", text: "recorded" }], m);
      },
    });
    try {
      const context = app.store.get<Context>(
        "Context",
        app.host.session.last_context_id!,
      );
      assert(context.memory_snapshot_ref);
      const snapshot = app.store.read<Consciousness>(
        context.memory_snapshot_ref,
      );
      const authority = app.store.get<Consciousness>(
        "Consciousness",
        app.host.session.consciousness_id,
      );
      assert(snapshot.revision < authority.revision);
      const before = app.store.all("MemoryDeltaReceipt").length;
      const beforeItems = app.store.all("MemoryItemState").length;
      const expected = projectContext({
        store: app.store,
        sessionID: app.host.sessionID,
        consciousness: snapshot,
        messages: app.store.read<AgentMessage[]>(context.raw_context),
      });
      await app.host.drain();
      assert.equal(app.host.session.state, "IDLE");
      assert.equal(calls.length, 1);
      assert.deepEqual(calls[0].slice(0, expected.length), expected);
      assert.equal(calls[0].at(-1)?.role, "toolResult");
      assert.equal(app.store.all("MemoryDeltaReceipt").length, before);
      assert.equal(app.store.all("MemoryItemState").length, beforeItems);
    } finally {
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
