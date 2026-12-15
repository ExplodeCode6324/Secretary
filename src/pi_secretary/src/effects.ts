import { guidanceFor } from "./guidance.ts";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { BACKGROUND_CONTEXT } from "../../pi_resource/packages/agent/src/harness/context.ts";
import { NodeExecutionEnv } from "../../pi_resource/packages/agent/src/harness/env/nodejs.ts";
import { createWriteTool } from "../../pi_resource/packages/agent/src/harness/tools/write.ts";
import type { Execution, Operation, ProgramRegistration } from "./contracts.ts";
import {
  extractExternalSession,
  scopeOf,
  terminal,
} from "./execution-utils.ts";
import { invocation } from "./executor-invocation.ts";
import {
  inspectProcess,
  LaunchAttempt,
  launchProcess,
  persistStop,
  requestStop,
} from "./process-control.ts";
import type { SchedulerContext } from "./scheduler-context.ts";
import { relativePath } from "./scopes.ts";
import { shellEnvironment, type ShellExecution } from "./shell-policy.ts";
import { base, hash, now, revise } from "./store.ts";
import {
  assertNoHardlinkIfExists,
  assertTaskPathIsolated,
  prepareTaskSandbox,
  readRegularFileNoLinks,
} from "./task-sandbox.ts";

type EffectsContext = Pick<
  SchedulerContext,
  | "auth"
  | "conditions"
  | "feedback"
  | "fileRevision"
  | "finish"
  | "rootFor"
  | "safePath"
  | "scopes"
  | "setState"
  | "settleUnknownExecution"
  | "stopChild"
  | "store"
  | "workspace"
>;

export function rootFor(this: EffectsContext, e: Execution) {
  return this.scopes.rootFor(e, path.join(this.workspace, e.task_id, "work"));
}

export function safePath(this: EffectsContext, e: Execution, relative: string) {
  const target = relativePath(this.rootFor(e), relative);
  assertTaskPathIsolated(this.store, target, e.task_id);
  assertNoHardlinkIfExists(target);
  return target;
}

