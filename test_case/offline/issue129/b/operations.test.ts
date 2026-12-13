import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fixture, type Fixture } from "../../issue9/helpers.ts";
import { approvalScope } from "../../helpers/approval-scope.ts";
import { id, revise } from "../../../../src/pi_secretary/src/store.ts";
import { replyStream } from "../../../../src/pi_secretary/src/model.ts";
import type {
  AuthorizationRequest,
  Execution,
  TaskMode,
} from "../../../../src/pi_secretary/src/contracts.ts";
import { TaskEvidence } from "../../../../src/pi_secretary/src/task-evidence.ts";
import { pending, run, submit, claim, saved, operations } from "./helpers.ts";

const simple = "printf OK";
function spec(command: string, stdout = "OK", timeout = 120) {
  return { kind: "operation_stdout" as const, command, stdout, timeout };
}
async function commandTask(
  f: Fixture,
  task_mode: TaskMode,
  check = spec(simple),
  options: {
    actual?: string;
    repeat?: boolean;
    foreign?: string;
    rule?: boolean;
  } = {},
) {
  const { e, root } = await pending(f, {
    task_mode,
    acceptance: ["output"],
    acceptance_checks: [{ id: "C1", coverage: "full", checks: [check] }],
  });
  if (options.rule)
    f.app.authorization.rule("shell.run", root, {
      command: check.command,
      timeout: check.timeout,
      cwd: root,
    });
  let n = 0;
  const end = await run(f, e, (m) => {
    if (++n <= (options.repeat ? 2 : 1))
      return replyStream(
        [
          {
            type: "toolCall",
            id: id(),
            name: "bash",
            arguments: {
              command: options.actual ?? check.command,
              timeout: check.timeout,
            },
          },
        ],
        m,
      );
    const pointer = options.foreign ?? operations(f, e).at(-1)?.id;
    return replyStream(
      n < 4
        ? [
            submit([
              {
                ...claim(1),
                pointers: [{ kind: "operation", operation_id: pointer! }],
              },
            ]),
          ]
        : [{ type: "text", text: "stop" }],
      m,
    );
  });
  return { e: end, root, check };
}
function decide(f: Fixture, e: Execution, decision: "APPROVE" | "REJECT") {
  const auth = f.app.store.get<AuthorizationRequest>(
    "AuthorizationRequest",
    e.waiting_request_ids[0],
  );
  return f.app.authorization.decide({
    record_type: "ApprovalCommand",
    schema_version: 1,
    authorization_id: auth.id,
    request_id: id(),
    expected_revision: auth.revision,
    display_hash: auth.display_hash,
    decision,
  });
}
function probe(f: Fixture, e: Execution, check: ReturnType<typeof spec>) {
  const seq = f.app.store.sequence;
  const value = new TaskEvidence(f.app.store, e).check(
    check,
    f.app.scheduler.proposalFor(e),
    { artifacts: [] },
    null,
  );
  assert.equal(f.app.store.sequence, seq);
  return value;
}

