import test from "node:test";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { readMemory } from "../../../src/pi_secretary/src/context-memory.ts";
import {
  capTokens,
  trimAmounts,
  validTrimAudit,
} from "../../../src/pi_secretary/src/crop-audit.ts";
import {
  controlMessages,
  forcedUnits,
  replayForced,
} from "../../../src/pi_secretary/src/forced-history.ts";
import assert from "node:assert/strict";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type {
  CompactionJob,
  Context,
  Consciousness,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import { base, revise, hash, id } from "../../../src/pi_secretary/src/store.ts";
import { putEvidence } from "../../../src/pi_secretary/src/evidence.ts";
import { requestBudget } from "../../../src/pi_secretary/src/budget.ts";
import { historicalOriginals } from "../../../src/pi_secretary/src/crop-originals.ts";
import { readLogSource } from "../../../src/pi_secretary/src/memory-sources.ts";
import {
  buildHardCap,
  projectContext,
  verifyCropPublication,
  workingMemoryMessage,
} from "../../../src/pi_secretary/src/context-projection.ts";
import {
  countStream,
  openApp,
  type Fixture,
  memory,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";

const model = { ...fixtureModel, contextWindow: 700000 };
const large = "retained-input-".repeat(1100);
const stream = () =>
  countStream({
    main: (_c, n) => textReply("answer-" + n + "-" + "A".repeat(5500)),
  }).stream;
async function fill(app: App, first = large) {
  const { host } = app;
  for (let i = 0; i < 3; i++) {
    host.accept(i === 0 ? first : large);
    await host.drain();
    assert.equal(host.session.state, "IDLE", host.session.recovery_error ?? "");
  }
}

// Snapshot a real claimed input after its checkpoint and before preparation.
// Reopen only this synthetic copy, with the same fixture stream and model.
async function activeFixture(
  origin: Fixture,
  run: (f: Fixture) => Promise<void>,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "p13-active-"));
  const { store, host } = origin.app;
  const commit = store.commit.bind(store);
  let copied = false,
    app: App | undefined;
  try {
    host.accept("current protected input");
    store.commit = (records, events = [], receipt) => {
      commit(records, events, receipt);
      if (
        !copied &&
        events.some(
          (e) =>
            e.event_type === "main.message" &&
            store.read<AgentMessage>(e.payload).role === "user",
        )
      ) {
        fs.cpSync(origin.dir, dir, { recursive: true });
        copied = true;
      }
    };
    await host.drain();
    assert(copied);
    app = await openApp(dir, stream(), model);
    assert(app.host.session.active_loop_id);
    resumeClaim(app);
    await run({
      dir,
      get app() {
        return app!;
      },
      async restart(next = stream()) {
        await app!.close();
        return (app = await openApp(dir, next, model));
      },
    });
  } finally {
    store.commit = commit;
    await app?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Select the smallest synthetic window that admits this exact prefix at 35%.
function windowFor(view: AgentMessage[]) {
  let low = 20000,
    high = model.contextWindow;
  while (low < high) {
    const contextWindow = Math.floor((high + low) / 2);
    const b = requestBudget({ ...model, contextWindow }, view);
    if (b.estimated_tokens <= capTokens(b)) high = contextWindow;
    else low = contextWindow + 1;
  }
  return high;
}

// Reopening changes RUNNING to IDLE. Restore only the synthetic claim's
// lifecycle bit here, before exercising the selector without a model slot.
function resumeClaim(app: App) {
  const session = app.host.session;
  assert(session.active_loop_id && session.claimed_input_ids.length);
  if (session.state === "IDLE") {
    assert.throws(() => buildHardCap(args(app, 32000)), /CONTEXT_CROP/);
    app.store.commit([revise(session, { state: "RUNNING" })]);
  }
}

function args(app: App, contextWindow: number) {
  const { host, store } = app;
  const checkpoint = store.get<Context>(
    "Context",
    host.session.last_context_id!,
  );
  const messages = store.read<AgentMessage[]>(checkpoint.raw_context);
  const consciousness = memory(app);
  const layout = host.session.active_loop_id
    ? {
        protectedFromIndex: checkpoint.protected_from_index!,
        header: readMemory(store, host.session, checkpoint).header,
      }
    : undefined;
  return {
    store,
    sessionID: host.sessionID,
    consciousness,
    messages,
    basis: layout ? ("MAIN_REQUEST" as const) : ("HISTORY" as const),
    layout,
    protectedFromIndex: layout?.protectedFromIndex ?? messages.length,
    replacementHeader: workingMemoryMessage(revise(consciousness, {}), store),
    model: { ...model, contextWindow },
    searchReady: true,
    indexedSequence: store.sequence,
  };
}

// Exercise the real Store, model.context, Input and main.message frames, then
// drive only the selector and its exact publication boundary with local data.
function staged(app: App, contextWindow: number, ready = true) {
  const { store, host } = app;
  resumeClaim(app);
  const session_id = host.sessionID;
  const scope = { session_id, task_id: null, execution_id: null };
  const before = args(app, contextWindow);
  const binding = {
    version: 1,
    mode: "HARD_CAP",
    session_id,
    source_context_id: host.session.last_context_id,
    basis: before.basis,
    loop_id: host.session.active_loop_id,
    protected_from_index: before.protectedFromIndex,
  };
  const intent = store.event(
    "context.hard_limit_intent",
    {
      ...binding,
      considered_journal_sequence: store.sequence,
      journal_digest: store.digest,
      before: requestBudget(before.model, host.previewContext()),
    },
    scope,
  );
  store.commit([], [intent]);
  const input = args(app, contextWindow);
  const cs = input.consciousness;
  const predicted = revise(cs, {});
  const candidate = buildHardCap({
    ...input,
    searchReady: ready,
    indexedSequence: ready ? store.sequence : null,
    replacementHeader:
      input.layout?.header ?? workingMemoryMessage(predicted, store),
  });
  const job: CompactionJob = {
    schema_version: 1,
    record_type: "CompactionJob",
    ...base(),
    state: "COMMITTED",
    session_id,
    base_revision: cs.revision,
    source_refs: [putEvidence(store, candidate.source)],
    source_event_ids: [],
    covered_event_ids: [],
    candidate_ref: putEvidence(store, candidate.replacement),
    validation_errors: [],
    mode: "CONTEXT_COMPACTION",
    policy_id: candidate.before.policy_id,
    source_end_sequence: cs.covered_event_sequence ?? 0,
    target_reached: candidate.targetReached,
  };
  const updated = {
    ...predicted,
    context_compaction: {
      job_id: job.id,
      source_ref: job.source_refs[0],
      messages_ref: job.candidate_ref!,
      source_end_sequence: job.source_end_sequence!,
    },
  };
  const reached = candidate.after.estimated_tokens <= candidate.capTokens;
  const outcome = {
    ...binding,
    intent_event_id: intent.event_id,
    considered_journal_sequence: store.sequence,
    journal_digest: store.digest,
    indexed_sequence: ready ? store.sequence : null,
    forced_groups: candidate.forced_groups,
    ...trimAmounts(candidate.before, candidate.after),
    before: candidate.before,
    after: candidate.after,
    cap_tokens: candidate.capTokens,
    target_reached: candidate.targetReached,
    hard_limit_reached: reached,
    result: reached ? "REACHED" : "UNATTAINED",
    reasons: candidate.reasons,
    hard_inputs: candidate.hard_inputs,
    reply_event_ids: candidate.reply_event_ids,
    continuation_event_ids: candidate.continuation_event_ids,
    job_id: job.id,
  };
  const emit = (patch = {}) =>
    store.event("context.hard_limit", { ...outcome, ...patch }, scope);
  return {
    job,
    updated,
    candidate,
    emit,
    input,
    commit: () => {
      assert(candidate.changed);
      const events = [...candidate.continuations, emit()];
      verifyCropPublication(store, [job, updated], events, candidate.plans);
      store.commit([job, updated], events);
      const view = host.previewContext();
      assert.deepEqual(view, candidate.projected);
      assert.deepEqual(requestBudget(input.model, view), candidate.after);
      assert.equal(memory(app).last_job_id, cs.last_job_id);
      assert.deepEqual(
        memory(app).input_projection_ref,
        cs.input_projection_ref,
      );
      return view;
    },
  };
}

test("P13 projection uses unique original events, not identical text or tags", () =>
  withApp(
    "p13-id-",
    stream(),
    async ({ app }) => {
      await fill(app);
      const { host, store } = app;
      const view = host.previewContext();
      const proof = historicalOriginals(store, host.sessionID, view);
      const messages = view.filter((m) => "secretary_input" in m);
      const replies = view.filter((m) => m.role === "assistant");
      const ids = messages.map((m) => proof(m));
      assert.equal(messages.length, 3);
      assert.equal(replies.length, 3);
      assert.equal(
        new Set(ids.map((v) => v && "input" in v && v.input.input_id)).size,
        3,
      );
      assert(replies.every((m) => proof(m)));
      for (const match of ids) {
        assert(match && "input" in match);
        assert.equal(
          readLogSource(store, match.input.accepted_event_id, 30, 77).body,
          large.slice(30, 107),
        );
      }
      const duplicates = historicalOriginals(store, host.sessionID, [
        ...view,
        messages[0],
        replies[0],
      ]);
      assert.equal(duplicates(messages[0]), undefined);
      assert.equal(duplicates(replies[0]), undefined);
      assert.equal(proof({ ...messages[1], timestamp: 0 }), undefined);
      assert.equal(proof({ ...replies[0], timestamp: 0 }), undefined);
      assert.equal(
        historicalOriginals(store, id(), view)(messages[0]),
        undefined,
      );
      const input = args(app, 78000);
      assert.equal(
        buildHardCap({ ...input, indexedSequence: store.sequence - 1 }).changed,
        false,
      );
      assert.equal(
        buildHardCap({ ...input, searchReady: false, indexedSequence: null })
          .changed,
        false,
      );
      assert(!buildHardCap(input).changed);
      assert.throws(
        () => buildHardCap({ ...input, basis: "MAIN_REQUEST" }),
        /CONTEXT_CROP/,
      );
      const accepted = store.inputAcceptedEventIDs(
        (messages[0] as unknown as { secretary_input: { input_id: string } })
          .secretary_input.input_id,
      )[0];
      const ref = store.eventById(accepted)!.payload;
      const file = path.join(store.dir, ref.path);
      const original = readFileSync(file);
      try {
        unlinkSync(file);
        assert.equal(proof(messages[0]), undefined);
        writeFileSync(file, "broken", { mode: 0o600 });
        assert.equal(proof(messages[0]), undefined);
      } finally {
        writeFileSync(file, original, { mode: 0o600 });
      }
      assert(proof(messages[0]));
    },
    { model },
  ));

test("P13 projection composes two cuts, restarts and a new materialized loop", () =>
  withApp(
    "p13-append-",
    stream(),
    async (f) => {
      await fill(f.app, large.repeat(11));
      await activeFixture(f, async (f) => {
        const current = f.app.host.previewContext();
        const first = staged(
          f.app,
          windowFor(current.filter((_, i) => i === 0 || i >= 5)),
        );
        const one = first.commit();
        const appended = {
          role: "user" as const,
          timestamp: 1,
          content: "later protected message",
        };
        assert.deepEqual(
          projectContext({
            ...first.input,
            consciousness: memory(f.app),
            messages: [...first.input.messages, appended],
          }),
          [...one, appended],
        );
        assert(
          first.candidate.hard_inputs.length > 0 &&
            first.candidate.hard_inputs.length < 3,
        );
        assert.deepEqual((await f.restart()).host.previewContext(), one);
        const second = staged(f.app, 32000);
        const two = second.commit();
        assert(two.length < one.length);
        assert.deepEqual((await f.restart()).host.previewContext(), two);
        const { host } = f.app;
        const visible = () =>
          host.previewContext().filter((m) => "secretary_input" in m);
        const prior = visible();
        host.accept("fresh input");
        await host.drain();
        assert.equal(
          host.session.state,
          "IDLE",
          host.session.recovery_error ?? "",
        );
        assert.deepEqual(visible().slice(0, -1), prior);
        const next = host.previewContext();
        assert.deepEqual((await f.restart()).host.previewContext(), next);
      });
    },
    { model },
  ));

test("P13 projection rejects unbound removals, stale checkpoints and forged ancestry", () =>
  withApp(
    "p13-corrupt-",
    stream(),
    async (f) => {
      await fill(f.app);
      await activeFixture(f, async ({ app }) => {
        const { store, host } = app;
        const { job, updated, candidate, emit, input, commit } = staged(
          app,
          78000,
        );
        assert(candidate.hard_inputs.length);
        const entries = candidate.hard_inputs;
        const audit = store.read<Record<string, unknown>>(emit().payload);
        assert(validTrimAudit(audit));
        for (const malformed of [
          null,
          { ...entries[0], body_hash: "wrong" },
          { ...entries[0], message_event_id: "" },
          { ...entries[0], text: "raw" },
        ])
          assert(!validTrimAudit({ ...audit, hard_inputs: [malformed] }));
        for (const patch of [
          { basis: "HISTORY" },
          { trimmed_tokens: 1 },
          { sent: false },
          { forced_groups: [{ start: 0 }] },
          { hard_inputs: [] },
          { hard_inputs: [...entries, entries[0]] },
          {
            hard_inputs: [
              { ...entries[0], body_hash: hash("wrong") },
              ...entries.slice(1),
            ],
          },
          { session_id: id() },
          { source_context_id: id() },
          { intent_event_id: id() },
          { indexed_sequence: store.sequence - 1 },
          { protected_from_index: input.messages.length - 1 },
          { continuation_event_ids: [id()] },
        ]) {
          assert.throws(() =>
            verifyCropPublication(store, [job, updated], [emit(patch)]),
          );
        }
        const forged = (messages: AgentMessage[]) => {
          const ref = putEvidence(store, messages);
          return [
            { ...job, candidate_ref: ref },
            {
              ...updated,
              context_compaction: {
                ...updated.context_compaction!,
                messages_ref: ref,
              },
            },
          ] as [CompactionJob, Consciousness];
        };
        assert.throws(() =>
          verifyCropPublication(
            store,
            forged([...candidate.replacement, input.messages[1]]),
            [emit()],
          ),
        );
        assert.throws(() =>
          verifyCropPublication(store, forged(candidate.replacement.slice(1)), [
            emit(),
          ]),
        );
        assert.throws(() =>
          projectContext({ ...input, consciousness: updated }),
        );
        const earlier = store
          .all<Context>("Context")
          .find(
            (c) => c.purpose === "MAIN" && c.capture_kind === "CHECKPOINT",
          )!;
        commit();
        assert.throws(() =>
          projectContext({
            ...input,
            consciousness: memory(app),
            messages: input.messages.slice(1),
          }),
        );
        store.commit([revise(host.session, { last_context_id: earlier.id })]);
        assert.throws(() => host.previewContext(), /CROP|CHECKPOINT/);
      });
    },
    { model },
  ));

import { crop } from "../../../src/pi_secretary/src/context-assembly.ts";

test("P13 projection composes an ordinary completed-reply cut with a later hard exit", () =>
  withApp(
    "p13-mixed-",
    stream(),
    async (f) => {
      await fill(f.app);
      const { host } = f.app;
      await host.compact();
      assert(memory(f.app).memory_source_ref);
      const input = args(f.app, 83000);
      const context = (
        host as unknown as { context: ThisParameterType<typeof crop> }
      ).context;
      // Offline search is disabled. P12 ordinary compaction may still remove
      // completely processed replies, but cannot retire a single Master input.
      const adapter = Object.create(context, { model: { value: input.model } });
      crop.call(adapter, input.messages, input.protectedFromIndex);
      const first = host.previewContext();
      assert(memory(f.app).context_compaction);
      assert.equal(first.filter((m) => "secretary_input" in m).length, 3);
      assert.equal(first.filter((m) => m.role === "assistant").length, 0);
      assert.deepEqual((await f.restart()).host.previewContext(), first);
      await activeFixture(f, async (f) => {
        const hard = staged(f.app, 32000);
        assert(hard.candidate.hard_inputs.length);
        const second = hard.commit();
        assert.deepEqual((await f.restart()).host.previewContext(), second);
      });
    },
    { model },
  ));

import { atPublication } from "../../../src/pi_secretary/src/crop-boundary.ts";
import { sourceIdentity } from "../../../src/pi_secretary/src/memory-sources.ts";
import { SEARCH_POLICY } from "../../../src/pi_secretary/src/memory-search.ts";
import {
  originalHardTool,
  planHardTool,
} from "../../../src/pi_secretary/src/hard-tool-result.ts";

test("P13 projection checks current and historical frame readers and propagates programming faults", () =>
  withApp(
    "p13-frame-",
    stream(),
    async ({ app }) => {
      const { store, host } = app;
      host.accept("retained source");
      await host.drain();
      const messages = host.previewContext();
      const input = messages.find((m) => "secretary_input" in m)!;
      const at = store.sequence;
      const before = atPublication(store, at);
      assert.notEqual(before, store);
      const later = host.accept("outside the boundary");
      const event = store.inputAcceptedEventIDs(later.id)[0];
      const late = atPublication(store, at);
      for (const view of [before, late]) {
        assert.equal(view.eventById(event), undefined);
        assert.equal(view.find("Input", later.id), undefined);
        assert.throws(
          () => view.transactionForEvent(event),
          /EVENT_NOT_COMMITTED/,
        );
        assert.throws(
          () => view.recordsAt("Input", at + 1),
          /CROP_FUTURE_RECORDS/,
        );
        assert.throws(() => view.commit([]), /CROP_UNBOUND_METHOD:commit/);
        assert(historicalOriginals(view, host.sessionID, messages)(input));
        // Simulate an unimplemented dependency inside logSourceDocument's
        // protected lookup. It must not be reclassified as a missing source.
        const originalGet = view.get;
        const nested = Object.create(view, {
          get: {
            value: (type: string, id: string) =>
              type === "Input"
                ? view.get("Input", id)
                : originalGet("Context", id),
          },
        });
        assert(Reflect.deleteProperty(view, "get"));
        assert.throws(
          () => historicalOriginals(nested, host.sessionID, messages)(input),
          /CROP_UNBOUND_METHOD:get/,
        );
        assert.throws(
          () => historicalOriginals(view, host.sessionID, messages)(input),
          /CROP_UNBOUND_METHOD:get/,
        );
      }
      const faulty = atPublication(store, at);
      const bug = new TypeError("reader programming fault");
      faulty.find = () => {
        throw bug;
      };
      assert.throws(
        () => historicalOriginals(faulty, host.sessionID, messages)(input),
        (e) => e === bug,
      );
      faulty.read = () => {
        throw bug;
      };
      assert.throws(
        () => historicalOriginals(faulty, host.sessionID, messages),
        (e) => e === bug,
      );
    },
    { model },
  ));

test("P13 projection authenticates an environment input, tool pointer and undefined optional fields across restart", () =>
  withApp(
    "p13-environment-",
    countStream({
      main: (_call, n) =>
        n === 2
          ? [
              {
                type: "toolCall",
                id: "empty",
                name: "memory_search",
                arguments: { query: "empty" },
              },
            ]
          : textReply("final reply " + n),
    }).stream,
    async (f) => {
      const { host, store, world } = f.app;
      assert(!world!.memorySearch.pool);
      world!.memorySearch.search = async ({ query }) => ({
        status: "no_hit",
        mode: "exact",
        policy: SEARCH_POLICY,
        hits: [],
        next_cursor: null,
        complete: true,
        partial: false,
        indexed_journal_sequence: store.sequence,
        range: {
          ...sourceIdentity(store),
          filter_digest: hash(
            JSON.stringify([
              query,
              "exact",
              null,
              null,
              null,
              null,
              null,
              null,
            ]),
          ),
          journal_sequence: store.sequence,
          journal_digest: store.digest,
          upper_event_sequence: store.eventSequence,
          source_upper_journal_sequence: store.sequence,
          current_journal_sequence: store.sequence,
        },
        coverage: {
          scanned: 0,
          returned: 0,
          skipped: [],
          unavailable: [],
          index_lag: false,
          unread: false,
        },
        ambiguities: [],
      });
      const environment = host.accept(large.repeat(13), id(), "ENVIRONMENT");
      await host.drain();
      const anchor = host.accept("scheduled anchor", id(), "SCHEDULER");
      await host.drain();
      assert.equal(
        host.session.state,
        "IDLE",
        host.session.recovery_error ?? "",
      );
      await activeFixture(f, async (f) => {
        const { store, host } = f.app;
        store.commit([
          revise(host.session, { model_retry_generation: undefined }),
        ]);
        const current = host.previewContext();
        const index = current.findIndex((m) => m.role === "toolResult");
        const plan = planHardTool(store, host.sessionID, current, index);
        assert(plan);
        const wanted = current.flatMap((m, i) =>
          i === 1 || (m.role === "assistant" && m.stopReason === "stop")
            ? []
            : [i === index ? plan.replacement : m],
        );
        const dropped = buildHardCap({
          ...args(f.app, 32000),
          replacementHeader: args(f.app, 32000).layout!.header,
        });
        assert.deepEqual(
          dropped.forced_groups.map((g) => g.input_ids),
          [[anchor.id], []],
        );
        assert.equal(dropped.plans.length, 0);
        assert.equal(dropped.continuations.length, 0);
        const publication = staged(f.app, windowFor(wanted));
        assert.deepEqual(
          publication.candidate.hard_inputs.map((x) => x.input_id),
          [environment.id],
        );
        assert.equal(publication.candidate.reply_event_ids.length, 2);
        assert.equal(publication.candidate.plans.length, 1);
        const { candidate, job, updated, emit } = publication;
        const events = [...candidate.continuations, emit()];
        const records = [job, { ...updated, legacy_items_ref: undefined }];
        assert.throws(
          () =>
            verifyCropPublication(
              store,
              records,
              [...events, store.event("context.compacted", {})],
              candidate.plans,
            ),
          /CONTEXT_CROP_PROOF_MISMATCH/,
        );
        verifyCropPublication(store, records, events, candidate.plans);
        store.commit(records, events);
        const view = host.previewContext();
        assert.deepEqual(view, candidate.projected);
        const tool = view.find((m) => m.role === "toolResult")!;
        const source = candidate.source.find((m) => m.role === "toolResult")!;
        assert.notDeepEqual(tool, source);
        assert.deepEqual(originalHardTool(store, host.sessionID, tool), source);
        assert.deepEqual((await f.restart()).host.previewContext(), view);
      });
    },
    { model },
  ));

import { permitsPressureRebind } from "../../../src/pi_secretary/src/crop-publication.ts";
import { apply } from "../issue28/helpers.ts";

test("P13 projection refuses foreign Settings and cross-loop pressure rebinding", () =>
  withApp(
    "p13-rebind-",
    stream(),
    async ({ app }) => {
      const { host, store } = app;
      host.accept("retained");
      await host.drain();
      const original = host.session,
        at = store.sequence;
      const application = await apply(app);
      const session = host.session;
      const owner = {
        session,
        cs: memory(app),
        checkpoint: store.get<Context>("Context", session.last_context_id!),
        attached: false,
      };
      const view = atPublication(store, store.sequence);
      assert(permitsPressureRebind(view, owner, original, at));
      assert(
        !permitsPressureRebind(
          view,
          { ...owner, session: { ...session, active_loop_id: id() } },
          original,
          at,
        ),
      );
      for (const patch of [{ session_id: id() }, { context_id: id() }]) {
        const changed = structuredClone(view.projectionFrames);
        const frame = changed.find((f) =>
          f.log_records.some((e) => e.event_type === "settings.applied"),
        )!;
        const binding = frame.mutations.find(
          (m) =>
            m.object_type === "SettingsApplication" &&
            m.object_id === application.id,
        )!;
        binding.snapshot = store.put({ ...application, ...patch });
        const altered = Object.create(view, {
          projectionFrames: { value: changed },
        });
        assert(!permitsPressureRebind(altered, owner, original, at));
      }
    },
    { model },
  ));

test("P13 projection persists exact forced-only IDs without index, rejects false claims and replays", () =>
  withApp(
    "p13-force-",
    stream(),
    async (f) => {
      await fill(f.app);
      await activeFixture(f, async (f) => {
        const { store, host } = f.app;
        const { input, candidate, emit, job, updated, commit } = staged(
          f.app,
          32000,
          false,
        );
        const tail = input.messages.slice(input.protectedFromIndex);
        assert.deepEqual(candidate.projected.slice(-tail.length), tail);
        assert.deepEqual(candidate.hard_inputs, []);
        assert.deepEqual(candidate.reply_event_ids, []);
        assert.deepEqual(candidate.continuations, []);
        const groups = candidate.forced_groups;
        assert.deepEqual(
          groups.map((g) => g.start),
          [1, 2, 3, 4, 5, 6],
        );
        assert.deepEqual(
          groups.flatMap((g) => g.input_ids),
          candidate.source.flatMap((m) =>
            "secretary_input" in m
              ? [(m.secretary_input as { input_id: string }).input_id]
              : [],
          ),
        );
        assert(groups.every((g) => !g.unattributed && g.count === 1));
        const audit = store.read<Record<string, unknown>>(emit().payload);
        assert(validTrimAudit(audit));
        assert(!validTrimAudit({ ...audit, job_id: null }));
        assert(!validTrimAudit({ ...audit, basis: "HISTORY" }));
        for (const forced_groups of [
          groups.slice(1),
          groups.slice(0, -1),
          groups.toReversed(),
          [{ ...groups[0], start: 0 }, ...groups.slice(1)],
          [{ ...groups[0], sha256: hash("forged") }, ...groups.slice(1)],
          [{ ...groups[0], input_ids: [id()] }, ...groups.slice(1)],
          [
            { ...groups[0], unattributed: true, input_ids: [] },
            ...groups.slice(1),
          ],
        ])
          assert.throws(() =>
            verifyCropPublication(
              store,
              [job, updated],
              [emit({ forced_groups })],
            ),
          );
        const result = commit();
        assert.equal(result.filter((m) => "secretary_input" in m).length, 1);
        assert.deepEqual(
          store.read(
            input.store.get<Context>("Context", host.session.last_context_id!)
              .raw_context,
          ),
          input.messages,
        );
        assert.deepEqual((await f.restart()).host.previewContext(), result);
      });
    },
    { model },
  ));

test("P13 projection proves unattributed history, whole parallel calls and a legal leading user", () =>
  withApp(
    "p13-protocol-",
    stream(),
    async ({ app }) => {
      const { store, host } = app;
      const session = host.sessionID,
        cs = memory(app).id;
      const calls = ["first", "second"].map((id) => ({
        type: "toolCall",
        name: "memory_search",
        arguments: {},
        id,
      }));
      const history = [
        { role: "system", content: "pinned", timestamp: 1 },
        { role: "user", content: "unattributed", timestamp: 2 },
        {
          role: "assistant",
          content: calls,
          stopReason: "toolUse",
          timestamp: 3,
        },
        ...calls.toReversed().map(({ id }) => ({
          role: "toolResult",
          toolName: "memory_search",
          toolCallId: id,
          content: [{ type: "text", text: id }],
          isError: false,
          timestamp: 4,
        })),
        {
          role: "assistant",
          content: [{ type: "text", text: "reply" }],
          stopReason: "stop",
          timestamp: 5,
        },
        { role: "user", content: "retained next turn", timestamp: 6 },
      ] as AgentMessage[];
      const groups = forcedUnits(
        store,
        session,
        cs,
        history,
        controlMessages(store, session, history),
      );
      assert.deepEqual(
        groups.map((g) => [g.start, g.count, g.unattributed]),
        [
          [1, 1, true],
          [2, 3, false],
          [5, 1, false],
          [6, 1, true],
        ],
      );
      assert.equal(groups[1].sha256, hash(JSON.stringify(history.slice(2, 5))));
      // The same user and reply objects occur twice. Removing the first
      // turn preserves original adjacency; retaining its user and the second
      // reply produces the same bytes but an invalid gap in the source.
      const repeated = [
        history[0],
        history[1],
        history[5],
        history[1],
        history[5],
      ];
      assert.deepEqual(
        replayForced(store, session, cs, repeated, [], [0, 3, 4]),
        [history[0], history[1], history[5]],
      );
      assert.throws(
        () => replayForced(store, session, cs, repeated, [], [0, 1, 4]),
        /FORCED_PROOF/,
      );
      const replay = (g: typeof groups) =>
        replayForced(store, session, cs, history, g);
      assert.throws(() => replay(groups.slice(0, 1)), /FORCED_PROOF/);
      assert.throws(() => replay(groups.slice(0, 2)), /FORCED_PROOF/);
      assert.throws(
        () => replay([groups[0], { ...groups[1], count: 2 }, groups[2]]),
        /FORCED_PROOF/,
      );
      assert.deepEqual(replay(groups.slice(0, 3)), [
        history[0],
        history.at(-1),
      ]);
      assert.throws(
        () => replayForced(store, session, cs, history.toSpliced(3, 1), groups),
        /tool boundary/,
      );
    },
    { model },
  ));

import { Wakeups } from "../../../src/pi_secretary/src/wakeups.ts";
import { failuresFor } from "../../../src/pi_secretary/src/failure-handling.ts";
import type { Input } from "../../../src/pi_secretary/src/contracts.ts";

for (const kind of ["TIMER", "failure_action"] as const)
  test(
    "P13 projection stops at a handled " +
      kind +
      " user and preserves its reply",
    () =>
      withApp(
        "p13-kept-turn-",
        countStream({
          main: (_call, n) =>
            kind === "TIMER" && n === 2
              ? [
                  {
                    type: "toolCall",
                    id: "control-state",
                    name: "memory_state",
                    arguments: { view: "authority" },
                  },
                ]
              : textReply("turn " + n),
        }).stream,
        async (f) => {
          const { store, host, scheduler } = f.app;
          const old = host.accept(large.repeat(14));
          await host.drain();
          let inputID: string;
          if (kind === "TIMER") {
            let now = Date.now();
            const timers = new Wakeups(store, host.sessionID, () => now);
            const created = timers.schedule(
              id(),
              {
                at: new Date(now + 1).toISOString(),
                note: "check pending work",
              },
              [...store.inputAcceptedEventIDs(old.id)],
            );
            now++;
            timers.fireDue();
            inputID = timers.get(created.timer_id).input_id!;
          } else {
            const plan = scheduler.propose(
              "synthetic initialization failure",
              id(),
              host.sessionID,
            );
            store.commit([
              revise(plan, {
                state: "INIT_FAILED",
                initialization_error: "fixture",
              }),
            ]);
            inputID = host.accept("", id(), "MASTER", [], {
              failure_key: failuresFor(store).initKey(plan.id)!,
              action: "DISMISS",
              expected_revision: "0",
            }).id;
          }
          await host.drain();
          assert.equal(store.get<Input>("Input", inputID).state, "HANDLED");
          await activeFixture(f, async (f) => {
            const { store, host } = f.app;
            const current = host.previewContext();
            const wanted = [current[0], ...current.slice(3)];
            const protectedTurn = wanted[1];
            assert("secretary_input" in protectedTurn);
            assert.equal(
              (protectedTurn.secretary_input as { input_id: string }).input_id,
              inputID,
            );
            assert.equal(wanted[2].role, "assistant");
            if (kind === "TIMER") assert.equal(wanted[3].role, "toolResult");
            const contextWindow = windowFor(wanted);
            const input = args(f.app, contextWindow);
            for (const ready of [true, false]) {
              const candidate = buildHardCap({
                ...input,
                replacementHeader: input.layout!.header,
                searchReady: ready,
                indexedSequence: ready ? store.sequence : null,
              });
              assert(
                candidate.before.estimated_tokens >
                  candidate.before.usable_input_tokens,
              );
              assert(candidate.after.estimated_tokens <= candidate.capTokens);
              assert.deepEqual(
                candidate.replacement.map((m) => m.role),
                wanted.slice(0, wanted.length - 3).map((m) => m.role),
              );
              assert.deepEqual(candidate.projected, wanted);
              assert.equal(candidate.forced_groups.length, ready ? 0 : 2);
              assert.equal(candidate.reply_event_ids.length, ready ? 1 : 0);
            }
            const checked = staged(f.app, contextWindow, kind === "TIMER");
            const retained = checked.commit();
            assert.deepEqual(retained, wanted);
            const replay = (
              messages: AgentMessage[],
              sessionID = host.sessionID,
            ) => replayForced(store, sessionID, memory(f.app).id, messages, []);
            const assistant = wanted.findLast((m) => m.role === "assistant")!;
            assert.throws(
              () => replay([wanted.at(-3)!, assistant]),
              /FORCED_PROOF/,
            );
            // Current, unhandled inputs and non-turn controls cannot legitimize an orphan.
            assert.throws(
              () => replay([wanted.at(-1)!, assistant]),
              /FORCED_PROOF/,
            );
            assert.throws(
              () => replay([wanted.at(-2)!, assistant]),
              /FORCED_PROOF/,
            );
            assert.throws(
              () => replay([protectedTurn, assistant], id()),
              /FORCED_PROOF/,
            );
            assert.throws(
              () => replay([{ ...protectedTurn, timestamp: 0 }, assistant]),
              /FORCED_PROOF/,
            );
            assert.deepEqual((await f.restart()).host.previewContext(), wanted);
          });
        },
        { model },
      ),
  );

test("P13 projection segment stops after an orphan call chain without crossing into later turns", () =>
  withApp(
    "p13-segment-tools-",
    countStream({
      main: (_c, n) =>
        n === 1 || n === 3
          ? [
              {
                type: "toolCall",
                name: "memory_state",
                id: "old-tool-" + n,
                arguments: { view: "authority" },
              },
            ]
          : textReply("same reply"),
    }).stream,
    async (f) => {
      const { host } = f.app;
      const old = host.accept(large.repeat(14));
      await host.drain();
      host.accept("later tool turn");
      await host.drain();
      host.accept("last text turn");
      await host.drain();
      await activeFixture(f, async (f) => {
        const current = f.app.host.previewContext();
        assert.deepEqual(
          current.slice(1, 9).map((m) => m.role),
          [
            "user",
            "assistant",
            "toolResult",
            "assistant",
            "user",
            "assistant",
            "toolResult",
            "assistant",
          ],
        );
        // A slightly tighter target is reached after the final reply of
        // that same turn. The orphan tool pair was already retained.
        const expected = current.toSpliced(1, 4);
        const later = args(
          f.app,
          windowFor(current.filter((_, i) => i !== 1 && i !== 4)),
        );
        const crossed = buildHardCap({
          ...later,
          replacementHeader: later.layout!.header,
        });
        assert.deepEqual(
          crossed.hard_inputs.map((i) => i.input_id),
          [old.id],
        );
        assert.equal(crossed.reply_event_ids.length, 1);
        assert.deepEqual(
          crossed.forced_groups.map((g) => g.count),
          [2],
        );
        assert.deepEqual(crossed.projected, expected);
        // Removing only the first user hits 35%, but its call and its answer
        // would then be detached. The next turn has its own intact tool pair.
        const { candidate, commit } = staged(
          f.app,
          windowFor(current.toSpliced(1, 1)),
        );
        assert.deepEqual(
          candidate.hard_inputs.map((i) => i.input_id),
          [old.id],
        );
        assert.deepEqual(
          candidate.forced_groups.map((g) => [g.start, g.count]),
          [
            [1, 2],
            [3, 1],
          ],
        );
        assert.deepEqual(candidate.continuation_event_ids, []);
        assert.deepEqual(commit(), expected);
        assert.deepEqual((await f.restart()).host.previewContext(), expected);
      });
    },
    { model },
  ));

test("P13 projection segment rejects reparenting a reply to an earlier pinned user", () =>
  withApp(
    "p13-segment-pinned-",
    stream(),
    async (f) => {
      const { host, store } = f.app;
      const warmup = host.accept("warmup");
      await host.drain();
      let now = Date.now();
      const timers = new Wakeups(store, host.sessionID, () => now);
      timers.schedule(
        id(),
        { at: new Date(now + 1).toISOString(), note: "read status" },
        [...store.inputAcceptedEventIDs(warmup.id)],
      );
      now++;
      timers.fireDue();
      await host.drain();
      host.accept(large.repeat(14));
      await host.drain();
      host.accept("later user");
      await host.drain();
      await activeFixture(f, async (f) => {
        const { store, host } = f.app;
        const current = host.previewContext();
        assert.equal(current[3].role, "user");
        assert.equal(current[6].role, "assistant");
        const detached = [current[0], current[3], ...current.slice(6)];
        const expected = [current[0], current[3], ...current.slice(7)];
        const { candidate, commit, input, job, updated, emit } = staged(
          f.app,
          windowFor(detached),
        );
        const forced = buildHardCap({
          ...input,
          searchReady: false,
          indexedSequence: null,
          replacementHeader: input.layout!.header,
        });
        const forged = putEvidence(store, detached.slice(0, -3));
        const after = requestBudget(input.model, detached);
        const changes = [
          {
            ...job,
            candidate_ref: forged,
            target_reached: after.occupancy <= 0.3,
          },
          {
            ...updated,
            context_compaction: {
              ...updated.context_compaction!,
              messages_ref: forged,
            },
          },
        ];
        assert(after.estimated_tokens <= capTokens(after));
        for (const result of [candidate, forced]) {
          assert.deepEqual(
            result.replacement.map((m) => m.role),
            ["system", "user", "user", "assistant"],
          );
          assert.deepEqual(result.projected, expected);
          // Bind a matching CAS and audit to the invalid survivor. Both a safe
          // reply forgery and a one-unit-short forced prefix must be rejected.
          const event = emit({
            after,
            target_reached: after.occupancy <= 0.3,
            ...trimAmounts(result.before, after),
            hard_inputs: result.hard_inputs,
            reply_event_ids: result.reply_event_ids.slice(0, -1),
            forced_groups: result.forced_groups.slice(0, -1),
          });
          assert(validTrimAudit(store.read(event.payload)));
          assert.throws(
            () => verifyCropPublication(store, changes, [event]),
            /FORCED_PROOF/,
          );
        }
        assert.deepEqual(commit(), expected);
        assert.deepEqual((await f.restart()).host.previewContext(), expected);
      });
    },
    { model },
  ));
