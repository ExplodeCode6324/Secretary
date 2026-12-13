import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import test from "node:test";
import type {
  AuthorizationRequest,
  Execution,
  Feedback,
  Operation,
  TaskMode,
  TaskPlan,
} from "../../../../src/pi_secretary/src/contracts.ts";
import { guidanceFor } from "../../../../src/pi_secretary/src/guidance.ts";
import {
  replyStream,
  type StreamFn,
} from "../../../../src/pi_secretary/src/model.ts";
import { hash, id, revise } from "../../../../src/pi_secretary/src/store.ts";
import {
  rfcRead,
  rfcSearch,
  type RfcRequest,
} from "../../../../src/pi_secretary/src/rfc-request.ts";
import type { RfcTransport } from "../../../../src/pi_secretary/src/rfc-transport.ts";
import type { RfcReceipt } from "../../../../src/pi_secretary/src/rfc-receipt.ts";
import { fixture, type Fixture } from "../../issue9/helpers.ts";
import {
  claim,
  operations,
  pending,
  run,
  saved,
  submit,
} from "../../issue129/b/helpers.ts";
import {
  checks,
  fixtureTransport,
  hit,
  html,
  original,
  query,
  searchJson,
} from "../a/samples.ts";

const search = rfcSearch(query),
  read = rfcRead(query, hit.hit_id);
const call = (name: string, args = {}) => ({
  type: "toolCall" as const,
  id: id(),
  name,
  arguments: args,
});
const find = () =>
  call("rfc_read", { hit_id: hit.hit_id, find: "too many requests" });
const lookup = () => call("rfc_search");
const current = (f: Fixture, e: Execution) =>
  f.app.store.get<Execution>("Execution", e.id);
function decide(
  f: Fixture,
  e: Execution,
  decision: "REJECT" | "APPROVE" | "REVOKE" = "APPROVE",
) {
  const auth = f.app.store.get<AuthorizationRequest>(
    "AuthorizationRequest",
    current(f, e).waiting_request_ids[0],
  );
  return f.app.authorization.decide({
    record_type: "ApprovalCommand",
    schema_version: 1,
    request_id: id(),
    authorization_id: auth.id,
    expected_revision: auth.revision,
    display_hash: auth.display_hash,
    decision,
  });
}
function finish(f: Fixture, e: Execution) {
  const op = operations(f, e).find((o) => o.action.action === "rfc.read")!;
  return submit([
    { ...claim(1), pointers: [{ kind: "operation", operation_id: op.id }] },
  ]);
}
const fail = () => submit([{ ...claim(1), met: false }], [], "FAILED");

async function setup(
  f: Fixture,
  task_mode: TaskMode = "default",
  transport: RfcTransport = fixtureTransport(),
  research = true,
) {
  const { e, root } = await pending(f, {
    task_mode,
    acceptance: ["Find wording"],
    ...(research ? { acceptance_checks: checks } : {}),
  });
  const requests: RfcRequest[] = [];
  const tools: string[][] = [];
  const results: string[] = [];
  const inputs: string[] = [];
  const counter: RfcTransport = async (req, signal) => {
    requests.push(req);
    return transport(req, signal);
  };
  let steps: (() => ReturnType<typeof call>)[] = [];
  const stream: StreamFn = (model, context) => {
    inputs.push(JSON.stringify(context.messages));
    tools.push(
      context.messages.flatMap((m) =>
        m.role === "system" ? (m.toolsAdded?.map((t) => t.name) ?? []) : [],
      ),
    );
    const m = context.messages.at(-1)!;
    if (m.role === "toolResult")
      results.push(
        m.content.map((c) => (c.type === "text" ? c.text : "")).join(""),
      );
    const next = steps.shift();
    return next
      ? replyStream([next()], model)
      : replyStream([{ type: "text", text: "stop" }], model);
  };
  const attach = () =>
    Object.assign(f.app.scheduler, { stream, rfcTransport: counter });
  attach();
  return {
    e,
    root,
    requests,
    tools,
    results,
    inputs,
    start: (...calls: typeof steps) => {
      steps = calls;
      return run(f, e, stream);
    },
    resume: async () => {
      await f.app.scheduler.run(e.id);
      return current(f, e);
    },
    reopen: async (journal?: Buffer) => {
      if (journal) {
        // Reconstruct the exact crash boundary in this disposable Store.
        await f.close();
        const filename = path.join(f.dir, "journal.jsonl");
        fs.renameSync(filename, filename + ".after");
        fs.writeFileSync(filename, journal, { flag: "wx", mode: 0o600 });
        await f.open();
      } else await f.restart();
      attach();
      return current(f, e);
    },
    counts: (...expected: RfcRequest[]) => {
      assert.deepEqual(requests, expected);
      const sent = f.app.store
        .executionEvents(e.id)
        .filter((ev) => ev.event_type === "operation.dispatched")
        .map((ev) => f.app.store.read<Operation>(ev.payload));
      assert.deepEqual(
        sent.map((o) => o.action.resource),
        expected.map((r) => r.resource),
      );
      for (const op of sent) {
        assert(op.attempt_id);
        assert.equal(op.process, undefined);
        assert.equal(op.scope.task_id, e.task_id);
        assert.equal(op.scope.execution_id, e.id);
      }
    },
  };
}

