// Explicit, isolated, bounded real-model integration. No benchmark/score dependency.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import { getModel } from "@earendil-works/pi-ai/compat";
import { App } from "../../src/pi_secretary/src/app.ts";
import { roleModel, type StreamFn } from "../../src/pi_secretary/src/model.ts";
import {
  createSummaryPlan,
  runSummary,
} from "../../src/pi_secretary/src/summary.ts";
import { id, revise } from "../../src/pi_secretary/src/store.ts";
import {
  memoryItems,
  mergeMemoryCandidate,
} from "../../src/pi_secretary/src/memory-state.ts";
import { migrateCommitments } from "../../src/pi_secretary/src/memory.ts";
import type {
  Consciousness,
  MemoryDeltaReceipt,
  WorkItem,
  MemoryCommitment,
} from "../../src/pi_secretary/src/contracts.ts";
import { scenarios } from "./issue124/scenarios.ts";
import { withTestDatabase } from "../offline/helpers/postgres.ts";
const digest = (x: string | Buffer) =>
  createHash("sha256").update(x).digest("hex");
const code = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const sourceHash = digest(fs.readFileSync(new URL(import.meta.url)));
const scenarioHash = digest(JSON.stringify(scenarios));
if (process.argv.includes("--describe")) {
  console.log(
    JSON.stringify(
      {
        code,
        sourceHash,
        scenarioHash,
        provider: "deepseek",
        model: "deepseek-flash",
        max_per_scenario: 8,
        max_total: 96,
        scenarios,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}
const freezePath = process.env.SECRETARY_ISSUE124_FREEZE;
if (!freezePath) throw Error("EXPLICIT_FREEZE_REQUIRED");
const freeze = JSON.parse(fs.readFileSync(freezePath, "utf8")) as {
  runID: string;
  code: string;
  sourceHash: string;
  scenarioHash: string;
  credentials: string;
  root: string;
  ledger: string;
  database: string;
  scenarioIDs: string[];
  scenarioLimits?: Record<string, number>;
};
assert.equal(freeze.code, code, "CODE_FREEZE_MISMATCH");
assert.equal(freeze.sourceHash, sourceHash, "HARNESS_FREEZE_MISMATCH");
assert.equal(freeze.scenarioHash, scenarioHash, "SCENARIO_FREEZE_MISMATCH");
assert(/^issue124-[a-z0-9-]+$/.test(freeze.runID));
assert.equal(
  execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], {
    encoding: "utf8",
  }).trim(),
  "",
  "DIRTY_SOURCE_REJECTED",
);
assert(
  !execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" })
    .trim()
    .includes("agile"),
);
assert(
  !Object.keys(process.env).some((k) => k.endsWith("_API_KEY")),
  "AMBIENT_KEYS_REJECTED",
);
assert(
  !Object.keys(process.env).some(
    (k) => k.startsWith("SECRETARY_") && k !== "SECRETARY_ISSUE124_FREEZE",
  ),
  "AMBIENT_CONFIG_REJECTED",
);
for (const [p, mode, isDir] of [
  [freeze.credentials, 0o600, false],
  [path.dirname(freeze.credentials), 0o700, true],
] as const) {
  const st = fs.lstatSync(p);
  assert(
    !st.isSymbolicLink() &&
      (st.mode & 0o777) === mode &&
      (isDir ? st.isDirectory() : st.isFile()),
    "CREDENTIAL_PERMISSIONS_INVALID",
  );
}
assert(
  path.basename(path.dirname(freeze.credentials)) === "test-credentials",
  "TEST_CREDENTIALS_REQUIRED",
);
const entries = Object.fromEntries(
  fs
    .readFileSync(freeze.credentials, "utf8")
    .split(/\r?\n/)
    .filter((l) => /^\s*[A-Z_]+\s*=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [
        l.slice(0, i).trim(),
        l
          .slice(i + 1)
          .trim()
          .replace(/^(['"])(.*)\1$/, "$2"),
      ];
    }),
);
const key = entries.DEEPSEEK_API_KEY ?? entries.SECRETARY_MAIN_API_KEY;
assert(key, "CREDENTIAL_ENTRY_MISSING");
const root = fs.realpathSync(freeze.root);
assert(
  root.startsWith(fs.realpathSync(os.tmpdir()) + path.sep) &&
    path.basename(root).startsWith("issue124-") &&
    !fs.lstatSync(freeze.root).isSymbolicLink() &&
    fs.readdirSync(root).length === 0,
  "ISOLATED_EMPTY_ROOT_REQUIRED",
);
const db = new URL(freeze.database);
const socket = db.searchParams.get("host");
assert(
  db.protocol === "postgresql:" &&
    db.hostname === "localhost" &&
    db.username === "issue124" &&
    !db.password &&
    socket &&
    path.basename(socket) === "s" &&
    path.basename(path.dirname(socket)).startsWith("issue124-pg-") &&
    db.searchParams.get("port") === "55471",
  "OWNED_DATABASE_REQUIRED",
);
assert(
  fs
    .readFileSync(path.join(path.dirname(socket), "OWNER"), "utf8")
    .includes("owner=local-hermes-issue124-preparation"),
);
const selected = scenarios.filter((s) => freeze.scenarioIDs.includes(s.id));
assert(
  selected.length === freeze.scenarioIDs.length &&
    new Set(freeze.scenarioIDs).size === selected.length,
);
// Single-writer durable reservations span freezes; consumed/uncertain dispatches never reset.
const lock = freeze.ledger + ".lock";
const lockFD = fs.openSync(lock, "wx", 0o600);
type Reservation = {
  runID: string;
  scenario: string;
  stage: number;
  requestHash: string;
  at: string;
  status: string;
  http?: number;
  wireModels?: string[];
};
const ledger = JSON.parse(fs.readFileSync(freeze.ledger, "utf8")) as {
  limit: number;
  runs: string[];
  reservations: Reservation[];
};
const saveLedger = () => {
  const fd = fs.openSync(freeze.ledger, "w", 0o600);
  try {
    fs.writeFileSync(fd, JSON.stringify(ledger, null, 2));
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
};
assert(
  ledger.limit === 96 &&
    ledger.reservations.length <= 96 &&
    !ledger.runs.includes(freeze.runID),
  "RUN_ALREADY_USED_OR_INVALID_LEDGER",
);
const scenarioLimits = Object.fromEntries(
  selected.map((s) => [s.id, freeze.scenarioLimits?.[s.id] ?? 8]),
);
assert(
  Object.values(scenarioLimits).every(
    (n) => Number.isSafeInteger(n) && n >= 1 && n <= 12,
  ),
  "INVALID_SCENARIO_LIMIT",
);
assert(
  Object.values(scenarioLimits).reduce((a, b) => a + b, 0) <=
    ledger.limit - ledger.reservations.length,
  "FREEZE_EXCEEDS_REMAINING_BUDGET",
);
assert(
  !ledger.reservations.some((r) => r.status === "RESERVED_UNCERTAIN"),
  "UNCERTAIN_RESERVATION_REQUIRES_REVIEW",
);
ledger.runs.push(freeze.runID);
saveLedger();
process.env.SECRETARY_MAIN_REQUEST_OUTPUT_TOKENS = "2048";
process.env.SECRETARY_TASK_REQUEST_OUTPUT_TOKENS = "2048";
const model = getModel("deepseek", "deepseek-flash");
const base = roleModel(model, key);
let transportStopped = false;
let active = "",
  stage = 0;
const observations: unknown[] = [];
const results: unknown[] = [];
const stream: StreamFn = async (m, c, o) => {
  const wire: Promise<void>[] = [];
  let reservation: Reservation | undefined;
  const response = await base.stream(m, c, {
    ...o,
    signal: AbortSignal.any([
      ...(o?.signal ? [o.signal] : []),
      AbortSignal.timeout(90000),
    ]),
    fetch: async (url, init) => {
      assert(!transportStopped, "TRANSPORT_STOPPED_NO_FURTHER_DISPATCH");
      assert(ledger.reservations.length < ledger.limit, "GLOBAL_CALL_LIMIT");
      assert(
        ledger.reservations.filter(
          (r) => r.runID === freeze.runID && r.scenario === active,
        ).length < scenarioLimits[active],
        "SCENARIO_CALL_LIMIT",
      );
      reservation = {
        runID: freeze.runID,
        scenario: active,
        stage,
        requestHash: digest(String(init?.body ?? "")),
        at: new Date().toISOString(),
        status: "RESERVED_UNCERTAIN",
      };
      ledger.reservations.push(reservation);
      saveLedger();
      let result: Response;
      try {
        result = await (o?.fetch ?? globalThis.fetch)(url, init);
      } catch (error) {
        transportStopped = true;
        throw error;
      }
      if (!result.ok) transportStopped = true;
      reservation.http = result.status;
      saveLedger();
      const current = reservation;
      wire.push(
        result
          .clone()
          .text()
          .then((body) => {
            current.wireModels = [
              ...new Set(
                [...body.matchAll(/"model"\s*:\s*"([^"\\]+)"/g)].map(
                  (x) => x[1],
                ),
              ),
            ];
            saveLedger();
          }),
      );
      return result;
    },
  });
  const done = await response.result();
  await Promise.all(wire);
  if (reservation) {
    reservation.status = ["error", "aborted"].includes(done.stopReason)
      ? "RESPONSE_FAILED"
      : "RESPONSE_COMPLETE";
    saveLedger();
  }
  observations.push({
    scenario: active,
    stage,
    provider: done.provider,
    model: done.model,
    stop: done.stopReason,
    usage: done.usage,
  });
  fs.writeFileSync(
    path.join(root, "observations.json"),
    JSON.stringify(observations, null, 2),
    { mode: 0o600 },
  );
  return response;
};
try {
  for (const scenario of selected) {
    active = scenario.id;
    stage = 0;
    let app: App | undefined;
    const checks: unknown[] = [];
    let expectedID: string | undefined;
    try {
      await withTestDatabase(freeze.database, async (database) => {
        const dir = path.join(root, scenario.id);
        const open = () =>
          App.open(
            dir,
            { main: { model, stream }, task: { model, stream } },
            database,
          );
        app = await open();
        await app.world!.migrate();
        try {
          // A narrowly isolated real summary call verifies the post-review correction
          // protocol. This seeded fixture is not evidence of normal Main selection.
          if (scenario.id === "constraint-authority-correction") {
            stage = 1;
            const text =
              "JADE explicit correction: replace budget <= 300 with budget <= 450. Keep no debt unchanged.";
            const ref = app.store.put(text, "text/plain");
            const old: WorkItem = {
              item_id: id(),
              tier: "ACTIVE",
              summary: "JADE budget planning",
              goals: [],
              constraints: ["budget <= 300", "no debt"],
              decisions: [],
              open_questions: [],
              unfulfilled_commitments: [],
              task_refs: [],
              source_refs: [ref],
              last_activity_at: null,
              pending_owner: null,
            };
            let cs = app.store.get<Consciousness>(
              "Consciousness",
              app.host.session.consciousness_id,
            );
            app.store.commit([revise(cs, { items: [old] })]);
            cs = app.store.get<Consciousness>("Consciousness", cs.id);
            const plan = createSummaryPlan({
              model,
              refs: [ref],
              items: [old],
              commitments: [],
              sources: [{ id: "synthetic-correction", text }],
            });
            const candidate = await runSummary({
              store: app.store,
              model,
              stream,
              sessionID: cs.session_id,
              loopID: id(),
              consciousnessRevision: cs.revision,
              refs: [ref],
              plan,
              commitments: [],
              candidate: { items: [old], completed: 0 },
              checkpoint: (c) =>
                fs.writeFileSync(
                  path.join(dir, "summary-candidate.json"),
                  JSON.stringify(c),
                  { mode: 0o600 },
                ),
            });
            const merged = mergeMemoryCandidate(
              app.store,
              cs,
              cs,
              candidate.items,
              [],
              {
                retractions: candidate.constraint_retractions,
                sourceEnd: app.store.eventSequence,
              },
            );
            app.store.commit([...merged.records, revise(cs, merged.patch)]);
            const value = memoryItems(
              app.store,
              app.store.get<Consciousness>("Consciousness", cs.id),
            ).find((i) => i.item_id === old.item_id)!;
            assert(
              !value.constraints.some((c) => c.includes("300")),
              "OLD_CONSTRAINT_MUST_BE_REMOVED_FROM_AUTHORITY",
            );
            assert(
              value.constraints.some((c) => c.includes("450")),
              "CORRECTED_CONSTRAINT_REQUIRED",
            );
            assert(
              value.constraints.some((c) => /no debt/i.test(c)),
              "UNRELATED_CONSTRAINT_MUST_SURVIVE",
            );
            checks.push({
              stage,
              state: value.state,
              targetID: value.item_id,
              constraints: value.constraints,
              retractions: candidate.constraint_retractions?.length ?? 0,
              mode: "SEEDED_REAL_SUMMARY_NOT_MAIN",
            });
          }
          for (const step of scenario.steps) {
            stage++;
            if (step.compact) await app.host.compact();
            if (step.restart) {
              await app.close();
              app = await open();
            }
            const before = app.store.all("CompactionJob").length;
            if (step.input) {
              app.host.accept(step.input);
              await app.host.drain();
            }
            assert.equal(
              app.host.session.state,
              "IDLE",
              app.host.session.recovery_error ?? "HOST_NOT_IDLE",
            );
            const cs = app.store.get<Consciousness>(
              "Consciousness",
              app.host.session.consciousness_id,
            );
            const targets: (WorkItem | MemoryCommitment)[] =
              step.kind === "item"
                ? memoryItems(app.store, cs)
                : migrateCommitments(cs);
            const matching = targets.filter((t) =>
              ("summary" in t ? t.summary : t.text).includes(scenario.marker),
            );
            assert.equal(
              matching.length,
              1,
              "EXACTLY_ONE_SOURCED_TARGET_REQUIRED",
            );
            const target = matching[0];
            const targetID = "item_id" in target ? target.item_id : target.id;
            if (expectedID)
              assert.equal(targetID, expectedID, "STABLE_ID_REQUIRED");
            expectedID = targetID;
            assert.equal(target.state ?? "OPEN", step.state);
            if (step.progress) assert.equal(target.progress, step.progress);
            const reply = app.store
              .events("main.message")
              .map((e) => app!.store.read<any>(e.payload))
              .filter((x) => x.role === "assistant")
              .at(-1);
            const answer = reply ? contentText(reply.content) : "";
            if (step.answer) assert.match(answer, new RegExp(step.answer));
            const receipts = app.store.indexed<MemoryDeltaReceipt>(
              "MemoryDeltaReceipt",
              "target_id",
              [targetID],
            );
            checks.push({
              stage,
              state: target.state,
              progress: target.progress ?? null,
              targetID,
              revision: target.revision,
              receiptActors: receipts.map((r) => r.actor),
              summariesBefore: before,
              summariesAfter: app.store.all("CompactionJob").length,
              answer,
            });
            fs.writeFileSync(
              path.join(root, scenario.id + "-checks.json"),
              JSON.stringify(checks, null, 2),
              { mode: 0o600 },
            );
          }
        } finally {
          await app.close();
          app = undefined;
        }
      });
      results.push({ scenario: scenario.id, status: "PASS", checks });
    } catch (error) {
      results.push({
        scenario: scenario.id,
        status: "FAIL",
        error: String(error),
        checks,
      });
      if (app) {
        await app.close();
        app = undefined;
      }
    }
    fs.writeFileSync(
      path.join(root, "results.json"),
      JSON.stringify(
        { runID: freeze.runID, code, sourceHash, scenarioHash, results },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    if (transportStopped) break;
  }
  console.log(
    JSON.stringify(
      {
        runID: freeze.runID,
        calls: ledger.reservations.filter((r) => r.runID === freeze.runID)
          .length,
        results: results.map((r: any) => ({
          scenario: r.scenario,
          status: r.status,
          error: r.error,
        })),
      },
      null,
      2,
    ),
  );
  if (results.some((r: any) => r.status !== "PASS")) process.exitCode = 1;
} finally {
  fs.closeSync(lockFD);
  fs.unlinkSync(lock);
}
