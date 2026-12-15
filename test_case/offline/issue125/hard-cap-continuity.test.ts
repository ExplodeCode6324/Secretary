import assert from "node:assert/strict";
import test from "node:test";
import {
  requestBudget,
  transcriptFingerprint,
} from "../../../src/pi_secretary/src/budget.ts";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { maintenanceControl } from "../../../src/pi_secretary/src/maintenance-control.ts";
import { proposalsForCycle } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import type {
  Context,
  CoreIdentity,
  Input,
  ModelCall,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { AgentMessage } from "../../../src/pi_secretary/src/model.ts";
import {
  countStream,
  cycles,
  memory,
  openApp,
  summaryReply,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";
import { turn } from "../issue28/helpers.ts";
import { checkpoint, ordinary } from "./hard-cap-ordinary.ts";
import { index, mainRequests, model, result } from "./hard-cap-support.ts";

test("P13 hard exit then ordinary cut on one checkpoint after real summary repair", async () => {
  const script = countStream({
    main: () => textReply("old reply " + "r".repeat(20000)),
    summary: () => textReply("invalid"),
  });
  await withApp(
    "p13-repair-",
    script.stream,
    async (f) => {
      const { host, store } = f.app;
      index(f.app, "ready");
      const old = "old input " + "i".repeat(63000);
      const first = host.accept(old);
      await host.drain();
      const raw = checkpoint(f.app);
      const context = host.session.last_context_id;
      const before = host.previewContext();
      const budget = requestBudget(host.model, before);
      const fingerprint = transcriptFingerprint(host.model, before, budget);
      const baseline = {
        callID: "fixture",
        promptTokens: 42000,
        transcript: fingerprint,
        fingerprint,
      };
      assert.equal(
        requestBudget(host.model, before, { baseline }).count_source,
        "usage_derived_estimate",
      );
      await host.compact();
      const data = result(f.app);
      assert.equal(data.result, "REACHED");
      assert.equal(data.target_reached, false);
      assert.deepEqual(
        data.hard_inputs.map((i) => i.input_id),
        [first.id],
      );
      assert.equal(data.reply_event_ids.length, 0);
      const hard = host.previewContext();
      const spent = requestBudget(host.model, hard, { baseline });
      assert.equal(
        spent.fallback_reason,
        "REQUEST_PREFIX_OR_CONFIGURATION_CHANGED",
      );
      assert.equal(spent.estimated_tokens, data.after.estimated_tokens);
      assert.equal(host.memoryStatus().state, "FAILED");
      assert.equal(store.events("context.compacted").length, 0);
      assert.deepEqual((await f.restart()).host.previewContext(), hard);
      script.script.summary = undefined;
      await f.app.host.compact();
      assert.equal(
        f.app.host.memoryStatus().state,
        "COMMITTED",
        f.app.host.memoryStatus().errors.join(","),
      );
      const owner = memory(f.app);
      assert(owner.last_job_id && owner.memory_source_ref);
      const rendered = ordinary(f.app, 94000);
      assert.equal(f.app.store.events("context.compacted").length, 1);
      assert.equal(f.app.host.session.last_context_id, context);
      assert.deepEqual(checkpoint(f.app), raw);
      assert.equal(memory(f.app).last_job_id, owner.last_job_id);
      assert.notEqual(memory(f.app).context_compaction?.job_id, data.job_id);
      assert(!JSON.stringify(rendered).includes(old));
      assert(!JSON.stringify(rendered).includes("old reply"));
      assert.deepEqual((await f.restart()).host.previewContext(), rendered);
      await turn(f.app, "continue after ordinary compaction");
      assert(
        !JSON.stringify(
          script.calls.filter((c) => c.role === "main").at(-1),
        ).includes(old),
      );
      assert.equal(f.app.store.events("context.hard_limit").length, 1);
      assert.equal(script.counts.main, 2);
    },
    { model: model() },
  );
});

test("P13 active tool continuation retains both result IDs and the frozen current suffix", async () => {
  const script = countStream({
    summary: () => textReply("invalid"),
    main: (_c, n) =>
      n === 2
        ? [
            { type: "text", text: "working " + "P".repeat(11000) },
            ...["read-a", "read-b"].map((id) => ({
              type: "toolCall" as const,
              id,
              name: "memory_state",
              arguments: { view: "authority" },
            })),
          ]
        : textReply("ok"),
  });
  await withApp(
    "p13-tools-",
    script.stream,
    async (f) => {
      const { host, store } = f.app;
      index(f.app, "ready");
      await turn(f.app, "old text " + "i".repeat(50000));
      await turn(f.app, "current " + "u".repeat(14000));
      const data = result(f.app);
      assert.equal(data.result, "REACHED");
      assert.equal(data.hard_inputs.length, 1);
      assert.deepEqual(data.continuation_event_ids, []);
      const checkpoint = store.get<Context>("Context", data.source_context_id);
      const current = store
        .read<AgentMessage[]>(checkpoint.raw_context)
        .slice(data.protected_from_index);
      const results = current.filter((m) => m.role === "toolResult");
      assert.deepEqual(
        results.map((r) => r.toolCallId),
        ["read-a", "read-b"],
      );
      assert(results.every((r) => !r.isError));
      const calls = script.calls.filter((c) => c.role === "main");
      assert.equal(calls.length, 3);
      // The SDK also sets optional properties to undefined. Compare exact
      // serialized bytes with the persisted checkpoint and request.
      assert.equal(
        JSON.stringify(calls[2].messages.slice(-current.length)),
        JSON.stringify(current),
      );
      assert.deepEqual(
        store
          .read<AgentMessage[]>(mainRequests(f.app).at(-1)!.raw_context)
          .slice(-current.length),
        current,
      );
      assert.deepEqual(mainRequests(f.app).at(-1)!.request_budget, data.after);
      const view = host.previewContext();
      assert.deepEqual((await f.restart()).host.previewContext(), view);
      await f.app.host.drain();
      assert.equal(script.counts.main, 3);
      assert.equal(f.app.store.events("context.hard_limit").length, 1);
    },
    { model: model() },
  );
});

test("P13 an unresolved proposal survives a hard cut until authorized disposition", async () => {
  const seed = "budget <= 300";
  const disputed = "budget <= 450";
  const item = (key?: string) =>
    summaryReply([
      {
        ...(key ? { item_id: key } : {}),
        tier: "ACTIVE",
        summary: "Dispatch budget",
        goals: [],
        constraints: key ? [seed, disputed] : [seed],
        decisions: [],
        open_questions: [],
        unfulfilled_commitments: [],
        task_refs: [],
        pending_owner: "MAIN",
      },
    ]);
  const script = countStream({
    main: (_c, n) => textReply(n === 2 ? "R".repeat(15000) : "ok"),
    summary: () => item(),
  });
  await withApp(
    "p13-proposal-",
    script.stream,
    async (f) => {
      const { host, store } = f.app;
      await turn(f.app, "Use " + seed);
      await host.compact();
      const key = memory(f.app).items[0].item_id;
      script.script.summary = () => item(key);
      const second = host.accept(
        "Example only " + disputed + " " + "p".repeat(44000),
      );
      await host.drain();
      await host.compact();
      const cycle = cycles(f.app).find(
        (c) => c.reason === "PROPOSAL_DISPOSITION_REQUIRED",
      );
      assert(cycle, JSON.stringify(cycles(f.app).map((c) => c.reason)));
      const proposal = proposalsForCycle(store, cycle)[0];
      const before = memory(f.app);
      index(f.app, "ready");
      await turn(f.app, "new input " + "u".repeat(19000));
      const data = result(f.app);
      assert(data.hard_inputs.some((i) => i.input_id === second.id));
      assert.equal(data.result, "REACHED");
      assert.equal(memory(f.app).last_job_id, before.last_job_id);
      assert.deepEqual(memory(f.app).items, before.items);
      const app = await f.restart();
      const pending = cycles(app).find((c) => c.id === cycle.id)!;
      assert.equal(pending.reason, "PROPOSAL_DISPOSITION_REQUIRED");
      assert.equal(pending.proof_ref, null);
      assert.deepEqual(proposalsForCycle(app.store, pending), [proposal]);
      maintenanceControl(
        app.store,
        app.host.model,
        app.host.sessionID,
        {
          kind: "local-owner",
          owner_id: app.store.all<CoreIdentity>("CoreIdentity")[0].owner_id,
        },
        "decline-candidate",
        {
          cycle_id: pending.id,
          expected_cycle_revision: pending.revision,
          expected_memory_revision: memory(app).revision,
          proposal_id: proposal.id,
          action: "reject",
          source_quote: disputed,
          note: "This was only an example.",
        },
      );
      const completed = cycles(app).find((c) => c.id === cycle.id)!;
      assert.equal(completed.state, "COMPLETE");
      assert(
        completed.completion_journal_sequence! >
          data.considered_journal_sequence,
      );
      assert(
        !JSON.stringify(app.host.previewContext()).includes("Example only"),
      );
    },
    { model: model() },
  );
});

// Capture completed transaction boundaries without killing a process or
// editing a journal. Each reopened copy contains only synthetic test data.
for (const boundary of ["intent", "publication", "saved"] as const)
  test(
    "P13 restart at " +
      boundary +
      " preserves the slot and never duplicates a reply",
    async (t) => {
      const snapshot = fs.mkdtempSync(path.join(os.tmpdir(), "p13-slot-"));
      t.after(() => fs.rmSync(snapshot, { recursive: true, force: true }));
      const script = countStream({
        main: () => textReply("ok"),
        summary: () => textReply("invalid"),
      });
      let inputID = "",
        copied = false;
      await withApp(
        "p13-slot-origin-",
        script.stream,
        async (f) => {
          const { host, store } = f.app;
          index(f.app, "ready");
          await turn(f.app, "old payload " + "x".repeat(61000));
          inputID = host.accept("active payload " + "u".repeat(20000)).id;
          const commit = store.commit.bind(store);
          store.commit = (records, events = [], receipt) => {
            commit(records, events, receipt);
            if (copied) return;
            const match =
              boundary === "saved"
                ? records.some(
                    (r) =>
                      r.record_type === "ModelCall" &&
                      (r as ModelCall).state === "RESPONSE_SAVED" &&
                      store.get<Context>("Context", (r as ModelCall).context_id)
                        .purpose === "MAIN",
                  )
                : events.some(
                    (e) =>
                      e.event_type ===
                      (boundary === "intent"
                        ? "context.hard_limit_intent"
                        : "context.hard_limit"),
                  );
            if (match) {
              fs.cpSync(f.dir, snapshot, { recursive: true });
              copied = true;
            }
          };
          await host.drain();
          assert(copied);
          assert.equal(
            host.session.state,
            "IDLE",
            host.session.recovery_error ?? "",
          );
          assert.equal(script.counts.main, 2);
        },
        { model: model() },
      );
      const replay = countStream({
        main: () => textReply("ok"),
        summary: () => textReply("invalid"),
      });
      const app = await openApp(snapshot, replay.stream, model());
      try {
        index(app, "ready");
        const { host, store } = app;
        const calls = mainRequests(app);
        const saved =
          boundary === "saved"
            ? store.get<ModelCall>("ModelCall", calls.at(-1)!.call_id)
            : null;
        assert.equal(calls.length, saved ? 2 : 1);
        assert.equal(
          store.events("context.hard_limit").length,
          boundary === "intent" ? 0 : 1,
        );
        assert.equal(store.get<Input>("Input", inputID).state, "CLAIMED");
        await host.drain();
        assert.equal(
          host.session.state,
          "IDLE",
          host.session.recovery_error ?? "",
        );
        await host.drain();
        assert.equal(store.get<Input>("Input", inputID).state, "HANDLED");
        assert.equal(store.events("context.hard_limit_intent").length, 1);
        assert.equal(store.events("context.hard_limit").length, 1);
        assert.equal(result(app).result, "REACHED");
        assert.equal(mainRequests(app).length, 2);
        assert.equal(replay.counts.main, saved ? 0 : 1);
        if (saved)
          assert.deepEqual(store.get<ModelCall>("ModelCall", saved.id), saved);
        assert(!JSON.stringify(host.previewContext()).includes("old payload"));
      } finally {
        await app.close();
      }
    },
  );
