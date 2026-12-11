// The parent supplies only an owned private config path, never credentials.
import fs from "node:fs";
import path from "node:path";
import { loadProviderKey, openLedger, writePrivateJSON } from "./facility.ts";
import { applyBudget } from "./workload.ts";
import { runScenario } from "./scenarios.ts";
const [file, phase = "initial"] = process.argv.slice(2);
const config = JSON.parse(fs.readFileSync(file, "utf8"));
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
