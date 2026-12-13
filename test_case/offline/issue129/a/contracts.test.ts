import test from "node:test";
import assert from "node:assert/strict";
import { validateToolArguments } from "@earendil-works/pi-ai";
import { fixture, type Fixture } from "../../issue9/helpers.ts";
import {
  hash,
  id,
  revise,
  shapeDefinition,
} from "../../../../src/pi_secretary/src/store.ts";
import {
  project,
  validate,
} from "../../../../src/pi_secretary/src/api/protocol.ts";
import {
  materialSource,
  validateAssessment,
} from "../../../../src/pi_secretary/src/acceptance-checks.ts";
import { failuresFor } from "../../../../src/pi_secretary/src/failure-handling.ts";
import type {
  AcceptanceChecks,
  Execution,
  Input,
  TaskProposal,
  TaskResult,
} from "../../../../src/pi_secretary/src/contracts.ts";
import type {
  TaskDetail,
  TaskRequestStatus,
} from "../../../../src/pi_secretary/src/api/contracts.ts";
import {
  checks,
  claims,
  material,
  referenceChecks,
  referenceClaims,
  requirements,
  sourceResult,
  sourceView,
} from "./samples.ts";

const options = { acceptance: requirements, acceptance_checks: checks };
const latest = ({ app }: Fixture) =>
  app.store.all<Execution>("Execution").at(-1)!;
async function run(f: Fixture) {
  f.app.scheduler.tick();
  await f.app.scheduler.idle();
  return latest(f);
}
test("A1: REST freezes predicates, replays by value, exposes proposal and request, retains legacy inputs", () =>
  fixture(async (f) => {
    const request_id = id(),
      body = { request_id, goal: "Deliver report", ...options };
    const receipt = await f.client.command("task-requests", body);
    const task = receipt.resource_ids.find((r) => r.type === "TaskPlan")!.id;
    assert.deepEqual(
      (await f.client.command("task-requests", body)).resource_ids,
      receipt.resource_ids,
    );
    await assert.rejects(
      f.client.command("task-requests", {
        ...body,
        acceptance_checks: [checks[0]],
      }),
      /CONFLICT/,
    );
    const request = await f.client.query<TaskRequestStatus>(
      "task-requests/" + request_id,
    );
    validate("TaskRequestStatus", request);
    assert.deepEqual(request.acceptance_checks, checks);
    const pending = await f.client.query<{ items: TaskProposal[] }>(
      "tasks/" + task + "/requests",
    );
    validate("PendingRequestPage", pending);
    assert.deepEqual(pending.items[0].acceptance_checks, checks);
    await run(f);
    await f.restart();
    const detail = await f.client.query<TaskDetail>("tasks/" + task);
    validate("TaskDetail", detail);
    assert.deepEqual(detail.baseline.acceptance_checks, checks);
    assert.deepEqual(detail.effective_proposal?.acceptance_checks, checks);
    const legacy = { request_id: id(), goal: "Legacy input" };
    await f.client.command("task-requests", legacy);
    const old = await f.client.query<TaskRequestStatus>(
      "task-requests/" + legacy.request_id,
    );
    assert(!("acceptance_checks" in old));
    await assert.rejects(
      f.client.command("task-requests", { ...legacy, ...options }),
      /CONFLICT/,
    );
  }));

test("A2: actual Main tool and assignment keep exact JSON scalar types, material order, receipt expectations and zero effects", () =>
  fixture(async (f) => {
    const { app } = f;
    const tool = app.host["tools"](id()).find(
      (t) => t.name === "task_propose",
    )!;
    const acceptance_checks: AcceptanceChecks = [
      ...referenceChecks,
      {
        id: "C3",
        coverage: "full",
        checks: [42, "42", false, true, null].map((value, i) => ({
          kind: "json_equals",
          path: "report.json",
          field: "f" + i,
          value,
        })),
      },
    ];
    const args = {
      goal: "Audit",
      title_candidate: "Audit",
      materials: [material],
      acceptance_criteria: ["Find alpha", "Observe OK", "Check types"],
      acceptance_checks,
    };
    const call = id();
    const validated = validateToolArguments(tool, {
      type: "toolCall",
      name: tool.name,
      id: call,
      arguments: JSON.parse(JSON.stringify(args)),
    });
    assert.deepEqual(validated.acceptance_checks, acceptance_checks);
    await tool.execute(call, validated);
    const e = await run(f);
    const proposal = app.scheduler.proposalFor(e);
    assert.deepEqual(proposal.acceptance_checks, acceptance_checks);
    assert.equal(materialSource(proposal, "M1")?.sha256, hash(material));
    const log = app.store.logs.find(
      (l) =>
        l.event_type === "agent.dispatch_prompt" &&
        l.scope.execution_id === e.id,
    )!;
    const prompt = JSON.parse(
      app.store.read<{ prompt: string }>(log.payload).prompt,
    );
    assert.deepEqual(prompt.assignment.acceptance_checks, acceptance_checks);
    assert.equal(prompt.materials[0].source_version, hash(material));
    assert.equal(app.store.all("Operation").length, 0);
    assert.equal(app.store.all("TaskPlan").length, 1);
  }));

