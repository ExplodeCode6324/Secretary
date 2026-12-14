import test from "node:test";
import { refused } from "./helpers/http-refusal.ts";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import { validate } from "../../../src/pi_secretary/src/api/protocol.ts";
import { diagnosticsSnapshotVersion } from "../../../src/pi_secretary/src/api/diagnostics-version.ts";
import type {
  DiagnosticsAlignment,
  DiagnosticsCalls,
  DiagnosticsMemoryReceipts,
  DiagnosticsOverview,
} from "../../../src/pi_secretary/src/api/contracts.ts";
import {
  activityHistoryFor,
  type HistoricalActivity,
} from "../../../src/pi_secretary/src/activity-history.ts";
import { base, id, hash, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  fixtureModel,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import {
  alignmentSchedule,
  registerAlignmentDue,
} from "../../../src/pi_secretary/src/memory-alignment-schedule.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import type {
  Consciousness,
  MemoryItemState,
  AlignmentJob,
  AlignmentFinding,
  AlignmentSweep,
  MemoryDeltaReceipt,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  AlignmentStale,
  type AlignmentContext,
} from "../../../src/pi_secretary/src/memory-alignment-contract.ts";

const secret = "PRIVATE SENTINEL";
const period = "SECRETARY_ALIGNMENT_PERIOD_SECONDS";
const messages = [{ role: "user" as const, content: secret, timestamp: 0 }];
const wire: StreamFn = async (model, ctx, options) => {
  await options?.onPayload?.(
    { model: model.id, max_tokens: options.maxTokens, messages: ctx.messages },
    model,
  );
  return replyStream([{ type: "text", text: secret }]);
};
async function fixture(
  run: (
    app: App,
    client: CoreClient,
    due: (elapsed?: number) => void,
  ) => Promise<void>,
  stream: StreamFn = wire,
  enabled = true,
) {
  const old = process.env[period];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue145-wp5-"));
  if (enabled) process.env[period] = "10";
  else delete process.env[period];
  try {
    const app = await App.open(dir, { model: fixtureModel, stream });
    const server = await serveCore(app, 0, undefined, { pump: false });
    try {
      const at = Date.parse(
        alignmentSchedule(app.store, app.host.sessionID).next_due_at!,
      );
      const due = (elapsed = 0) => {
        retryRuntime.set(app.store, { now: () => at + elapsed });
      };
      await run(app, new CoreClient(server.endpoint), due);
    } finally {
      await server.close();
    }
  } finally {
    if (old === undefined) delete process.env[period];
    else process.env[period] = old;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const route = "diagnostics/alignment";
const checkPrivate = (data: unknown) =>
  assert.doesNotMatch(
    JSON.stringify(data),
    /PRIVATE|objects\/|secretary-wp5|raw_body/,
  );
async function query(c: CoreClient, params: Record<string, string> = {}) {
  const data = await c.query<DiagnosticsAlignment>(
    route + "?" + new URLSearchParams(params),
  );
  validate("DiagnosticsAlignment", data);
  checkPrivate(data);
  return data;
}
const tick = async (app: App) => {
  await app.pump();
  await app.host.settingsIdle();
};
const stamp = (app: App) => [
  app.store.sequence,
  app.store.digest,
  app.store.eventSequence,
  app.world?.memorySearch.indexedSequence,
  fs.readdirSync(path.join(app.store.dir, "objects")).sort(),
];

test("owner HTTP v4, strict v3 snapshot boundary, not configured and no fabricated coverage", () =>
  fixture(
    async (app, client) => {
      const core = await client.core();
      validate("Core", core);
      const cap = core.capabilities.diagnostics;
      validate("DiagnosticsCapability", cap);
      assert.equal(diagnosticsSnapshotVersion(cap), 4);
      assert.equal(cap.alignment_capability_version, 1);
      assert.throws(
        () => diagnosticsSnapshotVersion(cap, [3]),
        /UNSUPPORTED_DIAGNOSTICS_VERSION/,
      );
      const empty = await query(client);
      assert.equal(empty.schedule.state, "not_configured");
      assert.equal(empty.schedule.pending, null);
      assert.equal(empty.coverage.alignment, null);
      assert.equal(empty.coverage.processing.sequence, null);
      assert.equal(empty.coverage.index.indexed_journal_sequence, null);
      assert.equal(empty.total, 0);
      const overview = await client.query<DiagnosticsOverview>(
        "diagnostics/overview",
      );
      validate("DiagnosticsOverview", overview);
      assert.equal(
        overview.roles.find((r) => r.role === "alignment")?.configured_budget
          .role,
        "alignment",
      );
      const ordinary = await client.query("diagnostics/maintenance");
      validate("DiagnosticsMaintenance", ordinary);
      // Verify the complete historical #144 wire schema for this DTO by digest,
      // without checking in a second mutable copy of its 3 definitions.
      const defs = JSON.parse(
        fs.readFileSync("docs/api/v1/schema.json", "utf8"),
      ).$defs;
      const $defs = Object.fromEntries(
        [
          "DiagnosticsMaintenance",
          "DiagnosticsMaintenanceRef",
          "DiagnosticsWatermark",
        ].map((k) => [k, defs[k]]),
      );
      Object.assign($defs.DiagnosticsMaintenance.properties, {
        diagnostics_schema_version: { const: "3" },
        capability_version: { const: 3 },
      });
      assert.equal(
        hash(JSON.stringify($defs)),
        "e7c22e5d3793a4310c9e943b160d77dbfc92668b077b8cd575921f49fe712288",
      );
      const v3 = new Ajv2020({ strict: false, validateFormats: false }).compile(
        { $defs, $ref: "#/$defs/DiagnosticsMaintenance" },
      );
      const recorded = {
        ...ordinary,
        diagnostics_schema_version: "3",
        capability_version: 3,
      };
      assert.equal(v3(recorded), true);
      assert.equal(v3(ordinary), false);
      assert.equal(diagnosticsSnapshotVersion(recorded), 3);
      assert.ok(!("alignment" in recorded));
      assert.throws(
        () => validate("DiagnosticsMaintenance", recorded),
        /INVALID_REQUEST/,
      );
      assert.throws(
        () =>
          diagnosticsSnapshotVersion({ ...recorded, capability_version: 4 }),
        /UNSUPPORTED_DIAGNOSTICS_VERSION/,
      );
      assert.equal(
        (await fetch(client.endpoint.url + "/api/v1/" + route)).status,
        401,
      );
      for (const [param, err] of [
        ["state=COMPLETE", "INVALID_QUERY"],
        ["view=x", "INVALID_QUERY"],
        ["view=sweeps&view=jobs", "INVALID_QUERY"],
        ["q=1", "INVALID_QUERY"],
        ["limit=21", "INVALID_LIMIT"],
        ["id=unknown", "NOT_FOUND"],
        ["cursor=bad", "STALE_OR_INVALID_CURSOR"],
      ]) {
        await assert.rejects(
          client.query(route + "?" + param),
          new RegExp(err),
        );
      }
    },
    wire,
    false,
  ));

test("overdue owner GET is inert, stable pages pin both filter and journal, unknown differs from recorded zero", () =>
  fixture(async (app, c, due) => {
    const { store, host } = app;
    due(20000);
    const before = stamp(app);
    assert.equal((await query(c)).schedule.pending, null);
    assert.deepEqual(stamp(app), before);
    registerAlignmentDue(store, host.sessionID);
    const pending = await query(c);
    assert.equal(pending.schedule.pending?.coalesced, 2);
    assert.equal(
      pending.schedule.pending?.first_due_at,
      new Date(
        Date.parse(pending.schedule.pending!.last_due_at) - 20000,
      ).toISOString(),
    );
    let n = 0;
    host.alignmentRunner = async (ctx) => {
      n++;
      if (n === 1)
        ctx.checkpoint({
          lane: "history",
          stage: "READ",
          selection_ref: store.put({ version: 1, lane: "history", refs: [] }),
          read_ref: store.put({ version: 1, reads: [] }),
          candidate_ref: store.put({
            version: 1,
            judged_ids: [],
            proposals: [],
          }),
        });
      else
        ctx.checkpoint({
          stage: "READ",
          read_ref: store.put({ version: 1, raw_body: secret }),
        });
      return { publish: () => ({ state: "NO_CHANGE" }) };
    };
    await tick(app);
    due(30000);
    await tick(app);
    const page = await query(c, { limit: "1", state: "NO_CHANGE" });
    assert.equal(n, 2);
    assert.equal(page.total, 2);
    assert.equal(page.jobs[0].due.coalesced, 2);
    assert.equal(page.jobs[0].selected?.total, 0);
    assert.equal(page.jobs[0].reads?.body_count, 0);
    assert.equal(page.jobs[0].judgment?.judged_ids.total, 0);
    const cursor = page.next_cursor!;
    const next = await query(c, { state: "NO_CHANGE", cursor });
    assert.equal(next.jobs[0].reads, null);
    assert.equal(next.jobs[0].selected, null);
    assert.equal(next.jobs[0].judgment, null);
    assert.equal(next.next_cursor, null);
    assert.notEqual(next.jobs[0].id, page.jobs[0].id);
    assert.deepEqual(await query(c, { state: "NO_CHANGE", cursor }), next);
    await assert.rejects(
      query(c, { view: "findings", state: "NO_CHANGE", cursor }),
      /STALE_OR_INVALID_CURSOR/,
    );
    await assert.rejects(query(c, { cursor }), /STALE_OR_INVALID_CURSOR/);
    const row = store.get<AlignmentJob>("AlignmentJob", page.jobs[0].id);
    const file = path.join(store.dir, row.read_ref!.path),
      bytes = fs.readFileSync(file);
    try {
      fs.writeFileSync(file, "{}");
      const missing = (await query(c, { id: row.id })).jobs[0];
      assert.equal(missing.reads, null);
      assert.equal(missing.read_ref?.content_version, row.read_ref!.sha256);
      assert.equal(missing.judgment?.judged_ids.total, 0);
    } finally {
      fs.writeFileSync(file, bytes);
    }
    due(40000);
    await tick(app);
    await assert.rejects(
      query(c, { state: "NO_CHANGE", cursor }),
      /STALE_OR_INVALID_CURSOR/,
    );
  }));

// Synthetic committed witnesses exercise the projection independently of the
// semantic review and authority owners. No product repair is claimed here.
async function segment(ctx: AlignmentContext) {
  const { store, job, sessionID } = ctx;
  const identity = {
    schema_version: 1 as const,
    session_id: sessionID,
    domain: job.domain,
    genesis: job.genesis,
    policy_id: job.policy_id,
  };
  const sweep: AlignmentSweep = {
    ...base(),
    ...identity,
    record_type: "AlignmentSweep",
    state: "IN_PROGRESS",
    generation: 2,
    config_version: 1,
    journal_sequence: store.sequence,
    journal_digest: store.digest,
    upper_event_sequence: store.eventSequence,
    active_scope_ids: [],
    active_task_ids: [],
    next_lane: "forward-check",
    cursor_ref: store.put({
      version: 1,
      remaining: { claim: 0, "current-work": 1, history: 2 },
      raw_body: secret,
    }),
    holes_ref: store.put([
      {
        lane: "history",
        id: id(),
        status: "missing_event",
        offset: 0,
        reason: secret,
      },
    ]),
    hole_count: 1,
    reviewed_count: 3,
    last_job_id: job.id,
  };
  const refs = (["log", "world"] as const).map((source) => ({
    source,
    version: 1 as const,
    id: id(),
    domain: job.domain,
    genesis: job.genesis,
    revision: 1,
    journal_sequence: store.sequence,
    payload_hash: hash(source),
  }));
  const deps = store.put({ raw_body: secret });
  const key = hash("key");
  const finding: AlignmentFinding = {
    ...base(),
    ...identity,
    record_type: "AlignmentFinding",
    job_id: job.id,
    sweep_id: sweep.id,
    finding_key: key,
    source_refs: refs,
    source_sequence: 0,
    quote_hash: hash(secret),
    provenance: "MASTER",
    target_kind: "world",
    target_id: id(),
    target_revision: 2,
    scope: secret,
    details_ref: store.put({
      version: 1,
      discovery_job_id: job.id,
      proposal: { change: "world", quote: secret },
      reason: secret,
    }),
    dependencies_ref: deps,
    forward_ref: store.put({
      version: 1,
      finding_key: key,
      dependencies_hash: deps.sha256,
      from_sequence: 0,
      upper_event_sequence: store.eventSequence,
      journal_sequence: store.sequence,
      journal_digest: store.digest,
      disposition: "PENDING",
      coverage_ref: store.put({ version: 1, remaining: 4, hole_count: 0 }),
    }),
    forward_upper_sequence: store.eventSequence,
    mutation_receipt_id: null,
    world_receipt_ref: store.put({
      batch_id: id(),
      operation_id: id(),
      authorization_id: id(),
      status: "PENDING",
      error: secret,
      result: secret,
    }),
    state: "PENDING_FORWARD_CHECK",
    next_attempt_at: null,
  };
  const receipt: MemoryDeltaReceipt = {
    ...base(),
    schema_version: 1,
    record_type: "MemoryDeltaReceipt",
    operation_id: id(),
    session_id: sessionID,
    target_kind: "item",
    target_id: id(),
    actor: "HOST",
    origin: "ALIGNMENT",
    change: "field_patch",
    alignment_finding_id: id(),
    payload_hash: hash(secret),
    payload_ref: deps,
    source_event_ids: [refs[0].id],
    expected_revision: 1,
    actual_revision: 2,
    result_ref: deps,
    semantic_at: job.updated_at,
  };
  const adopted: AlignmentFinding = {
    ...finding,
    ...base(receipt.alignment_finding_id),
    finding_key: hash("adopted"),
    state: "ADOPTED",
    target_kind: "item",
    target_id: receipt.target_id,
    details_ref: store.put({
      version: 1,
      discovery_job_id: job.id,
      proposal: {
        change: "field_patch",
        patch: { field: "constraints", value: secret },
      },
      reason: secret,
    }),
    mutation_receipt_id: receipt.id,
    world_receipt_ref: null,
    forward_ref: null,
  };
  ctx.checkpoint({
    lane: "forward-check",
    stage: "READ",
    sweep_id: sweep.id,
    selection_ref: store.put({
      version: 1,
      lane: "forward-check",
      refs,
      sweep,
    }),
    read_ref: store.put({
      version: 1,
      reads: refs.map((ref, i) => ({
        source: ref.source,
        ref,
        status: i ? "ready" : "sliced",
        body: secret,
        body_hash: hash(secret),
        offset: 0,
        next_offset: i ? null : 3,
        total_length: 10,
        truncated: !i,
        summary: secret,
      })),
    }),
    dependencies_ref: deps,
  });
  await ctx.judge(messages);
  ctx.checkpoint({
    stage: "VALIDATE",
    candidate_ref: store.put({
      version: 1,
      judged_ids: [refs[0].id],
      proposals: [{ reason: secret }],
      requested_ids: [],
    }),
  });
  return {
    publish: () => {
      const cs = store.all<Consciousness>("Consciousness")[0];
      const row: MemoryItemState = {
        ...base(receipt.target_id),
        schema_version: 1,
        record_type: "MemoryItemState",
        session_id: sessionID,
        state: "OPEN",
        item: {
          item_id: receipt.target_id,
          tier: "ACTIVE",
          revision: 2,
          summary: "fixture",
          constraints: [secret],
          decisions: [],
          goals: [],
          open_questions: [],
          task_refs: [],
          unfulfilled_commitments: [],
          source_refs: [deps],
          last_activity_at: null,
          pending_owner: null,
          last_receipt_id: receipt.id,
        },
      };
      adopted.forward_ref = store.put({
        version: 1,
        finding_key: adopted.finding_key,
        dependencies_hash: deps.sha256,
        from_sequence: 0,
        upper_event_sequence: store.eventSequence,
        journal_sequence: store.sequence,
        journal_digest: store.digest,
        disposition: "CONFIRMED",
        coverage_ref: deps,
      });
      return {
        state: "COMMITTED" as const,
        records: [
          sweep,
          finding,
          adopted,
          receipt,
          row,
          revise(cs, { items: [row.item] }),
        ],
        events: [
          store.event(
            "memory.delta.committed",
            { receipt_id: receipt.id },
            { session_id: sessionID, task_id: null, execution_id: null },
            "HOST",
          ),
        ],
      };
    },
  };
}

test("distinct source, read, judgment, coverage, forward, repair, wire and later Main references without private text", () =>
  fixture(async (app, c, due) => {
    const { host, store } = app;
    host.alignmentRunner = segment;
    due();
    await tick(app);
    const data = await query(c);
    const job = data.jobs[0];
    assert.equal(job.state, "COMMITTED", JSON.stringify(job.first_error));
    assert.deepEqual(
      job.selected?.items.map((r) => r.source),
      ["log", "world"],
    );
    assert.equal(job.selected?.frozen?.generation, 2);
    assert.equal(job.reads?.body_count, 2);
    assert.equal(job.reads?.items[0].next_offset, 3);
    assert.equal(job.judgment?.judged_ids.total, 1);
    assert.equal(job.judgment?.proposal_count, 1);
    assert.equal(job.publication?.finding_ids.total, 2);
    assert.equal(job.publication?.first_later_main, null);
    const sweep = (await query(c, { view: "sweeps" })).sweeps[0];
    assert.deepEqual(data.coverage.alignment, sweep);
    assert.equal(sweep.generation, 2);
    assert.equal(sweep.reviewed_count, 3);
    assert.equal(sweep.holes?.items[0].status, "missing_event");
    assert.equal(sweep.remaining?.history, 2);
    assert.equal(data.coverage.processing.sequence, null);
    const pending = (
      await query(c, { view: "findings", state: "PENDING_FORWARD_CHECK" })
    ).findings[0];
    assert.equal(pending.details?.discovery_job_id, job.id);
    assert.equal(pending.forward?.coverage?.remaining, 4);
    assert.equal(pending.world?.status, "PENDING");
    assert.equal(pending.mutation_receipt_id, null);
    const adopted = (await query(c, { view: "findings", state: "ADOPTED" }))
      .findings[0];
    assert.equal(adopted.details?.field, "constraints");
    const receipts = await c.query<DiagnosticsMemoryReceipts>(
      "diagnostics/memory-receipts",
    );
    validate("DiagnosticsMemoryReceipts", receipts);
    checkPrivate(receipts);
    assert.equal(receipts.receipts[0].change, "field_patch");
    assert.equal(receipts.receipts[0].origin, "ALIGNMENT");
    assert.equal(receipts.receipts[0].alignment_finding_id, adopted.id);
    assert.equal(
      job.publication?.receipt_ids.items[0],
      adopted.mutation_receipt_id,
    );
    const calls = await c.query<DiagnosticsCalls>(
      "diagnostics/calls?purpose=ALIGNMENT&role=alignment",
    );
    validate("DiagnosticsCalls", calls);
    checkPrivate(calls);
    assert.equal(calls.items.length, 1);
    assert.equal(calls.items[0].loop_id, job.id);
    assert.equal(calls.items[0].budget?.tool_reserve_tokens, 0);
    assert.equal(calls.items[0].sources.exit_observation, "unknown");
    assert.equal(calls.items[0].sources.resident_input_ids, null);
    assert.equal(calls.items[0].request_evidence.semantic?.role, "alignment");
    assert.ok(calls.items[0].request_evidence.reference?.content_version);
    const activities: HistoricalActivity[] = [];
    activityHistoryFor(store).observe((row) => activities.push(row));
    const activity = activities.find((a) => a.call_id === job.call_id)!;
    assert.equal(activity.scope, "maintenance");
    assert.equal(activity.kind, "alignment");
    assert.equal(activity.status, "succeeded");
    assert.match(activity.phase, /记忆核对/);
    assert.equal(
      app.activitySnapshot().recent.find((r) => r.call_id === job.call_id)
        ?.kind,
      "alignment",
    );
    const before = stamp(app);
    const ordinary = await c.query("diagnostics/maintenance");
    validate("DiagnosticsMaintenance", ordinary);
    assert.equal(ordinary.total, 0);
    assert.deepEqual(await query(c), data);
    assert.deepEqual(stamp(app), before);
    host.accept("new Main input");
    await host.drain();
    const payload = store.logs
      .filter((e) => e.event_type === "model.payload")
      .at(-1)!.payload;
    const location = path.join(store.dir, payload.path);
    const bytes = fs.readFileSync(location);
    try {
      fs.writeFileSync(location, "{}");
      assert.equal(
        (await query(c, { id: job.id })).jobs[0].publication?.first_later_main,
        null,
      );
    } finally {
      fs.writeFileSync(location, bytes);
    }
    const later = (await query(c, { id: job.id })).jobs[0].publication
      ?.first_later_main;
    assert.ok(later?.request_ref && later.response_ref);
    const call = await c.query("diagnostics/calls/" + later.call_id);
    validate("DiagnosticsCall", call);
    assert.equal(call.purpose, "MAIN");
  }));

test("transient failures yield, keep first error through successful resume, and preserve stale replacement links", async () => {
  let sends = 0;
  await fixture(
    async (app, c, due) => {
      const { host } = app;
      host.alignmentRunner = async (ctx) => {
        await ctx.judge(messages);
        return { publish: () => ({ state: "NO_CHANGE" }) };
      };
      due();
      await tick(app);
      const first = (await query(c)).jobs[0];
      assert.equal(first.first_error?.code, "MODEL_TRANSPORT_TRANSIENT");
      assert.equal(first.state, "FAILED");
      assert.equal(sends, 1);
      assert.ok(first.next_attempt_at);
      await query(c);
      assert.equal(sends, 1);
      due(3000);
      await tick(app);
      const success = (await query(c)).jobs[0];
      assert.equal(success.state, "NO_CHANGE");
      assert.equal(success.resumes, 1);
      assert.deepEqual(success.first_error, first.first_error);
      assert.equal(sends, 2);
      host.alignmentRunner = async () => {
        throw new AlignmentStale("ALIGNMENT_POLICY_STALE: " + secret);
      };
      due(10000);
      await tick(app);
      const stale = (await query(c, { state: "STALE" })).jobs[0];
      assert.equal(stale.first_error?.code, "ALIGNMENT_POLICY_STALE");
      assert.equal(
        (await query(c, { id: stale.replaced_by! })).jobs[0].replaces_id,
        stale.id,
      );
      assert.equal(sends, 2);
    },
    async (...args) => {
      if (++sends === 1) return refused(503, secret)(...args);
      return wire(...args);
    },
  );
});

test("alignment reports known budget codes and withholds private failure details", async () => {
  for (const code of ["BUDGET_REASONING_UNSUPPORTED", "BUDGET_UNKNOWN_DETAIL"])
    await fixture(async (app, c, due) => {
      app.host.alignmentRunner = async () => {
        throw Error(code + ": " + secret);
      };
      due();
      await tick(app);
      const job = (await query(c)).jobs[0];
      assert.equal(
        job.first_error?.code,
        code === "BUDGET_UNKNOWN_DETAIL" ? null : code,
      );
      assert.equal(
        job.first_error?.digest,
        hash("Error: " + code + ": " + secret),
      );
    });
});
