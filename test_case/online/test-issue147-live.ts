// --prepare only uses a local SSE fixture and an owned PostgreSQL cluster.
// --live requires a completed same-source receipt and an explicit run ID.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { withTestDatabase } from "../offline/helpers/postgres.ts";
import {
  assertPreparedReceipt,
  dumpOwnedDatabase,
  loadProviderKey,
  openLedger,
  privateCampaign,
  withOwnedPostgres,
  writePrivateJSON,
  type Ledger,
} from "./issue147/facility.ts";
import { runScenario } from "./issue147/scenarios.ts";
import {
  acceptedWireModels,
  applyBudget,
  campaignLimit,
  digest,
  model,
  observationMs,
  provider,
  requestedModel,
  scenarioIDs,
  scenarioLimit,
  workloadFacts,
  type ScenarioID,
} from "./issue147/workload.ts";

const [mode, run, preparation, liveScenarios] = process.argv.slice(2);
assert(
  ["--describe", "--prepare", "--check-scenario", "--live"].includes(mode),
  "EXPLICIT_MODE_REQUIRED",
);
assert(
  !Object.keys(process.env).some(
    (name) =>
      name.startsWith("SECRETARY_") ||
      name.endsWith("_API_KEY") ||
      name.startsWith("PG"),
  ),
  "AMBIENT_CREDENTIALS_OR_CONFIGURATION_REJECTED",
);
const repo = fs.realpathSync(process.cwd());
const git = (args: string[]) =>
  execFileSync("git", args, { cwd: repo, maxBuffer: 30 * 1024 * 1024 });
assert.equal(git(["rev-parse", "--show-toplevel"]).toString().trim(), repo);
assert(
  !git(["branch", "--show-current"]).toString().trim().includes("agile"),
  "DEPLOYMENT_CHECKOUT_REJECTED",
);
const head = git(["rev-parse", "HEAD"]).toString().trim();
const changed = git([
  "diff",
  "--no-ext-diff",
  "--binary",
  "HEAD",
  "--",
  "src",
  "test_case",
  "package.json",
  "package-lock.json",
]);
const untracked = git([
  "ls-files",
  "-z",
  "--others",
  "--exclude-standard",
  "--",
  "src",
  "test_case",
])
  .toString()
  .split("\0")
  .filter(Boolean)
  .sort()
  .map((file) => [file, digest(fs.readFileSync(path.join(repo, file)))]);
const sourceHash = digest(
  JSON.stringify({ head, changed: digest(changed), untracked }),
);
const budgets = applyBudget();
const description = {
  head,
  sourceHash,
  harness: "issue147-v1",
  requestedModel,
  provider,
  acceptedWireModels,
  catalog: { contextWindow: model.contextWindow, maxOutput: model.maxTokens },
  budgets,
  observationMs,
  scenarioLimit,
  campaignLimit,
  corpus: workloadFacts(),
};
if (mode === "--describe") {
  console.log(JSON.stringify(description, null, 2));
} else {
  assert(
    typeof run === "string" && /^r[a-z0-9-]{1,40}$/.test(run),
    "EXPLICIT_RUN_ID_REQUIRED",
  );
  const campaign = privateCampaign(repo);
  const dir = path.join(campaign, `${mode.slice(2)}-${run}`);
  fs.mkdirSync(dir, { mode: 0o700 });
  const selected =
    mode === "--check-scenario"
      ? [preparation as ScenarioID]
      : mode === "--live" && liveScenarios
        ? (liveScenarios.split(",") as ScenarioID[])
        : [...scenarioIDs];
  assert(
    selected.length &&
      new Set(selected).size === selected.length &&
      selected.every((id) => scenarioIDs.includes(id)),
  );
  writePrivateJSON(path.join(dir, "description.json"), description);
  let ledger: Ledger | undefined;
  try {
    let key = "issue147-offline-fixture";
    if (mode === "--live") {
      assert(
        /^r[a-z0-9-]{1,40}$/.test(preparation ?? ""),
        "EXACT_OFFLINE_PREFLIGHT_REQUIRED",
      );
      const preflightPath = path.join(
        campaign,
        `prepare-${preparation}`,
        "receipt.json",
      );
      const receipt = JSON.parse(fs.readFileSync(preflightPath, "utf8"));
      assertPreparedReceipt(receipt, description);
      ledger = openLedger(path.join(campaign, "ledger.jsonl"));
      assert(
        receipt.results
          .filter((value: { scenario: ScenarioID }) =>
            selected.includes(value.scenario),
          )
          .every(
            (value: { scenario: ScenarioID; total: number }) =>
              value.total <= scenarioLimit - ledger!.count(value.scenario),
          ),
        "FROZEN_WORKLOAD_EXCEEDS_REMAINING_SCENARIO_BUDGET",
      );
      key = loadProviderKey(repo);
      ledger.begin(run, sourceHash, selected);
    }
    const results = await withOwnedPostgres(dir, async (dsn) => {
      const results: Awaited<ReturnType<typeof runScenario>>[] = [];
      for (const scenario of selected) {
        const directory = path.join(dir, scenario);
        fs.mkdirSync(directory, { mode: 0o700 });
        const result = await withTestDatabase(dsn, async (database) => {
          let firstError: unknown;
          try {
            return await runScenario({
              scenario,
              run,
              directory,
              database,
              key,
              ledger,
            });
          } catch (error) {
            firstError = error;
            throw error;
          } finally {
            try {
              dumpOwnedDatabase(database, directory);
            } catch (error) {
              if (firstError === undefined) throw error;
            }
          }
        });
        results.push(result);
        console.log(
          JSON.stringify({ ...result, pressure: result.pressure.length }),
        );
      }
      return results;
    });
    writePrivateJSON(path.join(dir, "receipt.json"), {
      description,
      results,
      status: mode === "--live" ? "LIVE_PASS" : "PREPARED_ONLY",
      providerReservations: ledger?.total() ?? 0,
    });
  } finally {
    ledger?.close();
  }
}
