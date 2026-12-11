import * as fs from "node:fs";
import type {
  ConditionResult,
  Execution,
  Precondition,
  TaskPlan,
} from "./contracts.ts";
import { stableID, terminal } from "./execution-utils.ts";
import type { SchedulerContext } from "./scheduler-context.ts";
import { occupies } from "./scopes.ts";
import { hash, now } from "./store.ts";

export type ConditionContext = Pick<
  SchedulerContext,
  "proposalFor" | "rootFor" | "safePath" | "scopes" | "store"
>;

type ReasonCode = NonNullable<ConditionResult["reason_code"]>;

type Classification = {
  status: ConditionResult["status"];
  code: ReasonCode;
  reason: string | null;
  /** Stable basis only: no timestamps, sizes, mtimes or other volatile values. */
  basis: string[];
};

const PERMISSION = new Set(["EACCES", "EPERM"]);
const MISSING = new Set(["ENOENT", "ENOTDIR"]);
/** Host path policy rejections: malformed, escaping or link/substitution paths. */
const PATH_REJECTIONS = new Set([
  "INVALID_PATH",
  "INVALID_SCOPE_ROOT",
  "SCOPE_ROOT_RESERVED",
  "SYMLINK_REJECTED",
  "HARDLINK_REJECTED",
  "INVALID_NOTES_PATH",
  "WORLD_ISOLATION_VIOLATION",
]);

const errnoOf = (error: unknown): string | null =>
  typeof (error as NodeJS.ErrnoException | undefined)?.code === "string"
    ? (error as NodeJS.ErrnoException).code!
    : null;
const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

function classified(
  conditionID: string,
  value: Classification,
): ConditionResult {
  return {
    condition_id: conditionID,
    status: value.status,
    checked_at: now(),
    evidence: [],
    reason: value.reason,
    reason_code: value.code,
    error_fingerprint: hash(value.basis.join("|")),
  };
}

const met = (basis: string[]): Classification => ({
  status: "MET",
  code: "MET",
  reason: null,
  basis: ["MET", ...basis],
});

/**
 * Classification of an inspection that could not be completed. `stage`
 * separates the required host root from the checked reference: a missing
 * required root is not ready yet, while a successfully observed absent target
 * is a false predicate handled by the caller.
 *
 * Exported for focused taxonomy tests (path/symlink/permission/I/O); normal
 * callers reach it through evaluateConditions.
 */
export function classifyInspection(
  error: unknown,
  stage: "root" | "path" | "target",
  basis: string[],
): Classification {
  const code = errnoOf(error);
  const message = messageOf(error);
  const detail = code ?? message;
  const unknown = (reasonCode: ReasonCode, reason: string): Classification => ({
    status: "UNKNOWN",
    code: reasonCode,
    reason,
    basis: [...basis, "UNKNOWN", reasonCode, detail],
  });
  if (code && PERMISSION.has(code))
    return unknown("PERMISSION_DENIED", "PERMISSION_DENIED: " + code);
  if (PATH_REJECTIONS.has(message))
    return unknown("INVALID_PATH", "INVALID_PATH: " + message);
  if (
    message === "WORKSPACE_MISSING_OR_UNSAFE" ||
    (code && MISSING.has(code))
  ) {
    if (stage !== "target")
      return unknown("RESOURCE_NOT_READY", "RESOURCE_NOT_READY: " + detail);
    return {
      status: "NOT_MET",
      code: "PREDICATE_FALSE",
      reason: "PREDICATE_FALSE",
      basis: [...basis, "NOT_MET", "PREDICATE_FALSE"],
    };
  }
  return unknown("IO_ERROR", "IO_ERROR: " + detail);
}

function scopeRevision(
  ctx: ConditionContext,
  scopeID: string | null | undefined,
) {
  if (scopeID == null) return 0;
  try {
    return ctx.scopes.get(scopeID).revision;
  } catch {
    return 0;
  }
}

/**
 * Executions currently occupying the same DIRECTORY scope, in deterministic
 * order. Mirrors Scopes.dispatchReason without replacing that authority.
 */
function occupiers(ctx: ConditionContext, e: Execution): string[] {
  return ctx.store
    .all<Execution>("Execution")
    .filter(
      (other) =>
        other.id !== e.id &&
        other.scope_id === e.scope_id &&
        other.workspace_binding?.kind === "DIRECTORY" &&
        (occupies(ctx.store, other) || ctx.scopes.isRunning(other.id)),
    )
    .map((other) => other.id)
    .sort();
}

