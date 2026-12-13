import { isDeepStrictEqual } from "node:util";
import { validateAssessment } from "./acceptance-checks.ts";
import type { CriterionView } from "./api/contracts.ts";
import type {
  CheckReceipt,
  CriterionAssessment,
  CriterionResult,
  Execution,
  TaskProposal,
  TaskResult,
} from "./contracts.ts";
import { now, shapeDefinition, type Store } from "./store.ts";
import {
  evidenceReason,
  TaskEvidence,
  verificationBudget,
} from "./task-evidence.ts";
export { verificationBudget };

type Detail = { structured_result?: { criteria?: CriterionAssessment[] } };

function verdict(row: CriterionResult, issue?: string) {
  const gaps = row.checks.flatMap((c, i) =>
    c.outcome === "PASS" ? [] : ["CHECK_" + (i + 1) + "_" + c.reason],
  );
  if (row.coverage === "partial") gaps.push("BEYOND_CHECKED_PREDICATES");
  if (row.coverage === "none") gaps.push("NO_OBJECTIVE_CHECKS");
  if (row.claim?.met === "MASTER_JUDGMENT") gaps.push("MASTER_JUDGMENT");
  const decide = (status: CriterionResult["status"], reason: string) => ({
    ...row,
    status,
    reason,
    uncovered: status === "VERIFIED" ? [] : gaps.length ? gaps : [reason],
  });
  const failed = row.checks.find((c) => c.outcome === "FAIL");
  if (failed) return decide("UNMET", failed.reason);
  if (row.claim?.met === false) return decide("UNMET", "DECLARED_UNMET");
  const inconclusive = row.checks.find((c) => c.outcome === "NOT_VERIFIED");
  if (inconclusive) return decide("NOT_VERIFIED", inconclusive.reason);
  if (issue) return decide("NOT_VERIFIED", issue);
  if (row.claim?.met === "MASTER_JUDGMENT")
    return decide("NOT_VERIFIED", "MASTER_JUDGMENT");
  if (!row.claim) return decide("NOT_VERIFIED", "NO_ASSESSMENT");
  if (!row.checks.length) return decide("CLAIMED", "EXECUTOR_CLAIM_ONLY");
  if (row.coverage !== "full")
    return decide("NOT_VERIFIED", "PARTIAL_COVERAGE");
  if (
    row.checks.every((c) =>
      ["artifact_exists", "json_field"].includes(c.predicate.kind),
    )
  )
    return decide("NOT_VERIFIED", "PRESENCE_ONLY");
  return decide("VERIFIED", "ALL_CHECKS_PASSED");
}

// Called only after the guidance gate determines the actual terminal outcome.
// Re-read the persisted detail: a program response or attempted result nested
// under a guidance failure is never an accepted structured assessment.
export function criterionResults(
  evidence: TaskEvidence,
  proposal: TaskProposal,
  proposalVersion: string,
  result: TaskResult,
) {
  const assessments = new Map<string, CriterionAssessment | null>();
  let issue: string | undefined;
  if (proposal.executor.kind === "AGENT") {
    try {
      const detail = evidence.json<Detail>(result.detail_ref);
      for (const assessment of detail?.structured_result?.criteria ?? []) {
        assessments.set(
          assessment.id,
          assessments.has(assessment.id) ? null : assessment,
        );
      }
    } catch (error) {
      issue = "DETAIL_" + evidenceReason(error);
      assessments.clear();
    }
  }
  const groups = new Map(proposal.acceptance_checks?.map((g) => [g.id, g]));
  return proposal.acceptance_criteria.map(
    (requirement, index): CriterionResult => {
      const id = "C" + (index + 1);
      const group = groups.get(id);
      const row: CriterionResult = {
        id,
        requirement,
        task_id: result.task_id,
        execution_id: result.execution_id,
        result_id: result.id,
        proposal_version: proposalVersion,
        detail_version: result.detail_ref.sha256,
        claim: null,
        coverage: group ? (group.coverage ?? "partial") : "none",
        checks: [],
        status: "NOT_VERIFIED",
        reason: "VERIFIER_ERROR",
        uncovered: ["VERIFIER_ERROR"],
        checked_at: now(),
      };
      try {
        const claim = assessments.get(id) ?? null;
        if (claim) validateAssessment(proposal, claim);
        const checks = (group?.checks ?? []).map((predicate): CheckReceipt => {
          try {
            return evidence.check(predicate, proposal, result, claim);
          } catch {
            return {
              predicate,
              outcome: "NOT_VERIFIED",
              reason: "VERIFIER_ERROR",
              evidence: null,
            };
          }
        });
        const decision = verdict(
          { ...row, claim, checks, checked_at: now() },
          issue ??
            (result.outcome === "CANCELLED" || result.outcome === "EXPIRED"
              ? result.outcome
              : undefined),
        );
        // Catch an invalid verifier return here instead of losing the terminal transaction.
        shapeDefinition("CriterionResult", decision);
        return decision;
      } catch {
        return row;
      }
    },
  );
}

