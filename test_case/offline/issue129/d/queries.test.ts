import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import { fixture, type Fixture } from "../../issue9/helpers.ts";
import {
  base,
  hash,
  id,
  revise,
} from "../../../../src/pi_secretary/src/store.ts";
import {
  replyStream,
  type AgentTool,
} from "../../../../src/pi_secretary/src/model.ts";
import { validate } from "../../../../src/pi_secretary/src/api/protocol.ts";
import { BASE_SYSTEM } from "../../../../src/pi_secretary/src/instructions.ts";
import type {
  CriterionView,
  Execution as ExecutionView,
  ExecutionPage,
  TaskDetail,
} from "../../../../src/pi_secretary/src/api/contracts.ts";
import type {
  Execution,
  TaskPlan,
  TaskResult,
} from "../../../../src/pi_secretary/src/contracts.ts";
import {
  observeResult,
  observationBudget,
} from "../../../../src/pi_secretary/src/task-result-view.ts";
import {
  checks,
  claims,
  material,
  referenceChecks,
  referenceClaims,
  requirements,
} from "../a/samples.ts";
import {
  claim,
  operations,
  pending,
  run,
  saved,
  submit,
  submitOnly,
} from "../b/helpers.ts";

const report = "report.json",
  original = '{"total":42}';
const views = (f: Fixture, e: Execution) => {
  const { scheduler, host } = f.app;
  const task = scheduler.query(host.sessionID, e.task_id);
  const execution = scheduler.query(host.sessionID, null, e.id);
  assert("details" in task && task.details && "result" in task.details);
  assert("execution" in execution);
  assert.deepEqual(task.result, task.details.result);
  return { task, execution };
};
const api = async (f: Fixture, e: Execution) => {
  const task = await f.client.query<TaskDetail>("tasks/" + e.task_id);
  const execution = await f.client.query<ExecutionView>("executions/" + e.id);
  const page = await f.client.query<ExecutionPage>(
    "tasks/" + e.task_id + "/executions?limit=1",
  );
  validate("TaskDetail", task);
  validate("Execution", execution);
  validate("ExecutionPage", page);
  return { task, execution, page: page.items[0] };
};
async function tool(f: Fixture, name: string, args: object) {
  const t = (f.app.host as unknown as { tools: (loop: string) => AgentTool[] })
    .tools(id())
    .find((t) => t.name === name)!;
  return JSON.parse(
    contentText((await t.execute(id(), args as never)).content),
  );
}
const comparable = (rows: CriterionView[]) =>
  rows.map(({ observed_at, ...rest }) => {
    assert(Number.isFinite(Date.parse(observed_at)));
    if (rest.checked_at)
      assert(Date.parse(observed_at) >= Date.parse(rest.checked_at));
    return rest;
  });
async function compare(f: Fixture, e: Execution) {
  const { store } = f.app;
  const sequence = store.sequence;
  const { task, execution } = views(f, e);
  const rest = await api(f, e);
  const rows = execution.result!.criterion_results!;
  assert(rows.length);
  for (const surface of [task, ...Object.values(rest)]) {
    assert.deepEqual(
      comparable(surface.result!.criterion_results!),
      comparable(rows),
    );
    assert.equal(surface.result!.verified_by, "NOT_VERIFIED");
  }
  assert.equal(store.sequence, sequence);
  assert(!JSON.stringify(rows).includes(f.dir));
  assert(!JSON.stringify(rows).includes("objects/"));
  assert.equal(store.events("main.delivery").length, 0);
  return rows;
}
async function delivered(f: Fixture, scopeID?: string) {
  const { e, root } = await pending(f, {
    scopeID,
    acceptance: requirements,
    acceptance_checks: checks,
  });
  fs.writeFileSync(path.join(root, report), original);
  await run(f, e, submitOnly(claims, [report], "FAILED"));
  return { ...saved(f, e), file: path.join(root, report) };
}