export async function applyShell(
  this: EffectsContext,
  op: Operation,
  entry: { child?: ChildProcess },
) {
  const eid = op.scope.execution_id!;
  const e = this.store.get<Execution>("Execution", eid);
  const params = this.store.read<{
    command: string;
    execution?: ShellExecution;
    timeout: number;
    cwd: string;
  }>(op.action.parameters_ref);
  const cwd = this.rootFor(e);
  this.safePath(e, ".shell-path-check");
  if (params.cwd !== cwd || op.action.resource !== cwd)
    throw Error("RESOURCE_CHANGED");
  if (this.conditions(e).some((c) => c.status !== "MET"))
    throw Error("PRECONDITION_CHANGED");
  guidanceFor(this.store).retire(eid);
  if (
    guidanceFor(this.store).isRetired(
      this.store.get<Operation>("Operation", op.id),
    )
  )
    return { guidance_deferred: true, operation_id: op.id };
  const readonly = op.rule_id === "builtin:readonly-shell";
  const argv = readonly
    ? params.execution!.argv
    : ["/bin/bash", "--noprofile", "--norc", "-c", params.command];
  const sandbox = prepareTaskSandbox(this.store, e, {
    operationID: op.id,
    taskRoot: cwd,
  });
  let shell: ReturnType<typeof this.auth.dispatchShell>;
  try {
    shell = this.auth.dispatchShell(op);
  } catch (error) {
    sandbox.cleanup();
    if (error instanceof Error && error.message === "TASK_MODE_CHANGED") {
      const updated = this.store.get<Operation>("Operation", op.id);
      this.setState(eid, "WAIT_AUTH", {
        waiting_request_ids: updated.authorization_id
          ? [updated.authorization_id]
          : [],
      });
      return {
        operation_id: updated.id,
        state: updated.state,
        authorization_id: updated.authorization_id,
      };
    }
    throw error;
  }
  let stdout = "",
    stderr = "",
    timed_out = false,
    truncated = false;
  const attempt = new LaunchAttempt(shell);
  let launched: Awaited<ReturnType<typeof launchProcess>> | undefined;
  let result: Awaited<NonNullable<typeof launched>["closed"]> = {
    exit_code: null,
    signal: null,
  };
  let deferred: string[] = [];
  let cancelled = false;
  let timer: NodeJS.Timeout | undefined;
  let beforeStart:
    "SHELL_GUIDANCE_ERROR" | "SHELL_EXECUTION_READ_ERROR" | undefined;
  try {
    launched = await launchProcess(
      this.store,
      op.id,
      argv,
      cwd,
      readonly
        ? { ...params.execution!.env, HOME: sandbox.home, TMPDIR: sandbox.tmp }
        : shellEnvironment({ home: sandbox.home, tmp: sandbox.tmp }),
      sandbox.sandbox,
      attempt,
    );
    const child = launched.child;
    child.stdin!.end();
    entry.child = child;
    const limit = 4 * 1024 * 1024;
    const capture = (b: Buffer, stream: "stdout" | "stderr") => {
      const current = stream === "stdout" ? stdout : stderr;
      if (Buffer.byteLength(current) + b.length > limit) {
        truncated = true;
        this.stopChild(child);
      } else if (stream === "stdout") stdout += b.toString();
      else stderr += b.toString();
    };
    child.stdout!.on("data", (b) => capture(b, "stdout"));
    child.stderr!.on("data", (b) => capture(b, "stderr"));
    timer = setTimeout(() => {
      timed_out = true;
      this.stopChild(child);
    }, params.timeout * 1000);
    beforeStart = "SHELL_GUIDANCE_ERROR";
    deferred = guidanceFor(this.store)
      .obsolete(op)
      .map((g) => g.id);
    beforeStart = "SHELL_EXECUTION_READ_ERROR";
    cancelled = this.store.get<Execution>("Execution", eid).cancel_requested;
    beforeStart = undefined;
    if (deferred.length || cancelled) requestStop(child);
    else launched.start();
    result = await launched.closed;
  } catch (error) {
    // Preserve the failing step without publishing raw host errors.
    launched?.abort(beforeStart);
    if (!attempt.error) throw error; // No durable launch revision to settle.
  } finally {
    clearTimeout(timer);
    entry.child = undefined;
    try {
      sandbox.cleanup();
      // Seatbelt cleanup is best effort and can suppress unlink errors.
      if (
        sandbox.sandbox.kind === "seatbelt" &&
        fs.lstatSync(sandbox.sandbox.profile_path, { throwIfNoEntry: false })
      )
        attempt.cleanupErrors.push("SANDBOX_CLEANUP_FAILED");
    } catch {
      attempt.cleanupErrors.push("SANDBOX_CLEANUP_FAILED");
    }
  }

  const { stopped, launch } = attempt.evidence(result);
  const notStarted = launch.proof !== null;
  const unknown =
    !notStarted &&
    (!!attempt.error ||
      timed_out ||
      truncated ||
      result.signal !== null ||
      result.exit_code === null);
  const receipt = {
    command: params.command,
    cwd,
    stdout,
    stderr,
    ...result,
    ...(notStarted && deferred.length ? { guidance_deferred: true } : {}),
    timed_out,
    truncated,
  };
  const failure =
    attempt.error ??
    result.error ??
    (deferred.length
      ? "GUIDANCE_DEFERRED"
      : cancelled
        ? "PROCESS_CANCELLED"
        : notStarted
          ? "PROCESS_NOT_STARTED"
          : timed_out
            ? "PROCESS_TIMEOUT"
            : truncated
              ? "OUTPUT_LIMIT"
              : result.signal !== null
                ? "COMMAND_SIGNAL"
                : "PROCESS_RESULT_MISSING");
  const settled = shell.finish(
    stopped ? "STOPPED" : "UNCONFIRMED",
    {
      ...receipt,
      ...(notStarted || unknown
        ? { error: failure, not_started: notStarted ? true : null }
        : {}),
      ...(notStarted || unknown || attempt.cleanupErrors.length
        ? { cleanup_errors: attempt.cleanupErrors }
        : {}),
    },
    notStarted ? "NOT_APPLIED" : unknown ? "UNKNOWN" : "APPLIED",
    notStarted || unknown ? launch : undefined,
  );
  if (result.not_started && deferred.length) {
    guidanceFor(this.store).retire(eid);
    this.store.commit([
      revise(settled, {
        guidance_supersession: {
          reason: "SUPERSEDED_BY_GUIDANCE",
          guidance_ids: deferred,
          at: now(),
          evidence: this.store.put({
            operation_id: op.id,
            not_started: true,
            receipt: settled.receipt,
          }),
        },
      }),
    ]);
  }
  if (unknown || !stopped) {
    this.setState(
      eid,
      "RESULT_UNKNOWN",
      {},
      {
        summary: unknown
          ? "Shell interrupted; effects require verification, do not retry"
          : "Shell process stop unconfirmed; inspect the process group before continuing",
        detail: this.store.put({
          operation_id: settled.id,
          effect: settled.effect,
          stopped,
          ...(notStarted || unknown ? { error: failure } : {}),
        }),
      },
    );
  }
  if (attempt.error || result.error) throw Error(failure);
  return receipt;
}

