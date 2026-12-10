import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import {
  fixtureModel,
  fixtureStream,
} from "../../../src/pi_secretary/src/model.ts";
import { hash, id, revise } from "../../../src/pi_secretary/src/store.ts";
import { attachmentMessage } from "../../../src/pi_secretary/src/attachment-form.ts";
import {
  worldSnapshot,
  liveFacts,
  profiles,
  recall,
} from "../../../src/pi_secretary/src/world-recall.ts";
import { validate } from "../../../src/pi_secretary/src/api/protocol.ts";
import type {
  AuthorizationRequest,
  Operation,
  WorldAssertion,
  WorldEntity,
} from "../../../src/pi_secretary/src/contracts.ts";

const opts = { model: fixtureModel, stream: fixtureStream };

function masterEvent(app: App, text: string) {
  app.host.accept(text);
  return app.store.events("input.accepted").at(-1)!.event_id;
}

function sessionScope(app: App) {
  return { session_id: app.host.sessionID, task_id: null, execution_id: null };
}

test("worldSnapshot excludes facts backed by main.message carrying a withdrawn attachment tag across live/profiles/recall/browse", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-withdraw-"));
  const visionModel = {
    ...fixtureModel,
    input: ["text", "image"] as ("text" | "image")[],
  };
  const previous = process.env.SECRETARY_VISION_BUDGET_PROFILES;
  process.env.SECRETARY_VISION_BUDGET_PROFILES = JSON.stringify([
    {
      version: 1,
      provider: visionModel.provider,
      api: visionModel.api,
      model: visionModel.id,
      baseUrl: visionModel.baseUrl,
      tokens_per_image: 8192,
      max_side: 4096,
      max_pixels: 4194304,
      source: "Synthetic test",
    },
  ]);
  const app = await App.open(dir, {
    model: visionModel,
    stream: fixtureStream,
  });
  try {
    const service = new ApplicationService(app);
    const bytes = await sharp({
      create: { width: 16, height: 16, channels: 3, background: "green" },
    })
      .png()
      .toBuffer();
    const file = path.join(dir, "attach.png");
    const request = id();
    fs.writeFileSync(file, bytes);
    service.command(service.principal, "attachments/import", {
      request_id: request,
      source_path: file,
      expected_sha256: hash(bytes),
      expected_bytes: String(bytes.length),
      name: "attach.png",
    });
    await service.attachmentImports.settle();
    const attachmentID = app.store.get<any>(
      "AttachmentImport",
      request,
    ).attachment_id;
    const input = app.host.accept(
      "Master note with attachment: matcha latte",
      id(),
      "MASTER",
      [attachmentID],
    );
    const scope = sessionScope(app);
    const taggedMsg = attachmentMessage(app.store, input, "full");
    const mainMsgEvent = app.store.event("main.message", taggedMsg, scope, "MAIN");
    app.store.commit([], [mainMsgEvent]);

    const proposal = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            value: "Matcha latte favorite",
            source_event_ids: [mainMsgEvent.event_id],
          },
        ],
      },
      scope,
    );
    const grant = app.store.get<AuthorizationRequest>(
      "AuthorizationRequest",
      proposal.authorization_id!,
    );
    app.authorization.decide({
      schema_version: 1,
      record_type: "ApprovalCommand",
      request_id: id(),
      authorization_id: grant.id,
      expected_revision: grant.revision,
      display_hash: grant.display_hash,
      decision: "APPROVE",
    });
    await app.world!.drain();

    const at = new Date().toISOString();
    assert.equal(
      recall(worldSnapshot(app.store, at), "matcha", {}, at).status,
      "hit",
    );

    service.command(service.principal, `inputs/${input.id}/withdraw`, {
      request_id: id(),
      expected_revision: String(input.revision),
    });

    const afterSnap = worldSnapshot(app.store, at);
    assert.equal(
      afterSnap.facts[0].evidence_status,
      "EVIDENCE_WITHDRAWN",
      "main.message carrying withdrawn attachment tag must be marked EVIDENCE_WITHDRAWN",
    );
    assert.equal(
      recall(afterSnap, "matcha", {}, at).status,
      "no_hit",
      "recall must exclude withdrawn main.message attachment fact",
    );
    assert.equal(
      profiles(afterSnap, at).fact_ids.length,
      0,
      "profiles must exclude withdrawn main.message attachment fact",
    );
    assert.equal(
      (await app.world!.browse({})).rows.length,
      0,
      "live browse must exclude withdrawn main.message attachment fact",
    );
    assert.equal(
      (await app.world!.browse({ history: true })).rows[0].evidence_status,
      "EVIDENCE_WITHDRAWN",
      "history browse retains provenance with EVIDENCE_WITHDRAWN",
    );
    await service.close();
  } finally {
    if (previous === undefined)
      delete process.env.SECRETARY_VISION_BUDGET_PROFILES;
    else process.env.SECRETARY_VISION_BUDGET_PROFILES = previous;
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Compensating undo of ASSERT, CORRECT (A -> B restored with immutable history), RETRACT, CREATE_ENTITY, and EDIT_ENTITY via HTTP & Main tool, plus replay", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-undo-full-"));
  let app = await App.open(dir, opts);
  let server = await serveCore(app, 0, undefined, { pump: false });
  let client = new CoreClient(server.endpoint);
  try {
    const scope = sessionScope(app);

    // 1. Auto-commit ASSERT + undo via HTTP POST /api/v1/world/batches/:id/undo
    const ev1 = masterEvent(app, "我不吃香菜");
    const assertBatchID = id();
    const res1 = app.world!.propose(
      {
        version: 1,
        batch_id: assertBatchID,
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            value: "不吃香菜",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [ev1],
          },
        ],
      },
      scope,
    );
    assert.equal(res1.status, "COMMITTED");
    assert.equal(res1.undo_available, true);

    const undoReqID = id();
    const undoReceipt = await client.command(
      `world/batches/${assertBatchID}/undo`,
      { request_id: undoReqID, reason: "Master said undo" },
    );
    assert.equal(undoReceipt.state, "ACCEPTED");
    const reqStatus: any = await client.query(`requests/${undoReqID}`);
    assert.equal(reqStatus.result.status, "UNDONE");
    assert.equal(reqStatus.result.batch_id, assertBatchID);
    assert.ok(reqStatus.result.undo_batch_id);
    assert.equal(reqStatus.result.retracted_fact_ids.length, 1);

    // Retracted fact never resurfaces in live recall/browse
    const at1 = new Date().toISOString();
    assert.equal(recall(worldSnapshot(app.store, at1), "香菜", {}, at1).status, "no_hit");
    assert.equal((await app.world!.browse({})).rows.length, 0);

    // Batch status & list reflect undone_by_batch_id & undo_available=false
    const batchDetail: any = await client.query(`world/batches/${assertBatchID}`);
    validate("WorldBatchResult", batchDetail);
    assert.equal(batchDetail.undo_available, false);
    assert.equal(batchDetail.undone_by_batch_id, reqStatus.result.undo_batch_id);

    const batchList = await client.query<any>("world/batches");
    validate("WorldBatchPage", batchList);
    assert.equal(
      (batchList.items as any[])[0].undone_by_batch_id,
      reqStatus.result.undo_batch_id,
    );

    // Re-undo with same request_id is idempotent; with new request_id rejects WORLD_BATCH_ALREADY_UNDONE
    const idemp = app.world!.undoBatch(assertBatchID, scope, {
      request_id: undoReqID,
      reason: "Master said undo",
    });
    assert.equal(idemp.status, "UNDONE");
    assert.equal(idemp.undo_batch_id, reqStatus.result.undo_batch_id);
    assert.throws(
      () => app.world!.undoBatch(assertBatchID, scope, { request_id: id() }),
      /WORLD_BATCH_ALREADY_UNDONE/,
    );

    // 2. Compensating undo of CORRECT (A -> B): restores A via new assertion while preserving immutable A & B
    const evA = masterEvent(app, "项目 Orion 部署在北京");
    const freshUntil = new Date(Date.now() + 86400000).toISOString();
    app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "CREATE_ENTITY",
            local_ref: "$orion",
            entity_kind: "PROJECT",
            display_name: "Orion",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [evA],
          },
          {
            intent: "ASSERT",
            subject: "$orion",
            predicate: "resource.location",
            value: "北京",
            fresh_until: freshUntil,
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [evA],
          },
        ],
      },
      scope,
    );
    const factA = app.store
      .all<WorldAssertion>("WorldAssertion")
      .find((f) => f.status === "LIVE" && f.value === "北京")!;

    const evB = masterEvent(app, "更正：Orion 在上海");
    const corrBatchID = id();
    app.world!.propose(
      {
        version: 1,
        batch_id: corrBatchID,
        changes: [
          {
            intent: "CORRECT",
            subject: "Orion",
            predicate: "resource.location",
            target_fact_id: factA.id,
            expected_target_revision: factA.revision,
            value: "上海",
            claim_kind: "EXPLICIT_CORRECTION",
            source_event_ids: [evB],
          },
        ],
      },
      scope,
    );
    const factB = app.store
      .all<WorldAssertion>("WorldAssertion")
      .find((f) => f.status === "LIVE" && f.value === "上海")!;

    // Undo CORRECT via Main's memory_undo_change tool
    const tools = (app.host as any).tools(id());
    const undoTool = tools.find((t: any) => t.name === "memory_undo_change")!;
    const toolRes = await undoTool.execute(id(), {
      batch_id: corrBatchID,
      reason: "Undo accidental move to Shanghai",
    });
    const parsedUndo = JSON.parse(toolRes.content[0].text);
    assert.equal(parsedUndo.status, "UNDONE");
    assert.deepEqual(parsedUndo.retracted_fact_ids, [factB.id]);
    assert.equal(parsedUndo.restored_fact_ids.length, 1);

    // Original A (SUPERSEDED) and B (RETRACTED) stay immutable in journal; new R is LIVE with value "北京" & fresh_until!
    assert.equal(
      app.store.get<WorldAssertion>("WorldAssertion", factA.id).status,
      "SUPERSEDED",
    );
    assert.equal(
      app.store.get<WorldAssertion>("WorldAssertion", factB.id).status,
      "RETRACTED",
    );
    const restored = app.store.get<WorldAssertion>(
      "WorldAssertion",
      parsedUndo.restored_fact_ids[0],
    );
    assert.equal(restored.status, "LIVE");
    assert.equal(restored.value, "北京");
    assert.equal(restored.fresh_until, freshUntil);
    assert.equal(restored.replaces_id, factB.id);

    // 3. Compensating undo of RETRACT -> restores retracted fact
    const evRet = masterEvent(app, "删除 Orion 位置记录");
    const retBatchID = id();
    app.world!.propose(
      {
        version: 1,
        batch_id: retBatchID,
        changes: [
          {
            intent: "RETRACT",
            subject: "Orion",
            predicate: "resource.location",
            target_fact_id: restored.id,
            claim_kind: "EXPLICIT_RETRACTION",
            source_event_ids: [evRet],
          },
        ],
      },
      scope,
    );
    assert.equal(
      app.store.get<WorldAssertion>("WorldAssertion", restored.id).status,
      "RETRACTED",
    );
    const undoRet = app.world!.undoBatch(retBatchID, scope, { request_id: id() });
    assert.equal(undoRet.status, "UNDONE");
    assert.equal(undoRet.restored_fact_ids.length, 1);
    const restoredAfterRet = app.store.get<WorldAssertion>(
      "WorldAssertion",
      undoRet.restored_fact_ids[0],
    );
    assert.equal(restoredAfterRet.status, "LIVE");
    assert.equal(restoredAfterRet.value, "北京");

    // 4. Compensating undo of CREATE_ENTITY + ASSERT (safe retire) and EDIT_ENTITY (reverse rename/alias)
    const evEnt = masterEvent(app, "新建联系人陈默，备注设计师");
    const entBatchID = id();
    app.world!.propose(
      {
        version: 1,
        batch_id: entBatchID,
        changes: [
          {
            intent: "CREATE_ENTITY",
            local_ref: "$chen",
            entity_kind: "PERSON",
            display_name: "陈默",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [evEnt],
          },
          {
            intent: "ASSERT",
            subject: "$chen",
            predicate: "entity.note",
            topic: "identity",
            value: "设计师",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [evEnt],
          },
        ],
      },
      scope,
    );
    const chen = app.world!.resolve("陈默").entity!;
    const undoEnt = app.world!.undoBatch(entBatchID, scope, { request_id: id() });
    assert.equal(undoEnt.status, "UNDONE");
    assert.deepEqual(undoEnt.retired_entity_ids, [chen.id]);
    assert.ok(app.store.get<WorldEntity>("WorldEntity", chen.id).retired_at);

    // EDIT_ENTITY undo reverses rename & alias delta
    const evEdit = masterEvent(app, "给 Master 加别名老大");
    const editBatchID = id();
    app.world!.propose(
      {
        version: 1,
        batch_id: editBatchID,
        changes: [
          {
            intent: "EDIT_ENTITY",
            subject: "role:master",
            aliases: { add: ["老大"] },
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [evEdit],
          },
        ],
      },
      scope,
    );
    assert.deepEqual(app.world!.resolve("role:master").entity!.aliases, ["老大"]);
    const undoEdit = app.world!.undoBatch(editBatchID, scope, { request_id: id() });
    assert.equal(undoEdit.status, "UNDONE");
    assert.deepEqual(app.world!.resolve("role:master").entity!.aliases, []);

    // Verify full journal replay after all undo frames!
    await server.close();
    app = await App.open(dir, opts);
    server = await serveCore(app, 0, undefined, { pump: false });
    client = new CoreClient(server.endpoint);
    assert.equal(
      app.store.get<WorldAssertion>("WorldAssertion", restoredAfterRet.id).status,
      "LIVE",
    );
    assert.ok(app.store.get<WorldEntity>("WorldEntity", chen.id).retired_at);
  } finally {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Version-safety conflict protection: A -> B -> C refuses to overwrite C on undoing A -> B; newer referencing fact blocks CREATE_ENTITY undo; post-window correction stays allowed", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-undo-conflict-"));
  const app = await App.open(dir, opts);
  const server = await serveCore(app, 0, undefined, { pump: false });
  const client = new CoreClient(server.endpoint);
  try {
    const scope = sessionScope(app);

    // A: 北京
    const evA = masterEvent(app, "服务 Polaris 在北京");
    app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "CREATE_ENTITY",
            local_ref: "$polaris",
            entity_kind: "SERVICE",
            display_name: "Polaris",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [evA],
          },
          {
            intent: "ASSERT",
            subject: "$polaris",
            predicate: "resource.location",
            value: "北京",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [evA],
          },
        ],
      },
      scope,
    );
    const factA = app.store.all<WorldAssertion>("WorldAssertion")[0];

    // A -> B: 上海
    const evB = masterEvent(app, "Polaris 搬去上海了");
    const batchAB = id();
    app.world!.propose(
      {
        version: 1,
        batch_id: batchAB,
        changes: [
          {
            intent: "CORRECT",
            subject: "Polaris",
            predicate: "resource.location",
            target_fact_id: factA.id,
            value: "上海",
            claim_kind: "EXPLICIT_CORRECTION",
            source_event_ids: [evB],
          },
        ],
      },
      scope,
    );
    const factB = app.store
      .all<WorldAssertion>("WorldAssertion")
      .find((f) => f.status === "LIVE")!;

    // B -> C: 深圳
    const evC = masterEvent(app, "Polaris 又搬去深圳了");
    const batchBC = id();
    const resBC = app.world!.propose(
      {
        version: 1,
        batch_id: batchBC,
        changes: [
          {
            intent: "CORRECT",
            subject: "Polaris",
            predicate: "resource.location",
            target_fact_id: factB.id,
            value: "深圳",
            claim_kind: "EXPLICIT_CORRECTION",
            source_event_ids: [evC],
          },
        ],
      },
      scope,
    );
    const factC = app.store
      .all<WorldAssertion>("WorldAssertion")
      .find((f) => f.status === "LIVE")!;
    assert.equal(factC.value, "深圳");

    // Attempt to undo A -> B: MUST return CONFLICT without overwriting C!
    const beforeAssertionCount = app.store.all("WorldAssertion").length;
    const conflictReqID = id();
    await client.command(`world/batches/${batchAB}/undo`, {
      request_id: conflictReqID,
      reason: "Stale undo attempt",
    });
    const reqStatus: any = await client.query(`requests/${conflictReqID}`);
    assert.equal(reqStatus.result.status, "CONFLICT");
    assert.equal(reqStatus.result.conflicts[0].kind, "FACT_SUPERSEDED");
    assert.equal(reqStatus.result.conflicts[0].fact_id, factB.id);
    assert.equal(reqStatus.result.current_live_facts.length, 1);
    assert.equal(reqStatus.result.current_live_facts[0].id, factC.id);
    assert.equal(reqStatus.result.current_live_facts[0].value, "深圳");
    assert.equal(app.store.all("WorldAssertion").length, beforeAssertionCount);
    assert.equal(
      app.store.get<WorldAssertion>("WorldAssertion", factC.id).status,
      "LIVE",
    );

    // CREATE_ENTITY referenced by a newer fact blocks undo with ENTITY_REFERENCED_BY_NEWER_FACTS
    const evProj = masterEvent(app, "新建项目 Nebula");
    const projBatch = id();
    app.world!.propose(
      {
        version: 1,
        batch_id: projBatch,
        changes: [
          {
            intent: "CREATE_ENTITY",
            entity_kind: "PROJECT",
            display_name: "Nebula",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [evProj],
          },
        ],
      },
      scope,
    );
    const evNote = masterEvent(app, "Nebula 目标 Q4 上线");
    app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "Nebula",
            predicate: "entity.note",
            topic: "goals",
            value: "Q4 上线",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [evNote],
          },
        ],
      },
      scope,
    );
    const entConflict = app.world!.undoBatch(projBatch, scope, { request_id: id() });
    assert.equal(entConflict.status, "CONFLICT");
    assert.equal(entConflict.conflicts[0].kind, "ENTITY_REFERENCED_BY_NEWER_FACTS");
    assert.equal(app.world!.resolve("Nebula").entity?.retired_at, null);

    // expected_revisions mismatch returns CONFLICT without modifying World
    const staleRevConflict = app.world!.undoBatch(batchBC, scope, {
      request_id: id(),
      expected_revisions: { [factC.id]: 999 },
    });
    assert.equal(staleRevConflict.status, "CONFLICT");
    assert.equal(
      staleRevConflict.conflicts[0].kind,
      "EXPECTED_REVISION_MISMATCH",
    );

    // Forged world.undo_requested frame without matching world.undone / tampered mutations rejected by Invariant 14
    assert.throws(
      () =>
        app.store.commit(
          [revise(factC, { status: "RETRACTED" })],
          [
            app.store.event(
              "world.undo_requested",
              { batch_id: batchBC, undo_batch_id: id() },
              scope,
              "MASTER_UI",
            ),
          ],
        ),
      /WORLD_UNDO_NOT_ATOMIC/,
    );

    // Post-window correction: even after undo_window_until has expired, CORRECT/RETRACT & owner edits work normally
    const opBC = app.store.get<Operation>("Operation", resBC.operation_id);
    app.store.commit([
      revise(opBC, {
        world_admission: {
          ...opBC.world_admission!,
          undo_window_until: new Date(Date.now() - 60_000).toISOString(),
        },
      }),
    ]);
    const evD = masterEvent(app, "更正：Polaris 现在回杭州了");
    const postWindowCorr = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "CORRECT",
            subject: "Polaris",
            predicate: "resource.location",
            target_fact_id: factC.id,
            value: "杭州",
            claim_kind: "EXPLICIT_CORRECTION",
            source_event_ids: [evD],
          },
        ],
      },
      scope,
    );
    assert.equal(postWindowCorr.status, "COMMITTED");
    const atNow = new Date().toISOString();
    const liveLoc = liveFacts(worldSnapshot(app.store, atNow), atNow).filter(
      (f) => f.predicate_key === "resource.location",
    );
    assert.equal(liveLoc.length, 1);
    assert.equal(liveLoc[0].value, "杭州");
    assert.equal(
      app.store.get<WorldAssertion>("WorldAssertion", factC.id).status,
      "SUPERSEDED",
    );
  } finally {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
