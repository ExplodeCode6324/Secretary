import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fixture } from "../../issue9/helpers.ts";
import { hash, id } from "../../../../src/pi_secretary/src/store.ts";
import { replyStream } from "../../../../src/pi_secretary/src/model.ts";
import {
  criterionResults,
  recheckCriteria,
  verificationBudget,
} from "../../../../src/pi_secretary/src/task-verification.ts";
import { TaskEvidence } from "../../../../src/pi_secretary/src/task-evidence.ts";
import type {
  AcceptanceCheck,
  AcceptanceChecks,
} from "../../../../src/pi_secretary/src/contracts.ts";
import {
  checks,
  claims,
  material,
  referenceClaims,
  requirements,
} from "../a/samples.ts";
import {
  pending,
  run,
  claim,
  submit,
  submitOnly,
  saved,
  operations,
} from "./helpers.ts";

const report = "report.json";
const quote = {
  kind: "material_contains",
  material: "M1",
  text: "alpha",
} as const;
const content = '{"total":42}';
test("B1: FAILED with a verified file, a missing deliverable and pending judgment, second write bound by digest, survives reopen", () =>
  fixture(async (f) => {
    const { e } = await pending(f, {
      acceptance: requirements,
      acceptance_checks: checks,
    });
    let attempt = 0;
    const end = await run(f, e, (model) => {
      attempt++;
      if (attempt <= 2)
        return replyStream(
          [
            {
              type: "toolCall",
              id: id(),
              name: "write",
              arguments: {
                path: report,
                content: attempt === 1 ? '{"total":41}' : content,
              },
            },
          ],
          model,
        );
      return replyStream(
        attempt === 3
          ? [submit(claims, [report], "FAILED")]
          : [{ type: "text", text: "stop" }],
        model,
      );
    });
    assert.equal(end.state, "FAILED");
    const { result, rows } = saved(f, e);
    const ops = operations(f, e);
    assert.equal(ops.length, 2);
    assert.equal(result.artifacts[0].producing_operation_id, ops[1].id);
    assert.deepEqual(
      rows.map((c) => c.status),
      ["VERIFIED", "UNMET", "NOT_VERIFIED"],
    );
    assert.deepEqual(
      rows.map((c) => c.claim),
      claims,
    );
    assert.deepEqual(rows[0].checks[0].evidence, {
      kind: "artifact",
      artifact_id: result.artifacts[0].artifact_id,
      path: report,
      content_version: hash(content),
      bytes: String(Buffer.byteLength(content)),
    });
    assert.equal(rows[1].reason, "ARTIFACT_NOT_DELIVERED");
    assert.equal(rows[2].reason, "MASTER_JUDGMENT");
    assert.equal(result.artifacts[0].description, "Report");
    await f.restart();
    await f.app.scheduler.run(e.id);
    assert.deepEqual(
      saved(f, e)
        .observe()
        .map((c) => c.status),
      rows.map((c) => c.status),
    );
    assert.equal(operations(f, e).length, 2);
  }));
test("B2: successful claims never override omitted, empty, malformed, non-object, inherited, mistyped, wrong or non-UTF8 content", () =>
  fixture(async (f) => {
    const cases: [AcceptanceCheck, string][] = [
      [{ kind: "artifact_exists", path: "hidden" }, "ARTIFACT_NOT_DELIVERED"],
      [{ kind: "text_contains", path: "empty", text: "ok" }, "TEXT_NOT_FOUND"],
      [{ kind: "json_object", path: "broken" }, "INVALID_JSON"],
      [{ kind: "json_object", path: "array" }, "NOT_JSON_OBJECT"],
      [
        { kind: "json_field", path: report, field: "constructor" },
        "FIELD_MISSING",
      ],
      [
        { kind: "json_equals", path: report, field: "total", value: "42" },
        "VALUE_MISMATCH",
      ],
      [{ kind: "text_contains", path: report, text: "bad" }, "TEXT_NOT_FOUND"],
      [{ kind: "text_contains", path: "raw", text: "ok" }, "INVALID_UTF8"],
      [quote, "QUOTE_NOT_FOUND"],
    ];
    const files = {
      empty: "",
      broken: "{",
      array: "[]",
      [report]: content,
      raw: Buffer.from([0xff, 111, 107]),
    };
    const acceptance_checks: AcceptanceChecks = cases.map(([check], i) => ({
      id: "C" + (i + 1),
      checks: [check],
    }));
    const { e, root } = await pending(f, {
      acceptance: cases.map((_, i) => "Require " + i),
      acceptance_checks,
      materials: ["unrelated"],
    });
    for (const [file, value] of Object.entries({
      ...files,
      hidden: "undelivered",
    }))
      fs.writeFileSync(path.join(root, file), value);
    const end = await run(
      f,
      e,
      submitOnly(
        cases.map((_, i) => claim(i + 1)),
        Object.keys(files),
      ),
    );
    assert.equal(end.state, "SUCCEEDED");
    const { rows } = saved(f, e);
    assert.deepEqual(
      rows.map((c) => c.reason),
      cases.map(([, reason]) => reason),
    );
    assert(
      rows.every((c) => c.status === "UNMET" && c.checks[0].outcome === "FAIL"),
    );
  }));
