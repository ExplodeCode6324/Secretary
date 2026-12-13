import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import { withdrawAttachmentInput } from "../../../src/pi_secretary/src/attachment-withdrawal.ts";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { base, id, revise, hash } from "../../../src/pi_secretary/src/store.ts";
import {
  fixtureModel,
  fixtureStream,
} from "../../../src/pi_secretary/src/model.ts";
import type {
  AlignmentFinding,
  AlignmentJob,
  AlignmentSweep,
  AuthorizationRequest,
  Consciousness,
  AttachmentImport,
  MemoryDeltaReceipt,
  WorkItem,
  UserInstructions,
  WorldAssertion,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  alignmentSchedule,
  registerAlignmentDue,
} from "../../../src/pi_secretary/src/memory-alignment-schedule.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import { runAlignment } from "../../../src/pi_secretary/src/memory-alignment.ts";
import {
  AlignmentStale,
  type AlignmentForwardProof,
  type AlignmentContext,
  type AlignmentChanges,
  type AlignmentProposal,
} from "../../../src/pi_secretary/src/memory-alignment-contract.ts";
import { alignmentAuthority as authority } from "../../../src/pi_secretary/src/alignment-authority.ts";
import {
  applyMemoryDelta,
  queryMemoryState,
  type Delta,
} from "../../../src/pi_secretary/src/memory-state.ts";
import {
  readLogSource,
  readWorldSource,
  type SourceRead,
} from "../../../src/pi_secretary/src/memory-sources.ts";
import {
  enqueueExtractions,
  mergeExtraction,
  runExtraction,
} from "../../../src/pi_secretary/src/memory-extraction.ts";
import { canonicalHeader } from "../../../src/pi_secretary/src/context-projection.ts";

type Proposal = AlignmentProposal;
type Finding = AlignmentFinding;
const period = "SECRETARY_ALIGNMENT_PERIOD_SECONDS";
function harness(app: App) {
  const { host, store } = app;
  const { sessionID } = host;
  const scope = { session_id: sessionID, task_id: null, execution_id: null };
  const memory = () =>
    store.get<Consciousness>("Consciousness", host.session.consciousness_id);
  const findings = () => store.all<Finding>("AlignmentFinding");
  const receipts = () => store.all<MemoryDeltaReceipt>("MemoryDeltaReceipt");
  const item = (id: string) => memory().items.find((i) => i.item_id === id)!;
  let ms = Date.parse(alignmentSchedule(store, sessionID).anchor_at!);
  retryRuntime.set(store, { now: () => ms });
  function master(body: string) {
    const input = host.accept(body);
    return store.inputAcceptedEventIDs(input.id)[0];
  }
  function model(
    body: string,
    extra: object = {},
    actor: "HOST" | "MAIN" = "MAIN",
  ) {
    const e = store.event(
      "main.message",
      {
        role: "assistant",
        content: [{ type: "text", text: body }],
        timestamp: Date.now(),
        stopReason: "stop",
        ...extra,
      },
      scope,
      actor,
    );
    store.commit([], [e]);
    return e.event_id;
  }
  function main(text: string, delta: Partial<Delta> = {}) {
    const input = host.accept(text);
    const event = store.inputAcceptedEventIDs(input.id)[0],
      loopID = id();
    store.commit([revise(input, { state: "CLAIMED", loop_id: loopID })]);
    const result = applyMemoryDelta(
      store,
      { sessionID, operationID: id(), loopID },
      {
        target_kind: "item",
        target_revision: 0,
        change: "create",
        source_event_ids: [event],
        source_quote: text,
        interpretation: "Master request",
        text,
        obligation_scope: "report",
        ...delta,
      },
    );
    return result;
  }

  // WP1's real schedule, ownership, journal frames and replay checks. Only the
  // WP2 judgments/coverage are doubles. No model, external service or real time.
  async function segment(
    fn: (ctx: AlignmentContext) => AlignmentChanges,
    reads: SourceRead[],
    f?: Finding,
    proposal?: Proposal,
  ) {
    ms += 10000;
    registerAlignmentDue(store, sessionID);
    await runAlignment(host, async (ctx) => {
      const lane = f ? "forward-check" : "history";
      const sweep: AlignmentSweep = {
        ...base(),
        record_type: "AlignmentSweep",
        schema_version: 1,
        policy_id: ctx.job.policy_id,
        domain: ctx.job.domain,
        genesis: ctx.job.genesis,
        session_id: sessionID,
        state: "COMPLETE",
        generation: (ctx.sweep?.generation ?? 0) + 1,
        config_version: 1,
        journal_sequence: store.sequence,
        journal_digest: store.digest,
        upper_event_sequence: store.eventSequence,
        active_scope_ids: [],
        active_task_ids: [],
        next_lane: "history",
        cursor_ref: store.put({ offset: 1 }),
        holes_ref: null,
        hole_count: 0,
        reviewed_count: 1,
        last_job_id: ctx.job.id,
      };
      ctx.checkpoint({
        lane,
        sweep_id: sweep.id,
        stage: "VALIDATE",
        selection_ref: store.put({
          version: 1,
          lane,
          refs: reads.map((r) => r.ref),
          finding_id: f?.id,
        }),
        candidate_ref: store.put({
          version: 1,
          judged_ids: reads.map((r) => r.ref?.id),
          proposals: proposal ? [proposal] : [],
        }),
        read_ref: store.put({ version: 1, reads }),
      });
      return {
        publish: () => {
          const changes = fn(ctx);
          return { ...changes, records: [sweep, ...(changes.records ?? [])] };
        },
      };
    });
    const schedule = alignmentSchedule(store, sessionID);
    if (schedule.owner_job_id) {
      const job = store.get<AlignmentJob>(
        "AlignmentJob",
        schedule.owner_job_id,
      );
      throw Error(
        job.last_error ??
          store.find<AlignmentJob>("AlignmentJob", job.replaces_id!)
            ?.last_error ??
          "unfinished",
      );
    }
  }

  async function discover(
    p: Proposal,
    read = readLogSource(store, p.source_id),
  ) {
    let next: Finding | undefined;
    await segment(
      (ctx) => {
        next = authority.observe(ctx, p, [read], []);
        if (next)
          assert.equal(authority.observe(ctx, p, [read], [next]), undefined);
        return { state: "NO_CHANGE", records: next ? [next] : [] };
      },
      [read],
      undefined,
      p,
    );
    return next;
  }
  async function check(
    f: Finding,
    disposition: AlignmentForwardProof["disposition"] = "CONFIRMED",
    verify?: (
      ctx: AlignmentContext,
      updated: Finding,
      proof: AlignmentForwardProof,
    ) => void,
  ) {
    await segment(
      (ctx) => {
        const proof: AlignmentForwardProof = {
          version: 1,
          finding_key: f.finding_key,
          dependencies_hash: f.dependencies_ref.sha256,
          from_sequence: f.source_sequence,
          upper_event_sequence: store.eventSequence,
          journal_sequence: store.sequence,
          journal_digest: store.digest,
          coverage_ref: store.put({ fixture: true }),
          disposition,
        };
        const updated = revise(f, {
          forward_ref: store.put(proof),
          forward_upper_sequence: proof.upper_event_sequence,
        });
        verify?.(ctx, updated, proof);
        return authority.prepare(ctx, updated, () => proof);
      },
      [],
      f,
    );
    return store.get<Finding>("AlignmentFinding", f.id);
  }
  async function adopt(p: Proposal, read?: SourceRead) {
    const f = await discover(p, read);
    assert(f, "expected finding");
    assert.equal(
      f.state,
      "PENDING_FORWARD_CHECK",
      JSON.stringify(store.read(f.details_ref)),
    );
    const next = await check(f);
    assert.equal(
      next.state,
      "ADOPTED",
      JSON.stringify(store.read(next.details_ref)),
    );
    return next;
  }
  return {
    app,
    scope,
    host,
    sessionID,
    store,
    model,
    memory,
    master,
    main,
    item,
    discover,
    check,
    adopt,
    findings,
    receipts,
  };
}

