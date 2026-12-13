import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  Store,
  base,
  hash,
  id,
  now,
  revise,
} from "../../../src/pi_secretary/src/store.ts";
import {
  readLogSource,
  readWorldSource,
  readSource,
  listSources,
  sourceIdentity,
} from "../../../src/pi_secretary/src/memory-sources.ts";
import { readLog } from "../../../src/pi_secretary/src/memory-search.ts";
import sharp from "sharp";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
} from "../../../src/pi_secretary/src/model.ts";
import { stableID } from "../../../src/pi_secretary/src/execution-utils.ts";
import {
  attachmentDigest,
  attachmentMessage,
} from "../../../src/pi_secretary/src/attachment-form.ts";
import { inputMessage } from "../../../src/pi_secretary/src/input-projection.ts";
import { turnContextMessage } from "../../../src/pi_secretary/src/turn-context.ts";
import type {
  Input,
  TaskResult,
  Feedback,
  Execution,
  WorldAssertion,
  MainPromptSnapshot,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { WorldEdit } from "../../../src/pi_secretary/src/world-accept.ts";
const scope = { session_id: id(), execution_id: null, task_id: null };
async function fixture(run: (store: Store, dir: string) => Promise<void>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue144-sources-"));
  const store = await Store.open(dir);
  store.commit([
    {
      schema_version: 1,
      record_type: "Session",
      ...base(scope.session_id),
      state: "IDLE",
      owner_epoch: store.epoch,
      active_loop_id: null,
      claimed_input_ids: [],
      last_context_id: null,
      consciousness_id: id(),
      last_journal_seq: 0,
      recovery_error: null,
    },
  ]);
  try {
    await run(store, dir);
  } finally {
    await store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
function accept(
  store: Store,
  body: string,
  at = now(),
  attachments?: Input["attachments"],
) {
  let input: Input = {
    schema_version: 1,
    record_type: "Input",
    ...base(),
    session_id: scope.session_id,
    dedupe_key: id(),
    producer: "MASTER",
    state: "ACCEPTED",
    payload: store.put(body, "text/plain"),
    loop_id: null,
    received_at: at,
    feedback_id: null,
    ...(attachments ? { attachments } : {}),
  };
  if (attachments)
    input = { ...input, content_digest: attachmentDigest(input) };
  const event = {
    ...store.event("input.accepted", input, scope, "MASTER_UI"),
    occurred_at: at,
  };
  store.commit([input], [event]);
  return { input, event };
}
function task(store: Store, body = '{"detail":"detail-only 密码😀"}') {
  const result: TaskResult = {
    schema_version: 1,
    record_type: "TaskResult",
    ...base(),
    task_id: id(),
    execution_id: id(),
    scope_id: id(),
    outcome: "SUCCEEDED",
    summary: "short summary",
    limitations: [],
    evidence: [store.put("evidence")],
    artifacts: [],
    detail_ref: store.put(body, "application/json"),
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
    summary: "feedback summary",
    detail_ref: result.detail_ref,
    result_id: result.id,
    decision_request_id: null,
    input_id: null,
    created_at: now(),
  };
  const s = {
    ...scope,
    task_id: result.task_id,
    execution_id: result.execution_id,
  };
  const event = store.event("execution.finished", result, s);
  store.commit([result], [event]);
  const delivered = store.event("feedback.delivered", feedback, s);
  store.commit([feedback], [delivered]);
  return { result, feedback, event, delivered, body };
}

test("Task exact typed originals, summary linkage, Unicode continuation, missing/corrupt/retired distinctions", () =>
  fixture(async (store, dir) => {
    const t = task(store);
    const compat = readLog(store, t.event.event_id);
    assert("body" in compat);
    assert.equal(compat.body, t.body);
    const read = readLogSource(store, t.delivered.event_id);
    assert.equal(read.body, t.body);
    assert.equal(read.summary, "feedback summary");
    assert.equal(read.provenance, "TASK_REPORT");
    assert.deepEqual(read.related_event_ids, [t.event.event_id]);
    assert.equal(read.scope_id, t.result.scope_id);
    const parts: string[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      const page = readSource(store, read.ref!, offset, 3);
      parts.push(page.body!);
      offset = page.next_offset!;
    }
    assert.equal(parts.join(""), t.body);
    assert.equal(read.body_hash, hash(t.body));
    // A later mutable result revision cannot replace the original detail.
    assert.throws(
      () =>
        store.commit([
          revise(t.result, {
            detail_ref: store.put("replacement", "text/plain"),
          }),
        ]),
      /IMMUTABLE_RECORD/,
    );
    store.commit([
      revise(t.feedback, {
        detail_ref: store.put("replacement", "text/plain"),
      }),
    ]);
    assert.equal(readSource(store, read.ref!).body, t.body);
    fs.writeFileSync(path.join(dir, t.result.detail_ref.path), "corruption");
    assert.equal(readLogSource(store, t.event.event_id).status, "corrupt_cas");
    fs.rmSync(path.join(dir, t.result.detail_ref.path));
    assert.equal(readLogSource(store, t.event.event_id).status, "missing_cas");
    const execution: Execution = {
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
    store.commit([
      {
        schema_version: 1,
        record_type: "TaskPlan",
        ...base(t.result.task_id),
        state: "CLOSED",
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
      },
      execution,
    ]);
    assert.equal(readLogSource(store, t.event.event_id).status, "retired");
    assert.equal(readLogSource(store, id()).status, "missing_event");
  }));

test("withdrawal suppresses accepted and attachment/plain projections; no raw fallback or hidden thinking", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue144-attachment-"));
  const app = await App.open(dir, {
    model: fixtureModel,
    stream: fixtureStream,
  });
  const service = new ApplicationService(app),
    store = app.store;
  scope.session_id = app.host.sessionID;
  try {
    const bytes = await sharp({
      create: { width: 1, height: 1, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();
    const file = path.join(dir, "private.png"),
      request = id();
    fs.writeFileSync(file, bytes);
    service.command(service.principal, "attachments/import", {
      request_id: request,
      source_path: file,
      expected_sha256: hash(bytes),
      expected_bytes: String(bytes.length),
      name: "private.png",
    });
    await service.attachmentImports.settle();
    const imported = store.get<
      import("../../../src/pi_secretary/src/contracts.ts").AttachmentImport
    >("AttachmentImport", request);
    const attachment = store.get<
      import("../../../src/pi_secretary/src/contracts.ts").Attachment
    >("Attachment", imported.attachment_id);
    const a = accept(store, "private attachment text", now(), [
      {
        attachment_id: attachment.id,
        import_request_id: request,
        name: attachment.name,
        content: attachment.content,
        width: attachment.width,
        height: attachment.height,
      },
    ]);
    const projected = store.event(
      "main.message",
      attachmentMessage(store, a.input),
      scope,
    );
    store.commit([], [projected]);
    const live = readLogSource(store, projected.event_id);
    assert.equal(live.body, "private attachment text");
    assert.equal(live.attachments?.[0].inspected, false);
    assert.deepEqual(live.original_event_ids, [a.event.event_id]);
    assert.equal(live.derived, true);
    // A capacity pointer must recheck withdrawal even after a failed slice.
    const memoryRead = (app.host as any)
      .tools(id())
      .find((t: any) => t.name === "memory_read");
    const readPage = async (args: object) =>
      JSON.parse((await memoryRead.execute(id(), args)).content[0].text);
    const prior = process.env.SECRETARY_MAIN_INPUT_TOKENS;
    let pointer;
    try {
      process.env.SECRETARY_MAIN_INPUT_TOKENS = "1800";
      const first = await readPage({
        source: "log",
        event_id: a.event.event_id,
      });
      const retry = await readPage(first.continuation);
      pointer = retry.continuation;
      assert.deepEqual(pointer, first.continuation);
    } finally {
      if (prior === undefined) delete process.env.SECRETARY_MAIN_INPUT_TOKENS;
      else process.env.SECRETARY_MAIN_INPUT_TOKENS = prior;
    }
    assert((await readPage(pointer)).body.includes("private attachment text"));
    const proposed = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: ["first", "second"].map((value) => ({
          intent: "ASSERT",
          subject: "role:master",
          predicate: "entity.note",
          value,
          claim_kind: "DIRECT_STATEMENT",
          source_event_ids: [a.event.event_id],
        })),
      },
      scope,
    );
    assert.equal(proposed.status, "PENDING");
    const grant = store.get<
      import("../../../src/pi_secretary/src/contracts.ts").AuthorizationRequest
    >("AuthorizationRequest", proposed.authorization_id!);
    app.authorization.decide({
      schema_version: 1,
      record_type: "ApprovalCommand",
      request_id: id(),
      authorization_id: grant.id,
      expected_revision: grant.revision,
      display_hash: grant.display_hash,
      decision: "APPROVE",
    });
    await app.world!.drain();
    const worldPage = listSources(store, { source: "world", limit: 1 });
    assert(worldPage.next_cursor);
    const withdrawn = revise(a.input, {
      state: "WITHDRAWN" as const,
      withdrawal: {
        request_id: id(),
        at: now(),
        reason: "OWNER_WITHDRAWN" as const,
      },
    });
    store.commit(
      [withdrawn],
      [store.event("input.withdrawn", withdrawn, scope)],
    );
    await assert.rejects(readPage(pointer), /SOURCE_UNAVAILABLE: withdrawn/);
    const continued = listSources(store, {
      source: "world",
      limit: 1,
      cursor: worldPage.next_cursor,
    });
    assert.equal(continued.rows.length, 1);
    assert.equal(continued.rows[0].fact!.evidence_status, "ACTIVE");
    assert.equal(
      continued.rows[0].current!.evidence_status,
      "EVIDENCE_WITHDRAWN",
    );
    assert.equal(continued.rows[0].current!.constraint_authority, false);
    assert.equal(listSources(store, { source: "world" }).rows.length, 0);
    for (const event of [a.event, projected]) {
      const read = readLogSource(store, event.event_id);
      assert.equal(read.status, "withdrawn");
      assert.equal(read.body, undefined);
      assert.equal(read.attachments, undefined);
      assert(!JSON.stringify(read).includes("private"));
      assert(!JSON.stringify(read).includes("objects/"));
    }
    const plain = accept(store, "plain original", "2025-01-01T00:00:00Z");
    const message = store.event(
      "main.message",
      inputMessage(store, plain.input),
      scope,
    );
    store.commit([], [message]);
    assert.equal(readLogSource(store, message.event_id).body, "plain original");
    const unknown = store.event(
      "private.unknown",
      { secret: "RAW_FALLBACK_LEAK" },
      scope,
    );
    store.commit([], [unknown]);
    assert.equal(
      readLogSource(store, unknown.event_id).status,
      "unsupported_source",
    );
    assert(
      !JSON.stringify(readLog(store, unknown.event_id)).includes(
        "RAW_FALLBACK_LEAK",
      ),
    );
    const reply = store.event(
      "main.message",
      await replyStream([
        { type: "text", text: "public" },
        { type: "thinking", thinking: "PRIVATE_THOUGHT" },
      ]).result(),
      scope,
    );
    store.commit([], [reply]);
    assert.equal(readLogSource(store, reply.event_id).body, "public");
    const tool = store.event(
      "main.message",
      {
        role: "toolResult",
        toolCallId: id(),
        toolName: "memory_read",
        content: [{ type: "text", text: "derived body" }],
        isError: false,
        timestamp: Date.now(),
      },
      scope,
    );
    store.commit([], [tool]);
    assert.equal(readLogSource(store, tool.event_id).status, "derived");
    assert.equal(readLogSource(store, tool.event_id).body, undefined);
  } finally {
    await service.close();
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("verified host carrier is derived; unsupported notification media never becomes raw content", () =>
  fixture(async (store) => {
    const loop = id(),
      message = turnContextMessage(scope.session_id, loop, "old recall body");
    // Only committed MainPromptSnapshot identity authenticates the host carrier.
    const ref = store.put(message);
    const snapshot: MainPromptSnapshot = {
      schema_version: 1,
      record_type: "MainPromptSnapshot",
      ...base(loop),
      session_id: scope.session_id,
      base_prompt_version: "fixture",
      instructions_revision: 1,
      system_prompt_hash: hash("test"),
      system_message: store.put({ role: "system", content: "test" }),
      turn_context_message: ref,
      turn_context_hash: hash(message.content as string),
    };
    store.commit([snapshot]);
    const e = store.event("main.message", message, scope);
    store.commit([], [e]);
    assert.equal(readLogSource(store, e.event_id).status, "derived");
    assert.equal(readLogSource(store, e.event_id).reason, "host_turn_context");
    const notice = store.event(
      "notification.queued",
      { message: store.put("BINARY", "application/octet-stream") },
      scope,
    );
    store.commit([], [notice]);
    assert.equal(
      readLogSource(store, notice.event_id).status,
      "unsupported_format",
    );
    assert.equal(readLogSource(store, notice.event_id).body, undefined);
  }));

test("Log pages bind domain/filter/policy and freeze sequence despite backdated append, empty pages and restart", () =>
  fixture(async (store, dir) => {
    accept(store, "late", "2025-03-01T00:00:00Z");
    const expected = accept(store, "included", "2025-01-01T00:00:00Z");
    accept(store, "exclusive upper", "2025-02-01T00:00:00Z");
    const options = {
      source: "log" as const,
      from: "2025-01-01T00:00:00Z",
      to: "2025-02-01T00:00:00Z",
      event_kinds: ["input.accepted"],
      scan_limit: 1,
    };
    const first = listSources(store, options);
    assert.equal(first.rows.length, 0);
    assert(first.next_cursor);
    assert.equal(first.coverage.scanned, 1);
    const frozenUpper = first.range.upper_event_sequence;
    accept(store, "later backdated", "2025-01-10T00:00:00Z");
    const second = listSources(store, {
      ...options,
      cursor: first.next_cursor,
    });
    assert.deepEqual(
      second.rows.map((r) => r.event_id),
      [expected.event.event_id],
    );
    assert.equal(second.range.upper_event_sequence, frozenUpper);
    assert.throws(
      () =>
        listSources(store, {
          ...options,
          to: "2025-04-01T00:00:00Z",
          cursor: first.next_cursor,
        }),
      /INVALID_SOURCE_CURSOR/,
    );
    const bad = JSON.parse(
      Buffer.from(first.next_cursor!, "base64url").toString(),
    );
    for (const key of ["domain", "genesis", "policy", "journal_digest"]) {
      assert.throws(
        () =>
          listSources(store, {
            ...options,
            cursor: Buffer.from(
              JSON.stringify({ ...bad, [key]: "wrong" }),
            ).toString("base64url"),
          }),
        /INVALID_SOURCE_CURSOR/,
      );
    }
    await store.close();
    const reopened = await Store.open(dir);
    try {
      assert.deepEqual(sourceIdentity(reopened), sourceIdentity(store));
      const last = listSources(reopened, {
        ...options,
        cursor: second.next_cursor,
      });
      assert.equal(last.rows.length, 0);
      assert.equal(last.complete, true);
      assert.equal(last.next_cursor, null);
      const next = listSources(reopened, {
        source: "log",
        after_sequence: frozenUpper,
      });
      assert.equal(next.rows.length, 1);
      assert.equal(next.rows[0].log_sequence, frozenUpper + 1);
      assert.equal(readSource(reopened, second.rows[0].ref!).body, "included");
    } finally {
      await reopened.close();
    }
  }));

test("Log exact task/scope/session associations and explicitly rejected unsupported filters", () =>
  fixture(async (store) => {
    accept(store, "other");
    const t = task(store);
    const page = listSources(store, {
      source: "log",
      scope_id: t.result.scope_id,
      task_id: t.result.task_id,
      session_id: scope.session_id,
    });
    assert.deepEqual(
      page.rows.map((r) => r.event_id),
      [t.event.event_id, t.delivered.event_id],
    );
    assert.throws(
      () => listSources(store, { source: "log", subject: "role:master" }),
      /UNSUPPORTED_SOURCE_FILTER/,
    );
    assert.throws(
      () =>
        listSources(store, { source: "world", event_kinds: ["main.message"] }),
      /UNSUPPORTED_SOURCE_FILTER/,
    );
    assert.throws(
      () => listSources(store, { source: "log", item_id: id() } as any),
      /UNSUPPORTED_SOURCE_FILTER/,
    );
  }));

async function facts(app: App, changes: WorldEdit[], batch = id()) {
  app.host.accept("Synthetic Master statements for source enumeration");
  const evidence = app.store.events("input.accepted").at(-1)!.event_id;
  const result = app.world!.propose(
    {
      version: 1,
      batch_id: batch,
      changes: changes.map((c) => ({
        claim_kind: "DIRECT_STATEMENT",
        ...c,
        source_event_ids: [evidence],
      })),
    },
    { session_id: app.host.sessionID, task_id: null, execution_id: null },
  );
  assert.equal(result.status, "COMMITTED");
  return result;
}
test("World historical membership survives correction/retraction, smaller IDs, temporal expiry and restart", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue144-world-"));
  let app = await App.open(dir, { model: fixtureModel, stream: fixtureStream });
  try {
    const frozenAt = now(),
      expires = new Date(Date.now() + 86400000).toISOString();
    await facts(
      app,
      ["one", "two", "three", "four"].map((value) => ({
        intent: "ASSERT",
        subject: "role:master",
        predicate: "entity.note",
        value,
        valid_from: "2025-01-01T00:00:00Z",
        valid_to: expires,
      })),
    );
    const original = app.store
      .all<WorldAssertion>("WorldAssertion")
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    const options = {
      source: "world" as const,
      subject: "role:master",
      limit: 1,
      as_of: frozenAt,
    };
    const first = listSources(app.store, options);
    assert.equal(first.rows[0].fact_id, original[0].id);
    assert(first.next_cursor);
    await facts(app, [
      {
        intent: "CORRECT",
        subject: "role:master",
        predicate: "entity.note",
        target_fact_id: original[1].id,
        expected_target_revision: 1,
        value: "corrected",
        claim_kind: "EXPLICIT_CORRECTION",
      },
    ]);
    await facts(app, [
      {
        intent: "RETRACT",
        subject: "role:master",
        predicate: "entity.note",
        target_fact_id: original[2].id,
        expected_target_revision: 1,
        claim_kind: "EXPLICIT_RETRACTION",
      },
    ]);
    let batch: string;
    do {
      batch = id();
    } while (
      stableID(stableID(batch + ":change:0") + ":assertion") >= original[0].id
    );
    await facts(
      app,
      [
        {
          intent: "ASSERT",
          subject: "role:master",
          predicate: "entity.note",
          value: "new smaller ID",
        },
      ],
      batch,
    );
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse(expires) + 1000 });
    await app.close();
    app = await App.open(dir, { model: fixtureModel, stream: fixtureStream });
    const rows = [...first.rows];
    let cursor: string | null = first.next_cursor;
    while (cursor) {
      const page = listSources(app.store, { ...options, cursor });
      rows.push(...page.rows);
      cursor = page.next_cursor;
    }
    assert.deepEqual(
      rows.map((r) => r.fact_id),
      original.map((f) => f.id),
    );
    assert.equal(rows[1].fact!.revision, 1);
    assert.equal(rows[1].current!.status, "SUPERSEDED");
    assert.equal(rows[1].current!.same_revision, false);
    assert.equal(rows[1].current!.constraint_authority, false);
    assert.equal(rows[2].current!.status, "RETRACTED");
    assert.equal(rows[3].current!.effective, false);
    assert.equal(rows[1].current!.replaced_by_ids.length, 1);
    const old = readSource(app.store, rows[1].ref!);
    assert.equal(old.body, original[1].value);
    assert.equal(old.current!.status, "SUPERSEDED");
    assert.equal(
      readWorldSource(app.store, original[1].id).current!.constraint_authority,
      false,
    );
    const nowRows = listSources(app.store, { source: "world" }).rows;
    assert(nowRows.some((r) => r.fact!.value === "new smaller ID"));
    const unchangedSequence = app.store.sequence;
    readSource(app.store, rows[3].ref!);
    listSources(app.store, options);
    assert.equal(
      app.store.sequence,
      unchangedSequence,
      "reads never write or refresh activity",
    );
    const evidence = app.store.eventById(original[0].evidence_event_ids[0])!;
    fs.rmSync(path.join(dir, evidence.payload.path));
    assert.equal(
      readWorldSource(app.store, original[3].id).current!.evidence_status,
      "EVIDENCE_UNAVAILABLE",
    );
    assert.throws(
      () => listSources(app.store, { ...options, cursor: first.next_cursor }),
      /SOURCE_SNAPSHOT_UNAVAILABLE/,
    );
    assert.throws(
      () => listSources(app.store, { ...options, cursor: "legacy-cursor" }),
      /INVALID_SOURCE_CURSOR/,
    );
  } finally {
    t.mock.timers.reset();
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
