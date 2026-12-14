import assert from "node:assert/strict";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import { digest, stamp } from "../issue145/common.ts";

export function watermark(app: App) {
  const s = app.store;
  return {
    journal_sequence: String(s.sequence),
    event_sequence: String(s.eventSequence),
    journal_digest: s.digest,
    owner_epoch: String(s.epoch),
  };
}
export const routes = [
  "overview",
  "calls",
  "memory",
  "memory-receipts",
  "maintenance",
  "alignment",
  "alignment?view=sweeps",
  "alignment?view=findings",
  "recall",
];
export async function diagnostics(app: App, client: CoreClient) {
  const before = watermark(app),
    index = app.world!.memorySearch.status();
  const result: Record<string, any[]> = {};
  for (const route of routes) {
    let cursor: string | null = null;
    const seen = new Set<string>();
    do {
      const url: string =
        route +
        (cursor
          ? (route.includes("?") ? "&" : "?") +
            "cursor=" +
            encodeURIComponent(cursor)
          : "");
      const page: any = await client.query<any>("diagnostics/" + url);
      assert.equal(page.diagnostics_schema_version, "4");
      assert.equal(page.capability_version, 4);
      assert.deepEqual(page.watermark, before, "SNAPSHOT_MOVED");
      (result[route] ??= []).push(page);
      cursor = page.next_cursor ?? null;
      if (cursor) {
        assert(!seen.has(cursor));
        seen.add(cursor);
      }
    } while (cursor);
  }
  const calls = result.calls.flatMap((page) => page.items);
  assert.equal(calls.length, result.overview[0].call_count);
  assert.equal(new Set(calls.map((c) => c.id)).size, calls.length);
  for (const call of calls) {
    const detail = await client.query("diagnostics/calls/" + call.id);
    assert.deepEqual(detail, call, "CALL_DETAIL_CHANGED");
  }
  assert.deepEqual(watermark(app), before, "SNAPSHOT_MOVED");
  assert.deepEqual(app.world!.memorySearch.status(), index, "SNAPSHOT_MOVED");
  return { at: stamp(), index, before, result, sha: digest(result) };
}
