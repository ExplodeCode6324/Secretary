import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  Store,
  base,
  hash,
  id,
  now,
  revise,
} from "../../../src/pi_secretary/src/store.ts";
import type {
  CompactionJob,
  Consciousness,
  Input,
  MemoryItemState,
  TaskResult,
  WorkItem,
  WorldAssertion,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { inputMessage } from "../../../src/pi_secretary/src/input-projection.ts";
import {
  createMaintenanceSupplements,
  readMaintenanceSupplements,
  supplementFragments,
  revalidateSupplements,
  type MaintenanceSupplements,
  type SupplementFragment,
} from "../../../src/pi_secretary/src/maintenance-supplements.ts";
import {
  summaryAuthorities,
  authorizeConstraint,
  revalidateConstraintChanges,
} from "../../../src/pi_secretary/src/summary-authority.ts";
import {
  readLogSource,
  readWorldSource,
} from "../../../src/pi_secretary/src/memory-sources.ts";
import {
  createSummaryPlan,
  runSummary,
  type SummaryCandidate,
} from "../../../src/pi_secretary/src/summary.ts";

const model = { ...fixtureModel, contextWindow: 120000, maxTokens: 8192 };
const memory = (app: App) =>
  app.store.get<Consciousness>(
    "Consciousness",
    app.host.session.consciousness_id,
  );
const item = (over: Partial<WorkItem> = {}): WorkItem => ({
  item_id: id(),
  tier: "ACTIVE",
  summary: "Master topic",
  constraints: ["old limit"],
  goals: [],
  decisions: [],
  open_questions: [],
  unfulfilled_commitments: [],
  task_refs: [],
  pending_owner: null,
  source_refs: [],
  last_activity_at: null,
  ...over,
});
async function fixture(
  run: (app: App, dir: string) => Promise<void>,
  stream: StreamFn = fixtureStream,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue144-maintenance-"));
  const app = await App.open(dir, { model, stream });
  try {
    await run(app, dir);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
function accept(app: App, text: string) {
  app.host.accept(text);
  const event = app.store.events("input.accepted").at(-1)!;
  const input = app.store.read<Input>(event.payload);
  const message = app.store.event(
    "main.message",
    inputMessage(app.store, input),
    { session_id: app.host.sessionID, task_id: null, execution_id: null },
  );
  app.store.commit([], [message]);
  return { event, input, message };
}
function task(app: App, body: string, taskID = id()) {
  const result: TaskResult = {
    schema_version: 1,
    record_type: "TaskResult",
    ...base(),
    task_id: taskID,
    execution_id: id(),
    scope_id: id(),
    outcome: "SUCCEEDED",
    summary: "detail omitted",
    limitations: [],
    evidence: [app.store.put("fixture")],
    artifacts: [],
    detail_ref: app.store.put(body, "text/plain"),
    needs_action: false,
    verified_by: "NOT_VERIFIED",
    observed_at: now(),
  };
  const event = app.store.event("execution.finished", result, {
    session_id: app.host.sessionID,
    task_id: taskID,
    execution_id: result.execution_id,
  });
  app.store.commit([result], [event]);
  return { result, event };
}
async function fact(app: App, value: string, old?: WorldAssertion) {
  const original = accept(
    app,
    old ? `Correct ${old.value} to ${value}` : value,
  );
  const outcome = app.world!.propose(
    {
      version: 1,
      batch_id: id(),
      changes: [
        {
          intent: old ? "CORRECT" : "ASSERT",
          subject: "role:master",
          predicate: "entity.note",
          value,
          claim_kind: old ? "EXPLICIT_CORRECTION" : "DIRECT_STATEMENT",
          source_event_ids: [original.event.event_id],
          ...(old
            ? { target_fact_id: old.id, expected_target_revision: old.revision }
            : {}),
        },
      ],
    },
    { session_id: app.host.sessionID, task_id: null, execution_id: null },
  );
  assert.equal(outcome.status, "COMMITTED");
  return app.store
    .all<WorldAssertion>("WorldAssertion")
    .find((f) => f.value === value)!;
}

test("bounded lineage enumeration reads old originals and typed Task detail without PG search; resume preserves pages and slices", () =>
  fixture(async (app) => {
    const old = accept(app, "Master cooling retest must be retained");
    const t = task(app, "KJ-726 " + "calibration detail ".repeat(900));
    for (let n = 0; n < 105; n++)
      app.store.commit([], [app.store.event("fixture.noise", { n })]);
    const current = accept(app, "Switch retest to group B using the old rule");
    const i = item({
      source_event_ids: [old.event.event_id],
      task_refs: [t.result.task_id],
      constraints: [],
    });
    const cs = { ...memory(app), items: [i] };
    const first = createMaintenanceSupplements(
      app.store,
      cs,
      [current.message],
      current.message.sequence,
    );
    assert(
      first.ranges.some(
        (r) => r.options.after_sequence === old.event.sequence - 1,
      ),
    );
    let durable = first,
      checkpoints = 0;
    assert.throws(
      () =>
        readMaintenanceSupplements(app.store, first, (state) => {
          durable = structuredClone(state);
          if (++checkpoints === 4) throw Error("SYNTHETIC_SELECTION_CRASH");
        }),
      /SYNTHETIC_SELECTION_CRASH/,
    );
    const frozenRanges = durable.ranges.map(
      (r) => r.pages[0].range.journal_sequence,
    );
    accept(app, "later append must stay out of frozen selection");
    const final = readMaintenanceSupplements(app.store, durable, (state) => {
      durable = structuredClone(state);
    });
    assert.equal(final.state, "COMPLETE");
    assert.deepEqual(
      final.ranges.map((r) => r.pages[0].range.journal_sequence),
      frozenRanges,
    );
    assert(final.ranges.some((r) => r.pages.length > 1));
    const fragments = supplementFragments(app.store, final);
    assert(
      fragments.some(
        (s) =>
          s.ref.id === old.event.event_id && s.text.includes("cooling retest"),
      ),
    );
    assert(
      fragments.some(
        (s) => s.ref.id === t.event.event_id && s.text.includes("KJ-726"),
      ),
    );
    assert(
      final.entries.find((e) => e.ref.id === t.event.event_id)!.slices.length >
        1,
    );
    assert(!JSON.stringify(fragments).includes("later append"));
    const once = hash(JSON.stringify(final));
    assert.equal(
      hash(
        JSON.stringify(
          readMaintenanceSupplements(app.store, final, () => {
            throw Error("must not checkpoint completed selection");
          }),
        ),
      ),
      once,
    );
    assert.equal(app.store.events("world.proposed").length, 0);
    const refs = [app.store.put("raw")];
    const plan = createSummaryPlan({
      model,
      refs,
      items: [i],
      commitments: [],
      sources: [{ id: current.message.event_id, text: "current delta" }],
      supplements: fragments,
      authorities: summaryAuthorities(
        app.store,
        [i],
        [current.message.event_id],
        fragments,
      ),
    });
    assert.equal(
      plan.source_hash,
      hash(
        JSON.stringify([
          { id: current.message.event_id, text: "current delta" },
        ]),
      ),
    );
    assert(!JSON.stringify(plan.extra).includes("KJ-726"));
    assert(plan.supplemental_context!.some((s) => s.includes("KJ-726")));
  }));

test("Main source replacement retains durable item origin and discovers older unlinked originals across restart and pagination", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue144-lineage-"));
  let app: App,
    action: "create" | "progress" | null = "create";
  let closed = false;
  const stream: StreamFn = (m, c, o) => {
    const system = contentText(c.messages[0].content);
    if (
      system.includes("CONSCIOUSNESS:") ||
      system.includes("COMMITMENT_EXTRACTION:")
    )
      return fixtureStream(m, c, o);
    if (action) {
      const change = action;
      action = null;
      const input = app.store
        .all<Input>("Input")
        .findLast((i) => i.state === "CLAIMED")!;
      const current = memory(app).items[0];
      return replyStream(
        [
          {
            type: "toolCall",
            id: id(),
            name: "memory_update",
            arguments: {
              target_kind: "item",
              change,
              ...(change === "progress" ? { target_id: current.item_id } : {}),
              target_revision: change === "create" ? 0 : current.revision!,
              source_event_ids: app.store.inputAcceptedEventIDs(input.id),
              source_quote: app.store.bytes(input.payload).toString(),
              interpretation: "Explicit Master item activity",
              obligation_scope: "Master cooling retest",
              ...(change === "create" ? { text: "Master cooling retest" } : {}),
            },
          },
        ],
        m,
      );
    }
    return replyStream([{ type: "text", text: "Recorded" }], m);
  };
  app = await App.open(dir, { model, stream });
  try {
    app.host.accept("Master track cooling retest");
    await app.host.drain();
    const admitted = memory(app).items[0];
    assert(admitted, "normal Main tool must admit the item");
    const origin = app.store.eventById(admitted.source_event_ids![0])!;
    const old = accept(
      app,
      "Master cooling retest retains the original safety instruction",
    );
    const previous = await fact(app, "Master pressure limit 30 kPa");
    const corrected = await fact(app, "Master pressure limit 18 kPa", previous);
    // Ensure discovery crosses several empty matching pages without a cap.
    for (let n = 0; n < 225; n++)
      app.store.commit([], [app.store.event("fixture.noise", { n })]);
    const t = task(
      app,
      "Master cooling retest KJ-726 " + "typed detail ".repeat(900),
    );
    await app.host.drain();
    action = "progress";
    const current = accept(app, "Master continue cooling retest group B");
    await app.host.drain();
    const frozen = memory(app);
    const target = frozen.items.find((i) => i.item_id === admitted.item_id)!;
    assert.deepEqual(target.source_event_ids, [current.event.event_id]);
    assert.deepEqual(
      target.task_refs,
      [],
      "the Task must be discovered from the older range",
    );
    const boundary = app.store.eventSequence;
    const initial = createMaintenanceSupplements(
      app.store,
      frozen,
      [current.message],
      boundary,
    );
    const lineage = initial.ranges.find(
      (r) => r.reason === "bounded item lineage range",
    )!;
    assert.equal(lineage.options.after_sequence, origin.sequence - 1);
    let saved = initial;
    assert.throws(
      () =>
        readMaintenanceSupplements(app.store, initial, (state) => {
          saved = structuredClone(state);
          if (state.ranges.some((r) => r.pages.length > 1))
            throw Error("LINEAGE_PAGE_CRASH");
        }),
      /LINEAGE_PAGE_CRASH/,
    );
    const receipt = app.store.put(saved);
    action = "progress";
    const future = accept(
      app,
      "Master future activity stays outside the frozen range",
    );
    await app.host.drain();
    // Reading a frozen item snapshot must not incorporate later receipt revisions.
    const refrozen = createMaintenanceSupplements(
      app.store,
      frozen,
      [current.message],
      boundary,
    );
    assert(
      !refrozen.item_links.some((i) =>
        i.source_ids.includes(future.event.event_id),
      ),
    );
    await app.close();
    closed = true;
    const recovered = await Store.open(dir);
    try {
      const final = readMaintenanceSupplements(
        recovered,
        recovered.read<MaintenanceSupplements>(receipt),
        () => {},
      );
      assert.equal(final.state, "COMPLETE");
      assert(final.ranges.some((r) => r.pages.length >= 3));
      const fragments = supplementFragments(recovered, final);
      assert(
        fragments.some(
          (f) =>
            f.ref.id === old.event.event_id &&
            f.text.includes("original safety instruction"),
        ),
      );
      assert(
        fragments.some(
          (f) =>
            f.ref.id === t.event.event_id &&
            f.text.includes("KJ-726") &&
            f.role === "task_original",
        ),
      );
      assert(
        final.entries.find((e) => e.ref.id === t.event.event_id)!.slices
          .length > 1,
      );
      assert(
        fragments.some(
          (f) => f.ref.id === corrected.id && f.text.includes("18 kPa"),
        ),
      );
      assert(!fragments.some((f) => f.ref.id === future.event.event_id));
      assert.equal(
        new Set(final.entries.map((e) => e.ref.id)).size,
        final.entries.length,
      );
      const authorities = summaryAuthorities(
        recovered,
        [target],
        [current.message.event_id],
        fragments,
      );
      assert(authorities.some((a) => a.id === old.event.event_id));
      assert(
        !authorities.some(
          (a) => a.id === t.event.event_id || a.id === previous.id,
        ),
      );
      assert.equal(
        recovered.events("world.proposed").length,
        app.store.events("world.proposed").length,
      );
      const rebuilt = createMaintenanceSupplements(
        recovered,
        frozen,
        [current.message],
        boundary,
      );
      assert.equal(
        rebuilt.ranges.find((r) => r.reason === "bounded item lineage range")!
          .options.after_sequence,
        origin.sequence - 1,
      );
      assert(
        !rebuilt.item_links.some((i) =>
          i.source_ids.includes(future.event.event_id),
        ),
      );
      const reset = createMaintenanceSupplements(
        recovered,
        { ...frozen, items: [{ ...target, item_id: id() }] },
        [current.message],
        boundary,
      );
      assert.equal(
        reset.ranges.find((r) => r.reason === "bounded item lineage range")!
          .options.after_sequence,
        current.event.sequence - 1,
        "a new identity cannot inherit another item's receipts",
      );
    } finally {
      await recovered.close();
    }
  } finally {
    if (!closed) await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("first item snapshot supplies a durable origin without delta receipts; absent items do not select it", () =>
  fixture(async (app) => {
    const original = accept(app, "Master initial scoped item");
    const i = item({
      source_event_ids: [original.event.event_id],
      source_refs: [original.input.payload],
      revision: 1,
    });
    const record: MemoryItemState = {
      schema_version: 1,
      record_type: "MemoryItemState",
      ...base(i.item_id),
      session_id: app.host.sessionID,
      state: "OPEN",
      item: i,
    };
    app.store.commit([record]);
    const current = accept(app, "Continue scoped item");
    const next = {
      ...i,
      revision: 2,
      source_event_ids: [current.event.event_id],
    };
    app.store.commit([revise(record, { item: next })]);
    assert.equal(app.store.all("MemoryDeltaReceipt").length, 0);
    const selected = createMaintenanceSupplements(
      app.store,
      { ...memory(app), items: [next] },
      [current.message],
      current.message.sequence,
    );
    assert.equal(
      selected.ranges.find((r) => r.reason === "bounded item lineage range")!
        .options.after_sequence,
      original.event.sequence - 1,
    );
    const empty = createMaintenanceSupplements(
      app.store,
      { ...memory(app), items: [] },
      [current.message],
      current.message.sequence,
    );
    assert(
      !empty.ranges.some((r) => r.reason === "bounded item lineage range"),
    );
    // A saved v1 receipt remains an exact frozen read, without live reselection.
    const legacy = structuredClone(selected);
    delete legacy.selection_policy;
    assert.equal(
      readMaintenanceSupplements(app.store, legacy, () => {}).state,
      "COMPLETE",
    );
  }));

test("required missing typed original is unfinished and resumes only after verified bytes are restored", () =>
  fixture(async (app) => {
    const current = accept(app, "current");
    const t = task(app, "required calibration");
    const cs = {
      ...memory(app),
      items: [item({ task_refs: [t.result.task_id] })],
    };
    const state = createMaintenanceSupplements(
      app.store,
      cs,
      [current.message],
      app.store.eventSequence,
    );
    const bytes = app.store.bytes(t.result.detail_ref);
    const location = path.join(app.store.dir, t.result.detail_ref.path);
    fs.unlinkSync(location);
    let saved = state;
    assert.throws(
      () =>
        readMaintenanceSupplements(app.store, state, (s) => {
          saved = structuredClone(s);
        }),
      /SUPPLEMENT_REQUIRED_UNAVAILABLE/,
    );
    assert.notEqual(saved.state, "COMPLETE");
    assert(
      saved.entries.some((e) => e.ref.id === t.event.event_id && !e.complete),
    );
    fs.writeFileSync(location, bytes);
    assert.equal(
      readMaintenanceSupplements(app.store, saved, () => {}).state,
      "COMPLETE",
    );
  }));

test("authority distinguishes authenticated Master, current World, Settings and background; withdrawal and correction revalidate", () =>
  fixture(async (app) => {
    const old = await fact(app, "old limit");
    const corrected = await fact(app, "new limit", old);
    const i = item({ source_event_ids: corrected.evidence_event_ids });
    const raw = accept(app, "Replace old limit with new limit");
    const taskReport = task(app, "Replace old limit with new limit");
    const cs = { ...memory(app), items: [i] };
    const state = readMaintenanceSupplements(
      app.store,
      createMaintenanceSupplements(
        app.store,
        cs,
        [raw.message],
        app.store.eventSequence,
      ),
      () => {},
    );
    const fragments = supplementFragments(app.store, state);
    const authorities = summaryAuthorities(
      app.store,
      [i],
      [raw.message.event_id, taskReport.event.event_id],
      fragments,
    );
    const world = authorities.find((a) => a.ref?.id === corrected.id)!;
    assert(world, "effective committed World has authenticated authority");
    assert(
      !authorities.some(
        (a) => a.id === old.id || a.id === taskReport.event.event_id,
      ),
    );
    const change = {
      item_id: i.item_id,
      constraint: "old limit",
      source_quote: "new limit",
      source_ref: corrected.id,
    };
    const allowed = authorizeConstraint(
      app.store,
      change,
      "retract",
      authorities,
      new Map([[corrected.id, "new limit"]]),
      i,
    );
    assert(allowed);
    assert.equal(
      authorizeConstraint(
        app.store,
        { ...change, constraint: "unrelated rule" },
        "retract",
        authorities,
        new Map([[corrected.id, "new limit"]]),
        i,
      ),
      null,
    );
    const ordinary = authorizeConstraint(
      app.store,
      {
        item_id: i.item_id,
        constraint: "old limit",
        source_quote: "Replace old limit with new limit",
        source_ref: raw.message.event_id,
      },
      "retract",
      authorities,
      new Map([[raw.message.event_id, "Replace old limit with new limit"]]),
      i,
    );
    assert(ordinary);
    assert.equal(
      authorizeConstraint(
        app.store,
        { ...change, source_ref: taskReport.event.event_id },
        "retract",
        authorities,
        new Map([[taskReport.event.event_id, "new limit"]]),
        i,
      ),
      null,
    );
    const settings = summaryAuthorities(app.store, [i], [], [], {
      instructions: { content: "new limit" },
    });
    assert(
      authorizeConstraint(
        app.store,
        { ...change, source_ref: "settings_changes" },
        "retract",
        settings,
        new Map([
          [
            "settings_changes",
            JSON.stringify({ instructions: { content: "new limit" } }),
          ],
        ]),
        i,
      ),
    );
    await fact(app, "newest limit", corrected);
    assert.throws(
      () =>
        revalidateConstraintChanges(app.store, [
          { ...change, authority: allowed },
        ]),
      /AUTHORITY_STALE/,
    );
    assert.throws(
      () => revalidateSupplements(app.store, state),
      /PUBLICATION_STALE/,
    );
    const stale = summaryAuthorities(app.store, [i], old.evidence_event_ids);
    assert.equal(
      stale.length,
      0,
      "superseded original cannot undo a current correction",
    );
  }));

test("independent supplemental segments exceed 64 and resume completed batch without repeating it; optional oversized metadata defers", () =>
  fixture(async (app) => {
    const original = accept(app, "evidence");
    const read = readLogSource(app.store, original.event.event_id);
    const i = item({
      constraints: [],
      source_refs: [app.store.put("item original")],
    });
    const fragments: SupplementFragment[] = Array.from(
      { length: 70 },
      (_, n) =>
        ({
          ref: read.ref!,
          role: "older_original",
          status: "ready",
          reason: "batch fixture",
          required: true,
          item_ids: [i.item_id],
          provenance: "MASTER",
          original_event_ids: [original.event.event_id],
          body_hash: read.body_hash,
          slices: undefined,
          complete: true,
          offset: n,
          end: n + 1,
          text: "fragment " + n,
        }) as SupplementFragment,
    );
    const refs = [app.store.put("raw")];
    const sources = [{ id: original.message.event_id, text: "raw" }];
    const plan = createSummaryPlan({
      model,
      refs,
      items: [i],
      commitments: [],
      sources,
      supplements: fragments,
    });
    assert(plan.chunks.length > 64);
    const optional = {
      ...fragments[0],
      required: false,
      reason: "x".repeat(150000),
    };
    const deferred = createSummaryPlan({
      model,
      refs,
      items: [i],
      commitments: [],
      sources,
      supplements: [optional],
    });
    assert.deepEqual(deferred.deferred_supplements, [original.event.event_id]);
    assert.throws(
      () =>
        createSummaryPlan({
          model,
          refs,
          items: [i],
          commitments: [],
          sources,
          supplements: [{ ...optional, required: true }],
        }),
      /REQUIRED_SUPPLEMENT_CAPACITY_BLOCKED/,
    );
    let checkpoint: SummaryCandidate = { items: [i], completed: 0 };
    let calls = 0;
    const stream: StreamFn = (m) => {
      calls++;
      if (calls === 65) throw Error("SYNTHETIC_BATCH_CRASH");
      return replyStream(
        [{ type: "text", text: JSON.stringify({ items: [i] }) }],
        m,
      );
    };
    const args = {
      store: app.store,
      model,
      stream,
      sessionID: app.host.sessionID,
      loopID: id(),
      consciousnessRevision: 1,
      refs,
      plan,
      commitments: [],
      checkpoint: (c: SummaryCandidate) => {
        checkpoint = structuredClone(c);
      },
    };
    await assert.rejects(
      runSummary({ ...args, candidate: checkpoint }),
      /SYNTHETIC_BATCH_CRASH/,
    );
    assert.equal(checkpoint.completed, 64);
    assert.equal(checkpoint.batch, 1);
    const prior = calls;
    const result = await runSummary({
      ...args,
      generation: 1,
      candidate: checkpoint,
      stream: (m) => {
        calls++;
        return replyStream(
          [{ type: "text", text: JSON.stringify({ items: [i] }) }],
          m,
        );
      },
    });
    assert.equal(calls - prior, plan.chunks.length - 64);
    assert.equal(result.completed, plan.chunks.length);
    assert.equal(
      result.items[0].last_activity_at,
      null,
      "supplements are not item activity",
    );
  }));

test("matching Task or untrusted extra quote cannot retract or add a constraint", () =>
  fixture(async (app) => {
    const i = item();
    const t = task(app, "Replace old limit with new limit");
    const refs = [app.store.put("raw")];
    const plan = createSummaryPlan({
      model,
      refs,
      items: [i],
      commitments: [],
      sources: [
        { id: t.event.event_id, text: "Replace old limit with new limit" },
      ],
      extra: {
        runtime_tasks: [{ summary: "Replace old limit with new limit" }],
      },
      authorities: summaryAuthorities(app.store, [i], [t.event.event_id]),
    });
    await assert.rejects(
      runSummary({
        store: app.store,
        model,
        stream: (m) =>
          replyStream(
            [
              {
                type: "text",
                text: JSON.stringify({
                  items: [{ ...i, constraints: ["new limit"] }],
                  constraint_retractions: [
                    {
                      item_id: i.item_id,
                      constraint: "old limit",
                      source_quote: "Replace old limit with new limit",
                    },
                  ],
                }),
              },
            ],
            m,
          ),
        sessionID: app.host.sessionID,
        loopID: id(),
        consciousnessRevision: 1,
        refs,
        plan,
        commitments: [],
        candidate: { items: [i], completed: 0 },
        checkpoint: () => {},
      }),
      /INVALID_CONSTRAINT_RETRACTION/,
    );
  }));

test("normal maintenance consumes both sources, freezes independent receipts, and publishes raw-only complete-cycle proof", async () => {
  let captured: string[] = [];
  const stream: StreamFn = (m, c, o) => {
    const system = contentText(c.messages[0].content);
    if (system.includes("CONSCIOUSNESS:")) {
      const body = JSON.parse(
        contentText(c.messages.findLast((x) => x.role === "user")!.content),
      );
      captured.push(JSON.stringify(body));
      const prior = body.previous_items as WorkItem[];
      const summary = JSON.stringify(body).includes("KJ-726")
        ? "Master topic; Task reports KJ-726"
        : (prior[0]?.summary ?? "Master topic");
      return replyStream(
        [
          {
            type: "text",
            text: JSON.stringify({
              items: [{ ...(prior[0] ?? item()), summary }],
            }),
          },
        ],
        m,
      );
    }
    return fixtureStream(m, c, o);
  };
  await fixture(async (app) => {
    const old = await fact(app, "cooling retest required");
    const t = task(app, "Task calibration KJ-726");
    const i = item({
      constraints: [],
      source_refs: [app.store.put("item source")],
      source_event_ids: old.evidence_event_ids,
      task_refs: [t.result.task_id],
    });
    // A normally admitted item owns the stable lineage. The fixture modifies
    // only the item catalogue; summary and complete-cycle publication are real.
    app.store.commit([revise(memory(app), { items: [i] })]);
    await app.host.drain();
    app.host.accept("Switch retest to group B");
    await app.host.drain();
    const beforeWorld = app.store
      .all("WorldAssertion")
      .map((f) => [f.id, f.revision]);
    const beforeActivity = memory(app).items[0].last_activity_at;
    await app.host.compact();
    const job = app.store
      .all<CompactionJob>("CompactionJob")
      .findLast((j) => j.mode === "WORKING_MEMORY")!;
    assert.equal(job.state, "COMMITTED", job.validation_errors.join("\n"));
    assert(job.supplement_ref && job.progress_ref);
    const supplements = app.store.read<MaintenanceSupplements>(
      job.supplement_ref,
    );
    const frozen = app.store.read<{
      plan: ReturnType<typeof createSummaryPlan>;
    }>(job.progress_ref);
    assert(
      captured.some(
        (s) => s.includes("supplemental_context") && s.includes("KJ-726"),
      ),
    );
    assert(
      captured.some(
        (s) =>
          s.includes("effective_world") &&
          s.includes("cooling retest required"),
      ),
    );
    assert(
      supplements.entries.some(
        (e) => e.ref.id === t.event.event_id && e.complete,
      ),
    );
    const cycle = app.store
      .all<
        import("../../../src/pi_secretary/src/contracts.ts").MaintenanceCycle
      >("MaintenanceCycle")
      .find((c) => c.owner_id === job.id)!;
    assert.equal(cycle.state, "COMPLETE", cycle.reason ?? "");
    const manifest = app.store.read<{ sources: { id: string }[] }>(
      cycle.source_manifest_ref,
    );
    assert.deepEqual(
      manifest.sources.map((s) => s.id),
      job.source_event_ids,
    );
    assert(!manifest.sources.some((s) => s.id === t.event.event_id));
    assert.equal(
      frozen.plan.source_hash,
      hash(
        JSON.stringify(
          job.source_event_ids.map((eventID) => {
            const l = app.store.eventById(eventID)!;
            return {
              id: l.event_id,
              text: JSON.stringify({
                event_id: l.event_id,
                sequence: l.sequence,
                source_ref: l.payload,
                message: app.store.read(l.payload),
              }),
            };
          }),
        ),
      ),
    );
    assert.deepEqual(
      app.store.all("WorldAssertion").map((f) => [f.id, f.revision]),
      beforeWorld,
    );
    assert.equal(
      memory(app).items.find((v) => v.item_id === i.item_id)!.last_activity_at,
      beforeActivity,
    );
  }, stream);
});

for (const mode of [
  "no_plan",
  "progress",
  "final_candidate",
  "committed_pending",
] as const)
  test(`pre-144 ${mode} owner restores without fabricating supplemental reads or redoing successful stages`, async () => {
    let summaryCalls = 0;
    const stream: StreamFn = (m, c, o) => {
      if (contentText(c.messages[0].content).includes("CONSCIOUSNESS:"))
        summaryCalls++;
      return fixtureStream(m, c, o);
    };
    await fixture(async (app) => {
      app.host.accept("legacy original needing maintenance");
      await app.host.drain();
      const cs = memory(app);
      const delta = app.store
        .events("main.message")
        .filter((e) => e.scope.session_id === app.host.sessionID);
      const { putEvidence } =
        await import("../../../src/pi_secretary/src/evidence.ts");
      const refs = [
        cs.pending_raw_refs[0],
        putEvidence(
          app.store,
          delta.map((e) => app.store.read(e.payload)),
        ),
      ];
      const i = item({ constraints: [], source_refs: refs });
      const plan = createSummaryPlan({
        model,
        refs,
        items: [],
        commitments: [],
        sources: delta.map((e) => ({
          id: e.event_id,
          text: JSON.stringify(app.store.read(e.payload)),
        })),
      });
      const legacy = {
        ...plan,
        version: "bounded-summary-v4",
        supplemental_context: undefined,
        supplement_policy: undefined,
        supplement_hash: undefined,
        authorities: undefined,
      } as unknown as typeof plan;
      legacy.chunks = [legacy.chunks[0], legacy.chunks[0]];
      const job: CompactionJob = {
        schema_version: 1,
        record_type: "CompactionJob",
        ...base(),
        state: mode === "committed_pending" ? "COMMITTED" : "FAILED",
        session_id: app.host.sessionID,
        base_revision: cs.revision,
        source_event_ids: delta.map((e) => e.event_id),
        source_refs: refs,
        candidate_ref:
          mode === "committed_pending"
            ? app.store.put({ items: [i], commitments: [] })
            : null,
        covered_event_ids:
          mode === "committed_pending" ? delta.map((e) => e.event_id) : [],
        validation_errors: ["legacy failure retained"],
        memory_version: 2,
        attempt: 1,
        source_start_sequence: 0,
        source_end_sequence: app.store.events("input.handled").at(-1)!.sequence,
        mode: "WORKING_MEMORY",
        policy_id: "bounded-summary-v4",
        next_attempt_at: null,
        ...(mode === "progress"
          ? {
              progress_ref: app.store.put({
                plan: legacy,
                candidate: { items: [i], completed: 1 },
                commitments: [],
              }),
            }
          : {}),
        ...(mode === "final_candidate"
          ? { final_candidate_ref: app.store.put({ items: [i], completed: 2 }) }
          : {}),
      };
      app.store.commit([job]);
      const { restoreMaintenanceCycles } =
        await import("../../../src/pi_secretary/src/maintenance-recovery.ts");
      restoreMaintenanceCycles(app.store, app.host.sessionID);
      const cycle = app.store
        .all<
          import("../../../src/pi_secretary/src/contracts.ts").MaintenanceCycle
        >("MaintenanceCycle")
        .find((c) => c.owner_id === job.id)!;
      assert(cycle);
      if (mode !== "committed_pending")
        assert.equal(cycle.state, "TERMINAL_FAILED");
      const manifestHash = cycle.source_manifest_ref.sha256;
      if (mode === "committed_pending") await app.host.extractPending();
      else await app.host.compact();
      const final = app.store.get<CompactionJob>("CompactionJob", job.id);
      assert.equal(
        final.state,
        mode === "progress" || mode === "final_candidate"
          ? "STALE"
          : "COMMITTED",
        final.validation_errors.join("\n"),
      );
      if (mode === "no_plan")
        assert(
          final.supplement_ref,
          "only unfinished pre-plan jobs rebuild selection",
        );
      else
        assert.equal(
          final.supplement_ref,
          undefined,
          "old successful stages never claim supplement reading",
        );
      if (mode === "progress")
        assert.equal(
          summaryCalls,
          0,
          "legacy policy is retired without dispatch",
        );
      if (mode === "final_candidate" || mode === "committed_pending")
        assert.equal(summaryCalls, 0);
      const after = app.store.get<
        import("../../../src/pi_secretary/src/contracts.ts").MaintenanceCycle
      >("MaintenanceCycle", cycle.id);
      assert.equal(after.source_manifest_ref.sha256, manifestHash);
      assert.equal(
        after.state,
        mode === "progress" || mode === "final_candidate"
          ? "PENDING"
          : "COMPLETE",
        after.reason ?? "",
      );
      if (mode === "progress" || mode === "final_candidate") {
        assert.equal(after.proof_ref, null);
        assert.match(
          final.validation_errors.at(-1)!,
          /SUMMARY_AUTHORITY_POLICY_REPLAN_REQUIRED/,
        );
        assert.deepEqual(final.progress_ref, job.progress_ref);
        assert.deepEqual(final.final_candidate_ref, job.final_candidate_ref);
      }
    }, stream);
  });

test("inference, Task World, pending, withdrawn and unavailable evidence never enter current authority", () =>
  fixture(async (app) => {
    const source = accept(app, "new limit");
    const t = task(app, "new limit");
    const proposals = [
      {
        source: source.message.event_id,
        claim: "INFERENCE" as const,
        value: "inference limit",
      },
      {
        source: t.event.event_id,
        claim: "THIRD_PARTY_REPORT" as const,
        value: "Task limit",
      },
    ];
    for (const p of proposals) {
      const result = app.world!.propose(
        {
          version: 1,
          batch_id: id(),
          changes: [
            {
              intent: "ASSERT",
              subject: "role:master",
              predicate: "entity.note",
              value: p.value,
              claim_kind: p.claim,
              source_event_ids: [p.source],
            },
          ],
        },
        { session_id: app.host.sessionID, task_id: null, execution_id: null },
      );
      if (result.status === "PENDING") {
        assert(
          !app.store
            .all<WorldAssertion>("WorldAssertion")
            .some((f) => f.value === p.value),
          "pending values have no committed source ref",
        );
        const grant = app.store.get<
          import("../../../src/pi_secretary/src/contracts.ts").AuthorizationRequest
        >("AuthorizationRequest", result.authorization_id!);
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
      } else assert.equal(result.status, "COMMITTED");
    }
    const committed = await fact(app, "valid limit");
    const i = item({ source_event_ids: committed.evidence_event_ids });
    const cs = { ...memory(app), items: [i] };
    const state = readMaintenanceSupplements(
      app.store,
      createMaintenanceSupplements(
        app.store,
        cs,
        [source.message],
        app.store.eventSequence,
      ),
      () => {},
    );
    const fragments = supplementFragments(app.store, state);
    const table = summaryAuthorities(app.store, [i], [], fragments);
    assert(table.some((a) => a.id === committed.id));
    for (const f of app.store
      .all<WorldAssertion>("WorldAssertion")
      .filter((f) => f.source_kind !== "MASTER"))
      assert(!table.some((a) => a.id === f.id));
    assert(
      !table.some(
        (a) => a.id === source.message.event_id && a.kind === "MASTER_WORLD",
      ),
      "an original Master event stays distinct from the inference based on it",
    );
    assert(
      app.store
        .all<WorldAssertion>("WorldAssertion")
        .some((f) => f.source_kind === "MODEL_INFERENCE"),
    );
    assert(
      app.store
        .all<WorldAssertion>("WorldAssertion")
        .some((f) => f.source_kind === "TASK_REPORT"),
    );
    const withdrawal = accept(app, "Retract valid limit");
    const withdrawn = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "RETRACT",
            subject: "role:master",
            predicate: "entity.note",
            target_fact_id: committed.id,
            expected_target_revision: committed.revision,
            claim_kind: "EXPLICIT_RETRACTION",
            source_event_ids: [withdrawal.event.event_id],
          },
        ],
      },
      { session_id: app.host.sessionID, task_id: null, execution_id: null },
    );
    assert.equal(withdrawn.status, "COMMITTED");
    assert(
      !summaryAuthorities(app.store, [i], [], fragments).some(
        (a) => a.id === committed.id,
      ),
    );
    const live = await fact(app, "unavailable limit");
    const event = app.store.eventById(live.evidence_event_ids[0])!;
    const original = app.store.read<Input>(event.payload);
    const bytes = app.store.bytes(original.payload),
      location = path.join(app.store.dir, original.payload.path);
    fs.unlinkSync(location);
    try {
      const read = readWorldSource(app.store, live.id);
      assert.equal(read.current?.constraint_authority, false);
    } finally {
      fs.writeFileSync(location, bytes);
    }
  }));

test("current feedback projection follows authenticated typed original without existing item or query keywords", () =>
  fixture(async (app) => {
    const t = task(app, "CURRENT_DETAIL_ONLY_47");
    const inputID = id();
    const feedback: import("../../../src/pi_secretary/src/contracts.ts").Feedback =
      {
        schema_version: 1,
        record_type: "Feedback",
        ...base(),
        task_id: t.result.task_id,
        execution_id: t.result.execution_id,
        scope_id: t.result.scope_id,
        state: "DELIVERED",
        kind: "RESULT",
        summary: "short projection",
        detail_ref: t.result.detail_ref,
        result_id: t.result.id,
        decision_request_id: null,
        input_id: inputID,
        created_at: now(),
      };
    const scope = {
      session_id: app.host.sessionID,
      task_id: t.result.task_id,
      execution_id: t.result.execution_id,
    };
    const original = app.store.event("feedback.delivered", feedback, scope);
    app.store.commit([feedback], [original]);
    const input: Input = {
      schema_version: 1,
      record_type: "Input",
      ...base(inputID),
      session_id: app.host.sessionID,
      dedupe_key: id(),
      producer: "SCHEDULER",
      state: "ACCEPTED",
      payload: app.store.put("short projection", "text/plain"),
      loop_id: null,
      received_at: now(),
      feedback_id: feedback.id,
    };
    const accepted = app.store.event("input.accepted", input, {
      session_id: app.host.sessionID,
      task_id: null,
      execution_id: null,
    });
    app.store.commit([input], [accepted]);
    const message = app.store.event(
      "main.message",
      inputMessage(app.store, input),
      { session_id: app.host.sessionID, task_id: null, execution_id: null },
    );
    app.store.commit([], [message]);
    const state = readMaintenanceSupplements(
      app.store,
      createMaintenanceSupplements(
        app.store,
        { ...memory(app), items: [] },
        [message],
        app.store.eventSequence,
      ),
      () => {},
    );
    const fragments = supplementFragments(app.store, state);
    assert(
      fragments.some(
        (s) =>
          s.ref.id === original.event_id &&
          s.role === "task_original" &&
          s.text === "CURRENT_DETAIL_ONLY_47",
      ),
    );
    assert.equal(
      summaryAuthorities(app.store, [], [message.event_id], fragments).length,
      0,
    );
  }));

test("a negative correction instruction cannot authorize retraction or revive its explicitly removed rule", () =>
  fixture(async (app) => {
    const original = accept(
      app,
      "Do not remove old limit. No longer require receipts.",
    );
    const i = item();
    const authorities = summaryAuthorities(
      app.store,
      [i],
      [original.message.event_id],
    );
    const visible = new Map([
      [
        original.message.event_id,
        "Do not remove old limit. No longer require receipts.",
      ],
    ]);
    assert.equal(
      authorizeConstraint(
        app.store,
        {
          item_id: i.item_id,
          constraint: "old limit",
          source_quote: "Do not remove old limit.",
          source_ref: original.message.event_id,
        },
        "retract",
        authorities,
        visible,
        i,
      ),
      null,
    );
    assert.equal(
      authorizeConstraint(
        app.store,
        {
          item_id: i.item_id,
          constraint: "require receipts",
          source_quote: "No longer require receipts.",
          source_ref: original.message.event_id,
        },
        "add",
        authorities,
        visible,
        i,
      ),
      null,
    );
  }));

test("new item activity does not invalidate an unchanged older scoped Master constraint", () =>
  fixture(async (app) => {
    const original = accept(app, "cooling retest must be retained");
    const i = item({
      source_event_ids: [original.event.event_id],
      semantic_at: new Date(Date.now() + 1000).toISOString(),
    });
    const authorities = summaryAuthorities(
      app.store,
      [i],
      [original.event.event_id],
    );
    const change = {
      item_id: i.item_id,
      constraint: "cooling retest must be retained",
      source_quote: "cooling retest must be retained",
      source_ref: original.event.event_id,
    };
    assert(
      authorizeConstraint(
        app.store,
        change,
        "add",
        authorities,
        new Map([[original.event.event_id, change.source_quote]]),
        i,
      ),
    );
  }));

test("later background segment cannot erase an already authenticated replacement by omission", () =>
  fixture(async (app) => {
    const original = accept(app, "Replace old limit with new limit");
    const t = task(app, "unrelated Task background");
    const read = readLogSource(app.store, t.event.event_id);
    const refs = [app.store.put("item evidence")];
    const i = item({ source_refs: refs });
    const fragment: SupplementFragment = {
      ref: read.ref!,
      role: "task_original",
      status: "ready",
      reason: "linked background",
      required: false,
      item_ids: [i.item_id],
      provenance: "TASK_REPORT",
      original_event_ids: [t.event.event_id],
      body_hash: read.body_hash,
      complete: true,
      offset: 0,
      end: read.total_length!,
      text: read.body!,
    };
    const plan = createSummaryPlan({
      model,
      refs,
      items: [i],
      commitments: [],
      sources: [
        {
          id: original.message.event_id,
          text: "Replace old limit with new limit",
        },
      ],
      supplements: [fragment],
      authorities: summaryAuthorities(
        app.store,
        [i],
        [original.message.event_id],
        [fragment],
      ),
    });
    let calls = 0;
    const candidate = await runSummary({
      store: app.store,
      model,
      stream: (m) => {
        calls++;
        return replyStream(
          [
            {
              type: "text",
              text: JSON.stringify({
                items: [
                  { ...i, constraints: calls === 1 ? ["new limit"] : [] },
                ],
                ...(calls === 1
                  ? {
                      constraint_retractions: [
                        {
                          item_id: i.item_id,
                          constraint: "old limit",
                          source_quote: "Replace old limit with new limit",
                          source_ref: original.message.event_id,
                        },
                      ],
                      constraint_additions: [
                        {
                          item_id: i.item_id,
                          constraint: "new limit",
                          source_quote: "Replace old limit with new limit",
                          source_ref: original.message.event_id,
                        },
                      ],
                    }
                  : {}),
              }),
            },
          ],
          m,
        );
      },
      sessionID: app.host.sessionID,
      loopID: id(),
      consciousnessRevision: 1,
      refs,
      plan,
      commitments: [],
      candidate: { items: [i], completed: 0 },
      checkpoint: () => {},
    });
    assert.equal(calls, 2);
    assert.deepEqual(candidate.items[0].constraints, ["new limit"]);
  }));
