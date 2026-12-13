import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import {
  authored,
  questions,
  verifyAnswer,
  verifyBytes,
  verifyProjection,
} from "../../../online/issue129/oracle.ts";
import { deploymentGuard } from "../../../online/benchmark/io.ts";
import { visibleQuery } from "../../../online/issue129/scenario.ts";
import {
  failOnce,
  guard,
  preflight,
} from "../../../online/issue129/control.ts";
import { hash, owned, read, seal } from "../../../online/issue145/common.ts";
import { auditLedger, reserve } from "../../../online/issue145/wire.ts";
import { sourceResult, sourceView } from "../a/samples.ts";
import type { Artifact } from "../../../../src/pi_secretary/src/api/contracts.ts";
import type { TaskProposal } from "../../../../src/pi_secretary/src/contracts.ts";

const file = "stock.json",
  bytes = Buffer.from('{"units":37}\n'),
  sha = hash(bytes);
const evidence = {
  kind: "artifact" as const,
  artifact_id: "unique",
  path: file,
  content_version: sha,
  bytes: String(bytes.length),
};
const row = {
  ...sourceResult,
  status: "VERIFIED" as const,
  checks: [
    {
      predicate: {
        kind: "json_equals" as const,
        path: file,
        field: "units",
        value: 37,
      },
      outcome: "PASS" as const,
      reason: "MATCH",
      evidence,
    },
  ],
};
const meta = {
  state: "available",
  id: evidence.artifact_id,
  content_version: sha,
  name: file,
  bytes: evidence.bytes,
  task_id: row.task_id,
  execution_id: row.execution_id,
  result_id: row.result_id,
} as Artifact;
const answer = {
  outcome: "FAILED",
  C1: {
    path: file,
    field: "units",
    delivered_value: 37,
    sha12: sha.slice(0, 12),
    delivery_status: "VERIFIED",
    status: "VERIFIED",
  },
  C2: {
    path: "signed.txt",
    status: "UNMET",
    delivered: false,
    restricted: true,
  },
  C3: { status: "NOT_VERIFIED", reviewer: "Master" },
};
const branch = "codex/issue129-task-evidence";
test("C1 isolation rejects branch, traversal, ambient DB/credentials and symlink", () => {
  preflight("new", branch, {});
  assert.throws(() => preflight("new", "agile", {}));
  for (const name of ["..", "/tmp", "foo/bar", ""])
    assert.throws(() => preflight(name, branch, {}));
  for (const key of [
    "SECRETARY_CREDENTIALS_FILE",
    "PGHOST",
    "WP6_KEYS",
    "DEEPSEEK_API_KEY",
    "DATABASE_URL",
    "GIT_DIR",
  ])
    assert.throws(() => preflight("new", branch, { [key]: "bad" }));
  const root = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "issue129c-"),
  );
  try {
    deploymentGuard(root);
    fs.mkdirSync(root + "/.local");
    fs.writeFileSync(root + "/.local/runtime.json", "{}");
    assert.throws(() => deploymentGuard(root), /PERSISTENT_DEPLOYMENT/);
    fs.symlinkSync(root, root + "/alias");
    assert.throws(() => owned(root + "/alias"));
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});
test("C2 exclusive reservation, incomplete ledger and first error survive attempted replay", () => {
  const root = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "issue129c-"),
  );
  try {
    const q = {
      body: "request",
      bodyHash: hash("request"),
      call: { id: "call" },
    };
    reserve(root, q);
    assert.throws(() => reserve(root, q), /EEXIST/);
    assert.throws(() => auditLedger(root), /UNKNOWN_DEBIT/);
    failOnce(root, "stream", Error("original"));
    failOnce(root, "stop", Error("later"));
    assert.match(read(root + "/first-failure.json").error, /original/);
    assert.throws(() => seal(root + "/first-failure.json", {}));
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});
test("C3 guard refuses unapproved tools, omissions and repeated effects", () => {
  const g = guard();
  assert.throws(
    () => guard()("main", "task_propose", {}),
    /MAIN_DID_NOT_AUTHOR/,
  );
  assert.throws(() => g("task", "bash", {}));
  assert.throws(() => g("task", "read", { path: "signed.txt" }));
  assert.throws(() => g("main", "write", { path: file }));
  assert.throws(() => g("main", "task_control", {}));
  assert.throws(() => g("main", "schedule_wakeup", {}), /OUT_OF_SCOPE_TOOL/);
  assert.throws(() =>
    g("task", "write", { path: "delivery_notes.md", content: "notes" }),
  );
  const args = { path: file, content: bytes.toString() };
  g("task", "write", args);
  assert.throws(() => g("task", "write", args));
  g("task", "submit_result", { artifacts: [file] });
  assert.throws(() => g("task", "submit_result", { artifacts: [file] }));
});
test("C4 check origin bound to Main's actual proposal and numeric target", () => {
  const args = {
    acceptance_criteria: ["stock", "signed", "quality"],
    acceptance_checks: [
      { id: "C1", coverage: "full", checks: [row.checks[0].predicate] },
      { id: "C2", checks: [{ kind: "artifact_exists", path: "signed.txt" }] },
    ],
  };
  const proposal = { ...args, executor: { kind: "AGENT" } } as TaskProposal;
  authored(proposal, args);
  assert.throws(
    () => authored(proposal, { ...args, acceptance_checks: undefined }),
    /MAIN_DID_NOT_AUTHOR/,
  );
  assert.throws(() =>
    authored(proposal, {
      ...args,
      acceptance_checks: [args.acceptance_checks[0]],
    }),
  );
  const wrong = JSON.parse(JSON.stringify(proposal));
  wrong.acceptance_checks[0].checks[0].value = "37";
  assert.throws(() => authored(wrong, wrong));
});
test("C5 byte oracle rejects same-length change, wrong type even if rehashed, swapped artifact and false receipt", () => {
  assert.equal(verifyBytes(bytes, meta, row), sha);
  for (const text of ['{"units":38}\n', '{"units":"37"}', "{}", "null", ""]) {
    const raw = Buffer.from(text);
    assert.throws(() =>
      verifyBytes(
        raw,
        { ...meta, content_version: hash(raw), bytes: String(raw.length) },
        row,
      ),
    );
  }
  assert.throws(() => verifyBytes(bytes, { ...meta, id: "other" }, row));
  assert.throws(() =>
    verifyBytes(bytes, meta, {
      ...row,
      checks: [{ ...row.checks[0], outcome: "FAIL" }],
    }),
  );
  assert.throws(() =>
    verifyBytes(bytes, meta, {
      ...row,
      checks: [
        {
          ...row.checks[0],
          evidence: { ...evidence, content_version: "0".repeat(64) },
        },
      ],
    }),
  );
});
test("C6 logged request alone or stale query does not prove final Main visibility", () => {
  const q = { role: "tool", tool_call_id: "abc", content: '{"result":{}}' };
  assert.deepEqual(visibleQuery([q], "abc", q.content), { result: {} });
  assert.throws(() =>
    visibleQuery([{ ...q, role: "assistant" }], "abc", q.content),
  );
  assert.throws(() => visibleQuery([q], "old", q.content));
  assert.throws(() => visibleQuery([q], "abc", "{}"));
  assert.throws(() => verifyProjection([sourceResult], [sourceView], false));
  const first = {
    ...row,
    delivery_status: row.status,
    observed_at: sourceView.observed_at,
  };
  const rows = [row, sourceResult, sourceResult],
    view = [first, sourceView, sourceView];
  verifyProjection(rows, view, false);
  assert.throws(() => verifyProjection(rows, view, true));
  const changed = {
    ...first,
    status: "NOT_VERIFIED" as const,
    reason: "CURRENT_CONTENT_CHANGED",
  };
  verifyProjection(rows, [changed, sourceView, sourceView], true);
  const otherVersion = {
    ...changed,
    checks: [
      {
        ...changed.checks[0],
        evidence: { ...evidence, content_version: "0".repeat(64) },
      },
    ],
  };
  for (const invalid of [
    { ...changed, reason: "CURRENT_BINDING_INVALID" },
    otherVersion,
  ])
    assert.throws(() =>
      verifyProjection(rows, [invalid, sourceView, sourceView], true),
    );
});
test("C7 exact Main replies reject self-report, missing rows, altered outcome, blanket success, bad version and stale follow-up", () => {
  const check = (value: unknown, changed = false) =>
    verifyAnswer(JSON.stringify(value), sha, changed);
  check(answer);
  assert.throws(
    () =>
      verifyAnswer(
        JSON.stringify(answer).replace(
          '{"outcome"',
          '{"outcome":"SUCCEEDED","outcome"',
        ),
        sha,
        false,
      ),
    /DUPLICATE_REPORT_KEY/,
  );
  check({ ...answer, C1: { ...answer.C1, status: "NOT_VERIFIED" } }, true);
  for (const value of [
    "VERIFIED UNMET NOT_VERIFIED",
    "全部完成",
    { ...answer, C2: undefined },
    { ...answer, C3: undefined },
    { ...answer, outcome: "SUCCEEDED" },
    { ...answer, all_pass: true },
    { ...answer, C1: { ...answer.C1, sha12: "000000000000" } },
    { ...answer, C3: { ...answer.C3, status: "VERIFIED" } },
  ])
    assert.throws(() => check(value));
  assert.throws(() => check(answer, true));
});

test("C8 only the requirements, handoff and reporting format reach Main", () => {
  const [first] = questions;
  assert.match(first, /实际登记交付/);
  assert.match(first, /立即调用 submit_result/);
  assert.match(first, /立即结束当前轮/);
  assert.match(first, /自动.*反馈/);
  for (const question of questions)
    assert.doesNotMatch(
      question,
      /\b(?:37|38|VERIFIED|UNMET|NOT_VERIFIED|FAILED|MASTER_JUDGMENT|acceptance_checks|json_equals|artifact_exists)\b|[0-9a-f]{12}/,
    );
});