async function fixture(fn: (h: ReturnType<typeof harness>) => Promise<void>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue145-wp3-"));
  const prev = process.env[period];
  process.env[period] = "10";
  const model = {
    ...fixtureModel,
    input: ["text", "image"] as ("text" | "image")[],
  };
  const vision = process.env.SECRETARY_VISION_BUDGET_PROFILES;
  process.env.SECRETARY_VISION_BUDGET_PROFILES = JSON.stringify([
    {
      version: 1,
      provider: model.provider,
      api: model.api,
      model: model.id,
      baseUrl: model.baseUrl,
      tokens_per_image: 2048,
      max_side: 4096,
      max_pixels: 4194304,
      source: "Synthetic test",
    },
  ]);
  const app = await App.open(dir, { model, stream: fixtureStream });
  try {
    await fn(harness(app));
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
    if (vision === undefined)
      delete process.env.SECRETARY_VISION_BUDGET_PROFILES;
    else process.env.SECRETARY_VISION_BUDGET_PROFILES = vision;
    if (prev === undefined) delete process.env[period];
    else process.env[period] = prev;
  }
}
const create = (
  source_id: string,
  quote: string,
  extra: Partial<Proposal> = {},
): Proposal => ({
  source_id,
  quote,
  change: "create",
  target_kind: "item",
  scope: "report",
  reason: "verbatim historical request",
  text: quote,
  ...extra,
});
const patch = (
  item: WorkItem,
  source_id: string,
  quote: string,
  value: Proposal["patch"],
): Proposal => ({
  source_id,
  quote,
  change: "field_patch",
  target_kind: "item",
  target_id: item.item_id,
  target_revision: item.revision,
  scope: item.obligation_scope!,
  reason: "exact qualification",
  patch: value,
});

test("historical-only new topic creates once at the original time, leaves ordinary coverage alone and uses a host v2 receipt", () =>
  fixture(async (h) => {
    const text = "Archive only signed reports.";
    const ev = h.master(text);
    const p = create(ev, text, { item: { constraints: [text] } });
    const before = h.memory();
    const first = await h.discover(p);
    assert(first);
    assert.equal(first.state, "PENDING_FORWARD_CHECK");
    assert.deepEqual(h.memory(), before);
    const f = await h.check(first);
    const item = h.item(f.target_id!);
    assert.deepEqual(item.constraints, [text]);
    assert.equal(item.last_activity_at, h.store.eventById(ev)!.occurred_at);
    assert.equal(h.memory().memory_updated_at, item.last_activity_at);
    assert.deepEqual(h.memory().covered_event_ids, before.covered_event_ids);
    assert.equal(
      h.memory().covered_event_sequence,
      before.covered_event_sequence,
    );
    const receipt = h.receipts()[0];
    assert.equal(receipt.actor, "HOST");
    assert.equal(receipt.origin, "ALIGNMENT");
    assert.equal(receipt.alignment_finding_id, f.id);
    assert.equal(receipt.payload_hash, receipt.payload_ref?.sha256);
    assert.equal(
      h.store.read<{ version: string }>(receipt.payload_ref!).version,
      "memory-delta-v2",
    );
    const event = h.store.events("memory.delta.committed").at(-1)!;
    assert.equal(event.actor, "HOST");
    assert.equal(
      h.store.read<{ origin: string }>(event.payload).origin,
      "ALIGNMENT",
    );
    const header = canonicalHeader(h.memory());
    assert.equal(
      await h.discover({ ...p, reason: "rewritten", scope: " REPORT " }),
      undefined,
    );
    assert.equal(h.receipts().length, 1);
    assert.equal(canonicalHeader(h.memory()), header);
    assert.throws(
      () => h.main("unrelated", { source_event_ids: [ev], source_quote: text }),
      /SOURCE_OUTSIDE_ACTIVE_BATCH/,
    );
  }));

for (const phase of ["partial", "waiting"] as const)
  test(
    "old qualifiers and exact pointer preserve " +
      phase +
      " metadata and unrelated activity",
    () =>
      fixture(async (h) => {
        const quote = "Keep signatures.",
          source = h.master(quote);
        const pointer = h.master("Archive legend.");
        const a = h.main("Prepare report");
        h.main("draft finished", {
          change: phase,
          target_id: a.target_id,
          target_revision: 1,
          residual_scope: "appendix",
        });
        const before = h.item(a.target_id);
        const p = patch(before, source, quote, {
          field: "constraints",
          preimage: null,
          value: quote,
        });
        const f = (await h.discover(p))!;
        const unrelated = h.main("Other topic", { obligation_scope: "other" });
        const time = h.memory().memory_updated_at;
        assert.equal((await h.check(f)).state, "ADOPTED");
        const linked = h.item(a.target_id);
        assert.deepEqual(linked.constraints, [quote]);
        await h.adopt(
          patch(linked, pointer, "Archive legend.", {
            field: "source_refs",
            value: null,
            preimage: linked.source_refs,
          }),
        );
        const after = h.item(a.target_id);
        assert.equal(after.revision, 4);
        assert.equal(after.source_refs.length, before.source_refs.length + 2);
        assert.deepEqual(after, {
          ...before,
          revision: 4,
          source_refs: after.source_refs,
          constraints: [quote],
          last_receipt_id: after.last_receipt_id,
          last_operation_id: after.last_operation_id,
        });
        assert.equal(h.memory().memory_updated_at, time);
        assert.equal(h.item(unrelated.target_id).summary, "Other topic");
        assert.equal(
          h.receipts().at(-1)!.semantic_at,
          h.store.eventById(pointer)!.occurred_at,
        );
      }),
  );

