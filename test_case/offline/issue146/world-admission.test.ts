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
import { base, hash, id, revise } from "../../../src/pi_secretary/src/store.ts";
import { proposeWorld } from "../../../src/pi_secretary/src/world-memory.ts";
import {
  worldSnapshot,
  liveFacts,
  profiles,
  recall,
} from "../../../src/pi_secretary/src/world-recall.ts";
import {
  WORLD_ADMISSION_POLICY,
  WORLD_AUTO_RULE_ID,
  WORLD_THIRD_PARTY_ACTION,
} from "../../../src/pi_secretary/src/world-admission.ts";
import { validate } from "../../../src/pi_secretary/src/api/protocol.ts";
import type {
  AttachmentImport,
  AuthorizationRequest,
  Input,
  Operation,
  WorldAssertion,
  WorldEntity,
  Feedback,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { WorldBatch } from "../../../src/pi_secretary/src/world-accept.ts";

const opts = { model: fixtureModel, stream: fixtureStream };

async function withApp(run: (app: App, dir: string) => Promise<void>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-admission-"));
  let app = await App.open(dir, opts);
  try {
    await run(app, dir);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function masterEvent(app: App, text: string) {
  app.host.accept(text);
  return app.store.events("input.accepted").at(-1)!.event_id;
}

function sessionScope(app: App, sessionID = app.host.sessionID) {
  return { session_id: sessionID, task_id: null, execution_id: null };
}

test("Master explicit affirmative, explicit negative constraint (polarity/scope preserved), temporary state (fresh_until), and entity create/edit auto-commit cleanly and replay", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-auto-master-"));
  let app = await App.open(dir, opts);
  try {
    const ev = masterEvent(
      app,
      "我不喝咖啡；周五不要排会；这周三前我在上海出差；同事叫林青",
    );
    const freshUntil = new Date(Date.now() + 3 * 86400000).toISOString();
    const batchID = id();
    const res = app.world!.propose(
      {
        version: 1,
        batch_id: batchID,
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            topic: "other",
            value: "不喝咖啡",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [ev],
          },
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.guideline",
            topic: "work",
            value: "不要在周五排会",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [ev],
          },
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            topic: "current_context",
            value: "上海出差（仅本周三前有效）",
            fresh_until: freshUntil,
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [ev],
          },
          {
            intent: "CREATE_ENTITY",
            local_ref: "$linqing",
            entity_kind: "PERSON",
            display_name: "林青",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [ev],
          },
          {
            intent: "ASSERT",
            subject: "$linqing",
            predicate: "entity.note",
            topic: "identity",
            value: "Master 同事",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [ev],
          },
        ],
      },
      sessionScope(app),
    );

    assert.equal(res.status, "COMMITTED");
    assert.equal(res.authorization_id, null);
    assert.equal(res.deduplicated, false);
    assert.equal(res.admission?.mode, "AUTO_POLICY");
    assert.equal(res.admission?.policy_version, WORLD_ADMISSION_POLICY);
    assert.equal(res.admission?.basis, "MASTER_EXPLICIT_FACT");
    assert.ok(res.undo_window_until);
    assert.equal(res.undo_available, true);
    assert.equal(res.undone_by_batch_id, null);

    // Zero fabricated AuthorizationRequest records
    assert.equal(app.store.all("AuthorizationRequest").length, 0);
    const op = app.store.get<Operation>("Operation", res.operation_id);
    assert.equal(op.state, "SUCCEEDED");
    assert.equal(op.rule_id, WORLD_AUTO_RULE_ID);
    assert.equal(op.rule_revision, 1);
    assert.equal(op.authorization_id, null);
    assert.equal(op.world_admission?.mode, "AUTO_POLICY");

    const assertions = app.store.all<WorldAssertion>("WorldAssertion");
    assert.equal(assertions.length, 4);
    assert.ok(
      assertions.some(
        (f) => f.predicate_key === "preference.statement" && f.value === "不喝咖啡",
      ),
      "negative polarity must be preserved verbatim",
    );
    assert.ok(
      assertions.some(
        (f) =>
          f.predicate_key === "entity.guideline" &&
          f.topic === "work" &&
          f.value === "不要在周五排会",
      ),
      "negative scheduling constraint & scope preserved",
    );
    const loc = assertions.find(
      (f) => f.predicate_key === "entity.note" && f.topic === "current_context",
    )!;
    assert.equal(loc.fresh_until, freshUntil);
    assert.equal(loc.topic, "current_context");

    const at = new Date().toISOString();
    const snap = worldSnapshot(app.store, at);
    assert.equal(liveFacts(snap, at).length, 4);
    assert.equal(recall(snap, "咖啡", {}, at).status, "hit");
    assert.match(profiles(snap, at).text, /不要在周五排会/);

    // EDIT_ENTITY also auto-commits cleanly
    const editEv = masterEvent(app, "林青也叫青哥");
    const editRes = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "EDIT_ENTITY",
            subject: "林青",
            aliases: { add: ["青哥"] },
            expected_target_revision: 1,
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [editEv],
          },
        ],
      },
      sessionScope(app),
    );
    assert.equal(editRes.status, "COMMITTED");
    assert.equal(app.store.all("AuthorizationRequest").length, 0);
    assert.deepEqual(app.world!.resolve("青哥").entity?.display_name, "林青");

    // Reopen from disk to prove replay passes Invariant 14!
    await app.close();
    app = await App.open(dir, opts);
    assert.equal(app.store.all<WorldAssertion>("WorldAssertion").length, 4);
    assert.equal(app.world!.resolve("青哥").entity?.display_name, "林青");
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Explicit CORRECT (value change alone) & RETRACT auto-commit; STALE_TARGET_REVISION rejects; SINGLE collision & contested target route to PENDING", () =>
  withApp(async (app) => {
    const ev1 = masterEvent(app, "新建项目 Atlas，部署在北京");
    const init = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "CREATE_ENTITY",
            local_ref: "$atlas",
            entity_kind: "PROJECT",
            display_name: "Atlas",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [ev1],
          },
          {
            intent: "ASSERT",
            subject: "$atlas",
            predicate: "resource.location",
            value: "北京",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [ev1],
          },
        ],
      },
      sessionScope(app),
    );
    assert.equal(init.status, "COMMITTED");
    const fact1 = app.store.all<WorldAssertion>("WorldAssertion")[0];
    assert.equal(fact1.revision, 1);

    // ASSERT on SINGLE predicate with a different value routes to PENDING (forces explicit CORRECT)
    const evConflict = masterEvent(app, "Atlas 在广州");
    const singleCollide = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "Atlas",
            predicate: "resource.location",
            value: "广州",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [evConflict],
          },
        ],
      },
      sessionScope(app),
    );
    assert.equal(singleCollide.status, "PENDING");
    assert.ok(singleCollide.authorization_id);

    // Stale expected_target_revision is rejected cleanly
    const ev2 = masterEvent(app, "更正：Atlas 迁到上海了");
    assert.throws(
      () =>
        app.world!.propose(
          {
            version: 1,
            batch_id: id(),
            changes: [
              {
                intent: "CORRECT",
                subject: "Atlas",
                predicate: "resource.location",
                target_fact_id: fact1.id,
                expected_target_revision: 99,
                value: "上海",
                claim_kind: "EXPLICIT_CORRECTION",
                source_event_ids: [ev2],
              },
            ],
          },
          sessionScope(app),
        ),
      /STALE_TARGET_REVISION/,
    );

    // Explicit CORRECT with matching revision auto-commits (value change alone does NOT require manual approval)
    const corr = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "CORRECT",
            subject: "Atlas",
            predicate: "resource.location",
            target_fact_id: fact1.id,
            expected_target_revision: fact1.revision,
            value: "上海",
            claim_kind: "EXPLICIT_CORRECTION",
            source_event_ids: [ev2],
          },
        ],
      },
      sessionScope(app),
    );
    assert.equal(corr.status, "COMMITTED");
    assert.equal(corr.admission?.basis, "MASTER_EXPLICIT_CORRECTION");
    assert.equal(
      app.store.get<WorldAssertion>("WorldAssertion", fact1.id).status,
      "SUPERSEDED",
    );
    const fact2 = app.store
      .all<WorldAssertion>("WorldAssertion")
      .find((f) => f.status === "LIVE")!;
    assert.equal(fact2.value, "上海");

    // Explicit RETRACT auto-commits
    const ev3 = masterEvent(app, "删掉 Atlas 的位置记录");
    const ret = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "RETRACT",
            subject: "Atlas",
            predicate: "resource.location",
            target_fact_id: fact2.id,
            expected_target_revision: fact2.revision,
            claim_kind: "EXPLICIT_RETRACTION",
            source_event_ids: [ev3],
          },
        ],
      },
      sessionScope(app),
    );
    assert.equal(ret.status, "COMMITTED");
    assert.equal(ret.admission?.basis, "MASTER_EXPLICIT_RETRACTION");
    assert.equal(
      app.store.get<WorldAssertion>("WorldAssertion", fact2.id).status,
      "RETRACTED",
    );

    // Contested slot (>1 conflicting LIVE facts) forces CORRECT/RETRACT to PENDING
    app.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "Atlas",
            predicate: "resource.location",
            value: "成都",
          },
          {
            intent: "ASSERT",
            subject: "Atlas",
            predicate: "resource.location",
            value: "杭州",
          },
        ],
      },
      sessionScope(app),
    );
    const contestedFacts = app.store
      .all<WorldAssertion>("WorldAssertion")
      .filter((f) => f.status === "LIVE");
    assert.equal(contestedFacts.length, 2);
    const ev4 = masterEvent(app, "Atlas 其实在深圳");
    const contestedCorr = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "CORRECT",
            subject: "Atlas",
            predicate: "resource.location",
            target_fact_id: contestedFacts[0].id,
            value: "深圳",
            claim_kind: "EXPLICIT_CORRECTION",
            source_event_ids: [ev4],
          },
        ],
      },
      sessionScope(app),
    );
    assert.equal(contestedCorr.status, "PENDING");
  }));

