import { normalizeContext } from "@earendil-works/pi-ai/utils/transcript";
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

test("WP6 missing role budget refuses before reservation and disables subsequent sends", async () => {
  const root = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "wp6-refuse-"),
  );
  try {
    fs.mkdirSync(root + "/calls", { mode: 0o700 });
    const { capture } = await import("../../online/issue145/wire.ts");
    const mock = {} as import("../../../src/pi_secretary/src/app.ts").App;
    const driver = capture({
      dir: root,
      live: false,
      app: () => mock,
      step: () => 0,
      binding: {},
      during: () => assert.fail(),
    });
    await assert.rejects(
      async () =>
        driver.stream(driver.model, normalizeContext({ messages: [] })),
      /PRE_SEND_REFUSAL/,
    );
    assert.throws(driver.healthy, /PRE_SEND_REFUSAL/);
    const files = fs.readdirSync(root + "/calls");
    assert(files.length === 1 && files[0].endsWith(".error"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("WP6 a concurrent control remains unpaired until verified prefix reconciliation", async () => {
  const { reconcileControl, waitingControl } =
    await import("../../online/issue145/prefix.ts");
  const tmp = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "wp6-pair-"),
  );
  try {
    const meta = { live: true, arm: "baseline", runID: "run", scenario: "T1" };
    seal(tmp + "/freeze.json", meta);
    assert.throws(() => waitingControl(tmp));
    fs.mkdirSync(tmp + "/core");
    fs.mkdirSync(tmp + "/calls");
    fs.writeFileSync(tmp + "/core/journal.jsonl", "first\nsecond\n");
    fs.writeFileSync(tmp + "/calls/one.result", "saved");
    const prefix = {
      status: "WAITING_CONTROL",
      build: "build",
      run: "run",
      freeze: digest(meta),
      accepted: {},
      calls: { "one.result": hash("saved") },
      frames: 1,
      bytes: 6,
      sha: hash("first\n"),
      journal: "hash",
      job: "job",
      next: "at",
    };
    assert.throws(() => reconcileControl(tmp, prefix));
    seal(tmp + "/verified.json", {
      build: "build",
      files: {
        "core/journal.jsonl": hash("first\nsecond\n"),
        "calls/one.result": hash("saved"),
      },
    });
    reconcileControl(tmp, prefix);
    assert.throws(() =>
      reconcileControl(tmp, { ...prefix, sha: hash("other\n") }),
    );
    fs.writeFileSync(tmp + "/calls/one.result", "modified");
    assert.throws(() => reconcileControl(tmp, prefix));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("WP6 provider rejection is archive-only and never unlocks an uncertain dispatch", () => {
  const tmp = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "wp6-rejected-"),
  );
  try {
    const q = {
      call: { id: "rejected" },
      role: "alignment",
      body: "{}",
      bodyHash: hash("{}"),
    };
    const file = reserve(tmp, q);
    const error = {
      file,
      role: q.role,
      http: 402,
      wire: JSON.stringify({
        error: {
          code: "insufficient_balance_error",
          type: "insufficient_balance_error",
          message:
            "insufficient (request_id: 00000000-0000-0000-0000-000000000000)",
        },
      }),
    };
    seal(tmp + "/first.error", error);
    assert.throws(() => auditLedger(tmp), /UNKNOWN_DEBIT/);
    assert.equal(auditLedger(tmp, "archive")[0].r.rejected, true);
    assert.throws(() => reserve(tmp, q), /EEXIST/);
    fs.writeFileSync(
      tmp + "/first.error",
      JSON.stringify({ ...error, http: 500 }),
    );
    assert.throws(() => auditLedger(tmp, "archive"), /UNKNOWN_DEBIT/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
