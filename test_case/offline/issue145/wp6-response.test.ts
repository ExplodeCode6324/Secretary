import assert from "node:assert/strict";
import test from "node:test";
import { contentText } from "@earendil-works/pi-ai";
import {
  roleModel,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { streamBudgets } from "../../../src/pi_secretary/src/budget.ts";
import type { ModelCall } from "../../../src/pi_secretary/src/contracts.ts";
import { model } from "../../online/issue144/workload.ts";
import { fixture } from "../../online/issue145/wire.ts";
import { withApp } from "../issue147/helpers/regression-harness.ts";
import { input, reviews, schedule, tick, type Packet } from "./helpers/wp4.ts";

Object.assign(process.env, {
  SECRETARY_ALIGNMENT_PERIOD_SECONDS: "10",
  SECRETARY_MEMORY_UPDATE_SECONDS: "3600",
  SECRETARY_ALIGNMENT_CONTEXT_WINDOW: "65536",
  SECRETARY_ALIGNMENT_OUTPUT_TOKENS: "8192",
  SECRETARY_ALIGNMENT_REQUEST_OUTPUT_TOKENS: "4096",
  SECRETARY_ALIGNMENT_RETRY_REQUEST_OUTPUT_TOKENS: "8192",
});

function wire(replies: string[]) {
  const bodies: {
    role: string;
    max_tokens: number;
    thinking?: { type: string };
    reasoning_effort?: string;
    messages: unknown[];
    tools?: unknown[];
  }[] = [];
  // Use the real adapter with an in-memory SSE response and no outbound fetch.
  const base = roleModel(model, "fixture");
  const stream: StreamFn = (m, context, options) => {
    const role = streamBudgets.get(context)!.role!;
    return base.stream(m, context, {
      ...options,
      fetch: async (_url, init) => {
        bodies.push({ role, ...JSON.parse(String(init!.body)) });
        let sse = fixture("OK");
        if (role === "alignment") {
          const packet: Packet = JSON.parse(
            contentText(context.messages.at(-1)!.content),
          );
          const kind = replies.shift();
          const valid = JSON.stringify({
            assessments: packet.sources.map((s) => ({
              id: s.key,
              reason: "fixture",
              verdict: "clear",
            })),
            proposals: [],
          });
          sse = fixture(
            kind === "invalid" ? "{" : kind === "length" ? "" : valid,
          );
          if (kind === "length" || kind === "partial")
            sse = sse.replace(
              '"finish_reason":"stop"',
              '"finish_reason":"length"',
            );
        }
        return new Response(sse, {
          headers: { "Content-Type": "text/event-stream" },
        });
      },
    });
  };
  return {
    stream,
    bodies,
    reviews: () => bodies.filter((b) => b.role === "alignment"),
  };
}

test("confirmed truncation keeps the first wire, retries one frozen segment on restart with spare output and a fresh key", async () => {
  const w = wire(["length", "valid"]);
  await withApp(
    "issue145-response-",
    w.stream,
    async (f) => {
      await input(f.app, "Retain this evidence.");
      await tick(f.app);
      const first = reviews(f.app)[0];
      assert.equal(first.state, "STALE", first.last_error ?? "");
      assert.match(first.first_error!, /ALIGNMENT_RESPONSE_INCOMPLETE/);
      assert(
        first.result_ref && !first.candidate_ref && !first.publication_ref,
      );
      assert.equal(schedule(f.app).sweep_id, null);
      assert.equal(w.reviews().length, 1);
      const app = await f.restart();
      await tick(app);
      const rows = reviews(app);
      assert.deepEqual(rows[0], first);
      const second = rows[1];
      assert.equal(second.state, "NO_CHANGE", second.last_error ?? "");
      assert.equal(first.replaced_by, second.id);
      assert.equal(second.replaces_id, first.id);
      assert.deepEqual(second.due, first.due);
      assert.deepEqual(second.selection_ref, first.selection_ref);
      assert.deepEqual(second.read_ref, first.read_ref);
      const calls = rows.map((j) =>
        app.store.get<ModelCall>("ModelCall", j.call_id!),
      );
      assert.notEqual(calls[0].logical_key, calls[1].logical_key);
      assert.equal(
        app.store.read<{ stopReason: string }>(calls[0].response!).stopReason,
        "length",
      );
      assert.deepEqual(
        w.reviews().map((b) => b.max_tokens),
        [4096, 8192],
      );
      assert.deepEqual(w.reviews()[0].messages, w.reviews()[1].messages);
      assert(
        w
          .reviews()
          .every(
            (b) =>
              b.thinking?.type === "disabled" &&
              !b.reasoning_effort &&
              !b.tools?.length,
          ),
      );
      assert(
        w.bodies.some(
          (b) =>
            b.role === "main" &&
            b.thinking?.type === "enabled" &&
            b.reasoning_effort === "low",
        ),
      );
    },
    { model },
  );
});

test("even a parseable truncated response and alternating malformed replies cannot bypass the failure bound", async () => {
  const w = wire(["partial", "invalid", "length", "invalid"]);
  await withApp(
    "issue145-response-",
    w.stream,
    async ({ app }) => {
      await input(app, "Read this original.");
      for (let i = 0; i < 5; i++) await tick(app);
      assert.equal(schedule(app).sweep_id, null);
      assert.equal(w.reviews().length, 4);
      const blocked = reviews(app).at(-1)!;
      assert.equal(blocked.state, "FAILED");
      assert.equal(blocked.no_progress_count, 4);
      assert.equal(blocked.next_attempt_at, null);
      assert(reviews(app).every((j) => !j.candidate_ref && !j.publication_ref));
    },
    { model },
  );
});

test("a full input window limits retry growth without losing a source slice", async () => {
  const w = wire(["length", "valid"]);
  const prior = process.env.SECRETARY_ALIGNMENT_CONTEXT_WINDOW;
  process.env.SECRETARY_ALIGNMENT_CONTEXT_WINDOW = "16384";
  try {
    await withApp(
      "issue145-response-",
      w.stream,
      async ({ app }) => {
        await input(app, "霜".repeat(5000));
        await tick(app);
        await tick(app);
        const [first, second] = reviews(app);
        assert.equal(first.state, "STALE", first.last_error ?? "");
        assert.equal(second.state, "NO_CHANGE", second.last_error ?? "");
        const [a, b] = w.reviews();
        assert.deepEqual(a.messages, b.messages);
        assert.equal(a.max_tokens, 4096);
        assert(b.max_tokens >= 4096 && b.max_tokens < 7168);
        assert.equal(first.read_ref!.sha256, second.read_ref!.sha256);
        const packet = app.store.read<{ reads: { truncated: boolean }[] }>(
          second.read_ref!,
        );
        assert(packet.reads.some((r) => r.truncated));
      },
      { model },
    );
  } finally {
    process.env.SECRETARY_ALIGNMENT_CONTEXT_WINDOW = prior;
  }
});
