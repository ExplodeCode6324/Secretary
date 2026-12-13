import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { currentArtifactPath } from "./artifact-path.ts";
import type { CriterionView, VerificationBlocker } from "./api/contracts.ts";
import type {
  Artifact,
  Execution,
  Operation,
  TaskPlan,
  TaskProposal,
  TaskResult,
} from "./contracts.ts";
import { Scopes } from "./scopes.ts";
import { now, type Store } from "./store.ts";
import { TaskEvidence, verificationBudget } from "./task-evidence.ts";
import { assertTaskPathIsolated } from "./task-sandbox.ts";
import { recheckCriteria } from "./task-verification.ts";

// One pair of budgets per observation, including a whole execution page.
// Exhausting workspace reads must not prevent verification of a material.
export function observationBudget(workspaceBytes = 16 * 1024 * 1024) {
  return {
    cas: verificationBudget(),
    workspace: verificationBudget(workspaceBytes),
  };
}
type Budget = ReturnType<typeof observationBudget>;

// The caller already checked the plan's session. A result ID alone never
// authorizes opening a different execution's objects, even for legacy records.
export function boundResult(store: Store, e: Execution) {
  if (!e.result_id || e.retention_state === "RETIRED") return null;
  const r = store.get<TaskResult>("TaskResult", e.result_id);
  if (
    r.execution_id !== e.id ||
    r.task_id !== e.task_id ||
    (r.scope_id ?? null) !== (e.scope_id ?? null)
  )
    throw Error("RESULT_BINDING_MISMATCH");
  return r;
}

export function visibleProposal(store: Store, p: TaskPlan, e: Execution) {
  if (e.task_id !== p.id || (p.scope_id ?? null) !== (e.scope_id ?? null))
    throw Error("TASK_NOT_ACCESSIBLE");
  if (e.retention_state === "RETIRED") return null;
  const baseline = store.read<TaskProposal>(p.proposal_ref);
  const ref =
    e.proposal_ref ?? store.taskPlanAt(e.task_id, e.plan_revision).proposal_ref;
  let proposal: TaskProposal;
  try {
    proposal = store.read<TaskProposal>(ref);
  } catch {
    // Access was established from the baseline. Recheck will invalidate
    // the affected rows without treating that baseline as today's proposal.
    return null;
  }
  if (
    proposal.session_id !== baseline.session_id ||
    (proposal.scope_id ?? null) !== (e.scope_id ?? null)
  )
    throw Error("TASK_NOT_ACCESSIBLE");
  return proposal;
}

