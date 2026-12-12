import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { attachmentDigest } from "../../../src/pi_secretary/src/attachment-form.ts";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";
import { scenario } from "../issue21/helpers.ts";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type {
  Input,
  WorldAssertion,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  id,
  revise,
  hash,
  now,
  base,
} from "../../../src/pi_secretary/src/store.ts";
import { stableID } from "../../../src/pi_secretary/src/execution-utils.ts";
import {
  searchMainMemory,
  type MainSearchOptions,
} from "../../../src/pi_secretary/src/main-memory.ts";
import { readSource } from "../../../src/pi_secretary/src/memory-sources.ts";

// Choose values by eventual ID order before committing through the normal owner path.
function seed(app: App, count: number, value: (rank: number) => string) {
  const batches = Array.from({ length: Math.ceil(count / 20) }, () => id());
  const entries = Array.from({ length: count }, (_, i) => ({
    batch: batches[Math.floor(i / 20)],
    index: i % 20,
    fact: stableID(
      stableID(batches[Math.floor(i / 20)] + ":change:" + (i % 20)) +
        ":assertion",
    ),
  }));
  const sorted = [...entries].sort((a, b) => a.fact.localeCompare(b.fact));
  for (const batch of batches)
    app.world!.ownerChange(
      {
        version: 1,
        batch_id: batch,
        changes: entries
          .filter((e) => e.batch === batch)
          .map((entry) => ({
            intent: "ASSERT",
            subject: "role:master",
            predicate: "entity.note",
            value: value(sorted.indexOf(entry)),
          })),
      },
      { session_id: app.host.sessionID, task_id: null, execution_id: null },
    );
  return sorted.map((e) =>
    app.store.get<WorldAssertion>("WorldAssertion", e.fact),
  );
}
async function search(app: App, options: Partial<MainSearchOptions> = {}) {
  return (
    await searchMainMemory(app.store, undefined, {
      source: "world",
      query: "saffron launch",
      mode: "lexical",
      ...options,
    })
  ).facts!;
}

test("World search ranks all frozen members beyond both result and source-scan pages", async () =>
  scenario(undefined, async (app) => {
    const facts = seed(app, 125, (i) =>
      i === 124
        ? "saffron launch exact"
        : i < 20
          ? "saffron weak"
          : "unrelated astronomy",
    );
    const page = await search(app, { limit: 1 });
    assert.equal(page.hits[0]?.fact_id, facts[124].id);
    assert.equal(page.hits[0].score, 5);
    assert.equal(page.status, "partial");
    assert.equal(page.complete, false);
    assert(page.next_cursor);
    assert.equal(page.coverage.scanned, 125);
  }));

test("later exact matches survive irrelevant early pages and genuine misses are complete", async () =>
  scenario(undefined, async (app) => {
    const facts = seed(app, 15, (i) =>
      i === 14 ? "saffron launch" : "unrelated astronomy",
    );
    const page = await search(app, { mode: "exact", limit: 2 });
    assert.deepEqual(
      page.hits.map((h) => h.fact_id),
      [facts[14].id],
    );
    assert.equal(page.status, "ready");
    assert.equal(page.complete, true);
    assert.equal(page.next_cursor, null);
    const miss = await search(app, { query: "nonexistent", limit: 1 });
    assert.equal(miss.status, "no_hit");
    assert.equal(miss.complete, true);
    assert.equal(miss.coverage.scanned, 15);
  }));

test("ranked continuation survives appends, corrections, retractions and restart without shifts", async () =>
  scenario(undefined, async (app, reopen) => {
    const facts = seed(app, 18, (i) =>
      i > 12 ? "saffron launch" : "saffron weak",
    );
    const expected = [...facts.slice(13), ...facts.slice(0, 13)].map(
      (f) => f.id,
    );
    const first = await search(app, { limit: 2 });
    assert.deepEqual(
      first.hits.map((h) => h.fact_id),
      expected.slice(0, 2),
    );
    for (const [intent, fact] of [
      ["CORRECT", facts[15]],
      ["RETRACT", facts[16]],
    ] as const)
      app.world!.ownerChange(
        {
          version: 1,
          batch_id: id(),
          changes: [
            {
              intent,
              subject: "role:master",
              predicate: "entity.note",
              target_fact_id: fact.id,
              expected_target_revision: fact.revision,
              ...(intent === "CORRECT"
                ? { value: "changed unrelated replacement" }
                : {}),
            },
          ],
        },
        { session_id: app.host.sessionID, task_id: null, execution_id: null },
      );
    seed(app, 1, () => "saffron launch newly appended");
    app = await reopen();
    const hits = [...first.hits];
    let cursor = first.next_cursor;
    while (cursor) {
      const page = await search(app, { limit: 3, world_cursor: cursor });
      assert.equal(page.range.journal_sequence, first.range.journal_sequence);
      assert.equal(page.range.as_of, first.range.as_of);
      assert.equal(page.status, page.next_cursor ? "partial" : "ready");
      assert.equal(page.complete, !page.next_cursor);
      hits.push(...page.hits);
      cursor = page.next_cursor;
    }
    assert.deepEqual(
      hits.map((h) => h.fact_id),
      expected,
    );
    assert.equal(new Set(hits.map((h) => h.fact_id)).size, expected.length);
    const corrected = hits.find((h) => h.fact_id === facts[15].id)!;
    assert.equal(corrected.current?.status, "SUPERSEDED");
    assert.equal(corrected.current?.constraint_authority, false);
    assert.equal(corrected.fact?.value, "saffron launch");
    assert.equal(readSource(app.store, corrected.ref!).body, "saffron launch");
    assert.equal(
      hits.find((h) => h.fact_id === facts[16].id)?.current?.status,
      "RETRACTED",
    );
    const fresh = await search(app, { limit: 100 });
    assert(
      !fresh.hits.some((h) =>
        [facts[15].id, facts[16].id].includes(h.fact_id!),
      ),
    );
    assert(
      fresh.hits.some((h) => h.fact?.value === "saffron launch newly appended"),
    );
    const history = await search(app, { limit: 100, history: true });
    assert(history.hits.some((h) => h.fact_id === facts[16].id));
  }));

