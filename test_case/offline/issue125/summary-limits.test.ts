import assert from "node:assert/strict";
import test from "node:test";
import { contentText } from "@earendil-works/pi-ai";
import { requestBudget } from "../../../src/pi_secretary/src/budget.ts";
import type {
  CompactionJob,
  MemoryCommitment,
  ModelCall,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  completedProofs,
  verifyCycleSources,
} from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import { OUTPUT_SHAPES_V5 } from "../../../src/pi_secretary/src/summary-output.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import {
  createSummaryPlan,
  ORDINARY_SUMMARY_SYSTEM,
  parseSummarySegment,
  summarySegmentRequest,
  type SummaryCandidate,
  type SummaryPlan,
} from "../../../src/pi_secretary/src/summary.ts";
import { input } from "../issue145/helpers/wp4.ts";
import {
  countStream,
  memory,
  summaryReply,
  textReply,
  withApp,
  workingCycles,
  type StreamCall,
} from "../issue147/helpers/regression-harness.ts";

process.env.SECRETARY_SUMMARY_REQUEST_OUTPUT_TOKENS = "8192";
process.env.SECRETARY_SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS = "16384";
process.env.SECRETARY_MEMORY_UPDATE_TURNS = "1000";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";
const model = { ...fixtureModel, contextWindow: 200000, maxTokens: 16384 };
const options = {
  model,
  items: [],
  ordinary: true,
  commitments: [],
  sources: [{ id: "one", text: "1" }],
};
const row = {
  tier: "ACTIVE",
  summary: '報😀\n"\\',
  goals: [],
  constraints: [],
  decisions: [],
  open_questions: [],
  unfulfilled_commitments: [],
  task_refs: [],
  pending_owner: null,
};
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

test("length limits count UTF-16 units and the parsed array, with one retry reduction", () =>
  withApp(
    "limits-bytes-",
    countStream().stream,
    async ({ app }) => {
      const { store } = app;
      const refs = [store.put("1")];
      const plan = createSummaryPlan({ ...options, refs });
      const candidate = {
        items: [],
        completed: 0,
        ordinary_output_hash: plan.ordinary_output!.hash,
      };
      const loopID = id();
      const parse = (text: string, attempt = 1, p = plan) =>
        parseSummarySegment({
          store,
          refs,
          loopID,
          plan: p,
          candidate,
          ordinary: true,
          text,
          attempt,
        });
      const output = (length: number) =>
        JSON.stringify({
          items: [{ ...row, summary: row.summary.padEnd(length, "a") }],
        });
      assert.equal(parse(output(1800)).items[0].summary.length, 1800);
      assert.throws(() => parse(output(1801)), /^Error: MEMORY_SUMMARY_LIMIT$/);
      const topics = (n: number) =>
        parse(JSON.stringify({ items: Array(n).fill(row) }));
      assert.equal(topics(12).items.length, 12);
      assert.throws(() => topics(13), /^Error: MEMORY_ITEM_LIMIT$/);
      const goals = (n: number, size: number) =>
        parse(
          JSON.stringify({
            items: [
              { ...row, goals: ["g".repeat(size), ...Array(n - 1).fill("g")] },
            ],
          }),
        );
      assert.equal(goals(16, 1200).items[0].goals[0].length, 1200);
      assert.throws(() => goals(17, 1200), /^Error: MEMORY_FIELD_LIMIT$/);
      assert.throws(() => goals(16, 1201), /^Error: MEMORY_FIELD_LIMIT$/);
      assert.deepEqual(plan.outputs, [8192, 16384]);
      const alternate = createSummaryPlan({
        ...options,
        refs,
        model: { ...model, maxTokens: 6003 },
      });
      assert.equal(alternate.max_candidate_bytes, 3001);
      for (const [p, limits] of [
        [plan, [4096, 3276, 3276, 3276]],
        [alternate, [3001, 2400]],
      ] as const) {
        for (const [round, limit] of limits.entries()) {
          const request = summarySegmentRequest(
            p,
            { ...candidate, ordinary_output_hash: p.ordinary_output!.hash },
            [],
            loopID,
            0,
            round,
            true,
          );
          assert.equal(JSON.parse(request.text).candidate_byte_limit, limit);
          const packet = (size: number) => {
            const items = [
              { ...row, summary: row.summary.padEnd(1300, "o") },
              { ...row, goals: ["A".repeat(700)] },
            ];
            items[1].summary += "b".repeat(size - bytes(items));
            assert.equal(bytes(items), size);
            return { items };
          };
          for (const size of [limit, limit + 1]) {
            const obj = packet(size);
            const compact = JSON.stringify(obj);
            for (const wire of [
              compact,
              JSON.stringify(obj, null, 2),
              compact.replaceAll("報😀", "\\u5831\\ud83d\\ude00"),
            ]) {
              const read = () => parse(wire, round + 1, p);
              if (size > limit) {
                assert.throws(read, {
                  message: `SUMMARY_AGGREGATE_LIMIT: items_bytes=${size}, candidate_byte_limit=${limit}; shorten items while preserving effective constraints`,
                });
              } else {
                const accepted = read();
                assert.deepEqual(
                  accepted.items.map((i) => i.summary),
                  obj.items.map((i) => i.summary),
                );
                assert.ok(
                  bytes(accepted.items) > limit &&
                    bytes(accepted.items) <= p.prior_bytes,
                );
                assert.deepEqual(accepted.items[1].source_refs, refs);
              }
            }
          }
        }
      }
      assert.throws(
        () =>
          parse(
            JSON.stringify({ items: [{ ...row, summary: "報".repeat(1801) }] }),
          ),
        /SUMMARY_AGGREGATE_LIMIT/,
      );
    },
    { model },
  ));

