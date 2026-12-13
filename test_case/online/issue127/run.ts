// No credentials, network or database access until a matching --live.
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { ietfTransport } from "../../../src/pi_secretary/src/rfc-transport.ts";
import { corpus, digest, hash, run, seal, stamp } from "../issue145/common.ts";
import { env, execute, limits, privateRun, reserveFreeze } from "./control.ts";
import { expected, questions, targets } from "./oracle.ts";
import { audit, capture } from "./wire.ts";

const [command, label, token, ...rest] = process.argv.slice(2);
const live = command === "--live";
assert(
  !rest.length &&
    (live
      ? /^[a-f0-9]{64}$/.test(token)
      : command === "--freeze" && token === undefined),
);
const dir = privateRun(label, true, live);
function snapshot() {
  const git = (...args: string[]) => run("git", args);
  assert.equal(
    git("status", "--porcelain", "--untracked-files=all"),
    "",
    "DIRTY_BUILD",
  );
  const pi = git("rev-parse", "HEAD:src/pi_resource");
  assert.equal(pi, "16787ad5b2dc748047f314ca1bfe7708f30f54f3");
  assert.equal(git("-C", "src/pi_resource", "rev-parse", "HEAD"), pi);
  assert.equal(git("-C", "src/pi_resource", "status", "--porcelain"), "");
  const tree = (file: string) => git("rev-parse", "HEAD:" + file);
  return {
    label,
    head: git("rev-parse", "HEAD"),
    pi,
    node: process.version,
    pg: run("pg_ctl", ["--version"]),
    lock: hash(fs.readFileSync("node_modules/.package-lock.json")),
    harness: tree("test_case/online/issue127"),
    core: tree("src/pi_secretary/src"),
    controls: Object.fromEntries(
      [
        "main-tools",
        "task-prompt",
        "executor-tools",
        "instructions",
        "model",
        "rfc-transport",
      ].map((name) => [name, tree("src/pi_secretary/src/" + name + ".ts")]),
    ),
    provider: corpus.provider,
    origin: corpus.origin,
    model: corpus.requested,
    reasoning: "low",
    env,
    limits,
    questions,
    expected,
    targets,
    task_mode: "default",
    core_mode: "live",
    authorization:
      "Issue 127 AC1/AC2 only. One AGENT. No retry. Review both answers separately.",
  };
}
const frozen = snapshot();
if (!live) {
  const freeze = {
    at: stamp(),
    snapshot: frozen,
    requests: [randomUUID(), randomUUID()],
  };
  seal(dir + "/freeze.json", freeze);
  console.log(digest(freeze));
} else {
  const requests = reserveFreeze(dir, token, frozen);
  const binding = { run: label, freezeHash: token };
  fs.mkdirSync(dir + "/calls");
  await execute(
    dir,
    true,
    (app) => capture(app, dir, binding),
    requests,
    ietfTransport,
    (app, final) => {
      assert.deepEqual(snapshot(), frozen);
      return audit(dir, binding, app, final);
    },
  );
}
