import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  assertPreparedReceipt,
  frameSequence,
  openLedger,
} from "../../online/issue147/facility.ts";
import { scenarioIDs } from "../../online/issue147/workload.ts";

const withLedgerPath = (run: (path: string) => void) => {
  const dir = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "issue147-ledger-test-"),
  );
  try {
    run(path.join(dir, "ledger.jsonl"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};
const reserve = (
  ledger: ReturnType<typeof openLedger>,
  run: string,
  scenario: (typeof scenarioIDs)[number] = "S1",
) =>
  ledger.reserve({
    run,
    scenario,
    step: "probe",
    role: "summary",
    bodyHash: "fixture",
    provider: "deepseek",
    requestedModel: "deepseek-flash",
  });

test("issue147 ledger fsyncs before response and retains the uncertain reservation across reopen", () => {
  withLedgerPath((file) => {
    const ledger = openLedger(file);
    try {
      ledger.begin("ra", "head", ["S1"]);
      const reserved = reserve(ledger, "ra");
      assert.equal(reserved.id, 1);
      assert.match(fs.readFileSync(file, "utf8"), /"type":"RESERVE"/);
      assert.throws(() => openLedger(file), { code: "EEXIST" });
      assert.throws(
        () => reserve(ledger, "ra"),
        /OUTSTANDING_UNCERTAIN_RESERVATION/,
      );
    } finally {
      ledger.close();
    }
    const before = fs.readFileSync(file, "utf8");
    assert.throws(
      () => openLedger(file),
      /UNCERTAIN_RESERVATIONS_CONSUMED_RECONCILE_BEFORE_RESUME/,
    );
    assert.equal(fs.readFileSync(file, "utf8"), before);
  });
});

test("issue147 ledger charges every terminal attempt across distinct runs and enforces the 24 and 96 caps", () => {
  withLedgerPath((file) => {
    const outcome = (ledger: ReturnType<typeof openLedger>, id: number) =>
      ledger.complete({
        id,
        state: "RESPONSE_FAILED",
        http: 400,
        returnedModels: [],
        returnedProvider: "deepseek",
        adapterModel: "deepseek-flash",
        stopReason: "error",
      });
    let ledger = openLedger(file);
    ledger.begin("ra", "head", [...scenarioIDs]);
    for (const scenario of scenarioIDs)
      for (let index = 0; index < 23; index++)
        outcome(ledger, reserve(ledger, "ra", scenario).id);
    ledger.close();
    ledger = openLedger(file);
    try {
      assert.equal(ledger.total(), 92);
      assert.throws(
        () => ledger.begin("ra", "head", ["S1"]),
        /RUN_ALREADY_STARTED/,
      );
      ledger.begin("rb", "head", [...scenarioIDs]);
      for (const scenario of scenarioIDs) {
        outcome(ledger, reserve(ledger, "rb", scenario).id);
        assert.equal(ledger.count(scenario), 24);
        if (scenario !== "S4")
          assert.throws(
            () => reserve(ledger, "rb", scenario),
            /SCENARIO_CALL_LIMIT/,
          );
      }
      assert.equal(ledger.total(), 96);
      assert.throws(() => reserve(ledger, "rb"), /CAMPAIGN_CALL_LIMIT/);
    } finally {
      ledger.close();
    }
  });
});

test("issue147 preflight needs the same source and packed budget under the per-scenario cap", () => {
  const description = { sourceHash: "candidate-a", window: 65_536 };
  const results = scenarioIDs.map((scenario) => ({ scenario, total: 12 }));
  const receipt = { description, results, status: "PREPARED_ONLY" };
  assert.doesNotThrow(() => assertPreparedReceipt(receipt, description));
  assert.throws(
    () => assertPreparedReceipt(receipt, { ...description, sourceHash: "b" }),
    /CANDIDATE_OR_CORPUS_FREEZE_CHANGED/,
  );
  assert.throws(
    () =>
      assertPreparedReceipt(
        {
          ...receipt,
          results: results.map((result) => ({ ...result, total: 25 })),
        },
        description,
      ),
    /PREFLIGHT_EXCEEDS_SCENARIO_BOUND/,
  );
});

test("issue147 uses enclosing journal frame positions instead of event offsets", () => {
  const frames = [
    { sequence: 66, log_records: [{ sequence: 36, event_id: "completion" }] },
    { sequence: 71, log_records: [{ sequence: 38, event_id: "pressure" }] },
    { sequence: 76, log_records: [{ sequence: 41, event_id: "payload" }] },
  ];
  assert.equal(frameSequence(frames, "completion"), 66);
  assert.equal(frameSequence(frames, "pressure"), 71);
  assert.equal(frameSequence(frames, "payload"), 76);
  assert.throws(() => frameSequence(frames, "absent"), /EVENT_FRAME_MISSING/);
});