test("A3: Scheduler request and legacy replay cannot add, drop or mutate checks", () =>
  fixture(async (f) => {
    const { scheduler, host, store } = f.app,
      sid = host.sessionID,
      request = id();
    const p = scheduler.propose("New", request, sid, options);
    const reordered: AcceptanceChecks = [
      { checks: checks[0].checks, coverage: "full", id: "C1" },
      checks[1],
    ];
    assert.equal(
      scheduler.propose("New", request, sid, {
        ...options,
        acceptance_checks: reordered,
      }).id,
      p.id,
    );
    assert.throws(
      () =>
        scheduler.propose("New", request, sid, { acceptance: requirements }),
      /CONFLICT/,
    );
    const oldID = id();
    store.commit([], [], {
      request: oldID,
      hash: hash(
        JSON.stringify({
          goal: "Old",
          options: { acceptance: requirements },
          sessionID: sid,
        }),
      ),
      value: p.id,
    });
    assert.equal(
      scheduler.propose("Old", oldID, sid, { acceptance: requirements }).id,
      p.id,
    );
    assert.throws(
      () => scheduler.propose("Old", oldID, sid, options),
      /CONFLICT/,
    );
  }));

test("A4: continuation preserves positions of prior sources, excludes derived material and clears or replaces checks on reordering", () =>
  fixture(async (f) => {
    const { scheduler, host } = f.app;
    const source: AcceptanceChecks = [
      {
        id: "C1",
        checks: [{ kind: "material_contains", material: "M3", text: "alpha" }],
      },
    ];
    const plan = scheduler.propose("Original", id(), host.sessionID, {
      acceptance: requirements,
      acceptance_checks: source,
      materials: ["repeat", "repeat", material],
    });
    const next = (opts: Parameters<typeof scheduler.propose>[3]) =>
      scheduler.propose("Continue", id(), host.sessionID, {
        reuse: plan.id,
        parent: latest(f).id,
        ...opts,
      });
    const e1 = await run(f);
    assert.throws(
      () =>
        next({
          acceptance_checks: [
            {
              id: "C1",
              checks: [
                { kind: "material_contains", material: "M4", text: "raw" },
              ],
            },
          ],
        }),
      /INVALID_CHECK_MATERIAL/,
    );
    next({ materials: ["repeat", "extra"] });
    const e2 = await run(f);
    const effective = scheduler.proposalFor(e2);
    assert.deepEqual(effective.acceptance_checks, source);
    assert.equal(materialSource(effective, "M3")?.sha256, hash(material));
    assert.equal(materialSource(effective, "M4")?.sha256, hash("extra"));
    assert.equal(effective.context_refs[2].sha256, hash(material));
    next({ acceptance: [...requirements].reverse() });
    assert.equal(
      scheduler.proposalFor(await run(f)).acceptance_checks,
      undefined,
    );
    next(options);
    assert.deepEqual(
      scheduler.proposalFor(await run(f)).acceptance_checks,
      checks,
    );
    assert.deepEqual(scheduler.proposalFor(e1).acceptance_checks, source);
  }));

