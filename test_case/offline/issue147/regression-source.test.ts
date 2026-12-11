import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import sharp from "sharp";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import {
  assertActiveSourceEvents,
  typedMessageText,
} from "../../../src/pi_secretary/src/attachment-form.ts";
import type {
  AttachmentImport,
  CompactionJob,
  Input,
  MaintenanceCycle,
  MemoryExtractionJob,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  completedProofs,
  cycleManifest,
  finalizeCycles,
  freezeCycle,
  proofSources,
  type CycleProof,
} from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { enqueueExtractions } from "../../../src/pi_secretary/src/memory-extraction.ts";
import { base, hash, id } from "../../../src/pi_secretary/src/store.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import { apply } from "../issue28/helpers.ts";
import {
  countStream,
  cycles,
  memory,
  textReply,
  withApp,
} from "./helpers/regression-harness.ts";

test("Settings replacement explicitly supersedes a failed summary and processes its original sources", async () => {
  const stream = countStream({
    main: () => textReply("Original reply retained in the source journal."),
    summary: () => textReply("invalid summary"),
  });
  await withApp("issue147-source-replacement-", stream.stream, async (f) => {
    const { host, store } = f.app;
    const originalText = "Original request with a failed summary.";
    host.accept(originalText);
    await host.drain();
    await host.compact();
    const [failed] = cycles(f.app);
    const owner = store.get<CompactionJob>("CompactionJob", failed.owner_id);
    assert.equal(owner.state, "FAILED");
    assert.equal(failed.proof_ref, null);
    assert.match(failed.reason ?? "", /SUMMARY_REPAIR_REQUIRED/);
    const original = cycleManifest(store, failed).sources;
    assert(
      original.some(
        (s) =>
          typedMessageText(store, store.read<AgentMessage>(s.message_ref)) ===
          originalText,
      ),
    );
    assert(
      original.every(
        (s) => store.eventById(s.id)?.payload.sha256 === s.message_ref.sha256,
      ),
    );
    assert.deepEqual(completedProofs(store, host.sessionID), []);
    assert.equal(
      stream.counts.extraction,
      0,
      "readable source CAS did not trigger processing after summary failure",
    );

    stream.script.summary = undefined;
    const application = await apply(f.app);
    const old = store.get<MaintenanceCycle>("MaintenanceCycle", failed.id);
    const replacement = cycles(f.app).find(
      (c) => c.owner_id === application.id,
    );
    assert(replacement);
    assert.equal(replacement.state, "COMPLETE", replacement.reason ?? "");
    assert.equal(old.state, "SUPERSEDED", old.reason ?? "");
    assert.equal(old.superseded_by, replacement.id);
    assert.equal(old.proof_ref, null);
    assert.equal(old.first_error, failed.first_error);
    assert.equal(
      old.source_manifest_ref.sha256,
      failed.source_manifest_ref.sha256,
    );
    assert.equal(
      store.get<CompactionJob>("CompactionJob", owner.id).state,
      "FAILED",
    );
    assert(replacement.proof_ref);
    const processed = proofSources(
      store,
      replacement.proof_ref,
      host.sessionID,
      store.sequence,
    );
    for (const source of original) {
      assert(
        processed.some(
          (s) => s.id === source.id && s.identity_hash === source.identity_hash,
        ),
      );
    }
    assert(stream.counts.extraction > 0);
    assert(replacement.extraction_job_ids.length > 0);
    for (const key of replacement.extraction_job_ids) {
      const job = store.get<MemoryExtractionJob>("MemoryExtractionJob", key);
      assert.equal(job.state, "SUCCEEDED");
      assert.equal(job.merged, true);
    }
    const count = { ...stream.counts };
    await f.restart();
    assert.equal(
      f.app.store.get<MaintenanceCycle>("MaintenanceCycle", old.id)
        .superseded_by,
      replacement.id,
    );
    assert.deepEqual(
      stream.counts,
      count,
      "restart uses the replacement proof without repeating model work",
    );
  });
});

