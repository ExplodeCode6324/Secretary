import test from "node:test";
import assert from "node:assert/strict";
import {
  requestBudget,
  type RequestBudget,
} from "../../../src/pi_secretary/src/budget.ts";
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
import { checkpoint, withdraw, withPhoto } from "./hard-cap-ordinary.ts";

for (const band of ["NORMAL", "FORCED"] as const)
  test(
    "P13 fitting " +
      band +
      " request keeps all originals through failed maintenance",
    async () => {
      const script = countStream({
        summary: () => textReply("invalid"),
        main: () => textReply("ok"),
      });
      await withApp(
        "p13-fit-",
        script.stream,
        async (f) => {
          const { host, store } = f.app;
          index(f.app, "ready");
          const old = "old " + "x".repeat(57000);
          await turn(f.app, old);
          const first = mainRequests(f.app)[0].request_budget!;
          assert(first.occupancy > 0.35 && first.occupancy < 0.6);
          assert.equal(store.events("context.hard_limit_intent").length, 0);
          const current =
            "current " + "y".repeat(band === "NORMAL" ? 24000 : 63000);
          await turn(f.app, current);
          const value = result(f.app);
          assert.equal(value.basis, "MAIN_REQUEST");
          assert.equal(value.job_id, null);
          assert(value.before.occupancy >= 0.6 && value.before.occupancy <= 1);
          assert.equal(value.before.occupancy >= 0.8, band === "FORCED");
          assert(value.over_35_tokens > 0);
          const decisions = store.events("context.maintenance_decision");
          assert.equal(decisions.length, 1);
          assert.equal(
            store.read<{ band: string }>(decisions[0].payload).band,
            band,
          );
          assert.equal(host.memoryStatus().state, "FAILED");
          assert.equal(script.counts.summary, 1);
          const sent = script.calls.filter((c) => c.role === "main")[1];
          assert(JSON.stringify(sent.messages).includes(old));
          assert(JSON.stringify(sent.messages).includes(current));
          assert.deepEqual(mainRequests(f.app)[1].request_budget, value.after);
          assert.equal(store.events("model.capacity_blocked").length, 0);
          const view = host.previewContext();
          const next = await f.restart();
          await next.host.drain();
          assert.deepEqual(next.host.previewContext(), view);
          assert.equal(next.store.events("context.hard_limit").length, 1);
          assert.equal(script.counts.main, 2);
        },
        { model: model() },
      );
    },
  );

for (const pct of [30, 35])
  for (const extra of [0, 1])
    test(
      "P13 post-ordinary history at " +
        pct +
        "% + " +
        extra +
        " counts only remaining excess",
      async (t) => {
        setEnv(t, { SECRETARY_CONTEXT_SAFETY_TOKENS: "10000" });
        const script = countStream({
          main: () => textReply("r".repeat(95000)),
        });
        await withApp(
          "p13-band-",
          script.stream,
          async ({ app }) => {
            const { host, store } = app;
            index(app, "unavailable");
            await turn(app, "p".repeat(15000));
            await host.compact();
            assert.equal(host.memoryStatus().state, "COMMITTED");
            assert.equal(store.events("context.hard_limit").length, 0);
            // The offline index cannot authorize ordinary input retirement. Only
            // the completed reply can leave. Size the test window around that view.
            const retained = host
              .previewContext()
              .filter((m) => m.role !== "assistant");
            const budget = requestBudget(host.model, retained);
            host.model.contextWindow =
              Math.ceil(((budget.estimated_tokens - extra) * 100) / pct) +
              budget.tool_reserve_tokens +
              budget.safety_margin_tokens +
              budget.effective_output_tokens;
            await host.compact();
            const usage = result(app);
            assert.equal(usage.basis, "HISTORY");
            assert.equal(usage.job_id, null);
            const crops = store.events("context.compacted");
            assert.equal(crops.length, 1);
            const ordinary = store.read<{
              before: RequestBudget;
              after: RequestBudget;
            }>(crops[0].payload);
            assert(ordinary.before.occupancy >= 0.6);
            assert.deepEqual(usage.before, ordinary.after);
            assert.equal(
              usage.before.estimated_tokens -
                Math.floor((usage.before.usable_input_tokens * pct) / 100),
              extra,
            );
            assert.equal(usage.target_reached, pct === 30 && extra === 0);
            assert.equal(usage.hard_limit_reached, pct === 30 || extra === 0);
            assert.equal(usage.over_35_tokens, pct === 35 ? extra : 0);
            assert.equal(host.session.state, "IDLE");
            assert.equal(script.counts.main, 1);
            await turn(app, "proceed");
            assert.equal(script.counts.main, 2);
          },
          { model: { ...model(), contextWindow: 500000 } },
        );
      },
    );

