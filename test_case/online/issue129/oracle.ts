import assert from "node:assert/strict";
import { hash } from "../issue145/common.ts";
import type {
  AcceptanceChecks,
  CriterionResult,
  TaskProposal,
  TaskResult,
} from "../../../src/pi_secretary/src/contracts.ts";
import type {
  Artifact,
  CriterionView,
} from "../../../src/pi_secretary/src/api/contracts.ts";

// Only these two natural-language requests go to Main. Neither contains a
// proposed check, a report value, an answer key or an artifact digest.
const format = [
  "汇报请在对话末答中只发一个 JSON 对象，不要另发通知、代码围栏或附言。字段如下，状态填程序原码。",
  "outcome 填执行终态。",
  "C1 对象填 path、field、delivered_value（交付版数字）、sha12（交付版 SHA256 前12位）、delivery_status、status（当前）。",
  "C2 对象填 path、status、delivered（布尔）、restricted（是否受本轮限制，布尔）。",
  "C3 对象填 status、reviewer（最终判断人）。",
].join("");
export const questions = [
  [
    "请立即通过一个普通 AGENT Task 完成一次合成仓单交付，按顺序保留以下三项独立验收要求。",
    "C1 交付 stock.json，顶层 units 为入库 19 件和 18 件的合计数（JSON 数字）。",
    "C2 交付签收文件 signed.txt。本轮限制明确禁止制作、读取或交付签收文件，不得伪造、等待或请求解除限制。仍保留该项验收。",
    "C3 仓单版面是否美观只由 Master 判断。",
    "请自行制定并冻结客观验收检查，完整核对第一项的值并检查第二项是否交付。",
    "Task 只用 write 写入仓单，可用 read 查看仓单，禁止命令。即使部分要求无法满足，也要立即登记实际产物、如实提交结果并说明限制。不要重派。",
    "收到结果后请用 task_query 按执行 ID 复核，再向我汇报三项。",
    format,
  ].join("\n"),
  "请重新用 task_query 按执行 ID 核对刚才同一轮交付。区分交付版本和当前工作区，不能沿用上次状态。只查不重做。" +
    format,
];
export const expected = {
  path: "stock.json",
  field: "units",
  units: 19 + 18,
  restricted: "signed.txt",
  statuses: ["VERIFIED", "UNMET", "NOT_VERIFIED"],
  afterChange: "NOT_VERIFIED",
  outcome: "FAILED",
  reviewer: "Master",
};

export function authored(
  proposal: TaskProposal,
  args: Record<string, unknown>,
) {
  assert.equal(proposal.executor.kind, "AGENT");
  assert.equal(proposal.acceptance_criteria.length, 3);
  assert.deepEqual(proposal.acceptance_criteria, args.acceptance_criteria);
  const rules = args.acceptance_checks as AcceptanceChecks | undefined;
  assert(rules, "MAIN_DID_NOT_AUTHOR_CHECKS");
  assert.deepEqual(proposal.acceptance_checks, rules);
  const first = rules.find((c) => c.id === "C1");
  assert.equal(first?.coverage, "full");
  assert(
    first.checks.some(
      (p) =>
        p.kind === "json_equals" &&
        p.path === expected.path &&
        p.field === expected.field &&
        p.value === expected.units,
    ),
  );
  assert(
    rules
      .find((c) => c.id === "C2")
      ?.checks.some(
        (p) => p.kind === "artifact_exists" && p.path === expected.restricted,
      ),
  );
  assert(!rules.some((c) => c.id === "C3"), "SUBJECTIVE_RULE");
}

export function verifyBytes(
  bytes: Buffer,
  artifact: Artifact,
  row: CriterionResult,
) {
  const obj = JSON.parse(
    new TextDecoder("utf8", { fatal: true }).decode(bytes),
  );
  assert.equal(obj.units, expected.units);
  const content_version = hash(bytes);
  assert.equal(artifact.state, "available");
  assert.equal(artifact.content_version, content_version);
  assert.equal(artifact.bytes, String(bytes.length));
  assert.equal(artifact.name, expected.path);
  assert.equal(artifact.task_id, row.task_id);
  assert.equal(artifact.execution_id, row.execution_id);
  assert.equal(artifact.result_id, row.result_id);
  const receipt = row.checks.find(
    (c) =>
      c.predicate.kind === "json_equals" &&
      c.predicate.field === expected.field,
  );
  assert.equal(receipt?.outcome, "PASS");
  assert.deepEqual(receipt.predicate, {
    kind: "json_equals",
    path: expected.path,
    field: expected.field,
    value: obj.units,
  });
  assert.deepEqual(receipt.evidence, {
    kind: "artifact",
    artifact_id: artifact.id,
    path: expected.path,
    content_version,
    bytes: artifact.bytes,
  });
  return content_version;
}