test("Replay and crash recovery idempotency: re-proposing same batch_id and restarting mid-auto-commit never double-writes", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-crash-"));
  let app = await App.open(dir, opts);
  try {
    const ev = masterEvent(app, "我喜欢绿茶");
    const batch: WorldBatch = {
      version: 1,
      batch_id: id(),
      changes: [
        {
          intent: "ASSERT",
          subject: "role:master",
          predicate: "preference.statement",
          value: "喜欢绿茶",
          claim_kind: "DIRECT_STATEMENT",
          source_event_ids: [ev],
        },
      ],
    };
    const first = app.world!.propose(batch, sessionScope(app));
    const again = app.world!.propose(batch, sessionScope(app));
    assert.equal(first.status, "COMMITTED");
    assert.equal(again.status, "COMMITTED");
    assert.equal(again.operation_id, first.operation_id);
    assert.equal(app.store.all("WorldAssertion").length, 1);

    // Simulate crash between prepareWorld (AUTHORIZED, builtin:world-auto-v1) and applyAutoOperation
    const ev2 = masterEvent(app, "我用 macOS");
    const crashBatch: WorldBatch = {
      version: 1,
      batch_id: id(),
      changes: [
        {
          intent: "ASSERT",
          subject: "role:master",
          predicate: "entity.note",
          topic: "identity",
          value: "使用 macOS",
          claim_kind: "DIRECT_STATEMENT",
          source_event_ids: [ev2],
        },
      ],
    };
    const preparedOp = app.authorization.prepareWorld(
      sessionScope(app),
      crashBatch,
      {
        mode: "AUTO_POLICY",
        policy_version: WORLD_ADMISSION_POLICY,
        basis: "MASTER_EXPLICIT_FACT",
        claim_kinds: ["DIRECT_STATEMENT"],
        source_event_ids: [ev2],
        target_revisions: {},
        undo_window_until: new Date(Date.now() + 900000).toISOString(),
        authorized_grant_id: null,
        semantic_fingerprint: "crash-test-fp",
        auto_eligible_indices: [0],
      },
    );
    assert.equal(preparedOp.state, "AUTHORIZED");
    assert.equal(app.store.all("WorldAssertion").length, 1);

    // Reopen app -> Authorization.recover() rebinds owner_epoch -> World.drain() completes atomically ONCE
    await app.close();
    app = await App.open(dir, opts);
    await app.world!.drain();
    await app.world!.drain();
    assert.equal(
      app.world!.batch(crashBatch.batch_id, app.host.sessionID).status,
      "COMMITTED",
    );
    assert.equal(app.store.all("WorldAssertion").length, 2);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Inferences, hypotheticals, third-party reports, RETIRE_ENTITY, and unauthorized Task reports stay PENDING and never impersonate MASTER", () =>
  withApp(async (app) => {
    const scope = sessionScope(app);
    const evHyp = masterEvent(app, "如果改到周六的话，可能要调整计划");
    const hypRes = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            topic: "current_context",
            value: "计划改到周六",
            claim_kind: "INFERENCE",
            source_event_ids: [evHyp],
          },
        ],
      },
      scope,
    );
    assert.equal(hypRes.status, "PENDING");

    const evQuote = masterEvent(app, "张三说已经付款了");
    const quoteRes = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            topic: "current_context",
            value: "已付款（张三转述）",
            claim_kind: "THIRD_PARTY_REPORT",
            source_event_ids: [evQuote],
          },
        ],
      },
      scope,
    );
    assert.equal(quoteRes.status, "PENDING");

    // Unauthorized Task feedback claiming DIRECT_STATEMENT must STILL stay PENDING and keep TASK_REPORT
    const fb: Feedback = {
      schema_version: 1,
      record_type: "Feedback",
      ...base(),
      state: "DELIVERED",
      task_id: id(),
      execution_id: id(),
      kind: "RESULT",
      summary: "Task reported vendor paid",
      detail_ref: app.store.put({ paid: true }),
      result_id: id(),
      decision_request_id: null,
      input_id: null,
      created_at: new Date().toISOString(),
    };
    const fbEvent = app.store.event("feedback.delivered", fb, scope, "SCHEDULER");
    app.store.commit([], [fbEvent]);

    const forgedClaimRes = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            topic: "current_context",
            value: "Vendor paid",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [fbEvent.event_id],
          },
        ],
      },
      scope,
    );
    assert.equal(forgedClaimRes.status, "PENDING");
    assert.ok(forgedClaimRes.authorization_id);

    // Even after manual approval, source_kind stays TASK_REPORT, NEVER MASTER
    const grant = app.store.get<AuthorizationRequest>(
      "AuthorizationRequest",
      forgedClaimRes.authorization_id!,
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
    assert.equal(
      app.store.all<WorldAssertion>("WorldAssertion")[0].source_kind,
      "TASK_REPORT",
    );

    // RETIRE_ENTITY always requires manual approval even with Master DIRECT_STATEMENT
    const evEntity = masterEvent(app, "新建项目 Alpha");
    const created = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "CREATE_ENTITY",
            entity_kind: "PROJECT",
            display_name: "Alpha",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [evEntity],
          },
        ],
      },
      scope,
    );
    assert.equal(created.status, "COMMITTED");
    const evRetire = masterEvent(app, "退役项目 Alpha");
    const retireRes = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "RETIRE_ENTITY",
            subject: "Alpha",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [evRetire],
          },
        ],
      },
      scope,
    );
    assert.equal(retireRes.status, "PENDING");
  }));