function scopeFailure(
  ctx: ConditionContext,
  e: Execution,
  error: unknown,
): Classification {
  const code = errnoOf(error);
  const message = messageOf(error);
  const basis = ["scope", e.scope_id ?? "shared"];
  const unknown = (reasonCode: ReasonCode, reason: string): Classification => ({
    status: "UNKNOWN",
    code: reasonCode,
    reason,
    basis: [...basis, "UNKNOWN", reasonCode, code ?? message],
  });
  // A missing Scope record is a rejected authorization reference, not I/O.
  if (message === "SCOPE_NOT_FOUND")
    return {
      status: "NOT_MET",
      code: "OUT_OF_SCOPE",
      reason: message,
      basis: [...basis, "NOT_MET", "OUT_OF_SCOPE", message],
    };
  if (code && PERMISSION.has(code)) return unknown("PERMISSION_DENIED", code);
  if (PATH_REJECTIONS.has(message)) return unknown("INVALID_PATH", message);
  if (message === "WORKSPACE_MISSING_OR_UNSAFE")
    return unknown("RESOURCE_NOT_READY", message);
  if (code && MISSING.has(code)) return unknown("RESOURCE_NOT_READY", code);
  return unknown("IO_ERROR", code ?? message);
}

export function scopeConditionID(eid: string) {
  return stableID(eid + ":scope");
}

/**
 * Effective Scope dispatch validation as a prerequisite condition, evaluated
 * before READY and re-recorded unchanged by the final dispatch recheck. The
 * authorization decision itself stays in Scopes/rootFor; this only classifies
 * it and freezes a stable basis.
 */
export function scopeGate(
  ctx: ConditionContext,
  e: Execution,
): ConditionResult {
  const conditionID = scopeConditionID(e.id);
  let denial: string | null = null;
  try {
    denial = ctx.scopes.dispatchReason(e);
    ctx.rootFor(e);
  } catch (error) {
    return classified(conditionID, scopeFailure(ctx, e, error));
  }
  if (!denial)
    return classified(
      conditionID,
      met(["scope", e.scope_id ?? "shared", "dispatchable"]),
    );
  if (denial === "SCOPE_BUSY")
    return classified(conditionID, {
      status: "NOT_MET",
      code: "SCOPE_BUSY",
      reason: "SCOPE_BUSY",
      basis: [
        "SCOPE_BUSY",
        "scope",
        e.scope_id ?? "shared",
        ...occupiers(ctx, e),
      ],
    });
  // SCOPE_ARCHIVED / SCOPE_ROOT_CONFLICT and any other rejection are denials.
  return classified(conditionID, {
    status: "NOT_MET",
    code: "OUT_OF_SCOPE",
    reason: denial,
    basis: [
      "OUT_OF_SCOPE",
      denial,
      "scope",
      e.scope_id ?? "shared",
      String(scopeRevision(ctx, e.scope_id)),
    ],
  });
}

/**
 * A missing EXECUTION_SUCCEEDED target is RESOURCE_NOT_READY only when a
 * durable host record already names that execution identity as expected but
 * not yet created. Execution IDs are allocated at creation time today, so no
 * producer creates such a reference; reading the two host-owned lists that
 * carry execution identities keeps the classification honest instead of
 * inventing a reservation table.
 */
function expectedExecution(ctx: ConditionContext, target: string) {
  return (
    ctx.store
      .all<TaskPlan>("TaskPlan")
      .some((p) => p.active_execution_ids.includes(target)) ||
    ctx.store
      .all<Execution>("Execution")
      .some((e) => e.pending_followup_ids.includes(target))
  );
}

