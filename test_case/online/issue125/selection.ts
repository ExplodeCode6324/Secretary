// The stopped reader verifies the private receipt and its scope. Benchmark
// verifies the source bundles, both stopped domains and any stock exclusion.
import assert from "node:assert/strict";
import { digest } from "../issue145/common.ts";
import {
  workPolicy,
  windowPolicy,
  announced,
  execution,
  branch,
  campaign,
  workload,
  opportunityPolicy,
  model,
  firstWindow,
  readWindow,
  integration,
  priorIntegration,
  priorWindows,
  readMatrix,
} from "./plan.ts";

import { checkColdExit } from "./continuation.ts";
export { campaign, checkColdExit };
const sha = /^[a-f0-9]{64}$/;
const git = /^[a-f0-9]{40}$/;
const id = /^[a-z0-9][a-z0-9-]{0,48}$/;
type Row = Record<string, any>;

function fields(row: Row, names: string[]) {
  assert(row && typeof row === "object" && !Array.isArray(row), "W_OBJECT");
  assert.deepEqual(Object.keys(row).sort(), names.sort(), "W_FIELDS");
}
export type Expansion = {
  reason: "HEALTHY_CAPACITY_OVERFLOW";
  arm: "secretary" | "prokbot";
  x: number;
  limit: number;
  evidence: string;
};
export const lowerBound = (x: number) =>
  Math.max(x + 2048, Math.ceil((20 * x) / 19));
export function candidates(expansion: Expansion | null) {
  if (expansion === null) return [firstWindow];
  fields(expansion, ["reason", "arm", "x", "limit", "evidence"]);
  const { arm, reason, x, limit, evidence } = expansion;
  assert(
    reason === "HEALTHY_CAPACITY_OVERFLOW" &&
      (arm === "secretary" || arm === "prokbot") &&
      Number.isSafeInteger(x) &&
      x > 0 &&
      Number.isSafeInteger(limit) &&
      limit <= model.contextWindow &&
      x <= limit,
    "W_EXPANSION",
  );
  assert.match(evidence, sha);
  const w = arm === "secretary" ? lowerBound(x) : x;
  assert(w > firstWindow && w <= limit, "W_EXPANSION_BOUND");
  return [firstWindow, w];
}
// Pure P4 sizing, never used by a D9 execution or receipt.
export function checkP4Candidates(record: Row) {
  const order = candidates(record.expansion);
  assert.deepEqual(record.candidates, order, "W_CANDIDATE_ORDER");
  assert.equal(record.window, order.at(-1), "W_MINIMUM_WINDOW");
}
export function checkCandidates(record: Row) {
  assert.equal(record.windowPolicy, windowPolicy, "W_WINDOW_POLICY");
  assert.equal(record.expansion, null, "W_EXPANSION_DISABLED");
  assert.deepEqual(
    record.candidates,
    execution.candidates,
    "W_CANDIDATE_ORDER",
  );
  assert.equal(record.window, execution.window, "W_FIXED_WINDOW");
}
// Match formalDigest with keys in canonical order. Additional opportunities
// or altered deadlines require a new workload and a new decision.
export function opportunityHash(deadline: string) {
  assert(
    typeof deadline === "string" &&
      Number.isFinite(Date.parse(deadline)) &&
      new Date(deadline).toISOString() === deadline,
    "W_DEADLINE",
  );
  return digest(
    [1, 2].map((i) => ({
      deadline,
      maxDurationMs: 180000,
      maxSteps: 180,
      phase: "maintenance-" + i,
    })),
  );
}
export function checkSelection(record: Row, head: string) {
  return validate(record, head, false);
}
function validate(record: Row, head: string, historical: boolean) {
  fields(record, [
    "version",
    "purpose",
    "track",
    "run",
    "core",
    "benchmark",
    "configuration",
    "window",
    "variant",
    "servedVersion",
    "materials",
    "opportunities",
    "decision",
    "evidence",
    "excluded",
    "coreCapacity",
    ...(historical
      ? []
      : [
          "workload",
          "deadline",
          "opportunityPolicy",
          "identity",
          "candidates",
          "expansion",
          "workPolicy",
          "windowPolicy",
        ]),
  ]);
  assert.equal(
    record.version,
    historical ? "issue8-private-pair-v1" : campaign,
    "W_CAMPAIGN",
  );
  assert.equal(record.purpose, "W");
  assert.equal(record.track, "private");
  assert.match(record.run, id);
  assert.match(record.core, git);
  assert.equal(record.core, head, "W_CORE_DRIFT");
  assert.match(record.benchmark, git);
  assert(
    typeof record.servedVersion === "string" && record.servedVersion.trim(),
    "W_VERSION",
  );
  const window = readWindow(
    record.window,
    historical ? priorIntegration : integration,
  );
  assert.equal(
    record.configuration,
    digest(readMatrix(window)),
    "W_CONFIG_DRIFT",
  );
  const fallback = record.variant === "native-budget-v1";
  assert(
    record.variant === "original" ||
      (fallback && (!historical || window === 100000)),
    "W_VARIANT",
  );
  fields(record.evidence, ["secretary", "prokbot"]);
  for (const hash of [
    record.materials,
    record.opportunities,
    record.decision,
    record.evidence.secretary,
    record.evidence.prokbot,
  ])
    assert.match(hash, sha);
  assert.notEqual(
    record.evidence.secretary,
    record.evidence.prokbot,
    "DUPLICATE_W_ARM",
  );
  if (!historical) {
    checkCandidates(record);
    assert.equal(record.workPolicy, workPolicy, "W_THINKING");
    assert.equal(record.workload, workload, "W_WORKLOAD");
    assert.match(record.identity, sha);
    assert.equal(
      record.opportunityPolicy,
      opportunityPolicy,
      "W_OPPORTUNITY_POLICY",
    );
    assert.equal(
      record.opportunities,
      opportunityHash(record.deadline),
      "W_OPPORTUNITIES",
    );
  }
  const prior = historical
    ? fallback
      ? priorWindows
      : priorWindows.slice(0, priorWindows.indexOf(window))
    : fallback
      ? [window]
      : [];
  assert(
    Array.isArray(record.excluded) && record.excluded.length === prior.length,
    "W_ORIGINAL_ORDER",
  );
  for (const [i, row] of record.excluded.entries()) {
    fields(row, ["window", "reason", "evidence"]);
    assert.equal(row.window, prior[i], "W_ORIGINAL_ORDER");
    assert.match(row.evidence, sha);
    assert(typeof row.reason === "string" && row.reason.trim(), "W_REASON");
    if (!historical)
      assert.equal(row.reason, "FORMAL_CAP_UNKNOWN", "W_STOCK_CAP");
  }
  fields(record.coreCapacity, ["label", "closed"]);
  assert.match(record.coreCapacity.label, id);
  assert.match(record.coreCapacity.closed, sha);
  return window;
}

