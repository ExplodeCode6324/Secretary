// A resealed continuation never mutates the original stopped bundle or
// reissues a pending command. Every carried call keeps its original slot.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  digest,
  hash,
  read,
  seal,
  manifest,
  stamp,
  run,
} from "../issue145/common.ts";
import { tables, type Cluster } from "../issue145/pg.ts";
import { location, verify, billing } from "./control.ts";
import { audit } from "./wire.ts";
import { approveProbe } from "./probe.ts";

export const resumable = (name: string) =>
  [
    "cold",
    "cold-neutral",
    "checkpoint",
    "T1",
    "T2",
    "T3",
    "T3U",
    "T4",
    "T5",
    "TO",
    "control",
    "unrelated",
    "settings",
  ].includes(name);

export function prepareResume(
  source: string,
  closedHash: string,
  label: string,
  bill?: string,
) {
  const from = location(source),
    closed = read(from + "/closed.json");
  assert.equal(digest(closed), closedHash, "PRIOR_SEAL");
  const { ["closed.json"]: _, ...files } = manifest(from);
  assert.deepEqual(files, closed.files);
  const data = verify(from, closed.token);
  assert(
    closed.exit !== 0 &&
      resumable(data.snapshot.scenario) &&
      !files["end.json"],
    "NOT_RESUMABLE",
  );
  const latest = Object.keys(files)
    .filter((name) => /^save-\d+-\d+-\d+\.json$/.test(name))
    .map((name) => read(from + "/" + name))
    .sort(
      (a, b) => a.phase - b.phase || a.sequence - b.sequence || a.next - b.next,
    )
    .at(-1);
  assert(
    latest && latest.next < data.snapshot.script.length,
    "NO_SAFE_BOUNDARY",
  );
  assert.equal(
    latest.journal,
    files["core/journal.jsonl"],
    "AFTER_BOUNDARY_JOURNAL",
  );
  assert.equal(
    latest.objects,
    digest(manifest(from + "/core/objects")),
    "AFTER_BOUNDARY_CAS",
  );
  assert.deepEqual(
    latest.calls,
    manifest(from + "/calls"),
    "AFTER_BOUNDARY_DISPATCH",
  );
  audit(from + "/calls", closed.token);
  const exit = read(from + "/exit-" + latest.phase + ".json");
  assert(
    exit.pid === latest.pid &&
      (exit.code === 20 || exit.signal || exit.code === 1),
    "EXIT_NOT_PROVEN",
  );
  assert(!files["entry-" + (latest.phase + 1) + ".json"]);
  assert.equal(
    read(from + "/pg-stopped.json").identity.pid,
    read(from + "/pg-verified.json").pid,
  );
  assert.equal(
    read(from + "/restore-stopped.json").identity.pid,
    read(from + "/restore-verified.json").pid,
  );
  const check = read(from + "/restore-check.json");
  assert.deepEqual(check.original, check.copy);
  assert.equal(files["db.pgcustom"], check.sha256);
  assert.equal(data.snapshot.live, !!bill, "BAD_RESUME_BILL");
  const before = data.snapshot.live ? billing(bill!) : null;
  if (before) {
    assert.equal(before.identity, data.approval.before.identity);
    assert(Date.parse(before.at) >= Date.parse(closed.at), "STALE_RESUME_BILL");
    const p = data.approval.probe;
    assert.deepEqual(approveProbe(p.label, p.token), p);
  }
  if (files[`before-${latest.next}.json`]) {
    const op = data.snapshot.script[latest.next][0];
    assert(
      ["review", "rewind", "ordinary"].includes(op) &&
        !files[`after-${latest.next}.json`],
      "UNSAFE_REENTRY",
    );
  }
  const claim = path.join(path.dirname(from), ".resume-" + closedHash);
  assert(!fs.existsSync(claim), "SUCCESSOR_ALREADY_RESERVED");
  const dir = location(label, true);
  const phase = latest.phase + 1;
  const resume = {
    at: stamp(),
    token: closed.token,
    source,
    closedHash,
    phase,
    before,
    checkpoint: latest,
    sourceExit: exit,
  };
  // Reserve a single successor of the exact same source and checkpoint.
  seal(claim, resume);
  for (const name of fs.readdirSync(from)) {
    if (
      /^(pg[-.]|restore[-.]|first-failure\.json|closed\.json|db\.pgcustom|pause-request\.json|interrupted\.json)/.test(
        name,
      )
    )
      continue;
    fs.cpSync(from + "/" + name, dir + "/" + name, {
      recursive: true,
      force: false,
      errorOnExist: true,
    });
  }
  assert.equal(
    hash(fs.readFileSync(dir + "/core/journal.jsonl")),
    latest.journal,
  );
  assert.deepEqual(manifest(dir + "/calls"), latest.calls);
  seal(dir + "/continuation-" + phase + ".json", resume);
  return {
    dir,
    token: closed.token,
    phase,
    data,
    restore: async (pg: Cluster) => {
      const dump = from + "/db.pgcustom";
      assert.equal(hash(fs.readFileSync(dump)), check.sha256);
      run("pg_restore", ["-e", "-d", pg.dsn, dump]);
      const restored = await tables(pg);
      assert.deepEqual(restored, check.original);
      seal(dir + "/import-" + phase + ".json", {
        closedHash,
        dump: check.sha256,
        tables: restored,
      });
    },
  };
}