test("Master-authorized third-party recording auto-commits preserving non-MASTER source_kind and respects scope/revocation", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-thirdparty-"));
  const app = await App.open(dir, opts);
  const server = await serveCore(app, 0, undefined, { pump: false });
  const client = new CoreClient(server.endpoint);
  try {
    const scope = sessionScope(app);
    // General world.change & scope.import rules remain strictly blocked
    assert.throws(
      () => app.authorization.rule("world.change", "world/*", {}),
      /EXPLICIT_APPROVAL_REQUIRED/,
    );
    assert.throws(
      () => app.authorization.rule("scope.import", "*", {}),
      /EXPLICIT_APPROVAL_REQUIRED/,
    );

    // Master creates a bounded world.record_third_party grant via HTTP API
    const masterEntity = app.world!.resolve("role:master").entity!;
    const createReceipt = await client.command("admin/authorization-rules", {
      request_id: id(),
      action: WORLD_THIRD_PARTY_ACTION,
      resource: "world/third-party",
      constraints: {
        kind: "world-third-party",
        source_kinds: ["TASK_REPORT"],
        predicates: ["entity.note"],
        subject_ids: [masterEntity.id],
      },
      expires_at: null,
    });
    const ruleID = createReceipt.resource_ids[0].id;

    // Emit real TASK_REPORT evidence
    const fb: Feedback = {
      schema_version: 1,
      record_type: "Feedback",
      ...base(),
      state: "DELIVERED",
      task_id: id(),
      execution_id: id(),
      kind: "RESULT",
      summary: "Deployment report: v2.1 live",
      detail_ref: app.store.put({ version: "2.1" }),
      result_id: id(),
      decision_request_id: null,
      input_id: null,
      created_at: new Date().toISOString(),
    };
    const fbEvent = app.store.event("feedback.delivered", fb, scope, "SCHEDULER");
    app.store.commit([], [fbEvent]);

    // Auto-commits under verified grant while preserving TASK_REPORT provenance!
    const ok = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            topic: "current_context",
            value: "v2.1 已上线",
            claim_kind: "AUTHORIZED_THIRD_PARTY",
            authorized_grant_id: ruleID,
            source_event_ids: [fbEvent.event_id],
          },
        ],
      },
      scope,
    );
    assert.equal(ok.status, "COMMITTED");
    assert.equal(ok.admission?.mode, "AUTO_POLICY");
    assert.equal(ok.admission?.basis, "MASTER_AUTHORIZED_THIRD_PARTY");
    assert.equal(ok.admission?.authorized_grant_id, ruleID);
    const saved = app.store.all<WorldAssertion>("WorldAssertion")[0];
    assert.equal(saved.source_kind, "TASK_REPORT");

    // Out-of-scope predicate falls back to PENDING
    const outOfScope = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            value: "Prefers dark mode",
            claim_kind: "AUTHORIZED_THIRD_PARTY",
            authorized_grant_id: ruleID,
            source_event_ids: [fbEvent.event_id],
          },
        ],
      },
      scope,
    );
    assert.equal(outOfScope.status, "PENDING");

    // Disabling the grant immediately stops auto-commit
    const rule = app.store.get<any>("AuthorizationRule", ruleID);
    await client.command(`admin/authorization-rules/${ruleID}/disable`, {
      request_id: id(),
      expected_revision: String(rule.revision),
    });
    const afterDisable = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            topic: "current_context",
            value: "v2.2 已上线",
            claim_kind: "AUTHORIZED_THIRD_PARTY",
            authorized_grant_id: ruleID,
            source_event_ids: [fbEvent.event_id],
          },
        ],
      },
      scope,
    );
    assert.equal(afterDisable.status, "PENDING");
  } finally {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Mixed batch routes atomically to PENDING (zero half-commit) and exposes auto_eligible_indices", () =>
  withApp(async (app) => {
    const scope = sessionScope(app);
    const ev = masterEvent(app, "我不用 Slack；另外对方好像偏好邮件");
    const mixed = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            value: "不使用 Slack",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [ev],
          },
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            topic: "current_context",
            value: "对方可能偏好邮件",
            claim_kind: "INFERENCE",
            source_event_ids: [ev],
          },
        ],
      },
      scope,
    );
    assert.equal(mixed.status, "PENDING");
    assert.deepEqual(mixed.auto_eligible_indices, [0]);
    assert.equal(app.store.all("WorldAssertion").length, 0);

    // Splitting the eligible item into its own independent batch auto-commits cleanly
    const split = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            value: "不使用 Slack",
            claim_kind: "DIRECT_STATEMENT",
            source_event_ids: [ev],
          },
        ],
      },
      scope,
    );
    assert.equal(split.status, "COMMITTED");
    assert.equal(app.store.all("WorldAssertion").length, 1);
  }));

