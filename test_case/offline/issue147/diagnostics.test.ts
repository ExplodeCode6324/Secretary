/** Issue #147 work package C — owner-only maintenance diagnostics.
 *
 * Independent offline tests: fixture model/stream only, no provider calls, no
 * deployment, no benchmark. Every assertion below is about read-only
 * observation: versioned contract, watermark-consistent joins, bounded
 * pagination, pending/success/terminal/unknown separation and the absence of
 * writes, model calls or source text.
 */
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
import { diagnosticsQuery } from "../../../src/pi_secretary/src/diagnostics.ts";
import { validate } from "../../../src/pi_secretary/src/api/protocol.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  maintenanceCauseCode,
  maintenanceErrorCode,
  maintenanceNextStep,
} from "../../../src/pi_secretary/src/maintenance-diagnostics.ts";
import type {
  MaintenanceCycle,
  ModelCall,
  Context,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { DiagnosticsMaintenance } from "../../../src/pi_secretary/src/api/contracts.ts";

const SENTINEL = "PRIVATE SENTINEL maintenance source";

function countingStream(failExtraction: () => boolean) {
  const counts = { summary: 0, extraction: 0, main: 0 };
  const stream: StreamFn = (model, context, options) => {
    const system = context.messages
      .filter((m) => m.role === "system")
      .map((m) => contentText(m.content))
      .join("\n");
    if (system.includes("COMMITMENT_EXTRACTION:")) {
      counts.extraction++;
      return replyStream(
        [
          {
            type: "text",
            text: failExtraction() ? "invalid" : '{"quotes":[]}',
          },
        ],
        model,
      );
    }
    if (system.includes("CONSCIOUSNESS")) counts.summary++;
    else counts.main++;
    return fixtureStream(model, context, options);
  };
  return { stream, counts };
}

async function open(dir: string, stream: StreamFn) {
  return App.open(dir, { model: fixtureModel, stream });
}

async function build(prefix: string, fail: () => boolean) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const { stream, counts } = countingStream(fail);
  const app = await open(dir, stream);
  return { dir, app, counts };
}

const query = (app: App, search = "") =>
  diagnosticsQuery(
    app,
    "diagnostics/maintenance",
    new URLSearchParams(search),
  ) as DiagnosticsMaintenance;

const state = (app: App) => [
  app.store.sequence,
  app.store.eventSequence,
  app.store.digest,
];

