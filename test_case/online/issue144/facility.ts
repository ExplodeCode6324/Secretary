import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { Client } from "pg";
import { digest, scenarioIDs, type ScenarioID } from "./workload.ts";

export type Reservation = {
  id: number;
  run: string;
  scenario: ScenarioID;
  step: string;
  role: string;
  bodyHash: string;
  provider: string;
  requestedModel: string;
  at: string;
};
export type Outcome = {
  id: number;
  state: "RESPONSE_COMPLETE" | "RESPONSE_FAILED";
  http: number;
  returnedModels: string[];
  returnedProvider: string;
  adapterModel: string;
  stopReason: string;
};
export type ContinuationLineage = {
  originRun: string;
  savedReservation: number;
  prefixHash: string;
  receiptHash: string;
};
type LedgerEvent =
  | { type: "CAMPAIGN"; version: 1 }
  | {
      type: "RUN";
      run: string;
      sourceHash: string;
      scenarios: ScenarioID[];
      continuation?: ContinuationLineage;
    }
  | { type: "RESERVE"; call: Reservation }
  | { type: "RESULT"; outcome: Outcome };

function syncDirectory(dir: string) {
  const directory = fs.openSync(dir, "r");
  try {
    fs.fsyncSync(directory);
  } finally {
    fs.closeSync(directory);
  }
}

export function writePrivateJSON(file: string, input: unknown) {
  const temp = `${file}.${process.pid}.tmp`;
  const fd = fs.openSync(temp, "wx", 0o600);
  try {
    fs.writeFileSync(fd, JSON.stringify(input, null, 2) + "\n");
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temp, file);
  syncDirectory(path.dirname(file));
}

function privateFile(p: string, directory: boolean) {
  const stat = fs.lstatSync(p);
  assert.equal(stat.uid, process.getuid?.(), "PRIVATE_WRONG_OWNER");
  assert.equal(stat.mode & 0o777, directory ? 0o700 : 0o600, "PRIVATE_MODE");
  assert(directory ? stat.isDirectory() : stat.isFile(), "PRIVATE_FILE_TYPE");
  assert.equal(fs.realpathSync(p), p, "PRIVATE_PATH_MUST_BE_PHYSICAL");
}