test("field preimages, one-claim supersession, indexed decisions, retractions and missing annotations", () =>
  fixture(async (h) => {
    const one = "Do not upload.",
      two = "Keep signature.",
      decision = "Use blue.",
      summary = "Signed report";
    const body = [one, two, decision, summary].join(" ");
    const a = await h.adopt(
      create(h.master(body), body, {
        text: summary,
        item: { constraints: [one, two], decisions: [decision] },
      }),
    );
    const current = () => h.item(a.target_id!);
    const newTitle = "Final report";
    const q = "Use green.",
      replace = h.master(q);
    const stale = await h.discover(
      patch(current(), replace, q, {
        field: "decisions",
        index: 0,
        preimage: "Use red.",
        value: q,
      }),
    );
    assert.equal((await h.check(stale!)).state, "UNRESOLVED");
    assert.deepEqual(current().decisions, [decision]);
    const bad = await h.discover(
      patch(current(), h.master("unrelated"), "missing", {
        field: "summary",
        preimage: summary,
        value: "missing",
      }),
    );
    assert.equal(bad?.state, "UNRESOLVED");
    const raw = "Withdrawal of upload restriction. Keep signature.";
    await h.adopt(
      patch(current(), h.master(raw), raw, {
        field: "constraints",
        index: 0,
        preimage: one,
        value: null,
      }),
    );
    assert.deepEqual(current().constraints, [two]);
    await h.adopt(
      patch(current(), replace, q, {
        field: "decisions",
        index: 0,
        preimage: decision,
        value: q,
      }),
    );
    await h.adopt(
      patch(current(), h.master(newTitle), newTitle, {
        field: "summary",
        preimage: summary,
        value: newTitle,
      }),
    );
    assert.deepEqual(current().decisions, [q]);
    assert.equal(current().summary, newTitle);
    assert.deepEqual(current().constraints, [two]);
    const old = "Temporary exception";
    const f = await h.discover(
      patch(current(), h.master(old), old, {
        field: "summary",
        preimage: newTitle,
        value: old,
      }),
    );
    assert.equal((await h.check(f!, "SUPERSEDED")).state, "SUPERSEDED");
    assert.equal(current().summary, newTitle);
  }));

test("read-only cold pointers, conflicts and stale cursor never change memory or grant authority", () =>
  fixture(async (h) => {
    const before = h.memory();
    for (const change of ["pointer", "conflict"] as const) {
      const body = "Cold archive " + change;
      const finding = await h.discover(
        create(h.master(body), body, { target_kind: "pointer", change }),
      );
      assert.equal(
        finding?.state,
        change === "pointer" ? "POINTER_ONLY" : "UNRESOLVED",
      );
    }
    const sequence = h.store.sequence;
    const page = queryMemoryState(h.store, h.sessionID, {
      view: "alignment_findings",
      limit: 1,
    });
    assert.equal(page.total, 2);
    assert.equal(page.results.length, 1);
    assert(!JSON.stringify(page).includes("Cold archive"));
    assert(page.next_cursor);
    const next = () =>
      queryMemoryState(h.store, h.sessionID, {
        view: "alignment_findings",
        cursor: page.next_cursor!,
      });
    assert.equal(next().results.length, 1);
    assert.equal(h.store.sequence, sequence);
    const text = "Cold other";
    await h.discover(
      create(h.master(text), text, {
        target_kind: "pointer",
        change: "pointer",
      }),
    );
    assert.throws(next, /STALE_CURSOR/);
    assert.deepEqual(h.memory(), before);
  }));

test("MODEL final promise missed by an already merged extraction creates once without touching ordinary keys, jobs or proofs", () =>
  fixture(async (h) => {
    const quote = "I will send the report tomorrow.";
    const source = h.model(quote);
    const { store, sessionID } = h;
    const job = enqueueExtractions({
      store,
      sessionID,
      source: [],
      completeMessages: [{ id: source, text: quote, role: "assistant" }],
    })[0];
    const succeeded = await runExtraction(
      {
        store,
        model: fixtureModel,
        stream: fixtureStream,
        existing: [],
        consciousnessRevision: h.memory().revision,
      },
      job,
    );
    assert.equal(succeeded.state, "SUCCEEDED");
    assert.deepEqual(succeeded.quotes, []);
    mergeExtraction(store, succeeded);
    const ordinary = () => [
      store.all("MemoryExtractionJob"),
      store.all("MaintenanceCycle"),
      store.completedMaintenanceForSource(sessionID, source),
    ];
    const snapshot = structuredClone(ordinary());
    assert.equal(h.memory().commitments?.length, 0);
    const p = create(source, quote, { target_kind: "commitment" });
    const f = await h.adopt(p);
    const c = h.memory().commitments![0];
    assert.equal(c.id, f.target_id);
    assert.equal(c.text, quote);
    assert.equal(c.state, "OPEN");
    assert.equal(c.last_activity_at, store.eventById(source)!.occurred_at);
    assert.deepEqual(c.source_refs, [store.eventById(source)!.payload]);
    assert.equal(c.source_batch, undefined);
    assert.equal(f.provenance, "MODEL");
    assert.equal(
      store.read<{ provenance: string }>(h.receipts()[0].payload_ref!)
        .provenance,
      "MODEL",
    );
    assert.equal(
      await h.discover({ ...p, reason: "different wording" }),
      undefined,
    );
    assert.equal(h.memory().commitments?.length, 1);
    assert.deepEqual(ordinary(), snapshot);
    const newer = h.main("Stop the report", {
      target_kind: "commitment",
      change: "cancel",
      target_id: c.id,
      target_revision: 1,
    });
    assert.equal(newer.state, "CANCELLED");
    assert.equal(await h.discover(p), undefined);
    assert.equal(
      await h.discover({
        ...p,
        change: "conflict",
        target_id: c.id,
        target_revision: 2,
      }),
      undefined,
    );
    assert.deepEqual(h.findings(), [f]);
    const duplicate = await h.discover({ ...p, scope: "different request" });
    assert.equal(duplicate?.state, "UNRESOLVED");
    assert.equal(h.memory().commitments?.length, 1);
    assert.equal(h.memory().commitments?.[0].state, "CANCELLED");
  }));

