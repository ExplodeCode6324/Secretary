import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SourceRead } from "../../../../src/pi_secretary/src/memory-sources.ts";
import type {
  TaskProposal,
  CriterionResult,
  TaskResult,
} from "../../../../src/pi_secretary/src/contracts.ts";
import { budgetConfig } from "../../../../src/pi_secretary/src/budget.ts";
import { parseRfcPage } from "../../../../src/pi_secretary/src/rfc-page.ts";
import {
  rfcRead,
  rfcSearch,
} from "../../../../src/pi_secretary/src/rfc-request.ts";
import {
  env,
  guard,
  preflight,
  failOnce,
  limited,
  reserveFreeze,
} from "../../../online/issue127/control.ts";
import { deploymentGuard } from "../../../online/benchmark/io.ts";
import {
  corpus,
  digest,
  hash,
  inputs,
  owned,
  read,
  seal,
} from "../../../online/issue145/common.ts";
import { reserve, auditLedger } from "../../../online/issue145/wire.ts";
import {
  authored,
  expected,
  questions,
  inspectPage,
  verifyAnswer,
  span,
  verifyDelivery,
} from "../../../online/issue127/oracle.ts";
import { searchHit } from "../../../online/issue127/evidence.ts";
import {
  visibleQuery,
  verifyRead,
  covers,
  verifyProjection,
} from "../../../online/issue127/scenario.ts";
import * as a from "../a/samples.ts";
import {
  answer,
  proposal,
  rules,
  text,
  hit,
  quote,
  transport,
} from "./samples.ts";

const branch = "codex/issue127-task-research";
const page = { text, furniture: [] };
const findings = inspectPage(page, rules);
const ids = {
  event_id: "event",
  operation_id: "read",
  search_operation_id: "search",
};
const proposed = {
  ...proposal,
  executor: { kind: "AGENT" },
} as unknown as TaskProposal;
function directory(t: test.TestContext) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "127d-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}
test("research raises only the first summary request in the shared workload", () => {
  inputs();
  const saved = process.env;
  try {
    for (const config of [corpus.env, env]) {
      process.env = { ...saved, ...config };
      for (const role of [
        "main",
        "task",
        "extraction",
        "summary",
        "alignment",
      ] as const) {
        const policy = budgetConfig(role);
        assert.equal(
          policy.outputTokens,
          role === "summary" && config === env ? 8192 : 4096,
        );
        assert.equal(
          policy.retryOutputTokens,
          role === "summary" || role === "alignment" ? 8192 : null,
        );
      }
    }
  } finally {
    process.env = saved;
  }
});