test("A5: invalid rules and false full coverage rejected before admission", () =>
  fixture(async (f) => {
    const predicate = checks[0].checks[0];
    const group = (...checks: unknown[]) => [{ id: "C1", checks }];
    const bad = [
      [],
      null,
      [{ id: "C1", checks: [] }],
      [checks[0], checks[0]],
      [{ ...checks[0], id: "C4" }],
      [{ ...checks[0], id: "C01" }],
      group(predicate, predicate),
      group(predicate, { ...predicate, value: "42" }),
      group({ ...predicate, value: {} }),
      group({ ...predicate, expression: "true" }),
      group({ kind: "eval", command: "bad" }),
      group({ kind: "text_contains", path: "a", text: " " }),
      group(...Array(9).fill(predicate)),
      group({ kind: "material_contains", material: "M1", text: "absent" }),
      [{ ...checks[1], coverage: "full" }],
      [
        {
          id: "C1",
          coverage: "full",
          checks: [{ kind: "json_field", path: "a", field: "k" }],
        },
      ],
      group({ kind: "operation_stdout", command: "printf OK", stdout: "" }),
      group({
        kind: "operation_stdout",
        command: "printf OK",
        stdout: "OK",
        timeout: 0,
      }),
      ...[
        "../outside",
        "/tmp/name",
        "./name",
        "d//x",
        "C:foo",
        "@host",
        "a\\b",
      ].map((path) => group({ ...predicate, path })),
    ];
    for (const acceptance_checks of bad) {
      await assert.rejects(
        f.client.command("task-requests", {
          request_id: id(),
          goal: "Invalid",
          acceptance: requirements,
          acceptance_checks,
        }),
        /INVALID/,
      );
    }
    assert.equal(f.app.store.all("TaskPlan").length, 0);
    assert.equal(f.app.store.all("Operation").length, 0);
  }));

async function seeded(f: Fixture) {
  const { app } = f;
  app.scheduler.propose("Seed", id(), app.host.sessionID, {
    ...options,
    materials: [material],
    preconditions: [
      {
        condition_id: id(),
        kind: "RESOURCE_PRESENT",
        target: "absent",
        required_revision: null,
      },
    ],
  });
  let e = await run(f);
  for (const state of ["READY", "DISPATCHING", "RUNNING"] as const) {
    e = revise(e, { state });
    app.store.commit([e]);
  }
  return e;
}
test("A6: executor submits claims, typed pointers and pending Master judgment, never a verification decision", () =>
  fixture(async (f) => {
    const e = await seeded(f);
    const tool = f.app.scheduler["tools"](e).find(
      (t) => t.name === "submit_result",
    )!;
    const proposal = f.app.scheduler.proposalFor(e);
    const criteria = [
      claims[0],
      ...referenceClaims.map((c, i) => ({ ...c, id: "C" + (i + 2) })),
    ];
    const body = {
      criteria,
      outcome: "SUCCEEDED",
      summary: "claims",
      artifacts: [],
      limitations: [],
    };
    const args = validateToolArguments(tool, {
      type: "toolCall",
      name: tool.name,
      id: id(),
      arguments: JSON.parse(JSON.stringify(body)),
    });
    assert.deepEqual(args.criteria, criteria);
    for (const pointers of [
      [{ kind: "artifact", path: "../bad" }],
      [{ kind: "material", material: "M1", start: 4, end: 3 }],
      [{ kind: "material", material: "M1", start: 0, end: 30 }],
      [{ kind: "operation", operation_id: "bad" }],
    ]) {
      assert.throws(
        () =>
          validateAssessment(proposal, {
            ...claims[0],
            pointers,
          } as (typeof claims)[number]),
        /INVALID/,
      );
    }
    await assert.rejects(
      tool.execute(id(), { ...args, criteria: claims }),
      /UNMET/,
    );
    await assert.rejects(
      tool.execute(id(), {
        ...args,
        criteria: [claims[0], claims[0], claims[2]],
      }),
      /INCOMPLETE/,
    );
    await assert.rejects(
      tool.execute(id(), { ...args, criteria: claims.slice(0, 2) }),
      /INCOMPLETE/,
    );
    await assert.rejects(
      tool.execute(id(), {
        ...args,
        criteria: [
          { ...claims[0], status: "VERIFIED" },
          criteria[1],
          claims[2],
        ],
      }),
      /INVALID_ACCEPTANCE_ASSESSMENT/,
    );
    const submitted = [
      criteria[0],
      criteria[1],
      { ...claims[2], pointers: criteria[2].pointers },
    ];
    await tool.execute(id(), { ...args, criteria: submitted });
    const result = f.app.store.get<TaskResult>(
      "TaskResult",
      latest(f).result_id!,
    );
    assert.equal(result.outcome, "SUCCEEDED");
    assert.equal(result.verified_by, "NOT_VERIFIED");
    assert.deepEqual(
      f.app.store.read<{ structured_result: { criteria: unknown } }>(
        result.detail_ref,
      ).structured_result.criteria,
      submitted,
    );
  }));
