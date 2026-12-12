import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { testPostgres } from "../helpers/postgres.ts";
import { scenario } from "../issue21/helpers.ts";
import {
  base,
  id,
  now,
  revise,
  hash,
} from "../../../src/pi_secretary/src/store.ts";
import {
  MemorySearch,
  SEARCH_POLICY,
  searchQuery,
} from "../../../src/pi_secretary/src/memory-search.ts";
import {
  lexicalPlan,
  normalizedText,
  matchOffsets,
} from "../../../src/pi_secretary/src/memory-lexical.ts";
import { recallFixture } from "../issue112/recall-fixture.ts";
import type {
  Input,
  TaskResult,
  Feedback,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import { inputMessage } from "../../../src/pi_secretary/src/input-projection.ts";
import {
  attachmentMessage,
  attachmentDigest,
} from "../../../src/pi_secretary/src/attachment-form.ts";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import sharp from "sharp";

const ids = (result: Awaited<ReturnType<MemorySearch["search"]>>) =>
  result.hits.map((h) => h.event_id);
function accept(app: App, body: string, at = "2025-01-01T00:00:00.000Z") {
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
  return { input, event };
}
function task(app: App) {
  const scope = {
    session_id: app.host.sessionID,
    task_id: id(),
    execution_id: id(),
  };
  const result: TaskResult = {
    schema_version: 1,
    record_type: "TaskResult",
    ...base(),
    task_id: scope.task_id,
    execution_id: scope.execution_id,
    scope_id: id(),
    outcome: "SUCCEEDED",
    summary: "digest-only zzsummary",
    limitations: [],
    evidence: [app.store.put("evidence")],
    artifacts: [],
    detail_ref: app.store.put(
      "original-only zztail quantum " + "中".repeat(4000) + "compass",
      "text/plain",
    ),
    needs_action: false,
    verified_by: "NOT_VERIFIED",
    observed_at: now(),
  };
  const feedback: Feedback = {
    schema_version: 1,
    record_type: "Feedback",
    ...base(),
    task_id: result.task_id,
    execution_id: result.execution_id,
    scope_id: result.scope_id,
    state: "DELIVERED",
    kind: "RESULT",
    summary: "feedback zzsummary",
    detail_ref: result.detail_ref,
    result_id: result.id,
    decision_request_id: null,
    input_id: null,
    created_at: now(),
  };
  const event = app.store.event("execution.finished", result, scope),
    delivered = app.store.event("feedback.delivered", feedback, scope);
  app.store.commit([result, feedback], [event, delivered]);
  return { result, event, delivered };
}
test("deterministic lexical groups reuse World aliases/bigrams and map NFKC graphemes to original offsets", () => {
  const plan = lexicalPlan("小艾 tea", recallFixture());
  assert(plan.groups.some((g) => g.includes("alice") && g.includes("小艾")));
  assert(lexicalPlan("Researcher tea", recallFixture()).ambiguities.length);
  assert.deepEqual(lexicalPlan("杭州工作").groups, [
    ["杭州"],
    ["州工"],
    ["工作"],
  ]);
  const body = "😀 ＣＡＦＥ\u0301\t\nＡlpha";
  assert.equal(normalizedText(body).value, "😀 café alpha");
  const matches = matchOffsets(body, lexicalPlan("café alpha"));
  assert.equal(
    Array.from(body).slice(matches[0].start, matches[0].end).join(""),
    "ＣＡＦＥ\u0301\t\nＡlpha",
  );
  assert.throws(
    () => searchQuery("source", { query: "x", topic: "ignored" } as never),
    /UNSUPPORTED_SEARCH_FILTER/,
  );
});

testPostgres(
  "WP2 PG: exact escaped identifiers, normalized phrases, distant terms and Chinese aliases rank originals",
  (dsn) =>
    scenario(dsn, async (app) => {
      await app.world!.migrate();
      const search = app.world!.memorySearch;
      const full = accept(
        app,
        "😀 ＱＵＡＮＴＵＭ\t\nＣＯＭＰＡＳＳ",
        "2020-01-01T00:00:00Z",
      );
      const distant = accept(
        app,
        "quantum " + "中".repeat(5000) + " compass",
        "2021-01-01T00:00:00Z",
      );
      const partial = accept(
        app,
        "quantum newest distraction",
        "2026-01-01T00:00:00Z",
      );
      const literal = accept(app, "code_99%\\path and independent evidence");
      const same = accept(app, "code_99%\\path and independent evidence");
      const ev = accept(app, "Alice also called 小艾");
      const proposed = app.world!.propose(
        {
          version: 1,
          batch_id: id(),
          changes: [
            {
              intent: "CREATE_ENTITY",
              local_ref: "$alice",
              entity_kind: "PERSON",
              display_name: "Alice",
              aliases: { add: ["小艾"] },
              source_event_ids: [ev.event.event_id],
            },
          ],
        },
        { session_id: app.host.sessionID, task_id: null, execution_id: null },
      );
      const authorization = app.store.get<
        import("../../../src/pi_secretary/src/contracts.ts").AuthorizationRequest
      >("AuthorizationRequest", proposed.authorization_id!);
      app.authorization.decide({
        schema_version: 1,
        record_type: "ApprovalCommand",
        request_id: id(),
        authorization_id: authorization.id,
        expected_revision: authorization.revision,
        display_hash: authorization.display_hash,
        decision: "APPROVE",
      });
      await app.world!.drain();
      const chinese = accept(app, "Alice 茶饮约定");
      await search.catchUp();
      const ranked = await search.search({
        query: "quantum compass",
        mode: "lexical",
      });
      assert.deepEqual(ids(ranked), [
        full.event.event_id,
        distant.event.event_id,
        partial.event.event_id,
      ]);
      assert.equal(ranked.status, "ready");
      const hit = ranked.hits[0];
      assert.equal(hit.offset, 0);
      assert(
        hit.matches.some((m) =>
          Array.from("😀 ＱＵＡＮＴＵＭ\t\nＣＯＭＰＡＳＳ")
            .slice(m.start, m.end)
            .join("")
            .includes("ＱＵＡＮＴＵＭ"),
        ),
      );
      assert.deepEqual(
        new Set(
          ids(await search.search({ query: "code_99%\\path", mode: "exact" })),
        ),
        new Set([literal.event.event_id, same.event.event_id]),
      );
      assert.equal(
        (await search.search({ query: "codeX99xxpath", mode: "exact" })).status,
        "no_hit",
      );
      assert.equal(
        ids(await search.search({ query: "小艾 茶饮", mode: "lexical" }))[0],
        chinese.event.event_id,
      );
      assert.equal(
        (await search.search({ query: "quantum compass", mode: "exact" })).hits
          .length,
        0,
      );
    }),
);

testPostgres(
  "WP2 PG: full Task detail and summary linkage, duplicate collapse, filters, missing CAS coverage",
  (dsn) =>
    scenario(dsn, async (app) => {
      await app.world!.migrate();
      const search = app.world!.memorySearch,
        t = task(app);
      const original = accept(app, "single original zztail");
      const projected = app.store.event(
        "main.message",
        inputMessage(app.store, original.input),
        { session_id: app.host.sessionID, task_id: null, execution_id: null },
      );
      app.store.commit([], [projected]);
      await search.catchUp();
      const result = await search.search({ query: "zztail" });
      assert.deepEqual(
        new Set(ids(result)),
        new Set([t.event.event_id, original.event.event_id]),
      );
      const detail = await search.search({
        query: "quantum compass",
        mode: "lexical",
        scope_id: t.result.scope_id!,
        task_id: t.result.task_id,
        kinds: ["task"],
      });
      assert.deepEqual(ids(detail), [t.event.event_id]);
      assert.deepEqual(detail.hits[0].related_event_ids, [
        t.delivered.event_id,
      ]);
      assert.equal(detail.hits[0].match_field, "body");
      assert.equal(
        (await search.search({ query: "zzsummary" })).hits[0].match_field,
        "summary",
      );
      assert.equal(
        (await search.search({ query: "zztail", session_id: id() })).status,
        "no_hit",
      );
      assert.equal(
        (await search.search({ query: "zztail", scope_id: id() })).hits.length,
        0,
      );
      fs.rmSync(path.join(app.store.dir, t.result.detail_ref.path));
      const stale = await search.search({ query: "zztail" });
      assert.equal(stale.status, "partial");
      assert.deepEqual(ids(stale), [original.event.event_id]);
      assert(stale.coverage?.skipped.some((x) => x.status === "missing_cas"));
      await search.idle();
      await app.world!.pool.query("UPDATE mem.checkpoint SET policy_version=1");
      search.invalidate();
      await search.catchUp();
      const rebuilt = await search.search({ query: "zztail" });
      assert.equal(rebuilt.status, "partial");
      assert(
        rebuilt.coverage?.unavailable.some((x) => x.status === "missing_cas"),
      );
    }),
);

testPostgres(
  "WP2 PG: cursor freezes range, survives restart, binds filters/policy/alias plan; lag is not no-hit",
  (dsn) =>
    scenario(dsn, async (app, reopen) => {
      await app.world!.migrate();
      let search = app.world!.memorySearch;
      const expected = Array.from(
        { length: 6 },
        (_, i) =>
          accept(app, `cursorword ${i}`, `2025-01-0${i + 1}T00:00:00Z`).event
            .event_id,
      );
      await search.catchUp();
      const first = await search.search({
        query: "cursorword",
        mode: "lexical",
        limit: 2,
      });
      assert(first.next_cursor);
      const watermark = first.indexed_journal_sequence;
      await search.idle();
      const append = accept(app, "cursorword appended", "2024-01-01T00:00:00Z");
      const lag = await search.search({ query: "appended" });
      assert.equal(lag.status, "index_lag");
      assert.equal(lag.indexed_journal_sequence, watermark);
      await search.catchUp();
      await assert.rejects(
        () =>
          search.search({
            query: "other",
            mode: "lexical",
            limit: 2,
            cursor: first.next_cursor,
          }),
        /INVALID_SEARCH_CURSOR/,
      );
      for (const key of [
        "policy",
        "domain",
        "genesis",
        "journal_digest",
        "plan",
      ]) {
        const c = JSON.parse(
          Buffer.from(first.next_cursor, "base64url").toString(),
        );
        c[key] = "tamper";
        await assert.rejects(
          () =>
            search.search({
              query: "cursorword",
              mode: "lexical",
              cursor: Buffer.from(JSON.stringify(c)).toString("base64url"),
            }),
          /INVALID_SEARCH_CURSOR/,
        );
      }
      app = await reopen();
      search = app.world!.memorySearch;
      await search.catchUp();
      const found = ids(first);
      let cursor: string | null = first.next_cursor;
      while (cursor) {
        const page = await search.search({
          query: "cursorword",
          mode: "lexical",
          limit: 1,
          cursor,
        });
        found.push(...ids(page));
        cursor = page.next_cursor;
        assert.equal(page.indexed_journal_sequence, watermark);
      }
      assert.deepEqual(found, expected.reverse());
      assert(!found.includes(append.event.event_id));
      const range = await search.search({
        query: "cursorword",
        from: "2025-01-02T00:00:00Z",
        to: "2025-01-04T00:00:00Z",
        kinds: ["input"],
        session_id: app.host.sessionID,
      });
      assert.equal(range.hits.length, 2);
    }),
);

testPostgres(
  "WP2 PG: withdrawal revalidation prevents stale leak and deletes original plus linked attachment projection",
  (dsn) =>
    scenario(dsn, async (app) => {
      await app.world!.migrate();
      const search = app.world!.memorySearch,
        service = new ApplicationService(app);
      const bytes = await sharp({
        create: { width: 1, height: 1, channels: 3, background: "red" },
      })
        .png()
        .toBuffer();
      const file = path.join(app.store.dir, "binary-only-metadataname.png"),
        request = id();
      fs.writeFileSync(file, bytes);
      service.command(service.principal, "attachments/import", {
        request_id: request,
        source_path: file,
        expected_sha256: hash(bytes),
        expected_bytes: String(bytes.length),
        name: "binary-only-metadataname.png",
      });
      await service.attachmentImports.settle();
      const imported = app.store.get<
        import("../../../src/pi_secretary/src/contracts.ts").AttachmentImport
      >("AttachmentImport", request);
      const a = app.store.get<
        import("../../../src/pi_secretary/src/contracts.ts").Attachment
      >("Attachment", imported.attachment_id);
      const accepted = accept(app, "withdraw-me-original");
      // Use a separate valid attachment-bearing Input (attachment fields are immutable).
      let input: Input = {
        ...accepted.input,
        ...base(),
        dedupe_key: id(),
        attachments: [
          {
            attachment_id: a.id,
            import_request_id: request,
            name: a.name,
            content: a.content,
            width: a.width,
            height: a.height,
          },
        ],
      };
      input = { ...input, content_digest: attachmentDigest(input) };
      const scope = {
        session_id: app.host.sessionID,
        task_id: null,
        execution_id: null,
      };
      const event = app.store.event("input.accepted", input, scope);
      app.store.commit([input], [event]);
      const projection = app.store.event(
        "main.message",
        attachmentMessage(app.store, input),
        scope,
      );
      app.store.commit([], [projection]);
      await search.catchUp();
      assert.equal(
        (await search.search({ query: "metadataname" })).hits.length,
        0,
      );
      assert(
        !(await search.search({ query: "withdraw-me-original" })).hits.some(
          (x) => x.event_id === projection.event_id,
        ),
      );
      await search.idle();
      // Simulate a previously indexed attachment projection; F4 requires deletion,
      // not just suppression while reading. Preserve counts to avoid rebuild masking it.
      await app.world!.pool.query(
        `INSERT INTO mem.document SELECT source_id,$1::uuid,log_sequence,occurred_at,kind,session_id,scope_id,task_id,body_hash,body,summary,normalized_body,normalized_summary,$1::text,original_event_ids,journal_sequence FROM mem.document WHERE event_id=$2`,
        [projection.event_id, event.event_id],
      );
      await app.world!.pool.query(
        "UPDATE mem.checkpoint SET document_count=document_count+1",
      );
      const withdrawn = revise(input, {
        state: "WITHDRAWN" as const,
        withdrawal: {
          request_id: id(),
          at: now(),
          reason: "OWNER_WITHDRAWN" as const,
        },
      });
      app.store.commit(
        [withdrawn],
        [app.store.event("input.withdrawn", withdrawn, scope)],
      );
      const stale = await search.search({ query: "withdraw-me-original" });
      assert.deepEqual(ids(stale), [accepted.event.event_id]);
      assert.equal(stale.status, "partial");
      await search.catchUp();
      assert.equal(
        (
          await app.world!.pool.query(
            "SELECT count(*) FROM mem.document WHERE event_id=ANY($1::uuid[])",
            [[event.event_id, projection.event_id]],
          )
        ).rows[0].count,
        "0",
      );
      assert.deepEqual(
        ids(await search.search({ query: "withdraw-me-original" })),
        [accepted.event.event_id],
      );
    }),
);

testPostgres(
  "WP2 PG: policy-1 index never answers complete; rebuild and SQL snapshot report actual queried checkpoint",
  (dsn) =>
    scenario(dsn, async (app) => {
      await app.world!.migrate();
      const search = app.world!.memorySearch;
      accept(app, "policy-marker");
      await search.catchUp();
      await app.world!.pool.query("UPDATE mem.checkpoint SET policy_version=1");
      search.invalidate();
      assert.equal(
        (await search.search({ query: "policy-marker" })).status,
        "rebuilding",
      );
      await search.catchUp();
      const rebuilt = await search.search({ query: "policy-marker" });
      assert.equal(rebuilt.status, "ready");
      assert.equal(rebuilt.policy, SEARCH_POLICY);
      const disabled = new MemorySearch(app.store, undefined);
      assert.equal(
        (await disabled.search({ query: "x" })).status,
        "not_configured",
      );
    }),
);

testPostgres(
  "WP2 PG: readable notification, unavailable format and verified host projection remain distinct",
  (dsn) =>
    scenario(dsn, async (app) => {
      await app.world!.migrate();
      const search = app.world!.memorySearch;
      const scope = {
        session_id: app.host.sessionID,
        task_id: null,
        execution_id: null,
      };
      const notification = app.store.event(
        "notification.queued",
        { message: app.store.put("notification-public-token", "text/plain") },
        scope,
      );
      const binary = app.store.event(
        "notification.queued",
        {
          message: app.store.put(
            "binary-secret-token",
            "application/octet-stream",
          ),
        },
        scope,
      );
      const { turnContextMessage } =
        await import("../../../src/pi_secretary/src/turn-context.ts");
      const loop = id(),
        message = turnContextMessage(
          scope.session_id,
          loop,
          "carrier-secret-token",
        );
      const snapshot: import("../../../src/pi_secretary/src/contracts.ts").MainPromptSnapshot =
        {
          schema_version: 1,
          record_type: "MainPromptSnapshot",
          ...base(loop),
          session_id: scope.session_id,
          base_prompt_version: "fixture",
          instructions_revision: 1,
          system_prompt_hash: hash("test"),
          system_message: app.store.put({ role: "system", content: "test" }),
          turn_context_message: app.store.put(message),
          turn_context_hash: hash(message.content as string),
        };
      app.store.commit([snapshot]);
      const host = app.store.event("main.message", message, scope);
      app.store.commit([], [notification, binary, host]);
      await search.catchUp();
      const publicResult = await search.search({
        query: "notification-public-token",
      });
      assert.deepEqual(ids(publicResult), [notification.event_id]);
      assert.equal(publicResult.status, "partial");
      assert(
        publicResult.coverage?.unavailable.some(
          (x) => x.status === "unsupported_format",
        ),
      );
      assert.equal(
        (await search.search({ query: "binary-secret-token" })).hits.length,
        0,
      );
      const carrier = await search.search({
        query: "carrier-secret-token",
        kinds: ["input"],
      });
      assert.equal(carrier.status, "no_hit");
      assert.equal(
        (
          await app.world!.pool.query(
            "SELECT count(*) FROM mem.document WHERE event_id=$1",
            [host.event_id],
          )
        ).rows[0].count,
        "0",
      );
    }),
);

function retireTask(app: App, t: ReturnType<typeof task>) {
  const store = app.store;
  const execution: import("../../../src/pi_secretary/src/contracts.ts").Execution =
    {
      schema_version: 1,
      record_type: "Execution",
      ...base(t.result.execution_id),
      task_id: t.result.task_id,
      scope_id: t.result.scope_id,
      state: "SUCCEEDED",
      retention_state: "RETIRED",
      occurrence_key: id(),
      plan_revision: 1,
      attempt_id: null,
      owner_epoch: store.epoch,
      waiting_request_ids: [],
      condition_results: [],
      continuation_of: null,
      pending_followup_ids: [],
      cancel_requested: false,
      started_at: now(),
      ended_at: now(),
      last_activity_at: now(),
      retire_after_seconds: 172800,
      result_id: t.result.id,
      checkpoint_id: null,
      unknown_operation_ids: [],
    };
  const plan: import("../../../src/pi_secretary/src/contracts.ts").TaskPlan = {
    schema_version: 1,
    record_type: "TaskPlan",
    ...base(t.result.task_id),
    state: "CLOSED",
    title: "Retired fixture",
    identity_version: 1,
    execution_round_high_water: 0,
    proposal_request_id: id(),
    proposal_ref: store.put({ fixture: true }),
    workspace: "fixture",
    trigger: {
      kind: "IMMEDIATE",
      at: null,
      interval_seconds: null,
      anchor_at: null,
      timezone: "Etc/UTC",
      event_source: null,
      predicate_id: null,
      missed_policy: "SKIP",
      overlap_policy: "SKIP",
    },
    preconditions: [],
    executor: {
      kind: "AGENT",
      agent_profile: "fixture",
      program_id: null,
      program_revision: null,
      parameters: {},
    },
    feedback_policy: {
      terminal: true,
      on_change: false,
      on_blocker: true,
      on_unknown: true,
      milestones: [],
    },
    next_due_at: null,
    pending_occurrences: [],
    active_execution_ids: [],
    deadline: null,
    safety_rule_id: id(),
    initialization_error: null,
  };
  store.commit([plan]);
  store.commit([
    revise(plan, { execution_round_high_water: 1 }),
    { ...execution, execution_round: 1 },
  ]);
}

testPostgres(
  "WP2 PG: retired Task originals cannot leak from a previously ready index",
  (dsn) =>
    scenario(dsn, async (app) => {
      await app.world!.migrate();
      const search = app.world!.memorySearch,
        t = task(app);
      await search.catchUp();
      assert.deepEqual(ids(await search.search({ query: "zztail" })), [
        t.event.event_id,
      ]);
      await search.idle();
      retireTask(app, t);
      const retired = await search.search({ query: "zztail" });
      assert.equal(retired.hits.length, 0);
      assert.equal(retired.status, "index_lag");
      assert(retired.coverage?.skipped.some((x) => x.status === "retired"));
      await search.idle();
      await app.world!.pool.query("UPDATE mem.checkpoint SET policy_version=1");
      search.invalidate();
      await search.catchUp();
      const rebuilt = await search.search({ query: "zztail" });
      assert.equal(rebuilt.status, "partial");
      assert(rebuilt.coverage?.unavailable.some((x) => x.status === "retired"));
    }),
);

testPostgres(
  "WP2 PG: empty revalidated page retains continuation; watermark remains the queried SQL snapshot during concurrent catch-up",
  (dsn) =>
    scenario(dsn, async (app) => {
      await app.world!.migrate();
      const search = app.world!.memorySearch,
        pool = app.world!.pool;
      const originals = [1, 2, 3].map((n) =>
        accept(app, `snap-token ${n}`, `2025-01-0${n}T00:00:00Z`),
      );
      await search.catchUp();
      const first = await search.search({ query: "snap-token", limit: 1 });
      assert(first.next_cursor);
      await search.idle();
      fs.rmSync(path.join(app.store.dir, originals[1].input.payload.path));
      const empty = await search.search({
        query: "snap-token",
        limit: 1,
        cursor: first.next_cursor,
      });
      assert.equal(empty.hits.length, 0);
      assert(empty.next_cursor);
      assert(empty.coverage?.skipped.some((x) => x.status === "missing_cas"));
      const last = await search.search({
        query: "snap-token",
        limit: 1,
        cursor: empty.next_cursor,
      });
      assert.deepEqual(ids(last), [originals[0].event.event_id]);
      await search.catchUp();
      const frozen = search.indexedSequence;
      // Instrument the boundary after a real checkpoint query; both subsequent
      // SQL reads and projection commits still execute against this owned PG.
      const connect = pool.connect.bind(pool);
      const client = await connect();
      const query = client.query.bind(client);
      let intercepted = false;
      (client as any).query = async (...args: any[]) => {
        const result = await (query as any)(...args);
        if (args[0] === "SELECT * FROM mem.checkpoint WHERE source_id=$1") {
          intercepted = true;
          accept(app, "snap-token concurrent");
          await search.catchUp();
        }
        return result;
      };
      (pool as any).connect = async () => {
        (pool as any).connect = connect;
        return client;
      };
      try {
        const result = await search.search({ query: "snap-token" });
        assert(intercepted);
        assert.equal(result.indexed_journal_sequence, frozen);
        assert.equal(result.hits.length, 2);
        assert.equal(result.status, "partial");
        assert(result.coverage?.index_lag);
        assert(search.indexedSequence > frozen);
      } finally {
        (client as any).query = query;
        (pool as any).connect = connect;
      }
    }),
);
