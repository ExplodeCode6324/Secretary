import assert from "node:assert/strict";
import test from "node:test";
import { legacyPlan } from "./summary-legacy.ts";
import { contentText } from "@earendil-works/pi-ai";
import type {
  CompactionJob,
  ModelCall,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import { summaryAuthorities } from "../../../src/pi_secretary/src/summary-authority.ts";
import {
  OUTPUT_SHAPES_V5,
  feedbackMask,
  outputFeedback,
} from "../../../src/pi_secretary/src/summary-output.ts";
import {
  assertSummaryAuthorityPolicy,
  assertSummaryCheckpoint,
  createSummaryPlan,
  parseSummarySegment,
  revalidateSummaryOutput,
  runSummary,
  segmentFeedbackMask,
  summarySegmentRequest,
  type SummaryCandidate,
  type SummaryPlan,
} from "../../../src/pi_secretary/src/summary.ts";
import { input } from "../issue145/helpers/wp4.ts";
import {
  advanceRetryClock,
  countStream,
  itemCandidate,
  memory,
  summaryReply,
  textReply,
  withApp,
  workingCycles,
} from "../issue147/helpers/regression-harness.ts";

const model = { ...fixtureModel, contextWindow: 200000, maxTokens: 16384 };
const fact = "The roof was repaired.";
const rule = "Keep the lift locked.";
const paraphrase = "Lock the lift.";
const conflict = "The two reports disagree about the wiring.";
const invention = "Paint the lift every week.";
const text = [fact, rule, conflict].join(" ");
const fresh = {
  summary: fact,
  tier: "ACTIVE",
  goals: [],
  decisions: [],
  constraints: [paraphrase],
  open_questions: [conflict],
  unfulfilled_commitments: [],
  task_refs: [],
  pending_owner: null,
};
const fixed =
  "For new items, cite the exact constraint and verbatim source_quote in constraint_sources or omit only invented rules. Keep real constraints. Never invent evidence.";

test("one bounded hint covers all nine missing fields, fresh citation and original categories", () => {
  const malformed = [{}, { constraints: ["do not echo me"] }, {}];
  const mask = feedbackMask(malformed, 4096, () => false);
  assert.equal(mask, 1023);
  const error = [
    "SUMMARY_CONSTRAINT_PLACEMENT",
    "SUMMARY_TERMINAL_CONSTRAINT",
    "SUMMARY_INVALID_ITEM_ID",
    "SUMMARY_INVALID_CONSTRAINT_ADDITION",
    "SUMMARY_CONFLICTING_CONSTRAINT",
    "secret-key",
  ].join(" ");
  const all = outputFeedback(error, true, mask)!;
  assert.ok(
    all.startsWith(
      "Missing: tier,summary,goals,constraints,decisions,open_questions,unfulfilled_commitments,task_refs,pending_owner.",
    ),
  );
  for (const phrase of [
    fixed,
    "Root only",
    "COMPLETED/CANCELLED",
    "item_id",
    "source_quote",
    "Mirror",
    "retracted",
    "full JSON",
    "facts and conflicts",
  ])
    assert.ok(all.includes(phrase));
  assert.doesNotMatch(all, /secret-key|do not echo me/);
  assert.equal(all.split(fixed).length, 2);
  for (let n = 0; n <= mask; n++) {
    const hint = outputFeedback(error, true, n)!;
    assert.ok(hint.length <= 512);
    const escaped = (s: string) =>
      Buffer.byteLength(JSON.stringify(JSON.stringify(s)));
    assert.ok(escaped(hint) <= escaped("\u0001".repeat(512)));
  }
  const unknown = () => {
    throw Error("should not inspect");
  };
  for (const rows of [
    null,
    [],
    [null, {}],
    [[], {}],
    Array(13).fill({}),
    [fresh, { summary: "🍉".repeat(1024) }],
  ])
    assert.equal(feedbackMask(rows, 4096, unknown), 0);
  for (const row of [
    { ...fresh, constraints: [] },
    { ...fresh, item_id: null },
    { ...fresh, item_id: "" },
    { ...fresh, item_id: id() },
    {
      ...fresh,
      constraint_sources: [{ constraint: paraphrase, source_quote: "forged" }],
    },
  ])
    assert.equal(feedbackMask([row], 4096, unknown), 0);
});

test("only current, visible, authentic literal matches suppress the new-item hint", () =>
  withApp(
    "feedback-source-",
    countStream().stream,
    async ({ app }) => {
      const { store } = app;
      const source = await input(app, text),
        other = await input(app, "Other events.");
      const loopID = id();
      const refs = [store.eventById(source)!.payload];
      const plan = createSummaryPlan({
        model,
        refs,
        items: [],
        ordinary: true,
        commitments: [],
        sources: [
          { id: source, text },
          { id: other, text: "Other events." },
        ],
        authorities: summaryAuthorities(store, [], [source, other]),
      });
      const candidate = { items: [], completed: 0 };
      const mask = (value: string, parts: unknown[], field?: unknown) => {
        const row = {
          ...fresh,
          decisions: undefined,
          constraints: [value],
          constraint_sources: field,
        };
        return segmentFeedbackMask(
          store,
          { ...plan, chunks: [JSON.stringify(parts)] },
          candidate,
          loopID,
          1,
          JSON.stringify({ items: [row] }),
        );
      };
      const parts = [
        { source_id: source, offset: 0, fragment: "Keep the " },
        { source_id: source, offset: 9, fragment: "lift locked." },
      ];
      assert.equal(mask(rule, parts), 16);
      assert.equal(
        mask(rule, [parts[0], { ...parts[1], source_id: other }]),
        528,
      );
      assert.equal(
        mask(rule, [
          { source_id: source, fragment: "Other events." },
          { source_id: other, fragment: rule },
        ]),
        528,
      );
      assert.equal(
        mask("wrapper", [{ source_id: source, fragment: "wrapper" }]),
        528,
      );
      assert.equal(mask(rule, [{ source_id: id(), fragment: rule }]), 528);
      assert.equal(mask(rule, []), 528);
      assert.equal(
        mask(paraphrase, parts, [
          { constraint: paraphrase, source_quote: rule },
        ]),
        16,
      );
      assert.equal(
        mask(paraphrase, parts, [
          { constraint: paraphrase, source_quote: "forged" },
        ]),
        16,
      );
      assert.equal(
        mask(paraphrase, parts, [{ constraint: rule, source_quote: rule }]),
        528,
      );
      for (const raw of [
        "{",
        JSON.stringify({ items: [{}, false] }),
        JSON.stringify({
          items: [{ summary: "a".repeat(plan.max_candidate_bytes) }],
        }),
      ])
        assert.equal(
          segmentFeedbackMask(store, plan, candidate, loopID, 1, raw),
          0,
        );
      const damaged = { ...plan, chunks: ["[broken"] };
      assert.equal(
        segmentFeedbackMask(
          store,
          damaged,
          candidate,
          loopID,
          1,
          JSON.stringify({ items: [{}] }),
        ),
        0,
      );
      const closed = itemCandidate({
        summary: "Roof",
        source_refs: refs,
        item_id: id(),
        state: "CANCELLED",
        constraints: [rule],
      });
      const parse = (rows: unknown[]) =>
        parseSummarySegment({
          store,
          plan,
          candidate: { items: [closed], completed: 0 },
          refs,
          loopID,
          attempt: 1,
          ordinary: true,
          text: JSON.stringify({ items: rows }),
        });
      const omit = { ...closed, constraints: [] };
      const literal = { ...fresh, constraints: [rule] };
      const falseSource = {
        constraint: invention,
        source_quote: "Wiring proof",
      };
      assert.throws(
        () =>
          parse([
            omit,
            {
              ...literal,
              constraints: [rule, invention],
              constraint_sources: [falseSource],
            },
          ]),
        /SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT/,
      );
      assert.throws(
        () => parse([omit, { ...literal, constraint_sources: [falseSource] }]),
        /SUMMARY_INVALID_NEW_CONSTRAINT_SOURCE/,
      );
      assert.throws(
        () => parse([{ ...closed, constraints: [paraphrase] }, literal]),
        /SUMMARY_TERMINAL_CONSTRAINT/,
      );
      const accepted = parse([omit, literal]);
      assert.deepEqual(accepted.items[0].constraints, [rule]);
      assert.equal(accepted.items[1].summary, fact);
      assert.deepEqual(accepted.items[1].open_questions, [conflict]);
      assert.deepEqual(accepted.items[1].constraints, [rule]);
    },
    { model },
  ));

for (const fix of [
  "cite",
  "omit invented",
  "omit invented and forged citation",
] as const)
  test(
    "a scripted correction preserves both the fact and conflict: " + fix,
    () => {
      const calls = countStream();
      return withApp(
        "feedback-pair-",
        calls.stream,
        async (f) => {
          await input(f.app, text);
          const source_ref = f.app.store
            .events("main.message")
            .find(
              (e) => f.app.store.read<AgentMessage>(e.payload).role === "user",
            )!.event_id;
          const repaired =
            fix === "cite"
              ? {
                  ...fresh,
                  constraint_sources: [
                    { constraint: paraphrase, source_ref, source_quote: rule },
                  ],
                }
              : { ...fresh, constraints: [rule] };
          const invalid =
            fix === "cite"
              ? fresh
              : {
                  ...fresh,
                  constraints: [rule, invention],
                  ...(fix === "omit invented"
                    ? {}
                    : {
                        constraint_sources: [
                          {
                            constraint: invention,
                            source_ref,
                            source_quote: "A forged note.",
                          },
                        ],
                      }),
                };
          calls.script.summary = (_, n) =>
            summaryReply([n === 1 ? invalid : repaired]);
          await f.app.host.compact(false);
          const job = () =>
            f.app.store.all<CompactionJob>("CompactionJob").at(-1)!;
          const failed = job();
          assert.equal(failed.state, "FAILED");
          assert.match(
            failed.validation_errors.at(-1)!,
            /SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT/,
          );
          assert.equal(workingCycles(f.app)[0].proof_ref, null);
          await f.restart();
          await advanceRetryClock(f.app, 600);
          await f.app.host.compact(false);
          assert.equal(
            job().state,
            "COMMITTED",
            job().validation_errors.join(" "),
          );
          assert.equal(job().id, failed.id);
          const wire = calls.calls.filter((c) => c.role === "summary");
          assert.equal(wire.length, 2);
          const message = (wire[1].messages as AgentMessage[]).at(-1)!;
          assert.equal(message.role, "user");
          const hint = JSON.parse(contentText(message.content)).previous_error;
          assert.equal(
            hint.includes(fixed),
            fix !== "omit invented and forged citation",
          );
          const [actual] = memory(f.app).items;
          assert.equal(actual.summary, fact);
          assert.deepEqual(actual.open_questions, [conflict]);
          assert.deepEqual(actual.constraints, repaired.constraints);
          assert.ok(workingCycles(f.app)[0].proof_ref);
        },
        { model },
      );
    },
  );

test("failure advice stays with its owner and segment, corruption blocks publication, a new error replaces it", () => {
  const calls = countStream({
    summary: (_, n) =>
      summaryReply([
        n === 1 ? { ...fresh, decisions: undefined, goals: undefined } : fresh,
      ]),
  });
  return withApp(
    "feedback-damage-",
    calls.stream,
    async (f) => {
      await input(f.app, text);
      await f.app.host.compact(false);
      const job = () => f.app.store.all<CompactionJob>("CompactionJob").at(-1)!;
      const failed = job();
      assert.equal(failed.state, "FAILED");
      const read = () =>
        f.app.store.read<{ plan: SummaryPlan; candidate: SummaryCandidate }>(
          job().progress_ref!,
        );
      const { plan, candidate } = read();
      assert.match(candidate.feedback!, /^00214[0-9a-f]{64}$/);
      const request = summarySegmentRequest(
        plan,
        candidate,
        [],
        failed.id,
        0,
        1,
        true,
      );
      assert.match(
        JSON.parse(request.text).previous_error,
        /Missing: goals,decisions\./,
      );
      const changed = {
        ...candidate,
        feedback: "00000" + candidate.feedback!.slice(5),
      };
      for (const damaged of [
        changed,
        { ...candidate, feedback: undefined },
        { ...candidate, feedback: "oversize".repeat(30) },
        { ...candidate, completed: 1 },
        { ...candidate, previous_error: null },
        { ...candidate, feedback: "fffff" + candidate.feedback!.slice(5) },
        { ...candidate, missing_addition_mirror: true as const },
      ])
        assert.throws(
          () => assertSummaryCheckpoint(plan, damaged, failed.id),
          /SUMMARY_OUTPUT_CHECKPOINT_MISMATCH/,
        );
      assert.throws(
        () => assertSummaryCheckpoint(plan, candidate, id()),
        /SUMMARY_OUTPUT_CHECKPOINT_MISMATCH/,
      );
      assert.throws(
        () => revalidateSummaryOutput(f.app.store, plan, candidate, []),
        /SUMMARY_OUTPUT_CHECKPOINT_MISMATCH/,
      );
      f.app.store.commit([
        revise(failed, {
          progress_ref: f.app.store.put({ ...read(), candidate: changed }),
        }),
      ]);
      await f.restart();
      await advanceRetryClock(f.app, 600);
      await f.app.host.compact(false);
      assert.equal(calls.counts.summary, 1);
      assert.match(
        job().validation_errors.at(-1)!,
        /SUMMARY_OUTPUT_CHECKPOINT_MISMATCH/,
      );
      assert.equal(job().final_candidate_ref, undefined);
      assert.equal(workingCycles(f.app)[0].proof_ref, null);
      f.app.store.commit([
        revise(job(), { progress_ref: failed.progress_ref }),
      ]);
      await advanceRetryClock(f.app, 3000);
      await f.app.host.compact(false);
      assert.equal(calls.counts.summary, 2);
      assert.match(read().candidate.feedback!, /^10200[0-9a-f]{64}$/);
      const later = summarySegmentRequest(
        plan,
        read().candidate,
        [],
        failed.id,
        0,
        3,
        true,
      );
      const hint = JSON.parse(later.text).previous_error;
      assert.ok(hint.includes(fixed));
      assert.doesNotMatch(hint, /Missing:/);
    },
    { model },
  );
});

test("v1 and v2 recover the old prompt, bytes and stored response under their own markers", () => {
  const calls = countStream({
    summary: () => summaryReply([{ ...fresh, constraints: [] }]),
  });
  return withApp(
    "feedback-legacy-",
    calls.stream,
    async (f) => {
      const options = {
        model,
        refs: [f.app.store.put(text)],
        items: [],
        ordinary: true,
        commitments: [],
        sources: [{ id: id(), text }],
      };
      const modern = createSummaryPlan(options);
      for (const contract of [
        {
          version: "ordinary-summary-output-v1",
          hash: "0ba4a5591922275aabd174fc4e60488bac3923710d77ecc51c083bba1332afb5",
        },
        {
          version: "ordinary-summary-output-v2",
          hash: "8ae52e2d136a0b3f70d0f6f6e59c1b64375648174c79448da7326be44caa3715",
          item_semantic_at: {},
        },
      ]) {
        const plan = legacyPlan(modern, contract);
        const loopID = id();
        const candidate = {
          items: [],
          completed: 0,
          ordinary_output_hash: contract.hash,
          previous_error: "INVALID_WorkItem: decisions",
        };
        assertSummaryAuthorityPolicy(f.app.store, plan, []);
        const run = () =>
          runSummary({
            ...options,
            plan,
            candidate,
            loopID,
            stream: calls.stream,
            round: 1,
            store: f.app.store,
            sessionID: f.app.host.sessionID,
            consciousnessRevision: 1,
            checkpoint: () => {},
          });
        const old = await run();
        const count = calls.counts.summary;
        const saved = f.app.store.all<ModelCall>("ModelCall").at(-1)!;
        const request = summarySegmentRequest(
          plan,
          candidate,
          [],
          loopID,
          0,
          1,
          true,
        );
        assert.equal(
          JSON.parse(request.text).previous_error,
          "Check JSON, required fields and limits. Return complete JSON preserving facts and conflicts.",
        );
        const message = (calls.calls.at(-1)!.messages as AgentMessage[]).at(
          -1,
        )!;
        assert.equal(message.role, "user");
        assert.equal(contentText(message.content), request.text);
        await f.restart();
        assert.deepEqual(await run(), old);
        assert.equal(calls.counts.summary, count);
        assert.deepEqual(
          f.app.store.get<ModelCall>("ModelCall", saved.id),
          saved,
        );
        revalidateSummaryOutput(f.app.store, plan, old, []);
      }
    },
    { model },
  );
});

test("citation guidance separates source IDs from item IDs across successive segments", () =>
  withApp(
    "summary-new-items-",
    countStream().stream,
    async ({ app }) => {
      const { store } = app;
      const secondRule = "Log each inspection.";
      const sources = [];
      for (const value of [text, secondRule]) {
        const body = value + " Archive.".repeat(950);
        sources.push({ id: await input(app, body), text: body });
      }
      const ids = sources.map((s) => s.id);
      const refs = ids.map((key) => store.eventById(key)!.payload);
      const plan = createSummaryPlan({
        model,
        refs,
        items: [],
        ordinary: true,
        commitments: [],
        sources,
        authorities: summaryAuthorities(store, [], ids),
      });
      assert.equal(plan.chunks.length, 2);
      assert.doesNotMatch(
        plan.system,
        /constraint_additions|constraint_retractions/,
      );
      assert.match(plan.system, /source_authority/);
      assert.match(plan.system, /resolutions/);
      const loopID = id();
      const prior = {
        items: [],
        completed: 0,
        ordinary_output_hash: plan.ordinary_output!.hash,
      };
      const packet = (c: SummaryCandidate) =>
        JSON.parse(summarySegmentRequest(plan, c, [], loopID, 0, 0, true).text);
      const parse = (candidate: SummaryCandidate, response: unknown) =>
        parseSummarySegment({
          store,
          refs,
          loopID,
          plan,
          candidate,
          attempt: 1,
          ordinary: true,
          text: JSON.stringify(response),
        });
      const start = packet(prior);
      assert.deepEqual(start.previous_items, []);
      assert.equal(Object.keys(start).at(-1), "output_contract");
      const shape = start.output_contract;
      assert.deepEqual(shape, OUTPUT_SHAPES_V5.newOnly);
      assert.deepEqual(shape.constraint_additions, []);
      assert.deepEqual(shape.constraint_retractions, []);
      assert.ok(!("root_edits" in shape) && !("existing_item" in shape));
      assert.match(shape.new_item, /constraint_sources .* without item_id/);
      assert.match(shape.new_item, /Copy constraint exactly from constraints/);
      assert.match(shape.new_item, /current authorized raw text verbatim/);
      const citation = {
        source_ref: ids[0],
        source_quote: rule,
        constraint: paraphrase,
      };
      assert.throws(
        () => parse(prior, { items: [fresh] }),
        /SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT/,
      );
      assert.throws(
        () =>
          parse(prior, {
            items: [fresh],
            constraint_additions: [{ ...citation, item_id: ids[0] }],
          }),
        /^Error: SUMMARY_INVALID_ITEM_ID SUMMARY_INVALID_CONSTRAINT_ADDITION$/,
      );
      const first = parse(prior, {
        items: [
          { ...fresh, constraints: [], open_questions: [] },
          { ...fresh, summary: "Lift", constraint_sources: [citation] },
        ],
        constraint_additions: [],
        constraint_retractions: [],
      });
      const [history, topic] = first.items;
      assert.deepEqual(history.constraints, []);
      assert.equal(history.summary, fact);
      assert.deepEqual(topic.constraints, [paraphrase]);
      assert.deepEqual(topic.open_questions, [conflict]);
      assert.ok(!ids.includes(topic.item_id));
      const next = packet(first);
      assert.deepEqual(next.previous_items, first.items);
      assert.deepEqual(next.output_contract, OUTPUT_SHAPES_V5.mixed);
      assert.equal(next.output_contract.new_item, shape.new_item);
      assert.match(
        next.output_contract.existing_item,
        /exact previous item_id once/,
      );
      assert.match(
        next.output_contract.root_edits,
        /item_id,constraint,source_quote,source_ref/,
      );
      assert.match(
        next.output_contract.root_edits,
        /Never use evidence IDs as item_id/,
      );
      const edit = {
        item_id: topic.item_id,
        constraint: secondRule,
        source_ref: ids[1],
        source_quote: secondRule,
      };
      const second = parse(first, {
        items: [{ ...topic, constraints: [paraphrase, secondRule] }],
        constraint_additions: [edit],
      });
      assert.equal(second.completed, 2);
      assert.equal(second.items[0].item_id, topic.item_id);
      assert.deepEqual(second.items[0].constraints, [paraphrase, secondRule]);
      assert.deepEqual(
        second.constraint_additions?.map((r) => r.authority?.id),
        ids,
      );
      revalidateSummaryOutput(store, plan, second, []);
    },
    { model },
  ));

test("root edits reject a mirrored string before and after repairing the retraction", () => {
  const replacement = "Lock the lift after closing.";
  const correction = "Replace the prior lift rule. " + replacement;
  const calls = countStream({ main: () => textReply("Recorded.") });
  return withApp(
    "root-edits-",
    calls.stream,
    async (f) => {
      for (const value of [text, correction])
        await input(f.app, value + " Archive.".repeat(950));
      const initial = memory(f.app);
      const job = () =>
        f.app.store
          .all<CompactionJob>("CompactionJob")
          .findLast((j) => j.mode === "WORKING_MEMORY")!;
      const saved = () =>
        f.app.store.read<{ plan: SummaryPlan; candidate: SummaryCandidate }>(
          job().progress_ref!,
        );
      const history = { ...fresh, constraints: [], open_questions: [] };
      const topic = { ...fresh, summary: "Lift", constraints: [rule] };
      const packets: {
        chunk: number;
        previous_items: { item_id: string }[];
        source_authority: { id: string }[];
        previous_error: string | null;
      }[] = [];
      calls.script.summary = (call, n) => {
        const message = (call.messages as AgentMessage[]).at(-1)!;
        assert.equal(message.role, "user");
        const p = JSON.parse(contentText(message.content));
        packets.push(p);
        if (n === 1) return summaryReply([history, topic]);
        const [before, old] = p.previous_items;
        return textReply(
          JSON.stringify({
            items: [
              { ...topic, item_id: old.item_id, constraints: [replacement] },
              { ...history, item_id: before.item_id },
            ],
            constraint_retractions: [
              {
                item_id: old.item_id,
                constraint: rule,
                ...(n === 2
                  ? {}
                  : {
                      source_quote: correction,
                      source_ref: p.source_authority[0].id,
                    }),
              },
            ],
            constraint_additions: [replacement],
          }),
        );
      };
      const invalid =
        "SUMMARY_INVALID_ITEM_ID SUMMARY_INVALID_CONSTRAINT_ADDITION";
      const failed = (error: string) => {
        assert.equal(job().state, "FAILED");
        assert.equal(job().validation_errors.at(-1), "Error: Error: " + error);
        assert.equal(job().final_candidate_ref, undefined);
        assert.deepEqual(job().covered_event_ids, []);
        assert.equal(saved().candidate.completed, 1);
        assert.deepEqual(memory(f.app), initial);
        assert.equal(workingCycles(f.app)[0].proof_ref, null);
        assert.equal(calls.counts.extraction, 0);
      };
      let now = Date.now();
      retryRuntime.set(f.app.store, { now: () => now });
      await f.app.host.compact(false);
      failed("SUMMARY_INVALID_CONSTRAINT_RETRACTION " + invalid);
      assert.equal(calls.counts.summary, 2);
      const first = job();
      const { plan, candidate } = saved();
      assert.deepEqual(packets[0].previous_items, []);
      assert.equal(plan.chunks.length, 2);
      assert.deepEqual(packets[1].previous_items, candidate.items);
      await f.restart();
      retryRuntime.set(f.app.store, { now: () => now });
      now = Date.parse(first.next_attempt_at!) - 1;
      await f.app.host.compact(false);
      assert.equal(calls.counts.summary, 2);
      now++;
      await f.app.host.compact(false);
      failed(invalid);
      assert.equal(job().id, first.id);
      assert.deepEqual(saved().candidate.items, candidate.items);
      assert.deepEqual(
        packets.map((p) => p.chunk),
        [1, 2, 2],
      );
      assert.deepEqual(packets[2].previous_items, candidate.items);
      assert.equal(assertSummaryCheckpoint(plan, candidate, first.id), 0x42000);
      assert.equal(
        assertSummaryCheckpoint(plan, saved().candidate, first.id),
        0x42000,
      );
      const hint = packets[2].previous_error!;
      assert.match(hint, /source_quote/);
      assert.doesNotMatch(hint, /item_id|target|identity/i);
      for (const call of calls.calls.filter((c) => c.role === "summary"))
        assert.equal(call.system, plan.system);

      // Validate both legal forms against this synthetic segment, without a
      // third dispatch or publishing either result into the failed job.
      const [before, old] = candidate.items;
      const evidence = {
        item_id: old.item_id,
        source_quote: correction,
        source_ref: packets[2].source_authority[0].id,
      };
      for (const additions of [
        [],
        [{ ...evidence, constraint: replacement }],
      ]) {
        const result = parseSummarySegment({
          store: f.app.store,
          plan,
          candidate,
          refs: first.source_refs,
          loopID: first.id,
          attempt: 2,
          ordinary: true,
          text: JSON.stringify({
            items: [
              { ...topic, item_id: old.item_id, constraints: [replacement] },
              { ...history, item_id: before.item_id },
            ],
            constraint_retractions: [{ ...evidence, constraint: rule }],
            constraint_additions: additions,
          }),
        });
        assert.deepEqual(result.items[0].constraints, [replacement]);
        assert.equal(result.items[0].item_id, old.item_id);
        assert.equal(
          result.constraint_additions?.at(-1)?.authority?.id,
          evidence.source_ref,
        );
        revalidateSummaryOutput(f.app.store, plan, result, []);
      }
      failed(invalid);
      assert.equal(calls.counts.summary, 3);
    },
    { model },
  );
});