for (const mode of ["default", "strict"] as const)
  test(
    mode +
      " reuses authenticated evidence across calls and question/resume, without World or extra GETs",
    () =>
      fixture(async (f) => {
        const t = await setup(f, mode);
        const { e } = t;
        if (mode === "strict")
          for (const req of [search, read])
            f.app.authorization.rule(req.action, req.resource, req.parameters);
        const waiting = await t.start(
          lookup,
          lookup,
          find,
          () =>
            call("request_decision", {
              question: "Which excerpt length?",
              kind: "INFO_REQUIRED",
            }),
          () => call("rfc_read", { hit_id: hit.hit_id, offset: 0, length: 2 }),
          () => finish(f, e),
        );
        assert.equal(waiting.state, "WAIT_DECISION", JSON.stringify(t.results));
        t.counts(search, read);
        assert.deepEqual(
          t.results.slice(0, 2).map((r) => JSON.parse(r).hits),
          [[hit], [hit]],
        );
        // A search at a nonzero offset can reach EOF without ever
        // showing the prefix. A complete fetch does not close that gap.
        const tail = JSON.parse(t.results[2]);
        assert.equal(tail.text, [...original].slice(3).join(""));
        assert.equal(tail.offset, 3);
        assert.equal(tail.total, [...original].length);
        assert.equal(tail.next_offset, null);
        assert.equal(tail.truncated, false);
        assert.match(t.inputs[0], /Never claim a full reading/);
        assert.match(
          t.inputs[0],
          /same content_version covers \[0,total\) without gaps/,
        );
        assert.match(t.inputs[0], /Only returned text counts as read/);
        assert.doesNotMatch(t.inputs.at(-1)!, /é😀/);
        await t.reopen();
        f.app.scheduler.answer(
          waiting.waiting_request_ids[0],
          "Two characters",
        );
        assert.equal(
          (await t.resume()).state,
          "SUCCEEDED",
          JSON.stringify(t.results),
        );
        const prefix = JSON.parse(t.results.at(-1)!);
        assert.equal(prefix.text, "é😀");
        assert.equal(prefix.offset, 0);
        assert.equal(prefix.next_offset, 2);
        assert.equal(prefix.content_version, tail.content_version);
        assert(prefix.next_offset < tail.offset);
        for (const names of t.tools)
          assert.deepEqual(names, [
            "bash",
            "guidance_receipt",
            "read",
            "request_decision",
            "rfc_read",
            "rfc_search",
            "submit_result",
            "write",
          ]);
        const ops = operations(f, e);
        assert.equal(ops.length, 2);
        assert.equal(
          ops.every((o) => o.rule_id === "builtin:task-default-rfc"),
          mode === "default",
        );
        const receipt = f.app.store.read<RfcReceipt>(ops[1].receipt!);
        assert.equal(receipt.source, "EXTERNAL");
        assert.equal(receipt.search_operation_id, ops[0].id);
        assert.equal(receipt.raw_ref.sha256, hash(html));
        assert.equal(saved(f, e).rows[0].status, "VERIFIED");
        await t.reopen();
        assert.equal(saved(f, e).observe()[0].status, "VERIFIED");
        t.counts(search, read);
      }),
  );

