import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type {
  AuthorizationRequest,
  DecisionRequest,
  Execution,
  Operation,
} from "../../../../src/pi_secretary/src/contracts.ts";
import { guidanceFor } from "../../../../src/pi_secretary/src/guidance.ts";
import { replyStream } from "../../../../src/pi_secretary/src/model.ts";
import { id } from "../../../../src/pi_secretary/src/store.ts";
import { authorizationActionable } from "../../../../src/pi_secretary/src/task-feedback.ts";
import { fixture, type Fixture } from "../../issue9/helpers.ts";
import { pending, operations, run, saved } from "../../issue129/b/helpers.ts";
import { checks } from "../a/samples.ts";

function approval(f: Fixture, op: Operation) {
  return f.app.store.get<AuthorizationRequest>(
    "AuthorizationRequest",
    op.authorization_id!,
  );
}
function approve(f: Fixture, a: AuthorizationRequest, remember?: object) {
  return f.client.command("authorizations/" + a.id + "/decision", {
    request_id: id(),
    expected_revision: String(a.revision),
    display_hash: a.display_hash,
    decision: "APPROVE",
    remember,
  });
}
function checkCancellation(f: Fixture, e: Execution, op: Operation) {
  const { store } = f.app;
  const latest = store.get<Operation>("Operation", op.id);
  const a = approval(f, op);
  const end = saved(f, e).e;
  assert.equal(end.state, "CANCELLED");
  assert.equal(end.cancel_requested, true);
  assert.equal(authorizationActionable(store, a.id), false);
  assert.equal(store.events("operation.dispatched").length, 0);
  assert.equal(latest.effect, "NOT_STARTED");
  assert.equal(latest.process, undefined);
  assert.equal(latest.receipt, null);
  assert.equal(a.state, "REVOKED");
  assert.equal(latest.state, "CANCELLED");
  const terminal = store.projectionFrames.find((t) =>
    t.log_records.some(
      (log) =>
        log.event_type === "execution.finished" &&
        log.scope.execution_id === e.id,
    ),
  )!;
  for (const record of [latest, a])
    assert(terminal.mutations.some((m) => m.object_id === record.id));
}
for (const name of ["bash", "write"] as const) {
  for (const timing of ["during wait transition", "after approval"] as const) {
    test(
      name +
        " cancellation " +
        timing +
        " closes unused approvals with no dispatch",
      () =>
        fixture(async (f) => {
          const { app } = f;
          const { e, root } = await pending(f, {
            task_mode: "strict",
            ...(timing === "after approval"
              ? { acceptance: ["report"], acceptance_checks: checks }
              : {}),
          });
          const s = app.scheduler;
          const set = s["setState"].bind(s);
          let captured: AuthorizationRequest | undefined;
          let running = false;
          s["setState"] = (...args) => {
            set(...args);
            if (args[0] === e.id && args[1] === "WAIT_AUTH") {
              captured = approval(f, operations(f, e)[0]);
              running = s.scopes.isRunning(e.id);
              if (timing === "during wait transition") s.cancel(e.id);
            }
          };
          const result = await run(f, e, (model) =>
            replyStream(
              [
                {
                  type: "toolCall",
                  id: id(),
                  name,
                  arguments:
                    name === "bash"
                      ? { command: "touch proof" }
                      : { path: "proof", content: "ok" },
                },
              ],
              model,
            ),
          );
          assert(running && captured);
          if (timing === "after approval") {
            assert.equal(result.state, "WAIT_AUTH");
            await approve(f, captured);
            assert.equal(operations(f, e)[0].state, "AUTHORIZED");
            s.cancel(e.id);
          }
          const [op] = operations(f, e);
          checkCancellation(f, e, op);
          assert.equal(
            (
              await f.client.query<{ counts: { authorizations: number } }>(
                "attention",
              )
            ).counts.authorizations,
            0,
          );
          await f.restart();
          const remember =
            name === "bash"
              ? { prefix_tokens: 1, expires_at: null }
              : { path_prefix: ".", expires_at: null };
          await assert.rejects(
            approve(f, captured, remember),
            /APPROVAL_CONFLICT/,
          );
          await assert.rejects(
            approve(f, approval(f, op), remember),
            /INVALID_TRANSITION/,
          );
          assert.equal(f.app.store.all("AuthorizationRule").length, 0);
          await f.app.scheduler.run(e.id);
          checkCancellation(f, e, op);
          assert(!fs.existsSync(path.join(root, "proof")));
        }),
    );
  }
}

