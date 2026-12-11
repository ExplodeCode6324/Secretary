import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { serveCore } from "../../../src/pi_secretary/src/api-v1.ts";
import { diagnosticsQuery } from "../../../src/pi_secretary/src/diagnostics.ts";
import { validate } from "../../../src/pi_secretary/src/api/protocol.ts";

test("owner diagnostics are versioned, read-only, incremental and expose no raw request body", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue123-diagnostics-"));
  const app = await App.open(dir);
  const server = await serveCore(app, 0, undefined, { pump: false });
  try {
    app.host.accept("PRIVATE SENTINEL");
    await app.host.drain();
    app.host.accept("second call");
    await app.host.drain();
    const firstPage = diagnosticsQuery(
      app,
      "diagnostics/calls",
      new URLSearchParams("limit=1"),
    ) as { next_cursor: string };
    app.host.accept("new call after page boundary");
    await app.host.drain();
    const secondPage = diagnosticsQuery(
      app,
      "diagnostics/calls",
      new URLSearchParams({ limit: "1", cursor: firstPage.next_cursor }),
    ) as { next_cursor: string | null };
    assert.equal(secondPage.next_cursor, null);
    const filtered = diagnosticsQuery(
      app,
      "diagnostics/calls",
      new URLSearchParams("role=main&limit=1"),
    ) as { next_cursor: string };
    app.host.accept("filtered append");
    await app.host.drain();
    const filteredNext = diagnosticsQuery(
      app,
      "diagnostics/calls",
      new URLSearchParams({
        role: "main",
        limit: "1",
        cursor: filtered.next_cursor,
      }),
    ) as { items: { role: string }[] };
    assert(filteredNext.items.every((c) => c.role === "main"));
    const corrupted = JSON.parse(
      Buffer.from(filtered.next_cursor, "base64url").toString(),
    );
    corrupted.boundary = "missing";
    assert.throws(
      () =>
        diagnosticsQuery(
          app,
          "diagnostics/calls",
          new URLSearchParams({
            role: "main",
            limit: "1",
            cursor: Buffer.from(JSON.stringify(corrupted)).toString(
              "base64url",
            ),
          }),
        ),
      /STALE_OR_INVALID_CURSOR/,
    );
    const before = [
      app.store.sequence,
      app.store.eventSequence,
      app.store.digest,
    ];
    const query = (route: string) =>
      diagnosticsQuery(app, route, new URLSearchParams());
    validate("DiagnosticsOverview", query("diagnostics/overview"));
    const page = query("diagnostics/calls") as { items: { id: string }[] };
    validate("DiagnosticsCalls", page);
    assert(page.items.length > 0);
    const original = app.store.all;
    app.store.all = (() => {
      throw Error("FULL_SCAN");
    }) as typeof app.store.all;
    try {
      validate(
        "DiagnosticsCall",
        query("diagnostics/calls/" + page.items[0].id),
      );
      assert.deepEqual(query("diagnostics/calls"), page);
      assert.deepEqual(
        [app.store.sequence, app.store.eventSequence, app.store.digest],
        before,
      );
    } finally {
      app.store.all = original;
    }
    assert(!JSON.stringify(page).includes("PRIVATE SENTINEL"));
    const url = server.endpoint.url + "/api/v1/diagnostics/overview";
    assert.equal((await fetch(url)).status, 401);
    assert.equal(
      (
        await fetch(url, {
          headers: { Authorization: "Bearer " + server.endpoint.token },
        })
      ).status,
      200,
    );
    const raw = await fetch(
      server.endpoint.url +
        "/api/v1/diagnostics/calls/" +
        page.items[0].id +
        "/evidence",
      { headers: { Authorization: "Bearer " + server.endpoint.token } },
    );
    assert.equal(raw.status, 404);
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