test("P13 exact usable input sends and one more token keeps the genuine native refusal until recovery", async () => {
  let length = 0;
  const calibration = countStream({ main: () => textReply("ok") });
  // Measure fixed prompt, frozen carriers and tool overhead at the actual
  // Host boundary. Only the unescaped ASCII input length changes below.
  await withApp(
    "p13-fixed-",
    calibration.stream,
    async ({ app }) => {
      await turn(app, "x");
      const measured = mainRequests(app)[0].request_budget!;
      assert.equal(measured.count_method, "utf8_bytes_upper_estimate_v1");
      length = 1 + measured.usable_input_tokens - measured.estimated_tokens;
    },
    { model: model() },
  );
  for (const extra of [0, 1]) {
    const script = countStream({ main: () => textReply("ok") });
    await withApp(
      "p13-full-",
      script.stream,
      async (f) => {
        const { host, store } = f.app;
        const current = "x".repeat(length + extra);
        const input = host.accept(current);
        await host.drain();
        const value = result(f.app);
        assert.equal(value.basis, "MAIN_REQUEST");
        assert.equal(value.job_id, null);
        assert.equal(
          value.before.estimated_tokens - value.before.usable_input_tokens,
          extra,
        );
        assert.equal(store.events("context.hard_limit").length, 1);
        const blocked = store.events("model.capacity_blocked");
        assert.equal(blocked.length, extra);
        if (!extra) {
          assert.equal(host.session.state, "IDLE");
          assert.deepEqual(mainRequests(f.app)[0].request_budget, value.after);
          assert.equal(script.counts.main, 1);
          return;
        }
        assert.equal(host.session.state, "CAPACITY_BLOCKED");
        const reason = host.session.recovery_error!;
        assert.match(reason, /CAPACITY_BLOCKED: input=/);
        assert(!reason.includes("CONTEXT_HARD_LIMIT"));
        const data = store.read<{
          sent: boolean;
          request_budget: RequestBudget;
        }>(blocked[0].payload);
        assert.equal(data.sent, false);
        assert.deepEqual(data.request_budget, value.after);
        assert.equal(script.calls.length, 0);
        assert.equal(store.all("ModelCall").length, 0);
        const reopened = await f.restart();
        const next = reopened.host;
        assert.equal(next.session.recovery_error, reason);
        const seq = reopened.store.sequence;
        assert.equal((await next.resume(next.session.revision)).applied, false);
        await next.drain();
        assert.equal(reopened.store.sequence, seq);
        assert.equal(script.calls.length, 0);
        next.model.contextWindow = 500000;
        assert.equal((await next.resume()).applied, true);
        await next.drain();
        assert.equal(
          next.session.state,
          "IDLE",
          next.session.recovery_error ?? "",
        );
        assert.equal(
          reopened.store.get<Input>("Input", input.id).state,
          "HANDLED",
        );
        assert.equal(script.counts.main, 1);
        assert(JSON.stringify(script.calls[0].messages).includes(current));
        const actual = mainRequests(reopened)[0].request_budget!;
        assert(actual.occupancy > 0.35 && actual.occupancy < 0.6);
        assert.deepEqual(
          reopened.store.events("model.capacity_blocked"),
          blocked,
        );
      },
      { model: model() },
    );
  }
});

