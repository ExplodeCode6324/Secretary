// Seal a genuine terminal capacity stop. This records a failed observation.
// Never start an App or pump, change a claim, or issue a provider request.
import assert from "node:assert/strict";
import fs from "node:fs";
import { Store } from "../../src/pi_secretary/src/store.ts";
import { sourceIdentity } from "../../src/pi_secretary/src/memory-sources.ts";
import {
  digest,
  hash,
  manifest,
  owned,
  read,
  run,
  seal,
  stamp,
  steps,
} from "./issue145/common.ts";
import { dumpRestore, inspect, stop } from "./issue145/pg.ts";
import { auditLedger } from "./issue145/wire.ts";
import { verify } from "./issue145/verify.ts";

process.umask(0o077);
const [campaign, arm] = process.argv.slice(2);
assert.equal(campaign, "p12");
assert(arm === "candidate" || arm === "baseline");
assert(!Object.keys(process.env).some((k) => /^(SECRETARY_|PG)/.test(k)));
assert.equal(
  run("git", ["symbolic-ref", "--short", "HEAD"]),
  "codex/issue145-consciousness-alignment",
);
const base = owned(process.cwd() + "/.local/wp6/" + campaign);
const dir = owned(base + "/live-" + arm + "-T4");
const meta = read(dir + "/freeze.json"),
  restored = read(dir + "/restoration.json");
assert(meta.live && meta.arm === arm && meta.scenario === "T4");
assert.equal(restored.original, digest(meta));
assert.equal(restored.build, digest(read(base + "/build.json")));
assert.equal(restored.probe, digest(read(base + "/frozen.json")));
assert(
  !restored.offline &&
    !fs.existsSync(dir + "/lock") &&
    !fs.existsSync(dir + "/verified.json"),
);
const pg = read(dir + "/pg.json"),
  identity = await inspect(pg);
assert.deepEqual({ ...identity, backend: restored.pg.backend }, restored.pg);
assert.equal(pg.runID, meta.runID);
const ledger = auditLedger(dir + "/calls");
const step = read(dir + "/progress.json").next;
const input = read(dir + "/input-" + step + ".json");
const [op, text] = steps("T4")[step];
assert.equal(op, "pressure");
assert.equal(input.raw, hash(String(text)));
assert(!fs.existsSync(dir + "/answer-" + step + ".json"));
assert(!ledger.some(({ q }) => q.step >= step && q.role === "main"));
const status = "FAILED_TERMINAL_CAPACITY";
const store = await Store.open(dir + "/core");
try {
  const rows = (t: string): any[] => store.all<any>(t);
  assert.equal(store.journalDigestAt(input.sequence), input.digest);
  assert.equal(sourceIdentity(store).domain, input.domain);
  assert.equal(sourceIdentity(store).genesis, input.genesis);
  assert.equal(rows("ModelCall").length, ledger.length);
  for (const { q } of ledger)
    assert.equal(
      store.get<any>("ModelCall", q.call.id).state,
      "RESPONSE_SAVED",
    );
  const session = store.get<any>("Session", input.session);
  assert.equal(session.state, "CAPACITY_BLOCKED");
  const claimed = store.get<any>("Input", input.accepted);
  assert.equal(claimed.state, "CLAIMED");
  const jobs = rows("CompactionJob"),
    cycles = rows("MaintenanceCycle");
  assert(jobs.some((j) => j.state === "FAILED" && j.retry_round === 3));
  assert(!jobs.some((j) => j.next_attempt_at));
  assert(cycles.some((c) => c.state === "TERMINAL_FAILED"));
  assert(!cycles.some((c) => c.state === "PENDING" && c.next_attempt_at));
  seal(dir + "/end.json", {
    at: stamp(),
    status,
    step,
    session: input.session,
    ...sourceIdentity(store),
    sequence: store.sequence,
    digest: store.digest,
    event: store.eventSequence,
    claimed,
    state: session.state,
    error: session.recovery_error,
    CompactionJob: jobs,
    MaintenanceCycle: cycles,
  });
} finally {
  await store.close();
}
try {
  await dumpRestore(dir);
} finally {
  await stop(dir, "pg");
}
const audit = await verify(dir);
// As elsewhere, verified.json proves capture integrity only. The terminal
// outcome is explicit both here and in the end snapshot used by inspection.
const files = manifest(dir);
seal(dir + "/verified.json", {
  at: stamp(),
  status,
  step,
  build: meta.build,
  cli: hash(fs.readFileSync(process.argv[1])),
  audit,
  calls: ledger.length,
  files,
});
run(process.execPath, ["test_case/online/issue145/inspect.mjs", dir]);
console.log(status, arm, step, ledger.length, audit);
