import test from "node:test";
import assert from "node:assert/strict";
import { base, id } from "../../../src/pi_secretary/src/store.ts";
import { authenticatedIdentityHash } from "../../../src/pi_secretary/src/attachment-form.ts";
import {
  freezeCycle,
  finalizeCycles,
} from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { maintenanceControl } from "../../../src/pi_secretary/src/maintenance-control.ts";
import {
  extractionFits,
  verifyPacking,
  type ExtractionPacking,
} from "../../../src/pi_secretary/src/maintenance-repair.ts";
import {
  EXTRACTION_SYSTEM,
  enqueueExtractions,
  runExtraction,
  mergeExtraction,
  retryExtractions,
} from "../../../src/pi_secretary/src/memory-extraction.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import type {
  CompactionJob,
  CoreIdentity,
  MaintenanceCycle,
  MemoryExtractionJob,
} from "../../../src/pi_secretary/src/contracts.ts";
import { withApp, countStream, memory } from "./helpers/regression-harness.ts";

// A retained snapshot owner is a supported Settings/legacy source identity form.
// Summary completion is explicitly fixture-provided; extraction and owner repair
// execute production paths with a deterministic stream (no paid model calls).
const repairModel = { ...fixtureModel, contextWindow: 16384, maxTokens: 1024 };
function fittingText() {
  const unit = "冻结原文甲乙丙丁 source paragraph 0123456789. ";
  let n = 1;
  const fits = (text: string, copies: number) =>
    extractionFits(
      repairModel,
      EXTRACTION_SYSTEM,
      Array.from({ length: copies }, (_, i) => ({
        id: "a".repeat(64) + ":" + (i + 1),
        role: "user",
        text,
      })),
      [],
    );
  while (fits(unit.repeat(n), 2)) n += 10;
  const text = unit.repeat(n);
  assert(fits(text, 1), "one whole source fits");
  assert(!fits(text, 2), "two sources require distinct groups");
  return text;
}
for (const kind of [
  "COMPLETE_SOURCE_CAPACITY_BLOCKED",
  "EXTRACTION_SEGMENT_LIMIT",
] as const) {
  test(
    `owner replans ${kind} with exact source coverage, bounded passes and restart reuse`,
    { timeout: 180000 },
    async () => {
      const script = countStream();
      await withApp(
        `issue147-replan-${kind}-`,
        script.stream,
        async (f) => {
          const store = f.app.store,
            cs = memory(f.app),
            text = fittingText();
          const raw = Array.from(
            { length: kind === "EXTRACTION_SEGMENT_LIMIT" ? 65 : 1 },
            (_, i) => ({
              role: "user" as const,
              content:
                `${i}:` +
                (kind === "EXTRACTION_SEGMENT_LIMIT" ? text : text.repeat(4)),
              timestamp: 0,
            }),
          );
          const sources = raw.map((message) => ({
            id: authenticatedIdentityHash(store, message) + ":1",
            message,
          }));
          const messages = sources.map((s) => ({
            id: s.id,
            role: "user" as const,
            text: String(s.message.content),
          }));
          const refs = [store.put(raw)];
          const owner: CompactionJob = {
            schema_version: 1,
            record_type: "CompactionJob",
            ...base(),
            session_id: cs.session_id,
            state: "COMMITTED",
            mode: "WORKING_MEMORY",
            base_revision: cs.revision,
            source_refs: refs,
            source_event_ids: [],
            covered_event_ids: [],
            candidate_ref: store.put({ items: [], resolutions: [] }),
            validation_errors: [],
            source_start_sequence: 0,
            source_end_sequence: store.eventSequence,
          };
          store.commit([owner]);
          const cycle = freezeCycle(store, {
            owner,
            consciousness: cs,
            start: 0,
            end: store.eventSequence,
            refs,
            sources,
            extractionMessages: messages,
          });
          let job = enqueueExtractions({
            store,
            sessionID: cs.session_id,
            loopID: owner.id,
            source: raw,
            completeMessages: messages,
          })[0];
          const run = () =>
            runExtraction(
              {
                store: f.app.store,
                model: repairModel,
                stream: script.stream,
                consciousnessRevision: memory(f.app).revision,
                existing: [],
              },
              job,
            );
          job = await run();
          assert.equal(job.state, "FAILED");
          assert.match(job.error!, new RegExp(kind));
          assert.equal(job.next_attempt_at, null);
          assert.equal(
            script.counts.extraction,
            0,
            "packing rejects before any model request",
          );
          const oldGeneration = job.generation;
          retryExtractions(store, cs.session_id, id());
          job = store.get<MemoryExtractionJob>("MemoryExtractionJob", job.id);
          assert.equal(
            job.generation,
            oldGeneration,
            "unchanged deterministic plan is not blindly retried",
          );
          finalizeCycles(store, cs.session_id);
          const pending = store.get<MaintenanceCycle>(
            "MaintenanceCycle",
            cycle.id,
          );
          const originalSource = job.source_ref.sha256;
          maintenanceControl(
            store,
            repairModel,
            cs.session_id,
            {
              kind: "local-owner",
              owner_id: store.all<CoreIdentity>("CoreIdentity")[0].owner_id,
            },
            `replan-${kind}`,
            {
              cycle_id: pending.id,
              expected_cycle_revision: pending.revision,
              expected_memory_revision: memory(f.app).revision,
              action: "replan",
              extraction_job_id: job.id,
              expected_job_revision: job.revision,
              source_quote: "retained exact original",
              note: "explicit bounded packing repair",
            },
          );
          job = store.get<MemoryExtractionJob>("MemoryExtractionJob", job.id);
          assert.equal(job.source_ref.sha256, originalSource);
          const packing = store.read<ExtractionPacking>(job.packing_ref!);
          verifyPacking(store, job, packing);
          assert(packing.groups.length > 1);
          if (kind === "EXTRACTION_SEGMENT_LIMIT")
            assert.equal(packing.groups.length, 65);
          const total = packing.groups.length;
          job = await run();
          assert.notEqual(job.state, "FAILED", job.error ?? "");
          const completed = Math.min(16, total);
          assert.equal(
            script.counts.extraction,
            completed,
            "one pass dispatches at most sixteen groups",
          );
          await f.restart(script.stream);
          job = f.app.store.get<MemoryExtractionJob>(
            "MemoryExtractionJob",
            job.id,
          );
          assert.equal(
            f.app.store.read<{ completed: number }>(job.progress_ref!)
              .completed,
            completed,
          );
          for (
            let pass = 1;
            job.state !== "SUCCEEDED" && pass < Math.ceil(total / 16) + 1;
            pass++
          ) {
            const before = script.counts.extraction;
            job = await run();
            assert(script.counts.extraction - before <= 16);
          }
          assert.equal(job.state, "SUCCEEDED", job.error ?? "");
          assert.equal(
            script.counts.extraction,
            total,
            "restart never repeats successful groups",
          );
          assert.equal(job.source_ref.sha256, originalSource);
          mergeExtraction(f.app.store, job);
          const done = f.app.store.get<MaintenanceCycle>(
            "MaintenanceCycle",
            cycle.id,
          );
          assert.equal(done.state, "COMPLETE", done.reason ?? "");
          assert(done.proof_ref);
          assert.equal(done.finalize_attempts, 1);
        },
        { model: repairModel },
      );
    },
  );
}
