import test from "node:test";
import assert from "node:assert/strict";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type { RequestBudget } from "../../../src/pi_secretary/src/budget.ts";
import type {
  CompactionJob,
  Context,
  Input,
} from "../../../src/pi_secretary/src/contracts.ts";
import { setEnv } from "../issue189/a/helpers.ts";
import { readLog } from "../../../src/pi_secretary/src/memory-search.ts";
import { index, model, result, mainRequests } from "./hard-cap-support.ts";
import {
  countStream,
  memory,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";
import { apply, turn } from "../issue28/helpers.ts";
import { checkpoint, withdraw } from "./hard-cap-ordinary.ts";

function hardRefusal(app: App) {
  const { host, store } = app;
  const value = result(app);
  assert.equal(value.result, "UNATTAINED");
  assert(value.after.occupancy <= 1);
  assert.equal(value.sent, false);
  const token =
    "CAPACITY_BLOCKED: CONTEXT_HARD_LIMIT:" +
    store.events("context.hard_limit").at(-1)!.event_id;
  assert.equal(
    host.session.state,
    "CAPACITY_BLOCKED",
    host.session.recovery_error ?? "",
  );
  assert.equal(host.session.recovery_error, token);
  const tx = store.projectionFrames[value.considered_journal_sequence];
  const event = tx.log_records.find((e) => e.event_type === "host.blocked")!;
  assert.deepEqual(store.read(event.payload), { error: token });
  assert(
    tx.mutations.some(
      (r) => r.object_type === "Session" && r.object_id === host.sessionID,
    ),
  );
  assert.equal(store.events("model.capacity_blocked").length, 0);
  return token;
}

async function unchanged(app: App, token: string) {
  const { host, store } = app;
  const n = store.sequence;
  for (const revision of [undefined, host.session.revision]) {
    assert.equal((await host.resume(revision)).applied, false);
    await host.drain();
    host.maintainIfNeeded(false);
    await host.drain();
    assert.equal(host.session.recovery_error, token);
    assert.equal(host.session.state, "CAPACITY_BLOCKED");
    assert.equal(store.sequence, n);
  }
}

for (const state of ["ready", "behind", "unavailable"] as const)
  test(
    "P13 Main refuses only the pending hard cap with " + state + " search",
    async () => {
      const script = countStream({ main: () => textReply("ok") });
      await withApp(
        "p13-block-",
        script.stream,
        async (f) => {
          index(f.app, state);
          const current = "current " + "a".repeat(92000);
          const input = f.app.host.accept(current);
          await f.app.host.drain();
          const value = result(f.app);
          assert(
            value.before.occupancy >= 0.6 && value.before.occupancy < 0.8,
            String(value.before.occupancy),
          );
          assert.equal(value.job_id, null);
          assert.equal(value.loop_id, f.app.host.session.active_loop_id);
          assert.deepEqual(value.before, value.after);
          assert.equal(
            value.reasons.includes("SEARCH_LAG"),
            state === "behind",
          );
          assert.equal(
            value.reasons.includes("SEARCH_NOT_READY"),
            state === "unavailable",
          );
          const token = hardRefusal(f.app);
          const original = checkpoint(f.app);
          assert(
            JSON.stringify(original.slice(value.protected_from_index)).includes(
              current,
            ),
          );
          await unchanged(f.app, token);
          await f.restart();
          index(f.app, state);
          assert.equal(f.app.host.session.recovery_error, token);
          await f.app.host.drain();
          await unchanged(f.app, token);
          assert.deepEqual(checkpoint(f.app), original);
          assert.equal(
            f.app.store.events("context.hard_limit_intent").length,
            1,
          );
          assert.equal(f.app.store.all("ModelCall").length, 0);
          assert.equal(script.calls.length, 0);
          assert.equal(
            f.app.store.get<Input>("Input", input.id).state,
            "CLAIMED",
          );
          if (state === "ready") {
            f.app.host.model.contextWindow = 500000;
            await f.app.host.drain();
            assert.equal(result(f.app).result, "REACHED");
            assert.equal(
              f.app.host.session.state,
              "IDLE",
              f.app.host.session.recovery_error ?? "",
            );
            assert.equal(
              f.app.store.get<Input>("Input", input.id).state,
              "HANDLED",
            );
            assert.equal(script.counts.main, 1);
            assert(JSON.stringify(script.calls[0].messages).includes(current));
            await f.app.host.drain();
            assert.equal(script.counts.main, 1);
          }
        },
        { model: model() },
      );
    },
  );

test("P13 Main retains a genuine unsent overflow and the independent 35% miss", async () => {
  const script = countStream({ main: () => textReply("ok") });
  await withApp(
    "p13-overflow-",
    script.stream,
    async (f) => {
      const app = f.app;
      const { host, store } = app;
      const input = host.accept("k".repeat(200000));
      await host.drain();
      const value = result(app);
      assert.equal(value.result, "UNATTAINED");
      assert(value.after.estimated_tokens > value.after.usable_input_tokens);
      assert.equal(
        host.session.state,
        "CAPACITY_BLOCKED",
        host.session.recovery_error ?? "",
      );
      assert.match(host.session.recovery_error!, /CAPACITY_BLOCKED: input=/);
      assert(!host.session.recovery_error!.includes("CONTEXT_HARD_LIMIT"));
      const blocked = store.events("model.capacity_blocked");
      assert.equal(blocked.length, 1);
      const data = store.read<{ sent: boolean; request_budget: RequestBudget }>(
        blocked[0].payload,
      );
      assert.equal(data.sent, false);
      assert.deepEqual(data.request_budget, value.after);
      assert.equal(script.calls.length, 0);
      assert.equal(store.all("ModelCall").length, 0);
      const original = host.session.recovery_error!;
      await unchanged(app, original);
      const restarted = await f.restart();
      const next = restarted.host;
      assert.equal(next.session.recovery_error, original);
      await next.drain();
      await unchanged(restarted, original);
      assert(result(restarted).after.occupancy > 1);
      next.model.contextWindow = 500000;
      await next.drain();
      const partial = result(restarted);
      assert(partial.after.occupancy > 0.35 && partial.after.occupancy < 0.6);
      assert.equal(partial.result, "UNATTAINED");
      const token =
        "CAPACITY_BLOCKED: CONTEXT_HARD_LIMIT:" +
        restarted.store.events("context.hard_limit").at(-1)!.event_id;
      await unchanged(restarted, token);
      assert.equal(
        restarted.store.get<Input>("Input", input.id).state,
        "CLAIMED",
      );
      assert.equal(mainRequests(restarted).length, 0);
      assert.equal(script.calls.length, 0);
      next.model.contextWindow = 800000;
      await next.drain();
      assert.equal(
        next.session.state,
        "IDLE",
        next.session.recovery_error ?? "",
      );
      assert.equal(result(restarted).result, "REACHED");
      assert.equal(
        restarted.store.get<Input>("Input", input.id).state,
        "HANDLED",
      );
      assert.equal(script.counts.main, 1);
      assert.equal(
        restarted.store.events("context.hard_limit_intent").length,
        1,
      );
      assert.deepEqual(
        restarted.store.events("model.capacity_blocked"),
        blocked,
      );
    },
    { model: model() },
  );
});

for (const band of ["NORMAL", "FORCED"] as const)
  test(
    "P13 " +
      band +
      " pressure after a normal send preserves failed work and sends the measured request",
    async (t) => {
      setEnv(t, { SECRETARY_MAIN_REQUEST_OUTPUT_TOKENS: "8192" });
      const script = countStream({
        summary: () => textReply("invalid summary"),
        main: (_c, n) =>
          textReply(n === 1 && band === "FORCED" ? "R".repeat(51000) : "reply"),
      });
      await withApp(
        "p13-active-",
        script.stream,
        async (f) => {
          const { host, store } = f.app;
          index(f.app, "ready");
          const old = "historic original " + "x".repeat(61000);
          const first = host.accept(old);
          await host.drain();
          const accepted = store.inputAcceptedEventIDs(first.id)[0];
          const raw = checkpoint(f.app);
          const context = host.session.last_context_id!;
          const original = memory(f.app);
          const firstBudget = mainRequests(f.app)[0].request_budget!;
          assert(
            firstBudget.occupancy > 0.35 && firstBudget.occupancy < 0.6,
            String(firstBudget.occupancy),
          );
          assert.equal(store.events("context.hard_limit_intent").length, 0);
          assert.match(
            script.calls[0].system,
            /trimmed[\s\S]*Retrieve[\s\S]*memory_read source=tool_result[\s\S]*event_id/,
          );
          const current = "protected " + "c".repeat(20000);
          await turn(f.app, current);
          const data = result(f.app);
          assert.equal(data.result, "REACHED");
          assert.equal(data.cap_tokens, 62199);
          assert.equal(data.target_reached, false);
          assert.equal(host.memoryStatus().compaction_target_reached, false);
          const decision = store.events("context.maintenance_decision");
          assert.equal(decision.length, 1);
          assert.equal(
            store.read<{ band: string }>(decision[0].payload).band,
            band,
          );
          assert.equal(data.hard_inputs.length, 1);
          assert.equal(data.hard_inputs[0].input_id, first.id);
          assert.equal(data.hard_inputs[0].accepted_event_id, accepted);
          assert.equal(data.reply_event_ids.length, band === "FORCED" ? 1 : 0);
          assert.equal(store.events("context.compacted").length, 0);
          assert.equal(script.counts.main, 2);
          assert.equal(script.counts.summary, 1);
          const job = store
            .all<CompactionJob>("CompactionJob")
            .find((j) => j.mode === "WORKING_MEMORY")!;
          assert.equal(job.state, "FAILED");
          const status = host.memoryStatus();
          assert.equal(status.state, "FAILED");
          assert.equal(status.last_success_at, null);
          assert.deepEqual(status.errors, job.validation_errors);
          assert.equal(status.next_attempt_at, job.next_attempt_at);
          assert.equal(memory(f.app).last_job_id, original.last_job_id);
          assert.deepEqual(
            memory(f.app).input_projection_ref,
            original.input_projection_ref,
          );
          assert.equal(
            memory(f.app).covered_event_sequence,
            original.covered_event_sequence,
          );
          const request = mainRequests(f.app)[1];
          assert.deepEqual(request.request_budget, data.after);
          const sent = script.calls.filter((c) => c.role === "main")[1]
            .messages;
          assert.deepEqual(sent, store.read(request.raw_context));
          assert(JSON.stringify(sent).includes(current));
          assert(!JSON.stringify(sent).includes(old));
          assert.deepEqual(
            store.read(store.get<Context>("Context", context).raw_context),
            raw,
          );
          let body = "";
          while (body.length < old.length) {
            const page = readLog(store, accepted, body.length, 4000);
            assert("body" in page && page.body);
            body += page.body;
          }
          assert.equal(body, old);
          const view = host.previewContext();
          await f.restart();
          assert.deepEqual(f.app.host.previewContext(), view);
          assert.equal(f.app.host.memoryStatus().state, "FAILED");
          await turn(f.app, "later " + "z".repeat(12000));
          const last = mainRequests(f.app).at(-1)!.request_budget!;
          assert(
            last.occupancy > 0.35 && last.occupancy < 0.6,
            String(last.occupancy),
          );
          assert.equal(
            f.app.store.events("context.hard_limit_intent").length,
            1,
          );
          assert.equal(script.counts.main, 3);
          assert.equal(script.counts.summary, 1);
          assert(!JSON.stringify(f.app.host.previewContext()).includes(old));
        },
        { model: model() },
      );
    },
  );

test("P13 idle pressure survives ordinary shrink, Settings, restart and queued input until retrieval catches up", async () => {
  const script = countStream({
    main: (_c, n) => textReply(n === 1 ? "R".repeat(38000) : "done"),
  });
  await withApp(
    "p13-idle-",
    script.stream,
    async (f) => {
      const { host, store } = f.app;
      const old = "first original " + "h".repeat(54000);
      const input = host.accept(old);
      await host.drain();
      assert.equal(store.events("context.hard_limit_intent").length, 0);
      await host.compact();
      assert.equal(host.memoryStatus().state, "COMMITTED");
      const token = hardRefusal(f.app);
      const value = result(f.app);
      assert.equal(value.loop_id, null);
      assert(value.before.occupancy > 0.35 && value.before.occupancy < 0.6);
      const normal = store.events("context.compacted");
      assert.equal(normal.length, 1);
      const ordinary = store.read<{
        before: RequestBudget;
        after: RequestBudget;
      }>(normal[0].payload);
      assert(ordinary.before.occupancy >= 0.6);
      assert.deepEqual(value.before, ordinary.after);
      assert.equal(value.job_id, null);
      assert.equal(script.counts.main, 1);
      const queued = host.accept("queued original");
      await host.drain();
      assert.equal(store.get<Input>("Input", queued.id).state, "ACCEPTED");
      assert(
        !JSON.stringify(host.previewContext()).includes("queued original"),
      );
      await apply(f.app);
      assert.equal(host.session.state, "CAPACITY_BLOCKED");
      assert.equal(host.session.recovery_error, token);
      await host.drain();
      assert.equal(result(f.app).result, "UNATTAINED");
      assert.equal(result(f.app).settings_capacity_blocked, false);
      assert.equal(
        result(f.app).source_context_id,
        host.session.last_context_id,
      );
      await unchanged(f.app, token);
      await f.restart();
      const next = f.app.host;
      assert.equal(next.session.recovery_error, token);
      await next.drain();
      await unchanged(f.app, token);
      assert.equal(script.counts.main, 1);
      assert.equal(
        f.app.store.get<Input>("Input", queued.id).state,
        "ACCEPTED",
      );
      const counts = { ...script.counts };
      index(f.app, "ready");
      await next.drain();
      const recovery = result(f.app);
      assert.equal(recovery.result, "REACHED");
      assert.equal(recovery.loop_id, null);
      assert.deepEqual(
        recovery.hard_inputs.map((x) => x.input_id),
        [input.id],
      );
      assert.equal(f.app.store.events("context.hard_limit_intent").length, 1);
      assert.equal(
        next.session.state,
        "IDLE",
        next.session.recovery_error ?? "",
      );
      assert.equal(f.app.store.get<Input>("Input", queued.id).state, "HANDLED");
      assert.deepEqual(script.counts, { ...counts, main: 2 });
      assert(!JSON.stringify(next.previewContext()).includes(old));
      const expected = next.previewContext();
      assert.deepEqual((await f.restart()).host.previewContext(), expected);
    },
    { model: model() },
  );
});

test("P13 pending request one token above the cap waits, equality releases exactly once", async (t) => {
  setEnv(t, { SECRETARY_CONTEXT_SAFETY_TOKENS: "10000" });
  const script = countStream({ main: () => textReply("ok") });
  await withApp(
    "p13-threshold-",
    script.stream,
    async ({ app }) => {
      const { host, store } = app;
      host.accept("X".repeat(90000));
      await host.drain();
      const initial = result(app);
      const token = hardRefusal(app);
      const estimate = initial.after.estimated_tokens;
      for (const extra of [1, 0]) {
        const limit = Math.ceil(((estimate - extra) * 100) / 35);
        host.model.contextWindow =
          limit +
          initial.after.tool_reserve_tokens +
          initial.after.effective_output_tokens +
          initial.after.safety_margin_tokens;
        await host.drain();
        const value = result(app);
        assert.equal(value.after.estimated_tokens, estimate);
        assert.equal(value.cap_tokens, estimate - extra);
        assert.equal(value.result, extra ? "UNATTAINED" : "REACHED");
        assert.equal(value.target_reached, false);
        assert.equal(script.counts.main, 1 - extra);
        if (extra) await unchanged(app, token);
      }
      assert.equal(
        host.session.state,
        "IDLE",
        host.session.recovery_error ?? "",
      );
      assert.equal(store.events("context.hard_limit_intent").length, 1);
      assert.equal(store.events("context.hard_limit").length, 3);
      assert.equal(mainRequests(app).length, 1);
    },
    { model: model() },
  );
});

test("P13 partial retirement cannot consume the current turn or pass a failed cap", async () => {
  const script = countStream({
    main: () => textReply("old reply"),
    summary: () => textReply("invalid"),
  });
  await withApp(
    "p13-partial-",
    script.stream,
    async (f) => {
      const { host, store } = f.app;
      index(f.app, "ready");
      const first = host.accept("history " + "H".repeat(50000));
      await host.drain();
      const current = "protected " + "U".repeat(43000);
      const input = host.accept(current);
      await host.drain();
      const token = hardRefusal(f.app);
      const value = result(f.app);
      assert(value.after.estimated_tokens < value.before.estimated_tokens);
      assert.deepEqual(
        value.hard_inputs.map((i) => i.input_id),
        [first.id],
      );
      assert.equal(value.reply_event_ids.length, 1);
      assert(value.job_id);
      assert.equal(value.job_id, memory(f.app).context_compaction?.job_id);
      assert.equal(store.get<Input>("Input", input.id).state, "CLAIMED");
      assert.equal(script.counts.main, 1);
      const view = host.previewContext();
      assert(!JSON.stringify(view).includes("history HHH"));
      assert(JSON.stringify(view).includes(current));
      await unchanged(f.app, token);
      assert.deepEqual((await f.restart()).host.previewContext(), view);
      index(f.app, "ready");
      await f.app.host.drain();
      await unchanged(f.app, token);
      assert.equal(result(f.app).job_id, null);
      assert.equal(script.counts.main, 1);
      assert.equal(script.counts.summary, 1);
    },
    { model: model() },
  );
});

test("P13 authorized withdrawal rechecks the protected attachment before releasing the idle boundary", async () => {
  const script = countStream({ main: () => textReply("done") });
  await withApp(
    "p13-withdraw-",
    script.stream,
    async (f) => {
      const { host, store } = f.app;
      await withdraw(f, () => {
        const data = result(f.app);
        assert(data.loop_id && data.after.vision_profile_id);
        assert.equal(data.job_id, null);
        assert.equal(data.result, "UNATTAINED");
        return hardRefusal(f.app);
      });
      await host.drain();
      const outcome = result(f.app);
      assert.equal(outcome.loop_id, null);
      assert.equal(outcome.after.vision_profile_id, undefined);
      assert.equal(outcome.result, "REACHED");
      assert.equal(store.events("context.hard_limit").length, 2);
      assert.equal(store.events("context.hard_limit_intent").length, 1);
      assert.equal(
        host.session.state,
        "IDLE",
        host.session.recovery_error ?? "",
      );
      assert.equal(script.calls.length, 0);
      await f.restart();
      await turn(f.app, "follow up");
      assert.equal(script.counts.main, 1);
      assert(!JSON.stringify(script.calls).includes("abandoned caption"));
    },
    { model: { ...model(), input: ["text", "image"] } },
  );
});
