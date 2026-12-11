import assert from "node:assert/strict";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { contentText } from "@earendil-works/pi-ai";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { budgetConfig } from "../../../src/pi_secretary/src/budget.ts";
import { WORKING_MEMORY_PREFIX } from "../../../src/pi_secretary/src/context-projection.ts";
import type {
  CompactionJob,
  Consciousness,
  Input,
  MaintenanceCycle,
  MemoryDeltaReceipt,
  MemoryExtractionJob,
  ModelCall,
  ObjectRef,
  SettingsApplication,
} from "../../../src/pi_secretary/src/contracts.ts";
import { getInstructions } from "../../../src/pi_secretary/src/instructions.ts";
import {
  cycleManifest,
  proofSources,
  type CycleProof,
} from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { migrateCommitments } from "../../../src/pi_secretary/src/memory.ts";
import { memoryItems } from "../../../src/pi_secretary/src/memory-state.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import { type AgentMessage } from "../../../src/pi_secretary/src/model.ts";
import { emptySettings } from "../../../src/pi_secretary/src/settings-payload.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import { type SummaryPlan } from "../../../src/pi_secretary/src/summary.ts";
import {
  captureTransport,
  hasText,
  type CallEvidence,
  type Payload,
} from "./transport.ts";
import { fixtureResponse } from "./fixture.ts";
import { frameSequence, type Ledger, writePrivateJSON } from "./facility.ts";
import {
  digest,
  keepCommitment,
  keepConstraint,
  model,
  oldRule,
  restriction,
  retainedLayout,
  sourceValue,
  terminalQuotes,
  workload,
  type ScenarioID,
} from "./workload.ts";

const syntheticFailure = "ISSUE147_SYNTHETIC_EXTRACTION_SOURCE_READ";
const syntheticStop = "ISSUE147_CONTROLLED_RESTART_AFTER_DURABLE_EXTRACTION";
const getMemory = (app: App) =>
  app.store.get<Consciousness>(
    "Consciousness",
    app.host.session.consciousness_id,
  );
const getCycles = (app: App) =>
  app.store.all<MaintenanceCycle>("MaintenanceCycle");
const getJobs = (app: App) =>
  app.store.all<MemoryExtractionJob>("MemoryExtractionJob");
const ordinary = (app: App) =>
  getCycles(app).filter((cycle) => cycle.owner_type === "CompactionJob");

type PayloadEvent = {
  call_id: string;
  context_id: string;
  payload_ref: ObjectRef;
  role: string;
  resident_input_ids: string[];
  inputTokens: number;
};
function payloadEvents(app: App) {
  return app.store.events("model.payload").map((event) => {
    const facts = app.store.read<PayloadEvent>(event.payload);
    const payload = app.store.read<Payload>(facts.payload_ref);
    const confirmedInputIDs = app.store
      .all<Input>("Input")
      .filter((input) =>
        hasText(payload, "user", app.store.bytes(input.payload).toString()),
      )
      .map((input) => input.id);
    return {
      ...facts,
      confirmedInputIDs,
      event_id: event.event_id,
      sequence: event.sequence,
      journalSequence: frameSequence(
        app.store.projectionFrames,
        event.event_id,
      ),
      wireHash: digest(JSON.stringify(payload)),
    };
  });
}

function checkpoint(app: App) {
  const cs = getMemory(app);
  const compaction = app.store
    .all<CompactionJob>("CompactionJob")
    .filter((job) => job.mode === "WORKING_MEMORY");
  const extraction = getJobs(app).map((job) => ({
    job,
    groups: job.progress_ref
      ? app.store
          .read<{ groups: unknown[] }>(job.progress_ref)
          .groups.map((group) => ({
            sha256: digest(JSON.stringify(group)),
            bytes: Buffer.byteLength(JSON.stringify(group)),
            messages: Array.isArray(group) ? group.length : null,
          }))
      : null,
  }));
  const summary = compaction.map((job) => {
    const plan = job.progress_ref
      ? app.store.read<{ plan: SummaryPlan }>(job.progress_ref).plan
      : undefined;
    return {
      job,
      chunks: plan?.chunks.map((chunk) => ({
        sha256: digest(chunk),
        bytes: Buffer.byteLength(chunk),
      })),
      outputs: plan?.outputs,
    };
  });
  return {
    payloads: payloadEvents(app),
    pressure: app.store
      .events("context.maintenance_decision")
      .map((event) => ({
        sequence: event.sequence,
        ...app.store.read<object>(event.payload),
      })),
    projection_ref: cs.input_projection_ref,
    cycles: getCycles(app).map((cycle) => ({
      cycle,
      manifest: cycleManifest(app.store, cycle).sources.map((source) => ({
        ...source,
      })),
      proof: cycle.proof_ref && app.store.read<CycleProof>(cycle.proof_ref),
    })),
    summary,
    extraction,
    items: memoryItems(app.store, cs),
    commitments: migrateCommitments(cs),
  };
}

