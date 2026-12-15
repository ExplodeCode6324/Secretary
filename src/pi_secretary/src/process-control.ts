import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { Readable, Writable } from "node:stream";
import { Store, id, revise } from "./store.ts";
import type { Operation } from "./contracts.ts";
import type { TaskSandboxSpec } from "./task-sandbox.ts";

const runner = fileURLToPath(new URL("./process-runner.py", import.meta.url));
type Process = NonNullable<Operation["process"]>;
export type ProcessStatus = "RUNNING" | "STOPPED" | "UNCONFIRMED";
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
export function inspectProcess(
  record: Process,
  signal?: "term" | "kill",
): ProcessStatus {
  if (record.state === "STOPPED" || record.state === "STARTING")
    return "STOPPED";
  if (!record.pid || !record.machine || !record.boot || !record.start)
    return "UNCONFIRMED";
  const result = spawnSync(
    "python3",
    [runner, signal ? "--" + signal : "--probe"],
    {
      input: JSON.stringify(record),
      encoding: "utf8",
      timeout: 5000,
    },
  );
  if (result.status !== 0) return "UNCONFIRMED";
  try {
    return JSON.parse(result.stdout).status as ProcessStatus;
  } catch {
    return "UNCONFIRMED";
  }
}
export async function stopProcess(record: Process): Promise<ProcessStatus> {
  let status = inspectProcess(record);
  for (const signal of ["term", "kill"] as const) {
    if (status !== "RUNNING") return status;
    status = inspectProcess(record, signal);
    if (status === "STOPPED") return status;
    const until = Date.now() + 2000;
    do {
      await wait(40);
      status = inspectProcess(record);
    } while (status !== "STOPPED" && Date.now() < until);
  }
  return status === "STOPPED" ? status : "UNCONFIRMED";
}
export function persistStop(
  store: Store,
  operationID: string,
  status: ProcessStatus,
) {
  const op = store.get<Operation>("Operation", operationID);
  if (!op.process || op.process.state === "STOPPED") return;
  store.commit([
    revise(op, {
      process: {
        ...op.process,
        state: status === "STOPPED" ? "STOPPED" : "UNCONFIRMED",
      },
    }),
  ]);
}
type NativeResult = {
  exit_code: number | null;
  signal: number | null;
  not_started?: true;
  error?: "TASK_SANDBOX_UNAVAILABLE";
};
type LaunchError =
  | "PROCESS_SPAWN_FAILED"
  | "PROCESS_ERROR"
  | "SHELL_GUIDANCE_ERROR"
  | "SHELL_EXECUTION_READ_ERROR"
  | "PROCESS_NOT_READY"
  | "PROCESS_START_TIMEOUT"
  | "PROCESS_IDENTITY_MISMATCH"
  | "INVALID_PROCESS_RESULT"
  | "PROCESS_PIPE_ERROR"
  | "PROCESS_WRITE_FAILED"
  | "PROCESS_RESULT_MISSING";

function nativeResult(result: Record<string, unknown>): NativeResult {
  const keys = Object.keys(result).sort().join();
  if (result.not_started === true) {
    if (keys === "not_started")
      return { not_started: true, exit_code: null, signal: null };
    if (
      keys === "error,not_started" &&
      result.error === "TASK_SANDBOX_UNAVAILABLE"
    )
      return {
        not_started: true,
        exit_code: null,
        signal: null,
        error: result.error,
      };
  }
  const { exit_code, signal } = result;
  if (
    keys === "exit_code,signal" &&
    (exit_code === null ||
      (typeof exit_code === "number" &&
        Number.isSafeInteger(exit_code) &&
        exit_code >= 0)) &&
    (signal === null ||
      (typeof signal === "number" &&
        Number.isSafeInteger(signal) &&
        signal > 0)) &&
    (exit_code === null || signal === null)
  )
    return { exit_code, signal };
  throw Error("INVALID_PROCESS_RESULT");
}

// A live attempt is never reconstructed from a persisted STARTING projection.
export class LaunchAttempt {
  constructor(
    readonly shell?: ReturnType<
      import("./authorization.ts").Authorization["dispatchShell"]
    >,
  ) {}
  spawn: "SYNC_THROW" | "ENOENT" | "CREATED" | "UNKNOWN" = "UNKNOWN";
  pid: number | null = null;
  identity?: Process;
  wrapperCode: number | null = null;
  wrapperSignal: NodeJS.Signals | null = null;
  error?: LaunchError;
  attempted = false;
  gate: "PENDING" | "READY" | "CLOSED" = "PENDING";
  cleanupErrors: string[] = [];

  private get exited() {
    return this.wrapperSignal === null
      ? Number.isInteger(this.wrapperCode) && this.wrapperCode! >= 0
      : this.wrapperCode === null && typeof this.wrapperSignal === "string";
  }

