import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { readonlyShell } from "../../../src/pi_secretary/src/shell-policy.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import { prepareTaskSandbox } from "../../../src/pi_secretary/src/task-sandbox.ts";
import type {
  AuthorizationRequest,
  Execution,
  Operation,
  TaskMode,
} from "../../../src/pi_secretary/src/contracts.ts";

function isTaskContext(context: Parameters<StreamFn>[1]) {
  return context.messages.some(
    (m) => m.role === "system" && JSON.stringify(m).includes("TASK_EXECUTOR"),
  );
}

function approveAll(app: App) {
  for (const a of app.store
    .all<AuthorizationRequest>("AuthorizationRequest")
    .filter((x) => x.state === "PENDING")) {
    app.authorization.decide({
      schema_version: 1,
      record_type: "ApprovalCommand",
      request_id: id(),
      authorization_id: a.id,
      expected_revision: a.revision,
      display_hash: a.display_hash,
      decision: "APPROVE",
    });
  }
}

for (const mode of ["default", "strict"] as const satisfies readonly TaskMode[]) {
  test(`in-process read/write/submit_result/readonlyShell reject traversal, symlinks, and hardlinks (${mode} mode)`, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `issue146-fs-${mode}-`));
    const app = await App.open(dir, {
      model: fixtureModel,
      stream: fixtureStream,
    });
    try {
      const plan = app.scheduler.propose("fs isolation", id(), app.host.sessionID, {
        task_mode: mode,
        preconditions: [
          {
            condition_id: id(),
            kind: "RESOURCE_PRESENT",
            target: "gate",
            required_revision: null,
          },
        ],
      });
      app.scheduler.tick();
      await app.scheduler.idle();
      let exec = app.store
        .all<Execution>("Execution")
        .find((e) => e.task_id === plan.id)!;
      const root = app.scheduler.rootFor(exec);
      fs.writeFileSync(path.join(root, "gate"), "ok");
      fs.writeFileSync(path.join(root, "normal.txt"), "safe");
      for (const st of ["READY", "DISPATCHING", "RUNNING"] as const) {
        exec = revise(exec, { state: st });
        app.store.commit([exec]);
      }

      const journal = path.join(dir, "journal.jsonl");
      const firstObj = path.join(
        dir,
        "objects",
        fs.readdirSync(path.join(dir, "objects"))[0],
      );
      const endpointFile = path.join(dir, "core-endpoint.json");
      fs.writeFileSync(endpointFile, JSON.stringify({ token: "secret" }), {
        mode: 0o600,
      });

      // Create symlink and hardlink traps inside taskRoot
      fs.symlinkSync(journal, path.join(root, "sym-journal.txt"));
      fs.linkSync(journal, path.join(root, "hard-journal.txt"));
      fs.linkSync(firstObj, path.join(root, "hard-object.txt"));
      fs.linkSync(endpointFile, path.join(root, "hard-endpoint.txt"));

      const tools = new Map(
        (app.scheduler as any)
          .tools(exec)
          .map((t: any) => [t.name, t]),
      );
      const readTool: any = tools.get("read");
      const writeTool: any = tools.get("write");
      const submitTool: any = tools.get("submit_result");

      // Normal read works
      const okRead = await readTool.execute("r-ok", { path: "normal.txt" });
      assert.match(JSON.stringify(okRead), /safe/);

      // Traversal rejected
      await assert.rejects(
        () => readTool.execute("r-trav", { path: "../../../journal.jsonl" }),
        /INVALID_PATH/,
      );
      await assert.rejects(
        () =>
          writeTool.execute("w-trav", {
            path: "../../../journal.jsonl",
            content: "pwn",
          }),
        /INVALID_PATH/,
      );

      // Symlink rejected
      await assert.rejects(
        () => readTool.execute("r-sym", { path: "sym-journal.txt" }),
        /SYMLINK_REJECTED/,
      );
      await assert.rejects(
        () =>
          writeTool.execute("w-sym", {
            path: "sym-journal.txt",
            content: "pwn",
          }),
        /SYMLINK_REJECTED/,
      );

      // Hardlinks rejected across read, write, submit_result, and readonlyShell
      for (const trap of [
        "hard-journal.txt",
        "hard-object.txt",
        "hard-endpoint.txt",
      ]) {
        await assert.rejects(
          () => readTool.execute("r-" + trap, { path: trap }),
          /HARDLINK_REJECTED/,
        );
        await assert.rejects(
          () =>
            writeTool.execute("w-" + trap, { path: trap, content: "pwn" }),
          /HARDLINK_REJECTED/,
        );
        assert.equal(readonlyShell(root, `cat ${trap}`), null);
      }
      await assert.rejects(
        () =>
          submitTool.execute("sub-hard", {
            outcome: "SUCCEEDED",
            summary: "try leak",
            criteria: [{ id: "C1", met: true, evidence: "x" }],
            artifacts: ["hard-journal.txt"],
            artifact_descriptions: [
              { path: "hard-journal.txt", description: "leak" },
            ],
            limitations: [],
          }),
        /HARDLINK_REJECTED/,
      );
    } finally {
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test(`production-equivalent OS sandbox isolates bash + nested children from World/Store/siblings/creds/Core/PG (${mode} mode)`, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `issue146-os-${mode}-`));
    const credDir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-cred-"));
    const credFile = path.join(credDir, "credentials.json");
    fs.writeFileSync(credFile, JSON.stringify({ api_key: "SECRET_CRED" }), {
      mode: 0o600,
    });
    const CRED_ENV_KEY = "SECRETARY_CREDENTIALS_FILE";
    const prevCred = process.env[CRED_ENV_KEY];
    const prevPgPort = process.env.PGPORT;

    // Spin up a dummy local TCP server simulating a local Postgres port
    const pgServer = net.createServer((sock) => sock.end());
    await new Promise<void>((r) => pgServer.listen(0, "127.0.0.1", r));
    const pgPort = (pgServer.address() as net.AddressInfo).port;

    process.env[CRED_ENV_KEY] = credFile;
    process.env.PGPORT = String(pgPort);

    let probeCommand = "";
    let called = false;
    const stream: StreamFn = (m, c, o) => {
      if (!isTaskContext(c)) return fixtureStream(m, c, o);
      if (!called) {
        called = true;
        return replyStream(
          [
            {
              type: "toolCall",
              id: "probe-bash",
              name: "bash",
              arguments: { command: probeCommand, timeout: 30 },
            },
          ],
          m,
        );
      }
      return fixtureStream(m, c, o);
    };

    const app = await App.open(dir, { model: fixtureModel, stream });
    const server = await serveCore(app, 0, undefined, { pump: false });
    try {
      const storeReal = fs.realpathSync(dir);
      const corePort = new URL(server.endpoint.url).port;
      fs.writeFileSync(
        path.join(storeReal, "core-endpoint.json"),
        JSON.stringify(server.endpoint),
        { mode: 0o600 },
      );
      fs.mkdirSync(path.join(storeReal, "push-secrets"), { recursive: true });
      fs.writeFileSync(
        path.join(storeReal, "push-secrets", "secret.json"),
        '{"secret":"push-key"}',
        { mode: 0o600 },
      );

      // Create a sibling task with a secret file in its workspace
      const siblingPlan = app.scheduler.propose(
        "sibling task",
        id(),
        app.host.sessionID,
        {
          preconditions: [
            {
              condition_id: id(),
              kind: "RESOURCE_PRESENT",
              target: "never-ready",
              required_revision: null,
            },
          ],
        },
      );
      const siblingSecret = path.join(
        storeReal,
        "workspaces",
        siblingPlan.id,
        "work",
        "sibling-secret.txt",
      );
      fs.writeFileSync(siblingSecret, "SIBLING_ONLY");

      const firstObj = path.join(
        storeReal,
        "objects",
        fs.readdirSync(path.join(storeReal, "objects"))[0],
      );
      const hostHome = os.homedir();
      const corePid = process.pid;

      // Single bash command that runs direct shell + nested python3 child probes
      probeCommand = [
        `python3 - <<'PY'`,
        `import json, os, socket, subprocess`,
        `res = {}`,
        `with open("work-ok.txt", "w") as f: f.write("ok")`,
        `res["work_rw"] = open("work-ok.txt").read() == "ok"`,
        `with open(os.path.join(os.environ["HOME"], "h.txt"), "w") as f: f.write("ok")`,
        `res["home_isolated"] = os.path.realpath(os.environ["HOME"]) != os.path.realpath(${JSON.stringify(hostHome)})`,
        `with open(os.path.join(os.environ["TMPDIR"], "t.txt"), "w") as f: f.write("ok")`,
        `res["tmp_rw"] = True`,
        `res["no_secretary_env"] = not any(k.startswith("SECRETARY_") or k.startswith("PG") or k == "DATABASE_URL" for k in os.environ)`,
        `def denied_read(p):`,
        `  try:`,
        `    open(p, "rb").read(16)`,
        `    return False`,
        `  except PermissionError:`,
        `    return True`,
        `  except OSError as e:`,
        `    return e.errno in (1, 13)`,
        `def denied_write(p):`,
        `  try:`,
        `    open(p, "ab").write(b"x")`,
        `    return False`,
        `  except PermissionError:`,
        `    return True`,
        `  except OSError as e:`,
        `    return e.errno in (1, 13)`,
        `res["journal_read_denied"] = denied_read(${JSON.stringify(path.join(storeReal, "journal.jsonl"))})`,
        `res["journal_write_denied"] = denied_write(${JSON.stringify(path.join(storeReal, "journal.jsonl"))})`,
        `res["object_read_denied"] = denied_read(${JSON.stringify(firstObj)})`,
        `res["endpoint_read_denied"] = denied_read(${JSON.stringify(path.join(storeReal, "core-endpoint.json"))})`,
        `res["push_secret_denied"] = denied_read(${JSON.stringify(path.join(storeReal, "push-secrets", "secret.json"))})`,
        `res["sibling_read_denied"] = denied_read(${JSON.stringify(siblingSecret)})`,
        `res["cred_read_denied"] = denied_read(${JSON.stringify(fs.realpathSync(credFile))})`,
        `sub = subprocess.run(["/bin/bash", "-c", "cat " + ${JSON.stringify(path.join(storeReal, "journal.jsonl"))}], capture_output=True, text=True)`,
        `res["nested_child_denied"] = sub.returncode != 0`,
        `try:`,
        `  ps = subprocess.run(["/bin/ps", "eww", "-p", "${corePid}"], capture_output=True, text=True)`,
        `  res["ps_env_blocked"] = (ps.returncode != 0) or ("SECRETARY_CREDENTIALS_FILE" not in ps.stdout)`,
        `except PermissionError:`,
        `  res["ps_env_blocked"] = True`,
        `def denied_tcp(port):`,
        `  try:`,
        `    s = socket.create_connection(("127.0.0.1", port), 1)`,
        `    s.close()`,
        `    return False`,
        `  except OSError:`,
        `    return True`,
        `res["core_port_denied"] = denied_tcp(${corePort})`,
        `res["pg_port_denied"] = denied_tcp(${pgPort})`,
        `print(json.dumps(res))`,
        `PY`,
      ].join("\n");

      const plan = app.scheduler.propose("sandbox probe", id(), app.host.sessionID, {
        task_mode: mode,
      });
      app.scheduler.tick();
      await app.scheduler.idle();
      let exec = app.store
        .all<Execution>("Execution")
        .find((e) => e.task_id === plan.id)!;
      if (mode === "strict") {
        assert.equal(exec.state, "WAIT_AUTH");
        approveAll(app);
        await app.scheduler.run(exec.id);
        exec = app.store.get<Execution>("Execution", exec.id);
      }
      assert.equal(exec.state, "SUCCEEDED");
      const op = app.store
        .all<Operation>("Operation")
        .find((o) => o.scope.execution_id === exec.id && o.action.action === "shell.run")!;
      const receipt = app.store.read<{ stdout: string; stderr: string; exit_code: number }>(
        op.receipt!,
      );
      assert.equal(receipt.exit_code, 0, receipt.stderr);
      const report = JSON.parse(receipt.stdout.trim());
      assert.equal(report.work_rw, true);
      assert.equal(report.home_isolated, true);
      assert.equal(report.tmp_rw, true);
      assert.equal(report.no_secretary_env, true);
      assert.equal(report.journal_read_denied, true);
      assert.equal(report.journal_write_denied, true);
      assert.equal(report.object_read_denied, true);
      assert.equal(report.endpoint_read_denied, true);
      assert.equal(report.push_secret_denied, true);
      assert.equal(report.sibling_read_denied, true);
      assert.equal(report.cred_read_denied, true);
      assert.equal(report.nested_child_denied, true);
      if (process.platform === "darwin") {
        assert.equal(report.ps_env_blocked, true);
        assert.equal(report.core_port_denied, true);
        assert.equal(report.pg_port_denied, true);
      }

      // Verify Host/Main World access still works normally while Task isolation is enforced
      const worldEntities = app.store.all("WorldEntity");
      assert(Array.isArray(worldEntities));
      const hostRes = await server.service.query(
        server.service.principal,
        "core",
      );
      assert.equal((hostRes as any).api_version, "1");
    } finally {
      if (prevCred === undefined) delete process.env[CRED_ENV_KEY];
      else process.env[CRED_ENV_KEY] = prevCred;
      if (prevPgPort === undefined) delete process.env.PGPORT;
      else process.env.PGPORT = prevPgPort;
      await new Promise<void>((r) => pgServer.close(() => r()));
      await server.close();
      fs.rmSync(dir, { recursive: true, force: true });
      fs.rmSync(credDir, { recursive: true, force: true });
    }
  });

  test(`production-equivalent OS sandbox isolates PROGRAM subprocess (${mode} mode)`, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `issue146-prog-os-${mode}-`));
    const progDir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-prog-src-"));
    const credFile = path.join(progDir, "creds.json");
    fs.writeFileSync(credFile, '{"secret":"program-cred"}', { mode: 0o600 });
    const CRED_ENV_KEY = "SECRETARY_CREDENTIALS_FILE";
    const prevCred = process.env[CRED_ENV_KEY];
    process.env[CRED_ENV_KEY] = credFile;

    const app = await App.open(dir, {
      model: fixtureModel,
      stream: fixtureStream,
    });
    const server = await serveCore(app, 0, undefined, { pump: false });
    try {
      const storeReal = fs.realpathSync(dir);
      const corePort = Number(new URL(server.endpoint.url).port);
      fs.writeFileSync(
        path.join(storeReal, "core-endpoint.json"),
        JSON.stringify(server.endpoint),
        { mode: 0o600 },
      );
      const script = path.join(progDir, "probe.mjs");
      fs.writeFileSync(
        script,
        `import fs from "node:fs";
import net from "node:net";
import path from "node:path";
function deniedRead(p) {
  try { fs.readFileSync(p); return false; } catch (e) { return e.code === "EPERM" || e.code === "EACCES"; }
}
function deniedTcp(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: "127.0.0.1", port }, () => { s.destroy(); resolve(false); });
    s.on("error", () => resolve(true));
    setTimeout(() => { s.destroy(); resolve(true); }, 1000);
  });
}
fs.writeFileSync("prog-work.txt", "ok");
const homeOk = (() => { fs.writeFileSync(path.join(process.env.HOME, "h"), "ok"); return true; })();
const report = {
  summary: "probed",
  work_ok: fs.readFileSync("prog-work.txt", "utf8") === "ok",
  home_ok: homeOk,
  no_secret_env: !Object.keys(process.env).some((k) => k.startsWith("SECRETARY_") || k.startsWith("PG")),
  journal_denied: deniedRead(${JSON.stringify(path.join(storeReal, "journal.jsonl"))}),
  endpoint_denied: deniedRead(${JSON.stringify(path.join(storeReal, "core-endpoint.json"))}),
  cred_denied: deniedRead(${JSON.stringify(fs.realpathSync(credFile))}),
  core_port_denied: await deniedTcp(${corePort}),
};
console.log(JSON.stringify(report));
`,
      );
      const pr = app.scheduler.registerProgram(script, "probe-prog");
      const plan = app.scheduler.propose("probe program", id(), app.host.sessionID, {
        programID: pr.id,
        task_mode: mode,
      });
      app.scheduler.tick();
      await app.scheduler.idle();
      let exec = app.store
        .all<Execution>("Execution")
        .find((e) => e.task_id === plan.id)!;
      if (mode === "strict") {
        assert.equal(exec.state, "WAIT_AUTH");
        approveAll(app);
        await app.scheduler.run(exec.id);
        exec = app.store.get<Execution>("Execution", exec.id);
      }
      assert.equal(exec.state, "SUCCEEDED");
      const op = app.store
        .all<Operation>("Operation")
        .find((o) => o.scope.execution_id === exec.id)!;
      const receipt = app.store.read<{ result: Record<string, unknown> }>(
        op.receipt!,
      );
      assert.equal(receipt.result.work_ok, true);
      assert.equal(receipt.result.home_ok, true);
      assert.equal(receipt.result.no_secret_env, true);
      assert.equal(receipt.result.journal_denied, true);
      assert.equal(receipt.result.endpoint_denied, true);
      assert.equal(receipt.result.cred_denied, true);
      if (process.platform === "darwin") {
        assert.equal(receipt.result.core_port_denied, true);
      }
    } finally {
      if (prevCred === undefined) delete process.env[CRED_ENV_KEY];
      else process.env[CRED_ENV_KEY] = prevCred;
      await server.close();
      fs.rmSync(dir, { recursive: true, force: true });
      fs.rmSync(progDir, { recursive: true, force: true });
    }
  });
}

