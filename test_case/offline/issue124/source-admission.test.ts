import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import {
  applyMemoryDelta,
  queryMemoryState,
  type Delta,
} from "../../../src/pi_secretary/src/memory-state.ts";
import {
  enqueueExtractions,
  mergeExtraction,
} from "../../../src/pi_secretary/src/memory-extraction.ts";
import { canonicalHeader } from "../../../src/pi_secretary/src/context-projection.ts";
import { attachmentDigest } from "../../../src/pi_secretary/src/attachment-form.ts";
import { withdrawAttachmentInput } from "../../../src/pi_secretary/src/attachment-withdrawal.ts";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import sharp from "sharp";
import type {
  AttachmentImport,
  Consciousness,
  Input,
  MemoryCommitment,
  MemoryExtractionJob,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  base,
  hash,
  id,
  now,
  revise,
} from "../../../src/pi_secretary/src/store.ts";

const model = {
  ...fixtureModel,
  contextWindow: 120_000,
  maxTokens: 8192,
  input: ["text", "image"] as ("text" | "image")[],
};
const VISION = JSON.stringify([
  {
    version: 1,
    provider: model.provider,
    api: model.api,
    model: model.id,
    baseUrl: model.baseUrl,
    tokens_per_image: 2048,
    max_side: 4096,
    max_pixels: 4194304,
    source: "Synthetic fixture, not a production bound",
  },
]);
async function fixture(run: (app: App, dir: string) => Promise<void>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue124-source-"));
  const prior = process.env.SECRETARY_VISION_BUDGET_PROFILES;
  process.env.SECRETARY_VISION_BUDGET_PROFILES = VISION;
  const app = await App.open(dir, { model, stream: fixtureStream });
  try {
    await run(app, dir);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
    if (prior === undefined)
      delete process.env.SECRETARY_VISION_BUDGET_PROFILES;
    else process.env.SECRETARY_VISION_BUDGET_PROFILES = prior;
  }
}
const memory = (app: App) =>
  app.store.get<Consciousness>(
    "Consciousness",
    app.host.session.consciousness_id,
  );
function accept(app: App, text: string) {
  app.host.accept(text);
  const input = app.store
    .indexed<Input>("Input", "session_id", [app.host.sessionID])
    .at(-1)!;
  const loopID = id();
  app.store.commit([revise(input, { state: "CLAIMED", loop_id: loopID })]);
  return {
    input,
    loopID,
    eventID: app.store.inputAcceptedEventIDs(input.id)[0],
  };
}
const item = (index: number): WorkItem => ({
  item_id: id(),
  tier: "MINIMAL",
  summary: `legacy item ${index}`,
  goals: [],
  constraints: [],
  decisions: [],
  open_questions: [],
  unfulfilled_commitments: [],
  task_refs: [],
  source_refs: [],
  last_activity_at: null,
  pending_owner: null,
});
const commitment = (index: number): MemoryCommitment => ({
  id: id(),
  text: `legacy obligation ${index} ` + "x".repeat(1900),
  state: "OPEN",
  revision: 1,
  progress: "NONE",
  residual_scope: "",
  source_refs: [],
  task_refs: [],
  resolution_event_ids: [],
});