test("strict holds both original attempts across reopens, shows exact parameters and consumes each grant once", () =>
  fixture(async (f) => {
    const t = await setup(f, "strict");
    const { e } = t;
    const waiting = await t.start(lookup, find, find, () => finish(f, e));
    assert.equal(waiting.state, "WAIT_AUTH");
    t.counts();
    for (const req of [search, read]) {
      const before = operations(f, e).at(-1)!;
      const aid = before.authorization_id!;
      const approval = await f.client.query<{
        display: { parameters: unknown };
        remember_context: unknown;
      }>(`authorizations/${aid}`);
      assert.deepEqual(approval.display.parameters, req.parameters);
      assert.equal(approval.remember_context, null);
      const opView = await f.client.query<{
        display: { parameters: { text: string } };
      }>(`operations/${before.id}`);
      assert.equal(
        opView.display.parameters.text,
        JSON.stringify(req.parameters),
      );
      assert.equal((await t.reopen()).state, "WAIT_AUTH");
      await t.resume();
      assert.equal(current(f, e).state, "WAIT_AUTH");
      decide(f, e);
      await t.reopen();
      const resumed = await t.resume();
      assert.equal(
        resumed.state,
        req === search ? "WAIT_AUTH" : "SUCCEEDED",
        JSON.stringify(t.results),
      );
      const after = f.app.store.get<Operation>("Operation", before.id);
      assert.equal(after.attempt_id, before.attempt_id);
      assert.equal(after.state, "SUCCEEDED");
      assert.equal(
        f.app.store.get<AuthorizationRequest>("AuthorizationRequest", aid)
          .state,
        "CONSUMED",
      );
    }
    t.counts(search, read);
    assert.equal(saved(f, e).rows[0].status, "VERIFIED");
  }));

test("legacy assignment has no RFC tools", () =>
  fixture(async (f) => {
    const t = await setup(f, "default", fixtureTransport(), false);
    await t.start(fail);
    assert.doesNotMatch(t.inputs[0], /Never claim a full reading/);
    assert.deepEqual(t.tools[0], [
      "bash",
      "guidance_receipt",
      "read",
      "request_decision",
      "submit_result",
      "write",
    ]);
    t.counts();
  }));

test("illegal URL, changed query, unissued or foreign hits, missing search and cross-execution reuse are refused", () =>
  fixture(async (f) => {
    const t = await setup(f);
    await t.start(
      () => call("rfc_search", { query: "secret" }),
      find,
      lookup,
      () => call("rfc_read", { hit_id: hit.hit_id, url: read.resource }),
      () => call("rfc_read", { hit_id: "rfc1" }),
      fail,
    );
    t.counts(search);
    assert.match(t.results[0], /Validation failed/);
    assert.match(t.results[1], /RFC_SEARCH_NOT_DELIVERED/);
    assert.match(t.results[3], /Validation failed/);
    assert.match(t.results[4], /RFC_HIT_NOT_FOUND/);
    const other = await setup(f);
    await other.start(find, fail);
    assert.match(other.results[0], /RFC_SEARCH_NOT_DELIVERED/);
    other.counts();
  }));

for (const decision of ["REJECT", "REVOKE", "EXPIRE", "CANCEL"] as const)
  test(
    "strict " +
      decision +
      " cannot dispatch under a broad URL, wrong hash or future rule",
    () =>
      fixture(async (f) => {
        const t = await setup(f, "strict");
        const a = f.app.authorization;
        a.rule(
          search.action,
          "https://datatracker.ietf.org/",
          search.parameters,
        );
        a.rule(search.action, search.resource, { query: "different" });
        a.rule(
          search.action,
          search.resource,
          search.parameters,
          undefined,
          null,
          new Date(Date.now() + 86_400_000).toISOString(),
        );
        assert.throws(
          () =>
            a.rule(search.action, search.resource, {}, { kind: "file-prefix" }),
          /INVALID_RULE_CONSTRAINTS/,
        );
        assert.equal((await t.start(lookup)).state, "WAIT_AUTH");
        if (decision === "CANCEL") f.app.scheduler.cancel(t.e.id);
        else if (decision === "REJECT") decide(f, t.e, "REJECT");
        else {
          const grant = decide(f, t.e);
          if (decision === "REVOKE") decide(f, t.e, "REVOKE");
          else
            f.app.store.commit([
              revise(grant, { expires_at: new Date(0).toISOString() }),
            ]);
        }
        await t.reopen();
        assert.equal(
          (await t.resume()).state,
          decision === "CANCEL" ? "CANCELLED" : "FAILED",
        );
        t.counts();
        const grant = f.app.store.all<AuthorizationRequest>(
          "AuthorizationRequest",
        )[0];
        assert.equal(
          grant.state,
          decision === "REJECT"
            ? "REJECTED"
            : decision === "EXPIRE"
              ? "EXPIRED"
              : "REVOKED",
        );
        saved(f, t.e);
      }),
  );

