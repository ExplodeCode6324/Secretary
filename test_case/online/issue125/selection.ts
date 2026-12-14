// The benchmark operator supplies a private, externally hashed W decision.
// Keep this pure so the stopped reader never opens keys or a running domain.
import assert from "node:assert/strict";
import { digest } from "../issue145/common.ts";
import { asWindow, integration, matrix, windows } from "./plan.ts";

export const campaign = "issue8-private-pair-v1";
const sha = /^[a-f0-9]{64}$/;
const git = /^[a-f0-9]{40}$/;
const id = /^[a-z0-9][a-z0-9-]{0,48}$/;
type Row = Record<string, any>;

function fields(row: Row, names: string[]) {
  assert(row && typeof row === "object" && !Array.isArray(row), "W_OBJECT");
  assert.deepEqual(Object.keys(row).sort(), names.sort(), "W_FIELDS");
}
export function checkSelection(record: Row, head: string) {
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
  ]);
  assert.equal(record.version, campaign, "W_CAMPAIGN");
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
  const window = asWindow(record.window);
  assert.equal(record.configuration, digest(matrix(window)), "W_CONFIG_DRIFT");
  const fallback = record.variant === "native-budget-v1";
  assert(
    record.variant === "original" || (fallback && window === 100000),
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
  const prior = fallback ? windows : windows.slice(0, windows.indexOf(window));
  assert(
    Array.isArray(record.excluded) && record.excluded.length === prior.length,
    "W_ORIGINAL_ORDER",
  );
  for (const [i, row] of record.excluded.entries()) {
    fields(row, ["window", "reason", "evidence"]);
    assert.equal(row.window, prior[i], "W_ORIGINAL_ORDER");
    assert(typeof row.reason === "string" && row.reason.trim(), "W_REASON");
    assert.match(row.evidence, sha);
  }
  fields(record.coreCapacity, ["label", "closed"]);
  assert.match(record.coreCapacity.label, id);
  assert.match(record.coreCapacity.closed, sha);
  return window;
}

export function checkCapacity(record: Row, result: Row) {
  assert(
    result.status === "FIXTURE_ONLY" &&
      result.live === false &&
      result.profile === integration &&
      result.scenario === "cold" &&
      result.head === record.core &&
      result.window === record.window &&
      result.configuration === record.configuration &&
      result.projection.actualBoundaries.length >= 2 &&
      result.starts.length >= 2 &&
      !result.gap.length,
    "W_CORE_CAPACITY",
  );
}

export function checkApproval(snapshot: Row, approval: Row) {
  assert.equal(
    checkSelection(approval.selection, snapshot.head),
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
  }
}
