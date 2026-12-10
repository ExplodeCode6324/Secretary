import type {
  DecisionKind,
  DecisionRequest,
  Execution,
  ExternalSession,
  ProgramRegistration,
  Scope,
} from "./contracts.ts";
import type { WaitingKind } from "./api/contracts.ts";
import { hash } from "./store.ts";
export const stableID = (text: string) => {
  const h = hash(text);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
export const scopeOf = (e: Execution): Scope => ({
  session_id: null,
  task_id: e.task_id,
  execution_id: e.id,
});
export const terminal = (e: Execution) =>
  ["SUCCEEDED", "FAILED", "CANCELLED", "EXPIRED"].includes(e.state);

export function waitingKindOf(
  e: Pick<Execution, "state" | "unknown_operation_ids"> | null | undefined,
): WaitingKind {
  if (!e) return "NONE";
  if (e.state === "RESULT_UNKNOWN" || e.unknown_operation_ids.length > 0)
    return "UNKNOWN_EFFECT";
  if (e.state === "WAIT_AUTH") return "AUTHORIZATION";
  if (e.state === "WAIT_DECISION") return "DECISION";
  return "NONE";
}

export function decisionKindOf(
  d: Pick<DecisionRequest, "kind" | "guidance_ids" | "required_answerer">,
): DecisionKind {
  if (d.kind) return d.kind;
  if (d.guidance_ids?.length) return "GUIDANCE_CONFLICT";
  if (d.required_answerer === "MASTER") return "MASTER_DECISION";
  return "INFO_REQUIRED";
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

export function extractExternalSession(
  result: unknown,
  program: Pick<ProgramRegistration, "id" | "name" | "supports_resume">,
  defaultCwd: string,
): ExternalSession | null {
  if (!result || typeof result !== "object" || Array.isArray(result))
    return null;
  const obj = result as Record<string, unknown>;
  const nested =
    obj.external_session &&
    typeof obj.external_session === "object" &&
    !Array.isArray(obj.external_session)
      ? (obj.external_session as Record<string, unknown>)
      : null;
  const source = nested ?? obj;
  const sessionID = nonEmptyString(source.session_id);
  if (!sessionID) return null;
  const adapter =
    nonEmptyString(source.adapter) ??
    nonEmptyString(program.name) ??
    program.id;
  const resumeCommand = nonEmptyString(source.resume_command);
  const cwd = nonEmptyString(source.cwd) ?? nonEmptyString(defaultCwd);
  const resumable =
    typeof source.resumable === "boolean"
      ? source.resumable
      : Boolean(program.supports_resume);
  return {
    adapter,
    session_id: sessionID,
    resume_command: resumeCommand,
    cwd,
    resumable,
  };
}

/** Creation-ordered executions: a newer same-task execution supersedes failure. */
export function actionableFailure(e: Execution, executions: Execution[]) {
  return (
    e.state === "FAILED" &&
    !executions
      .slice(executions.indexOf(e) + 1)
      .some((n) => n.task_id === e.task_id)
  );
}