test("a withdrawn claimed source cannot feed a delta or be merged by extraction", async () => {
  await fixture(async (app, dir) => {
    const bytes = await sharp({
      create: {
        width: 8,
        height: 8,
        channels: 3,
        background: "blue",
      },
    })
      .png()
      .toBuffer();
    const file = path.join(dir, "synthetic.png");
    fs.writeFileSync(file, bytes);
    const service = new ApplicationService(app);
    try {
      const request = id();
      service.command(service.principal, "attachments/import", {
        request_id: request,
        source_path: file,
        expected_sha256: hash(bytes),
        expected_bytes: String(bytes.length),
        name: "synthetic.png",
      });
      await service.attachmentImports.settle();
      const imported = app.store.get<AttachmentImport>(
        "AttachmentImport",
        request,
      );
      assert.equal(imported.state, "READY");
      const input = app.host.accept(
        "withdraw this obligation source",
        id(),
        "MASTER",
        [imported.attachment_id],
      );
      const loopID = id();
      const acceptedEvent = app.store.inputAcceptedEventIDs(input.id)[0];
      withdrawAttachmentInput(app.host, input.id, id(), input.revision);
      assert.equal(app.store.get<Input>("Input", input.id).state, "WITHDRAWN");
      const source = { loopID, eventID: acceptedEvent };
      const delta: Delta = {
        target_kind: "commitment",
        target_revision: 0,
        change: "create",
        source_event_ids: [source.eventID],
        source_quote: "withdraw this obligation source",
        interpretation: "explicit source",
        obligation_scope: "withdrawn scope",
        text: "withdraw this obligation source",
      };
      assert.throws(
        () =>
          applyMemoryDelta(
            app.store,
            {
              sessionID: app.host.sessionID,
              loopID: source.loopID,
              operationID: id(),
            },
            delta,
          ),
        /MEMORY_SOURCE_OUTSIDE_ACTIVE_BATCH/,
      );
      assert.equal(memory(app).commitments?.length ?? 0, 0);
      // Existing extraction jobs that captured the withdrawn event fail closed
      // rather than merging a quote into the ledger.
      const [job] = enqueueExtractions({
        store: app.store,
        sessionID: app.host.sessionID,
        source: { legacy_unresolved: id() },
      });
      app.store.commit([
        revise(job, {
          state: "SUCCEEDED",
          source_event_ids: [source.eventID],
          source_end_sequence: app.store.eventById(source.eventID)!.sequence,
          evidence_ref: app.store.put([]),
          quotes: ["withdraw this obligation source"],
        }),
      ]);
      mergeExtraction(
        app.store,
        app.store.get<MemoryExtractionJob>("MemoryExtractionJob", job.id),
      );
      const failed = app.store.get<MemoryExtractionJob>(
        "MemoryExtractionJob",
        job.id,
      );
      assert.equal(failed.state, "FAILED");
      assert.equal(failed.error, "ATTACHMENT_SOURCE_WITHDRAWN");
      assert.equal(memory(app).commitments?.length ?? 0, 0);
    } finally {
      await service.close();
    }
  });
});

test("legacy excess items stay readable, reject new creation and allow bounded existing updates", async () => {
  await fixture(async (app) => {
    const sourceRef = app.store.put("legacy archive");
    const items: WorkItem[] = Array.from({ length: 4097 }, (_, index) => ({
      ...item(index),
      source_refs: [sourceRef],
    }));
    app.store.commit([revise(memory(app), { items })]);
    const cs = memory(app);
    assert.equal(cs.items.length, 4097);
    assert(Buffer.byteLength(canonicalHeader(cs)) <= 32768);
    const header = JSON.parse(
      canonicalHeader(cs).slice(canonicalHeader(cs).indexOf("{")),
    ) as {
      projection: {
        items_total: number;
        items_selected: number;
        items_open: number;
      };
    };
    assert.equal(header.projection.items_total, 4097);
    assert(header.projection.items_selected <= 12);
    assert.equal(
      (
        queryMemoryState(app.store, app.host.sessionID, {
          target_kind: "item",
          limit: 20,
        }) as { total: number }
      ).total,
      4097,
    );
    const create = accept(app, "new item beyond the legacy excess");
    assert.throws(
      () =>
        applyMemoryDelta(
          app.store,
          {
            sessionID: app.host.sessionID,
            loopID: create.loopID,
            operationID: id(),
          },
          {
            target_kind: "item",
            target_revision: 0,
            change: "create",
            source_event_ids: [create.eventID],
            source_quote: "new item beyond the legacy excess",
            interpretation: "new item",
            obligation_scope: "new scope",
            text: "new item beyond the legacy excess",
          },
        ),
      /MEMORY_CAPACITY/,
    );
    const target = cs.items[0];
    const update = accept(app, "bounded update of an existing legacy item");
    const result = applyMemoryDelta(
      app.store,
      {
        sessionID: app.host.sessionID,
        loopID: update.loopID,
        operationID: id(),
      },
      {
        target_kind: "item",
        target_id: target.item_id,
        target_revision: 1,
        change: "partial",
        source_event_ids: [update.eventID],
        source_quote: "bounded update of an existing legacy item",
        interpretation: "bounded existing target update",
        obligation_scope: target.obligation_scope ?? "existing scope",
        residual_scope: "remaining legacy work",
      },
    );
    assert.equal(result.state, "OPEN");
    assert.equal(
      (
        app.store.find("MemoryItemState", target.item_id) as
          { session_id?: string } | undefined
      )?.session_id,
      app.host.sessionID,
    );
    assert(memory(app).items.length <= 12, "projection stays bounded");
    assert.equal(
      queryMemoryState(app.store, app.host.sessionID, {
        target_kind: "item",
        limit: 20,
      }).total,
      4097,
      "all legacy authority remains readable after update",
    );
    assert.equal(
      app.store.all("MemoryItemState").length,
      1,
      "one bounded update must not eagerly backfill thousands of records",
    );
    assert(memory(app).legacy_items_ref);
  });
});

