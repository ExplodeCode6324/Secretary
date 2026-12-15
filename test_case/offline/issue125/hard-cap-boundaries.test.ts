import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";
import {
  streamHooks,
  type RequestBudget,
} from "../../../src/pi_secretary/src/budget.ts";
import {
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import type {
  CompactionJob,
  Input,
  ObjectRef,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  countStream,
  openApp,
  roleOf,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";
import { turn } from "../issue28/helpers.ts";
import { index, mainRequests, model, result } from "./hard-cap-support.ts";

for (const fault of ["missing", "corrupt"] as const)
  test(
    "P13 recovery remains blocked with " +
      fault +
      " summary evidence under pressure",
    async () => {
      const script = countStream({ main: () => textReply("ok") });
      await withApp(
        "p13-integrity-",
        script.stream,
        async (f) => {
          const { host, store } = f.app;
          index(f.app, "ready");
          await turn(f.app, "historical " + "x".repeat(60000));
          const input = host.accept("current " + "u".repeat(20000));
          const commit = store.commit.bind(store);
          let saved: { file: string; bytes: Buffer } | undefined;
          store.commit = (records, events, receipt) => {
            commit(records, events, receipt);
            const job = records.find(
              (r): r is CompactionJob =>
                r.record_type === "CompactionJob" && r.state === "SUMMARIZING",
            );
            if (!job || saved) return;
            // Restrict the fault to this fixture's frozen evidence, leaving the
            // checkpoint and the active request intact.
            const file = path.join(store.dir, job.source_refs[1].path);
            saved = { file, bytes: fs.readFileSync(file) };
            if (fault === "missing") fs.unlinkSync(file);
            else fs.writeFileSync(file, Buffer.alloc(saved.bytes.length, 32));
          };
          try {
            await host.drain();
            assert(saved);
            assert.equal(store.events("context.hard_limit_intent").length, 1);
            assert.equal(
              host.session.state,
              "RECOVERY_BLOCKED",
              host.session.recovery_error ?? "",
            );
            const reason = host.session.recovery_error!;
            assert.match(
              reason,
              fault === "missing" ? /ENOENT/ : /CORRUPT_OBJECT/,
            );
            assert(!reason.includes("CONTEXT_HARD_LIMIT"));
            const errors = store
              .events("memory.maintenance.integrity_blocked")
              .map((e) => store.read<{ reason: string }>(e.payload).reason);
            assert(
              [...errors, ...host.memoryStatus().errors].some((s) =>
                s.includes("SUMMARY_SOURCE_INTEGRITY_BLOCKED"),
              ),
            );
            assert.equal(store.get<Input>("Input", input.id).state, "CLAIMED");
            const seq = store.sequence;
            host.maintainIfNeeded(false);
            await host.drain();
            await assert.rejects(host.compact(), /SESSION_RECOVERY_BLOCKED/);
            assert.equal(host.session.recovery_error, reason);
            assert.equal(store.sequence, seq);
          } finally {
            if (saved) fs.writeFileSync(saved.file, saved.bytes);
            store.commit = commit;
          }
          const original = host.session.recovery_error;
          const reopened = await f.restart();
          await reopened.host.drain();
          assert.equal(reopened.host.session.state, "RECOVERY_BLOCKED");
          assert.equal(reopened.host.session.recovery_error, original);
          assert.equal(reopened.store.events("context.hard_limit").length, 0);
          assert.equal(reopened.store.events("context.compacted").length, 0);
          assert.equal(
            reopened.store.events("model.capacity_blocked").length,
            0,
          );
          assert.equal(mainRequests(reopened).length, 1);
          assert.equal(script.calls.length, 1);
        },
        { model: model() },
      );
    },
  );

test("P13 Main invalidates the observed prefix at a hard cut and restart keeps no baseline", async (t) => {
  const snapshot = fs.mkdtempSync(path.join(os.tmpdir(), "p13-prefix-"));
  t.after(() => fs.rmSync(snapshot, { recursive: true, force: true }));
  let main = 0;
  const script = countStream({ summary: () => textReply("invalid") });
  const stream: StreamFn = async (m, c, o) => {
    if (roleOf(c.messages) !== "main") return script.stream(m, c, o);
    main++;
    // Exercise the real payload, independent usage parser and SDK agreement
    // with an in-memory fixture only. No fetch and no listening socket.
    await o!.onPayload!(
      { model: m.id, messages: c.messages, max_tokens: o!.maxTokens },
      m,
    );
    if (main !== 2) return replyStream(textReply("ok"), m);
    const usage = {
      prompt_tokens: 110000,
      completion_tokens: 10,
      total_tokens: 110010,
    };
    streamHooks
      .get(c)!
      .capture(
        new Response(
          "data: " + JSON.stringify({ usage }) + "\n\ndata: [DONE]\n\n",
        ),
      );
    const response = await replyStream(
      [{ type: "toolCall", id: "query", name: "memory_state", arguments: {} }],
      m,
    ).result();
    const answer = {
      ...response,
      usage: {
        ...response.usage,
        input: usage.prompt_tokens,
        output: usage.completion_tokens,
        totalTokens: usage.total_tokens,
      },
    };
    const events = createAssistantMessageEventStream();
    events.push({ type: "done", reason: "toolUse", message: answer });
    events.end(answer);
    return events;
  };
  const old = "historical " + "x".repeat(44000);
  let sent: string = "";
  await withApp(
    "p13-observed-",
    stream,
    async (f) => {
      index(f.app, "ready");
      const { store } = f.app;
      await turn(f.app, old);
      const commit = store.commit.bind(store);
      store.commit = (records, events = [], receipt) => {
        commit(records, events, receipt);
        if (events.some((e) => e.event_type === "context.hard_limit"))
          fs.cpSync(f.dir, snapshot, { recursive: true });
      };
      await turn(f.app, "new message " + "u".repeat(12000));
      const requests = mainRequests(f.app);
      assert.equal(main, 3);
      assert.equal(requests.length, 3);
      const data = result(f.app);
      assert.equal(data.before.count_source, "usage_derived_estimate");
      assert.equal(data.before.baseline_call_id, requests[1].call_id);
      assert(data.before.occupancy >= 0.6);
      assert.equal(data.hard_inputs.length, 1);
      assert.equal(data.result, "REACHED");
      assert.equal(data.after.count_source, "conservative_fallback");
      assert.equal(
        data.after.fallback_reason,
        "REQUEST_PREFIX_OR_CONFIGURATION_CHANGED",
      );
      assert.equal(data.after.baseline_call_id, undefined);
      assert.deepEqual(requests[2].request_budget, data.after);
      const wire = store.read<{
        call_id: string;
        payload_ref: ObjectRef;
        budget_override: RequestBudget;
      }>(store.events("model.payload").at(-1)!.payload);
      assert.equal(wire.call_id, requests[2].call_id);
      assert.equal(
        wire.budget_override.fallback_reason,
        data.after.fallback_reason,
      );
      assert.equal(wire.budget_override.count_source, "conservative_fallback");
      assert.equal(wire.budget_override.baseline_call_id, undefined);
      const payload = store.bytes(wire.payload_ref);
      assert.equal(
        wire.budget_override.estimated_tokens,
        payload.length + 256 + data.after.world_reserve_tokens!,
      );
      sent = JSON.stringify(store.read(requests[2].raw_context));
      assert.equal(
        JSON.stringify(JSON.parse(payload.toString()).messages),
        sent,
      );
      assert(!sent.includes(old));
    },
    { model: model() },
  );
  const reopened = await openApp(snapshot, stream, model());
  try {
    await reopened.host.drain();
    assert.equal(
      reopened.host.session.state,
      "IDLE",
      reopened.host.session.recovery_error ?? "",
    );
    assert.equal(main, 4);
    const recovered = mainRequests(reopened).at(-1)!;
    assert.equal(recovered.request_budget!.baseline_call_id, undefined);
    assert.equal(
      recovered.request_budget!.count_source,
      "conservative_fallback",
    );
    assert.equal(
      recovered.request_budget!.estimated_tokens,
      result(reopened).after.estimated_tokens,
    );
    assert.equal(
      JSON.stringify(reopened.store.read(recovered.raw_context)),
      sent,
    );
    assert.equal(reopened.store.events("context.hard_limit").length, 1);
  } finally {
    await reopened.close();
  }
});