for (const search of ["ready", "behind", "unavailable"] as const)
  test(
    "P13 real overflow with " +
      search +
      " search preserves failed work and original Log access",
    async (t) => {
      setEnv(t, { SECRETARY_MAIN_REQUEST_OUTPUT_TOKENS: "8192" });
      const script = countStream({
        summary: () => textReply("invalid summary"),
        main: (_c, n) => textReply(n === 1 ? "R".repeat(99000) : "reply"),
      });
      await withApp(
        "p13-overflow-",
        script.stream,
        async (f) => {
          const { host, store } = f.app;
          index(f.app, search);
          const old = "historic original " + "x".repeat(61000);
          const first = host.accept(old);
          await host.drain();
          const accepted = store.inputAcceptedEventIDs(first.id)[0];
          const raw = checkpoint(f.app),
            context = host.session.last_context_id!;
          const original = memory(f.app);
          assert.equal(store.events("context.hard_limit_intent").length, 0);
          assert.match(
            script.calls[0].system,
            /trimmed[\s\S]*authorized Log[\s\S]*unavailable[\s\S]*memory_read[\s\S]*tool_result[\s\S]*event_id/i,
          );
          const current = "protected " + "c".repeat(20000);
          await turn(f.app, current);
          const data = result(f.app);
          assert.equal(data.result, "REACHED");
          assert.equal(data.cap_tokens, 62199);
          assert.equal(data.target_reached, false);
          assert.equal(host.memoryStatus().compaction_target_reached, false);
          if (search === "ready") {
            assert.equal(data.hard_inputs.length, 1);
            assert.equal(data.hard_inputs[0].input_id, first.id);
            assert.equal(data.hard_inputs[0].accepted_event_id, accepted);
            assert.equal(data.reply_event_ids.length, 1);
            assert.deepEqual(data.forced_groups, []);
          } else {
            assert.deepEqual(data.hard_inputs, []);
            assert.deepEqual(data.reply_event_ids, []);
            assert.deepEqual(
              data.forced_groups.map((g) => g.input_ids),
              [[first.id], []],
            );
            assert(
              data.forced_groups.every((g) => g.count === 1 && !g.unattributed),
            );
            if (search === "behind")
              assert(
                data.indexed_sequence !== null &&
                  data.indexed_sequence < data.considered_journal_sequence,
              );
            else assert.equal(data.indexed_sequence, null);
          }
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
          assert(last.occupancy > 0.35 && last.occupancy < 0.6);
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

test("P13 over-budget history retains originals until a real Main request", async () => {
  const script = countStream({
    summary: () => textReply("invalid"),
    main: (_c, n) => textReply(n === 1 ? "R".repeat(100000) : "done"),
  });
  await withApp(
    "p13-preview-",
    script.stream,
    async (f) => {
      const { host, store } = f.app;
      index(f.app, "ready");
      const old = "first " + "x".repeat(60000);
      await turn(f.app, old);
      const before = host.previewContext();
      await host.compact();
      const history = result(f.app);
      assert.equal(history.basis, "HISTORY");
      assert.equal(history.loop_id, null);
      assert(history.before.occupancy > 1);
      assert.equal(history.job_id, null);
      assert.equal(host.session.state, "IDLE");
      assert.deepEqual(host.previewContext(), before);
      await turn(f.app, "queued " + "u".repeat(40000));
      const active = result(f.app);
      assert(active.job_id);
      assert.equal(active.result, "UNATTAINED");
      assert(active.after.occupancy < 1);
      assert.deepEqual(
        mainRequests(f.app).at(-1)!.request_budget,
        active.after,
      );
      assert.equal(store.events("context.hard_limit").length, 2);
      assert.equal(script.counts.main, 2);
      assert.equal(script.counts.summary, 1);
      assert(!JSON.stringify(host.previewContext()).includes(old));
      script.script.summary = undefined;
      await apply(f.app);
      const view = host.previewContext();
      assert(!JSON.stringify(view).includes(old));
      assert.deepEqual((await f.restart()).host.previewContext(), view);
    },
    { model: model() },
  );
});

test("P13 attachment re-preparation uses one pressure decision for the identical request", async () => {
  const script = countStream({ main: () => textReply("ok") });
  await withApp(
    "p13-photo-",
    script.stream,
    async (f) => {
      const { host, store } = f.app;
      await withPhoto(f, 120000, async (input) => {
        await host.drain();
        assert.equal(
          host.session.state,
          "IDLE",
          host.session.recovery_error ?? "",
        );
        const data = result(f.app);
        assert(data.after.vision_profile_id && data.after.occupancy >= 0.8);
        assert.equal(data.job_id, null);
        assert.deepEqual(mainRequests(f.app)[0].request_budget, data.after);
        assert.equal(store.events("context.hard_limit").length, 1);
        assert.equal(store.get<Input>("Input", input.id).state, "HANDLED");
        assert.equal(script.counts.main, 1);
      });
    },
    { model: { ...model(), input: ["text", "image"] } },
  );
});

test("P13 authorized withdrawal clears genuine attachment overflow without hiding the original decision", async () => {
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
        assert(data.after.occupancy > 1);
        assert.match(host.session.recovery_error!, /CAPACITY_BLOCKED: input=/);
      });
      await host.drain();
      assert.equal(store.events("context.hard_limit").length, 1);
      assert.equal(host.session.state, "IDLE");
      assert.equal(script.calls.length, 0);
      await f.restart();
      await turn(f.app, "follow up");
      assert.equal(script.counts.main, 1);
      assert(!JSON.stringify(script.calls).includes("abandoned caption"));
    },
    { model: { ...model(), input: ["text", "image"] } },
  );
});

