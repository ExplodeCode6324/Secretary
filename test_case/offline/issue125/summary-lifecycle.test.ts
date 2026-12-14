import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import {
  requestBudget,
  streamBudgets,
} from "../../../src/pi_secretary/src/budget.ts";
import type {
  CompactionJob,
  Context,
  Input,
  ModelCall,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  proofSources,
  proposalsForCycle,
  verifyCycleSources,
} from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { queryMemoryState } from "../../../src/pi_secretary/src/memory-state.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import {
  fixtureModel,
  type AgentMessage,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { hash, id } from "../../../src/pi_secretary/src/store.ts";
import {
  summarySegmentRequest,
  type SummaryCandidate,
  type SummaryPlan,
} from "../../../src/pi_secretary/src/summary.ts";
import { firstWindow, matrix } from "../../online/issue125/plan.ts";
import { testPostgres } from "../helpers/postgres.ts";
import { scenario } from "../issue21/helpers.ts";
import {
  countStream,
  jobs,
  memory,
  summaryReply,
  textReply,
  workingCycles,
} from "../issue147/helpers/regression-harness.ts";
import { setEnv } from "../issue189/a/helpers.ts";

// Seed the bad historical interpretation via a scripted model response.
// The Host cannot classify arbitrary prose as a one-time request. The next
// Main tool completes only that audit. The standing schedule stays writable.
const old = "Thursday at noon";
const updated = "Monday at dawn";
const audit = "Check the irrigation log once";
const schedule = "Weekly irrigation";
const change =
  "From now on replace Thursday at noon with Monday at dawn for weekly irrigation.";
const done = "The single log check is complete.";
const archive = "Weather station readings were archived. ".repeat(1100);
const original = done + " " + archive + change;
const model = {
  ...fixtureModel,
  contextWindow: firstWindow,
  maxTokens: 32768,
  reasoning: true,
  thinkingLevelMap: { off: "none" },
};
function topic(summary: string) {
  return {
    summary,
    tier: "ACTIVE",
    constraints: [old],
    goals: [],
    decisions: [],
    open_questions: [],
    task_refs: [],
    unfulfilled_commitments: [],
    pending_owner: null,
  };
}
type Packet = {
  previous_items: WorkItem[];
  previous_error: string | null;
  source_chunk: string;
  chunk: number;
  source_authority: { id: string; kind: string }[];
};
const userTexts = (messages: unknown[]) =>
  (messages as AgentMessage[])
    .filter((m) => m.role === "user")
    .map((m) => contentText(m.content));