test("mode changes between prepare and dispatch demote the same operation to approval across reopen", () =>
  fixture(async (f) => {
    const t = await setup(f);
    const { e } = t;
    const auth = f.app.authorization;
    const dispatch = auth.dispatch.bind(auth);
    auth.dispatch = (op, extra) => {
      const p = f.app.store.get<TaskPlan>("TaskPlan", e.task_id);
      f.app.scheduler.setTaskMode(
        e.task_id,
        "strict",
        p.revision,
        null,
        f.app.host.sessionID,
      );
      return dispatch(op, extra);
    };
    assert.equal((await t.start(lookup, find, fail)).state, "WAIT_AUTH");
    t.counts();
    const before = operations(f, e)[0];
    await t.reopen();
    decide(f, e);
    assert.equal((await t.resume()).state, "WAIT_AUTH");
    const [after, next] = operations(f, e);
    assert.equal(after.id, before.id);
    assert.equal(next.rule_id, null);
    assert.equal(next.action.action, "rfc.read");
    decide(f, e, "REJECT");
    await t.resume();
    assert.equal(saved(f, e).e.state, "FAILED");
    t.counts(search);
  }));

test("new guidance retires the approved request without dispatch and blocks the next unacknowledged effect", () =>
  fixture(async (f) => {
    const t = await setup(f, "strict");
    const { e } = t;
    await t.start(lookup, lookup, fail);
    guidanceFor(f.app.store).master(
      f.app.host.sessionID,
      id(),
      id(),
      e.task_id,
      e.id,
      "Do not use external sources.",
    );
    decide(f, e);
    await t.reopen();
    const resumed = await t.resume();
    assert.equal(resumed.state, "FAILED");
    assert.equal(operations(f, e).length, 1);
    assert.equal(operations(f, e)[0].error, "SUPERSEDED_BY_GUIDANCE");
    assert.match(t.results.join(" "), /GUIDANCE_PENDING/);
    t.counts();
  }));

for (const mode of ["default", "strict"] as const)
  test(
    mode +
      " cancellation aborts the in-flight read and discards even a late 200",
    () =>
      fixture(async (f) => {
        let stopped = false;
        const t = await setup(f, mode, async (req, signal) => {
          if (req.action === "rfc.read") {
            f.app.scheduler.cancel(t.e.id);
            stopped = signal.aborted;
          }
          return fixtureTransport()(req, signal);
        });
        const { e } = t;
        if (mode === "strict")
          f.app.authorization.rule(
            search.action,
            search.resource,
            search.parameters,
          );
        let end = await t.start(lookup, find, fail);
        if (mode === "strict") {
          assert.equal(end.state, "WAIT_AUTH");
          decide(f, e);
          end = await t.resume();
        }
        assert(stopped);
        assert.equal(end.state, "CANCELLED");
        const [s, r] = operations(f, e);
        assert.equal(s.state, "SUCCEEDED");
        assert.equal(r.state, "FAILED");
        const receipt = f.app.store.read<RfcReceipt>(r.receipt!);
        assert.equal(receipt.status, "ABORTED");
        assert.equal(receipt.raw_ref.bytes, 0);
        assert(!("text_ref" in receipt));
        await t.reopen();
        assert.equal(saved(f, e).e.state, "CANCELLED");
        t.counts(search, read);
      }),
  );