test("D1 both Main tools, nested task detail and REST expose actual predicates, not a successful summary", () =>
  fixture(async (f) => {
    const { e, result } = await delivered(f);
    const before = f.app.store.sequence;
    const rows = await compare(f, e);
    assert.equal(f.app.store.sequence, before);
    assert.deepEqual(
      rows.map((r) => r.status),
      ["VERIFIED", "UNMET", "NOT_VERIFIED"],
    );
    assert.equal(rows[2].claim?.met, "MASTER_JUDGMENT");
    assert.deepEqual(rows[0].checks[0].predicate, checks[0].checks[0]);
    assert.equal(rows[0].checks[0].evidence?.content_version, hash(original));
    for (const args of [{ execution_id: e.id }, { task_id: e.task_id }]) {
      const value = await tool(f, "task_query", args);
      assert.deepEqual(
        comparable(value.result.criterion_results),
        comparable(rows),
      );
      if (value.details) assert.deepEqual(value.details.result, value.result);
    }
    assert.match(BASE_SYSTEM, /delivery_status/);
    assert.equal(f.app.store.events("main.delivery").length, 0);
    assert.deepEqual(f.app.store.get("Execution", e.id), e);
    assert.deepEqual(f.app.store.get("TaskResult", result.id), result);
  }));

test("D2 same-length rewrite, missing, hardlink, symlink and repaired workspace across reopen", () =>
  fixture(async (f) => {
    const { e, file } = await delivered(f);
    const invalid = async (reason: string) => {
      const rows = await compare(f, e);
      assert.deepEqual(
        rows.map((r) => r.status),
        ["NOT_VERIFIED", "UNMET", "NOT_VERIFIED"],
      );
      assert.equal(rows[0].reason, reason);
      assert.equal(rows[0].delivery_status, "VERIFIED");
      assert.equal(rows[0].checks[0].evidence?.content_version, hash(original));
      assert(rows[0].uncovered.includes("CHECK_1_" + reason));
    };
    fs.writeFileSync(file, '{"total":43}');
    await f.restart();
    await invalid("CURRENT_CONTENT_CHANGED");
    fs.unlinkSync(file);
    await invalid("CURRENT_ENOENT");
    fs.writeFileSync(file + ".other", original);
    fs.symlinkSync(file + ".other", file);
    await invalid("CURRENT_SYMLINK");
    fs.unlinkSync(file);
    fs.linkSync(file + ".other", file);
    await invalid("CURRENT_HARDLINK");
    fs.unlinkSync(file + ".other");
    assert.equal((await compare(f, e))[0].status, "VERIFIED");
  }));

test("D3 #127 source identity, UTF-8 span and partial coverage survive independent CAS or detail loss", () =>
  fixture(async (f) => {
    const { e, root } = await pending(f, {
      acceptance: ["quote and assess", "check total", "claim only"],
      acceptance_checks: [referenceChecks[0], { ...checks[0], id: "C2" }],
      materials: [material],
    });
    fs.writeFileSync(path.join(root, report), original);
    await run(
      f,
      e,
      submitOnly([referenceClaims[0], claim(2), claim(3)], [report]),
    );
    const { result } = saved(f, e);
    const { store, scheduler } = f.app;
    const source = path.join(
      store.dir,
      scheduler.proposalFor(e).source_context_refs![0].path,
    );
    const file = path.join(store.dir, result.artifacts[0].content.path);
    const detail = path.join(store.dir, result.detail_ref.path);
    const first = await compare(f, e);
    assert.deepEqual(
      first.map((r) => r.status),
      ["NOT_VERIFIED", "VERIFIED", "CLAIMED"],
    );
    assert(first[0].uncovered.includes("BEYOND_CHECKED_PREDICATES"));
    const evidence = first[0].checks[0].evidence;
    assert(evidence?.kind === "material");
    assert.equal(evidence.material, "M1");
    assert.equal(evidence.content_version, hash(material));
    assert.equal(
      Buffer.from(material).subarray(evidence.start, evidence.end).toString(),
      "alpha",
    );
    fs.renameSync(source, source + ".held");
    assert.deepEqual(
      (await compare(f, e)).map((r) => r.reason),
      ["OBJECT_MISSING", "ALL_CHECKS_PASSED", "EXECUTOR_CLAIM_ONLY"],
    );
    fs.renameSync(source + ".held", source);
    fs.writeFileSync(file, '{"total":44}');
    assert.deepEqual(
      (await compare(f, e)).map((r) => r.reason),
      ["PARTIAL_COVERAGE", "OBJECT_CORRUPT", "EXECUTOR_CLAIM_ONLY"],
    );
    fs.writeFileSync(file, original);
    fs.renameSync(detail, detail + ".held");
    const rows = await compare(f, e);
    assert(rows.every((r) => r.status === "NOT_VERIFIED" && r.claim === null));
    assert.equal(rows[1].checks[0].outcome, "PASS");
    const direct = views(f, e).execution;
    assert.equal(direct.detail, null);
    assert.equal(direct.detail_unavailable_reason, "OBJECT_MISSING");
    fs.renameSync(detail + ".held", detail);
  }));