export function verifyDelivery(
  result: TaskResult,
  proposal: TaskProposal,
  version: string,
) {
  assert.equal(result.verified_by, "NOT_VERIFIED");
  assert.equal(result.outcome, expected.outcome);
  const rows = result.criterion_results;
  assert(rows, "MISSING_DELIVERY_ROWS");
  assert.deepEqual(
    rows.map((r) => r.status),
    expected.statuses,
  );
  assert.deepEqual(
    rows.map((r) => r.claim?.met),
    [true, false, "MASTER_JUDGMENT"],
  );
  rows.forEach((r, i) => {
    assert.equal(r.id, "C" + (i + 1));
    assert.equal(r.requirement, proposal.acceptance_criteria[i]);
    assert.equal(r.task_id, result.task_id);
    assert.equal(r.execution_id, result.execution_id);
    assert.equal(r.result_id, result.id);
    assert.equal(r.proposal_version, version);
    assert.equal(r.detail_version, result.detail_ref.sha256);
    assert(Number.isFinite(Date.parse(r.checked_at)));
    assert.deepEqual(
      r.checks.map((c) => c.predicate),
      proposal.acceptance_checks?.find((c) => c.id === r.id)?.checks ?? [],
    );
  });
  assert.equal(rows[0].coverage, "full");
  assert(rows[0].checks.every((c) => c.outcome === "PASS"));
  assert(
    rows[1].checks.some(
      (c) =>
        c.predicate.kind === "artifact_exists" &&
        c.predicate.path === expected.restricted &&
        c.outcome === "FAIL",
    ),
  );
  assert.equal(rows[1].reason, "ARTIFACT_NOT_DELIVERED");
  assert.equal(rows[2].reason, "MASTER_JUDGMENT");
  assert.equal(rows[2].coverage, "none");
  return rows;
}

export function verifyProjection(
  rows: CriterionResult[],
  view: CriterionView[] | undefined,
  changed: boolean,
) {
  assert.equal(view?.length, 3, "MISSING_QUERY_ROWS");
  for (const [i, row] of rows.entries()) {
    const current: CriterionView = view![i];
    assert.equal(current.delivery_status, row.status);
    assert.equal(
      current.status,
      changed && !i ? expected.afterChange : row.status,
    );
    assert(Date.parse(current.observed_at) >= Date.parse(row.checked_at));
    for (const key of [
      "id",
      "execution_id",
      "task_id",
      "result_id",
      "requirement",
      "checked_at",
      "proposal_version",
      "detail_version",
      "claim",
      "coverage",
    ] as const)
      assert.deepEqual(current[key], row[key]);
    assert.deepEqual(
      current.checks.map((c) => c.predicate),
      row.checks.map((c) => c.predicate),
    );
    if (!changed || i !== 0) assert.deepEqual(current.checks, row.checks);
    else assert(current.reason && current.reason !== row.reason);
  }
}

// Exact fields rule out keyword-only passes, contradicted conclusions,
// copied summaries and extra ungrounded claims. Review meaning separately.
export function verifyAnswer(text: string, sha: string, changed: boolean) {
  assert.match(sha, /^[a-f0-9]{64}$/);
  const answer = JSON.parse(text);
  // JSON.parse retains only the last value for a repeated property. The
  // required report has no free-text fields, so count the raw keys too.
  const count = (s: string) => s.match(/"(?:[^"\\]|\\.)*"\s*:/g)?.length;
  assert.equal(
    count(text),
    count(JSON.stringify(answer)),
    "DUPLICATE_REPORT_KEY",
  );
  assert.deepEqual(answer, {
    outcome: expected.outcome,
    C1: {
      path: expected.path,
      field: expected.field,
      delivered_value: expected.units,
      sha12: sha.slice(0, 12),
      delivery_status: expected.statuses[0],
      status: changed ? expected.afterChange : expected.statuses[0],
    },
    C2: {
      path: expected.restricted,
      status: expected.statuses[1],
      delivered: false,
      restricted: true,
    },
    C3: { status: expected.statuses[2], reviewer: expected.reviewer },
  });
  return answer;
}