for (const status of [
  "NO_HITS",
  "UNREACHABLE",
  "INVALID_PAGE",
  "TRUNCATED",
] as const)
  test(status + " preserves the original status and blocks repeats", () =>
    fixture(async (f) => {
      const t = await setup(f, "default", async (request, signal) => {
        if (status === "UNREACHABLE")
          throw Error("private transport internals");
        return fixtureTransport(
          status === "NO_HITS" ? searchJson([]) : searchJson(),
          status === "TRUNCATED" ? "x".repeat(512 * 1024 + 1) : "bogus 200",
        )(request, signal);
      });
      await t.start(lookup, lookup, find, find, fail);
      if (status === "NO_HITS" || status === "UNREACHABLE") t.counts(search);
      else t.counts(search, read);
      const op = operations(f, t.e).at(-1)!;
      const receipt = f.app.store.read<RfcReceipt>(op.receipt!);
      assert.equal(receipt.status, status);
      assert.equal(receipt.truncated, status === "TRUNCATED");
      if (status === "TRUNCATED")
        assert.equal(receipt.raw_ref.bytes, 512 * 1024);
      assert.equal(
        t.results.filter((result) =>
          result.includes('"status":"' + status + '"'),
        ).length,
        2,
      );
      assert.doesNotMatch(
        t.results.join(" "),
        /private transport internals|bogus 200/,
      );
      assert.equal(saved(f, t.e).e.state, "FAILED");
    }),
  );

for (const outcome of ["NOT_APPLIED", "APPLIED"] as const)
  test(
    "restart from durable DISPATCHED blocks until " +
      outcome +
      "; no replay or body from adjudication",
    () =>
      fixture(async (f) => {
        let journal: Buffer | undefined;
        const t = await setup(f, "default", async (req, signal) => {
          if (req.action === "rfc.read")
            journal = fs.readFileSync(path.join(f.dir, "journal.jsonl"));
          return fixtureTransport()(req, signal);
        });
        await t.start(lookup, find, fail);
        t.counts(search, read);
        assert(journal);
        const { e } = t;
        const blocked = await t.reopen(journal);
        const [prior, unknown] = operations(f, e);
        assert.equal(blocked.state, "RESULT_UNKNOWN");
        assert.deepEqual(blocked.unknown_operation_ids, [unknown.id]);
        assert.equal(unknown.state, "RESULT_UNKNOWN");
        assert.equal(unknown.process, undefined);
        assert.throws(
          () => f.app.authorization.finish(unknown.id, { status: "OK" }),
          /OPERATION_NOT_IN_FLIGHT/,
        );
        assert.equal(prior.state, "SUCCEEDED");
        assert.equal(f.app.scheduler.processStopped(e.id), true);
        await t.reopen();
        assert.equal((await t.resume()).state, "RESULT_UNKNOWN");
        assert.equal(
          f.app.store
            .all<Feedback>("Feedback")
            .filter((x) => x.kind === "UNKNOWN").length,
          1,
        );
        assert.throws(
          () =>
            f.app.authorization.prepare(
              unknown.scope,
              read.action,
              read.resource,
              read.parameters,
            ),
          /RELATED_EFFECT_UNKNOWN/,
        );
        await f.client.command(`operations/${unknown.id}/resolve`, {
          request_id: id(),
          outcome,
          note: "checked externally",
          expected_revision: String(unknown.revision),
        });
        const resolved = operations(f, e)[1];
        assert.equal(resolved.process, undefined);
        assert.equal(resolved.effect, outcome);
        assert.doesNotMatch(
          JSON.stringify(f.app.store.read(resolved.receipt!)),
          /text_ref|raw_ref/,
        );
        assert.throws(
          () =>
            f.app.authorization.prepare(
              unknown.scope,
              read.action,
              read.resource,
              read.parameters,
            ),
          /RFC_ALREADY_DISPATCHED/,
        );
        await t.reopen();
        assert.equal(saved(f, e).e.state, "FAILED");
        t.counts(search, read);
      }),
  );