test("MODEL cannot repair items, World, task linkage or lifecycle, cite intermediates or invent a promise", () =>
  fixture(async (h) => {
    const quote = "I will follow up tomorrow.";
    const source = h.model(quote);
    const proposal = (id: string, text = quote) =>
      create(id, text, { target_kind: "commitment" });
    const p = proposal(source);
    const non = "The report is ready.";
    const example = "Example: I will follow up tomorrow.";
    const condition = "If accepted, I will follow up tomorrow.";
    const service = new ApplicationService(h.app);
    const bytes = await sharp({
      create: { width: 16, height: 16, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer();
    const file = path.join(h.store.dir, "fixture.png"),
      request = id();
    fs.writeFileSync(file, bytes);
    service.command(service.principal, "attachments/import", {
      request_id: request,
      source_path: file,
      expected_sha256: hash(bytes),
      expected_bytes: String(bytes.length),
      name: "fixture.png",
    });
    await service.attachmentImports.settle();
    const attachment = h.store.get<AttachmentImport>(
      "AttachmentImport",
      request,
    );
    const withdrawn = h.host.accept("anchor", id(), "MASTER", [
      attachment.attachment_id!,
    ]);
    withdrawAttachmentInput(h.host, withdrawn.id, id(), withdrawn.revision);
    const withdrawnReply = h.model(quote, {
      secretary_input: { version: 2, input_id: withdrawn.id },
    });
    assert.equal(readLogSource(h.store, withdrawnReply).status, "withdrawn");
    for (const candidate of [
      proposal(h.model(non), non),
      proposal(h.model(example), example),
      proposal(h.model(condition)),
      proposal(h.model(quote, { stopReason: "length" })),
      proposal(h.model(quote, { role: "user" })),
      proposal(
        h.model(quote, {
          content: [
            { type: "text", text: quote },
            { type: "toolCall", name: "x" },
          ],
        }),
      ),
      proposal(h.model(quote, {}, "HOST")),
      proposal(withdrawnReply),
      proposal(source, "I will do something else."),
      create(source, quote),
      { ...p, task_refs: [id()] },
      {
        ...p,
        change: "complete" as const,
        target_id: id(),
        target_revision: 1,
      },
      {
        ...p,
        change: "world" as const,
        target_kind: "world" as const,
        world_change: { intent: "ASSERT" as const },
      },
      { ...p, text: "Please follow up." },
    ])
      assert.equal(
        (await h.discover(candidate))?.state ?? "UNRESOLVED",
        "UNRESOLVED",
      );
    assert.equal(h.receipts().length, 0);
    assert.equal(h.store.all("Operation").length, 0);
    assert.equal(h.store.all("MemoryExtractionJob").length, 0);
    assert.equal(h.memory().commitments?.length ?? 0, 0);
  }));

test("a pending, incomplete, superseded or misbound forward proof cannot create or apply a historical terminal action", () =>
  fixture(async (h) => {
    const body = "Prepare archives.";
    let f = (await h.discover(create(h.master(body), body)))!;
    f = await h.check(f, "PENDING");
    assert.equal(f.state, "PENDING_FORWARD_CHECK");
    h.master("Cancel the archive.");
    f = await h.check(f, "SUPERSEDED");
    assert.equal(f.state, "SUPERSEDED");
    assert.equal(h.memory().items.length, 0);
    const a = h.main("Prepare report");
    for (const change of [
      "cancel",
      "complete",
      "partial",
      "waiting",
    ] as const) {
      const quote = change + " the report, appendix";
      const ev = h.master(quote);
      const pending = await h.discover({
        target_kind: "item",
        target_id: a.target_id,
        target_revision: 1,
        change,
        scope: "report",
        quote,
        source_id: ev,
        reason: "historical resolution",
        residual_scope: ["partial", "waiting"].includes(change)
          ? "appendix"
          : undefined,
      });
      assert.equal(pending?.state, "PENDING_FORWARD_CHECK");
      h.master("Keep the report open.");
      const final = await h.check(
        pending!,
        "SUPERSEDED",
        (ctx, updated, proof) => {
          assert.throws(
            () =>
              authority.prepare(ctx, updated, () => ({
                ...proof,
                disposition: "CONFIRMED",
              })),
            AlignmentStale,
          );
          assert.throws(
            () =>
              authority.prepare(
                ctx,
                { ...updated, target_id: id() },
                () => proof,
              ),
            AlignmentStale,
          );
        },
      );
      assert.equal(final.state, "SUPERSEDED");
      assert.equal(h.item(a.target_id).state, "OPEN");
      assert.equal(h.item(a.target_id).revision, 1);
    }
    assert.equal(h.receipts().length, 1);
  }));

test("history lifecycle retains order, residual, target revision and terminal guards", () =>
  fixture(async (h) => {
    const first = "Cancel report.",
      s = h.master(first);
    const a = h.main("Create report");
    const terminal = (
      change: Proposal["change"],
      source_id: string,
      quote: string,
      target_revision = 1,
    ): Proposal => ({
      target_kind: "item",
      target_id: a.target_id,
      target_revision,
      scope: "report",
      reason: "matching report",
      source_id,
      quote,
      change,
    });
    const old = await h.discover(terminal("cancel", s, first));
    assert.equal((await h.check(old!)).state, "UNRESOLVED");
    const text = "Only appendix remains";
    await h.adopt({
      ...terminal("partial", h.master(text), text),
      residual_scope: "appendix",
    });
    assert.equal(h.item(a.target_id).progress, "PARTIAL");
    const pendingText = "Awaiting signoff";
    await h.adopt({
      ...terminal("waiting", h.master(pendingText), pendingText, 2),
      residual_scope: "signoff",
    });
    assert.equal(h.item(a.target_id).progress, "WAITING");
    const unsafe = "Done except appendix";
    const f = await h.discover({
      ...terminal("complete", h.master(unsafe), unsafe, 3),
      residual_scope: "appendix",
    });
    assert.equal((await h.check(f!)).state, "UNRESOLVED");
    const final = "All report parts finished";
    await h.adopt(terminal("complete", h.master(final), final, 3));
    const additional = "Continue report.";
    const more = await h.discover(
      terminal("progress", h.master(additional), additional, 4),
    );
    assert.equal((await h.check(more!)).state, "UNRESOLVED");
    assert.equal(h.item(a.target_id).state, "COMPLETED");
  }));

const world = (
  source_id: string,
  quote: string,
  extra: Partial<NonNullable<Proposal["world_change"]>> = {},
): Proposal => ({
  source_id,
  quote,
  scope: "tea",
  change: "world",
  target_kind: "world",
  reason: "statement",
  world_change: {
    intent: "ASSERT",
    subject: "role:master",
    predicate: "preference.statement",
    value: quote,
    claim_kind: "DIRECT_STATEMENT",
    ...extra,
  },
});

test("World uses separate #146 admission and immutable receipts, exact Master corrections and retraction", () =>
  fixture(async (h) => {
    const q = "I like green tea.",
      src = h.master(q);
    const before = h.memory();
    const p = world(src, q);
    const f = await h.adopt(p);
    const facts = () => h.store.all<WorldAssertion>("WorldAssertion");
    const fact = facts()[0];
    assert.equal(fact.value, q);
    assert.equal(fact.observed_at, h.store.eventById(src)!.occurred_at);
    assert.equal(fact.valid_from, fact.observed_at);
    assert.equal(
      h.store.read<{ status: string }>(f.world_receipt_ref!).status,
      "COMMITTED",
    );
    assert.equal(await h.discover(p), undefined);
    const correction = "Now I prefer black tea.",
      s = h.master(correction);
    const second = world(s, correction, {
      intent: "CORRECT",
      target_fact_id: fact.id,
      expected_target_revision: fact.revision,
      claim_kind: "EXPLICIT_CORRECTION",
    });
    await h.adopt({
      ...second,
      target_id: fact.id,
      target_revision: fact.revision,
    });
    const active = facts().find((f) => f.status === "LIVE")!;
    assert.equal(active.value, correction);
    assert.equal(active.replaces_id, fact.id);
    const retract = "Remove this preference.";
    const withdrawal = world(h.master(retract), retract, {
      intent: "RETRACT",
      target_fact_id: active.id,
      expected_target_revision: active.revision,
      claim_kind: "EXPLICIT_RETRACTION",
    });
    await h.adopt({
      ...withdrawal,
      target_id: active.id,
      target_revision: active.revision,
    });
    assert.equal(facts().filter((f) => f.status === "LIVE").length, 0);
    assert.equal(h.receipts().length, 0);
    assert.deepEqual(h.memory(), before);
  }));

test("denied World inference retains lineage even after scope normalization, rewording and shifting overlapping quotes", () =>
  fixture(async (h) => {
    const body = "On Monday I tried green tea after lunch.";
    const ev = h.master(body);
    const quote = "Monday I tried green tea";
    const p = world(ev, quote, {
      claim_kind: "INFERENCE",
      value: "likes green tea",
    });
    const pending = (await h.discover(p))!;
    const attempt = await h.check(pending);
    assert.equal(attempt.state, "UNRESOLVED");
    const grant = h.store.all<AuthorizationRequest>("AuthorizationRequest")[0];
    assert.equal(grant.state, "PENDING");
    h.app.authorization.decide({
      schema_version: 1,
      record_type: "ApprovalCommand",
      request_id: id(),
      authorization_id: grant.id,
      expected_revision: grant.revision,
      display_hash: grant.display_hash,
      decision: "REJECT",
    });
    const updated = await h.discover({
      ...p,
      scope: " Tea ",
      reason: "changed paraphrase",
      world_change: { ...p.world_change!, value: "tea preference" },
    });
    assert.equal(updated?.state, "REJECTED");
    assert.equal(updated?.finding_key, pending.finding_key);
    const moved = world(ev, "tried green tea after lunch.", {
      claim_kind: "INFERENCE",
      value: "tea drinker",
    });
    assert.equal(await h.discover(moved), undefined);
    assert.equal(await h.discover(p), undefined);
    assert.equal(h.findings().length, 1);
    assert.equal(h.store.all("AuthorizationRequest").length, 1);
    assert.equal(h.store.all("WorldAssertion").length, 0);
  }));

test("World direct statements cannot bypass cancellation, tampered source IDs or nonexistent evidence", () =>
  fixture(async (h) => {
    const quote = "No coffee.";
    const ev = h.master(quote);
    const p = world(ev, quote);
    const f = await h.discover(p);
    h.master("Withdraw the coffee preference.");
    assert.equal((await h.check(f!, "SUPERSEDED")).state, "SUPERSEDED");
    const ev2 = h.master(quote);
    for (const candidate of [
      world(ev2, quote, { source_event_ids: [ev] }),
      world(h.master(quote), quote, { value: "Coffee only." }),
    ]) {
      const next = await h.discover(candidate);
      assert.equal((await h.check(next!)).state, "UNRESOLVED");
    }
    const fake = await h.discover(world(id(), quote));
    assert.equal(fake?.state, "UNRESOLVED");
    assert.equal(h.store.all("Operation").length, 0);
  }));

test("effective World source authenticates an item patch, retracted World cannot authorize another", () =>
  fixture(async (h) => {
    const a = h.main("Old value");
    const value = "New work value";
    h.app.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            value,
          },
        ],
      },
      h.scope,
    );
    const fact = h.store.all<WorldAssertion>("WorldAssertion")[0];
    const read = readWorldSource(h.store, fact.id);
    const p = patch(h.item(a.target_id), fact.id, value, {
      field: "summary",
      preimage: "Old value",
      value,
    });
    const f = await h.adopt(p, read);
    assert.equal(f.provenance, "MASTER");
    assert.equal(h.item(a.target_id).summary, value);
    assert.equal(h.item(a.target_id).last_activity_at, a.semantic_at);
    assert.equal(
      await h.discover(p, readWorldSource(h.store, fact.id)),
      undefined,
    );
    const second = h.main("Other value", { obligation_scope: "other" });
    await h.adopt(
      patch(h.item(second.target_id), fact.id, value, {
        field: "summary",
        preimage: "Other value",
        value,
      }),
      readWorldSource(h.store, fact.id),
    );
    const all = h.store.all.bind(h.store);
    let scans = 0;
    h.store.all = ((type) => {
      if (type === "WorldAssertion") scans++;
      return all(type);
    }) as typeof h.store.all;
    try {
      const header = canonicalHeader(h.memory(), h.store);
      assert.equal(header.match(/"replacement":"New work value"/g)?.length, 2);
      assert.equal(scans, 1);
    } finally {
      h.store.all = all;
    }
    h.store.commit([
      revise(h.host.session, {
        runtime_settings_hash: hash("recheck before withdrawal"),
      }),
    ]);
    const pending = await h.discover(
      { ...p, target_revision: 2 },
      readWorldSource(h.store, fact.id),
    );
    assert.equal(pending?.state, "PENDING_FORWARD_CHECK");
    h.app.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "RETRACT",
            subject: "role:master",
            predicate: "preference.statement",
            target_fact_id: fact.id,
          },
        ],
      },
      h.scope,
    );
    const retired = await h.discover({ ...p, scope: "different" }, read);
    assert.equal(retired?.state, "UNRESOLVED");
    const rechecked = canonicalHeader(h.memory(), h.store);
    assert.equal(rechecked.match(/RECHECK_SOURCE/g)?.length, 2);
    assert.doesNotMatch(rechecked, /"replacement"/);
    await assert.rejects(h.check(pending!), /ALIGNMENT_SOURCE_STALE/);
    assert.equal(canonicalHeader(h.memory(), h.store), rechecked);
    assert.equal(h.receipts().length, 4);
  }));

