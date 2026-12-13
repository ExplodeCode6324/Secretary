// Run only on a digest-verified private local extraction. Never connect to
// archived endpoints. The caller retains the untouched archive and manifest.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Store } from "../../../src/pi_secretary/src/store.ts";
import type {
  Execution,
  TaskResult,
  TaskPlan,
  TaskProposal,
} from "../../../src/pi_secretary/src/contracts.ts";
import { readLogSource } from "../../../src/pi_secretary/src/memory-sources.ts";
import { deploymentGuard, repository } from "../benchmark/io.ts";
import { create, stop, tables } from "../issue145/pg.ts";
import { digest, hash, owned, read, run, seal } from "../issue145/common.ts";
import { preflight } from "./control.ts";
import { sources } from "./evidence.ts";
import { inspectPage, verifyAnswer, verifyDelivery } from "./oracle.ts";
import { verifyRead } from "./scenario.ts";
import { audit } from "./wire.ts";

process.umask(0o077);
const [label, folder, ...extra] = process.argv.slice(2);
assert(
  !extra.length && /^(live|fixture)-[a-z0-9][a-z0-9-]{0,47}$/.test(folder),
);
assert.equal(process.cwd(), repository);
process.env.HOME = repository;
preflight(label, run("git", ["symbolic-ref", "--short", "HEAD"]), process.env);
deploymentGuard(repository);
const parent = owned(path.join(repository, ".local/issue127d"));
const extraction = owned(path.join(parent, "restore-" + label));
const dir = owned(path.join(extraction, folder));
process.env.HOME = extraction;
for (const file of fs.readdirSync(dir, { recursive: true, encoding: "utf8" })) {
  const stat = fs.lstatSync(path.join(dir, file));
  assert(
    stat.uid === process.getuid!() &&
      (stat.isDirectory() || (stat.isFile() && stat.nlink === 1)),
  );
}
const freeze = read(dir + "/freeze.json"),
  token = digest(freeze),
  report = read(dir + "/report.json");
assert.equal(read(dir + "/reserved.json").token, token);
assert.equal(report.live, folder.startsWith("live-"));
const id = freeze.snapshot.label ?? freeze.snapshot.run;
assert.equal(folder, (report.live ? "live-" : "fixture-") + id);
if (report.live) {
  assert.equal(process.version, freeze.snapshot.node);
  assert.equal(run("pg_ctl", ["--version"]), freeze.snapshot.pg);
  assert.equal(
    run("git", ["rev-parse", "HEAD:src/pi_resource"]),
    freeze.snapshot.pi,
  );
  assert.equal(
    run("git", ["rev-parse", "HEAD:src/pi_secretary/src"]),
    freeze.snapshot.core,
  );
}
for (const name of ["pg", "restore"]) {
  assert.equal(read(dir + "/" + name + ".json").runID, folder);
  assert(read(dir + "/" + name + "-stopped.json").at);
}
const db = read(dir + "/restore-check.json"),
  dump = dir + "/db.pgcustom";
assert.equal(hash(fs.readFileSync(dump)), db.sha256);
assert.deepEqual(db.original, db.copy);
const store = await Store.open(owned(dir + "/core"));
let verified = 0;
try {
  for (const file of fs.readdirSync(dir + "/core/objects")) {
    assert.equal(hash(fs.readFileSync(dir + "/core/objects/" + file)), file);
  }
  for (const event of store.logs) store.bytes(event.payload);
  if (report.status !== "FAILED") {
    const e = store.all<Execution>("Execution")[0];
    const result = store.get<TaskResult>("TaskResult", e.result_id!);
    const ref =
      e.proposal_ref ?? store.get<TaskPlan>("TaskPlan", e.task_id).proposal_ref;
    const proposal = store.read<TaskProposal>(ref);
    const { page, ids } = sources(store, e);
    const findings = inspectPage(page, proposal.acceptance_checks!);
    verifyDelivery(result, proposal, ref.sha256, page, ids, findings);
    assert.deepEqual(report.result.ids, ids);
    for (const [name, follow] of [
      ["initial", false],
      ["follow-up", true],
    ] as const) {
      const saved = read(dir + "/" + name + ".json");
      verifyAnswer(saved.message.text, ids.event_id, findings, follow);
      for (const { read: r } of saved.reads) {
        const replay = readLogSource(
          store,
          ids.event_id,
          r.offset,
          [...r.body].length,
        );
        verifyRead(replay, page.text, ids);
        assert.deepEqual(replay, r);
        verified++;
      }
    }
    assert(verified);
    const metrics = audit(
      dir,
      { freezeHash: token, run: id },
      { store },
      report.result.finalCalls,
    );
    assert.equal(digest(metrics), digest(report.wire));
  }
} finally {
  await store.close();
}
const checks = path.join(extraction, "check-" + folder);
fs.mkdirSync(checks);
const pg = await create(checks, "copy", folder);
try {
  run("pg_restore", ["-e", "-d", pg.dsn, dump]);
  assert.deepEqual(await tables(pg), db.original);
} finally {
  await stop(checks, "copy");
}
const summary = {
  status: report.status,
  events: store.logs.length,
  tables: Object.keys(db.original).length,
  reads: verified,
  sha256: db.sha256,
};
seal(checks + "/verified.json", summary);
console.log(JSON.stringify(summary));