test("Invariant 14 rejects forged scope.import auto-apply, tampered auto frames, extra records, and unauthorized auto sources", () =>
  withApp(async (app) => {
    const scope = sessionScope(app);
    const ev = masterEvent(app, "测试不变量 14");

    // 1. Forging scope.import with builtin:world-auto-v1
    const importOp: Operation = {
      schema_version: 1,
      record_type: "Operation",
      ...base(),
      scope,
      state: "AUTHORIZED",
      action: {
        action: "scope.import",
        resource: "scope/import/fake",
        parameters_ref: app.store.put({ name: "x" }),
        parameters_hash: app.store.put({ name: "x" }).sha256,
        expected_resource_revision: null,
        intent_id: id(),
      },
      authorization_id: null,
      rule_id: WORLD_AUTO_RULE_ID,
      rule_revision: 1,
      owner_epoch: app.store.epoch,
      attempt_id: null,
      retry_of: null,
      receipt: null,
      effect: "NOT_STARTED",
      error: null,
    };
    app.store.commit([importOp], [app.store.event("operation.prepared", importOp, scope)]);
    const doneImport = revise(importOp, {
      state: "SUCCEEDED",
      effect: "APPLIED",
      receipt: app.store.put({ status: "SUCCEEDED" }),
    });
    assert.throws(
      () =>
        app.store.commit(
          [doneImport],
          [app.store.event("operation.journal_applied", doneImport, scope)],
        ),
      /WORLD_AUTO_ACTION_FORBIDDEN|SCOPE_GRANT_NOT_ATOMIC/,
    );

    // 2. Tampering auto-commit frame for a non-Master source (main.message)
    const mainMsg = app.store.event(
      "main.message",
      { role: "assistant", content: [{ type: "text", text: "inferred" }] },
      scope,
      "MAIN",
    );
    app.store.commit([], [mainMsg]);
    const nonMasterBatch: WorldBatch = {
      version: 1,
      batch_id: id(),
      changes: [
        {
          intent: "ASSERT",
          subject: "role:master",
          predicate: "preference.statement",
          value: "Forged inference",
          claim_kind: "DIRECT_STATEMENT",
          source_event_ids: [mainMsg.event_id],
        },
      ],
    };
    const preview = app.world!.preview(nonMasterBatch, scope);
    const badOp = app.authorization.prepareWorld(scope, nonMasterBatch, {
      mode: "AUTO_POLICY",
      policy_version: WORLD_ADMISSION_POLICY,
      basis: "MASTER_EXPLICIT_FACT",
      claim_kinds: ["DIRECT_STATEMENT"],
      source_event_ids: [mainMsg.event_id],
      target_revisions: {},
      undo_window_until: new Date(Date.now() + 900000).toISOString(),
      authorized_grant_id: null,
      semantic_fingerprint: "forged-fp",
      auto_eligible_indices: [0],
    });
    const fakeResult = {
      batch_id: nonMasterBatch.batch_id,
      status: "COMMITTED",
      result_ids: preview.result_ids,
      conflicts: preview.conflicts,
      applied_at: preview.preview_at,
    };
    const badDone = revise(badOp, {
      state: "SUCCEEDED",
      effect: "APPLIED",
      receipt: app.store.put(fakeResult),
    });
    assert.throws(
      () =>
        app.store.commit(
          [...preview.records, badDone],
          [
            app.store.event("world.changed", fakeResult, scope),
            app.store.event("operation.journal_applied", badDone, scope),
          ],
        ),
      /WORLD_AUTO_ADMISSION_MISMATCH/,
    );

    // 3. Forging extra record into an otherwise valid auto-commit frame
    const goodBatch: WorldBatch = {
      version: 1,
      batch_id: id(),
      changes: [
        {
          intent: "ASSERT",
          subject: "role:master",
          predicate: "preference.statement",
          value: "Valid master fact",
          claim_kind: "DIRECT_STATEMENT",
          source_event_ids: [ev],
        },
      ],
    };
    const goodPreview = app.world!.preview(goodBatch, scope);
    const goodOp = app.authorization.prepareWorld(scope, goodBatch, {
      mode: "AUTO_POLICY",
      policy_version: WORLD_ADMISSION_POLICY,
      basis: "MASTER_EXPLICIT_FACT",
      claim_kinds: ["DIRECT_STATEMENT"],
      source_event_ids: [ev],
      target_revisions: {},
      undo_window_until: new Date(Date.now() + 900000).toISOString(),
      authorized_grant_id: null,
      semantic_fingerprint: "good-fp",
      auto_eligible_indices: [0],
    });
    const goodResult = {
      batch_id: goodBatch.batch_id,
      status: "COMMITTED",
      result_ids: goodPreview.result_ids,
      conflicts: goodPreview.conflicts,
      applied_at: goodPreview.preview_at,
    };
    const goodDone = revise(goodOp, {
      state: "SUCCEEDED",
      effect: "APPLIED",
      receipt: app.store.put(goodResult),
    });
    const extraNotification = {
      schema_version: 1 as const,
      record_type: "Notification" as const,
      ...base(),
      state: "QUEUED" as const,
      session_id: scope.session_id,
      channel: "local-ui",
      message: app.store.put("smuggled", "text/plain"),
      delivery_key: id(),
      receipt: null,
      requested_at: goodPreview.preview_at,
    };
    assert.throws(
      () =>
        app.store.commit(
          [...goodPreview.records, goodDone, extraNotification],
          [
            app.store.event("world.changed", goodResult, scope),
            app.store.event("operation.journal_applied", goodDone, scope),
          ],
        ),
      /WORLD_FRAME_UNEXPECTED_MUTATION/,
    );
    assert.equal(app.store.all("WorldAssertion").length, 0);
  }));

