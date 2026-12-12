import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalHeader,
  WORKING_MEMORY_PREFIX,
} from "../../../src/pi_secretary/src/context-projection.ts";
import {
  MEMORY_LIMITS,
  selectMemoryProjection,
} from "../../../src/pi_secretary/src/memory-state.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  countStream,
  itemCandidate,
  memory,
  textReply,
} from "../issue147/helpers/regression-harness.ts";
import { fixture, input } from "./helpers/wp4.ts";

const parse = (text: string) =>
  JSON.parse(text.slice(WORKING_MEMORY_PREFIX.length));

test("Main carries the wait boundary through a state read without changing the underlying terms", () =>
  fixture(async (app, script) => {
    const original =
      "Review notes once the file arrives. Never send the notes.";
    const event = await input(app, original);
    await app.host.compact();
    const item = itemCandidate({
      item_id: id(),
      state: "OPEN",
      revision: 1,
      progress: "WAITING",
      summary: "No review or sending before file arrival.",
      constraints: ["Never send the notes."],
      obligation_scope: original,
      residual_scope: "Review notes once the file arrives.",
      source_refs: [app.store.eventById(event)!.payload],
      source_event_ids: [event],
    });
    app.store.commit([revise(memory(app), selectMemoryProjection([item], []))]);
    const header = canonicalHeader(memory(app), app.store);
    const view = parse(header);
    assert.match(view.waiting_guidance, /independent restrictions in force/);
    assert.match(view.waiting_guidance, /promise or create a Task/);
    assert.match(view.waiting_guidance, /without asking again/);
    assert.match(view.waiting_guidance, /verify the original/);
    assert.deepEqual(view.items, [item]);
    const stream = countStream({
      main: (_, n) =>
        n === 1
          ? [
              {
                type: "toolCall",
                name: "memory_state",
                id: id(),
                arguments: { target_kind: "item", target_id: item.item_id },
              },
            ]
          : textReply("Fixture ends."),
    });
    script.ordinary = stream.stream;
    await input(app, "What is the starting condition?");
    const calls = stream.calls.filter((c) => c.role === "main");
    assert.equal(calls.length, 2);
    for (const call of calls)
      assert.equal(
        call.messages.filter(
          (m) => (m as { content: unknown }).content === header,
        ).length,
        1,
      );
    assert.deepEqual(memory(app).items, [item]);
    assert.equal(app.store.all("TaskPlan").length, 0);
  }));

test("only projected open waits receive optional guidance and the byte ceiling preserves the item", () =>
  fixture(async (app) => {
    const waiting = itemCandidate({
      state: "OPEN",
      progress: "WAITING",
      summary:
        "Permission to create a Task already granted. Wait for delivery.",
      constraints: ["Use the shared directory."],
    });
    const cs = memory(app);
    const render = (item: typeof waiting) =>
      canonicalHeader({ ...cs, ...selectMemoryProjection([item], []) });
    const header = render(waiting);
    const view = parse(header);
    assert.deepEqual(view.items, [waiting]);
    assert.match(view.waiting_guidance, /trigger alone/);
    for (const variant of [
      { progress: "PARTIAL" },
      { progress: "NONE" },
      { state: "CANCELLED" },
      { state: "COMPLETED" },
    ] as const) {
      const item = { ...waiting, ...variant };
      assert.equal(parse(render(item)).waiting_guidance, undefined);
    }
    const full = {
      ...waiting,
      summary:
        waiting.summary +
        "x".repeat(MEMORY_LIMITS.headerBytes - Buffer.byteLength(header) + 1),
    };
    const bounded = render(full);
    assert(Buffer.byteLength(bounded) <= MEMORY_LIMITS.headerBytes);
    assert.equal(parse(bounded).waiting_guidance, undefined);
    assert.deepEqual(parse(bounded).items, [full]);
    assert.equal(render(waiting), header);
  }));
