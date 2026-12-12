import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { hash, digest, read, manifest, owned, steps } from "./common.ts";
import { auditLedger } from "./wire.ts";

// A real control can be waiting for its last ordinary retry. Bind the
// immutable evidence to date without interrupting or opening its Store.
// This is never a complete pair until the final control is reconciled.
export function waitingControl(dir: string) {
  const meta = read(dir + "/freeze.json");
  assert(
    meta.live &&
      meta.arm === "baseline" &&
      ["T3", "T4"].includes(meta.scenario),
  );
  const at = read(dir + "/progress.json").next;
  const plan = steps(meta.scenario);
  assert.equal(plan[at][0], "ordinary");
  const accepted: Record<string, string> = {};
  for (let n = 0; n < at; n++) {
    const [op, arg] = plan[n];
    if (!["main", "pressure"].includes(op)) continue;
    const name = "input-" + n + ".json";
    const input = read(dir + "/" + name);
    assert.equal(input.raw, hash(String(arg)));
    assert.equal(read(dir + "/answer-" + n + ".json").status.state, "HANDLED");
    accepted[name] = digest(input);
  }
  const snap = fs.readFileSync(dir + "/core/journal.jsonl");
  assert.equal(snap.at(-1), 10);
  let seq = 0,
    previous = "0".repeat(64);
  const latest = new Map<string, any>();
  for (const line of snap.toString().trimEnd().split("\n")) {
    const frame = JSON.parse(line);
    const bytes = Buffer.from(frame.payload_b64, "base64");
    assert.equal(hash(bytes), frame.sha256);
    const tx = JSON.parse(bytes.toString());
    assert.equal(tx.previous_digest, previous);
    assert.equal(tx.sequence, ++seq);
    previous = frame.sha256;
    for (const m of tx.mutations) {
      if (!["ModelCall", "CompactionJob"].includes(m.object_type)) continue;
      assert.match(m.snapshot.sha256, /^[0-9a-f]{64}$/);
      const data = fs.readFileSync(dir + "/core/objects/" + m.snapshot.sha256);
      assert.equal(hash(data), m.snapshot.sha256);
      const row = JSON.parse(data.toString());
      assert.equal(row.id, m.object_id);
      latest.set(row.id, row);
    }
  }
  const jobs = [...latest.values()];
  const wait = jobs.find(
    (j) =>
      j.record_type === "CompactionJob" &&
      j.state === "FAILED" &&
      j.retry_round === 2 &&
      Date.parse(j.next_attempt_at) > Date.now(),
  );
  assert(wait && wait.validation_errors.length);
  const ledger = auditLedger(owned(dir + "/calls"));
  assert(ledger.length > 0 && ledger.some(({ q }) => q.role === "summary"));
  assert.equal(
    ledger.length,
    jobs.filter((j) => j.record_type === "ModelCall").length,
  );
  for (const { q } of ledger) {
    assert.equal(q.freezeHash, digest(meta));
    assert.equal(latest.get(q.call.id)?.state, "RESPONSE_SAVED");
  }
  assert.equal(hash(fs.readFileSync(dir + "/core/journal.jsonl")), hash(snap));
  return {
    status: "WAITING_CONTROL",
    build: meta.build,
    run: meta.runID,
    freeze: digest(meta),
    accepted,
    calls: manifest(dir + "/calls"),
    frames: seq,
    bytes: snap.length,
    sha: hash(snap),
    journal: previous,
    job: wait.id,
    next: wait.next_attempt_at,
  };
}

export function reconcileControl(
  dir: string,
  prefix: ReturnType<typeof waitingControl>,
) {
  const prior = read(dir + "/verified.json");
  for (const [name, sha] of Object.entries(prior.files))
    assert.equal(hash(fs.readFileSync(path.join(dir, name))), sha);
  assert.equal(prefix.status, "WAITING_CONTROL");
  const meta = read(dir + "/freeze.json");
  assert(meta.live && meta.arm === "baseline" && prefix.run === meta.runID);
  assert.equal(prefix.freeze, digest(meta));
  assert.equal(prefix.build, prior.build);
  for (const [name, sha] of Object.entries(prefix.accepted))
    assert.equal(prior.files[name], sha);
  for (const [name, sha] of Object.entries(prefix.calls)) {
    assert.equal(path.basename(name), name);
    assert.equal(prior.files["calls/" + name], sha);
  }
  const journal = fs.readFileSync(dir + "/core/journal.jsonl");
  assert.equal(hash(journal), prior.files["core/journal.jsonl"]);
  assert.equal(hash(journal.subarray(0, prefix.bytes)), prefix.sha);
}
