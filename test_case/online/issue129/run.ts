// Only "--live <run> <frozen-sha256>" reads an independent test key or sends
// requests. No provision for injecting Main checks, replies, or reusing a run.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { contentText, type AssistantMessage } from "@earendil-works/pi-ai";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type { ModelCall } from "../../../src/pi_secretary/src/contracts.ts";
import {
  corpus,
  digest,
  hash,
  read,
  run,
  seal,
  stamp,
} from "../issue145/common.ts";
import { deploymentGuard } from "../benchmark/io.ts";
import { auditLedger, capture } from "../issue145/wire.ts";
import { env, execute, limits, privateRun } from "./control.ts";
import { expected, questions } from "./oracle.ts";

const [command, label, token, ...rest] = process.argv.slice(2);
const live = command === "--live";
assert(
  !rest.length &&
    (live ? /^[a-f0-9]{64}$/.test(token) : command === "--freeze" && !token),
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
  return {
    label,
    head: git("rev-parse", "HEAD"),
    pi,
    node: process.version,
    pg: run("pg_ctl", ["--version"]),
    lock: hash(fs.readFileSync("node_modules/.package-lock.json")),
    harness: git("rev-parse", "HEAD:test_case/online/issue129"),
    provider: corpus.provider,
    origin: corpus.origin,
    model: corpus.requested,
    reasoning: "low",
    env,
    limits,
    questions,
    expected,
    task_mode: "default",
    core_mode: "live",
    authorization:
      "Issue 129 AC1 only. One AGENT task. No replay or automatic transport retry. Review both Main replies separately.",
  };
}
if (!live) {
  const freeze = {
    at: stamp(),
    snapshot: snapshot(),
    requests: [randomUUID(), randomUUID()],
  };
  seal(dir + "/freeze.json", freeze);
  console.log(digest(freeze));
} else {
  const freeze = read(dir + "/freeze.json");
  assert.equal(token, digest(freeze));
  assert.deepEqual(freeze.snapshot, snapshot());
  assert.deepEqual(
    fs.readdirSync(dir),
    ["freeze.json"],
    "RUN_ALREADY_RESERVED",
  );
  // Resolve only the primary, non-deployed main checkout of this same repo.
  // #145 additionally checks main, physical paths, owner/modes and link count.
  const common = run("git", [
    "rev-parse",
    "--path-format=absolute",
    "--git-common-dir",
  ]);
  assert.equal(path.basename(common), ".git");
  deploymentGuard(path.dirname(common));
  process.env.WP6_KEYS = path.dirname(common);
  seal(dir + "/reserved.json", { at: stamp(), token });
  fs.mkdirSync(dir + "/calls");
  await execute(
    dir,
    true,
    (app) =>
      capture({
        app,
        dir,
        live: true,
        binding: { freezeHash: token, run: label },
        step: () => app().store.events("input.accepted").length,
        during: () => {},
      }),
    freeze.requests,
    audit,
  );
}
function audit({ store }: App, finalCalls: (string | null)[]) {
  const rows = auditLedger(dir + "/calls");
  assert.equal(rows.length, store.events("model.payload").length);
  assert.equal(rows.length, store.all("ModelCall").length);
  assert(rows.some((row) => row.q.role === "task"));
  const metrics = rows.map(({ q, r }) => {
    assert.equal(q.freezeHash, token);
    assert.equal(q.run, label);
    const call = store.get<ModelCall>("ModelCall", q.call.id);
    assert.equal(call.state, "RESPONSE_SAVED");
    assert.equal(call.transport_attempt, 1);
    const payload = store.read<any>(store.eventById(q.event)!.payload);
    assert.equal(payload.role, q.role);
    assert.equal(payload.call_id, call.id);
    assert.deepEqual(store.read(payload.payload_ref), JSON.parse(q.body));
    const saved = store.read<AssistantMessage>(call.response!);
    assert.equal(saved.provider, corpus.provider);
    assert.equal(saved.model, corpus.requested);
    assert.deepEqual(saved.content, r.done.content);
    if (finalCalls.includes(call.id)) {
      assert.equal(q.role, "main");
      assert.equal(r.parsed.finish, "stop");
      assert.equal(r.parsed.text, contentText(saved.content));
    }
    return {
      call: call.id,
      role: q.role,
      at: q.at,
      ms: Date.parse(r.at) - Date.parse(q.at),
      provider: saved.provider,
      model: r.parsed.model,
      providerID: r.parsed.id,
      usage: r.parsed.usage,
      body: q.bodyHash,
      wire: r.sha,
    };
  });
  assert.equal(new Set(finalCalls).size, 2);
  assert(finalCalls.every((id) => metrics.some((m) => m.call === id)));
  assert.deepEqual(read(dir + "/freeze.json").snapshot, snapshot());
  return metrics;
}
