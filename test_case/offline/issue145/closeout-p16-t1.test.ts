import assert from "node:assert/strict";
import test from "node:test";
import type {
  ObjectRef,
  WorldAssertion,
} from "../../../src/pi_secretary/src/contracts.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  itemCandidate,
  memory,
} from "../issue147/helpers/regression-harness.ts";
import {
  deltas,
  findings,
  fixture,
  input,
  reviews,
  until,
} from "./helpers/wp4.ts";

process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "10";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";

test("a linked World correction can change one number after two invalid spans without moving the unit or losing the first failure", () =>
  fixture(async (app, script) => {
    const { store, host } = app;
    const before = "印刷用纸 240 克/平方米，留两套签样。";
    const scope = "选纸 240 克/平方米并留样";
    const origin = await input(app, before);
    const event = store.eventById(origin)!;
    const item = itemCandidate({
      item_id: id(),
      summary: before,
      obligation_scope: scope,
      revision: 1,
      state: "OPEN",
      progress: "NONE",
      source_event_ids: [origin],
      source_refs: [event.payload],
      last_activity_at: event.occurred_at,
      last_source_sequence: event.sequence,
    });
    store.commit([revise(memory(app), { items: [item] })]);
    const owner = {
      session_id: host.sessionID,
      task_id: null,
      execution_id: null,
    };
    const field = { subject: "role:master", predicate: "entity.note" };
    const old = "印刷用纸每平方米 240 克";
    const quote = "印刷用纸每平方米 190 克";
    app.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [{ ...field, intent: "ASSERT", value: old }],
      },
      owner,
    );
    const prior = store.all<WorldAssertion>("WorldAssertion")[0];
    app.world!.ownerChange(
      {
        version: 1,
        batch_id: id(),
        changes: [
          {
            ...field,
            intent: "CORRECT",
            value: quote,
            target_fact_id: prior.id,
          },
        ],
      },
      owner,
    );
    const source = store
      .all<WorldAssertion>("WorldAssertion")
      .find((v) => v.status === "LIVE")!;
    const from = "240 克/平方米";
    const edits = [
      { from, to: "190 克/平方米" }, // paraphrase
      { from, to: "每平方米 190 克" }, // verbatim but moves the unit
      { from: "240", to: "190" },
    ];
    let count = 0;
    script.propose = (p) => {
      const row = p.sources.find((s) => s.ref.id === source.id);
      if (!row) return [];
      const replace = edits[Math.min(count++, 2)];
      return [
        {
          source_id: row.key,
          target_kind: "item",
          target_id: item.item_id,
          target_revision: 1,
          scope,
          change: "field_patch",
          reason: "correct only the weight",
          quote,
          patch: {
            field: "summary",
            preimage: before,
            value: before.replace(replace.from, replace.to),
            replace,
          },
        },
      ];
    };
    await until(app, () => findings(app)[0]?.state === "UNRESOLVED");
    const [failed] = findings(app);
    assert.equal(
      store.read<{ reason: string }>(failed.details_ref).reason,
      "UNSOURCED_PATCH",
    );
    assert.equal(failed.forward_ref, null);
    await until(app, () => count === 2);
    assert.deepEqual(findings(app), [failed]);
    assert.equal(deltas(app).length, 0);
    await until(app, () => findings(app)[0]?.state === "PENDING_FORWARD_CHECK");
    const [pending] = findings(app);
    assert.equal(pending.id, failed.id);
    assert.deepEqual(
      store.read<{ previous: ObjectRef }>(pending.details_ref).previous,
      failed.details_ref,
    );
    assert.equal(pending.forward_ref, null);
    assert.equal(deltas(app).length, 0);
    await until(app, () => findings(app)[0]?.state === "ADOPTED");
    const [adopted] = findings(app);
    assert.equal(
      store.read<{ disposition: string }>(adopted.forward_ref!).disposition,
      "CONFIRMED",
    );
    const [receipt] = deltas(app);
    const payload = store.read<{
      patch: { replace: unknown };
      replaced_world: { id: string };
    }>(receipt.payload_ref!);
    assert.deepEqual(payload.patch.replace, edits[2]);
    assert.equal(payload.replaced_world.id, prior.id);
    const updated = memory(app).items.find((x) => x.item_id === item.item_id)!;
    assert.equal(updated.summary, "印刷用纸 190 克/平方米，留两套签样。");
    assert.equal(updated.obligation_scope, scope);
    assert.equal(updated.revision, 2);
    assert.equal(updated.last_activity_at, item.last_activity_at);
    await until(app, () => count >= 4);
    assert.deepEqual(findings(app), [adopted]);
    assert.equal(deltas(app).length, 1);
    const request = reviews(app).find(
      (j) => j.id === failed.job_id,
    )!.request_ref!;
    const system = store.read<{ messages: { content: string }[] }>(request)
      .messages[0].content;
    assert.match(system, /Keep units in place/i);
    assert.match(system, /quote the full World fact/i);
    assert.match(system, /only that number or word in from\/to/i);
  }));
