import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  Store,
  revise,
  id,
  base,
} from "../../../src/pi_secretary/src/store.ts";
import { readMemory } from "../../../src/pi_secretary/src/context-memory.ts";
import { projectContext } from "../../../src/pi_secretary/src/context-projection.ts";
import type {
  Context,
  Input,
  Consciousness,
  Session,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { AgentMessage } from "../../../src/pi_secretary/src/model.ts";
function fixture() {
  const d = JSON.parse(
    gunzipSync(
      fs.readFileSync(
        new URL("./fixtures/pre123-domain.json.gz", import.meta.url),
      ),
    ).toString(),
  );
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue123-upgrade-"));
  for (const [name, text] of Object.entries(d.files)) {
    const p = path.join(dir, name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, text as string);
  }
  return { dir, hash: d.runtime_hash };
}
test("actual pre-123 domain replays old budget/v1 header and queues exactly one idle runtime rebuild", async () => {
  const { dir, hash } = fixture();
  let app: App | undefined;
  try {
    const old = await Store.open(dir);
    const session = old.all<Session>("Session")[0];
    assert.equal(session.runtime_settings_hash, hash);
    assert(
      old
        .all<Context>("Context")
        .some(
          (c) =>
            c.request_budget?.count_method === "utf8_bytes_upper_estimate_v1",
        ),
    );
    const cs = old.get<Consciousness>(
      "Consciousness",
      session.consciousness_id,
    );
    const context = old.get<Context>("Context", session.last_context_id!);
    const messages = old.read<AgentMessage[]>(context.raw_context);
    assert(
      messages.some(
        (m) =>
          "secretary_memory_header" in m &&
          (m as any).secretary_memory_header.version === 1,
      ),
    );
    const projected = projectContext({
      store: old,
      sessionID: session.id,
      consciousness: cs,
      messages,
    });
    assert.equal(
      projected.filter((m) => "secretary_memory_header" in m).length,
      1,
    );
    await old.close();
    app = await App.open(dir);
    assert.equal(app.settings.blocked, true);
    assert.equal(app.store.events("settings.runtime_change_queued").length, 1);
    await app.close();
    app = await App.open(dir);
    assert.equal(app.store.events("settings.runtime_change_queued").length, 1);
    await app.settings.tick();
    assert.equal(app.settings.applications().at(-1)?.state, "APPLIED");
    assert.equal(app.settings.blocked, false);
    app.host.accept("Post-upgrade acknowledgement.");
    await app.host.drain();
    assert.equal(app.host.session.state, "IDLE");
    const final = app.store.get<Context>(
      "Context",
      app.host.session.last_context_id!,
    );
    // The checkpoint contains the raw protected turn. Only the actual
    // MODEL_REQUEST interleaves the CAS-frozen memory with this history.
    const request = app.store
      .indexed<Context>("Context", "loop_id", [final.loop_id])
      .filter((c) => c.capture_kind === "MODEL_REQUEST");
    assert.equal(request.length, 1);
    const next = app.store.read<AgentMessage[]>(request[0].raw_context);
    const headers = next.filter((m) => "secretary_memory_header" in m);
    assert.equal(headers.length, 1);
    const frozen = readMemory(app.store, app.host.session, final);
    assert.equal(frozen.header.secretary_memory_header.version, 2);
    assert.deepEqual(headers[0], frozen.header);
    assert.deepEqual(
      readMemory(app.store, app.host.session, request[0]),
      frozen,
    );
    assert.equal(
      next.indexOf(headers[0]) + 1,
      next.findIndex((m) => "secretary_turn_context" in m),
    );
    assert.deepEqual(app.store.read(context.raw_context), messages);
    assert.equal(app.store.events("settings.runtime_change_queued").length, 1);
  } finally {
    await app?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
for (const unfinished of ["active loop", "claimed input without active loop"])
  test(
    "actual pre-123 domain refuses " +
      unfinished +
      " without queuing an upgrade",
    async () => {
      const { dir } = fixture();
      try {
        const old = await Store.open(dir);
        const session = old.all<Session>("Session")[0];
        const loop = id();
        if (unfinished === "active loop")
          old.commit([revise(session, { active_loop_id: loop })]);
        else {
          assert.equal(session.active_loop_id, null);
          const input: Input = {
            ...old.all<Input>("Input")[0],
            ...base(),
            dedupe_key: id(),
            state: "ACCEPTED",
            loop_id: null,
          };
          old.commit([input]);
          old.commit([revise(input, { state: "CLAIMED", loop_id: loop })]);
        }
        const claims = old
          .all<Input>("Input")
          .filter((i) => i.state === "CLAIMED");
        const calls = old.all("ModelCall");
        await old.close();
        await assert.rejects(
          () => App.open(dir),
          /SETTINGS_UPGRADE_REQUIRES_IDLE_MAIN/,
        );
        const checked = await Store.open(dir);
        assert.equal(
          checked.events("settings.runtime_change_queued").length,
          0,
        );
        assert.deepEqual(
          checked.all<Input>("Input").filter((i) => i.state === "CLAIMED"),
          claims,
        );
        assert.deepEqual(checked.all("ModelCall"), calls);
        await checked.close();
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
  );
