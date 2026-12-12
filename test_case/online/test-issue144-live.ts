// New focused synthetic cases. --prepare never dispatches a provider request.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { withTestDatabase } from "../offline/helpers/postgres.ts";
import {
  assertPreparedReceipt,
  dumpOwnedDatabase,
  openLedger,
  privateCampaign,
  withOwnedPostgres,
  writePrivateJSON,
} from "./issue144/facility.ts";
import {
  acceptedWireModels,
  applyBudget,
  digest,
  model,
  provider,
  requestedModel,
  scenarioIDs,
  workloadFacts,
  type ScenarioID,
} from "./issue144/workload.ts";
import { stageEContinuation } from "./issue144/continuation.ts";
const [mode, run, preparation, liveScenarios] = process.argv.slice(2);
assert(
  [
    "--describe",
    "--prepare",
    "--check-scenario",
    "--live",
    "--stage-e",
    "--continue-e",
    "--check-continue-e",
  ].includes(mode),
  "EXPLICIT_MODE_REQUIRED",
);
assert(
  !Object.keys(process.env).some(
    (n) =>
      n.startsWith("SECRETARY_") ||
      n.endsWith("_API_KEY") ||
      n.startsWith("PG"),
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
const description = {
  head,
  sourceHash,
  harness: "issue144-v1",
  requestedModel,
  provider,
  acceptedWireModels,
  catalog: { contextWindow: model.contextWindow, maxOutput: model.maxTokens },
  budgets: applyBudget(),
  corpus: workloadFacts(),
  termination:
    "finite declared cases; per-request timeout and identical-request no-progress protection; no cumulative limits",
};
if (mode === "--describe") console.log(JSON.stringify(description, null, 2));
else {
  assert(
    typeof run === "string" && /^r[a-z0-9-]{1,40}$/.test(run),
    "EXPLICIT_RUN_ID_REQUIRED",
  );
  const campaign = privateCampaign(repo);
  const directory = path.join(campaign, `${mode.slice(2)}-${run}`);
  fs.mkdirSync(directory, { mode: 0o700 });
  const selected = ["--stage-e", "--continue-e", "--check-continue-e"].includes(
    mode,
  )
    ? ["E" as ScenarioID]
    : mode === "--check-scenario"
      ? [preparation as ScenarioID]
      : mode === "--live" && liveScenarios
        ? (liveScenarios.split(",") as ScenarioID[])
        : [...scenarioIDs];
  assert(
    selected.length &&
      new Set(selected).size === selected.length &&
      selected.every((s) => scenarioIDs.includes(s)),
    "INVALID_CASE_SELECTION",
  );
  writePrivateJSON(path.join(directory, "description.json"), description);
  let preparationHash: string | undefined;
  const live = mode === "--live" || mode === "--continue-e";
  let continuation: Awaited<ReturnType<typeof stageEContinuation>> | undefined;
  if (mode === "--stage-e") {
    const dir = path.join(directory, "E");
    fs.mkdirSync(dir, { mode: 0o700 });
    const receipt = await stageEContinuation(
      repo,
      campaign,
      preparation,
      dir,
      description,
    );
    console.log(
      JSON.stringify({
        status: "STAGED_ONLY_NO_DISPATCH",
        boundary: receipt.boundary,
        savedReservation: receipt.savedReservation,
        owner: receipt.ownerBinding.owner,
      }),
    );
    process.exit(0);
  }
  if (mode === "--check-continue-e") {
    const dir = path.join(directory, "E");
    fs.mkdirSync(dir, { mode: 0o700 });
    continuation = await stageEContinuation(
      repo,
      campaign,
      preparation,
      dir,
      description,
    );
  }
  if (live) {
    assert(
      /^r[a-z0-9-]{1,40}$/.test(preparation ?? ""),
      "EXACT_OFFLINE_PREFLIGHT_REQUIRED",
    );
    const bytes = fs.readFileSync(
      path.join(campaign, `prepare-${preparation}`, "receipt.json"),
    );
    const receipt = JSON.parse(bytes.toString());
    assertPreparedReceipt(receipt, description);
    preparationHash = digest(bytes);
    assert.equal(changed.length, 0, "LIVE_REQUIRES_COMMITTED_FROZEN_SOURCE");
    assert.equal(untracked.length, 0, "LIVE_REQUIRES_COMMITTED_FROZEN_SOURCE");
    if (mode === "--continue-e") {
      const dir = path.join(directory, "E");
      fs.mkdirSync(dir, { mode: 0o700 });
      continuation = await stageEContinuation(
        repo,
        campaign,
        liveScenarios,
        dir,
        description,
      );
    }
    const ledger = openLedger(path.join(campaign, "ledger.jsonl"));
    try {
      ledger.begin(
        run,
        sourceHash,
        selected,
        continuation
          ? {
              originRun: continuation.originRun,
              savedReservation: continuation.savedReservation,
              prefixHash: continuation.prefixHash,
              receiptHash: digest(JSON.stringify(continuation)),
            }
          : undefined,
      );
    } finally {
      ledger.close();
    }
  }
  const results = await withOwnedPostgres(directory, async (dsn) => {
    const results = [];
    for (const scenario of selected) {
      const dir = path.join(directory, scenario);
      if (!continuation) fs.mkdirSync(dir, { mode: 0o700 });
      const result = await withTestDatabase(dsn, async (database) => {
        const file = path.join(dir, "worker-config.json");
        writePrivateJSON(file, {
          scenario,
          run,
          directory: dir,
          database,
          repo,
          live,
          forbiddenCallIDs: continuation?.forbiddenCallIDs,
          forbiddenBodyHashes: continuation?.forbiddenBodyHashes,
          continuationHash: continuation
            ? digest(JSON.stringify(continuation))
            : undefined,
          ledger: path.join(campaign, "ledger.jsonl"),
          sourceHash,
          preparationHash,
        });
        const child = async (phase: string) => {
          const out = fs.openSync(
            path.join(dir, `child-${phase}.log`),
            "wx",
            0o600,
          );
          try {
            return await new Promise<number>((resolve, reject) => {
              const proc = spawn(
                process.execPath,
                [
                  "--import",
                  "tsx",
                  "test_case/online/issue144/worker.ts",
                  file,
                  phase,
                ],
                {
                  cwd: repo,
                  env: {
                    PATH: process.env.PATH,
                    HOME: process.env.HOME,
                    LANG: "C",
                    LC_ALL: "C",
                  },
                  stdio: ["ignore", out, out],
                },
              );
              proc.on("error", reject);
              proc.on("exit", (code, signal) =>
                signal
                  ? reject(Error(`CHILD_SIGNAL:${signal}`))
                  : resolve(code ?? -1),
              );
            });
          } finally {
            fs.closeSync(out);
          }
        };
        let firstError: unknown;
        try {
          if (!continuation) {
            const code = await child("initial");
            assert.equal(
              code,
              scenario === "E" ? 44 : 0,
              `${scenario}:CHILD_FAILED; inspect private child-initial.log`,
            );
          }
          if (scenario === "E")
            assert.equal(
              await child("resume"),
              0,
              "E:RECOVERY_CHILD_FAILED; inspect private child-resume.log",
            );
          const value = JSON.parse(
            fs.readFileSync(
              path.join(
                dir,
                `worker-${scenario === "E" ? "resume" : "initial"}.json`,
              ),
              "utf8",
            ),
          );
          if (continuation) {
            value.continuation = {
              originRun: continuation.originRun,
              savedReservation: continuation.savedReservation,
              prefixHash: continuation.prefixHash,
            };
            value.previouslyCompletedCalls = JSON.parse(
              fs.readFileSync(path.join(dir, "result-initial.json"), "utf8"),
            ).calls;
          } else if (scenario === "E")
            value.total += JSON.parse(
              fs.readFileSync(path.join(dir, "result-initial.json"), "utf8"),
            ).calls;
          return value;
        } catch (error) {
          firstError = error;
          throw error;
        } finally {
          try {
            dumpOwnedDatabase(database, dir);
          } catch (error) {
            if (firstError === undefined) throw error;
          }
        }
      });
      results.push(result);
      console.log(JSON.stringify(result));
    }
    return results;
  });
  writePrivateJSON(path.join(directory, "receipt.json"), {
    description,
    preparationHash,
    results,
    status: live ? "MECHANICAL_PASS_SEMANTIC_REVIEW_PENDING" : "PREPARED_ONLY",
  });
}