const paths = ["corrected", "exhausted", "proposal"] as const;
for (const { dual, path } of paths.flatMap((path) =>
  [false, true].map((dual) => ({ dual, path })),
))
  testPostgres(
    "ordinary recovery under Main pressure: " +
      path +
      (dual ? " (missing field and citation)" : ""),
    async (dsn, t) => {
      setEnv(t, matrix(firstWindow).env);
      const calls = countStream({
        main: () => textReply("Recorded."),
        summary: () => summaryReply([topic(audit), topic(schedule)]),
      });
      const stream: StreamFn = (m, c, o) => {
        const budget = streamBudgets.get(c)!;
        assert.equal(budget.effective_context_window, firstWindow);
        assert.ok(budget.estimated_tokens <= budget.usable_input_tokens);
        return calls.stream(m, c, o);
      };
      await scenario(
        dsn,
        async (app, reopen) => {
          await app.world!.migrate();
          const current = (name: string) =>
            memory(app).items.find((i) => i.summary === name)!;
          app.host.accept(
            audit + " for " + old + ". " + schedule + " is also " + old + ".",
          );
          await app.host.drain();
          await app.host.compact(false);
          assert.equal(
            workingCycles(app)[0].state,
            "COMPLETE",
            app.host.session.recovery_error ?? "",
          );
          const seed = current(audit);
          const open = current(schedule);
          assert.equal(seed.state, "OPEN");
          assert.equal(open.state, "OPEN");
          const tool = id();
          const input = app.host.accept(original);
          calls.script.main = ({ messages }) => {
            const last = (messages as AgentMessage[]).at(-1)!;
            if (last.role !== "user" || contentText(last.content) !== original)
              return textReply("Recorded.");
            return [
              {
                type: "toolCall",
                name: "memory_update",
                id: tool,
                arguments: {
                  target_kind: "item",
                  target_id: seed.item_id,
                  target_revision: seed.revision!,
                  change: "complete",
                  source_event_ids: [
                    ...app.store.inputAcceptedEventIDs(input.id),
                  ],
                  source_quote: done,
                  interpretation: "The single log check ended.",
                  obligation_scope: audit,
                },
              },
            ];
          };
          await app.host.drain();
          assert.equal(
            app.host.session.state,
            "IDLE",
            app.host.session.recovery_error ?? "",
          );
          const closed = current(audit);
          assert.equal(closed.state, "COMPLETED");
          assert.equal(closed.revision, 2);
          const start = memory(app).covered_event_sequence;
          const packets: Packet[] = [];
          let invalid = true;
          calls.script.summary = ({ messages, system }) => {
            assert.match(system, /Turn-only instructions remain historical/);
            assert.match(system, /evade it by renaming or a new ID/);
            const body: Packet = JSON.parse(userTexts(messages).at(-1)!);
            packets.push(structuredClone(body));
            const items = body.previous_items;
            if (!body.source_chunk.includes(change)) return summaryReply(items);
            const ref = body.source_authority.find(
              (a) => a.kind === "MASTER_ORIGINAL",
            )!.id;
            const entry = {
              constraint: old,
              source_ref: ref,
              source_quote: change,
            };
            if (invalid) {
              const item = items.find((i) => i.item_id === closed.item_id)!;
              assert.equal(item.state, "COMPLETED");
              assert.equal(item.revision, closed.revision);
              if (dual) {
                const invalidItems: unknown[] = items.map((i) =>
                  i === item ? { ...i, decisions: undefined } : i,
                );
                invalidItems.push({
                  ...topic("Greenhouse tablet"),
                  constraints: ["Invented weekly recharge"],
                });
                return summaryReply(invalidItems);
              }
              Object.assign(item, {
                constraints: [updated],
                constraint_retractions: [{ ...entry, item_id: item.item_id }],
              });
              return summaryReply(items);
            }
            const target = items.find((i) => i.item_id === open.item_id)!;
            target.constraints = [updated];
            if (path === "proposal") return summaryReply(items);
            return textReply(
              JSON.stringify({
                items,
                constraint_retractions: [{ ...entry, item_id: target.item_id }],
              }),
            );
          };
          let time = Date.now();
          function clock() {
            retryRuntime.set(app.store, { now: () => time });
          }
          clock();
          const queue = ["East wing ", "West wing "].map(
            (side) => side + "Garden schedules were filed. ".repeat(700),
          );
          const pending = queue.map((text) => app.host.accept(text));
          const sent = calls.counts.main;
          await app.host.drain();
          const summaries = () =>
            app.store
              .all<CompactionJob>("CompactionJob")
              .filter((j) => j.mode === "WORKING_MEMORY");
          const job = () => summaries().at(-1)!;
          const cycle = () =>
            workingCycles(app).find((c) => c.owner_id === job().id)!;
          const requests = () =>
            app.store
              .all<ModelCall>("ModelCall")
              .filter(
                (c) =>
                  app.store.get<Context>("Context", c.context_id).loop_id ===
                  job().id,
              );
          const status = () => app.host.session.recovery_error ?? "";
          const first = job();
          assert.equal(
            first.state,
            "FAILED",
            first.validation_errors.join(" "),
          );
          if (dual) {
            assert.match(
              first.validation_errors.at(-1)!,
              /INVALID_WorkItem.*decisions/,
            );
          } else {
            assert.match(
              first.validation_errors.at(-1)!,
              /SUMMARY_CONSTRAINT_PLACEMENT/,
            );
            assert.match(
              first.validation_errors.at(-1)!,
              /SUMMARY_TERMINAL_CONSTRAINT/,
            );
          }
          const progress = () =>
            app.store.read<{ candidate: SummaryCandidate; plan: SummaryPlan }>(
              job().progress_ref!,
            );
          const frozen = progress();
          const segment = frozen.candidate.completed;
          const rebuild = () => {
            const { plan, candidate, commitments } = app.store.read<{
              plan: SummaryPlan;
              candidate: SummaryCandidate;
              commitments: [];
            }>(first.progress_ref!);
            return summarySegmentRequest(
              plan,
              candidate,
              commitments,
              first.id,
              0,
              1,
              true,
            );
          };
          const beforeRestart = rebuild();
          assert.equal(
            beforeRestart.requestKey,
            `summary:${frozen.plan.version}:${frozen.plan.source_hash}:0:1:${segment}`,
          );
          assert.ok(segment > 0);
          assert.equal(packets.length, segment + 1);
          const originalCalls = requests();
          assert.equal(originalCalls.length, packets.length);
          const held = () => {
            assert.equal(app.host.session.state, "CAPACITY_BLOCKED", status());
            assert.equal(calls.counts.main, sent);
            assert.deepEqual(current(audit), closed);
            assert.deepEqual(current(schedule).constraints, [old]);
            assert.equal(cycle().proof_ref, null);
            assert.deepEqual(job().source_event_ids, first.source_event_ids);
            verifyCycleSources(app.store, cycle());
            const context = app.host.previewContext();
            assert.ok(userTexts(context).includes(original));
            assert.ok(
              context.some(
                (m) =>
                  m.role === "toolResult" &&
                  m.toolCallId === tool &&
                  !m.isError,
              ),
            );
            assert.ok(
              context.some(
                (m) =>
                  m.role === "assistant" &&
                  m.content.some((p) => p.type === "toolCall" && p.id === tool),
              ),
            );
            for (const p of pending)
              assert.equal(
                app.store.get<Input>("Input", p.id).state,
                "CLAIMED",
              );
            assert.deepEqual(
              requests().slice(0, originalCalls.length),
              originalCalls,
            );
            for (const c of originalCalls) {
              assert.deepEqual(app.store.get<ModelCall>("ModelCall", c.id), c);
              assert.ok(app.store.bytes(c.request).length);
              assert.ok(app.store.bytes(c.response!).length);
            }
          };
          held();
          // One of the queued inputs alone would fit. The durable admission block
          // must account for both, including the active tool protocol and header.
          const blocked = app.host.previewContext();
          const full = requestBudget(app.host.model, blocked);
          assert.ok(full.estimated_tokens > full.usable_input_tokens);
          for (const text of queue) {
            const one = blocked.filter(
              (m) => m.role !== "user" || contentText(m.content) !== text,
            );
            const partial = requestBudget(app.host.model, one);
            assert.ok(partial.estimated_tokens <= partial.usable_input_tokens);
          }
          app = await reopen();
          assert.deepEqual(rebuild(), beforeRestart);
          clock();
          held();
          assert.deepEqual(job(), first);
          const cropStart = app.store.events("context.compacted").length;
          invalid = path === "exhausted";
          const intervals = [300, 1800, 7200];
          for (let round = 0; round <= (invalid ? 3 : 0); round++) {
            const failed = job();
            assert.equal(failed.id, first.id);
            assert.equal(failed.retry_generation, 0);
            assert.equal(failed.retry_round, round);
            assert.equal(failed.state, "FAILED");
            assert.deepEqual(failed.covered_event_ids, []);
            assert.equal(memory(app).covered_event_sequence, start);
            assert.equal(progress().candidate.completed, segment);
            assert.deepEqual(
              progress().candidate.items,
              frozen.candidate.items,
            );
            assert.deepEqual(progress().plan, frozen.plan);
            assert.equal(packets.length, segment + round + 1);
            held();
            if (round === 3) {
              assert.equal(failed.next_attempt_at, null);
              time += 86400000;
              await app.host.compact(false);
              assert.deepEqual(job(), failed);
              assert.equal(requests().length, segment + 4);
              assert.equal(cycle().state, "TERMINAL_FAILED");
              held();
              return;
            }
            time += intervals[round] * 1000;
            assert.equal(failed.next_attempt_at, new Date(time).toISOString());
            time--;
            await app.host.compact(false);
            assert.deepEqual(job(), failed);
            time++;
            await app.host.compact(false);
            const retry = packets[segment + round + 1];
            for (const key of [
              "chunk",
              "source_chunk",
              "source_authority",
              "previous_items",
            ] as const)
              assert.deepEqual(retry[key], packets[segment][key]);
            if (round === 0) {
              const call = calls.calls.findLast(
                (c) =>
                  c.role === "summary" &&
                  JSON.parse(userTexts(c.messages).at(-1)!).chunk ===
                    segment + 1,
              )!;
              assert.equal(userTexts(call.messages).at(-1), beforeRestart.text);
              assert.equal(call.system, frozen.plan.system);
              const persisted = requests()[segment + 1];
              assert.equal(
                persisted.request_slot_id,
                hash(
                  JSON.stringify({
                    scope: persisted.scope,
                    loopID: first.id,
                    purpose: "COMPACTION",
                    generation: 0,
                    identity: beforeRestart.requestKey,
                  }),
                ),
              );
              const stored = app.store.read<{ messages: AgentMessage[] }>(
                persisted.request,
              );
              assert.equal(
                userTexts(stored.messages).at(-1),
                beforeRestart.text,
              );
            }
            if (dual) {
              assert.match(retry.previous_error!, /Missing: decisions\./);
              assert.match(
                retry.previous_error!,
                /verbatim source_quote in constraint_sources or omit only invented rules/,
              );
              assert.ok(!retry.previous_error!.includes("recharge"));
            } else {
              assert.match(retry.previous_error!, /Root only/);
              assert.match(retry.previous_error!, /COMPLETED/);
            }
            assert.ok(!retry.previous_error!.includes(change));
          }
          const committed = job();
          assert.equal(committed.id, first.id);
          assert.equal(
            committed.state,
            "COMMITTED",
            committed.validation_errors.join(" "),
          );
          assert.equal(committed.retry_round, 1);
          assert.deepEqual(
            requests().slice(0, originalCalls.length),
            originalCalls,
          );
          assert.deepEqual(progress().plan, frozen.plan);
          assert.deepEqual(app.store.read(first.progress_ref!), frozen);
          assert.equal(progress().candidate.previous_error, null);
          assert.equal(progress().candidate.feedback, undefined);
          assert.equal(requests().length, frozen.plan.chunks.length + 1);
          assert.equal(
            new Set(requests().map((c) => c.request_slot_id)).size,
            requests().length,
          );
          assert.ok(
            packets.slice(segment + 2).every((p) => p.previous_error === null),
          );
          assert.deepEqual(committed.covered_event_ids, first.source_event_ids);
          const merged = jobs(app).filter((j) =>
            cycle().extraction_job_ids.includes(j.id),
          );
          assert.ok(merged.length > 0);
          assert.equal(merged.length, cycle().extraction_job_ids.length);
          for (const j of merged) {
            assert.equal(j.state, "SUCCEEDED", j.error ?? "");
            assert.equal(j.merged, true);
          }
          const proposals = proposalsForCycle(app.store, cycle());
          if (path === "proposal") {
            assert.equal(proposals.length, 1);
            const [p] = proposals;
            assert.equal(p.item?.item_id, open.item_id);
            assert.deepEqual(p.item.constraints, [old, updated]);
            const listing = queryMemoryState(app.store, app.host.sessionID, {
              view: "proposals",
            }) as { results: { proposal_id: string }[] };
            assert.ok(listing.results.some((r) => r.proposal_id === p.id));
            assert.deepEqual(app.store.read(cycle().dispositions_ref), {});
            assert.equal(cycle().reason, "PROPOSAL_DISPOSITION_REQUIRED");
            assert.equal(committed.next_attempt_at, null);
            const before = { ...calls.counts };
            await app.host.compact(false);
            await app.host.drain();
            held();
            assert.deepEqual(calls.counts, before);
            return;
          }
          assert.deepEqual(proposals, []);
          assert.deepEqual(app.store.read(cycle().dispositions_ref), {});
          assert.equal(summaries().length, 2);
          const saved = app.store.read<SummaryCandidate>(
            committed.final_candidate_ref!,
          );
          for (const [rows, value] of [
            [saved.constraint_retractions, old],
            [saved.constraint_additions, updated],
          ] as const) {
            assert.equal(rows!.length, 1);
            const [row] = rows!;
            assert.equal(row.segment, segment);
            assert.equal(row.item_id, open.item_id);
            assert.equal(row.constraint, value);
            assert.equal(row.source_quote, change);
            assert.equal(row.authority?.kind, "MASTER_ORIGINAL");
            assert.ok(first.source_event_ids.includes(row.authority!.id));
          }
          assert.deepEqual(current(audit), closed);
          assert.equal(current(schedule).item_id, open.item_id);
          assert.deepEqual(current(schedule).constraints, [updated]);
          assert.equal(cycle().state, "COMPLETE");
          const proof = proofSources(
            app.store,
            cycle().proof_ref!,
            app.host.sessionID,
            app.store.sequence,
          );
          assert.deepEqual(
            proof.map((s) => s.id),
            first.source_event_ids,
          );
          const crops = app.store.events("context.compacted").slice(cropStart);
          assert.equal(crops.length, 1);
          assert.ok(
            crops[0].sequence >
              app.store.events("consciousness.committed").at(-1)!.sequence,
          );
          const { before, after } = app.store.read<{
            before: { estimated_tokens: number };
            after: { estimated_tokens: number };
          }>(crops[0].payload);
          assert.ok(after.estimated_tokens < before.estimated_tokens);
          const projected = app.host.previewContext();
          assert.equal(app.host.session.state, "IDLE", status());
          assert.ok(memory(app).input_projection_ref);
          assert.equal(app.store.bytes(input.payload).toString(), original);
          assert.ok(!userTexts(projected).includes(original));
          for (const text of queue)
            assert.ok(userTexts(projected).includes(text));
          const next = requestBudget(app.host.model, projected);
          assert.ok(next.estimated_tokens <= next.usable_input_tokens);
          assert.equal(calls.counts.main, sent);
          await app.host.drain();
          await app.host.drain();
          assert.equal(calls.counts.main, sent + 1);
          const wire = userTexts(
            calls.calls.filter((c) => c.role === "main").at(-1)!.messages,
          );
          assert.ok(!wire.includes(original));
          for (const text of queue)
            assert.equal(wire.filter((value) => value === text).length, 1);
          for (const p of pending) {
            assert.equal(app.store.get<Input>("Input", p.id).state, "HANDLED");
            assert.equal(
              app.store
                .events("input.handled")
                .filter((e) =>
                  app.store
                    .read<{ inputs: string[] }>(e.payload)
                    .inputs.includes(p.id),
                ).length,
              1,
            );
          }
          t.diagnostic(
            JSON.stringify({
              segment,
              before: before.estimated_tokens,
              after: after.estimated_tokens,
              queued: queue.length,
              proof: proof.length,
            }),
          );
        },
        stream,
        model,
      );
    },
  );