test("P13 forced retirement cannot erase a protected overflow or its original refusal", async () => {
  const script = countStream({
    main: () => textReply("done"),
    summary: () => textReply("invalid"),
  });
  await withApp(
    "p13-partial-",
    script.stream,
    async (f) => {
      const { host, store } = f.app;
      index(f.app, "unavailable");
      const old = host.accept("historic " + "x".repeat(22000));
      await host.drain();
      const current = "protected " + "u".repeat(160000);
      const input = host.accept(current);
      await host.drain();
      const data = result(f.app);
      assert.equal(data.result, "UNATTAINED");
      assert.deepEqual(
        data.forced_groups.flatMap((g) => g.input_ids),
        [old.id],
      );
      assert(data.before.estimated_tokens > data.after.estimated_tokens);
      assert(data.after.occupancy > 1);
      assert.equal(host.session.state, "CAPACITY_BLOCKED");
      const reason = host.session.recovery_error!;
      assert.match(reason, /CAPACITY_BLOCKED: input=/);
      const blocked = store.events("model.capacity_blocked");
      assert.equal(blocked.length, 1);
      const receipt = store.read<{
        sent: boolean;
        request_budget: RequestBudget;
      }>(blocked[0].payload);
      assert.equal(receipt.sent, false);
      assert.deepEqual(receipt.request_budget, data.after);
      assert.equal(script.counts.main, 1);
      const after = await f.restart();
      await after.host.drain();
      assert.equal(after.host.session.recovery_error, reason);
      assert.equal(after.store.get<Input>("Input", input.id).state, "CLAIMED");
      assert.equal(after.store.events("context.hard_limit").length, 1);
      assert.deepEqual(after.store.events("model.capacity_blocked"), blocked);
      assert.equal(script.counts.main, 1);
      const view = JSON.stringify(after.host.previewContext());
      assert(view.includes(current) && !view.includes("historic xxx"));
    },
    { model: model() },
  );
});