test("B3: complete rules, partial coverage, claim only, pending, source span and wrong hint, no presence-only upgrade", () =>
  fixture(async (f) => {
    const acceptance_checks: AcceptanceChecks = [
      { id: "C1", coverage: "full", checks: [quote] },
      { id: "C2", checks: [quote] },
      { id: "C3", coverage: "full", checks: [quote] },
      {
        id: "C4",
        coverage: "full",
        checks: [
          { kind: "json_object", path: report },
          { kind: "json_field", path: report, field: "total" },
          { kind: "text_contains", path: report, text: "total" },
          ...checks[0].checks,
        ],
      },
      { id: "C5", checks: [{ kind: "artifact_exists", path: report }] },
    ];
    const { e, root } = await pending(f, {
      acceptance: [
        "quote",
        "review",
        "wrong",
        "file",
        "exists",
        "claim",
        "subjective",
      ],
      acceptance_checks,
      materials: [material],
    });
    fs.writeFileSync(path.join(root, report), content);
    await run(
      f,
      e,
      submitOnly(
        [
          referenceClaims[0],
          claim(2),
          {
            ...claim(3),
            pointers: [{ kind: "material", material: "M1", start: 0, end: 3 }],
          },
          claim(4),
          claim(5),
          claim(6),
          { ...claim(7), met: "MASTER_JUDGMENT" },
        ],
        [report],
      ),
    );
    const { rows, result } = saved(f, e);
    assert.deepEqual(
      rows.map((r) => r.status),
      [
        "VERIFIED",
        "NOT_VERIFIED",
        "NOT_VERIFIED",
        "VERIFIED",
        "NOT_VERIFIED",
        "CLAIMED",
        "NOT_VERIFIED",
      ],
    );
    assert.equal(rows[2].reason, "MATERIAL_SPAN_CONFLICT");
    assert.equal(rows[1].reason, "PARTIAL_COVERAGE");
    assert(rows[3].checks.every((c) => c.outcome === "PASS"));
    assert.deepEqual(rows[0].checks[0].evidence, {
      kind: "material",
      material: "M1",
      content_version: hash(material),
      bytes: String(Buffer.byteLength(material)),
      start: Buffer.byteLength("证据: "),
      end: Buffer.byteLength(material),
    });
    const proposal = f.app.scheduler.proposalFor(e);
    proposal.acceptance_checks![4].coverage = "full";
    proposal.source_context_refs = [];
    const mutated = criterionResults(
      new TaskEvidence(f.app.store, e),
      proposal,
      e.proposal_ref!.sha256,
      result,
    );
    assert.equal(mutated[4].reason, "PRESENCE_ONLY");
    assert.equal(mutated[1].reason, "MATERIAL_UNBOUND");
  }));
