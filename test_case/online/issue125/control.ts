import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  checkSelection,
  checkApproval,
  candidates,
  type Expansion,
} from "./selection.ts";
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
  integration,
  branch,
  firstWindow,
  campaign,
  workload,
  opportunityPolicy,
  workPolicy,
  matrix,
  asWindow,
  type Window,
  roles,
  admitIntegration,
  alignmentProfile,
  model,
  endpoint,
  plan,
  oracle,
  type Scenario,
} from "./plan.ts";

export function preflight() {
  process.umask(0o077);
  process.env.LC_ALL = "C";

  assert.equal(process.cwd(), repository);
  if (process.env.PWD) assert.equal(process.env.PWD, repository);
  assert.equal(run("git", ["rev-parse", "--show-toplevel"]), repository);
  assert.equal(run("git", ["symbolic-ref", "--short", "HEAD"]), branch);
  assert(
    !Object.keys(process.env).some((k) =>
      /^(SECRETARY_|PG|GIT_|WP6_|DEEPSEEK_|OPENAI_|OPENCODE_|DATABASE_URL|NODE_TLS_REJECT_UNAUTHORIZED|NODE_EXTRA_CA_CERTS|SSL_CERT_|NODE_USE_ENV_PROXY)/.test(
        k,
      ),
    ),
    "UNCLEAN_ENV",
  );
  deploymentGuard(repository);
  cleanBuild();
}
function cleanBuild() {
  assert.equal(
    run("git", [
      "-c",
      "core.fsmonitor=false",
      "status",
      "--porcelain",
      "--untracked-files=all",
      "--ignore-submodules=none",
    ]),
    "",
    "DIRTY_BUILD",
  );
}
export function location(label: string, create = false) {
  assert(/^[a-z0-9][a-z0-9-]{0,48}$/.test(label));
  preflight();
  assert.equal(
    run("git", ["check-ignore", ".local/issue125-v3/"]),
    ".local/issue125-v3/",
  );
  const root = repository + "/.local/issue125-v3";
  noLinks(root);
  if (create) fs.mkdirSync(root, { recursive: true });
  const local = fs.lstatSync(repository + "/.local");
  assert(
    local.uid === process.getuid!() && !(local.mode & 0o022),
    "UNSAFE_LOCAL",
  );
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
// Only immutable routing and account identity are relevant to P4. Existing
// statements are usable as-is. Financial fields are neither used nor copied.
export function identityOf(raw: Record<string, unknown>, keyHash: string) {
  for (const name of ["workspace", "account", "source", "at"]) {
    const value = raw[name];
    assert(
      typeof value === "string" && value.trim() && value.trim() !== "UNKNOWN",
      "MISSING_" + name,
    );
  }
  const at = String(raw.at);
  assert.match(keyHash, /^[a-f0-9]{64}$/);
  assert(
    raw.sameHermesGo === true &&
      /(?:Z|[+-]\d\d:\d\d)$/.test(at) &&
      raw.model === model.id &&
      raw.endpoint === endpoint &&
      Date.parse(at) <= Date.now(),
    "UNCONFIRMED_ACCOUNT",
  );
  return {
    identity: digest([raw.workspace, raw.account, keyHash]),
    sha: digest([
      raw.workspace,
      raw.account,
      raw.model,
      raw.endpoint,
      raw.source,
      at,
    ]),
  };
}
export function account(file: string) {
  const ref = privateFile(path.resolve(file));
  return { ref, ...identityOf(read(ref), hash(credential())) };
}

export function checkDispatch(selection: Record<string, any>) {
  assert(!process.env.BENCHMARK_DISABLE_TARGET, "TARGET_DISABLED");
  assert(Date.parse(selection.deadline) > Date.now(), "W_EXPIRED");
}
function liveApproval(snapshot: any, approval: any) {
  checkApproval(snapshot, approval);
  checkDispatch(approval.selection);
  assert.deepEqual(
    account(approval.before.ref),
    approval.before,
    "ACCOUNT_DRIFT",
  );
  assert.equal(hash(credential()), approval.key);
}
// An expansion is private and consumed only once across fixture and live
// freezes, variants, policy changes and new labels on this execution tree.
function checkExpansion(
  dir: string,
  expansion: Expansion | null,
  create = false,
) {
  if (!expansion) return;
  const file = owned(path.dirname(dir)) + "/.p4-expansion.json";
  if (create && !fs.existsSync(file)) seal(file, expansion);
  assert.deepEqual(
    read(privateFile(file)),
    expansion,
    "W_EXPANSION_ALREADY_PINNED",
  );
}
export type Options = { expansion: Expansion | null };
export const initial: Options = { expansion: null };
export function options(file?: string, sha?: string): Options {
  if (!file && !sha) return initial;
  assert(file && sha, "OPTIONS_REQUIRED");
  const raw = read(privateFile(path.resolve(file)));
  assert.equal(digest(raw), sha, "OPTIONS_DRIFT");
  candidates(raw);
  return { expansion: raw };
}
export function selected(file: string, sha: string) {
  const record = read(privateFile(path.resolve(file)));
  assert.equal(digest(record), sha, "W_RECEIPT_DRIFT");
  checkSelection(record, run("git", ["rev-parse", "HEAD"]));
  checkDispatch(record);
  return record;
}
export function build(
  scenario: Scenario,
  live: boolean,
  quick = false,
  window: Window = firstWindow,
  params: Options = initial,
) {
  admitIntegration(scenario, live, quick);
  const order = candidates(params.expansion);
  assert.equal(order.at(-1), window, "W_CANDIDATE_ORDER");
  const configuration = matrix(window);
  const git = (...args: string[]) =>
    run("git", ["-c", "core.fsmonitor=false", ...args]);
  if (live) preflight();
  const pi = git("rev-parse", "HEAD:src/pi_resource");
  assert.equal(pi, "16787ad5b2dc748047f314ca1bfe7708f30f54f3");
  assert.equal(git("-C", "src/pi_resource", "rev-parse", "HEAD"), pi);
  assert.equal(git("-C", "src/pi_resource", "status", "--porcelain"), "");
  const script = plan(scenario);
  const env = {
    ...configuration.env,
    SECRETARY_MODE: live ? "live" : "fixture",
  };
  const old = process.env;
  let policies;
  try {
    process.env = { ...old, ...env };
    policies = {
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
  } finally {
    process.env = old;
  }
  return JSON.parse(
    JSON.stringify({
      profile: integration,
      branch,
      campaign,
      workload,
      opportunityPolicy,
      candidates: order,
      expansion: params.expansion,
      workPolicy,
      window,
      configuration: digest(configuration),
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
      drivers: git("rev-parse", "HEAD:test_case/online/issue125"),
      source: git("rev-parse", "HEAD:src"),
      tests: git("rev-parse", "HEAD:test_case"),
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
        reasoning: configuration.roles.main.reasoning,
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
  window: Window = firstWindow,
  params: Options = initial,
) {
  const snapshot = build(scenario, live, quick, window, params);
  if (live) {
    assert(approval);
    liveApproval(snapshot, approval);
  }
  if (live) assert.equal(location(path.basename(dir)), dir);
  checkExpansion(dir, params.expansion, true);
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
  assert.equal(data.snapshot.profile, integration, "OLD_FREEZE");
  asWindow(data.snapshot.window);
  assert.equal(new Set(data.requests).size, data.snapshot.script.length + 4);
  assert.equal(digest(read(dir + "/expected.json")), data.snapshot.answerHash);
  assert.deepEqual(
    data.snapshot,
    build(
      data.snapshot.scenario,
      data.snapshot.live,
      data.snapshot.quick,
      data.snapshot.window,
      data.snapshot,
    ),
  );
  checkExpansion(dir, data.snapshot.expansion);
  if (data.snapshot.live) {
    assert.equal(location(path.basename(dir)), dir);
    liveApproval(data.snapshot, data.approval);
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

// Run immediately before each network send, including continuations. The
// worker has already installed the frozen env, unlike the parent controller.
export function beforeSend(dir: string, token: string, snapshot: any) {
  assert(snapshot.live && snapshot.profile === integration);
  const frozen = read(privateFile(dir + "/freeze.json"));
  assert.equal(digest(frozen), token, "FREEZE_MISMATCH");
  assert.deepEqual(frozen.snapshot, snapshot);
  checkExpansion(dir, snapshot.expansion);
  liveApproval(snapshot, frozen.approval);
  deploymentGuard(repository);
  assert.equal(run("git", ["symbolic-ref", "--short", "HEAD"]), branch);
  assert.equal(run("git", ["rev-parse", "HEAD"]), snapshot.head);
  cleanBuild();
  assert.equal(
    run("git", ["-C", "src/pi_resource", "rev-parse", "HEAD"]),
    snapshot.pi,
  );

  for (const [name, sha] of Object.entries(snapshot.files))
    assert.equal(hash(fs.readFileSync(name)), sha, "FILE_DRIFT");
  if (snapshot.scenario !== "probe")
    assert.deepEqual(
      Object.fromEntries(
        Object.entries(process.env).filter(([k]) => k.startsWith("SECRETARY_")),
      ),
      snapshot.env,
      "ENV_DRIFT",
    );
}