test("PROGRAM approval is also unused at WAIT_AUTH cancellation", () =>
  fixture(async (f) => {
    const { app } = f;
    const program = app.scheduler.registerProgram(
      "src/pi_secretary/examples/report.mjs",
      "cancel before dispatch",
    );
    const { e } = await pending(f, {
      task_mode: "strict",
      programID: program.id,
    });
    app.scheduler.ready(e.id);
    await app.scheduler.run(e.id);
    const [op] = operations(f, e);
    assert.equal(op.action.action, "program.run");
    assert.equal(op.state, "WAIT_AUTH");
    app.scheduler.cancel(e.id);
    await f.restart();
    await f.app.scheduler.run(e.id);
    checkCancellation(f, e, op);
  }));

for (const stage of ["WAIT_DECISION", "READY"] as const)
  test(
    "cancel during " +
      stage +
      " before the worker detaches, preserve any answer",
    () =>
      fixture(async (f) => {
        const { app } = f;
        const { e } = await pending(f, { task_mode: "strict" });
        const feedback = app.scheduler.feedback.bind(app.scheduler);
        let observed = "";
        app.scheduler.feedback = (...args) => {
          const value = feedback(...args);
          if (args[0] === e.id && args[1] === "DECISION_REQUIRED") {
            if (stage === "READY") app.scheduler.answer(args[5]!, "ok");
            if (app.scheduler.scopes.isRunning(e.id))
              observed = app.store.get<Execution>("Execution", e.id).state;
            app.scheduler.cancel(e.id);
          }
          return value;
        };
        await run(f, e, (model) =>
          replyStream(
            [
              {
                type: "toolCall",
                id: id(),
                name: "request_decision",
                arguments: { question: "Select output?" },
              },
            ],
            model,
          ),
        );
        assert.equal(observed, stage);
        assert.equal(saved(f, e).e.state, "CANCELLED");
        assert.equal(
          app.store.all<DecisionRequest>("DecisionRequest")[0].state,
          stage === "READY" ? "ANSWERED" : "OBSOLETE",
        );
        assert.equal(app.store.events("operation.dispatched").length, 0);
      }),
  );

test("cancel closes superseded approval, preserving guidance proof and the adjacent execution", () =>
  fixture(async (f) => {
    const wait = async () => {
      const { e } = await pending(f, { task_mode: "strict" });
      await run(f, e, (model) =>
        replyStream(
          [
            {
              type: "toolCall",
              id: id(),
              name: "write",
              arguments: { path: "proof", content: "ok" },
            },
          ],
          model,
        ),
      );
      return { e, op: operations(f, e)[0] };
    };
    const first = await wait(),
      other = await wait();
    const sibling = approval(f, other.op);
    await approve(f, approval(f, first.op));
    const guidance = guidanceFor(f.app.store);
    guidance.master(
      f.app.host.sessionID,
      id(),
      id(),
      first.e.task_id,
      first.e.id,
      "Do not write",
    );
    assert(guidance.retire(first.e.id));
    const [retired] = operations(f, first.e);
    assert(guidance.isRetired(retired));
    assert.equal(approval(f, retired).state, "APPROVED");
    f.app.scheduler.cancel(first.e.id);
    await f.restart();
    assert.equal(saved(f, first.e).e.state, "CANCELLED");
    assert.deepEqual(operations(f, first.e), [retired]);
    assert.equal(approval(f, retired).state, "REVOKED");
    assert.deepEqual(approval(f, other.op), sibling);
    assert(authorizationActionable(f.app.store, sibling.id));
    assert.equal(f.app.store.events("operation.dispatched").length, 0);
  }));