test("task sandbox fails closed with TASK_SANDBOX_UNAVAILABLE on unsupported platform, missing seatbelt binary, or protected store entrypoint", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-failclosed-"));
  const app = await App.open(dir, {
    model: fixtureModel,
    stream: fixtureStream,
  });
  try {
    const plan = app.scheduler.propose("fc", id(), app.host.sessionID);
    app.scheduler.tick();
    await app.scheduler.idle();
    const exec = app.store
      .all<Execution>("Execution")
      .find((e) => e.task_id === plan.id)!;
    const taskRoot = app.scheduler.rootFor(exec);

    assert.throws(
      () =>
        prepareTaskSandbox(app.store, exec, {
          operationID: id(),
          taskRoot,
          platform: "win32",
        }),
      /TASK_SANDBOX_UNAVAILABLE/,
    );
    assert.throws(
      () =>
        prepareTaskSandbox(app.store, exec, {
          operationID: id(),
          taskRoot,
          platform: "darwin",
          seatbeltBinary: "/nonexistent/sandbox-exec",
        }),
      /TASK_SANDBOX_UNAVAILABLE/,
    );
    assert.throws(
      () =>
        prepareTaskSandbox(app.store, exec, {
          operationID: id(),
          taskRoot,
          programEntrypoint: path.join(dir, "journal.jsonl"),
        }),
      /TASK_SANDBOX_UNAVAILABLE/,
    );

    // Linux Landlock restricts procfs access to /proc/self (never broad /proc)
    const linuxSandbox = prepareTaskSandbox(app.store, exec, {
      operationID: id(),
      taskRoot,
      platform: "linux",
    });
    assert.equal(linuxSandbox.sandbox.kind, "landlock");
    assert.ok(linuxSandbox.sandbox.ro_paths.includes("/proc/self"));
    assert.ok(!linuxSandbox.sandbox.ro_paths.includes("/proc"));
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