test("a target edit or Settings change during checking invalidates only the affected proposal", async () => {
  for (const mode of ["target", "settings"])
    await fixture(async (h) => {
      const a = h.main("Old title");
      const title = "New title";
      const p = patch(h.item(a.target_id), h.master(title), title, {
        field: "summary",
        preimage: "Old title",
        value: title,
      });
      const f = (await h.discover(p))!;
      if (mode === "target")
        h.main("New progress", {
          target_id: a.target_id,
          target_revision: 1,
          change: "progress",
        });
      else
        h.store.commit([
          revise(h.host.session, {
            runtime_settings_hash: hash("settings update"),
          }),
        ]);
      const before = h.memory();
      await assert.rejects(h.check(f), /ALIGNMENT_DEPENDENCY_STALE/);
      assert.equal(
        h.store.all<AlignmentJob>("AlignmentJob").at(-2)!.state,
        "STALE",
      );
      assert.deepEqual(h.memory(), before);
    });
});

for (const change of ["conflict", "field_patch"] as const)
  test("adopted summary survives Main progress and repeated " + change, () =>
    fixture(async (h) => {
      const { target_id } = h.main("Route via East");
      const quote = "Route via West";
      const p = patch(h.item(target_id), h.master(quote), quote, {
        field: "summary",
        preimage: "Route via East",
        value: quote,
      });
      const f = await h.adopt(p);
      h.main("Waiting on dispatch", {
        target_id,
        target_revision: 2,
        change: "waiting",
        residual_scope: "dispatch",
      });
      const header = () => canonicalHeader(h.memory(), h.store);
      const before = header();
      assert.match(before, /"replacement":"Route via West"/);
      const next = await h.discover({
        ...p,
        target_revision: 3,
        change,
        patch: change === "field_patch" ? p.patch : undefined,
        reason: "Repeated observation",
      });
      if (next?.state === "PENDING_FORWARD_CHECK") await h.check(next);
      assert.equal(h.findings()[0].state, "ADOPTED");
      assert.deepEqual(h.findings(), [f]);
      assert.equal(header(), before);
      assert.equal(h.receipts().length, 3);
      // Neither omitted nor newly suggested target IDs can redirect the claim.
      for (const other of [undefined, id()])
        assert.equal(
          await h.discover({
            ...p,
            change: "conflict",
            patch: undefined,
            target_id: other,
          }),
          undefined,
        );
      assert.deepEqual(h.findings(), [f]);
      assert.equal(header(), before);
    }),
  );