function workspaceIssue(
  store: Store,
  e: Execution,
  a: Artifact,
  budget: Budget,
) {
  try {
    const binding = e.workspace_binding;
    if (!binding) return "CURRENT_BINDING_MISSING";
    const scopes = new Scopes(store);
    if (binding.kind === "NONE") {
      if (
        binding.root_path !==
        path.join(fs.realpathSync(store.dir), "workspaces", e.task_id, "work")
      )
        return "CURRENT_BINDING_INVALID";
    } else if (
      !e.scope_id ||
      scopes.conflict(binding.root_path, e.scope_id, e.id)
    ) {
      return "CURRENT_SCOPE_CONFLICT";
    }
    if (scopes.rootFor(e, binding.root_path) !== binding.root_path)
      return "CURRENT_BINDING_INVALID";
    const location = currentArtifactPath(a, e);
    const file = location.current_path;
    if (!file || location.current_state !== "available")
      return (
        "CURRENT_" + (location.current_unavailable_reason ?? "UNAVAILABLE")
      );
    assertTaskPathIsolated(store, file, e.task_id);
    // Bound the actual read even if an external writer grows the file.
    const fd = fs.openSync(
      file,
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK,
    );
    try {
      const before = fs.fstatSync(fd, { bigint: true });
      if (!before.isFile() || before.nlink !== 1n) return "CURRENT_UNSAFE_FILE";
      if (before.size !== BigInt(a.content.bytes))
        return "CURRENT_CONTENT_CHANGED";
      if (a.content.bytes > budget.workspace.remaining)
        return "CURRENT_BYTE_LIMIT";
      budget.workspace.remaining -= a.content.bytes;
      const digest = createHash("sha256");
      const block = Buffer.allocUnsafe(65536);
      let left = a.content.bytes;
      while (left) {
        const n = fs.readSync(fd, block, 0, Math.min(left, block.length), null);
        if (!n) return "CURRENT_CONTENT_CHANGED";
        digest.update(block.subarray(0, n));
        left -= n;
      }
      const after = fs.lstatSync(file, { bigint: true });
      if (
        before.dev !== after.dev ||
        before.ino !== after.ino ||
        before.ctimeNs !== after.ctimeNs ||
        before.size !== after.size ||
        currentArtifactPath(a, e).current_state !== "available" ||
        digest.digest("hex") !== a.content.sha256
      )
        return "CURRENT_CONTENT_CHANGED";
      return null;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return "CURRENT_READ_UNAVAILABLE";
  }
}

function currentRows(
  store: Store,
  e: Execution,
  r: TaskResult,
  proposal: TaskProposal | null,
  budget: Budget,
) {
  const rows = recheckCriteria(store, e, r, budget.cas);
  if (!rows) {
    // No retrospective verification or invented claim, timestamp or predicate.
    return proposal?.acceptance_criteria.map(
      (requirement, i): CriterionView => ({
        id: "C" + (i + 1),
        requirement,
        task_id: e.task_id,
        execution_id: e.id,
        result_id: r.id,
        proposal_version: e.proposal_ref?.sha256 ?? null,
        detail_version: r.detail_ref.sha256,
        claim: null,
        coverage: "none",
        checks: [],
        status: "NOT_VERIFIED",
        reason: "LEGACY_NO_EVIDENCE",
        uncovered: ["LEGACY_NO_EVIDENCE"],
        checked_at: null,
        delivery_status: null,
        observed_at: now(),
      }),
    );
  }
  const issues = new Map<string, string | null>();
  return rows.map((row): CriterionView => {
    const gaps: string[] = [];
    let reason: string | undefined;
    let unmet: string | undefined;
    // Check receipts remain about the identified delivery version. A changed
    // workspace can invalidate a negative content comparison as well as a pass.
    // Independent failures (including nondelivery) still establish UNMET.
    for (const [i, c] of row.checks.entries()) {
      if (c.outcome === "NOT_VERIFIED") continue;
      if (c.evidence?.kind !== "artifact") {
        if (c.outcome === "FAIL") unmet ??= c.reason;
        continue;
      }
      const id = c.evidence.artifact_id;
      if (!issues.has(id)) {
        const a = r.artifacts.find((a) => a.artifact_id === id);
        issues.set(
          id,
          a ? workspaceIssue(store, e, a, budget) : "CURRENT_BINDING_INVALID",
        );
      }
      const issue = issues.get(id);
      if (issue) {
        reason ??= issue;
        gaps.push("CHECK_" + (i + 1) + "_" + issue);
      } else if (c.outcome === "FAIL") unmet ??= c.reason;
    }
    if (!reason) return { ...row, observed_at: now() };
    if (row.claim?.met === false) unmet ??= "DECLARED_UNMET";
    return {
      ...row,
      status: unmet ? "UNMET" : "NOT_VERIFIED",
      reason: unmet ?? reason,
      uncovered: [...row.uncovered, ...gaps],
      observed_at: now(),
    };
  });
}

function blockers(
  store: Store,
  e: Execution,
  proposal: TaskProposal | null,
  budget: Budget,
) {
  const blocked = new Map<string, VerificationBlocker>();
  for (const op of store.indexed<Operation>("Operation", "scope.execution_id", [
    e.id,
  ])) {
    if (
      op.scope.task_id !== e.task_id ||
      op.scope.session_id !== null ||
      op.scope.execution_id !== e.id ||
      !["WAIT_AUTH", "RESULT_UNKNOWN"].includes(op.state)
    )
      continue;
    blocked.set(op.id, {
      operation_id: op.id,
      state: op.state,
      reason: op.state,
    });
  }
  if (proposal && blocked.size) {
    const reader = new TaskEvidence(store, e, budget.cas);
    for (const group of proposal.acceptance_checks ?? []) {
      for (const check of group.checks) {
        if (check.kind !== "operation_stdout") continue;
        const receipt = reader.check(check, proposal, { artifacts: [] }, null);
        const op =
          receipt.evidence?.kind === "operation" &&
          receipt.evidence.operation_id;
        const entry = op && blocked.get(op);
        if (entry && receipt.outcome === "NOT_VERIFIED")
          entry.reason = receipt.reason;
      }
    }
  }
  return [...blocked.values()];
}

// Main and REST use this same read-only observation. Never expose the original
// persisted rows as a fallback when the evidence is no longer readable.
export function observeResult(
  store: Store,
  plan: TaskPlan,
  e: Execution,
  budget = observationBudget(),
) {
  const proposal = visibleProposal(store, plan, e);
  const r = boundResult(store, e);
  if (!r)
    return {
      result: null,
      verification_blockers:
        e.retention_state === "RETIRED"
          ? []
          : blockers(store, e, proposal, budget),
    };
  const rows = currentRows(store, e, r, proposal, budget);
  return {
    result: {
      ...r,
      criterion_results: rows,
      ...(!rows
        ? { criterion_results_unavailable_reason: "PROPOSAL_UNAVAILABLE" }
        : {}),
    },
    verification_blockers: [],
  };
}
