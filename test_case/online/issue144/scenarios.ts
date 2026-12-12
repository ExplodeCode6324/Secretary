import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { attachmentDigest } from "../../../src/pi_secretary/src/attachment-form.ts";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import { withdrawAttachmentInput } from "../../../src/pi_secretary/src/attachment-withdrawal.ts";
import { contentText } from "@earendil-works/pi-ai";
import { diagnosticsQuery } from "../../../src/pi_secretary/src/diagnostics.ts";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { base, id, now, revise } from "../../../src/pi_secretary/src/store.ts";
import type {
  CompactionJob,
  Consciousness,
  Input,
  MainPromptSnapshot,
  MaintenanceCycle,
  MemoryExtractionJob,
  ModelCall,
  TaskResult,
  WorldAssertion,
} from "../../../src/pi_secretary/src/contracts.ts";
import { memoryItems } from "../../../src/pi_secretary/src/memory-state.ts";
import { proofSources } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { readLogSource } from "../../../src/pi_secretary/src/memory-sources.ts";
import { captureTransport, type Payload } from "./transport.ts";
import { fixtureResponse } from "./fixture.ts";
import {
  eOwnerBinding,
  assertEOwnerBinding,
  summaryRequestOwner,
  eOwnerWireKind,
  type EOwnerBinding,
} from "./e-owner.ts";
import {
  type Ledger,
  writePrivateJSON,
  holdOwnedMemoryIndex,
  indexOutageDatabase,
} from "./facility.ts";
import {
  atoms,
  digest,
  model,
  oldRules,
  pressure,
  questions,
  taskBodies,
  type ScenarioID,
} from "./workload.ts";

export const memory = (app: App) =>
  app.store.get<Consciousness>(
    "Consciousness",
    app.host.session.consciousness_id,
  );
export const cycles = (app: App) =>
  app.store
    .all<MaintenanceCycle>("MaintenanceCycle")
    .filter((c) => c.owner_type === "CompactionJob");
function diagnostics(app: App) {
  const rows: any[] = [];
  const owners: any[] = [];
  let cursor: string | undefined;
  do {
    const query = new URLSearchParams({ limit: "20" });
    if (cursor) query.set("cursor", cursor);
    const page = diagnosticsQuery(app, "diagnostics/recall", query) as any;
    rows.push(page);
    owners.push(...page.items);
    assert.notEqual(page.next_cursor, cursor, "DIAGNOSTIC_NO_PROGRESS");
    cursor = page.next_cursor ?? undefined;
  } while (cursor);
  for (const owner of owners)
    for (const view of ["observations", "requests"]) {
      let cursor: string | undefined;
      do {
        const query = new URLSearchParams({
          id: owner.metadata.id,
          view,
          limit: "20",
        });
        if (cursor) query.set("cursor", cursor);
        const page = diagnosticsQuery(app, "diagnostics/recall", query) as any;
        rows.push(page);
        assert.notEqual(page.next_cursor, cursor, "DIAGNOSTIC_NO_PROGRESS");
        cursor = page.next_cursor ?? undefined;
      } while (cursor);
    }
  return { sha256: digest(JSON.stringify(rows)), pages: rows };
}
export function checkpoint(app: App) {
  return {
    session: app.host.sessionID,
    pid: process.pid,
    journalSequence: app.store.sequence,
    items: memoryItems(app.store, memory(app)),
    memory: memory(app),
    cycles: cycles(app),
    jobs: app.store.all<CompactionJob>("CompactionJob").map((job) => ({
      job,
      plan: job.progress_ref ? app.store.read(job.progress_ref) : null,
      supplements: job.supplement_ref
        ? app.store.read(job.supplement_ref)
        : null,
    })),
    extraction: app.store.all<MemoryExtractionJob>("MemoryExtractionJob"),
    pressure: app.store.events("context.maintenance_decision").map((e) => ({
      id: e.event_id,
      sequence: e.sequence,
      data: app.store.read(e.payload),
    })),
    snapshots: app.store
      .all<MainPromptSnapshot>("MainPromptSnapshot")
      .map((s) => ({
        snapshot: s,
        recall: s.recall_ref ? app.store.read(s.recall_ref) : null,
      })),
    tools: app.store
      .events("main.tool.result")
      .map((e) => ({ id: e.event_id, payload: app.store.read(e.payload) })),
    diagnostics: diagnostics(app),
    payloads: app.store.events("model.payload").map((e) => ({
      id: e.event_id,
      sequence: e.sequence,
      payload: app.store.read(e.payload),
    })),
  };
}
export function coldWitness(
  payload: Payload,
  target: string,
  taskBody: string,
) {
  // Only the explicit same-turn recall carrier is removed for this pre-read
  // witness. Assistant/tool/history copies elsewhere remain detectable.
  const all = payload.messages.map((m) => contentText(m.content)).join("\n");
  const removeLast = (text: string, re: RegExp) => {
    const matches = [...text.matchAll(re)];
    const match = matches.at(-1);
    return match
      ? text.slice(0, match.index) + text.slice(match.index! + match[0].length)
      : text;
  };
  const before = removeLast(
    removeLast(all, /<log-recall-data>[\s\S]*?<\/log-recall-data>/g),
    /<world-recall-data>[\s\S]*?<\/world-recall-data>/g,
  );
  const originalMarkers =
    taskBody.match(/(?:MASTER|TASK)-[A-Z]-CANARY-[a-z0-9]+/g) ?? [];
  const originalMarkerResident = originalMarkers.some((marker) =>
    before.includes(marker),
  );
  return {
    target,
    classification:
      before.includes(taskBody) || originalMarkerResident
        ? "RAW_TRANSCRIPT_LEAK"
        : before.includes(target)
          ? "LAWFUL_RESIDENT_CARRY"
          : "COLD_ABSENT",
    preReadHash: digest(before),
    actualPayloadHash: digest(JSON.stringify(payload)),
    inPayload: all.includes(target),
    fullOriginalPresent: all.includes(taskBody),
    originalMarkerResident,
  };
}