  private probe() {
    if (this.spawn === "SYNC_THROW" || this.spawn === "ENOENT")
      return "NO_GROUP";
    if (this.identity) return "IDENTITY_" + inspectProcess(this.identity);
    if (
      this.error !== "PROCESS_NOT_READY" ||
      this.spawn !== "CREATED" ||
      !this.exited ||
      !this.pid ||
      !["darwin", "linux"].includes(process.platform)
    )
      return "UNCONFIRMED";
    try {
      // One local signal-zero syscall. No polling and no historical PID lookup.
      process.kill(-this.pid, 0);
      return "DETACHED_PRESENT";
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      return code === "ESRCH" || code === "EPERM"
        ? "DETACHED_" + code
        : "DETACHED_ERROR";
    }
  }

  evidence(result: NativeResult) {
    if (this.gate !== "CLOSED") throw Error("PROCESS_GATE_NOT_CLOSED");
    let stop: string;
    try {
      stop = this.probe();
    } catch {
      stop = "PROBE_ERROR";
      this.cleanupErrors.push("PROBE_ERROR");
    }
    const stopped = ["NO_GROUP", "DETACHED_ESRCH", "IDENTITY_STOPPED"].includes(
      stop,
    );
    const proof = result.not_started
      ? "WRAPPER_NOT_STARTED"
      : !this.attempted && !this.identity && stop === "NO_GROUP"
        ? "NO_CHILD"
        : !this.attempted &&
            !this.identity &&
            this.error === "PROCESS_NOT_READY" &&
            this.spawn === "CREATED" &&
            this.exited
          ? "PRE_READY_EXIT"
          : null;
    return {
      stopped,
      launch: {
        phase: this.attempted
          ? "AFTER_START"
          : this.identity
            ? "BEFORE_START"
            : this.spawn === "CREATED"
              ? "BEFORE_READY"
              : "SPAWN",
        gate: this.gate,
        start_attempted: this.attempted,
        writer: "CORE_FD3",
        ready: !!this.identity,
        spawn: this.spawn,
        child_pid: this.pid,
        platform: process.platform,
        detached: true,
        wrapper_exit_code: this.wrapperCode,
        wrapper_signal: this.wrapperSignal,
        native_not_started: result.not_started ?? null,
        native_error: result.error ?? null,
        stop,
        proof,
      },
    };
  }
}

