import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import sharp from "sharp";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import { attachmentDigest } from "../../../src/pi_secretary/src/attachment-form.ts";
import type {
  Attachment,
  AttachmentImport,
} from "../../../src/pi_secretary/src/contracts.ts";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  base,
  hash,
  id,
  now,
  revise,
} from "../../../src/pi_secretary/src/store.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import { runAlignment } from "../../../src/pi_secretary/src/memory-alignment.ts";
import {
  registerAlignmentDue,
  alignmentSchedule,
} from "../../../src/pi_secretary/src/memory-alignment-schedule.ts";
import { reviewAlignmentSegment } from "../../../src/pi_secretary/src/alignment-review.ts";
import { stableID } from "../../../src/pi_secretary/src/execution-utils.ts";
import { inputMessage } from "../../../src/pi_secretary/src/input-projection.ts";
import {
  readSourceRange,
  type SourceRef,
} from "../../../src/pi_secretary/src/memory-sources.ts";
import {
  AlignmentStale,
  type AlignmentAuthority,
  type AlignmentForwardProof,
  type AlignmentProposal,
  type AlignmentReads,
  type AlignmentSelection,
  type AlignmentJudgment,
} from "../../../src/pi_secretary/src/memory-alignment-contract.ts";
import type {
  AlignmentFinding,
  AlignmentJob,
  AlignmentSweep,
  Consciousness,
  Input,
  TaskResult,
  Notification,
  WorkItem,
  WorkScope,
} from "../../../src/pi_secretary/src/contracts.ts";