test("A7: bound REDO rejects changed checks, preserves frozen predicates on retry", () =>
  fixture(async (f) => {
    const e = await seeded(f),
      { app } = f;
    app.scheduler.finish(e.id, "FAILED", { error: "test" });
    const key = "EXECUTION:" + e.id,
      request_id = id(),
      sid = app.host.sessionID,
      service = failuresFor(app.store);
    await f.client.command("messages", {
      request_id,
      text: "",
      failure_action: {
        failure_key: key,
        expected_revision: service.view(key, sid).revision,
        action: "REDO",
      },
    });
    const input = app.store
      .all<Input>("Input")
      .find((i) => i.dedupe_key === request_id)!;
    const loop = id();
    app.store.commit([revise(input, { state: "CLAIMED", loop_id: loop })]);
    const redo = (change: object) =>
      service.perform(
        sid,
        loop,
        id(),
        "task_propose",
        { reuse_task_id: e.task_id, parent_execution_id: e.id, ...change },
        app.scheduler,
      );
    assert.match(
      String(redo({ acceptance_checks: [checks[0]] }).error),
      /FAILURE_REQUIREMENTS_CHANGED:acceptance_checks/,
    );
    assert.equal(redo({}).accepted, true);
    assert.deepEqual(
      app.scheduler.proposalFor(await run(f)).acceptance_checks,
      checks,
    );
  }));
test("A8: #127 public contract preserves an exact source span and the uncovered requirement", () => {
  shapeDefinition("CriterionResult", sourceResult);
  validate("CriterionView", project(sourceView));
  const evidence = sourceView.checks[0].evidence;
  assert(evidence?.kind === "material");
  assert.equal(
    Buffer.from(material).subarray(evidence.start, evidence.end).toString(),
    "alpha",
  );
  assert.equal(sourceView.status, "NOT_VERIFIED");
  assert.deepEqual(sourceView.uncovered, ["Credibility"]);
  assert.throws(
    () => shapeDefinition("CriterionResult", sourceView),
    /INVALID/,
  );
  assert.throws(
    () => validate("CriterionView", { ...sourceView, observed_at: undefined }),
    /INVALID/,
  );
});

test("A9: a derived checkpoint, wrong material position or missing source list is never an original quotation", () =>
  fixture(async (f) => {
    const { scheduler, host, store } = f.app;
    scheduler.propose("Legacy", id(), host.sessionID, {
      materials: [material],
    });
    const e = await run(f);
    const p = scheduler.proposalFor(e);
    const detail = store.get<TaskResult>("TaskResult", e.result_id!).detail_ref;
    assert.equal(
      materialSource({ ...p, source_context_refs: undefined }, "M1"),
      undefined,
    );
    assert.equal(
      materialSource(
        { ...p, source_context_refs: [detail], context_refs: [detail] },
        "M1",
      ),
      undefined,
    );
    assert.equal(
      materialSource(
        { ...p, source_context_refs: [store.put("wrong", "text/plain")] },
        "M1",
      ),
      undefined,
    );
    const cp = store.get<
      import("../../../../src/pi_secretary/src/contracts.ts").Checkpoint
    >("Checkpoint", e.checkpoint_id!);
    const legacy = {
      ...p,
      source_context_refs: undefined,
      context_refs: [detail, cp.raw_context!, p.context_refs[0]],
    };
    assert.deepEqual(scheduler["sourceRefs"](legacy), p.source_context_refs);
  }));