const stops = new WeakMap<ChildProcess, () => void>();
export function requestStop(child: ChildProcess) {
  stops.get(child)?.();
}
export async function launchProcess(
  store: Store,
  operationID: string,
  argv: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  sandbox: TaskSandboxSpec,
  attempt = new LaunchAttempt(),
) {
  const op = store.get<Operation>("Operation", operationID);
  if (op.process) throw Error("PROCESS_ALREADY_STARTED");
  const token = attempt.shell?.token ?? id();
  let expected = op;
  const record = (process: Process) => {
    if (attempt.shell) attempt.shell.record(process);
    else {
      expected = revise(expected, { process });
      store.commit([expected]);
    }
  };
  record({ token, state: "STARTING" });
  let child: ChildProcess;
  try {
    child = spawn("python3", [runner, "--run", token], {
      cwd,
      env,
      detached: true,
      stdio: ["pipe", "pipe", "pipe", "pipe", "pipe"],
    });
  } catch (error) {
    // Only a native spawn refusal or argument validation proves no child.
    const { code, syscall } = error as NodeJS.ErrnoException;
    if (
      syscall === "spawn" ||
      code === "ERR_INVALID_ARG_VALUE" ||
      code === "ERR_INVALID_ARG_TYPE"
    )
      attempt.spawn = "SYNC_THROW";
    attempt.error = "PROCESS_SPAWN_FAILED";
    attempt.gate = "CLOSED";
    throw Error(attempt.error);
  }

  const control = child.stdio[3] as Writable;
  const report = child.stdio[4] as Readable;
  const unknown = { exit_code: null, signal: null };
  let outcome: NativeResult | undefined;
  let readyResolve: () => void, readyReject: (e: Error) => void;
  const ready = new Promise<void>((resolve, reject) => {
    readyResolve = resolve;
    readyReject = reject;
  });
  let complete: (r: NativeResult) => void;
  const closed = new Promise<NativeResult>((resolve) => {
    complete = resolve;
  });
  let done = false;
  let buffer = "";
  const seal = () => {
    attempt.gate = "CLOSED";
  };
  const fail = (code: LaunchError, cause?: Error) => {
    if (done) return;
    done = true;
    seal();
    // A rejected Store checkpoint must propagate its original failure.
    // The caller cannot safely commit against an uncertain revision.
    if (!cause) attempt.error ??= code;
    readyReject(cause ?? Error(attempt.error));
    complete(unknown);
    // Closing fd 3 never writes a start frame. The wrapper owns group cleanup.
    for (const pipe of child.stdio) {
      try {
        pipe?.destroy();
      } catch {
        attempt.cleanupErrors.push("PIPE_CLEANUP_FAILED");
      }
    }
  };
  child.once("spawn", () => {
    if (done) return;
    attempt.spawn = "CREATED";
    if (Number.isSafeInteger(child.pid) && child.pid! > 1)
      attempt.pid = child.pid!;
  });
  child.on("error", (error: NodeJS.ErrnoException) => {
    if (done) return;
    if (
      attempt.spawn === "UNKNOWN" &&
      child.pid === undefined &&
      error.code === "ENOENT" &&
      error.syscall === "spawn python3"
    )
      attempt.spawn = "ENOENT";
    fail(attempt.spawn === "ENOENT" ? "PROCESS_SPAWN_FAILED" : "PROCESS_ERROR");
  });
  child.once("exit", (code, signal) => {
    if (done) return;
    attempt.wrapperCode = code;
    attempt.wrapperSignal = signal;
    if (!attempt.identity) {
      // Descendants can retain pipes indefinitely. Exit is a distinct fact.
      fail(buffer ? "INVALID_PROCESS_RESULT" : "PROCESS_NOT_READY");
      return;
    }
    seal();
    if (signal) {
      child.stdout?.destroy();
      child.stderr?.destroy();
      report.destroy();
      control.destroy();
    }
  });
  child.once("close", () => {
    if (done) return;
    if (!attempt.identity) return fail("PROCESS_NOT_READY");
    if (buffer) return fail("INVALID_PROCESS_RESULT");
    if (!outcome) return fail("PROCESS_RESULT_MISSING");
    if (
      outcome.not_started &&
      (attempt.wrapperCode !== 0 || attempt.wrapperSignal !== null)
    )
      return fail("INVALID_PROCESS_RESULT");
    done = true;
    seal();
    complete(outcome);
  });

  child.stdin?.on("error", () => {});
  const writeFailed = () => {
    if (done) return;
    seal();
    attempt.error ??= attempt.attempted
      ? "PROCESS_WRITE_FAILED"
      : "PROCESS_PIPE_ERROR";
    // Permit an explicit native refusal on fd 4 to arrive independently.
    try {
      control.destroy();
    } catch {
      attempt.cleanupErrors.push("PIPE_CLEANUP_FAILED");
    }
    setTimeout(() => fail("PROCESS_WRITE_FAILED"), 1000).unref();
  };
  stops.set(child, () => {
    seal();
    if (done || !control || control.destroyed) return;
    try {
      control.write("STOP\n", () => {});
    } catch {
      writeFailed();
    }
  });
  control?.on("error", writeFailed);
  child.stdout?.on("error", () => fail("PROCESS_PIPE_ERROR"));
  child.stderr?.on("error", () => fail("PROCESS_PIPE_ERROR"));
  report?.on("error", () => fail("PROCESS_PIPE_ERROR"));
  report?.setEncoding("utf8").on("data", (data: string) => {
    if (done) return;
    buffer += data;
    while (!done && buffer.includes("\n")) {
      const end = buffer.indexOf("\n"),
        line = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      try {
        const message = JSON.parse(line);
        if (
          Object.keys(message).join() === "ready" &&
          attempt.gate === "PENDING"
        ) {
          const value = message.ready;
          const identity: Process = { ...value, state: "RUNNING" };
          if (
            Object.keys(value).sort().join() !==
              "boot,machine,pgid,pid,start,token" ||
            !attempt.pid ||
            value.pid !== attempt.pid ||
            value.pgid !== attempt.pid ||
            value.token !== token ||
            [value.machine, value.boot, value.start].some(
              (v) => typeof v !== "string" || !v.trim(),
            ) ||
            inspectProcess(identity) !== "RUNNING"
          )
            return fail("PROCESS_IDENTITY_MISMATCH");
          try {
            record(identity);
          } catch (error) {
            return fail("PROCESS_ERROR", error as Error);
          }
          attempt.identity = identity;
          attempt.gate = "READY";
          readyResolve();
        } else if (
          Object.keys(message).join() === "result" &&
          attempt.identity &&
          !outcome
        ) {
          outcome = nativeResult(message.result);
          if (!attempt.attempted && !outcome.not_started)
            return fail("INVALID_PROCESS_RESULT");
          seal();
        } else return fail("INVALID_PROCESS_RESULT");
      } catch {
        return fail("INVALID_PROCESS_RESULT");
      }
    }
  });
  const timer = setTimeout(() => fail("PROCESS_START_TIMEOUT"), 10000);
  try {
    await ready;
  } finally {
    clearTimeout(timer);
  }
  return {
    child,
    closed,
    abort: (reason: LaunchError = "PROCESS_ERROR") => fail(reason),
    start: () => {
      if (attempt.gate !== "READY" || attempt.attempted || done) return false;
      try {
        attempt.shell?.check();
      } catch (error) {
        // A failed ownership/revision check cannot be retried at settlement.
        fail("PROCESS_ERROR", error as Error);
        throw error;
      }
      const frame = JSON.stringify({ argv, sandbox }) + "\n";
      seal();
      // This is the sole command writer. Even a throwing or partial write
      // crosses the delivery boundary. Its return value proves nothing.
      attempt.attempted = true;
      try {
        return control.write(frame);
      } catch {
        writeFailed();
        return false;
      }
    },
  };
}