test("D4 archived execution, old result and foreign session never disclose or mint receipts", () =>
  fixture(async (f) => {
    const { e, result } = await delivered(f);
    const { store, scheduler, host } = f.app;
    const { criterion_results: _, ...old } = result;
    const legacy: TaskResult = { ...old, ...base() };
    const historical = revise(e, { result_id: legacy.id });
    store.commit([legacy, historical]);
    const rows = await compare(f, e);
    assert(
      rows.every(
        (r) =>
          r.claim === null &&
          r.status === "NOT_VERIFIED" &&
          r.reason === "LEGACY_NO_EVIDENCE" &&
          !r.checked_at &&
          !r.delivery_status &&
          !r.checks.length,
      ),
    );
    assert.throws(() => scheduler.query(id(), null, e.id), /ACCESSIBLE/);
    store.commit([revise(historical, { retention_state: "RETIRED" })]);
    const exact = scheduler.query(host.sessionID, null, e.id);
    const latest = scheduler.query(host.sessionID, e.task_id);
    assert(
      "status" in exact && exact.status === "RETIRED" && !("result" in exact),
    );
    assert("details" in latest && latest.result === null);
    const retired = await api(f, e);
    for (const surface of Object.values(retired))
      assert.equal(surface.result, null);
    assert.equal(retired.execution.failure, null);
    assert.equal(retired.page.failure, null);
    const foreign = scheduler.propose("private", id(), id());
    scheduler.tick();
    await scheduler.idle();
    const other = store
      .all<Execution>("Execution")
      .find((item) => item.task_id === foreign.id)!;
    assert.throws(
      () => scheduler.query(host.sessionID, foreign.id),
      /ACCESSIBLE/,
    );
    assert.throws(
      () => scheduler.query(host.sessionID, null, other.id),
      /ACCESSIBLE/,
    );
    await assert.rejects(f.client.query("executions/" + other.id), /NOT_FOUND/);
    await assert.rejects(f.client.query("tasks/" + foreign.id), /NOT_FOUND/);
  }));

test("D5 only the frozen DIRECTORY root counts, cross-scope rebinding blocks hashing", () =>
  fixture(async (f) => {
    const root = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "query-scope-")),
    );
    try {
      const first = path.join(root, "first"),
        second = path.join(root, "second");
      fs.mkdirSync(first);
      fs.mkdirSync(second);
      const { scopes } = f.app.scheduler;
      const p = scopes.save({
        kind: "DIRECTORY",
        name: "first",
        root_path: first,
      });
      const { e, file } = await delivered(f, p.id);
      assert.equal((await compare(f, e))[0].status, "VERIFIED");
      scopes.save({ root_path: second }, p.id, p.revision);
      fs.writeFileSync(path.join(second, report), original);
      fs.writeFileSync(file, '{"total":43}');
      assert.equal((await compare(f, e))[0].reason, "CURRENT_CONTENT_CHANGED");
      fs.writeFileSync(file, original);
      scopes.save({ kind: "DIRECTORY", name: "second", root_path: first });
      assert.equal((await compare(f, e))[0].reason, "CURRENT_SCOPE_CONFLICT");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }));

