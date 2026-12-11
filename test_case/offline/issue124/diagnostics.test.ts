import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import { diagnosticsQuery } from "../../../src/pi_secretary/src/diagnostics.ts";
import type {
  DiagnosticsMemory,
  DiagnosticsMemoryReceipts,
} from "../../../src/pi_secretary/src/api/contracts.ts";
import { validate } from "../../../src/pi_secretary/src/api/protocol.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import type { Input } from "../../../src/pi_secretary/src/contracts.ts";
import { applyMemoryDelta } from "../../../src/pi_secretary/src/memory-state.ts";

test("memory diagnostics expose bounded provenance and receipts without writes or private text", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue124-diagnostics-"));
  const app = await App.open(dir);
  const server = await serveCore(app, 0, undefined, { pump: false });
  try {
    const source = (text: string) => {
      app.host.accept(text);
      const input = app.store
        .indexed<Input>("Input", "session_id", [app.host.sessionID])
        .at(-1)!;
      const loopID = id();
      app.store.commit([revise(input, { state: "CLAIMED", loop_id: loopID })]);
      return { loopID, eventID: app.store.inputAcceptedEventIDs(input.id)[0] };
    };
    const first = source("PRIVATE SENTINEL obligation");
    const common = {
      target_kind: "commitment" as const,
      obligation_scope: "PRIVATE SENTINEL scope",
      interpretation: "PRIVATE SENTINEL interpretation",
    };
    const created = applyMemoryDelta(
      app.store,
      {
        sessionID: app.host.sessionID,
        loopID: first.loopID,
        operationID: id(),
      },
      {
        ...common,
        change: "create",
        target_revision: 0,
        text: "PRIVATE SENTINEL obligation",
        source_quote: "PRIVATE SENTINEL obligation",
        source_event_ids: [first.eventID],
      },
    );
    const second = source("PRIVATE SENTINEL cancel");
    applyMemoryDelta(
      app.store,
      {
        sessionID: app.host.sessionID,
        loopID: second.loopID,
        operationID: id(),
      },
      {
        ...common,
        change: "cancel",
        target_revision: 1,
        target_id: created.target_id,
        source_quote: "PRIVATE SENTINEL cancel",
        source_event_ids: [second.eventID],
      },
    );
    const before = [
      app.store.sequence,
      app.store.eventSequence,
      app.store.digest,
    ];
    const page = diagnosticsQuery(
      app,
      "diagnostics/memory",
      new URLSearchParams({ id: created.target_id }),
    ) as DiagnosticsMemory;
    validate("DiagnosticsMemory", page);
    assert.equal(page.targets.length, 1);
    assert.equal(page.targets[0].state, "CANCELLED");
    assert.equal(page.targets[0].revision, 2);
    assert.equal(page.targets[0].source_events[0].actor, "MASTER_UI");
    assert.equal(page.targets[0].receipts.at(-1)!.actor, "MAIN");
    assert.equal(page.targets[0].receipt_count, 2);
    assert(!JSON.stringify(page).includes("PRIVATE SENTINEL"));
    const receipts = diagnosticsQuery(
      app,
      "diagnostics/memory-receipts",
      new URLSearchParams({ id: created.target_id, limit: "1" }),
    ) as DiagnosticsMemoryReceipts;
    validate("DiagnosticsMemoryReceipts", receipts);
    assert.equal(receipts.receipts.length, 1);
    assert(receipts.next_cursor);
    const next = diagnosticsQuery(
      app,
      "diagnostics/memory-receipts",
      new URLSearchParams({
        id: created.target_id,
        limit: "1",
        cursor: receipts.next_cursor,
      }),
    ) as DiagnosticsMemoryReceipts;
    validate("DiagnosticsMemoryReceipts", next);
    assert.equal(next.receipts[0].change, "cancel");
    assert.equal(next.next_cursor, null);
    assert(!JSON.stringify([receipts, next]).includes("PRIVATE SENTINEL"));
    assert.throws(
      () =>
        diagnosticsQuery(
          app,
          "diagnostics/memory-receipts",
          new URLSearchParams({ cursor: "bad" }),
        ),
      /STALE_OR_INVALID_CURSOR/,
    );
    assert.throws(
      () =>
        diagnosticsQuery(
          app,
          "diagnostics/memory",
          new URLSearchParams({ limit: "21" }),
        ),
      /INVALID_QUERY/,
    );
    for (const route of ["memory", "memory-receipts"]) {
      const url = server.endpoint.url + "/api/v1/diagnostics/" + route;
      assert.equal((await fetch(url)).status, 401);
      assert.equal(
        (
          await fetch(url, {
            headers: { Authorization: "Bearer " + server.endpoint.token },
          })
        ).status,
        200,
      );
    }
    assert.deepEqual(
      [app.store.sequence, app.store.eventSequence, app.store.digest],
      before,
    );
  } finally {
    await server.close();
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
