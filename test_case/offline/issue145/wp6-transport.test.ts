import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  owned,
  seal,
  digest,
  hash,
  Guard,
} from "../../online/issue145/common.ts";
import {
  parseSSE,
  fixture,
  reserve,
  auditLedger,
} from "../../online/issue145/wire.ts";

test("WP6 rejects a partial stream, wrong served model, role, stop and usage", () => {
  const stream = fixture("ok");
  assert.equal(parseSSE(stream).text, "ok");
  for (const broken of [
    stream.slice(0, -5),
    stream.replace("deepseek-flash", "different"),
    stream.replace("assistant", "model"),
    stream.replace('"stop"', "null"),
    stream.replace('"total_tokens":2', '"total_tokens":20'),
  ])
    assert.throws(() => parseSSE(broken));
});
test("WP6 exclusive reservation, unknown debit, saved result, content digest and drift", () => {
  const tmp = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "wp6-test-"),
  );
  try {
    const q = { call: { id: "test" }, body: "{}", bodyHash: hash("{}") };
    const file = reserve(tmp, q);
    assert.throws(() => reserve(tmp, q), /EEXIST/);
    assert.throws(() => auditLedger(tmp), /UNKNOWN_DEBIT/);
    const wire = fixture("test");
    const reply = {
      wire,
      parsed: parseSSE(wire),
      http: 200,
      requestHash: digest(q),
      sha: hash(wire),
    };
    seal(file + ".result", reply);
    assert.equal(auditLedger(tmp).length, 1);
    fs.writeFileSync(
      file + ".result",
      JSON.stringify({ ...reply, sha: "bad" }),
    );
    assert.throws(() => auditLedger(tmp));
    fs.chmodSync(tmp, 0o755);
    assert.throws(() => owned(tmp), /NOT_PRIVATE/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test("WP6 no-progress protection resets on new evidence", () => {
  const guard = new Guard();
  for (let n = 0; n < 8; n++)
    for (let j = 0; j < 4; j++) guard.check(String(n));
  assert.throws(() => guard.check("7"), /NO_PROGRESS/);
});