test("adopted removal, moved list entry, source pointer and lifecycle survive independent updates", () =>
  fixture(async (h) => {
    const source = "Report. Remove me. Keep me.";
    const created = await h.adopt(
      create(h.master(source), source, {
        text: "Report.",
        item: { constraints: ["Remove me.", "Keep me."] },
      }),
    );
    const current = () => h.item(created.target_id!);
    const add = "Keep encrypted.";
    const append = patch(current(), h.master(add), add, {
      field: "constraints",
      preimage: null,
      value: add,
    });
    await h.adopt(append);
    const remove = "Withdraw the first restriction.";
    const deletion = patch(current(), h.master(remove), remove, {
      field: "constraints",
      index: 0,
      preimage: "Remove me.",
      value: null,
    });
    await h.adopt(deletion);
    const waiting = "Await the signature.";
    const lifecycle: Proposal = {
      ...append,
      patch: undefined,
      target_revision: current().revision,
      source_id: h.master(waiting),
      quote: waiting,
      change: "waiting",
      residual_scope: "signature",
    };
    await h.adopt(lifecycle);
    const link = "Archive reference";
    const pointer = patch(current(), h.master(link), link, {
      field: "source_refs",
      preimage: current().source_refs,
      value: null,
    });
    await h.adopt(pointer);
    const decision = "Print once.";
    await h.adopt(
      patch(current(), h.master(decision), decision, {
        field: "decisions",
        preimage: null,
        value: decision,
      }),
    );
    const original = h.findings();
    const header = canonicalHeader(h.memory(), h.store);
    for (const p of [append, deletion, lifecycle, pointer])
      assert.equal(
        await h.discover({ ...p, target_revision: current().revision }),
        undefined,
      );
    assert.deepEqual(h.findings(), original);
    assert.equal(canonicalHeader(h.memory(), h.store), header);
    assert.deepEqual(current().constraints, ["Keep me.", add]);
    // The created target still exists, but the original restriction is gone.
    // A proposed restoration must face a new forward review.
    const recheck = await h.discover(
      patch(current(), created.source_refs[0].id, source, {
        field: "constraints",
        preimage: null,
        value: "Remove me.",
      }),
    );
    assert.equal(recheck?.id, created.id);
    assert.equal(recheck?.mutation_receipt_id, created.mutation_receipt_id);
    assert.equal((await h.check(recheck!, "SUPERSEDED")).state, "SUPERSEDED");
    assert.equal(h.receipts().length, 6);
    assert.deepEqual(current().constraints, ["Keep me.", add]);
  }));

for (const change of ["conflict", "field_patch"] as const)
  test(
    "a linked task execution cannot undo an adopted field through " + change,
    () =>
      fixture(async (h) => {
        const task = h.app.scheduler.propose(
          "Prepare report",
          id(),
          h.sessionID,
          {
            acceptance: ["report evidence"],
          },
        );
        const { target_id } = h.main("Report", { task_refs: [task.id] });
        const quote = "Print on plain paper.";
        const p = patch(h.item(target_id), h.master(quote), quote, {
          field: "constraints",
          preimage: null,
          value: quote,
        });
        const original = await h.adopt(p);
        const before = h.store.all("Execution");
        h.app.scheduler.tick();
        await h.app.scheduler.idle();
        assert.notDeepEqual(h.store.all("Execution"), before);
        const header = canonicalHeader(h.memory(), h.store);
        const next = await h.discover({
          ...p,
          change,
          target_revision: 2,
          patch: change === "field_patch" ? p.patch : undefined,
        });
        if (next?.state === "PENDING_FORWARD_CHECK") await h.check(next);
        assert.equal(h.findings()[0].state, "ADOPTED");
        assert.deepEqual(h.findings(), [original]);
        assert.equal(canonicalHeader(h.memory(), h.store), header);
        assert.equal(h.receipts().length, 2);
      }),
  );

for (const change of ["conflict", "confirmed", "pending"] as const)
  test("Settings change keeps an effective correction during " + change, () =>
    fixture(async (h) => {
      const { target_id } = h.main("Old title");
      const quote = "Current title";
      const p = patch(h.item(target_id), h.master(quote), quote, {
        field: "summary",
        preimage: "Old title",
        value: quote,
      });
      const f = await h.adopt(p);
      const header = () => canonicalHeader(h.memory(), h.store);
      const before = header();
      const settings = h.store.all<UserInstructions>("UserInstructions")[0];
      h.store.commit([
        revise(settings, {
          content: "Use short answers.",
          updated_by: "MASTER_UI",
        }),
      ]);
      if (change === "conflict") {
        for (const kind of ["conflict", "pointer"] as const) {
          const other = await h.discover({
            ...p,
            change: kind,
            patch: undefined,
            target_revision: 2,
          });
          assert.equal(other?.state ?? h.findings()[0].state, "ADOPTED");
        }
        assert.deepEqual(h.findings(), [f]);
      } else {
        let resumed = (await h.discover({ ...p, target_revision: 2 }))!;
        assert.equal(resumed.state, "PENDING_FORWARD_CHECK");
        if (change === "pending") {
          assert.equal(header(), before);
          resumed = await h.check(resumed, "PENDING");
          assert.equal(header(), before);
          assert.equal(
            await h.discover({ ...p, change: "conflict", patch: undefined }),
            undefined,
          );
          assert.equal(header(), before);
        }
        const confirmed = await h.check(resumed);
        assert.equal(confirmed.state, "ADOPTED");
        assert.equal(confirmed.mutation_receipt_id, f.mutation_receipt_id);
        assert.notEqual(confirmed.forward_ref!.sha256, f.forward_ref!.sha256);
        assert.equal(await h.discover({ ...p, target_revision: 2 }), undefined);
      }
      assert.equal(header(), before);
      assert.equal(h.receipts().length, 2);
    }),
  );

