import test from "node:test";
import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import { scenario } from "../issue21/helpers.ts";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type { WorldEdit } from "../../../src/pi_secretary/src/world-accept.ts";
import { id, now } from "../../../src/pi_secretary/src/store.ts";
import { fixtureModel } from "../../../src/pi_secretary/src/model.ts";
import { listSources } from "../../../src/pi_secretary/src/memory-sources.ts";
import { readMainRange } from "../../../src/pi_secretary/src/main-memory.ts";
import { memoryToolResult } from "../../../src/pi_secretary/src/main-tools.ts";

const scope = (app: App) => ({
  session_id: app.host.sessionID,
  task_id: null,
  execution_id: null,
});
const note = (value: string): WorldEdit => ({
  intent: "ASSERT",
  subject: "role:master",
  predicate: "entity.note",
  value,
});
const owner = (app: App, ...changes: WorldEdit[]) =>
  app.world!.ownerChange({ version: 1, batch_id: id(), changes }, scope(app));
async function tool(app: App, name: string, args: unknown) {
  const t = (app.host as any)
    .tools(id())
    .find((tool: any) => tool.name === name)!;
  return JSON.parse(contentText((await t.execute(id(), args)).content));
}
const world = { source: "world" as const };
const withoutHint = (value: unknown) =>
  assert.doesNotMatch(JSON.stringify(value), /owner_evidence/);

test("Main World range and single reads identify the same direct edit without exposing the batch, search hints or raw Log evidence", () =>
  scenario(undefined, async (app, reopen) => {
    owner(app, note("maple"), {
      ...note("private sibling"),
      subject: "role:secretary",
      predicate: "entity.guideline",
    });
    const fact = app.world!.assertions().find((f) => f.value === "maple")!;
    const direct = await tool(app, "memory_read", {
      ...world,
      fact_id: fact.id,
    });
    assert.match(direct.owner_evidence, /Committed Master World edit/);
    const range = await tool(app, "memory_read", {
      ...world,
      subject_id: fact.subject_id,
      limit: 1,
    });
    const options = { ...world, predicate: fact.predicate_key, limit: 1 };
    const list = await tool(app, "memory_list", options);
    for (const page of [range, list]) {
      assert.equal(page.rows.length, 1);
      const [row] = page.rows;
      assert.equal(row.owner_evidence, direct.owner_evidence);
      assert.equal(row.fact.value, "maple");
      assert.deepEqual(row.ref, {
        ...direct.ref,
        journal_sequence: page.range.journal_sequence,
      });
      assert.equal(row.current.constraint_authority, true);
      assert.doesNotMatch(JSON.stringify(page), /private sibling/);
    }
    withoutHint(listSources(app.store, options));
    withoutHint(await tool(app, "memory_search", { ...world, query: "maple" }));
    const log = await tool(app, "memory_read", {
      source: "log",
      event_id: fact.evidence_event_ids[0],
    });
    assert.equal(log.status, "unsupported_source");
    withoutHint(log);
    assert.equal(log.body, undefined);
    const replay = await reopen();
    assert.equal(
      (await tool(replay, "memory_list", options)).rows[0].owner_evidence,
      direct.owner_evidence,
    );
  }));

