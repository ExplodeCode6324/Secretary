import assert from "node:assert/strict";
import test from "node:test";
import { requestBudget } from "../../../../src/pi_secretary/src/budget.ts";
import {
  buildCompaction,
  projectContext,
  workingMemoryMessage,
} from "../../../../src/pi_secretary/src/context-projection.ts";
import type { Consciousness } from "../../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  replyStream,
} from "../../../../src/pi_secretary/src/model.ts";
import { id } from "../../../../src/pi_secretary/src/store.ts";
import {
  countStream,
  textReply,
} from "../../issue147/helpers/regression-harness.ts";
import { scenario } from "../../issue21/helpers.ts";
import { setEnv } from "../a/helpers.ts";

test("crop estimate matches exact replay after a covered Input exits before a protected tool group", async (t) => {
  setEnv(t, { SECRETARY_RECENT_INPUT_MAX_COUNT: "0" });
  const stream = countStream({ main: () => textReply("a".repeat(24000)) });
  await scenario(
    undefined,
    async ({ store, host }) => {
      const marker = "covered input for exit";
      host.accept(marker);
      await host.drain();
      await host.compact();
      const cs = store.get<Consciousness>(
        "Consciousness",
        host.session.consciousness_id,
      );
      const header = workingMemoryMessage(cs, store);
      const history = host.previewContext().slice(0, -1);
      assert(JSON.stringify(history).includes(marker));
      const group = [
        await replyStream([
          { type: "toolCall", id: "read", name: "memory_state", arguments: {} },
        ]).result(),
        {
          role: "toolResult" as const,
          toolCallId: "read",
          toolName: "memory_state",
          isError: false,
          timestamp: 1,
          content: [{ type: "text" as const, text: "ok" }],
        },
      ];
      const messages = [...history, ...group];
      const build = (at: number) =>
        buildCompaction({
          store,
          sessionID: host.sessionID,
          consciousness: cs,
          messages,
          protectedFromIndex: at,
          layout: { header, protectedFromIndex: at },
          searchReady: true,
          model: fixtureModel,
        });
      assert.throws(() => build(history.length + 1), /tool boundary/);
      const candidate = build(history.length);
      assert(candidate?.inputProjectionRef);
      assert(!JSON.stringify(candidate.projected).includes(marker));
      assert.deepEqual(candidate.projected.slice(-3), [header, ...group]);
      const replay = projectContext({
        store,
        sessionID: host.sessionID,
        messages,
        layout: { header, protectedFromIndex: history.length },
        consciousness: {
          ...cs,
          input_projection_ref: candidate.inputProjectionRef,
          context_compaction: {
            job_id: id(),
            source_ref: store.put(candidate.source),
            messages_ref: store.put(candidate.replacement),
            source_end_sequence: cs.covered_event_sequence!,
          },
        },
      });
      assert.deepEqual(replay, candidate.projected);
      assert.deepEqual(
        requestBudget(fixtureModel, replay),
        requestBudget(fixtureModel, candidate.projected),
      );
    },
    stream.stream,
    { ...fixtureModel, contextWindow: 230000 },
  );
});