for (const mode of ["default", "strict"] as const) {
  test(
    "B8: " +
      mode +
      " authorized real bash binds immutable parameters and receipt across reopen, read errors invalidate only, no replay",
    () =>
      fixture(async (f) => {
        const { e, check } = await commandTask(f, mode);
        if (mode === "strict") {
          assert.equal(e.state, "WAIT_AUTH");
          assert.equal(probe(f, e, check).reason, "WAIT_AUTH");
          assert.equal(e.result_id, null);
          assert.equal(operations(f, e)[0].receipt, null);
          decide(f, e, "APPROVE");
          await f.app.scheduler.run(e.id);
        }
        const { rows, observe } = saved(f, e);
        const [op] = operations(f, e);
        assert.equal(op.state, "SUCCEEDED");
        assert.equal(rows[0].status, "VERIFIED", rows[0].reason);
        assert.deepEqual(rows[0].checks[0].evidence, {
          kind: "operation",
          operation_id: op.id,
          state: op.state,
          parameters_version: op.action.parameters_hash,
          content_version: op.receipt!.sha256,
          bytes: String(op.receipt!.bytes),
        });
        assert.equal(
          probe(f, e, { ...check, timeout: 1 }).reason,
          "OPERATION_NOT_FOUND",
        );
        assert.equal(observe()[0].status, "VERIFIED");
        assert.equal(
          f.app.store.all("AuthorizationRequest").length,
          mode === "strict" ? 1 : 0,
        );
        for (const ref of [op.action.parameters_ref, op.receipt!]) {
          const file = path.join(f.app.store.dir, ref.path);
          fs.renameSync(file, file + ".held");
          assert.equal(observe()[0].reason, "OBJECT_MISSING");
          fs.renameSync(file + ".held", file);
        }
        await f.restart();
        await f.app.scheduler.run(e.id);
        assert.equal(saved(f, e).observe()[0].status, "VERIFIED");
        assert.equal(operations(f, e).length, 1);
      }),
  );
  test(
    "B9: " +
      mode +
      " sandbox denies synthetic Store object access; exit failure is not verified delivery",
    () =>
      fixture(async (f) => {
        const ref = f.app.store.put("inaccessible", "text/plain");
        const { e } = await commandTask(
          f,
          mode,
          spec(
            "cat " + JSON.stringify(path.join(f.app.store.dir, ref.path)),
            "inaccessible",
          ),
        );
        if (mode === "strict") {
          decide(f, e, "APPROVE");
          await f.app.scheduler.run(e.id);
        }
        const { rows } = saved(f, e);
        assert.equal(rows[0].reason, "NONZERO_EXIT");
        const [op] = operations(f, e);
        assert.equal(
          f.app.store.read<{ stdout: string }>(op.receipt!).stdout,
          "",
        );
        assert.equal(rows[0].status, "UNMET");
      }),
  );
}

test("B10: strict rule, exact stdout and whitespace, cross-execution pointer, wrong command and ambiguous retries", () =>
  fixture(async (f) => {
    const first = await commandTask(f, "strict", spec(simple), { rule: true });
    assert.equal(saved(f, first.e).rows[0].status, "VERIFIED");
    const [op] = operations(f, first.e);
    assert(op.rule_id && !op.rule_id.startsWith("builtin:"));
    const second = await commandTask(f, "default", spec(simple), {
      foreign: op.id,
    });
    assert.equal(
      saved(f, second.e).rows[0].reason,
      "OPERATION_POINTER_CONFLICT",
    );
    const third = await commandTask(f, "default", spec(simple, "OK\n"));
    assert.equal(saved(f, third.e).rows[0].reason, "STDOUT_MISMATCH");
    const fourth = await commandTask(f, "default", spec(simple), {
      actual: "printf 'OK'",
    });
    assert.equal(saved(f, fourth.e).rows[0].reason, "OPERATION_NOT_FOUND");
    const repeated = await commandTask(
      f,
      "default",
      spec("if test -f once; then printf OK; else touch once; exit 2; fi"),
      { repeat: true },
    );
    assert.deepEqual(
      operations(f, repeated.e).map(
        (o) => f.app.store.read<{ exit_code: number }>(o.receipt!).exit_code,
      ),
      [2, 0],
    );
    assert.equal(saved(f, repeated.e).rows[0].reason, "AMBIGUOUS_OPERATION");
  }));