test("Main suppresses stale, historical, contested and later retracted edits even outside filtered or frozen membership", () =>
  scenario(undefined, async (app) => {
    owner(
      app,
      { ...note("old"), fresh_until: "2000-01-01T00:00:00.000Z" },
      { ...note("alpha"), topic: "working_notes" },
      { ...note("beta"), topic: "goals" },
    );
    const stale = app.world!.assertions().find((f) => f.value === "old")!;
    const expired = await tool(app, "memory_list", {
      ...world,
      fact_id: stale.id,
    });
    assert.equal(expired.rows[0].fact.stale, true);
    withoutHint(expired);
    withoutHint(await tool(app, "memory_list", { ...world, as_of: now() }));
    withoutHint(await tool(app, "memory_read", { ...world, history: true }));
    const options = { ...world, limit: 1 };
    const first = await tool(app, "memory_list", options);
    const next = { ...options, cursor: first.next_cursor };
    assert(next.cursor);
    const second = await tool(app, "memory_list", next);
    const active = second.rows[0].fact.stale
      ? { ...options, cursor: second.next_cursor }
      : next;
    const page = await tool(app, "memory_list", active);
    const [row] = page.rows;
    assert(row.owner_evidence);
    const { topic, id: fact_id, revision } = row.fact;
    owner(app, { ...note("competing"), topic });
    const hidden = await tool(app, "memory_list", { ...world, fact_id });
    assert.equal(hidden.conflicts.length, 0);
    assert.equal(hidden.rows[0].current.constraint_authority, true);
    withoutHint(hidden);
    withoutHint(await tool(app, "memory_read", { ...world, fact_id }));
    const resumed = await tool(app, "memory_list", active);
    assert.deepEqual(resumed.rows[0].ref, row.ref);
    assert.equal(resumed.next_cursor, page.next_cursor);
    withoutHint(resumed);
    owner(app, {
      intent: "RETRACT",
      subject: "role:master",
      predicate: "entity.note",
      target_fact_id: fact_id,
      expected_target_revision: revision,
    });
    const retired = await tool(app, "memory_list", active);
    assert.equal(retired.rows[0].current.status, "RETRACTED");
    withoutHint(retired);
    withoutHint(await tool(app, "memory_read", { ...world, ref: row.ref }));
  }));

test("Main does not identify pending, chat or later assertions citing an owner request as direct UI edits", () =>
  scenario(undefined, async (app) => {
    owner(app, note("original"));
    const [original] = app.world!.assertions();
    app.host.accept("from chat");
    const chat = app.store.events("input.accepted").at(-1)!.event_id;
    const propose = (
      value: string,
      event: string,
      claim_kind: "DIRECT_STATEMENT" | "INFERENCE",
    ) =>
      app.world!.propose(
        {
          version: 1,
          batch_id: id(),
          changes: [{ ...note(value), claim_kind, source_event_ids: [event] }],
        },
        scope(app),
      );
    propose("from chat", chat, "DIRECT_STATEMENT");
    propose("derived", original.evidence_event_ids[0], "DIRECT_STATEMENT");
    assert(propose("unapproved", chat, "INFERENCE").authorization_id);
    const pending = await tool(app, "memory_read", { source: "world_pending" });
    assert.match(JSON.stringify(pending), /unapproved/);
    withoutHint(pending);
    const page = await tool(app, "memory_read", world);
    assert.equal(page.rows.length, 3);
    assert.doesNotMatch(JSON.stringify(page), /unapproved/);
    for (const row of page.rows) {
      assert.equal(row.current.constraint_authority, true);
      if (row.fact.id === original.id) assert(row.owner_evidence);
      else {
        withoutHint(row);
        withoutHint(await tool(app, "memory_read", { ...world, ref: row.ref }));
      }
    }
  }));

test("Main capacity continuation preserves all authenticated rows and cursor", () =>
  scenario(undefined, async (app) => {
    owner(
      app,
      ...Array.from({ length: 6 }, (_, i) => note(i + "Ω".repeat(3000))),
    );
    const complete = readMainRange(app.store, { ...world, limit: 5 });
    assert(complete.next_cursor);
    assert(complete.rows.every((row) => "owner_evidence" in row));
    const context = {
      model: { ...fixtureModel, contextWindow: 5000 },
      agent: undefined,
      history: () => [],
      store: app.store,
      sessionID: app.host.sessionID,
    };
    const packed = JSON.parse(
      contentText(memoryToolResult.call(context as any, complete).content),
    );
    assert(packed.truncated && packed.continuation && !packed.complete);
    let joined = "",
      offset = 0;
    do {
      const part = await tool(app, "memory_read", {
        ...packed.continuation,
        offset,
        length: 4000,
      });
      joined += part.body;
      offset = part.next_offset;
    } while (offset !== null);
    assert.deepEqual(JSON.parse(joined), complete);
  }));
