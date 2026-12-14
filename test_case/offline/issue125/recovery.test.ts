import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { hash } from "../../../src/pi_secretary/src/store.ts";
import { testPostgres } from "../helpers/postgres.ts";
import type { StreamFn } from "../../../src/pi_secretary/src/model.ts";
import { open, quiesceIndex, type Fixture } from "./fixture.ts";
import { afterModes, writeStream } from "./modes.ts";
import { afterStages, stagedStream } from "./stages.ts";
import { afterTime } from "./time.ts";

function restart<T>(
  scenario: string,
  name: string,
  verify: (f: Fixture, prior: T) => Promise<void>,
  stream?: StreamFn,
) {
  testPostgres(name, async (dsn, t) => {
    const root = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "issue125-")),
    );
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const child = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        fileURLToPath(new URL("worker.ts", import.meta.url)),
        root,
        scenario,
      ],
      {
        env: { ...process.env, ISSUE125_DATABASE: dsn },
        encoding: "utf8",
        timeout: 90_000,
      },
    );
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr);
    const { data, identity, checkpoint, resets } = JSON.parse(
      fs.readFileSync(path.join(root, "witness.json"), "utf8"),
    );
    assert.equal(identity.pid, child.pid);
    // Read SQL while no Core exists. Startup must not be able to repair a missing witness.
    const db = new Client({ connectionString: dsn });
    await db.connect();
    try {
      const state = await db.query(
        "SELECT source_id,journal_sequence::text,journal_digest FROM mem.checkpoint",
      );
      assert.deepEqual(state.rows, [checkpoint]);
      const docs = await db.query(
        "SELECT event_id,body,body_hash FROM mem.document WHERE source_id=$1",
        [checkpoint.source_id],
      );
      assert(docs.rows.length > 0);
      assert.equal(
        new Set(docs.rows.map((r) => r.event_id)).size,
        docs.rows.length,
      );
      for (const row of docs.rows) assert.equal(hash(row.body), row.body_hash);
    } finally {
      await db.end();
    }
    const f = await open(root, dsn, stream);
    try {
      assert.equal(
        f.store.journalDigestAt(Number(checkpoint.journal_sequence)),
        checkpoint.journal_digest,
      );
      assert.notEqual(f.identity.pid, identity.pid);
      assert.notEqual(f.identity.instance, identity.instance);
      assert.equal(f.identity.domain, identity.domain);
      assert.equal(f.identity.session, identity.session);
      assert(f.identity.epoch > identity.epoch);
      await verify(f, data);
      const index = await quiesceIndex(f.app);
      t.diagnostic(
        JSON.stringify({
          scenario,
          resets: [...resets, ...f.resets],
          epochs: [identity.epoch, f.identity.epoch],
          indexed: index.indexedSequence,
          events: f.store.eventSequence,
          calls: f.store.all("ModelCall").length,
        }),
      );
    } finally {
      await f.server.close();
    }
  });
}
restart(
  "time",
  "API schedules, missed periods, deadlines, timer boundaries and resource repair survive a process change",
  afterTime,
);
restart(
  "modes",
  "strict pending writes survive exit while default completes, approved and denied HTTP timeouts reconcile",
  afterModes,
  writeStream,
);
restart(
  "stages",
  "failed extraction resumes at retry boundary without replaying summary or losing World, Settings or later events",
  afterStages,
  stagedStream(false),
);