test("an uncertain or stale recheck cannot retire a supported correction or permit an earlier reversal", () =>
  fixture(async (h) => {
    const old = "Use draft";
    const earlier = h.master(old);
    const { target_id } = h.main(old);
    const quote = "Use final";
    const p = patch(h.item(target_id), h.master(quote), quote, {
      field: "summary",
      preimage: old,
      value: quote,
    });
    const applied = await h.adopt(p);
    const header = canonicalHeader(h.memory(), h.store);
    const refresh = (label: string) =>
      h.store.commit([
        revise(h.host.session, { runtime_settings_hash: hash(label) }),
      ]);
    refresh("first");
    const next = { ...p, target_revision: 2 };
    const attempt = (await h.discover(next))!;
    const uncertain = await h.check(attempt, "UNRESOLVED");
    assert.equal(uncertain.state, "UNRESOLVED");
    assert.equal(uncertain.mutation_receipt_id, applied.mutation_receipt_id);
    assert.equal(canonicalHeader(h.memory(), h.store), header);
    refresh("second");
    const pending = (await h.discover(next))!;
    const reverse = await h.discover(
      patch(h.item(target_id), earlier, old, {
        field: "summary",
        preimage: quote,
        value: old,
      }),
    );
    const blocked = await h.check(reverse!);
    assert.equal(
      h.store.read<{ reason: string }>(blocked.details_ref).reason,
      "MEMORY_SUPERSEDED_FIELD",
    );
    refresh("third");
    await assert.rejects(
      h.check(pending, "SUPERSEDED"),
      /ALIGNMENT_DEPENDENCY_STALE/,
    );
    assert.equal(canonicalHeader(h.memory(), h.store), header);
    assert.equal(h.receipts().length, 2);
  }));

test("a changed Settings dependency can supersede an adopted finding without losing its historical receipt", () =>
  fixture(async (h) => {
    const { target_id } = h.main("Report");
    const quote = "Use plain paper.";
    const p = patch(h.item(target_id), h.master(quote), quote, {
      field: "constraints",
      preimage: null,
      value: quote,
    });
    const adopted = await h.adopt(p);
    h.store.commit([
      revise(h.host.session, { runtime_settings_hash: hash("new policy") }),
    ]);
    const renewed = (await h.discover({ ...p, target_revision: 2 }))!;
    assert.equal(renewed.state, "PENDING_FORWARD_CHECK");
    assert.equal(renewed.id, adopted.id);
    assert.equal(renewed.forward_ref, null);
    assert.equal(renewed.mutation_receipt_id, adopted.mutation_receipt_id);
    const superseded = await h.check(renewed, "SUPERSEDED");
    assert.equal(superseded.state, "SUPERSEDED");
    assert.equal(superseded.mutation_receipt_id, adopted.mutation_receipt_id);
    assert.doesNotMatch(
      canonicalHeader(h.memory(), h.store),
      /field_corrections/,
    );
    assert.equal(h.receipts().length, 2);
  }));

test("an adopted qualifier later lost to ordinary presentation reopens the same finding without copying the obligation", () =>
  fixture(async (h) => {
    const a = h.main("Keep the report");
    const quote = "Never upload the draft.";
    const event = h.master(quote);
    const proposal = () =>
      patch(h.item(a.target_id), event, quote, {
        field: "constraints",
        preimage: null,
        value: quote,
      });
    const f = await h.adopt(proposal());
    const row = h.store.get<
      import("../../../src/pi_secretary/src/contracts.ts").MemoryItemState
    >("MemoryItemState", a.target_id);
    const loss = {
      ...row.item,
      revision: row.item.revision! + 1,
      constraints: [],
    };
    h.store.commit([
      revise(row, { item: loss }),
      revise(h.memory(), { items: [loss] }),
    ]); // diagnostic loss fixture
    const renewed = await h.discover(proposal());
    assert.equal(renewed?.id, f.id);
    assert.equal(renewed?.forward_ref, null);
    assert.equal(renewed?.mutation_receipt_id, f.mutation_receipt_id);
    const restored = await h.check(renewed!);
    assert.equal(restored.state, "ADOPTED");
    assert.notEqual(restored.mutation_receipt_id, f.mutation_receipt_id);
    assert.notEqual(restored.forward_ref!.sha256, f.forward_ref!.sha256);
    assert.deepEqual(h.item(a.target_id).constraints, [quote]);
    assert.equal(h.memory().items.length, 1);
    assert.equal(h.findings().length, 1);
  }));

test("typed Task result and delivered report cannot create an obligation or discharge another task, progress does not change Task", () =>
  fixture(async (h) => {
    const task = h.app.scheduler.propose("Prepare report", id(), h.sessionID, {
      acceptance: ["report evidence"],
    });
    const target = h.main("Prepare report", { task_refs: [task.id] });
    const other = h.main("Review budget", { obligation_scope: "budget" });
    h.app.scheduler.tick();
    await h.app.scheduler.idle();
    h.host.deliverFeedback();
    const finished = h.store.events("execution.finished").at(-1)!;
    const delivered = h.store.events("feedback.delivered").at(-1)!;
    const evidence = readLogSource(h.store, finished.event_id);
    assert.equal(evidence.provenance, "TASK_REPORT");
    const before = structuredClone([
      h.store.all("TaskPlan"),
      h.store.all("Execution"),
      h.store.all("TaskResult"),
    ]);
    const invalid = await h.discover(
      create(finished.event_id, evidence.summary!),
    );
    assert.equal(invalid?.state, "UNRESOLVED");
    const p: Proposal = {
      target_kind: "item",
      target_id: other.target_id,
      target_revision: 1,
      change: "complete",
      quote: evidence.summary!,
      source_id: finished.event_id,
      scope: "budget",
      reason: "task result",
    };
    const mismatched = await h.discover(p);
    assert.equal((await h.check(mismatched!)).state, "UNRESOLVED");
    const report = readLogSource(h.store, delivered.event_id);
    const f = await h.adopt({
      ...p,
      target_id: target.target_id,
      scope: "report",
      source_id: delivered.event_id,
      quote: report.summary!,
      change: "progress",
    });
    assert.equal(f.provenance, "TASK_REPORT");
    assert.equal(h.item(other.target_id).state, "OPEN");
    assert.deepEqual(
      [
        h.store.all("TaskPlan"),
        h.store.all("Execution"),
        h.store.all("TaskResult"),
      ],
      before,
    );
    const proposal = world(delivered.event_id, report.summary!, {
      claim_kind: "THIRD_PARTY_REPORT",
      value: "estimated progress",
    });
    const pending = await h.check((await h.discover(proposal))!);
    assert.equal(pending.state, "UNRESOLVED");
    assert.equal(h.store.all("WorldAssertion").length, 0);
    assert.equal(h.store.all("AuthorizationRequest").length, 1);
  }));

test("a last-moment keep instruction invalidates a formerly complete proof before cancellation", () =>
  fixture(async (h) => {
    const a = h.main("Prepare the report");
    const text = "Cancel report.";
    const f = await h.discover({
      source_id: h.master(text),
      quote: text,
      change: "cancel",
      target_kind: "item",
      target_id: a.target_id,
      target_revision: 1,
      scope: "report",
      reason: "old cancellation",
    });
    await assert.rejects(
      h.check(f!, "CONFIRMED", () => {
        h.master("Keep the report.");
      }),
      /ALIGNMENT_FORWARD_PROOF_STALE/,
    );
    assert.equal(h.item(a.target_id).state, "OPEN");
    assert.equal(h.receipts().length, 1);
    assert.equal(h.findings()[0].state, "PENDING_FORWARD_CHECK");
  }));