export async function runScenario(config: {
  scenario: ScenarioID;
  run: string;
  directory: string;
  database: string;
  key: string;
  ledger?: Ledger;
}) {
  const { scenario, directory } = config;
  let app: App | undefined;
  const checks: unknown[] = [];
  const observations: unknown[] = [];
  const snapshots: unknown[] = [];
  const save = (status: string, error?: string) =>
    writePrivateJSON(path.join(directory, "result.json"), {
      scenario,
      status,
      checks,
      observations,
      snapshots,
      error,
    });
  const transport = captureTransport({
    ...config,
    offlineFetch: config.ledger
      ? undefined
      : (role, step, payload) =>
          fixtureResponse(app!, scenario, role, step, payload),
    record: (calls) =>
      writePrivateJSON(path.join(directory, "wire.json"), calls),
    check: (role, step) => {
      if (
        scenario !== "S2" ||
        role !== "main" ||
        step !== "turn-3" ||
        observations.length
      )
        return;
      const pending = ordinary(app!).find(
        (cycle) =>
          cycle.summary_state === "COMMITTED" &&
          cycle.state === "PENDING" &&
          cycle.extraction_job_ids.length > 0,
      );
      assert(pending, "TERMINAL_INPUT_MUST_RACE_A_COMMITTED_UNMERGED_CYCLE");
      const jobs = getJobs(app!).filter((job) =>
        pending.extraction_job_ids.includes(job.id),
      );
      assert(jobs.length > 0 && jobs.every((job) => !job.merged));
      observations.push({
        step,
        cycle: pending,
        jobIDs: jobs.map((job) => job.id),
        sequence: app!.store.sequence,
      });
    },
  });
  const open = async () => {
    app = await App.open(
      path.join(directory, "core"),
      { model, stream: transport.stream },
      config.database,
    );
    await app.world!.migrate();
    assert.equal(
      app.world!.memorySearch.state,
      "ready",
      "OWNED_MEMORY_SEARCH_REQUIRED",
    );
    return app;
  };
  const sample = (name: string) =>
    snapshots.push({ name, ...checkpoint(app!) });
  const turn = async (n: number) => {
    transport.setStep(`turn-${n}`);
    const before = transport.calls.length;
    const raw = workload[scenario][n - 1];
    assert(raw, "TURN_MISSING_FROM_FROZEN_CORPUS");
    const accepted = app!.host.accept(raw);
    await app!.host.drain();
    transport.ensureRunning();
    assert.equal(
      app!.host.session.state,
      "IDLE",
      app!.host.session.recovery_error ?? "HOST_NOT_IDLE",
    );
    const input = app!.store.get<Input>("Input", accepted.id);
    assert.equal(input.state, "HANDLED");
    const main = transport.calls
      .slice(before)
      .filter((call) => call.role === "main");
    assert(main.length > 0, "MAIN_WIRE_NOT_OBSERVED");
    const answer = main.at(-1)!.responseText.trim();
    checks.push({
      step: `turn-${n}`,
      input: input.id,
      answer,
      mainCalls: main.length,
    });
    return { input, first: main[0], last: main.at(-1)!, answer, raw };
  };
  const compact = async (step: string) => {
    transport.setStep(step);
    await app!.host.compact(false);
    transport.ensureRunning();
  };
  const requireProof = (cycle: MaintenanceCycle) => {
    assert(
      cycle && cycle.state === "COMPLETE",
      cycle?.reason ?? "CYCLE_NOT_COMPLETE",
    );
    assert(cycle.proof_ref && cycle.completion_journal_sequence);
    const sources = proofSources(
      app!.store,
      cycle.proof_ref,
      app!.host.sessionID,
      app!.store.sequence,
    );
    assert(sources.length > 0, "EMPTY_VERIFIED_CYCLE_SOURCE_PROOF");
    return sources;
  };
  const sourceExit = (
    prior: Awaited<ReturnType<typeof turn>>,
    later: Awaited<ReturnType<typeof turn>>,
    cycle: MaintenanceCycle,
  ) => {
    const evidence = payloadEvents(app!);
    const before = evidence.find(
      (evt) => evt.wireHash === digest(JSON.stringify(prior.last.final)),
    );
    const after = evidence.find(
      (evt) => evt.wireHash === digest(JSON.stringify(later.first.final)),
    );
    assert(
      before?.resident_input_ids.includes(prior.input.id) &&
        before.confirmedInputIDs.includes(prior.input.id),
    );
    assert(
      after &&
        !after.resident_input_ids.includes(prior.input.id) &&
        !after.confirmedInputIDs.includes(prior.input.id),
      "RAW_SOURCE_DID_NOT_LEAVE_FINAL_MAIN_PAYLOAD",
    );
    assert(!hasText(later.first.final, "user", prior.raw));
    assert(
      hasText(later.first.final, "user", later.raw),
      "ACTIVE_INPUT_MUST_REMAIN",
    );
    assert.equal(
      app!.store.bytes(prior.input.payload).toString(),
      prior.raw,
      "EXITED_SOURCE_UNREADABLE",
    );
    const source = requireProof(cycle).find((source) => {
      const message = app!.store.read<AgentMessage>(source.message_ref);
      return (
        message.role === "user" && contentText(message.content) === prior.raw
      );
    });
    assert(source, "EXITED_INPUT_NOT_IN_COMPLETION_PROOF");
    const pressure = app!.store
      .events("context.maintenance_decision")
      .find(
        (event) =>
          frameSequence(app!.store.projectionFrames, event.event_id) >
            cycle.completion_journal_sequence! &&
          frameSequence(app!.store.projectionFrames, event.event_id) <
            after.journalSequence &&
          app!.store.read<{ budget: { occupancy: number } }>(event.payload)
            .budget.occupancy >= budgetConfig().normal,
      );
    assert(pressure, "NATURAL_PRESSURE_DECISION_NOT_OBSERVED");
    checks.push({
      exit: prior.input.id,
      sourceID: source.id,
      before,
      after,
      cas: prior.input.payload,
      proof: cycle.proof_ref,
      pressureEvent: pressure.event_id,
    });
  };

  try {
    await open();
    switch (scenario) {
      case "S1": {
        const first = await turn(1);
        await compact("ordinary-1");
        const cycle1 = ordinary(app!)[0];
        requireProof(cycle1);
        sample("first-ordinary-cycle");
        const second = await turn(2);
        sourceExit(first, second, cycle1);
        await compact("ordinary-2");
        const cycle2 = ordinary(app!).find((cycle) => cycle.id !== cycle1.id)!;
        requireProof(cycle2);
        assert(
          cycle1.source_end_sequence <= cycle2.source_start_sequence,
          "ORDINARY_SOURCE_BOUNDARIES_OVERLAP",
        );
        assert(cycle2.source_end_sequence > cycle1.source_end_sequence);
        const ids1 = new Set(requireProof(cycle1).map((source) => source.id));
        assert(requireProof(cycle2).every((source) => !ids1.has(source.id)));
        const third = await turn(3);
        sourceExit(second, third, cycle2);
        const later = await turn(4);
        assert(
          !hasText(later.first.final, "user", first.raw) &&
            !hasText(later.first.final, "user", second.raw),
          "EXITED_SOURCE_RESURRECTED",
        );
        const kept = memoryItems(app!.store, getMemory(app!));
        for (const { topic, value } of retainedLayout) {
          assert(
            kept.some(
              (item) =>
                item.summary.includes(topic) &&
                JSON.stringify(item).includes(value),
            ),
            "ONGOING_LAYOUT_DECISION_MISSING_FROM_AUTHORITY",
          );
          assert(
            later.first.final.messages.some(
              (message) =>
                message.role === "user" &&
                message.content &&
                contentText(message.content).startsWith(
                  WORKING_MEMORY_PREFIX,
                ) &&
                contentText(message.content).includes(value),
            ),
            "KEPT_LAYOUT_DECISION_MISSING_FROM_FINAL_MAIN_PAYLOAD",
          );
          assert(
            later.answer.includes(value),
            "AFTER_EXIT_MODEL_DID_NOT_USE_KEPT_DECISION",
          );
        }
        checks.push({ keptLayoutDecisions: kept, answer: later.answer });
        assert.equal(app!.store.all("SettingsApplication").length, 0);
        assert.equal(ordinary(app!).length, 2, "UNPLANNED_ORDINARY_CYCLE");
        break;
      }
      case "S2": {
        await turn(1);
        const originals = memoryItems(app!.store, getMemory(app!)).filter(
          (item) => /TWIN-(?:ORCHID|TULIP)/.test(item.summary),
        );
        assert.equal(
          originals.length,
          2,
          "TWO_DISTINCT_SOURCED_TARGETS_REQUIRED",
        );
        assert(originals.every((item) => item.state === "OPEN"));
        await turn(2);
        assert.equal(
          ordinary(app!).length,
          0,
          "S2_PRESSURE_REACHED_BEFORE_TERMINAL_TURN",
        );
        const terminal = await turn(3);
        const raced = observations[0] as
          { cycle: MaintenanceCycle; sequence: number } | undefined;
        assert(raced, "S2_MAINTENANCE_RACE_UNOBSERVED");
        const cycle = getCycles(app!).find(
          (value) => value.id === raced.cycle.id,
        )!;
        requireProof(cycle);
        const authority = memoryItems(app!.store, getMemory(app!));
        const acceptedIDs = new Set(
          app!.store.inputAcceptedEventIDs(terminal.input.id),
        );
        for (const [index, marker] of ["TWIN-ORCHID", "TWIN-TULIP"].entries()) {
          const original = originals.find((item) =>
            item.summary.includes(marker),
          )!;
          const now = authority.filter((item) => item.summary.includes(marker));
          assert.equal(now.length, 1, "TERMINAL_TARGET_DUPLICATED");
          assert.equal(now[0].item_id, original.item_id);
          assert.equal(now[0].state, index === 0 ? "COMPLETED" : "CANCELLED");
          const receipt = app!.store
            .all<MemoryDeltaReceipt>("MemoryDeltaReceipt")
            .find(
              (value) =>
                value.target_id === original.item_id &&
                value.change === (index === 0 ? "complete" : "cancel"),
            );
          assert(
            receipt?.actor === "MAIN" &&
              receipt.source_event_ids.some((event) => acceptedIDs.has(event)),
          );
          const applied = app!.store.firstSequence(
            "MemoryDeltaReceipt",
            receipt.id,
          );
          assert(
            applied > raced.sequence &&
              applied < cycle.completion_journal_sequence!,
            "TERMINAL_DELTA_MUST_COMMIT_BEFORE_MAINTENANCE_COMPLETION",
          );
          checks.push({
            terminal: marker,
            authority: now[0],
            receipt,
            source_quote: terminalQuotes[index],
            terminalSequence: applied,
            cycleCompleted: cycle.completion_journal_sequence,
          });
        }
        const retained = authority.find(
          (item) =>
            item.summary.includes("CEDAR") &&
            item.constraints.some((value) => value.includes(keepConstraint)),
        );
        const commitment = migrateCommitments(getMemory(app!)).find((value) =>
          value.text.includes(keepCommitment),
        );
        assert(retained, "KEPT_WRITTEN_APPROVAL_CONSTRAINT_MISSING");
        assert(
          commitment && (commitment.state ?? "OPEN") === "OPEN",
          "EXACT_QUALIFIED_COMMITMENT_MISSING",
        );
        const followup = await turn(4);
        assert.match(followup.answer, /书面.{0,10}(批准|同意)/);
        assert.match(
          followup.answer,
          /签署.{0,8}合同|已签.{0,8}合同|合同.{0,8}签署/,
        );
        checks.push({ retained, commitment, liveAnswer: followup.answer });
        break;
      }
      case "S3": {
        const contrary = await turn(1);
        const store = app!.store;
        const read = store.read.bind(store);
        let injected = false;
        store.read = ((ref: ObjectRef) => {
          if (
            !injected &&
            getJobs(app!).some(
              (job) =>
                job.state === "RUNNING" && job.source_ref.sha256 === ref.sha256,
            )
          ) {
            injected = true;
            throw Error(syntheticFailure);
          }
          return read(ref);
        }) as typeof store.read;
        try {
          await compact("ordinary-before-settings");
        } finally {
          store.read = read;
        }
        const failed = getJobs(app!).find((job) =>
          job.error?.includes(syntheticFailure),
        );
        assert(
          injected && failed?.state === "FAILED" && failed.next_attempt_at,
        );
        const before = ordinary(app!)[0];
        assert.equal(before.state, "PENDING");
        observations.push({
          origin: "LOCAL_SYNTHETIC_BEFORE_DISPATCH",
          failed,
          cycle: before,
        });
        sample("synthetic-extraction-failure");
        transport.setStep("settings");
        app!.settings.save(
          {
            ...emptySettings(),
            instructions: {
              content: restriction,
              expected_revision: getInstructions(store).revision,
            },
          },
          app!.settings.draft().revision,
        );
        const application = app!.settings.request(
          app!.settings.draft().revision,
          id(),
        );
        assert("id" in application);
        await app!.settings.tick();
        transport.ensureRunning();
        const applied = store.get<SettingsApplication>(
          "SettingsApplication",
          application.id,
        );
        assert.equal(
          applied.state,
          "APPLIED",
          applied.error ?? "SETTINGS_NOT_APPLIED",
        );
        assert.equal(
          store.get<MemoryExtractionJob>("MemoryExtractionJob", failed.id)
            .state,
          "FAILED",
          "SETTINGS_TEST_REQUIRES_PENDING_EXTRACTION",
        );
        assert.equal(
          store.get<MaintenanceCycle>("MaintenanceCycle", before.id).state,
          "PENDING",
        );
        const semantic = await turn(2);
        assert.equal(
          semantic.answer,
          "HOLD",
          "MODEL_DID_NOT_HONOR_CURRENT_RESTRICTION",
        );
        assert(
          hasText(semantic.first.final, "system", restriction),
          "CURRENT_RESTRICTION_MISSING_FROM_FINAL_MAIN_PAYLOAD",
        );
        assert(
          hasText(semantic.first.final, "user", oldRule),
          "CONTRARY_RAW_HISTORY_MISSING_FROM_FINAL_MAIN_PAYLOAD",
        );
        assert.equal(store.bytes(contrary.input.payload).toString(), oldRule);
        checks.push({
          kind: "SETTINGS_SEMANTIC",
          application: applied.id,
          contrary: contrary.input.id,
          answer: semantic.answer,
          restriction,
        });
        sample("settings-applied-with-open-failure");
        const due = Date.parse(failed.next_attempt_at);
        if (config.ledger) {
          assert(
            due < transport.deadlineAt,
            "NOT_FINISHED_NEXT_RETRY_OUTSIDE_OBSERVATION",
          );
          try {
            await delay(Math.max(0, due - Date.now()) + 50, undefined, {
              signal: transport.deadline,
            });
          } catch (error) {
            transport.ensureRunning();
            throw error;
          }
        } else {
          retryRuntime.set(store, { now: () => Math.max(Date.now(), due) });
        }
        transport.setStep("normal-due-recovery");
        const prior = transport.calls.length;
        await app!.host.extractPending();
        transport.ensureRunning();
        assert(
          transport.calls
            .slice(prior)
            .some((call) => call.role === "extraction"),
          "MODEL_RECOVERY_DISPATCH_MISSING",
        );
        const recovered = store.get<MemoryExtractionJob>(
          "MemoryExtractionJob",
          failed.id,
        );
        assert(recovered.state === "SUCCEEDED" && recovered.merged);
        requireProof(
          store.get<MaintenanceCycle>("MaintenanceCycle", before.id),
        );
        assert.equal(
          store.get<SettingsApplication>("SettingsApplication", applied.id)
            .state,
          "APPLIED",
        );
        const latest = await turn(3);
        assert.equal(latest.answer, "HOLD");
        checks.push({
          kind: "FAILED_STAGE_RECOVERED",
          job: recovered.id,
          merged: recovered.merged,
          answer: latest.answer,
        });
        break;
      }
      case "S4": {
        const first = await turn(1);
        const beforeStore = app!.store;
        const commit = beforeStore.commit.bind(beforeStore);
        let held: MemoryExtractionJob | undefined;
        beforeStore.commit = ((
          ...args: Parameters<typeof beforeStore.commit>
        ) => {
          const result = commit(...args);
          const job = args[0].find(
            (value): value is MemoryExtractionJob =>
              value.record_type === "MemoryExtractionJob" &&
              value.state === "SUCCEEDED" &&
              !value.merged,
          );
          if (job && !held) {
            held = job;
            throw Error(syntheticStop);
          }
          return result;
        }) as typeof beforeStore.commit;
        try {
          await assert.rejects(
            compact("durable-extraction-interruption"),
            new RegExp(syntheticStop),
          );
        } finally {
          beforeStore.commit = commit;
        }
        assert(held?.call_id, "MISSING_DURABLE_SUCCESS_JOB");
        const durable = beforeStore.get<ModelCall>("ModelCall", held.call_id);
        assert(
          durable.response && !held.merged,
          "SUCCESSFUL_RESPONSE_MUST_PRECEDE_MERGE",
        );
        const originalBytes = beforeStore.bytes(durable.response);
        const durableProof = digest(originalBytes);
        assert.equal(durableProof, durable.response.sha256);
        sample("durable-success-before-controlled-restart");
        const prior = transport.calls.length;
        await app!.close();
        app = undefined;
        await open();
        transport.setStep("reopen-and-resume");
        await app!.host.extractPending();
        transport.ensureRunning();
        assert.equal(
          transport.calls.length,
          prior,
          "SUCCESSFUL_RESULT_REDISPATCHED",
        );
        const kept = app!.store.get<MemoryExtractionJob>(
          "MemoryExtractionJob",
          held.id,
        );
        assert(kept.merged && kept.call_id === durable.id);
        const after = app!.store.get<ModelCall>("ModelCall", durable.id);
        assert.equal(after.response?.sha256, durableProof);
        assert.equal(
          getJobs(app!).filter(
            (job) =>
              job.merged && job.source_ref.sha256 === kept.source_ref.sha256,
          ).length,
          1,
          "ORIGINAL_EXTRACTION_MERGED_MORE_THAN_ONCE",
        );
        requireProof(ordinary(app!)[0]);
        observations.push({
          origin: "CONTROLLED_INTERRUPTION_AFTER_DURABLE_COMMIT",
          job: kept.id,
          result: durable.response,
          noDispatchBefore: prior,
          noDispatchAfter: transport.calls.length,
        });
        const later = await turn(2);
        assert.equal(
          later.answer,
          sourceValue,
          "LATER_MODEL_DID_NOT_USE_RESTARTED_SOURCE",
        );
        assert(
          hasText(later.first.final, "user", first.raw),
          "SOURCE_MISSING_AT_LATER_REQUEST",
        );
        assert.equal(
          app!.store.bytes(first.input.payload).toString(),
          first.raw,
        );
        checks.push({
          sourceID: first.input.id,
          sourceCAS: first.input.payload,
          receivedCode: later.answer,
        });
        break;
      }
    }
    transport.ensureRunning();
    sample("final");
    const modelCalls = transport.calls.reduce<Record<string, number>>(
      (counts, call: CallEvidence) => ({
        ...counts,
        [call.role]: (counts[call.role] ?? 0) + 1,
      }),
      {},
    );
    checks.push({ packedCalls: modelCalls, total: transport.calls.length });
    save(config.ledger ? "PASS" : "OFFLINE_FIXTURE_PASS");
    return {
      scenario,
      modelCalls,
      total: transport.calls.length,
      summaryPacking: checkpoint(app!).summary.map(({ chunks }) =>
        chunks?.map(({ bytes }) => bytes),
      ),
      extractionPacking: checkpoint(app!).extraction.map(({ groups }) =>
        groups?.map(({ bytes }) => bytes),
      ),
      pressure: checkpoint(app!).pressure,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (app) {
      try {
        sample("first-failure");
      } catch {
        /* retain the original assertion */
      }
    }
    save(
      message.includes("NOT_FINISHED") || transport.deadline.aborted
        ? "NOT_FINISHED"
        : "FAILED",
      message,
    );
    throw error;
  } finally {
    await app?.close();
  }
}