test("maintenance diagnostics are versioned, watermark-consistent, read-only and expose no source text", async () => {
  let failing = false;
  const { dir, app, counts } = await build(
    "issue147-diagnostics-",
    () => failing,
  );
  try {
    app.host.accept(SENTINEL);
    await app.host.drain();
    await app.host.compact();
    failing = true;
    app.host.accept("second distinct maintenance source");
    await app.host.drain();
    await app.host.compact();

    const before = state(app);
    const callsBefore = { ...counts };
    const body = query(app);
    validate("DiagnosticsMaintenance", body);

    assert.equal(body.diagnostics_schema_version, "2");
    assert.equal(body.capability_version, 2);
    assert.equal(body.maintenance_capability_version, 1);
    assert.equal(body.session_id, app.host.sessionID);
    assert.equal(body.total, 2);
    assert.equal(body.cycles.length, 2);
    assert.equal(body.authority.status, "available");
    assert.equal(body.authority.targets.limit, 4096);
    assert.equal(body.boundaries.processed.basis, "cycle_records");
    assert.equal(body.integrity_notices.total, 0);

    const completed = body.cycles.find((c) => c.state === "COMPLETE")!;
    const pending = body.cycles.find((c) => c.state === "PENDING")!;
    assert(completed, "one cycle completed");
    assert(pending, "one cycle is still pending");

    // Processing completion versus pending separation.
    assert.equal(completed.proof.status, "available");
    assert.equal(completed.processing_completion.verified, true);
    assert.equal(completed.stages.extraction.state, "SUCCEEDED");
    assert.equal(completed.stages.merge.state, "MERGED");
    assert.equal(completed.keys.pending_total, 0);
    assert.equal(completed.next_step.action, "NONE");
    assert.equal(completed.retry.finalize_attempts >= 1, true);

    assert.equal(pending.proof.status, "unavailable");
    assert.equal(pending.proof.reference, null);
    assert.equal(pending.processing_completion.verified, false);
    assert.equal(pending.reason.status, "available");
    assert.equal(pending.next_step.status, "available");
    assert.notEqual(pending.next_step.action, "NONE");
    assert(
      pending.keys.pending_total !== null && pending.keys.pending_total > 0,
      "unprocessed keys stay pending",
    );
    assert.equal(pending.association.status, "available");

    // Unknown stays unknown; never a fabricated zero or completion.
    for (const cycle of body.cycles) {
      assert.equal(typeof cycle.sources.status, "string");
      assert(
        ["available", "unavailable"].includes(cycle.actual_exit.status),
        "actual exit is an availability state",
      );
      if (cycle.actual_exit.status === "available")
        assert.equal(cycle.actual_exit.observation, "request_difference_only");
      for (const key of cycle.keys.required)
        assert.match(key, /^[a-f0-9]{64}$/, "source keys are digests");
    }

    // Repeated reads change nothing and call no model.
    for (let i = 0; i < 3; i++) query(app);
    query(app, "state=COMPLETE");
    query(app, "id=" + completed.id);
    assert.deepEqual(state(app), before);
    assert.deepEqual(counts, callsBefore);

    // No full-store scan: the #123 contract forbids store.all in diagnostics.
    const original = app.store.all;
    app.store.all = (() => {
      throw Error("FULL_SCAN");
    }) as typeof app.store.all;
    try {
      assert.deepEqual(query(app), body);
      assert.deepEqual(state(app), before);
    } finally {
      app.store.all = original;
    }

    assert(!JSON.stringify(body).includes(SENTINEL));
    assert(
      !JSON.stringify(body).includes("second distinct maintenance source"),
    );
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("maintenance pagination is bounded, cursor-bound and rejects watermark or filter mismatch", async () => {
  const { dir, app } = await build("issue147-diagnostics-page-", () => false);
  try {
    for (const text of ["alpha source", "beta source", "gamma source"]) {
      app.host.accept(text);
      await app.host.drain();
      await app.host.compact();
    }
    const first = query(app, "limit=1");
    validate("DiagnosticsMaintenance", first);
    assert.equal(first.cycles.length, 1);
    assert.equal(first.total, 3);
    assert(first.next_cursor, "bounded page exposes a cursor");

    const second = query(
      app,
      new URLSearchParams({
        limit: "1",
        cursor: first.next_cursor!,
      }).toString(),
    );
    validate("DiagnosticsMaintenance", second);
    assert.equal(second.cycles.length, 1);
    assert.notEqual(second.cycles[0].id, first.cycles[0].id);

    const decoded = JSON.parse(
      Buffer.from(first.next_cursor!, "base64url").toString(),
    );
    const tampered = { ...decoded, boundary: "missing" };
    assert.throws(
      () =>
        query(
          app,
          new URLSearchParams({
            limit: "1",
            cursor: Buffer.from(JSON.stringify(tampered)).toString("base64url"),
          }).toString(),
        ),
      /STALE_OR_INVALID_CURSOR/,
    );
    const otherFilter = { ...decoded, filter: ["COMPLETE", null] };
    assert.throws(
      () =>
        query(
          app,
          new URLSearchParams({
            limit: "1",
            cursor: Buffer.from(JSON.stringify(otherFilter)).toString(
              "base64url",
            ),
          }).toString(),
        ),
      /STALE_OR_INVALID_CURSOR/,
    );
    const otherEpoch = { ...decoded, epoch: "999" };
    assert.throws(
      () =>
        query(
          app,
          new URLSearchParams({
            limit: "1",
            cursor: Buffer.from(JSON.stringify(otherEpoch)).toString(
              "base64url",
            ),
          }).toString(),
        ),
      /STALE_OR_INVALID_CURSOR/,
    );
    assert.throws(() => query(app, "state=NOT_A_STATE"), /INVALID_QUERY/);
    assert.throws(() => query(app, "limit=21"), /INVALID_LIMIT/);
    assert.throws(() => query(app, "cursor=bad"), /STALE_OR_INVALID_CURSOR/);
    assert.throws(
      () =>
        diagnosticsQuery(
          app,
          "diagnostics/maintenance",
          new URLSearchParams("role=main"),
        ),
      /INVALID_QUERY/,
    );
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("maintenance diagnostics survive restart without writes, model calls or cycle drift", async () => {
  const { dir, app, counts } = await build(
    "issue147-diagnostics-restart-",
    () => false,
  );
  let reopened: App | undefined;
  try {
    app.host.accept("restart source one");
    await app.host.drain();
    await app.host.compact();
    const before = query(app);
    const ids = before.cycles.map((c) => c.id).sort();
    await app.close();

    const restart = countingStream(() => false);
    reopened = await open(dir, restart.stream);
    const settled = state(reopened);
    const settledCalls = { ...restart.counts };
    const after = query(reopened);
    validate("DiagnosticsMaintenance", after);
    assert.deepEqual(
      after.cycles.map((c) => c.id).sort(),
      ids,
      "restart does not mint or drop cycles",
    );
    assert.deepEqual(state(reopened), settled);
    assert.deepEqual(restart.counts, settledCalls);
    assert.equal(after.cycles[0].proof.status, before.cycles[0].proof.status);
    assert.equal(counts.extraction > 0, true);
  } finally {
    if (reopened) await reopened.close();
    else await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("maintenance diagnostics are owner-authenticated over HTTP and decode against the generated DTO", async () => {
  const { dir, app } = await build("issue147-diagnostics-http-", () => false);
  const { serveCore } = await import("../../../src/pi_secretary/src/api-v1.ts");
  const server = await serveCore(app, 0, undefined, { pump: false });
  try {
    app.host.accept("http route source");
    await app.host.drain();
    await app.host.compact();
    const url = server.endpoint.url + "/api/v1/diagnostics/maintenance";
    assert.equal((await fetch(url)).status, 401);
    const response = await fetch(url, {
      headers: { Authorization: "Bearer " + server.endpoint.token },
    });
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      api_version: string;
      data: DiagnosticsMaintenance;
    };
    assert.equal(body.api_version, "1");
    validate("DiagnosticsMaintenance", body.data);
    assert.equal(body.data.cycles.length, 1);
    const decoded: DiagnosticsMaintenance = body.data;
    assert.equal(decoded.maintenance_capability_version, 1);
    const evidence = await fetch(url + "?limit=1", {
      headers: { Authorization: "Bearer " + server.endpoint.token },
    });
    assert.equal(evidence.status, 200);
    assert.equal(
      (
        await fetch(
          server.endpoint.url + "/api/v1/diagnostics/maintenance/raw",
          {
            headers: { Authorization: "Bearer " + server.endpoint.token },
          },
        )
      ).status,
      404,
    );
  } finally {
    await server.close();
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("public command schema accepts the owner-only repair_source action", () => {
  validate("MaintenanceControlCommand", {
    request_id: id(),
    cycle_id: id(),
    expected_cycle_revision: 1,
    expected_memory_revision: 1,
    action: "repair_source",
    extraction_job_id: id(),
    expected_job_revision: 1,
    source_quote: "synthetic",
    note: "synthetic",
  });
});

test("source integrity blockers keep a specific reason and next action without false completion", () => {
  assert.equal(
    maintenanceErrorCode("Error: MAINTENANCE_SOURCE_INTEGRITY"),
    "MAINTENANCE_SOURCE_INTEGRITY",
  );
  assert.equal(
    maintenanceErrorCode(
      "SOURCE_INTEGRITY_BLOCKED: Error: MAINTENANCE_EXTRACTION_SOURCE_MISMATCH",
    ),
    "SOURCE_INTEGRITY_BLOCKED",
  );
  assert.equal(
    maintenanceCauseCode(
      "SOURCE_INTEGRITY_BLOCKED: Error: MAINTENANCE_EXTRACTION_SOURCE_MISMATCH",
    ),
    "MAINTENANCE_EXTRACTION_SOURCE_MISMATCH",
  );
  assert.equal(maintenanceErrorCode("free text without a code"), null);
  assert.deepEqual(maintenanceNextStep("PENDING", "SOURCE_INTEGRITY_BLOCKED"), {
    status: "available",
    action: "OWNER_SOURCE_REPAIR",
  });
  assert.deepEqual(
    maintenanceNextStep("PENDING", "EXTRACTION_SOURCE_INTEGRITY_BLOCKED"),
    { status: "available", action: "OWNER_SOURCE_REPAIR" },
  );
  assert.deepEqual(
    maintenanceNextStep(
      "PENDING",
      "COMMITMENT_COMPLETE_SOURCE_CAPACITY_BLOCKED",
    ),
    { status: "available", action: "OWNER_REPLAN" },
  );
  assert.deepEqual(maintenanceNextStep("TERMINAL_FAILED", null), {
    status: "available",
    action: "OWNER_TERMINAL_REVIEW",
  });
  assert.deepEqual(maintenanceNextStep("COMPLETE", null), {
    status: "available",
    action: "NONE",
  });
  assert.deepEqual(maintenanceNextStep("PENDING", null), {
    status: "unknown",
    action: null,
  });
  assert.deepEqual(maintenanceNextStep("PENDING", "SOMETHING_UNRECOGNISED"), {
    status: "unknown",
    action: null,
  });
});

test("missing associations and corrupt CAS are unknown observations, never empty successes", async () => {
  const { dir, app } = await build("issue147-diag-unknown-", () => true);
  try {
    app.host.accept("Missing-association observation source");
    await app.host.drain();
    await app.host.compact();
    let cycle = app.store.all<MaintenanceCycle>("MaintenanceCycle")[0];
    app.store.commit([revise(cycle, { extraction_job_ids: [] })]);
    const missing = query(app).cycles[0];
    validate("DiagnosticsMaintenance", query(app));
    assert.equal(missing.stages.extraction.state, "UNKNOWN");
    assert.equal(missing.stages.merge.state, "UNKNOWN");
    assert.equal(missing.association.complete, false);
    assert.equal(missing.processing_completion.verified, false);
    cycle = app.store.get<MaintenanceCycle>("MaintenanceCycle", cycle.id);
    const refs = [cycle.source_manifest_ref, cycle.dispositions_ref];
    const bytes = refs.map((ref) => app.store.bytes(ref));
    const before = state(app);
    try {
      refs.forEach((ref) =>
        fs.writeFileSync(path.join(app.store.dir, ref.path), "corrupt fixture"),
      );
      const body = query(app),
        unknown = body.cycles[0];
      validate("DiagnosticsMaintenance", body);
      assert.equal(unknown.sources.total, null);
      assert.equal(unknown.proposals.pending, null);
      assert.equal(unknown.dispositions.total, null);
      assert.equal(unknown.keys.completed_total, null);
      assert.equal(unknown.next_step.action, "OWNER_SOURCE_REPAIR");
      assert.equal(unknown.processing_completion.verified, false);
      assert.deepEqual(state(app), before);
    } finally {
      refs.forEach((ref, i) =>
        fs.writeFileSync(path.join(app.store.dir, ref.path), bytes[i]),
      );
    }
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("earlier hole stays explicit; extraction payload is not evidence of a Main exit; changed watermark invalidates cursor", async () => {
  let failing = true;
  const { dir, app } = await build("issue147-diag-hole-", () => failing);
  try {
    app.host.accept("earlier retained hole");
    await app.host.drain();
    await app.host.compact();
    failing = false;
    app.host.accept("later completed source");
    await app.host.drain();
    await app.host.compact();
    const body = query(app, "limit=1");
    validate("DiagnosticsMaintenance", body);
    assert.equal(body.boundaries.processed.contiguous, false);
    assert.equal(body.boundaries.processed.sequence, null);
    assert(body.boundaries.processed.total > 0);
    assert(body.next_cursor);
    const latestMain = app.store
      .all<ModelCall>("ModelCall")
      .filter((call) => {
        const context = app.store.get<Context>("Context", call.context_id);
        return (
          context.purpose === "MAIN" && context.request_budget?.role === "main"
        );
      })
      .at(-1)!;
    assert(latestMain);
    assert.equal(
      body.cycles[0].actual_exit.latest_call_id,
      null,
      "fixture stream has no serialized provider payload observation",
    );
    const extraction = app.store
      .all<ModelCall>("ModelCall")
      .findLast(
        (call) =>
          app.store.get<Context>("Context", call.context_id).request_budget
            ?.role === "extraction",
      )!;
    assert(extraction);
    const scope = {
      session_id: app.host.sessionID,
      task_id: null,
      execution_id: null,
    };
    // Synthetic recorded payload evidence binds real call/context identities;
    // this checks diagnostic selection, not provider transport or real exit.
    app.store.commit(
      [],
      [
        app.store.event(
          "model.payload",
          {
            call_id: latestMain.id,
            resident_input_ids: [],
            evidence: { previous_call_id: null },
          },
          scope,
          "HOST",
        ),
        app.store.event(
          "model.payload",
          {
            call_id: extraction.id,
            resident_input_ids: [],
            evidence: { previous_call_id: null },
          },
          scope,
          "HOST",
        ),
      ],
    );
    assert.equal(
      query(app).cycles[0].actual_exit.latest_call_id,
      latestMain.id,
    );
    app.store.commit([], [app.store.event("synthetic.watermark_change", {})]);
    assert.throws(
      () =>
        query(
          app,
          new URLSearchParams({
            cursor: body.next_cursor!,
            limit: "1",
          }).toString(),
        ),
      /STALE_OR_INVALID_CURSOR/,
    );
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