type Packet = {
  lane: AlignmentJob["lane"];
  focus?: string;
  proposal?: AlignmentProposal;
  ledger: { id: string; constraints: string[] }[];
  offered_ids?: string[];
  sources: {
    body: string;
    key: string;
    ref: SourceRef;
    provenance: string;
    event_type?: string;
    offset: number;
    total_length: number;
  }[];
};
const make = (
  p: Packet,
  needle: string,
  change: AlignmentProposal["change"] = "create",
): AlignmentProposal[] => {
  const r = p.sources.find((s) => s.body.includes(needle));
  return r && !p.proposal
    ? [
        {
          change,
          quote: needle,
          text: needle,
          scope: needle,
          reason: "fixture",
          target_kind: "item",
          source_id: r.key,
        },
      ]
    : [];
};
class Harness {
  app!: App;
  calls: Packet[] = [];
  prepared: AlignmentForwardProof[] = [];
  proposals: (p: Packet) => AlignmentProposal[] = () => [];
  assess: (source: Packet["sources"][number], p: Packet) => string = () =>
    "clear";
  request: (p: Packet) => string[] = () => [];
  invalid = false;
  clock = 0;
  beforePublish?: (j: AlignmentJob) => void;
  crashAfterCandidate = false;
  stale = false;
  constructor(readonly dir: string) {}
  get store() {
    return this.app.store;
  }
  get scope() {
    return {
      session_id: this.app.host.sessionID,
      task_id: null,
      execution_id: null,
    };
  }
  get schedule() {
    return alignmentSchedule(this.store, this.scope.session_id);
  }
  get sweep() {
    return this.store.get<AlignmentSweep>(
      "AlignmentSweep",
      this.schedule.sweep_id!,
    );
  }
  get findings() {
    return this.store.all<AlignmentFinding>("AlignmentFinding");
  }
  get memory() {
    return this.store.get<Consciousness>(
      "Consciousness",
      this.app.host.session.consciousness_id,
    );
  }
  get jobs() {
    return this.store.all<AlignmentJob>("AlignmentJob");
  }
  get reads() {
    return this.jobs
      .filter((j) => j.publication_ref && j.read_ref)
      .flatMap((j) => this.store.read<AlignmentReads>(j.read_ref!).reads);
  }
  async open() {
    await this.app?.close();
    const stream: StreamFn = (model, c, o) => {
      if (contentText(c.messages[0].content).includes("TASK_EXECUTOR"))
        return fixtureStream(model, c, o);
      assert.equal(c.messages.length, 2);
      assert.equal(c.messages[0].role, "system");
      const user = c.messages[1];
      assert(user.role === "user");
      const p: Packet = JSON.parse(contentText(user.content));
      this.calls.push(p);
      const out = {
        assessments: p.sources.map((s) => ({
          id: s.key,
          reason: "fixture",
          verdict: this.assess(s, p),
        })),
        proposals: this.proposals(p),
        requested_ids: this.request(p),
      };
      return replyStream(
        [
          {
            type: "text",
            text: this.invalid ? "invalid JSON" : JSON.stringify(out),
          },
        ],
        model,
      );
    };
    this.app = await App.open(this.dir, { model: fixtureModel, stream });
    this.clock = Date.parse(this.schedule.next_due_at!);
    retryRuntime.set(this.store, { now: () => this.clock });
  }
  async withdrawal() {
    const bytes = await sharp({
      create: { width: 1, height: 1, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();
    const file = path.join(this.dir, "fixture.png"),
      request = id();
    fs.writeFileSync(file, bytes);
    const service = new ApplicationService(this.app);
    service.command(service.principal, "attachments/import", {
      request_id: request,
      source_path: file,
      expected_sha256: hash(bytes),
      expected_bytes: String(bytes.length),
      name: "fixture.png",
    });
    await service.attachmentImports.settle();
    const imported = this.store.get<AttachmentImport>(
      "AttachmentImport",
      request,
    );
    const a = this.store.get<Attachment>("Attachment", imported.attachment_id);
    const { input } = this.input("removed", "ACCEPTED", [
      {
        attachment_id: a.id,
        import_request_id: request,
        name: a.name,
        content: a.content,
        width: a.width,
        height: a.height,
      },
    ]);
    const withdrawn = revise(input, {
      state: "WITHDRAWN" as const,
      withdrawal: {
        request_id: id(),
        at: now(),
        reason: "OWNER_WITHDRAWN" as const,
      },
    });
    this.store.commit(
      [withdrawn],
      [this.store.event("input.withdrawn", withdrawn, this.scope)],
    );
  }
  input(
    text: string,
    state: Input["state"] = "HANDLED",
    attachments?: Input["attachments"],
  ) {
    const input: Input = {
      ...base(),
      schema_version: 1,
      record_type: "Input",
      session_id: this.scope.session_id,
      dedupe_key: id(),
      producer: "MASTER",
      state,
      payload: this.store.put(text, "text/plain"),
      loop_id: null,
      received_at: now(),
      feedback_id: null,
    };
    if (attachments) {
      input.attachments = attachments;
      input.content_digest = attachmentDigest(input);
    }
    const event = this.store.event(
      "input.accepted",
      input,
      this.scope,
      "MASTER_UI",
    );
    this.store.commit([input], [event]);
    return { input, event };
  }
  item(source: string, summary: string) {
    const item: WorkItem = {
      item_id: id(),
      summary,
      state: "OPEN",
      revision: 1,
      tier: "ACTIVE",
      constraints: [],
      goals: [],
      decisions: [],
      open_questions: [],
      unfulfilled_commitments: [],
      task_refs: [],
      source_event_ids: [source],
      source_refs: [this.store.eventById(source)!.payload],
      last_activity_at: now(),
      pending_owner: null,
    };
    this.store.commit([
      revise(this.memory, { items: [...this.memory.items, item] }),
    ]);
    return item;
  }
  world(value: string) {
    this.app.world!.ownerChange(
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
      this.scope,
    );
  }
  authority: AlignmentAuthority = {
    observe: (ctx, p, sources, pending) => {
      const r = sources.find((s) => s.ref?.id === p.source_id)!;
      assert(r.body?.includes(p.quote));
      const key = hash(p.quote);
      const fid = stableID("test:" + key);
      if (
        pending.some((f) => f.id === fid) ||
        this.store.find("AlignmentFinding", fid)
      )
        return;
      return {
        ...base(fid),
        schema_version: 1,
        record_type: "AlignmentFinding",
        policy_id: ctx.job.policy_id,
        session_id: ctx.sessionID,
        domain: ctx.job.domain,
        genesis: ctx.job.genesis,
        state: "PENDING_FORWARD_CHECK",
        job_id: ctx.job.id,
        sweep_id: ctx.job.sweep_id!,
        finding_key: key,
        source_refs: [r.ref!],
        source_sequence: r.log_sequence!,
        quote_hash: key,
        provenance: r.provenance!,
        target_kind: p.target_kind,
        target_id: p.target_id ?? null,
        target_revision: null,
        scope: p.scope,
        details_ref: this.store.put({
          version: 1,
          proposal: p,
          reason: p.reason,
        }),
        dependencies_ref: this.store.put({ version: 1, key }),
        forward_ref: null,
        forward_upper_sequence: null,
        next_attempt_at: null,
        mutation_receipt_id: null,
        world_receipt_ref: null,
      };
    },
    prepare: (_ctx, f, check) => {
      const proof = check(f);
      if (this.stale) throw new AlignmentStale("ALIGNMENT_DEPENDENCY_STALE");
      this.prepared.push(proof);
      assert.notEqual(proof.disposition, "PENDING");
      // WP2 proves eligibility only. No mutation is simulated as a product effect.
      return {
        state: "NO_CHANGE",
        records: [
          {
            ...f,
            state:
              proof.disposition === "CONFIRMED"
                ? "NO_CHANGE"
                : proof.disposition === "SUPERSEDED"
                  ? "SUPERSEDED"
                  : "UNRESOLVED",
          },
        ],
      };
    },
  };
  async tick(allowFailure = false) {
    const count = this.calls.length;
    this.clock += 1000;
    registerAlignmentDue(this.store, this.scope.session_id);
    await runAlignment(this.app.host, async (ctx) => {
      const result = await reviewAlignmentSegment(ctx, this.authority);
      if (this.crashAfterCandidate) throw Error("INJECTED_AFTER_CANDIDATE");
      this.beforePublish?.(ctx.job);
      return result;
    });
    assert(this.calls.length - count <= 1);
    const job = this.store.get<AlignmentJob>(
      "AlignmentJob",
      this.schedule.owner_job_id ?? this.schedule.last_job_id!,
    );
    if (!allowFailure)
      assert.equal(
        job.state,
        "NO_CHANGE",
        job.last_error ?? this.jobs.at(-2)?.last_error ?? job.state,
      );
    return job;
  }
  async until(ok: () => boolean, limit = 25) {
    for (let i = 0; i < limit && !ok(); i++) await this.tick();
    assert(ok(), "fixture did not reach expected boundary");
  }
}
async function fixture(fn: (h: Harness) => Promise<void>) {
  const key = "SECRETARY_ALIGNMENT_PERIOD_SECONDS";
  const previous = process.env[key];
  process.env[key] = "1";
  const h = new Harness(
    fs.mkdtempSync(path.join(os.tmpdir(), "issue145-wp2-")),
  );
  try {
    await h.open();
    await fn(h);
  } finally {
    await h.app?.close();
    fs.rmSync(h.dir, { recursive: true, force: true });
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
}

test("M2/M6 independent source universe, typed World owner original, unlinked historical constraint, Task scope, final MODEL, derived and withdrawn are not holes", () =>
  fixture(async (h) => {
    const old = h.input("old uncued constraint");
    const focus = h.item(old.event.event_id, "other work");
    await h.withdrawal();
    h.store.commit(
      [],
      [
        h.store.event(
          "main.message",
          inputMessage(h.store, old.input),
          h.scope,
          "MAIN",
        ),
      ],
    );
    const assistant = await replyStream([
      { type: "text", text: "I will check tomorrow." },
    ]).result();
    h.store.commit(
      [],
      [h.store.event("main.message", assistant, h.scope, "MAIN")],
    );
    h.world("workshop has moved");
    const scope: WorkScope = {
      ...base(),
      schema_version: 1,
      record_type: "Scope",
      kind: "NONE",
      root_path: null,
      notes_path: null,
      state: "ACTIVE",
      name: "test",
      description: "test",
    };
    const task: TaskResult = {
      ...base(),
      schema_version: 1,
      record_type: "TaskResult",
      scope_id: scope.id,
      task_id: id(),
      execution_id: id(),
      outcome: "SUCCEEDED",
      summary: "short",
      detail_ref: h.store.put("unlinked authoritative report", "text/plain"),
      limitations: [],
      evidence: [h.store.put("proof")],
      artifacts: [],
      needs_action: false,
      verified_by: "NOT_VERIFIED",
      observed_at: now(),
    };
    h.store.commit(
      [scope, task],
      [
        h.store.event("execution.finished", task, {
          session_id: null,
          task_id: task.task_id,
          execution_id: task.execution_id,
        }),
      ],
    );
    const initial = h.memory;
    await h.tick();
    await h.until(() => h.sweep.state === "COMPLETE");
    assert.equal(h.sweep.hole_count, 0);
    assert(h.sweep.active_scope_ids.includes(scope.id));
    assert(
      h.calls.some(
        (p) =>
          p.lane === "claim" &&
          p.focus === focus.item_id &&
          p.sources.some(
            (s) => s.ref.source === "world" && s.body === "workshop has moved",
          ),
      ),
    );
    assert(
      h.calls.some(
        (p) =>
          p.lane === "current-work" &&
          p.sources.some(
            (s) =>
              s.provenance === "TASK_REPORT" &&
              s.body === "unlinked authoritative report",
          ),
      ),
    );
    assert(
      h.calls.some(
        (p) =>
          p.lane === "history" &&
          p.sources.some(
            (s) =>
              s.event_type === "world.owner_requested" &&
              s.body.includes("workshop has moved"),
          ),
      ),
    );
    const history = h.calls
      .filter((p) => p.lane === "history")
      .flatMap((p) => p.sources);
    assert.equal(
      history.filter((s) => s.body === "old uncued constraint").length,
      1,
    );
    assert(
      history.some(
        (s) => s.provenance === "MODEL" && s.body === "I will check tomorrow.",
      ),
    );
    assert(h.reads.some((r) => r.status === "derived"));
    assert(h.reads.some((r) => r.status === "withdrawn"));
    assert.deepEqual(h.memory, initial);
  }));

test("R-B1 full rewind without input rediscovers a subsequently dropped constraint, never credits ordinary coverage", () =>
  fixture(async (h) => {
    const { event } = h.input("always check supplier");
    const target = h.item(event.event_id, "delivery");
    h.store.commit([
      revise(h.memory, {
        items: [{ ...target, constraints: ["always check supplier"] }],
        covered_event_sequence: event.sequence,
      }),
    ]);
    h.proposals = (p) =>
      p.lane === "history" && !p.ledger[0]?.constraints?.length
        ? make(p, "always check supplier")
        : [];
    await h.tick();
    await h.until(() => h.sweep.state === "COMPLETE");
    const first = h.sweep;
    assert.equal(h.findings.length, 0);
    h.store.commit([revise(h.memory, { items: [target] })]); // diagnostic summary loss
    await h.tick();
    await h.until(() => h.findings.length === 1);
    assert.equal(h.sweep.generation, first.generation + 1);
    assert.equal(h.findings[0].state, "PENDING_FORWARD_CHECK");
    assert.equal(h.findings[0].source_sequence, event.sequence);
    assert.equal(h.memory.covered_event_sequence, event.sequence);
    assert.equal(
      h.store.get<AlignmentSweep>("AlignmentSweep", first.id).state,
      "COMPLETE",
    );
    await h.until(() => h.prepared.length > 0);
    assert.equal(h.prepared[0].disposition, "CONFIRMED");
  }));

test("R-B2/R2-B1 all operative actions detect a later uncaptured reversal on a different page, no intermediate prepare", () =>
  fixture(async (h) => {
    const changes: AlignmentProposal["change"][] = [
      "create",
      "cancel",
      "complete",
      "partial",
      "waiting",
      "field_patch",
      "world",
    ];
    changes.forEach((change) => h.input("propose " + change));
    for (let i = 0; i < 37; i++) h.input("other " + i);
    h.input("reinstated: keep X, narrower scope, old value withdrawn");
    h.proposals = (p) =>
      changes.flatMap((change) => make(p, "propose " + change, change));
    h.assess = (s) => (s.body.includes("reinstated") ? "superseded" : "clear");
    await h.tick();
    assert.equal(h.findings.length, changes.length);
    await h.until(() => h.prepared.length === changes.length, 55);
    assert(h.findings.every((f) => f.state === "SUPERSEDED"));
    assert(h.prepared.every((p) => p.disposition === "SUPERSEDED"));
    const jobs = h.jobs.filter((j) => j.lane === "forward-check");
    assert.deepEqual(
      new Set(
        jobs
          .slice(0, changes.length)
          .map(
            (j) =>
              h.store.read<AlignmentSelection>(j.selection_ref!).finding_id,
          ),
      ),
      new Set(h.findings.map((f) => f.id)),
    );
    assert(h.jobs.slice(0, 7).filter((j) => j.lane === "history").length >= 3);
    assert.equal(jobs.length, changes.length * 3);
    const judged = h.calls
      .filter((p) => p.lane === "forward-check")
      .flatMap((p) => p.sources);
    assert.equal(judged.length, 294);
    assert.equal(new Set(judged.map((s) => s.ref.id)).size, 45);
  }));

test("R3-N1 final synchronous boundary appends post-U reversal and reuses the already classified prefix", () =>
  fixture(async (h) => {
    const s = h.input("cancel X");
    h.proposals = (p) => make(p, "cancel X", "cancel");
    h.assess = (r) => (r.body.includes("keep X") ? "superseded" : "clear");
    await h.tick();
    let tail = "";
    h.beforePublish = (j) => {
      if (j.lane === "forward-check" && !tail)
        tail = h.input("keep X").event.event_id;
    };
    await h.tick();
    assert(tail);
    assert.equal(h.prepared.length, 0);
    assert.equal(h.findings[0].state, "PENDING_FORWARD_CHECK");
    await h.until(() => h.prepared.length === 1);
    assert.equal(h.findings[0].state, "SUPERSEDED");
    const ids = h.calls
      .filter((p) => p.proposal)
      .flatMap((p) => p.sources.map((r) => r.ref.id));
    assert.deepEqual(ids, [s.event.event_id, tail]);
    assert(
      h.findings[0].forward_upper_sequence! >=
        h.store.eventById(tail)!.sequence,
    );
  }));

test("R3-N3 real missing last CAS remains pending across restart; classified withdrawn and derived covered; restoration resumes exactly at hole", () =>
  fixture(async (h) => {
    const src = h.input("new work");
    await h.withdrawal();
    h.store.commit(
      [],
      [
        h.store.event(
          "main.message",
          inputMessage(h.store, src.input),
          h.scope,
          "MAIN",
        ),
      ],
    );
    const tail = h.input("cancel new work");
    const file = path.join(h.dir, tail.input.payload.path),
      body = fs.readFileSync(file);
    h.proposals = (p) => make(p, "new work");
    h.assess = (s) => (s.body.startsWith("cancel") ? "superseded" : "clear");
    await h.tick();
    fs.unlinkSync(file);
    await h.tick();
    const pending = h.findings[0];
    assert(pending.forward_ref);
    assert.equal(
      h.store.read<AlignmentForwardProof>(pending.forward_ref).disposition,
      "PENDING",
    );
    assert.equal(h.prepared.length, 0);
    assert(h.sweep.hole_count > 0);
    assert(h.reads.some((r) => r.status === "missing_cas"));
    fs.writeFileSync(file, body);
    await h.open();
    await h.until(() => h.prepared.length === 1);
    assert.equal(h.prepared[0].disposition, "SUPERSEDED");
    assert.deepEqual(
      h.calls
        .filter((p) => p.proposal)
        .flatMap((p) => p.sources.map((s) => s.ref.id)),
      [src.event.event_id, tail.event.event_id],
    );
  }));

test("long Unicode original crosses request and process boundaries without advancing the completed count; last slice reverses cancellation", () =>
  fixture(async (h) => {
    const key = "SECRETARY_ALIGNMENT_INPUT_TOKENS",
      windowKey = "SECRETARY_ALIGNMENT_CONTEXT_WINDOW",
      old = process.env[key],
      oldWindow = process.env[windowKey];
    try {
      // The safety margin depends on the context window, even with a fixed
      // input cap. Pin both for the original multi-slice packing boundary.
      process.env[windowKey] = "65536";
      process.env[key] = "38400";
      const body =
        "cancel old order\n" +
        "场地🚲🚲".repeat(6200) +
        "\nretain remaining items";
      const { event } = h.input(body);
      h.proposals = (p) => make(p, "cancel old order", "cancel");
      h.assess = (s) =>
        s.body.includes("retain remaining items") ? "superseded" : "clear";
      await h.tick();
      assert.equal(h.sweep.reviewed_count, 0);
      assert(h.reads[0].truncated);
      assert(Array.from(h.reads[0].body!).length > 4000);
      assert.equal(
        readSourceRange(
          h.store,
          h.reads[0].ref!,
          0,
          Array.from(h.reads[0].body!).length,
        ).body,
        h.reads[0].body,
      );
      await h.open();
      await h.until(() => h.prepared.length === 1, 26);
      assert.equal(h.prepared[0].disposition, "SUPERSEDED");
      const pages = h.calls
        .filter((p) => p.proposal)
        .flatMap((p) => p.sources)
        .filter((s) => s.ref.id === event.event_id);
      assert(pages.length >= 3);
      let offset = 0;
      for (const p of pages) {
        assert.equal(p.offset, offset);
        assert.equal(p.total_length, Array.from(body).length);
        offset += Array.from(p.body).length;
      }
      assert.equal(pages.map((p) => p.body).join(""), body);
    } finally {
      if (old === undefined) delete process.env[key];
      else process.env[key] = old;
      if (oldWindow === undefined) delete process.env[windowKey];
      else process.env[windowKey] = oldWindow;
    }
  }));

test("invalid model output and foreign context requests earn no coverage; a valid replacement retains lineage and exact request", () =>
  fixture(async (h) => {
    h.input("first");
    h.invalid = true;
    await h.tick(true);
    assert.equal(h.schedule.sweep_id, null);
    assert.match(h.jobs[0].first_error!, /ALIGNMENT_JUDGMENT_INVALID/);
    h.invalid = false;
    h.request = () => ["outside-the-manifest"];
    await h.tick(true);
    assert.equal(h.schedule.sweep_id, null);
    h.request = () => [];
    const valid = await h.tick();
    assert.equal(valid.selection_ref!.sha256, h.jobs[0].selection_ref!.sha256);
    assert.equal(h.jobs[1].replaced_by, valid.id);
    assert.equal(h.sweep.reviewed_count, 1);
    assert.deepEqual(h.calls[0], h.calls[2]);
  }));

test("saved response and candidate reused after failure/reopen; valid offered source can be advanced, new tail is excluded until next freeze", () =>
  fixture(async (h) => {
    const ids = Array.from(
      { length: 25 },
      (_, i) => h.input("row " + i).event.event_id,
    );
    h.request = (p) => (p.sources[0]?.body === "row 0" ? [ids[22]] : []);
    h.crashAfterCandidate = true;
    const failed = await h.tick(true);
    assert.equal(failed.state, "FAILED");
    assert(failed.result_ref && failed.candidate_ref);
    assert.equal(h.schedule.sweep_id, null);
    await h.open();
    h.clock = Date.parse(failed.next_attempt_at!);
    h.crashAfterCandidate = false;
    const saved = await h.tick();
    assert.equal(saved.id, failed.id);
    assert.equal(h.calls.length, 1);
    const later = h.input("new since U");
    const generation = h.sweep.generation;
    await h.until(() => h.sweep.state === "COMPLETE");
    assert.equal(h.calls[1].lane, "current-work");
    assert.equal(h.calls[1].sources[0].ref.id, ids[22]);
    assert.deepEqual(
      h.calls
        .filter((p) => p.lane === "history")
        .flatMap((p) => p.sources.map((s) => s.ref.id)),
      ids,
    );
    assert(!h.reads.some((s) => s.ref?.id === later.event.event_id));
    assert.equal(new Set(h.reads.map((r) => r.ref!.id)).size, 25);
    await h.tick();
    assert.equal(h.sweep.generation, generation + 1);
    assert.equal(h.calls.at(-1)!.lane, "current-work");
    assert.equal(h.calls.at(-1)!.sources[0].ref.id, later.event.event_id);
  }));

test("post-validation unrelated target updates survive; selected target changes force STALE before observe", () =>
  fixture(async (h) => {
    const { event } = h.input("one item");
    h.item(event.event_id, "a");
    h.item(event.event_id, "b");
    let selected = false;
    h.beforePublish = (job) => {
      const focus = h.calls.at(-1)?.focus;
      if (!focus || job.lane !== "claim") return;
      const cs = h.memory;
      h.store.commit([
        revise(cs, {
          items: cs.items.map((i) =>
            (i.item_id === focus) === selected
              ? { ...i, summary: i.summary + "+" }
              : i,
          ),
        }),
      ]);
    };
    await h.tick();
    const first = h.sweep;
    assert(h.memory.items.some((i) => i.summary.endsWith("+")));
    selected = true;
    await h.until(() => h.sweep.next_lane === "forward-check");
    await h.tick(true);
    assert(
      h.jobs.some(
        (j) =>
          j.state === "STALE" &&
          j.last_error?.includes("ALIGNMENT_TARGET_CHANGED"),
      ),
    );
    assert.equal(h.sweep.generation, first.generation);
    assert.equal(h.findings.length, 0);
    h.beforePublish = undefined;
    await h.tick();
  }));

test("changed forward dependency yields a linked stale job and pending diagnosis without an effect or repeated judgment", () =>
  fixture(async (h) => {
    h.input("old value");
    h.proposals = (p) => make(p, "old value", "field_patch");
    h.stale = true;
    await h.tick();
    await h.tick(true);
    assert(h.jobs.some((j) => j.state === "STALE" && j.replaced_by));
    assert.equal(h.prepared.length, 0);
    const before = h.calls.length;
    await h.tick();
    assert.equal(h.calls.length, before);
    assert.equal(h.findings[0].state, "UNRESOLVED");
    assert.equal(h.findings[0].forward_ref, null);
  }));

test("genuine ambiguity stays unresolved and a corrupt tail is not no-effect evidence", () =>
  fixture(async (h) => {
    h.input("old instruction");
    const { input } = h.input("ambiguous change");
    const file = path.join(h.dir, input.payload.path);
    const bytes = fs.readFileSync(file);
    h.proposals = (p) => make(p, "old instruction");
    h.assess = (s) => (s.body === "ambiguous change" ? "uncertain" : "clear");
    await h.tick();
    fs.writeFileSync(file, "broken source");
    await h.tick();
    assert(h.reads.some((r) => r.status === "corrupt_cas"));
    assert.equal(h.prepared.length, 0);
    fs.writeFileSync(file, bytes);
    await h.until(() => h.prepared.length > 0);
    assert.equal(h.findings[0].state, "UNRESOLVED");
    const done = h.jobs.filter((j) => j.lane === "forward-check").at(-1)!;
    assert.equal(
      h.store.read<AlignmentJudgment>(done.candidate_ref!).judged_ids.length,
      1,
    );
  }));

test("authenticated Task result and feedback remain typed, projection cannot manufacture a second fact; pinned active work and notifications", () =>
  fixture(async (h) => {
    const plan = h.app.scheduler.propose(
      "Report the sample number",
      id(),
      h.scope.session_id,
      { acceptance: ["Report evidence."] },
    );
    const n: Notification = {
      schema_version: 1,
      record_type: "Notification",
      ...base(),
      state: "QUEUED",
      session_id: h.scope.session_id,
      channel: "local-ui",
      message: h.store.put("notification detail", "text/plain"),
      delivery_key: id(),
      receipt: null,
      requested_at: now(),
    };
    h.store.commit([n], [h.store.event("notification.queued", n, h.scope)]);
    await h.tick();
    assert(h.sweep.active_task_ids.includes(plan.id));
    assert(
      h.calls.some((p) =>
        p.sources.some(
          (r) =>
            r.event_type === "notification.queued" &&
            r.provenance === "HOST" &&
            r.body === "notification detail",
        ),
      ),
    );
    h.app.scheduler.tick();
    await h.app.scheduler.idle();
    h.app.host.deliverFeedback();
    assert(h.store.events("feedback.delivered").length);
    await h.tick();
    await h.until(() => h.sweep.state === "COMPLETE");
    const history = h.calls
      .filter((p) => p.lane === "history")
      .flatMap((p) => p.sources);
    assert(
      history.some(
        (r) =>
          r.event_type === "execution.finished" &&
          r.provenance === "TASK_REPORT",
      ),
    );
    assert(
      history.some(
        (r) =>
          r.event_type === "feedback.delivered" &&
          r.provenance === "TASK_REPORT",
      ),
    );
    assert(!history.some((r) => r.event_type === "input.accepted"));
    assert(
      h.reads.some(
        (r) => r.status === "derived" && r.event_type === "input.accepted",
      ),
    );
  }));

test("an unreadable early claim and a deferred retry cannot block another finding, fresh current work or continued history", () =>
  fixture(async (h) => {
    h.input("first claim");
    const broken = h.input("missing link");
    h.input("second claim");
    h.proposals = (p) => [
      ...make(p, "first claim"),
      ...make(p, "second claim"),
    ];
    await h.tick();
    const file = path.join(h.dir, broken.input.payload.path),
      bytes = fs.readFileSync(file);
    fs.unlinkSync(file);
    await h.tick();
    const pending = h.findings.find((f) => f.scope === "first claim")!;
    assert(pending.next_attempt_at);
    h.store.commit([
      revise(pending, {
        next_attempt_at: new Date(h.clock + 60000).toISOString(),
      }),
    ]);
    h.input("fresh after freeze");
    await h.until(() => h.prepared.length === 1);
    assert.equal(
      h.findings.find((f) => f.scope === "second claim")!.state,
      "NO_CHANGE",
    );
    assert.equal(
      h.findings.find((f) => f.scope === "first claim")!.state,
      "PENDING_FORWARD_CHECK",
    );
    await h.until(() =>
      h.calls.some(
        (p) =>
          p.lane === "current-work" &&
          p.sources.some((s) => s.body === "fresh after freeze"),
      ),
    );
    assert(h.calls.filter((p) => p.lane === "history").length >= 2);
    fs.writeFileSync(file, bytes);
    h.clock += 60000;
    await h.until(() => h.prepared.length === 2);
    assert.equal(
      h.findings.find((f) => f.scope === "first claim")!.state,
      "NO_CHANGE",
    );
  }));

test("repeated malformed response is bounded, never classified as a clean page", () =>
  fixture(async (h) => {
    h.input("a source");
    h.invalid = true;
    for (let i = 0; i < 4; i++) await h.tick(true);
    const blocked = h.store.get<AlignmentJob>(
      "AlignmentJob",
      h.schedule.owner_job_id!,
    );
    assert.equal(blocked.state, "FAILED");
    assert.equal(blocked.no_progress_count, 4);
    assert.equal(blocked.next_attempt_at, null);
    assert.equal(h.schedule.sweep_id, null);
    assert.equal(h.findings.length, 0);
  }));