test("ranked cursors reject query, mode, filter, policy, legacy and foreign-domain changes", async () =>
  scenario(undefined, async (app) => {
    seed(app, 3, () => "saffron launch");
    const first = await search(app, { limit: 1 });
    const cursor = first.next_cursor!;
    for (const options of [
      { query: "changed" },
      { mode: "exact" as const },
      { history: true },
      { subject: "role:secretary" },
      { task_id: id() },
    ])
      await assert.rejects(
        search(app, { ...options, world_cursor: cursor }),
        /CURSOR/,
      );
    const decoded = JSON.parse(Buffer.from(cursor, "base64url").toString());
    decoded.policy = "obsolete-ranking-policy";
    await assert.rejects(
      search(app, {
        world_cursor: Buffer.from(JSON.stringify(decoded)).toString(
          "base64url",
        ),
      }),
      /CURSOR/,
    );
    await assert.rejects(
      search(app, { world_cursor: "legacy-cursor" }),
      /CURSOR/,
    );
    await scenario(undefined, async (other) => {
      seed(other, 1, () => "saffron launch");
      await assert.rejects(search(other, { world_cursor: cursor }), /CURSOR/);
    });
    const filtered = await search(app, { task_id: id() });
    assert.equal(filtered.status, "no_hit");
    assert.equal(filtered.complete, true);
    assert.equal(filtered.coverage.skipped, 3);
  }));

test("withdrawal updates current validity while frozen ranked membership remains stable", async () =>
  scenario(undefined, async (app) => {
    const service = new ApplicationService(app);
    const bytes = await sharp({
      create: { width: 1, height: 1, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();
    const file = path.join(app.store.dir, "synthetic.png"),
      request = id();
    fs.writeFileSync(file, bytes);
    service.command(service.principal, "attachments/import", {
      request_id: request,
      source_path: file,
      expected_sha256: hash(bytes),
      expected_bytes: String(bytes.length),
      name: "synthetic.png",
    });
    await service.attachmentImports.settle();
    const imported = app.store.get<
      import("../../../src/pi_secretary/src/contracts.ts").AttachmentImport
    >("AttachmentImport", request);
    const attachment = app.store.get<
      import("../../../src/pi_secretary/src/contracts.ts").Attachment
    >("Attachment", imported.attachment_id!);
    let input: Input = {
      schema_version: 1,
      record_type: "Input",
      ...base(),
      session_id: app.host.sessionID,
      dedupe_key: id(),
      producer: "MASTER",
      state: "ACCEPTED",
      payload: app.store.put("Synthetic saffron launch evidence", "text/plain"),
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
    const event = app.store.event(
      "input.accepted",
      input,
      { session_id: app.host.sessionID, task_id: null, execution_id: null },
      "MASTER_UI",
    );
    app.store.commit([input], [event]);
    const result = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [1, 2, 3].map((i) => ({
          intent: "ASSERT",
          subject: "role:master",
          predicate: "entity.note",
          value: "saffron launch " + i,
          claim_kind: "DIRECT_STATEMENT",
          source_event_ids: [event.event_id],
        })),
      },
      { session_id: app.host.sessionID, task_id: null, execution_id: null },
    );
    assert.equal(result.status, "PENDING");
    const grant = app.store.get<
      import("../../../src/pi_secretary/src/contracts.ts").AuthorizationRequest
    >("AuthorizationRequest", result.authorization_id!);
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
    const first = await search(app, { limit: 1 });
    const withdrawn = revise(input, {
      state: "WITHDRAWN",
      withdrawal: { request_id: id(), at: now(), reason: "OWNER_WITHDRAWN" },
    });
    app.store.commit(
      [withdrawn],
      [
        app.store.event("input.withdrawn", withdrawn, {
          session_id: app.host.sessionID,
          task_id: null,
          execution_id: null,
        }),
      ],
    );
    const next = await search(app, {
      limit: 10,
      world_cursor: first.next_cursor!,
    });
    assert.equal(next.hits.length, 2);
    assert(
      next.hits.every(
        (h) =>
          h.current?.evidence_status === "EVIDENCE_WITHDRAWN" &&
          !h.current.effective &&
          !h.current.constraint_authority,
      ),
    );
    assert.equal(next.complete, true);
    assert.equal((await search(app)).status, "no_hit");
    fs.rmSync(path.join(app.store.dir, event.payload.path));
    await assert.rejects(
      search(app, { world_cursor: first.next_cursor! }),
      /SOURCE_SNAPSHOT_UNAVAILABLE/,
    );
  }));

test("pending World proposals stay separate from current and historical ranked searches", async () =>
  scenario(undefined, async (app) => {
    app.host.accept(
      "Synthetic evidence for an inferred saffron launch preference",
    );
    const event = app.store.events("input.accepted").at(-1)!;
    const result = app.world!.propose(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            value: "saffron launch inferred preference",
            claim_kind: "INFERENCE",
            source_event_ids: [event.event_id],
          },
        ],
      },
      { session_id: app.host.sessionID, task_id: null, execution_id: null },
    );
    assert.equal(result.status, "PENDING");
    for (const history of [false, true]) {
      const page = await search(app, { history });
      assert.equal(page.status, "no_hit");
      assert.equal(page.complete, true);
      assert.deepEqual(page.hits, []);
    }
  }));
