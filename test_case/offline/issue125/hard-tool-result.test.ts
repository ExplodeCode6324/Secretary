import assert from "node:assert/strict";
import test from "node:test";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import { fixtureStream } from "../../../src/pi_secretary/src/model.ts";

import { readFileSync, unlinkSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { base, id, hash, revise } from "../../../src/pi_secretary/src/store.ts";
import type {
  CompactionJob,
  Context,
  WorldAssertion,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { AgentMessage } from "../../../src/pi_secretary/src/model.ts";
import {
  logSourceDocument,
  sourceIdentity,
} from "../../../src/pi_secretary/src/memory-sources.ts";
import {
  SEARCH_POLICY,
  type SearchResult,
} from "../../../src/pi_secretary/src/memory-search.ts";
import {
  originalHardTool,
  readHardTool,
  planHardTool,
  stageHardTools,
  validateHardTools,
  verifyStagedTools,
  type HardToolPlan,
} from "../../../src/pi_secretary/src/hard-tool-result.ts";
import {
  countStream,
  memory,
  withApp,
} from "../issue147/helpers/regression-harness.ts";

import { recoverTools } from "../../../src/pi_secretary/src/main-loop.ts";
import { tools } from "../../../src/pi_secretary/src/main-tools.ts";
import { searchSources } from "../../../src/pi_secretary/src/hard-tool-search.ts";

// Isolate the actual read tool from the pressure scheduler. The publication
// below tests receipt ownership only, not the separate crop policy verifier.
async function read(app: App, event_id: string, offset = 0, length = 2000) {
  const local = Object.assign(Object.create(app.host), { history: () => [] });
  const tool = tools.call(local, id()).find((t) => t.name === "memory_read")!;

  return JSON.parse(
    (
      await tool.execute(id(), {
        source: "tool_result",
        event_id,
        offset,
        length,
      })
    ).content
      .map((p) => (p.type === "text" ? p.text : ""))
      .join(""),
  );
}

test("P13 tool receipt rejects unissued or mixed versions without a legacy fallback", () =>
  withApp("p13-typed-", fixtureStream, async ({ app }) => {
    const { store } = app;
    const scope = {
      session_id: app.host.sessionID,
      task_id: null,
      execution_id: null,
    };
    const legacy = {
      ref: store.put(JSON.stringify({ status: "saved" })),
      sources: [],
    };
    const issue = (value: object) => {
      const event = store.event(
        "main.memory.continuation",
        value,
        scope,
        "MAIN",
      );
      store.commit([], [event]);
      return event.event_id;
    };
    assert.deepEqual(JSON.parse((await read(app, issue(legacy))).body), {
      status: "saved",
    });
    // Examine dispatch only here. Execution/EXTERNAL authorization stays
    // in the existing legacy handler.
    for (const value of [
      { ...legacy, external_event_id: id() },
      { ref: legacy.ref, execution_id: id() },
      { ref: legacy.ref, execution_id: id(), external_event_id: id() },
    ]) {
      const event = store.eventById(issue(value))!;
      assert.equal(readHardTool(store, scope.session_id, event), undefined);
    }
    for (const mixed of [
      { hard_crop_version: 1, kind: "memory_search" },
      { kind: "memory_search" },
      { hard_crop_version: 2 },
      { key: "forged" },
    ]) {
      await assert.rejects(
        read(app, issue({ ...legacy, ...mixed })),
        /MEMORY_CONTINUATION/,
      );
    }
  }));

function scripted() {
  return countStream({
    main: (_call, n) =>
      n % 2
        ? ["empty", "hit"].map((query) => ({
            type: "toolCall" as const,
            id: query,
            name: "memory_search",
            arguments: { query },
          }))
        : [{ type: "text", text: "handled" }],
  }).stream;
}
const inputText = "hit " + "😀".repeat(205);

async function capture(app: App) {
  const { store, host } = app;
  const input = host.accept(inputText);
  const event = store.inputAcceptedEventIDs(input.id)[0];
  app.world!.memorySearch.search = async ({ query }) => {
    const d = logSourceDocument(store, event);
    const seq = store.sequence;
    const lag = query === "empty";
    const page: SearchResult = {
      status: lag ? "index_lag" : "ready",
      mode: "exact",
      policy: SEARCH_POLICY,
      hits: lag
        ? []
        : [
            {
              event_id: event,
              occurred_at: d.occurred_at!,
              kind: "input",
              session_id: host.sessionID,
              scope_id: null,
              task_id: null,
              snippet: Array.from(inputText).slice(0, 200).join(""),
              offset: 0,
              read_offset: 0,
              match_field: "body",
              matches: [{ start: 0, end: 3 }],
              score: 1,
              ref: d.ref!,
              body_hash: d.body_hash!,
              original_event_ids: [event],
              related_event_ids: [],
              provenance: "MASTER",
              derived: false,
              total_length: Array.from(inputText).length,
            },
          ],
      next_cursor: null,
      complete: !lag,
      partial: lag,
      indexed_journal_sequence: seq - Number(lag),
      range: {
        ...sourceIdentity(store),
        filter_digest: hash(
          JSON.stringify([query, "exact", null, null, null, null, null, null]),
        ),
        journal_sequence: seq - Number(lag),
        journal_digest: store.journalDigestAt(seq - Number(lag)),
        upper_event_sequence: store.eventSequence,
        source_upper_journal_sequence: seq,
        current_journal_sequence: seq,
      },
      coverage: {
        scanned: Number(!lag),
        returned: Number(!lag),
        skipped: [],
        unavailable: [],
        index_lag: lag,
        unread: false,
      },
      ambiguities: [],
    };
    return page;
  };
  await host.drain();
  assert.equal(host.session.state, "IDLE", host.session.recovery_error ?? "");
  const c = store.get<Context>("Context", host.session.last_context_id!);
  const before = store.read<AgentMessage[]>(c.raw_context);
  const positions = before
    .flatMap((m, i) =>
      m.role === "toolResult" && m.toolName === "memory_search" ? [i] : [],
    )
    .slice(-2);
  assert.equal(positions.length, 2);
  const plans = positions.flatMap(
    (index) => planHardTool(store, host.sessionID, before, index) ?? [],
  );
  return { input, c, before, positions, plans };
}

function prepare(
  app: App,
  before: AgentMessage[],
  positions: number[],
  plans: HardToolPlan[],
) {
  const {
    store,
    host: { sessionID },
  } = app;
  const after = [...before];
  for (const [i, plan] of plans.entries())
    after[positions[i]] = plan.replacement;
  const ids = plans.map((p) => p.eventID);
  validateHardTools(store, sessionID, before, after, ids, plans);
  const events = stageHardTools(store, sessionID, plans);
  verifyStagedTools(store, sessionID, plans, events);
  const cs = memory(app),
    job: CompactionJob = {
      record_type: "CompactionJob",
      schema_version: 1,
      ...base(),
      session_id: sessionID,
      state: "COMMITTED",
      mode: "CONTEXT_COMPACTION",
      base_revision: cs.revision,
      source_refs: [store.put(before)],
      source_event_ids: [],
      covered_event_ids: [],
      candidate_ref: store.put(after),
      validation_errors: [],
    };
  const next = revise(cs, {
    context_compaction: {
      job_id: job.id,
      source_ref: job.source_refs[0],
      messages_ref: job.candidate_ref!,
      source_end_sequence: 0,
    },
  });
  const audit = store.event(
    "context.hard_limit",
    {
      version: 1,
      mode: "HARD_CAP",
      session_id: sessionID,
      job_id: job.id,
      considered_journal_sequence: store.sequence,
      continuation_event_ids: ids,
    },
    { session_id: sessionID, task_id: null, execution_id: null },
  );
  return { after, ids, events, audit, records: [job, next] };
}

test("P13 tool receipt uses paired original coordinates and exact bytes across restart and append", () =>
  withApp("p13-bind-", scripted(), async (f) => {
    const { app } = f,
      {
        store,
        host: { sessionID },
      } = app;
    const { before, positions, plans } = await capture(app);
    assert.equal(plans.length, 2);
    assert.deepEqual(
      plans.map((p) => p.binding.sources.length),
      [0, 1],
    );
    assert.equal(
      plans[0].binding.assistant_index,
      plans[1].binding.assistant_index,
    );
    assert.equal(store.events("main.memory.continuation").length, 0);
    for (const p of plans)
      assert(!existsSync(join(store.dir, "objects", p.binding.text_sha256)));
    const seq = store.sequence;
    const { after, ids, events, records, audit } = prepare(
      app,
      before,
      positions,
      plans,
    );
    assert.equal(store.sequence, seq);
    assert.throws(() => stageHardTools(store, sessionID, [plans[0], plans[0]]));
    assert.throws(() =>
      verifyStagedTools(store, sessionID, plans, events.slice(1)),
    );
    assert.throws(() =>
      validateHardTools(
        store,
        sessionID,
        before,
        after,
        ids.toReversed(),
        plans,
      ),
    );
    assert.throws(() =>
      validateHardTools(
        store,
        sessionID,
        before,
        [...after].with(positions[0], after[positions[1]]),
        ids,
        plans,
      ),
    );
    assert.throws(() =>
      validateHardTools(store, id(), before, after, ids, plans),
    );
    assert.throws(() => store.commit([...records, records[0]], events));
    assert.equal(store.eventById(ids[0]), undefined);
    store.commit(records, [...events, audit]);
    const frame = store.sequence;
    validateHardTools(store, sessionID, before, after, ids, frame);
    assert.equal(
      planHardTool(store, sessionID, before, positions[0]),
      undefined,
    );
    assert.throws(() => stageHardTools(store, sessionID, plans));
    const reopened = await f.restart();
    const tail: AgentMessage = { role: "user", content: "later", timestamp: 1 };
    validateHardTools(
      reopened.store,
      sessionID,
      [...before, tail],
      [...after, tail],
      ids,
      frame,
    );
    validateHardTools(reopened.store, sessionID, after, after, [], []);
    for (const [i, eventID] of ids.entries()) {
      let body = "",
        offset = 0;
      do {
        const page = await read(reopened, eventID, offset, 710);
        assert.equal(page.event_id, eventID);
        assert.equal(page.current_sources.length, i);
        body += page.body;
        offset = page.next_offset;
      } while (offset !== null);
      assert.equal(hash(body), plans[i].binding.text_sha256);
      assert.equal(JSON.parse(body).logs.status, i ? "ready" : "index_lag");
      assert.equal(
        logSourceDocument(reopened.store, eventID).status,
        "unsupported_source",
      );
    }
    assert.equal(reopened.store.events("main.memory.continuation").length, 2);
  }));

test("P13 tool receipt pins unsupported, unpaired, partial, or ambiguous evidence", () =>
  withApp("p13-negative-", scripted(), async ({ app }) => {
    const {
      store,
      host: { sessionID },
    } = app;
    const {
      before,
      positions: [zero, hit],
      plans,
    } = await capture(app);
    const check = (prefix: AgentMessage[], i = zero) =>
      assert.equal(planHardTool(store, sessionID, prefix, i), undefined);
    check(before.slice(0, hit));
    check(before.concat(before));
    check(before.with(zero, { ...before[zero], timestamp: 0 } as AgentMessage));
    const forged = structuredClone(before);
    const original = forged[hit];
    assert(
      original.role === "toolResult" && original.content[0].type === "text",
    );
    original.content[0].text += " ";
    check(forged, hit);
    const empty = before[zero];
    assert(empty.role === "toolResult" && empty.content[0].type === "text");
    const json = empty.content[0].text;
    const invalid = [
      (v: any) => (v.logs.extra = { body: "not allowed" }),
      (v: any) =>
        (v.facts.range.filters.extra = { ref: plans[1].binding.sources[0] }),
      (v: any) => (v.logs.coverage.returned = 1),
      (v: any) => (v.logs.range.domain = "0".repeat(64)),
      (v: any) => (v.facts.next_cursor = "unread"),
      (v: any) =>
        (v.facts.ambiguities = [{ selector: "private", entity_ids: [] }]),
      (v: any) =>
        (v.logs.coverage.skipped = [{ event_id: id(), status: "retired" }]),
      (v: any) =>
        (v.facts.continuation = { source: "tool_result", event_id: id() }),
    ];
    for (const alter of invalid) {
      const value = JSON.parse(json);
      alter(value);
      assert.throws(() =>
        searchSources(
          store,
          sessionID,
          JSON.stringify(value),
          { query: "empty" },
          store.sequence,
          true,
        ),
      );
    }
    for (const alter of [
      (v: SearchResult) => v.hits[0].ref.revision++,
      (v: SearchResult) => v.hits[0].ref.journal_sequence++,
      (v: SearchResult) => (v.hits[0].body_hash = "0".repeat(64)),
      (v: SearchResult) => (v.hits[0].ref.payload_hash = "0".repeat(64)),
      (v: SearchResult) => (v.hits[0].derived = true),
      (v: SearchResult) => (v.hits[0].snippet += "extra"),
      (v: SearchResult) => (v.hits[0].original_event_ids = []),
    ]) {
      const body = JSON.parse(original.content[0].text);
      alter(body.logs);
      assert.throws(() =>
        searchSources(
          store,
          sessionID,
          JSON.stringify(body),
          { query: "hit" },
          store.sequence,
          true,
        ),
      );
    }
    assert.equal(store.events("main.memory.continuation").length, 0);
  }));

test("P13 tool receipt authenticates each source again after World retraction and on cached pages", () =>
  withApp("p13-revoke-", scripted(), async ({ app, restart }) => {
    const { store, host } = app;
    const scope = {
      session_id: host.sessionID,
      task_id: null,
      execution_id: null,
    };
    const value = "hit-v1";
    const original = host.accept(value);
    const accepted = store.inputAcceptedEventIDs(original.id)[0];
    const world = app.world!;
    assert.equal(
      world.propose(
        {
          version: 1,
          batch_id: id(),
          changes: [
            {
              intent: "ASSERT",
              subject: "role:master",
              predicate: "entity.note",
              value,
              claim_kind: "DIRECT_STATEMENT",
              source_event_ids: [accepted],
            },
          ],
        },
        scope,
      ).status,
      "COMMITTED",
    );
    const fact = store
      .all<WorldAssertion>("WorldAssertion")
      .find((f) => f.value === value)!;
    const { before, positions, plans } = await capture(app);
    assert.equal(plans.length, 2);
    assert.deepEqual(
      plans[1].binding.sources.map((r) => r.source),
      ["world", "log"],
    );
    const { after, ids, events, records, audit } = prepare(
      app,
      before,
      positions,
      plans,
    );
    store.commit(records, [...events, audit]);
    const frame = store.sequence;
    const first = await read(app, ids[1], 0, 120);
    assert.equal(first.next_offset, 120);
    const local = Object.assign(Object.create(host), { history: () => [] });
    const loopID = id();
    const cached = tools
      .call(local, loopID)
      .find((t) => t.name === "memory_read")!;
    const args = {
      source: "tool_result",
      event_id: ids[1],
      offset: 0,
      length: 120,
    };
    const assistant = before[positions[0] - 1];
    assert.equal(assistant.role, "assistant");
    const pending: AgentMessage[] = [
      {
        ...assistant,
        content: [
          {
            type: "toolCall",
            id: "same",
            name: "memory_read",
            arguments: args,
          },
        ],
      },
    ];
    local.agent = { state: { messages: pending, tools: [] } };
    await cached.execute("same", args);
    const count = store.events("main.tool.result").length;
    assert.equal(
      recoverTools.call(local, structuredClone(pending), loopID).length,
      2,
    );
    assert.equal(store.events("main.tool.result").length, count);
    const request = host.accept("Retract hit-v1");
    const evidence = store.inputAcceptedEventIDs(request.id)[0];
    assert.equal(
      world.propose(
        {
          version: 1,
          batch_id: id(),
          changes: [
            {
              intent: "RETRACT",
              subject: "role:master",
              predicate: "entity.note",
              target_fact_id: fact.id,
              expected_target_revision: fact.revision,
              claim_kind: "EXPLICIT_RETRACTION",
              source_event_ids: [evidence],
            },
          ],
        },
        scope,
      ).status,
      "COMMITTED",
    );
    await assert.rejects(
      read(app, ids[1], first.next_offset),
      /MEMORY_CONTINUATION_SOURCE_UNAVAILABLE/,
    );
    await assert.rejects(
      cached.execute("same", args),
      /MEMORY_CONTINUATION_SOURCE_UNAVAILABLE/,
    );
    assert.throws(
      () => recoverTools.call(local, pending, loopID),
      /MEMORY_CONTINUATION_SOURCE_UNAVAILABLE/,
    );
    assert.equal(pending.length, 1);
    assert.equal(store.events("main.tool.result").length, count);
    validateHardTools(store, host.sessionID, before, after, ids, frame);
    assert.deepEqual(
      originalHardTool(store, host.sessionID, after[positions[1]]),
      before[positions[1]],
    );
    assert((await read(app, ids[0])).body);
    const reopened = await restart();
    validateHardTools(
      reopened.store,
      host.sessionID,
      before,
      after,
      ids,
      frame,
    );
    await assert.rejects(
      read(reopened, ids[1], first.next_offset),
      /MEMORY_CONTINUATION_SOURCE_UNAVAILABLE/,
    );
  }));

test("P13 tool receipt refuses missing or corrupt result or Log bytes without resurrecting the result", () =>
  withApp("p13-bytes-", scripted(), async ({ app }) => {
    const {
      store,
      host: { sessionID },
    } = app;
    const { input, before, positions, plans } = await capture(app);
    const { after, ids, events, records, audit } = prepare(
      app,
      before,
      positions,
      plans,
    );
    store.commit(records, [...events, audit]);
    const frame = store.sequence;
    for (const path of [
      join(store.dir, "objects", plans[1].binding.text_sha256),
      join(store.dir, input.payload.path),
    ]) {
      const bytes = readFileSync(path);
      try {
        writeFileSync(path, "changed");
        await assert.rejects(read(app, ids[1], 123), /MEMORY_CONTINUATION/);
        unlinkSync(path);
        validateHardTools(store, sessionID, before, after, ids, frame);
        await assert.rejects(read(app, ids[1], 123), /MEMORY_CONTINUATION/);
      } finally {
        writeFileSync(path, bytes, { mode: 0o600 });
      }
    }
    assert((await read(app, ids[1], 123)).body);
    const prior = process.env.SECRETARY_MAIN_INPUT_TOKENS;
    try {
      process.env.SECRETARY_MAIN_INPUT_TOKENS = "1800";
      const denied = await read(app, ids[1], 120, 4000);
      assert.equal(denied.continuation.event_id, ids[1]);
      assert.equal(denied.status, "tool_result_capacity");
      assert.equal(denied.continuation.offset, 120);
      assert.equal(store.events("main.memory.continuation").length, 2);
    } finally {
      if (prior === undefined) delete process.env.SECRETARY_MAIN_INPUT_TOKENS;
      else process.env.SECRETARY_MAIN_INPUT_TOKENS = prior;
    }
  }));

test("P13 tool receipt rejects forged bindings, stripped versions and conflicting issuance", () =>
  withApp("p13-forge-", scripted(), async ({ app }) => {
    const {
      store,
      host: { sessionID },
    } = app;
    const { before, positions, plans } = await capture(app);
    const { events, records, audit, ids } = prepare(
      app,
      before,
      positions,
      plans,
    );
    const saved = store.read<(typeof plans)[1]["binding"] & { ref: object }>(
      events[1].payload,
    );
    const mixed = [
      { ...saved, sources: [] },
      { ...saved, hard_crop_version: undefined },
      { ...saved, hard_crop_version: 2 },
      { ...saved, kind: "memory_state" },
      { ...saved, session_id: id() },
      { ...saved, execution_id: id() },
      { ...saved, text_sha256: "0".repeat(64) },
      { ...saved, result_index: positions[0] },
      { ...saved, assistant_checkpoint_id: id() },
      { ...saved, tool_event_id: id() },
      { ...saved, key: plans[0].binding.key },
      { ref: saved.ref, sources: [] },
    ];
    for (const value of mixed) {
      const forged = { ...events[1], payload: store.put(value) };
      assert.throws(() =>
        verifyStagedTools(store, sessionID, plans, [events[0], forged]),
      );
    }
    store.commit(records, [...events, audit]);
    const receipt = store.eventById(ids[1])!;
    assert.throws(() => readHardTool(store, id(), receipt));
    assert.throws(() =>
      readHardTool(
        store,
        sessionID,
        store.eventById(plans[1].binding.tool_event_id)!,
      ),
    );
    const stripped = {
      ...events[1],
      event_id: id(),
      payload: store.put({ ref: saved.ref, sources: [] }),
    };
    store.commit([], [stripped]);
    await assert.rejects(read(app, stripped.event_id), /MEMORY_CONTINUATION/);
    const duplicate = { ...events[1], event_id: id() };
    store.commit([], [duplicate]);
    assert.throws(() => readHardTool(store, sessionID, receipt));
    await assert.rejects(read(app, duplicate.event_id), /MEMORY_CONTINUATION/);
  }));

test("P13 tool receipt disambiguates repeated toolCallIds across handled loops", () =>
  withApp("p13-collide-", scripted(), async ({ app }) => {
    const {
      store,
      host: { sessionID },
    } = app;
    const first = await capture(app);
    const second = await capture(app);
    assert.equal(second.plans.length, 2);
    assert.notEqual(first.plans[0].binding.key, second.plans[0].binding.key);
    const at = second.before.findIndex(
      (m) =>
        JSON.stringify(m) === JSON.stringify(first.before[first.positions[0]]),
    );
    assert(at >= 0);
    const firstAgain = planHardTool(store, sessionID, second.before, at)!;
    assert.deepEqual(firstAgain.binding, first.plans[0].binding);
    assert.throws(() =>
      validateHardTools(
        store,
        sessionID,
        second.before,
        second.before.with(at, second.plans[0].replacement),
        [second.plans[0].eventID],
        [second.plans[0]],
      ),
    );
  }));
