import fs from "node:fs";
import assert from "node:assert/strict";
import { Store } from "../../../src/pi_secretary/src/store.ts";
import { sourceIdentity } from "../../../src/pi_secretary/src/memory-sources.ts";
import { read, seal, digest, stamp, owned, manifest } from "./common.ts";
import { verify } from "./verify.ts";
import { auditLedger } from "./wire.ts";
import { dumpRestore, inspect, stop } from "./pg.ts";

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
