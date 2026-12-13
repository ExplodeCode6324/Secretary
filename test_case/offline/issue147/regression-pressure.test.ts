import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import {
  budgetConfig,
  requestBudget,
  streamBudgets,
} from "../../../src/pi_secretary/src/budget.ts";
import { WORKING_MEMORY_PREFIX } from "../../../src/pi_secretary/src/context-projection.ts";
import type {
  Input,
  MaintenanceCycle,
  MemoryExtractionJob,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  cycleManifest,
  proofSources,
  proposalsForCycle,
} from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import type { MaintenanceCommand } from "../../../src/pi_secretary/src/maintenance-control.ts";
import { EXTRACTION_SYSTEM } from "../../../src/pi_secretary/src/memory-extraction.ts";
import { extractionFits } from "../../../src/pi_secretary/src/maintenance-repair.ts";
import {
  fixtureModel,
  type AgentMessage,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import { testPostgres } from "../helpers/postgres.ts";
import { scenario } from "../issue21/helpers.ts";
import {
  countStream,
  memory,
  roleOf,
  summaryReply,
  textReply,
  workingCycles,
} from "./helpers/regression-harness.ts";

const originalConstraint = "dispatch budget <= 300";
const revisedConstraint = "dispatch budget <= 450";
const deferredConstraint = "dispatch budget <= 500";
const disputedConstraint = "dispatch budget <= 550";
const replacementQuote = `Replace ${originalConstraint} with ${revisedConstraint}.`;
const marker = (n: number) => `[[SOURCE-${String(n).padStart(2, "0")}]]`;

function candidate(prior?: WorkItem, extra?: string) {
  return {
    ...(prior ? { item_id: prior.item_id } : {}),
    tier: "ACTIVE",
    summary: "Dispatch budget authority",
    goals: [],
    constraints: [
      ...(prior?.constraints ?? [originalConstraint]),
      ...(extra ? [extra] : []),
    ],
    decisions: [],
    open_questions: [],
    unfulfilled_commitments: [],
    task_refs: [],
    pending_owner: "MAIN",
  };
}

function userTexts(messages: unknown[]) {
  return (messages as AgentMessage[])
    .filter((message) => message.role === "user")
    .map((message) => contentText(message.content));
}

function toolPair(messages: unknown[], callID: string) {
  const view = messages as AgentMessage[];
  return [
    view.some(
      (m) =>
        m.role === "assistant" &&
        m.content.some(
          (part) => part.type === "toolCall" && part.id === callID,
        ),
    ),
    view.some(
      (m) => m.role === "toolResult" && m.toolCallId === callID && !m.isError,
    ),
  ];
}

testPostgres(
  "20 successive source batches progress through real request pressure and authorized repair",
  async (dsn, t) => {
    // Keep the original Main and extraction windows independent of the
    // default fixture so both admission and extraction pressure remain real.
    const config = {
      SECRETARY_MAIN_CONTEXT_WINDOW: "65536",
      SECRETARY_EXTRACTION_CONTEXT_WINDOW: "16384",
      SECRETARY_MEMORY_UPDATE_TURNS: "1000",
      SECRETARY_MEMORY_UPDATE_SECONDS: "3600",
    };
    for (const [name, value] of Object.entries(config)) {
      const previous = process.env[name];
      process.env[name] = value;
      t.after(() => {
        if (previous === undefined) delete process.env[name];
        else process.env[name] = previous;
      });
    }

    const script = countStream({ main: () => textReply("Batch received.") });
    const stream: StreamFn = (model, context, options) => {
      const role = roleOf(context.messages);
      const budget = streamBudgets.get(context);
      assert(budget, `${role} has a production request-budget receipt`);
      if (role === "main" || role === "extraction")
        assert.equal(
          budget.effective_context_window,
          role === "main" ? 65_536 : 16_384,
        );
      assert(
        budget.estimated_tokens <= budget.usable_input_tokens,
        `${role} sent an oversized request`,
      );
      return script.stream(model, context, options);
    };

    await scenario(
      dsn,
      async (app) => {
        await app.world!.migrate();
        const { store, host } = app;
        const service = new ApplicationService(app);
        try {
          const cycles = () => workingCycles(app);
          const byID = (cycle: MaintenanceCycle) =>
            store.get<MaintenanceCycle>("MaintenanceCycle", cycle.id);
          const latestMain = () =>
            script.calls.filter((call) => call.role === "main").at(-1)!;
          const sourceInputIDs = new Map<number, string>();
          const deferredTool = id();
          const finalTool = id();
          const authorizingTool = id();
          let item: WorkItem | undefined;
          let batch = 0;
          let mainAuthorization:
            | {
                inputID: string;
                proposalID: string;
                cycle: MaintenanceCycle;
                quote: string;
              }
            | undefined;
          script.script.main = (call) => {
            if (batch === 4 || batch === 20) {
              const callID = batch === 4 ? deferredTool : finalTool;
              if (!toolPair(call.messages, callID)[0]) {
                return [
                  { type: "text", text: `Protocol group for ${marker(batch)}` },
                  {
                    type: "toolCall",
                    id: callID,
                    name: "memory_state",
                    arguments: { view: "authority", limit: 1 },
                  },
                ];
              }
            }
            if (
              batch === 11 &&
              mainAuthorization &&
              !toolPair(call.messages, authorizingTool)[0]
            ) {
              const authorization = mainAuthorization;
              return [
                {
                  type: "toolCall",
                  id: authorizingTool,
                  name: "memory_candidate_resolve",
                  arguments: {
                    cycle_id: authorization.cycle.id,
                    expected_cycle_revision: byID(authorization.cycle).revision,
                    expected_memory_revision: memory(app).revision,
                    proposal_id: authorization.proposalID,
                    action: "reject",
                    source_quote: disputedConstraint,
                    authorization_event_ids: [
                      ...store.inputAcceptedEventIDs(authorization.inputID),
                    ],
                    authorization_quote: authorization.quote,
                    note: "Master identified the historical candidate as an example only.",
                  },
                },
              ];
            }
            // Keep assistant source identities distinct across completed boundaries.
            return textReply(`Recorded batch ${batch}.`);
          };
          const append = (n: number, text: string, extra?: string) => {
            batch = n;
            script.script.summary = () => {
              if (n === 1 || extra)
                return summaryReply([candidate(item, extra)]);
              const routine = memory(app).items.find(
                (row) => row.summary === "Routine shipping checks",
              );
              return summaryReply([
                {
                  ...candidate(routine),
                  summary: "Routine shipping checks",
                  constraints: [],
                },
              ]);
            };
            const input = host.accept(`${marker(n)} ${text}`);
            sourceInputIDs.set(n, input.id);
            return input.id;
          };
          const finish = async (n: number) => {
            assert.equal(
              host.session.state,
              "IDLE",
              `batch ${n}: ${host.session.recovery_error ?? ""}`,
            );
            assert.equal(
              store.get<Input>("Input", sourceInputIDs.get(n)!).state,
              "HANDLED",
            );
            await host.compact();
            item = memory(app).items.find(
              (row) => row.summary === "Dispatch budget authority",
            );
            assert(item);
            const covered = cycles().filter((cycle) =>
              cycleManifest(store, cycle).sources.some((source) =>
                userTexts([store.read(source.message_ref)]).some((text) =>
                  text.startsWith(marker(n)),
                ),
              ),
            );
            assert.equal(covered.length, 1, `batch ${n} has one source cycle`);
            return covered[0];
          };
          const add = async (n: number, text: string, extra?: string) => {
            append(n, text, extra);
            await host.drain();
            return finish(n);
          };
          const proof = (input: MaintenanceCycle) => {
            const cycle = byID(input);
            assert.equal(cycle.state, "COMPLETE", cycle.reason ?? "");
            assert(cycle.proof_ref);
            const confirmed = proofSources(
              store,
              cycle.proof_ref,
              host.sessionID,
              store.sequence,
            );
            assert.deepEqual(
              confirmed.map((source) => source.id),
              cycleManifest(store, cycle).sources.map((source) => source.id),
            );
          };
          const command = (
            cycle: MaintenanceCycle,
            args: Omit<
              MaintenanceCommand,
              | "cycle_id"
              | "expected_cycle_revision"
              | "expected_memory_revision"
            >,
          ): MaintenanceCommand => ({
            cycle_id: cycle.id,
            expected_cycle_revision: byID(cycle).revision,
            expected_memory_revision: memory(app).revision,
            ...args,
          });
          const owner = (args: MaintenanceCommand, requestID = id()) =>
            service.command(service.principal, "memory/maintenance/control", {
              request_id: requestID,
              ...args,
            });
          const proposal = (cycle: MaintenanceCycle) => {
            const current = byID(cycle);
            assert.equal(current.reason, "PROPOSAL_DISPOSITION_REQUIRED");
            assert.equal(current.proof_ref, null);
            const proposals = proposalsForCycle(store, current);
            assert.equal(proposals.length, 1);
            return proposals[0].id;
          };
          const repair = async (cycle: MaintenanceCycle) => {
            const current = byID(cycle);
            assert.equal(
              current.state,
              "TERMINAL_FAILED",
              current.reason ?? "",
            );
            assert.match(
              current.reason ?? "",
              /COMPLETE_SOURCE_CAPACITY_BLOCKED/,
            );
            assert.equal(current.proof_ref, null);
            const job = current.extraction_job_ids
              .map((jobID) =>
                store.get<MemoryExtractionJob>("MemoryExtractionJob", jobID),
              )
              .find((record) => record.state === "FAILED");
            assert(job);
            assert.equal(job.next_attempt_at, null);
            owner(
              command(cycle, {
                action: "replan",
                extraction_job_id: job.id,
                expected_job_revision: job.revision,
                source_quote:
                  "Original message retained at its exact source identity.",
                note: "Master requests bounded repacking of this original source.",
              }),
            );
            assert.equal(byID(cycle).proof_ref, null);
            const repacked = store.get<MemoryExtractionJob>(
              "MemoryExtractionJob",
              job.id,
            );
            assert(repacked.packing_ref);
            assert.equal(repacked.source_ref.sha256, job.source_ref.sha256);
            assert.deepEqual(repacked.source_keys, job.source_keys);
            await host.extractPending();
            const processed = store.get<MemoryExtractionJob>(
              "MemoryExtractionJob",
              job.id,
            );
            assert.equal(processed.state, "SUCCEEDED", processed.error ?? "");
            assert.equal(processed.merged, true);
            proof(cycle);
          };
          const filler = (n: number) =>
            "Routine record of a completed shipping check. ".repeat(n);
          // Keep #129's batch 2 oversized. The extraction threshold is 187
          // repetitions, so cutting #127's 2,242 bytes here would lose the hole.
          const oversized = filler(195);
          // Offset that growth on each new input while batch 2 is resident.
          const offset = 49; // 2,254 bytes, rounded up to whole records.
          assert(
            !extractionFits(
              fixtureModel,
              EXTRACTION_SYSTEM,
              [{ id: id(), role: "user", text: oversized }],
              [],
            ),
          );
          assert(
            extractionFits(
              fixtureModel,
              EXTRACTION_SYSTEM,
              [{ id: id(), role: "user", text: filler(90) }],
              [],
            ),
          );
          proof(
            await add(
              1,
              `Record ${originalConstraint} as the starting authority. ${filler(90)}`,
            ),
          );
          const packing = await add(2, oversized);
          assert.equal(packing.state, "TERMINAL_FAILED", packing.reason ?? "");
          proof(await add(3, filler(25)));
          const deferred = await add(
            4,
            `${deferredConstraint} is a possible future change. ${filler(20)}`,
            deferredConstraint,
          );
          const deferredID = proposal(deferred);
          owner(
            command(deferred, {
              action: "defer",
              proposal_id: deferredID,
              source_quote: deferredConstraint,
              note: "Keep the proposal pending without changing authority.",
            }),
          );
          for (let n = 5; n <= 6; n++) proof(await add(n, filler(90 - offset)));
          const adoptCycle = await add(
            7,
            `${replacementQuote} ${filler(90 - offset)}`,
            revisedConstraint,
          );
          const adoptID = proposal(adoptCycle);
          const beforeRepair = latestMain().messages;
          const resident = userTexts(beforeRepair);
          assert(
            resident.some((text) => text.startsWith(marker(2))),
            "the packing hole stays resident",
          );
          assert(
            resident.some((text) => text.startsWith(marker(4))),
            "the deferred source stays resident",
          );
          assert.deepEqual(toolPair(beforeRepair, deferredTool), [true, true]);
          for (const n of [5, 6]) {
            assert(
              !resident.some((text) => text.startsWith(marker(n))),
              `proof-qualified source ${n} exited an emitted Main request`,
            );
            const input = store.get<Input>("Input", sourceInputIDs.get(n)!);
            const original = store.bytes(input.payload).toString();
            assert(original.startsWith(marker(n)));
            const completed = cycles().find((cycle) =>
              cycleManifest(store, cycle).sources.some(({ message_ref }) =>
                userTexts([store.read(message_ref)]).includes(original),
              ),
            );
            assert(completed?.proof_ref);
            const source = proofSources(
              store,
              completed.proof_ref,
              host.sessionID,
              store.sequence,
            ).find(({ message_ref }) =>
              userTexts([store.read(message_ref)]).includes(original),
            );
            assert(source);
            const journal = store.eventById(source.id);
            assert.equal(journal?.event_type, "main.message");
            assert.equal(journal?.payload.sha256, source.message_ref.sha256);
          }
          assert(store.events("context.compacted").length > 0);
          assert.equal(
            byID(packing).proof_ref,
            null,
            "later completed cycles do not close the earlier hole",
          );

          append(8, filler(285 - offset));
          const sent = script.counts.main;
          await host.drain();
          assert.equal(
            host.session.state,
            "CAPACITY_BLOCKED",
            host.session.recovery_error ?? "",
          );
          assert.match(host.session.recovery_error ?? "", /CAPACITY_BLOCKED/);
          assert.equal(
            script.counts.main,
            sent,
            "the oversized request was stopped at admission",
          );
          const target = memory(app).items.find(
            (row) => row.item_id === item!.item_id,
          )!;
          const adopt = command(adoptCycle, {
            action: "adopt_into_authority",
            proposal_id: adoptID,
            target_id: target.item_id,
            target_revision: target.revision,
            authority_action: "replace_constraint",
            old_constraint: originalConstraint,
            value: revisedConstraint,
            source_quote: replacementQuote,
            note: "Master explicitly changes the dispatch budget.",
          });
          const adoption = id();
          const response = owner(adopt, adoption);
          assert.deepEqual(owner(adopt, adoption), response);
          assert.throws(
            () => owner({ ...adopt, note: "different intent" }, adoption),
            /REQUEST_CONFLICT/,
          );
          assert.equal(script.counts.main, sent);
          proof(adoptCycle);
          assert.deepEqual(
            memory(app).items.find((row) => row.item_id === target.item_id)!
              .constraints,
            [revisedConstraint],
          );
          await repair(packing);
          item = memory(app).items.find(
            (row) => row.item_id === target.item_id,
          );
          await host.compact();
          const repairedView = host.previewContext();
          const repairedBudget = requestBudget(host.model, repairedView);
          assert.equal(
            host.session.state,
            "IDLE",
            `${host.session.recovery_error ?? ""}; repaired estimated=${repairedBudget.estimated_tokens}, usable=${repairedBudget.usable_input_tokens}, sources=${userTexts(
              repairedView,
            )
              .map((text) => text.slice(0, 14))
              .join(" ")}`,
          );
          await host.drain();
          const nextPacking = await finish(8);
          await repair(nextPacking);
          proof(await add(9, filler(90)));
          const disputed = await add(
            10,
            `${disputedConstraint} is an example, not a new instruction.`,
            disputedConstraint,
          );
          const rejected = proposal(disputed);
          const authorizationQuote = `${rejected} reject`;
          mainAuthorization = {
            inputID: append(
              11,
              `${authorizationQuote}. It is a hypothetical example only.`,
            ),
            proposalID: rejected,
            cycle: disputed,
            quote: authorizationQuote,
          };
          await host.drain();
          assert.deepEqual(toolPair(latestMain().messages, authorizingTool), [
            true,
            true,
          ]);
          proof(await finish(11));
          proof(disputed);
          for (let n = 12; n < 20; n++) proof(await add(n, filler(90)));
          proof(await add(20, filler(100)));

          assert.equal(
            cycles().length,
            20,
            "the finite workload has 20 separate maintenance boundaries",
          );
          assert.equal(
            cycles().filter((cycle) => cycle.state === "COMPLETE").length,
            19,
          );
          assert.equal(byID(deferred).state, "PENDING");
          assert.equal(byID(deferred).proof_ref, null);
          assert.equal(store.all<Input>("Input").length, 20);
          const final = latestMain().messages;
          const finalUsers = userTexts(final);
          const header = finalUsers.find((text) =>
            text.startsWith(WORKING_MEMORY_PREFIX),
          );
          assert(header, "Main received the current working memory header");
          assert(header.includes(revisedConstraint));
          assert(!header.includes(originalConstraint));
          assert(!header.includes(deferredConstraint));
          assert(
            finalUsers.some(
              (text) =>
                text.startsWith(marker(4)) && text.includes(deferredConstraint),
            ),
          );
          const residentBatches = finalUsers.flatMap((text) => {
            const match = /^\[\[SOURCE-(\d+)\]\]/.exec(text);
            return match ? [Number(match[1])] : [];
          });
          assert(
            residentBatches.includes(4),
            "intentionally deferred source remains resident",
          );
          assert(
            residentBatches.includes(20),
            "the active turn input remains resident",
          );
          assert(
            residentBatches.every((n) => n === 4 || n > 15),
            `older processed batches remained: ${residentBatches}`,
          );
          assert.equal(new Set(residentBatches).size, residentBatches.length);
          assert(residentBatches.length <= 6);
          assert.deepEqual(toolPair(final, deferredTool), [true, true]);
          assert.deepEqual(toolPair(final, finalTool), [true, true]);
          assert.equal(app.world!.memorySearch.state, "ready");
          const reductions = store.events("context.compacted").map((event) =>
            store.read<{
              before: { occupancy: number; estimated_tokens: number };
              after: { estimated_tokens: number };
            }>(event.payload),
          );
          assert(
            reductions.some(
              ({ before, after }) =>
                before.occupancy >= budgetConfig().normal &&
                after.estimated_tokens < before.estimated_tokens,
            ),
          );
          t.diagnostic(
            `Completed boundaries: 19; pending: 1; resident batches: ${residentBatches.join(", ")}; compactions: ${reductions.length}`,
          );
          t.diagnostic(
            `Fixture calls by role: ${JSON.stringify(script.counts)}`,
          );
        } finally {
          await service.close();
        }
      },
      stream,
      fixtureModel,
    );
  },
);
