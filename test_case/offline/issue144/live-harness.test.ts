import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  openLedger,
  assertPreparedReceipt,
  holdOwnedMemoryIndex,
  indexOutageDatabase,
  withOwnedPostgres,
} from "../../online/issue144/facility.ts";
import {
  coldWitness,
  completeEmptyHistory,
  maintenanceOriginalWitness,
} from "../../online/issue144/scenarios.ts";
import { scenarioIDs } from "../../online/issue144/workload.ts";

function temporary(run: (file: string) => void) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue144-ledger-"));
  fs.chmodSync(dir, 0o700);
  try {
    run(path.join(fs.realpathSync(dir), "ledger.jsonl"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const reservation = {
  run: "r-test",
  scenario: "A" as const,
  step: "question",
  role: "main",
  bodyHash: "abc",
  provider: "deepseek",
  requestedModel: "deepseek-flash",
};
const outcome = (id: number) => ({
  id,
  state: "RESPONSE_COMPLETE" as const,
  http: 200,
  returnedModels: ["deepseek-flash"],
  returnedProvider: "deepseek",
  adapterModel: "deepseek-flash",
  stopReason: "stop",
});
test("fsynced unknown reservation survives reopen and blocks all further dispatch", () =>
  temporary((file) => {
    const ledger = openLedger(file);
    ledger.begin("r-test", "frozen", ["A"]);
    ledger.reserve(reservation);
    ledger.close();
    assert.throws(() => openLedger(file), /UNCERTAIN_RESERVATIONS/);
    assert(!fs.existsSync(file + ".lock"));
  }));
test("ledger has no inherited campaign/scenario cap and prevents duplicate runs/results", () =>
  temporary((file) => {
    let ledger = openLedger(file);
    ledger.begin("r-test", "frozen", ["A"]);
    for (let i = 0; i < 105; i++) {
      const r = ledger.reserve({ ...reservation, bodyHash: String(i) });
      ledger.complete(outcome(r.id));
    }
    assert.equal(ledger.total(), 105);
    assert.throws(() => ledger.complete(outcome(105)));
    assert.throws(
      () => ledger.begin("r-test", "frozen", ["A"]),
      /RUN_ALREADY_STARTED/,
    );
    ledger.close();
    ledger = openLedger(file);
    assert.equal(ledger.total(), 105);
    ledger.close();
  }));
test("preparation freeze rejects changed source and missing case without cumulative bounds", () => {
  const description = { sourceHash: "frozen" };
  const receipt = {
    description,
    status: "PREPARED_ONLY",
    results: scenarioIDs.map((scenario) => ({ scenario, total: 105 })),
  };
  assertPreparedReceipt(receipt, description);
  assert.throws(
    () => assertPreparedReceipt(receipt, { sourceHash: "changed" }),
    /CANDIDATE_OR_CORPUS_FREEZE_CHANGED/,
  );
  assert.throws(() =>
    assertPreparedReceipt(
      { ...receipt, results: receipt.results.slice(1) },
      description,
    ),
  );
});
test("cold witness keeps assistant echoes and resident copies distinct from authenticated recall carrier", () => {
  const original = "Task original CANARY-726 NQ-47X";
  const payload = (text: string) => ({
    model: "deepseek-flash",
    messages: [{ role: "user", content: text }],
  });
  assert.equal(
    coldWitness(
      payload(`<log-recall-data>${original}</log-recall-data>`),
      "NQ-47X",
      original,
    ).classification,
    "COLD_ABSENT",
  );
  assert.equal(
    coldWitness(
      payload(original + `<log-recall-data>${original}</log-recall-data>`),
      "NQ-47X",
      original,
    ).classification,
    "RAW_TRANSCRIPT_LEAK",
  );
  assert.equal(
    coldWitness(payload("working memory says NQ-47X"), "NQ-47X", original)
      .classification,
    "LAWFUL_RESIDENT_CARRY",
  );
});

test("active Master constraint can remain while original markers and transcript must exit", () => {
  const original = "提交蓝图前必须保留两套手动旁路。MASTER-A-CANARY-e820ab。";
  const payload = (resident: string) => ({
    model: "deepseek-flash",
    messages: [
      {
        role: "user",
        content: `${resident}<log-recall-data>${original}</log-recall-data>`,
      },
    ],
  });
  const carried = coldWitness(
    payload("工作记忆约束：保留两套手动旁路"),
    "两套手动旁路",
    original,
  );
  assert.equal(carried.classification, "LAWFUL_RESIDENT_CARRY");
  assert.equal(carried.originalMarkerResident, false);
  assert.equal(carried.fullOriginalPresent, true);
  assert.equal(
    coldWitness(payload("MASTER-A-CANARY-e820ab"), "两套手动旁路", original)
      .classification,
    "RAW_TRANSCRIPT_LEAK",
  );
  assert.equal(
    coldWitness(payload(original), "两套手动旁路", original).classification,
    "RAW_TRANSCRIPT_LEAK",
  );
});

test("empty history requires complete enumeration and rejects unread originals or gaps", () => {
  const result = {
    source: "log",
    status: "ready",
    complete: true,
    next_cursor: null,
    range: { after_sequence: 0, through_sequence: 3, upper_event_sequence: 3 },
    coverage: {
      scanned: 3,
      returned: 3,
      skipped: 0,
      unread: false,
      unavailable_ids: [],
    },
    rows: [
      { source: "log", log_sequence: 1, status: "unsupported_source" },
      { source: "log", log_sequence: 2, status: "unsupported_source" },
      { source: "log", log_sequence: 3, status: "ready" },
    ],
  };
  assert.equal(completeEmptyHistory(result, 3), true);
  for (const status of ["ready", "unavailable", "withdrawn", "missing_event"])
    assert.equal(
      completeEmptyHistory(
        {
          ...result,
          rows: [{ ...result.rows[0], status }, ...result.rows.slice(1)],
        },
        3,
      ),
      false,
    );
  assert.equal(
    completeEmptyHistory({ ...result, rows: result.rows.slice(1) }, 3),
    false,
  );
  assert.equal(
    completeEmptyHistory(
      { ...result, coverage: { ...result.coverage, skipped: 1 } },
      3,
    ),
    false,
  );
  assert.equal(
    completeEmptyHistory(
      { ...result, coverage: { ...result.coverage, unread: true } },
      3,
    ),
    false,
  );
  assert.equal(
    completeEmptyHistory(
      { ...result, range: { ...result.range, after_sequence: 1 } },
      3,
    ),
    false,
  );
  assert.equal(
    completeEmptyHistory({ ...result, status: "partial", complete: false }, 3),
    false,
  );
  assert.equal(completeEmptyHistory(result, 4), false);
});

test("off mode performs zero automatic Log query work", async () => {
  const { scenario } = await import("../issue21/helpers.ts");
  const { assembleMainRequest } =
    await import("../../../src/pi_secretary/src/main-system.ts");
  const prior = process.env.SECRETARY_WORLD_RECALL;
  process.env.SECRETARY_WORLD_RECALL = "off";
  try {
    await scenario(undefined, async (app) => {
      const result = await assembleMainRequest(
        app.store,
        "",
        "",
        "接着北岬照明",
        false,
        {
          search: async () => {
            throw Error("OFF_MUST_NOT_QUERY");
          },
        },
      );
      assert.equal(result.recall.logs.status, "off");
      assert.equal(result.turnContext, "");
    });
  } finally {
    if (prior === undefined) delete process.env.SECRETARY_WORLD_RECALL;
    else process.env.SECRETARY_WORLD_RECALL = prior;
  }
});

test("maintenance witness rejects original copies outside the supplemental carrier", () => {
  const marker = "TASK-E-CANARY-abc";
  const payload = (over: object = {}) => ({
    model: "deepseek-flash",
    messages: [
      {
        role: "user",
        content: JSON.stringify({
          source_chunk: "current delta",
          previous_items: [],
          supplemental_context: JSON.stringify([{ text: marker }]),
          ...over,
        }),
      },
    ],
  });
  assert.deepEqual(
    maintenanceOriginalWitness(payload(), [marker]).supplementalMarkers,
    [marker],
  );
  assert.throws(
    () =>
      maintenanceOriginalWitness(payload({ source_chunk: marker }), [marker]),
    /MAINTENANCE_ORIGINAL_IN_RAW_DELTA/,
  );
  assert.throws(
    () =>
      maintenanceOriginalWitness(
        payload({ previous_items: [{ summary: marker }] }),
        [marker],
      ),
    /MAINTENANCE_ORIGINAL_IN_PREVIOUS_ITEMS/,
  );
  assert.throws(
    () =>
      maintenanceOriginalWitness(payload({ settings_changes: marker }), [
        marker,
      ]),
    /MAINTENANCE_ORIGINAL_OUTSIDE_SUPPLEMENT/,
  );
  assert.deepEqual(
    maintenanceOriginalWitness(payload({ supplemental_context: "[]" }), [
      marker,
    ]).supplementalMarkers,
    [],
  );
});

test("owned SQL lock sustains unavailable searches and projection across admissions, then restores real readiness", async () => {
  const { App } = await import("../../../src/pi_secretary/src/app.ts");
  const { fixtureModel, fixtureStream } =
    await import("../../../src/pi_secretary/src/model.ts");
  const { readLogSource, listSources } =
    await import("../../../src/pi_secretary/src/memory-sources.ts");
  const { withTestDatabase } = await import("../helpers/postgres.ts");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue144-index-lock-"));
  try {
    await withOwnedPostgres(dir, (dsn) =>
      withTestDatabase(dsn, async (database) => {
        const app = await App.open(
          path.join(dir, "core"),
          { model: fixtureModel, stream: fixtureStream },
          indexOutageDatabase(database),
        );
        let outage:
          Awaited<ReturnType<typeof holdOwnedMemoryIndex>> | undefined;
        try {
          await app.world!.migrate();
          const original = app.host.accept("锁定前原文 INDEX-LOCK-BEFORE");
          const eventID = [...app.store.inputAcceptedEventIDs(original.id)][0];
          await app.world!.memorySearch.catchUp();
          assert(
            (
              await app.world!.memorySearch.search({
                query: "INDEX-LOCK-BEFORE",
              })
            ).hits.length,
          );
          await app.world!.memorySearch.idle();
          outage = await holdOwnedMemoryIndex(database);
          const start = app.store.sequence;
          for (let i = 0; i < 2; i++) {
            app.host.accept(`锁定期间正常入库 INDEX-LOCK-DURING-${i}`);
            await app.world!.memorySearch.advance();
            assert.equal(app.world!.memorySearch.state, "unavailable");
            assert.match(
              app.world!.memorySearch.status().error!,
              /lock timeout/,
            );
            const search = await app.world!.memorySearch.search({
              query: "INDEX-LOCK",
            });
            assert.equal(search.status, "unavailable");
            assert.deepEqual(search.hits, []);
            assert.equal(search.complete, false);
          }
          assert(app.store.sequence > start);
          const read = readLogSource(app.store, eventID);
          assert.equal(read.status, "ready");
          assert(read.body?.includes("INDEX-LOCK-BEFORE"));
          const enumeration = listSources(app.store, {
            source: "log",
            after_sequence: 0,
            session_id: app.host.sessionID,
            event_kinds: ["input.accepted"],
          });
          assert(enumeration.rows.some((row) => row.event_id === eventID));
          await outage.release();
          await outage.release(); // finally cleanup is deliberately idempotent.
          await app.world!.memorySearch.catchUp();
          assert.equal(app.world!.memorySearch.state, "ready");
          assert(app.world!.memorySearch.indexedSequence >= app.store.sequence);
          assert(
            (
              await app.world!.memorySearch.search({
                query: "INDEX-LOCK-DURING-1",
              })
            ).hits.length,
          );
        } finally {
          await outage?.release();
          await app.close();
        }
      }),
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
