import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import fs from "node:fs";
import { validateToolArguments } from "@earendil-works/pi-ai";
import { fixture, type Fixture } from "../../issue9/helpers.ts";
import {
  id,
  shapeDefinition,
  hash,
} from "../../../../src/pi_secretary/src/store.ts";
import {
  project,
  validate,
} from "../../../../src/pi_secretary/src/api/protocol.ts";
import type {
  Execution,
  CheckEvidence,
} from "../../../../src/pi_secretary/src/contracts.ts";
import {
  proposalRfcQuery,
  rfcRead,
  rfcSearch,
} from "../../../../src/pi_secretary/src/rfc-request.ts";
import { checks, query, hit, original, span } from "./samples.ts";
import type { RuleCommand } from "../../../../src/pi_secretary/src/api/contracts.ts";

async function run({ app }: Fixture) {
  app.scheduler.tick();
  await app.scheduler.idle();
  const e = app.store.all<Execution>("Execution").at(-1)!;
  return { proposal: app.scheduler.proposalFor(e), e };
}

test("REST proposal, fingerprint, restart, inheritance, replacement and legacy", () =>
  fixture(async (f) => {
    const body = {
      request_id: id(),
      goal: "Research",
      acceptance: ["Locate"],
      acceptance_checks: checks,
    };
    const receipt = await f.client.command("task-requests", body);
    assert.deepEqual(
      (await f.client.command("task-requests", body)).resource_ids,
      receipt.resource_ids,
    );
    const replacement = [
      { id: "C1", checks: [{ ...checks[0].checks[0], query: "TLS" }] },
    ];
    await assert.rejects(
      f.client.command("task-requests", {
        ...body,
        acceptance_checks: replacement,
      }),
      /CONFLICT/,
    );
    await f.restart();
    let { e, proposal } = await run(f);
    assert.deepEqual(proposal.acceptance_checks, checks);
    for (const [change, expected] of [
      [{}, query],
      [{ acceptance_checks: replacement }, "TLS"],
      [{ acceptance: ["New"] }, undefined],
    ] as const) {
      await f.client.command("task-requests", {
        request_id: id(),
        goal: "Continue",
        reuse_task_id: e.task_id,
        parent_execution_id: e.id,
        ...change,
      });
      ({ e, proposal } = await run(f));
      assert.equal(proposalRfcQuery(proposal), expected);
    }
    await f.client.command("task-requests", {
      request_id: id(),
      goal: "Legacy",
    });
    assert.equal(proposalRfcQuery((await run(f)).proposal), undefined);
    assert.equal(f.app.store.all("Operation").length, 0);
  }));

test("real Main tool accepts one normalized title and multiple anchors", () =>
  fixture(async (f) => {
    const tool = f.app.host["tools"](id()).find(
      (t) => t.name === "task_propose",
    )!;
    const acceptance_checks = [
      {
        id: "C1",
        checks: [
          checks[0].checks[0],
          {
            kind: "rfc_page_contains",
            query: " too   many  ",
            text: "requests",
          },
        ],
      },
    ];
    const args = {
      goal: "Locate RFC",
      title_candidate: "Lookup",
      acceptance_criteria: ["Quote"],
      acceptance_checks,
    };
    const validated = validateToolArguments(tool, {
      id: id(),
      name: tool.name,
      type: "toolCall",
      arguments: args,
    });
    await tool.execute(id(), validated);
    const { proposal } = await run(f);
    assert.deepEqual(proposal.acceptance_checks, acceptance_checks);
    assert.equal(proposalRfcQuery(proposal), query);
  }));

test("both entry points reject programs, invalid and conflicting public inputs", () =>
  fixture(async (f) => {
    const tool = f.app.host["tools"](id()).find(
      (t) => t.name === "task_propose",
    )!;
    const script = path.join(f.dir, "test.mjs");
    fs.writeFileSync(script, "throw Error('unexpected invocation')");
    const pr = f.app.scheduler.registerProgram(script, "Invalid RFC program");
    async function reject(acceptance_checks: unknown, program_id?: string) {
      const body = {
        goal: "Invalid",
        title_candidate: "Invalid",
        acceptance_checks,
        program_id,
      };
      await assert.rejects(
        f.client.command("task-requests", { request_id: id(), ...body }),
        /INVALID/,
      );
      await assert.rejects(tool.execute(id(), body), /INVALID/);
    }
    await reject(checks, pr.id);
    const p = checks[0].checks[0];
    for (const change of [
      { url: "https://example.com" },
      { query: "" },
      { query: "   " },
      { query: "9foo" },
      { query: "example.com" },
      { query: "host:443" },
      { query: "x\ny" },
      { query: "a".repeat(81) },
      { text: "\t\n " },
      { text: "\u0085" },
      { text: "a\0b" },
      { text: "a".repeat(257) },
    ])
      await reject([{ id: "C1", checks: [{ ...p, ...change }] }]);
    await reject([
      { id: "C1", checks: [p, { ...p, text: "too   many\nrequests" }] },
    ]);
    await reject([
      { id: "C1", checks: [p] },
      { id: "C2", checks: [{ ...p, query: "foo" }] },
    ]);
    await reject(
      Array.from({ length: 100 }, (_, i) => ({
        id: "C" + (i + 1),
        checks: [{ ...p, text: "证".repeat(256) }],
      })),
    );
    assert.equal(f.app.store.all("TaskPlan").length, 0);
    assert.equal(f.app.store.all("Operation").length, 0);
  }));

test("generated action DTO and evidence are public, bounded, and exclude CAS paths", () => {
  for (const { action, resource, parameters } of [
    rfcSearch(query),
    rfcRead(query, hit.hit_id),
  ]) {
    const command: RuleCommand = {
      request_id: id(),
      action,
      resource,
      parameters,
    };
    validate("RuleCommand", command);
    assert.throws(() =>
      validate("RuleCommand", { request_id: id(), action, resource }),
    );
    assert.throws(() =>
      validate("RuleCommand", {
        ...command,
        constraints: { kind: "file-prefix" },
      }),
    );
  }
  validate("RuleCommand", {
    request_id: id(),
    action: "file.write",
    resource: "/example",
    constraints: { kind: "file-prefix" },
  });
  const evidence: CheckEvidence = {
    kind: "rfc_page",
    source: "EXTERNAL",
    url: rfcRead(query, hit.hit_id).resource,
    operation_id: id(),
    event_id: id(),
    search_operation_id: id(),
    extractor: "rfc-pre-v1",
    content_version: hash(original),
    bytes: String(Buffer.byteLength(original)),
    ...span,
  };
  shapeDefinition("CheckEvidence", evidence);
  validate("CheckEvidence", project(evidence));
  for (const patch of [
    { path: "objects/abc" },
    { url: "https://example.com" },
    { source: "MASTER" },
    { event_id: null },
  ]) {
    assert.throws(() =>
      shapeDefinition("CheckEvidence", { ...evidence, ...patch }),
    );
    assert.throws(() => validate("CheckEvidence", { ...evidence, ...patch }));
  }
});
