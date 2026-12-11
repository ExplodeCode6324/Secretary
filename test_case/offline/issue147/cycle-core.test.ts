import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import type {
  MaintenanceCycle,
  MemoryExtractionJob,
  CompactionJob,
  Consciousness,
  Context,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  finalizeCycles,
  proofSources,
} from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import { runExtraction } from "../../../src/pi_secretary/src/memory-extraction.ts";
import { emptySettings } from "../../../src/pi_secretary/src/settings-payload.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import { validate } from "../../../src/pi_secretary/src/api/protocol.ts";
async function fixture(
  run: (app: App, dir: string) => Promise<void>,
  stream: StreamFn = fixtureStream,
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue147-cycle-"));
  const app = await App.open(dir, { model: fixtureModel, stream });
  try {
    await run(app, dir);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
test("two actual ordinary source cycles publish complete proof with the last merge and replay without model work", () =>
  fixture(async (app, dir) => {
    for (const text of [
      "first source batch",
      "second different source batch",
    ]) {
      app.host.accept(text);
      await app.host.drain();
      await app.host.compact();
    }
    const cycles = app.store
      .all<MaintenanceCycle>("MaintenanceCycle")
      .filter((c) => c.owner_type === "CompactionJob");
    assert.equal(cycles.length, 2);
    assert.equal(new Set(cycles.map((c) => c.source_end_sequence)).size, 2);
    for (const c of cycles) {
      assert.equal(c.state, "COMPLETE", c.reason ?? "");
      assert(c.proof_ref);
      assert(
        proofSources(app.store, c.proof_ref, c.session_id, app.store.sequence)
          .length >= 2,
      );
      const frame = app.store.projectionFrames.find(
        (f) => f.sequence === c.completion_journal_sequence,
      )!;
      assert(
        frame.mutations.some(
          (m) =>
            m.object_type === "MemoryExtractionJob" &&
            app.store.read<MemoryExtractionJob>(m.snapshot).merged,
        ),
      );
    }
    const before = app.store.sequence;
    finalizeCycles(app.store, app.host.sessionID);
    assert.equal(app.store.sequence, before);
    await app.close();
    let calls = 0;
    const reopened = await App.open(dir, {
      model: fixtureModel,
      stream: (...args) => {
        calls++;
        return fixtureStream(...args);
      },
    });
    try {
      assert.deepEqual(
        reopened.store.all<MaintenanceCycle>("MaintenanceCycle"),
        cycles,
      );
      finalizeCycles(reopened.store, reopened.host.sessionID);
      assert.equal(calls, 0);
    } finally {
      await reopened.close();
    }
  }));
test("extraction retry preserves a committed summary and its saved final candidate", async () => {
  let failed = true,
    summaries = 0,
    extractions = 0;
  const stream: StreamFn = (m, c, o) => {
    const system = c.messages
      .filter((m) => m.role === "system")
      .map((m) => contentText(m.content))
      .join("\n");
    if (system.includes("CONSCIOUSNESS:")) summaries++;
    if (system.includes("COMMITMENT_EXTRACTION:")) {
      extractions++;
      return replyStream(
        [{ type: "text", text: failed ? "invalid" : '{"quotes":[]}' }],
        m,
      );
    }
    return fixtureStream(m, c, o);
  };
  await fixture(async (app) => {
    app.host.accept("keep this source while extraction needs retry");
    await app.host.drain();
    await app.host.compact();
    let cycle = app.store.all<MaintenanceCycle>("MaintenanceCycle")[0];
    assert.equal(cycle.state, "PENDING");
    assert.equal(cycle.summary_state, "COMMITTED");
    assert.equal(cycle.proof_ref, null);
    assert.equal(cycle.finalize_attempts, 0);
    const owner = app.store.get<CompactionJob>("CompactionJob", cycle.owner_id);
    assert(owner.final_candidate_ref);
    const count = summaries;
    failed = false;
    retryRuntime.set(app.store, { now: () => Date.now() + 6 * 60_000 });
    await app.host.extractPending();
    cycle = app.store.get<MaintenanceCycle>("MaintenanceCycle", cycle.id);
    assert.equal(cycle.state, "COMPLETE", cycle.reason ?? "");
    assert.equal(cycle.finalize_attempts, 1);
    assert.equal(summaries, count);
    assert.equal(extractions, 2);
  }, stream);
});
test("corrupt pending source remains recoverable and cannot publish a proof until verified restoration", async () => {
  const stream: StreamFn = (m, c, o) =>
    c.messages.some(
      (v) =>
        v.role === "system" &&
        contentText(v.content).includes("COMMITMENT_EXTRACTION:"),
    )
      ? replyStream([{ type: "text", text: "invalid" }], m)
      : fixtureStream(m, c, o);
  await fixture(async (app) => {
    app.host.accept("Retain the source across an integrity repair.");
    await app.host.drain();
    await app.host.compact();
    const before = app.store.all<MaintenanceCycle>("MaintenanceCycle")[0];
    const file = path.join(app.store.dir, before.source_manifest_ref.path);
    const bytes = fs.readFileSync(file);
    try {
      fs.writeFileSync(file, "corrupt fixture");
      finalizeCycles(app.store, app.host.sessionID);
      const blocked = app.store.get<MaintenanceCycle>(
        "MaintenanceCycle",
        before.id,
      );
      assert.equal(blocked.state, "PENDING");
      assert.throws(
        () => app.store.read(blocked.source_manifest_ref),
        /CORRUPT_OBJECT/,
      );
      assert.equal(
        blocked.revision,
        before.revision,
        "do not publish a record referencing corrupt CAS",
      );
      assert.equal(blocked.proof_ref, null);
      assert.equal(blocked.finalize_attempts, 0);
    } finally {
      fs.writeFileSync(file, bytes);
    }
    finalizeCycles(app.store, app.host.sessionID);
    const restored = app.store.get<MaintenanceCycle>(
      "MaintenanceCycle",
      before.id,
    );
    assert.equal(restored.state, "PENDING");
    assert.equal(restored.reason, "EXTRACTION_PENDING");
    assert.equal(
      restored.source_manifest_ref.sha256,
      before.source_manifest_ref.sha256,
    );
  }, stream);
});
test("extraction retry keeps saved progress bound to its original dependency snapshot", async () => {
  const failing: StreamFn = (m, c, o) =>
    c.messages.some(
      (v) =>
        v.role === "system" &&
        contentText(v.content).includes("COMMITMENT_EXTRACTION:"),
    )
      ? replyStream([{ type: "text", text: "invalid" }], m)
      : fixtureStream(m, c, o);
  await fixture(async (app) => {
    app.host.accept("Original extraction source with a frozen dependency.");
    await app.host.drain();
    await app.host.compact();
    const job = app.store.all<MemoryExtractionJob>("MemoryExtractionJob")[0];
    assert(job.progress_ref && job.existing_ref);
    const original = app.store.read(job.existing_ref);
    retryRuntime.set(app.store, { now: () => Date.now() + 6 * 60_000 });
    let calls = 0;
    const result = await runExtraction(
      {
        store: app.store,
        model: fixtureModel,
        consciousnessRevision:
          app.store.all<Consciousness>("Consciousness")[0].revision,
        existing: [
          {
            id: id(),
            text: "New unrelated current promise",
            state: "OPEN",
            source_refs: [],
            task_refs: [],
            resolution_event_ids: [],
          },
        ],
        stream: (model, context) => {
          calls++;
          const source = context.messages.findLast((m) => m.role === "user")!;
          assert.deepEqual(
            JSON.parse(contentText(source.content)).existing,
            original,
          );
          return replyStream([{ type: "text", text: '{"quotes":[]}' }], model);
        },
      },
      job,
    );
    assert.equal(result.state, "SUCCEEDED");
    assert.equal(result.existing_ref?.sha256, job.existing_ref.sha256);
    assert.equal(calls, 1);
  }, failing);
});
test("Settings applies restrictions and retains original ordered history while an older extraction is pending", async () => {
  const stream: StreamFn = (m, c, o) =>
    c.messages.some(
      (m) =>
        m.role === "system" &&
        contentText(m.content).includes("COMMITMENT_EXTRACTION:"),
    )
      ? replyStream([{ type: "text", text: "invalid" }], m)
      : fixtureStream(m, c, o);
  await fixture(async (app) => {
    const raw = "This original source must stay until extraction is finished.";
    app.host.accept(raw);
    await app.host.drain();
    await app.host.compact();
    const draft = app.settings.draft();
    app.settings.save(
      {
        ...emptySettings(),
        instructions: {
          content: "Do not transmit private originals.",
          expected_revision: 1,
        },
      },
      draft.revision,
    );
    const application = app.settings.request(
      app.settings.draft().revision,
      id(),
    );
    await app.settings.tick();
    assert.equal(
      app.store.get<
        import("../../../src/pi_secretary/src/contracts.ts").SettingsApplication
      >(
        "SettingsApplication",
        (
          application as import("../../../src/pi_secretary/src/contracts.ts").SettingsApplication
        ).id,
      ).state,
      "APPLIED",
    );
    const context = app.store.get<Context>(
      "Context",
      app.host.session.last_context_id!,
    );
    const messages = app.store.read<{ role: string; content: unknown }[]>(
      context.raw_context,
    );
    assert(messages.some((m) => m.role === "user" && m.content === raw));
    assert(
      app.store
        .all<MaintenanceCycle>("MaintenanceCycle")
        .some(
          (c) => c.owner_type === "CompactionJob" && c.state !== "COMPLETE",
        ),
    );
    const cs = app.store.get<Consciousness>(
      "Consciousness",
      app.host.session.consciousness_id,
    );
    assert.equal(cs.pending_raw_refs.length, 0);
  }, stream);
});

test("owner resolves an ambiguous sourced commitment while Main is blocked, with one atomic decision/authority/proof frame", async () => {
  const quote = "I will review the synthetic package.";
  const stream: StreamFn = (m, c, o) =>
    c.messages.some(
      (m) =>
        m.role === "system" &&
        contentText(m.content).includes("COMMITMENT_EXTRACTION:"),
    )
      ? replyStream(
          [{ type: "text", text: JSON.stringify({ quotes: [quote] }) }],
          m,
        )
      : fixtureStream(m, c, o);
  await fixture(async (app) => {
    const { ApplicationService } =
      await import("../../../src/pi_secretary/src/application-service.ts");
    const { queryMemoryState } =
      await import("../../../src/pi_secretary/src/memory-state.ts");
    const { revise } = await import("../../../src/pi_secretary/src/store.ts");
    const service = new ApplicationService(app);
    try {
      app.host.accept(quote);
      await app.host.drain();
      const cs = app.store.get<Consciousness>(
        "Consciousness",
        app.host.session.consciousness_id,
      );
      // A newer authoritative terminal event makes the older extraction ambiguous.
      app.store.commit([
        revise(cs, {
          commitments: [
            {
              id: id(),
              text: "unrelated completed promise",
              state: "COMPLETED",
              source_refs: [app.store.put("original")],
              task_refs: [],
              resolution_event_ids: [],
              last_source_sequence: app.store.eventSequence + 1,
            },
          ],
        }),
      ]);
      await app.host.compact();
      let cycle = app.store.all<MaintenanceCycle>("MaintenanceCycle")[0];
      assert.equal(cycle.state, "PENDING");
      const proposals = queryMemoryState(app.store, app.host.sessionID, {
        view: "proposals",
      }) as { results: { proposal_id: string; kind: string }[] };
      const candidate = proposals.results.find((p) => p.kind === "commitment");
      assert(candidate);
      app.store.commit([
        revise(app.host.session, {
          state: "CAPACITY_BLOCKED",
          recovery_error: "synthetic request-capacity fault",
        }),
      ]);
      const body = {
        request_id: id(),
        cycle_id: cycle.id,
        expected_cycle_revision: cycle.revision,
        expected_memory_revision: app.store.get<Consciousness>(
          "Consciousness",
          cs.id,
        ).revision,
        proposal_id: candidate.proposal_id,
        action: "adopt_into_authority",
        authority_action: "create_commitment",
        source_quote: quote,
        note: "Master explicitly adopts this new source obligation",
        target_revision: 0,
      };
      const response = service.command(
        service.principal,
        "memory/maintenance/control",
        body,
      );
      const after = app.store.sequence;
      assert.deepEqual(
        service.command(service.principal, "memory/maintenance/control", body),
        response,
      );
      assert.equal(app.store.sequence, after);
      const authority = app.store.get<Consciousness>(
        "Consciousness",
        cs.id,
      ).commitments!;
      assert.equal(authority.filter((c) => c.text === quote).length, 1);
      assert.equal(authority[0].state, "COMPLETED");
      const frame = app.store.projectionFrames.at(-1)!;
      assert(
        frame.log_records.some(
          (e) => e.event_type === "memory.maintenance.decided",
        ),
      );
      assert(frame.mutations.some((m) => m.object_type === "Operation"));
      assert(frame.mutations.some((m) => m.object_type === "Consciousness"));
      cycle = app.store.get<MaintenanceCycle>("MaintenanceCycle", cycle.id);
      // The separate ambiguous summary item must not be silently dismissed.
      assert.equal(cycle.state, "PENDING");
      assert.equal(cycle.proof_ref, null);
      const { serveCore } = await import("../../../src/pi_secretary/src/api-v1.ts");
      const server = await serveCore(app, 0, undefined, { pump: false });
      try {
        const url = server.endpoint.url + "/api/v1/memory/maintenance/control";
        assert.equal((await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).status, 401);
        const revision = app.store.get<Consciousness>("Consciousness", cs.id).revision;
        const posted = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + server.endpoint.token }, body: JSON.stringify(body) });
        assert.equal(posted.status, 202);
        validate("Receipt", (await posted.json()).data);
        assert.equal(app.store.get<Consciousness>("Consciousness", cs.id).revision, revision, "owner HTTP replay does not repeat authority effect while Main is blocked");
      } finally { await server.close(); }
    } finally {
      await service.close();
    }
  }, stream);
});