test("Cross-turn & cross-restart pending deduplication, world_pending visibility, isolation from live views, and nonblocking Main/maintenance", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-pending-"));
  let app = await App.open(dir, opts);
  let server = await serveCore(app, 0, undefined, { pump: false });
  let client = new CoreClient(server.endpoint);
  try {
    const scope1 = sessionScope(app);
    const ev1 = masterEvent(app, "张三说新服务器可能在下周上线");
    const first = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            topic: "current_context",
            value: "新服务器下周上线",
            claim_kind: "THIRD_PARTY_REPORT",
            source_event_ids: [ev1],
          },
        ],
      },
      scope1,
    );
    assert.equal(first.status, "PENDING");
    assert.equal(first.deduplicated, false);
    assert.equal(app.store.all("AuthorizationRequest").length, 1);

    // Same-session different-turn duplicate with different batch_id & source_event_id deduplicates
    const ev2 = masterEvent(app, "再次提到：张三说新服务器可能在下周上线");
    const dupSame = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            topic: "current_context",
            value: "新服务器下周上线",
            claim_kind: "THIRD_PARTY_REPORT",
            source_event_ids: [ev2],
          },
        ],
      },
      scope1,
    );
    assert.equal(dupSame.status, "PENDING");
    assert.equal(dupSame.deduplicated, true);
    assert.equal(dupSame.batch_id, first.batch_id);
    assert.equal(dupSame.authorization_id, first.authorization_id);
    assert.equal(app.store.all("AuthorizationRequest").length, 1);

    // Reopen (cross-restart / new process session) and re-propose semantically identical pending item -> still deduplicates!
    await server.close();
    app = await App.open(dir, opts);
    server = await serveCore(app, 0, undefined, { pump: false });
    client = new CoreClient(server.endpoint);

    const ev3 = masterEvent(app, "重启后又提到：张三说新服务器可能在下周上线");
    const dupAfterRestart = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            topic: "current_context",
            value: "新服务器下周上线",
            claim_kind: "THIRD_PARTY_REPORT",
            source_event_ids: [ev3],
          },
        ],
      },
      sessionScope(app),
    );
    assert.equal(dupAfterRestart.status, "PENDING");
    assert.equal(dupAfterRestart.deduplicated, true);
    assert.equal(dupAfterRestart.batch_id, first.batch_id);
    assert.equal(app.store.all("AuthorizationRequest").length, 1);

    // Even if an existing active pending operation came from a different scope.session_id, deduplication matches it too
    const foreignSessionID = id();
    const foreignOp = app.store.get<Operation>("Operation", first.operation_id);
    app.store.commit([
      revise(foreignOp, {
        scope: { session_id: foreignSessionID, task_id: null, execution_id: null },
      }),
    ]);
    const dupCrossScope = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            topic: "current_context",
            value: "新服务器下周上线",
            claim_kind: "THIRD_PARTY_REPORT",
            source_event_ids: [ev3],
          },
        ],
      },
      sessionScope(app),
    );
    assert.equal(dupCrossScope.status, "PENDING");
    assert.equal(dupCrossScope.deduplicated, true);
    assert.equal(dupCrossScope.batch_id, first.batch_id);
    assert.equal(app.store.all("AuthorizationRequest").length, 1);

    // Pending candidates visible via HTTP GET /api/v1/world/pending & memory_read(world_pending)
    const pendingPage = await client.query<any>("world/pending");
    validate("WorldPendingPage", pendingPage);
    const pendingItems = pendingPage.items as any[];
    assert.equal(pendingItems.length, 1);
    assert.equal(pendingItems[0].batch_id, first.batch_id);

    const batchesPage = await client.query<any>("world/batches");
    validate("WorldBatchPage", batchesPage);
    const batchItems = batchesPage.items as any[];
    assert.equal(batchItems.length, 1);
    assert.equal(batchItems[0].admission_mode, "MANUAL_APPROVAL");
    assert.equal(batchItems[0].undo_available, false);

    // Main memory_read tool with source="world_pending"
    const tools = (app.host as any).tools(id());
    const memoryRead = tools.find((t: any) => t.name === "memory_read")!;
    const toolOut = await memoryRead.execute(id(), { source: "world_pending" });
    const parsed = JSON.parse(toolOut.content[0].text);
    assert.equal(parsed.items.length, 1);
    assert.equal(parsed.items[0].batch_id, first.batch_id);

    // Pending item MUST NOT appear in live World views
    const at = new Date().toISOString();
    const snap = worldSnapshot(app.store, at);
    assert.equal(liveFacts(snap, at).length, 0);
    assert.equal(recall(snap, "新服务器", {}, at).status, "no_hit");
    assert.equal(profiles(snap, at).fact_ids.length, 0);

    // Nonblocking: Main handles an unrelated Master reply & maintenance normally while World proposal is pending
    app.host.accept("请顺便打个招呼");
    await app.host.drain();
    assert.equal(app.host.session.state, "IDLE");
    await (app.host as any).maintain();
    assert.equal(app.host.session.state, "IDLE");
    assert.equal(
      app.store.get<AuthorizationRequest>("AuthorizationRequest", first.authorization_id!)
        .state,
      "PENDING",
    );
  } finally {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Pending semantic dedup ignores withdrawn-evidence pending batches so fresh attachment input creates a preview-valid pending batch", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue146-withdrawn-dedup-"));
  const model = {
    ...fixtureModel,
    input: ["text", "image"] as ("text" | "image")[],
    contextWindow: 128000,
  };
  const priorProfiles = process.env.SECRETARY_VISION_BUDGET_PROFILES;
  process.env.SECRETARY_VISION_BUDGET_PROFILES = JSON.stringify([
    {
      version: 1,
      provider: model.provider,
      api: model.api,
      model: model.id,
      baseUrl: model.baseUrl,
      tokens_per_image: 8192,
      max_side: 4096,
      max_pixels: 4194304,
      source: "Synthetic fixture only",
    },
  ]);
  const app = await App.open(dir, { model, stream: fixtureStream });
  try {
    const service = new ApplicationService(app);
    const bytes = await sharp({
      create: {
        width: 16,
        height: 16,
        channels: 3,
        background: "blue",
      },
    })
      .png()
      .toBuffer();
    const file = path.join(dir, "fixture.png");
    const importRequest = id();
    fs.writeFileSync(file, bytes);
    service.command(service.principal, "attachments/import", {
      request_id: importRequest,
      source_path: file,
      expected_sha256: hash(bytes),
      expected_bytes: String(bytes.length),
      name: "fixture.png",
    });
    await service.attachmentImports.settle();
    const attachment = app.store.get<AttachmentImport>(
      "AttachmentImport",
      importRequest,
    ).attachment_id;
    fs.unlinkSync(file);

    const input1 = app.host.accept(
      "withdrawal-dedup-first",
      id(),
      "MASTER",
      [attachment],
    );
    const ev1 = app.store
      .events("input.accepted")
      .find((e) => app.store.read<Input>(e.payload).id === input1.id)!;
    const scope = sessionScope(app, input1.session_id);
    const first = await proposeWorld(
      app.world!,
      scope,
      {
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            value: "Synthetic attachment description",
            source_event_ids: [ev1.event_id],
          },
        ],
      },
      id(),
      [],
    );
    assert.equal(first.status, "PENDING");
    assert.equal(first.deduplicated, false);
    assert.equal(app.world!.allPendingBatches().length, 1);

    // Withdraw input1 -> stale pending batch must drop out of active pending & dedup
    service.command(service.principal, `inputs/${input1.id}/withdraw`, {
      request_id: id(),
      expected_revision: String(input1.revision),
    });
    assert.equal(app.world!.allPendingBatches().length, 0);
    await assert.rejects(
      proposeWorld(
        app.world!,
        scope,
        {
          changes: [
            {
              intent: "ASSERT",
              subject: "role:master",
              predicate: "preference.statement",
              value: "Synthetic attachment description",
              source_event_ids: [ev1.event_id],
            },
          ],
        },
        id(),
        [],
      ),
      /ATTACHMENT_SOURCE_WITHDRAWN|EVIDENCE_WITHDRAWN/,
    );

    // Propose semantically identical value backed by fresh attachment input2
    const input2 = app.host.accept("", id(), "MASTER", [attachment]);
    const ev2 = app.store
      .events("input.accepted")
      .find((e) => app.store.read<Input>(e.payload).id === input2.id)!;
    const second = await proposeWorld(
      app.world!,
      scope,
      {
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            value: "Synthetic attachment description",
            source_event_ids: [ev2.event_id],
          },
        ],
      },
      id(),
      [],
    );
    assert.equal(second.status, "PENDING");
    assert.equal(second.deduplicated, false);
    assert.notEqual(second.batch_id, first.batch_id);
    assert.notEqual(second.operation_id, first.operation_id);
    assert.notEqual(second.authorization_id, first.authorization_id);

    const op2 = app.store.get<Operation>("Operation", second.operation_id);
    const preview = app.world!.preview(
      app.store.read<WorldBatch>(op2.action.parameters_ref),
      scope,
    );
    assert.equal(
      (
        preview.records.find(
          (r) => r.record_type === "WorldAssertion",
        ) as WorldAssertion
      ).source_kind,
      "MODEL_INFERENCE",
    );
    const activePending = app.world!.allPendingBatches();
    assert.equal(activePending.length, 1);
    assert.equal(activePending[0].batch_id, second.batch_id);
  } finally {
    await app.close();
    if (priorProfiles === undefined)
      delete process.env.SECRETARY_VISION_BUDGET_PROFILES;
    else process.env.SECRETARY_VISION_BUDGET_PROFILES = priorProfiles;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
