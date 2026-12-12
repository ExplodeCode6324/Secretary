import test from "node:test";
import assert from "node:assert/strict";
import { testPostgres } from "../helpers/postgres.ts";
import { scenario } from "../issue21/helpers.ts";
import { base, id } from "../../../src/pi_secretary/src/store.ts";
import type { Input } from "../../../src/pi_secretary/src/contracts.ts";
import { searchQuery } from "../../../src/pi_secretary/src/memory-search.ts";
import {
  indexPublicDocuments,
  publicSearchOptions,
  publicSearchResult,
  publicRead,
  type PublicDocument,
} from "../../online/benchmark/public-reader.ts";

const at = "2026-01-01T00:00:00.000Z";
test("public component routes Log options and explicitly refuses World/cursor capabilities", () => {
  assert.deepEqual(
    publicSearchOptions({ query: "x", source: "log", history: false }, at),
    {
      query: "x",
      to: "2026-01-01T00:00:00.001Z",
    },
  );
  for (const args of [
    { source: "both" },
    { source: "world" },
    { history: true },
    { kinds: ["fact"] },
    { subject: "x" },
    { predicate: "x" },
    { topic: "x" },
    { world_cursor: "x" },
    { log_cursor: "x" },
    { cursor: "x" },
  ])
    assert.throws(
      () => publicSearchOptions({ query: "x", ...args }, at),
      /PUBLIC_(WORLD|CURSOR)_UNSUPPORTED/,
    );
  assert.throws(
    () => publicSearchOptions({ query: "x", to: "2027-01-01T00:00:00Z" }, at),
    /PUBLIC_FUTURE_QUERY/,
  );
  assert.throws(
    () =>
      searchQuery(
        "component",
        publicSearchOptions({ query: "x", unknown: true }, at),
      ),
    /UNSUPPORTED_SEARCH_FILTER/,
  );
});

testPostgres(
  "public policy2 PG: actual component import/search preserves independent documents, Unicode snippets, filters and source isolation",
  (dsn) =>
    scenario(dsn, async (app) => {
      await app.world!.migrate();
      const bodies = [
        "文😀".repeat(1400) + "TaRGeT code_99%\\path" + " tail".repeat(500),
        "文😀".repeat(100) + "ＣＡＦＥ\u0301\t\nＡlpha" + " later".repeat(100),
        "quantum " + "中".repeat(5000) + " compass",
        "independent sharedtoken original",
        "independent sharedtoken original",
      ];
      const originals: string[] = [];
      for (const body of bodies) {
        const input: Input = {
          schema_version: 1,
          record_type: "Input",
          ...base(),
          session_id: app.host.sessionID,
          dedupe_key: id(),
          producer: "MASTER",
          state: "ACCEPTED",
          payload: app.store.put(body, "text/plain"),
          loop_id: null,
          received_at: at,
          feedback_id: null,
        };
        const event = {
          ...app.store.event(
            "input.accepted",
            input,
            {
              session_id: input.session_id,
              task_id: null,
              execution_id: null,
            },
            "MASTER_UI",
          ),
          occurred_at: at,
        };
        app.store.commit([input], [event]);
        originals.push(event.event_id);
      }
      await app.world!.memorySearch.catchUp();
      const cases = [
        { query: "target", index: 0 },
        { query: "code_99%\\path", index: 0 },
        { query: "café alpha", mode: "lexical" as const, index: 1 },
        { query: "quantum compass", mode: "lexical" as const, index: 2 },
      ];
      const product = [];
      for (const c of cases) {
        const result = await app.world!.memorySearch.search({
          query: c.query,
          mode: c.mode,
        });
        assert.equal(result.status, "ready");
        assert.equal(result.hits[0].event_id, originals[c.index]);
        assert.equal(result.indexed_journal_sequence, app.store.sequence);
        product.push(result.hits[0]);
        await app.world!.memorySearch.idle();
      }
      const source = "benchmark-public:" + id(),
        otherSource = "benchmark-public:" + id();
      const session = id();
      const docs = new Map<string, PublicDocument>(
        bodies.map((body) => [id(), { body, at, kind: "input", session }]),
      );
      const publicIDs = [...docs.keys()];
      const sequence = app.store.sequence,
        eventSequence = app.store.eventSequence;
      const checkpoint = (
        await app.world!.pool.query("SELECT * FROM mem.checkpoint")
      ).rows;
      const db = await app.world!.pool.connect();
      try {
        await db.query("BEGIN");
        await indexPublicDocuments(db, source, docs);
        await indexPublicDocuments(
          db,
          otherSource,
          new Map([
            [
              id(),
              {
                body: "private-source-only target",
                at,
                kind: "reply",
                session: id(),
              },
            ],
          ]),
        );
        await db.query("COMMIT");
      } finally {
        db.release();
      }
      const search = async (args: any) => {
        const options = publicSearchOptions({ source: "log", ...args }, at);
        const q = searchQuery(source, options);
        return publicSearchResult(
          (await app.world!.pool.query(q.text, q.values)).rows,
          options,
        );
      };
      for (const [n, c] of cases.entries()) {
        const result = await search({ query: c.query, mode: c.mode });
        assert.equal(result.status, "ready");
        assert.equal(result.hits.length, 1);
        const hit = result.hits[0];
        assert.equal(hit.event_id, publicIDs[c.index]);
        assert.deepEqual(
          Object.keys(hit).sort(),
          [
            "event_id",
            "occurred_at",
            "kind",
            "session_id",
            "scope_id",
            "task_id",
            "snippet",
            "offset",
          ].sort(),
        );
        assert.equal(hit.snippet, product[n].snippet);
        assert.equal(hit.offset, product[n].offset);
        assert(Number.isSafeInteger(hit.offset));
        const detail = publicRead(docs, {
          event_id: hit.event_id,
          offset: hit.offset,
          length: 200,
        });
        assert("body" in detail);
        assert.equal(detail.body, hit.snippet);
        assert(!JSON.stringify(result).includes("private-source-only"));
      }
      assert.equal((await search({ query: "sharedtoken" })).hits.length, 2);
      const limited = await search({ query: "sharedtoken", limit: 1 });
      assert.equal(limited.hits.length, 1);
      assert.equal(limited.partial, true);
      assert.equal(limited.status, "partial");
      for (const args of [
        { query: "codeX99xxpath" },
        { query: "café alpha" },
        { query: "private-source-only" },
        { query: "target", session_id: id() },
        { query: "target", kinds: ["reply"] },
        { query: "target", to: at },
      ])
        assert.equal((await search(args)).status, "no_hit");
      assert.equal(app.store.sequence, sequence);
      assert.equal(app.store.eventSequence, eventSequence);
      assert(publicIDs.every((eventID) => !app.store.eventById(eventID)));
      assert.deepEqual(
        (await app.world!.pool.query("SELECT * FROM mem.checkpoint")).rows,
        checkpoint,
      );
    }),
);
