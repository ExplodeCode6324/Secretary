import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { App } from "../../../../src/pi_secretary/src/app.ts";
import { fixtureStream } from "../../../../src/pi_secretary/src/model.ts";
import { buildContext } from "../../../../src/pi_secretary/src/context.ts";
import { requestBudget } from "../../../../src/pi_secretary/src/budget.ts";
import { durableStream } from "../../../../src/pi_secretary/src/transport.ts";
import { base, hash, id } from "../../../../src/pi_secretary/src/store.ts";
import type {
  Context,
  Execution,
  ModelCall,
  TaskResult,
} from "../../../../src/pi_secretary/src/contracts.ts";
import { scenario } from "../../issue21/helpers.ts";
import { calibration, context, model, setEnv } from "../a/helpers.ts";

for (const stage of ["PREPARED", "RESPONSE_SAVED", "legacy"]) {
  test(
    "scheduler recovers the exact Task slot after a process exit at " + stage,
    async (t) => {
      setEnv(t, calibration);
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "i189-task-"));
      t.after(() => {
        fs.rmSync(dir, { recursive: true, force: true });
      });
      const child = spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "test_case/offline/issue189/integration/task-interrupted.ts",
          dir,
          stage,
        ],
        { encoding: "utf8" },
      );
      assert.equal(child.status, 79, child.stderr);
      const sent: number[] = [];
      const app = await App.open(dir, {
        model,
        stream: (m, c, o) => {
          sent.push(o!.maxTokens!);
          return fixtureStream(m, c, o);
        },
      });
      try {
        const { store, scheduler } = app;
        const [execution] = store.all<Execution>("Execution");
        const [call] = store.all<ModelCall>("ModelCall");
        const ctx = store.get<Context>("Context", call.context_id);
        assert.equal(ctx.purpose, "TASK");
        assert.equal(ctx.execution_id, execution.id);
        assert.equal(execution.recovery_call_id, call.id);
        assert.equal(call.state, stage === "legacy" ? "PREPARED" : stage);
        const bytes = store.bytes(call.request);
        await scheduler.run(execution.id);
        const calls = store.all<ModelCall>("ModelCall");
        assert.equal(calls.length, 1);
        assert.equal(calls[0].id, call.id);
        assert.deepEqual(store.bytes(calls[0].request), bytes);
        assert.equal(calls[0].logical_key, call.logical_key);
        assert.deepEqual(sent, stage === "PREPARED" ? [6144] : []);
        const results = store.all<TaskResult>("TaskResult");
        assert.equal(results.length, 1);
        if (stage === "legacy") {
          assert.equal(ctx.request_budget?.generation_policy, undefined);
          assert.deepEqual(calls[0], call);
          assert.equal(results[0].outcome, "FAILED");
          assert.match(
            JSON.stringify(store.read(results[0].detail_ref!)),
            /BUDGET_MODEL_RECOVERY_IDENTITY_MISMATCH/,
          );
        } else {
          assert.equal(calls[0].state, "RESPONSE_SAVED");
          assert.equal(ctx.request_budget?.effective_output_tokens, 6144);
          assert.equal(ctx.request_budget?.usable_input_tokens, 84760);
          assert.equal(results[0].outcome, "SUCCEEDED");
        }
      } finally {
        await app.close();
      }
    },
  );
}

test("legacy summary/extraction business keys and explicit alignment resume cannot create new policy slots", async (t) => {
  setEnv(t, calibration);
  let sends = 0;
  await scenario(
    undefined,
    async (initial, reopen) => {
      const { store } = initial;
      const scope = {
        session_id: initial.host.sessionID,
        task_id: null,
        execution_id: null,
      };
      const rows = (["summary", "extraction", "alignment"] as const).map(
        (role) => {
          const purpose =
            role === "alignment"
              ? ("ALIGNMENT" as const)
              : ("COMPACTION" as const);
          const loop = id();
          const { generation_policy, ...budget } = requestBudget(
            model,
            context.messages,
            { role },
          );
          const { context: input } = buildContext(
            store,
            context.messages,
            scope,
            purpose,
            model.id,
            loop,
            model.contextWindow,
            {
              captureKind: "MODEL_REQUEST",
              budget: { ...budget, policy_id: hash("old") },
            },
          );
          const old: ModelCall = {
            ...base(input.call_id),
            schema_version: 1,
            record_type: "ModelCall",
            context_id: input.id,
            scope,
            logical_key: hash("old-" + role),
            state: "PREPARED",
            transport_attempt: 1,
            request: store.put(context),
            response: null,
            started_at: null,
            completed_at: null,
            error: null,
          };
          store.commit([input, old]);
          return { loop, purpose, role, old };
        },
      );
      const app = await reopen();
      const before = app.store.sequence;
      for (const { loop, purpose, role, old } of rows) {
        const resume = durableStream(
          app.store,
          app.host.stream,
          scope,
          loop,
          purpose,
          {
            role,
            requestKey: role === "alignment" ? loop : role + ":0:0:0",
            ...(role === "alignment" ? { resumeCallID: old.id } : {}),
          },
        );
        await assert.rejects(
          Promise.resolve(resume(model, context)),
          new RegExp("BUDGET_MODEL_RECOVERY_IDENTITY_MISMATCH:" + old.id),
        );
        assert.deepEqual(app.store.get("ModelCall", old.id), old);
      }
      assert.equal(sends, 0);
      assert.equal(app.store.sequence, before);
    },
    () => {
      sends++;
      throw Error("Unexpected send");
    },
    model,
  );
});