export function fileRevision(this: EffectsContext, target: string): string {
  try {
    const stat = fs.lstatSync(target);
    if (!stat.isFile() || stat.isSymbolicLink())
      throw Error("INVALID_RESOURCE");
    if (stat.nlink > 1) throw Error("HARDLINK_REJECTED");
    return hash(readRegularFileNoLinks(target));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "ABSENT";
    throw error;
  }
}

export async function applyWrite(this: EffectsContext, op: Operation) {
  const e = this.store.get<Execution>("Execution", op.scope.execution_id!);
  if (e.cancel_requested || terminal(e)) throw Error("EXECUTION_NOT_ACTIVE");
  const params = this.store.read<{ path: string; content: string }>(
    op.action.parameters_ref,
  );
  const target = this.safePath(e, params.path);
  if (target !== op.action.resource) throw Error("RESOURCE_CHANGED");
  if (op.action.expected_resource_revision !== this.fileRevision(target))
    throw Error(
      "RESOURCE_REVISION_CHANGED: prepare a new operation and approval",
    );
  if (this.conditions(e).some((c) => c.status !== "MET"))
    throw Error("PRECONDITION_CHANGED");
  const eid = op.scope.execution_id!;
  guidanceFor(this.store).retire(eid);
  if (
    guidanceFor(this.store).isRetired(
      this.store.get<Operation>("Operation", op.id),
    )
  )
    return { guidance_deferred: true, operation_id: op.id };
  try {
    this.auth.dispatch(op.id);
  } catch (error) {
    if (error instanceof Error && error.message === "TASK_MODE_CHANGED") {
      const updated = this.store.get<Operation>("Operation", op.id);
      this.setState(e.id, "WAIT_AUTH", {
        waiting_request_ids: updated.authorization_id
          ? [updated.authorization_id]
          : [],
      });
      return {
        operation_id: updated.id,
        state: updated.state,
        authorization_id: updated.authorization_id,
      };
    }
    throw error;
  }
  try {
    const tool = createWriteTool();
    const result = await tool.execute(
      op.id,
      { ...params, path: target },
      () => {},
      {
        env: new NodeExecutionEnv({
          cwd: this.rootFor(e),
        }),
      },
      invocation(op.id),
      BACKGROUND_CONTEXT,
    );
    const fd = fs.openSync(
      target,
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW,
    );
    let bytes: Buffer;
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile()) throw Error("INVALID_RESOURCE");
      if (stat.nlink > 1) throw Error("HARDLINK_REJECTED");
      fs.fsyncSync(fd);
      bytes = fs.readFileSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    const evidence = this.store.put(bytes, "text/plain");
    return this.auth.finish(op.id, { result, evidence });
  } catch (error) {
    this.auth.finish(op.id, { error: String(error) }, "UNKNOWN");
    this.setState(
      e.id,
      "RESULT_UNKNOWN",
      {},
      {
        summary: "File write result unknown; verify before retrying",
        detail: this.store.put({ operation_id: op.id, error: String(error) }),
      },
    );
    throw error;
  }
}