test("an effective World fact already recorded by Main is not asserted twice", () =>
  fixture(async (h) => {
    const text = "Tea only.",
      source = h.master(text);
    const p = world(source, text);
    h.app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [{ ...p.world_change!, source_event_ids: [source] }],
      },
      h.scope,
    );
    const f = await h.discover(p);
    assert.equal((await h.check(f!)).state, "NO_CHANGE");
    assert.equal(h.store.all("WorldAssertion").length, 1);
    assert.equal(h.store.all("Operation").length, 1);
  }));

test("HOST progress with alignment origin cannot use the Main Task projection refinement exception", () =>
  fixture(async (h) => {
    const task = h.app.scheduler.propose("Prepare report", id(), h.sessionID, {
      acceptance: ["report evidence"],
    });
    const target = h.main("Prepare report", { task_refs: [task.id] });
    h.app.scheduler.tick();
    await h.app.scheduler.idle();
    h.host.deliverFeedback();
    const { projectTaskMemory } =
      await import("../../../src/pi_secretary/src/memory-state.ts");
    projectTaskMemory(h.store, h.sessionID);
    const row = h.item(target.target_id);
    const receipt = h.store.get<MemoryDeltaReceipt>(
      "MemoryDeltaReceipt",
      row.last_receipt_id!,
    );
    assert.equal(receipt.actor, "HOST");
    assert.equal(receipt.change, "progress");
    const event = h.store.eventById(receipt.source_event_ids[0])!;
    const source = h.store.read<
      import("../../../src/pi_secretary/src/contracts.ts").Input
    >(event.payload);
    const input = h.store.get<typeof source>("Input", source.id);
    const loopID = id();
    h.store.commit([revise(input, { state: "CLAIMED", loop_id: loopID })]);
    const summary = h.store.read<{ summary: string }>(
      h.store.events("feedback.delivered").at(-1)!.payload,
    ).summary;
    const apply = () =>
      applyMemoryDelta(
        h.store,
        { sessionID: h.sessionID, loopID, operationID: id() },
        {
          target_kind: "item",
          target_id: row.item_id,
          target_revision: row.revision!,
          change: "progress",
          source_event_ids: receipt.source_event_ids,
          source_quote: summary,
          interpretation: "received",
          obligation_scope: "report",
        },
      );
    // Fault injection isolates the one discriminator, keeping ID, quote,
    // sequence, linkage, revision, source set and actor identical.
    const altered = revise(receipt, { origin: "ALIGNMENT" });
    assert.throws(
      () => h.store.commit([altered]),
      /ALIGNMENT_DELTA_NOT_ATOMIC/,
    );
    const find = h.store.find.bind(h.store);
    h.store.find = ((type, key) =>
      type === "MemoryDeltaReceipt" && key === receipt.id
        ? { ...receipt, origin: "ALIGNMENT" }
        : find(type, key)) as typeof h.store.find;
    try {
      assert.throws(apply, /MEMORY_STALE_SOURCE/);
    } finally {
      h.store.find = find;
    }
    assert.equal(apply().revision, row.revision! + 1);
  }));

test("after the World operation commits, losing its alignment receipt frame never duplicates the effect", () =>
  fixture(async (h) => {
    const quote = "I prefer green tea.";
    const f = (await h.discover(world(h.master(quote), quote)))!;
    const commit = h.store.commit.bind(h.store);
    h.store.commit = ((rows, ...args) => {
      if (
        rows.some(
          (r) => r.record_type === "AlignmentFinding" && r.world_receipt_ref,
        )
      )
        throw Error("INJECTED_AFTER_WORLD");
      return commit(rows, ...args);
    }) as typeof h.store.commit;
    await assert.rejects(h.check(f), /INJECTED_AFTER_WORLD/);
    h.store.commit = commit;
    assert.equal(h.store.all("Operation").length, 1);
    assert.equal(h.store.all("WorldAssertion").length, 1);
    assert.equal(h.findings()[0].state, "PENDING_FORWARD_CHECK");
    const job = h.store.get<AlignmentJob>(
      "AlignmentJob",
      alignmentSchedule(h.store, h.sessionID).owner_job_id!,
    );
    assert.equal(job.state, "FAILED");
    assert(job.next_attempt_at);
    const due = Date.parse(job.next_attempt_at);
    retryRuntime.set(h.store, { now: () => due });
    const recovered = await h.check(f);
    assert.equal(recovered.state, "ADOPTED");
    assert(recovered.world_receipt_ref);
    assert.equal(h.store.all("Operation").length, 1);
    assert.equal(h.store.all("WorldAssertion").length, 1);
  }));

test("a prior Main denial cannot be upgraded by relabeling the same source and value as direct", () =>
  fixture(async (h) => {
    const text = "Green tea.",
      source = h.master(text);
    const p = world(source, text);
    const view = h.app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            ...p.world_change!,
            claim_kind: "INFERENCE",
            source_event_ids: [source],
          },
        ],
      },
      h.scope,
    );
    const grant = h.store.get<AuthorizationRequest>(
      "AuthorizationRequest",
      view.authorization_id!,
    );
    h.app.authorization.decide({
      schema_version: 1,
      record_type: "ApprovalCommand",
      request_id: id(),
      authorization_id: grant.id,
      expected_revision: grant.revision,
      display_hash: grant.display_hash,
      decision: "REJECT",
    });
    const f = await h.discover(p);
    assert.equal((await h.check(f!)).state, "REJECTED");
    assert.equal(h.store.all("WorldAssertion").length, 0);
    assert.equal(h.store.all("Operation").length, 1);
    assert.equal(h.store.all("AuthorizationRequest").length, 1);
  }));

test("one superseded World claim does not suppress a separate Master constraint from the same original", () =>
  fixture(async (h) => {
    const constraint = "Never schedule Friday meetings.";
    const first = "I prefer green tea.";
    const original = h.master(first + " " + constraint);
    h.app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            ...world(original, first).world_change!,
            source_event_ids: [original],
          },
        ],
      },
      h.scope,
    );
    const old = h.store.all<WorldAssertion>("WorldAssertion")[0];
    const latest = "I now prefer black tea.";
    h.app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            ...world("", latest).world_change!,
            intent: "CORRECT",
            claim_kind: "EXPLICIT_CORRECTION",
            target_fact_id: old.id,
            expected_target_revision: old.revision,
            source_event_ids: [h.master(latest)],
          },
        ],
      },
      h.scope,
    );
    const outdated = (await h.discover(world(original, first)))!;
    assert.equal((await h.check(outdated, "SUPERSEDED")).state, "SUPERSEDED");
    const f = await h.adopt(
      create(original, constraint, {
        scope: "meetings",
        item: { constraints: [constraint] },
      }),
    );
    assert.deepEqual(h.item(f.target_id!).constraints, [constraint]);
    assert.deepEqual(
      h.store
        .all<WorldAssertion>("WorldAssertion")
        .filter((f) => f.status === "LIVE")
        .map((f) => f.value),
      [latest],
    );
  }));
