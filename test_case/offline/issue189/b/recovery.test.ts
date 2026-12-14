import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { contentText } from "@earendil-works/pi-ai";
import { App } from "../../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type AgentMessage,
} from "../../../../src/pi_secretary/src/model.ts";
import type {
  MainPromptSnapshot,
  Context,
  Consciousness,
  Input,
} from "../../../../src/pi_secretary/src/contracts.ts";
import { hash, revise } from "../../../../src/pi_secretary/src/store.ts";
import { readMemory } from "../../../../src/pi_secretary/src/context-memory.ts";

for (const phase of [
  "claim",
  "checkpoint",
  "prepared",
  "saved",
  "tool",
  "summary",
  "adopted",
  "unmarked",
  "corrupt",
  "swapped",
  "boundary",
]) {
  test("fresh process recovers Main at " + phase, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue189-b-"));
    const damage = ["unmarked", "corrupt", "swapped", "boundary"].includes(
      phase,
    );
    const child = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "test_case/offline/issue189/b/crash.ts",
        dir,
        damage ? "checkpoint" : phase,
      ],
      { encoding: "utf8" },
    );
    assert.equal(child.status, 63, child.stderr);
    const calls: AgentMessage[][] = [];
    const app = await App.open(dir, {
      model: { ...fixtureModel, contextWindow: 140000 },
      stream: (m, c, o) => {
        if (
          /CONSCIOUSNESS:|COMMITMENT_EXTRACTION:/.test(
            contentText(c.messages[0].content),
          )
        )
          return fixtureStream(m, c, o);
        calls.push(c.messages);
        return replyStream([{ type: "text", text: "Recovered." }], m);
      },
    });
    try {
      const { store, host } = app;
      const loop = host.session.active_loop_id!;
      const snapshot = store.get<MainPromptSnapshot>(
        "MainPromptSnapshot",
        loop,
      );
      const checkpoint = store.get<Context>(
        "Context",
        host.session.last_context_id!,
      );
      const original = readMemory(store, host.session, snapshot);
      const cs = store.get<Consciousness>(
        "Consciousness",
        host.session.consciousness_id,
      );
      store.commit([revise(cs, { pending_raw_refs: cs.pending_raw_refs })]); // bookkeeping during downtime
      if (phase === "unmarked") {
        const find = store.find.bind(store);
        store.find = ((type: string, id: string) => {
          if (type === "MainPromptSnapshot" && id === loop) {
            const {
              memory_layout_version,
              memory_message_ref,
              memory_snapshot_ref,
              ...other
            } = snapshot;
            return other;
          }
          return find(type as "Context", id);
        }) as typeof store.find;
      } else if (phase === "corrupt") {
        const read = store.read.bind(store);
        store.read = ((ref) => {
          const value = read(ref);
          return ref.sha256 === snapshot.memory_message_ref!.sha256
            ? { ...original.header, content: "corrupt" }
            : value;
        }) as typeof store.read;
      } else if (phase === "boundary" || phase === "swapped") {
        const get = store.get.bind(store);
        store.get = ((type: string, id: string) => {
          if (type === "Context" && id === checkpoint.id)
            return phase === "boundary"
              ? {
                  ...checkpoint,
                  protected_from_index: checkpoint.protected_from_index! + 1,
                }
              : {
                  ...checkpoint,
                  input_ids: [...checkpoint.input_ids].reverse(),
                };
          return get(type as "Context", id);
        }) as typeof store.get;
      }
      await host.drain();
      if (damage) {
        assert.equal(host.session.state, "RECOVERY_BLOCKED");
        assert.match(
          host.session.recovery_error ?? "",
          /MEMORY_SNAPSHOT_MISMATCH|PROMPT_CHECKPOINT_MISMATCH|MAIN_MEMORY_LAYOUT_UNSUPPORTED/,
        );
        assert.equal(calls.length, 0);
        assert.equal(store.events("main.tool.result").length, 0);
        return;
      }
      assert.equal(
        host.session.state,
        "IDLE",
        host.session.recovery_error ?? "",
      );
      assert.equal(calls.length, phase === "saved" ? 0 : 1);
      const requests = store
        .indexed<Context>("Context", "loop_id", [loop])
        .filter((c) => c.capture_kind === "MODEL_REQUEST");
      assert.equal(requests.length, phase === "tool" ? 2 : 1);
      const request = requests.at(-1)!;
      const messages = store.read<AgentMessage[]>(request.raw_context);
      const header = readMemory(store, host.session, request).header;
      const position = messages.findIndex(
        (m) => "secretary_memory_header" in m,
      );
      assert.equal(position, 3);
      assert.deepEqual(messages[position], header);
      assert.deepEqual(
        messages[position + 1],
        store.read(snapshot.turn_context_message!),
      );
      const ids = store
        .indexed<Input>("Input", "session_id", [host.sessionID])
        .filter((i) => i.loop_id === loop)
        .map((i) => i.id);
      assert.deepEqual(request.input_ids, ids);
      assert.equal(ids.length, 2);
      assert.equal(
        store
          .events("main.message")
          .filter((e) =>
            ids.includes(
              store.read<{ secretary_input?: { input_id: string } }>(e.payload)
                .secretary_input?.input_id ?? "",
            ),
          ).length,
        2,
      );
      if (phase === "summary" || phase === "adopted") {
        assert.notEqual(header.content, original.header.content);
        assert.match(header.content, /Offline fixture summary/);
        assert.equal(store.events("consciousness.committed").length, 1);
        if (phase === "adopted")
          assert.deepEqual(
            checkpoint.memory_message_ref,
            request.memory_message_ref,
          );
      } else {
        assert.deepEqual(header, original.header);
        assert.equal(
          request.memory_message_ref?.sha256,
          hash(JSON.stringify(original.header)),
        );
      }
      if (phase === "tool") {
        assert.equal(store.events("main.tool.result").length, 1);
        assert.deepEqual(
          messages.slice(-2).map((m) => m.role),
          ["assistant", "toolResult"],
        );
      }
    } finally {
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