for (const strict of [true, false])
  test(
    "D6 pending " +
      (strict ? "authorization" : "unknown timeout") +
      " reports the blocking Operation without finish or replay",
    () =>
      fixture(async (f) => {
        const command = strict ? "printf OK" : "printf x >> marker; sleep 10";
        const { e, root } = await pending(f, {
          task_mode: strict ? "strict" : "default",
          acceptance: ["command output"],
          acceptance_checks: [
            {
              id: "C1",
              coverage: "full",
              checks: [
                {
                  kind: "operation_stdout",
                  command,
                  stdout: "OK",
                  timeout: 0.5,
                },
              ],
            },
          ],
        });
        const end = await run(f, e, (m) =>
          replyStream(
            [
              {
                type: "toolCall",
                name: "bash",
                id: id(),
                arguments: { command, timeout: 0.5 },
              },
            ],
            m,
          ),
        );
        const state = strict ? "WAIT_AUTH" : "RESULT_UNKNOWN";
        assert.equal(end.state, state);
        const [op] = operations(f, e);
        const sequence = f.app.store.sequence;
        const { execution, task } = views(f, e);
        for (const surface of [
          execution,
          task,
          ...Object.values(await api(f, e)),
        ]) {
          assert.equal(surface.result, null);
          assert.equal(
            surface.waiting_kind,
            strict ? "AUTHORIZATION" : "UNKNOWN_EFFECT",
          );
          assert.deepEqual(surface.verification_blockers, [
            {
              operation_id: op.id,
              state,
              reason: strict ? "WAIT_AUTH" : "COMMAND_TIMEOUT",
            },
          ]);
        }
        assert.equal(f.app.store.sequence, sequence);
        assert.equal(operations(f, e).length, 1);
        assert.equal(f.app.store.all("TaskResult").length, 0);
        assert.equal(
          f.app.store.events("operation.dispatched").length,
          strict ? 0 : 1,
        );
        if (!strict)
          assert.equal(fs.readFileSync(path.join(root, "marker"), "utf8"), "x");
      }),
  );

test("D7 bounded workspace comparison charges repeated references once, marks excess separately", () =>
  fixture(async (f) => {
    const { e, root } = await pending(f, {
      acceptance: ["first", "same", "second"],
      acceptance_checks: [
        checks[0],
        { ...checks[0], id: "C2" },
        {
          id: "C3",
          coverage: "full",
          checks: [{ kind: "json_object", path: "b" }],
        },
      ],
    });
    for (const file of [report, "b"])
      fs.writeFileSync(path.join(root, file), original);
    const end = await run(
      f,
      e,
      submitOnly([claim(1), claim(2), claim(3)], [report, "b"]),
    );
    const budget = observationBudget(Buffer.byteLength(original));
    const { store } = f.app;
    const plan = store.get<TaskPlan>("TaskPlan", e.task_id);
    const rows = observeResult(store, plan, end, budget).result!
      .criterion_results!;
    assert.equal(budget.workspace.remaining, 0);
    assert.deepEqual(
      rows.map((r) => r.status),
      ["VERIFIED", "VERIFIED", "NOT_VERIFIED"],
    );
    assert.equal(rows[2].reason, "CURRENT_BYTE_LIMIT");
    assert.throws(
      () => observeResult(store, { ...plan, scope_id: id() }, end),
      /ACCESSIBLE/,
    );
    assert((await compare(f, e)).every((r) => r.status === "VERIFIED"));
  }));

