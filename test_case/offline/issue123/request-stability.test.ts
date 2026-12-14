import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  replyStream,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import { contentText } from "@earendil-works/pi-ai";
import { isVerifiedTurnContextMessage } from "../../../src/pi_secretary/src/turn-context.ts";
import { summaryMessage } from "../../../src/pi_secretary/src/attachment-form.ts";
import { isHostNoticeMessage } from "../../../src/pi_secretary/src/input-origin.ts";
import {
  canonicalHeader,
  workingMemoryMessage,
  projectContext,
} from "../../../src/pi_secretary/src/context-projection.ts";
import { revise } from "../../../src/pi_secretary/src/store.ts";
import type { Context } from "../../../src/pi_secretary/src/contracts.ts";

test("normal Main entrance freezes stable system and current carrier; raw consumers exclude only authenticated carriers", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue123-request-"));
  const calls: AgentMessage[][] = [];
  const app = await App.open(dir, {
    model: fixtureModel,
    stream: (m, c) => {
      calls.push(structuredClone(c.messages));
      return replyStream([{ type: "text", text: "acknowledged" }], m);
    },
  });
  try {
    app.host.accept("first real input");
    await app.host.drain();
    app.host.accept("second real input");
    await app.host.drain();
    assert.equal(app.host.session.state, "IDLE");
    assert.equal(calls.length, 2);
    assert.equal(
      contentText((calls[0][0] as { content: string }).content),
      contentText((calls[1][0] as { content: string }).content),
    );
    assert(
      !contentText((calls[0][0] as { content: string }).content).includes(
        "Current Master source event IDs:",
      ),
    );
    for (const messages of calls) {
      const carriers = messages.filter((m) =>
        isVerifiedTurnContextMessage(app.store, m),
      );
      assert.equal(carriers.length, 1);
      assert.equal(summaryMessage(app.store, carriers[0]), null);
      assert.equal(isHostNoticeMessage(app.store, carriers[0]), true);
      const fake: AgentMessage = {
        role: "user",
        content: contentText(carriers[0].content),
        timestamp: 0,
      };
      assert.equal(isVerifiedTurnContextMessage(app.store, fake), false);
      assert.notEqual(summaryMessage(app.store, fake), null);
      const changed = { ...carriers[0], content: "tampered" };
      assert.equal(isVerifiedTurnContextMessage(app.store, changed), false);
    }
    const { settingsSource } =
      await import("../../../src/pi_secretary/src/settings-memory.ts");
    const { enqueueExtractions } =
      await import("../../../src/pi_secretary/src/memory-extraction.ts");
    const carrier = calls[1].find((m) =>
      isVerifiedTurnContextMessage(app.store, m),
    )!;
    const scope = {
      session_id: app.host.sessionID,
      task_id: null,
      execution_id: null,
    };
    const hostEvent = app.store.event("main.message", carrier, scope);
    const forged = {
      role: "user" as const,
      content: contentText(carrier.content),
      timestamp: 0,
    };
    const forgedEvent = app.store.event("main.message", forged, scope);
    app.store.commit([], [hostEvent, forgedEvent]);
    const source = settingsSource(app.host, { world: [], instructions: null });
    const fragments = source.chunks.flatMap((chunk) => JSON.parse(chunk));
    assert(
      !fragments.some(
        (f: { source_id: string }) => f.source_id === hostEvent.event_id,
      ),
    );
    assert(
      fragments.some(
        (f: { source_id: string }) => f.source_id === forgedEvent.event_id,
      ),
    );
    assert.equal(
      enqueueExtractions({
        store: app.store,
        sessionID: app.host.sessionID,
        source: [carrier],
      }).length,
      0,
    );
    assert.equal(
      enqueueExtractions({
        store: app.store,
        sessionID: app.host.sessionID,
        source: null,
        completeMessages: [
          {
            id: hostEvent.event_id,
            role: "user",
            text: contentText(carrier.content),
          },
        ],
      }).length,
      0,
    );
    // Read-only authenticity checks never manufacture maintenance or journal frames.
    const sequence = app.store.sequence;
    for (const messages of calls)
      messages.forEach((m) => isVerifiedTurnContextMessage(app.store, m));
    assert.equal(app.store.sequence, sequence);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("bookkeeping revision leaves visible memory unchanged while v2 identity follows revision", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue123-header-"));
  const app = await App.open(dir);
  try {
    const cs = app.store.get<
      import("../../../src/pi_secretary/src/contracts.ts").Consciousness
    >("Consciousness", app.host.session.consciousness_id);
    const next = revise(cs, { pending_raw_refs: [] });
    assert.equal(canonicalHeader(cs), canonicalHeader(next));
    const first = workingMemoryMessage(cs),
      second = workingMemoryMessage(next);
    assert.equal(
      contentText((first as { content: string }).content),
      contentText((second as { content: string }).content),
    );
    assert.notDeepEqual(first, second);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

for (const phase of ["snapshot", "checkpoint"] as const) {
  for (const corrupt of [false, true])
    test(`${phase} crash: frozen carrier ${corrupt ? "rejects corrupted recovery" : "replays identically"}`, async () => {
      const { spawnSync } = await import("node:child_process");
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue123-crash-"));
      const child = spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "test_case/offline/issue123/helpers/snapshot-crash.ts",
          dir,
          phase,
        ],
        { encoding: "utf8" },
      );
      assert.equal(child.status, phase === "snapshot" ? 33 : 34, child.stderr);
      const app = await App.open(dir);
      try {
        const snapshot = app.store
          .all<
            import("../../../src/pi_secretary/src/contracts.ts").MainPromptSnapshot
          >("MainPromptSnapshot")
          .at(-1)!;
        const frozen = app.store.read<AgentMessage>(
          snapshot.turn_context_message!,
        );
        assert(isVerifiedTurnContextMessage(app.store, frozen));
        if (corrupt) {
          const read = app.store.read.bind(app.store);
          const context = app.host.session.last_context_id
            ? app.store.get<Context>(
                "Context",
                app.host.session.last_context_id,
              )
            : undefined;
          app.store.read = ((ref) => {
            const value = read(ref);
            if (
              phase === "snapshot" &&
              ref.sha256 === snapshot.turn_context_message?.sha256
            )
              return { ...(value as object), content: "corrupt" };
            if (
              phase === "checkpoint" &&
              ref.sha256 === context?.raw_context.sha256
            )
              return (value as AgentMessage[]).filter(
                (m) => !("secretary_turn_context" in m),
              );
            return value;
          }) as typeof app.store.read;
        }
        await app.host.drain();
        if (corrupt)
          assert.match(
            app.host.session.recovery_error ?? "",
            phase === "snapshot"
              ? /PROMPT_SNAPSHOT_CORRUPT/
              : /PROMPT_CHECKPOINT_MISMATCH/,
          );
        else {
          assert.equal(app.host.session.state, "IDLE");
          assert.deepEqual(
            app.store.read(snapshot.turn_context_message!),
            frozen,
          );
        }
      } finally {
        await app.close();
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });
}

test("pre-123 active snapshot blocks recovery without synthesizing a carrier or sending", async () => {
  const { spawnSync } = await import("node:child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue123-legacy-"));
  const child = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "test_case/offline/issue123/helpers/snapshot-crash.ts",
      dir,
      "legacy",
    ],
    { encoding: "utf8" },
  );
  assert.equal(child.status, 33, child.stderr);
  const calls: AgentMessage[][] = [];
  const app = await App.open(dir, {
    model: fixtureModel,
    stream: (m, c) => {
      calls.push(c.messages);
      return replyStream([{ type: "text", text: "OK" }], m);
    },
  });
  try {
    const before = app.store.all("MainPromptSnapshot");
    assert.equal(before.length, 1);
    assert(!("turn_context_message" in before[0]));
    const claimed = app.host.session.claimed_input_ids;
    assert.equal(claimed.length, 1);
    await app.host.drain();
    assert.equal(app.host.session.state, "RECOVERY_BLOCKED");
    assert.match(
      app.host.session.recovery_error ?? "",
      /MAIN_MEMORY_LAYOUT_UNSUPPORTED/,
    );
    assert.deepEqual(app.host.session.claimed_input_ids, claimed);
    assert.deepEqual(app.store.all("MainPromptSnapshot"), before);
    assert.equal(app.store.all("ModelCall").length, 0);
    assert.equal(calls.length, 0);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
