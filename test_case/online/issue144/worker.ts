// The parent supplies only an owned private config path, never credentials.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { loadProviderKey, openLedger, writePrivateJSON } from "./facility.ts";
import { applyBudget, digest } from "./workload.ts";
import { runScenario } from "./scenarios.ts";
const [file, phase = "initial"] = process.argv.slice(2);
const config = JSON.parse(fs.readFileSync(file, "utf8"));
if (config.continuationHash) {
  const receipt = JSON.parse(
    fs.readFileSync(path.join(config.directory, "continuation.json"), "utf8"),
  );
  assert.equal(
    digest(JSON.stringify(receipt)),
    config.continuationHash,
    "CONTINUATION_RECEIPT_CHANGED",
  );
  assert.equal(receipt.sourceHash, config.sourceHash);
  assert.equal(phase, "resume");
  assert.equal(config.scenario, "E");
  assert.deepEqual(config.forbiddenCallIDs, receipt.forbiddenCallIDs);
  assert.deepEqual(config.forbiddenBodyHashes, receipt.forbiddenBodyHashes);
  assert.equal(
    digest(fs.readFileSync(path.join(config.directory, "core/journal.jsonl"))),
    receipt.prefixHash,
    "CONTINUATION_PREFIX_CHANGED_BEFORE_WORKER",
  );
}
applyBudget();
const ledger = config.live ? openLedger(config.ledger) : undefined;
try {
  const result = await runScenario({
    ...config,
    phase,
    ledger,
    key: config.live
      ? loadProviderKey(config.repo)
      : "issue144-offline-fixture",
  });
  writePrivateJSON(path.join(config.directory, `worker-${phase}.json`), result);
} finally {
  ledger?.close();
}