for (const decision of ["reject", "expire", "cancel"]) {
  test(
    "B11: strict " + decision + " triggers no dispatch, effect or success",
    () =>
      fixture(async (f) => {
        const { e, root } = await commandTask(
          f,
          "strict",
          spec("printf x > proof; printf OK"),
        );
        assert.equal(e.state, "WAIT_AUTH");
        if (decision === "cancel") f.app.scheduler.cancel(e.id);
        else {
          const grant = decide(
            f,
            e,
            decision === "reject" ? "REJECT" : "APPROVE",
          );
          if (decision === "expire")
            f.app.store.commit([
              revise(grant, { expires_at: new Date(0).toISOString() }),
            ]);
        }
        await f.app.scheduler.run(e.id);
        const { rows, result } = saved(f, e);
        assert.equal(rows[0].status, "NOT_VERIFIED");
        assert.equal(
          result.outcome,
          decision === "cancel" ? "CANCELLED" : "FAILED",
        );
        if (decision !== "cancel")
          assert.equal(
            rows[0].reason,
            decision === "reject"
              ? "AUTHORIZATION_DENIED"
              : "AUTHORIZATION_EXPIRED",
          );
        assert(!fs.existsSync(path.join(root, "proof")));
        assert.equal(f.app.store.events("operation.dispatched").length, 0);
        assert.equal(operations(f, e).length, 1);
      }),
  );
}
test("B12: default with an explicit ask scope honors the file gate, refuses false completion", () =>
  fixture(async (f) => {
    const { e, root } = await pending(f, {
      ...approvalScope(f.app),
      task_mode: "default",
      acceptance: ["file"],
      acceptance_checks: [
        {
          id: "C1",
          coverage: "full",
          checks: [{ kind: "text_contains", path: "proof", text: "done" }],
        },
      ],
    });
    const stopped = await run(f, e, (model) =>
      replyStream(
        [
          {
            type: "toolCall",
            id: id(),
            name: "write",
            arguments: { path: "proof", content: "done" },
          },
        ],
        model,
      ),
    );
    assert.equal(stopped.state, "WAIT_AUTH");
    decide(f, stopped, "REJECT");
    await f.app.scheduler.run(e.id);
    assert.equal(saved(f, e).rows[0].reason, "ARTIFACT_NOT_DELIVERED");
    assert(!fs.existsSync(path.join(root, "proof")));
  }));

for (const [reason, command, timeout] of [
  ["COMMAND_TIMEOUT", "sleep 10", 0.4],
  ["OUTPUT_TRUNCATED", "yes x | head -c 4200000", 15],
  ["RESULT_UNKNOWN", "kill -TERM $$", 5],
] as const) {
  test(
    "B13: " +
      reason +
      " remains non-passing even after manual effect resolution, restart and repeated runs",
    () =>
      fixture(async (f) => {
        const { e, root, check } = await commandTask(
          f,
          "default",
          spec("printf x >> proof; " + command, "OK", timeout),
        );
        assert.equal(e.state, "RESULT_UNKNOWN");
        assert.equal(e.result_id, null);
        assert.equal(probe(f, e, check).reason, reason);
        await f.app.scheduler.run(e.id);
        await f.restart();
        await f.app.scheduler.run(e.id);
        assert.equal(
          f.app.store.get<Execution>("Execution", e.id).state,
          "RESULT_UNKNOWN",
        );
        const [op] = operations(f, e);
        assert.equal(op.effect, "UNKNOWN");
        assert.equal(operations(f, e).length, 1);
        assert.equal(f.app.store.all("TaskResult").length, 0);
        if (reason === "RESULT_UNKNOWN") f.app.scheduler.cancel(e.id);
        f.app.authorization.resolve(
          op.id,
          op.revision,
          "APPLIED",
          "Observed proof marker only",
        );
        f.app.scheduler.settleUnknownExecution(e.id);
        const { result, rows, observe } = saved(f, e);
        assert.equal(
          result.outcome,
          reason === "RESULT_UNKNOWN" ? "CANCELLED" : "FAILED",
        );
        assert.equal(rows[0].status, "NOT_VERIFIED");
        assert.equal(rows[0].reason, reason);
        assert.equal(observe()[0].reason, reason);
        assert.equal(fs.readFileSync(path.join(root, "proof"), "utf8"), "x");
        assert.equal(operations(f, e).length, 1);
        assert.equal(f.app.store.events("operation.dispatched").length, 1);
      }),
  );
}
