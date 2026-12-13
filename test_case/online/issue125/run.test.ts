import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { digest, hash, seal } from "../issue145/common.ts";
import { parse, audit } from "./wire.ts";
import { model, endpoint, scenarios, plan, oracle, config } from "./plan.ts";
import { consume, freeze } from "./control.ts";

function privateFolder(t: import("node:test").TestContext) {
  const dir = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "i125-fixture-"),
  );
  t.after(() => fs.rmSync(dir, { recursive: true }));
  return dir;
}
function envelope() {
  const frame = (
    id: string,
    delta: object,
    finish_reason: string | null = null,
  ) => ({ id, model: model.id, choices: [{ index: 0, delta, finish_reason }] });
  return [
    frame("outer", { role: "assistant", content: "" }),
    frame(
      "inner",
      { content: "OK", role: null, reasoning_content: null },
      "stop",
    ),
    {
      id: "outer",
      model: model.id,
      choices: [],
      usage: {
        prompt_tokens: 3,
        completion_tokens: 1,
        opencode: { billing_source: "go" },
      },
    },
  ];
}
const wire = (data: any[]) =>
  data.map((f) => "data: " + JSON.stringify(f) + "\n\n").join("") +
  "data: [DONE]\n\n";
test("Go stream identity permits an empty envelope with stable inner id only", () => {
  assert.deepEqual(parse(wire(envelope())).ids, ["outer", "inner"]);
  assert.throws(
    () => parse(wire(envelope()).replace("[DONE]", "")),
    /INCOMPLETE_SSE/,
  );
  assert.throws(
    () => parse(wire(envelope()).replace(model.id, "another")),
    /SERVICE_IDENTITY/,
  );
  assert.throws(
    () => parse(wire(envelope()).replace('"content":""', '"content":"hidden"')),
    /UNSTABLE_RESPONSE/,
  );
  assert.throws(
    () => parse(wire(envelope()).replace('"go"', '"unexpected"')),
    /UNEXPECTED_BILLING_ROUTE/,
  );
});
test("pending reservations stop recovery, duplicates and altered bodies fail closed", (t) => {
  const dir = privateFolder(t),
    token = hash("freeze");
  const body = JSON.stringify({ model: model.id });
  const make = (key: string) => ({
    freeze: token,
    endpoint,
    body,
    bodyHash: hash(body),
    call: { id: randomUUID(), logical_key: key },
  });
  const write = (q: ReturnType<typeof make>) => {
    seal(dir + "/" + q.call.id + ".request", q);
    const raw = wire(envelope());
    return () =>
      seal(dir + "/" + q.call.id + ".result", {
        http: 200,
        requestHash: digest(q),
        wire: raw,
        sha: hash(raw),
        parsed: parse(raw),
      });
  };
  const result = write(make("slot"));
  assert.throws(() => audit(dir, token), /UNKNOWN_DEBIT_NO_RESUME/);
  result();
  assert.equal(audit(dir, token).length, 1);
  assert.throws(() => audit(dir, hash("different")));
  const slot = path.join(
    dir,
    fs.readdirSync(dir).find((f) => f.endsWith(".request"))!,
  );
  const bytes = fs.readFileSync(slot);
  fs.writeFileSync(
    slot,
    JSON.stringify({ ...JSON.parse(bytes.toString()), body: "{}" }),
  );
  assert.throws(() => audit(dir, token));
  fs.writeFileSync(slot, bytes);
  write(make("slot"))();
  assert.throws(() => audit(dir, token), /DUPLICATE_SLOT/);
});
test("all trajectories and independent keys are stable, protected cold details exist only in one source", () => {
  for (const id of scenarios) {
    assert.deepEqual(plan(id), plan(id));
    assert(oracle(id));
  }
  for (const atom of (oracle("cold") as string[]).slice(0, 4)) {
    const occurrences = plan("cold").filter(([, value]) =>
      String(value).includes(atom),
    );
    assert.equal(occurrences.length, 1);
    assert.equal(occurrences[0][0], "inventory");
  }
  assert.equal(config.SECRETARY_ALIGNMENT_PERIOD_SECONDS, "120");
  assert.equal(config.SECRETARY_MEMORY_MIN_INTERVAL_SECONDS, "120");
  for (const [op, value] of plan("T4"))
    if (op === "pressure") assert(Buffer.byteLength(String(value)) > 15000);
});
test("one-shot simulated freeze, unknown token, accelerated or crash live modes rejected", (t) => {
  const dir = privateFolder(t);
  const token = freeze(dir, "cut", false);
  assert.throws(() => consume(dir, hash("other")), /FREEZE_MISMATCH/);
  consume(dir, token);
  assert.throws(() => consume(dir, token), /RUN_ALREADY_RESERVED/);
  assert.throws(() => freeze(dir, "cut", true));
  assert.throws(() => freeze(dir, "cold", true, {}, true));
});