export function checkCapacity(record: Row, result: Row) {
  checkCandidates(record);
  assert(
    result.status === "FIXTURE_ONLY" &&
      result.live === false &&
      result.profile === integration &&
      result.scenario === "cold" &&
      result.head === record.core &&
      result.window === record.window &&
      result.configuration === record.configuration &&
      result.starts.length >= 2 &&
      !result.gap.length &&
      result.pressure?.peak?.headroom > 0 &&
      result.pressure.blocked.every(
        (b: Row) =>
          b.recovered === true &&
          b.successor &&
          b.crops?.length &&
          result.pressure.requests.filter((q: Row) => q.id === b.successor)
            .length === 1,
      ) &&
      new Set(result.pressure.blocked.map((b: Row) => b.successor)).size ===
        result.pressure.blocked.length,
    "W_CORE_CAPACITY",
  );
  checkColdExit(result);
  checkHeader(result);
  assert.equal(result.announced, announced, "W_ANNOUNCEMENT");
}
function checkHeader(snapshot: Row) {
  assert.equal(snapshot.profile, integration, "OLD_FREEZE");
  assert.equal(snapshot.branch, branch, "W_BRANCH");
  assert.equal(snapshot.campaign, campaign);
  assert.equal(snapshot.workload, workload);
  assert.equal(snapshot.opportunityPolicy, opportunityPolicy);
  assert.equal(snapshot.workPolicy, workPolicy, "W_THINKING");
  assert.equal(
    snapshot.configuration,
    digest(readMatrix(snapshot.window)),
    "W_CONFIG_DRIFT",
  );
  checkCandidates(snapshot);
}
export function checkSnapshot(snapshot: Row) {
  checkHeader(snapshot);
  assert.equal(snapshot.transport?.announced, announced, "W_ANNOUNCEMENT");
  assert.equal(snapshot.transport.id, model.id, "W_MODEL");
}
export function checkApproval(
  snapshot: Row,
  approval: Row,
  historical = false,
) {
  if (!historical) {
    checkSnapshot(snapshot);
    assert.deepEqual(snapshot.expansion, approval.selection.expansion);

    assert.equal(
      approval.before.identity,
      approval.selection.identity,
      "W_IDENTITY",
    );
  } else assert.equal(snapshot.profile, priorIntegration);
  assert.equal(
    validate(approval.selection, snapshot.head, historical),
    snapshot.window,
  );
  assert.equal(approval.benchmark, approval.selection.benchmark);
  assert.equal(snapshot.configuration, approval.selection.configuration);
  assert.equal(
    approval.selectionHash,
    digest(approval.selection),
    "W_RECEIPT_DRIFT",
  );
  if (snapshot.scenario !== "probe") {
    assert.equal(
      approval.probe?.selection,
      approval.selectionHash,
      "DIFFERENT_PROBE_WINDOW",
    );
    assert.equal(approval.probe?.benchmark, approval.benchmark);
    if (!historical)
      assert.equal(
        approval.probe?.identity,
        approval.selection.identity,
        "W_PROBE_IDENTITY",
      );
  }
}
