import assert from "node:assert/strict";
import path from "node:path";
import type { Store } from "../../../src/pi_secretary/src/store.ts";
import type {
  Operation,
  Execution,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { RfcReceipt } from "../../../src/pi_secretary/src/rfc-receipt.ts";
import { parseRfcPage } from "../../../src/pi_secretary/src/rfc-page.ts";
import { digest, hash, read } from "../issue145/common.ts";
import { expected, targets } from "./oracle.ts";

// Do not use TaskEvidence, the evaluator or its search replay for the oracle.
export function searchHit(raw: Buffer) {
  const { meta, objects } = JSON.parse(raw.toString());
  assert.equal(meta.limit, 5);
  assert.equal(meta.offset, 0);
  assert.equal(objects.length, Math.min(5, meta.total_count));
  const hits = objects.filter(
    (o: { name: string }) => o.name === expected.hit_id,
  );
  assert.equal(hits.length, 1, "MISSING_SEARCH_HIT");
  const hit = hits[0];
  assert.equal(hit.title, expected.title);
  assert.equal(hit.rfc_number, 6585);
  assert.equal(hit.rfc, "6585");
  assert.equal(hit.type, "/api/v1/name/doctypename/rfc/");
  assert.equal(hit.resource_uri, "/api/v1/doc/document/rfc6585/");
  assert(Number.isSafeInteger(hit.pages) && hit.pages > 0);
  return { hit_id: hit.name, title: hit.title, pages: hit.pages };
}
export function sources(store: Store, execution: Execution) {
  const starts = store.events("operation.dispatched"),
    ends = store.events("operation.result");
  assert.equal(starts.length, 2);
  assert.equal(ends.length, 2);
  assert(ends[0].sequence < starts[1].sequence);
  const records = targets.map((target, i) => {
    const op = store.read<Operation>(ends[i].payload);
    const initial = store.read<Operation>(starts[i].payload);
    assert.deepEqual(store.get("Operation", op.id), op);
    assert.deepEqual(op.scope, {
      session_id: null,
      task_id: execution.task_id,
      execution_id: execution.id,
    });
    for (const event of [starts[i], ends[i]]) {
      assert.equal(event.stream, "TASK");
      assert.equal(event.actor, "HOST");
      assert.deepEqual(event.scope, op.scope);
    }
    assert(starts[i].sequence < ends[i].sequence);
    assert.equal(initial.state, "DISPATCHED");
    assert.equal(initial.id, op.id);
    assert.deepEqual(initial.action, op.action);
    assert.equal(op.action.action, target.action);
    assert.equal(op.action.resource, target.resource);
    assert.deepEqual(store.read(op.action.parameters_ref), target.parameters);
    assert.equal(op.action.parameters_hash, digest(target.parameters));
    assert.equal(op.action.parameters_ref.sha256, op.action.parameters_hash);
    assert.equal(op.rule_id, "builtin:task-default-rfc");
    assert.equal(op.rule_revision, 1);
    assert.equal(op.authorization_id, null);
    assert.equal(op.state, "SUCCEEDED");
    assert.equal(op.effect, "APPLIED");
    assert(op.attempt_id && !op.retry_of && !op.process && op.receipt);
    const receipt = store.read<RfcReceipt>(op.receipt);
    assert.equal(receipt.source, "EXTERNAL");
    assert.equal(receipt.provider, "ietf-datatracker-v1");
    assert.equal(receipt.action, target.action);
    assert.equal(receipt.url, target.resource);
    assert.equal(receipt.query, expected.query);
    assert.equal(receipt.status, "OK");
    assert.equal(receipt.http_status, 200);
    assert.equal(receipt.truncated, false);
    const raw = store.bytes(receipt.raw_ref);
    assert.equal(receipt.raw_ref.media_type, "application/octet-stream");
    assert.equal(receipt.raw_ref.path, "objects/" + hash(raw));
    const file = path.join(store.dir, "..", "http-" + i);
    const request = read(file + ".request"),
      response = read(file + ".result");
    assert.deepEqual(request.request, target);
    assert.equal(response.status, 200);
    assert.equal(response.sha, hash(raw));
    assert.equal(response.bytes, raw.length);
    assert.deepEqual(response.headers["content-type"], [receipt.content_type]);
    const times = [
      starts[i].occurred_at,
      receipt.started_at,
      request.at,
      response.at,
      receipt.finished_at,
      ends[i].occurred_at,
    ].map(Date.parse);
    assert(
      times.every((t, j) => Number.isFinite(t) && (!j || t >= times[j - 1])),
    );
    return { op, receipt, raw, event_id: ends[i].event_id };
  });
  const [search, page] = records;
  const hit = searchHit(search.raw);
  assert("search" in search.receipt);
  assert.deepEqual(
    search.receipt.search.hits.filter((h) => h.hit_id === expected.hit_id),
    [hit],
  );
  const r = page.receipt;
  assert("text_ref" in r);
  assert.equal(r.extractor, "rfc-pre-v1");
  assert.equal(r.hit_id, hit.hit_id);
  assert.equal(r.search_operation_id, search.op.id);
  const parsed = parseRfcPage(page.raw.toString(), hit);
  assert.equal(r.text_ref.media_type, "text/plain");
  assert.equal(r.text_ref.path, "objects/" + hash(parsed.text));
  assert(store.bytes(r.text_ref).equals(Buffer.from(parsed.text)));
  return {
    page: parsed,
    hit,
    ids: {
      event_id: page.event_id,
      operation_id: page.op.id,
      search_operation_id: search.op.id,
    },
    search_event: search.event_id,
    records: records.map(({ op, receipt, event_id }) => ({
      op,
      receipt,
      event_id,
    })),
  };
}
