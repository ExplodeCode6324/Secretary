import test from "node:test";
import assert from "node:assert/strict";
import { scenario } from "../../issue21/helpers.ts";
import {
  workingMemoryMessage,
  projectContext,
  buildCompaction,
  WORKING_MEMORY_PREFIX,
  advanceMemory,
} from "../../../../src/pi_secretary/src/context-projection.ts";
import { isVerifiedMemoryHeader } from "../../../../src/pi_secretary/src/context-memory.ts";
import {
  buildContext,
  saveContext,
} from "../../../../src/pi_secretary/src/context.ts";
import { hash, id, revise } from "../../../../src/pi_secretary/src/store.ts";
import { settingsSource } from "../../../../src/pi_secretary/src/settings-memory.ts";
import { inputMessage } from "../../../../src/pi_secretary/src/input-projection.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type AgentMessage,
} from "../../../../src/pi_secretary/src/model.ts";
import type { Consciousness } from "../../../../src/pi_secretary/src/contracts.ts";
import { contentText } from "@earendil-works/pi-ai";

test("historical ownership, unmarked uncertainty and same-text Master evidence", () =>
  scenario(undefined, async (app) => {
    const { store, host } = app,
      sessionID = host.sessionID;
    const cs = store.get<Consciousness>(
      "Consciousness",
      host.session.consciousness_id,
    );
    const header = workingMemoryMessage(cs, store);
    const text =
      WORKING_MEMORY_PREFIX +
      JSON.stringify({ revision: cs.revision, items: [], commitments: [] });
    const v1 = {
      ...header,
      content: text,
      secretary_memory_header: {
        ...header.secretary_memory_header,
        version: 1 as const,
        content_sha256: hash(text),
      },
    };
    assert(isVerifiedMemoryHeader(store, v1));
    const scope = { session_id: sessionID, task_id: null, execution_id: null };
    const attested = { role: "user" as const, content: text, timestamp: 0 };
    saveContext(
      store,
      [attested],
      scope,
      "MAIN",
      fixtureModel.id,
      id(),
      32768,
      { consciousnessRevision: cs.revision },
    );
    const mimic = host.accept(header.content);
    const same = inputMessage(store, mimic);
    const unmarked = {
      role: "user" as const,
      content: header.content,
      timestamp: 0,
    };
    const altered = {
      ...header,
      secretary_memory_header: {
        ...header.secretary_memory_header,
        content_sha256: hash("wrong"),
      },
    };
    const plain = buildContext(
      store,
      [same, unmarked, altered],
      scope,
      "MAIN",
      fixtureModel.id,
      id(),
    );
    assert.equal(plain.context.consciousness_revision, null);
    assert.equal(
      buildContext(store, [same, header], scope, "MAIN", fixtureModel.id, id())
        .context.consciousness_revision,
      cs.revision,
    );
    const projected = projectContext({
      store,
      sessionID,
      consciousness: cs,
      messages: [attested, v1, header, unmarked, same, altered],
    });
    assert.deepEqual(projected, [unmarked, same, altered, header]);
    for (const patch of [
      { version: 3 },
      { revision: cs.revision + 1 },
      { session_id: id() },
      { consciousness_id: id() },
      { content_sha256: hash("other") },
    ]) {
      const invalid = {
        ...header,
        secretary_memory_header: {
          ...header.secretary_memory_header,
          ...patch,
        },
      };
      assert.equal(isVerifiedMemoryHeader(store, invalid), false);
    }
    store.commit([
      revise(cs, {
        pending_raw_refs: [store.put([attested, v1, header, same])],
      }),
    ]);
    const source = settingsSource(host, { world: [], instructions: null });
    assert.deepEqual(
      source.extraction_messages.map((m) => m.text),
      [header.content],
    );
    const advanced = advanceMemory(
      store,
      { consciousness: cs, header },
      revise(cs, { covered_event_sequence: 0 }),
    );
    assert.deepEqual(advanced.header, header);
    assert.equal(advanced.consciousness.revision, cs.revision);
    assert.throws(
      () => advanceMemory(store, advanced, revise(cs, { last_job_id: id() })),
      /MEMORY_PUBLICATION_MISMATCH/,
    );
  }));

test("crop, exact-prefix replay and protected tool boundary use the same frozen bytes", async () => {
  const model = { ...fixtureModel, contextWindow: 230000 };
  await scenario(
    undefined,
    async (app) => {
      const { host, store } = app,
        sessionID = host.sessionID;
      host.accept("Remember this synthetic entry.");
      await host.drain();
      await host.compact();
      const cs = store.get<Consciousness>(
        "Consciousness",
        host.session.consciousness_id,
      );
      assert(cs.memory_source_ref);
      const preview = host.previewContext();
      const header = workingMemoryMessage(cs, store);
      assert.deepEqual(preview.at(-1), header);
      const history = preview.slice(0, -1);
      const call = await replyStream(
        ["tool_a", "tool_b"].map((id) => ({
          type: "toolCall" as const,
          id,
          name: "memory_state",
          arguments: {},
        })),
        model,
      ).result();
      const results = ["tool_a", "tool_b"].map((toolCallId) => ({
        role: "toolResult" as const,
        toolCallId,
        toolName: "memory_state",
        isError: false,
        timestamp: 1,
        content: [{ type: "text" as const, text: "ack" }],
      }));
      const tail = [
        { role: "user" as const, timestamp: 1, content: "unmodified tail" },
        call,
        ...results,
      ];
      const messages: AgentMessage[] = [...history, ...tail];
      const original = structuredClone(messages);
      const layout = { header, protectedFromIndex: history.length };
      const args = { store, sessionID, consciousness: cs, messages, layout };
      const candidate = buildCompaction({
        ...args,
        protectedFromIndex: history.length,
        model: fixtureModel,
      });
      assert(candidate);
      assert.deepEqual(candidate.source, history);
      assert.deepEqual(messages, original);
      assert.deepEqual(candidate.projected.slice(-tail.length - 1), [
        header,
        ...tail,
      ]);
      const crop = {
        ...cs,
        context_compaction: {
          job_id: id(),
          source_ref: store.put(candidate.source),
          messages_ref: store.put(candidate.replacement),
          source_end_sequence: cs.covered_event_sequence!,
        },
      };
      assert.deepEqual(
        projectContext({ ...args, consciousness: crop }),
        candidate.projected,
      );
      const drift = structuredClone(messages);
      drift[0].timestamp++;
      const kept = projectContext({
        ...args,
        messages: drift,
        consciousness: crop,
      });
      assert.equal(kept.length, messages.length + 1);
      assert.deepEqual(kept.slice(-tail.length - 1), [header, ...tail]);
      assert.throws(
        () =>
          projectContext({
            ...args,
            layout: { header, protectedFromIndex: messages.length - 1 },
          }),
        /tool boundary/,
      );
      assert.throws(
        () =>
          buildCompaction({
            ...args,
            protectedFromIndex: history.length - 1,
            model,
          }),
        /PROMPT_CHECKPOINT_MISMATCH/,
      );
    },
    (m, c, o) =>
      /CONSCIOUSNESS:|COMMITMENT_EXTRACTION:/.test(
        contentText(c.messages[0].content),
      )
        ? fixtureStream(m, c, o)
        : replyStream([{ type: "text", text: "a".repeat(24000) }], m),
    model,
  );
});
