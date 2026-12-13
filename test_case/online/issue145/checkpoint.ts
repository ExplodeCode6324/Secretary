import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
import { Store } from "../../../src/pi_secretary/src/store.ts";
import { sourceIdentity } from "../../../src/pi_secretary/src/memory-sources.ts";
import {
  hash,
  run,
  read,
  seal,
  digest,
  stamp,
  owned,
  manifest,
} from "./common.ts";
import { verify } from "./verify.ts";
import { auditLedger } from "./wire.ts";
import { create, tables, dumpRestore, inspect, stop } from "./pg.ts";

// Record a stopped prefix without dispensing a completion receipt. Never
// run this while a live controller holds the directory lock.
export async function checkpoint(dir: string) {
  owned(dir);
  const meta = read(dir + "/freeze.json");
  const pg = read(dir + "/pg.json");
  const identity = await inspect(pg);
  assert.deepEqual(
    { ...identity, backend: meta.pg.backend },
    { lockStarted: meta.pg.started, ...meta.pg },
  );
  assert.equal(pg.runID, meta.runID);
  assert(
    !fs.existsSync(dir + "/lock") && !fs.existsSync(dir + "/verified.json"),
  );
  const state = read(dir + "/progress.json");
  const entries = auditLedger(owned(dir + "/calls"), "archive");
  const rejected = entries.filter((x) => x.r.rejected);
  const status = rejected.length
    ? "PROVIDER_REJECTED"
    : "SUSPENDED_BEFORE_RETRY";
  const store = await Store.open(dir + "/core");
  try {
    const session = store
      .all<any>("Session")
      .find((s) => s.id === state.session);
    assert.equal(session?.state, "IDLE");
    assert.equal(store.all<any>("ModelCall").length, entries.length);
    for (const { q, r } of entries) {
      assert.equal(q.freezeHash, digest(meta));
      assert.equal(
        store.get<any>("ModelCall", q.call.id).state,
        r.rejected ? "INTERRUPTED" : "RESPONSE_SAVED",
      );
    }
    const pending = store
      .all<any>("CompactionJob")
      .filter((j) => j.state === "FAILED" && j.next_attempt_at);
    if (rejected.length) assert.equal(rejected.length, 1);
    else assert(pending.length);
    seal(dir + "/end.json", {
      status,
      at: stamp(),
      ...sourceIdentity(store),
      session: state.session,
      sequence: store.sequence,
      digest: store.digest,
      step: state.next,
      pending,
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
  const files = manifest(dir);
  seal(dir + "/failed.json", {
    at: stamp(),
    status,
    build: meta.build,
    audit,
    calls: entries.length,
    rejected: rejected.length,
    files,
  });
  console.log(
    meta.arm,
    meta.scenario,
    status,
    entries.length,
    rejected.length,
    audit,
  );
}

// Restore a suspended prefix only into a new directory. The source stays
// sealed. A stopped replay runs all checks without starting App or a pump.
export async function restorePrefix(
  origin: string,
  dir: string,
  meta: { build: string; probe: string | null; control: string | null },
  offline: boolean,
) {
  const source = owned(origin),
    prior = read(source + "/failed.json"),
    old = read(source + "/freeze.json");
  assert(
    ["SUSPENDED_BEFORE_RETRY", "PROVIDER_REJECTED"].includes(prior.status),
  );
  assert.equal(prior.build, old.build);
  assert.equal(prior.audit, digest(read(source + "/audit.json")));
  assert(old.live && !fs.existsSync(source + "/lock"));
  const files = manifest(source);
  for (const [k, v] of Object.entries(prior.files)) assert.equal(files[k], v);
  assert.equal(files["failed.json"], digest(prior));
  assert.equal(Object.keys(files).length, Object.keys(prior.files).length + 1);
  const ledger = auditLedger(source + "/calls", "archive");
  assert.equal(ledger.length, prior.calls);
  const denied = ledger.filter(({ r }) => r.rejected);
  assert.equal(denied.length, prior.rejected);
  const end = read(source + "/end.json");
  assert.equal(end.status, prior.status);
  assert.equal(end.step, read(source + "/progress.json").next);
  if (denied.length) {
    assert.equal(denied.length, 1);
    assert.equal(denied[0].q.step, end.step);
    assert.equal(old.scenario, "T5");
    assert.equal(end.step, 10);
  } else assert(old.scenario === "T4" && end.step === 4 && end.pending.length);
  fs.mkdirSync(dir, { mode: 0o700 });
  for (const [k, v] of Object.entries(files)) {
    if (
      !/^(?:core\/(?:journal\.jsonl$|objects\/)|calls\/|freeze\.json$|progress\.json$|(?:step-|answer-|input-|open-|owner-|goal-|gap-|arm\.json$))/.test(
        k,
      )
    )
      continue;
    fs.mkdirSync(path.dirname(dir + "/" + k), { recursive: true, mode: 0o700 });
    fs.copyFileSync(
      source + "/" + k,
      dir + "/" + k,
      fs.constants.COPYFILE_EXCL,
    );
    assert.equal(hash(fs.readFileSync(dir + "/" + k)), v);
  }
  const store = await Store.open(dir + "/core");
  try {
    assert.equal(store.sequence, end.sequence);
    assert.equal(store.digest, end.digest);
    assert.equal(sourceIdentity(store).domain, end.domain);
    assert.equal(sourceIdentity(store).genesis, end.genesis);
    assert.equal(store.get<any>("Session", end.session).state, "IDLE");
    assert.equal(store.all<any>("ModelCall").length, ledger.length);
    for (const { q, r } of ledger)
      assert.equal(
        store.get<any>("ModelCall", q.call.id).state,
        r.rejected ? "INTERRUPTED" : "RESPONSE_SAVED",
      );
  } finally {
    await store.close();
  }
  const pg = await create(dir, "pg", old.runID);
  let success = false;
  try {
    const check = read(source + "/restore-check.json");
    assert.equal(check.sha256, files["db.pgcustom"]);
    assert.deepEqual(check.original, check.copy);
    run("pg_restore", ["-e", "-d", pg.dsn, source + "/db.pgcustom"]);
    assert.deepEqual(await tables(pg), check.original);
    const binding = {
      at: stamp(),
      ...meta,
      offline,
      pg: await inspect(pg),
      original: digest(old),
      prefix: digest(prior),
      step: end.step,
      journal: files["core/journal.jsonl"],
      calls: manifest(dir + "/calls"),
      denied: denied.map(({ q }) => q.call.logical_key),
      command: process.argv.slice(1),
    };
    assert.equal(auditLedger(dir + "/calls", "archive").length, ledger.length);
    seal(dir + "/restoration.json", binding);
    success = true;
    return binding;
  } finally {
    if (offline || !success) await stop(dir, "pg");
  }
}