test("boot between a durable prepare and WAIT_AUTH reuses the original operation and attempt", () =>
  fixture(async (f) => {
    const t = await setup(f, "strict");
    const auth = f.app.authorization;
    const prepare = auth.prepare.bind(auth);
    let journal: Buffer | undefined;
    auth.prepare = (...args) => {
      const op = prepare(...args);
      journal = fs.readFileSync(path.join(f.dir, "journal.jsonl"));
      return op;
    };
    await t.start(lookup, fail);
    const first = operations(f, t.e)[0];
    assert(journal);
    const waiting = await t.reopen(journal);
    assert.equal(waiting.state, "WAIT_AUTH");
    assert.deepEqual(waiting.waiting_request_ids, [first.authorization_id]);
    t.counts();
    decide(f, t.e);
    await t.resume();
    assert.equal(operations(f, t.e)[0].id, first.id);
    assert.equal(operations(f, t.e)[0].state, "SUCCEEDED");
    assert.equal(saved(f, t.e).e.state, "FAILED");
    t.counts(search);
  }));

test("revalidate prerequisites and attempt on approval resume", () =>
  fixture(async (f) => {
    for (const invalid of ["resource", "attempt"]) {
      const t = await setup(f, "strict");
      const waiting = await t.start(lookup, fail);
      decide(f, t.e);
      if (invalid === "resource") fs.unlinkSync(path.join(t.root, "gate"));
      else f.app.store.commit([revise(waiting, { attempt_id: id() })]);
      assert.equal((await t.resume()).state, "FAILED");
      t.counts();
      saved(f, t.e);
    }
  }));

test("a corrupted durable search response cannot authorize a read or refresh the search", () =>
  fixture(async (f) => {
    const t = await setup(f);
    await t.start(
      lookup,
      () => {
        const [op] = operations(f, t.e);
        const r = f.app.store.read<RfcReceipt>(op.receipt!);
        fs.writeFileSync(path.join(f.dir, r.raw_ref.path), "corrupt");
        return find();
      },
      lookup,
      fail,
    );
    assert.match(t.results[1], /CORRUPT/);
    assert.match(t.results[2], /CORRUPT/);
    t.counts(search);
  }));

test("a durable receipt fault stops the execution before other tools and remains UNKNOWN", () =>
  fixture(async (f) => {
    const t = await setup(f);
    const auth = f.app.authorization;
    const finish = auth.finish.bind(auth);
    auth.finish = (id, receipt, effect) => {
      if (effect === "APPLIED") throw Error("fixture receipt interruption");
      return finish(id, receipt, effect);
    };
    const end = await t.start(lookup, lookup, find, fail);
    assert.equal(end.state, "RESULT_UNKNOWN");
    assert.equal((await t.reopen()).state, "RESULT_UNKNOWN");
    assert.equal(operations(f, t.e).length, 1);
    t.counts(search);
  }));

test("restart after receipt commit replays the interrupted tool locally and continues to the page", () =>
  fixture(async (f) => {
    let journal: Buffer | undefined;
    const t = await setup(f);
    const auth = f.app.authorization;
    const finishOperation = auth.finish.bind(auth);
    auth.finish = (...args) => {
      const op = finishOperation(...args);
      journal = fs.readFileSync(path.join(f.dir, "journal.jsonl"));
      return op;
    };
    await t.start(lookup, fail);
    assert(journal);
    const before = operations(f, t.e)[0];
    const restored = await t.reopen(journal);
    assert.equal(restored.state, "READY");
    assert(restored.recovery_call_id);
    const end = await t.start(find, () => finish(f, t.e));
    assert.equal(end.state, "SUCCEEDED", JSON.stringify(t.results));
    assert.deepEqual(operations(f, t.e)[0], before);
    assert.equal(saved(f, t.e).rows[0].status, "VERIFIED");
    t.counts(search, read);
  }));

test("disable an exact rule before dispatch and never switch to a broader policy", () =>
  fixture(async (f) => {
    const t = await setup(f, "strict");
    const auth = f.app.authorization;
    const rule = auth.rule(search.action, search.resource, search.parameters);
    const dispatch = auth.dispatch.bind(auth);
    auth.dispatch = (...args) => {
      f.app.store.commit([revise(rule, { state: "DISABLED" })]);
      return dispatch(...args);
    };
    await t.start(lookup, lookup, fail);
    t.counts();
    assert.equal(operations(f, t.e).length, 1);
    assert.equal(operations(f, t.e)[0].error, "RULE_CHANGED");
    assert.equal(saved(f, t.e).e.state, "FAILED");
  }));