test("legacy excess commitments remain readable while growth is rejected", async () => {
  await fixture(async (app) => {
    const ref = app.store.put("legacy commitment archive");
    const commitments: MemoryCommitment[] = Array.from(
      { length: 300 },
      (_, index) => ({
        ...commitment(index),
        source_refs: [ref],
      }),
    );
    app.store.commit([revise(memory(app), { commitments })]);
    const cs = memory(app);
    assert.equal(cs.commitments!.length, 300);
    assert(Buffer.byteLength(canonicalHeader(cs)) <= 32768);
    assert.equal(
      (
        queryMemoryState(app.store, app.host.sessionID, {
          target_kind: "commitment",
          limit: 20,
        }) as { total: number }
      ).total,
      300,
    );
    const create = accept(app, "grow beyond the legacy commitment capacity");
    assert.throws(
      () =>
        applyMemoryDelta(
          app.store,
          {
            sessionID: app.host.sessionID,
            loopID: create.loopID,
            operationID: id(),
          },
          {
            target_kind: "commitment",
            target_revision: 0,
            change: "create",
            source_event_ids: [create.eventID],
            source_quote: "grow beyond the legacy commitment capacity",
            interpretation: "new obligation",
            obligation_scope: "new scope",
            text: "grow beyond the legacy commitment capacity",
          },
        ),
      /MEMORY_COMMITMENT_CAPACITY/,
    );
    const done = accept(app, "close existing legacy obligation");
    const closed = applyMemoryDelta(
      app.store,
      { sessionID: app.host.sessionID, loopID: done.loopID, operationID: id() },
      {
        target_kind: "commitment",
        target_id: commitments[0].id,
        target_revision: 1,
        change: "complete",
        source_event_ids: [done.eventID],
        source_quote: "close existing legacy obligation",
        interpretation: "explicit closure",
        obligation_scope: "existing scope",
      },
    );
    assert.equal(closed.state, "COMPLETED");
    assert.equal(memory(app).commitments!.length, 300);
  });
});

test("a byte-bound header selects fewer than twelve slots without failing authority", async () => {
  await fixture(async (app) => {
    const ref = app.store.put("large item archive");
    const items: WorkItem[] = Array.from({ length: 13 }, (_, index) => ({
      ...item(index),
      summary: `byte boundary item ${index}`,
      constraints: ["c".repeat(3000) + index],
      source_refs: [ref],
    }));
    app.store.commit([revise(memory(app), { items })]);
    const cs = memory(app);
    const header = canonicalHeader(cs);
    assert(Buffer.byteLength(header) <= 32768);
    const parsed = JSON.parse(header.slice(header.indexOf("{"))) as {
      projection: {
        items_total: number;
        items_selected: number;
      };
    };
    assert.equal(parsed.projection.items_total, 13);
    assert(
      parsed.projection.items_selected < 12,
      "byte cap must bound the selected slots",
    );
    assert.equal(
      (
        queryMemoryState(app.store, app.host.sessionID, {
          target_kind: "item",
          limit: 20,
        }) as { total: number }
      ).total,
      13,
    );
  });
});

test("16 MiB authority admission rejects growth without discarding legacy source", async () =>
  fixture(async (app) => {
    const sourceRef = app.store.put("legacy authority byte-cap fixture");
    const items = Array.from({ length: 1600 }, (_, i) => ({
      ...item(i), source_refs:[sourceRef],
      goals: Array.from({ length: 12 }, () => "x".repeat(1000)),
    }));
    app.store.commit([revise(memory(app), { items })]);
    assert(Buffer.byteLength(JSON.stringify(items)) > 16 * 1024 * 1024);
    const source = accept(app, "new item beyond byte capacity");
    const before = app.store.sequence;
    assert.throws(
      () =>
        applyMemoryDelta(
          app.store,
          {
            sessionID: app.host.sessionID,
            loopID: source.loopID,
            operationID: id(),
          },
          {
            target_kind: "item",
            target_revision: 0,
            change: "create",
            source_event_ids: [source.eventID],
            source_quote: "new item beyond byte capacity",
            interpretation: "new item",
            obligation_scope: "new scope",
            text: "new item",
          },
        ),
      /MEMORY_AUTHORITY_CAPACITY/,
    );
    assert.equal(app.store.sequence, before);
    assert.equal(
      queryMemoryState(app.store, app.host.sessionID, {
        target_kind: "item",
        limit: 1,
      }).total,
      1600,
    );
  }));