// The original packing probe uses the retry tier, the initial byte ceiling,
// maximum indices and a twice-escaped worst-case hint. Pin its 8180b37 room.
test("length limits retain the small-window reserve for ordinary and World plans", (t) => {
  const before = process.env;
  t.after(() => {
    process.env = before;
  });
  process.env = {
    ...before,
    SECRETARY_SUMMARY_INPUT_TOKENS: "32000",
    SECRETARY_SUMMARY_REQUEST_OUTPUT_TOKENS: "2048",
    SECRETARY_SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS: "4096",
  };
  for (const [system, oldRoom, maxBytes] of [
    [undefined, 6875, 5503],
    [ORDINARY_SUMMARY_SYSTEM, 6651, 5726],
  ] as const) {
    const args = { ...options, system, refs: [] };
    // Independently construct the full probe, including escaped user JSON.
    // Both layouts must fit even if the frozen plan starts with no items.
    const measure = (
      p: SummaryPlan,
      profile = model,
      n = Number.MAX_SAFE_INTEGER,
    ) =>
      Math.min(
        ...[OUTPUT_SHAPES_V5.newOnly, OUTPUT_SHAPES_V5.mixed].map(
          (output_contract) => {
            const content = JSON.stringify({
              previous_items: [],
              commitments: [],
              source_chunk: p.chunks[n] ?? "",
              supplemental_context: p.supplemental_context?.[n] ?? "[]",
              source_authority: [],
              batch: Math.floor(n / 64),
              chunk: n + 1,
              total: Number.MAX_SAFE_INTEGER,
              settings_changes: null,
              previous_error: "\u0001".repeat(512),
              candidate_byte_limit: p.max_candidate_bytes,
              candidate_item_limit: 12,
              enriched_items_byte_limit: p.prior_bytes,
              output_contract,
            });
            const b = requestBudget(
              profile,
              [
                {
                  role: "system",
                  content: [{ type: "text", text: p.system }],
                  timestamp: 0,
                },
                { role: "user", content, timestamp: 0 },
              ],
              { role: "summary", tier: "retry", tools: [] },
            );
            assert.equal(
              b.count_method,
              profile.provider === "deepseek"
                ? "local_tokenizer_envelope_v2"
                : "utf8_bytes_upper_estimate_v1",
            );
            return (
              b.usable_input_tokens -
              b.estimated_tokens -
              p.prior_input_bytes -
              1024
            );
          },
        ),
      );
    process.env.SECRETARY_SUMMARY_INPUT_TOKENS = "32000";
    const plan = createSummaryPlan(args);
    assert.match(
      plan.system,
      /Return 1–12 items, never an empty items array\./,
    );
    assert.match(
      plan.system,
      /Each list <=16 strings, each string <=1200 characters/,
    );
    assert.match(plan.system, /Each summary <=1800 UTF-16 units/);
    assert.match(
      plan.system,
      /JSON\.stringify\(parsed\.items\) <= candidate_byte_limit UTF-8 bytes/,
    );
    assert.doesNotMatch(
      plan.system,
      /summary <=1800 characters|candidate_byte_limit bounds the UTF-8 bytes of JSON\.stringify\(items\)/,
    );
    const first = summarySegmentRequest(
      plan,
      {
        items: [],
        completed: 0,
        ordinary_output_hash: plan.ordinary_output!.hash,
      },
      [],
      id(),
      0,
      0,
      true,
    );
    const body = JSON.parse(first.text);
    assert.equal(body.candidate_item_limit, 12);
    assert.equal(body.candidate_byte_limit, 1024);
    assert.equal(plan.prior_input_bytes, 4160);
    assert.equal(
      plan.prior_bytes,
      plan.max_candidate_bytes + plan.metadata_bytes,
    );
    assert.ok(Buffer.byteLength(plan.system) <= maxBytes);
    const room = measure(plan);
    assert.ok(room >= oldRoom, `new room ${room} < old room ${oldRoom}`);
    process.env.SECRETARY_SUMMARY_INPUT_TOKENS = String(32000 - oldRoom + 256);
    assert.ok(measure(createSummaryPlan(args)) >= 256);
    process.env.SECRETARY_SUMMARY_INPUT_TOKENS = String(32000 - room + 256);
    assert.equal(measure(createSummaryPlan(args)), 256);
    process.env.SECRETARY_SUMMARY_INPUT_TOKENS = String(32000 - room + 255);
    assert.throws(
      () => createSummaryPlan(args),
      /SUMMARY_FIXED_INPUT_CAPACITY_BLOCKED/,
    );
    if (system) continue;
    process.env.SECRETARY_SUMMARY_INPUT_TOKENS = "32000";
    for (const profile of [model, { ...model, provider: "deepseek" }]) {
      const raw = row.summary.repeat(1500);
      const extra = row.summary.repeat(500);
      const packed = createSummaryPlan({
        ...args,
        model: profile,
        sources: [{ id: "one", text: raw }],
        supplements: [
          {
            ref: {
              version: 1,
              source: "log",
              id: "extra",
              revision: 1,
              journal_sequence: 1,
              payload_hash: "a".repeat(64),
              domain: "d",
              genesis: "g",
            },
            role: "older_original",
            status: "ready",
            reason: "test",
            required: true,
            item_ids: [],
            original_event_ids: [],
            complete: true,
            offset: 0,
            end: Array.from(extra).length,
            text: extra,
          },
        ],
      });
      let covered = "",
        history = "";
      let rawSlices = 0;
      for (const [i, chunk] of packed.chunks.entries()) {
        assert.ok(measure(packed, profile, i) >= 0);
        for (const part of JSON.parse(chunk)) {
          assert.equal(history, "");
          assert.equal(part.offset, Array.from(covered).length);
          covered += part.fragment;
          rawSlices++;
        }
        for (const part of JSON.parse(packed.supplemental_context![i])) {
          assert.equal(chunk, "[]");
          assert.equal(part.offset, Array.from(history).length);
          history += part.fragment;
          assert.equal(part.end, Array.from(history).length);
        }
      }
      assert.ok(
        rawSlices > 1 && packed.chunks.filter((c) => c !== "[]").length > 1,
      );
      assert.equal(covered, raw);
      assert.equal(history, extra);
    }
  }
});