test("D8 API counts whole omitted rows, Main preserves exact slices and rejects continuation after retirement", () =>
  fixture(async (f) => {
    const { e, root } = await pending(f, {
      acceptance: ["one", "two"],
      acceptance_checks: [checks[0]],
    });
    fs.writeFileSync(path.join(root, report), original);
    await run(
      f,
      e,
      submitOnly(
        [claim(1), { ...claim(2), evidence: "界".repeat(100000) }],
        [report],
      ),
    );
    const { e: end } = saved(f, e);
    const results = await api(f, e);
    for (const surface of Object.values(results)) {
      assert(
        Buffer.byteLength(
          JSON.stringify({ api_version: "1", data: surface }),
        ) <=
          256 * 1024,
      );
      assert.equal(surface.result!.criterion_results_omitted, 1);
      assert.equal(
        surface.result!.criterion_results_unavailable_reason,
        "RESPONSE_BYTE_LIMIT",
      );
      assert.deepEqual(
        surface.result!.criterion_results![0].checks[0].predicate,
        checks[0].checks[0],
      );
    }
    const originalLimit = process.env.SECRETARY_MAIN_INPUT_TOKENS;
    try {
      process.env.SECRETARY_MAIN_INPUT_TOKENS = "8192";
      const response = await tool(f, "task_query", { execution_id: e.id });
      assert.equal(response.status, "tool_result_capacity");
      assert(!response.result && !response.complete);
      const slice = await tool(f, "memory_read", response.continuation);
      assert(slice.captured_result && slice.next_offset);
      assert(slice.body.includes(e.id));
      process.env.SECRETARY_MAIN_INPUT_TOKENS = "1800";
      const nested = await tool(f, "memory_read", {
        ...response.continuation,
        offset: 10000,
        length: 4000,
      });
      assert(nested.continuation);
      f.app.store.commit([revise(end, { retention_state: "RETIRED" })]);
      for (const continuation of [response.continuation, nested.continuation])
        await assert.rejects(tool(f, "memory_read", continuation), /retired/);
    } finally {
      if (originalLimit === undefined)
        delete process.env.SECRETARY_MAIN_INPUT_TOKENS;
      else process.env.SECRETARY_MAIN_INPUT_TOKENS = originalLimit;
    }
  }));

test("D8b oversized execution history retries with intact rows and an exact cursor", () =>
  fixture(async (f) => {
    const { scheduler, store, host } = f.app;
    const p = scheduler.propose("Periodic quote", id(), host.sessionID, {
      interval: 3600,
      acceptance: ["Find the quote"],
      materials: [material],
      acceptance_checks: [{ ...referenceChecks[0], coverage: "full" }],
    });
    // Any two summaries alone exceed the envelope budget. Four items force
    // two consecutive reductions before the first execution can be returned.
    const summary = "界".repeat(46000);
    assert(Buffer.byteLength(summary) * 2 > 256 * 1024);
    for (let i = 0; i < 4; i++) {
      const submission = submit([referenceClaims[0]]);
      submission.arguments.summary = summary;
      Object.assign(scheduler, { stream: () => replyStream([submission]) });
      scheduler.tick(
        Date.parse(store.get<TaskPlan>("TaskPlan", p.id).next_due_at!),
      );
      await scheduler.idle();
    }
    const executions = store.all<Execution>("Execution");
    assert.equal(executions.length, 4);
    const sequence = store.sequence;
    const route = "tasks/" + p.id + "/executions?limit=4";
    let cursor: string | null = null;
    for (const [i, e] of executions.entries()) {
      const page: ExecutionPage = await f.client.query(
        route + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
      );
      validate("ExecutionPage", page);
      assert(
        Buffer.byteLength(JSON.stringify({ api_version: "1", data: page })) <=
          256 * 1024,
      );
      assert.deepEqual(
        page.items.map((item) => item.id),
        [e.id],
      );
      const result = page.items[0].result!;
      assert.equal(
        Buffer.byteLength(result.summary),
        Buffer.byteLength(summary),
      );
      assert.equal(result.criterion_results?.length, 1);
      assert.equal(result.criterion_results_omitted, undefined);
      assert.equal(result.criterion_results_unavailable_reason, undefined);
      const row = result.criterion_results![0];
      assert.equal(row.status, "VERIFIED");
      assert.equal(row.execution_id, e.id);
      assert.deepEqual(row.checks[0].predicate, referenceChecks[0].checks[0]);
      cursor = page.next_cursor;
      assert.equal(!!cursor, i < executions.length - 1);
    }
    assert.equal(store.sequence, sequence);
  }));

