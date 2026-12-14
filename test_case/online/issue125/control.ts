import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { deploymentGuard, repository, noLinks } from "../benchmark/io.ts";
import {
  digest,
  hash,
  owned,
  read,
  run,
  seal,
  stamp,
} from "../issue145/common.ts";
import {
  budgetConfig,
  requestBudget,
} from "../../../src/pi_secretary/src/budget.ts";
import { inputWindowConfig } from "../../../src/pi_secretary/src/input-projection.ts";
import {
  config,
  profile,
  roles,
  admit,
  alignmentProfile,
  model,
  endpoint,
  plan,
  oracle,
  type Scenario,
} from "./plan.ts";

export function location(label: string, create = false) {
  process.umask(0o077);
  process.env.LC_ALL = "C";
  assert(/^[a-z0-9][a-z0-9-]{0,48}$/.test(label));
  assert.equal(process.cwd(), repository);
  if (process.env.PWD) assert.equal(process.env.PWD, repository);
  assert.equal(run("git", ["rev-parse", "--show-toplevel"]), repository);
  assert.equal(
    run("git", ["symbolic-ref", "--short", "HEAD"]),
    "codex/issue189-budget-memory",
  );
  assert(
    !Object.keys(process.env).some((k) =>
      /^(SECRETARY_|PG|GIT_|WP6_|DEEPSEEK_|OPENAI_|OPENCODE_|DATABASE_URL|NODE_TLS_REJECT_UNAUTHORIZED|NODE_EXTRA_CA_CERTS|SSL_CERT_|NODE_USE_ENV_PROXY)/.test(
        k,
      ),
    ),
    "UNCLEAN_ENV",
  );
  deploymentGuard(repository);
  assert.equal(
    run("git", ["check-ignore", ".local/issue189-driver/"]),
    ".local/issue189-driver/",
  );
  const root = repository + "/.local/issue189-driver";
  noLinks(root);
  if (create) fs.mkdirSync(root, { recursive: true });
  const dir = owned(root) + "/" + label;
  if (create) fs.mkdirSync(dir);
  return owned(dir);
}
function privateFile(file: string) {
  noLinks(file);
  const st = fs.lstatSync(file);
  assert(
    st.isFile() &&
      st.uid === process.getuid!() &&
      (st.mode & 0o777) === 0o600 &&
      st.nlink === 1,
    "NOT_PRIVATE",
  );
  return file;
}
export function credential() {
  const dir = owned(repository + "/.local/test-credentials");
  assert.equal(
    run("git", ["check-ignore", ".local/test-credentials/"]),
    ".local/test-credentials/",
  );
  const key = fs
    .readFileSync(privateFile(dir + "/issue189-go.key"), "utf8")
    .trim();
  assert(/^\S+$/.test(key), "BAD_KEY_FORMAT");
  return key;
}
export function billing(file: string) {
  const raw = read(privateFile(path.resolve(file)));
  for (const name of [
    "workspace",
    "account",
    "balance",
    "quota",
    "useBalance",
    "source",
    "at",
  ])
    assert(
      typeof raw[name] === "string" && raw[name].trim(),
      "MISSING_" + name,
    );
  assert(
    ![raw.workspace, raw.account].includes("UNKNOWN") &&
      raw.sameHermesGo === true &&
      raw.fundsConfirmed === true &&
      /(?:Z|[+-]\d\d:\d\d)$/.test(raw.at) &&
      raw.model === model.id &&
      raw.endpoint === endpoint &&
      Date.parse(raw.at) <= Date.now(),
    "UNCONFIRMED_ACCOUNT",
  );
  if ([raw.balance, raw.quota, raw.useBalance].includes("UNKNOWN"))
    assert(raw.reason, "MISSING_REASON");
  return {
    identity: digest([raw.workspace, raw.account, hash(credential())]),
    sha: digest(raw),
    at: raw.at,
    balance: raw.balance,
    quota: raw.quota,
    useBalance: raw.useBalance,
    reason: raw.reason ?? null,
  };
}
export function build(scenario: Scenario, live: boolean, quick = false) {
  admit(scenario, live, quick);
  const git = (...args: string[]) =>
    run("git", ["-c", "core.fsmonitor=false", ...args]);
  if (live)
    assert.equal(
      git("status", "--porcelain", "--untracked-files=all"),
      "",
      "DIRTY_BUILD",
    );
  const pi = git("rev-parse", "HEAD:src/pi_resource");
  assert.equal(pi, "16787ad5b2dc748047f314ca1bfe7708f30f54f3");
  assert.equal(git("-C", "src/pi_resource", "rev-parse", "HEAD"), pi);
  assert.equal(git("-C", "src/pi_resource", "status", "--porcelain"), "");
  const script = plan(scenario);
  const env = {
    ...config,
    SECRETARY_MODE: live ? "live" : "fixture",
  };
  const old = { ...process.env };
  Object.assign(process.env, env);
  const policies = {
    roles: Object.fromEntries(
      (["main", "task", "summary", "extraction", "alignment"] as const).map(
        (r) => [r, budgetConfig(r)],
      ),
    ),
    overview: Object.keys(roles).map((role) => ({
      role,
      status: "available",
      configured_budget: requestBudget(model, [], {
        role: role as keyof typeof roles,
      }),
    })),
    recent: inputWindowConfig(),
  };
  process.env = old;
  return JSON.parse(
    JSON.stringify({
      profile,
      scenario,
      live,
      quick,
      script,
      answerHash: digest(oracle(scenario)),
      head: git("rev-parse", "HEAD"),
      pi,
      hardware: {
        arch: os.arch(),
        platform: os.platform(),
        release: os.release(),
        cpu: os.cpus()[0].model,
        cores: os.cpus().length,
        memory: os.totalmem(),
      },
      pg: run("pg_ctl", ["--version"]),
      node: process.version,
      npm: run("npm", ["--version"]),
      core: git("rev-parse", "HEAD:src/pi_secretary/src"),
      drivers: live ? git("rev-parse", "HEAD:test_case/online/issue125") : null,
      files: Object.fromEntries(
        [
          "package-lock.json",
          "node_modules/.package-lock.json",
          ...fs
            .readdirSync("test_case/online/issue125")
            .sort()
            .map((f) => "test_case/online/issue125/" + f),
        ].map((f) => [f, hash(fs.readFileSync(f))]),
      ),
      env,
      model,
      endpoint,
      policies,
      transport: {
        sdkRetries: 0,
        allowRedirect: false,
        timeoutMs: 120000,
        reasoning: "low",
        alignment: alignmentProfile,
        sampling: "adapter defaults",
        service: "OpenCode Go",
        announced: "DeepSeek V4.1 Flash 1017",
        id: model.id,
      },
    }),
  );
}
export function freeze(
  dir: string,
  scenario: Scenario,
  live: boolean,
  approval?: object,
  quick = false,
) {
  const snapshot = build(scenario, live, quick);
  if (live) assert.equal(location(path.basename(dir)), dir);
  const value = {
    snapshot,
    label: path.basename(dir),
    approval: approval ?? null,
    at: stamp(),
    disk: run("df", ["-k", dir]),
    requests: Array.from({ length: snapshot.script.length + 4 }, () =>
      randomUUID(),
    ),
  };
  seal(dir + "/expected.json", oracle(scenario));
  seal(dir + "/freeze.json", value);
  return digest(value);
}
export function verify(dir: string, token: string) {
  const data = read(privateFile(dir + "/freeze.json"));
  assert.equal(digest(data), token, "FREEZE_MISMATCH");
  assert.equal(data.snapshot.profile, profile);
  assert.equal(new Set(data.requests).size, data.snapshot.script.length + 4);
  assert.equal(digest(read(dir + "/expected.json")), data.snapshot.answerHash);
  assert.deepEqual(
    data.snapshot,
    build(data.snapshot.scenario, data.snapshot.live, data.snapshot.quick),
  );
  if (data.snapshot.live) {
    assert.equal(location(path.basename(dir)), dir);
    assert(data.approval?.before?.identity);
    const pin = data.approval.before;
    assert.equal(hash(credential()), data.approval.key);
    if (data.snapshot.scenario !== "probe")
      assert(
        data.approval.probe && pin.identity === data.approval.probe.identity,
      );
  }
  return data;
}
export function consume(dir: string, token: string) {
  const data = verify(dir, token);
  assert.equal(data.label, path.basename(dir), "COPIED_FREEZE");
  assert.deepEqual(
    fs.readdirSync(dir).sort(),
    ["expected.json", "freeze.json"],
    "RUN_ALREADY_RESERVED",
  );
  seal(dir + "/reserved.json", { at: stamp(), token });
  fs.mkdirSync(dir + "/calls");
  return data;
}