test("D1 physical private path, branch, id, deployment, credentials", (t) => {
  preflight("abc", branch, {});
  assert.throws(() => preflight("abc", "agile", {}));
  for (const label of ["", "../", "run/a", "..", "/"])
    assert.throws(() => preflight(label, branch, {}));
  for (const key of [
    "PGHOST",
    "SECRETARY_MODE",
    "GIT_DIR",
    "WP6_KEYS",
    "DEEPSEEK_API_KEY",
    "DATABASE_URL",
  ])
    assert.throws(() => preflight("abc", branch, { [key]: "bad" }));
  const root = directory(t);
  deploymentGuard(root);
  fs.mkdirSync(root + "/.local");
  fs.writeFileSync(root + "/.local/runtime.json", "{}");
  assert.throws(() => deploymentGuard(root), /PERSISTENT_DEPLOYMENT/);
  fs.symlinkSync(root, root + "/alias");
  assert.throws(() => owned(root + "/alias"));
});
test("D2 freeze drift, changed digest, reserved IDs, first failure and incomplete debit", (t) => {
  const root = directory(t),
    snapshot = { questions, expected, head: "fixed" },
    freeze = { snapshot, requests: ["a", "b"] };
  seal(root + "/freeze.json", freeze);
  assert.throws(() => reserveFreeze(root, digest({}), snapshot));
  assert.throws(() =>
    reserveFreeze(root, digest(freeze), { ...snapshot, head: "drift" }),
  );
  assert.deepEqual(reserveFreeze(root, digest(freeze), snapshot), ["a", "b"]);
  assert.throws(
    () => reserveFreeze(root, digest(freeze), snapshot),
    /RUN_ALREADY_RESERVED/,
  );
  failOnce(root, "stream", "first");
  failOnce(root, "later", "last");
  assert.equal(read(root + "/first-failure.json").error, "first");
  const calls = directory(t);
  const q = { body: "x", bodyHash: hash("x"), call: { id: "a" } };
  reserve(calls, q);
  assert.throws(() => reserve(calls, q), /EEXIST/);
  assert.throws(() => auditLedger(calls), /UNKNOWN_DEBIT/);
});
test("D3 bounded ordered transport counts even failed sends and refuses drift", async (t) => {
  let calls = 0;
  const signal = new AbortController().signal;
  const newRun = () =>
    limited(
      directory(t),
      async (req, s) => {
        calls++;
        return transport(req, s);
      },
      signal,
      () => {},
    );
  const search = rfcSearch(expected.query),
    get = rfcRead(expected.query, hit.hit_id);
  await assert.rejects(newRun()(get, signal));
  await assert.rejects(newRun()(rfcSearch("Other"), signal));
  await assert.rejects(
    newRun()({ ...search, resource: "https://invalid.example" }, signal),
  );
  const run = newRun();
  for (const request of [search, get]) {
    const { body } = await run(request, signal);
    for await (const _ of body) {
    }
  }
  await assert.rejects(run(get, signal));
  const failed = limited(
    directory(t),
    async () => {
      calls++;
      throw Error("stop");
    },
    signal,
    () => {},
  );
  await assert.rejects(failed(search, signal), /stop/);
  await assert.rejects(failed(search, signal), /RFC_ALREADY_FAILED/);
  assert.equal(calls, 3);
});
test("D4 reject changed proposal, omitted rule, mode change, files, other hits and extra submissions", () => {
  authored(proposed, proposal);
  assert.throws(() => authored(proposed, { ...proposal, goal: "edited" }));
  for (const bad of [
    { task_mode: "strict" },
    { scope_id: "foreign" },
    { program_id: "bad" },
    { acceptance_checks: [rules[0]] },
    { acceptance_checks: undefined },
    {
      acceptance_checks: JSON.parse(
        JSON.stringify(rules).replace(expected.query, "other"),
      ),
    },
  ]) {
    assert.throws(() =>
      guard()("main", "task_propose", { ...proposal, ...bad }),
    );
  }
  const g = guard();
  g("main", "task_propose", proposal);
  assert.throws(() => g("main", "task_propose", proposal));
  for (const tool of ["write", "read", "bash", "memory_read", "task_propose"])
    assert.throws(() => g("task", tool, {}));
  assert.throws(() => g("task", "rfc_read", { hit_id: "rfc1" }));
  assert.throws(() => g("task", "rfc_search", { url: expected.url }));
  g("task", "submit_result", { artifacts: [] });
  assert.throws(() => g("task", "submit_result", { artifacts: [] }));
});
test("D5 fake search title, wrong hit, no or duplicated result and wrong document type", () => {
  const json = a.searchJson([hit]);
  assert.deepEqual(searchHit(Buffer.from(json)), hit);
  for (const fake of [
    a.searchJson([]),
    a.searchJson([hit, hit]),
    json.replace(hit.title, "Other"),
    json.replace(hit.hit_id, "rfc1"),
    json.replace("doctype", "draft"),
  ])
    assert.throws(() => searchHit(Buffer.from(fake)));
});
test("D6 independent reconstruction of A Unicode, structural and captured page breaks", () => {
  assert.deepEqual(span({ text: a.original, furniture: [] }, a.anchor), a.span);
  assert.deepEqual(
    span(parseRfcPage(a.splitHtml, a.splitHit), a.anchor),
    a.splitSpan,
  );
  assert.deepEqual(
    span(
      parseRfcPage(a.realBreakHtml, a.realBreakHit),
      "Content-Type: text/html <html>",
    ),
    { offset: 47, end_offset: 231, start: 47, end: 231 },
  );
  assert.equal(span(page, "TOO MANY REQUESTS"), undefined);
  assert.equal(
    span({ text: "😀  a   b a b", furniture: [] }, "a b")?.offset,
    3,
  );
});
test("D7 distinguish inaccurate anchors from unsupported source claims", () => {
  assert.deepEqual(findings.supports, [true, true, true]);
  assert.deepEqual(
    findings.anchors.map((a) => a.state),
    ["MATCH", "MATCH"],
  );
  const bad = inspectPage(
    page,
    JSON.parse(JSON.stringify(rules).replace("Retry-After", "Retry_After")),
  );
  assert.equal(bad.anchors[1].state, "ANCHOR_MISMATCH");
  const wrong = inspectPage(
    { ...page, text: text.replace("MAY include", "MUST include") },
    rules,
  );
  assert.equal(wrong.anchors[1].state, "SOURCE_MISMATCH");
  assert.throws(() =>
    verifyAnswer(
      JSON.stringify(answer(ids.event_id, false)),
      ids.event_id,
      wrong,
      false,
    ),
  );
});
test("D8 missing rows, false check, wrong event, byte range, claim and current observation", () => {
  const rows = rules.map(({ id, checks }, i) => ({
    id,
    task_id: "t",
    execution_id: "e",
    result_id: "r",
    reason: "ALL_CHECKS_PASSED",
    coverage: "full",
    status: "VERIFIED",
    requirement: proposal.acceptance_criteria[i],
    proposal_version: "v",
    detail_version: "d",
    uncovered: [],
    checked_at: "2026-12-13T00:00:00Z",
    claim: {
      id,
      met: true,
      evidence: "Claim",
      pointers: [{ kind: "operation", operation_id: ids.operation_id }],
    },
    checks: [
      {
        predicate: checks[0],
        outcome: "PASS",
        reason: "MATCH",
        evidence: {
          kind: "rfc_page",
          source: "EXTERNAL",
          url: expected.url,
          ...ids,
          extractor: "rfc-pre-v1",
          content_version: hash(text),
          bytes: String(Buffer.byteLength(text)),
          ...findings.anchors[i].range,
        },
      },
    ],
  })) as CriterionResult[];
  const result = {
    task_id: "t",
    execution_id: "e",
    id: "r",
    criterion_results: rows,
    outcome: "SUCCEEDED",
    artifacts: [],
    verified_by: "NOT_VERIFIED",
    detail_ref: { sha256: "d" },
  } as unknown as TaskResult;
  const verify = (r: TaskResult) =>
    verifyDelivery(r, proposed, "v", page, ids, findings);
  verify(result);
  assert.throws(() => verify({ ...result, criterion_results: rows.slice(1) }));
  for (const mutation of [
    (r: any) => (r.status = "CLAIMED"),
    (r: any) => (r.claim.pointers[0].operation_id = "search"),
    (r: any) => (r.checks[0].outcome = "FAIL"),
    (r: any) => (r.checks[0].evidence.event_id = "other"),
    (r: any) => r.checks[0].evidence.end++,
    (r: any) => r.checks[0].evidence.offset++,
  ]) {
    const altered = structuredClone(result);
    mutation(altered.criterion_results![0]);
    assert.throws(() => verify(altered));
  }
  const view = rows.map((r) => ({
    ...r,
    delivery_status: r.status,
    observed_at: r.checked_at,
  }));
  verifyProjection(rows, view);
  view[1].status = "NOT_VERIFIED";
  assert.throws(() => verifyProjection(rows, view));
});
test("D9 stale or unseen query, wrong log, wrong body and interrupted visible slices", () => {
  const m = { role: "tool", tool_call_id: "now", content: "{}" };
  visibleQuery([m], "now", "{}");
  assert.throws(() => visibleQuery([m], "then", "{}"));
  assert.throws(() => visibleQuery([m], "now", '{"changed":true}'));
  const range = span(page, quote)!;
  const read = {
    status: "sliced",
    source: "log",
    provenance: "EXTERNAL",
    ...ids,
    url: expected.url,
    offset: range.offset,
    body: quote,
    body_hash: hash(text),
    total_length: [...text].length,
    next_offset: range.end_offset,
    truncated: true,
    original_event_ids: [ids.event_id],
  } as SourceRead;
  covers([verifyRead(read, text, ids)], range);
  for (const bad of [
    { body: "false" },
    { event_id: "other" },
    { provenance: "MASTER" },
    { body_hash: "stale" },
    { offset: 0 },
    { next_offset: null },
  ])
    assert.throws(() => verifyRead({ ...read, ...bad }, text, ids));
  assert.throws(() =>
    covers([{ offset: range.offset + 1, end: range.end_offset }], range),
  );
});
test("D10 exact initial meaning and optionality, cache prohibition and citations for both answers", () => {
  for (const follow of [false, true]) {
    const good = answer(ids.event_id, follow);
    const verify = (v: unknown) =>
      verifyAnswer(JSON.stringify(v), ids.event_id, findings, follow);
    verify(good);
    const cases = follow
      ? [
          { cache_allowed: true },
          { quote: quote.replace("429", "428") },
          { quote: undefined },
        ]
      : [
          { retry_allowed: false },
          { retry_required: true },
          { meaning: "rate limit" },
          { C1: undefined },
          { C2: "CLAIMED" },
          { single_source_only: false },
        ];
    for (const bad of [
      ...cases,
      { url: "elsewhere" },
      { section: 5 },
      { event_id: "other" },
      { extra: true },
    ])
      assert.throws(() => verify({ ...good, ...bad }));
    assert.throws(() => verify(answer(ids.event_id, !follow)));
    assert.throws(
      () =>
        verifyAnswer(
          '{"url":"bad",' + JSON.stringify(good).slice(1),
          ids.event_id,
          findings,
          follow,
        ),
      /DUPLICATE_REPORT_KEY/,
    );
  }
});
test("D11 user messages never supply the answer, frozen checks or source ID", () => {
  for (const q of questions)
    assert.doesNotMatch(
      q,
      /6585|MAY include|MUST NOT|too many requests|rfc_page_contains|VERIFIED|acceptance_checks|true|false|datatracker\.ietf\.org/i,
    );
});