test("B4: CAS integrity, same-size corruption, missing material, links, detail loss, identity changes, limits and legacy", () =>
  fixture(async (f) => {
    const { e, root } = await pending(f, {
      acceptance: ["file", "quote"],
      acceptance_checks: [
        checks[0],
        { id: "C2", checks: [quote], coverage: "full" },
      ],
      materials: [material],
    });
    fs.writeFileSync(path.join(root, report), content);
    await run(f, e, submitOnly([claim(1), claim(2)], [report]));
    const { result, e: end, observe } = saved(f, e);
    const { store } = f.app;
    const file = path.join(store.dir, result.artifacts[0].content.path);
    const source = path.join(
      store.dir,
      f.app.scheduler.proposalFor(e).source_context_refs![0].path,
    );
    const detail = path.join(store.dir, result.detail_ref.path);
    const status = () => observe().map((c) => c.status);
    assert.deepEqual(status(), ["VERIFIED", "VERIFIED"]);
    fs.writeFileSync(file, '{"total":41}');
    assert.equal(observe()[0].reason, "OBJECT_CORRUPT");
    fs.unlinkSync(file);
    assert.equal(observe()[0].reason, "OBJECT_MISSING");
    fs.symlinkSync(source, file);
    assert.equal(observe()[0].reason, "UNSAFE_OBJECT");
    fs.unlinkSync(file);
    fs.writeFileSync(file, content);
    fs.linkSync(file, file + ".link");
    assert.equal(observe()[0].reason, "UNSAFE_OBJECT");
    fs.unlinkSync(file + ".link");
    fs.renameSync(source, source + ".old");
    assert.deepEqual(status(), ["VERIFIED", "NOT_VERIFIED"]);
    fs.renameSync(source + ".old", source);
    fs.renameSync(detail, detail + ".old");
    assert(
      observe().every((c) => c.claim === null && c.status === "NOT_VERIFIED"),
    );
    assert(observe().every((c) => c.checks[0].outcome === "PASS"));
    fs.renameSync(detail + ".old", detail);
    assert.deepEqual(status(), ["VERIFIED", "VERIFIED"]);
    const altered = structuredClone(result);
    altered.artifacts[0].artifact_id = id();
    assert.equal(
      recheckCriteria(store, end, altered)![0].reason,
      "EVIDENCE_CHANGED",
    );
    assert.throws(
      () => recheckCriteria(store, { ...end, id: id() }, result),
      /BINDING/,
    );
    assert.equal(
      recheckCriteria(store, end, result, verificationBudget(1))![0].reason,
      "PROPOSAL_EVIDENCE_BYTE_LIMIT",
    );
    delete altered.criterion_results;
    assert.equal(recheckCriteria(store, end, altered), undefined);
  }));
test("B5: forced verifier exception is local, no sensitive text, still commits exactly one result, event and feedback", () =>
  fixture(async (f) => {
    const { e, root } = await pending(f, {
      acceptance: ["file", "quote"],
      acceptance_checks: [
        checks[0],
        { id: "C2", checks: [quote], coverage: "full" },
      ],
      materials: [material],
    });
    fs.writeFileSync(path.join(root, report), content);
    const original = TaskEvidence.prototype.check;
    try {
      TaskEvidence.prototype.check = function (...args) {
        if (args[0].kind === "json_equals") throw Error("private-test-path");
        return original.apply(this, args);
      };
      await run(f, e, submitOnly([claim(1), claim(2)], [report]));
    } finally {
      TaskEvidence.prototype.check = original;
    }
    f.app.scheduler.finish(e.id, "FAILED", {});
    const { result, rows, observe } = saved(f, e);
    assert.equal(result.outcome, "SUCCEEDED");
    assert.deepEqual(
      rows.map((r) => r.reason),
      ["VERIFIER_ERROR", "ALL_CHECKS_PASSED"],
    );
    assert(!JSON.stringify(rows).includes("private-test-path"));
    assert.equal(observe()[0].status, "NOT_VERIFIED");
  }));
test("B6: guidance failure and missing submission never inherit attempted claims", () =>
  fixture(async (f) => {
    const { e } = await pending(f, { acceptance: ["claim"] });
    f.server.service.command(
      f.server.service.principal,
      "executions/" + e.id + "/guidance",
      { request_id: id(), task_id: e.task_id, text: "Review this first" },
    );
    await run(f, e, submitOnly([claim(1)]));
    const { result, rows } = saved(f, e);
    assert.equal(result.outcome, "FAILED");
    assert.match(
      JSON.stringify(f.app.store.read(result.detail_ref)),
      /GUIDANCE_NOT_PROCESSED/,
    );
    assert.equal(rows[0].claim, null);
    assert.equal(rows[0].status, "NOT_VERIFIED");
    const next = await pending(f, { acceptance: ["missing", "omitted"] });
    await run(f, next.e, submitOnly([claim(1)]));
    assert.deepEqual(
      saved(f, next.e).rows.map((r) => r.reason),
      ["NO_ASSESSMENT", "NO_ASSESSMENT"],
    );
  }));
test("B7: PROGRAM output cannot forge structured claims or registration", () =>
  fixture(async (f) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secretary-program-"));
    try {
      const file = path.join(dir, "example.mjs");
      fs.writeFileSync(
        file,
        `console.log(JSON.stringify({summary:"done", structured_result:{criteria:[{id:"C1",met:true,evidence:"trust"}]}}))`,
      );
      const program = f.app.scheduler.registerProgram(file, "test");
      const { e } = await pending(f, {
        programID: program.id,
        acceptance: ["blind"],
      });
      await run(f, e, submitOnly([]));
      const { result, rows } = saved(f, e);
      assert.equal(result.outcome, "SUCCEEDED");
      assert.equal(rows[0].reason, "NO_ASSESSMENT");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }));