function executionSucceeded(
  ctx: ConditionContext,
  c: Precondition,
): ConditionResult {
  const basis = ["EXECUTION_SUCCEEDED", c.target];
  const target = ctx.store.find<Execution>("Execution", c.target);
  if (!target) {
    const reasonCode: ReasonCode = expectedExecution(ctx, c.target)
      ? "RESOURCE_NOT_READY"
      : "INVALID_REFERENCE";
    return classified(c.condition_id, {
      status: "UNKNOWN",
      code: reasonCode,
      reason: reasonCode + ": " + c.target,
      basis: [...basis, "UNKNOWN", reasonCode],
    });
  }
  if (target.state === "SUCCEEDED")
    return classified(c.condition_id, met(basis));
  if (terminal(target))
    return classified(c.condition_id, {
      status: "NOT_MET",
      code: "UPSTREAM_TERMINAL_NOT_SUCCEEDED",
      reason: "UPSTREAM_TERMINAL_NOT_SUCCEEDED: " + target.state,
      basis: [
        ...basis,
        "NOT_MET",
        "UPSTREAM_TERMINAL_NOT_SUCCEEDED",
        target.state,
      ],
    });
  return classified(c.condition_id, {
    status: "NOT_MET",
    code: "PREDICATE_FALSE",
    reason: "PREDICATE_FALSE: " + target.state,
    basis: [...basis, "NOT_MET", "PREDICATE_FALSE", target.state],
  });
}

function resourcePresent(
  ctx: ConditionContext,
  e: Execution,
  c: Precondition,
): ConditionResult {
  const basis = ["RESOURCE_PRESENT", c.target];
  // Separate the required root from the reference so a missing root is
  // RESOURCE_NOT_READY while a successfully checked absent target is a false
  // predicate. existsSync masked both cases as NOT_MET before.
  try {
    ctx.rootFor(e);
  } catch (error) {
    return classified(c.condition_id, classifyInspection(error, "root", basis));
  }
  let target: string;
  try {
    target = ctx.safePath(e, c.target);
  } catch (error) {
    return classified(c.condition_id, classifyInspection(error, "path", basis));
  }
  try {
    fs.statSync(target);
  } catch (error) {
    return classified(
      c.condition_id,
      classifyInspection(error, "target", basis),
    );
  }
  return classified(c.condition_id, met(basis));
}

/**
 * Only the local executor is a registered device today and no host probe exists
 * for other targets, so a completed check reports them known-unavailable. The
 * UNKNOWN/DEVICE_UNAVAILABLE row stays unimplemented here rather than invented:
 * it needs a real device inspection that this repository does not have.
 */
function deviceAvailable(c: Precondition): ConditionResult {
  const basis = ["DEVICE_AVAILABLE", c.target];
  if (c.target === "local") return classified(c.condition_id, met(basis));
  return classified(c.condition_id, {
    status: "NOT_MET",
    code: "DEVICE_UNAVAILABLE",
    reason: "DEVICE_UNAVAILABLE: " + c.target,
    basis: [...basis, "NOT_MET", "DEVICE_UNAVAILABLE"],
  });
}

export function precondition(
  ctx: ConditionContext,
  e: Execution,
  c: Precondition,
): ConditionResult {
  if (c.kind === "EXECUTION_SUCCEEDED") return executionSucceeded(ctx, c);
  if (c.kind === "RESOURCE_PRESENT") return resourcePresent(ctx, e, c);
  if (c.kind === "DEVICE_AVAILABLE") return deviceAvailable(c);
  // Unreachable for the frozen kind union; never silently report MET.
  return classified(c.condition_id, {
    status: "UNKNOWN",
    code: "INVALID_REFERENCE",
    reason: "UNSUPPORTED_PRECONDITION: " + String(c.kind),
    basis: ["UNSUPPORTED_PRECONDITION", String(c.kind), c.target],
  });
}

/**
 * Canonical condition set for an execution: declared preconditions first and
 * the Scope dispatch gate last, so diagnostics keep the gate at the tail.
 */
export function evaluateConditions(
  ctx: ConditionContext,
  e: Execution,
): ConditionResult[] {
  return [
    ...ctx.proposalFor(e).preconditions.map((c) => precondition(ctx, e, c)),
    scopeGate(ctx, e),
  ];
}

const key = (c: ConditionResult) =>
  JSON.stringify([
    c.condition_id,
    c.status,
    c.reason_code ?? null,
    c.reason,
    c.error_fingerprint ?? null,
    c.evidence,
  ]);

/**
 * Equality of persisted versus freshly evaluated results. checked_at is
 * excluded by design: it records the check that established the persisted
 * result, so a stable check must not look like a change.
 */
export function sameConditions(
  persisted: ConditionResult[] | undefined,
  current: ConditionResult[],
) {
  const before = (persisted ?? []).map(key).sort();
  const after = current.map(key).sort();
  return (
    before.length === after.length &&
    before.every((value, index) => value === after[index])
  );
}