for (const partial of [false, true]) {
  test(`authenticated attachment withdrawal ${partial ? "requires repair of the remaining source" : "waives every required stage"}`, async (t) => {
    const stream = countStream({ main: () => textReply("Noted.") });
    const model = {
      ...fixtureModel,
      input: ["text", "image"] as ("text" | "image")[],
    };
    const key = "SECRETARY_VISION_BUDGET_PROFILES";
    const prior = process.env[key];
    process.env[key] = JSON.stringify([
      {
        version: 1,
        provider: model.provider,
        api: model.api,
        model: model.id,
        baseUrl: model.baseUrl,
        tokens_per_image: 1024,
        max_side: 4096,
        max_pixels: 4194304,
        source: "Offline fixture budget",
      },
    ]);
    t.after(() => {
      if (prior === undefined) delete process.env[key];
      else process.env[key] = prior;
    });
    await withApp(
      "issue147-source-withdrawal-",
      stream.stream,
      async (f) => {
        const { host, store } = f.app;
        const service = new ApplicationService(f.app);
        try {
          const image = await sharp({
            create: { width: 16, height: 16, channels: 3, background: "blue" },
          })
            .png()
            .toBuffer();
          const file = path.join(f.dir, "withdrawal.png");
          fs.writeFileSync(file, image);
          const request = id();
          service.command(service.principal, "attachments/import", {
            request_id: request,
            source_path: file,
            expected_sha256: hash(image),
            expected_bytes: String(image.length),
            name: "withdrawal.png",
          });
          await service.attachmentImports.settle();
          const attachment = store.get<AttachmentImport>(
            "AttachmentImport",
            request,
          );
          assert.equal(attachment.state, "READY");

          const stayText =
            "An independent source remains subject to extraction.";
          if (partial) {
            host.accept(stayText);
            await host.drain();
          }
          const withdrawnText =
            "Withdraw this private attachment and its caption.";
          const input = host.accept(withdrawnText, id(), "MASTER", [
            attachment.attachment_id!,
          ]);
          host.model.input = ["text"];
          await host.drain();
          assert.equal(host.session.state, "RECOVERY_BLOCKED");
          const claimed = store.get<Input>("Input", input.id);
          assert.equal(claimed.state, "CLAIMED");
          const sources = store.events("main.message").flatMap((event) => {
            const message = store.read<AgentMessage>(event.payload);
            const text = typedMessageText(store, message);
            return message.role === "user" &&
              (text === stayText || text === withdrawnText)
              ? [{ id: event.event_id, message, text }]
              : [];
          });
          assert.equal(sources.length, partial ? 2 : 1);
          const withdrawnSource = sources.find(
            (s) => s.text === withdrawnText,
          )!;
          const retainedSource = sources.find((s) => s.text === stayText);
          // Seed the interrupted summary boundary from real claimed/handled journal
          // sources. Withdrawal, job verification, repair and merge run normally.
          const raw = sources.map((s) => s.message);
          const refs = [store.put(raw)];
          const cs = memory(f.app);
          const owner: CompactionJob = {
            schema_version: 1,
            record_type: "CompactionJob",
            ...base(),
            session_id: host.sessionID,
            state: partial ? "COMMITTED" : "FAILED",
            mode: "WORKING_MEMORY",
            base_revision: cs.revision,
            source_refs: refs,
            source_event_ids: sources.map((s) => s.id),
            covered_event_ids: partial ? sources.map((s) => s.id) : [],
            candidate_ref: partial
              ? store.put({ items: [], resolutions: [] })
              : null,
            validation_errors: partial ? [] : ["fixture summary interrupted"],
            source_start_sequence: 0,
            source_end_sequence: store.eventSequence,
          };
          store.commit([owner]);
          const extractionMessages = sources.map(({ id, text }) => ({
            id,
            role: "user" as const,
            text,
          }));
          const cycle = freezeCycle(store, {
            owner,
            consciousness: cs,
            start: 0,
            end: owner.source_end_sequence!,
            refs,
            sources,
            extractionMessages,
          });
          const [job] = enqueueExtractions({
            store,
            sessionID: host.sessionID,
            loopID: owner.id,
            source: raw,
            completeMessages: extractionMessages,
          });
          finalizeCycles(store, host.sessionID);
          const current = () =>
            store.get<MaintenanceCycle>("MaintenanceCycle", cycle.id);
          assert.equal(current().proof_ref, null);
          assert.equal(current().withdrawn_source_ids?.length ?? 0, 0);
          assert.throws(
            () =>
              service.command(
                service.principal,
                `inputs/${input.id}/withdraw`,
                {
                  request_id: id(),
                  expected_revision: String(claimed.revision + 1),
                },
              ),
            /REVISION_CONFLICT/,
          );
          assert.equal(store.get<Input>("Input", input.id).state, "CLAIMED");
          service.command(service.principal, `inputs/${input.id}/withdraw`, {
            request_id: id(),
            expected_revision: String(claimed.revision),
          });
          const [withdrawal] = store.events("input.withdrawn");
          assert.equal(withdrawal.actor, "MASTER_UI");
          assert.equal(store.read<Input>(withdrawal.payload).id, input.id);
          assert.equal(store.get<Input>("Input", input.id).state, "WITHDRAWN");
          assert.throws(
            () => assertActiveSourceEvents(store, [withdrawnSource.id]),
            /ATTACHMENT_SOURCE_WITHDRAWN/,
          );
          const originalMessage = store.read<AgentMessage>(
            store.eventById(withdrawnSource.id)!.payload,
          );
          assert.equal(originalMessage.role, "user");
          assert.equal(contentText(originalMessage.content), withdrawnText);
          assert(
            !JSON.stringify(host.previewContext()).includes(withdrawnText),
          );
          const count = stream.counts.extraction;
          await host.extractPending();
          finalizeCycles(store, host.sessionID);
          assert.equal(
            stream.counts.extraction,
            count,
            "withdrawn source never reaches an extraction request",
          );
          assert.deepEqual(current().withdrawn_source_ids, [
            withdrawnSource.id,
          ]);

          if (partial) {
            const failed = store.get<MemoryExtractionJob>(
              "MemoryExtractionJob",
              job.id,
            );
            assert.equal(failed.state, "FAILED");
            assert.match(
              failed.error ?? "",
              /^(?:Error: )?ATTACHMENT_SOURCE_WITHDRAWN$/,
            );
            assert.equal(current().reason, "SOURCE_WITHDRAWN_REPAIR_REQUIRED");
            assert.equal(current().proof_ref, null);
            service.command(service.principal, "memory/maintenance/control", {
              request_id: id(),
              cycle_id: cycle.id,
              expected_cycle_revision: current().revision,
              expected_memory_revision: memory(f.app).revision,
              action: "repair_source",
              extraction_job_id: job.id,
              expected_job_revision: failed.revision,
              source_quote: stayText,
              note: "Process the remaining source after the authenticated withdrawal.",
            });
            const replaced = store.get<MemoryExtractionJob>(
              "MemoryExtractionJob",
              job.id,
            );
            assert(replaced.repaired_by);
            const replacement = () =>
              store.get<MemoryExtractionJob>(
                "MemoryExtractionJob",
                replaced.repaired_by!,
              );
            assert.equal(replacement().repaired_from, job.id);
            assert.deepEqual(replacement().source_event_ids, [
              retainedSource!.id,
            ]);
            assert.equal(
              current().proof_ref,
              null,
              "repair alone does not grant processing credit",
            );
            await host.extractPending();
            assert.equal(stream.counts.extraction, count + 1);
            const payload = JSON.stringify(
              stream.calls.filter((c) => c.role === "extraction").at(-1)!
                .messages,
            );
            assert(payload.includes(stayText));
            assert(!payload.includes(withdrawnText));
            assert.equal(replacement().state, "SUCCEEDED");
            assert.equal(replacement().merged, true);
            assert.equal(current().summary_state, "COMMITTED");
          } else {
            assert.equal(current().summary_state, "NOT_REQUIRED");
            assert.deepEqual(current().extraction_job_ids, []);
            assert.equal(
              store.get<MemoryExtractionJob>("MemoryExtractionJob", job.id)
                .merged,
              false,
            );
          }

          const settled = current();
          assert.equal(settled.state, "COMPLETE", settled.reason ?? "");
          assert(settled.proof_ref);
          const proof = store.read<CycleProof>(settled.proof_ref);
          assert.deepEqual(proof.withdrawn_source_ids, [withdrawnSource.id]);
          assert.equal(proof.extraction_refs.length, partial ? 1 : 0);
          assert.deepEqual(
            proofSources(
              store,
              settled.proof_ref,
              host.sessionID,
              store.sequence,
            ).map((s) => s.id),
            partial ? [retainedSource!.id] : [],
          );
          const sends = stream.counts.main;
          const next = host.accept(
            "Continue with the remaining authorized history.",
          );
          await host.drain();
          assert.equal(store.get<Input>("Input", next.id).state, "HANDLED");
          assert.equal(stream.counts.main, sends + 1);
          const nextPayload = stream.calls
            .filter((call) => call.role === "main")
            .at(-1)!;
          assert(!JSON.stringify(nextPayload.messages).includes(withdrawnText));
        } finally {
          await service.close();
        }
      },
      { model },
    );
  });
}
