import test from "node:test";
import assert from "node:assert/strict";
import { scenario } from "./helpers.ts";
import { readLog } from "../../../src/pi_secretary/src/memory-search.ts";
import {
  replyStream,
  fixtureStream,
  fixtureModel,
} from "../../../src/pi_secretary/src/model.ts";
import { requestBudget } from "../../../src/pi_secretary/src/budget.ts";
import { base, id, now } from "../../../src/pi_secretary/src/store.ts";
import type { Input } from "../../../src/pi_secretary/src/contracts.ts";
import type { App } from "../../../src/pi_secretary/src/app.ts";

function original(app: App, body: string) {
  const input: Input = {
    schema_version: 1,
    record_type: "Input",
    ...base(),
    session_id: app.host.sessionID,
    dedupe_key: id(),
    producer: "MASTER",
    state: "HANDLED",
    payload: app.store.put(body, "text/plain"),
    loop_id: null,
    received_at: now(),
    feedback_id: null,
  };
  const event = app.store.event(
    "input.accepted",
    input,
    { session_id: input.session_id, task_id: null, execution_id: null },
    "MASTER_UI",
  );
  app.store.commit([input], [event]);
  return event;
}

test("S5: unconfigured search is explicit and the ordinary main loop still finishes", () =>
  scenario(
    undefined,
    async (app) => {
      app.host.accept("Search a past synthetic fact");
      await app.host.drain();
      assert.equal(app.host.session.state, "IDLE");
      const tool = app.store.logs.find(
        (e) => e.event_type === "main.tool.result",
      )!;
      assert(tool);
      assert.equal(
        JSON.parse(app.store.read<any>(tool.payload).result.content[0].text)
          .logs.status,
        "not_configured",
      );
    },
    (model, context, options) =>
      context.messages.at(-1)?.role === "user"
        ? replyStream(
            [
              {
                type: "toolCall",
                id: "search",
                name: "memory_search",
                arguments: { query: "杭州" },
              },
            ],
            model,
          )
        : fixtureStream(model, context, options),
  ));

test("S2: log reads stay bounded without PG, preserve Unicode and reject invalid ranges", () =>
  scenario(undefined, async (app) => {
    const event = original(app, "😀杭州".repeat(2000));
    const page = readLog(app.store, event.event_id, 1, 3);
    assert("body" in page);
    assert.equal(page.body, "杭州😀");
    assert.equal(page.next_offset, 4);
    assert.throws(
      () => readLog(app.store, event.event_id, -1),
      /INVALID_LOG_SLICE/,
    );
    assert.throws(
      () => readLog(app.store, event.event_id, 0, 4001),
      /INVALID_LOG_SLICE/,
    );
    assert.throws(
      () => readLog(app.store, event.event_id, 6001),
      /INVALID_SOURCE_OFFSET/,
    );
    const missing = readLog(app.store, "missing");
    assert("status" in missing && missing.status === "missing_event");
    const unsupported = app.store.event(
      "synthetic.evidence",
      "private metadata",
    );
    app.store.commit([], [unsupported]);
    const suppressed = readLog(app.store, unsupported.event_id);
    assert(
      "status" in suppressed && suppressed.status === "unsupported_source",
    );
    assert(!("body" in suppressed) || suppressed.body === undefined);
    for (let n = 0; n < 30; n++)
      app.store.commit([], [app.store.event("synthetic.evidence", "row " + n)]);
    const recent = readLog(app.store);
    assert("events" in recent);
    assert.equal(recent.events!.length, 20);
    assert.equal(recent.truncated, true);
  }));

test("S2: actual Host source reads fit the remaining budget and preserve a complete continuation", () =>
  readWithPressure("receipt"));
test("S2: actual Host source reads shrink a Unicode page when a slice fits", () =>
  readWithPressure("slice"));
test("S2: actual Host source reads save the receipt and refuse an oversized continuation before dispatch", () =>
  readWithPressure("blocked"));