export function openLedger(ledger: string) {
  const parent = path.dirname(ledger);
  privateFile(parent, true);
  const lock = ledger + ".lock";
  const lockFD = fs.openSync(lock, "wx", 0o600);
  fs.writeFileSync(lockFD, `${process.pid}\n`);
  fs.fsyncSync(lockFD);
  const close = () => {
    fs.closeSync(lockFD);
    fs.unlinkSync(lock);
  };
  const append = (event: LedgerEvent) => {
    const fd = fs.openSync(ledger, "a", 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify(event) + "\n");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  };
  try {
    if (!fs.existsSync(ledger)) {
      fs.closeSync(fs.openSync(ledger, "wx", 0o600));
      append({
        type: "CAMPAIGN",
        version: 1,
      });
      syncDirectory(parent);
    }
    privateFile(ledger, false);
    const raw = fs.readFileSync(ledger, "utf8");
    assert(raw.endsWith("\n"), "INCOMPLETE_LEDGER_APPEND_REQUIRES_REVIEW");
    const [header, ...events] = raw
      .trimEnd()
      .split("\n")
      .map((line) => JSON.parse(line) as LedgerEvent);
    assert.deepEqual(header, {
      type: "CAMPAIGN",
      version: 1,
    });
    const reservations: Reservation[] = [];
    const results = new Set<number>();
    const runs = new Map<string, ScenarioID[]>();
    const continuations = new Set<string>();
    const bindContinuation = (value?: ContinuationLineage) => {
      if (!value) return;
      assert(runs.has(value.originRun), "CONTINUATION_ORIGIN_RUN_MISSING");
      assert.equal(
        reservations.length,
        value.savedReservation,
        "CONTINUATION_LATER_DISPATCH_EXISTS",
      );
      assert.equal(
        reservations[value.savedReservation - 1]?.run,
        value.originRun,
        "CONTINUATION_RESERVATION_ORIGIN_MISMATCH",
      );
      assert(
        results.has(value.savedReservation),
        "CONTINUATION_SAVED_RESULT_MISSING",
      );
      const key = `${value.originRun}:${value.savedReservation}`;
      assert(!continuations.has(key), "CONTINUATION_ALREADY_STARTED");
      continuations.add(key);
    };
    for (const event of events) {
      switch (event.type) {
        case "RUN":
          assert(!runs.has(event.run));
          assert(
            event.scenarios.length &&
              event.scenarios.every((id) => scenarioIDs.includes(id)),
          );
          bindContinuation(event.continuation);
          runs.set(event.run, event.scenarios);
          break;
        case "RESERVE":
          assert.equal(event.call.id, reservations.length + 1);
          assert(runs.get(event.call.run)?.includes(event.call.scenario));
          reservations.push(event.call);
          break;
        case "RESULT":
          assert(
            reservations[event.outcome.id - 1] &&
              !results.has(event.outcome.id),
          );
          assert(
            ["RESPONSE_COMPLETE", "RESPONSE_FAILED"].includes(
              event.outcome.state,
            ),
          );
          results.add(event.outcome.id);
          break;
        default:
          throw Error("UNKNOWN_LEDGER_EVENT");
      }
    }
    assert.equal(
      reservations.length,
      results.size,
      "UNCERTAIN_RESERVATIONS_CONSUMED_RECONCILE_BEFORE_RESUME",
    );
    const count = (id: ScenarioID) =>
      reservations.filter((r) => r.scenario === id).length;
    return {
      begin(
        run: string,
        sourceHash: string,
        scenarios: ScenarioID[],
        continuation?: ContinuationLineage,
      ) {
        assert(!runs.has(run), "RUN_ALREADY_STARTED");
        assert(
          scenarios.length && new Set(scenarios).size === scenarios.length,
        );
        assert(scenarios.every((id) => scenarioIDs.includes(id)));
        bindContinuation(continuation);
        append({
          type: "RUN",
          run,
          sourceHash,
          scenarios,
          ...(continuation ? { continuation } : {}),
        });
        runs.set(run, scenarios);
      },
      reserve(input: Omit<Reservation, "id" | "at">) {
        assert.equal(
          reservations.length,
          results.size,
          "OUTSTANDING_UNCERTAIN_RESERVATION",
        );
        assert(runs.get(input.run)?.includes(input.scenario));
        const call = {
          id: reservations.length + 1,
          at: new Date().toISOString(),
          ...input,
        };
        append({ type: "RESERVE", call });
        reservations.push(call);
        return call;
      },
      complete(outcome: Outcome) {
        assert(reservations[outcome.id - 1] && !results.has(outcome.id));
        append({ type: "RESULT", outcome });
        results.add(outcome.id);
      },
      count,
      total: () => reservations.length,
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}

export function assertPreparedReceipt(
  receipt: {
    description: unknown;
    status: string;
    results: { scenario: ScenarioID; total: number }[];
  },
  description: unknown,
) {
  assert.deepEqual(
    receipt.description,
    description,
    "CANDIDATE_OR_CORPUS_FREEZE_CHANGED",
  );
  assert.equal(receipt.status, "PREPARED_ONLY");
  assert.deepEqual(
    receipt.results.map((value) => value.scenario),
    scenarioIDs,
  );
  assert(
    receipt.results.every(
      (value) => Number.isSafeInteger(value.total) && value.total > 0,
    ),
    "INVALID_PREFLIGHT_CALL_COUNT",
  );
}

// Event sequence and journal sequence use distinct counters. A maintenance proof
// is positioned in the journal, so compare its boundary to the enclosing frame.
export function frameSequence(
  frames: readonly {
    sequence: number;
    log_records: readonly { event_id: string }[];
  }[],
  eventID: string,
) {
  const frame = frames.find((value) =>
    value.log_records.some((event) => event.event_id === eventID),
  );
  assert(frame, "EVENT_FRAME_MISSING");
  return frame.sequence;
}

export type Ledger = ReturnType<typeof openLedger>;

export function privateCampaign(repo: string) {
  const local = path.join(repo, ".local");
  assert.equal(fs.realpathSync(local), local, "LOCAL_PATH_MUST_BE_PHYSICAL");
  const issue = path.join(local, "issue144");
  if (!fs.existsSync(issue)) fs.mkdirSync(issue, { mode: 0o700 });
  assert.equal(fs.realpathSync(issue), issue, "ISSUE_PATH_MUST_BE_PHYSICAL");
  const dir = path.join(issue, "live-campaign");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { mode: 0o700 });
  privateFile(dir, true);
  return dir;
}

export function loadProviderKey(repo: string) {
  const directory = path.join(repo, ".local", "test-credentials");
  const file = path.join(directory, ".env.Secretary_test_deepseek");
  privateFile(directory, true);
  privateFile(file, false);
  const values = new Map<string, string>();
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match =
      /^(?:export\s+)?(DEEPSEEK_API_KEY|SECRETARY_MAIN_API_KEY)\s*=\s*(.+?)\s*$/.exec(
        line.trim(),
      );
    if (!match) continue;
    assert(!values.has(match[1]), "DUPLICATE_TEST_KEY_ENTRY");
    values.set(match[1], match[2].replace(/^(['"])(.*)\1$/, "$2"));
  }
  const key =
    values.get("DEEPSEEK_API_KEY") ?? values.get("SECRETARY_MAIN_API_KEY");
  assert(key, "TEST_CREDENTIAL_ENTRY_MISSING");
  return key;
}

export async function withOwnedPostgres<T>(
  evidenceDirectory: string,
  run: (database: string) => Promise<T>,
) {
  const dir = fs.mkdtempSync(
    path.join(fs.realpathSync("/tmp"), "issue144-pg-"),
  );
  fs.chmodSync(dir, 0o700);
  const socket = path.join(dir, "s");
  const data = path.join(dir, "db");
  const log = path.join(dir, "postgres.log");
  const port = 55476;
  let started = false;
  fs.mkdirSync(socket, { mode: 0o700 });
  fs.writeFileSync(path.join(dir, "OWNER"), "owner=issue144-live-harness\n", {
    mode: 0o600,
  });
  try {
    const pgEnvironment = {
      ...Object.fromEntries(
        Object.entries(process.env).filter(([name]) => !name.startsWith("PG")),
      ),
      // The recommended clean-environment entry must also start Homebrew PG:
      // absent locale can trigger macOS locale initialization threads at boot.
      LC_ALL: "C",
    };
    const command = (program: string, args: string[]) =>
      execFileSync(program, args, {
        encoding: "utf8",
        env: pgEnvironment,
        timeout: 45_000,
      });
    command("initdb", [
      "-D",
      data,
      "-A",
      "trust",
      "-U",
      "issue144",
      "--no-locale",
      "--encoding=UTF8",
    ]);
    command("pg_ctl", [
      "-D",
      data,
      "-l",
      log,
      "-o",
      `-k ${socket} -h '' -p ${port}`,
      "-w",
      "-t",
      "25",
      "start",
    ]);
    started = true;
    const dsn = new URL("postgresql://issue144@localhost/postgres");
    dsn.searchParams.set("host", socket);
    dsn.searchParams.set("port", String(port));
    return await run(dsn.toString());
  } finally {
    // Preserve the original startup/runtime log before shutting down the owned cluster.
    if (fs.existsSync(log)) {
      const receiptPath = path.join(evidenceDirectory, "postgres.log");
      fs.copyFileSync(log, receiptPath, fs.constants.COPYFILE_EXCL);
      fs.chmodSync(receiptPath, 0o600);
      const bytes = fs.readFileSync(receiptPath);
      writePrivateJSON(
        path.join(evidenceDirectory, "postgres-log-receipt.json"),
        { bytes: bytes.length, sha256: digest(bytes) },
      );
    }
    if (started || fs.existsSync(path.join(data, "postmaster.pid"))) {
      execFileSync(
        "pg_ctl",
        ["-D", data, "-m", "fast", "-w", "-t", "25", "stop"],
        { timeout: 45_000 },
      );
    }
    if (!fs.existsSync(path.join(dir, "PRESERVE")))
      fs.rmSync(dir, { recursive: true, force: true });
  }
}

function ownedDatabaseRoot(database: string) {
  const config = new URL(database);
  const socket = config.searchParams.get("host");
  assert(
    config.protocol === "postgresql:" &&
      config.username === "issue144" &&
      socket &&
      /^\/secretary_test_[0-9a-f]{32}$/.test(config.pathname),
  );
  assert.equal(path.basename(socket), "s");
  const pgRoot = path.dirname(socket);
  assert.equal(
    fs.readFileSync(path.join(pgRoot, "OWNER"), "utf8"),
    "owner=issue144-live-harness\n",
  );
  return pgRoot;
}

// A real PostgreSQL lock failure, not an in-memory status flag or resolver stub.
// The checkpoint gates both retained-index reads and projection publication.
export function indexOutageDatabase(database: string) {
  ownedDatabaseRoot(database);
  const url = new URL(database);
  assert(!url.searchParams.has("options"), "UNEXPECTED_DATABASE_OPTIONS");
  url.searchParams.set("options", "-c lock_timeout=100ms");
  return url.toString();
}

export async function holdOwnedMemoryIndex(database: string) {
  ownedDatabaseRoot(database);
  const client = new Client({ connectionString: database });
  try {
    await client.connect();
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout='5s'");
    await client.query("LOCK TABLE mem.checkpoint IN ACCESS EXCLUSIVE MODE");
    const { rows } = await client.query(
      `SELECT mode, granted FROM pg_locks
       WHERE pid=pg_backend_pid() AND relation='mem.checkpoint'::regclass`,
    );
    assert(rows.some((r) => r.mode === "AccessExclusiveLock" && r.granted));
    let held = true;
    return {
      receipt: {
        relation: "mem.checkpoint",
        lock: rows,
        queryLockTimeoutMs: 100,
      },
      get held() {
        return held;
      },
      async release() {
        if (!held) return;
        held = false;
        try {
          await client.query("ROLLBACK");
        } finally {
          await client.end();
        }
      },
    };
  } catch (error) {
    await client.end();
    throw error;
  }
}

export function dumpOwnedDatabase(database: string, directory: string) {
  const file = path.join(directory, "database.pgcustom");
  const pgRoot = ownedDatabaseRoot(database);
  try {
    execFileSync(
      "pg_dump",
      ["--format=custom", "--file", file, "--dbname", database],
      { timeout: 60_000 },
    );
    fs.chmodSync(file, 0o600);
    const fd = fs.openSync(file, "r");
    try {
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    const listing = execFileSync("pg_restore", ["--list", file], {
      timeout: 30_000,
    });
    assert(listing.length > 0, "POSTGRES_DUMP_UNREADABLE");
    writePrivateJSON(path.join(directory, "database-receipt.json"), {
      file: path.basename(file),
      bytes: fs.statSync(file).size,
      sha256: digest(fs.readFileSync(file)),
      readableListingSha256: digest(listing),
    });
  } catch (error) {
    fs.writeFileSync(
      path.join(pgRoot, "PRESERVE"),
      "database dump failed; retain stopped owned cluster\n",
      { mode: 0o600 },
    );
    writePrivateJSON(path.join(directory, "database-dump-failed.json"), {
      ownedStoppedCluster: pgRoot,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
