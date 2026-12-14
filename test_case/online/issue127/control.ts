import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import type { RfcTransport } from "../../../src/pi_secretary/src/rfc-transport.ts";
import path from "node:path";
import { deploymentGuard, repository } from "../benchmark/io.ts";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import type {
  ModelConfig,
  StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { streamBudgets } from "../../../src/pi_secretary/src/budget.ts";
import {
  corpus,
  digest,
  read,
  owned,
  run,
  seal,
  stamp,
} from "../issue145/common.ts";
import { create, dumpRestore, stop } from "../issue145/pg.ts";
import { scenario } from "./scenario.ts";
import { expected, targets, rulesOf } from "./oracle.ts";

export const limits = {
  calls: 24,
  searches: 1,
  pages: 1,
  http_ms: 15000,
  total_ms: 600000,
  request_ms: 90000,
  transport_retries: 0,
};
export const env = {
  ...corpus.env,
  SECRETARY_MEMORY_UPDATE_TURNS: "100",
  // e1 exhausted 4096 tokens in reasoning. Use the already frozen summary
  // role ceiling on its first attempt, keeping the same request limits.
  SECRETARY_SUMMARY_REQUEST_OUTPUT_TOKENS: "8192",
};
export function preflight(
  label: string,
  branch: string,
  environment: NodeJS.ProcessEnv,
) {
  assert(label && /^[a-z0-9][a-z0-9-]{0,47}$/.test(label), "UNSAFE_RUN_ID");
  assert.equal(branch, "codex/issue127-task-research");
  assert(
    !Object.keys(environment).some((k) =>
      /^(SECRETARY_|PG|GIT_|WP6_|DEEPSEEK_|OPENAI_|DATABASE_URL|NODE_TLS_REJECT_UNAUTHORIZED|NODE_EXTRA_CA_CERTS|SSL_CERT_|NODE_USE_ENV_PROXY)/.test(
        k,
      ),
    ),
    "UNCLEAN_ENV",
  );
}
export function privateRun(label: string, live: boolean, existing = false) {
  process.umask(0o077);
  process.env.LC_ALL = "C";
  process.env.HOME = process.cwd();
  preflight(
    label,
    run("git", ["symbolic-ref", "--short", "HEAD"]),
    process.env,
  );
  const root = process.cwd();
  if (process.env.PWD) assert.equal(process.env.PWD, root, "ALIASED_CHECKOUT");
  assert.equal(root, run("git", ["rev-parse", "--show-toplevel"]));
  assert.equal(root, repository);
  deploymentGuard(root);
  assert.equal(
    run("git", ["check-ignore", ".local/issue127d/"]),
    ".local/issue127d/",
  );
  const local = path.join(root, ".local");
  if (!fs.existsSync(local)) fs.mkdirSync(local);
  const stat = fs.lstatSync(local);
  assert(
    fs.realpathSync(local) === local &&
      stat.isDirectory() &&
      stat.uid === process.getuid!() &&
      !(stat.mode & 0o022),
  );
  const parent = path.join(local, "issue127d");
  if (!fs.existsSync(parent)) fs.mkdirSync(parent);
  const dir = path.join(owned(parent), (live ? "live-" : "fixture-") + label);
  if (!existing) fs.mkdirSync(dir);
  return owned(dir);
}

export function failOnce(dir: string, stage: string, error: unknown) {
  const file = path.join(dir, "first-failure.json");
  if (!fs.existsSync(file))
    seal(file, {
      stage,
      at: stamp(),
      error: String(error),
      stack: (error as Error)?.stack,
    });
}
export function guard(options: { allowPartial?: boolean } = {}) {
  let proposed = false,
    submitted = false;
  return (role: string, name: string, args: Record<string, unknown>) => {
    if (
      role === "main" &&
      [
        "task_query",
        "scope_query",
        "memory_state",
        "memory_update",
        "memory_search",
        "memory_read",
        "memory_list",
      ].includes(name)
    )
      return;
    if (role === "main" && name === "task_propose") {
      assert(
        !proposed &&
          !args.program_id &&
          !args.at &&
          !args.interval_seconds &&
          !args.reuse_task_id &&
          !args.parent_execution_id &&
          !args.scope_id &&
          (args.task_mode ?? "default") === "default",
        "ONE_AGENT_TASK",
      );
      proposed = true;
      rulesOf(args, options.allowPartial);
      return;
    }
    if (role === "task" && !submitted) {
      if (name === "submit_result") {
        submitted = true;
        assert.deepEqual(args.artifacts, []);
        return;
      }
      if (name === "rfc_search") return assert.deepEqual(args, {});
      if (name === "rfc_read")
        return assert.equal(args.hit_id, expected.hit_id);
    }
    throw Error("OUT_OF_SCOPE_TOOL:" + name);
  };
}

// Reserve before any HTTP I/O, even for failures. Hash the actual streamed
// bytes independently, without a second GET, unbounded buffering or retries.
export function limited(
  dir: string,
  inner: RfcTransport,
  deadline: AbortSignal,
  fail: (stage: string, error: unknown) => void,
): RfcTransport {
  let count = 0,
    halted = false;
  return async (request, signal) => {
    try {
      assert(!halted, "RFC_ALREADY_FAILED");
      const stop = AbortSignal.any([deadline, signal]);
      stop.throwIfAborted();
      const i = count++;
      assert.deepEqual(request, targets[i], "UNAPPROVED_RFC_DISPATCH");
      const file = dir + "/http-" + i;
      seal(file + ".request", { request, at: stamp() });
      const { body, ...meta } = await inner(request, stop);
      async function* chunks() {
        const hash = createHash("sha256");
        let bytes = 0;
        try {
          for await (const chunk of body) {
            hash.update(chunk);
            bytes += chunk.length;
            yield chunk;
          }
          seal(file + ".result", {
            ...meta,
            bytes,
            sha: hash.digest("hex"),
            at: stamp(),
          });
        } catch (error) {
          halted = true;
          fail("rfc-body", error);
          throw error;
        } finally {
          body.destroy();
        }
      }
      return {
        ...meta,
        body: Readable.from(chunks(), { signal: stop, highWaterMark: 1 }),
      };
    } catch (e) {
      halted = true;
      fail("rfc", e);
      throw e;
    }
  };
}
export async function execute(
  dir: string,
  live: boolean,
  driver: (get: () => App) => ModelConfig,
  requests: string[],
  transport: RfcTransport,
  audit: (app: App, finalCalls: (string | null)[]) => unknown,
) {
  const started = Date.now(),
    deadline = AbortSignal.timeout(limits.total_ms);
  let app: App | undefined,
    server: Awaited<ReturnType<typeof serveCore>> | undefined,
    pgReady = false,
    failed = false,
    attempts = 0;
  let result: unknown, wire: unknown;
  const fail = (stage: string, error: unknown) => {
    failed = true;
    failOnce(dir, stage, error);
  };
  const healthy = () => {
    assert(!failed, "HALTED");
    deadline.throwIfAborted();
  };
  try {
    process.env.HOME = dir;
    Object.assign(process.env, env, {
      SECRETARY_MODE: live ? "live" : "fixture",
    });
    const checkTool = guard();
    const source = driver(() => app!);
    const stream: StreamFn = async (m, ctx, options) => {
      try {
        healthy();
        const role = streamBudgets.get(ctx)?.role;
        assert(role && ++attempts <= limits.calls, "MODEL_CALL_LIMIT");
        const signal = AbortSignal.any([
          deadline,
          AbortSignal.timeout(limits.request_ms),
          ...(options?.signal ? [options.signal] : []),
        ]);
        const out = await source.stream(m, ctx, { ...options, signal });
        const done = await out.result();
        healthy();
        signal.throwIfAborted();
        assert(
          ["stop", "toolUse"].includes(done.stopReason),
          "PROVIDER_FAILED",
        );
        for (const item of done.content)
          if (item.type === "toolCall")
            checkTool(role, item.name, item.arguments);
        return out;
      } catch (error) {
        fail("stream", error);
        throw error;
      }
    };
    const pg = await create(dir, "pg", path.basename(dir));
    pgReady = true;
    app = await App.open(
      path.join(dir, "core"),
      { model: source.model, stream },
      pg.dsn,
    );
    app.scheduler.rfcTransport = limited(dir, transport, deadline, fail);
    assert(app.world?.configured && app.world.ready);
    server = await serveCore(app, 0, undefined, { pump: false });
    assert.match(server.endpoint.url, /^http:\/\/127\.0\.0\.1:\d+$/);
    const client = new CoreClient(server.endpoint);
    const core = await client.core();
    assert.equal(core.mode, live ? "live" : "fixture");
    assert.equal(core.instance_id, server.endpoint.instance_id);
    assert.equal(core.data_domain_id, server.endpoint.data_domain_id);
    seal(dir + "/identity.json", {
      mode: core.mode,
      instance: core.instance_id,
      domain: core.data_domain_id,
      session: app.host.sessionID,
    });
    const checked = await scenario(app, client, requests, healthy);
    wire = audit(app, checked.finalCalls);
    result = checked;
    healthy();
  } catch (error) {
    fail("scenario", error);
  } finally {
    const cleanup = async (stage: string, fn: () => Promise<void>) => {
      try {
        await fn();
      } catch (error) {
        fail(stage, error);
        seal(dir + "/" + stage + "-error.json", { error: String(error) });
      }
    };
    await cleanup("close", async () => {
      if (server) await server.close();
      else await app?.close();
    });
    if (pgReady) {
      if (app) await cleanup("restore", () => dumpRestore(dir));
      await cleanup("stop", () => stop(dir, "pg"));
    }
  }
  const status = failed
    ? "FAILED"
    : live
      ? "MECHANICAL_CHECKS_PASSED_REVIEW_REQUIRED"
      : "FIXTURE_ONLY";
  // Count sealed requests separately from local stream entries. A missing
  // complete response remains an unresolved debit even on process failure.
  const files = fs.readdirSync(dir + "/calls");
  const http = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith("http-") && f.endsWith(".request"))
    .map((f) => ({
      ...read(dir + "/" + f),
      complete: fs.existsSync(dir + "/" + f.replace(/\.request$/, ".result")),
    }));
  const reserved = files.filter((f) => f.endsWith(".request"));
  const unresolved = reserved.filter(
    (f) => !files.includes(f.replace(/\.request$/, ".result")),
  );
  seal(dir + "/report.json", {
    status,
    live,
    started,
    elapsed_ms: Date.now() - started,
    stream_entries: attempts,
    provider_requests: live ? reserved.length : 0,
    http,
    unresolved,
    result,
    wire,
  });
  console.log(
    JSON.stringify({
      status,
      stream_entries: attempts,
      provider_requests: live ? reserved.length : 0,
      http: http.length,
      unresolved: unresolved.length,
      run: path.basename(dir),
    }),
  );
  if (failed) process.exitCode = 1;
}

export function reserveFreeze(
  dir: string,
  token: string,
  snapshot: unknown,
): string[] {
  const file = dir + "/freeze.json";
  const stat = fs.lstatSync(file);
  assert(
    stat.isFile() &&
      stat.uid === process.getuid!() &&
      (stat.mode & 0o777) === 0o600 &&
      stat.nlink === 1,
  );
  const freeze = read(file);
  assert.equal(digest(freeze), token, "FREEZE_HASH");
  assert.deepEqual(freeze.snapshot, snapshot);
  assert.equal(freeze.requests.length, 2);
  assert.equal(new Set(freeze.requests).size, 2);
  assert.deepEqual(
    fs.readdirSync(dir),
    ["freeze.json"],
    "RUN_ALREADY_RESERVED",
  );
  seal(dir + "/reserved.json", { at: stamp(), token });
  return freeze.requests;
}