test("D9 paged history binds each execution to its own rules and time after a continuation", () =>
  fixture(async (f) => {
    const { e, file } = await delivered(f);
    const { scheduler, store, host } = f.app;
    fs.writeFileSync(file, '{"total":43}');
    scheduler.propose("change total", id(), host.sessionID, {
      reuse: e.task_id,
      parent: e.id,
      acceptance: ["new total"],
      acceptance_checks: [
        {
          id: "C1",
          coverage: "full",
          checks: [
            { kind: "json_equals", path: report, field: "total", value: 43 },
          ],
        },
      ],
    });
    Object.assign(scheduler, { stream: submitOnly([claim(1)], [report]) });
    scheduler.tick();
    await scheduler.idle();
    const newest = store.all<Execution>("Execution").at(-1)!;
    assert.notEqual(e.id, newest.id);
    const route = "tasks/" + e.task_id + "/executions?limit=1";
    const one = await f.client.query<ExecutionPage>(route);
    assert(one.next_cursor);
    const two = await f.client.query<ExecutionPage>(
      route + "&cursor=" + encodeURIComponent(one.next_cursor),
    );
    assert.equal(two.next_cursor, null);
    assert.equal(one.items[0].id, e.id);
    assert.equal(two.items[0].id, newest.id);
    assert.equal(
      one.items[0].result!.criterion_results![0].status,
      "NOT_VERIFIED",
    );
    const current = two.items[0].result!.criterion_results!;
    assert.equal(current.length, 1);
    assert.equal(current[0].status, "VERIFIED");
    assert.equal(current[0].requirement, "new total");
    const { task } = views(f, newest);
    assert.deepEqual(
      comparable(task.result!.criterion_results!),
      comparable(current),
    );
    assert.equal(
      (await tool(f, "task_query", { execution_id: e.id })).result
        .criterion_results[0].reason,
      "CURRENT_CONTENT_CHANGED",
    );
  }));

test("D10 changed wrong bytes cannot support a fresh verdict, independent missing delivery stays unmet", () =>
  fixture(async (f) => {
    const { e, root } = await pending(f, {
      acceptance: ["total", "total and file"],
      acceptance_checks: [
        checks[0],
        {
          id: "C2",
          coverage: "full",
          checks: [...checks[0].checks, ...checks[1].checks],
        },
      ],
    });
    const file = path.join(root, report);
    fs.writeFileSync(file, '{"total":41}');
    await run(f, e, submitOnly([claim(1), claim(2)], [report]));
    assert((await compare(f, e)).every((r) => r.status === "UNMET"));
    fs.writeFileSync(file, original);
    const rows = await compare(f, e);
    assert.equal(rows[0].status, "NOT_VERIFIED");
    assert.equal(rows[0].delivery_status, "UNMET");
    assert.equal(rows[1].status, "UNMET");
    assert.equal(rows[1].reason, "ARTIFACT_NOT_DELIVERED");
  }));

test("D11 operation predicate and receipt identify exact stdout only, missing receipt causes no rerun", () =>
  fixture(async (f) => {
    const check = referenceChecks[1].checks[0];
    assert(check.kind === "operation_stdout");
    const { e } = await pending(f, {
      acceptance: ["exact output"],
      acceptance_checks: [{ id: "C1", coverage: "full", checks: [check] }],
    });
    const finish = submitOnly([claim(1)]);
    let dispatched = false;
    await run(f, e, (m, c, o) => {
      if (dispatched) return finish(m, c, o);
      dispatched = true;
      return replyStream(
        [
          {
            type: "toolCall",
            name: "bash",
            id: id(),
            arguments: { command: check.command },
          },
        ],
        m,
      );
    });
    const [op] = operations(f, e);
    const [row] = await compare(f, e);
    assert.equal(row.status, "VERIFIED");
    assert.deepEqual(row.checks[0].predicate, check);
    const evidence = row.checks[0].evidence;
    assert(evidence?.kind === "operation");
    assert.equal(evidence.operation_id, op.id);
    assert.equal(evidence.content_version, op.receipt!.sha256);
    const file = path.join(f.app.store.dir, op.receipt!.path);
    fs.renameSync(file, file + ".held");
    try {
      const [missing] = await compare(f, e);
      assert.equal(missing.status, "NOT_VERIFIED");
      assert.equal(missing.reason, "OBJECT_MISSING");
      assert.equal(f.app.store.events("operation.dispatched").length, 1);
    } finally {
      fs.renameSync(file + ".held", file);
    }
  }));