export function verifyWrite(this: EffectsContext, operationID: string) {
  const op = this.store.get<Operation>("Operation", operationID);
  if (
    op.state !== "RESULT_UNKNOWN" ||
    op.action.action !== "file.write" ||
    !op.scope.execution_id
  )
    throw Error("NO_VERIFIER_FOR_OPERATION");
  const e = this.store.get<Execution>("Execution", op.scope.execution_id);
  const params = this.store.read<{ path: string; content: string }>(
    op.action.parameters_ref,
  );
  const target = this.safePath(e, params.path);
  let bytes: Buffer;
  try {
    bytes = readRegularFileNoLinks(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      return { verified: false, state: "RESULT_UNKNOWN" };
    throw error;
  }
  if (target !== op.action.resource || hash(bytes) !== hash(params.content))
    return { verified: false, state: "RESULT_UNKNOWN" };
  const evidence = this.store.put(bytes, "text/plain");
  this.auth.finish(
    op.id,
    {
      verified_postcondition: "Exact requested file content is present",
      evidence,
    },
    "APPLIED",
  );
  this.settleUnknownExecution(e.id);
  return { verified: true, evidence };
}

export function registerProgram(
  this: EffectsContext,
  entrypoint: string,
  name: string,
  options: {
    supports_resume?: boolean;
    supports_task_mode_strict?: boolean;
    supports_world_isolation?: boolean;
  } = {},
) {
  const absolute = path.resolve(entrypoint);
  const code = fs.readFileSync(absolute);
  const r: ProgramRegistration = {
    schema_version: 1,
    record_type: "ProgramRegistration",
    ...base(),
    state: "ENABLED",
    name,
    description:
      "Runs a manually reviewed Node script inside the task OS sandbox; internal operations are authorized as a whole.",
    entrypoint: absolute,
    code_digest: hash(code),
    parameters_schema: this.store.put({
      type: "object",
      properties: { goal: { type: "string" } },
      required: ["goal"],
      additionalProperties: false,
    }),
    result_schema: this.store.put({
      type: "object",
      properties: { summary: { type: "string" } },
      required: ["summary"],
    }),
    preconditions: [],
    operation_kinds: ["program.run"],
    supports_resume: options.supports_resume ?? false,
    maintained_by: "HUMAN",
    validation_ref: this.store.put({
      entrypoint: absolute,
      code_digest: hash(code),
      confirmed_at: now(),
    }),
    ...(options.supports_task_mode_strict !== undefined
      ? { supports_task_mode_strict: options.supports_task_mode_strict }
      : {}),
    ...(options.supports_world_isolation !== undefined
      ? { supports_world_isolation: options.supports_world_isolation }
      : {}),
  };
  this.store.commit(
    [r],
    [this.store.event("program.registered", r, undefined, "MASTER_UI")],
  );
  return r;
}

export async function program(
  this: EffectsContext,
  eid: string,
  program: ProgramRegistration,
  params: unknown,
  opID: string,
  entry: { child?: ChildProcess },
) {
  const e = this.store.get<Execution>("Execution", eid);
  const validator = new Ajv2020();
  if (
    !validator.validate(
      this.store.read<object>(program.parameters_schema),
      params,
    )
  )
    throw Error("INVALID_PROGRAM_PARAMETERS");
  const sandbox = prepareTaskSandbox(this.store, e, {
    operationID: opID,
    taskRoot: this.rootFor(e),
    programEntrypoint: program.entrypoint,
  });
  let launched: Awaited<ReturnType<typeof launchProcess>>;
  try {
    launched = await launchProcess(
      this.store,
      opID,
      [process.execPath, program.entrypoint],
      this.rootFor(e),
      {
        PATH: process.env.PATH,
        HOME: sandbox.home,
        TMPDIR: sandbox.tmp,
        LANG: "en_US.UTF-8",
      },
      sandbox.sandbox,
    );
  } catch (error) {
    sandbox.cleanup();
    throw error;
  }
  const child = launched.child;
  entry.child = child;
  let output = "",
    error = "";
  let overflow = false;
  child.stdout!.on("data", (b) => {
    this.store.commit(
      [],
      [
        this.store.event(
          "program.stdout",
          this.store.put(Buffer.from(b), "text/plain"),
          scopeOf(e),
          "PROGRAM",
        ),
      ],
    );
    if (output.length + b.length > 4 * 1024 * 1024) {
      overflow = true;
      this.stopChild(child);
    } else output += String(b);
  });
  child.stderr!.on("data", (b) => {
    this.store.commit(
      [],
      [
        this.store.event(
          "program.stderr",
          this.store.put(Buffer.from(b), "text/plain"),
          scopeOf(e),
          "PROGRAM",
        ),
      ],
    );
    if (error.length < 4 * 1024 * 1024) error += String(b);
  });
  child.stdin!.on("error", () => {});
  const parentSession =
    program.supports_resume && e.continuation_of
      ? this.store.find<Execution>("Execution", e.continuation_of)
          ?.external_session
      : null;
  const resumeSessionID =
    parentSession?.resumable && parentSession.session_id
      ? parentSession.session_id
      : undefined;
  child.stdin!.end(
    JSON.stringify({
      execution_id: eid,
      parameters: params,
      ...(resumeSessionID ? { resume_session_id: resumeSessionID } : {}),
    }),
  );
  if (this.store.get<Execution>("Execution", eid).cancel_requested)
    requestStop(child);
  else launched.start();
  let processResult: Awaited<typeof launched.closed>;
  try {
    processResult = await launched.closed;
  } finally {
    sandbox.cleanup();
  }
  const { exit_code: code } = processResult;
  persistStop(
    this.store,
    opID,
    inspectProcess(this.store.get<Operation>("Operation", opID).process!),
  );
  entry.child = undefined;
  if (processResult.not_started) {
    this.auth.finish(
      opID,
      { ...processResult, stdout: output, stderr: error },
      "NOT_APPLIED",
    );
    if (processResult.error === "TASK_SANDBOX_UNAVAILABLE") {
      this.finish(eid, "FAILED", {
        reason: "TASK_SANDBOX_UNAVAILABLE",
      });
      return;
    }
    this.finish(eid, "CANCELLED", {
      reason: "Program cancelled before start",
    });
    return;
  }
  try {
    if (code !== 0 || overflow) throw Error("PROGRAM_EFFECT_UNCONFIRMED");
    const result = JSON.parse(output);
    if (
      !validator.validate(
        this.store.read<object>(program.result_schema),
        result,
      )
    )
      throw Error("INVALID_PROGRAM_RESULT");
    const outcome = result as { outcome?: string; effect?: string };
    if (
      outcome.outcome != null &&
      !["SUCCEEDED", "FAILED"].includes(outcome.outcome)
    )
      throw Error("UNSUPPORTED_PROGRAM_OUTCOME");
    const externalSession = extractExternalSession(
      result,
      program,
      this.rootFor(e),
    );
    if (externalSession) {
      const currentExec = this.store.get<Execution>("Execution", eid);
      this.store.commit([
        revise(currentExec, { external_session: externalSession }),
      ]);
    }
    this.auth.finish(
      opID,
      { result, stdout: output, stderr: error, code },
      outcome.effect === "NOT_APPLIED" ? "NOT_APPLIED" : "APPLIED",
    );
    this.finish(
      eid,
      outcome.outcome === "FAILED" ? "FAILED" : "SUCCEEDED",
      result,
    );
  } catch (err) {
    this.auth.finish(
      opID,
      { stdout: output, stderr: error, code, error: String(err) },
      "UNKNOWN",
    );
    this.setState(
      eid,
      "RESULT_UNKNOWN",
      {},
      {
        summary: "Program result unknown; no automatic retry",
        detail: this.store.put({
          stdout: output,
          stderr: error,
          code,
          error: String(err),
        }),
      },
    );
  }
}

export function stopChild(this: EffectsContext, child: ChildProcess) {
  requestStop(child);
}