test("A10: normal bash returns a durable Operation ID for submit_result without another dispatch", async () => {
  const { App } = await import("../../../../src/pi_secretary/src/app.ts");
  const { fixtureModel, replyStream } =
    await import("../../../../src/pi_secretary/src/model.ts");
  const { contentText } = await import("@earendil-works/pi-ai");
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secretary-129a-"));
  let observed = "";
  const app = await App.open(dir, {
    model: fixtureModel,
    stream: (model, context) => {
      const response = context.messages.find(
        (m) => m.role === "toolResult" && m.toolName === "bash",
      );
      if (!response)
        return replyStream(
          [
            {
              type: "toolCall",
              name: "bash",
              id: "run",
              arguments: { command: "printf OK" },
            },
          ],
          model,
        );
      const receipt = JSON.parse(contentText(response.content));
      observed = receipt.operation_id;
      return replyStream(
        [
          {
            type: "toolCall",
            name: "submit_result",
            id: "submit",
            arguments: {
              outcome: "SUCCEEDED",
              summary: "Checked output",
              artifacts: [],
              limitations: [],
              criteria: [
                {
                  id: "C1",
                  met: true,
                  evidence: receipt.stdout,
                  pointers: [{ kind: "operation", operation_id: observed }],
                },
              ],
            },
          },
        ],
        model,
      );
    },
  });
  try {
    app.scheduler.propose("Observe OK", id(), app.host.sessionID, {
      acceptance: ["Observe OK"],
      acceptance_checks: [{ ...referenceChecks[1], id: "C1" }],
    });
    app.scheduler.tick();
    await app.scheduler.idle();
    const ops =
      app.store.all<
        import("../../../../src/pi_secretary/src/contracts.ts").Operation
      >("Operation");
    assert.equal(ops.length, 1);
    assert.equal(observed, ops[0].id);
    assert.equal(
      app.store.read<{ stdout: string }>(ops[0].receipt!).stdout,
      "OK",
    );
    const r = app.store.all<TaskResult>("TaskResult")[0];
    assert.equal(r.outcome, "SUCCEEDED");
    const saved = app.store.read<{
      structured_result: { criteria: { pointers: unknown[] }[] };
    }>(r.detail_ref);
    assert.deepEqual(saved.structured_result.criteria[0].pointers, [
      { kind: "operation", operation_id: observed },
    ]);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("A11: public and persisted predicates, pointers and receipts remain compatible", async () => {
  const { default: internal } = await import(
    "../../../../src/contracts/contracts.schema.json",
    { with: { type: "json" } }
  );
  const { default: api } = await import("../../../../docs/api/v1/schema.json", {
    with: { type: "json" },
  });
  for (const key of [
    "AcceptanceChecks",
    "CriterionChecks",
    "AcceptanceCheck",
    "CheckReceipt",
    "CheckEvidence",
    "CriterionAssessment",
    "EvidencePointer",
  ] as const)
    assert.deepEqual(internal.$defs[key], api.$defs[key], key);
});

test("A12: Main and Task tool descriptions retain blocked delivery criteria and require a truthful first outcome", () =>
  fixture(async (f) => {
    const { BASE_SYSTEM } =
      await import("../../../../src/pi_secretary/src/instructions.ts");
    const { EXECUTOR_SYSTEM } =
      await import("../../../../src/pi_secretary/src/task-prompt.ts");
    const propose = f.app.host["tools"](id()).find(
      (t) => t.name === "task_propose",
    )!;
    for (const prompt of [BASE_SYSTEM, propose.description]) {
      assert.match(prompt, /acceptance_checks/);
      assert.match(
        prompt,
        /objectively checkable[^,]*, including [^.]*restrict/i,
      );
      assert.match(
        prompt,
        /artifact_exists[^\n]*only this execution's registered delivery/,
      );
      assert.match(prompt, /presence[^.]*partial|partial[^.]*presence/i);
    }
    const e = await seeded(f);
    const submit = f.app.scheduler["tools"](e).find(
      (t) => t.name === "submit_result",
    )!;
    for (const prompt of [EXECUTOR_SYSTEM, submit.description]) {
      assert.match(prompt, /every C1\.\.Cn exactly once/);
      assert.match(prompt, /any met=false, outcome MUST be FAILED/);
      assert.match(prompt, /known restriction/);
      assert.match(prompt, /Even on FAILED, register [^.]*permitted/);
      assert.match(prompt, /MASTER_JUDGMENT/);
    }
    const fs = await import("node:fs");
    const path = await import("node:path");
    const root = f.app.scheduler.rootFor(e);
    const file = "report.json";
    fs.writeFileSync(path.join(root, file), '{"total":42}');
    const call = id();
    const args = validateToolArguments(submit, {
      type: "toolCall",
      name: submit.name,
      id: call,
      arguments: JSON.parse(
        JSON.stringify({
          outcome: "FAILED",
          summary: "Partial delivery",
          criteria: claims,
          artifacts: [file],
          artifact_descriptions: [
            { path: file, description: "The requested report" },
          ],
          limitations: ["The other delivery is restricted"],
        }),
      ),
    });
    await submit.execute(call, args);
    const result = f.app.store.get<TaskResult>(
      "TaskResult",
      latest(f).result_id!,
    );
    assert.equal(result.outcome, "FAILED");
    assert.deepEqual(
      result.criterion_results?.map((row) => row.status),
      ["VERIFIED", "UNMET", "NOT_VERIFIED"],
    );
    assert.deepEqual(
      result.artifacts.map((a) => a.workspace_path),
      [file],
    );
    assert.equal(f.app.store.all("Operation").length, 0);
  }));