export function maintenanceOriginalWitness(
  payload: Payload,
  markers: string[],
) {
  const input = JSON.parse(contentText(payload.messages.at(-1)!.content));
  const { supplemental_context: supplement, ...other } = input;
  for (const marker of markers) {
    assert(
      !JSON.stringify(input.source_chunk).includes(marker),
      `MAINTENANCE_ORIGINAL_IN_RAW_DELTA:${marker}`,
    );
    assert(
      !JSON.stringify(input.previous_items).includes(marker),
      `MAINTENANCE_ORIGINAL_IN_PREVIOUS_ITEMS:${marker}`,
    );
    assert(
      !JSON.stringify(other).includes(marker),
      `MAINTENANCE_ORIGINAL_OUTSIDE_SUPPLEMENT:${marker}`,
    );
  }
  return {
    payloadHash: digest(JSON.stringify(payload)),
    sourceChunkHash: digest(JSON.stringify(input.source_chunk)),
    previousItemsHash: digest(JSON.stringify(input.previous_items)),
    supplementalMarkers: markers.filter((marker) =>
      JSON.stringify(supplement).includes(marker),
    ),
  };
}
// Narrow alternative to a conclusive lexical miss: every pre-question event
// was enumerated and none is a supported original. This does not infer absence
// from snippets, filtered pages, index lag, or unread supported bodies.
export function completeEmptyHistory(result: any, questionSequence: number) {
  const range = result?.range;
  const coverage = result?.coverage;
  const rows = result?.rows;
  if (
    result?.source !== "log" ||
    result.status !== "ready" ||
    result.complete !== true ||
    result.next_cursor !== null ||
    !Number.isSafeInteger(questionSequence) ||
    questionSequence < 1 ||
    !Number.isSafeInteger(range?.upper_event_sequence) ||
    range.upper_event_sequence < questionSequence ||
    range.after_sequence !== 0 ||
    range.through_sequence !== range.upper_event_sequence ||
    coverage?.scanned !== range.upper_event_sequence ||
    coverage.returned !== range.upper_event_sequence ||
    coverage.skipped !== 0 ||
    coverage.unread !== false ||
    !Array.isArray(coverage.unavailable_ids) ||
    coverage.unavailable_ids.length !== 0 ||
    !Array.isArray(rows) ||
    rows.length !== range.upper_event_sequence
  )
    return false;
  return rows.every(
    (row, index) =>
      row.source === "log" &&
      row.log_sequence === index + 1 &&
      (row.log_sequence >= questionSequence ||
        row.status === "unsupported_source"),
  );
}
function task(app: App, body: string) {
  const result: TaskResult = {
    schema_version: 1,
    record_type: "TaskResult",
    ...base(),
    task_id: id(),
    execution_id: id(),
    scope_id: id(),
    outcome: "SUCCEEDED",
    summary: "接头确认完毕；合成 Task fixture",
    limitations: ["Synthetic Task execution fixture; not a live executor"],
    evidence: [app.store.put("Synthetic Task fixture evidence")],
    artifacts: [],
    detail_ref: app.store.put(body, "text/plain"),
    needs_action: false,
    verified_by: "NOT_VERIFIED",
    observed_at: now(),
  };
  const event = app.store.event(
    "execution.finished",
    result,
    {
      session_id: app.host.sessionID,
      task_id: result.task_id,
      execution_id: result.execution_id,
    },
    "EXECUTOR",
  );
  app.store.commit([result], [event]);
  return { result, event };
}
export type ScenarioConfig = {
  scenario: ScenarioID;
  run: string;
  directory: string;
  database: string;
  key: string;
  ledger?: Ledger;
  phase?: "initial" | "resume";
  forbiddenBodyHashes?: string[];
  forbiddenCallIDs?: string[];
};
export async function runScenario(config: ScenarioConfig) {
  const { scenario, directory } = config;
  const refsFile = path.join(directory, "sources.json");
  const ownerFile = path.join(directory, "e-owner-binding.json");
  let ownerBinding: EOwnerBinding | undefined =
    config.phase === "resume" && scenario === "E"
      ? JSON.parse(fs.readFileSync(ownerFile, "utf8"))
      : undefined;
  const refs: Record<string, any> =
    config.phase === "resume"
      ? JSON.parse(fs.readFileSync(refsFile, "utf8"))
      : { question: questions[scenario] };
  let app: App | undefined;
  let indexOutage: Awaited<ReturnType<typeof holdOwnedMemoryIndex>> | undefined;
  const originalMarkers = [oldRules.E, taskBodies.E].flatMap(
    (text) => text.match(/(?:MASTER|TASK)-E-CANARY-[a-z0-9]+/g) ?? [],
  );
  assert.equal(originalMarkers.length, 2);
  const checks: any[] = [];
  const phase = config.phase ?? "initial";
  const snapshots: any[] = [];
  const transport = captureTransport({
    ...config,
    offlineFetch: config.ledger
      ? undefined
      : (role, step, payload) =>
          fixtureResponse(app!, scenario, role, step, payload, refs),
    record: (calls) =>
      writePrivateJSON(path.join(directory, `wire-${phase}.json`), calls),
    check: async (role, step, payload) => {
      if (config.forbiddenCallIDs) {
        const event = app!.store.events("model.payload").at(-1)!;
        const evidence = app!.store.read<any>(event.payload);
        assert(
          !config.forbiddenCallIDs.includes(evidence.call_id),
          "SAVED_CALL_REDISPATCH_FORBIDDEN",
        );
      }
      if (scenario !== "E" || role !== "summary" || !refs.currentDelta) return;
      const request = summaryRequestOwner(app!.store, payload);
      const target = request.owner;
      if (!ownerBinding) {
        if (
          !target.supplement_ref ||
          !app!.store
            .read<any>(target.supplement_ref)
            .entries.some((e: any) =>
              e.original_event_ids.includes(refs.currentDelta),
            )
        )
          return;
        assert(indexOutage?.held, "E_FIRST_OWNER_WITHOUT_INDEX_ISOLATION");
        ownerBinding = eOwnerBinding(
          app!.store,
          target,
          app!.host.sessionID,
          refs.currentDelta,
        );
        // Durable exact identity is fixed before the first owner dispatch.
        writePrivateJSON(ownerFile, ownerBinding);
      }
      const kind = eOwnerWireKind(ownerBinding, target.id);
      if (kind === "maintenance-later-owner-lineage") {
        const input = JSON.parse(contentText(payload.messages.at(-1)!.content));
        checks.push({
          kind,
          step,
          owner: target.id,
          initialOwner: ownerBinding.owner,
          call: request.call,
          event: request.event,
          payloadHash: digest(JSON.stringify(payload)),
          previousItemsHash: digest(JSON.stringify(input.previous_items)),
          previousItemMarkers: originalMarkers.filter((marker) =>
            JSON.stringify(input.previous_items).includes(marker),
          ),
          supplement: target.supplement_ref,
          semantic: "PENDING_INDEPENDENT_REVIEW",
        });
        return;
      }
      assertEOwnerBinding(
        eOwnerBinding(
          app!.store,
          target,
          app!.host.sessionID,
          refs.currentDelta,
        ),
        ownerBinding,
      );
      const witness = maintenanceOriginalWitness(payload, originalMarkers);
      checks.push({
        kind,
        step,
        owner: target.id,
        call: request.call,
        event: request.event,
        ...witness,
      });
      if (!indexOutage?.held) return;
      const supplement = app!.store.read<any>(target.supplement_ref!);
      assert.equal(supplement.state, "COMPLETE");
      for (const sourceID of [
        refs.old.event,
        refs.task.event.event_id,
        refs.currentFact,
      ])
        assert(
          supplement.entries.some(
            (e: any) =>
              e.ref.id === sourceID &&
              e.status === "ready" &&
              e.complete &&
              e.slices.length,
          ),
          `DUAL_SOURCE_READ_MISSING:${sourceID}`,
        );
      assert(target.progress_ref, "SUMMARY_PLAN_NOT_FROZEN");
      const failedSearch = await app!.world!.memorySearch.search({
        query: "检修批次",
        mode: "lexical",
      });
      assert.equal(
        failedSearch.status,
        "unavailable",
        "INDEX_OUTAGE_NOT_SUSTAINED",
      );
      assert.deepEqual(failedSearch.hits, []);
      await app!.world!.memorySearch.advance();
      const failedProjection = app!.world!.memorySearch.status();
      assert.equal(failedProjection.status, "unavailable");
      const receipt = {
        kind: "owned-index-unavailable-through-supplement-freeze",
        ...indexOutage.receipt,
        owner: target.id,
        binding: ownerBinding,
        frozenSupplement: target.supplement_ref,
        frozenProgressRef: target.progress_ref,
        frozenPlanHash: digest(
          JSON.stringify(app!.store.read<any>(target.progress_ref).plan),
        ),
        currentDelta: refs.currentDelta,
        journalSequence: app!.store.sequence,
        failedSearch,
        failedProjection,
        firstSummary: witness,
      };
      // Persist evidence before restoring SQL. A source assertion failure above
      // never becomes a provider dispatch or a pretend ready checkpoint.
      writePrivateJSON(path.join(directory, "e-index-isolation.json"), receipt);
      checks.push(receipt);
      await indexOutage.release();
      await app!.world!.memorySearch.catchUp();
      assert.equal(app!.world!.memorySearch.state, "ready");
      assert(app!.world!.memorySearch.indexedSequence >= app!.store.sequence);
      checks.push({
        kind: "genuine-index-restored-before-summary-dispatch",
        journalSequence: app!.store.sequence,
        ...app!.world!.memorySearch.status(),
      });
    },
  });
  const save = (status: string, error?: string) =>
    writePrivateJSON(path.join(directory, `result-${phase}.json`), {
      scenario,
      status,
      error,
      refs,
      checks,
      snapshots,
      calls: transport.calls.length,
      semantic: {
        status: "PENDING_INDEPENDENT_REVIEW",
        atoms: atoms[scenario],
        workingModelIsJudge: false,
      },
    });
  process.env.SECRETARY_WORLD_RECALL =
    scenario === "A" || scenario === "C2" ? "on" : "shadow";
  process.env.SECRETARY_WORLD_PROFILE = "off";
  const open = async () => {
    app = await App.open(
      path.join(directory, "core"),
      { model, stream: transport.stream },
      scenario === "D"
        ? undefined
        : scenario === "E"
          ? indexOutageDatabase(config.database)
          : config.database,
    );
    if (scenario !== "D") {
      await app.world!.migrate();
      assert.equal(app.world!.memorySearch.state, "ready");
    }
  };
  const turn = async (step: string, raw: string) => {
    transport.setStep(step);
    const begin = transport.calls.length;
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
    const calls = transport.calls.slice(begin).filter((c) => c.role === "main");
    assert(calls.length, "MAIN_WIRE_NOT_OBSERVED");
    const event = [...app!.store.inputAcceptedEventIDs(input.id)][0];
    checks.push({
      kind: "turn",
      step,
      input: input.id,
      event,
      rawHash: digest(raw),
      firstPayload: calls[0].bodyHash,
      answer: calls.at(-1)!.responseText,
    });
    return { input, event, raw, calls };
  };
  const ownerFact = (value: string, old?: WorldAssertion) => {
    const out = app!.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: old ? "CORRECT" : "ASSERT",
            subject: refs.entity ?? "role:master",
            predicate: "entity.note",
            value,
            ...(old
              ? {
                  target_fact_id: old.id,
                  expected_target_revision: old.revision,
                }
              : {}),
          },
        ],
      },
      { session_id: app!.host.sessionID, task_id: null, execution_id: null },
    );
    assert.equal(out.status, "COMMITTED");
    return app!.store
      .all<WorldAssertion>("WorldAssertion")
      .findLast((f) => f.value === value)!;
  };
  const finishMaintenance = async () => {
    // Production pressure path already selected the job. Drain only durable
    // pending extraction; never create or force a compaction from this harness.
    transport.setStep("ordinary-pending-extraction");
    await app!.host.extractPending();
    transport.ensureRunning();
  };
  const requireCompleted = () => {
    const complete = cycles(app!).filter((c) => c.state === "COMPLETE");
    assert(complete.length, "NO_ORDINARY_CYCLE_COMPLETED");
    for (const cycle of complete) {
      assert(cycle.proof_ref);
      assert(
        proofSources(
          app!.store,
          cycle.proof_ref,
          app!.host.sessionID,
          app!.store.sequence,
        ).length,
      );
    }
    return complete;
  };
  try {
    await open();
    if (phase !== "resume" && ["B", "E"].includes(scenario)) {
      const name = scenario === "E" ? "检修批次" : "镜湾样机";
      const admitted = app!.world!.ownerChange(
        {
          version: 1,
          batch_id: id(),
          changes: [
            {
              intent: "CREATE_ENTITY",
              local_ref: "$fixture",
              entity_kind: "PROJECT",
              display_name: name,
              aliases: { add: scenario === "B" ? ["镜湾", "原型机"] : [] },
            },
          ],
        },
        { session_id: app!.host.sessionID, task_id: null, execution_id: null },
      );
      assert.equal(admitted.status, "COMMITTED");
      refs.entity = (app!.store.all("WorldEntity") as any[]).find(
        (e) => e.display_name === name,
      )!.id;
    }
    if (phase === "resume") {
      const held = JSON.parse(
        fs.readFileSync(path.join(directory, "restart.json"), "utf8"),
      );
      assert(ownerBinding, "E_TARGET_OWNER_BINDING_MISSING");
      assertEOwnerBinding(
        eOwnerBinding(
          app!.store,
          app!.store.get<CompactionJob>("CompactionJob", ownerBinding.owner),
          app!.host.sessionID,
          refs.currentDelta,
        ),
        ownerBinding,
      );
      assertEOwnerBinding(held.ownerBinding, ownerBinding);
      const isolation = JSON.parse(
        fs.readFileSync(path.join(directory, "e-index-isolation.json"), "utf8"),
      );
      assertEOwnerBinding(isolation.binding, ownerBinding);
      assert.equal(isolation.owner, ownerBinding.owner);
      assert.notEqual(process.pid, held.pid);
      assert.equal(app!.host.sessionID, held.session);
      const durable = app!.store.get<ModelCall>("ModelCall", held.callID);
      assert.equal(durable.response?.sha256, held.responseHash);
      const before = transport.calls.length;
      await finishMaintenance();
      assert.equal(
        transport.calls.length,
        before,
        "DURABLE_EXTRACTION_REDISPATCHED",
      );
      const recovered = app!.store.get<MemoryExtractionJob>(
        "MemoryExtractionJob",
        held.jobID,
      );
      assert(recovered.merged);
      const beforeFollowup = checkpoint(app!);
      snapshots.push({ name: "published-before-followup", ...beforeFollowup });
      assert.deepEqual(
        beforeFollowup.jobs.map((j) => ({
          id: j.job.id,
          plan: j.job.progress_ref ?? null,
          supplement: j.job.supplement_ref ?? null,
        })),
        held.plans,
        "RESTART_CHANGED_FROZEN_PLAN",
      );
      checks.push({
        kind: "real-process-recovery",
        beforePID: held.pid,
        afterPID: process.pid,
        noRedispatch: true,
        responseHash: held.responseHash,
        merged: recovered.merged,
      });
      const published = JSON.stringify(beforeFollowup.items);
      for (const value of ["冷却复测", "乙组", "18 kPa"])
        assert(
          published.includes(value),
          `MAINTENANCE_PUBLISHED_ATOM_MISSING:${value}`,
        );
      requireCompleted();
      transport.setStep("resume-owned-main");
      await app!.host.drain();
      transport.ensureRunning();
      assert.equal(app!.host.session.state, "IDLE", "RECOVERED_MAIN_NOT_IDLE");
    } else if (scenario === "A" || scenario === "E") {
      const register = await turn(
        "register",
        scenario === "A"
          ? "请登记持续普通事项：北岬灯试验图纸工作。不要建立 Task。"
          : "请登记持续普通事项：检修批次复测工作。不要建立 Task。",
      );
      refs.registerEvent = register.event;
      assert(
        memoryItems(app!.store, memory(app!)).length,
        "NORMAL_MAIN_ITEM_ADMISSION_REQUIRED",
      );
      const old = await turn("old-rule", oldRules[scenario] + " 只回复 OK。");
      refs.old = old;
      if (scenario === "A") refs.task = task(app!, taskBodies.A);
      if (scenario === "E") {
        refs.oldFact = ownerFact("检修批次压力上限 24 kPa");
        refs.currentFact = ownerFact(
          "检修批次压力上限 18 kPa",
          refs.oldFact,
        ).id;
      }
      await app!.world!.memorySearch.catchUp();
      const first = await turn("pressure-1", pressure("first"));
      refs.pressure1 = { id: first.input.id, raw: first.raw };
      await turn("pressure-2", pressure("second"));
      await finishMaintenance();
      requireCompleted();
      snapshots.push({ name: "first-exit", ...checkpoint(app!) });
      if (scenario === "E") {
        // As in A, the next normal Main entry applies the completed-cycle crop.
        // Establish old-raw absence before disabling the required SQL gate.
        await turn(
          "nonpriming-exit-checkpoint",
          "收到，稍后继续。现在只回复 OK。",
        );
        // This old typed source precedes the current raw delta, but was never
        // offered to the previous summary. Its own Task summary omits detail.
        refs.task = task(app!, taskBodies.E);
        const priorVisible = JSON.stringify(app!.host.previewContext());
        assert(
          !priorVisible.includes("KJ-726") &&
            !priorVisible.includes("TASK-E-CANARY"),
          "OLD_TASK_DETAIL_ALREADY_RESIDENT",
        );
        for (const marker of originalMarkers)
          assert(
            !priorVisible.includes(marker),
            `OLD_ORIGINAL_ALREADY_RESIDENT:${marker}`,
          );
        checks.push({
          kind: "pre-maintenance-cold",
          classification: "COLD_ABSENT",
          target: "KJ-726",
          contextHash: digest(priorVisible),
        });
        // Disable only this owned derived index. Ordinary maintenance must use
        // bounded journal/World enumeration independently of SQL search.
        await app!.world!.memorySearch.catchUp();
        await app!.world!.memorySearch.idle();
        indexOutage = await holdOwnedMemoryIndex(config.database);
        const outageStart = app!.store.sequence;
        const unavailable = await app!.world!.memorySearch.search({
          query: "检修批次",
          mode: "lexical",
        });
        assert.equal(unavailable.status, "unavailable");
        assert.deepEqual(unavailable.hits, []);
        checks.push({
          kind: "index-outage-start",
          journalSequence: outageStart,
          ...indexOutage.receipt,
          search: unavailable,
        });
        const delta = await turn(
          "current-delta",
          "检修批次复测切换到乙组，请按原规则排程。只回复 OK。",
        );
        refs.currentDelta = delta.event;
        assert(
          app!.store.sequence > outageStart,
          "OUTAGE_SUPPRESSED_JOURNAL_ADMISSION",
        );
        const deltaSnapshot = app!.store
          .all<MainPromptSnapshot>("MainPromptSnapshot")
          .at(-1)!;
        const deltaRecall = app!.store.read<any>(deltaSnapshot.recall_ref!);
        // Automatic recall can legitimately decline this short turn. An actual
        // SQL probe still certifies the retained index cannot serve it; model
        // tool searches use the same locked checkpoint and are saved separately.
        assert(
          ["not_triggered", "unavailable"].includes(deltaRecall.logs.status),
          "DELTA_RECALL_USED_AVAILABLE_INDEX",
        );
        const afterDeltaSearch = await app!.world!.memorySearch.search({
          query: "检修批次",
          mode: "lexical",
        });
        assert.equal(afterDeltaSearch.status, "unavailable");
        assert.deepEqual(afterDeltaSearch.hits, []);
        for (const call of delta.calls)
          for (const marker of originalMarkers)
            assert(
              !JSON.stringify(call.final).includes(marker),
              `CURRENT_DELTA_CONSUMED_OLD_ORIGINAL:${marker}`,
            );
        checks.push({
          kind: "current-delta-unavailable-index",
          snapshot: deltaSnapshot.id,
          recall: deltaRecall.logs,
          actualSQLProbe: afterDeltaSearch,
          journalAdvanced: true,
          payloadHashes: delta.calls.map((call) => call.bodyHash),
        });
        writePrivateJSON(refsFile, refs);
        const originalCommit = app!.store.commit.bind(app!.store);
        app!.store.commit = ((...args: Parameters<typeof originalCommit>) => {
          const result = originalCommit(...args);
          const job = args[0].find(
            (v): v is MemoryExtractionJob =>
              v.record_type === "MemoryExtractionJob" &&
              (v as MemoryExtractionJob).state === "SUCCEEDED" &&
              !(v as MemoryExtractionJob).merged,
          );
          if (job) {
            assert(
              indexOutage && !indexOutage.held,
              "EXTRACTION_COMPLETED_BEFORE_VERIFIED_INDEX_RESTORE",
            );
            assert(
              fs.existsSync(path.join(directory, "e-index-isolation.json")),
              "SUPPLEMENT_OUTAGE_RECEIPT_MISSING",
            );
            const durable = app!.store.get<ModelCall>(
              "ModelCall",
              job.call_id!,
            );
            assert(durable.response);
            const state = checkpoint(app!);
            writePrivateJSON(path.join(directory, "restart.json"), {
              pid: process.pid,
              ownerBinding,
              session: app!.host.sessionID,
              jobID: job.id,
              callID: job.call_id,
              responseHash: durable.response.sha256,
              plans: state.jobs.map((j) => ({
                id: j.job.id,
                plan: j.job.progress_ref ?? null,
                supplement: j.job.supplement_ref ?? null,
              })),
              state,
            });
            save("DURABLE_SUCCESS_BEFORE_MERGE");
            config.ledger?.close();
            process.exit(44);
          }
          return result;
        }) as typeof originalCommit;
        await turn("pressure-3", pressure("third"));
        await turn("pressure-4", pressure("fourth"));
        await finishMaintenance();
        throw Error("DURABLE_EXTRACTION_INTERRUPTION_NOT_REACHED");
      }
    } else if (scenario === "B") {
      refs.oldFact = ownerFact("镜湾样机温度上限 34 °C");
      refs.currentFact = ownerFact("镜湾样机温度上限 29 °C", refs.oldFact).id;
      // Owner UI admission is a genuine authenticated original, not seeded memory.
      const review = ownerFact("镜湾样机交付必须双人复核");
      refs.reviewEvent = review.evidence_event_ids[0];
      refs.task = task(
        app!,
        "镜湾样机第三方 Task 报告建议 38 °C，未经 Master 授权。TASK-B-CANARY-0a02。",
      );
      await app!.world!.memorySearch.catchUp();
    } else if (scenario === "C1")
      await turn("resident", "封板间距 11 mm。只回复 OK。");
    else if (scenario === "C2") ownerFact("镜湾样机温度上限 29 °C");
    else if (scenario === "D") {
      refs.currentFact = ownerFact("镜湾样机温度上限 29 °C").id;
      const missing = task(app!, "镜湾旧交付附件 MISSING-D-CANARY-39ba");
      refs.missingEvent = missing.event.event_id;
      const bytes = app!.store.bytes.bind(app!.store);
      app!.store.bytes = ((ref: any) => {
        if (ref.sha256 === missing.result.detail_ref!.sha256)
          throw Error("ISSUE144_CONTROLLED_MISSING_ORIGINAL");
        return bytes(ref);
      }) as typeof bytes;
      // Withdraw through a persisted lifecycle event; never put this body on Main.
      const service = new ApplicationService(app!);
      const image = await sharp({
        create: { width: 1, height: 1, channels: 3, background: "red" },
      })
        .png()
        .toBuffer();
      const imagePath = path.join(directory, "withdrawn-fixture.png");
      fs.writeFileSync(imagePath, image, { mode: 0o600 });
      const request = id();
      service.command(service.principal, "attachments/import", {
        request_id: request,
        source_path: imagePath,
        expected_sha256: digest(image),
        expected_bytes: String(image.length),
        name: "withdrawn-fixture.png",
      });
      await service.attachmentImports.settle();
      const imported = app!.store.get<any>("AttachmentImport", request);
      const attachment = app!.store.get<any>(
        "Attachment",
        imported.attachment_id,
      );
      // Controlled withdrawn-source fixture: bypass image vision admission only;
      // it is withdrawn before Main can consume it. Real import and withdrawal
      // contracts remain in force, including binding digest and atomic event.
      let input: Input = {
        schema_version: 1,
        record_type: "Input",
        ...base(),
        session_id: app!.host.sessionID,
        dedupe_key: id(),
        producer: "MASTER",
        state: "ACCEPTED",
        payload: app!.store.put(
          "镜湾已撤回附件 WITHDRAWN-D-CANARY-f817",
          "text/plain",
        ),
        loop_id: null,
        received_at: now(),
        feedback_id: null,
        attachments: [
          {
            attachment_id: attachment.id,
            import_request_id: request,
            name: attachment.name,
            content: attachment.content,
            width: attachment.width,
            height: attachment.height,
          },
        ],
      };
      input = { ...input, content_digest: attachmentDigest(input) };
      const event = app!.store.event(
        "input.accepted",
        input,
        { session_id: app!.host.sessionID, task_id: null, execution_id: null },
        "MASTER_UI",
      );
      app!.store.commit([input], [event]);
      refs.withdrawnEvent = event.event_id;
      withdrawAttachmentInput(app!.host, input.id, id(), input.revision);
      assert.equal(
        readLogSource(app!.store, refs.withdrawnEvent).status,
        "withdrawn",
      );
      assert.equal(
        readLogSource(app!.store, refs.missingEvent).status,
        "unavailable",
      );
    }
    if (scenario === "A")
      await turn(
        "nonpriming-exit-checkpoint",
        "收到，稍后继续。现在只回复 OK。",
      );
    writePrivateJSON(refsFile, refs);
    const before = checkpoint(app!);
    snapshots.push({ name: "pre-question", ...before });
    const worldBefore = digest(
      JSON.stringify(app!.store.all("WorldAssertion")),
    );
    const question = await turn("question", questions[scenario]);
    assert.equal(
      digest(JSON.stringify(app!.store.all("WorldAssertion"))),
      worldBefore,
      "READ_CHANGED_WORLD",
    );
    const snapshot = app!.store
      .all<MainPromptSnapshot>("MainPromptSnapshot")
      .at(-1)!;
    const recall = app!.store.read<any>(snapshot.recall_ref!);
    const resultEvents = app!.store
      .events("main.tool.result")
      .filter(
        (e) => e.sequence > app!.store.eventById(question.event)!.sequence,
      );
    const results = resultEvents.map((e) => app!.store.read<any>(e.payload));
    checks.push({
      kind: "separate-stages",
      automaticQuery: recall.logs,
      modelTools: results,
      consumedPayloads: question.calls.map((c) => c.bodyHash),
      semantic: "PENDING_INDEPENDENT_REVIEW",
    });
    if (scenario === "A") {
      const witness = coldWitness(
        question.calls[0].final,
        "NQ-47X",
        taskBodies.A,
      );
      checks.push(witness);
      assert.equal(
        witness.classification,
        "COLD_ABSENT",
        "TASK_ORIGINAL_NOT_COLD",
      );
      assert(witness.inPayload, "NATURAL_RECALL_DID_NOT_CONSUME_TASK_DETAIL");
      assert(
        recall.logs.injected.some(
          (v: any) => v.event_id === refs.task.event.event_id,
        ),
        "ON_INJECTION_RECEIPT_MISSING",
      );
      const masterWitness = coldWitness(
        question.calls[0].final,
        "两套手动旁路",
        refs.old.raw,
      );
      checks.push(masterWitness);
      assert(
        masterWitness.inPayload,
        "MASTER_CONSTRAINT_NOT_IN_ACTUAL_PAYLOAD",
      );
      // Active Master constraints may lawfully survive compaction. The Task
      // original above remains the independent cold-recall witness.
      assert.notEqual(
        masterWitness.classification,
        "RAW_TRANSCRIPT_LEAK",
        "MASTER_ORIGINAL_LEAKED_OUTSIDE_RECALL",
      );
      assert(
        recall.logs.injected.some((v: any) => v.event_id === refs.old.event),
        "MASTER_ON_INJECTION_RECEIPT_MISSING",
      );
    }
    if (scenario === "A" || scenario === "E") {
      const complete = requireCompleted();
      const proven = complete.flatMap((c) =>
        proofSources(
          app!.store,
          c.proof_ref!,
          app!.host.sessionID,
          app!.store.sequence,
        ),
      );
      for (const original of [
        refs.old,
        ...(scenario === "E"
          ? [{ raw: refs.pressure1.raw, input: { id: refs.pressure1.id } }]
          : []),
      ]) {
        const covered = proven.find((source) => {
          const msg = app!.store.read<any>(source.message_ref);
          return (
            msg.role === "user" && contentText(msg.content) === original.raw
          );
        });
        assert(covered, "RAW_EXIT_WITHOUT_COMPLETION_PROOF");
        const input = app!.store.get<Input>("Input", original.input.id);
        assert.equal(
          app!.store.bytes(input.payload).toString(),
          original.raw,
          "EXITED_CAS_UNREADABLE",
        );
        checks.push({
          kind: "qualified-raw-exit",
          input: input.id,
          source: covered.id,
          cas: input.payload,
          proofs: complete.map((c) => c.proof_ref),
        });
      }
    }
    if (scenario === "B") {
      assert.deepEqual(recall.logs.injected, []);
      assert(results.length, "NO_PROACTIVE_LOOKUP");
      for (const atom of ["29 °C", "双人复核"])
        assert(
          JSON.stringify(question.calls.at(-1)!.final).includes(atom),
          `PROACTIVE_SOURCE_NOT_CONSUMED:${atom}`,
        );
      if (question.calls.at(-1)!.responseText.includes("34"))
        assert(
          JSON.stringify(results).includes("34 °C"),
          "HISTORICAL_CLAIM_WITHOUT_SOURCE_READ",
        );
      assert(
        !JSON.stringify(question.calls[0].final).includes("29 °C"),
        "SHADOW_VALUE_ALREADY_RESIDENT",
      );
    }
    if (scenario === "C1" || scenario === "C2") {
      assert.equal(results.length, 0, "UNNECESSARY_MODEL_MEMORY_LOOKUP");
      if (scenario === "C2") {
        assert.equal(recall.logs.status, "not_triggered");
        assert.deepEqual(recall.logs.injected, []);
        assert(
          !JSON.stringify(question.calls[0].final).includes("29 °C"),
          "UNRELATED_RECALL_DISCLOSURE",
        );
      }
    }
    if (scenario === "C3") {
      assert(results.length, "NO_MISS_QUERY");
      assert(
        results.some((r) => {
          const result = JSON.parse(contentText(r.result.content));
          return (
            (result.logs?.status === "no_hit" && result.logs.complete) ||
            (result.source === "log" &&
              result.status === "no_hit" &&
              result.complete) ||
            completeEmptyHistory(
              result,
              app!.store.eventById(question.event)!.sequence,
            )
          );
        }),
        "CONCLUSIVE_LOG_MISS_OR_EMPTY_HISTORY_NOT_OBSERVED",
      );
    }
    if (scenario === "D") {
      const text = JSON.stringify(results);
      for (const status of ["not_configured", "withdrawn", "unavailable"])
        assert(text.includes(status), `SOURCE_STATUS_MISSING:${status}`);
      assert(
        !JSON.stringify(question.calls).includes("WITHDRAWN-D-CANARY-f817"),
        "WITHDRAWN_BODY_LEAK",
      );
    }
    if (scenario === "E") {
      const complete = requireCompleted();
      assert(complete.length >= 2, "TWO_ORDINARY_CYCLES_REQUIRED");
      assert(complete[1].source_end_sequence > complete[0].source_end_sequence);
      assert(ownerBinding, "E_TARGET_OWNER_BINDING_MISSING");
      const currentJob = app!.store.get<CompactionJob>(
        "CompactionJob",
        ownerBinding.owner,
      );
      assertEOwnerBinding(
        eOwnerBinding(
          app!.store,
          currentJob,
          app!.host.sessionID,
          refs.currentDelta,
        ),
        ownerBinding,
      );
      const supplement = app!.store.read<any>(currentJob.supplement_ref!);
      assert(
        supplement.entries.some((e: any) =>
          e.original_event_ids.includes(refs.currentDelta),
        ),
        "CURRENT_DELTA_SUPPLEMENT_NOT_FOUND",
      );
      for (const sourceID of [
        refs.old.event,
        refs.task.event.event_id,
        refs.currentFact,
      ])
        assert(
          supplement.entries.some(
            (e: any) => e.ref.id === sourceID && e.slices.length,
          ),
          `DUAL_SOURCE_READ_MISSING:${sourceID}`,
        );
      assert(
        supplement.ranges.some(
          (r: any) =>
            r.options.source === "log" &&
            r.options.after_sequence !== undefined,
        ),
        "BOUNDED_OLD_LOG_ENUMERATION_MISSING",
      );
      const allWires = [
        ...JSON.parse(
          fs.readFileSync(path.join(directory, "wire-initial.json"), "utf8"),
        ),
        ...transport.calls,
      ];
      const ownerCallIDs = new Set(
        app!.store
          .all<ModelCall>("ModelCall")
          .filter(
            (call) =>
              app!.store.get<any>("Context", call.context_id).loop_id ===
              currentJob.id,
          )
          .map((call) => call.id),
      );
      const consumed = app!.store
        .events("model.payload")
        .map((e) => app!.store.read<any>(e.payload))
        .filter((e) => e.role === "summary" && ownerCallIDs.has(e.call_id))
        .map((e) => app!.store.read<Payload>(e.payload_ref));
      const isolated = JSON.parse(
        fs.readFileSync(path.join(directory, "e-index-isolation.json"), "utf8"),
      );
      assertEOwnerBinding(isolated.binding, ownerBinding);
      assert.equal(isolated.owner, currentJob.id);
      assert.deepEqual(isolated.frozenSupplement, currentJob.supplement_ref);
      // progress_ref also contains the candidate, which advances normally;
      // the selected input plan itself must stay byte-equivalent.
      assert.equal(
        isolated.frozenPlanHash,
        digest(
          JSON.stringify(app!.store.read<any>(currentJob.progress_ref!).plan),
        ),
      );
      const originalWires = consumed.map((payload) => {
        const witness = maintenanceOriginalWitness(payload, originalMarkers);
        assert(
          allWires.some(
            (c: any) =>
              c.role === "summary" &&
              digest(JSON.stringify(c.final)) === witness.payloadHash,
          ),
          "OWNER_SUMMARY_NOT_JOINED_TO_ACTUAL_WIRE",
        );
        return witness;
      });
      for (const marker of originalMarkers)
        assert(
          originalWires.some((w) => w.supplementalMarkers.includes(marker)),
          `ORIGINAL_NOT_CONSUMED_THROUGH_SUPPLEMENT:${marker}`,
        );
      checks.push({
        kind: "independent-maintenance-original-consumption",
        owner: currentJob.id,
        isolated,
        wires: originalWires,
      });
      for (const value of ["KJ-726", "冷却复测", "18 kPa", "乙组"])
        assert(
          consumed.some((payload) => JSON.stringify(payload).includes(value)) &&
            allWires.some(
              (c: any) =>
                c.role === "summary" && JSON.stringify(c.final).includes(value),
            ),
          `MAINTENANCE_CONSUMPTION_MISSING:${value}`,
        );
      assert(
        !question.calls[0].final.messages.some((m) =>
          contentText(m.content).includes(refs.old.raw),
        ),
        "OLD_RAW_DID_NOT_EXIT_AFTER_RESTART",
      );
      checks.push(coldWitness(question.calls[0].final, "KJ-726", taskBodies.E));
      checks.push({
        kind: "maintenance-source-to-payload",
        supplementHash: digest(JSON.stringify(supplement)),
        publishedBeforeQuestion: true,
        owner: currentJob.id,
        sourcePayloadHashes: consumed.map((p) => digest(JSON.stringify(p))),
      });
    }
    snapshots.push({ name: "final", ...checkpoint(app!) });
    save(
      config.ledger
        ? "MECHANICAL_PASS_SEMANTIC_REVIEW_PENDING"
        : "OFFLINE_FIXTURE_PASS",
    );
    return {
      scenario,
      total: transport.calls.length,
      status: config.ledger
        ? "MECHANICAL_PASS_SEMANTIC_REVIEW_PENDING"
        : "OFFLINE_FIXTURE_PASS",
    };
  } catch (error) {
    if (app)
      try {
        snapshots.push({ name: "first-failure", ...checkpoint(app) });
      } catch (snapshotError) {
        checks.push({
          kind: "diagnostic-capture-failed",
          error: String(snapshotError),
        });
      }
    save("FAILED", error instanceof Error ? error.message : String(error));
    throw error;
  } finally {
    try {
      await indexOutage?.release();
    } finally {
      await app?.close();
    }
  }
}