async function readWithPressure(mode: "receipt" | "slice" | "blocked") {
  const blocked = mode === "blocked";
  let eventID = "",
    requests = 0;
  await scenario(
    undefined,
    async (app) => {
      const event = original(app, "😀中".repeat(5000));
      eventID = event.event_id;
      // Offset Main prompt and tool growth in #129 and #127 respectively.
      // Layout 2 adds 707 units, including framing. Retain the original
      // padding as a control where even the receipt envelope cannot fit.
      // Reserve another 1 KiB only for a positive, sliced-page example.
      const padding = 24_000 - 4_679 - 2_242 - (blocked ? 0 : 707);
      app.host.accept(
        "Read evidence, then say done. " +
          "x".repeat(padding - (mode === "slice" ? 1024 : 0)),
      );
      await app.host.drain();
      assert.equal(
        app.host.session.state,
        blocked ? "CAPACITY_BLOCKED" : "IDLE",
        app.host.session.recovery_error ?? "",
      );
      const receipt = app.store.logs.find(
        (e) => e.event_type === "main.tool.result",
      )!;
      assert(receipt);
      const page = JSON.parse(
        app.store.read<any>(receipt.payload).result.content[0].text,
      );
      assert.equal(page.truncated, true);
      if (mode === "slice") {
        assert(page.body && Array.from(page.body).length < 4000);
        assert.equal(
          page.body,
          Array.from("😀中".repeat(2000)).slice(0, page.next_offset).join(""),
        );
        assert.equal(page.next_offset, Array.from(page.body).length);
      } else {
        assert.equal(page.status, "tool_result_capacity");
      }
      assert.equal(page.continuation.source, "tool_result");
      assert.equal(page.continuation.offset, 0);
      const saved = app.store.eventById(page.continuation.event_id)!;
      assert.equal(saved.event_type, "main.memory.continuation");
      const captured = app.store.read<any>(saved.payload);
      assert(captured.sources.some((ref: any) => ref.id === eventID));
      const full = app.store.read<any>(captured.ref);
      assert.equal(full.event_id, eventID);
      assert.equal(full.body, "😀中".repeat(2000));
      assert.equal(full.next_offset, 4000);
      const refusals = app.store.events("model.capacity_blocked");
      if (blocked) {
        assert.equal(requests, 1);
        assert.equal(refusals.length, 1);
        const refusal = app.store.read<{
          sent: boolean;
          request_budget: ReturnType<typeof requestBudget>;
        }>(refusals[0].payload);
        assert.equal(refusal.sent, false);
        assert.equal(refusal.request_budget.usable_input_tokens, 54_067);
        assert(
          refusal.request_budget.estimated_tokens >
            refusal.request_budget.usable_input_tokens,
        );
      } else {
        assert.equal(requests, 2);
        assert.equal(refusals.length, 0);
      }
    },
    (model, context) => {
      const budget = requestBudget(model, context.messages);
      assert.equal(budget.effective_context_window, 65_536);
      assert(budget.estimated_tokens <= budget.usable_input_tokens);
      assert.equal(budget.usable_input_tokens, 54_067);
      assert.equal(budget.tool_reserve_tokens, 4096);
      if (requests === 0) {
        assert(budget.occupancy > (mode === "slice" ? 0.95 : 0.97));
        const withoutHeader = requestBudget(
          model,
          context.messages.filter((m) => !("secretary_memory_header" in m)),
        );
        assert.equal(
          budget.estimated_tokens - withoutHeader.estimated_tokens,
          707,
        );
      } else assert.equal(context.messages.at(-1)?.role, "toolResult");
      requests++;
      return replyStream(
        context.messages.at(-1)?.role === "user"
          ? [
              {
                type: "toolCall",
                id: "read",
                name: "memory_read",
                arguments: { source: "log", event_id: eventID, length: 4000 },
              },
            ]
          : [{ type: "text", text: "done" }],
        model,
      );
    },
    { ...fixtureModel, contextWindow: 65536 },
  );
}