// Revalidate historical delivery only. The caller enforces visibility, bounds
// the response, and separately compares current workspace files. No events,
// effects, authority or backfill of pre-verification rows on this path.
export function recheckCriteria(
  store: Store,
  execution: Execution,
  result: TaskResult,
  budget = verificationBudget(),
): CriterionView[] | undefined {
  const saved = result.criterion_results;
  if (!saved) return;
  if (
    result.execution_id !== execution.id ||
    result.task_id !== execution.task_id ||
    result.id !== execution.result_id ||
    (result.scope_id ?? null) !== (execution.scope_id ?? null)
  )
    throw Error("RESULT_BINDING_MISMATCH");
  let fresh: CriterionResult[] = [];
  let issue: string | undefined;
  try {
    const reader = new TaskEvidence(store, execution, budget);
    const ref =
      execution.proposal_ref ??
      store.taskPlanAt(execution.task_id, execution.plan_revision).proposal_ref;
    const proposal = reader.json<TaskProposal>(ref);
    fresh = criterionResults(reader, proposal, ref.sha256, result);
    if (fresh.length !== saved.length) issue = "CRITERIA_MISMATCH";
  } catch (error) {
    issue = "PROPOSAL_" + evidenceReason(error);
  }
  const observed_at = now();
  return saved.map((old, i): CriterionView => {
    const view = { ...old, delivery_status: old.status, observed_at };
    const row = fresh[i];
    const invalidate = (
      reason: string,
      checks?: CheckReceipt[],
    ): CriterionView => ({
      ...view,
      status: "NOT_VERIFIED",
      reason,
      uncovered: [reason],
      claim: null,
      checks:
        checks ??
        old.checks.map((c) => ({ ...c, outcome: "NOT_VERIFIED", reason })),
    });
    if (issue) return invalidate(issue);
    if (
      !row ||
      row.id !== old.id ||
      row.requirement !== old.requirement ||
      old.execution_id !== execution.id ||
      old.task_id !== result.task_id ||
      old.result_id !== result.id ||
      old.proposal_version !== row.proposal_version ||
      old.detail_version !== row.detail_version ||
      old.coverage !== row.coverage ||
      !isDeepStrictEqual(
        old.checks.map((c) => c.predicate),
        row.checks.map((c) => c.predicate),
      )
    )
      return invalidate("CRITERION_BINDING_MISMATCH");
    // Losing a claim removes the delivery verdict, but independent predicates
    // can still report the actual bytes that remain readable.
    const checks = old.checks.map((check, i): CheckReceipt => {
      const current = row.checks[i];
      if (isDeepStrictEqual(current, check)) return check;
      return {
        ...check,
        outcome: "NOT_VERIFIED",
        reason:
          current.outcome === "NOT_VERIFIED"
            ? current.reason
            : "EVIDENCE_CHANGED",
      };
    });
    if (!isDeepStrictEqual(row.claim, old.claim))
      return invalidate(
        row.reason.startsWith("DETAIL_") ? row.reason : "CLAIM_UNAVAILABLE",
        checks,
      );
    if (!isDeepStrictEqual(old.checks, row.checks)) {
      return {
        ...verdict({ ...old, checks }),
        delivery_status: old.status,
        observed_at,
      };
    }
    return old.status === row.status ? view : invalidate("VERDICT_MISMATCH");
  });
}