function user(call: StreamCall) {
  const last = (call.messages as AgentMessage[]).at(-1)!;
  assert.equal(last.role, "user");
  return contentText(last.content);
}
type Progress = {
  plan: SummaryPlan;
  candidate: SummaryCandidate;
  commitments: MemoryCommitment[];
};
const fact = "One shipment arrived.";
const rule = "Keep the receipts sealed.";
const obligation = "Send a report if the count changes.";
const conflict = "Which count is right, two or three?";
const brief = {
  ...row,
  summary: fact,
  goals: [obligation],
  constraints: [rule],
  open_questions: [conflict],
  pending_owner: "MAIN",
};

for (const retry of ["concise", "both over"] as const)
  test(
    "length limits resume only the rejected middle segment: " + retry,
    () => {
      const calls = countStream({ main: () => textReply("Noted.") });
      return withApp(
        "limits-restart-",
        calls.stream,
        async (f) => {
          const source = [
            fact,
            rule,
            obligation,
            conflict,
            "Notes. ".repeat(4200),
          ].join(" ");
          await input(f.app, source);
          const initial = memory(f.app);
          const holder = () => {
            const jobs = f.app.store
              .all<CompactionJob>("CompactionJob")
              .filter((j) => j.mode === "WORKING_MEMORY");
            assert.equal(jobs.length, 1);
            return jobs[0];
          };
          const saved = () =>
            f.app.store.read<Progress>(holder().progress_ref!);
          const wire = () => calls.calls.filter((c) => c.role === "summary");
          const protectedState = () => {
            const { app } = f;
            const job = holder();
            assert.equal(job.state, "FAILED", job.validation_errors.join(" "));
            assert.equal(job.candidate_ref, null);
            assert.equal(job.final_candidate_ref, undefined);
            assert.deepEqual(job.covered_event_ids, []);
            assert.deepEqual(memory(app), initial);
            assert.deepEqual(
              completedProofs(app.store, app.host.sessionID),
              [],
            );
            const cycles = workingCycles(app);
            assert.equal(cycles.length, 1);
            assert.equal(cycles[0].owner_id, job.id);
            assert.equal(cycles[0].reason, "SUMMARY_REPAIR_REQUIRED");
            assert.equal(cycles[0].proof_ref, null);
            verifyCycleSources(app.store, cycles[0]);
            assert.ok(
              app.host
                .previewContext()
                .some(
                  (m) =>
                    m.role === "user" &&
                    contentText(m.content).includes(source),
                ),
            );
            assert.equal(calls.counts.extraction, 0);
          };
          calls.script.summary = (call, n) => {
            const packet = JSON.parse(user(call));
            if (n === 1) {
              const original = packet.source_authority.find(
                (a: { kind: string }) => a.kind === "MASTER_ORIGINAL",
              );
              return summaryReply([
                {
                  ...brief,
                  constraint_sources: [
                    {
                      constraint: rule,
                      source_quote: rule,
                      source_ref: original.id,
                    },
                  ],
                },
              ]);
            }
            const item = {
              ...brief,
              item_id: packet.previous_items[0].item_id,
            };
            if (n === 2)
              return summaryReply([
                { ...item, summary: "NEVER-ECHO".padEnd(1801, "v") },
              ]);
            if (n === 3 && retry === "both over")
              return summaryReply([{ ...item, summary: "報".repeat(1801) }]);
            return summaryReply([item]);
          };
          let now = Date.now();
          retryRuntime.set(f.app.store, { now: () => now });
          await f.app.host.compact(false);
          const first = holder();
          assert.equal(
            first.validation_errors.at(-1),
            "Error: Error: MEMORY_SUMMARY_LIMIT",
          );
          assert.equal(
            first.next_attempt_at,
            new Date(now + 300000).toISOString(),
          );
          const { plan, candidate, commitments } = saved();
          assert.ok(plan.chunks.length >= 3);
          assert.equal(candidate.completed, 1);
          assert.deepEqual(candidate.attempts, { "0": 1, "1": 1 });
          assert.equal(candidate.previous_error, "Error: MEMORY_SUMMARY_LIMIT");
          assert.match(candidate.feedback!, /^00400[0-9a-f]{64}$/);
          assert.equal(wire().length, 2);
          protectedState();
          const request = (progress: Progress, round: number) =>
            summarySegmentRequest(
              progress.plan,
              progress.candidate,
              progress.commitments,
              first.id,
              0,
              round,
              true,
            );
          const next = request({ plan, candidate, commitments }, 1);
          assert.equal(
            next.requestKey,
            `summary:${plan.version}:${plan.source_hash}:0:1:1`,
          );
          const priorWire = JSON.parse(user(wire()[1]));
          const hint = JSON.parse(next.text).previous_error;
          assert.match(hint, /A summary exceeded/);
          assert.match(hint, /1800 UTF-16/);
          assert.match(hint, /candidate_byte_limit/);
          assert.doesNotMatch(hint, /NEVER-ECHO|1801|receipts/);
          assert.equal(hint.includes(candidate.items[0].item_id), false);
          assert.equal(
            next.text,
            JSON.stringify({
              ...priorWire,
              previous_error: hint,
              candidate_byte_limit: 3276,
            }),
          );
          assert.deepEqual(priorWire.previous_items, candidate.items);
          assert.equal(priorWire.source_chunk, plan.chunks[1]);
          const history = f.app.store.all<ModelCall>("ModelCall");
          await f.restart();
          now += 299999;
          retryRuntime.set(f.app.store, { now: () => now });
          await f.app.host.compact(false);
          protectedState();
          assert.equal(wire().length, 2);
          assert.equal(holder().attempt, 1);
          assert.deepEqual(request(saved(), 1), next);
          now++;
          await f.app.host.compact(false);
          const later = holder();
          assert.equal(later.id, first.id);
          assert.equal(later.retry_generation, 0);
          assert.equal(later.retry_round, 1);
          assert.equal(later.attempt, 2);
          assert.deepEqual(later.source_event_ids, first.source_event_ids);
          assert.deepEqual(later.source_refs, first.source_refs);
          assert.equal(user(wire()[2]), next.text);
          for (const before of history)
            assert.deepEqual(
              f.app.store.get<ModelCall>("ModelCall", before.id),
              before,
            );
          const sequence = wire().map((call, i) => {
            assert.equal(call.system, plan.system);
            const body = JSON.parse(user(call));
            assert.equal(body.previous_error, i === 2 ? hint : null);
            assert.equal(body.candidate_item_limit, 12);
            assert.equal(body.candidate_byte_limit, i < 2 ? 4096 : 3276);
            assert.equal(body.source_chunk, plan.chunks[body.chunk - 1]);
            const b = requestBudget(model, call.messages as AgentMessage[], {
              role: "summary",
              tier: i < 2 ? "initial" : "retry",
              tools: [],
            });
            assert.ok(b.estimated_tokens <= b.usable_input_tokens);
            return body.chunk;
          });
          if (retry === "both over") {
            protectedState();
            assert.deepEqual(sequence, [1, 2, 2]);
            assert.equal(
              later.next_attempt_at,
              new Date(now + 1800000).toISOString(),
            );
            const again = saved();
            assert.deepEqual(again.plan, plan);
            assert.deepEqual(again.candidate.items, candidate.items);
            assert.equal(again.candidate.completed, 1);
            assert.deepEqual(again.candidate.attempts, { "0": 1, "1": 2 });
            assert.match(again.candidate.feedback!, /^00800[0-9a-f]{64}$/);
            assert.match(
              again.candidate.previous_error!,
              /^Error: SUMMARY_AGGREGATE_LIMIT: items_bytes=\d+, candidate_byte_limit=3276;/,
            );
            const replacement = JSON.parse(
              request(again, 2).text,
            ).previous_error;
            assert.match(replacement, /items array exceeded/);
            assert.match(replacement, /1800 UTF-16/);
            assert.match(replacement, /candidate_byte_limit/);
            assert.doesNotMatch(
              replacement,
              /summary exceeded|items_bytes|3276/,
            );
            return;
          }
          assert.equal(
            later.state,
            "COMMITTED",
            later.validation_errors.join(" "),
          );
          assert.deepEqual(sequence, [
            1,
            2,
            2,
            ...plan.chunks.slice(2).map((_, i) => i + 3),
          ]);
          assert.ok(workingCycles(f.app)[0].proof_ref);
          const final = f.app.store.read<SummaryCandidate>(
            later.final_candidate_ref!,
          );
          assert.equal(final.completed, plan.chunks.length);
          assert.deepEqual(
            final.attempts,
            Object.fromEntries(plan.chunks.map((_, i) => [i, i === 0 ? 1 : 2])),
          );
          assert.equal(final.previous_error, null);
          assert.equal(final.feedback, undefined);
          const accepted = memory(f.app).items[0];
          assert.equal(accepted.item_id, candidate.items[0].item_id);
          assert.equal(accepted.summary, fact);
          assert.deepEqual(accepted.constraints, [rule]);
          assert.deepEqual(accepted.goals, [obligation]);
          assert.deepEqual(accepted.open_questions, [conflict]);
          const [receipt] = final.constraint_additions!;
          assert.equal(receipt.authority?.kind, "MASTER_ORIGINAL");
          assert.equal(receipt.source_quote, rule);
          assert.equal(receipt.source_ref, receipt.authority?.id);
          assert.equal(receipt.item_id, accepted.item_id);
          assert.equal(receipt.segment, 0);
        },
        { model },
      );
    },
  );
